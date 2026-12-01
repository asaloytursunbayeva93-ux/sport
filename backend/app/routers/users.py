"""Foydalanuvchilar: profil, katalog, admin boshqaruvi, Telegram ulash."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..constants import DAYS, DISTRICT_BY_ID, DISTRICTS, LEVELS, TIME_SLOTS
from ..database import get_db
from ..errors import ApiError
from ..models import Game, Media, Review, User
from ..schemas import BlockIn, UserPatch
from ..security import current_user, optional_user, require_role
from ..serializers import iso, user_full, user_public
from ..services import telegram
from ..services.media import resolve_image
from ..services.notify import notify

router = APIRouter(prefix="/api/users", tags=["users"])

SORTS = {
    "rating": lambda u: (-u["stats"]["rating"], -u["stats"]["reviews"]),
    "games": lambda u: -u["stats"]["played"],
    "reliability": lambda u: -u["stats"]["reliability"],
    "new": lambda u: u["createdAt"] and -_ts(u["createdAt"]),
    "name": lambda u: u["name"].lower(),
}


def _ts(s: str) -> float:
    from datetime import datetime
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


@router.get("")
def list_users(role: str = "", sport_id: int | None = None, level: str = "", region: str = "", district_id: int | None = None,
               day: str = "", slot: str = "", q: str = "", sort: str = "rating",
               include_admins: bool = False, include_blocked: bool = False,
               viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    stmt = select(User)
    is_admin = viewer is not None and viewer.role == "admin"
    if not (include_admins and is_admin):
        stmt = stmt.where(User.role != "admin")
    if not (include_blocked and is_admin):
        stmt = stmt.where(User.blocked.is_(False))
    if role:
        stmt = stmt.where(User.role == role)
    if level:
        stmt = stmt.where(User.level == level)
    if region:
        stmt = stmt.where(User.district_id.in_([d["id"] for d in DISTRICTS if d["region"] == region] or [0]))
    if district_id:
        stmt = stmt.where(User.district_id == district_id)
    if q:
        like = f"%{q.lower()}%"
        conds = [func.lower(User.name).like(like), func.lower(User.position).like(like)]
        if is_admin:
            conds.append(func.lower(User.email).like(like))
        stmt = stmt.where(or_(*conds))
    users = db.scalars(stmt).all()
    if sport_id:
        users = [u for u in users if sport_id in (u.sports or [])]
    if day in DAYS:
        users = [u for u in users if (u.availability or {}).get(day) and (not slot or slot in u.availability[day])]
    out = [user_full(db, u, viewer) for u in users]
    out.sort(key=SORTS.get(sort, SORTS["rating"]))
    return out


@router.get("/{user_id}")
def get_user(user_id: int, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    return user_full(db, u, viewer)


@router.patch("/{user_id}")
def update_user(user_id: int, data: UserPatch, me: User = Depends(current_user), db: Session = Depends(get_db)):
    if me.id != user_id and me.role != "admin":
        raise ApiError("Faqat o'z profilingizni tahrirlay olasiz", 403)
    u = db.get(User, user_id)
    if not u:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    patch = data.model_dump(exclude_unset=True)
    if "name" in patch and len(patch["name"] or "") < 3:
        raise ApiError("Ism kamida 3 ta belgidan iborat bo'lsin")
    if "email" in patch and patch["email"]:
        email = patch["email"].lower()
        if email != u.email and db.scalar(select(User).where(func.lower(User.email) == email)):
            raise ApiError("Bu email band")
        u.email = email
    if "district_id" in patch and patch["district_id"] not in DISTRICT_BY_ID:
        raise ApiError("Tuman noto'g'ri")
    if "level" in patch and patch["level"] not in LEVELS:
        raise ApiError("Daraja noto'g'ri")
    if "availability" in patch:
        patch["availability"] = {d: [s for s in (patch["availability"] or {}).get(d, []) if s in TIME_SLOTS] for d in DAYS}
    if "lang" in patch and patch["lang"] not in ("uz", "ru", "en"):
        patch.pop("lang")
    if "avatar" in patch:
        old = u.avatar_id
        u.avatar_id = resolve_image(db, patch.pop("avatar"), u.avatar_id, me.id)
        if old and old != u.avatar_id:
            db.query(Media).filter(Media.id == old).delete()
    for k in ("name", "phone", "district_id", "sports", "level", "bio", "telegram", "availability", "position", "lang"):
        if k in patch and patch[k] is not None:
            setattr(u, k, patch[k])
    db.commit()
    return user_full(db, u, me)


# ---------------------------------------------------------------- Telegram
@router.post("/me/telegram")
def telegram_link(me: User = Depends(current_user), db: Session = Depends(get_db)):
    """Botga o'tish uchun bir martalik havola. Foydalanuvchi botda START bosgach akkaunt bog'lanadi."""
    code = telegram.new_link_code(me)
    db.commit()
    return {"url": telegram.deep_link(code), "botEnabled": telegram.enabled(), "linked": me.telegram_linked}


@router.delete("/me/telegram")
def telegram_unlink(me: User = Depends(current_user), db: Session = Depends(get_db)):
    me.telegram_chat_id = None
    me.telegram_link_code = None
    db.commit()
    return {"linked": False}


@router.post("/me/telegram/demo-confirm")
def telegram_demo_confirm(me: User = Depends(current_user), db: Session = Depends(get_db)):
    """Bot tokeni sozlanmagan (demo) holatda ulanishni taqlid qilish."""
    if telegram.enabled():
        raise ApiError("Bot sozlangan — ulanish Telegram orqali tasdiqlanadi", 400)
    me.telegram_chat_id = -me.id          # soxta chat id (xabar yuborilmaydi)
    notify(db, me.id, "telegram", "Telegram bot muvaffaqiyatli ulandi! Endi bildirishnomalar Telegram'ga ham keladi.", "settings.html")
    db.commit()
    return {"linked": True}


# ---------------------------------------------------------------- sharhlar
@router.get("/{user_id}/reviews")
def user_reviews(user_id: int, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Review).where(Review.to_id == user_id).order_by(Review.created_at.desc())).all()
    out = []
    for r in rows:
        g = db.get(Game, r.game_id) if r.game_id else None
        out.append({"id": r.id, "gameId": r.game_id, "fromId": r.from_id, "toId": r.to_id, "rating": r.rating, "comment": r.comment,
                    "createdAt": iso(r.created_at), "from": user_public(db.get(User, r.from_id), viewer),
                    "game": {"id": g.id, "title": g.title} if g else None})
    return out


# ---------------------------------------------------------------- admin
@router.put("/{user_id}/block")
def set_blocked(user_id: int, data: BlockIn, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    if u.role == "admin":
        raise ApiError("Administratorni bloklab bo'lmaydi")
    u.blocked = data.blocked
    db.commit()
    return {"ok": True}


@router.delete("/{user_id}")
def delete_user(user_id: int, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    if u.role == "admin":
        raise ApiError("Administratorni o'chirib bo'lmaydi")
    db.delete(u)            # bog'liq yozuvlar ON DELETE CASCADE bilan o'chadi
    db.commit()
    return {"ok": True}
