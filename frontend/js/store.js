/* =========================================================
   SportTop — API qatlami (hozircha DEMO rejim)
   ---------------------------------------------------------
   Barcha sahifalar faqat `api.*` funksiyalarini chaqiradi.
   Hozir ma'lumotlar brauzerning localStorage'ida saqlanadi.
   Backend (FastAPI) tayyor bo'lgach, shu fayldagi funksiyalar
   ichi `fetch('/api/...')` so'rovlariga almashtiriladi —
   sahifalar kodi o'zgarmaydi.
   Rol tekshiruvlari ham bu yerda (backenddagi kabi) bajariladi.
   ========================================================= */

const DB_KEY = "sporttop_db_v1";
const SESSION_KEY = "sporttop_session";
const channel = ("BroadcastChannel" in window) ? new BroadcastChannel("sporttop") : null;

class ApiError extends Error {
  // vars — tarjima qilinganda xabar ichiga qo'yiladigan qiymatlar
  constructor(message, status = 400, vars = null) { super(message); this.status = status; this.vars = vars; this.tpl = vars ? null : message; }
}

const MONTH_SHORT = { uz: ["Yan", "Fev", "Mar", "Apr", "May", "Iyun", "Iyul", "Avg", "Sen", "Okt", "Noy", "Dek"], ru: ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"], en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] };
const monthShort = (d) => (MONTH_SHORT[localStorage.getItem("sporttop_lang") || "uz"] || MONTH_SHORT.uz)[d.getMonth()];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));

let DB = null;
function loadDB() {
  try { DB = JSON.parse(localStorage.getItem(DB_KEY)); } catch { DB = null; }
  if (!DB || DB.version !== 2) { DB = buildSeed(); saveDB(); }   // versiya o'zgarsa demo ma'lumotlar yangilanadi
  return DB;
}
function saveDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); }
  catch (e) {
    loadDB(); // o'zgarishni bekor qilish (xotiradagi holatni qaytarish)
    throw new ApiError("Brauzer xotirasi to'ldi. Kichikroq rasm tanlang yoki demo ma'lumotlarni tiklang.", 507);
  }
}
function nextId(arr) { return arr.reduce((m, x) => Math.max(m, x.id), 0) + 1; }
loadDB();

// Boshqa tabda o'zgarish bo'lsa — qayta yuklash
window.addEventListener("storage", (e) => { if (e.key === DB_KEY) loadDB(); });

/* ---------- Sessiya ---------- */
function sessionUserId() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY))?.userId || null; } catch { return null; }
}
function me() {
  const id = sessionUserId();
  const u = id && DB.users.find(x => x.id === id);
  if (u && u.blocked) { localStorage.removeItem(SESSION_KEY); return null; }
  return u || null;
}
function requireAuth(...roles) {
  const u = me();
  if (!u) throw new ApiError("Avval tizimga kiring", 401);
  if (roles.length && !roles.includes(u.role)) throw new ApiError("Bu amal uchun huquqingiz yo'q", 403);
  return u;
}
function publicUser(u) { if (!u) return null; const { password, ...rest } = u; return rest; }

/* ---------- Hisoblanadigan maydonlar ---------- */
function gameStatus(g) {
  if (g.status === "cancelled") return "cancelled";
  const end = new Date(g.startsAt).getTime() + g.duration * 60000;
  if (end < Date.now()) return "finished";
  if (new Date(g.startsAt).getTime() < Date.now()) return "live";
  return g.participants.length >= g.needed ? "full" : "open";
}
function haversine(a, b) {
  const R = 6371, toR = (x) => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function enrichGame(g, opts = {}) {
  const sport = DB.sports.find(s => s.id === g.sportId) || { name: { uz: "Sport" }, emoji: "🏅", color: "#64748b" };
  const district = DISTRICTS.find(d => d.id === g.districtId);
  const organizer = publicUser(DB.users.find(u => u.id === g.organizerId));
  const st = gameStatus(g);
  const out = {
    ...clone(g), status: st, sport, district, organizer,
    joined: g.participants.length, spotsLeft: Math.max(0, g.needed - g.participants.length),
    organizerRating: userRating(g.organizerId).avg,
  };
  if (opts.near) out.distance = haversine(opts.near, g);
  const u = me();
  if (u) {
    out.isMine = g.organizerId === u.id;
    out.isParticipant = g.participants.includes(u.id);
    out.isFavorite = DB.favorites.some(f => f.userId === u.id && f.gameId === g.id);
    const req = DB.requests.filter(r => r.gameId === g.id && r.playerId === u.id).sort((a, b) => b.id - a.id)[0];
    out.myRequest = req ? clone(req) : null;
    const inv = DB.invitations.find(i => i.gameId === g.id && i.playerId === u.id && i.status === "pending");
    out.myInvitation = inv ? clone(inv) : null;
  }
  return out;
}
function userRating(userId) {
  const rs = DB.reviews.filter(r => r.toId === userId);
  const avg = rs.length ? rs.reduce((s, r) => s + r.rating, 0) / rs.length : 0;
  return { avg: Math.round(avg * 10) / 10, count: rs.length };
}
function userStats(u) {
  const finished = DB.games.filter(g => gameStatus(g) === "finished");
  const attended = finished.filter(g => g.participants.includes(u.id));
  const noShows = attended.filter(g => (g.noShowIds || []).includes(u.id)).length;
  const played = attended.length - noShows;
  const organized = DB.games.filter(g => g.organizerId === u.id);
  const upcoming = DB.games.filter(g => ["open", "full", "live"].includes(gameStatus(g)) && (g.participants.includes(u.id) || g.organizerId === u.id));
  const reliability = attended.length ? Math.round((played / attended.length) * 100) : 100;
  const rating = userRating(u.id);
  const early = attended.some(g => new Date(g.startsAt).getHours() < 9);
  const msgs = DB.messages.filter(m => m.userId === u.id).length;
  const stats = { played, attended: attended.length, noShows, organized: organized.length, upcoming: upcoming.length, reliability, rating: rating.avg, reviews: rating.count, early, msgs };
  stats.badges = BADGES.map(b => ({ ...b, earned: b.test(stats, u) })).map(({ test, ...b }) => b);
  return stats;
}
const BADGES = [
  { key: "first",    emoji: "🎉", name: "Birinchi o'yin",  desc: "1 ta o'yinda qatnashgan",            test: (s) => s.played >= 1 },
  { key: "five",     emoji: "🔥", name: "Faol o'yinchi",   desc: "5 ta o'yinda qatnashgan",            test: (s) => s.played >= 5 },
  { key: "ten",      emoji: "🏆", name: "10 ta o'yin",     desc: "10 ta o'yinda qatnashgan",           test: (s) => s.played >= 10 },
  { key: "reliable", emoji: "🛡️", name: "Ishonchli",       desc: "3+ o'yin, 95%+ ishonchlilik",       test: (s) => s.attended >= 3 && s.reliability >= 95 },
  { key: "star",     emoji: "⭐", name: "Yulduz",          desc: "O'rtacha baho 4.5+ (3+ sharh)",      test: (s) => s.reviews >= 3 && s.rating >= 4.5 },
  { key: "org",      emoji: "📣", name: "Tashkilotchi",    desc: "5+ o'yin tashkil qilgan",            test: (s) => s.organized >= 5 },
  { key: "multi",    emoji: "🧩", name: "Ko'p qirrali",    desc: "3+ sport turi bilan shug'ullanadi",  test: (s, u) => (u.sports || []).length >= 3 },
  { key: "early",    emoji: "🌅", name: "Erta turuvchi",   desc: "Soat 9:00 dan oldingi o'yinda",       test: (s) => s.early },
  { key: "social",   emoji: "💬", name: "Suhbatdosh",      desc: "Chatda 5+ xabar yozgan",             test: (s) => s.msgs >= 5 },
];
function fullUser(u) {
  const p = publicUser(u);
  return { ...p, district: DISTRICTS.find(d => d.id === u.districtId), stats: userStats(u) };
}

/* ---------- Bildirishnoma (sayt ichida + Telegram simulyatsiyasi) ---------- */
// tpl — o'zbekcha shablon ({title}, {name}...), vars — qiymatlar. Ko'rsatishda foydalanuvchi tiliga tarjima qilinadi.
function fillTpl(tpl, vars = {}) { let s = tpl; for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]); return s; }
function notify(userId, type, tpl, link = "", vars = {}) {
  const u = DB.users.find(x => x.id === userId);
  if (!u) return;
  const n = { id: nextId(DB.notifications), userId, type, tpl, vars, text: fillTpl(tpl, vars), link, read: false, createdAt: new Date().toISOString(), telegram: !!u.telegramLinked };
  DB.notifications.push(n);
  channel?.postMessage({ type: "notification", userId });
}

