"""Bildirishnomalar: bazaga yoziladi, commit'dan keyin WebSocket va Telegram orqali yuboriladi."""
from sqlalchemy import event, func, select
from sqlalchemy.orm import Session

from ..database import SessionLocal
from ..models import Notification, User
from . import telegram
from .realtime import hub


def notify(db: Session, user_id: int, type: str, tpl: str, link: str = "", vars: dict | None = None):
    user = db.get(User, user_id)
    if not user:
        return
    n = Notification(user_id=user_id, type=type, tpl=tpl, vars=vars or {}, link=link, telegram=user.telegram_linked)
    db.add(n)
    db.info.setdefault("pending_push", []).append((user_id, user.telegram_chat_id, user.lang, tpl, vars or {}, link))


@event.listens_for(SessionLocal, "after_commit")
def _after_commit(session: Session):
    pushes = session.info.pop("pending_push", [])
    if not pushes:
        return
    for user_id, chat_id, lang, tpl, vars, link in pushes:
        hub.push_user(user_id, {"type": "notification"})
        if chat_id:
            fake = User(lang=lang)
            text, btn = telegram.notification_text(fake, tpl, vars, link)
            telegram.send_message(chat_id, text, btn)


@event.listens_for(SessionLocal, "after_rollback")
def _after_rollback(session: Session):
    session.info.pop("pending_push", None)


def unread_count(db: Session, user_id: int) -> int:
    return db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user_id, Notification.read.is_(False))) or 0
