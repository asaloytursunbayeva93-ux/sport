"""O'yin e'lonlari: CRUD, qidiruv/filtr, tavsiyalar, ishtirokchilar, jamoalarga bo'lish, chat xabarlari."""
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from ..constants import DISTRICT_BY_ID, DISTRICTS, LEVELS, TIME_SLOTS
from ..database import get_db
from ..errors import ApiError
from ..models import Favorite, Game, GameParticipant, Invitation, JoinRequest, Media, Message, Sport, User
from ..schemas import GameIn, MessageIn, NoShowIn
from ..security import current_user, optional_user, require_role
from ..serializers import ViewerCtx, game_out, iso, user_full, user_public
from ..services.media import resolve_image
from ..services.notify import notify
from ..services.realtime import hub
from ..services.stats import TZ, aware, game_status, haversine, local_slot, now_utc, user_rating

router = APIRouter(prefix="/api/games", tags=["games"])

SORTS = {
    "soon": (lambda g: g["startsAt"], False), "recent": (lambda g: g["startsAt"], True),
    "new": (lambda g: g["createdAt"], True), "near": (lambda g: g.get("distance", 1e9), False),
    "spots": (lambda g: g["spotsLeft"], True), "price": (lambda g: g["price"], False), "popular": (lambda g: g["views"], True),
}


def get_game(db: Session, game_id: int) -> Game:
    g = db.get(Game, game_id)
    if not g:
        raise ApiError("E'lon topilmadi yoki o'chirilgan", 404)
    return g


