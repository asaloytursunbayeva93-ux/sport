"""Telegram bot: akkauntni bog'lash va bildirishnomalarni yuborish.
Bot Telegram Bot API orqali to'g'ridan-to'g'ri ishlaydi (qo'shimcha kutubxonasiz)."""
import asyncio
import logging
import secrets
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import httpx
from sqlalchemy import select

from ..config import settings
from ..database import SessionLocal
from ..models import Game, GameParticipant, User
from .i18n import tr

log = logging.getLogger("sporttop.telegram")
_pool = ThreadPoolExecutor(max_workers=4)
API = "https://api.telegram.org/bot{token}/{method}"


def enabled() -> bool:
    return bool(settings.telegram_bot_token)


def _call(method: str, **params):
    r = httpx.post(API.format(token=settings.telegram_bot_token, method=method), json=params, timeout=15)
    data = r.json()
    if not data.get("ok"):
        log.warning("Telegram %s xatosi: %s", method, data)
    return data


def send_message(chat_id: int, text: str, button: tuple[str, str] | None = None):
    """Fon oqimida yuboradi — API javobini kutib turmaydi."""
    if not enabled():
        return
    params = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    if button and button[1].startswith("https://"):   # Telegram faqat https havolani tugma qiladi
        params["reply_markup"] = {"inline_keyboard": [[{"text": button[0], "url": button[1]}]]}
    _pool.submit(lambda: _safe(_call, "sendMessage", **params))


def _safe(fn, *a, **kw):
    try:
        return fn(*a, **kw)
    except Exception as e:  # noqa: BLE001
        log.error("Telegram so'rovi bajarilmadi: %s", e)


def new_link_code(user: User) -> str:
    user.telegram_link_code = secrets.token_urlsafe(12)
    return user.telegram_link_code


def deep_link(code: str) -> str:
    return f"https://t.me/{settings.telegram_bot_username}?start={code}"


def notification_text(user: User, tpl: str, vars: dict, link: str) -> tuple[str, tuple[str, str] | None]:
    from html import escape
    text = "🏆 <b>SportTop</b>\n" + escape(tr(tpl, user.lang, vars))
    url = f"{settings.public_url.rstrip('/')}/{link}" if link else ""
    return text, ((tr("Batafsil", user.lang), url) if url else None)


# ------------------------------------------------------------------ bot buyruqlari
def handle_update(update: dict):
    msg = update.get("message") or {}
    text = (msg.get("text") or "").strip()
    chat_id = (msg.get("chat") or {}).get("id")
    if not chat_id or not text:
        return
    username = (msg.get("from") or {}).get("username")
    db = SessionLocal()
    try:
        if text.startswith("/start"):
            code = text[6:].strip()
            user = db.scalar(select(User).where(User.telegram_link_code == code)) if code else None
            if not user:
                _call("sendMessage", chat_id=chat_id, text=(
                    "👋 SportTop botiga xush kelibsiz!\n\nAkkauntingizni bog'lash uchun saytda "
                    "Sozlamalar → Telegram bot bo'limidagi «Botni ulash» tugmasini bosing."))
                return
            user.telegram_chat_id, user.telegram_link_code = chat_id, None
            if username:
                user.telegram = "@" + username
            from .notify import notify
            notify(db, user.id, "telegram", "Telegram bot muvaffaqiyatli ulandi! Endi bildirishnomalar Telegram'ga ham keladi.", "settings.html")
            db.commit()
            _call("sendMessage", chat_id=chat_id, text=f"✅ {tr('Telegram bot ulandi! ✅', user.lang)}\n{user.name}")
        elif text.startswith("/stop"):
            user = db.scalar(select(User).where(User.telegram_chat_id == chat_id))
            if user:
                user.telegram_chat_id = None
                db.commit()
            _call("sendMessage", chat_id=chat_id, text="🔕 Bildirishnomalar o'chirildi. Qayta yoqish uchun saytdan botni ulang.")
        elif text.startswith("/games") or text.startswith("/mygames"):
            user = db.scalar(select(User).where(User.telegram_chat_id == chat_id))
            if not user:
                _call("sendMessage", chat_id=chat_id, text="Avval akkauntingizni bog'lang.")
                return
            from .stats import TZ, game_status
            games = db.scalars(select(Game).outerjoin(GameParticipant, GameParticipant.game_id == Game.id)
                               .where((GameParticipant.user_id == user.id) | (Game.organizer_id == user.id))
                               .order_by(Game.starts_at).distinct()).all()
            games = [g for g in games if game_status(g) in ("open", "full", "live")][:10]
            if not games:
                _call("sendMessage", chat_id=chat_id, text="📭 Kelgusi o'yinlaringiz yo'q.")
                return
            lines = [f"{g.sport.emoji} <b>{g.title}</b>\n   {g.starts_at.astimezone(TZ):%d.%m %H:%M} · {g.address}" for g in games]
            _call("sendMessage", chat_id=chat_id, parse_mode="HTML", text="📅 Kelgusi o'yinlaringiz:\n\n" + "\n".join(lines))
        else:
            _call("sendMessage", chat_id=chat_id, text="Buyruqlar:\n/games — kelgusi o'yinlarim\n/stop — bildirishnomalarni o'chirish")
    finally:
        db.close()


async def polling_loop():
    """Webhooksiz rejim: getUpdates orqali yangi xabarlarni olish (lokal ishlab chiqish uchun qulay)."""
    if not enabled():
        return
    log.info("Telegram bot polling rejimida ishga tushdi (@%s)", settings.telegram_bot_username)
    offset = None
    async with httpx.AsyncClient(timeout=40) as client:
        await client.post(API.format(token=settings.telegram_bot_token, method="deleteWebhook"))
        while True:
            try:
                r = await client.post(API.format(token=settings.telegram_bot_token, method="getUpdates"),
                                      json={"timeout": 25, "offset": offset, "allowed_updates": ["message"]})
                for upd in r.json().get("result", []):
                    offset = upd["update_id"] + 1
                    await asyncio.to_thread(_safe, handle_update, upd)
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001
                log.warning("Telegram polling xatosi: %s", e)
                await asyncio.sleep(5)


def set_webhook():
    url = f"{settings.public_url.rstrip('/')}/api/telegram/webhook/{settings.telegram_webhook_secret}"
    return _safe(_call, "setWebhook", url=url, allowed_updates=["message"])
