"""Model → JSON (frontend kutgan camelCase ko'rinishida)."""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .constants import DISTRICT_BY_ID
from .models import Favorite, Game, Invitation, JoinRequest, Sport, User
from .services.stats import aware, game_status, haversine, user_rating, user_stats


def iso(dt: datetime | None) -> str | None:
    return aware(dt).astimezone(timezone.utc).isoformat().replace("+00:00", "Z") if dt else None


def media_url(media_id: int | None) -> str | None:
    return f"/api/media/{media_id}" if media_id else None


def sport_out(s: Sport) -> dict:
    return {"id": s.id, "key": s.key, "name": {"uz": s.name_uz, "ru": s.name_ru, "en": s.name_en},
            "emoji": s.emoji, "color": s.color, "positions": s.positions or []}


def user_public(u: User | None, viewer: User | None = None) -> dict | None:
    if not u:
        return None
    me_or_admin = viewer is not None and (viewer.id == u.id or viewer.role == "admin")
    return {
        "id": u.id, "name": u.name, "role": u.role,
        "email": u.email if me_or_admin else None,
        "phone": u.phone if viewer is not None else "",
        "districtId": u.district_id, "sports": u.sports or [], "level": u.level, "position": u.position or "",
        "bio": u.bio or "", "telegram": u.telegram or "", "telegramLinked": u.telegram_linked,
        "avatar": media_url(u.avatar_id), "avatarColor": u.avatar_color, "availability": u.availability or {},
        "lang": u.lang, "blocked": u.blocked, "createdAt": iso(u.created_at), "lastSeen": iso(u.last_seen),
    }


def user_full(db: Session, u: User, viewer: User | None = None) -> dict:
    return {**user_public(u, viewer), "district": DISTRICT_BY_ID.get(u.district_id), "stats": user_stats(db, u)}


class ViewerCtx:
    """Ro'yxatdagi har bir o'yin uchun qayta-qayta so'rov yubormaslik uchun oldindan yuklangan ma'lumotlar."""
    def __init__(self, db: Session, viewer: User | None):
        self.db, self.viewer = db, viewer
        self.favs: set[int] = set()
        self.requests: dict[int, JoinRequest] = {}
        self.invites: dict[int, Invitation] = {}
        self._ratings: dict[int, float] = {}
        if viewer:
            self.favs = set(db.scalars(select(Favorite.game_id).where(Favorite.user_id == viewer.id)))
            for r in db.scalars(select(JoinRequest).where(JoinRequest.player_id == viewer.id).order_by(JoinRequest.id)):
                self.requests[r.game_id] = r                     # eng oxirgisi qoladi
            for i in db.scalars(select(Invitation).where(Invitation.player_id == viewer.id, Invitation.status == "pending")):
                self.invites[i.game_id] = i

    def rating(self, uid: int) -> float:
        if uid not in self._ratings:
            self._ratings[uid] = user_rating(self.db, uid)["avg"]
        return self._ratings[uid]


def request_out(r: JoinRequest) -> dict:
    return {"id": r.id, "gameId": r.game_id, "playerId": r.player_id, "status": r.status, "message": r.message, "createdAt": iso(r.created_at)}


def invitation_out(i: Invitation) -> dict:
    return {"id": i.id, "gameId": i.game_id, "organizerId": i.organizer_id, "playerId": i.player_id, "status": i.status, "createdAt": iso(i.created_at)}


def game_out(g: Game, ctx: ViewerCtx, near: tuple[float, float] | None = None) -> dict:
    v = ctx.viewer
    pids = g.participant_ids
    out = {
        "id": g.id, "organizerId": g.organizer_id, "sportId": g.sport_id, "title": g.title, "description": g.description,
        "startsAt": iso(g.starts_at), "duration": g.duration, "districtId": g.district_id, "address": g.address,
        "lat": g.lat, "lng": g.lng, "needed": g.needed, "level": g.level, "price": g.price, "positions": g.positions or [],
        "recurring": g.recurring, "status": game_status(g), "participants": pids,
        "noShowIds": [p.user_id for p in g.participants if p.no_show], "createdAt": iso(g.created_at), "views": g.views,
        "image": media_url(g.image_id), "sport": sport_out(g.sport), "district": DISTRICT_BY_ID.get(g.district_id),
        "organizer": user_public(g.organizer, v), "joined": len(pids), "spotsLeft": max(0, g.needed - len(pids)),
        "organizerRating": ctx.rating(g.organizer_id),
    }
    if near:
        out["distance"] = haversine(near[0], near[1], g.lat, g.lng)
    if v:
        req = ctx.requests.get(g.id)
        inv = ctx.invites.get(g.id)
        out.update({"isMine": g.organizer_id == v.id, "isParticipant": v.id in pids, "isFavorite": g.id in ctx.favs,
                    "myRequest": request_out(req) if req else None, "myInvitation": invitation_out(inv) if inv else None})
    return out
