"""Hisoblanadigan ko'rsatkichlar: o'yin holati, reyting, ishonchlilik, yutuqlar."""
import math
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..constants import BADGES
from ..models import Game, GameParticipant, Message, Review, User

TZ = ZoneInfo(settings.timezone)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: datetime) -> datetime:
    """SQLite vaqt zonasini saqlamaydi — UTC deb hisoblaymiz."""
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def game_status(g: Game, now: datetime | None = None) -> str:
    """open | full | live | finished | cancelled"""
    if g.status == "cancelled":
        return "cancelled"
    now = now or now_utc()
    start = aware(g.starts_at)
    if start + timedelta(minutes=g.duration) < now:
        return "finished"
    if start < now:
        return "live"
    return "full" if len(g.participants) >= g.needed else "open"


def haversine(a_lat, a_lng, b_lat, b_lng) -> float:
    r = 6371.0
    d_lat, d_lng = math.radians(b_lat - a_lat), math.radians(b_lng - a_lng)
    h = math.sin(d_lat / 2) ** 2 + math.cos(math.radians(a_lat)) * math.cos(math.radians(b_lat)) * math.sin(d_lng / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def local_slot(dt: datetime) -> tuple[str, str | None]:
    """O'yin vaqti → (hafta kuni kaliti, kun vaqti kaliti) Toshkent vaqti bo'yicha."""
    from ..constants import DAYS, TIME_SLOTS
    loc = aware(dt).astimezone(TZ)
    slot = next((k for k, (a, b) in TIME_SLOTS.items() if a <= loc.hour < b), None)
    return DAYS[loc.weekday()], slot


def user_rating(db: Session, user_id: int) -> dict:
    avg, cnt = db.execute(select(func.avg(Review.rating), func.count(Review.id)).where(Review.to_id == user_id)).one()
    return {"avg": round(float(avg), 1) if avg else 0, "count": int(cnt or 0)}


def user_stats(db: Session, u: User) -> dict:
    now = now_utc()
    rows = db.execute(select(Game, GameParticipant.no_show).join(GameParticipant, GameParticipant.game_id == Game.id)
                      .where(GameParticipant.user_id == u.id)).all()
    attended = [(g, ns) for g, ns in rows if game_status(g, now) == "finished"]
    no_shows = sum(1 for _, ns in attended if ns)
    played = len(attended) - no_shows
    organized = db.scalar(select(func.count(Game.id)).where(Game.organizer_id == u.id)) or 0
    upcoming_ids = {g.id for g, _ in rows if game_status(g, now) in ("open", "full", "live")}
    for g in db.scalars(select(Game).where(Game.organizer_id == u.id, Game.starts_at > now - timedelta(hours=6))):
        if game_status(g, now) in ("open", "full", "live"):
            upcoming_ids.add(g.id)
    reliability = round(played / len(attended) * 100) if attended else 100
    rating = user_rating(db, u.id)
    early = any(aware(g.starts_at).astimezone(TZ).hour < 9 for g, _ in attended)
    msgs = db.scalar(select(func.count(Message.id)).where(Message.user_id == u.id)) or 0
    s = {"played": played, "attended": len(attended), "noShows": no_shows, "organized": organized,
         "upcoming": len(upcoming_ids), "reliability": reliability, "rating": rating["avg"], "reviews": rating["count"],
         "early": early, "msgs": msgs}
    tests = {
        "first": s["played"] >= 1, "five": s["played"] >= 5, "ten": s["played"] >= 10,
        "reliable": s["attended"] >= 3 and s["reliability"] >= 95, "star": s["reviews"] >= 3 and s["rating"] >= 4.5,
        "org": s["organized"] >= 5, "multi": len(u.sports or []) >= 3, "early": s["early"], "social": s["msgs"] >= 5,
    }
    s["badges"] = [{"key": k, "emoji": e, "name": n, "desc": d, "earned": bool(tests[k])} for k, e, n, d in BADGES]
    return s
