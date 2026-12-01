/* =========================================================
   SportTop — backend (FastAPI) bilan ishlaydigan API qatlami
   ---------------------------------------------------------
   window.SPORTTOP_API o'rnatilgan bo'lsa (backend js/config.js
   faylini o'zi beradi), store.js dagi demo `api` shu bilan
   almashtiriladi. Sahifalar kodi o'zgarmaydi — funksiya nomlari
   va qaytaradigan ma'lumot shakli bir xil.
   ========================================================= */
(function () {
  const BASE = window.SPORTTOP_API;
  if (!BASE) return;                                 // backend yo'q — demo rejim (store.js)

  const TOKEN_KEY = "sporttop_token", USER_KEY = "sporttop_user", SPORTS_KEY = "sporttop_sports";
  const ORIGIN = /^https?:\/\//.test(BASE) ? new URL(BASE).origin : "";
  const listeners = { notification: new Set(), chat: new Map(), dm: new Set() };
  let unreadCache = 0;

  const token = () => localStorage.getItem(TOKEN_KEY);
  const cachedUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; } };
  function saveSession(s) {
    localStorage.setItem(TOKEN_KEY, s.token);
    localStorage.setItem(USER_KEY, JSON.stringify(s.user));
    connectWS();
    return s.user;
  }
  function clearSession() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); ws?.close(); ws = null; }

  /* ---------- HTTP so'rov ---------- */
  async function req(method, path, body, opts = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token()) headers.Authorization = `Bearer ${token()}`;
    let r;
    try {
      r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!opts.keepalive });
    } catch {
      throw new ApiError("Server bilan aloqa yo'q. Internetni tekshiring.", 0);
    }
    if (r.status === 204) return null;
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401 && token()) clearSession();
      throw new ApiError(typeof data.detail === "string" ? data.detail : "Xatolik yuz berdi", r.status, data.vars || null);
    }
    return data;
  }
  const get = (p, q) => req("GET", p + qs(q));
  const post = (p, b = {}) => req("POST", p, b);
  function qs(q) {
    if (!q) return "";
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, v);
    const s = p.toString();
    return s ? "?" + s : "";
  }
  const label = (ym) => { const [y, m] = ym.split("-").map(Number); return monthShort(new Date(y, m - 1, 1)); };

  /* ---------- Rasmlar: backend /api/media/ID qaytaradi ---------- */
  window.mediaSrc = (u) => (u && ORIGIN && u.startsWith("/api/") ? ORIGIN + u : u);

  /* ---------- WebSocket: bildirishnomalar va chat ---------- */
  let ws = null, wsTimer = null, wsDelay = 1000;
  const rooms = new Set();
  function connectWS() {
    if (!token() || ws) return;
    const base = ORIGIN || location.origin;
    const url = base.replace(/^http/, "ws") + (ORIGIN ? new URL(BASE).pathname : BASE) + "/ws?token=" + encodeURIComponent(token());
    try { ws = new WebSocket(url); } catch { return; }
    ws.onopen = () => { wsDelay = 1000; rooms.forEach(id => ws.send(JSON.stringify({ type: "subscribe", gameId: id }))); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === "notification") listeners.notification.forEach(cb => cb());
      if (["dm", "dm_read", "dm_seen"].includes(m.type)) listeners.dm.forEach(cb => cb(m));
      if (m.type === "chat") (listeners.chat.get(m.gameId) || new Set()).forEach(cb => cb(m.message));
    };
    ws.onclose = (e) => {
      ws = null;
      if (e.code === 4401) return;                                   // token yaroqsiz
      clearTimeout(wsTimer); wsTimer = setTimeout(connectWS, wsDelay); wsDelay = Math.min(wsDelay * 2, 30000);
    };
  }
  setInterval(() => ws?.readyState === 1 && ws.send('{"type":"ping"}'), 25000);

  let sportsCache = (() => { try { return JSON.parse(localStorage.getItem(SPORTS_KEY)); } catch { return null; } })();
  async function refreshSports() { sportsCache = await get("/sports"); localStorage.setItem(SPORTS_KEY, JSON.stringify(sportsCache)); return sportsCache; }

  const httpApi = {
    /* ---------------- AUTH ---------------- */
    auth: {
      async login(email, password) { return saveSession(await post("/auth/login", { email, password })); },
      async register(data) { return saveSession(await post("/auth/register", data)); },
      logout() { clearSession(); },
      current() { return token() ? cachedUser() : null; },
      async refresh() {
        if (!token()) return null;
        const u = await get("/auth/me").catch((e) => { if (e.status === 401 || e.status === 403) clearSession(); return null; });
        if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
        return u;
      },
      async changePassword(oldPassword, newPassword) { return post("/auth/change-password", { oldPassword, newPassword }); },
      async resetPassword(email) { return post("/auth/forgot-password", { email }); },
      async confirmReset(tokenStr, password) { return saveSession(await post("/auth/reset-password", { token: tokenStr, password })); },
    },

    /* ---------------- BARMOQ IZI (WebAuthn) ---------------- */
    passkey: {
      async register(name) {
        const o = await post("/auth/webauthn/register/options");
        let cred;
        try { cred = await navigator.credentials.create({ publicKey: Passkey.creationOptions(o.options) }); } catch (e) { throw Passkey.friendly(e); }
        const r = await post("/auth/webauthn/register/verify", { state: o.state, credential: Passkey.toJSON(cred), name: name || Passkey.deviceName() });
        Passkey.remember(cachedUser()?.email);
        return r;
      },
      async login(email = "") {
        const o = await post("/auth/webauthn/login/options", { email });
        let cred;
        try { cred = await navigator.credentials.get({ publicKey: Passkey.requestOptions(o.options) }); } catch (e) { throw Passkey.friendly(e); }
        const u = saveSession(await post("/auth/webauthn/login/verify", { state: o.state, credential: Passkey.toJSON(cred) }));
        Passkey.remember(u.email);
        return u;
      },
      list() { return get("/auth/webauthn/credentials"); },
      async remove(id) { await req("DELETE", `/auth/webauthn/credentials/${id}`); },
    },

    /* ---------------- SPORTS ---------------- */
    sports: {
      list() { return JSON.parse(JSON.stringify(sportsCache || SPORTS)); },
      async create(d) { const s = await post("/sports", d); await refreshSports(); return s; },
      async update(id, d) { const s = await req("PATCH", `/sports/${id}`, d); await refreshSports(); return s; },
      async remove(id) { await req("DELETE", `/sports/${id}`); await refreshSports(); },
    },

    /* ---------------- USERS ---------------- */
    users: {
      get: (id) => get(`/users/${id}`),
      list: (f = {}) => get("/users", {
        role: f.role, sport_id: f.sportId, level: f.level, region: f.region, district_id: f.districtId, day: f.day, slot: f.slot, q: f.q,
        sort: f.sort, include_admins: f.includeAdmins, include_blocked: f.includeBlocked,
      }),
      async update(id, patch) {
        const u = await req("PATCH", `/users/${id}`, patch);
        if (cachedUser()?.id === u.id) { const { district, stats, ...pub } = u; localStorage.setItem(USER_KEY, JSON.stringify({ ...cachedUser(), ...pub })); }
        return u;
      },
      telegramInfo: () => post("/users/me/telegram"),
      async linkTelegram(linked) {
        if (linked) await post("/users/me/telegram/demo-confirm");
        else await req("DELETE", "/users/me/telegram");
        await httpApi.auth.refresh();
        return linked;
      },
      setBlocked: (id, blocked) => req("PUT", `/users/${id}/block`, { blocked }),
      remove: (id) => req("DELETE", `/users/${id}`),
    },

    /* ---------------- GAMES ---------------- */
    games: {
      list: (f = {}) => get("/games", {
        scope: f.scope, status: f.status, organizer_id: f.organizerId, participant_id: f.participantId, sport_id: f.sportId,
        region: f.region, district_id: f.districtId, level: f.level, date_from: f.dateFrom, date_to: f.dateTo, free_spots: f.freeSpots,
        free_entry: f.freeEntry, time_of_day: f.timeOfDay, q: f.q, lat: f.near?.lat, lng: f.near?.lng, radius: f.near ? f.radius : null,
        sort: f.sort, limit: f.limit, offset: f.offset,
      }),
      get: (id) => get(`/games/${id}`),
      create: (d) => post("/games", { ...d, startsAt: d.startsAt ? new Date(d.startsAt).toISOString() : null }),
      update: (id, d) => req("PUT", `/games/${id}`, { ...d, startsAt: d.startsAt ? new Date(d.startsAt).toISOString() : null }),
      remove: (id) => req("DELETE", `/games/${id}`),
      cancel: (id) => post(`/games/${id}/cancel`),
      leave: (id) => post(`/games/${id}/leave`),
      removeParticipant: (gameId, playerId) => req("DELETE", `/games/${gameId}/participants/${playerId}`),
      markNoShow: (gameId, playerId, value) => req("PUT", `/games/${gameId}/no-show/${playerId}`, { value }),
      splitTeams: (gameId) => get(`/games/${gameId}/teams`),
      recommended: (limit = 6) => get("/games/recommended", { limit }),
    },

    /* ---------------- REQUESTS / INVITATIONS ---------------- */
    requests: {
      create: (gameId, message = "") => post("/requests", { gameId, message }),
      cancel: (id) => req("DELETE", `/requests/${id}`),
      forOrganizer: (status) => get("/requests/incoming", { status }),
      forPlayer: () => get("/requests/mine"),
      respond: (id, accept) => post(`/requests/${id}/respond`, { accept }),
    },
    invitations: {
      create: (gameId, playerId) => post("/invitations", { gameId, playerId }),
      forPlayer: () => get("/invitations/incoming"),
      forOrganizer: () => get("/invitations/sent"),
      respond: (id, accept) => post(`/invitations/${id}/respond`, { accept }),
      cancel: (id) => req("DELETE", `/invitations/${id}`),
    },

    /* ---------------- REVIEWS ---------------- */
    reviews: {
      forUser: (userId) => get(`/users/${userId}/reviews`),
      pending: () => get("/reviews/pending"),
      create: (d) => post("/reviews", d),
    },

    /* ---------------- NOTIFICATIONS ---------------- */
    notifications: {
      async list(limit) {
        if (!token()) return [];
        const r = await get("/notifications", { limit });
        unreadCache = r.unread;
        return r.items;
      },
      async unread() { return token() ? unreadCache : 0; },
      markRead: (id) => req("POST", `/notifications/${id}/read`, {}, { keepalive: true }).then(r => { unreadCache = r.unread; }).catch(() => {}),
      markAllRead: () => post("/notifications/read-all").then(() => { unreadCache = 0; }),
      remove: (id) => req("DELETE", `/notifications/${id}`),
      clear: () => req("DELETE", "/notifications").then(() => { unreadCache = 0; }),
    },

    /* ---------------- CHAT (WebSocket) ---------------- */
    chat: {
      canUse(game) { const u = httpApi.auth.current(); return !!u && (game.organizerId === u.id || game.participants.includes(u.id) || u.role === "admin"); },
      list: (gameId) => get(`/games/${gameId}/messages`),
      send: (gameId, text) => post(`/games/${gameId}/messages`, { text }),
      subscribe(gameId, cb) {
        gameId = +gameId;
        if (!listeners.chat.has(gameId)) listeners.chat.set(gameId, new Set());
        listeners.chat.get(gameId).add(cb);
        rooms.add(gameId);
        if (ws?.readyState === 1) ws.send(JSON.stringify({ type: "subscribe", gameId }));
        else connectWS();
        return () => {
          listeners.chat.get(gameId)?.delete(cb);
          if (!listeners.chat.get(gameId)?.size) { rooms.delete(gameId); ws?.readyState === 1 && ws.send(JSON.stringify({ type: "unsubscribe", gameId })); }
        };
      },
    },

    /* ---------------- SHAXSIY XABARLAR ---------------- */
    dm: {
      conversations: () => get("/conversations"),
      unread: () => token() ? get("/conversations/unread").then(r => r.unread).catch(() => 0) : Promise.resolve(0),
      thread: (userId) => get(`/conversations/${userId}`),
      send: (userId, text, gameId = null) => post(`/conversations/${userId}`, { text, gameId }),
      onMessage(cb) { listeners.dm.add(cb); connectWS(); },
    },

    /* ---------------- FAVORITES / REPORTS ---------------- */
    favorites: {
      toggle: (gameId) => post(`/games/${gameId}/favorite`).then(r => r.favorite),
      list: () => get("/favorites"),
    },
    reports: {
      create: (d) => post("/reports", d),
      list: (status) => get("/reports", { status }),
      resolve: (id, status = "resolved") => post(`/reports/${id}/resolve`, { status }),
    },

    /* ---------------- STATS ---------------- */
    stats: {
      public: () => get("/stats/public"),
      async admin() { const s = await get("/stats/admin"); s.registrations.forEach(r => r.label = label(r.month)); return s; },
      async organizer() { const s = await get("/stats/organizer"); s.monthly.forEach(r => r.label = label(r.month)); return s; },
      async player() { const s = await get("/stats/player"); s.monthly.forEach(r => r.label = label(r.month)); return s; },
      leaderboard: (type = "rating", sportId) => get("/stats/leaderboard", { type, sport_id: sportId }),
    },

    /* ---------------- DEMO / REALTIME ---------------- */
    demo: {
      async reset() { await post("/demo/reset"); clearSession(); localStorage.removeItem(SPORTS_KEY); await refreshSports(); },
      onNotification(cb) { listeners.notification.add(cb); connectWS(); },
    },
  };

  api = httpApi;                                     // store.js dagi demo qatlam o'rniga
  window.api = httpApi;

  // Sahifa ochilganda: sport turlari va foydalanuvchi ma'lumotini yangilash, WebSocket ulash
  refreshSports().catch(() => {});
  if (token()) {
    // Token eskirgan bo'lsa sessiya tozalanadi va sahifa qayta yuklanadi (himoyalangan sahifa kirishga yo'naltiradi)
    httpApi.auth.refresh().then((u) => { if (!u && !token()) location.reload(); });
    connectWS();
  }
})();
