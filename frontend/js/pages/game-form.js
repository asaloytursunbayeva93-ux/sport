/* E'lon yaratish / tahrirlash / nusxalash (faqat tashkilotchi) */
const user = guard("organizer");
initPage("dash");

const editId = +qs("id") || null, copyId = +qs("copy") || null;
const sports = api.sports.list();
const S = { sportId: null, level: "any", positions: new Set(), lat: null, lng: null, image: null };
let map, marker;

/* ---------- Ma'lumotnomalar ---------- */
$("#sportPick").innerHTML = sports.map(s => `<div class="col-4 col-sm-3"><div class="role-card text-center p-2" data-sport="${s.id}"><div class="fs-3">${s.emoji}</div><div class="small fw-semibold text-truncate">${esc(sportName(s))}</div></div></div>`).join("");
$("#district").innerHTML = districtOptions();
$("#district").value = user.districtId || 2;
$("#levelPick").innerHTML = Object.keys(LEVELS).map(l => `<span class="chip chip-select" data-level="${l}">${esc(levelName(l))}</span>`).join("");
$$("#duration option").forEach(o => o.textContent = fmtDuration(+o.value));
const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
$("#date").min = ymdLocal(new Date());
$("#date").value = ymdLocal(tmr);

const CAP_HINT = { 1: [22, "11x11"], 2: [10, "5x5"], 3: [10, "5x5 / 3x3 uchun 6"], 4: [12, "6x6"], 5: [4, "juftlik"], 6: [4, "juftlik"], 7: [4, "juftlik"], 8: [10, ""], 9: [8, ""] };

function setSport(id, keepPositions = false) {
  S.sportId = id;
  $$("[data-sport]").forEach(c => c.classList.toggle("active", +c.dataset.sport === id));
  const s = sports.find(x => x.id === id);
  if (!keepPositions) S.positions.clear();
  $("#posWrap").classList.toggle("d-none", !s.positions?.length);
  $("#posPick").innerHTML = (s.positions || []).map(p => `<span class="chip chip-select ${S.positions.has(p) ? "active" : ""}" data-pos="${esc(p)}">${esc(p)}</span>`).join("");
  $$("[data-pos]").forEach(c => c.addEventListener("click", () => { S.positions.has(c.dataset.pos) ? S.positions.delete(c.dataset.pos) : S.positions.add(c.dataset.pos); c.classList.toggle("active"); preview(); }));
  const ideas = { 1: ["Hafta oxiri futbol", "Do'stona futbol o'yini"], 2: ["Kechki mini-futbol 5x5", "Futzal: o'yinchi kerak"], 3: ["Basketbol 3x3", "Streetball o'yini"], 4: ["Aralash voleybol", "Voleybol ishqibozlari"] }[id] || [`${sportName(s)} o'yini`];
  $("#titleIdeas").innerHTML = ideas.map(i => `<span class="chip chip-select small" data-idea>${esc(i)}</span>`).join("");
  $$("[data-idea]").forEach(c => c.addEventListener("click", () => { $("#title").value = c.textContent; preview(); }));
  const h = CAP_HINT[id]; if (h) $("#neededHint").innerHTML = `${t("Tavsiya")}: <b>${h[0]}</b> ${h[1] ? "(" + h[1] + ")" : ""} · <a href="#" id="useHint">${t("qo'llash")}</a>`;
  $("#useHint")?.addEventListener("click", (e) => { e.preventDefault(); setNeeded(h[0]); });
  preview();
}
function setLevel(l) { S.level = l; $$("[data-level]").forEach(c => c.classList.toggle("active", c.dataset.level === l)); preview(); }
function setNeeded(n) { n = Math.max(2, Math.min(50, n)); if (n > +$("#needed").max) $("#needed").max = n; $("#needed").value = n; $("#neededVal").textContent = n; preview(); }
function setPoint(lat, lng, pan = false) {
  S.lat = +lat.toFixed(5); S.lng = +lng.toFixed(5);
  if (!marker) marker = L.marker([S.lat, S.lng], { draggable: true }).addTo(map).on("dragend", (e) => { const p = e.target.getLatLng(); setPoint(p.lat, p.lng); });
  else marker.setLatLng([S.lat, S.lng]);
  if (S.sportId) marker.setIcon(sportMarkerIcon(sports.find(s => s.id === S.sportId)));
  if (pan) map.setView([S.lat, S.lng], 15);
  // Eng yaqin tumanni avtomatik aniqlash
  const near = DISTRICTS.map(d => ({ d, km: haversine(d, { lat: S.lat, lng: S.lng }) })).sort((a, b) => a.km - b.km)[0];
  $("#district").value = near.d.id;
  $("#coords").innerHTML = `<span class="text-primary"><i class="bi bi-check-circle-fill"></i> ${t("Belgilandi")}: ${S.lat}, ${S.lng} · ${esc(near.d.name)}</span>`;
}

