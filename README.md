# SportTop — Sport jamoasi va o'yinchi topish platformasi

Futbol, basketbol, voleybol va boshqa sport turlari bo'yicha o'yin e'lonlari, o'yinchi qidirish, so'rov va takliflar, xarita, real vaqtli chat, Telegram bildirishnomalari va reyting tizimi.

| Qism | Texnologiya |
|---|---|
| Backend | Python 3.11+, **FastAPI**, SQLAlchemy 2, Alembic, JWT + bcrypt, WebSocket |
| Ma'lumotlar bazasi | **PostgreSQL** (testlarda SQLite) |
| Frontend | HTML + CSS + JavaScript, **Bootstrap 5**, Leaflet, Chart.js |
| Qo'shimcha | Telegram bot (Bot API), SMTP email, fon rejalashtiruvchisi, PWA |
| Joylash | Docker, docker-compose, Render.com (`render.yaml`) |

## Tuzilma

```
sport-platforma/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI ilovasi, frontendni ham tarqatadi
│   │   ├── config.py          # sozlamalar (.env)
│   │   ├── models.py          # 13 ta jadval
│   │   ├── schemas.py         # kiruvchi ma'lumot sxemalari
│   │   ├── security.py        # bcrypt, JWT, rol tekshiruvi, rate limit
│   │   ├── serializers.py     # JSON javoblar
│   │   ├── seed.py            # migratsiya + boshlang'ich/demo ma'lumotlar
│   │   ├── routers/           # auth, users, games, requests, social, stats, system
│   │   └── services/          # telegram, mailer, scheduler, realtime (WebSocket), notify, media, stats, i18n
│   ├── alembic/               # migratsiyalar
│   ├── tests/test_api.py      # 20 ta backend testi
│   ├── requirements.txt
│   └── .env.example
├── frontend/                  # 16 ta sahifa (HTML/CSS/JS)
├── tests/test_frontend.py     # 19 ta brauzer (E2E) testi
├── Dockerfile, docker-compose.yml, render.yaml
└── update_sw.py               # PWA kesh versiyasini yangilash
```

## 1. Ishga tushirish (lokal, Docker'siz)

