"""Fon vazifalari (har daqiqada):
  • o'yindan REMINDER_HOURS soat oldin ishtirokchilarga eslatma;
  • "har hafta takrorlanadi" belgili o'yin tugagach keyingi haftaga avtomatik nusxa yaratish;
  • muddati o'tgan parol tiklash tokenlarini tozalash."""
import asyncio
import logging
from datetime import timedelta

from sqlalchemy import delete, select

from ..config import settings
from ..database import SessionLocal
from ..models import Game, PasswordReset
from .notify import notify
from .stats import aware, game_status, now_utc

log = logging.getLogger("sporttop.scheduler")


def send_reminders(db) -> int:
    now = now_utc()
    soon = now + timedelta(hours=settings.reminder_hours)
    games = db.scalars(select(Game).where(Game.reminded.is_(False), Game.status == "open",
                                          Game.starts_at > now, Game.starts_at <= soon)).all()
    for g in games:
        for uid in {g.organizer_id, *g.participant_ids}:
            notify(db, uid, "reminder", "Eslatma: \"{title}\" o'yini yaqinlashmoqda", f"game.html?id={g.id}", {"title": g.title})
        g.reminded = True
    return len(games)


def roll_recurring(db) -> int:
    now = now_utc()
    games = db.scalars(select(Game).where(Game.recurring.is_(True), Game.next_created.is_(False),
                                          Game.status != "cancelled", Game.starts_at < now)).all()
    created = 0
    for g in games:
        if game_status(g, now) != "finished":
            continue
        start = aware(g.starts_at)
        while start <= now:
            start += timedelta(days=7)
        copy = Game(organizer_id=g.organizer_id, sport_id=g.sport_id, title=g.title, description=g.description,
                    starts_at=start, duration=g.duration, district_id=g.district_id, address=g.address, lat=g.lat, lng=g.lng,
                    needed=g.needed, level=g.level, price=g.price, positions=g.positions, recurring=True, image_id=g.image_id)
        db.add(copy)
        db.flush()
        g.next_created = True
        notify(db, g.organizer_id, "new_game", "Takroriy o'yin keyingi haftaga avtomatik e'lon qilindi: \"{title}\"",
               f"game.html?id={copy.id}", {"title": g.title})
        created += 1
    return created


def tick():
    db = SessionLocal()
    try:
        r, c = send_reminders(db), roll_recurring(db)
        db.execute(delete(PasswordReset).where(PasswordReset.expires_at < now_utc()))
        db.commit()
        if r or c:
            log.info("Eslatmalar: %s ta o'yin, takroriy: %s ta yangi o'yin", r, c)
    except Exception:  # noqa: BLE001
        db.rollback()
        log.exception("Rejalashtiruvchi xatosi")
    finally:
        db.close()


async def scheduler_loop(interval: int = 60):
    while True:
        await asyncio.to_thread(tick)
        await asyncio.sleep(interval)
