/* Hisobotlar: har bir rol uchun o'z ko'rsatkichlari, grafiklar, jadval, CSV va chop etish */
initPage("dash");
const user = guard("player", "organizer", "admin");
chartTheme();
let DAYS_FILTER = 0;          // 0 — hammasi
let rows = [], columns = [], csvName = "hisobot";
const charts = [];
const pal = ["#0f9d58", "#ff7a1a", "#0e74e0", "#7c3aed", "#e5484d", "#d48806", "#0d9488", "#64748b", "#db2777"];

$("#repRole").innerHTML = roleChip(user.role);
$("#repSub").textContent = t({ player: "O'yinlaringiz, faolligingiz va baholaringiz", organizer: "E'lonlaringiz, ishtirokchilar va so'rovlar bo'yicha", admin: "Butun platforma bo'yicha ko'rsatkichlar" }[user.role]);

const inPeriod = (iso) => !DAYS_FILTER || (Date.now() - new Date(iso).getTime()) / 86400000 <= DAYS_FILTER;
function chartBox(id, title, col = "col-lg-6") { return `<div class="${col}"><div class="st-card p-3 h-100"><h6 class="fw-bold mb-3">${t(title)}</h6><div style="height:240px"><canvas id="${id}" aria-label="${t(title)}" role="img"></canvas></div></div></div>`; }
function draw(id, cfg) { const el = document.getElementById(id); if (!el) return; charts.push(new Chart(el, { ...cfg, options: { maintainAspectRatio: false, responsive: true, plugins: { legend: { position: "bottom" } }, ...(cfg.options || {}) } })); }
function resetCharts() { charts.splice(0).forEach(c => c.destroy()); }
function table(title, cols, data) {
  columns = cols; rows = data;
  $("#tblTitle").textContent = t(title);
  $("#tblCount").textContent = t("{n} ta yozuv", { n: data.length });
  $("#tbl").innerHTML = data.length
    ? `<thead><tr>${cols.map(c => `<th class="${c.num ? "text-end" : ""}">${t(c.label)}</th>`).join("")}</tr></thead>
       <tbody>${data.map(r => `<tr>${cols.map(c => `<td class="${c.num ? "text-end" : ""}">${c.html ? c.html(r) : esc(c.get(r))}</td>`).join("")}</tr>`).join("")}</tbody>`
    : `<tbody><tr><td class="p-0">${emptyState("📭", "Bu davrda ma'lumot yo'q", "Boshqa davrni tanlab ko'ring")}</td></tr></tbody>`;
}
const gameCols = (extra = []) => [
  { label: "Sana", get: g => fmtShort(g.startsAt) + " " + fmtTime(g.startsAt) },
  { label: "O'yin", get: g => g.title, html: g => `<a href="game.html?id=${g.id}">${esc(g.title)}</a>` },
  { label: "Sport turi", get: g => sportName(g.sport) },
  { label: "Tuman", get: g => g.district?.name || "" },
  ...extra,
  { label: "Holat", get: g => t({ open: "Ochiq", full: "To'lgan", live: "Hozir bo'lyapti", finished: "Yakunlangan", cancelled: "Bekor qilingan" }[g.status] || g.status), html: g => statusChip(g.status) },
];

