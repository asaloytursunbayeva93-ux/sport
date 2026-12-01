"""Sharhlar, bildirishnomalar, sevimlilar, shikoyatlar, sport turlari."""
from fastapi import APIRouter, Depends
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..database import get_db
from ..errors import ApiError
from ..models import Favorite, Game, Notification, Report, Review, Sport, User
from ..schemas import ReportIn, ResolveIn, ReviewIn, SportIn, SportPatch
from ..security import current_user, require_role
from ..serializers import ViewerCtx, game_out, iso, sport_out, user_public
from ..services.notify import notify, unread_count
from ..services.stats import game_status

router = APIRouter(prefix="/api", tags=["social"])


# ---------------------------------------------------------------- sharhlar
@router.get("/reviews/pending")
def pending_reviews(me: User = Depends(current_user), db: Session = Depends(get_db)):
    """Tugagan o'yinlardagi hali baholanmagan sheriklar."""
    from ..models import GameParticipant
    games = db.scalars(select(Game).outerjoin(GameParticipant, GameParticipant.game_id == Game.id)
                       .where((GameParticipant.user_id == me.id) | (Game.organizer_id == me.id))).unique().all()
    done = {(r.game_id, r.to_id) for r in db.scalars(select(Review).where(Review.from_id == me.id))}
    ctx = ViewerCtx(db, me)
    out = []
    for g in games:
        if game_status(g) != "finished":
            continue
        for uid in [g.organizer_id, *g.participant_ids]:
            if uid != me.id and (g.id, uid) not in done:
                u = db.get(User, uid)
                if u:
                    out.append({"game": game_out(g, ctx), "user": user_public(u, me)})
    return out


@router.post("/reviews")
def create_review(data: ReviewIn, me: User = Depends(require_role("organizer", "player")), db: Session = Depends(get_db)):
    g = db.get(Game, data.game_id)
    if not g:
        raise ApiError("O'yin topilmadi", 404)
    people = [g.organizer_id, *g.participant_ids]
    if game_status(g) != "finished":
        raise ApiError("Baholash faqat o'yin tugagandan keyin mumkin")
    if me.id not in people or data.to_id not in people:
        raise ApiError("Faqat birga o'ynagan odamlarni baholash mumkin", 403)
    if me.id == data.to_id:
        raise ApiError("O'zingizni baholay olmaysiz")
    if not 1 <= data.rating <= 5:
        raise ApiError("Bahoni tanlang (1–5)")
    if db.scalar(select(Review).where(Review.game_id == g.id, Review.from_id == me.id, Review.to_id == data.to_id)):
        raise ApiError("Siz allaqachon baho qoldirgansiz")
    r = Review(game_id=g.id, from_id=me.id, to_id=data.to_id, rating=data.rating, comment=data.comment)
    db.add(r)
    notify(db, data.to_id, "review", "Sizga yangi baho qoldirildi: {stars}", f"profile.html?id={data.to_id}",
           {"stars": "★" * data.rating + "☆" * (5 - data.rating)})
    db.commit()
    return {"id": r.id, "rating": r.rating}


# ---------------------------------------------------------------- bildirishnomalar
def notif_out(n: Notification) -> dict:
    return {"id": n.id, "userId": n.user_id, "type": n.type, "tpl": n.tpl, "vars": n.vars, "link": n.link,
            "read": n.read, "telegram": n.telegram, "createdAt": iso(n.created_at)}


@router.get("/notifications")
def list_notifications(limit: int = 200, me: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == me.id)
                      .order_by(Notification.created_at.desc(), Notification.id.desc()).limit(min(limit, 500))).all()
    return {"items": [notif_out(n) for n in rows], "unread": unread_count(db, me.id)}


@router.post("/notifications/{nid}/read")
def read_notification(nid: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.id == nid, Notification.user_id == me.id).values(read=True))
    db.commit()
    return {"unread": unread_count(db, me.id)}


@router.post("/notifications/read-all")
def read_all(me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == me.id).values(read=True))
    db.commit()
    return {"unread": 0}


