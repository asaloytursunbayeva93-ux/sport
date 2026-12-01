"""Barmoq izi / Face ID bilan kirish (WebAuthn, "passkey").

Ishlash tartibi:
  1) Foydalanuvchi parol bilan kirgach, Sozlamalar → Xavfsizlik'da qurilmani qo'shadi:
     /register/options → brauzer navigator.credentials.create() → /register/verify.
     Serverda faqat ochiq kalit (public key) saqlanadi — barmoq izi qurilmadan chiqmaydi.
  2) Keyingi safar kirish sahifasida "Barmoq izi bilan kirish":
     /login/options → navigator.credentials.get() → /login/verify → JWT token.
Challenge (tasodifiy so'rov) 5 daqiqalik imzolangan "state" token ichida qaytariladi va bir marta ishlatiladi.
"""
import json
import time
from urllib.parse import urlparse

import jwt
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from webauthn import (generate_authentication_options, generate_registration_options, options_to_json,
                      verify_authentication_response, verify_registration_response)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (AuthenticatorSelectionCriteria, PublicKeyCredentialDescriptor,
                                      ResidentKeyRequirement, UserVerificationRequirement)

from ..config import settings
from ..database import get_db
from ..errors import ApiError
from ..models import User, WebAuthnCredential
from ..security import create_token, current_user, rate_limit
from ..serializers import user_public
from ..services.stats import now_utc

router = APIRouter(prefix="/api/auth/webauthn", tags=["webauthn"])
STATE_TTL = 300
_used: dict[str, float] = {}          # ishlatilgan challenge'lar (qayta yuborishdan himoya)


class VerifyIn(BaseModel):
    state: str
    credential: dict
    name: str = ""


class LoginOptionsIn(BaseModel):
    email: str = ""


def _origin(request: Request) -> tuple[str, str]:
    """Sahifa manzili (origin) va RP ID (domen). Brauzer yuborgan Origin sarlavhasiga tayanadi."""
    origin = request.headers.get("origin") or f"{request.url.scheme}://{request.url.netloc}"
    host = urlparse(origin).hostname or ""
    allowed = settings.cors_list
    same_host = host == request.url.hostname
    if not same_host and "*" not in allowed and origin not in allowed:
        raise ApiError("Bu manzildan barmoq izi bilan kirish ruxsat etilmagan", 403)
    return origin, host


def _state(kind: str, challenge: bytes, uid: int | None = None) -> str:
    payload = {"typ": f"wa_{kind}", "chal": bytes_to_base64url(challenge), "uid": uid, "exp": int(time.time()) + STATE_TTL}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def _read_state(token: str, kind: str) -> dict:
    try:
        data = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise ApiError("Vaqt tugadi. Qaytadan urinib ko'ring")
    if data.get("typ") != f"wa_{kind}":
        raise ApiError("Noto'g'ri so'rov")
    now = time.time()
    for k, exp in list(_used.items()):
        if exp < now:
            _used.pop(k, None)
    if data["chal"] in _used:
        raise ApiError("Bu so'rov allaqachon ishlatilgan. Qaytadan urinib ko'ring")
    _used[data["chal"]] = now + STATE_TTL
    return data


def cred_out(c: WebAuthnCredential) -> dict:
    return {"id": c.id, "name": c.name or "Qurilma", "createdAt": c.created_at.isoformat(),
            "lastUsedAt": c.last_used_at.isoformat() if c.last_used_at else None}


# ---------------- Qurilmani qo'shish ----------------
@router.post("/register/options")
def register_options(request: Request, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _, rp_id = _origin(request)
    existing = db.scalars(select(WebAuthnCredential).where(WebAuthnCredential.user_id == me.id)).all()
    opts = generate_registration_options(
        rp_id=rp_id, rp_name="SportTop",
        user_id=str(me.id).encode(), user_name=me.email, user_display_name=me.name,
        exclude_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(c.credential_id)) for c in existing if c.rp_id == rp_id],
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED, user_verification=UserVerificationRequirement.REQUIRED),
        timeout=60000,
    )
    return {"options": json.loads(options_to_json(opts)), "state": _state("reg", opts.challenge, me.id)}


