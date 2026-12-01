/* =========================================================
   SportTop — umumiy yordamchi funksiyalar va layout
   (navbar, footer, tema, til, toast, dialoglar, formatlash)
   ========================================================= */

/* Rasm manzili (backend boshqa domenda bo'lsa api-http.js uni to'liq manzilga aylantiradi) */
if (!window.mediaSrc) window.mediaSrc = (u) => u;

/* ---------- Til (i18n) ---------- */
const LANG = localStorage.getItem("sporttop_lang") || "uz";
document.documentElement.lang = LANG;
// Kalit sifatida o'zbekcha matn ishlatiladi: tarjima topilmasa, o'zbekchasi chiqadi
function t(text, vars) {
  let s = (LANG !== "uz" && window.I18N?.[LANG]?.[text]) || text;
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
  return s;
}
function applyI18n(root = document) {
  if (LANG === "uz") return;
  // data-i18n faqat ichida faqat matn bo'lgan elementlarga qo'yiladi
  root.querySelectorAll("[data-i18n]").forEach(el => {
    if (!el.dataset.i18nKey) el.dataset.i18nKey = el.dataset.i18n || el.textContent.trim();
    el.textContent = t(el.dataset.i18nKey);
  });
  root.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.getAttribute("placeholder")); });
  root.querySelectorAll("[data-i18n-title]").forEach(el => { el.title = t(el.getAttribute("title")); });
  document.title = t(document.title);
}
function setLang(l) { localStorage.setItem("sporttop_lang", l); location.reload(); }

/* ---------- Tema ---------- */
function setTheme(th) {
  document.documentElement.dataset.bsTheme = th;
  localStorage.setItem("sporttop_theme", th);
  document.querySelectorAll("[data-theme-icon]").forEach(i => i.className = th === "dark" ? "bi bi-sun" : "bi bi-moon-stars");
  window.dispatchEvent(new Event("themechange"));
}
function toggleTheme() { setTheme(document.documentElement.dataset.bsTheme === "dark" ? "light" : "dark"); }

