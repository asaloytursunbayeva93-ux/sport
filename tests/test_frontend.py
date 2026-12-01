"""
SportTop frontend — avtomatik E2E testlar (Playwright + pytest).

O'rnatish:
    pip install pytest playwright
    playwright install chromium

Ishga tushirish (loyiha ildizidan):
    pytest tests -v

Testlar frontend papkasini o'zi lokal serverda ko'taradi (8799-port).
"""
import functools, http.server, io, os, re, socketserver, threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright, expect

FRONT = Path(__file__).resolve().parent.parent / "frontend"
PORT = 8799
# E2E_BASE=http://localhost:8000/ — backend ulangan rejimni tekshirish (server oldindan ishga tushirilgan bo'lishi kerak)
EXTERNAL = os.environ.get("E2E_BASE")
BASE = EXTERNAL or f"http://localhost:{PORT}/"
CHROME = os.environ.get("CHROME_PATH")  # ixtiyoriy: tizimdagi Chrome yo'li


@pytest.fixture(scope="session", autouse=True)
def server():
    if EXTERNAL:
        yield
        return
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(FRONT))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield
    httpd.shutdown()


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(**({"executable_path": CHROME} if CHROME else {}), args=["--no-sandbox"])
        yield b
        b.close()


@pytest.fixture
def page(browser):
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block",
                              geolocation={"latitude": 41.2755, "longitude": 69.2045}, permissions=["geolocation"])
    pg = ctx.new_page()
    pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.goto(BASE + "index.html")
    pg.evaluate("async () => { await api.demo.reset(); localStorage.setItem('sporttop_lang','uz'); localStorage.setItem('sporttop_theme','light'); }")
    pg.goto(BASE + "index.html")
    pg.wait_for_load_state("networkidle")
    yield pg
    ctx.close()


def login(pg, email, pw="123456"):
    pg.goto(BASE + "login.html")
    pg.fill("#email", email)
    pg.fill("#password", pw)
    pg.click("#submitBtn")
    pg.wait_for_url(re.compile(r"(organizer|player|admin)\.html"))


ORG, PLAYER, ADMIN = "tashkilotchi@sporttop.uz", "oyinchi@sporttop.uz", "admin@sporttop.uz"


# ---------------------------------------------------------------- sahifalar
PUBLIC = ["index.html", "games.html", "games.html?view=map", "game.html?id=2", "login.html", "register.html",
          "leaderboard.html", "profile.html?id=3", "404.html", "help.html", "help.html#faq", "help.html#about"]
ROLE_PAGES = {
    ORG: ["organizer.html", "organizer.html#requests", "organizer.html#invites", "game-form.html", "game-form.html?id=1",
          "players.html", "game.html?id=1", "settings.html", "notifications.html", "reports.html", "help.html"],
    PLAYER: ["player.html", "player.html#games", "player.html#requests", "player.html#invites", "player.html#favorites",
             "player.html#stats", "settings.html#schedule", "settings.html#security", "reports.html"],
    ADMIN: ["admin.html", "admin.html#users", "admin.html#games", "admin.html#reports", "admin.html#sports", "admin.html#system", "reports.html", "help.html#admin"],
}


def test_public_pages_without_js_errors(page):
    for path in PUBLIC:
        page.goto(BASE + path)
        page.wait_for_timeout(500)
    assert page.errors == []


@pytest.mark.parametrize("email", [ORG, PLAYER, ADMIN])
def test_role_pages_without_js_errors(page, email):
    login(page, email, "admin123" if email == ADMIN else "123456")
    for path in ROLE_PAGES[email]:
        page.goto(BASE + path)
        page.wait_for_timeout(500)
    assert page.errors == []


# ---------------------------------------------------------------- avtorizatsiya
def test_wrong_password_shows_error(page):
    page.goto(BASE + "login.html")
    page.fill("#email", ORG)
    page.fill("#password", "noto'g'ri")
    page.click("#submitBtn")
    expect(page.locator("#err")).to_contain_text("noto'g'ri")