@router.get("")
def list_games(scope: str = "upcoming", status: str = "", organizer_id: int | None = None, participant_id: int | None = None,
               sport_id: str = "", region: str = "", district_id: int | None = None, level: str = "", date_from: str = "", date_to: str = "",
               free_spots: bool = False, free_entry: bool = False, time_of_day: str = "", q: str = "",
               lat: float | None = None, lng: float | None = None, radius: float | None = None,
               sort: str = "", limit: int | None = None, offset: int = 0,
               viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    now = now_utc()
    stmt = select(Game)
    if scope in ("upcoming", ""):
        stmt = stmt.where(Game.starts_at > now - timedelta(hours=12))
    elif scope == "past":
        stmt = stmt.where(Game.starts_at < now)
    if organizer_id:
        stmt = stmt.where(Game.organizer_id == organizer_id)
    if participant_id:
        stmt = stmt.where(Game.id.in_(select(GameParticipant.game_id).where(GameParticipant.user_id == participant_id)))
    if sport_id:
        ids = [int(x) for x in sport_id.split(",") if x.strip().isdigit()]
        if ids:
            stmt = stmt.where(Game.sport_id.in_(ids))
    if region:
        stmt = stmt.where(Game.district_id.in_([d["id"] for d in DISTRICTS if d["region"] == region] or [0]))
    if district_id:
        stmt = stmt.where(Game.district_id == district_id)
    if level:
        stmt = stmt.where(Game.level.in_([level, "any"]))
    if free_entry:
        stmt = stmt.where(Game.price == 0)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.join(Sport, Sport.id == Game.sport_id).where(or_(
            func.lower(Game.title).like(like), func.lower(Game.address).like(like),
            func.lower(Game.description).like(like), func.lower(Sport.name_uz).like(like)))
    games = db.scalars(stmt).unique().all()

    def keep(g: Game) -> bool:
        st = game_status(g, now)
        if scope in ("upcoming", "") and st not in ("open", "full", "live"):
            return False
        if scope == "past" and st != "finished":
            return False
        if status and st != status:
            return False
        loc = aware(g.starts_at).astimezone(TZ)
        if date_from and loc.date().isoformat() < date_from:
            return False
        if date_to and loc.date().isoformat() > date_to:
            return False
        if free_spots and len(g.participants) >= g.needed:
            return False
        if time_of_day in TIME_SLOTS:
            a, b = TIME_SLOTS[time_of_day]
            if not a <= loc.hour < b:
                return False
        return True

    games = [g for g in games if keep(g)]
    near = (lat, lng) if lat is not None and lng is not None else None
    ctx = ViewerCtx(db, viewer)
    out = [game_out(g, ctx, near) for g in games]
    if near and radius:
        out = [g for g in out if g["distance"] <= radius]
    key, rev = SORTS.get(sort or ("recent" if scope == "past" else "soon"), SORTS["soon"])
    out.sort(key=key, reverse=rev)
    total = len(out)
    if limit:
        out = out[offset: offset + limit]
    return {"items": out, "total": total}


@router.get("/recommended")
def recommended(limit: int = 6, me: User = Depends(current_user), db: Session = Depends(get_db)):
    """'Siz uchun': sport turi, daraja, masofa, bo'sh vaqt va pozitsiya bo'yicha mos kelish balli."""
    home = DISTRICT_BY_ID.get(me.district_id) or DISTRICT_BY_ID[2]
    now = now_utc()
    games = db.scalars(select(Game).where(Game.starts_at > now, Game.status == "open", Game.organizer_id != me.id)).all()
    scored = []
    for g in games:
        if game_status(g, now) != "open" or me.id in g.participant_ids:
            continue
        score, why = 0.0, []
        if g.sport_id in (me.sports or []):
            score += 40; why.append("Sport turingiz")
        if g.level in (me.level, "any"):
            score += 15; why.append("Darajangizga mos")
        dist = haversine(home["lat"], home["lng"], g.lat, g.lng)
        if dist < 3:
            score += 20; why.append("Uyingizga yaqin")
        elif dist < 7:
            score += 10
        day, slot = local_slot(g.starts_at)
        if slot and slot in (me.availability or {}).get(day, []):
            score += 20; why.append("Bo'sh vaqtingizda")
        if me.position and me.position in (g.positions or []):
            score += 15; why.append("Pozitsiyangiz kerak")
        score += max(0.0, 5 - (aware(g.starts_at) - now).total_seconds() / 86400)
        scored.append((score, why, g))
    scored.sort(key=lambda x: -x[0])
    ctx = ViewerCtx(db, me)
    return [{**game_out(g, ctx, (home["lat"], home["lng"])), "score": min(99, round(s)), "why": why} for s, why, g in scored[:limit]]


@router.get("/{game_id}")
def game_detail(game_id: int, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    g = get_game(db, game_id)
    g.views += 1
    db.commit()
    ctx = ViewerCtx(db, viewer)
    out = game_out(g, ctx)
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(g.participant_ids or [0])))}
    out["participantUsers"] = [{**user_public(users[p.user_id], viewer), "rating": ctx.rating(p.user_id), "noShow": p.no_show}
                               for p in g.participants if p.user_id in users]
    out["organizerFull"] = user_full(db, g.organizer, viewer)
    return out


def _validate(d: GameIn, db: Session):
    if len(d.title) < 4:
        raise ApiError("Sarlavha kamida 4 ta belgi bo'lsin")
    if not d.sport_id or not db.get(Sport, d.sport_id):
        raise ApiError("Sport turini tanlang")
    if not d.starts_at:
        raise ApiError("Sana va vaqtni kiriting")
    if aware(d.starts_at) < now_utc():
        raise ApiError("O'yin vaqti o'tib ketgan sana bo'lishi mumkin emas")
    if d.lat is None or d.lng is None or not (-90 <= d.lat <= 90 and -180 <= d.lng <= 180):
        raise ApiError("Xaritadan maydon joylashuvini belgilang")
    if not d.address:
        raise ApiError("Manzilni kiriting")
    if not 2 <= d.needed <= 50:
        raise ApiError("O'yinchilar soni 2 dan 50 gacha bo'lsin")
    if d.district_id not in DISTRICT_BY_ID:
        raise ApiError("Tuman noto'g'ri")
    if d.level not in LEVELS:
        raise ApiError("Daraja noto'g'ri")


def _apply(g: Game, d: GameIn):
    g.sport_id, g.title, g.description = d.sport_id, d.title[:120], d.description
    g.starts_at, g.duration, g.district_id, g.address = d.starts_at, d.duration, d.district_id, d.address
    g.lat, g.lng, g.needed, g.level, g.price = d.lat, d.lng, d.needed, d.level, d.price
    g.positions, g.recurring = [p[:60] for p in d.positions][:10], d.recurring


