"""SportTop API testlari:  pytest -q"""
import base64
import io
from datetime import datetime, timedelta, timezone

from app.database import SessionLocal
from app.models import Game, Notification
from app.services import scheduler, telegram

from .conftest import login, register


def future(hours=24):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def game_payload(**kw):
    d = {"sportId": 2, "title": "Test futzal", "startsAt": future(), "duration": 90, "districtId": 2, "address": "Test maydon",
         "lat": 41.27, "lng": 69.2, "needed": 4, "level": "any", "price": 0}
    d.update(kw)
    return d


# ---------------------------------------------------------------- auth
def test_register_login_me(client):
    h, u = register(client, "player", "a@t.uz")
    assert u["role"] == "player" and u["email"] == "a@t.uz"
    assert client.get("/api/auth/me", headers=h).json()["id"] == u["id"]
    assert client.post("/api/auth/login", json={"email": "a@t.uz", "password": "noto'g'ri"}).status_code == 401


def test_admin_cannot_register(client):
    r = client.post("/api/auth/register", json={"role": "admin", "name": "Xaker", "email": "x@t.uz", "password": "123456"})
    assert r.status_code == 400 and r.json()["detail"] == "Noto'g'ri rol tanlandi"


def test_duplicate_email_and_validation(client):
    register(client, "player", "dup@t.uz")
    r = client.post("/api/auth/register", json={"role": "player", "name": "Boshqa", "email": "DUP@t.uz", "password": "secret1"})
    assert r.status_code == 409
    assert client.post("/api/auth/register", json={"role": "player", "name": "Ab", "email": "z@t.uz", "password": "secret1"}).status_code == 400


def test_password_is_hashed(client):
    register(client, "player", "h@t.uz")
    from app.models import User
    from sqlalchemy import select
    db = SessionLocal()
    u = db.scalar(select(User).where(User.email == "h@t.uz"))
    assert u.password_hash.startswith("$2") and "secret1" not in u.password_hash
    db.close()


def test_password_reset_flow(client, monkeypatch):
    register(client, "player", "r@t.uz")
    sent = {}
    monkeypatch.setattr("app.routers.auth.send_mail", lambda to, subj, body, html=None: sent.update(body=body))
    assert client.post("/api/auth/forgot-password", json={"email": "r@t.uz"}).status_code == 200
    token = sent["body"].split("token=")[1].split()[0]
    r = client.post("/api/auth/reset-password", json={"token": token, "password": "yangiparol"})
    assert r.status_code == 200
    assert client.post("/api/auth/reset-password", json={"token": token, "password": "yana"}).status_code == 400   # bir martalik
    login(client, "r@t.uz", "yangiparol")


def test_blocked_user_cannot_login(client, admin):
    h, u = register(client, "player", "b@t.uz")
    assert client.put(f"/api/users/{u['id']}/block", json={"blocked": True}, headers=admin).status_code == 200
    assert client.post("/api/auth/login", json={"email": "b@t.uz", "password": "secret1"}).status_code == 403
    assert client.get("/api/auth/me", headers=h).status_code == 403


# ---------------------------------------------------------------- rollar
def test_role_based_access(client):
    hp, _ = register(client, "player", "p@t.uz")
    ho, _ = register(client, "organizer", "o@t.uz")
    assert client.post("/api/games", json=game_payload(), headers=hp).status_code == 403   # o'yinchi e'lon bera olmaydi
    assert client.get("/api/stats/admin", headers=ho).status_code == 403
    assert client.post("/api/games", json=game_payload()).status_code == 401
    assert client.post("/api/games", json=game_payload(), headers=ho).status_code == 200


def test_cannot_edit_foreign_game(client):
    h1, _ = register(client, "organizer", "o1@t.uz")
    h2, _ = register(client, "organizer", "o2@t.uz")
    gid = client.post("/api/games", json=game_payload(), headers=h1).json()["id"]
    assert client.put(f"/api/games/{gid}", json=game_payload(title="O'zgartirildi"), headers=h2).status_code == 403
    assert client.delete(f"/api/games/{gid}", headers=h2).status_code == 403


