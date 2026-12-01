/* Bosh sahifa */
initPage("home");

(async function () {
  const user = api.auth.current();
  const sports = api.sports.list();

  // Qidiruv selectlari
  $("#heroSport").insertAdjacentHTML("beforeend", sports.map(s => `<option value="${s.id}">${s.emoji} ${esc(sportName(s))}</option>`).join(""));
  $("#heroDistrict").insertAdjacentHTML("beforeend", districtOptions());

  // CTA tugmalari rolga qarab
  $("#heroCta").innerHTML = !user
    ? `<a href="games.html" class="btn btn-light btn-lg"><i class="bi bi-grid"></i> ${t("O'yinlarni ko'rish")}</a>
       <a href="register.html?role=organizer" class="btn btn-accent btn-lg"><i class="bi bi-plus-lg"></i> ${t("E'lon berish")}</a>`
    : user.role === "organizer"
      ? `<a href="game-form.html" class="btn btn-accent btn-lg"><i class="bi bi-plus-lg"></i> ${t("Yangi e'lon")}</a><a href="organizer.html" class="btn btn-light btn-lg">${t("Kabinetim")}</a>`
      : `<a href="games.html?near=1" class="btn btn-light btn-lg"><i class="bi bi-geo-alt"></i> ${t("Yaqin atrofdagi o'yinlar")}</a><a href="${roleHome(user.role)}" class="btn btn-outline-light btn-lg">${t("Kabinetim")}</a>`;
  if (user) $("#ctaSection").remove();

  // Statistika (animatsiyali hisoblagich)
  const st = await api.stats.public();
  $("#liveCount").textContent = st.upcoming;
  $$("[data-count]").forEach(el => {
    const target = st[el.dataset.count]; let cur = 0; const step = Math.max(1, Math.ceil(target / 30));
    const iv = setInterval(() => { cur = Math.min(target, cur + step); el.textContent = cur; if (cur >= target) clearInterval(iv); }, 30);
  });

  // Sport turlari
  $("#sportTiles").innerHTML = st.perSport.map(s => `
    <div class="col-4 col-md-3 col-lg">
      <a href="games.html?sportId=${s.id}" class="st-card st-card-hover sport-tile h-100">
        ${sportIcon(s, "lg")}<span>${esc(sportName(s))}</span><small>${s.count} ${t("e'lon")}</small>
      </a></div>`).join("");

  // O'yinlar: o'yinchi uchun tavsiyalar, aks holda eng yaqinlari
  const grid = $("#gamesGrid");
  grid.innerHTML = skeletonCards(8, "col-md-6 col-xl-4 col-xxl-3");
  if (user?.role === "player") {
    $("#gamesEyebrow").textContent = t("Shaxsiy tavsiyalar");
    $("#gamesTitle").textContent = t("Siz uchun tanlangan o'yinlar");
    const rec = await api.games.recommended(8);
    grid.innerHTML = rec.length ? rec.map(g => `<div class="col-md-6 col-xl-4 col-xxl-3">${gameCard(g, { why: g.why, score: g.score })}</div>`).join("")
      : `<div class="col-12">${emptyState("🔎", "Hozircha mos o'yin topilmadi", "Profilingizda sport turlari va bo'sh vaqtlaringizni belgilang.", `<a href="settings.html" class="btn btn-primary">${t("Profilni to'ldirish")}</a>`)}</div>`;
  } else {
    const { items } = await api.games.list({ scope: "upcoming", status: "open", sort: "soon", limit: 8 });
    grid.innerHTML = items.map(g => `<div class="col-md-6 col-xl-4 col-xxl-3">${gameCard(g)}</div>`).join("") || `<div class="col-12">${emptyState("📭", "Hozircha e'lonlar yo'q")}</div>`;
  }

  // Hero kartasi
  const { items: soon } = await api.games.list({ scope: "upcoming", status: "open", sort: "soon", limit: 1 });
  if (soon[0]) {
    const g = soon[0];
    $("#heroGame").innerHTML = `<div class="d-flex gap-3 align-items-center mb-3">${sportIcon(g.sport)}<div><div class="fw-bold">${esc(g.title)}</div><div class="small opacity-75">${fmtDate(g.startsAt)}, ${fmtTime(g.startsAt)} · ${esc(g.district.name)}</div></div></div>
      <div class="d-flex justify-content-between small mb-1"><span>${g.joined}/${g.needed} ${t("o'yinchi")}</span><span style="color:#3fe398">${t("{n} ta joy bor", { n: g.spotsLeft })}</span></div>
      <div class="slots-bar" style="background:rgba(255,255,255,.15)"><div style="width:${Math.round(g.joined / g.needed * 100)}%"></div></div>
      <a href="game.html?id=${g.id}" class="btn btn-primary btn-sm w-100 mt-3">${t("Qo'shilish")} →</a>`;
  } else $("#heroGame").remove();

  // Xarita
  const { items: all } = await api.games.list({ scope: "upcoming" });
  const map = createMap("homeMap", homeCenter(), 11, { scroll: false });
  let layer = null;
  const regionOf = (g) => districtOf(g.districtId)?.region;
  const u0 = api.auth.current();
  let region = districtOf(u0?.districtId)?.region || "toshkent";
  const showRegion = (r) => {
    region = r;
    const items = all.filter(g => regionOf(g) === r);
    layer = addGameMarkers(map, items, layer);
    const R = REGIONS.find(x => x.key === r);
    if (items.length) map.fitBounds(layer.getBounds().pad(0.15), { maxZoom: 13 }); else map.setView([R.lat, R.lng], R.zoom);
    $$("#mapRegions .btn").forEach(b => b.classList.toggle("active", b.dataset.region === r));
  };
  $("#mapRegions").innerHTML = REGIONS.map(r => `<button type="button" class="btn btn-outline-primary btn-sm" data-region="${r.key}">${esc(regionName(r.key))} <span class="badge text-bg-light ms-1">${all.filter(g => regionOf(g) === r.key).length}</span></button>`).join("");
  $$("#mapRegions .btn").forEach(b => b.addEventListener("click", () => showRegion(b.dataset.region)));
  showRegion(region);
  const used = [...new Set(all.map(g => g.sportId))];
  $("#legend").innerHTML = sports.filter(s => used.includes(s.id)).map(s => `<span class="chip"><span class="legend-dot" style="background:${s.color}"></span>${esc(sportName(s))}</span>`).join("");

  // Top o'yinchilar
  const top = await api.stats.leaderboard("rating");
  $("#topPlayers").innerHTML = top.slice(0, 5).map((u, i) => `
    <a href="profile.html?id=${u.id}" class="list-row text-decoration-none text-body">
      <span class="fw-800 text-body-tertiary" style="width:22px">${["🥇", "🥈", "🥉"][i] || i + 1}</span>
      ${avatar(u)}
      <div class="flex-grow-1 min-w-0"><div class="fw-semibold text-truncate">${esc(u.name)}</div><div class="small text-body-secondary">${u.stats.played} ${t("o'yin")} · ${esc(u.district?.name || "")}</div></div>
      <div class="text-end">${stars(u.stats.rating)}<div class="small text-body-secondary">${u.stats.reviews} ${t("sharh")}</div></div>
    </a>`).join("");
})().catch(handleError);
