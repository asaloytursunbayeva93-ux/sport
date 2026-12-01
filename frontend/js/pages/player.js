/* O'yinchi kabineti */
const user = guard("player");
initPage("dash");
chartTheme();
$("#greet").textContent = `${t("Salom")}, ${user.name.split(" ")[0]} 👋`;
$("#myProfile").href = `profile.html?id=${user.id}`;
let gScope = "upcoming", charts = [];

async function counters() {
  const s = await api.stats.player();
  $("#cReq").textContent = s.pendingRequests || ""; $("#cReq").classList.toggle("d-none", !s.pendingRequests);
  $("#cInv").textContent = s.pendingInvites || ""; $("#cInv").classList.toggle("d-none", !s.pendingInvites);
  return s;
}

/* ---------- Siz uchun ---------- */
async function overview() {
  const s = await counters();
  $("#kpis").innerHTML = [
    kpi("bi-trophy-fill", "ic-green", s.played, "O'ynagan o'yinlar"),
    kpi("bi-calendar-event-fill", "ic-blue", s.upcoming, "Kelgusi o'yinlar"),
    kpi("bi-star-fill", "ic-yellow", s.rating || "—", "Reyting", `${s.reviews} ${t("sharh")}`),
    kpi("bi-shield-fill-check", s.reliability >= 90 ? "ic-green" : "ic-orange", s.reliability + "%", "Ishonchlilik"),
  ].map(k => `<div class="col-6 col-xl-3">${k}</div>`).join("");

  const { items: next } = await api.games.list({ participantId: user.id, scope: "upcoming", sort: "soon", limit: 1 });
  const g = next[0];
  $("#nextGame").innerHTML = g ? `<div class="st-card p-3 p-md-4 d-flex flex-wrap gap-3 align-items-center" style="border-left:5px solid ${g.sport.color}">
      ${sportIcon(g.sport, "lg")}
      <div class="flex-grow-1"><div class="small text-body-secondary">${t("Keyingi o'yiningiz")}</div><div class="fw-bold fs-5">${esc(g.title)}</div>
        <div class="small"><i class="bi bi-calendar-event"></i> ${fmtDateTime(g.startsAt)} · <i class="bi bi-geo-alt"></i> ${esc(g.address)}</div></div>
      <div class="text-center px-3"><div class="small text-body-secondary">${t("Qoldi")}</div><div class="fw-800 fs-5 text-primary">${countdown(g.startsAt)}</div></div>
      <div class="d-flex gap-2"><a href="game.html?id=${g.id}" class="btn btn-primary"><i class="bi bi-chat-dots"></i> ${t("Chat va tafsilot")}</a><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}" class="btn btn-light" title="${t("Yo'nalish olish")}"><i class="bi bi-sign-turn-right"></i></a></div>
    </div>` : `<div class="st-card p-4 text-center"><div class="fs-1">🗓️</div><b>${t("Rejalashtirilgan o'yinlaringiz yo'q")}</b><p class="small-muted mb-2">${t("Quyidagi tavsiyalardan birini tanlang!")}</p></div>`;

  const pend = await api.reviews.pending();
  const byGame = [...new Map(pend.map(x => [x.game.id, x.game])).values()];
  $("#pendingReviews").innerHTML = byGame.length ? `<div class="alert alert-warning d-flex gap-2 align-items-center mb-4"><i class="bi bi-star-half fs-4"></i><div class="flex-grow-1 small">${t("{n} ta o'tgan o'yindagi sheriklaringizni baholang", { n: byGame.length })}: ${byGame.slice(0, 3).map(g => `<a href="game.html?id=${g.id}">${esc(g.title)}</a>`).join(", ")}</div></div>` : "";

  $("#rec").innerHTML = skeletonCards(4, "col-md-6");
  const rec = await api.games.recommended(6);
  $("#rec").innerHTML = rec.length ? rec.map(g => `<div class="col-md-6 col-xxl-4">${gameCard(g, { why: g.why, score: g.score })}</div>`).join("")
    : `<div class="col-12">${emptyState("🔎", "Hozircha mos o'yin topilmadi", "Profilingizga ko'proq sport turi qo'shing yoki bo'sh vaqtlaringizni belgilang.", `<a href="settings.html#schedule" class="btn btn-primary">${t("Jadvalni to'ldirish")}</a>`)}</div>`;
}

/* ---------- O'yinlarim ---------- */
async function games() {
  const { items } = await api.games.list({ participantId: user.id, scope: gScope });
  $("#myGames").innerHTML = items.length ? items.map(g => `<div class="col-md-6 col-xxl-4">${gameCard(g, gScope === "past" ? { footer: `<a href="game.html?id=${g.id}" class="btn btn-sm btn-warning gc-actions"><i class="bi bi-star"></i> ${t("Baholash")}</a>` } : {})}</div>`).join("")
    : `<div class="col-12">${emptyState(gScope === "past" ? "🗂️" : "📅", gScope === "past" ? "Hali o'tgan o'yinlar yo'q" : "Kelgusi o'yinlar yo'q", "", `<a href="games.html" class="btn btn-primary">${t("O'yin topish")}</a>`)}</div>`;
}
$$("#gScope [data-s]").forEach(b => b.addEventListener("click", () => { gScope = b.dataset.s; $$("#gScope .nav-link").forEach(x => x.classList.toggle("active", x === b)); games(); }));