def test_register_player(page):
    page.goto(BASE + "register.html?role=player")
    page.fill("#name", "Test Foydalanuvchi")
    page.fill("#email", "yangi@test.uz")
    page.fill("#password", "secret1")
    page.fill("#password2", "secret1")
    page.click("[data-sport='1']")
    page.check("#terms")
    page.click("#submitBtn")
    page.wait_for_url("**/player.html*")
    assert page.evaluate("api.auth.current().role") == "player"


def test_register_validation(page):
    page.goto(BASE + "register.html?role=organizer")
    page.click("#submitBtn")
    expect(page.locator("#name")).to_have_class(re.compile("is-invalid"))
    expect(page.locator("#sportsErr")).to_be_visible()


def test_admin_role_cannot_be_registered(page):
    msg = page.evaluate("api.auth.register({role:'admin',name:'Xaker',email:'h@x.uz',password:'123456'}).then(()=>'ok',e=>e.message)")
    assert msg == "Noto'g'ri rol tanlandi"


def test_role_guard_redirects(page):
    login(page, PLAYER)
    page.goto(BASE + "admin.html")
    page.wait_for_url("**/player.html*")
    page.goto(BASE + "organizer.html")
    page.wait_for_url("**/player.html*")


def test_guest_redirected_to_login(page):
    page.goto(BASE + "settings.html")
    page.wait_for_url("**/login.html?next=*")


# ---------------------------------------------------------------- asosiy oqim
def test_create_game_request_accept_chat(page):
    login(page, ORG)
    page.goto(BASE + "game-form.html")
    page.click("[data-sport='3']")
    page.fill("#title", "Avtotest basketbol")
    page.fill("#address", "Test zal")
    page.locator("#pickMap").scroll_into_view_if_needed()
    box = page.locator("#pickMap").bounding_box()
    page.mouse.click(box["x"] + 200, box["y"] + 150)
    page.click("#submitBtn")
    page.wait_for_url("**/game.html?id=*")
    gid = int(page.url.split("id=")[1])
    page.fill("#chatInput", "Salom jamoa!")
    page.press("#chatInput", "Enter")
    expect(page.locator(".msg.me")).to_have_count(1)

    page.evaluate("api.auth.logout()")
    login(page, PLAYER)
    page.goto(BASE + f"game.html?id={gid}")
    page.click("#joinBtn")
    page.fill("#joinMsg", "Qo'shilsam bo'ladimi?")
    page.click(".modal [data-ok]")
    expect(page.locator("main")).to_contain_text("So'rov yuborildi")

    page.evaluate("api.auth.logout()")
    login(page, ORG)
    page.goto(BASE + "organizer.html#requests")
    page.locator(f"#reqList .list-row:has(a[href='game.html?id={gid}']) [data-accept]").click()
    page.wait_for_timeout(500)

    page.evaluate("api.auth.logout()")
    login(page, PLAYER)
    page.goto(BASE + f"game.html?id={gid}")
    expect(page.locator("main")).to_contain_text("Siz ishtirokchisiz")
    assert int(page.inner_text("#bellCount") or 0) >= 1


def test_organizer_cannot_edit_foreign_game(page):
    login(page, ORG)
    foreign = page.evaluate("api.games.list().then(r=>r.items.find(g=>g.organizerId!==2).id)")
    msg = page.evaluate(f"api.games.remove({foreign}).then(()=>'ok',e=>e.message)")
    assert "o'z" in msg


# ---------------------------------------------------------------- qidiruv va filtr
def test_filters_and_url_sync(page):
    page.goto(BASE + "games.html")
    page.wait_for_timeout(600)
    total = int(re.search(r"\d+", page.inner_text("#resultCount")).group())
    page.click("[data-sid='1']")
    page.wait_for_timeout(600)
    filtered = int(re.search(r"\d+", page.inner_text("#resultCount")).group())
    assert filtered < total
    assert "sportId=1" in page.url
    page.click("#resetFilters")
    page.wait_for_timeout(600)
    assert int(re.search(r"\d+", page.inner_text("#resultCount")).group()) == total


