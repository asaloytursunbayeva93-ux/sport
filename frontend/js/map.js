/* =========================================================
   SportTop — xarita yordamchilari (Leaflet + OpenStreetMap)
   ========================================================= */
const TASHKENT = { lat: 41.3111, lng: 69.2797 };
// Foydalanuvchi qaysi hududda bo'lsa, xarita o'sha yerdan ochiladi
function homeCenter() {
  const u = api.auth.current();
  const d = u && DISTRICTS.find(x => x.id === u.districtId);
  const r = d && REGIONS.find(x => x.key === d.region);
  return r ? { lat: r.lat, lng: r.lng } : TASHKENT;
}

function createMap(el, center = TASHKENT, zoom = 12, opts = {}) {
  const map = L.map(el, { scrollWheelZoom: opts.scroll ?? true, zoomControl: true }).setView([center.lat, center.lng], zoom);
  // Xarita plitkalari:
  //  • backend ulangan bo'lsa — backend orqali OpenStreetMap (server keshlaydi va to'g'ri User-Agent yuboradi,
  //    OSM bloklasa server o'zi zaxira manbaga o'tadi);
  //  • backendsiz (demo) rejimda — kalit talab qilmaydigan Esri xaritasi.
  const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const ESRI_ATTR = 'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap';
  const esri = () => L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: ESRI_ATTR });
  let layer = window.SPORTTOP_API
    ? L.tileLayer(`${window.SPORTTOP_API}/tiles/{z}/{x}/{y}.png`, { maxZoom: 19, attribution: OSM_ATTR })
    : esri();
  layer.addTo(map);
  let errors = 0, fellBack = !window.SPORTTOP_API;
  layer.on("tileload", () => { errors = 0; });
  layer.on("tileerror", () => {
    if (fellBack || ++errors < 4) return;
    fellBack = true; map.removeLayer(layer); layer = esri().addTo(map);
  });
  map.getContainer().setAttribute("role", "region");
  map.getContainer().setAttribute("aria-label", t("Xarita"));
  setTimeout(() => map.invalidateSize(), 200);
  return map;
}

function sportMarkerIcon(sport, highlight = false) {
  return L.divIcon({
    className: "",
    html: `<div class="sport-marker" style="background:${sport.color};${highlight ? "transform:rotate(-45deg) scale(1.2)" : ""}"><span>${sport.emoji}</span></div>`,
    iconSize: [38, 38], iconAnchor: [19, 38], popupAnchor: [0, -36],
  });
}

function gamePopup(g) {
  return `<div style="min-width:210px">
    <div class="d-flex gap-2 align-items-center mb-1">${sportIcon(g.sport, "sm")}<div><div class="fw-bold lh-sm">${esc(g.title)}</div><div class="small text-body-secondary">${esc(sportName(g.sport))}</div></div></div>
    <div class="small mb-1"><i class="bi bi-calendar-event"></i> ${fmtDate(g.startsAt)}, <b>${fmtTime(g.startsAt)}</b></div>
    <div class="small mb-2"><i class="bi bi-geo-alt"></i> ${esc(g.address)}</div>
    ${g.status !== "finished" ? slotsBar(g) : ""}
    <a href="game.html?id=${g.id}" class="btn btn-primary btn-sm w-100 mt-2 text-white">${t("Batafsil")} →</a>
  </div>`;
}

function addGameMarkers(map, games, layer) {
  layer = layer || L.featureGroup().addTo(map);
  layer.clearLayers();
  games.forEach(g => {
    const m = L.marker([g.lat, g.lng], { icon: sportMarkerIcon(g.sport) }).bindPopup(gamePopup(g));
    m.gameId = g.id;
    layer.addLayer(m);
  });
  return layer;
}

function directionsLinks(g) {
  return `<div class="d-flex gap-2 flex-wrap">
    <a class="btn btn-sm btn-outline-primary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}"><i class="bi bi-google"></i> Google Maps</a>
    <a class="btn btn-sm btn-outline-danger" target="_blank" rel="noopener" href="https://yandex.uz/maps/?rtext=~${g.lat},${g.lng}&rtt=auto"><i class="bi bi-signpost-split"></i> Yandex Maps</a>
  </div>`;
}

// Foydalanuvchi joylashuvi (geolokatsiya). Ruxsat bo'lmasa — tumani markazi.
function getMyLocation() {
  return new Promise((resolve) => {
    const fallback = () => {
      const u = api.auth.current();
      const d = u && DISTRICTS.find(x => x.id === u.districtId);
      resolve(d ? { lat: d.lat, lng: d.lng, approx: true } : { ...TASHKENT, approx: true });
    };
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), fallback, { timeout: 6000, maximumAge: 600000 });
  });
}

function meMarker(map, loc) {
  return L.circleMarker([loc.lat, loc.lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#0e74e0", fillOpacity: 1 })
    .addTo(map).bindTooltip(t(loc.approx ? "Taxminiy joylashuvingiz" : "Siz shu yerdasiz"));
}