@router.post("/register/verify")
def register_verify(data: VerifyIn, request: Request, me: User = Depends(current_user), db: Session = Depends(get_db)):
    st = _read_state(data.state, "reg")
    if st.get("uid") != me.id:
        raise ApiError("Noto'g'ri so'rov")
    origin, rp_id = _origin(request)
    try:
        v = verify_registration_response(credential=data.credential, expected_challenge=base64url_to_bytes(st["chal"]),
                                         expected_origin=origin, expected_rp_id=rp_id, require_user_verification=True)
    except Exception:
        raise ApiError("Barmoq izini tasdiqlab bo'lmadi. Qaytadan urinib ko'ring")
    cid = bytes_to_base64url(v.credential_id)
    if db.scalar(select(WebAuthnCredential).where(WebAuthnCredential.credential_id == cid)):
        raise ApiError("Bu qurilma allaqachon qo'shilgan", 409)
    c = WebAuthnCredential(user_id=me.id, credential_id=cid, public_key=v.credential_public_key, sign_count=v.sign_count,
                           rp_id=rp_id, name=(data.name or "Qurilma")[:80])
    db.add(c)
    db.commit()
    return cred_out(c)


@router.get("/credentials")
def list_credentials(me: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(WebAuthnCredential).where(WebAuthnCredential.user_id == me.id).order_by(WebAuthnCredential.id)).all()
    return [cred_out(c) for c in rows]


@router.delete("/credentials/{cid}", status_code=204)
def delete_credential(cid: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    c = db.get(WebAuthnCredential, cid)
    if not c or c.user_id != me.id:
        raise ApiError("Topilmadi", 404)
    db.delete(c)
    db.commit()


# ---------------- Barmoq izi bilan kirish ----------------
@router.post("/login/options")
def login_options(data: LoginOptionsIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "webauthn")
    _, rp_id = _origin(request)
    allow = []
    if data.email.strip():
        user = db.scalar(select(User).where(User.email == data.email.strip().lower()))
        if user:
            allow = [PublicKeyCredentialDescriptor(id=base64url_to_bytes(c.credential_id))
                     for c in db.scalars(select(WebAuthnCredential).where(WebAuthnCredential.user_id == user.id, WebAuthnCredential.rp_id == rp_id))]
    opts = generate_authentication_options(rp_id=rp_id, allow_credentials=allow,
                                           user_verification=UserVerificationRequirement.REQUIRED, timeout=60000)
    return {"options": json.loads(options_to_json(opts)), "state": _state("auth", opts.challenge)}


@router.post("/login/verify")
def login_verify(data: VerifyIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "webauthn")
    st = _read_state(data.state, "auth")
    origin, rp_id = _origin(request)
    cid = str(data.credential.get("id") or data.credential.get("rawId") or "")
    c = db.scalar(select(WebAuthnCredential).where(WebAuthnCredential.credential_id == cid)) if cid else None
    if not c or c.rp_id != rp_id:
        raise ApiError("Bu qurilma hech bir akkauntga ulanmagan. Avval parol bilan kirib, Sozlamalar → Xavfsizlik bo'limida barmoq izini yoqing", 404)
    try:
        v = verify_authentication_response(credential=data.credential, expected_challenge=base64url_to_bytes(st["chal"]),
                                           expected_rp_id=rp_id, expected_origin=origin, credential_public_key=c.public_key,
                                           credential_current_sign_count=c.sign_count, require_user_verification=True)
    except Exception:
        raise ApiError("Barmoq izini tasdiqlab bo'lmadi. Qaytadan urinib ko'ring", 401)
    user = db.get(User, c.user_id)
    if not user:
        raise ApiError("Foydalanuvchi topilmadi", 404)
    if user.blocked:
        raise ApiError("Akkauntingiz administrator tomonidan bloklangan", 403)
    c.sign_count = v.new_sign_count
    c.last_used_at = now_utc()
    db.commit()
    return {"token": create_token(user), "user": user_public(user, user)}
