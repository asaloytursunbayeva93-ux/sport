"""Qo'shilish so'rovlari (o'yinchi → tashkilotchi) va takliflar (tashkilotchi → o'yinchi)."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..errors import ApiError
from ..models import Game, GameParticipant, Invitation, JoinRequest, User
from ..schemas import InviteIn, RequestIn, RespondIn
from ..security import require_role
from ..serializers import ViewerCtx, game_out, invitation_out, request_out, user_full, user_public
from ..services.notify import notify
from ..services.stats import game_status
from .games import get_game

router = APIRouter(prefix="/api", tags=["requests"])


# ---------------------------------------------------------------- so'rovlar
@router.post("/requests")
def create_request(data: RequestIn, me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    g = db.get(Game, data.game_id)
    if not g:
        raise ApiError("O'yin topilmadi", 404)
    st = game_status(g)
    if st != "open":
        raise ApiError("Afsuski, bo'sh joy qolmadi" if st == "full" else "Bu o'yinga endi qo'shilib bo'lmaydi")
    if me.id in g.participant_ids:
        raise ApiError("Siz allaqachon ishtirokchisiz")
    if db.scalar(select(JoinRequest).where(JoinRequest.game_id == g.id, JoinRequest.player_id == me.id, JoinRequest.status == "pending")):
        raise ApiError("So'rov allaqachon yuborilgan")
    r = JoinRequest(game_id=g.id, player_id=me.id, message=data.message)
    db.add(r)
    notify(db, g.organizer_id, "request", "{name} \"{title}\" o'yiniga qo'shilish so'rovini yubordi", "organizer.html#requests",
           {"name": me.name, "title": g.title})
    db.commit()
    return request_out(r)


@router.delete("/requests/{req_id}")
def cancel_request(req_id: int, me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    r = db.get(JoinRequest, req_id)
    if not r or r.player_id != me.id:
        raise ApiError("Ruxsat yo'q", 403)
    db.delete(r)
    db.commit()
    return {"ok": True}


@router.get("/requests/incoming")
def incoming_requests(status: str = "", me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    stmt = select(JoinRequest).join(Game, Game.id == JoinRequest.game_id).where(Game.organizer_id == me.id)
    if status:
        stmt = stmt.where(JoinRequest.status == status)
    ctx = ViewerCtx(db, me)
    out = []
    for r in db.scalars(stmt.order_by(JoinRequest.created_at.desc())):
        out.append({**request_out(r), "game": game_out(db.get(Game, r.game_id), ctx), "player": user_full(db, db.get(User, r.player_id), me)})
    return out


@router.get("/requests/mine")
def my_requests(me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    ctx = ViewerCtx(db, me)
    rows = db.scalars(select(JoinRequest).where(JoinRequest.player_id == me.id).order_by(JoinRequest.created_at.desc())).all()
    return [{**request_out(r), "game": game_out(db.get(Game, r.game_id), ctx)} for r in rows]


@router.post("/requests/{req_id}/respond")
def respond_request(req_id: int, data: RespondIn, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    r = db.get(JoinRequest, req_id)
    if not r:
        raise ApiError("Topilmadi", 404)
    g = db.get(Game, r.game_id)
    if g.organizer_id != me.id:
        raise ApiError("Ruxsat yo'q", 403)
    if r.status != "pending":
        raise ApiError("So'rov allaqachon ko'rib chiqilgan")
    if data.accept:
        if len(g.participants) >= g.needed:
            raise ApiError("Bo'sh joy qolmagan. Avval o'yinchilar sonini oshiring.")
        g.participants.append(GameParticipant(game_id=g.id, user_id=r.player_id))
        r.status = "accepted"
        notify(db, r.player_id, "accepted", "🎉 So'rovingiz qabul qilindi: \"{title}\"", f"game.html?id={g.id}", {"title": g.title})
        if len(g.participants) >= g.needed:
            notify(db, me.id, "full", "\"{title}\" o'yini to'liq yig'ildi! ✅", f"game.html?id={g.id}", {"title": g.title})
    else:
        r.status = "rejected"
        notify(db, r.player_id, "rejected", "So'rovingiz rad etildi: \"{title}\"", "games.html", {"title": g.title})
    db.commit()
    return request_out(r)


# ---------------------------------------------------------------- takliflar
@router.post("/invitations")
def create_invitation(data: InviteIn, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    g = get_game(db, data.game_id)
    if g.organizer_id != me.id:
        raise ApiError("Ruxsat yo'q", 403)
    player = db.get(User, data.player_id)
    if not player or player.role != "player" or player.blocked:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    if player.id in g.participant_ids:
        raise ApiError("Bu o'yinchi allaqachon tarkibda")
    if db.scalar(select(Invitation).where(Invitation.game_id == g.id, Invitation.player_id == player.id, Invitation.status == "pending")):
        raise ApiError("Taklif allaqachon yuborilgan")
    inv = Invitation(game_id=g.id, organizer_id=me.id, player_id=player.id)
    db.add(inv)
    notify(db, player.id, "invite", "{name} sizni \"{title}\" o'yiniga taklif qildi", "player.html#invites", {"name": me.name, "title": g.title})
    db.commit()
    return invitation_out(inv)


@router.get("/invitations/incoming")
def incoming_invitations(me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    ctx = ViewerCtx(db, me)
    rows = db.scalars(select(Invitation).where(Invitation.player_id == me.id).order_by(Invitation.created_at.desc())).all()
    return [{**invitation_out(i), "game": game_out(db.get(Game, i.game_id), ctx), "organizer": user_public(db.get(User, i.organizer_id), me)} for i in rows]


@router.get("/invitations/sent")
def sent_invitations(me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    ctx = ViewerCtx(db, me)
    rows = db.scalars(select(Invitation).where(Invitation.organizer_id == me.id).order_by(Invitation.created_at.desc())).all()
    return [{**invitation_out(i), "game": game_out(db.get(Game, i.game_id), ctx), "player": user_public(db.get(User, i.player_id), me)} for i in rows]


@router.post("/invitations/{inv_id}/respond")
def respond_invitation(inv_id: int, data: RespondIn, me: User = Depends(require_role("player")), db: Session = Depends(get_db)):
    inv = db.get(Invitation, inv_id)
    if not inv or inv.player_id != me.id:
        raise ApiError("Ruxsat yo'q", 403)
    if inv.status != "pending":
        raise ApiError("So'rov allaqachon ko'rib chiqilgan")
    g = db.get(Game, inv.game_id)
    if data.accept:
        if game_status(g) != "open":
            raise ApiError("Bu o'yinda endi joy yo'q")
        if me.id not in g.participant_ids:
            g.participants.append(GameParticipant(game_id=g.id, user_id=me.id))
        inv.status = "accepted"
        notify(db, inv.organizer_id, "accepted", "{name} taklifingizni qabul qildi: \"{title}\"", f"game.html?id={g.id}", {"name": me.name, "title": g.title})
    else:
        inv.status = "declined"
        notify(db, inv.organizer_id, "rejected", "{name} taklifingizni rad etdi: \"{title}\"", "organizer.html#invites", {"name": me.name, "title": g.title})
    db.commit()
    return invitation_out(inv)


@router.delete("/invitations/{inv_id}")
def cancel_invitation(inv_id: int, me: User = Depends(require_role("organizer")), db: Session = Depends(get_db)):
    inv = db.get(Invitation, inv_id)
    if not inv or inv.organizer_id != me.id:
        raise ApiError("Ruxsat yo'q", 403)
    db.delete(inv)
    db.commit()
    return {"ok": True}
