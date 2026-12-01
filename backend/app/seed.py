"""Boshlang'ich ma'lumotlar: sport turlari, administrator va (ixtiyoriy) demo ma'lumotlar.
Ishga tushirish:  python -m app.seed          (bo'sh bazani to'ldiradi)
                  python -m app.seed --reset  (hamma narsani o'chirib, qaytadan yaratadi)"""
import random
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select, text

from .config import settings
from .constants import AVATAR_COLORS, DAYS, DISTRICTS, SPORTS
from .database import Base, SessionLocal, engine
from .models import (WebAuthnCredential, DirectMessage, Favorite, Game, GameParticipant, Invitation, JoinRequest, Media, Message, Notification, PasswordReset,
                     Report, Review, Sport, User)
from .security import hash_password
from .services.stats import TZ, aware


def ensure_base(db) -> None:
    """Sport turlari va administrator — har doim bo'lishi kerak."""
    if not db.scalar(select(func.count(Sport.id))):
        for s in SPORTS:
            db.add(Sport(key=s["key"], name_uz=s["uz"], name_ru=s["ru"], name_en=s["en"], emoji=s["emoji"], color=s["color"], positions=s["positions"]))
        db.flush()
    if not db.scalar(select(User).where(User.role == "admin")):
        db.add(User(name="Tizim Administratori", email=settings.admin_email.lower(), password_hash=hash_password(settings.admin_password),
                    role="admin", district_id=9, sports=[], level="any", availability={d: [] for d in DAYS},
                    bio="Platforma administratori.", avatar_color="#0369a1"))
    db.commit()