/* =========================================================
   PUBLIC API
   ========================================================= */
var api = {
  /* ---------------- AUTH ---------------- */
  auth: {
    async login(email, password) {
      await sleep(250);
      const u = DB.users.find(x => x.email.toLowerCase() === String(email).trim().toLowerCase());
      if (!u || u.password !== password) throw new ApiError("Email yoki parol noto'g'ri", 401);
      if (u.blocked) throw new ApiError("Akkauntingiz administrator tomonidan bloklangan", 403);
      u.lastSeen = new Date().toISOString(); saveDB();
      localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: u.id, token: "demo-" + u.id + "-" + Date.now() }));
      return publicUser(u);
    },
    async register(data) {
      await sleep(300);
      if (!["organizer", "player"].includes(data.role)) throw new ApiError("Noto'g'ri rol tanlandi", 400); // admin ro'yxatdan o'tolmaydi
      if (!data.name || data.name.trim().length < 3) throw new ApiError("Ism kamida 3 ta belgidan iborat bo'lsin");
      if (!/^\S+@\S+\.\S+$/.test(data.email || "")) throw new ApiError("Email noto'g'ri formatda");
      if ((data.password || "").length < 6) throw new ApiError("Parol kamida 6 ta belgi bo'lsin");
      if (DB.users.some(u => u.email.toLowerCase() === data.email.toLowerCase())) throw new ApiError("Bu email bilan allaqachon ro'yxatdan o'tilgan", 409);
      const u = {
        id: nextId(DB.users), name: data.name.trim(), email: data.email.trim().toLowerCase(), password: data.password, role: data.role,
        phone: data.phone || "", districtId: +data.districtId || 2, sports: data.sports || [], level: data.level || "beginner",
        bio: "", telegram: "", telegramLinked: false, blocked: false, noShows: 0, position: "",
        availability: Object.fromEntries(DAYS.map(d => [d, []])), createdAt: new Date().toISOString(), lastSeen: new Date().toISOString(), lang: "uz",
      };
      u.avatarColor = AVATAR_COLORS[u.id % AVATAR_COLORS.length];
      DB.users.push(u);
      notify(u.id, "welcome", data.role === "organizer"
        ? "SportTop'ga xush kelibsiz! Birinchi o'yin e'loningizni joylang."
        : "SportTop'ga xush kelibsiz! Profilingizni to'ldiring va o'yinlarga qo'shiling.", data.role === "organizer" ? "game-form.html" : "settings.html");
      saveDB();
      localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: u.id, token: "demo-" + u.id }));
      return publicUser(u);
    },
    logout() { localStorage.removeItem(SESSION_KEY); },
    current() { const u = me(); return u ? publicUser(u) : null; },
    async changePassword(oldPw, newPw) {
      await sleep(200);
      const u = requireAuth();
      if (u.password !== oldPw) throw new ApiError("Joriy parol noto'g'ri");
      if ((newPw || "").length < 6) throw new ApiError("Yangi parol kamida 6 ta belgi bo'lsin");
      u.password = newPw; saveDB();
    },
    async resetPassword(email) {
      await sleep(400);
      // Demo: haqiqiy tizimda emailga havola yuboriladi
      return { ok: true };
    },
  },

  /* ---------------- SPORTS ---------------- */
  sports: {
    list() { return clone(DB.sports); },
    async create(data) {
      requireAuth("admin");
      if (!data.uz) throw new ApiError("Nomini kiriting");
      const s = { id: nextId(DB.sports), key: data.uz.toLowerCase(), name: { uz: data.uz, ru: data.ru || data.uz, en: data.en || data.uz }, emoji: data.emoji || "🏅", color: data.color || "#0f9d58", positions: data.positions || [] };
      DB.sports.push(s); saveDB(); return s;
    },
    async update(id, data) {
      requireAuth("admin");
      const s = DB.sports.find(x => x.id === id); if (!s) throw new ApiError("Topilmadi", 404);
      Object.assign(s, data); saveDB(); return s;
    },
    async remove(id) {
      requireAuth("admin");
      if (DB.games.some(g => g.sportId === id)) throw new ApiError("Bu sport turida e'lonlar bor — avval ularni o'chiring");
      DB.sports = DB.sports.filter(s => s.id !== id); saveDB();
    },
  },

  /* ---------------- USERS ---------------- */
  users: {
    async get(id) {
      await sleep(80);
      const u = DB.users.find(x => x.id === +id);
      if (!u) throw new ApiError("Foydalanuvchi topilmadi", 404);
      return fullUser(u);
    },
    async list(f = {}) {
      await sleep(120);
      let list = DB.users.filter(u => u.role !== "admin" || f.includeAdmins);
      if (f.role) list = list.filter(u => u.role === f.role);
      if (f.sportId) list = list.filter(u => u.sports.includes(+f.sportId));
      if (f.level) list = list.filter(u => u.level === f.level);
      if (f.region) list = list.filter(u => DISTRICTS.find(d => d.id === u.districtId)?.region === f.region);
      if (f.districtId) list = list.filter(u => u.districtId === +f.districtId);
      if (f.day) list = list.filter(u => (u.availability?.[f.day] || []).length && (!f.slot || u.availability[f.day].includes(f.slot)));
      if (f.q) { const q = f.q.toLowerCase(); list = list.filter(u => u.name.toLowerCase().includes(q) || u.email.includes(q) || (u.position || "").toLowerCase().includes(q)); }
      if (!f.includeBlocked) list = list.filter(u => !u.blocked);
      let out = list.map(fullUser);
      const sorts = {
        rating: (a, b) => b.stats.rating - a.stats.rating || b.stats.reviews - a.stats.reviews,
        games: (a, b) => b.stats.played - a.stats.played,
        reliability: (a, b) => b.stats.reliability - a.stats.reliability,
        new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        name: (a, b) => a.name.localeCompare(b.name),
      };
      out.sort(sorts[f.sort || "rating"]);
      return out;
    },
    async update(id, patch) {
      await sleep(200);
      const cur = requireAuth();
      if (cur.id !== +id && cur.role !== "admin") throw new ApiError("Faqat o'z profilingizni tahrirlay olasiz", 403);
      const u = DB.users.find(x => x.id === +id);
      const allowed = ["name", "phone", "districtId", "sports", "level", "bio", "telegram", "availability", "position", "lang", "avatar"];
      for (const k of allowed) if (k in patch) u[k] = patch[k];
      if (patch.email && patch.email !== u.email) {
        if (DB.users.some(x => x.email === patch.email)) throw new ApiError("Bu email band");
        u.email = patch.email;
      }
      saveDB(); return fullUser(u);
    },
    // Demo rejimda haqiqiy bot yo'q — ulanish taqlid qilinadi
    async telegramInfo() { return { botEnabled: false, url: "" }; },
    async linkTelegram(linked) {
      await sleep(500);
      const u = requireAuth();
      u.telegramLinked = linked;
      if (linked) notify(u.id, "telegram", "Telegram bot muvaffaqiyatli ulandi! Endi bildirishnomalar Telegram'ga ham keladi.", "settings.html");
      saveDB(); return linked;
    },
    async setBlocked(id, blocked) {
      requireAuth("admin");
      const u = DB.users.find(x => x.id === +id);
      if (u.role === "admin") throw new ApiError("Administratorni bloklab bo'lmaydi");
      u.blocked = blocked; saveDB();
    },
    async remove(id) {
      requireAuth("admin");
      const u = DB.users.find(x => x.id === +id);
      if (u.role === "admin") throw new ApiError("Administratorni o'chirib bo'lmaydi");
      const uid = +id;
      const gone = DB.games.filter(g => g.organizerId === uid).map(g => g.id);
      DB.users = DB.users.filter(x => x.id !== uid);
      DB.games = DB.games.filter(g => g.organizerId !== uid);
      DB.games.forEach(g => g.participants = g.participants.filter(p => p !== uid));
      DB.requests = DB.requests.filter(r => r.playerId !== uid && !gone.includes(r.gameId));
      DB.invitations = DB.invitations.filter(i => i.playerId !== uid && i.organizerId !== uid);
      DB.reviews = DB.reviews.filter(r => r.fromId !== uid && r.toId !== uid);
      DB.messages = DB.messages.filter(m => m.userId !== uid && !gone.includes(m.gameId));
      DB.favorites = DB.favorites.filter(f => f.userId !== uid && !gone.includes(f.gameId));
      DB.notifications = DB.notifications.filter(n => n.userId !== uid);
      DB.reports = DB.reports.filter(r => r.fromId !== uid);
      DB.dms = (DB.dms || []).filter(m => m.fromId !== uid && m.toId !== uid);
      saveDB();
    },
  },

  /* ---------------- GAMES ---------------- */
  games: {
    async list(f = {}) {
      await sleep(150);
      let list = DB.games.slice();
      const statusOf = (g) => gameStatus(g);
      if (f.scope === "upcoming" || !f.scope) list = list.filter(g => ["open", "full", "live"].includes(statusOf(g)));
      if (f.scope === "past") list = list.filter(g => statusOf(g) === "finished");
      if (f.status) list = list.filter(g => statusOf(g) === f.status);
      if (f.organizerId) list = list.filter(g => g.organizerId === +f.organizerId);
      if (f.participantId) list = list.filter(g => g.participants.includes(+f.participantId));
      if (f.sportId) { const ids = String(f.sportId).split(",").map(Number); list = list.filter(g => ids.includes(g.sportId)); }
      if (f.region) list = list.filter(g => DISTRICTS.find(d => d.id === g.districtId)?.region === f.region);
      if (f.districtId) list = list.filter(g => g.districtId === +f.districtId);
      if (f.level) list = list.filter(g => g.level === f.level || g.level === "any");
      if (f.dateFrom) list = list.filter(g => new Date(g.startsAt) >= new Date(f.dateFrom + "T00:00"));
      if (f.dateTo) list = list.filter(g => new Date(g.startsAt) <= new Date(f.dateTo + "T23:59"));
      if (f.freeSpots) list = list.filter(g => g.participants.length < g.needed);
      if (f.freeEntry) list = list.filter(g => !g.price);
      if (f.timeOfDay) { const slot = TIME_SLOTS.find(t => t.key === f.timeOfDay); list = list.filter(g => { const h = new Date(g.startsAt).getHours(); return h >= slot.range[0] && h < slot.range[1]; }); }
      if (f.q) { const q = f.q.toLowerCase(); list = list.filter(g => (g.title + " " + g.address + " " + g.description).toLowerCase().includes(q) || DB.sports.find(s => s.id === g.sportId)?.name.uz.toLowerCase().includes(q)); }
      if (f.ids) list = list.filter(g => f.ids.includes(g.id));
      let out = list.map(g => enrichGame(g, { near: f.near }));
      if (f.near && f.radius) out = out.filter(g => g.distance <= +f.radius);
      const sorts = {
        soon: (a, b) => new Date(a.startsAt) - new Date(b.startsAt),
        recent: (a, b) => new Date(b.startsAt) - new Date(a.startsAt),
        new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        near: (a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9),
        spots: (a, b) => b.spotsLeft - a.spotsLeft,
        price: (a, b) => a.price - b.price,
        popular: (a, b) => b.views - a.views,
      };
      out.sort(sorts[f.sort || (f.scope === "past" ? "recent" : "soon")]);
      const total = out.length;
      if (f.limit) out = out.slice(f.offset || 0, (f.offset || 0) + f.limit);
      return { items: out, total };
    },
    async get(id) {
      await sleep(100);
      const g = DB.games.find(x => x.id === +id);
      if (!g) throw new ApiError("E'lon topilmadi yoki o'chirilgan", 404);
      g.views = (g.views || 0) + 1; saveDB();
      const out = enrichGame(g);
      out.participantUsers = g.participants.map(pid => DB.users.find(u => u.id === pid)).filter(Boolean).map(u => ({ ...publicUser(u), rating: userRating(u.id).avg, noShow: (g.noShowIds || []).includes(u.id) }));
      out.organizerFull = fullUser(DB.users.find(u => u.id === g.organizerId));
      return out;
    },
    validate(d) {
      if (!d.title || d.title.trim().length < 4) throw new ApiError("Sarlavha kamida 4 ta belgi bo'lsin");
      if (!d.sportId) throw new ApiError("Sport turini tanlang");
      if (!d.startsAt || isNaN(new Date(d.startsAt))) throw new ApiError("Sana va vaqtni kiriting");
      if (new Date(d.startsAt) < new Date()) throw new ApiError("O'yin vaqti o'tib ketgan sana bo'lishi mumkin emas");
      if (!d.lat || !d.lng) throw new ApiError("Xaritadan maydon joylashuvini belgilang");
      if (!d.address) throw new ApiError("Manzilni kiriting");
      if (!(+d.needed >= 2 && +d.needed <= 50)) throw new ApiError("O'yinchilar soni 2 dan 50 gacha bo'lsin");
    },
    async create(d) {
      await sleep(250);
      const u = requireAuth("organizer");
      api.games.validate(d);
      const g = {
        id: nextId(DB.games), organizerId: u.id, sportId: +d.sportId, title: d.title.trim(), description: d.description || "",
        startsAt: new Date(d.startsAt).toISOString(), duration: +d.duration || 90, districtId: +d.districtId, address: d.address,
        lat: +d.lat, lng: +d.lng, needed: +d.needed, level: d.level || "any", price: +d.price || 0, positions: d.positions || [],
        recurring: !!d.recurring, status: "open", participants: [], noShowIds: [], createdAt: new Date().toISOString(), views: 0,
        image: d.image || null,
      };
      DB.games.push(g);
      // Mos o'yinchilarga bildirishnoma ("Siz uchun yangi o'yin")
      DB.users.filter(p => p.role === "player" && !p.blocked && p.sports.includes(g.sportId) && p.districtId === g.districtId)
        .slice(0, 10).forEach(p => notify(p.id, "new_game", "Hududingizda yangi o'yin: \"{title}\"", `game.html?id=${g.id}`, { title: g.title }));
      saveDB(); return enrichGame(g);
    },
    async update(id, d) {
      await sleep(250);
      const u = requireAuth("organizer", "admin");
      const g = DB.games.find(x => x.id === +id);
      if (!g) throw new ApiError("Topilmadi", 404);
      if (u.role !== "admin" && g.organizerId !== u.id) throw new ApiError("Faqat o'z e'loningizni tahrirlay olasiz", 403);
      api.games.validate(d);
      if (+d.needed < g.participants.length) throw new ApiError("Allaqachon {n} ta o'yinchi qo'shilgan — sonni kamaytirib bo'lmaydi", 400, { n: g.participants.length });
      const timeChanged = new Date(d.startsAt).toISOString() !== g.startsAt;
      Object.assign(g, {
        sportId: +d.sportId, title: d.title.trim(), description: d.description || "", startsAt: new Date(d.startsAt).toISOString(),
        duration: +d.duration || 90, districtId: +d.districtId, address: d.address, lat: +d.lat, lng: +d.lng, needed: +d.needed,
        level: d.level || "any", price: +d.price || 0, positions: d.positions || [], recurring: !!d.recurring,
        image: d.image || null,
      });
      g.participants.forEach(pid => notify(pid, "updated", timeChanged ? "\"{title}\" o'yini vaqti o'zgardi!" : "\"{title}\" o'yini ma'lumotlari yangilandi", `game.html?id=${g.id}`, { title: g.title }));
      saveDB(); return enrichGame(g);
    },
    async remove(id) {
      await sleep(200);
      const u = requireAuth("organizer", "admin");
      const g = DB.games.find(x => x.id === +id);
      if (!g) throw new ApiError("Topilmadi", 404);
      if (u.role !== "admin" && g.organizerId !== u.id) throw new ApiError("Faqat o'z e'loningizni o'chira olasiz", 403);
      g.participants.forEach(pid => notify(pid, "cancelled", "\"{title}\" o'yini o'chirildi", "games.html", { title: g.title }));
      if (u.role === "admin") notify(g.organizerId, "admin", "\"{title}\" e'loningiz administrator tomonidan o'chirildi", "organizer.html", { title: g.title });
      DB.games = DB.games.filter(x => x.id !== g.id);
      DB.requests = DB.requests.filter(r => r.gameId !== g.id);
      DB.invitations = DB.invitations.filter(r => r.gameId !== g.id);
      DB.favorites = DB.favorites.filter(r => r.gameId !== g.id);
      DB.messages = DB.messages.filter(r => r.gameId !== g.id);
      saveDB();
    },
    async cancel(id) {
      await sleep(200);
      const u = requireAuth("organizer");
      const g = DB.games.find(x => x.id === +id);
      if (g.organizerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      g.status = "cancelled";
      g.participants.forEach(pid => notify(pid, "cancelled", "Afsuski, \"{title}\" o'yini bekor qilindi", `game.html?id=${g.id}`, { title: g.title }));
      saveDB();
    },
    async leave(id) {
      await sleep(200);
      const u = requireAuth("player");
      const g = DB.games.find(x => x.id === +id);
      if (!g.participants.includes(u.id)) throw new ApiError("Siz bu o'yinda emassiz");
      g.participants = g.participants.filter(p => p !== u.id);
      DB.requests.filter(r => r.gameId === g.id && r.playerId === u.id && r.status === "accepted").forEach(r => r.status = "left");
      notify(g.organizerId, "left", "{name} \"{title}\" o'yinidan chiqdi — 1 ta joy bo'shadi", `game.html?id=${g.id}`, { name: u.name, title: g.title });
      saveDB();
    },
    async removeParticipant(gameId, playerId) {
      await sleep(150);
      const u = requireAuth("organizer");
      const g = DB.games.find(x => x.id === +gameId);
      if (g.organizerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      g.participants = g.participants.filter(p => p !== +playerId);
      notify(+playerId, "removed", "Siz \"{title}\" o'yini tarkibidan chiqarildingiz", `game.html?id=${g.id}`, { title: g.title });
      saveDB();
    },
    async markNoShow(gameId, playerId, value) {
      const u = requireAuth("organizer");
      const g = DB.games.find(x => x.id === +gameId);
      if (g.organizerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      if (gameStatus(g) !== "finished") throw new ApiError("Davomatni faqat o'yin tugagandan keyin belgilash mumkin");
      g.noShowIds = g.noShowIds || [];
      g.noShowIds = value ? [...new Set([...g.noShowIds, +playerId])] : g.noShowIds.filter(x => x !== +playerId);
      saveDB();
    },
    async splitTeams(gameId) {
      await sleep(300);
      const g = DB.games.find(x => x.id === +gameId);
      // Reyting bo'yicha "ilon" usulida teng bo'lish: 1-2-2-1...
      const ps = g.participants.map(id => ({ ...publicUser(DB.users.find(u => u.id === id)), rating: userRating(id).avg || 3.5 }))
        .sort((a, b) => b.rating - a.rating);
      const A = [], B = [];
      ps.forEach((p, i) => ((i % 4 === 0 || i % 4 === 3) ? A : B).push(p));
      const avg = (t) => t.length ? (t.reduce((s, p) => s + p.rating, 0) / t.length).toFixed(2) : "0";
      return { A, B, avgA: avg(A), avgB: avg(B) };
    },
    async recommended(limit = 6) {
      await sleep(150);
      const u = requireAuth();
      const day = (d) => DAYS[(new Date(d).getDay() + 6) % 7];
      const slotOf = (d) => { const h = new Date(d).getHours(); return TIME_SLOTS.find(t => h >= t.range[0] && h < t.range[1])?.key; };
      const home = DISTRICTS.find(d => d.id === u.districtId);
      const scored = DB.games.filter(g => gameStatus(g) === "open" && !g.participants.includes(u.id) && g.organizerId !== u.id)
        .map(g => {
          let score = 0; const why = [];
          if (u.sports.includes(g.sportId)) { score += 40; why.push("Sport turingiz"); }
          if (g.level === u.level || g.level === "any") { score += 15; why.push("Darajangizga mos"); }
          const dist = haversine(home, g);
          if (dist < 3) { score += 20; why.push("Uyingizga yaqin"); } else if (dist < 7) score += 10;
          if ((u.availability?.[day(g.startsAt)] || []).includes(slotOf(g.startsAt))) { score += 20; why.push("Bo'sh vaqtingizda"); }
          if (u.position && (g.positions || []).includes(u.position)) { score += 15; why.push("Pozitsiyangiz kerak"); }
          score += Math.max(0, 5 - (new Date(g.startsAt) - Date.now()) / 86400000);
          return { g, score, why, dist };
        })
        .sort((a, b) => b.score - a.score).slice(0, limit);
      return scored.map(x => ({ ...enrichGame(x.g, { near: home }), score: Math.min(99, Math.round(x.score)), why: x.why }));
    },
  },

  /* ---------------- JOIN REQUESTS ---------------- */
  requests: {
    async create(gameId, message = "") {
      await sleep(250);
      const u = requireAuth("player");
      const g = DB.games.find(x => x.id === +gameId);
      if (!g) throw new ApiError("O'yin topilmadi", 404);
      const st = gameStatus(g);
      if (st !== "open") throw new ApiError(st === "full" ? "Afsuski, bo'sh joy qolmadi" : "Bu o'yinga endi qo'shilib bo'lmaydi");
      if (g.participants.includes(u.id)) throw new ApiError("Siz allaqachon ishtirokchisiz");
      if (DB.requests.some(r => r.gameId === g.id && r.playerId === u.id && r.status === "pending")) throw new ApiError("So'rov allaqachon yuborilgan");
      const r = { id: nextId(DB.requests), gameId: g.id, playerId: u.id, status: "pending", message, createdAt: new Date().toISOString() };
      DB.requests.push(r);
      notify(g.organizerId, "request", "{name} \"{title}\" o'yiniga qo'shilish so'rovini yubordi", "organizer.html#requests", { name: u.name, title: g.title });
      saveDB(); return r;
    },
    async cancel(id) {
      const u = requireAuth("player");
      const r = DB.requests.find(x => x.id === +id);
      if (r.playerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      DB.requests = DB.requests.filter(x => x.id !== r.id); saveDB();
    },
    async forOrganizer(status) {
      await sleep(120);
      const u = requireAuth("organizer");
      const myGames = DB.games.filter(g => g.organizerId === u.id).map(g => g.id);
      return DB.requests.filter(r => myGames.includes(r.gameId) && (!status || r.status === status))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(r => ({ ...r, game: enrichGame(DB.games.find(g => g.id === r.gameId)), player: fullUser(DB.users.find(x => x.id === r.playerId)) }));
    },
    async forPlayer() {
      await sleep(120);
      const u = requireAuth("player");
      return DB.requests.filter(r => r.playerId === u.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(r => ({ ...r, game: DB.games.find(g => g.id === r.gameId) ? enrichGame(DB.games.find(g => g.id === r.gameId)) : null })).filter(r => r.game);
    },
    async respond(id, accept) {
      await sleep(200);
      const u = requireAuth("organizer");
      const r = DB.requests.find(x => x.id === +id);
      const g = DB.games.find(x => x.id === r.gameId);
      if (g.organizerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      if (r.status !== "pending") throw new ApiError("So'rov allaqachon ko'rib chiqilgan");
      if (accept) {
        if (g.participants.length >= g.needed) throw new ApiError("Bo'sh joy qolmagan. Avval o'yinchilar sonini oshiring.");
        g.participants.push(r.playerId); r.status = "accepted";
        notify(r.playerId, "accepted", "🎉 So'rovingiz qabul qilindi: \"{title}\"", `game.html?id=${g.id}`, { title: g.title });
        if (g.participants.length >= g.needed) notify(u.id, "full", "\"{title}\" o'yini to'liq yig'ildi! ✅", `game.html?id=${g.id}`, { title: g.title });
      } else {
        r.status = "rejected";
        notify(r.playerId, "rejected", "So'rovingiz rad etildi: \"{title}\"", "games.html", { title: g.title });
      }
      saveDB(); return r;
    },
  },

  /* ---------------- INVITATIONS ---------------- */
  invitations: {
    async create(gameId, playerId) {
      await sleep(200);
      const u = requireAuth("organizer");
      const g = DB.games.find(x => x.id === +gameId);
      if (g.organizerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      if (g.participants.includes(+playerId)) throw new ApiError("Bu o'yinchi allaqachon tarkibda");
      if (DB.invitations.some(i => i.gameId === g.id && i.playerId === +playerId && i.status === "pending")) throw new ApiError("Taklif allaqachon yuborilgan");
      const inv = { id: nextId(DB.invitations), gameId: g.id, organizerId: u.id, playerId: +playerId, status: "pending", createdAt: new Date().toISOString() };
      DB.invitations.push(inv);
      notify(+playerId, "invite", "{name} sizni \"{title}\" o'yiniga taklif qildi", "player.html#invites", { name: u.name, title: g.title });
      saveDB(); return inv;
    },
    async forPlayer() {
      await sleep(100);
      const u = requireAuth("player");
      return DB.invitations.filter(i => i.playerId === u.id && DB.games.some(g => g.id === i.gameId))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(i => ({ ...i, game: enrichGame(DB.games.find(g => g.id === i.gameId)), organizer: publicUser(DB.users.find(x => x.id === i.organizerId)) }));
    },
    async forOrganizer() {
      await sleep(100);
      const u = requireAuth("organizer");
      return DB.invitations.filter(i => i.organizerId === u.id && DB.games.some(g => g.id === i.gameId))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(i => ({ ...i, game: enrichGame(DB.games.find(g => g.id === i.gameId)), player: publicUser(DB.users.find(x => x.id === i.playerId)) }));
    },
    async respond(id, accept) {
      await sleep(200);
      const u = requireAuth("player");
      const i = DB.invitations.find(x => x.id === +id);
      if (i.playerId !== u.id) throw new ApiError("Ruxsat yo'q", 403);
      const g = DB.games.find(x => x.id === i.gameId);
      if (accept) {
        if (gameStatus(g) !== "open") throw new ApiError("Bu o'yinda endi joy yo'q");
        g.participants.push(u.id); i.status = "accepted";
        notify(i.organizerId, "accepted", "{name} taklifingizni qabul qildi: \"{title}\"", `game.html?id=${g.id}`, { name: u.name, title: g.title });
      } else {
        i.status = "declined";
        notify(i.organizerId, "rejected", "{name} taklifingizni rad etdi: \"{title}\"", "organizer.html#invites", { name: u.name, title: g.title });
      }
      saveDB(); return i;
    },
    async cancel(id) {
      const u = requireAuth("organizer");
      DB.invitations = DB.invitations.filter(i => !(i.id === +id && i.organizerId === u.id)); saveDB();
    },
  },

  /* ---------------- REVIEWS ---------------- */
  reviews: {
    async forUser(userId) {
      await sleep(100);
      return DB.reviews.filter(r => r.toId === +userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(r => ({ ...r, from: publicUser(DB.users.find(u => u.id === r.fromId)), game: DB.games.find(g => g.id === r.gameId) || null }));
    },
    async pending() {
      // Tugagan o'yinlardagi hali baholanmagan sheriklar
      const u = requireAuth();
      const out = [];
      DB.games.filter(g => gameStatus(g) === "finished" && (g.participants.includes(u.id) || g.organizerId === u.id)).forEach(g => {
        [g.organizerId, ...g.participants].filter(id => id !== u.id).forEach(id => {
          if (!DB.reviews.some(r => r.gameId === g.id && r.fromId === u.id && r.toId === id)) {
            const t = DB.users.find(x => x.id === id); if (t) out.push({ game: enrichGame(g), user: publicUser(t) });
          }
        });
      });
      return out;
    },
    async create({ gameId, toId, rating, comment }) {
      await sleep(200);
      const u = requireAuth("organizer", "player");
      const g = DB.games.find(x => x.id === +gameId);
      const people = [g.organizerId, ...g.participants];
      if (gameStatus(g) !== "finished") throw new ApiError("Baholash faqat o'yin tugagandan keyin mumkin");
      if (!people.includes(u.id) || !people.includes(+toId)) throw new ApiError("Faqat birga o'ynagan odamlarni baholash mumkin", 403);
      if (u.id === +toId) throw new ApiError("O'zingizni baholay olmaysiz");
      if (!(rating >= 1 && rating <= 5)) throw new ApiError("Bahoni tanlang (1–5)");
      if (DB.reviews.some(r => r.gameId === g.id && r.fromId === u.id && r.toId === +toId)) throw new ApiError("Siz allaqachon baho qoldirgansiz");
      const r = { id: nextId(DB.reviews), gameId: g.id, fromId: u.id, toId: +toId, rating: +rating, comment: comment || "", createdAt: new Date().toISOString() };
      DB.reviews.push(r);
      notify(+toId, "review", "Sizga yangi baho qoldirildi: {stars}", `profile.html?id=${toId}`, { stars: "★".repeat(rating) + "☆".repeat(5 - rating) });
      saveDB(); return r;
    },
  },

  /* ---------------- NOTIFICATIONS ---------------- */
  notifications: {
    async list(limit) {
      const u = me(); if (!u) return [];
      const l = DB.notifications.filter(n => n.userId === u.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return clone(limit ? l.slice(0, limit) : l);
    },
    async unread() { const u = me(); return u ? DB.notifications.filter(n => n.userId === u.id && !n.read).length : 0; },
    markRead(id) { const n = DB.notifications.find(x => x.id === +id); if (n) { n.read = true; saveDB(); } },
    markAllRead() { const u = me(); DB.notifications.filter(n => n.userId === u.id).forEach(n => n.read = true); saveDB(); },
    remove(id) { DB.notifications = DB.notifications.filter(n => n.id !== +id); saveDB(); },
    clear() { const u = me(); DB.notifications = DB.notifications.filter(n => n.userId !== u.id); saveDB(); },
  },

  /* ---------------- CHAT (keyin WebSocket) ---------------- */
  chat: {
    canUse(game) { const u = me(); return !!u && (game.organizerId === u.id || game.participants.includes(u.id) || u.role === "admin"); },
    async list(gameId) {
      return DB.messages.filter(m => m.gameId === +gameId).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .map(m => ({ ...m, user: publicUser(DB.users.find(u => u.id === m.userId)) }));
    },
    async send(gameId, text) {
      const u = requireAuth();
      const g = DB.games.find(x => x.id === +gameId);
      if (!api.chat.canUse(g)) throw new ApiError("Chat faqat o'yin ishtirokchilari uchun", 403);
      text = String(text || "").trim();
      if (!text) return;
      if (text.length > 500) throw new ApiError("Xabar juda uzun (maks. 500 belgi)");
      const m = { id: nextId(DB.messages), gameId: g.id, userId: u.id, text, createdAt: new Date().toISOString() };
      DB.messages.push(m); saveDB();
      channel?.postMessage({ type: "chat", gameId: g.id });
      return { ...m, user: publicUser(u) };
    },
    // WebSocket o'rniga: BroadcastChannel orqali boshqa tablar real vaqtda ko'radi
    subscribe(gameId, cb) {
      const h = (e) => { if (e.data?.type === "chat" && e.data.gameId === +gameId) { loadDB(); cb(); } };
      channel?.addEventListener("message", h);
      return () => channel?.removeEventListener("message", h);
    },
  },

  /* ---------------- SHAXSIY XABARLAR ---------------- */
  dm: {
    dmOut(m) {
      const g = m.gameId && DB.games.find(x => x.id === m.gameId);
      return { ...clone(m), game: g ? { id: g.id, title: g.title, emoji: DB.sports.find(s => s.id === g.sportId)?.emoji } : null };
    },
    async conversations() {
      const u = requireAuth();
      DB.dms ||= [];
      const map = new Map();
      DB.dms.filter(m => m.fromId === u.id || m.toId === u.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id).forEach(m => {
        const other = m.fromId === u.id ? m.toId : m.fromId;
        if (!map.has(other)) map.set(other, { userId: other, last: { text: m.text, createdAt: m.createdAt, fromMe: m.fromId === u.id }, unread: 0 });
        if (m.toId === u.id && !m.read) map.get(other).unread++;
      });
      return [...map.values()].map(c => ({ ...c, user: publicUser(DB.users.find(x => x.id === c.userId)) })).filter(c => c.user);
    },
    async unread() { const u = me(); return u ? (DB.dms || []).filter(m => m.toId === u.id && !m.read).length : 0; },
    async thread(userId) {
      const u = requireAuth();
      const other = DB.users.find(x => x.id === +userId);
      if (!other || other.id === u.id) throw new ApiError("Foydalanuvchi topilmadi", 404);
      DB.dms ||= [];
      let changed = false;
      DB.dms.forEach(m => { if (m.fromId === other.id && m.toId === u.id && !m.read) { m.read = true; changed = true; } });
      if (changed) { saveDB(); channel?.postMessage({ type: "dm" }); }
      const msgs = DB.dms.filter(m => (m.fromId === u.id && m.toId === other.id) || (m.fromId === other.id && m.toId === u.id))
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || a.id - b.id).map(api.dm.dmOut);
      return { user: { ...publicUser(other), rating: userRating(other.id).avg }, messages: msgs };
    },
    async send(userId, text, gameId = null) {
      const u = requireAuth();
      const other = DB.users.find(x => x.id === +userId);
      if (!other || other.id === u.id) throw new ApiError("Foydalanuvchi topilmadi", 404);
      if (other.blocked) throw new ApiError("Bu foydalanuvchiga xabar yuborib bo'lmaydi");
      text = String(text || "").trim();
      if (!text) throw new ApiError("Xabar bo'sh");
      if (text.length > 1000) throw new ApiError("Xabar juda uzun (maks. 1000 belgi)");
      DB.dms ||= [];
      const hadUnread = DB.dms.some(m => m.fromId === u.id && m.toId === other.id && !m.read);
      const m = { id: nextId(DB.dms), fromId: u.id, toId: other.id, text, gameId: gameId ? +gameId : null, read: false, createdAt: new Date().toISOString() };
      DB.dms.push(m);
      if (!hadUnread) notify(other.id, "message", "{name} sizga xabar yozdi: {text}", `messages.html?to=${u.id}`, { name: u.name, text: text.slice(0, 80) });
      saveDB();
      channel?.postMessage({ type: "dm" });
      return api.dm.dmOut(m);
    },
    // Boshqa tabdan yangi xabar kelsa (backendda — WebSocket)
    onMessage(cb) {
      channel?.addEventListener("message", (e) => { if (e.data?.type === "dm") { loadDB(); cb(); } });
    },
  },

  /* ---------------- FAVORITES ---------------- */
  favorites: {
    async toggle(gameId) {
      const u = requireAuth();
      const i = DB.favorites.findIndex(f => f.userId === u.id && f.gameId === +gameId);
      if (i >= 0) DB.favorites.splice(i, 1); else DB.favorites.push({ userId: u.id, gameId: +gameId });
      saveDB(); return i < 0;
    },
    async list() {
      const u = requireAuth();
      const ids = DB.favorites.filter(f => f.userId === u.id).map(f => f.gameId);
      return DB.games.filter(g => ids.includes(g.id)).map(g => enrichGame(g));
    },
  },

  /* ---------------- REPORTS ---------------- */
  reports: {
    async create({ targetType, targetId, reason }) {
      await sleep(200);
      const u = requireAuth();
      if (!reason || reason.trim().length < 5) throw new ApiError("Sababni batafsilroq yozing");
      const r = { id: nextId(DB.reports), fromId: u.id, targetType, targetId: +targetId, reason: reason.trim(), status: "open", createdAt: new Date().toISOString() };
      DB.reports.push(r);
      DB.users.filter(x => x.role === "admin").forEach(a => notify(a.id, "report", "Yangi shikoyat: {reason}", "admin.html#reports", { reason: reason.slice(0, 60) }));
      saveDB(); return r;
    },
    async list(status) {
      await sleep(100);
      requireAuth("admin");
      return DB.reports.filter(r => !status || r.status === status).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(r => ({
        ...r, from: publicUser(DB.users.find(u => u.id === r.fromId)),
        target: r.targetType === "user" ? publicUser(DB.users.find(u => u.id === r.targetId)) : DB.games.find(g => g.id === r.targetId) || null,
      }));
    },
    async resolve(id, status = "resolved") {
      requireAuth("admin");
      const r = DB.reports.find(x => x.id === +id); r.status = status;
      notify(r.fromId, "admin", "Shikoyatingiz ko'rib chiqildi. Rahmat!", "notifications.html");
      saveDB();
    },
  },

  /* ---------------- BARMOQ IZI (demo rejim) ----------------
     Demo rejimda server yo'q: brauzer barmoq izini haqiqatan so'raydi (navigator.credentials),
     kalit identifikatori esa localStorage'dagi bazada foydalanuvchiga bog'lanadi.
     Imzoni tekshirish faqat server rejimida (backend/app/routers/webauthn.py) bajariladi. */
  passkey: {
    async register(name) {
      const u = requireAuth();
      DB.passkeys ||= [];
      const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
      let cred;
      try {
        cred = await navigator.credentials.create({ publicKey: {
          challenge: rand(32), rp: { name: "SportTop" }, user: { id: new TextEncoder().encode(String(u.id)), name: u.email, displayName: u.name },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "required" }, timeout: 60000,
          excludeCredentials: DB.passkeys.filter(p => p.userId === u.id).map(p => ({ type: "public-key", id: Passkey.dec(p.credId) })),
        } });
      } catch (e) { throw Passkey.friendly(e); }
      const p = { id: nextId(DB.passkeys), userId: u.id, credId: Passkey.enc(cred.rawId), name: name || Passkey.deviceName(), createdAt: new Date().toISOString(), lastUsedAt: null };
      DB.passkeys.push(p); saveDB(); Passkey.remember(u.email);
      return { id: p.id, name: p.name, createdAt: p.createdAt, lastUsedAt: null };
    },
    async login(email = "") {
      DB.passkeys ||= [];
      const target = email ? DB.users.find(x => x.email.toLowerCase() === email.trim().toLowerCase()) : null;
      let cred;
      try {
        cred = await navigator.credentials.get({ publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)), userVerification: "required", timeout: 60000,
          allowCredentials: target ? DB.passkeys.filter(p => p.userId === target.id).map(p => ({ type: "public-key", id: Passkey.dec(p.credId) })) : [],
        } });
      } catch (e) { throw Passkey.friendly(e); }
      const p = DB.passkeys.find(x => x.credId === Passkey.enc(cred.rawId));
      if (!p) throw new ApiError("Bu qurilma hech bir akkauntga ulanmagan. Avval parol bilan kirib, Sozlamalar → Xavfsizlik bo'limida barmoq izini yoqing", 404);
      const u = DB.users.find(x => x.id === p.userId);
      if (!u) throw new ApiError("Foydalanuvchi topilmadi", 404);
      if (u.blocked) throw new ApiError("Akkauntingiz administrator tomonidan bloklangan", 403);
      p.lastUsedAt = u.lastSeen = new Date().toISOString(); saveDB();
      localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: u.id, token: "demo-" + u.id + "-" + Date.now() }));
      Passkey.remember(u.email);
      return publicUser(u);
    },
    async list() {
      const u = requireAuth();
      return (DB.passkeys || []).filter(p => p.userId === u.id).map(({ id, name, createdAt, lastUsedAt }) => ({ id, name, createdAt, lastUsedAt }));
    },
    async remove(id) {
      const u = requireAuth();
      DB.passkeys = (DB.passkeys || []).filter(p => !(p.id === +id && p.userId === u.id)); saveDB();
    },
  },

  /* ---------------- STATISTIKA ---------------- */
  stats: {
    async public() {
      await sleep(60);
      return {
        players: DB.users.filter(u => u.role === "player").length,
        organizers: DB.users.filter(u => u.role === "organizer").length,
        games: DB.games.length,
        upcoming: DB.games.filter(g => ["open", "full"].includes(gameStatus(g))).length,
        played: DB.games.filter(g => gameStatus(g) === "finished").length,
        sportsCount: DB.sports.length,
        perSport: DB.sports.map(s => ({ ...s, count: DB.games.filter(g => g.sportId === s.id && ["open", "full"].includes(gameStatus(g))).length })),
      };
    },
    monthsBack(n) {
      const out = []; const d = new Date(); d.setDate(1);
      for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(x); }
      return out;
    },
    async admin() {
      await sleep(150);
      requireAuth("admin");
      const months = api.stats.monthsBack(6);
      const inMonth = (iso, m) => { const d = new Date(iso); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); };
      const next14 = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
      return {
        users: DB.users.length, players: DB.users.filter(u => u.role === "player").length, organizers: DB.users.filter(u => u.role === "organizer").length,
        blocked: DB.users.filter(u => u.blocked).length,
        games: DB.games.length, active: DB.games.filter(g => ["open", "full"].includes(gameStatus(g))).length,
        finished: DB.games.filter(g => gameStatus(g) === "finished").length, cancelled: DB.games.filter(g => g.status === "cancelled").length,
        requests: DB.requests.length, acceptRate: DB.requests.length ? Math.round(DB.requests.filter(r => r.status === "accepted").length / DB.requests.filter(r => r.status !== "pending").length * 100) || 0 : 0,
        openReports: DB.reports.filter(r => r.status === "open").length, messages: DB.messages.length, reviews: DB.reviews.length,
        avgRating: DB.reviews.length ? (DB.reviews.reduce((s, r) => s + r.rating, 0) / DB.reviews.length).toFixed(1) : "—",
        perSport: DB.sports.map(s => ({ label: s.name.uz, emoji: s.emoji, color: s.color, value: DB.games.filter(g => g.sportId === s.id).length })),
        perDistrict: DISTRICTS.map(d => ({ label: d.name, value: DB.games.filter(g => g.districtId === d.id).length })).filter(x => x.value),
        registrations: months.map(m => ({ label: monthShort(m), players: DB.users.filter(u => u.role === "player" && inMonth(u.createdAt, m)).length, organizers: DB.users.filter(u => u.role === "organizer" && inMonth(u.createdAt, m)).length })),
        upcomingDays: next14.map(d => ({ label: `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, "0")}`, value: DB.games.filter(g => { const x = new Date(g.startsAt); return x.toDateString() === d.toDateString() && g.status !== "cancelled"; }).length })),
      };
    },
    async organizer() {
      await sleep(120);
      const u = requireAuth("organizer");
      const mine = DB.games.filter(g => g.organizerId === u.id);
      const months = api.stats.monthsBack(6);
      return {
        total: mine.length, active: mine.filter(g => ["open", "full", "live"].includes(gameStatus(g))).length,
        finished: mine.filter(g => gameStatus(g) === "finished").length,
        participants: mine.reduce((s, g) => s + g.participants.length, 0),
        pending: DB.requests.filter(r => r.status === "pending" && mine.some(g => g.id === r.gameId)).length,
        fillRate: mine.length ? Math.round(mine.reduce((s, g) => s + Math.min(1, g.participants.length / g.needed), 0) / mine.length * 100) : 0,
        views: mine.reduce((s, g) => s + (g.views || 0), 0),
        rating: userRating(u.id),
        monthly: months.map(m => ({ label: monthShort(m), games: mine.filter(g => { const d = new Date(g.startsAt); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).length, players: mine.filter(g => { const d = new Date(g.startsAt); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).reduce((s, g) => s + g.participants.length, 0) })),
      };
    },
    async player() {
      await sleep(120);
      const u = requireAuth("player");
      const mine = DB.games.filter(g => g.participants.includes(u.id));
      const months = api.stats.monthsBack(6);
      return {
        ...userStats(u),
        perSport: DB.sports.map(s => ({ label: s.name.uz, color: s.color, value: mine.filter(g => g.sportId === s.id).length })).filter(x => x.value),
        monthly: months.map(m => ({ label: monthShort(m), value: mine.filter(g => { const d = new Date(g.startsAt); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).length })),
        pendingRequests: DB.requests.filter(r => r.playerId === u.id && r.status === "pending").length,
        pendingInvites: DB.invitations.filter(i => i.playerId === u.id && i.status === "pending").length,
      };
    },
    async leaderboard(type = "rating", sportId) {
      await sleep(150);
      let list = DB.users.filter(u => !u.blocked && u.role === (type === "organizers" ? "organizer" : "player"));
      if (sportId) list = list.filter(u => u.sports.includes(+sportId));
      const full = list.map(fullUser);
      const sorters = {
        rating: (a, b) => (b.stats.rating - a.stats.rating) || (b.stats.reviews - a.stats.reviews),
        games: (a, b) => (b.stats.played - a.stats.played) || (b.stats.rating - a.stats.rating),
        reliability: (a, b) => (b.stats.reliability - a.stats.reliability) || (b.stats.attended - a.stats.attended),
        organizers: (a, b) => (b.stats.organized - a.stats.organized) || (b.stats.rating - a.stats.rating),
      };
      return full.sort(sorters[type]).slice(0, 20);
    },
  },

  /* ---------------- DEMO ---------------- */
  demo: {
    async reset() { localStorage.removeItem(DB_KEY); localStorage.removeItem(SESSION_KEY); loadDB(); },
    onNotification(cb) {
      const h = (e) => { if (e.data?.type === "notification") { loadDB(); cb(); } };
      channel?.addEventListener("message", h);
    },
  },
};

window.api = api;
window.ApiError = ApiError;
