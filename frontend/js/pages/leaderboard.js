/* Reyting jadvali (leaderboard) */
initPage("leaderboard");
let type = "rating";
$("#sport").insertAdjacentHTML("beforeend", api.sports.list().map(s => `<option value="${s.id}">${s.emoji} ${esc(sportName(s))}</option>`).join(""));

function metric(u) {
  return {
    rating: `${stars(u.stats.rating)} <span class="small text-body-secondary">(${u.stats.reviews})</span>`,
    games: `<b class="fs-5">${u.stats.played}</b> <span class="small text-body-secondary">${t("o'yin")}</span>`,
    reliability: `<b class="fs-5 ${u.stats.reliability >= 90 ? "text-primary" : "text-warning"}">${u.stats.reliability}%</b> <span class="small text-body-secondary">(${u.stats.attended})</span>`,
    organizers: `<b class="fs-5">${u.stats.organized}</b> <span class="small text-body-secondary">${t("e'lon")}</span>`,
  }[type];
}
async function load() {
  $("#list").innerHTML = `<div class="p-4"><div class="skeleton" style="height:240px"></div></div>`;
  const list = await api.stats.leaderboard(type, $("#sport").value);
  if (!list.length) { $("#podium").innerHTML = ""; $("#list").innerHTML = emptyState("🏅", "Bu bo'limda hali hech kim yo'q"); return; }
  const medals = ["🥇", "🥈", "🥉"], order = [1, 0, 2];
  $("#podium").innerHTML = order.filter(i => list[i]).map(i => { const u = list[i]; return `
    <div class="col-md-4 ${i === 0 ? "order-md-2" : i === 1 ? "order-md-1" : "order-md-3"}">
      <a href="profile.html?id=${u.id}" class="st-card st-card-hover p-4 text-center d-block text-decoration-none text-body h-100 fade-in" style="${i === 0 ? "border-color:#f5a524;box-shadow:0 8px 24px rgba(245,165,36,.25)" : "margin-top:1.5rem"}">
        <div class="fs-1">${medals[i]}</div>${avatar(u, "lg")}
        <div class="fw-bold mt-2 text-truncate">${esc(u.name)}</div><div class="small text-body-secondary mb-2">${esc(u.district?.name || "")}</div>
        <div>${metric(u)}</div></a></div>`; }).join("");
  $("#list").innerHTML = list.slice(3).map((u, i) => `
    <a href="profile.html?id=${u.id}" class="list-row text-decoration-none text-body">
      <span class="fw-800 text-body-tertiary text-center" style="width:28px">${i + 4}</span>${avatar(u)}
      <div class="flex-grow-1 min-w-0"><div class="fw-semibold text-truncate">${esc(u.name)}</div>
        <div class="small text-body-secondary text-truncate">${esc(u.district?.name || "")} · ${u.stats.badges.filter(b => b.earned).map(b => b.emoji).join(" ")}</div></div>
      <div class="text-end">${metric(u)}</div></a>`).join("") || `<div class="p-3 text-center small-muted">${t("Faqat top-3 mavjud")}</div>`;
}
$$("#tabs [data-type]").forEach(b => b.addEventListener("click", () => { type = b.dataset.type; $$("#tabs .nav-link").forEach(x => x.classList.toggle("active", x === b)); load().catch(handleError); }));
$("#sport").addEventListener("change", () => load().catch(handleError));
load().catch(handleError);