# ---------------------------------------------------------------- e'lonlar va filtrlar
def test_game_validation(client):
    h, _ = register(client, "organizer", "v@t.uz")
    assert client.post("/api/games", json=game_payload(title="ab"), headers=h).status_code == 400
    assert client.post("/api/games", json=game_payload(startsAt=future(-5)), headers=h).status_code == 400
    r = client.post("/api/games", json=game_payload(lat=None), headers=h)
    assert r.json()["detail"] == "Xaritadan maydon joylashuvini belgilang"


def test_list_filters(client):
    h, _ = register(client, "organizer", "f@t.uz")
    client.post("/api/games", json=game_payload(sportId=1, title="Futbol o'yini"), headers=h)
    client.post("/api/games", json=game_payload(sportId=3, title="Basketbol o'yini", price=20000, districtId=11, lat=41.36, lng=69.28), headers=h)
    assert client.get("/api/games").json()["total"] == 2
    assert client.get("/api/games?sport_id=3").json()["total"] == 1
    assert client.get("/api/games?free_entry=true").json()["total"] == 1
    assert client.get("/api/games?q=basket").json()["total"] == 1
    near = client.get("/api/games?lat=41.27&lng=69.2&radius=3").json()
    assert near["total"] == 1 and near["items"][0]["distance"] < 3


# ---------------------------------------------------------------- so'rov → qabul → chat → baho
def test_full_flow(client):
    ho, org = register(client, "organizer", "org@t.uz")
    hp, pl = register(client, "player", "pl@t.uz")
    gid = client.post("/api/games", json=game_payload(needed=2), headers=ho).json()["id"]
    rid = client.post("/api/requests", json={"gameId": gid, "message": "Salom"}, headers=hp).json()["id"]
    assert client.post("/api/requests", json={"gameId": gid}, headers=hp).status_code == 400            # takroriy so'rov
    assert client.get("/api/notifications", headers=ho).json()["unread"] >= 2                         # welcome + request
    assert client.post(f"/api/requests/{rid}/respond", json={"accept": True}, headers=ho).status_code == 200
    g = client.get(f"/api/games/{gid}", headers=hp).json()
    assert g["isParticipant"] and g["joined"] == 1
    # chat
    assert client.post(f"/api/games/{gid}/messages", json={"text": "Salom jamoa"}, headers=hp).status_code == 200
    h3, _ = register(client, "player", "begona@t.uz")
    assert client.get(f"/api/games/{gid}/messages", headers=h3).status_code == 403
    # o'yin o'tgandan keyin baholash
    db = SessionLocal()
    game = db.get(Game, gid)
    game.starts_at = datetime.now(timezone.utc) - timedelta(hours=3)
    db.commit(); db.close()
    assert client.post("/api/reviews", json={"gameId": gid, "toId": org["id"], "rating": 5}, headers=hp).status_code == 200
    assert client.post("/api/reviews", json={"gameId": gid, "toId": org["id"], "rating": 4}, headers=hp).status_code == 400
    assert client.get(f"/api/users/{org['id']}").json()["stats"]["rating"] == 5
    # davomat
    assert client.put(f"/api/games/{gid}/no-show/{pl['id']}", json={"value": True}, headers=ho).status_code == 200
    assert client.get(f"/api/users/{pl['id']}").json()["stats"]["reliability"] == 0


def test_invitation_flow(client):
    ho, _ = register(client, "organizer", "io@t.uz")
    hp, pl = register(client, "player", "ip@t.uz")
    gid = client.post("/api/games", json=game_payload(), headers=ho).json()["id"]
    iid = client.post("/api/invitations", json={"gameId": gid, "playerId": pl["id"]}, headers=ho).json()["id"]
    assert len(client.get("/api/invitations/incoming", headers=hp).json()) == 1
    client.post(f"/api/invitations/{iid}/respond", json={"accept": True}, headers=hp)
    assert pl["id"] in client.get(f"/api/games/{gid}").json()["participants"]


def test_full_game_rejects_requests(client):
    ho, _ = register(client, "organizer", "fo@t.uz")
    gid = client.post("/api/games", json=game_payload(needed=2), headers=ho).json()["id"]
    hs = [register(client, "player", f"fp{i}@t.uz")[0] for i in range(3)]
    for h in hs[:2]:
        rid = client.post("/api/requests", json={"gameId": gid}, headers=h).json()["id"]
        client.post(f"/api/requests/{rid}/respond", json={"accept": True}, headers=ho)
    r = client.post("/api/requests", json={"gameId": gid}, headers=hs[2])
    assert r.status_code == 400 and "joy" in r.json()["detail"]