@router.delete("/notifications/{nid}")
def delete_notification(nid: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Notification).where(Notification.id == nid, Notification.user_id == me.id))
    db.commit()
    return {"ok": True}


@router.delete("/notifications")
def clear_notifications(me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Notification).where(Notification.user_id == me.id))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- sevimlilar
@router.get("/favorites")
def list_favorites(me: User = Depends(current_user), db: Session = Depends(get_db)):
    ctx = ViewerCtx(db, me)
    games = db.scalars(select(Game).join(Favorite, Favorite.game_id == Game.id).where(Favorite.user_id == me.id)).unique().all()
    return [game_out(g, ctx) for g in games]


# ---------------------------------------------------------------- shikoyatlar
@router.post("/reports")
def create_report(data: ReportIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    if len(data.reason) < 5:
        raise ApiError("Sababni batafsilroq yozing")
    if not (db.get(User, data.target_id) if data.target_type == "user" else db.get(Game, data.target_id)):
        raise ApiError("Topilmadi", 404)
    r = Report(from_id=me.id, target_type=data.target_type, target_id=data.target_id, reason=data.reason[:1000])
    db.add(r)
    for a in db.scalars(select(User).where(User.role == "admin")):
        notify(db, a.id, "report", "Yangi shikoyat: {reason}", "admin.html#reports", {"reason": data.reason[:60]})
    db.commit()
    return {"id": r.id}


@router.get("/reports")
def list_reports(status: str = "", me: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    stmt = select(Report).order_by(Report.created_at.desc())
    if status:
        stmt = stmt.where(Report.status == status)
    out = []
    for r in db.scalars(stmt):
        if r.target_type == "user":
            target = user_public(db.get(User, r.target_id), me)
        else:
            g = db.get(Game, r.target_id)
            target = {"id": g.id, "title": g.title} if g else None
        out.append({"id": r.id, "fromId": r.from_id, "targetType": r.target_type, "targetId": r.target_id, "reason": r.reason,
                    "status": r.status, "createdAt": iso(r.created_at), "from": user_public(db.get(User, r.from_id), me), "target": target})
    return out


@router.post("/reports/{rid}/resolve")
def resolve_report(rid: int, data: ResolveIn, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    r = db.get(Report, rid)
    if not r:
        raise ApiError("Topilmadi", 404)
    r.status = data.status if data.status in ("resolved", "dismissed") else "resolved"
    notify(db, r.from_id, "admin", "Shikoyatingiz ko'rib chiqildi. Rahmat!", "notifications.html")
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- sport turlari
@router.get("/sports")
def list_sports(db: Session = Depends(get_db)):
    return [sport_out(s) for s in db.scalars(select(Sport).order_by(Sport.id))]


@router.post("/sports")
def create_sport(data: SportIn, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    if not data.uz:
        raise ApiError("Nomini kiriting")
    s = Sport(key=data.uz.lower()[:40], name_uz=data.uz[:60], name_ru=(data.ru or data.uz)[:60], name_en=(data.en or data.uz)[:60],
              emoji=data.emoji[:8] or "🏅", color=data.color[:10], positions=[p[:60] for p in data.positions])
    db.add(s)
    db.commit()
    return sport_out(s)


@router.patch("/sports/{sid}")
def update_sport(sid: int, data: SportPatch, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    s = db.get(Sport, sid)
    if not s:
        raise ApiError("Topilmadi", 404)
    for k, v in data.model_dump(exclude_unset=True).items():
        if v is not None:
            setattr(s, k, v)
    db.commit()
    return sport_out(s)


@router.delete("/sports/{sid}")
def delete_sport(sid: int, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    if db.scalar(select(func.count(Game.id)).where(Game.sport_id == sid)):
        raise ApiError("Bu sport turida e'lonlar bor — avval ularni o'chiring")
    s = db.get(Sport, sid)
    if s:
        db.delete(s)
        db.commit()
    return {"ok": True}
