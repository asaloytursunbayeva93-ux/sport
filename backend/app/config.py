"""Sozlamalar: .env faylidan yoki muhit o'zgaruvchilaridan o'qiladi."""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent          # backend/
PROJECT_DIR = BASE_DIR.parent                               # sport-platforma/


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    # --- Asosiy ---
    app_name: str = "SportTop"
    environment: str = "development"            # development | production
    public_url: str = "http://localhost:8000"   # saytning tashqi manzili (email va Telegram havolalari uchun)
    timezone: str = "Asia/Tashkent"

    # --- Ma'lumotlar bazasi ---
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/sporttop"

    # --- Xavfsizlik ---
    secret_key: str = "DEV-ONLY-change-me-in-production-0123456789abcdef"
    access_token_minutes: int = 60 * 24 * 7
    cors_origins: str = "*"                     # vergul bilan: https://a.uz,https://b.uz
    login_rate_limit: int = 10                  # 1 daqiqada bitta IP'dan kirish urinishlari

    # --- Boshlang'ich ma'lumotlar ---
    auto_migrate: bool = True                   # ishga tushganda "alembic upgrade head"
    seed_demo: bool = True                      # baza bo'sh bo'lsa demo ma'lumotlar bilan to'ldirish
    demo_mode: bool = True                      # "demo ma'lumotlarni tiklash" endpointini yoqish (prod'da false!)
    admin_email: str = "admin@sporttop.uz"
    admin_password: str = "admin123"

    # --- Frontend ---
    frontend_dir: Path = PROJECT_DIR / "frontend"
    serve_frontend: bool = True

    # --- Telegram bot ---
    telegram_bot_token: str = ""
    telegram_bot_username: str = "SportTopUzBot"
    telegram_mode: str = "polling"              # polling | webhook
    telegram_webhook_secret: str = ""

    # --- Email (parolni tiklash) ---
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "SportTop <noreply@sporttop.uz>"
    smtp_tls: bool = True

    # --- Rejalashtiruvchi ---
    scheduler_enabled: bool = True
    reminder_hours: float = 2.0

    # --- Xarita plitkalari proksisi ---
    tile_cache_dir: Path = BASE_DIR / ".cache" / "tiles"
    tile_contact: str = "info@sporttop.uz"

    # --- Rasm ---
    max_image_bytes: int = 1_500_000

    @field_validator("database_url")
    @classmethod
    def _fix_pg_url(cls, v: str) -> str:
        # Render/Heroku "postgres://..." beradi — SQLAlchemy uchun drayverni ko'rsatamiz
        if v.startswith("postgres://"):
            v = "postgresql+psycopg://" + v[len("postgres://"):]
        elif v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v[len("postgresql://"):]
        # Supabase faqat SSL orqali ulanadi
        if "supabase" in v and "sslmode=" not in v:
            v += ("&" if "?" in v else "?") + "sslmode=require"
        return v

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_prod(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