def seed_demo(db) -> None:
    rnd = random.Random(20261121)
    pick, between = rnd.choice, rnd.randint
    sample = lambda arr, n: rnd.sample(list(arr), min(n, len(arr)))
    now = datetime.now(timezone.utc)
    local_now = now.astimezone(TZ)

    def at(day_offset: int, h: int = 18, m: int = 0) -> datetime:
        d = (local_now + timedelta(days=day_offset)).replace(hour=h, minute=m, second=0, microsecond=0)
        return d.astimezone(timezone.utc)

    TASH = [d for d in DISTRICTS if d["region"] == "toshkent"]
    DISTRICT_REG = {d["id"]: d["region"] for d in DISTRICTS}
    sports = {s.key: s for s in db.scalars(select(Sport))}
    sport_ids = [s.id for s in sports.values()]
    sport_by_id = {s.id: s for s in sports.values()}

    def avail():
        a = {}
        for i, d in enumerate(DAYS):
            a[d] = []
            if i >= 5:
                if rnd.random() > .25: a[d].append("morning")
                if rnd.random() > .3: a[d].append("afternoon")
            if rnd.random() > .35: a[d].append("evening")
        return a

    pw = hash_password("123456")
    bios = ["Futbolni bolalikdan sevaman, hafta oxiri doim o'ynayman.", "Jamoaviy o'yinlarni yaxshi ko'raman, intizomli o'yinchiman.",
            "Sport — hayot tarzi. Yangi do'stlar orttirishga tayyorman.", "Universitet terma jamoasida o'ynaganman.",
            "Ishdan keyin kechqurunlari bo'shman, chaqirsangiz boraman.", "Professional darajaga intilaman, har kuni mashq qilaman."]
    last = ["Karimov", "Toshmatov", "Rahimov", "Yusupov", "Ergashev", "Aliyev", "Qodirov", "Saidov", "Nazarov", "Xolmatov", "Abdullayev", "Mirzayev"]
    female = {"Madina", "Dilnoza", "Sevara", "Nodira", "Kamola", "Zarina", "Nilufar"}

    def full_name(f):
        l = pick(last)
        if f in female:
            l = l[:-2] + ("ova" if l.endswith("ov") else "eva") if l.endswith(("ov", "ev")) else l
        return f"{f} {l}"

    def add_user(**kw):
        u = User(password_hash=pw, phone=f"+99890{between(1000000, 9999999)}", created_at=at(-between(20, 300), 10), **kw)
        db.add(u)
        db.flush()
        u.avatar_color = AVATAR_COLORS[u.id % len(AVATAR_COLORS)]
        return u

    s = sports
    org = add_user(name="Jasur Karimov", email="tashkilotchi@sporttop.uz", role="organizer", district_id=2,
                   sports=[s["football"].id, s["futsal"].id], level="intermediate", availability=avail(), telegram="@jasur_k",
                   bio="Chilonzorda har hafta mini-futbol va futbol o'yinlarini tashkil qilaman.")
    me = add_user(name="Bekzod Rahimov", email="oyinchi@sporttop.uz", role="player", district_id=2,
                  sports=[s["football"].id, s["futsal"].id, s["basketball"].id], level="intermediate", availability=avail(),
                  telegram="@bekzod_r", position="Hujumchi", bio="Hujumchi. Kechqurunlari va dam olish kunlari bo'shman.")
    organizers = [org]
    for f in ["Sardor", "Otabek", "Dilshod", "Madina", "Rustam"]:
        organizers.append(add_user(name=full_name(f), email=f"{f.lower()}.org@sporttop.uz", role="organizer", district_id=pick(TASH)["id"],
                                   sports=sample(sport_ids, between(1, 3)), level=pick(["beginner", "intermediate", "pro"]),
                                   availability=avail(), bio=pick(bios)))
    players = [me]
    names = ["Aziz", "Sherzod", "Javohir", "Ulug'bek", "Shoxrux", "Islom", "Akmal", "Dilnoza", "Sevara", "Nodira", "Kamola",
             "Zarina", "Abdulloh", "Muhammadali", "Bobur", "Temur", "Asilbek", "Farrux", "Nilufar"]
    for f in sample(names, 18):
        sp = sample(sport_ids, between(1, 3))
        pos = sport_by_id[sp[0]].positions
        players.append(add_user(name=full_name(f), email=f"{f.lower().replace(chr(39), '')}@sporttop.uz", role="player",
                                district_id=pick(TASH)["id"], sports=sp, level=pick(["beginner", "intermediate", "intermediate", "pro"]),
                                availability=avail(), bio=pick(bios), position=pick(pos) if pos else "",
                                telegram=f"@{f.lower().replace(chr(39), '')}_{between(10, 99)}" if rnd.random() > .5 else ""))

    venues = [("Bunyodkor stadioni yonidagi mini-maydon", 2), ("Chilonzor 9-kvartal sun'iy maydon", 2), ("Yunusobod sport majmuasi", 11),
              ("Universitet sport zali", 4), ("Olmazor 'Champion' arena", 5), ("Bobur bog'i maydonchasi", 9), ("Sergeli Sport Park", 6),
              ("'Gol' futzal markazi", 8), ("Markaziy tennis korti", 3), ("Olimpiya zaxira kolleji zali", 10),
              ("Anhor bo'yi yugurish yo'lagi", 7), ("Yoshlar markazi", 12), ("Bektemir basketbol maydoni", 1), ("'Ankhor' shaxmat klubi", 11)]
    titles = {"football": ["Hafta oxiri futbol", "Do'stona futbol o'yini", "11x11 katta maydonda o'yin", "Kechki futbol"],
              "futsal": ["Mini-futbol 5x5", "Futzal: 2 ta o'yinchi kerak", "Kechki mini-futbol", "Futzal turniri"],
              "basketball": ["Basketbol 3x3", "Streetball o'yini", "Kechki basketbol 5x5"],
              "volleyball": ["Voleybol ishqibozlari", "Aralash voleybol jamoasi", "Plyaj voleyboli mashqi"],
              "tennis": ["Tennis juftlik o'yini", "Tennis sparring sherigi kerak"], "pingpong": ["Stol tennisi turniri", "Ping-pong kechasi"],
              "badminton": ["Badminton juftlik", "Ertalabki badminton"], "running": ["Ertalabki 5 km yugurish", "Anhor bo'yi yugurish klubi"],
              "chess": ["Blits shaxmat kechasi", "Shaxmat: tezkor partiyalar"]}
    descs = ["Yaxshi kayfiyat va halol o'yin kafolatlanadi. Forma va suv o'zingizdan.",
             "Kechikmasdan keling, o'yin aniq vaqtda boshlanadi. Maydon ijarasi teng bo'linadi.",
             "Yangi o'yinchilarni kutib qolamiz! Daraja muhim emas, asosiysi — ishtiyoq.",
             "Doimiy guruhimizga qo'shimcha o'yinchilar kerak. Yaxshi o'ynasangiz, doimiy tarkibga olamiz.",
             "Yopiq zal, kiyinish xonasi va dush bor. Sport poyabzali majburiy."]
    capacity = {"football": (14, 22), "futsal": (8, 12), "basketball": (6, 10), "volleyball": (8, 12), "tennis": (2, 4),
                "pingpong": (4, 8), "badminton": (2, 4), "running": (5, 15), "chess": (4, 10)}

    games = []

    def make_game(o: User, offset: int, sport_key=None, venue=None, hour=None, title=None, fill=None):
        sp = sports[sport_key] if sport_key else sport_by_id[pick(o.sports or [s["football"].id])]
        vname, vdist = venue or pick(venues)
        d = next(x for x in DISTRICTS if x["id"] == vdist)
        needed = between(*capacity[sp.key])
        g = Game(organizer_id=o.id, sport_id=sp.id, title=title or pick(titles[sp.key]), description=pick(descs),
                 starts_at=at(offset, hour if hour is not None else pick([7, 9, 10, 16, 18, 19, 20, 21]), pick([0, 0, 30])),
                 duration=pick([60, 90, 90, 120]), district_id=d["id"], address=vname,
                 lat=round(d["lat"] + (rnd.random() - .5) * .02, 5), lng=round(d["lng"] + (rnd.random() - .5) * .025, 5),
                 needed=needed, level=pick(["any", "beginner", "intermediate", "intermediate", "pro"]),
                 price=pick([0, 0, 15000, 20000, 25000, 30000, 40000]),
                 positions=sample(sp.positions, between(1, 2)) if sp.positions and rnd.random() > .4 else [],
                 recurring=rnd.random() > .7, created_at=at(min(offset, 0) - between(1, 6), 12), views=between(12, 260),
                 reminded=offset < 0, next_created=offset < 0)
        db.add(g)
        db.flush()
        same_region = [p for p in players if DISTRICT_REG[p.district_id] == d["region"]]   # o'yinchilar o'z hududidagi o'yinlarga
        pool = [p for p in same_region if sp.id in (p.sports or [])]
        pool = pool if len(pool) >= 3 else same_region
        n = fill if fill is not None else between(int(needed * .3), needed)
        for p in sample([p for p in pool if p.id != me.id], min(n, needed)):
            db.add(GameParticipant(game_id=g.id, user_id=p.id, joined_at=g.created_at))
        games.append(g)
        return g

    g1 = make_game(org, 1, "futsal", venues[1], 19, "Kechki mini-futbol 5×5", 5)
    g2 = make_game(org, 3, "football", venues[0], 18, "Katta maydonda futbol", 11)
    g3 = make_game(org, 6, "futsal", venues[7], 20, None, 3)
    g4 = make_game(org, -3, "futsal", venues[1], 19, "O'tgan haftadagi futzal", 8)
    g5 = make_game(org, -9, "football", venues[0], 17, "Do'stona futbol o'yini", 13)
    g1.recurring, g1.level, g1.price = True, "intermediate", 25000
    for g in (g2, g4, g5):
        db.add(GameParticipant(game_id=g.id, user_id=me.id, joined_at=g.created_at))
    for _ in range(20):
        make_game(pick(organizers[1:]), between(0, 13))
    for _ in range(6):
        make_game(pick(organizers), -between(1, 20))
    gc = make_game(pick(organizers[1:]), 2)
    gc.status = "cancelled"

    # ---- Namangan viloyati: tashkilotchilar, o'yinchilar va o'yinlar
    nam_orgs = [
        add_user(name="Abdulaziz Tursunov", email="abdulaziz.org@sporttop.uz", role="organizer", district_id=13,
                 sports=[s["football"].id, s["futsal"].id, s["volleyball"].id], level="intermediate", availability=avail(),
                 telegram="@abdulaziz_nam", bio="Namangan shahrida har hafta futbol va voleybol o'yinlari tashkil qilaman."),
        add_user(name="Sanjar Mamatov", email="sanjar.org@sporttop.uz", role="organizer", district_id=21,
                 sports=[s["futsal"].id, s["basketball"].id], level="intermediate", availability=avail(),
                 bio="To'raqo'rg'onda mini-futbol va basketbol bo'yicha o'yinlar."),
    ]
    nam_names = ["Doniyor", "Ibrohim", "Mirjalol", "Xurshid", "Shahzoda", "Sarvar", "Elyor", "Gulnoza"]
    nam_districts = [13, 13, 21, 21, 15, 14, 23, 16]
    for f, did in zip(nam_names, nam_districts):
        sp = sample(sport_ids, between(1, 3))
        pos = sport_by_id[sp[0]].positions
        players.append(add_user(name=full_name(f), email=f"{f.lower()}.nam@sporttop.uz", role="player", district_id=did, sports=sp,
                                level=pick(["beginner", "intermediate", "pro"]), availability=avail(), bio=pick(bios),
                                position=pick(pos) if pos else ""))
    nam_venues = [("Namangan markaziy stadioni yonidagi mini-maydon", 13), ("Navbahor sport majmuasi", 13),
                  ("Afsonalar vodiysi yonidagi futzal maydoni", 13), ("To'raqo'rg'on markaziy stadioni", 21),
                  ("To'raqo'rg'on bolalar sport maktabi zali", 21), ("Chust sport majmuasi", 15), ("Chortoq basketbol maydoni", 14),
                  ("Uychi yoshlar markazi", 23), ("Kosonsoy sport zali", 16)]
    for key, v, off, hour in [("football", 0, 1, 18), ("futsal", 2, 2, 20), ("volleyball", 1, 3, 17), ("futsal", 3, 1, 19),
                              ("basketball", 4, 4, 18), ("football", 5, 5, 16), ("basketball", 6, 2, 19), ("futsal", 7, 6, 20),
                              ("volleyball", 8, 3, 18), ("futsal", 3, -4, 19), ("football", 0, -8, 17)]:
        o = nam_orgs[1] if nam_venues[v][1] in (21, 23) else nam_orgs[0]
        make_game(o, off, key, nam_venues[v], hour)
    db.flush()
    db.expire_all()

    # "Kelmadi" belgilari
    finished = [g for g in games if aware(g.starts_at) < now]
    for g in finished:
        parts = [p for p in g.participants if p.user_id != me.id]
        if rnd.random() > .55 and len(parts) > 3:
            pick(parts).no_show = True

    # So'rovlar
    msgs = ["Salom! Qo'shilsam bo'ladimi?", "Hujumchi sifatida o'ynay olaman.", "Vaqtida yetib kelaman, iltimos qabul qiling.", "", "Do'stim bilan kelsak bo'ladimi?"]
    reqs = []
    for g in (g1, g2, g3):
        for p in sample([p for p in players if p.id not in g.participant_ids and p.id != me.id], between(2, 3)):
            r = JoinRequest(game_id=g.id, player_id=p.id, message=pick(msgs), created_at=at(0, between(8, 13)) - timedelta(days=0))
            db.add(r); reqs.append((r, p, g))
    other_open = [g for g in games if g.organizer_id != org.id and g.status == "open" and aware(g.starts_at) > now
                  and me.id not in g.participant_ids and len(g.participants) < g.needed and DISTRICT_REG[g.district_id] == "toshkent"]
    for i, g in enumerate(sample(other_open, 3)):
        db.add(JoinRequest(game_id=g.id, player_id=me.id, status=["pending", "accepted", "rejected"][i], message=pick(msgs), created_at=now - timedelta(hours=20)))
        if i == 1:
            db.add(GameParticipant(game_id=g.id, user_id=me.id))
    db.flush()
    db.expire_all()
    # Takliflar
    for g in sample([g for g in other_open if me.id not in g.participant_ids], 2):
        db.add(Invitation(game_id=g.id, organizer_id=g.organizer_id, player_id=me.id, created_at=now - timedelta(hours=5)))
    for p in sample([p for p in players if p.id != me.id and p.id not in g3.participant_ids], 2):
        db.add(Invitation(game_id=g3.id, organizer_id=org.id, player_id=p.id, created_at=now - timedelta(hours=4)))

    # Sharhlar
    comments = {5: ["Ajoyib o'yinchi, jamoaviy o'ynaydi!", "Juda yaxshi tashkil qilingan, rahmat!", "Vaqtida keldi, zo'r o'yin ko'rsatdi."],
                4: ["Yaxshi o'yin, yana chaqiramiz.", "Tashkilot yaxshi, faqat biroz kechikdik."],
                3: ["Yomon emas, lekin biroz kechikdi."], 2: ["Kechikib keldi, o'yin kech boshlandi."]}
    seen = set()
    for g in finished:
        people = [g.organizer_id, *g.participant_ids]
        noshow = {p.user_id for p in g.participants if p.no_show}
        for _ in range(min(6, len(g.participants))):
            a, b = pick(people), pick(people)
            if a == b or (g.id, a, b) in seen:
                continue
            seen.add((g.id, a, b))
            rating = between(2, 3) if b in noshow else pick([5, 5, 5, 4, 4, 3])
            db.add(Review(game_id=g.id, from_id=a, to_id=b, rating=rating, comment=pick(comments[rating]), created_at=g.starts_at))
    for g, frm, rt, c in [(g4, org.id, 5, "Bekzod — haqiqiy hujumchi, 3 ta gol urdi!"), (g5, g5.participant_ids[0], 4, "Yaxshi sherik, jamoaviy o'ynaydi.")]:
        if frm != me.id and (g.id, frm, me.id) not in seen:
            db.add(Review(game_id=g.id, from_id=frm, to_id=me.id, rating=rt, comment=c, created_at=g.starts_at))

    # Chat
    lines = ["Salom hammaga! 👋", "Men 10 daqiqa oldin yetib boraman.", "Kim to'p olib keladi?", "Men olib kelaman ⚽", "Forma rangi qanaqa bo'ladi?",
             "Oq va qora jamoalarga bo'linamiz", "Ok, kelishdik 👍", "Parkovka bormi u yerda?", "Ha, kirish oldida bor."]
    for g in (g1, g2):
        people = [g.organizer_id, *g.participant_ids]
        for i, t in enumerate(lines):
            if rnd.random() > .2:
                db.add(Message(game_id=g.id, user_id=g.organizer_id if i == 0 else pick(people), text=t, created_at=now - timedelta(minutes=(len(lines) - i) * 17)))

    # Bildirishnomalar
    def n(uid, type, tpl, link, hours, read=False, vars=None):
        db.add(Notification(user_id=uid, type=type, tpl=tpl, vars=vars or {}, link=link, read=read, created_at=now - timedelta(hours=hours)))
    for i, (r, p, g) in enumerate(reqs):
        n(org.id, "request", "{name} \"{title}\" o'yiniga qo'shilish so'rovini yubordi", "organizer.html#requests", i + 1, i > 2, {"name": p.name, "title": g.title})
    n(org.id, "review", "Sizga yangi baho qoldirildi: {stars}", f"profile.html?id={org.id}", 30, True, {"stars": "★★★★★"})
    n(me.id, "accepted", "So'rovingiz qabul qilindi! O'yin tafsilotlarini ko'ring.", "player.html#games", 3)
    n(me.id, "invite", "Sizni yangi o'yinga taklif qilishdi", "player.html#invites", 5)
    n(me.id, "reminder", "Eslatma: \"{title}\" o'yini yaqinlashmoqda", f"game.html?id={g2.id}", 8, False, {"title": g2.title})
    n(me.id, "review", "Sizga yangi baho qoldirildi: {stars}", f"profile.html?id={me.id}", 50, True, {"stars": "★★★★★"})
    n(me.id, "rejected", "Afsuski, bitta so'rovingiz rad etildi", "player.html#requests", 26, True)

    # Shaxsiy xabarlar (o'yinchi ↔ tashkilotchi)
    for i, (frm, to, txt, mins) in enumerate([
        (me.id, org.id, "Assalomu alaykum! Shanbadagi o'yinda darvozabon kerakmi? Men ham darvozada tura olaman.", 300),
        (org.id, me.id, "Va alaykum assalom! Ha, kerak. So'rov yuboring, qabul qilaman 👍", 280),
        (me.id, org.id, "Rahmat! Maydon ijarasi qancha bo'ladi?", 270),
        (org.id, me.id, "Har kishiga 25 000 so'm, joyida to'lanadi.", 250),
    ]):
        db.add(DirectMessage(from_id=frm, to_id=to, text=txt, game_id=g2.id if i == 0 else None, read=True, created_at=now - timedelta(minutes=mins)))
    db.add(DirectMessage(from_id=players[4].id, to_id=org.id, text="Salom! Kechki mini-futbolga 2 kishi bo'lib kelsak bo'ladimi?",
                         game_id=g1.id, created_at=now - timedelta(minutes=40)))
    for g in sample(other_open, 3):
        db.add(Favorite(user_id=me.id, game_id=g.id))
    db.add(Report(from_id=players[3].id, target_type="user", target_id=players[7].id, reason="O'yinga kelmadi va ogohlantirmadi", created_at=now - timedelta(days=1)))
    db.add(Report(from_id=players[5].id, target_type="game", target_id=games[10].id, reason="E'londagi manzil noto'g'ri ko'rsatilgan", created_at=now - timedelta(days=2)))
    db.add(Report(from_id=me.id, target_type="user", target_id=players[9].id, reason="O'yin davomida qo'pol muomala", status="resolved", created_at=now - timedelta(days=6)))
    db.commit()