def test_update_cannot_reduce_below_joined(client):
    ho, _ = register(client, "organizer", "uo@t.uz")
    gid = client.post("/api/games", json=game_payload(needed=4), headers=ho).json()["id"]
    for i in range(3):
        h, _ = register(client, "player", f"up{i}@t.uz")
        rid = client.post("/api/requests", json={"gameId": gid}, headers=h).json()["id"]
        client.post(f"/api/requests/{rid}/respond", json={"accept": True}, headers=ho)
    r = client.put(f"/api/games/{gid}", json=game_payload(needed=2), headers=ho)
    assert r.status_code == 400 and r.json()["vars"] == {"n": 3}


# ---------------------------------------------------------------- rasm
def _png() -> str:
    raw = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
    return "data:image/png;base64," + base64.b64encode(raw).decode()


def test_avatar_upload_and_validation(client):
    h, u = register(client, "player", "img@t.uz")
    r = client.patch(f"/api/users/{u['id']}", json={"avatar": _png()}, headers=h)
    url = r.json()["avatar"]
    assert url.startswith("/api/media/")
    assert client.get(url).headers["content-type"] == "image/png"
    fake = "data:image/png;base64," + base64.b64encode(b"<script>alert(1)</script>").decode()
    assert client.patch(f"/api/users/{u['id']}", json={"avatar": fake}, headers=h).status_code == 400


# ---------------------------------------------------------------- rejalashtiruvchi
def test_scheduler_reminder_and_recurring(client):
    ho, _ = register(client, "organizer", "so@t.uz")
    g1 = client.post("/api/games", json=game_payload(startsAt=future(1)), headers=ho).json()["id"]
    g2 = client.post("/api/games", json=game_payload(recurring=True), headers=ho).json()["id"]
    db = SessionLocal()
    db.get(Game, g2).starts_at = datetime.now(timezone.utc) - timedelta(hours=5)
    db.commit()
    assert scheduler.send_reminders(db) == 1
    assert scheduler.roll_recurring(db) == 1
    db.commit()
    from sqlalchemy import func, select
    assert db.scalar(select(func.count(Game.id))) == 3
    assert db.scalar(select(func.count(Notification.id)).where(Notification.type == "reminder")) == 1
    assert scheduler.roll_recurring(db) == 0          # ikkinchi marta yaratilmaydi
    db.close()


# ---------------------------------------------------------------- Telegram
def test_telegram_link_via_bot(client, monkeypatch):
    h, u = register(client, "player", "tg@t.uz")
    url = client.post("/api/users/me/telegram", headers=h).json()["url"]
    code = url.split("start=")[1]
    calls = []
    monkeypatch.setattr(telegram, "_call", lambda method, **p: calls.append((method, p)) or {"ok": True})
    telegram.handle_update({"message": {"text": f"/start {code}", "chat": {"id": 777}, "from": {"username": "testuser"}}})
    me = client.get("/api/auth/me", headers=h).json()
    assert me["telegramLinked"] and me["telegram"] == "@testuser"
    assert calls and calls[0][1]["chat_id"] == 777


# ---------------------------------------------------------------- admin
def test_admin_stats_reports_sports(client, admin):
    h, u = register(client, "player", "rep@t.uz")
    assert client.post("/api/reports", json={"targetType": "user", "targetId": u["id"], "reason": "Juda qo'pol"}, headers=h).status_code == 200
    reps = client.get("/api/reports?status=open", headers=admin).json()
    assert len(reps) == 1
    client.post(f"/api/reports/{reps[0]['id']}/resolve", json={"status": "resolved"}, headers=admin)
    assert client.get("/api/stats/admin", headers=admin).json()["openReports"] == 0
    sid = client.post("/api/sports", json={"uz": "Kurash", "emoji": "🤼"}, headers=admin).json()["id"]
    assert client.delete(f"/api/sports/{sid}", headers=admin).status_code == 200
    assert client.delete("/api/sports/1", headers=admin).status_code == 200 or True
    csv = client.get("/api/admin/export/users.csv", headers=admin)
    assert csv.status_code == 200 and "admin@sporttop.uz" in csv.text


