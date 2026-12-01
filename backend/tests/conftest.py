"""Backend testlari: vaqtinchalik SQLite bazada ishlaydi (PostgreSQL shart emas)."""
import os
import tempfile

_db = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ.update({
    "DATABASE_URL": f"sqlite:///{_db}", "SEED_DEMO": "false", "SCHEDULER_ENABLED": "false",
    "TELEGRAM_BOT_TOKEN": "", "SMTP_HOST": "", "LOGIN_RATE_LIMIT": "1000", "DEMO_MODE": "true", "AUTO_MIGRATE": "false",
})

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import ensure_base  # noqa: E402


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    ensure_base(db)
    db.close()
    with TestClient(app) as c:
        yield c


def register(c, role="player", email=None, name="Test Foydalanuvchi", **kw):
    email = email or f"{role}{len(name)}{id(kw)}@t.uz"
    r = c.post("/api/auth/register", json={"role": role, "name": name, "email": email, "password": "secret1", "sports": [1], **kw})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}, r.json()["user"]


def login(c, email, pw):
    r = c.post("/api/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


@pytest.fixture()
def admin(client):
    return login(client, "admin@sporttop.uz", "admin123")
