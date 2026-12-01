"""Shaxsiy xabarlar (direct messages): tashkilotchi va o'yinchi o'rtasida to'g'ridan-to'g'ri yozishma."""
from fastapi import APIRouter, Depends
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.orm import Session

from ..database import get_db
from ..errors import ApiError
from ..models import DirectMessage, Game, User
from ..schemas import DirectMessageIn
from ..security import current_user
from ..serializers import iso, user_public
from ..services.notify import notify
from ..services.realtime import hub
from ..services.stats import user_rating

router = APIRouter(prefix="/api/conversations", tags=["messages"])


def dm_out(m: DirectMessage, game: Game | None = None) -> dict:
    return {"id": m.id, "fromId": m.from_id, "toId": m.to_id, "text": m.text, "read": m.read, "createdAt": iso(m.created_at),
            "gameId": m.game_id, "game": {"id": game.id, "title": game.title, "emoji": game.sport.emoji} if game else None}


def _pair(a: int, b: int):
    return or_(and_(DirectMessage.from_id == a, DirectMessage.to_id == b), and_(DirectMessage.from_id == b, DirectMessage.to_id == a))


def unread_total(db: Session, uid: int) -> int:
    return db.scalar(select(func.count(DirectMessage.id)).where(DirectMessage.to_id == uid, DirectMessage.read.is_(False))) or 0


@router.get("")
def conversations(me: User = Depends(current_user), db: Session = Depends(get_db)):
    """Suhbatlar ro'yxati: har bir suhbatdosh bo'yicha oxirgi xabar va o'qilmaganlar soni."""
    rows = db.scalars(select(DirectMessage).where(or_(DirectMessage.from_id == me.id, DirectMessage.to_id == me.id))
                      .order_by(DirectMessage.created_at.desc(), DirectMessage.id.desc())).all()
    convs: dict[int, dict] = {}
    for m in rows:
        other = m.to_id if m.from_id == me.id else m.from_id
        c = convs.get(other)
        if not c:
            c = convs[other] = {"userId": other, "last": {"text": m.text, "createdAt": iso(m.created_at), "fromMe": m.from_id == me.id}, "unread": 0}
        if m.to_id == me.id and not m.read:
            c["unread"] += 1
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(list(convs) or [0])))}
    return [{**c, "user": user_public(users[c["userId"]], me)} for c in convs.values() if c["userId"] in users]


@router.get("/unread")
def unread(me: User = Depends(current_user), db: Session = Depends(get_db)):
    return {"unread": unread_total(db, me.id)}


@router.get("/{user_id}")
def thread(user_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    other = db.get(User, user_id)
    if not other or other.id == me.id:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    msgs = db.scalars(select(DirectMessage).where(_pair(me.id, other.id)).order_by(DirectMessage.created_at, DirectMessage.id)).all()
    changed = db.execute(update(DirectMessage).where(DirectMessage.from_id == other.id, DirectMessage.to_id == me.id,
                                                     DirectMessage.read.is_(False)).values(read=True)).rowcount
    db.commit()
    if changed:
        hub.push_user(me.id, {"type": "dm_read"})
        hub.push_user(other.id, {"type": "dm_seen", "by": me.id})
    games = {g.id: g for g in db.scalars(select(Game).where(Game.id.in_({m.game_id for m in msgs if m.game_id} or {0})))}
    return {"user": {**user_public(other, me), "rating": user_rating(db, other.id)["avg"]},
            "messages": [dm_out(m, games.get(m.game_id)) for m in msgs]}


@router.post("/{user_id}")
def send(user_id: int, data: DirectMessageIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    other = db.get(User, user_id)
    if not other or other.id == me.id:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    if other.blocked:
        raise ApiError("Bu foydalanuvchiga xabar yuborib bo'lmaydi")
    text = data.text.strip()
    if not text:
        raise ApiError("Xabar bo'sh")
    if len(text) > 1000:
        raise ApiError("Xabar juda uzun (maks. 1000 belgi)")
    game = db.get(Game, data.game_id) if data.game_id else None
    # Suhbatdoshda shu odamdan o'qilmagan xabar bo'lmasa — bildirishnoma (har xabar uchun spam qilmaslik)
    had_unread = db.scalar(select(func.count(DirectMessage.id)).where(DirectMessage.from_id == me.id, DirectMessage.to_id == other.id,
                                                                     DirectMessage.read.is_(False)))
    m = DirectMessage(from_id=me.id, to_id=other.id, text=text, game_id=game.id if game else None)
    db.add(m)
    if not had_unread:
        notify(db, other.id, "message", "{name} sizga xabar yozdi: {text}", f"messages.html?to={me.id}", {"name": me.name, "text": text[:80]})
    db.commit()
    out = dm_out(m, game)
    hub.push_user(other.id, {"type": "dm", "message": out})
    hub.push_user(me.id, {"type": "dm", "message": out})
    return out
