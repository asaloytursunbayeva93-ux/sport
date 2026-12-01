"""Server tomonidagi tarjima (Telegram va email xabarlari uchun).
Lug'at frontenddagi js/i18n.js faylidan olinadi — tarjimalar bitta joyda saqlanadi."""
import json
import logging
import re
from functools import lru_cache

from ..config import settings

log = logging.getLogger(__name__)


@lru_cache
def _dict() -> dict:
    path = settings.frontend_dir / "js" / "i18n.js"
    try:
        txt = path.read_text(encoding="utf-8")
        body = txt[txt.index("{"): txt.rindex("}") + 1]
        body = re.sub(r",\s*}", "}", body)            # oxirgi vergulni olib tashlash (JSON uchun)
        return json.loads(body)
    except Exception as e:  # noqa: BLE001
        log.warning("i18n lug'ati o'qilmadi: %s", e)
        return {}


def tr(text: str, lang: str = "uz", vars: dict | None = None) -> str:
    s = _dict().get(lang, {}).get(text, text) if lang != "uz" else text
    for k, v in (vars or {}).items():
        s = s.replace("{" + k + "}", str(v))
    return s
