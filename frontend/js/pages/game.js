/* O'yin tafsiloti: ma'lumot, xarita, ishtirokchilar, so'rovlar, chat, baholash */
initPage("games");
const gameId = +qs("id");
let G = null, unsubscribe = null, map = null;
const user = api.auth.current();

async function load() {
  try { G = await api.games.get(gameId); }
  catch (e) {
    $("#root").innerHTML = emptyState("🤷", "E'lon topilmadi", "U o'chirilgan yoki havola noto'g'ri bo'lishi mumkin.", `<a href="games.html" class="btn btn-primary">${t("Barcha o'yinlar")}</a>`);
    return;
  }
  document.title = `${G.title} — SportTop`;
  $("#bcTitle").textContent = G.title;
  render();
}

/* ---------- Harakat tugmalari (rol va holatga qarab) ---------- */
function actionButtons() {
  const b = [];
  const st = G.status;
  if (!user) {
    if (st === "open") b.push(`<a href="login.html?next=${encodeURIComponent("game.html?id=" + G.id)}" class="btn btn-primary btn-lg"><i class="bi bi-box-arrow-in-right"></i> ${t("Qo'shilish uchun kiring")}</a>`);
  } else if (user.role === "player") {
    if (G.isParticipant) {
      b.push(`<span class="btn btn-success btn-lg disabled opacity-100"><i class="bi bi-check-circle-fill"></i> ${t("Siz ishtirokchisiz")}</span>`);
      if (["open", "full"].includes(st)) b.push(`<button class="btn btn-outline-danger btn-lg" id="leaveBtn"><i class="bi bi-box-arrow-left"></i> ${t("Chiqish")}</button>`);
    } else if (G.myInvitation) {
      b.push(`<button class="btn btn-primary btn-lg" id="invAccept"><i class="bi bi-check-lg"></i> ${t("Taklifni qabul qilish")}</button><button class="btn btn-outline-danger btn-lg" id="invDecline">${t("Rad etish")}</button>`);
    } else if (G.myRequest?.status === "pending") {
      b.push(`<span class="btn btn-warning btn-lg disabled opacity-100"><i class="bi bi-hourglass-split"></i> ${t("So'rov yuborildi")}</span><button class="btn btn-outline-secondary btn-lg" id="cancelReq">${t("Bekor qilish")}</button>`);
    } else if (st === "open") {
      b.push(`<button class="btn btn-primary btn-lg" id="joinBtn"><i class="bi bi-person-plus-fill"></i> ${t("Qo'shilish so'rovi")}</button>`);
      if (G.myRequest?.status === "rejected") b.push(`<span class="small text-danger align-self-center">${t("Oldingi so'rovingiz rad etilgan")}</span>`);
    } else if (st === "full") b.push(`<span class="btn btn-secondary btn-lg disabled">${t("Joy qolmagan")}</span>`);
    b.push(`<button class="btn btn-outline-danger btn-lg" data-fav="${G.id}" title="${t("Sevimlilarga")}"><i class="bi ${G.isFavorite ? "bi-heart-fill" : "bi-heart"} fs-5"></i></button>`);
  } else if (G.isMine) {
    if (!["finished", "cancelled"].includes(st)) {
      b.push(`<a href="game-form.html?id=${G.id}" class="btn btn-primary btn-lg"><i class="bi bi-pencil"></i> ${t("Tahrirlash")}</a>`);
      b.push(`<a href="players.html?game=${G.id}" class="btn btn-outline-primary btn-lg"><i class="bi bi-envelope-plus"></i> ${t("O'yinchi taklif qilish")}</a>`);
    }
    if (st === "finished") b.push(`<a href="game-form.html?copy=${G.id}" class="btn btn-primary btn-lg"><i class="bi bi-copy"></i> ${t("Qayta e'lon qilish")}</a>`);
  }
  if (user?.role === "admin" || G.isMine) {
    const more = [];
    if (G.isMine && ["open", "full"].includes(st)) more.push(`<li><a class="dropdown-item" href="#" id="cancelGame"><i class="bi bi-calendar-x me-2"></i>${t("O'yinni bekor qilish")}</a></li>`);
    more.push(`<li><a class="dropdown-item text-danger" href="#" id="deleteGame"><i class="bi bi-trash me-2"></i>${t("E'lonni o'chirish")}</a></li>`);
    b.push(`<div class="dropdown"><button class="btn btn-light btn-lg" data-bs-toggle="dropdown" title="${t("Boshqa amallar")}"><i class="bi bi-three-dots"></i></button><ul class="dropdown-menu dropdown-menu-end shadow border-0">${more.join("")}</ul></div>`);
  }
  b.push(`<button class="btn btn-light btn-lg" id="shareBtn" title="${t("Ulashish")}"><i class="bi bi-share"></i></button>`);
  if (user && !G.isMine && user.role !== "admin") b.push(`<button class="btn btn-light btn-lg text-danger" id="reportBtn" title="${t("Shikoyat qilish")}"><i class="bi bi-flag"></i></button>`);
  return b.join("");
}

