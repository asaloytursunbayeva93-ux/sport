"""Tizim: rasm, xarita plitkalari proksisi, WebSocket, Telegram webhook, admin eksport, demo tiklash, health."""
import asyncio
import csv
import io
import logging

import httpx
from fastapi import APIRouter, Depends, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..constants import DISTRICT_BY_ID
from ..database import SessionLocal, get_db
from ..errors import ApiError
from ..models import Game, Media, User
from ..security import require_role, user_from_token
from ..services import telegram
from ..services.realtime import hub
from ..services.stats import TZ, aware, game_status, user_stats

router = APIRouter(tags=["system"])
log = logging.getLogger("sporttop")


@router.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(select(1))
    return {"status": "ok", "telegram": telegram.enabled(), "smtp": bool(settings.smtp_host)}


# ---------------------------------------------------------------- rasmlar
@router.get("/api/media/{media_id}")
def get_media(media_id: int, db: Session = Depends(get_db)):
    m = db.get(Media, media_id)
    if not m:
        raise ApiError("Topilmadi", 404)
    return Response(m.data, media_type=m.mime, headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ---------------------------------------------------------------- xarita plitkalari
_tile_client: httpx.AsyncClient | None = None
TILE_SOURCES = [
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
]


@router.get("/api/tiles/{z}/{x}/{y}.png")
async def tile(z: int, x: int, y: int):
    """OSM plitkalarini server orqali beradi: diskda keshlaydi va OSM siyosatiga mos User-Agent yuboradi.
    OSM rad etsa (403 va h.k.), zaxira manbadan olinadi."""
    global _tile_client
    if not (0 <= z <= 19 and 0 <= x < 2 ** z and 0 <= y < 2 ** z):
        raise ApiError("Noto'g'ri plitka", 400)
    path = settings.tile_cache_dir / str(z) / str(x) / f"{y}.png"
    if path.exists():
        return Response(path.read_bytes(), media_type="image/png", headers={"Cache-Control": "public, max-age=604800"})
    if _tile_client is None:
        ua = f"SportTop/1.0 (+{settings.public_url}; {settings.tile_contact})"
        _tile_client = httpx.AsyncClient(timeout=10, headers={"User-Agent": ua, "Referer": settings.public_url})
    for src in TILE_SOURCES:
        try:
            r = await _tile_client.get(src.format(z=z, x=x, y=y))
            if r.status_code == 200 and r.headers.get("content-type", "").startswith("image/"):
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(r.content)
                return Response(r.content, media_type=r.headers["content-type"], headers={"Cache-Control": "public, max-age=604800"})
        except httpx.HTTPError as e:
            log.debug("Plitka manbasi ishlamadi %s: %s", src, e)
    raise ApiError("Xarita plitkasi olinmadi", 502)


# ---------------------------------------------------------------- WebSocket
@router.websocket("/api/ws")
async def websocket(ws: WebSocket, token: str = ""):
    """Bitta ulanish: foydalanuvchi bildirishnomalari + obuna bo'lingan o'yin chatlari.
    Mijoz yuboradi: {"type":"subscribe","gameId":5} / {"type":"unsubscribe","gameId":5}"""
    def auth():
        db = SessionLocal()
        try:
            u = user_from_token(db, token)
            return (u.id, u.role) if u else None
        finally:
            db.close()
    who = await asyncio.to_thread(auth)
    if not who:
        await ws.close(code=4401)
        return
    uid, role = who
    await hub.connect(ws, uid)
    try:
        while True:
            msg = await ws.receive_json()
            gid = int(msg.get("gameId") or 0)
            if msg.get("type") == "subscribe" and gid:
                def allowed():
                    db = SessionLocal()
                    try:
                        g = db.get(Game, gid)
                        return bool(g) and (role == "admin" or g.organizer_id == uid or uid in g.participant_ids)
                    finally:
                        db.close()
                if await asyncio.to_thread(allowed):
                    hub.join(ws, gid)
            elif msg.get("type") == "unsubscribe" and gid:
                hub.leave(ws, gid)
            elif msg.get("type") == "ping":
                await ws.send_json({"type": "pong"})
    except (WebSocketDisconnect, RuntimeError, ValueError):
        pass
    finally:
        hub.disconnect(ws, uid)


# ---------------------------------------------------------------- Telegram webhook (production)
@router.post("/api/telegram/webhook/{secret}")
async def telegram_webhook(secret: str, request: Request):
    if not settings.telegram_webhook_secret or secret != settings.telegram_webhook_secret:
        raise ApiError("Ruxsat yo'q", 403)
    update = await request.json()
    await asyncio.to_thread(telegram.handle_update, update)
    return {"ok": True}


# ---------------------------------------------------------------- admin: eksport va demo
def _csv(rows: list[list], name: str) -> StreamingResponse:
    buf = io.StringIO()
    buf.write("﻿")                     # Excel o'zbek/rus harflarini to'g'ri ochishi uchun
    csv.writer(buf, delimiter=";").writerows(rows)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/api/admin/export/users.csv")
def export_users(_: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    rows = [["ID", "Ism", "Email", "Telefon", "Rol", "Tuman", "Reyting", "Ishonchlilik", "Bloklangan", "Ro'yxatdan o'tgan"]]
    for u in db.scalars(select(User).order_by(User.id)):
        s = user_stats(db, u)
        rows.append([u.id, u.name, u.email, u.phone, u.role, DISTRICT_BY_ID.get(u.district_id, {}).get("name", ""),
                     s["rating"], s["reliability"], "ha" if u.blocked else "yo'q", aware(u.created_at).astimezone(TZ).strftime("%d.%m.%Y")])
    return _csv(rows, "sporttop-users.csv")


@router.get("/api/admin/export/games.csv")
def export_games(_: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    rows = [["ID", "Sarlavha", "Sport", "Sana", "Tuman", "Manzil", "O'yinchilar", "Kerak", "Narx", "Holat", "Tashkilotchi"]]
    for g in db.scalars(select(Game).order_by(Game.starts_at.desc())):
        rows.append([g.id, g.title, g.sport.name_uz, aware(g.starts_at).astimezone(TZ).strftime("%d.%m.%Y %H:%M"),
                     DISTRICT_BY_ID.get(g.district_id, {}).get("name", ""), g.address, len(g.participants), g.needed, g.price,
                     game_status(g), g.organizer.name])
    return _csv(rows, "sporttop-games.csv")


@router.post("/api/demo/reset")
def demo_reset():
    """Demo ma'lumotlarni qayta yaratish. Faqat DEMO_MODE=true bo'lganda ishlaydi (production'da o'chiring!)."""
    if not settings.demo_mode:
        raise ApiError("Demo rejim o'chirilgan", 403)
    from ..seed import reset_and_seed
    reset_and_seed()
    return {"ok": True}