/* ---------- Xarita ---------- */
map = createMap("pickMap", DISTRICTS.find(d => d.id === +$("#district").value), 13);
map.on("click", (e) => setPoint(e.latlng.lat, e.latlng.lng));
$("#district").addEventListener("change", () => { const d = DISTRICTS.find(x => x.id === +$("#district").value); map.setView([d.lat, d.lng], 14); preview(); });
$("#myLocBtn").addEventListener("click", async () => { const loc = await getMyLocation(); setPoint(loc.lat, loc.lng, true); if (loc.approx) toast(t("Aniq joylashuv olinmadi — tuman markazi belgilandi"), "info"); });

/* ---------- Maydon rasmi ---------- */
function setImage(src) {
  S.image = src || null;
  $("#imgPreview").src = src || ""; $("#imgPreview").classList.toggle("d-none", !src);
  $("#imgEmpty").classList.toggle("d-none", !!src); $("#imgRemove").classList.toggle("d-none", !src);
  preview();
}
async function takeFile(f) { try { setImage(await readImage(f, 960, 0.72)); } catch (e) { handleError(e); } }
$("#imgFile").addEventListener("change", (e) => takeFile(e.target.files[0]));
$("#imgRemove").addEventListener("click", () => { setImage(null); $("#imgFile").value = ""; });
["dragenter", "dragover"].forEach(ev => $("#imgBox").addEventListener(ev, (e) => { e.preventDefault(); $("#imgBox").classList.add("drag"); }));
["dragleave", "drop"].forEach(ev => $("#imgBox").addEventListener(ev, (e) => { e.preventDefault(); $("#imgBox").classList.remove("drag"); }));
$("#imgBox").addEventListener("drop", (e) => takeFile(e.dataTransfer.files[0]));

/* ---------- Hodisalar ---------- */
$$("[data-sport]").forEach(c => c.addEventListener("click", () => setSport(+c.dataset.sport)));
$$("[data-level]").forEach(c => c.addEventListener("click", () => setLevel(c.dataset.level)));
$("#needed").addEventListener("input", () => setNeeded(+$("#needed").value));
$("#minus").addEventListener("click", () => setNeeded(+$("#needed").value - 1));
$("#plus").addEventListener("click", () => setNeeded(+$("#needed").value + 1));
$$("[data-price]").forEach(c => c.addEventListener("click", () => { $("#price").value = c.dataset.price; preview(); }));
$("#description").addEventListener("input", () => { $("#descCount").textContent = $("#description").value.length; });
["#title", "#date", "#time", "#duration", "#address", "#price", "#recurring", "#description"].forEach(s => $(s).addEventListener("input", preview));

