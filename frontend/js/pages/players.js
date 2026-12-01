/* O'yinchilar katalogi (faqat tashkilotchi uchun) */
const user = guard("organizer");
initPage("players");
const sports = api.sports.list();
const gameParam = qs("game");
let page = 1;

$("#sport").insertAdjacentHTML("beforeend", sports.map(s => `<option value="${s.id}">${s.emoji} ${esc(sportName(s))}</option>`).join(""));
$("#level").insertAdjacentHTML("beforeend", ["beginner", "intermediate", "pro"].map(l => `<option value="${l}">${esc(levelName(l))}</option>`).join(""));
$("#district").insertAdjacentHTML("beforeend", districtOptions());
$("#day").insertAdjacentHTML("beforeend", DAYS.map((d, i) => `<option value="${d}">${DAY_NAMES[LANG][i]} ${t("kuni bo'sh")}</option>`).join(""));

// O'yin sahifasidan kelgan bo'lsa — shu o'yinga mos filtr
(async () => {
  if (!gameParam) return;
  try {
    const g = await api.games.get(gameParam);
    if (g.organizerId !== user.id) return;
    $("#sport").value = g.sportId;
    $("#day").value = DAYS[(new Date(g.startsAt).getDay() + 6) % 7];
    $("#gameBanner").innerHTML = `${sportIcon(g.sport, "sm")}<div class="flex-grow-1 small">${t("Tanlangan o'yin")}: <b>${esc(g.title)}</b> · ${fmtDateTime(g.startsAt)} · ${g.spotsLeft} ${t("ta joy")}</div><a href="game.html?id=${g.id}" class="btn btn-sm btn-light">${t("O'yinga qaytish")}</a>`;
    $("#gameBanner").classList.remove("d-none");
  } catch { }
  load();
})();

async function load() {
  $("#grid").innerHTML = skeletonCards(6, "col-md-6 col-xl-4");
  const list = await api.users.list({ role: "player", q: $("#q").value.trim(), sportId: $("#sport").value, level: $("#level").value, districtId: $("#district").value, day: $("#day").value, sort: $("#sort").value });
  $("#count").textContent = t("{n} ta o'yinchi topildi", { n: list.length });
  const pageItems = paginate(list, page, 12, $("#pager"), (p) => { page = p; load(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  $("#grid").innerHTML = list.length ? pageItems.map(p => {
    const freeDays = DAYS.map((d, i) => (p.availability?.[d] || []).length ? DAY_NAMES[LANG][i] : null).filter(Boolean);
    return `<div class="col-md-6 col-xl-4"><div class="st-card st-card-hover p-3 h-100 d-flex flex-column fade-in">
      <div class="d-flex gap-3 align-items-center mb-2">
        ${avatar(p, "lg", true)}
        <div class="min-w-0 flex-grow-1"><a href="profile.html?id=${p.id}" class="fw-bold text-body text-decoration-none d-block text-truncate">${esc(p.name)} ${p.stats.badges.find(b => b.key === "reliable" && b.earned) ? `<i class="bi bi-patch-check-fill text-primary"></i>` : ""}</a>
          <div class="small text-body-secondary"><i class="bi bi-geo-alt"></i> ${esc(p.district?.name || "")}</div>
          <div>${stars(p.stats.rating)} <span class="small text-body-secondary">(${p.stats.reviews})</span></div></div>
      </div>
      <div class="d-flex flex-wrap gap-1 mb-2">${p.sports.map(id => sports.find(s => s.id === id)).filter(Boolean).map(s => `<span class="chip" style="${sportChipStyle(s)}" title="${esc(sportName(s))}">${s.emoji}</span>`).join("")} ${levelChip(p.level)} ${p.position ? `<span class="chip chip-accent">${esc(p.position)}</span>` : ""}</div>
      <div class="row g-0 text-center small rounded-3 py-2 mb-2" style="background:var(--st-muted-bg)">
        <div class="col"><b>${p.stats.played}</b><div class="text-body-secondary">${t("o'yin")}</div></div>
        <div class="col"><b class="${p.stats.reliability >= 90 ? "text-primary" : "text-warning"}">${p.stats.reliability}%</b><div class="text-body-secondary">${t("ishonch")}</div></div>
        <div class="col"><b>${p.stats.badges.filter(b => b.earned).length}</b><div class="text-body-secondary">${t("yutuq")}</div></div>
      </div>
      <div class="small text-body-secondary mb-3"><i class="bi bi-calendar-week"></i> ${freeDays.length ? freeDays.join(", ") : t("Jadval kiritilmagan")}</div>
      <div class="d-flex gap-2 mt-auto"><a href="profile.html?id=${p.id}" class="btn btn-light flex-fill">${t("Profil")}</a><a href="${dmLink(p.id, gameParam)}" class="btn btn-outline-primary" title="${t("Xabar yozish")}"><i class="bi bi-chat-dots"></i></a><button class="btn btn-primary flex-fill" data-invite="${p.id}"><i class="bi bi-envelope-plus"></i> ${t("Taklif")}</button></div>
    </div></div>`;
  }).join("") : `<div class="col-12">${emptyState("🔍", "Mos o'yinchi topilmadi", "Filtrlarni yumshatib ko'ring.")}</div>`;
  $$("[data-invite]").forEach(b => b.addEventListener("click", () => inviteDialog(list.find(p => p.id === +b.dataset.invite), gameParam)));
}
["#sport", "#level", "#district", "#day", "#sort"].forEach(s => $(s).addEventListener("change", () => { page = 1; load(); }));
$("#q").addEventListener("input", debounce(() => { page = 1; load(); }, 300));
if (!gameParam) load();