function infoRow(icon, label, value) {
  return `<div class="col-sm-6"><div class="d-flex gap-3 align-items-start"><div class="kpi p-0"><div class="ic ic-green" style="width:42px;height:42px;flex-basis:42px;font-size:1.1rem"><i class="bi ${icon}"></i></div></div><div><div class="small text-body-secondary">${t(label)}</div><div class="fw-semibold">${value}</div></div></div></div>`;
}

function render() {
  if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  if (map) { map.remove(); map = null; }
  const st = G.status;
  const org = G.organizerFull;
  const canChat = user && (G.isMine || G.isParticipant || user.role === "admin");
  $("#root").innerHTML = `
  ${st === "cancelled" ? `<div class="alert alert-danger d-flex gap-2"><i class="bi bi-x-octagon-fill"></i>${t("Bu o'yin tashkilotchi tomonidan bekor qilingan.")}</div>` : ""}
  ${G.myInvitation ? `<div class="alert alert-warning d-flex gap-2 align-items-center"><i class="bi bi-envelope-paper-heart-fill fs-4"></i><div><b>${esc(G.organizer.name)}</b> ${t("sizni bu o'yinga taklif qildi!")}</div></div>` : ""}
  <div class="st-card mb-4 fade-in">
    ${G.image ? `<div class="game-detail-cover" style="background-image:url('${esc(mediaSrc(G.image))}')" role="img" aria-label="${esc(G.address)}"></div>` : ""}
    <div class="p-3 p-md-4 d-flex flex-wrap gap-3 align-items-start">
      ${sportIcon(G.sport, "lg")}
      <div class="flex-grow-1" style="min-width:240px">
        <div class="d-flex flex-wrap gap-1 mb-2">
          <span class="chip" style="${sportChipStyle(G.sport)}">${esc(sportName(G.sport))}</span>
          ${statusChip(st)} ${levelChip(G.level)}
          ${G.recurring ? `<span class="chip chip-info"><i class="bi bi-arrow-repeat"></i>${t("Har hafta takrorlanadi")}</span>` : ""}
        </div>
        <h1 class="fw-800 mb-1" style="font-size:1.75rem;letter-spacing:-.6px">${esc(G.title)}</h1>
        <div class="text-body-secondary"><i class="bi bi-calendar-event"></i> ${fmtDate(G.startsAt, { year: true })}, <b class="text-body">${fmtTime(G.startsAt)}</b>
          ${["open", "full"].includes(st) ? ` · <span class="text-primary fw-semibold"><i class="bi bi-hourglass-split"></i> ${countdown(G.startsAt)} ${t("qoldi")}</span>` : ""}
          · <i class="bi bi-eye"></i> ${G.views}</div>
      </div>
      <div class="d-flex flex-wrap gap-2 align-items-center">${actionButtons()}</div>
    </div>
  </div>

  <div class="row g-4">
    <div class="col-lg-8">
      <div class="st-card p-3 p-md-4 mb-4">
        <h5 class="fw-bold mb-3">${t("Ma'lumotlar")}</h5>
        <div class="row g-3 mb-3">
          ${infoRow("bi-calendar-event", "Sana", fmtDate(G.startsAt, { relative: false, year: true }))}
          ${infoRow("bi-clock", "Vaqt va davomiylik", `${fmtTime(G.startsAt)} – ${fmtTime(new Date(new Date(G.startsAt).getTime() + G.duration * 60000))} (${fmtDuration(G.duration)})`)}
          ${infoRow("bi-geo-alt", "Manzil", `${esc(G.address)}<div class="small text-body-secondary">${esc(placeLabel(G.district))}</div>`)}
          ${infoRow("bi-cash-coin", "Ishtirok narxi", `${fmtPrice(G.price)}${G.price ? `<div class="small text-body-secondary">${t("bir kishi uchun")}</div>` : ""}`)}
          ${infoRow("bi-bar-chart", "Daraja", esc(levelName(G.level)))}
          ${infoRow("bi-people", "Kerakli o'yinchilar", `${G.needed} ${t("kishi")}`)}
        </div>
        ${G.positions?.length ? `<div class="mb-3"><div class="small text-body-secondary mb-1">${t("Kerakli pozitsiyalar")}</div>${G.positions.map(p => `<span class="chip chip-accent me-1"><i class="bi bi-person-badge"></i>${esc(p)}</span>`).join("")}</div>` : ""}
        ${G.description ? `<div class="p-3 rounded-3" style="background:var(--st-muted-bg)"><div class="small text-body-secondary mb-1"><i class="bi bi-chat-quote"></i> ${t("Tashkilotchidan")}</div>${esc(G.description).replace(/\n/g, "<br>")}</div>` : ""}
      </div>

      <div class="st-card p-3 p-md-4 mb-4">
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3"><h5 class="fw-bold mb-0"><i class="bi bi-map"></i> ${t("Joylashuv")}</h5>${directionsLinks(G)}</div>
        <div id="gameMap" class="map"></div>
      </div>

      <div id="teamsBox"></div>

      <div class="st-card p-3 p-md-4 mb-4">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="fw-bold mb-0"><i class="bi bi-chat-dots"></i> ${t("O'yin chati")}</h5>
          ${canChat ? `<span class="small text-body-secondary"><span class="live-dot"></span> ${t("Real vaqt")}</span>` : ""}
        </div>
        ${canChat ? `
          <div class="chat-box mb-3" id="chatBox"></div>
          <form id="chatForm" class="d-flex gap-2">
            <input class="form-control" id="chatInput" aria-label="${t("Xabar yozing...")}" placeholder="${t("Xabar yozing...")}" maxlength="500" autocomplete="off">
            <button class="btn btn-primary px-3" title="${t("Yuborish")}"><i class="bi bi-send-fill"></i></button>
          </form>`
        : `<div class="text-center p-4 rounded-3" style="background:var(--st-muted-bg)"><i class="bi bi-lock fs-2 text-body-tertiary"></i><p class="mb-0 mt-2 small-muted">${t("Chat faqat o'yin ishtirokchilari va tashkilotchi uchun ochiq.")}</p></div>`}
      </div>
    </div>

    <div class="col-lg-4">
      ${st !== "finished" && st !== "cancelled" ? `<div class="st-card p-3 mb-4">${slotsBar(G)}</div>` : ""}

      <div id="requestsBox"></div>
      <div id="reviewBox"></div>

      <div class="st-card mb-4">
        <div class="d-flex justify-content-between align-items-center p-3 border-bottom">
          <b><i class="bi bi-people"></i> ${t("Ishtirokchilar")} (${G.joined})</b>
          ${G.isMine && G.joined >= 2 && st !== "cancelled" ? `<button class="btn btn-sm btn-outline-primary" id="splitBtn"><i class="bi bi-shuffle"></i> ${t("Jamoalarga bo'lish")}</button>` : ""}
        </div>
        ${G.isMine && st === "finished" ? `<div class="px-3 pt-2 small text-body-secondary"><i class="bi bi-info-circle"></i> ${t("Kelmagan o'yinchilarni belgilang — bu ularning ishonchliligiga ta'sir qiladi.")}</div>` : ""}
        <div>${G.participantUsers.length ? G.participantUsers.map(p => `
          <div class="list-row">
            ${avatar(p, "sm", true)}
            <div class="flex-grow-1 min-w-0"><a href="profile.html?id=${p.id}" class="fw-semibold text-body text-decoration-none text-truncate d-block">${esc(p.name)} ${user?.id === p.id ? `<span class="small text-body-secondary">(${t("siz")})</span>` : ""}</a>
              <div class="small text-body-secondary">${p.position ? esc(p.position) + " · " : ""}${p.rating ? `<i class="bi bi-star-fill text-warning"></i> ${p.rating}` : t("Yangi")}</div></div>
            ${G.isMine && st === "finished" ? `<div class="form-check form-switch m-0" title="${t("Kelmadi")}"><input class="form-check-input" type="checkbox" data-noshow="${p.id}" ${p.noShow ? "checked" : ""}><label class="small">${t("Kelmadi")}</label></div>` : ""}
            ${G.isMine || (user?.role === "admin") ? `<div class="d-flex gap-1">
              <a class="btn btn-sm btn-light" href="${dmLink(p.id, G.id)}" title="${t("Xabar yozish")}"><i class="bi bi-chat-dots"></i></a>
              ${p.phone ? `<a class="btn btn-sm btn-light" href="tel:${esc(p.phone)}" title="${esc(p.phone)}"><i class="bi bi-telephone"></i></a>` : ""}
              ${p.telegram ? `<a class="btn btn-sm btn-light text-info" target="_blank" rel="noopener" href="https://t.me/${esc(p.telegram.replace("@", ""))}" title="${esc(p.telegram)}"><i class="bi bi-telegram"></i></a>` : ""}
            </div>` : ""}
            ${G.isMine && ["open", "full"].includes(st) ? `<button class="btn btn-sm btn-light text-danger" data-kick="${p.id}" title="${t("Tarkibdan chiqarish")}"><i class="bi bi-person-dash"></i></button>` : ""}
            ${!G.isMine && st === "finished" && p.noShow ? `<span class="chip chip-danger">${t("Kelmadi")}</span>` : ""}
          </div>`).join("") : `<div class="p-4 text-center small-muted">${t("Hali hech kim qo'shilmagan. Birinchi bo'ling!")}</div>`}
          ${G.spotsLeft && ["open"].includes(st) ? [...Array(Math.min(G.spotsLeft, 3))].map(() => `<div class="list-row text-body-tertiary"><span class="avatar sm" style="background:var(--st-muted-bg);color:var(--bs-secondary-color);border:2px dashed var(--st-border)"><i class="bi bi-plus"></i></span><span class="small">${t("Bo'sh joy")}</span></div>`).join("") + (G.spotsLeft > 3 ? `<div class="text-center small text-body-tertiary py-2">+${G.spotsLeft - 3} ${t("ta bo'sh joy")}</div>` : "") : ""}
        </div>
      </div>

      <div class="st-card p-3 mb-4">
        <div class="small text-body-secondary mb-2">${t("Tashkilotchi")}</div>
        <a href="profile.html?id=${org.id}" class="d-flex gap-3 align-items-center text-decoration-none text-body mb-3">
          ${avatar(org, "lg")}
          <div><div class="fw-bold">${esc(org.name)}</div>${stars(org.stats.rating)} <span class="small text-body-secondary">(${org.stats.reviews})</span>
          <div class="small text-body-secondary">${t("{n} ta o'yin tashkil qilgan", { n: org.stats.organized })}</div></div>
        </a>
        <div class="d-grid gap-2">
          ${user && !G.isMine ? `<a class="btn btn-sm btn-primary" href="${dmLink(org.id, G.id)}"><i class="bi bi-chat-dots"></i> ${t("Tashkilotchiga yozish")}</a>` : ""}
          ${!user ? `<a class="btn btn-sm btn-outline-primary" href="login.html?next=${encodeURIComponent(dmLink(org.id, G.id))}"><i class="bi bi-chat-dots"></i> ${t("Savol berish uchun kiring")}</a>` : ""}
          ${org.telegram ? `<a class="btn btn-sm btn-outline-info" target="_blank" rel="noopener" href="https://t.me/${esc(org.telegram.replace("@", ""))}"><i class="bi bi-telegram"></i> ${esc(org.telegram)}</a>` : ""}
          ${user && (G.isParticipant || user.role === "admin") && org.phone ? `<a class="btn btn-sm btn-outline-secondary" href="tel:${esc(org.phone)}"><i class="bi bi-telephone"></i> ${esc(org.phone)}</a>` : ""}
        </div>
      </div>
    </div>
  </div>`;

  // Xarita
  map = createMap("gameMap", { lat: G.lat, lng: G.lng }, 15);
  L.marker([G.lat, G.lng], { icon: sportMarkerIcon(G.sport) }).addTo(map).bindPopup(`<b>${esc(G.address)}</b>`).openPopup();

  bindActions();
  if (canChat) initChat();
  if (G.isMine && ["open", "full"].includes(st)) renderRequests();
  if (user && st === "finished" && (G.isMine || G.isParticipant)) renderReviewPrompt();
}

