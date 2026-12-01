/* O'yinlar ro'yxati: qidiruv, filtrlar, xarita, URL bilan sinxron */
const PAGE_SIZE = 12;
let view = qs("view") === "map" ? "map" : "list";
initPage(view === "map" ? "map" : "games");

const sports = api.sports.list();
const F = {
  q: qs("q") || "", scope: qs("scope") || "upcoming", sportIds: new Set((qs("sportId") || "").split(",").filter(Boolean).map(Number)),
  region: qs("region") || "", districtId: qs("districtId") || "", level: qs("level") || "", dateFrom: qs("from") || "", dateTo: qs("to") || "",
  timeOfDay: qs("time") || "", freeSpots: qs("free") === "1", freeEntry: qs("freeEntry") === "1",
  near: qs("near") === "1", radius: +(qs("radius") || 5), sort: qs("sort") || "soon",
};
let shown = PAGE_SIZE, myLoc = null, map = null, layer = null, meDot = null, radiusCircle = null;

/* ---------- Boshlang'ich qiymatlar ---------- */
$("#fSports").innerHTML = sports.map(s => `<span class="chip chip-select ${F.sportIds.has(s.id) ? "active" : ""}" data-sid="${s.id}">${s.emoji} ${esc(sportName(s))}</span>`).join("");
$("#fRegion").insertAdjacentHTML("beforeend", regionOptions());
const fillDistricts = () => { const cur = F.districtId; $("#fDistrict").innerHTML = `<option value="">${t("Barcha tumanlar")}</option>` + districtOptions(cur, F.region); if (cur && !$("#fDistrict").value) F.districtId = ""; };
$$("#fLevel option[value]").forEach(o => { if (o.value) o.textContent = levelName(o.value); });
$("#fTime").insertAdjacentHTML("beforeend", TIME_SLOTS.map(s => `<option value="${s.key}">${s[LANG] || s.uz} (${s.range[0]}:00–${s.range[1]}:00)</option>`).join(""));
$$("#sort option").forEach(o => o.textContent = t(o.textContent));
fillDistricts();
$("#q").value = F.q; $("#fRegion").value = F.region; $("#fDistrict").value = F.districtId; $("#fLevel").value = F.level; $("#fFrom").value = F.dateFrom; $("#fTo").value = F.dateTo;
$("#fTime").value = F.timeOfDay; $("#fFree").checked = F.freeSpots; $("#fFreeEntry").checked = F.freeEntry; $("#fNear").checked = F.near;
$("#fRadius").value = F.radius; $("#radiusVal").textContent = F.radius + " km"; $("#radiusBox").classList.toggle("d-none", !F.near);
$("#sort").value = F.sort; $(`[name=scope][value=${F.scope}]`).checked = true;

/* ---------- URL sinxronlash ---------- */
function syncUrl() {
  const p = new URLSearchParams();
  if (F.q) p.set("q", F.q); if (F.scope !== "upcoming") p.set("scope", F.scope);
  if (F.sportIds.size) p.set("sportId", [...F.sportIds].join(","));
  if (F.region) p.set("region", F.region);
  if (F.districtId) p.set("districtId", F.districtId); if (F.level) p.set("level", F.level);
  if (F.dateFrom) p.set("from", F.dateFrom); if (F.dateTo) p.set("to", F.dateTo); if (F.timeOfDay) p.set("time", F.timeOfDay);
  if (F.freeSpots) p.set("free", "1"); if (F.freeEntry) p.set("freeEntry", "1");
  if (F.near) { p.set("near", "1"); p.set("radius", F.radius); }
  if (F.sort !== "soon") p.set("sort", F.sort); if (view === "map") p.set("view", "map");
  history.replaceState(null, "", "games.html" + (p.toString() ? "?" + p : ""));
  const n = [F.q, F.sportIds.size, F.region, F.districtId, F.level, F.dateFrom || F.dateTo, F.timeOfDay, F.freeSpots, F.freeEntry, F.near].filter(Boolean).length;
  $("#filterCount").textContent = n; $("#filterCount").classList.toggle("d-none", !n);
}

