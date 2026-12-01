"""Ma'lumotlar bazasi ulanishi (SQLAlchemy 2.0)."""
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings

_is_sqlite = settings.database_url.startswith("sqlite")
if _is_sqlite:
    _engine_kw = {"connect_args": {"check_same_thread": False}}
else:
    # Supabase/pgbouncer pooler'lari prepared statement'larni qo'llamaydi —
    # psycopg3'ning avtomatik "prepare" funksiyasini o'chiramiz.
    # Bepul serverlarda ulanishlar soni cheklangan, shuning uchun pool kichik.
    _engine_kw = {
        "connect_args": {"prepare_threshold": None},
        "pool_size": 5,
        "max_overflow": 5,
        "pool_recycle": 300,
    }
engine = create_engine(settings.database_url, pool_pre_ping=True, **_engine_kw)

if _is_sqlite:  # SQLite'da tashqi kalitlar (ON DELETE CASCADE) yoqilishi kerak
    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    """FastAPI dependency: har bir so'rov uchun alohida sessiya."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