@router.post("")
def create_game(d: GameIn, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    _validate(d, db)
    g = Game(organizer_id=me.id)
    _apply(g, d)
    g.image_id = resolve_image(db, d.image, None, me.id)
    db.add(g)
    db.flush()
    # Hududdagi mos o'yinchilarga xabar
    for p in db.scalars(select(User).where(User.role == "player", User.blocked.is_(False), User.district_id == g.district_id)).all():
        if g.sport_id in (p.sports or []):
            notify(db, p.id, "new_game", "Hududingizda yangi o'yin: \"{title}\"", f"game.html?id={g.id}", {"title": g.title})
    db.commit()
    db.refresh(g)
    return game_out(g, ViewerCtx(db, me))


def _owned(db: Session, game_id: int, me: User, admin_ok: bool = True) -> Game:
    g = get_game(db, game_id)
    if g.organizer_id != me.id and not (admin_ok and me.role == "admin"):
        raise ApiError("Faqat o'z e'loningizni tahrirlay olasiz", 403)
    return g


@router.put("/{game_id}")
def update_game(game_id: int, d: GameIn, me: User = Depends(require_role("organizer", "admin")), db: Session = Depends(get_db)):
    g = _owned(db, game_id, me)
    _validate(d, db)
    if d.needed < len(g.participants):
        raise ApiError("Allaqachon {n} ta o'yinchi qo'shilgan — sonni kamaytirib bo'lmaydi", 400, {"n": len(g.participants)})
    time_changed = aware(d.starts_at) != aware(g.starts_at)
    _apply(g, d)
    old_img = g.image_id
    g.image_id = resolve_image(db, d.image, g.image_id, me.id)
    if old_img and old_img != g.image_id:
        db.execute(delete(Media).where(Media.id == old_img))
    if time_changed:
        g.reminded = False
    for pid in g.participant_ids:
        notify(db, pid, "updated", "\"{title}\" o'yini vaqti o'zgardi!" if time_changed else "\"{title}\" o'yini ma'lumotlari yangilandi",
               f"game.html?id={g.id}", {"title": g.title})
    db.commit()
    return game_out(g, ViewerCtx(db, me))


@router.delete("/{game_id}")
def delete_game(game_id: int, me: User = Depends(require_role("organizer", "admin")), db: Session = Depends(get_db)):
    g = get_game(db, game_id)
    if g.organizer_id != me.id and me.role != "admin":
        raise ApiError("Faqat o'z e'loningizni o'chira olasiz", 403)
    for pid in g.participant_ids:
        notify(db, pid, "cancelled", "\"{title}\" o'yini o'chirildi", "games.html", {"title": g.title})
    if me.role == "admin" and g.organizer_id != me.id:
        notify(db, g.organizer_id, "admin", "\"{title}\" e'loningiz administrator tomonidan o'chirildi", "organizer.html", {"title": g.title})
    db.delete(g)
    db.commit()
    return {"ok": True}


@router.post("/{game_id}/cancel")
def cancel_game(game_id: int, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    g = _owned(db, game_id, me, admin_ok=False)
    g.status = "cancelled"
    for pid in g.participant_ids:
        notify(db, pid, "cancelled", "Afsuski, \"{title}\" o'yini bekor qilindi", f"game.html?id={g.id}", {"title": g.title})
    db.commit()
    return {"ok": True}


@router.post("/{game_id}/leave")
def leave_game(game_id: int, me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    g = get_game(db, game_id)
    part = db.get(GameParticipant, (g.id, me.id))
    if not part:
        raise ApiError("Siz bu o'yinda emassiz")
    if game_status(g) in ("finished", "live"):
        raise ApiError("Bu o'yinga endi qo'shilib bo'lmaydi")
    db.delete(part)
    for r in db.scalars(select(JoinRequest).where(JoinRequest.game_id == g.id, JoinRequest.player_id == me.id, JoinRequest.status == "accepted")):
        r.status = "left"
    notify(db, g.organizer_id, "left", "{name} \"{title}\" o'yinidan chiqdi — 1 ta joy bo'shadi", f"game.html?id={g.id}", {"name": me.name, "title": g.title})
    db.commit()
    return {"ok": True}


@router.delete("/{game_id}/participants/{player_id}")
def remove_participant(game_id: int, player_id: int, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    g = _owned(db, game_id, me, admin_ok=False)
    part = db.get(GameParticipant, (g.id, player_id))
    if part:
        db.delete(part)
        notify(db, player_id, "removed", "Siz \"{title}\" o'yini tarkibidan chiqarildingiz", f"game.html?id={g.id}", {"title": g.title})
    db.commit()
    return {"ok": True}


@router.put("/{game_id}/no-show/{player_id}")
def mark_no_show(game_id: int, player_id: int, data: NoShowIn, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    g = _owned(db, game_id, me, admin_ok=False)
    if game_status(g) != "finished":
        raise ApiError("Davomatni faqat o'yin tugagandan keyin belgilash mumkin")
    part = db.get(GameParticipant, (g.id, player_id))
    if not part:
        raise ApiError("Siz bu o'yinda emassiz")
    part.no_show = data.value
    db.commit()
    return {"ok": True}


@router.get("/{game_id}/teams")
def split_teams(game_id: int, db: Session = Depends(get_db)):
    """Reyting bo'yicha 'ilon' usulida ikki teng jamoa: 1-2-2-1-1-2..."""
    g = get_game(db, game_id)
    users = db.scalars(select(User).where(User.id.in_(g.participant_ids or [0]))).all()
    ps = sorted(({**user_public(u), "rating": user_rating(db, u.id)["avg"] or 3.5} for u in users), key=lambda p: -p["rating"])
    a, b = [], []
    for i, p in enumerate(ps):
        (a if i % 4 in (0, 3) else b).append(p)
    avg = lambda t: f"{sum(p['rating'] for p in t) / len(t):.2f}" if t else "0"
    return {"A": a, "B": b, "avgA": avg(a), "avgB": avg(b)}


# ---------------------------------------------------------------- chat
def _can_chat(g: Game, u: User | None) -> bool:
    return bool(u) and (g.organizer_id == u.id or u.id in g.participant_ids or u.role == "admin")


def message_out(m: Message, u: User | None) -> dict:
    return {"id": m.id, "gameId": m.game_id, "userId": m.user_id, "text": m.text, "createdAt": iso(m.created_at), "user": user_public(u)}


@router.get("/{game_id}/messages")
def list_messages(game_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    g = get_game(db, game_id)
    if not _can_chat(g, me):
        raise ApiError("Chat faqat o'yin ishtirokchilari uchun", 403)
    msgs = db.scalars(select(Message).where(Message.game_id == g.id).order_by(Message.created_at, Message.id)).all()
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({m.user_id for m in msgs} or {0})))}
    return [message_out(m, users.get(m.user_id)) for m in msgs]


@router.post("/{game_id}/messages")
def send_message(game_id: int, data: MessageIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    g = get_game(db, game_id)
    if not _can_chat(g, me):
        raise ApiError("Chat faqat o'yin ishtirokchilari uchun", 403)
    text = data.text.strip()
    if not text:
        raise ApiError("Xabar bo'sh")
    if len(text) > 500:
        raise ApiError("Xabar juda uzun (maks. 500 belgi)")
    m = Message(game_id=g.id, user_id=me.id, text=text)
    db.add(m)
    db.commit()
    out = message_out(m, me)
    hub.push_room(g.id, {"type": "chat", "gameId": g.id, "message": out})
    return out


# ---------------------------------------------------------------- sevimlilar
@router.post("/{game_id}/favorite")
def toggle_favorite(game_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    get_game(db, game_id)
    fav = db.get(Favorite, (me.id, game_id))
    if fav:
        db.delete(fav)
    else:
        db.add(Favorite(user_id=me.id, game_id=game_id))
    db.commit()
    return {"favorite": not fav}