/* ---------- Yuklash va chizish ---------- */
async function load() {
  syncUrl();
  if (F.near && !myLoc) {
    $("#resultCount").textContent = t("Joylashuv aniqlanmoqda...");
    myLoc = await getMyLocation();
    if (myLoc.approx) toast(t("Aniq joylashuvga ruxsat berilmadi — tumaningiz markazidan hisoblanmoqda"), "info");
  }
  if (view === "list") $("#grid").innerHTML = skeletonCards(6);
  const { items, total } = await api.games.list({
    q: F.q, scope: F.scope, sportId: [...F.sportIds].join(","), region: F.region, districtId: F.districtId, level: F.level,
    dateFrom: F.dateFrom, dateTo: F.dateTo, timeOfDay: F.timeOfDay, freeSpots: F.freeSpots, freeEntry: F.freeEntry,
    near: F.near || F.sort === "near" ? (myLoc || (F.sort === "near" ? (myLoc = await getMyLocation()) : null)) : null,
    radius: F.near ? F.radius : null, sort: F.sort === "soon" && F.scope === "past" ? "recent" : F.sort,
  });
  $("#resultCount").innerHTML = `${t("{n} ta e'lon topildi", { n: `<b>${total}</b>` })}${F.near ? ` · ${t("{r} km radiusda", { r: F.radius })}` : ""}`;
  if (view === "list") renderList(items); else renderMap(items);
}

function renderList(items) {
  const grid = $("#grid");
  if (!items.length) {
    grid.innerHTML = `<div class="col-12">${emptyState("🔍", "Hech narsa topilmadi", "Filtrlarni o'zgartirib ko'ring yoki radiusni kattalashtiring.", `<button class="btn btn-primary" onclick="document.getElementById('resetFilters').click()">${t("Filtrlarni tozalash")}</button>`)}</div>`;
    $("#loadMore").classList.add("d-none"); return;
  }
  grid.innerHTML = items.slice(0, shown).map(g => `<div class="col-md-6 col-xxl-4">${gameCard(g)}</div>`).join("");
  $("#loadMore").classList.toggle("d-none", items.length <= shown);
  $("#loadMore").onclick = () => { shown += PAGE_SIZE; renderList(items); };
}

function renderMap(items) {
  if (!map) map = createMap("map", homeCenter(), 12);
  layer = addGameMarkers(map, items, layer);
  if (meDot) { meDot.remove(); meDot = null; } if (radiusCircle) { radiusCircle.remove(); radiusCircle = null; }
  if (myLoc && F.near) {
    meDot = meMarker(map, myLoc);
    radiusCircle = L.circle([myLoc.lat, myLoc.lng], { radius: F.radius * 1000, color: "#0f9d58", weight: 1.5, fillOpacity: .06 }).addTo(map);
    map.fitBounds(radiusCircle.getBounds());
  } else if (items.length) map.fitBounds(layer.getBounds().pad(0.1), { maxZoom: 14 });
  const used = [...new Set(items.map(g => g.sportId))];
  $("#legend").innerHTML = sports.filter(s => used.includes(s.id)).map(s => `<span class="chip"><span class="legend-dot" style="background:${s.color}"></span>${esc(sportName(s))} (${items.filter(g => g.sportId === s.id).length})</span>`).join("");
}