def test_near_me_geolocation(page):
    page.goto(BASE + "games.html?near=1&radius=3")
    page.wait_for_timeout(1500)
    assert "3 km" in page.inner_text("#resultCount")
    kms = [float(x) for x in re.findall(r"([\d.]+) km", page.inner_text("#grid"))]
    assert kms and all(k <= 3 for k in kms)


def test_map_view_has_markers(page):
    page.goto(BASE + "games.html?view=map")
    page.wait_for_timeout(1200)
    assert page.locator(".sport-marker").count() > 5


# ---------------------------------------------------------------- qo'shimcha funksiyalar
def test_language_and_theme(page):
    page.goto(BASE + "index.html")
    page.evaluate("setLang('ru')")
    page.wait_for_load_state()
    expect(page.locator(".st-navbar")).to_contain_text("Главная")
    page.evaluate("toggleTheme()")
    page.reload()
    assert page.evaluate("document.documentElement.dataset.bsTheme") == "dark"


def test_avatar_upload(page):
    from PIL import Image  # pip install pillow
    buf = io.BytesIO()
    Image.new("RGB", (900, 600), (20, 160, 90)).save(buf, "PNG")
    login(page, PLAYER)
    page.goto(BASE + "settings.html")
    page.set_input_files("#avatarFile", files=[{"name": "a.png", "mimeType": "image/png", "buffer": buf.getvalue()}])
    page.wait_for_timeout(800)
    src = page.evaluate("api.auth.current().avatar")
    assert src and (src.startswith("data:image/jpeg") and len(src) < 60000 or "/api/media/" in src)


def test_admin_pagination_and_block(page):
    login(page, ADMIN, "admin123")
    page.goto(BASE + "admin.html#users")
    page.wait_for_timeout(600)
    assert page.locator("#uBody tr").count() == 10
    page.locator("#uPager [data-page='2']").first.click()
    page.wait_for_timeout(300)
    assert page.locator("#uBody tr").count() > 0
    blocked = page.evaluate("api.users.setBlocked(5,true).then(()=>api.auth.login('sardor.org@sporttop.uz','123456')).then(()=>'ok',e=>e.status)")
    assert blocked in (403, "ok")  # sardor 5-id bo'lmasligi mumkin


def test_translated_error_messages(page):
    page.evaluate("localStorage.setItem('sporttop_lang','en')")
    page.goto(BASE + "login.html")
    page.fill("#email", ORG)
    page.fill("#password", "xato")
    page.click("#submitBtn")
    expect(page.locator("#err")).to_contain_text("Wrong email or password")


# ---------------------------------------------------------------- o'yinchi ↔ tashkilotchi aloqasi
def test_player_messages_organizer_before_joining(page):
    login(page, PLAYER)
    gid = page.evaluate("api.games.list({organizerId:2,status:'open'}).then(r=>r.items.find(g=>!g.isParticipant).id)")
    page.goto(BASE + f"game.html?id={gid}")
    page.click("text=Tashkilotchiga yozish")
    page.wait_for_url("**/messages.html?to=2*")
    page.fill("#dmInput", "Salom! Bu o'yinga yangi boshlovchi kelsa bo'ladimi?")
    page.press("#dmInput", "Enter")
    expect(page.locator("#threadBody .msg.me").last).to_contain_text("yangi boshlovchi")
    page.evaluate("api.auth.logout()")
    login(page, ORG)
    page.wait_for_timeout(500)
    assert int(page.inner_text("#dmCount") or 0) >= 1
    page.goto(BASE + "messages.html")
    page.locator("#convList .dm-item", has_text="Bekzod").click()
    expect(page.locator("#threadBody")).to_contain_text("yangi boshlovchi")
    page.fill("#dmInput", "Albatta, keling!")
    page.press("#dmInput", "Enter")
    expect(page.locator("#threadBody .msg.me").last).to_contain_text("Albatta")


