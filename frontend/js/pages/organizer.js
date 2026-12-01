/* Tashkilotchi kabineti */
const user = guard("organizer");
initPage("dash");
chartTheme();
$("#greet").textContent = `${t("Salom")}, ${user.name.split(" ")[0]} 👋`;
$("#myProfile").href = `profile.html?id=${user.id}`;
let chart = null, gScope = "upcoming", rStatus = "pending";

/* ---------- Umumiy ko'rinish ---------- */
async function overview() {
  const s = await api.stats.organizer();
  $("#kpis").innerHTML = [
    kpi("bi-calendar-check", "ic-green", s.active, "Faol e'lonlar", `${s.total} ${t("jami")}`),
    kpi("bi-people-fill", "ic-blue", s.participants, "Jami ishtirokchilar"),
    kpi("bi-inbox-fill", "ic-orange", s.pending, "Kutilayotgan so'rovlar"),
    kpi("bi-star-fill", "ic-yellow", s.rating.avg || "—", "O'rtacha baho", `${s.rating.count} ${t("sharh")}`),
    kpi("bi-pie-chart-fill", "ic-purple", s.fillRate + "%", "To'lish darajasi"),
    kpi("bi-eye-fill", "ic-red", s.views, "Ko'rishlar"),
  ].map(k => `<div class="col-6 col-md-4">${k}</div>`).join("");
  const reqBadge = $("#cReq"); reqBadge.textContent = s.pending || ""; reqBadge.classList.toggle("d-none", !s.pending);
  $("#cGames").textContent = s.active;

  chart?.destroy();
  chart = new Chart($("#chartMonthly"), {
    data: {
      labels: s.monthly.map(m => m.label),
      datasets: [
        { type: "bar", label: t("O'yinlar"), data: s.monthly.map(m => m.games), backgroundColor: "#0f9d58", borderRadius: 6, yAxisID: "y" },
        { type: "line", label: t("O'yinchilar"), data: s.monthly.map(m => m.players), borderColor: "#ff7a1a", backgroundColor: "#ff7a1a", tension: .35, yAxisID: "y1" },
      ],
    },
    options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false } } } },
  });

  const reqs = (await api.requests.forOrganizer("pending")).slice(0, 3);
  $("#recentReq").innerHTML = reqs.length ? reqs.map(r => reqRow(r, true)).join("") : `<div class="p-4 text-center small-muted"><i class="bi bi-inbox fs-3"></i><div>${t("Yangi so'rov yo'q")}</div></div>`;
  bindReq($("#recentReq"));

  const { items } = await api.games.list({ organizerId: user.id, scope: "upcoming", limit: 4 });
  $("#nextGames").innerHTML = items.length ? items.map(g => `<div class="col-md-6">${gameCard(g, { footer: manageBtns(g) })}</div>`).join("")
    : `<div class="col-12">${emptyState("📣", "Faol e'lonlaringiz yo'q", "Birinchi e'loningizni joylang — mos o'yinchilarga avtomatik xabar boradi.", `<a href="game-form.html" class="btn btn-accent">${t("E'lon berish")}</a>`)}</div>`;
  bindManage($("#nextGames"));
}

/* ---------- E'lonlar ---------- */
function manageBtns(g) {
  return `<div class="d-flex gap-1 gc-actions">
    ${!["finished", "cancelled"].includes(g.status) ? `<a href="game-form.html?id=${g.id}" class="btn btn-sm btn-light" title="${t("Tahrirlash")}"><i class="bi bi-pencil"></i></a>` : `<a href="game-form.html?copy=${g.id}" class="btn btn-sm btn-light" title="${t("Qayta e'lon qilish")}"><i class="bi bi-copy"></i></a>`}
    <button class="btn btn-sm btn-light" data-share="${g.id}" data-title="${esc(g.title)}" title="${t("Ulashish")}"><i class="bi bi-share"></i></button>
    <button class="btn btn-sm btn-light text-danger" data-del="${g.id}" title="${t("O'chirish")}"><i class="bi bi-trash"></i></button></div>`;
}
function bindManage(root) {
  $$("[data-del]", root).forEach(b => b.addEventListener("click", async (e) => {
    e.preventDefault();
    if (await confirmDialog(t("E'lon butunlay o'chiriladi. Davom etasizmi?"), { danger: true, okText: "O'chirish" })) {
      try { await api.games.remove(b.dataset.del); toast(t("E'lon o'chirildi"), "secondary"); refresh(); } catch (err) { handleError(err); }
    }
  }));
  $$("[data-share]", root).forEach(b => b.addEventListener("click", (e) => { e.preventDefault(); shareDialog(new URL(`game.html?id=${b.dataset.share}`, location.href).href, b.dataset.title); }));
}
async function games() {
  const q = $("#gSearch").value.trim();
  const f = gScope === "cancelled" ? { organizerId: user.id, scope: "all", status: "cancelled", q } : { organizerId: user.id, scope: gScope, q };
  const { items } = await api.games.list(f);
  $("#myGames").innerHTML = items.length ? items.map(g => `<div class="col-md-6 col-xxl-4">${gameCard(g, { footer: manageBtns(g) })}</div>`).join("")
    : `<div class="col-12">${emptyState("🗂️", "Bu bo'limda e'lon yo'q")}</div>`;
  bindManage($("#myGames"));
}
$$("#gScope [data-s]").forEach(b => b.addEventListener("click", () => { gScope = b.dataset.s; $$("#gScope .nav-link").forEach(x => x.classList.toggle("active", x === b)); games(); }));
$("#gSearch").addEventListener("input", debounce(games, 300));

