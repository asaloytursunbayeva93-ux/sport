/* Admin panel: statistika, foydalanuvchilar, e'lonlar, shikoyatlar, sport turlari */
const user = guard("admin");
initPage("dash");
chartTheme();
$("#now").textContent = fmtDate(new Date().toISOString(), { relative: false, year: true });
let charts = [], rStatus = "open", uPage = 1, gPage = 1;
const PER_PAGE = 10;
const sportsAll = () => api.sports.list();

async function counters() {
  const open = (await api.reports.list("open")).length;
  $("#cRep").textContent = open || ""; $("#cRep").classList.toggle("d-none", !open);
}

/* ---------- Statistika ---------- */
async function overview() {
  const s = await api.stats.admin();
  $("#kpis").innerHTML = [
    kpi("bi-people-fill", "ic-blue", s.users, "Foydalanuvchilar", `${s.players} ${t("o'yinchi")} · ${s.organizers} ${t("tashkilotchi")}`),
    kpi("bi-calendar-check-fill", "ic-green", s.active, "Faol e'lonlar", `${s.games} ${t("jami")}`),
    kpi("bi-flag-fill", "ic-orange", s.finished, "O'tkazilgan o'yinlar", `${s.cancelled} ${t("bekor qilingan")}`),
    kpi("bi-send-check-fill", "ic-purple", s.acceptRate + "%", "So'rov qabul darajasi", `${s.requests} ${t("so'rov")}`),
    kpi("bi-star-fill", "ic-yellow", s.avgRating, "O'rtacha baho", `${s.reviews} ${t("sharh")}`),
    kpi("bi-exclamation-octagon-fill", "ic-red", s.openReports, "Ochiq shikoyatlar", `${s.blocked} ${t("bloklangan")}`),
  ].map(k => `<div class="col-sm-6 col-xl-4">${k}</div>`).join("");
  charts.forEach(c => c.destroy()); charts = [];
  const mo = { maintainAspectRatio: false };
  charts.push(new Chart($("#chDays"), { type: "line", data: { labels: s.upcomingDays.map(d => d.label), datasets: [{ label: t("O'yinlar"), data: s.upcomingDays.map(d => d.value), borderColor: "#0f9d58", backgroundColor: "rgba(15,157,88,.12)", fill: true, tension: .35, pointRadius: 4 }] }, options: { ...mo, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
  charts.push(new Chart($("#chSport"), { type: "doughnut", data: { labels: s.perSport.map(x => `${x.emoji} ${t(x.label)}`), datasets: [{ data: s.perSport.map(x => x.value), backgroundColor: s.perSport.map(x => x.color), borderWidth: 0 }] }, options: { ...mo, cutout: "62%", plugins: { legend: { position: "bottom", labels: { boxWidth: 10 } } } } }));
  charts.push(new Chart($("#chReg"), { type: "bar", data: { labels: s.registrations.map(r => r.label), datasets: [{ label: t("O'yinchilar"), data: s.registrations.map(r => r.players), backgroundColor: "#0f9d58", borderRadius: 6 }, { label: t("Tashkilotchilar"), data: s.registrations.map(r => r.organizers), backgroundColor: "#ff7a1a", borderRadius: 6 }] }, options: { ...mo, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
  charts.push(new Chart($("#chDist"), { type: "bar", data: { labels: s.perDistrict.map(d => d.label), datasets: [{ label: t("E'lonlar"), data: s.perDistrict.map(d => d.value), backgroundColor: "#0e74e0", borderRadius: 6 }] }, options: { ...mo, indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } } }));
}

/* ---------- Foydalanuvchilar ---------- */
async function users() {
  let list = await api.users.list({ q: $("#uQ").value.trim(), role: $("#uRole").value, includeAdmins: true, includeBlocked: true, sort: "new" });
  if ($("#uState").value) list = list.filter(u => ($("#uState").value === "blocked") === !!u.blocked);
  $("#uCount").textContent = t("{n} ta", { n: list.length });
  const pageItems = paginate(list, uPage, PER_PAGE, $("#uPager"), (p) => { uPage = p; users(); });
  $("#uBody").innerHTML = pageItems.map(u => `<tr class="${u.blocked ? "opacity-50" : ""}">
    <td><div class="d-flex gap-2 align-items-center">${avatar(u, "sm")}<div class="min-w-0"><a href="profile.html?id=${u.id}" class="fw-semibold text-body text-decoration-none">${esc(u.name)}</a><div class="small text-body-secondary">${esc(u.email)}</div></div></div></td>
    <td>${roleChip(u.role)}</td><td class="small">${esc(u.district?.name || "—")}</td>
    <td class="small text-nowrap">${u.stats.rating ? `<i class="bi bi-star-fill text-warning"></i> ${u.stats.rating}` : "—"}</td>
    <td class="small">${u.role === "player" ? u.stats.reliability + "%" : "—"}</td>
    <td class="small text-nowrap">${fmtShort(u.createdAt)}</td>
    <td>${u.blocked ? `<span class="chip chip-danger"><i class="bi bi-slash-circle"></i>${t("Bloklangan")}</span>` : `<span class="chip chip-primary">${t("Faol")}</span>`}</td>
    <td class="text-end text-nowrap">${u.role === "admin" ? "" : `
      <button class="btn btn-sm ${u.blocked ? "btn-outline-primary" : "btn-outline-warning"}" data-block="${u.id}" data-v="${u.blocked ? 0 : 1}" title="${t(u.blocked ? "Blokdan chiqarish" : "Bloklash")}"><i class="bi ${u.blocked ? "bi-unlock" : "bi-lock"}"></i></button>
      <button class="btn btn-sm btn-outline-danger" data-deluser="${u.id}" title="${t("O'chirish")}"><i class="bi bi-trash"></i></button>`}</td></tr>`).join("") || `<tr><td colspan="8">${emptyState("👤", "Topilmadi")}</td></tr>`;
  $$("[data-block]").forEach(b => b.addEventListener("click", async () => {
    const v = b.dataset.v === "1";
    if (v && !(await confirmDialog(t("Foydalanuvchi bloklansinmi? U tizimga kira olmaydi."), { danger: true, okText: "Bloklash" }))) return;
    try { await api.users.setBlocked(b.dataset.block, v); toast(v ? t("Bloklandi") : t("Blokdan chiqarildi"), v ? "warning" : "success"); users(); } catch (e) { handleError(e); }
  }));
  $$("[data-deluser]").forEach(b => b.addEventListener("click", async () => {
    if (await confirmDialog(t("Foydalanuvchi va uning barcha e'lonlari o'chiriladi. Qaytarib bo'lmaydi!"), { danger: true, okText: "O'chirish" })) {
      try { await api.users.remove(b.dataset.deluser); toast(t("O'chirildi"), "secondary"); users(); } catch (e) { handleError(e); }
    }
  }));
}
["#uRole", "#uState"].forEach(s => $(s).addEventListener("change", () => { uPage = 1; users(); }));
$("#uQ").addEventListener("input", debounce(() => { uPage = 1; users(); }, 300));

/* ---------- E'lonlar ---------- */
$("#gSport").insertAdjacentHTML("beforeend", sportsAll().map(s => `<option value="${s.id}">${s.emoji} ${esc(sportName(s))}</option>`).join(""));
async function games() {
  const st = $("#gStatus").value;
  const { items } = await api.games.list({ scope: "all", status: st || undefined, q: $("#gQ").value.trim(), sportId: $("#gSport").value, sort: "new" });
  $("#gCount").textContent = t("{n} ta", { n: items.length });
  const pageItems = paginate(items, gPage, PER_PAGE, $("#gPager"), (p) => { gPage = p; games(); });
  $("#gBody").innerHTML = pageItems.map(g => `<tr>
    <td><div class="d-flex gap-2 align-items-center">${sportIcon(g.sport, "sm")}<div class="min-w-0"><a href="game.html?id=${g.id}" class="fw-semibold text-body text-decoration-none">${esc(g.title)}</a><div class="small text-body-secondary text-truncate" style="max-width:260px">${esc(g.address)}</div></div></div></td>
    <td class="small"><a href="profile.html?id=${g.organizer?.id}" class="text-body">${esc(g.organizer?.name || "—")}</a></td>
    <td class="small text-nowrap">${fmtShort(g.startsAt)} ${fmtTime(g.startsAt)}</td>
    <td class="small">${esc(g.district?.name)}</td><td class="small">${g.joined}/${g.needed}</td><td>${statusChip(g.status)}</td>
    <td class="text-end"><button class="btn btn-sm btn-outline-danger" data-delgame="${g.id}" title="${t("O'chirish")}"><i class="bi bi-trash"></i></button></td></tr>`).join("") || `<tr><td colspan="7">${emptyState("🗂️", "Topilmadi")}</td></tr>`;
  $$("[data-delgame]").forEach(b => b.addEventListener("click", async () => {
    if (await confirmDialog(t("E'lon o'chirilsinmi? Tashkilotchi va ishtirokchilarga xabar boradi."), { danger: true, okText: "O'chirish" })) {
      try { await api.games.remove(b.dataset.delgame); toast(t("E'lon o'chirildi"), "secondary"); games(); } catch (e) { handleError(e); }
    }
  }));
}
["#gStatus", "#gSport"].forEach(s => $(s).addEventListener("change", () => { gPage = 1; games(); }));
$("#gQ").addEventListener("input", debounce(() => { gPage = 1; games(); }, 300));

/* ---------- Shikoyatlar ---------- */
async function reports() {
  const list = await api.reports.list(rStatus || undefined);
  $("#repList").innerHTML = list.length ? list.map(r => {
    const tgt = r.targetType === "user"
      ? (r.target ? `<a href="profile.html?id=${r.target.id}" class="fw-semibold">${avatar(r.target, "xs")} ${esc(r.target.name)}</a>${r.target.blocked ? ` <span class="chip chip-danger">${t("Bloklangan")}</span>` : ""}` : `<i>${t("o'chirilgan")}</i>`)
      : (r.target ? `<a href="game.html?id=${r.target.id}" class="fw-semibold"><i class="bi bi-calendar-event"></i> ${esc(r.target.title)}</a>` : `<i>${t("o'chirilgan e'lon")}</i>`);
    return `<div class="p-3 border-bottom">
      <div class="d-flex flex-wrap justify-content-between gap-2 mb-2"><div class="small"><span class="chip ${r.targetType === "user" ? "chip-info" : "chip-accent"}">${t(r.targetType === "user" ? "Foydalanuvchi" : "E'lon")}</span> ${tgt}</div>${statusChip(r.status)}</div>
      <div class="p-2 rounded-2 mb-2" style="background:var(--st-muted-bg)"><i class="bi bi-quote"></i> ${esc(r.reason)}</div>
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2"><span class="small text-body-secondary">${t("Yuboruvchi")}: ${esc(r.from?.name || "—")} · ${relTime(r.createdAt)}</span>
      ${r.status === "open" ? `<div class="d-flex gap-1 flex-wrap">
        ${r.targetType === "user" && r.target && !r.target.blocked ? `<button class="btn btn-sm btn-warning" data-rep-block="${r.id}" data-uid="${r.target.id}"><i class="bi bi-lock"></i> ${t("Bloklash")}</button>` : ""}
        ${r.targetType === "game" && r.target ? `<button class="btn btn-sm btn-danger" data-rep-delgame="${r.id}" data-gid="${r.target.id}"><i class="bi bi-trash"></i> ${t("E'lonni o'chirish")}</button>` : ""}
        <button class="btn btn-sm btn-primary" data-rep-ok="${r.id}"><i class="bi bi-check2"></i> ${t("Hal qilindi")}</button>
        <button class="btn btn-sm btn-light" data-rep-dismiss="${r.id}">${t("Asossiz")}</button></div>` : ""}</div>
    </div>`;
  }).join("") : emptyState("✅", "Shikoyatlar yo'q");
  const act = async (fn, id, msg) => { try { await fn(); await api.reports.resolve(id); toast(t(msg)); reports(); counters(); } catch (e) { handleError(e); } };
  $$("[data-rep-ok]").forEach(b => b.addEventListener("click", () => act(async () => {}, b.dataset.repOk, "Shikoyat hal qilindi")));
  $$("[data-rep-dismiss]").forEach(b => b.addEventListener("click", async () => { await api.reports.resolve(b.dataset.repDismiss, "dismissed"); reports(); counters(); }));
  $$("[data-rep-block]").forEach(b => b.addEventListener("click", () => act(() => api.users.setBlocked(b.dataset.uid, true), b.dataset.repBlock, "Foydalanuvchi bloklandi")));
  $$("[data-rep-delgame]").forEach(b => b.addEventListener("click", () => act(() => api.games.remove(b.dataset.gid), b.dataset.repDelgame, "E'lon o'chirildi")));
}
$$("#rFilter [data-r]").forEach(b => b.addEventListener("click", () => { rStatus = b.dataset.r; $$("#rFilter .nav-link").forEach(x => x.classList.toggle("active", x === b)); reports(); }));

/* ---------- Sport turlari ---------- */
async function sports() {
  const { perSport } = await api.stats.admin();
  $("#sportList").innerHTML = `<div class="p-3 border-bottom fw-bold">${t("Sport turlari")} (${perSport.length})</div>` + sportsAll().map(s => `<div class="list-row">
    ${sportIcon(s, "sm")}<div class="flex-grow-1"><div class="fw-semibold">${esc(s.name.uz)} <span class="small text-body-secondary">/ ${esc(s.name.ru)} / ${esc(s.name.en)}</span></div>
    <div class="small text-body-secondary">${(s.positions || []).map(esc).join(", ") || t("Pozitsiyasiz")} · ${perSport.find(p => p.label === s.name.uz)?.value || 0} ${t("e'lon")}</div></div>
    <input type="color" class="form-control form-control-color" value="${s.color}" data-color="${s.id}" title="${t("Rang")}">
    <button class="btn btn-sm btn-light text-danger" data-delsport="${s.id}" title="${t("O'chirish")}"><i class="bi bi-trash"></i></button></div>`).join("");
  $$("[data-color]").forEach(i => i.addEventListener("change", async () => { await api.sports.update(+i.dataset.color, { color: i.value }); toast(t("Rang saqlandi"), "secondary"); }));
  $$("[data-delsport]").forEach(b => b.addEventListener("click", async () => {
    if (await confirmDialog(t("Sport turi o'chirilsinmi?"), { danger: true })) { try { await api.sports.remove(+b.dataset.delsport); toast(t("O'chirildi"), "secondary"); sports(); } catch (e) { handleError(e); } }
  }));
}
$("#sportForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api.sports.create({ uz: $("#sUz").value.trim(), ru: $("#sRu").value.trim(), en: $("#sEn").value.trim(), emoji: $("#sEmoji").value.trim(), color: $("#sColor").value, positions: $("#sPos").value.split(",").map(x => x.trim()).filter(Boolean) });
    toast(t("Sport turi qo'shildi")); e.target.reset(); $("#sEmoji").value = "🏅"; sports();
  } catch (err) { handleError(err); }
});

/* ---------- Tizim ---------- */
$("#resetDemo").addEventListener("click", async () => {
  if (await confirmDialog(t("Barcha o'zgarishlar o'chib, demo ma'lumotlar qayta yaratiladi. Davom etasizmi?"), { danger: true })) { await api.demo.reset(); api.auth.logout(); flash(t("Demo ma'lumotlar tiklandi")); location.href = "login.html"; }
});
$$("[data-export]").forEach(b => b.addEventListener("click", async () => {
  const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  let rows;
  if (b.dataset.export === "users") {
    const list = await api.users.list({ includeAdmins: true, includeBlocked: true, sort: "name" });
    rows = [["ID", "Ism", "Email", "Telefon", "Rol", "Tuman", "Reyting", "Ishonchlilik", "Bloklangan"], ...list.map(u => [u.id, u.name, u.email, u.phone, roleName(u.role), u.district?.name, u.stats.rating, u.stats.reliability, u.blocked ? "ha" : "yo'q"])];
  } else {
    const { items } = await api.games.list({ scope: "all", sort: "new" });
    rows = [["ID", "Sarlavha", "Sport", "Sana", "Tuman", "Manzil", "O'yinchilar", "Kerak", "Narx", "Holat", "Tashkilotchi"], ...items.map(g => [g.id, g.title, g.sport.name.uz, fmtShort(g.startsAt) + " " + fmtTime(g.startsAt), g.district?.name, g.address, g.joined, g.needed, g.price, g.status, g.organizer?.name])];
  }
  const blob = new Blob(["﻿" + rows.map(r => r.map(csvCell).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `sporttop-${b.dataset.export}.csv` });
  a.click(); URL.revokeObjectURL(a.href);
}));

const loaders = { overview, users, games, reports, sports };
dashTabs((name) => loaders[name]?.().catch(handleError));
counters();
window.addEventListener("themechange", () => { chartTheme(); if (!$('[data-pane="overview"]').classList.contains("d-none")) overview(); });