/* ---------- Tashkilotchi: kelgan so'rovlar ---------- */
async function renderRequests() {
  const reqs = (await api.requests.forOrganizer("pending")).filter(r => r.gameId === G.id);
  if (!reqs.length) { $("#requestsBox").innerHTML = ""; return; }
  $("#requestsBox").innerHTML = `<div class="st-card mb-4 border-warning">
    <div class="p-3 border-bottom"><b><i class="bi bi-inbox text-warning"></i> ${t("Kutilayotgan so'rovlar")} (${reqs.length})</b></div>
    ${reqs.map(r => `<div class="p-3 border-bottom">
      <div class="d-flex gap-2 align-items-center mb-2">${avatar(r.player, "sm", true)}
        <div class="flex-grow-1 min-w-0"><a href="profile.html?id=${r.player.id}" class="fw-semibold text-body text-decoration-none">${esc(r.player.name)}</a>
        <div class="small text-body-secondary">${stars(r.player.stats.rating)} · <i class="bi bi-shield-check"></i> ${r.player.stats.reliability}%</div></div></div>
      ${r.message ? `<div class="small p-2 rounded-2 mb-2" style="background:var(--st-muted-bg)">"${esc(r.message)}"</div>` : ""}
      <div class="d-flex gap-2"><a class="btn btn-sm btn-light" href="${dmLink(r.player.id, G.id)}" title="${t("Xabar yozish")}"><i class="bi bi-chat-dots"></i></a><button class="btn btn-sm btn-primary flex-fill" data-accept="${r.id}"><i class="bi bi-check-lg"></i> ${t("Qabul")}</button><button class="btn btn-sm btn-outline-danger flex-fill" data-reject="${r.id}"><i class="bi bi-x-lg"></i> ${t("Rad")}</button></div>
    </div>`).join("")}</div>`;
  $$("[data-accept],[data-reject]", $("#requestsBox")).forEach(b => b.addEventListener("click", async () => {
    try { await api.requests.respond(b.dataset.accept || b.dataset.reject, !!b.dataset.accept); toast(b.dataset.accept ? t("O'yinchi qabul qilindi") : t("So'rov rad etildi"), b.dataset.accept ? "success" : "secondary"); load(); }
    catch (e) { handleError(e); }
  }));
}