/* ---------- Yordamchilar ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const qs = (k) => new URLSearchParams(location.search).get(k);
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function debounce(fn, ms = 300) { let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); }; }

const MONTHS_UZ = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const WEEKDAYS_UZ = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const LOCALE = { uz: "uz-UZ", ru: "ru-RU", en: "en-GB" }[LANG];

function fmtDate(iso, opts = {}) {
  const d = new Date(iso);
  const today = new Date(); const tmr = new Date(); tmr.setDate(today.getDate() + 1);
  if (opts.relative !== false) {
    if (d.toDateString() === today.toDateString()) return t("Bugun");
    if (d.toDateString() === tmr.toDateString()) return t("Ertaga");
  }
  if (LANG === "uz") return `${opts.weekday === false ? "" : WEEKDAYS_UZ[d.getDay()] + ", "}${d.getDate()}-${MONTHS_UZ[d.getMonth()]}${opts.year ? " " + d.getFullYear() : ""}`;
  return d.toLocaleDateString(LOCALE, { weekday: opts.weekday === false ? undefined : "long", day: "numeric", month: "long", year: opts.year ? "numeric" : undefined });
}
function fmtTime(iso) { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }
function fmtDateTime(iso) { return `${fmtDate(iso)}, ${fmtTime(iso)}`; }
function fmtShort(iso) { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`; }
function relTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const fut = diff < 0; const a = Math.abs(diff);
  const f = (n, u) => fut ? t("{n} {u} dan keyin", { n, u: t(u) }) : t("{n} {u} oldin", { n, u: t(u) });
  if (a < 60) return t("hozirgina");
  if (a < 3600) return f(Math.floor(a / 60), "daqiqa");
  if (a < 86400) return f(Math.floor(a / 3600), "soat");
  if (a < 86400 * 30) return f(Math.floor(a / 86400), "kun");
  return fmtShort(iso);
}
function countdown(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return "";
  const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000);
  return d ? `${d} ${t("kun")} ${h} ${t("soat")}` : h ? `${h} ${t("soat")} ${m} ${t("daqiqa")}` : `${m} ${t("daqiqa")}`;
}
function fmtPrice(p) { return p ? `${Number(p).toLocaleString("ru-RU")} ${t("so'm")}` : t("Bepul"); }
function fmtDuration(min) { return min >= 60 ? `${Math.floor(min / 60)} ${t("soat")}${min % 60 ? " " + (min % 60) + " " + t("daq") : ""}` : `${min} ${t("daq")}`; }
/* ---------- Hududlar: viloyat bo'yicha guruhlangan tumanlar ---------- */
function regionName(key) { const r = REGIONS.find(x => x.key === key); return r ? (r.name[LANG] || r.name.uz) : ""; }
function districtOf(id) { return DISTRICTS.find(d => d.id === +id); }
function placeLabel(d) { return d ? `${d.name}${d.region !== "toshkent" ? ", " + regionName(d.region) : ""}` : ""; }
// <select> uchun <optgroup>lar: Toshkent shahri / Namangan viloyati
function districtOptions(selected = null, region = "") {
  return REGIONS.filter(r => !region || r.key === region).map(r => `<optgroup label="${esc(regionName(r.key))}">${
    DISTRICTS.filter(d => d.region === r.key).map(d => `<option value="${d.id}" ${+selected === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</optgroup>`).join("");
}
function regionOptions(selected = "") {
  return REGIONS.map(r => `<option value="${r.key}" ${selected === r.key ? "selected" : ""}>${esc(regionName(r.key))}</option>`).join("");
}

function sportName(s) { return s?.name?.[LANG] || s?.name?.uz || ""; }
function levelName(l) { return LEVELS[l]?.[LANG] || LEVELS[l]?.uz || l; }
function levelChip(l) { return `<span class="chip ${LEVELS[l]?.cls || ""}"><i class="bi bi-bar-chart-fill"></i>${esc(levelName(l))}</span>`; }
function roleName(r) { return t({ organizer: "Tashkilotchi", player: "O'yinchi", admin: "Administrator" }[r] || r); }
function roleChip(r) {
  const m = { organizer: ["chip-accent", "bi-megaphone-fill"], player: ["chip-primary", "bi-person-fill"], admin: ["chip-danger", "bi-shield-fill-check"] }[r] || ["", "bi-person"];
  return `<span class="chip ${m[0]}"><i class="bi ${m[1]}"></i>${roleName(r)}</span>`;
}
function statusChip(st) {
  const m = {
    open: ["chip-primary", "Ochiq", "bi-unlock-fill"], full: ["chip-danger", "To'lgan", "bi-people-fill"], live: ["chip-accent", "Hozir bo'lyapti", "bi-broadcast"],
    finished: ["", "Yakunlangan", "bi-flag-fill"], cancelled: ["chip-danger", "Bekor qilingan", "bi-x-circle-fill"],
    pending: ["chip-accent", "Kutilmoqda", "bi-hourglass-split"], accepted: ["chip-primary", "Qabul qilindi", "bi-check-circle-fill"],
    rejected: ["chip-danger", "Rad etildi", "bi-x-circle-fill"], declined: ["chip-danger", "Rad etildi", "bi-x-circle-fill"], left: ["", "Chiqib ketgan", "bi-box-arrow-left"],
    resolved: ["chip-primary", "Hal qilindi", "bi-check2-all"], dismissed: ["", "Rad etildi", "bi-slash-circle"],
  }[st] || ["", st, "bi-dot"];
  return `<span class="chip ${m[0]}"><i class="bi ${m[2]}"></i>${t(m[1])}</span>`;
}
function stars(r, showNum = true) {
  const full = Math.round(r || 0);
  return `<span class="stars">${[1, 2, 3, 4, 5].map(i => `<i class="bi bi-star-fill ${i <= full ? "" : "off"}"></i>`).join("")}</span>${showNum ? ` <b class="small">${r ? Number(r).toFixed(1) : "—"}</b>` : ""}`;
}
function initials(name) { return (name || "?").split(" ").map(x => x[0]).slice(0, 2).join(""); }
function avatar(u, size = "", link = false) {
  if (!u) return "";
  const a = u.avatar
    ? `<img class="avatar ${size}" src="${esc(mediaSrc(u.avatar))}" alt="${esc(u.name)}" title="${esc(u.name)}">`
    : `<span class="avatar ${size}" style="background:${u.avatarColor || "#64748b"}" title="${esc(u.name)}" role="img" aria-label="${esc(u.name)}">${esc(initials(u.name))}</span>`;
  return link ? `<a href="profile.html?id=${u.id}" class="text-decoration-none">${a}</a>` : a;
}
// Sport chipi: fon — ochiq, matn — rangning to'qroq varianti (kontrast uchun)
function sportChipStyle(s) {
  const dark = document.documentElement.dataset.bsTheme === "dark";
  return `background:${s.color}${dark ? "33" : "1a"};color:color-mix(in srgb, ${s.color} ${dark ? "55%, white" : "62%, black"})`;
}
function sportIcon(s, size = "") {
  return `<span class="sport-icon ${size}" style="background:${s.color}1f;color:${s.color}">${s.emoji}</span>`;
}
function slotsBar(g) {
  const pct = Math.min(100, Math.round(g.joined / g.needed * 100));
  const cls = pct >= 100 ? "full" : pct >= 75 ? "almost" : "";
  return `<div class="d-flex justify-content-between small mb-1"><span><b>${g.joined}</b>/${g.needed} ${t("o'yinchi")}</span><span class="${g.spotsLeft ? "text-primary fw-semibold" : "text-danger fw-semibold"}">${g.spotsLeft ? t("{n} ta joy bor", { n: g.spotsLeft }) : t("Joy yo'q")}</span></div>
    <div class="slots-bar ${cls}"><div style="width:${pct}%"></div></div>`;
}
function emptyState(emoji, title, text = "", action = "") {
  return `<div class="empty-state fade-in"><div class="emo">${emoji}</div><h5 class="fw-bold text-body">${t(title)}</h5><p class="mb-3">${t(text)}</p>${action}</div>`;
}
function skeletonCards(n = 6, col = "col-md-6 col-xl-4") {
  return [...Array(n)].map(() => `<div class="${col}"><div class="skeleton" style="height:230px"></div></div>`).join("");
}

/* ---------- Rasm yuklash: kichraytirish va siqish (localStorage hajmi cheklangan) ---------- */
function readImage(file, maxSide = 512, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new ApiError("Fayl tanlanmadi"));
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return reject(new ApiError("Faqat JPG, PNG, WEBP yoki GIF rasm yuklang"));
    if (file.size > 10 * 1024 * 1024) return reject(new ApiError("Rasm hajmi 10 MB dan oshmasin"));
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new ApiError("Rasmni o'qib bo'lmadi"));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- O'yin kartasi ---------- */
function gameCard(g, opts = {}) {
  const user = api.auth.current();
  const showFav = user && user.role === "player" && !g.isMine;
  return `
  <div class="st-card st-card-hover game-card fade-in">
    ${g.image ? `<div class="gc-cover" style="background-image:url('${esc(mediaSrc(g.image))}')" role="img" aria-label="${esc(g.address)}"></div>` : ""}
    <div class="gc-top">
      ${sportIcon(g.sport)}
      <div class="flex-grow-1 min-w-0">
        <div class="d-flex gap-1 flex-wrap mb-1">
          <span class="chip" style="${sportChipStyle(g.sport)}">${esc(sportName(g.sport))}</span>
          ${g.status !== "open" ? statusChip(g.status) : ""}
          ${g.recurring ? `<span class="chip chip-info" title="${t("Har hafta takrorlanadi")}"><i class="bi bi-arrow-repeat"></i>${t("Har hafta")}</span>` : ""}
        </div>
        <h3 class="gc-title"><a href="game.html?id=${g.id}">${esc(g.title)}</a></h3>
      </div>
      ${showFav ? `<button class="btn btn-sm btn-link p-0 gc-actions fav-btn text-danger" data-fav="${g.id}" title="${t("Sevimlilarga")}"><i class="bi ${g.isFavorite ? "bi-heart-fill" : "bi-heart"} fs-5"></i></button>` : ""}
    </div>
    <div class="gc-body">
      <div class="gc-meta">
        <div><i class="bi bi-calendar-event"></i> ${fmtDate(g.startsAt)} · <b>${fmtTime(g.startsAt)}</b> <span class="text-body-tertiary">(${fmtDuration(g.duration)})</span></div>
        <div class="text-truncate"><i class="bi bi-geo-alt"></i> ${esc(g.district?.name)} — ${esc(g.address)}</div>
        <div class="d-flex gap-2 flex-wrap align-items-center">
          ${levelChip(g.level)}
          <span class="chip"><i class="bi bi-cash-coin"></i>${fmtPrice(g.price)}</span>
          ${g.distance != null ? `<span class="chip chip-info"><i class="bi bi-signpost-2"></i>${g.distance.toFixed(1)} km</span>` : ""}
        </div>
        ${g.positions?.length ? `<div class="small"><i class="bi bi-person-badge"></i> ${t("Kerak")}: ${g.positions.map(esc).join(", ")}</div>` : ""}
      </div>
      ${opts.why?.length ? `<div class="small mb-2"><span class="chip chip-primary"><i class="bi bi-stars"></i>${opts.score}% ${t("mos")}</span> <span class="text-body-secondary">${opts.why.map(t).join(" · ")}</span></div>` : ""}
      ${g.status === "finished" || g.status === "cancelled" ? "" : slotsBar(g)}
      <div class="gc-foot">
        <div class="d-flex align-items-center gap-2 small min-w-0">
          ${avatar(g.organizer, "xs")}
          <span class="text-truncate">${esc(g.organizer?.name)}</span>
          ${g.organizerRating ? `<span class="text-warning text-nowrap"><i class="bi bi-star-fill"></i> ${g.organizerRating}</span>` : ""}
        </div>
        ${opts.footer || `<span class="small text-body-secondary text-nowrap">${g.status === "open" || g.status === "full" ? countdown(g.startsAt) : ""}</span>`}
      </div>
    </div>
  </div>`;
}
// Sevimlilar tugmasi (delegatsiya)
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-fav]");
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  try {
    const on = await api.favorites.toggle(+b.dataset.fav);
    b.querySelector("i").className = `bi ${on ? "bi-heart-fill" : "bi-heart"} fs-5`;
    toast(on ? t("Sevimlilarga qo'shildi") : t("Sevimlilardan olib tashlandi"), on ? "success" : "secondary");
  } catch (err) { handleError(err); }
});