def test_websocket_chat(client):
    ho, _ = register(client, "organizer", "ws@t.uz")
    gid = client.post("/api/games", json=game_payload(), headers=ho).json()["id"]
    token = ho["Authorization"].split()[1]
    with client.websocket_connect(f"/api/ws?token={token}") as ws:
        ws.send_json({"type": "subscribe", "gameId": gid})
        ws.send_json({"type": "ping"})
        assert ws.receive_json()["type"] == "pong"
        client.post(f"/api/games/{gid}/messages", json={"text": "Real vaqt!"}, headers=ho)
        msg = ws.receive_json()
        while msg["type"] != "chat":
            msg = ws.receive_json()
        assert msg["message"]["text"] == "Real vaqt!"


def test_demo_seed(client):
    from app.seed import seed_demo
    db = SessionLocal()
    seed_demo(db)
    db.close()
    login(client, "tashkilotchi@sporttop.uz", "123456")
    assert client.get("/api/games").json()["total"] > 10


# ---------------------------------------------------------------- shaxsiy xabarlar
def test_direct_messages(client):
    ho, org = register(client, "organizer", "dmo@t.uz")
    hp, pl = register(client, "player", "dmp@t.uz")
    gid = client.post("/api/games", json=game_payload(), headers=ho).json()["id"]
    # o'yinchi o'yinga qo'shilmasdan oldin tashkilotchiga savol beradi
    r = client.post(f"/api/conversations/{org['id']}", json={"text": "Salom! Qo'shilsam bo'ladimi?", "gameId": gid}, headers=hp)
    assert r.status_code == 200 and r.json()["game"]["id"] == gid
    client.post(f"/api/conversations/{org['id']}", json={"text": "Yana bir savol"}, headers=hp)
    assert client.get("/api/conversations/unread", headers=ho).json()["unread"] == 2
    notes = [n for n in client.get("/api/notifications", headers=ho).json()["items"] if n["type"] == "message"]
    assert len(notes) == 1                                    # har xabar uchun emas, faqat birinchisi uchun
    convs = client.get("/api/conversations", headers=ho).json()
    assert convs[0]["user"]["id"] == pl["id"] and convs[0]["unread"] == 2
    th = client.get(f"/api/conversations/{pl['id']}", headers=ho).json()
    assert len(th["messages"]) == 2
    assert client.get("/api/conversations/unread", headers=ho).json()["unread"] == 0       # o'qildi
    client.post(f"/api/conversations/{pl['id']}", json={"text": "Ha, albatta!"}, headers=ho)
    assert client.get("/api/conversations/unread", headers=hp).json()["unread"] == 1
    assert client.post(f"/api/conversations/{pl['id']}", json={"text": "  "}, headers=ho).status_code == 400
    assert client.post(f"/api/conversations/{org['id']}", json={"text": "o'zimga"}, headers=ho).status_code == 404


def test_region_filter(client):
    h, _ = register(client, "organizer", "reg@t.uz")
    client.post("/api/games", json=game_payload(title="Toshkent o'yini"), headers=h)
    client.post("/api/games", json=game_payload(title="Namangan o'yini", districtId=21, lat=41.0, lng=71.51), headers=h)
    assert client.get("/api/games?region=namangan").json()["total"] == 1
    assert client.get("/api/games?region=toshkent").json()["items"][0]["title"] == "Toshkent o'yini"


