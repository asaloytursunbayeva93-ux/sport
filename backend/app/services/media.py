"""Rasmlarni saqlash. Frontend rasmni brauzerda kichraytirib, data URL (base64) ko'rinishida yuboradi."""
import base64
import re

from sqlalchemy.orm import Session

from ..config import settings
from ..errors import ApiError
from ..models import Media

DATA_URL = re.compile(r"^data:(image/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$")
SIGNATURES = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG": "image/png", b"RIFF": "image/webp", b"GIF8": "image/gif"}


def resolve_image(db: Session, value: str | None, current_id: int | None, owner_id: int) -> int | None:
    """None/"" → rasm o'chiriladi; "/api/media/ID" → o'zgarmaydi; "data:image/..." → yangi rasm saqlanadi."""
    if not value:
        return None
    if value.startswith("/api/media/") or "/api/media/" in value:
        return current_id
    m = DATA_URL.match(value)
    if not m:
        raise ApiError("Faqat JPG, PNG, WEBP yoki GIF rasm yuklang")
    raw = base64.b64decode(m.group(2))
    if len(raw) > settings.max_image_bytes:
        raise ApiError("Rasm hajmi 10 MB dan oshmasin", 413)
    if not any(raw.startswith(sig) for sig in SIGNATURES):      # fayl ichini tekshirish (soxta kengaytmaga qarshi)
        raise ApiError("Rasmni o'qib bo'lmadi")
    media = Media(owner_id=owner_id, mime=m.group(1), data=raw)
    db.add(media)
    db.flush()
    return media.id