/* ---------- Baholash ---------- */
async function renderReviewPrompt() {
  const pend = (await api.reviews.pending()).filter(x => x.game.id === G.id);
  if (!pend.length) { $("#reviewBox").innerHTML = `<div class="st-card p-3 mb-4 text-center small"><i class="bi bi-patch-check-fill text-primary fs-4"></i><div>${t("Barcha sheriklaringizni baholadingiz. Rahmat!")}</div></div>`; return; }
  $("#reviewBox").innerHTML = `<div class="st-card mb-4" style="border-color:#f5a524">
    <div class="p-3 border-bottom"><b><i class="bi bi-star-half text-warning"></i> ${t("Sheriklaringizni baholang")}</b><div class="small text-body-secondary">${t("Baholar ishonch tizimini shakllantiradi")}</div></div>
    ${pend.map(x => `<div class="list-row">${avatar(x.user, "sm")}<div class="flex-grow-1 small fw-semibold">${esc(x.user.name)}${x.user.id === G.organizerId ? ` <span class="chip chip-accent">${t("Tashkilotchi")}</span>` : ""}</div><button class="btn btn-sm btn-warning" data-rate="${x.user.id}" data-name="${esc(x.user.name)}"><i class="bi bi-star"></i> ${t("Baholash")}</button></div>`).join("")}
  </div>`;
  $$("[data-rate]").forEach(b => b.addEventListener("click", () => reviewDialog(+b.dataset.rate, b.dataset.name)));
}
function reviewDialog(toId, name) {
  let rating = 0;
  modal({
    title: `${t("Baholash")}: ${esc(name)}`, okText: "Yuborish",
    body: `<div class="text-center mb-3 star-input" id="starIn">${[1, 2, 3, 4, 5].map(i => `<i class="bi bi-star-fill" data-v="${i}"></i>`).join("")}<div class="small text-body-secondary mt-1" id="starLbl">${t("Bahoni tanlang")}</div></div>
      <div class="d-flex flex-wrap gap-1 mb-2 justify-content-center">${["Vaqtida keldi", "Jamoaviy o'ynadi", "Yaxshi texnika", "Do'stona", "Kechikdi"].map(x => `<span class="chip chip-select" data-tag>${t(x)}</span>`).join("")}</div>
      <textarea class="form-control" rows="3" id="revText" placeholder="${t("Izoh (ixtiyoriy)")}"></textarea>`,
    onOk: async (el) => {
      if (!rating) { el.querySelector("#starLbl").classList.add("text-danger"); return false; }
      const tags = $$("[data-tag].active", el).map(x => x.textContent).join(", ");
      const txt = [tags, el.querySelector("#revText").value.trim()].filter(Boolean).join(". ");
      await api.reviews.create({ gameId: G.id, toId, rating, comment: txt });
      toast(t("Bahoingiz saqlandi. Rahmat!")); load();
    },
  });
  setTimeout(() => {
    const labels = ["", "Yomon", "Qoniqarsiz", "O'rtacha", "Yaxshi", "A'lo"];
    $$("#starIn i").forEach(i => {
      i.addEventListener("click", () => { rating = +i.dataset.v; $$("#starIn i").forEach(x => x.classList.toggle("on", +x.dataset.v <= rating)); $("#starLbl").textContent = t(labels[rating]); $("#starLbl").classList.remove("text-danger"); });
    });
    $$("[data-tag]").forEach(c => c.addEventListener("click", () => c.classList.toggle("active")));
  }, 100);
}

