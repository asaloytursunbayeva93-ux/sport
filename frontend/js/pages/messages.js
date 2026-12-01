/* Shaxsiy xabarlar: o'yinchi ↔ tashkilotchi (o'yinga qo'shilishdan oldin savol berish, kelishish) */
const user = guard();
initPage("");
let activeId = +qs("to") || null;
let gameCtx = +qs("game") || null;
let convs = [];

function dayLabel(iso) { return fmtDate(iso, { weekday: false }); }

async function loadList() {
  convs = await api.dm.conversations();
  if (activeId && !convs.some(c => c.userId === activeId)) {
    try { const u = await api.users.get(activeId); convs.unshift({ userId: u.id, user: u, last: null, unread: 0 }); } catch { activeId = null; }
  }
  drawList();
}
function drawList() {
  const q = $("#convSearch").value.trim().toLowerCase();
  const list = convs.filter(c => !q || c.user.name.toLowerCase().includes(q));
  $("#convList").innerHTML = list.length ? list.map(c => `
    <button class="dm-item ${c.userId === activeId ? "active" : ""}" data-open="${c.userId}">
      ${avatar(c.user, "sm")}
      <span class="flex-grow-1 min-w-0 text-start">
        <span class="d-flex justify-content-between gap-2"><b class="text-truncate">${esc(c.user.name)}</b><span class="small text-body-tertiary text-nowrap">${c.last ? relTime(c.last.createdAt) : ""}</span></span>
        <span class="d-flex justify-content-between gap-2 align-items-center"><span class="small text-body-secondary text-truncate">${c.last ? (c.last.fromMe ? t("Siz") + ": " : "") + esc(c.last.text) : `<i>${t("Yangi suhbat")}</i>`}</span>
        ${c.unread ? `<span class="badge rounded-pill bg-primary">${c.unread}</span>` : ""}</span>
        <span class="small">${roleChip(c.user.role)}</span>
      </span>
    </button>`).join("")
    : `<div class="p-4 text-center small-muted"><div class="fs-2">💬</div>${t("Hali xabarlar yo'q.")}<br>${t("O'yin sahifasida «Tashkilotchiga yozish» tugmasi orqali suhbat boshlang.")}</div>`;
  $$("[data-open]").forEach(b => b.addEventListener("click", () => openThread(+b.dataset.open)));
}

async function openThread(id, scroll = true) {
  if (id !== activeId) gameCtx = null;
  activeId = id;
  history.replaceState(null, "", `messages.html?to=${id}${gameCtx ? "&game=" + gameCtx : ""}`);
  $("#dmWrap").classList.add("show-thread");
  drawList();
  const th = await api.dm.thread(id).catch(handleError);
  if (!th) return;
  const o = th.user;
  $("#threadHead").innerHTML = `
    <button class="btn btn-sm btn-light d-md-none" id="backBtn" title="${t("Orqaga")}"><i class="bi bi-arrow-left"></i></button>
    ${avatar(o, "", true)}
    <div class="flex-grow-1 min-w-0"><a href="profile.html?id=${o.id}" class="fw-bold text-body text-decoration-none">${esc(o.name)}</a>
      <div class="small text-body-secondary">${roleChip(o.role)} ${o.rating ? `<i class="bi bi-star-fill text-warning"></i> ${o.rating}` : ""} · ${esc(placeLabel(districtOf(o.districtId)))}</div></div>
    ${o.phone ? `<a class="btn btn-sm btn-outline-secondary" href="tel:${esc(o.phone)}" title="${t("Qo'ng'iroq qilish")}"><i class="bi bi-telephone"></i></a>` : ""}
    ${o.telegram ? `<a class="btn btn-sm btn-outline-info" target="_blank" rel="noopener" href="https://t.me/${esc(o.telegram.replace("@", ""))}" title="Telegram"><i class="bi bi-telegram"></i></a>` : ""}`;
  $("#backBtn")?.addEventListener("click", () => { $("#dmWrap").classList.remove("show-thread"); activeId = null; history.replaceState(null, "", "messages.html"); drawList(); });
  let lastDay = "";
  const mine = th.messages.filter(m => m.fromId === user.id);
  const lastMine = mine[mine.length - 1];
  $("#threadBody").innerHTML = th.messages.length ? th.messages.map(m => {
    const d = dayLabel(m.createdAt), sep = d !== lastDay ? `<div class="text-center small text-body-tertiary my-1">${d}</div>` : "";
    lastDay = d;
    const me = m.fromId === user.id;
    return `${sep}<div class="msg ${me ? "me" : ""}"><div class="bubble">
      ${m.game ? `<a href="game.html?id=${m.game.id}" class="d-block small mb-1 ${me ? "text-white" : ""}" style="opacity:.9">${m.game.emoji || "🏅"} ${esc(m.game.title)}</a>` : ""}
      ${esc(m.text).replace(/\n/g, "<br>")}<span class="time">${fmtTime(m.createdAt)}${me && m === lastMine ? ` <i class="bi ${m.read ? "bi-check2-all" : "bi-check2"}" title="${t(m.read ? "O'qildi" : "Yuborildi")}"></i>` : ""}</span></div></div>`;
  }).join("") : `<div class="m-auto text-center small-muted"><div class="fs-1">👋</div>${t("Suhbatni boshlang — masalan, o'yin vaqti, joyi yoki narxi haqida so'rang.")}</div>`;
  if (scroll) $("#threadBody").scrollTop = $("#threadBody").scrollHeight;
  // Qaysi o'yin haqida yozilayotgani (o'yin sahifasidan kelganda)
  if (gameCtx) {
    const g = await api.games.get(gameCtx).catch(() => null);
    $("#ctxBar").innerHTML = g ? `<span class="chip chip-primary"><i class="bi bi-link-45deg"></i>${t("O'yin haqida")}: ${esc(g.title)} <button type="button" class="btn-close btn-close-sm ms-1" style="font-size:.6rem" id="ctxClose" aria-label="${t("Olib tashlash")}"></button></span>` : "";
    $("#ctxBar").classList.toggle("d-none", !g);
    $("#ctxClose")?.addEventListener("click", () => { gameCtx = null; $("#ctxBar").classList.add("d-none"); history.replaceState(null, "", `messages.html?to=${id}`); });
  } else $("#ctxBar").classList.add("d-none");
  $("#dmForm").classList.remove("d-none");
  $("#dmInput").focus();
  const c = convs.find(x => x.userId === id); if (c) { c.unread = 0; drawList(); }
  refreshDmBadge();
}

$("#dmForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const inp = $("#dmInput"), text = inp.value;
  if (!text.trim() || !activeId) return;
  inp.value = ""; autosize();
  try { await api.dm.send(activeId, text, gameCtx); gameCtx = null; await loadList(); await openThread(activeId); }
  catch (err) { inp.value = text; handleError(err); }
});
const autosize = () => { const i = $("#dmInput"); i.style.height = "auto"; i.style.height = Math.min(140, i.scrollHeight) + "px"; };
$("#dmInput").addEventListener("input", autosize);
$("#dmInput").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#dmForm").requestSubmit(); } });
$("#convSearch").addEventListener("input", drawList);

// Real vaqt: yangi xabar kelsa ro'yxat va ochiq suhbat yangilanadi
api.dm.onMessage(async () => { await loadList(); if (activeId) openThread(activeId); });

$("#threadHead").innerHTML = `<span class="small-muted">${t("Suhbatni tanlang")}</span>`;
loadList().then(() => { if (activeId) openThread(activeId); }).catch(handleError);
