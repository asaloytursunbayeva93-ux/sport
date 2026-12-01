"""Statistika: bosh sahifa, kabinetlar, admin panel, reyting jadvali."""
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..constants import DISTRICTS
from ..database import get_db
from ..models import Game, GameParticipant, Invitation, JoinRequest, Message, Report, Review, Sport, User
from ..security import optional_user, require_role
from ..serializers import sport_out, user_full
from ..services.stats import TZ, aware, game_status, now_utc, user_rating, user_stats

router = APIRouter(prefix="/api/stats", tags=["stats"])


def months_back(n: int) -> list[tuple[int, int]]:
    d = now_utc().astimezone(TZ)
    y, m = d.year, d.month
    out = []
    for _ in range(n):
        out.append((y, m))
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out[::-1]


def ym(dt) -> tuple[int, int]:
    loc = aware(dt).astimezone(TZ)
    return loc.year, loc.month


@router.get("/public")
def public_stats(db: Session = Depends(get_db)):
    games = db.scalars(select(Game)).all()
    st = {g.id: game_status(g) for g in games}
    active = [g for g in games if st[g.id] in ("open", "full")]
    return {
        "players": db.scalar(select(func.count(User.id)).where(User.role == "player")),
        "organizers": db.scalar(select(func.count(User.id)).where(User.role == "organizer")),
        "games": len(games), "upcoming": len(active), "played": sum(1 for v in st.values() if v == "finished"),
        "sportsCount": db.scalar(select(func.count(Sport.id))),
        "perSport": [{**sport_out(s), "count": sum(1 for g in active if g.sport_id == s.id)} for s in db.scalars(select(Sport).order_by(Sport.id))],
    }


@router.get("/admin")
def admin_stats(_: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    users = db.scalars(select(User)).all()
    games = db.scalars(select(Game)).all()
    st = {g.id: game_status(g) for g in games}
    reqs = db.scalars(select(JoinRequest.status)).all()
    decided = [r for r in reqs if r != "pending"]
    avg = db.scalar(select(func.avg(Review.rating)))
    today = now_utc().astimezone(TZ).date()
    days = [today + timedelta(days=i) for i in range(14)]
    return {
        "users": len(users), "players": sum(u.role == "player" for u in users), "organizers": sum(u.role == "organizer" for u in users),
        "blocked": sum(u.blocked for u in users), "games": len(games),
        "active": sum(v in ("open", "full") for v in st.values()), "finished": sum(v == "finished" for v in st.values()),
        "cancelled": sum(v == "cancelled" for v in st.values()), "requests": len(reqs),
        "acceptRate": round(sum(r == "accepted" for r in decided) / len(decided) * 100) if decided else 0,
        "openReports": db.scalar(select(func.count(Report.id)).where(Report.status == "open")),
        "messages": db.scalar(select(func.count(Message.id))), "reviews": db.scalar(select(func.count(Review.id))),
        "avgRating": f"{avg:.1f}" if avg else "—",
        "perSport": [{"label": s.name_uz, "emoji": s.emoji, "color": s.color, "value": sum(g.sport_id == s.id for g in games)}
                     for s in db.scalars(select(Sport).order_by(Sport.id))],
        "perDistrict": [x for x in ({"label": d["name"], "value": sum(g.district_id == d["id"] for g in games)} for d in DISTRICTS) if x["value"]],
        "registrations": [{"month": f"{y}-{m:02d}", "players": sum(u.role == "player" and ym(u.created_at) == (y, m) for u in users),
                           "organizers": sum(u.role == "organizer" and ym(u.created_at) == (y, m) for u in users)} for y, m in months_back(6)],
        "upcomingDays": [{"label": f"{d.day}.{d.month:02d}", "value": sum(1 for g in games if g.status != "cancelled" and aware(g.starts_at).astimezone(TZ).date() == d)} for d in days],
    }


@router.get("/organizer")
def organizer_stats(me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    mine = db.scalars(select(Game).where(Game.organizer_id == me.id)).all()
    st = {g.id: game_status(g) for g in mine}
    ids = [g.id for g in mine] or [0]
    return {
        "total": len(mine), "active": sum(v in ("open", "full", "live") for v in st.values()),
        "finished": sum(v == "finished" for v in st.values()),
        "participants": sum(len(g.participants) for g in mine),
        "pending": db.scalar(select(func.count(JoinRequest.id)).where(JoinRequest.status == "pending", JoinRequest.game_id.in_(ids))),
        "fillRate": round(sum(min(1, len(g.participants) / g.needed) for g in mine) / len(mine) * 100) if mine else 0,
        "views": sum(g.views for g in mine), "rating": user_rating(db, me.id),
        "monthly": [{"month": f"{y}-{m:02d}", "games": sum(ym(g.starts_at) == (y, m) for g in mine),
                     "players": sum(len(g.participants) for g in mine if ym(g.starts_at) == (y, m))} for y, m in months_back(6)],
    }


@router.get("/player")
def player_stats(me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    mine = db.scalars(select(Game).join(GameParticipant, GameParticipant.game_id == Game.id).where(GameParticipant.user_id == me.id)).unique().all()
    sports = db.scalars(select(Sport).order_by(Sport.id)).all()
    return {
        **user_stats(db, me),
        "perSport": [x for x in ({"label": s.name_uz, "color": s.color, "value": sum(g.sport_id == s.id for g in mine)} for s in sports) if x["value"]],
        "monthly": [{"month": f"{y}-{m:02d}", "value": sum(ym(g.starts_at) == (y, m) for g in mine)} for y, m in months_back(6)],
        "pendingRequests": db.scalar(select(func.count(JoinRequest.id)).where(JoinRequest.player_id == me.id, JoinRequest.status == "pending")),
        "pendingInvites": db.scalar(select(func.count(Invitation.id)).where(Invitation.player_id == me.id, Invitation.status == "pending")),
    }


@router.get("/leaderboard")
def leaderboard(type: str = "rating", sport_id: int | None = None, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    role = "organizer" if type == "organizers" else "player"
    users = db.scalars(select(User).where(User.role == role, User.blocked.is_(False))).all()
    if sport_id:
        users = [u for u in users if sport_id in (u.sports or [])]
    full = [user_full(db, u, viewer) for u in users]
    keys = {
        "rating": lambda u: (-u["stats"]["rating"], -u["stats"]["reviews"]),
        "games": lambda u: (-u["stats"]["played"], -u["stats"]["rating"]),
        "reliability": lambda u: (-u["stats"]["reliability"], -u["stats"]["attended"]),
        "organizers": lambda u: (-u["stats"]["organized"], -u["stats"]["rating"]),
    }
    full.sort(key=keys.get(type, keys["rating"]))
    return full[:20]