/* ---------- Sahifalash ---------- */
// items ro'yxatidan kerakli sahifani qaytaradi va konteynerga sahifa tugmalarini chizadi
function paginate(items, page, perPage, pagerEl, onChange) {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  page = Math.min(Math.max(1, page), pages);
  if (pagerEl) {
    if (pages <= 1) pagerEl.innerHTML = "";
    else {
      const nums = [];
      for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i); else if (nums[nums.length - 1] !== "…") nums.push("…");
      pagerEl.innerHTML = `<nav aria-label="${t("Sahifalar")}" class="d-flex flex-wrap justify-content-between align-items-center gap-2 p-3">
        <span class="small text-body-secondary">${t("{a}–{b} / {n}", { a: (page - 1) * perPage + 1, b: Math.min(page * perPage, items.length), n: items.length })}</span>
        <ul class="pagination pagination-sm mb-0">
          <li class="page-item ${page === 1 ? "disabled" : ""}"><button class="page-link" data-page="${page - 1}" aria-label="${t("Oldingi")}"><i class="bi bi-chevron-left"></i></button></li>
          ${nums.map(n => n === "…" ? `<li class="page-item disabled"><span class="page-link">…</span></li>` : `<li class="page-item ${n === page ? "active" : ""}"><button class="page-link" data-page="${n}" ${n === page ? 'aria-current="page"' : ""}>${n}</button></li>`).join("")}
          <li class="page-item ${page === pages ? "disabled" : ""}"><button class="page-link" data-page="${page + 1}" aria-label="${t("Keyingi")}"><i class="bi bi-chevron-right"></i></button></li>
        </ul></nav>`;
      $$("[data-page]", pagerEl).forEach(b => b.addEventListener("click", () => onChange(+b.dataset.page)));
    }
  }
  return items.slice((page - 1) * perPage, page * perPage);
}