**Kerak:** Python 3.11+, PostgreSQL 14+ (pgAdmin bilan o'rnatish qulay).

```bash
# 1) PostgreSQL'da baza yarating (pgAdmin yoki psql):
#    CREATE DATABASE sporttop;

# 2) Backend
cd sport-platforma/backend
python -m venv .venv
.venv\Scripts\activate            # Windows   (Linux/Mac: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # Linux/Mac: cp .env.example .env
#    .env ichida DATABASE_URL dagi parolni o'zingiznikiga moslang

# 3) Ishga tushirish
uvicorn app.main:app --reload
```

Brauzerda oching: **http://localhost:8000**. API hujjati (Swagger): **http://localhost:8000/docs**

Birinchi ishga tushishda jadvallar (Alembic migratsiyasi), sport turlari, administrator va demo ma'lumotlar avtomatik yaratiladi.

### Demo akkauntlar

| Rol | Email | Parol |
|---|---|---|
| Tashkilotchi | tashkilotchi@sporttop.uz | 123456 |
| O'yinchi | oyinchi@sporttop.uz | 123456 |
| Administrator | admin@sporttop.uz | admin123 (`.env` → `ADMIN_PASSWORD`) |

## 2. Docker bilan (eng oson)

```bash
cd sport-platforma
docker compose up --build
```

→ http://localhost:8000 (PostgreSQL ham konteynerda ko'tariladi).

## 3. Internetga joylash (GitHub + Supabase + Render, bepul)

**A. Supabase (ma'lumotlar bazasi)**
1. supabase.com → **New project** → nom, kuchli parol (yozib qo'ying), region: *Central EU (Frankfurt)*.
2. Loyiha ochilgach: yuqoridagi **Connect** → **Session pooler** satrini nusxalang:
   `postgresql://postgres.XXXX:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`
   `[YOUR-PASSWORD]` o'rniga parolni qo'ying. **Direct connection** satrini ishlatmang — Render unga ulana olmaydi (IPv6).
3. Jadvallarni qo'lda yaratish shart emas — sayt birinchi ishga tushganda migratsiyalar avtomatik bajariladi.

**B. GitHub**
1. github.com → **New repository** (masalan `sporttop`), Private yoki Public.
2. Loyiha papkasida (`sport-platforma`):
   ```
   git init
   git add .
   git commit -m "SportTop"
   git branch -M main
   git remote add origin https://github.com/LOGIN/sporttop.git
   git push -u origin main
   ```
   `.env`, `venv`, `*.db` fayllari `.gitignore` tufayli yuklanmaydi — parollar GitHub'ga chiqmaydi.

**C. Render (sayt)**
1. render.com → GitHub bilan kiring → **New → Blueprint** → `sporttop` repozitoriyni tanlang.
2. So'raladigan qiymatlar:
   - `DATABASE_URL` — Supabase'dan olingan Session pooler satri
   - `PUBLIC_URL` — masalan `https://sporttop.onrender.com` (nomni bilgach keyin ham o'zgartirsa bo'ladi)
   - `ADMIN_PASSWORD` — admin@sporttop.uz uchun parol
   - Telegram qiymatlari — ixtiyoriy, bo'sh qoldirsa bo'ladi
3. **Apply** → 3–5 daqiqada build tugaydi, sayt `https://<nom>.onrender.com` da ochiladi.
4. Tekshirish: `https://<nom>.onrender.com/api/health` → `{"status":"ok"}`.

Eslatmalar:
- Render bepul tarifda 15 daqiqa faoliyatsizlikdan so'ng "uxlaydi", keyingi ochilish ~1 daqiqa oladi.
- Supabase bepul loyihasi 7 kun umuman ishlatilmasa pauza qilinadi — dashboard'dan **Restore** bosiladi.
- Taqdimotdan keyin haqiqiy foydalanish uchun Render → Environment'da `DEMO_MODE=false` va `SEED_DEMO=false` qiling.
- Kod o'zgarsa: `git add . && git commit -m "..." && git push` — Render avtomatik qayta joylaydi.

## 4. Telegram botni ulash (ixtiyoriy)

1. Telegramda **@BotFather** → `/newbot` → token oling.
2. `.env`: `TELEGRAM_BOT_TOKEN=...`, `TELEGRAM_BOT_USERNAME=BotningNomi`.
3. Lokal ishlab chiqishda `TELEGRAM_MODE=polling` (sozlash shart emas). Serverda `webhook` va `TELEGRAM_WEBHOOK_SECRET` ishlating.
4. Saytda: Sozlamalar → Telegram bot → **Botni ulash** → botda **START** bosing.

Bot buyruqlari: `/games` — kelgusi o'yinlarim, `/stop` — bildirishnomalarni o'chirish.

Token kiritilmasa, sayt Telegram ulanishini demo rejimda taqlid qiladi.

## 5. Email (parolni tiklash)

`.env` da `SMTP_*` sozlamalarini kiriting. Gmail uchun: `smtp.gmail.com:587`, parol sifatida **ilova paroli** ishlatiladi. SMTP sozlanmagan bo'lsa, tiklash havolasi server logiga yoziladi, ishlab chiqishda shundan foydalanish mumkin.

## Imkoniyatlar

**Topshiriqdagi talablar**
- Ro'yxatdan o'tish va kirish, 3 ta rol (tashkilotchi, o'yinchi, admin). Admin ro'yxatdan o'tishda tanlanmaydi.
- O'yin e'lonlari bo'yicha CRUD; qidiruv va 10+ mezon bo'yicha filtr (sport, tuman, daraja, sana, kun vaqti, bo'sh joy, narx, radius)
- Rollarga asoslangan avtorizatsiya: har bir API endpointda server tomonda tekshiriladi
- Responsive interfeys: telefon, planshet, kompyuter
- 3 ta shaxsiy kabinet, e'lon tafsiloti, xarita, bildirishnomalar, reyting/sharh, statistika, admin panel

**Qo'shimcha**
- **Shaxsiy xabarlar** (o'yinchi ↔ tashkilotchi): o'yinga qo'shilishdan oldin savol berish, kelishish; real vaqtda, o'qildi belgisi bilan
- **Hududlar:** Toshkent shahri (12 tuman) va Namangan viloyati (shahar + 11 tuman); filtr va xaritada hudud tanlash
- Real vaqtli guruh chati va bildirishnomalar (WebSocket)
- Telegram bot
- Email orqali parolni tiklash
- "Siz uchun" aqlli tavsiyalar
- Ishonchlilik foizi ("kelmadi" belgisi), 9 ta yutuq
- Jamoalarni reyting bo'yicha teng bo'lish
- O'yindan 2 soat oldin avtomatik eslatma
- Haftalik takroriy o'yinlarni avtomatik yaratish
- Rasm yuklash (bazada saqlanadi)
- CSV eksport, shikoyat tizimi
- 3 til (o'zbek, rus, ingliz), qorong'i tema, PWA
- Accessibility: WCAG 2 AA, axe-core bilan tekshirilgan

**Xavfsizlik**
- Parollar bcrypt bilan xeshlanadi
- JWT tokenlar
- Kirishga urinishlar cheklangan (rate limit)
- Rasm faylining ichi tekshiriladi
- Parolni tiklash tokeni bir martalik va 1 soat amal qiladi
- Xavfsizlik sarlavhalari (headers)
- Production rejimida `SECRET_KEY` majburiy

## Telefon versiyasi

- Telefonda (992 px dan kichik ekran) pastda **5 bo'limli menyu** chiqadi, bo'limlar rolga qarab o'zgaradi:
  - Mehmon: Bosh sahifa · O'yinlar · Xarita · Yo'riqnoma · Kirish
  - O'yinchi: Bosh sahifa · O'yinlar · Xabarlar · Hisobotlar · Menyu
  - Tashkilotchi: Bosh sahifa · O'yinchilar · **＋ E'lon** · Hisobotlar · Menyu
  - Admin: Bosh sahifa · Foydalanuvchilar · Shikoyatlar · Hisobotlar · Menyu
- **Menyu** pastdan ochiladigan oyna: profil, barcha bo'limlar, sozlamalar, yo'riqnoma, ilova haqida, til, tema, chiqish.
- `reports.html` — har bir rol uchun hisobot (ko'rsatkichlar, grafiklar, jadval, davr filtri, CSV va PDF).
- `help.html` — rollar bo'yicha yo'riqnoma, savol-javob, telefonga o'rnatish, ilova haqida.

## Barmoq izi bilan kirish (WebAuthn / passkey)

1. Parol bilan kiring → telefon barmoq izi skanerini qo'llasa, yoqish taklif qilinadi
   (yoki **Sozlamalar → Xavfsizlik → Ushbu qurilmani qo'shish**).
2. Keyingi safar kirish sahifasida **Barmoq izi bilan kirish** tugmasi.
3. Barmoq izi qurilmadan chiqmaydi: serverda faqat ochiq kalit (`webauthn_credentials` jadvali) saqlanadi,
   imzo `backend/app/routers/webauthn.py` da `webauthn` kutubxonasi bilan tekshiriladi.
4. Faqat **https** (yoki `localhost`) orqali ishlaydi — Render manzili https, shuning uchun telefonda ishlaydi.

## Xarita

- Backend orqali ishlaganda xarita bo'laklari `/api/tiles/...` dan olinadi. Server OpenStreetMap'dan to'g'ri User-Agent bilan oladi va diskda keshlaydi, OSM rad etsa Esri xaritasiga o'tadi.
- Backendsiz (demo) rejimda to'g'ridan-to'g'ri Esri xaritasi ishlatiladi. U kalit talab qilmaydi.

## Demo rejim (backendsiz)

`frontend` papkasini oddiy statik server bilan ochsangiz ham sayt ishlaydi: `python -m http.server` yoki GitHub Pages. Bu holatda ma'lumotlar brauzerda (localStorage) saqlanadi. Bu rejim `frontend/js/config.js` dagi `window.SPORTTOP_API = null` orqali tanlanadi. Backend frontendni o'zi tarqatganda bu fayl avtomatik almashadi.

## Testlar

```bash
# Backend (20 ta test, PostgreSQL shart emas)
cd backend
pip install -r requirements-dev.txt
pytest -q

# Brauzer testlari (19 ta)
pip install pytest playwright pillow
playwright install chromium
pytest tests -v                                # demo rejim
E2E_BASE=http://localhost:8000/ pytest tests   # backend rejimi (server ishlab turgan bo'lsin, LOGIN_RATE_LIMIT=1000)
```

## Yangi versiyaga o'tish (eski o'rnatilgan loyihani yangilash)

1. Eski papkadagi `backend\.env` faylini va `.venv` papkasini saqlab qo'ying.
2. Zipdagi `backend`, `frontend`, `tests` papkalarini eski papka ustiga nusxalang (almashtirish).
3. Serverni qayta ishga tushiring: yangi jadvallar o'zi qo'shiladi.
4. Yangi demo ma'lumotlarni (Namangan, xabarlar) ko'rish uchun saytning pastidagi **"Demo ma'lumotlarni tiklash"** havolasini bosing.

## Ishlab chiqish bo'yicha eslatmalar

- **Model o'zgarsa:** `cd backend && alembic revision --autogenerate -m "tavsif" && alembic upgrade head`.
- **Frontend fayllari o'zgarsa:** `python update_sw.py`. Shunda PWA keshi yangilanadi va foydalanuvchiga "Yangi versiya tayyor" xabari chiqadi.
- **Production:** `ENVIRONMENT=production`, kuchli `SECRET_KEY`, `DEMO_MODE=false`, `CORS_ORIGINS` ni o'z domeningizga cheklang.
- **Open Graph:** joylashtirgach `og:image` ni to'liq `https://` manzilga o'zgartiring.