/* ---------- Chat (BroadcastChannel; backendda WebSocket bo'ladi) ---------- */
function initChat() {
  const box = $("#chatBox");
  const draw = async () => {
    const msgs = await api.chat.list(G.id);
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = msgs.length ? msgs.map(m => `<div class="msg ${m.userId === user.id ? "me" : ""}">${m.userId === user.id ? "" : avatar(m.user, "xs")}
      <div class="bubble">${m.userId === user.id ? "" : `<div class="who">${esc(m.user?.name || "?")}${m.userId === G.organizerId ? " 📣" : ""}</div>`}${esc(m.text)}<span class="time">${fmtTime(m.createdAt)}</span></div></div>`).join("")
      : `<div class="m-auto text-center small-muted"><i class="bi bi-chat-heart fs-2"></i><div>${t("Hali xabar yo'q. Birinchi bo'lib salom bering!")}</div></div>`;
    if (atBottom || box.dataset.first !== "0") { box.scrollTop = box.scrollHeight; box.dataset.first = "0"; }
  };
  draw();
  unsubscribe = api.chat.subscribe(G.id, draw);
  $("#chatForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = $("#chatInput");
    const text = inp.value; if (!text.trim()) return;
    try { inp.value = ""; await api.chat.send(G.id, text); box.dataset.first = "1"; await draw(); } catch (err) { inp.value = text; handleError(err); }
  });
}