def migrate() -> None:
    """Sxemani Alembic migratsiyalari bilan yangilash. SQLite (testlar) uchun oddiy create_all."""
    from pathlib import Path
    ini = Path(__file__).resolve().parent.parent / "alembic.ini"
    if not settings.auto_migrate or engine.dialect.name == "sqlite" or not ini.exists():
        Base.metadata.create_all(engine)
        return
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import inspect
    cfg = Config(str(ini))
    cfg.set_main_option("script_location", str(ini.parent / "alembic"))
    cfg.attributes["configure_logger"] = False
    tables = set(inspect(engine).get_table_names())
    if "users" in tables and "alembic_version" not in tables:
        command.stamp(cfg, "head")           # create_all bilan yaratilgan eski baza — versiyani belgilab qo'yamiz
    command.upgrade(cfg, "head")


def init_db(seed: bool | None = None) -> None:
    """Ilova ishga tushganda: migratsiya, asosiy ma'lumotlar va (bo'sh bo'lsa) demo ma'lumotlar."""
    migrate()
    db = SessionLocal()
    try:
        ensure_base(db)
        if (settings.seed_demo if seed is None else seed) and db.scalar(select(func.count(User.id))) <= 1:
            seed_demo(db)
    finally:
        db.close()


def reset_and_seed() -> None:
    """Bir vaqtda kelgan so'rovlar bilan blokirovka (deadlock) bo'lsa — bir necha marta qayta urinadi."""
    import time
    from sqlalchemy.exc import OperationalError
    for attempt in range(5):
        try:
            return _reset_and_seed()
        except OperationalError:
            if attempt == 4:
                raise
            time.sleep(0.3 * (attempt + 1))


def _reset_and_seed() -> None:
    db = SessionLocal()
    try:
        if engine.dialect.name == "postgresql":     # ID'lar ham 1 dan boshlansin
            tables = ", ".join(t.name for t in Base.metadata.sorted_tables)   # alembic_version tegilmaydi
            db.execute(text("SET LOCAL lock_timeout = '5s'"))
            db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
            db.commit()
            ensure_base(db)
            seed_demo(db)
            return
        for model in (WebAuthnCredential, DirectMessage, Notification, Message, Favorite, Report, Review, Invitation, JoinRequest, GameParticipant, Game, PasswordReset):
            db.execute(delete(model))
        db.execute(User.__table__.update().values(avatar_id=None))
        db.execute(delete(Media))
        db.execute(delete(User))
        db.execute(delete(Sport))
        db.commit()
        ensure_base(db)
        seed_demo(db)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    if "--reset" in sys.argv:
        reset_and_seed()
        print("Baza tozalandi va demo ma'lumotlar yaratildi.")
    else:
        init_db(seed=True)
        print("Tayyor.")