/* ---------------- O'YINCHI ---------------- */
async function playerReport() {
  const [s, { items }] = await Promise.all([api.stats.player(), api.games.list({ participantId: user.id, scope: "all", limit: 500 })]);
  const list = items.filter(g => inPeriod(g.startsAt)).sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));
  const played = list.filter(g => g.status === "finished");
  const spent = played.reduce((a, g) => a + (g.price || 0), 0);
  const hours = Math.round(played.reduce((a, g) => a + g.duration, 0) / 60);
  $("#kpis").innerHTML = [
    kpi("bi-trophy", "ic-green", played.length, "O'ynagan o'yinlar"),
    kpi("bi-calendar-event", "ic-blue", list.filter(g => ["open", "full", "live"].includes(g.status)).length, "Kelgusi o'yinlar"),
    kpi("bi-clock-history", "ic-purple", hours, "Sport bilan o'tgan soat"),
    kpi("bi-cash-coin", "ic-orange", fmtPrice(spent), "Ishtirok xarajati"),
    kpi("bi-star-fill", "ic-yellow", s.rating ? Number(s.rating).toFixed(1) : "—", "Reyting", t("{n} ta sharh", { n: s.reviews })),
    kpi("bi-shield-check", "ic-green", s.reliability + "%", "Ishonchlilik", t("{n} marta kelmagan", { n: s.noShows || 0 })),
  ].map(x => `<div class="col-6 col-md-4 col-xl-2">${x}</div>`).join("");
  const bySport = {}; list.forEach(g => { const k = sportName(g.sport); bySport[k] = (bySport[k] || 0) + 1; });
  $("#charts").innerHTML = chartBox("c1", "Oylik faollik") + chartBox("c2", "Sport turlari bo'yicha");
  draw("c1", { type: "bar", data: { labels: s.monthly.map(m => m.label), datasets: [{ label: t("O'yinlar"), data: s.monthly.map(m => m.value), backgroundColor: "#0f9d58", borderRadius: 6 }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  draw("c2", { type: "doughnut", data: { labels: Object.keys(bySport), datasets: [{ data: Object.values(bySport), backgroundColor: pal }] } });
  csvName = "oyinchi-hisoboti";
  table("O'yinlar tarixi", gameCols([{ label: "Narx", num: true, get: g => fmtPrice(g.price) }, { label: "Davomiyligi", get: g => fmtDuration(g.duration) }]), list);
}

/* ---------------- TASHKILOTCHI ---------------- */
async function organizerReport() {
  const [s, { items }, reqs] = await Promise.all([api.stats.organizer(), api.games.list({ organizerId: user.id, scope: "all", limit: 500 }), api.requests.forOrganizer()]);
  const list = items.filter(g => inPeriod(g.startsAt)).sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));
  const rq = reqs.filter(r => inPeriod(r.createdAt));
  const income = list.filter(g => g.status !== "cancelled").reduce((a, g) => a + (g.price || 0) * g.joined, 0);
  const fill = list.length ? Math.round(list.reduce((a, g) => a + Math.min(1, g.joined / g.needed), 0) / list.length * 100) : 0;
  const cnt = (st) => rq.filter(r => r.status === st).length;
  $("#kpis").innerHTML = [
    kpi("bi-megaphone", "ic-orange", list.length, "E'lonlar", t("{n} ta faol", { n: list.filter(g => ["open", "full", "live"].includes(g.status)).length })),
    kpi("bi-people", "ic-blue", list.reduce((a, g) => a + g.joined, 0), "Ishtirokchilar"),
    kpi("bi-pie-chart", "ic-purple", fill + "%", "To'lish darajasi"),
    kpi("bi-inbox", "ic-yellow", rq.length, "So'rovlar", t("{n} ta kutilmoqda", { n: cnt("pending") })),
    kpi("bi-cash-stack", "ic-green", fmtPrice(income), "Yig'ilgan ishtirok haqi"),
    kpi("bi-star-fill", "ic-yellow", s.rating?.avg ? Number(s.rating.avg).toFixed(1) : "—", "O'rtacha baho", t("{n} ta sharh", { n: s.rating?.count || 0 })),
  ].map(x => `<div class="col-6 col-md-4 col-xl-2">${x}</div>`).join("");
  $("#charts").innerHTML = chartBox("c1", "Oylik faollik", "col-lg-8") + chartBox("c2", "So'rovlar holati", "col-lg-4");
  draw("c1", { type: "bar", data: { labels: s.monthly.map(m => m.label), datasets: [
    { label: t("O'yinlar"), data: s.monthly.map(m => m.games), backgroundColor: "#ff7a1a", borderRadius: 6 },
    { label: t("O'yinchilar"), data: s.monthly.map(m => m.players), backgroundColor: "#0f9d58", borderRadius: 6 }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  draw("c2", { type: "doughnut", data: { labels: [t("Qabul qilindi"), t("Kutilmoqda"), t("Rad etildi")], datasets: [{ data: [cnt("accepted"), cnt("pending"), cnt("rejected")], backgroundColor: ["#0f9d58", "#d48806", "#e5484d"] }] } });
  csvName = "tashkilotchi-hisoboti";
  table("E'lonlar bo'yicha", gameCols([
    { label: "O'yinchilar", num: true, get: g => `${g.joined}/${g.needed}` },
    { label: "To'lish", num: true, get: g => Math.round(Math.min(1, g.joined / g.needed) * 100) + "%" },
    { label: "Ko'rishlar", num: true, get: g => g.views || 0 },
    { label: "Yig'ilgan", num: true, get: g => fmtPrice((g.price || 0) * g.joined) },
  ]), list);
}

/* ---------------- ADMINISTRATOR ---------------- */
async function adminReport() {
  const [s, { items }] = await Promise.all([api.stats.admin(), api.games.list({ scope: "all", limit: 1000, sort: "new" })]);
  const list = items.filter(g => inPeriod(g.createdAt || g.startsAt));
  $("#kpis").innerHTML = [
    kpi("bi-people", "ic-blue", s.users, "Foydalanuvchilar", t("{a} o'yinchi · {b} tashkilotchi", { a: s.players, b: s.organizers })),
    kpi("bi-megaphone", "ic-orange", list.length, "E'lonlar", t("{n} ta faol", { n: list.filter(g => ["open", "full", "live"].includes(g.status)).length })),
    kpi("bi-flag-fill", "ic-green", list.filter(g => g.status === "finished").length, "O'tkazilgan o'yinlar"),
    kpi("bi-x-circle", "ic-red", list.filter(g => g.status === "cancelled").length, "Bekor qilingan"),
    kpi("bi-check2-circle", "ic-purple", s.acceptRate + "%", "So'rov qabul darajasi"),
    kpi("bi-exclamation-octagon", "ic-red", s.openReports, "Ochiq shikoyatlar", t("{n} bloklangan", { n: s.blocked })),
  ].map(x => `<div class="col-6 col-md-4 col-xl-2">${x}</div>`).join("");
  $("#charts").innerHTML = chartBox("c1", "Ro'yxatdan o'tishlar (6 oy)") + chartBox("c2", "Sport turlari bo'yicha e'lonlar") + chartBox("c3", "Tumanlar bo'yicha e'lonlar", "col-12");
  draw("c1", { type: "line", data: { labels: s.registrations.map(r => r.label), datasets: [
    { label: t("O'yinchilar"), data: s.registrations.map(r => r.players), borderColor: "#0f9d58", backgroundColor: "rgba(15,157,88,.15)", fill: true, tension: .35 },
    { label: t("Tashkilotchilar"), data: s.registrations.map(r => r.organizers), borderColor: "#ff7a1a", backgroundColor: "rgba(255,122,26,.12)", fill: true, tension: .35 }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  const bySport = {}; list.forEach(g => { const k = sportName(g.sport); bySport[k] = (bySport[k] || 0) + 1; });
  draw("c2", { type: "doughnut", data: { labels: Object.keys(bySport), datasets: [{ data: Object.values(bySport), backgroundColor: pal }] } });
  const byDist = {}; list.forEach(g => { const k = g.district?.name || "—"; byDist[k] = (byDist[k] || 0) + 1; });
  const dist = Object.entries(byDist).sort((a, b) => b[1] - a[1]);
  draw("c3", { type: "bar", data: { labels: dist.map(d => d[0]), datasets: [{ label: t("E'lonlar"), data: dist.map(d => d[1]), backgroundColor: "#0e74e0", borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  csvName = "platforma-hisoboti";
  table("Barcha e'lonlar", gameCols([
    { label: "Tashkilotchi", get: g => g.organizer?.name || "" },
    { label: "O'yinchilar", num: true, get: g => `${g.joined}/${g.needed}` },
    { label: "Narx", num: true, get: g => fmtPrice(g.price) },
  ]), list);
}

async function load() {
  resetCharts();
  try { await ({ player: playerReport, organizer: organizerReport, admin: adminReport }[user.role])(); }
  catch (e) { handleError(e); }
}
$$("#period [data-days]").forEach(b => b.addEventListener("click", () => {
  $$("#period [data-days]").forEach(x => x.classList.toggle("active", x === b));
  DAYS_FILTER = +b.dataset.days; load();
}));
$("#csvBtn").addEventListener("click", () => {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const out = [columns.map(c => t(c.label)), ...rows.map(r => columns.map(c => c.get(r)))];
  const blob = new Blob(["﻿" + out.map(r => r.map(cell).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `sporttop-${csvName}-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.appendChild(a); a.click(); a.remove();
});
window.addEventListener("themechange", () => { chartTheme(); load(); });
load();