/* ---------- So'rovlarim ---------- */
async function requests() {
  const list = await api.requests.forPlayer();
  $("#reqList").innerHTML = list.length ? list.map(r => `<div class="list-row flex-wrap">
    ${sportIcon(r.game.sport, "sm")}
    <div class="flex-grow-1 min-w-0"><a href="game.html?id=${r.game.id}" class="fw-semibold text-body text-decoration-none">${esc(r.game.title)}</a>
      <div class="small text-body-secondary">${fmtDateTime(r.game.startsAt)} · ${esc(r.game.organizer.name)} · ${t("yuborildi")} ${relTime(r.createdAt)}</div>
      ${r.message ? `<div class="small text-body-tertiary">"${esc(r.message)}"</div>` : ""}</div>
    ${statusChip(r.status)}
    <a class="btn btn-sm btn-light" href="${dmLink(r.game.organizerId, r.game.id)}" title="${t("Tashkilotchiga yozish")}"><i class="bi bi-chat-dots"></i></a>
    ${r.status === "pending" ? `<button class="btn btn-sm btn-light text-danger" data-cancel="${r.id}" title="${t("Bekor qilish")}"><i class="bi bi-x-lg"></i></button>` : ""}
  </div>`).join("") : emptyState("📨", "Hali so'rov yubormagansiz", "O'yinlar ro'yxatidan o'zingizga mosini tanlang.", `<a href="games.html" class="btn btn-primary">${t("O'yinlar")}</a>`);
  $$("[data-cancel]").forEach(b => b.addEventListener("click", async () => { if (await confirmDialog(t("So'rovni bekor qilasizmi?"))) { await api.requests.cancel(b.dataset.cancel); toast(t("So'rov bekor qilindi"), "secondary"); requests(); counters(); } }));
}

/* ---------- Takliflar ---------- */
async function invites() {
  const list = await api.invitations.forPlayer();
  $("#invList").innerHTML = list.length ? list.map(i => `<div class="col-md-6"><div class="st-card p-3 h-100 ${i.status === "pending" ? "border-warning" : ""}">
    <div class="d-flex gap-2 align-items-center mb-2">${avatar(i.organizer, "sm", true)}<div class="small flex-grow-1"><b>${esc(i.organizer.name)}</b> ${t("sizni taklif qildi")}<div class="text-body-tertiary">${relTime(i.createdAt)}</div></div>${statusChip(i.status)}</div>
    <a href="game.html?id=${i.game.id}" class="d-flex gap-2 align-items-center p-2 rounded-3 text-decoration-none text-body mb-2" style="background:var(--st-muted-bg)">${sportIcon(i.game.sport, "sm")}<div class="small"><b>${esc(i.game.title)}</b><br>${fmtDateTime(i.game.startsAt)} · ${esc(i.game.district.name)} · ${fmtPrice(i.game.price)}</div></a>
    ${i.status === "pending" ? `<div class="d-flex gap-2"><a class="btn btn-light" href="${dmLink(i.organizer.id, i.game.id)}" title="${t("Tashkilotchiga yozish")}"><i class="bi bi-chat-dots"></i></a><button class="btn btn-primary flex-fill" data-inv-ok="${i.id}"><i class="bi bi-check-lg"></i> ${t("Qabul qilish")}</button><button class="btn btn-outline-danger flex-fill" data-inv-no="${i.id}">${t("Rad etish")}</button></div>` : ""}
  </div></div>`).join("") : `<div class="col-12">${emptyState("💌", "Hozircha takliflar yo'q", "Profilingizni to'ldiring — tashkilotchilar sizni katalogda topib taklif yuborishadi.")}</div>`;
  $$("[data-inv-ok],[data-inv-no]").forEach(b => b.addEventListener("click", async () => {
    try { await api.invitations.respond(b.dataset.invOk || b.dataset.invNo, !!b.dataset.invOk); toast(b.dataset.invOk ? t("Taklif qabul qilindi! 🎉") : t("Taklif rad etildi"), b.dataset.invOk ? "success" : "secondary"); invites(); counters(); }
    catch (e) { handleError(e); }
  }));
}

/* ---------- Sevimlilar ---------- */
async function favorites() {
  const list = await api.favorites.list();
  $("#favList").innerHTML = list.length ? list.map(g => `<div class="col-md-6 col-xxl-4">${gameCard(g)}</div>`).join("")
    : `<div class="col-12">${emptyState("🤍", "Sevimlilar bo'sh", "O'yin kartasidagi ❤ belgisini bosib saqlab qo'ying.")}</div>`;
}

/* ---------- Statistika ---------- */
async function stats() {
  const s = await api.stats.player();
  charts.forEach(c => c.destroy()); charts = [];
  charts.push(new Chart($("#chMonthly"), { type: "bar", data: { labels: s.monthly.map(m => m.label), datasets: [{ label: t("O'yinlar"), data: s.monthly.map(m => m.value), backgroundColor: "#0f9d58", borderRadius: 8 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
  charts.push(new Chart($("#chSport"), { type: "doughnut", data: { labels: s.perSport.map(x => t(x.label)), datasets: [{ data: s.perSport.map(x => x.value), backgroundColor: s.perSport.map(x => x.color), borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: "65%", plugins: { legend: { position: "bottom" } } } }));
  $("#badges").innerHTML = s.badges.map(b => `<div class="col-4 col-md-3 col-xl-2"><div class="badge-tile ${b.earned ? "" : "locked"}"><div class="emo">${b.emoji}</div><div class="nm">${t(b.name)}</div><div class="ds">${t(b.desc)}</div></div></div>`).join("");
}

const loaders = { overview, games, requests, invites, favorites, stats };
dashTabs((name) => { loaders[name]?.().catch(handleError); counters(); });
window.addEventListener("themechange", () => { chartTheme(); if (!$('[data-pane="stats"]').classList.contains("d-none")) stats(); });
api.demo.onNotification(() => counters());