function collect() {
  return {
    sportId: S.sportId, title: $("#title").value.trim(), description: $("#description").value.trim(),
    startsAt: $("#date").value && $("#time").value ? `${$("#date").value}T${$("#time").value}` : "",
    duration: +$("#duration").value, districtId: +$("#district").value, address: $("#address").value.trim(),
    lat: S.lat, lng: S.lng, needed: +$("#needed").value, level: S.level, price: +$("#price").value || 0,
    positions: [...S.positions], recurring: $("#recurring").checked, image: S.image,
  };
}
function preview() {
  const d = collect();
  const sport = sports.find(s => s.id === d.sportId) || { name: { uz: "Sport turi" }, emoji: "🏅", color: "#94a3b8" };
  const fake = {
    id: 0, title: d.title || t("O'yin sarlavhasi"), sport, sportId: d.sportId, status: "open", recurring: d.recurring,
    startsAt: d.startsAt ? new Date(d.startsAt).toISOString() : new Date().toISOString(), duration: d.duration,
    district: DISTRICTS.find(x => x.id === d.districtId), address: d.address || t("Manzil"), level: d.level, price: d.price,
    positions: d.positions, joined: editId ? (window._joined || 0) : 0, needed: d.needed, spotsLeft: d.needed - (editId ? (window._joined || 0) : 0),
    organizer: user, organizerRating: 0, image: d.image,
  };
  $("#preview").innerHTML = gameCard(fake).replace(/href="game\.html\?id=0"/, 'href="#"');
}

/* ---------- Tahrirlash / nusxalash rejimi ---------- */
(async function init() {
  const srcId = editId || copyId;
  if (srcId) {
    try {
      const g = await api.games.get(srcId);
      if (g.organizerId !== user.id) { flash(t("Faqat o'z e'loningizni tahrirlay olasiz"), "danger"); location.replace("organizer.html"); return; }
      $("#title").value = g.title; $("#description").value = g.description; $("#descCount").textContent = g.description.length;
      $("#duration").value = g.duration; $("#address").value = g.address; $("#price").value = g.price; $("#recurring").checked = g.recurring;
      if (editId) {
        const d = new Date(g.startsAt);
        $("#date").value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        $("#time").value = fmtTime(g.startsAt);
        window._joined = g.joined;
        $("#formTitle").textContent = t("E'lonni tahrirlash"); $("#bc").textContent = t("Tahrirlash");
        $("#submitLbl").textContent = t("O'zgarishlarni saqlash");
        if (g.joined) $("#neededHint").insertAdjacentHTML("afterend", `<div class="small text-warning"><i class="bi bi-info-circle"></i> ${t("Allaqachon {n} ta o'yinchi qo'shilgan", { n: g.joined })}</div>`);
      } else {
        $("#time").value = fmtTime(g.startsAt);
        $("#formTitle").textContent = t("E'lonni qayta joylash");
      }
      g.positions.forEach(p => S.positions.add(p));
      if (g.image) setImage(mediaSrc(g.image));
      setSport(g.sportId, true); setLevel(g.level); setNeeded(g.needed);
      $("#district").value = g.districtId; setPoint(g.lat, g.lng, true); $("#district").value = g.districtId;
      document.title = `${$("#formTitle").textContent} — SportTop`;
    } catch (e) { handleError(e); }
  } else {
    setSport(user.sports?.[0] || 1); setLevel("any"); setNeeded(10);
  }
  preview();
})();

/* ---------- Yuborish ---------- */
$("#gameForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = collect();
  $("#title").classList.toggle("is-invalid", d.title.length < 4);
  $("#address").classList.toggle("is-invalid", !d.address);
  $("#date").classList.toggle("is-invalid", !d.startsAt || new Date(d.startsAt) < new Date());
  if (!d.lat) $("#coords").innerHTML = `<span class="text-danger fw-semibold"><i class="bi bi-exclamation-circle"></i> ${t("Xaritadan maydon joylashuvini belgilang")}</span>`;
  const err = $("#err"); err.classList.add("d-none");
  const btn = $("#submitBtn"); btn.disabled = true;
  try {
    const g = editId ? await api.games.update(editId, d) : await api.games.create(d);
    flash(editId ? t("E'lon yangilandi") : t("E'lon joylandi! Mos o'yinchilarga bildirishnoma yuborildi 🎉"));
    location.href = `game.html?id=${g.id}`;
  } catch (ex) {
    err.textContent = errText(ex); err.classList.remove("d-none"); btn.disabled = false;
    $(".is-invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
});
