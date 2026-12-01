"""Ro'yxatdan o'tish, kirish, parol."""
import hashlib
import re
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..constants import AVATAR_COLORS, DAYS, DISTRICT_BY_ID, LEVELS
from ..database import get_db
from ..errors import ApiError
from ..models import PasswordReset, User
from ..schemas import ChangePasswordIn, ForgotIn, LoginIn, RegisterIn, ResetIn
from ..security import create_token, current_user, hash_password, rate_limit, verify_password
from ..serializers import user_public
from ..services.i18n import tr
from ..services.mailer import send_mail
from ..services.notify import notify
from ..services.stats import now_utc

router = APIRouter(prefix="/api/auth", tags=["auth"])
EMAIL_RE = re.compile(r"^\S+@\S+\.\S+$")


def _session(user: User) -> dict:
    return {"token": create_token(user), "user": user_public(user, user)}


@router.post("/register")
def register(data: RegisterIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "register", max(20, settings.login_rate_limit))
    if data.role not in ("organizer", "player"):       # admin ro'yxatdan o'tolmaydi
        raise ApiError("Noto'g'ri rol tanlandi")
    if len(data.name) < 3:
        raise ApiError("Ism kamida 3 ta belgidan iborat bo'lsin")
    email = data.email.lower()
    if not EMAIL_RE.match(email):
        raise ApiError("Email noto'g'ri formatda")
    if len(data.password) < 6:
        raise ApiError("Parol kamida 6 ta belgi bo'lsin")
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise ApiError("Bu email bilan allaqachon ro'yxatdan o'tilgan", 409)
    user = User(name=data.name[:120], email=email, password_hash=hash_password(data.password), role=data.role,
                phone=data.phone[:30], district_id=data.district_id if data.district_id in DISTRICT_BY_ID else 2,
                sports=data.sports, level=data.level if data.level in LEVELS else "beginner",
                availability={d: [] for d in DAYS})
    db.add(user)
    db.flush()
    user.avatar_color = AVATAR_COLORS[user.id % len(AVATAR_COLORS)]
    if data.role == "organizer":
        notify(db, user.id, "welcome", "SportTop'ga xush kelibsiz! Birinchi o'yin e'loningizni joylang.", "game-form.html")
    else:
        notify(db, user.id, "welcome", "SportTop'ga xush kelibsiz! Profilingizni to'ldiring va o'yinlarga qo'shiling.", "settings.html")
    db.commit()
    return _session(user)


@router.post("/login")
def login(data: LoginIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "login")
    user = db.scalar(select(User).where(func.lower(User.email) == data.email.strip().lower()))
    if not user or not verify_password(data.password, user.password_hash):
        raise ApiError("Email yoki parol noto'g'ri", 401)
    if user.blocked:
        raise ApiError("Akkauntingiz administrator tomonidan bloklangan", 403)
    user.last_seen = now_utc()
    db.commit()
    return _session(user)


@router.get("/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.last_seen = now_utc()
    db.commit()
    return user_public(user, user)


@router.post("/change-password")
def change_password(data: ChangePasswordIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(data.old_password, user.password_hash):
        raise ApiError("Joriy parol noto'g'ri")
    if len(data.new_password) < 6:
        raise ApiError("Yangi parol kamida 6 ta belgi bo'lsin")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return {"ok": True}


@router.post("/forgot-password")
def forgot_password(data: ForgotIn, request: Request, db: Session = Depends(get_db)):
    """Har doim bir xil javob qaytaradi — qaysi email ro'yxatda borligini oshkor qilmaslik uchun."""
    rate_limit(request, "forgot", 5)
    user = db.scalar(select(User).where(func.lower(User.email) == data.email.strip().lower()))
    if user and not user.blocked:
        token = secrets.token_urlsafe(32)
        db.add(PasswordReset(user_id=user.id, token_hash=hashlib.sha256(token.encode()).hexdigest(),
                             expires_at=now_utc() + timedelta(hours=1)))
        db.commit()
        link = f"{settings.public_url.rstrip('/')}/reset-password.html?token={token}"
        lang = user.lang
        body = "\n".join([
            f"{tr('Salom', lang)}, {user.name}!", "",
            tr("Parolni tiklash uchun quyidagi havolani oching (1 soat amal qiladi):", lang), link, "",
            tr("Agar bu so'rovni siz yubormagan bo'lsangiz, xatni e'tiborsiz qoldiring.", lang),
        ])
        send_mail(user.email, f"SportTop — {tr('Parolni tiklash', lang)}", body)
    return {"ok": True}


@router.post("/reset-password")
def reset_password(data: ResetIn, db: Session = Depends(get_db)):
    h = hashlib.sha256(data.token.encode()).hexdigest()
    pr = db.scalar(select(PasswordReset).where(PasswordReset.token_hash == h))
    from ..services.stats import aware
    if not pr or pr.used or aware(pr.expires_at) < now_utc():
        raise ApiError("Havola eskirgan yoki noto'g'ri. Qaytadan so'rov yuboring.", 400)
    if len(data.password) < 6:
        raise ApiError("Parol kamida 6 ta belgi bo'lsin")
    user = db.get(User, pr.user_id)
    user.password_hash = hash_password(data.password)
    pr.used = True
    db.commit()
    return _session(user)