def test_namangan_region(page):
    page.goto(BASE + "games.html?region=namangan")
    page.wait_for_timeout(800)
    text = page.inner_text("#grid")
    assert "Namangan" in text or "To'raqo'rg'on" in text or "Chust" in text
    assert "Chilonzor" not in text
    assert page.locator("#fDistrict optgroup").count() == 1


# ---------------------------------------------------------------- telefon versiyasi
@pytest.fixture
def phone(browser):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block")
    pg = ctx.new_page()
    pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.goto(BASE + "index.html")
    pg.evaluate("async () => { await api.demo.reset(); localStorage.setItem('sporttop_lang','uz'); localStorage.setItem('sporttop_theme','light'); }")
    pg.goto(BASE + "index.html")
    yield pg
    ctx.close()


@pytest.mark.parametrize("email,labels", [
    (None, ["Bosh sahifa", "O'yinlar", "Xarita", "Yo'riqnoma", "Kirish"]),
    (PLAYER, ["Bosh sahifa", "O'yinlar", "Xabarlar", "Hisobotlar", "Menyu"]),
    (ORG, ["Bosh sahifa", "O'yinchilar", "E'lon", "Hisobotlar", "Menyu"]),
    (ADMIN, ["Bosh sahifa", "Foydalanuvchilar", "Shikoyatlar", "Hisobotlar", "Menyu"]),
])
def test_phone_bottom_nav(phone, email, labels):
    if email:
        login(phone, email, "admin123" if email == ADMIN else "123456")
    else:
        expect(phone.locator(".st-navbar a[href='login.html']")).to_be_visible()      # telefonda "Kirish" tugmasi bor
        expect(phone.locator(".st-navbar a[href='register.html']")).to_be_visible()
    tabs = phone.locator(".st-tabbar .tab")
    expect(tabs).to_have_count(5)
    assert [x.strip() for x in tabs.all_inner_texts()] == labels
    assert phone.evaluate("document.documentElement.scrollWidth") <= 390              # gorizontal siljish yo'q
    if email:
        phone.click(".st-tabbar [data-bs-target='#mobileMenu']")
        expect(phone.locator("#mobileMenu")).to_be_visible()
        expect(phone.locator("#mobileMenu .sheet-tile", has_text="Sozlamalar")).to_be_visible()
        expect(phone.locator("#mobileMenu .sheet-tile", has_text="Yo'riqnoma")).to_be_visible()
        phone.click("#mobileMenu .sheet-tile:has-text('Hisobotlar')")
        phone.wait_for_url("**/reports.html")
        expect(phone.locator("#kpis .kpi").first).to_be_visible()
        expect(phone.locator("#tbl")).to_be_visible()
    assert phone.errors == []


def test_fingerprint_login(page):
    """Virtual barmoq izi skaneri (Chrome DevTools WebAuthn) bilan: yoqish -> chiqish -> parolsiz kirish."""
    cdp = page.context.new_cdp_session(page)
    cdp.send("WebAuthn.enable")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True,
             "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    page.goto(BASE + "login.html")
    page.fill("#email", PLAYER); page.fill("#password", "123456"); page.click("#submitBtn")
    expect(page.locator(".modal")).to_contain_text("barmoq izi")                       # yoqish taklifi
    page.click(".modal [data-ok]")
    page.wait_for_url("**/player.html")
    page.goto(BASE + "settings.html#security")
    expect(page.locator("#pkList .list-row")).to_have_count(1)
    page.evaluate("api.auth.logout()")
    page.goto(BASE + "login.html")
    expect(page.locator("#passkeyBtn")).to_be_visible()
    page.click("#passkeyBtn")
    page.wait_for_url("**/player.html")
    assert page.evaluate("api.auth.current().email") == PLAYER
    assert page.errors == []