/* ---------- So'rovlar ---------- */
function reqRow(r, compact = false) {
  const p = r.player;
  return `<div class="list-row align-items-start ${compact ? "" : "flex-wrap"}">
    ${avatar(p, "", true)}
    <div class="flex-grow-1 min-w-0" style="${compact ? "" : "min-width:180px"}">
      <div class="d-flex gap-2 align-items-center flex-wrap"><a href="profile.html?id=${p.id}" class="fw-semibold text-body text-decoration-none">${esc(p.name)}</a>${compact ? "" : statusChip(r.status)}</div>
      <div class="small text-body-secondary">${stars(p.stats.rating)} · <i class="bi bi-shield-check"></i> ${p.stats.reliability}% · ${p.stats.played} ${t("o'yin")}${p.position ? " · " + esc(p.position) : ""}</div>
      <div class="small mt-1"><a href="game.html?id=${r.game.id}" class="text-decoration-none">${r.game.sport.emoji} ${esc(r.game.title)}</a> <span class="text-body-tertiary">· ${relTime(r.createdAt)}</span></div>
      ${r.message ? `<div class="small mt-1 p-2 rounded-2" style="background:var(--st-muted-bg)">"${esc(r.message)}"</div>` : ""}
    </div>
    ${r.status === "pending" ? `<div class="d-flex gap-1 ${compact ? "flex-column" : "ms-auto"}">${compact ? "" : `<a class="btn btn-sm btn-light" href="${dmLink(p.id, r.game.id)}" title="${t("Xabar yozish")}"><i class="bi bi-chat-dots"></i></a>`}<button class="btn btn-sm btn-primary" data-accept="${r.id}" title="${t("Qabul qilish")}"><i class="bi bi-check-lg"></i>${compact ? "" : " " + t("Qabul")}</button><button class="btn btn-sm btn-outline-danger" data-reject="${r.id}" title="${t("Rad etish")}"><i class="bi bi-x-lg"></i>${compact ? "" : " " + t("Rad")}</button></div>` : ""}
  </div>`;
}
function bindReq(root) {
  $$("[data-accept],[data-reject]", root).forEach(b => b.addEventListener("click", async () => {
    try {
      await api.requests.respond(b.dataset.accept || b.dataset.reject, !!b.dataset.accept);
      toast(b.dataset.accept ? t("O'yinchi qabul qilindi. Unga bildirishnoma yuborildi.") : t("So'rov rad etildi"), b.dataset.accept ? "success" : "secondary");
      refresh();
    } catch (e) { handleError(e); }
  }));
}
async function requests() {
  const all = await api.requests.forOrganizer();
  const gs = [...new Map(all.map(r => [r.game.id, r.game])).values()];
  const cur = $("#rGame").value;
  $("#rGame").innerHTML = `<option value="">${t("Barcha o'yinlar")}</option>` + gs.map(g => `<option value="${g.id}">${esc(g.title)} (${fmtShort(g.startsAt)})</option>`).join("");
  $("#rGame").value = cur;
  const list = all.filter(r => (!rStatus || r.status === rStatus) && (!cur || r.game.id === +cur));
  $("#reqList").innerHTML = list.length ? list.map(r => reqRow(r)).join("") : emptyState("📭", "So'rovlar yo'q");
  bindReq($("#reqList"));
}
$$("#rFilter [data-r]").forEach(b => b.addEventListener("click", () => { rStatus = b.dataset.r; $$("#rFilter .nav-link").forEach(x => x.classList.toggle("active", x === b)); requests(); }));
$("#rGame").addEventListener("change", requests);

/* ---------- Takliflar ---------- */
async function invites() {
  const list = await api.invitations.forOrganizer();
  $("#invList").innerHTML = list.length ? list.map(i => `<div class="list-row flex-wrap">
    ${avatar(i.player, "", true)}
    <div class="flex-grow-1 min-w-0"><a href="profile.html?id=${i.player.id}" class="fw-semibold text-body text-decoration-none">${esc(i.player.name)}</a>
      <div class="small"><a href="game.html?id=${i.game.id}" class="text-decoration-none">${i.game.sport.emoji} ${esc(i.game.title)}</a> <span class="text-body-tertiary">· ${relTime(i.createdAt)}</span></div></div>
    ${statusChip(i.status)}
    <a class="btn btn-sm btn-light" href="${dmLink(i.player.id, i.game.id)}" title="${t("Xabar yozish")}"><i class="bi bi-chat-dots"></i></a>
    ${i.status === "pending" ? `<button class="btn btn-sm btn-light text-danger" data-cancel-inv="${i.id}" title="${t("Bekor qilish")}"><i class="bi bi-x-lg"></i></button>` : ""}
  </div>`).join("") : emptyState("✉️", "Hali taklif yubormagansiz", "O'yinchilar katalogidan mos o'yinchini toping va taklif yuboring.", `<a href="players.html" class="btn btn-primary">${t("O'yinchi qidirish")}</a>`);
  $$("[data-cancel-inv]").forEach(b => b.addEventListener("click", async () => { await api.invitations.cancel(b.dataset.cancelInv); toast(t("Taklif bekor qilindi"), "secondary"); invites(); }));
}

/* ---------- Ishga tushirish ---------- */
const loaders = { overview, games, requests, invites };
let current = "overview";
function refresh() { overview().catch(handleError); if (current !== "overview") loaders[current]?.().catch(handleError); }
dashTabs((name) => { current = name; loaders[name]?.().catch(handleError); });
if (current !== "overview") overview().catch(handleError);
window.addEventListener("themechange", () => { chartTheme(); overview(); });
api.demo.onNotification(refresh);
