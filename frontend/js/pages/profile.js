/* Foydalanuvchi profili: statistika, yutuqlar, sharhlar, o'yinlar */
initPage("");
const me_ = api.auth.current();
const pid = +qs("id") || me_?.id;
if (!pid) location.replace("login.html");

function reliabilityRing(pct) {
  const r = 36, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
  const col = pct >= 90 ? "#0f9d58" : pct >= 70 ? "#f5a524" : "#e5484d";
  return `<div class="reliability"><svg width="84" height="84"><circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--st-muted-bg)" stroke-width="8"/>
    <circle cx="42" cy="42" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg><div class="val">${pct}%</div></div>`;
}
function availGrid(av) {
  return `<div class="avail-grid">${["", ...DAY_NAMES[LANG]].map(d => `<div class="hd">${d}</div>`).join("")}
    ${TIME_SLOTS.map(s => `<div class="slot-lbl">${s[LANG] || s.uz}</div>${DAYS.map(d => `<div class="avail-cell ${(av?.[d] || []).includes(s.key) ? "on" : ""}" style="cursor:default"></div>`).join("")}`).join("")}</div>`;
}

(async function () {
  let u;
  try { u = await api.users.get(pid); } catch (e) { $("#root").innerHTML = emptyState("👤", "Foydalanuvchi topilmadi"); return; }
  if (u.role === "admin" && me_?.id !== u.id) { $("#root").innerHTML = emptyState("🛡️", "Bu profil yopiq"); return; }
  document.title = `${u.name} — SportTop`;
  const own = me_?.id === u.id;
  const s = u.stats;
  const sports = api.sports.list();
  const [reviews, upcoming, past] = await Promise.all([
    api.reviews.forUser(u.id),
    api.games.list(u.role === "organizer" ? { organizerId: u.id, scope: "upcoming" } : { participantId: u.id, scope: "upcoming" }),
    api.games.list(u.role === "organizer" ? { organizerId: u.id, scope: "past", limit: 6 } : { participantId: u.id, scope: "past", limit: 6 }),
  ]);
  const dist = [5, 4, 3, 2, 1].map(n => ({ n, c: reviews.filter(r => r.rating === n).length }));

  $("#root").innerHTML = `
  <div class="st-card mb-4 fade-in">
    <div class="profile-cover"></div>
    <div class="profile-head">
      <div class="d-flex flex-wrap gap-3 align-items-start">
        ${avatar(u, "xl")}
        <div class="flex-grow-1 pt-3" style="min-width:220px">
          <h1 class="fw-800 mb-1" style="font-size:1.7rem">${esc(u.name)} ${s.badges.find(b => b.key === "reliable" && b.earned) ? `<i class="bi bi-patch-check-fill text-primary" title="${t("Ishonchli")}"></i>` : ""}</h1>
          <div class="d-flex flex-wrap gap-2 align-items-center small text-body-secondary">
            ${roleChip(u.role)}
            <span><i class="bi bi-geo-alt"></i> ${esc(u.district?.name || "")}</span>
            <span><i class="bi bi-calendar3"></i> ${t("A'zo")}: ${fmtShort(u.createdAt)}</span>
            ${u.telegram ? `<a href="https://t.me/${esc(u.telegram.replace("@", ""))}" target="_blank" rel="noopener"><i class="bi bi-telegram"></i> ${esc(u.telegram)}</a>` : ""}
          </div>
        </div>
        <div class="d-flex gap-2 pt-3" id="actions">
          ${own ? `<a href="settings.html" class="btn btn-primary"><i class="bi bi-pencil"></i> ${t("Profilni tahrirlash")}</a>` : ""}
          ${me_ && !own ? `<a class="btn btn-outline-primary" href="${dmLink(u.id)}"><i class="bi bi-chat-dots"></i> ${t("Xabar yozish")}</a>` : ""}
          ${me_?.role === "organizer" && u.role === "player" ? `<button class="btn btn-primary" id="inviteBtn"><i class="bi bi-envelope-plus"></i> ${t("O'yinga taklif qilish")}</button>` : ""}
          ${me_ && !own && me_.role !== "admin" ? `<button class="btn btn-light text-danger" id="reportBtn" title="${t("Shikoyat qilish")}"><i class="bi bi-flag"></i></button>` : ""}
          <button class="btn btn-light" id="shareBtn" title="${t("Ulashish")}"><i class="bi bi-share"></i></button>
        </div>
      </div>
      ${u.bio ? `<p class="mt-3 mb-0">${esc(u.bio)}</p>` : ""}
      <div class="d-flex flex-wrap gap-2 mt-3">
        ${u.sports.map(id => sports.find(x => x.id === id)).filter(Boolean).map(sp => `<span class="chip" style="${sportChipStyle(sp)}">${sp.emoji} ${esc(sportName(sp))}</span>`).join("")}
        ${u.level && u.level !== "any" ? levelChip(u.level) : ""}
        ${u.position ? `<span class="chip chip-accent"><i class="bi bi-person-badge"></i>${esc(u.position)}</span>` : ""}
      </div>
    </div>
  </div>

  <div class="row g-4">
    <div class="col-lg-4">
      <div class="st-card p-3 mb-4">
        <div class="row g-0 text-center">
          <div class="col-4 py-2"><div class="fs-4 fw-800">${u.role === "organizer" ? s.organized : s.played}</div><div class="small text-body-secondary">${t(u.role === "organizer" ? "Tashkil qilgan" : "O'ynagan")}</div></div>
          <div class="col-4 py-2 border-start border-end"><div class="fs-4 fw-800 text-warning">${s.rating || "—"}</div><div class="small text-body-secondary">${t("Reyting")}</div></div>
          <div class="col-4 py-2"><div class="fs-4 fw-800">${s.upcoming}</div><div class="small text-body-secondary">${t("Kelgusi")}</div></div>
        </div>
      </div>
      ${u.role === "player" ? `
      <div class="st-card p-3 mb-4 d-flex gap-3 align-items-center">
        ${reliabilityRing(s.reliability)}
        <div><div class="fw-bold">${t("Ishonchlilik")}</div><div class="small text-body-secondary">${t("{a} ta o'yindan {b} tasiga keldi", { a: s.attended, b: s.attended - s.noShows })}</div>
        ${s.noShows ? `<div class="small text-danger"><i class="bi bi-exclamation-triangle"></i> ${t("{n} marta kelmagan", { n: s.noShows })}</div>` : `<div class="small text-primary"><i class="bi bi-check-circle"></i> ${t("Hech qachon o'tkazib yubormagan")}</div>`}</div>
      </div>` : ""}
      <div class="st-card p-3 mb-4">
        <h6 class="fw-bold mb-3">${t("Baholar taqsimoti")}</h6>
        <div class="d-flex align-items-center gap-3 mb-3"><div class="display-6 fw-800">${s.rating || "—"}</div><div>${stars(s.rating, false)}<div class="small text-body-secondary">${s.reviews} ${t("sharh")}</div></div></div>
        ${dist.map(d => `<div class="d-flex align-items-center gap-2 small mb-1"><span style="width:12px">${d.n}</span><i class="bi bi-star-fill text-warning"></i><div class="slots-bar flex-grow-1"><div style="width:${reviews.length ? d.c / reviews.length * 100 : 0}%;background:#f5a524"></div></div><span style="width:18px" class="text-end">${d.c}</span></div>`).join("")}
      </div>
      <div class="st-card p-3 mb-4">
        <h6 class="fw-bold mb-3">${t("Yutuqlar")} <span class="small text-body-secondary fw-normal">(${s.badges.filter(b => b.earned).length}/${s.badges.length})</span></h6>
        <div class="row g-2">${s.badges.map(b => `<div class="col-4"><div class="badge-tile ${b.earned ? "" : "locked"}" title="${t(b.desc)}"><div class="emo">${b.emoji}</div><div class="nm">${t(b.name)}</div></div></div>`).join("")}</div>
      </div>
      ${u.role === "player" ? `<div class="st-card p-3 mb-4"><h6 class="fw-bold mb-3"><i class="bi bi-calendar-week"></i> ${t("Bo'sh vaqtlari")}</h6>${availGrid(u.availability)}</div>` : ""}
    </div>

    <div class="col-lg-8">
      <div class="st-card mb-4">
        <ul class="nav nav-pills p-2 gap-1 border-bottom">
          <li class="nav-item"><button class="nav-link active" data-bs-toggle="pill" data-bs-target="#tUp">${t("Kelgusi o'yinlar")} <span class="badge bg-secondary-subtle text-body">${upcoming.total}</span></button></li>
          <li class="nav-item"><button class="nav-link" data-bs-toggle="pill" data-bs-target="#tPast">${t("O'tgan o'yinlar")}</button></li>
          <li class="nav-item"><button class="nav-link" data-bs-toggle="pill" data-bs-target="#tRev">${t("Sharhlar")} <span class="badge bg-secondary-subtle text-body">${reviews.length}</span></button></li>
        </ul>
        <div class="tab-content p-3">
          <div class="tab-pane fade show active" id="tUp"><div class="row g-3">${upcoming.items.map(g => `<div class="col-md-6">${gameCard(g)}</div>`).join("") || `<div class="col-12">${emptyState("📅", "Kelgusi o'yinlar yo'q")}</div>`}</div></div>
          <div class="tab-pane fade" id="tPast"><div class="row g-3">${past.items.map(g => `<div class="col-md-6">${gameCard(g)}</div>`).join("") || `<div class="col-12">${emptyState("🗂️", "Hali o'tgan o'yinlar yo'q")}</div>`}</div></div>
          <div class="tab-pane fade" id="tRev"><div id="revList"></div><div id="revPager"></div></div>
        </div>
      </div>
    </div>
  </div>`;
  const revRow = (r) => `
            <div class="d-flex gap-3 py-3 border-bottom">
              ${avatar(r.from, "", true)}
              <div class="flex-grow-1"><div class="d-flex justify-content-between flex-wrap gap-1"><a href="profile.html?id=${r.from?.id}" class="fw-semibold text-body text-decoration-none">${esc(r.from?.name || t("O'chirilgan foydalanuvchi"))}</a><span class="small text-body-secondary">${relTime(r.createdAt)}</span></div>
              ${stars(r.rating, false)}${r.game ? ` <span class="small text-body-secondary">· ${esc(r.game.title)}</span>` : ""}
              ${r.comment ? `<p class="mb-0 mt-1">${esc(r.comment)}</p>` : ""}</div>
            </div>`;
  let revPage = 1;
  const drawReviews = () => {
    const items = paginate(reviews, revPage, 8, $("#revPager"), (p) => { revPage = p; drawReviews(); });
    $("#revList").innerHTML = reviews.length ? items.map(revRow).join("") : emptyState("💬", "Hali sharhlar yo'q");
  };
  drawReviews();

  $("#shareBtn").addEventListener("click", () => shareDialog(location.href.split("?")[0] + "?id=" + u.id, `${u.name} — SportTop`));
  $("#reportBtn")?.addEventListener("click", () => reportDialog("user", u.id, u.name));
  $("#inviteBtn")?.addEventListener("click", () => inviteDialog(u));
})().catch(handleError);