/* ---------- Tugmalar ---------- */
function bindActions() {
  $("#shareBtn")?.addEventListener("click", () => shareDialog(location.href, `${G.sport.emoji} ${G.title} — ${fmtDate(G.startsAt)} ${fmtTime(G.startsAt)}`));
  $("#reportBtn")?.addEventListener("click", () => reportDialog("game", G.id, G.title));
  $("#joinBtn")?.addEventListener("click", () => {
    modal({
      title: `<i class="bi bi-person-plus"></i> ${t("Qo'shilish so'rovi")}`, okText: "So'rov yuborish",
      body: `<div class="d-flex gap-2 align-items-center p-2 rounded-3 mb-3" style="background:var(--st-muted-bg)">${sportIcon(G.sport, "sm")}<div class="small"><b>${esc(G.title)}</b><br>${fmtDateTime(G.startsAt)}</div></div>
        ${G.positions?.length ? `<label class="form-label small fw-semibold">${t("Qaysi pozitsiyada o'ynaysiz?")}</label><div class="d-flex flex-wrap gap-1 mb-3">${G.positions.map(p => `<span class="chip chip-select" data-pos>${esc(p)}</span>`).join("")}</div>` : ""}
        <label class="form-label small fw-semibold">${t("Tashkilotchiga xabar (ixtiyoriy)")}</label>
        <textarea class="form-control" rows="3" id="joinMsg" maxlength="300" placeholder="${t("Masalan: Salom! Hujumchi sifatida o'ynay olaman.")}"></textarea>
        ${G.price ? `<div class="form-text"><i class="bi bi-info-circle"></i> ${t("Ishtirok narxi")}: <b>${fmtPrice(G.price)}</b> — ${t("joyida to'lanadi")}</div>` : ""}`,
      onOk: async (el) => {
        const pos = $("[data-pos].active", el)?.textContent;
        const msg = [pos ? `[${pos}]` : "", el.querySelector("#joinMsg").value.trim()].filter(Boolean).join(" ");
        await api.requests.create(G.id, msg);
        toast(t("So'rov yuborildi! Tashkilotchi javobini bildirishnoma orqali olasiz."));
        load();
      },
    });
    setTimeout(() => $$("[data-pos]").forEach(c => c.addEventListener("click", () => { $$("[data-pos]").forEach(x => x.classList.remove("active")); c.classList.add("active"); })), 100);
  });
  $("#cancelReq")?.addEventListener("click", async () => { if (await confirmDialog(t("So'rovni bekor qilasizmi?"))) { await api.requests.cancel(G.myRequest.id).catch(handleError); load(); } });
  $("#leaveBtn")?.addEventListener("click", async () => { if (await confirmDialog(t("O'yindan chiqmoqchimisiz? Tashkilotchiga xabar boradi."), { danger: true, okText: "Chiqish" })) { await api.games.leave(G.id).catch(handleError); toast(t("Siz o'yindan chiqdingiz"), "secondary"); load(); } });
  $("#invAccept")?.addEventListener("click", async () => { try { await api.invitations.respond(G.myInvitation.id, true); toast(t("Taklif qabul qilindi! 🎉")); load(); } catch (e) { handleError(e); } });
  $("#invDecline")?.addEventListener("click", async () => { await api.invitations.respond(G.myInvitation.id, false).catch(handleError); toast(t("Taklif rad etildi"), "secondary"); load(); });
  $("#cancelGame")?.addEventListener("click", async (e) => { e.preventDefault(); if (await confirmDialog(t("O'yinni bekor qilasizmi? Barcha ishtirokchilarga xabar yuboriladi."), { danger: true })) { await api.games.cancel(G.id).catch(handleError); toast(t("O'yin bekor qilindi"), "warning"); load(); } });
  $("#deleteGame")?.addEventListener("click", async (e) => {
    e.preventDefault();
    if (await confirmDialog(t("E'lon butunlay o'chiriladi. Davom etasizmi?"), { danger: true, okText: "O'chirish" })) {
      try { await api.games.remove(G.id); flash(t("E'lon o'chirildi"), "secondary"); location.href = roleHome(user.role); } catch (err) { handleError(err); }
    }
  });
  $$("[data-kick]").forEach(b => b.addEventListener("click", async () => { if (await confirmDialog(t("Bu o'yinchini tarkibdan chiqarasizmi?"), { danger: true })) { await api.games.removeParticipant(G.id, b.dataset.kick).catch(handleError); load(); } }));
  $$("[data-noshow]").forEach(c => c.addEventListener("change", async () => { try { await api.games.markNoShow(G.id, c.dataset.noshow, c.checked); toast(t("Davomat saqlandi"), "secondary"); } catch (e) { handleError(e); c.checked = !c.checked; } }));
  $("#splitBtn")?.addEventListener("click", async () => {
    const r = await api.games.splitTeams(G.id);
    const team = (name, color, list, avg) => `<div class="col-md-6"><div class="p-3 rounded-3 h-100" style="background:${color}14;border:1px solid ${color}40">
      <div class="d-flex justify-content-between mb-2"><b style="color:${color}">${name}</b><span class="small">${t("O'rtacha")}: <b>${avg}</b> ★</span></div>
      ${list.map(p => `<div class="d-flex align-items-center gap-2 py-1">${avatar(p, "xs")}<span class="small flex-grow-1">${esc(p.name)}</span><span class="small text-warning">${p.rating.toFixed(1)}</span></div>`).join("")}</div></div>`;
    $("#teamsBox").innerHTML = `<div class="st-card p-3 p-md-4 mb-4 fade-in">
      <div class="d-flex justify-content-between align-items-center mb-3"><h5 class="fw-bold mb-0"><i class="bi bi-shuffle"></i> ${t("Jamoalar")}</h5><button class="btn btn-sm btn-light" id="reSplit"><i class="bi bi-arrow-repeat"></i></button></div>
      <p class="small text-body-secondary">${t("O'yinchilar reytingiga qarab ikki teng kuchli jamoaga bo'lindi.")}</p>
      <div class="row g-3">${team(t("Oq jamoa") + " ⚪", "#0e74e0", r.A, r.avgA)}${team(t("Qora jamoa") + " ⚫", "#ff7a1a", r.B, r.avgB)}</div></div>`;
    $("#reSplit").addEventListener("click", () => $("#splitBtn").click());
    $("#teamsBox").scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

load();