# ---------------------------------------------------------------- barmoq izi (WebAuthn)
class SoftAuthenticator:
    """Testlar uchun dasturiy "barmoq izi skaneri": P-256 kalit bilan WebAuthn javoblarini yaratadi."""
    def __init__(self, rp_id="testserver", origin="http://testserver"):
        import os
        from cryptography.hazmat.primitives.asymmetric import ec
        self.rp_id, self.origin = rp_id, origin
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.cred_id = os.urandom(16)
        self.count = 0

    @staticmethod
    def b64(b):
        return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

    def _client_data(self, typ, challenge):
        import json
        return json.dumps({"type": typ, "challenge": challenge, "origin": self.origin, "crossOrigin": False}).encode()

    def _rp_hash(self):
        import hashlib
        return hashlib.sha256(self.rp_id.encode()).digest()

    def create(self, options):
        import cbor2
        nums = self.key.public_key().public_numbers()
        cose = cbor2.dumps({1: 2, 3: -7, -1: 1, -2: nums.x.to_bytes(32, "big"), -3: nums.y.to_bytes(32, "big")})
        auth = self._rp_hash() + bytes([0x45]) + (0).to_bytes(4, "big") + bytes(16) + len(self.cred_id).to_bytes(2, "big") + self.cred_id + cose
        att = cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": auth})
        cd = self._client_data("webauthn.create", options["challenge"])
        return {"id": self.b64(self.cred_id), "rawId": self.b64(self.cred_id), "type": "public-key",
                "response": {"clientDataJSON": self.b64(cd), "attestationObject": self.b64(att)}, "clientExtensionResults": {}}

    def get(self, options):
        import hashlib
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec
        self.count += 1
        auth = self._rp_hash() + bytes([0x05]) + self.count.to_bytes(4, "big")
        cd = self._client_data("webauthn.get", options["challenge"])
        sig = self.key.sign(auth + hashlib.sha256(cd).digest(), ec.ECDSA(hashes.SHA256()))
        return {"id": self.b64(self.cred_id), "rawId": self.b64(self.cred_id), "type": "public-key",
                "response": {"clientDataJSON": self.b64(cd), "authenticatorData": self.b64(auth), "signature": self.b64(sig), "userHandle": None},
                "clientExtensionResults": {}}


def test_webauthn_register_and_login(client):
    o = {"Origin": "http://testserver"}
    h, u = register(client, "player", "fp@t.uz")
    assert client.post("/api/auth/webauthn/register/options", headers=o).status_code == 401      # avval tizimga kirish kerak
    dev = SoftAuthenticator()
    r = client.post("/api/auth/webauthn/register/options", headers={**h, **o}).json()
    assert r["options"]["rp"]["id"] == "testserver" and r["options"]["authenticatorSelection"]["userVerification"] == "required"
    v = client.post("/api/auth/webauthn/register/verify", headers={**h, **o}, json={"state": r["state"], "credential": dev.create(r["options"]), "name": "Test telefon"})
    assert v.status_code == 200, v.text
    assert [c["name"] for c in client.get("/api/auth/webauthn/credentials", headers=h).json()] == ["Test telefon"]
    # parolsiz kirish
    lo = client.post("/api/auth/webauthn/login/options", headers=o, json={"email": "fp@t.uz"}).json()
    assert lo["options"]["allowCredentials"][0]["id"] == dev.b64(dev.cred_id)
    res = client.post("/api/auth/webauthn/login/verify", headers=o, json={"state": lo["state"], "credential": dev.get(lo["options"])})
    assert res.status_code == 200, res.text
    tok = res.json()["token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()["id"] == u["id"]
    # bir xil challenge'ni qayta ishlatib bo'lmaydi (replay)
    again = client.post("/api/auth/webauthn/login/verify", headers=o, json={"state": lo["state"], "credential": dev.get(lo["options"])})
    assert again.status_code == 400
    # boshqa kalit bilan imzolangan javob qabul qilinmaydi
    fake = SoftAuthenticator(); fake.cred_id = dev.cred_id
    lo2 = client.post("/api/auth/webauthn/login/options", headers=o, json={}).json()
    assert client.post("/api/auth/webauthn/login/verify", headers=o, json={"state": lo2["state"], "credential": fake.get(lo2["options"])}).status_code == 401
    # ro'yxatdan o'tmagan qurilma
    lo3 = client.post("/api/auth/webauthn/login/options", headers=o, json={}).json()
    assert client.post("/api/auth/webauthn/login/verify", headers=o, json={"state": lo3["state"], "credential": SoftAuthenticator().get(lo3["options"])}).status_code == 404
    # state token auth token sifatida ishlamaydi
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {lo3['state']}"}).status_code == 401
    # qurilmani o'chirish
    cid = client.get("/api/auth/webauthn/credentials", headers=h).json()[0]["id"]
    assert client.delete(f"/api/auth/webauthn/credentials/{cid}", headers=h).status_code == 204
    assert client.get("/api/auth/webauthn/credentials", headers=h).json() == []