function setView(v) {
  view = v;
  $("#listView").classList.toggle("d-none", v !== "list");
  $("#mapView").classList.toggle("d-none", v !== "map");
  $$("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === v));
  $$(".st-navbar .nav-link").forEach(a => { const h = a.getAttribute("href"); if (h === "games.html") a.classList.toggle("active", v === "list"); if (h === "games.html?view=map") a.classList.toggle("active", v === "map"); });
  load().then(() => map && setTimeout(() => map.invalidateSize(), 50)).catch(handleError);
}

/* ---------- Hodisalar ---------- */
const reload = () => { shown = PAGE_SIZE; load().catch(handleError); };
$("#q").addEventListener("input", debounce(() => { F.q = $("#q").value.trim(); reload(); }, 350));
$$("[name=scope]").forEach(r => r.addEventListener("change", () => { F.scope = r.value; reload(); }));
$$("[data-sid]").forEach(c => c.addEventListener("click", () => { const id = +c.dataset.sid; F.sportIds.has(id) ? F.sportIds.delete(id) : F.sportIds.add(id); c.classList.toggle("active"); reload(); }));
$("#fRegion").addEventListener("change", (e) => { F.region = e.target.value; fillDistricts(); reload(); });
$("#fDistrict").addEventListener("change", (e) => { F.districtId = e.target.value; reload(); });
$("#fLevel").addEventListener("change", (e) => { F.level = e.target.value; reload(); });
$("#fTime").addEventListener("change", (e) => { F.timeOfDay = e.target.value; reload(); });
$("#fFrom").addEventListener("change", (e) => { F.dateFrom = e.target.value; $$("[data-qd]").forEach(x => x.classList.remove("active")); reload(); });
$("#fTo").addEventListener("change", (e) => { F.dateTo = e.target.value; $$("[data-qd]").forEach(x => x.classList.remove("active")); reload(); });
$("#fFree").addEventListener("change", (e) => { F.freeSpots = e.target.checked; reload(); });
$("#fFreeEntry").addEventListener("change", (e) => { F.freeEntry = e.target.checked; reload(); });
$("#fNear").addEventListener("change", (e) => { F.near = e.target.checked; $("#radiusBox").classList.toggle("d-none", !F.near); if (F.near && F.sort === "soon") { F.sort = "near"; $("#sort").value = "near"; } reload(); });
$("#fRadius").addEventListener("input", (e) => { F.radius = +e.target.value; $("#radiusVal").textContent = F.radius + " km"; });
$("#fRadius").addEventListener("change", reload);
$("#sort").addEventListener("change", (e) => { F.sort = e.target.value; reload(); });
$$("[data-view]").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
$$("[data-qd]").forEach(c => c.addEventListener("click", () => {
  const was = c.classList.contains("active");
  $$("[data-qd]").forEach(x => x.classList.remove("active"));
  if (was) { F.dateFrom = F.dateTo = ""; }
  else {
    c.classList.add("active");
    const d = new Date(), e = new Date();
    if (c.dataset.qd === "tomorrow") { d.setDate(d.getDate() + 1); e.setDate(e.getDate() + 1); }
    if (c.dataset.qd === "weekend") { const add = (6 - d.getDay() + 7) % 7; d.setDate(d.getDate() + (d.getDay() === 0 ? 0 : add)); e.setTime(d.getTime()); if (d.getDay() === 6) e.setDate(e.getDate() + 1); }
    if (c.dataset.qd === "week") e.setDate(e.getDate() + 7);
    F.dateFrom = ymd(d); F.dateTo = ymd(e);
  }
  $("#fFrom").value = F.dateFrom; $("#fTo").value = F.dateTo; reload();
}));
$("#resetFilters").addEventListener("click", () => {
  Object.assign(F, { q: "", sportIds: new Set(), region: "", districtId: "", level: "", dateFrom: "", dateTo: "", timeOfDay: "", freeSpots: false, freeEntry: false, near: false, sort: "soon" });
  $("#q").value = ""; $$("[data-sid],[data-qd]").forEach(c => c.classList.remove("active"));
  ["#fRegion", "#fLevel", "#fFrom", "#fTo", "#fTime"].forEach(s => $(s).value = ""); fillDistricts();
  ["#fFree", "#fFreeEntry", "#fNear"].forEach(s => $(s).checked = false);
  $("#radiusBox").classList.add("d-none"); $("#sort").value = "soon"; reload();
});

setView(view);