/* ---------- Toast ---------- */
function toast(msg, type = "success", delay = 3200) {
  let c = $(".toast-container");
  if (!c) { c = document.createElement("div"); c.className = "toast-container position-fixed bottom-0 end-0 p-3"; document.body.appendChild(c); }
  const icons = { success: "bi-check-circle-fill text-success", danger: "bi-exclamation-octagon-fill text-danger", warning: "bi-exclamation-triangle-fill text-warning", info: "bi-info-circle-fill text-info", secondary: "bi-info-circle text-secondary" };
  const el = document.createElement("div");
  el.className = "toast align-items-center border-0 shadow";
  el.innerHTML = `<div class="d-flex"><div class="toast-body d-flex gap-2 align-items-start"><i class="bi ${icons[type] || icons.info} fs-5"></i><div>${msg}</div></div><button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
  c.appendChild(el);
  const tst = new bootstrap.Toast(el, { delay }); tst.show();
  el.addEventListener("hidden.bs.toast", () => el.remove());
}
function handleError(err) {
  console.warn(err);
  if (err?.status === 401) { location.href = `login.html?next=${encodeURIComponent(location.pathname.split("/").pop() + location.search)}`; return; }
  toast(esc(errText(err)), "danger", 4500);
}
// Xato matnini foydalanuvchi tiliga o'girish
function errText(err) { return t(err?.message || "Xatolik yuz berdi", err?.vars || undefined); }
// Navigatsiyadan keyin ko'rsatiladigan toast
function flash(msg, type = "success") { sessionStorage.setItem("sporttop_flash", JSON.stringify({ msg, type })); }
function showFlash() { const f = sessionStorage.getItem("sporttop_flash"); if (f) { sessionStorage.removeItem("sporttop_flash"); const { msg, type } = JSON.parse(f); setTimeout(() => toast(msg, type), 200); } }

/* ---------- Dialoglar ---------- */
function modal({ title, body, okText = "Tasdiqlash", cancelText = "Bekor qilish", danger = false, size = "", onOk, hideFooter = false }) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "modal fade"; el.tabIndex = -1;
    el.innerHTML = `<div class="modal-dialog modal-dialog-centered ${size}"><div class="modal-content border-0 shadow-lg" style="border-radius:18px">
      <div class="modal-header border-0 pb-0"><h5 class="modal-title fw-bold">${title}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
      <div class="modal-body">${body}</div>
      ${hideFooter ? "" : `<div class="modal-footer border-0 pt-0"><button class="btn btn-light" data-bs-dismiss="modal">${t(cancelText)}</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-ok>${t(okText)}</button></div>`}
    </div></div>`;
    document.body.appendChild(el);
    const m = new bootstrap.Modal(el);
    let result = false;
    el.querySelector("[data-ok]")?.addEventListener("click", async () => {
      const btn = el.querySelector("[data-ok]");
      try {
        btn.disabled = true;
        const r = onOk ? await onOk(el) : true;
        if (r === false) { btn.disabled = false; return; }
        result = r ?? true; m.hide();
      } catch (err) { btn.disabled = false; handleError(err); }
    });
    el.addEventListener("hidden.bs.modal", () => { el.remove(); resolve(result); });
    el.addEventListener("shown.bs.modal", () => el.querySelector("textarea,input:not([type=hidden])")?.focus());
    applyI18n(el);
    m.show();
  });
}
function confirmDialog(text, opts = {}) {
  return modal({ title: opts.title || t("Tasdiqlang"), body: `<p class="mb-0">${text}</p>`, okText: opts.okText || "Ha", danger: opts.danger });
}
function reportDialog(targetType, targetId, label) {
  const reasons = targetType === "user"
    ? ["O'yinga kelmadi", "Qo'pol muomala", "Soxta profil", "Spam / reklama"]
    : ["Noto'g'ri manzil yoki vaqt", "Firibgarlik / soxta e'lon", "Haqoratli mazmun", "Spam / reklama"];
  return modal({
    title: `<i class="bi bi-flag text-danger"></i> ${t("Shikoyat qilish")}`, okText: "Yuborish", danger: true,
    body: `<p class="small-muted">${esc(label)}</p>
      <div class="d-flex flex-wrap gap-2 mb-3">${reasons.map(r => `<span class="chip chip-select" data-reason>${t(r)}</span>`).join("")}</div>
      <textarea class="form-control" rows="3" id="reportText" placeholder="${t("Batafsil yozing...")}"></textarea>
      <div class="form-text">${t("Shikoyat administratorga yuboriladi va ko'rib chiqiladi.")}</div>`,
    onOk: async (el) => {
      await api.reports.create({ targetType, targetId, reason: el.querySelector("#reportText").value });
      toast(t("Shikoyat yuborildi. Rahmat!"));
    },
  }).then(r => r);
}
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-reason]");
  if (c) { const ta = c.closest(".modal").querySelector("#reportText"); ta.value = c.textContent; $$("[data-reason]", c.parentElement).forEach(x => x.classList.toggle("active", x === c)); }
});

/* ---------- Ulashish va QR ---------- */
function shareDialog(url, title) {
  const enc = encodeURIComponent;
  modal({
    title: `<i class="bi bi-share"></i> ${t("Ulashish")}`, hideFooter: true,
    body: `<div class="qr-box mb-3"><div id="qrHolder"></div></div>
      <div class="input-group mb-3"><input class="form-control" value="${esc(url)}" readonly id="shareUrl"><button class="btn btn-primary" id="copyBtn"><i class="bi bi-clipboard"></i> ${t("Nusxa")}</button></div>
      <div class="d-grid gap-2 d-sm-flex">
        <a class="btn btn-outline-primary flex-fill" target="_blank" rel="noopener" href="https://t.me/share/url?url=${enc(url)}&text=${enc(title)}"><i class="bi bi-telegram"></i> Telegram</a>
        <a class="btn btn-outline-success flex-fill" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(title + " " + url)}"><i class="bi bi-whatsapp"></i> WhatsApp</a>
        ${navigator.share ? `<button class="btn btn-outline-secondary flex-fill" id="nativeShare"><i class="bi bi-box-arrow-up"></i> ${t("Boshqa")}</button>` : ""}
      </div>`,
  });
  setTimeout(() => {
    if (window.QRCode) new QRCode($("#qrHolder"), { text: url, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M });
    $("#copyBtn")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(url); } catch { $("#shareUrl").select(); document.execCommand("copy"); } toast(t("Havola nusxalandi")); });
    $("#nativeShare")?.addEventListener("click", () => navigator.share({ title, url }).catch(() => {}));
  }, 300);
}

/* ---------- Tashkilotchi: o'yinchini taklif qilish ---------- */
async function inviteDialog(player, preselect) {
  const me = api.auth.current();
  const { items } = await api.games.list({ organizerId: me.id, scope: "upcoming", status: "open" });
  if (!items.length) { toast(t("Sizda ochiq e'lon yo'q. Avval e'lon joylang."), "warning"); return; }
  const sel = items.some(g => g.id === +preselect) ? +preselect : items[0].id;
  return modal({
    title: `${t("Taklif")}: ${esc(player.name)}`, okText: "Taklif yuborish",
    body: `<p class="small-muted">${t("Qaysi o'yiningizga taklif qilasiz?")}</p>
      ${items.map(g => `<label class="d-flex gap-2 align-items-center p-2 rounded-3 border mb-2 cursor-pointer"><input type="radio" class="form-check-input m-0" name="invG" value="${g.id}" ${g.id === sel ? "checked" : ""}>${sportIcon(g.sport, "sm")}<div class="small"><b>${esc(g.title)}</b><br>${fmtDateTime(g.startsAt)} · ${g.spotsLeft} ${t("ta joy")}</div></label>`).join("")}`,
    onOk: async (el) => { await api.invitations.create(+$("[name=invG]:checked", el).value, player.id); toast(t("Taklif yuborildi! 📨")); },
  });
}

/* ---------- Avtorizatsiya himoyasi ---------- */
function roleHome(role) { return { organizer: "organizer.html", player: "player.html", admin: "admin.html" }[role] || "index.html"; }
function guard(...roles) {
  const u = api.auth.current();
  if (!u) { location.replace(`login.html?next=${encodeURIComponent(location.pathname.split("/").pop() + location.search + location.hash)}`); throw new Error("redirect"); }
  if (roles.length && !roles.includes(u.role)) { flash(t("Bu sahifa sizning rolingiz uchun emas"), "warning"); location.replace(roleHome(u.role)); throw new Error("redirect"); }
  return u;
}
function logout() { api.auth.logout(); flash(t("Tizimdan chiqdingiz"), "secondary"); location.href = "index.html"; }

/* ---------- Navbar ---------- */
const NOTIF_ICONS = {
  request: "bi-person-plus-fill text-primary", accepted: "bi-check-circle-fill text-success", rejected: "bi-x-circle-fill text-danger",
  invite: "bi-envelope-paper-heart-fill text-warning", reminder: "bi-alarm-fill text-info", review: "bi-star-fill text-warning",
  cancelled: "bi-calendar-x-fill text-danger", updated: "bi-pencil-square text-info", new_game: "bi-lightning-charge-fill text-primary",
  left: "bi-box-arrow-left text-secondary", full: "bi-people-fill text-success", welcome: "bi-emoji-smile-fill text-primary",
  report: "bi-flag-fill text-danger", message: "bi-chat-dots-fill text-primary", admin: "bi-shield-fill-check text-danger", telegram: "bi-telegram text-info", removed: "bi-person-dash-fill text-danger",
};
function notifItem(n, compact = true) {
  return `<a href="${n.link || "#"}" class="d-flex gap-2 px-3 py-2 text-decoration-none text-body notif-link ${n.read ? "" : "bg-primary-subtle"}" data-nid="${n.id}">
    <i class="bi ${NOTIF_ICONS[n.type] || "bi-bell-fill"} fs-5"></i>
    <div class="min-w-0"><div class="small ${compact ? "text-truncate-2" : ""}">${esc(n.tpl ? t(n.tpl, n.vars) : t(n.text))}</div>
    <div class="small text-body-tertiary">${relTime(n.createdAt)}${n.telegram ? ` · <i class="bi bi-telegram text-info"></i> Telegram` : ""}</div></div></a>`;
}
function renderNavbar(active = "") {
  const u = api.auth.current();
  const link = (href, label, key, icon) => `<li class="nav-item"><a class="nav-link ${active === key ? "active" : ""}" href="${href}"><i class="bi ${icon} me-1 d-xl-none"></i>${t(label)}</a></li>`;
  const unread = 0;
  const nav = document.createElement("nav");
  nav.className = "navbar navbar-expand-xl st-navbar sticky-top py-2";
  nav.innerHTML = `
  <div class="container">
    <a class="st-brand" href="index.html"><span class="logo"><i class="bi bi-trophy-fill"></i></span>Sport<span class="accent">Top</span></a>
    <div class="d-flex align-items-center gap-2 order-xl-last ms-auto ms-xl-3">
      <div class="dropdown d-none d-sm-block">
        <button class="icon-btn" data-bs-toggle="dropdown" title="${t("Til")}"><span class="small fw-bold">${LANG.toUpperCase()}</span></button>
        <ul class="dropdown-menu dropdown-menu-end shadow border-0">
          <li><a class="dropdown-item ${LANG === "uz" ? "active" : ""}" href="#" onclick="setLang('uz')">🇺🇿 O'zbekcha</a></li>
          <li><a class="dropdown-item ${LANG === "ru" ? "active" : ""}" href="#" onclick="setLang('ru')">🇷🇺 Русский</a></li>
          <li><a class="dropdown-item ${LANG === "en" ? "active" : ""}" href="#" onclick="setLang('en')">🇬🇧 English</a></li>
        </ul>
      </div>
      <button class="icon-btn d-none d-sm-inline-grid" onclick="toggleTheme()" title="${t("Tema")}"><i data-theme-icon class="bi ${document.documentElement.dataset.bsTheme === "dark" ? "bi-sun" : "bi-moon-stars"}"></i></button>
      ${u ? `
      <a href="messages.html" class="icon-btn" title="${t("Xabarlar")}"><i class="bi bi-chat-dots"></i><span class="count d-none" id="dmCount"></span></a>
      <div class="dropdown">
        <button class="icon-btn" data-bs-toggle="dropdown" data-bs-auto-close="outside" id="bellBtn" title="${t("Bildirishnomalar")}"><i class="bi bi-bell"></i><span class="count ${unread ? "" : "d-none"}" id="bellCount">${unread > 9 ? "9+" : unread}</span></button>
        <div class="dropdown-menu dropdown-menu-end shadow border-0 p-0 notif-dropdown" id="bellMenu"></div>
      </div>
      <div class="dropdown">
        <button class="btn p-0 border-0 d-flex align-items-center gap-2" data-bs-toggle="dropdown">${avatar(u, "sm")}<span class="d-none d-xl-inline small fw-semibold text-truncate" style="max-width:120px">${esc(u.name.split(" ")[0])}</span><i class="bi bi-chevron-down small d-none d-xl-inline"></i></button>
        <ul class="dropdown-menu dropdown-menu-end shadow border-0" style="min-width:230px">
          <li class="px-3 py-2"><div class="fw-semibold">${esc(u.name)}</div><div class="small text-body-secondary text-truncate">${esc(u.email)}</div><div class="mt-1">${roleChip(u.role)}</div></li>
          <li><hr class="dropdown-divider"></li>
          <li><a class="dropdown-item" href="${roleHome(u.role)}"><i class="bi bi-speedometer2 me-2"></i>${t(u.role === "admin" ? "Admin panel" : "Shaxsiy kabinet")}</a></li>
          ${u.role !== "admin" ? `<li><a class="dropdown-item" href="profile.html?id=${u.id}"><i class="bi bi-person me-2"></i>${t("Mening profilim")}</a></li>` : ""}
          <li><a class="dropdown-item" href="messages.html"><i class="bi bi-chat-dots me-2"></i>${t("Xabarlar")}</a></li>
          <li><a class="dropdown-item" href="notifications.html"><i class="bi bi-bell me-2"></i>${t("Bildirishnomalar")}</a></li>
          <li><a class="dropdown-item" href="reports.html"><i class="bi bi-bar-chart-line me-2"></i>${t("Hisobotlar")}</a></li>
          <li><a class="dropdown-item" href="settings.html"><i class="bi bi-gear me-2"></i>${t("Sozlamalar")}</a></li>
          <li><a class="dropdown-item" href="help.html"><i class="bi bi-question-circle me-2"></i>${t("Yo'riqnoma")}</a></li>
          <li><hr class="dropdown-divider"></li>
          <li><a class="dropdown-item text-danger" href="#" onclick="logout();return false"><i class="bi bi-box-arrow-right me-2"></i>${t("Chiqish")}</a></li>
        </ul>
      </div>` : `
      <a href="login.html" class="btn btn-outline-primary btn-auth text-nowrap"><i class="bi bi-box-arrow-in-right d-sm-none"></i> ${t("Kirish")}</a>
      <a href="register.html" class="btn btn-primary btn-auth text-nowrap">${t("Ro'yxatdan o'tish")}</a>`}
      <button class="navbar-toggler border-0 px-1 d-none d-lg-inline-block" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-label="${t("Menyu")}"><span class="navbar-toggler-icon"></span></button>
    </div>
    <div class="collapse navbar-collapse" id="mainNav">
      <ul class="navbar-nav ms-xl-4 me-auto gap-xl-1 mt-2 mt-xl-0">
        ${link("index.html", "Bosh sahifa", "home", "bi-house")}
        ${link("games.html", "O'yinlar", "games", "bi-grid")}
        ${link("games.html?view=map", "Xarita", "map", "bi-map")}
        ${u?.role === "organizer" ? link("players.html", "O'yinchilar", "players", "bi-people") : ""}
        ${link("leaderboard.html", "Reyting", "leaderboard", "bi-trophy")}
        ${u ? link(roleHome(u.role), u.role === "admin" ? "Admin panel" : "Kabinet", "dash", u.role === "admin" ? "bi-shield-check" : "bi-speedometer2") : ""}
      </ul>
      <div class="d-flex d-sm-none gap-2 align-items-center py-2 border-top">
        ${["uz", "ru", "en"].map(l => `<button class="btn btn-sm ${l === LANG ? "btn-primary" : "btn-light"}" onclick="setLang('${l}')">${l.toUpperCase()}</button>`).join("")}
        <button class="btn btn-sm btn-light ms-auto" onclick="toggleTheme()"><i data-theme-icon class="bi ${document.documentElement.dataset.bsTheme === "dark" ? "bi-sun" : "bi-moon-stars"}"></i> ${t("Tema")}</button>
      </div>
      ${u?.role === "organizer" ? `<a href="game-form.html" class="btn btn-accent text-nowrap me-xl-2 mb-2 mb-xl-0"><i class="bi bi-plus-lg"></i> ${t("E'lon berish")}</a>` : ""}
    </div>
  </div>`;
  document.body.prepend(nav);
  const main = $("main"); if (main && !main.id) main.id = "main";
  const skip = document.createElement("a"); skip.href = "#main"; skip.className = "skip-link"; skip.textContent = t("Asosiy mazmunga o'tish");
  document.body.prepend(skip);
  if (u) {
    const fill = async () => {
      const list = await api.notifications.list(6);
      const n = await api.notifications.unread();
      $("#bellCount").textContent = n > 9 ? "9+" : n; $("#bellCount").classList.toggle("d-none", !n);
      $("#bellMenu").innerHTML = `<div class="d-flex justify-content-between align-items-center px-3 py-2 border-bottom"><b>${t("Bildirishnomalar")}</b>${n ? `<a href="#" class="small" id="markAllNav">${t("Hammasini o'qildi")}</a>` : ""}</div>
        ${list.length ? list.map(x => notifItem(x)).join("") : `<div class="text-center small text-body-secondary p-4">${t("Hozircha bildirishnoma yo'q")}</div>`}
        <a href="notifications.html" class="d-block text-center small py-2 border-top">${t("Barchasini ko'rish")} →</a>`;
      $("#markAllNav")?.addEventListener("click", async (e) => { e.preventDefault(); await api.notifications.markAllRead(); fill(); });
    };
    fill();
    refreshDmBadge();
    api.dm.onMessage(refreshDmBadge);
    $("#bellBtn").addEventListener("show.bs.dropdown", fill);
    api.demo.onNotification(async () => {
      const before = +($("#bellCount").textContent.replace("+", "")) || 0;
      await fill();
      if (await api.notifications.unread() > before) toast(`<i class="bi bi-bell"></i> ${t("Yangi bildirishnoma")}`, "info");
    });
  }
}
// O'qilmagan shaxsiy xabarlar soni (navbardagi chat belgisi)
async function refreshDmBadge() {
  const els = ["dmCount", "tabDm"].map(id => document.getElementById(id)).filter(Boolean); if (!els.length) return;
  const n = await api.dm.unread().catch(() => 0);
  els.forEach(el => { el.textContent = n > 9 ? "9+" : n; el.classList.toggle("d-none", !n); });
}
// "Xabar yozish" havolasi
function dmLink(userId, gameId) { return `messages.html?to=${userId}${gameId ? "&game=" + gameId : ""}`; }
document.addEventListener("click", (e) => { const a = e.target.closest("[data-nid]"); if (a) api.notifications.markRead(a.dataset.nid); });

/* ---------- Telefon: pastki 5 bo'limli menyu va "Menyu" oynasi ---------- */
function mobileTabs(u) {
  const menu = { key: "menu", icon: "bi-grid-3x3-gap", label: "Menyu", menu: true };
  const reports = { key: "reports", href: "reports.html", icon: "bi-bar-chart-line", label: "Hisobotlar" };
  if (!u) return [
    { key: "home", href: "index.html", icon: "bi-house", label: "Bosh sahifa" },
    { key: "games", href: "games.html", icon: "bi-search", label: "O'yinlar" },
    { key: "map", href: "games.html?view=map", icon: "bi-map", label: "Xarita" },
    { key: "help", href: "help.html", icon: "bi-question-circle", label: "Yo'riqnoma" },
    { key: "login", href: "login.html", icon: "bi-box-arrow-in-right", label: "Kirish" },
  ];
  if (u.role === "organizer") return [
    { key: "home", href: "organizer.html", icon: "bi-house", label: "Bosh sahifa" },
    { key: "players", href: "players.html", icon: "bi-people", label: "O'yinchilar" },
    { key: "new", href: "game-form.html", icon: "bi-plus-lg", label: "E'lon", primary: true },
    reports, menu,
  ];
  if (u.role === "admin") return [
    { key: "home", href: "admin.html#overview", icon: "bi-house", label: "Bosh sahifa" },
    { key: "users", href: "admin.html#users", icon: "bi-people", label: "Foydalanuvchilar" },
    { key: "complaints", href: "admin.html#reports", icon: "bi-flag", label: "Shikoyatlar" },
    reports, menu,
  ];
  return [
    { key: "home", href: "player.html", icon: "bi-house", label: "Bosh sahifa" },
    { key: "games", href: "games.html", icon: "bi-search", label: "O'yinlar" },
    { key: "messages", href: "messages.html", icon: "bi-chat-dots", label: "Xabarlar", badge: "tabDm" },
    reports, menu,
  ];
}
// Faol bo'lim belgisi: Bootstrap Icons'da "-fill" varianti bor bo'lsa, o'shani ishlatamiz
const FILLABLE = ["bi-house", "bi-map", "bi-chat-dots", "bi-bar-chart-line", "bi-people", "bi-flag", "bi-question-circle", "bi-grid-3x3-gap"];
function fillIcon(ic) { return FILLABLE.includes(ic) ? ic + "-fill" : ic; }
function currentTabKey(u) {
  const page = location.pathname.split("/").pop() || "index.html";
  const hash = location.hash.slice(1);
  if (page === "games.html") return qs("view") === "map" ? "map" : "games";
  if (page === "admin.html") return hash === "users" ? "users" : hash === "reports" ? "complaints" : "home";
  const m = { "index.html": u ? "" : "home", "player.html": "home", "organizer.html": "home", "players.html": "players", "game-form.html": "new",
    "reports.html": "reports", "messages.html": "messages", "help.html": u ? "menu" : "help", "login.html": "login", "register.html": "login",
    "settings.html": "menu", "notifications.html": "menu", "leaderboard.html": u ? "menu" : "" };
  return m[page] ?? "";
}
function menuItems(u) {
  const it = (href, icon, label, cls = "") => ({ href, icon, label, cls });
  const common = [it("games.html", "bi-search", "O'yinlar"), it("games.html?view=map", "bi-map", "Xarita"), it("leaderboard.html", "bi-trophy", "Reyting")];
  if (!u) return [...common, it("help.html", "bi-question-circle", "Yo'riqnoma"), it("help.html#about", "bi-info-circle", "Ilova haqida")];
  const byRole = {
    player: [it("player.html", "bi-house", "Bosh sahifa"), it("player.html#games", "bi-calendar2-check", "Mening o'yinlarim"), it("player.html#requests", "bi-send", "So'rovlarim"),
      it("player.html#invites", "bi-envelope-heart", "Takliflar"), it("player.html#favorites", "bi-heart", "Sevimlilar"), it("reports.html", "bi-bar-chart-line", "Hisobotlar")],
    organizer: [it("organizer.html", "bi-house", "Bosh sahifa"), it("organizer.html#games", "bi-megaphone", "Mening e'lonlarim"), it("organizer.html#requests", "bi-inbox", "Kelgan so'rovlar"),
      it("organizer.html#invites", "bi-envelope-paper", "Takliflar"), it("players.html", "bi-people", "O'yinchilar"), it("reports.html", "bi-bar-chart-line", "Hisobotlar")],
    admin: [it("admin.html#overview", "bi-house", "Bosh sahifa"), it("admin.html#users", "bi-people", "Foydalanuvchilar"), it("admin.html#games", "bi-megaphone", "E'lonlar"),
      it("admin.html#reports", "bi-flag", "Shikoyatlar"), it("admin.html#sports", "bi-dribbble", "Sport turlari"), it("reports.html", "bi-bar-chart-line", "Hisobotlar")],
  }[u.role] || [];
  return [...byRole, ...common, it("messages.html", "bi-chat-dots", "Xabarlar"), it("notifications.html", "bi-bell", "Bildirishnomalar"),
    ...(u.role !== "admin" ? [it(`profile.html?id=${u.id}`, "bi-person", "Mening profilim")] : []),
    it("settings.html", "bi-gear", "Sozlamalar"), it("help.html", "bi-question-circle", "Yo'riqnoma"), it("help.html#about", "bi-info-circle", "Ilova haqida")];
}
function renderMobileNav() {
  const u = api.auth.current();
  const tabs = mobileTabs(u);
  const active = currentTabKey(u);
  const bar = document.createElement("nav");
  bar.className = "st-tabbar"; bar.setAttribute("aria-label", t("Asosiy bo'limlar"));
  bar.innerHTML = tabs.map(x => x.menu
    ? `<button type="button" class="tab ${active === "menu" ? "active" : ""}" data-bs-toggle="offcanvas" data-bs-target="#mobileMenu" aria-controls="mobileMenu"><i class="bi ${x.icon}"></i><span>${t(x.label)}</span></button>`
    : `<a class="tab ${x.primary ? "tab-primary" : ""} ${active === x.key ? "active" : ""}" href="${x.href}" ${active === x.key ? 'aria-current="page"' : ""}><span class="ic"><i class="bi ${active === x.key && !x.primary ? fillIcon(x.icon) : x.icon}"></i>${x.badge ? `<span class="count d-none" id="${x.badge}"></span>` : ""}</span><span>${t(x.label)}</span></a>`).join("");
  document.body.appendChild(bar);
  document.body.classList.add("has-tabbar");

  const sheet = document.createElement("div");
  sheet.className = "offcanvas offcanvas-bottom st-sheet"; sheet.id = "mobileMenu"; sheet.tabIndex = -1; sheet.setAttribute("aria-labelledby", "mobileMenuTitle");
  const items = menuItems(u);
  const dark = document.documentElement.dataset.bsTheme === "dark";
  sheet.innerHTML = `<div class="sheet-handle"></div>
    <div class="offcanvas-header pt-2 pb-2"><h5 class="offcanvas-title fw-bold" id="mobileMenuTitle">${t("Menyu")}</h5><button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="${t("Yopish")}"></button></div>
    <div class="offcanvas-body pt-0">
      ${u ? `<a href="${u.role === "admin" ? "settings.html" : `profile.html?id=${u.id}`}" class="st-card p-3 d-flex align-items-center gap-3 mb-3 text-decoration-none text-body">${avatar(u)}<div class="min-w-0 flex-grow-1"><div class="fw-bold text-truncate">${esc(u.name)}</div><div class="small text-body-secondary text-truncate">${esc(u.email)}</div><div class="mt-1">${roleChip(u.role)}</div></div><i class="bi bi-chevron-right"></i></a>`
        : `<div class="st-card p-3 mb-3"><div class="fw-bold mb-1">${t("SportTop'ga xush kelibsiz!")}</div><div class="small text-body-secondary mb-3">${t("O'yinlarga qo'shilish yoki e'lon berish uchun tizimga kiring.")}</div>
           <div class="d-flex gap-2"><a href="login.html" class="btn btn-outline-primary flex-fill"><i class="bi bi-box-arrow-in-right"></i> ${t("Kirish")}</a><a href="register.html" class="btn btn-primary flex-fill">${t("Ro'yxatdan o'tish")}</a></div></div>`}
      <div class="sheet-grid mb-3">${items.map(x => `<a href="${x.href}" class="sheet-tile"><i class="bi ${x.icon}"></i><span>${t(x.label)}</span></a>`).join("")}</div>
      <div class="st-card p-3 mb-3">
        <div class="d-flex align-items-center justify-content-between mb-3"><span class="fw-semibold"><i class="bi bi-translate me-2"></i>${t("Til")}</span>
          <div class="btn-group btn-group-sm" role="group">${["uz", "ru", "en"].map(l => `<button type="button" class="btn ${l === LANG ? "btn-primary" : "btn-outline-secondary"}" onclick="setLang('${l}')">${l.toUpperCase()}</button>`).join("")}</div></div>
        <div class="d-flex align-items-center justify-content-between"><span class="fw-semibold"><i class="bi bi-moon-stars me-2"></i>${t("Qorong'i mavzu")}</span>
          <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" role="switch" id="sheetTheme" ${dark ? "checked" : ""} aria-label="${t("Qorong'i mavzu")}"></div></div>
      </div>
      <div class="d-grid gap-2">
        <a href="#" class="btn btn-light text-start d-none" id="sheetInstall"><i class="bi bi-phone me-2"></i>${t("Ilovani telefonga o'rnatish")}</a>
        ${window.SPORTTOP_DEMO === false ? "" : `<a href="#" class="btn btn-light text-start" id="sheetDemo"><i class="bi bi-arrow-counterclockwise me-2"></i>${t("Demo ma'lumotlarni tiklash")}</a>`}
        ${u ? `<a href="#" class="btn btn-outline-danger text-start" onclick="logout();return false"><i class="bi bi-box-arrow-right me-2"></i>${t("Chiqish")}</a>` : ""}
      </div>
      <div class="text-center small text-body-tertiary mt-3">SportTop · v${APP_VERSION}</div>
    </div>`;
  document.body.appendChild(sheet);
  $("#sheetTheme").addEventListener("change", (e) => setTheme(e.target.checked ? "dark" : "light"));
  $("#sheetDemo")?.addEventListener("click", (e) => { e.preventDefault(); if (confirm(t("Demo ma'lumotlar boshlang'ich holatga qaytarilsinmi?"))) api.demo.reset().then(() => { api.auth.logout(); location.href = "index.html"; }); });
  // Bir sahifadagi #hash havolalar (masalan, kabinet bo'limlari) bosilganda oynani yopish
  $$(".sheet-tile", sheet).forEach(a => a.addEventListener("click", () => bootstrap.Offcanvas.getInstance(sheet)?.hide()));
  if (window.__installPrompt) $("#sheetInstall").classList.remove("d-none");
  $("#sheetInstall").addEventListener("click", async (e) => { e.preventDefault(); if (window.__installPrompt) { window.__installPrompt.prompt(); window.__installPrompt = null; } else location.href = "help.html#install"; });
  // Admin sahifasida pastki menyu hash orqali bo'lim almashtiradi — faol belgini yangilash
  window.addEventListener("hashchange", () => {
    const k = currentTabKey(u);
    $$(".st-tabbar .tab").forEach((el, i) => { const on = tabs[i].key === k; el.classList.toggle("active", on); const ic = el.querySelector(".ic > i"); if (ic && !tabs[i].primary) ic.className = `bi ${on ? fillIcon(tabs[i].icon) : tabs[i].icon}`; });
  });
}
const APP_VERSION = "2.1";
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__installPrompt = e; document.getElementById("sheetInstall")?.classList.remove("d-none"); document.dispatchEvent(new Event("installready")); });

/* ---------- Footer ---------- */
function renderFooter() {
  const f = document.createElement("footer");
  f.className = "st-footer d-none d-lg-block";
  f.innerHTML = `<div class="container">
    <div class="row g-4">
      <div class="col-lg-4">
        <a class="st-brand mb-3" href="index.html"><span class="logo"><i class="bi bi-trophy-fill"></i></span>Sport<span class="accent">Top</span></a>
        <p class="small mt-3 mb-3">${t("Sport jamoasi va o'yinchi topish platformasi. Yaqin atrofingizdagi o'yinlarni toping, jamoangizga o'yinchi yig'ing.")}</p>
        <div class="d-flex gap-3 fs-5"><a href="#" title="Telegram"><i class="bi bi-telegram"></i></a><a href="#" title="Instagram"><i class="bi bi-instagram"></i></a><a href="#" title="YouTube"><i class="bi bi-youtube"></i></a></div>
      </div>
      <div class="col-6 col-lg-2"><h6>${t("Platforma")}</h6><ul class="list-unstyled small d-grid gap-2">
        <li><a href="games.html">${t("O'yinlar")}</a></li><li><a href="games.html?view=map">${t("Xarita")}</a></li><li><a href="leaderboard.html">${t("Reyting")}</a></li></ul></div>
      <div class="col-6 col-lg-2"><h6>${t("Foydalanuvchi")}</h6><ul class="list-unstyled small d-grid gap-2">
        <li><a href="register.html?role=player">${t("O'yinchi bo'lish")}</a></li><li><a href="register.html?role=organizer">${t("Tashkilotchi bo'lish")}</a></li><li><a href="login.html">${t("Kirish")}</a></li></ul></div>
      <div class="col-lg-4"><h6>${t("Aloqa")}</h6><ul class="list-unstyled small d-grid gap-2">
        <li><i class="bi bi-geo-alt me-2"></i>${t("Toshkent, O'zbekiston")}</li><li><i class="bi bi-envelope me-2"></i>info@sporttop.uz</li><li><i class="bi bi-telephone me-2"></i>+998 71 200 00 00</li></ul></div>
    </div>
    <hr class="border-secondary my-4">
    <div class="d-flex flex-wrap justify-content-between gap-2 small">
      <span>© ${new Date().getFullYear()} SportTop. ${t("Barcha huquqlar himoyalangan.")}</span>
      <a href="#" onclick="if(confirm('${t("Demo ma'lumotlar boshlang'ich holatga qaytarilsinmi?")}')){api.demo.reset().then(()=>{api.auth.logout();location.href='index.html'})}return false"><i class="bi bi-arrow-counterclockwise"></i> ${t("Demo ma'lumotlarni tiklash")}</a>
    </div></div>`;
  document.body.appendChild(f);
}

/* ---------- Chart.js: tema ranglari ---------- */
function chartTheme() {
  if (!window.Chart) return;
  const dark = document.documentElement.dataset.bsTheme === "dark";
  Chart.defaults.color = dark ? "#9aa7b8" : "#5b6675";
  Chart.defaults.borderColor = dark ? "rgba(255,255,255,.07)" : "rgba(15,27,45,.07)";
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
}
// Dashboard tablari (URL hash bilan)
function dashTabs(onShow) {
  const show = (name) => {
    if (!$(`[data-pane="${name}"]`)) name = $("[data-pane]").dataset.pane;
    $$("[data-pane]").forEach(p => p.classList.toggle("d-none", p.dataset.pane !== name));
    $$(".dash-side [data-tab]").forEach(a => a.classList.toggle("active", a.dataset.tab === name));
    onShow?.(name);
  };
  $$(".dash-side [data-tab]").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", "#" + a.dataset.tab); show(a.dataset.tab); window.scrollTo({ top: 0, behavior: "smooth" }); }));
  window.addEventListener("hashchange", () => show(location.hash.slice(1)));
  show(location.hash.slice(1));
  return show;
}
function kpi(icon, cls, value, label, sub = "") {
  return `<div class="st-card kpi h-100"><div class="ic ${cls}"><i class="bi ${icon}"></i></div><div class="min-w-0"><div class="v">${value}</div><div class="l">${t(label)}</div>${sub ? `<div class="small text-body-tertiary">${sub}</div>` : ""}</div></div>`;
}

/* ---------- PWA: service worker va yangi versiya haqida xabar ---------- */
function registerSW() {
  if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) return;
  navigator.serviceWorker.register("sw.js").then(reg => {
    const ask = (w) => {
      const el = document.createElement("div");
      el.className = "toast show align-items-center border-0 shadow position-fixed bottom-0 start-50 translate-middle-x mb-3"; el.style.zIndex = 2100;
      el.innerHTML = `<div class="d-flex align-items-center gap-2 p-2 ps-3"><i class="bi bi-arrow-repeat text-primary fs-5"></i><span class="small">${t("Saytning yangi versiyasi tayyor")}</span><button class="btn btn-sm btn-primary ms-2">${t("Yangilash")}</button></div>`;
      el.querySelector("button").onclick = () => w.postMessage("skipWaiting");
      document.body.appendChild(el);
    };
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      w?.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) ask(w); });
    });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

/* ---------- Accessibility: yorliqlar va aria atributlari ---------- */
function a11yEnhance(root = document) {
  // Ikonkali tugmalarga ekran o'quvchilar uchun nom
  $$("button, a.btn, a.icon-btn", root).forEach(b => {
    if (!b.getAttribute("aria-label") && !b.textContent.trim() && b.title) b.setAttribute("aria-label", b.title);
  });
  $("a", root) && $$("a", root).forEach(a => { if (!a.getAttribute("aria-label") && !a.textContent.trim() && a.title) a.setAttribute("aria-label", a.title); });
  // Yorlig'i yo'q select/input'larga nom (placeholder, title yoki birinchi variant matnidan)
  $$("select,input:not([type=hidden]),textarea", root).forEach(el => {
    if (el.getAttribute("aria-label") || el.labels?.length || el.closest("label")) return;
    const name = el.placeholder || el.title || (el.tagName === "SELECT" ? el.options[0]?.textContent : "");
    if (name) el.setAttribute("aria-label", name.trim());
  });
  // form-label'ni yonidagi input bilan bog'lash
  $$("label.form-label:not([for])", root).forEach((l, i) => {
    const box = l.parentElement;
    const inp = box && $("input:not([type=hidden]),select,textarea", box);
    if (inp) { if (!inp.id) inp.id = "f_" + Math.random().toString(36).slice(2, 8); l.htmlFor = inp.id; }
  });
}
// Dinamik qo'shilgan kontent uchun ham
new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach(n => n.nodeType === 1 && a11yEnhance(n)); })
  .observe(document.documentElement, { childList: true, subtree: true });

/* ---------- Sahifani ishga tushirish ---------- */
function initPage(active, { footer = true } = {}) {
  renderNavbar(active);
  if (footer) renderFooter();
  renderMobileNav();
  applyI18n();
  showFlash();
  registerSW();
  a11yEnhance();
}
