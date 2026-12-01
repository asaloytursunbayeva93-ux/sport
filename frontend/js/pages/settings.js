/* Sozlamalar: profil, bo'sh vaqt, Telegram, xavfsizlik, ko'rinish */
const user = guard();
initPage("");
let U = null, avail = {};
const sports = api.sports.list();
const selSports = new Set();

// Rolga mos bo'lmagan bo'limlarni yashirish
$$("[data-role]").forEach(el => { if (!el.dataset.role.split(",").includes(user.role)) el.remove(); });

/* ---------- Tablar (URL hash bilan) ---------- */
function showTab(name) {
  if (!$(`[data-pane="${name}"]`)) name = "profile";
  $$("[data-pane]").forEach(p => p.classList.toggle("d-none", p.dataset.pane !== name));
  $$("#tabs [data-tab]").forEach(a => a.classList.toggle("active", a.dataset.tab === name));
}
$$("#tabs [data-tab]").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", "#" + a.dataset.tab); showTab(a.dataset.tab); }));
showTab(location.hash.slice(1) || "profile");

/* ---------- Profil ---------- */
async function loadProfile() {
  U = await api.users.get(user.id);
  $("#avatarRow").innerHTML = `${avatar(U, "xl")}<div><div class="fw-bold">${esc(U.name)}</div><div class="small text-body-secondary mb-2">${roleChip(U.role)}</div>
    <div class="d-flex gap-2 flex-wrap">
      <label class="btn btn-sm btn-outline-primary mb-0"><i class="bi bi-camera"></i> ${t(U.avatar ? "Rasmni almashtirish" : "Rasm yuklash")}<input type="file" accept="image/*" id="avatarFile" class="d-none"></label>
      ${U.avatar ? `<button type="button" class="btn btn-sm btn-light text-danger" id="avatarRemove"><i class="bi bi-trash"></i> ${t("O'chirish")}</button>` : ""}
    </div>
    <div class="form-text">${t("JPG yoki PNG, avtomatik kichraytiriladi")}</div>
    ${U.role !== "admin" ? `<a href="profile.html?id=${U.id}" class="small">${t("Ommaviy profilni ko'rish")} →</a>` : ""}</div>`;
  $("#avatarFile").addEventListener("change", async (e) => {
    try { const img = await readImage(e.target.files[0], 256, 0.82); await api.users.update(user.id, { avatar: img }); toast(t("Rasm saqlandi")); refreshNavAvatar(); loadProfile(); }
    catch (err) { handleError(err); }
  });
  $("#avatarRemove")?.addEventListener("click", async () => { await api.users.update(user.id, { avatar: null }); toast(t("Rasm o'chirildi"), "secondary"); refreshNavAvatar(); loadProfile(); });
  $("#name").value = U.name; $("#email").value = U.email; $("#phone").value = U.phone || "";
  $("#district").innerHTML = districtOptions(U.districtId);
  if ($("#bio")) {
    $("#bio").value = U.bio || "";
    U.sports.forEach(id => selSports.add(id));
    $("#sports").innerHTML = sports.map(s => `<span class="chip chip-select ${selSports.has(s.id) ? "active" : ""}" data-sport="${s.id}">${s.emoji} ${esc(sportName(s))}</span>`).join("");
    $$("[data-sport]").forEach(c => c.addEventListener("click", () => { const id = +c.dataset.sport; selSports.has(id) ? selSports.delete(id) : selSports.add(id); c.classList.toggle("active"); }));
    $("#level").innerHTML = ["beginner", "intermediate", "pro"].map(l => `<option value="${l}">${esc(levelName(l))}</option>`).join(""); $("#level").value = U.level;
  }
  if ($("#position")) {
    $("#position").value = U.position || "";
    $("#posList").innerHTML = [...new Set(sports.flatMap(s => s.positions || []))].map(p => `<option value="${esc(p)}">`).join("");
  }
  avail = JSON.parse(JSON.stringify(U.availability || {}));
  if ($("#availGrid")) drawAvail();
  if ($("#tgPane")) drawTelegram();
}
$("#profileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#name").value.trim(), email = $("#email").value.trim();
  $("#name").classList.toggle("is-invalid", name.length < 3);
  $("#email").classList.toggle("is-invalid", !/^\S+@\S+\.\S+$/.test(email));
  if (name.length < 3 || !/^\S+@\S+\.\S+$/.test(email)) return;
  if ($("#sports") && !selSports.size) { toast(t("Kamida bitta sport turini tanlang"), "warning"); return; }
  const patch = { name, email, phone: $("#phone").value.trim(), districtId: +$("#district").value };
  if ($("#bio")) Object.assign(patch, { bio: $("#bio").value.trim(), sports: [...selSports], level: $("#level").value });
  if ($("#position")) patch.position = $("#position").value.trim();
  try { await api.users.update(user.id, patch); toast(t("Profil saqlandi")); loadProfile(); } catch (err) { handleError(err); }
});

function refreshNavAvatar() { const nav = $(".st-navbar"); if (nav) { nav.remove(); renderNavbar(""); applyI18n($(".st-navbar")); } }

/* ---------- Bo'sh vaqt jadvali ---------- */
function drawAvail() {
  $("#availGrid").innerHTML = ["", ...DAY_NAMES[LANG]].map(d => `<div class="hd">${d}</div>`).join("") +
    TIME_SLOTS.map(s => `<div class="slot-lbl">${s[LANG] || s.uz}<br><span class="small text-body-tertiary">${s.range[0]}–${s.range[1]}</span></div>` +
      DAYS.map(d => `<div class="avail-cell ${(avail[d] || []).includes(s.key) ? "on" : ""}" data-d="${d}" data-s="${s.key}"></div>`).join("")).join("");
  $$(".avail-cell[data-d]").forEach(c => c.addEventListener("click", () => {
    const arr = avail[c.dataset.d] ||= [];
    const i = arr.indexOf(c.dataset.s); i >= 0 ? arr.splice(i, 1) : arr.push(c.dataset.s);
    c.classList.toggle("on"); countAvail();
  }));
  countAvail();
}
function countAvail() { $("#availCount").textContent = t("{n} ta vaqt oralig'i tanlangan", { n: Object.values(avail).flat().length }); }
$$("[data-preset]").forEach(b => b.addEventListener("click", () => {
  const p = b.dataset.preset;
  DAYS.forEach((d, i) => {
    avail[d] = p === "all" ? TIME_SLOTS.map(s => s.key) : p === "none" ? [] : p === "evenings" ? (i < 5 ? ["evening"] : avail[d] || []) : (i >= 5 ? TIME_SLOTS.map(s => s.key) : avail[d] || []);
  });
  drawAvail();
}));
$("#saveAvail")?.addEventListener("click", async () => { try { await api.users.update(user.id, { availability: avail }); toast(t("Jadval saqlandi — tavsiyalar yangilandi")); } catch (e) { handleError(e); } });

/* ---------- Telegram ---------- */
let tgPoll = null;
async function drawTelegram() {
  const linked = U.telegramLinked;
  const info = linked ? {} : await api.users.telegramInfo().catch(() => ({}));
  $("#tgPane").innerHTML = `
    <div class="d-flex gap-3 align-items-center mb-3"><div class="kpi p-0"><div class="ic ic-blue" style="width:56px;height:56px;font-size:1.8rem"><i class="bi bi-telegram"></i></div></div>
      <div><h5 class="fw-bold mb-0">${t("Telegram bot")}</h5><div class="small">${linked ? `<span class="text-primary fw-semibold"><i class="bi bi-check-circle-fill"></i> ${t("Ulangan")}</span>` : `<span class="text-body-secondary">${t("Ulanmagan")}</span>`}</div></div></div>
    <p class="small-muted">${t("Bot orqali quyidagi xabarlarni darhol olasiz:")}</p>
    <ul class="small mb-4">
      <li>${t("Yangi qo'shilish so'rovlari (tashkilotchi uchun)")}</li><li>${t("So'rov qabul qilindi / rad etildi")}</li>
      <li>${t("O'yinga takliflar")}</li><li>${t("O'yindan 2 soat oldin eslatma")}</li><li>${t("O'yin bekor qilinsa yoki vaqti o'zgarsa")}</li>
    </ul>
    ${linked ? `
      <div class="p-3 rounded-3 mb-3" style="background:var(--st-muted-bg)"><div class="small text-body-secondary">${t("Bog'langan akkaunt")}</div><div class="fw-semibold">${esc(U.telegram || "—")}</div></div>
      <button class="btn btn-outline-danger" id="tgUnlink"><i class="bi bi-x-circle"></i> ${t("Botni uzish")}</button>`
    : info.botEnabled ? `
      <ol class="small mb-3"><li>${t("Quyidagi tugmani bosing — bot ochiladi")}</li><li>${t("Botda START tugmasini bosing")}</li><li>${t("Bot akkauntingizni avtomatik bog'laydi")}</li></ol>
      <a class="btn btn-info text-white" id="tgOpen" target="_blank" rel="noopener" href="${esc(info.url)}"><i class="bi bi-telegram"></i> ${t("Botni ulash")}</a>
      <div class="form-text d-none" id="tgWait"><span class="spinner-border spinner-border-sm"></span> ${t("Telegram'da START bosilishini kutyapmiz...")}</div>`
    : `<div class="mb-3"><label class="form-label fw-semibold" for="tgUser">${t("Telegram username")}</label><input class="form-control" id="tgUser" placeholder="@username" value="${esc(U.telegram || "")}" style="max-width:300px"></div>
      <button class="btn btn-info text-white" id="tgDemo"><i class="bi bi-telegram"></i> ${t("Botni ulash")}</button>
      <div class="form-text">${t("Demo rejim: bot tokeni sozlanmagan, ulanish avtomatik tasdiqlanadi.")}</div>`}`;
  // Haqiqiy bot: foydalanuvchi Telegram'da START bosguncha holatni tekshirib turamiz
  $("#tgOpen")?.addEventListener("click", () => {
    $("#tgWait").classList.remove("d-none");
    clearInterval(tgPoll);
    let tries = 0;
    tgPoll = setInterval(async () => {
      const fresh = await api.users.get(user.id).catch(() => null);
      if (fresh?.telegramLinked) { clearInterval(tgPoll); toast(t("Telegram bot ulandi! ✅")); loadProfile(); }
      if (++tries > 60) clearInterval(tgPoll);
    }, 3000);
  });
  $("#tgDemo")?.addEventListener("click", async () => {
    try {
      const tg = $("#tgUser").value.trim();
      if (tg) await api.users.update(user.id, { telegram: tg.startsWith("@") ? tg : "@" + tg });
      await api.users.linkTelegram(true); toast(t("Telegram bot ulandi! ✅")); loadProfile();
    } catch (e) { handleError(e); }
  });
  $("#tgUnlink")?.addEventListener("click", async () => { await api.users.linkTelegram(false); toast(t("Bot uzildi"), "secondary"); loadProfile(); });
}

/* ---------- Xavfsizlik ---------- */
$("#pwForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ok = $("#newPw").value === $("#newPw2").value;
  $("#newPw2").classList.toggle("is-invalid", !ok); if (!ok) return;
  try { await api.auth.changePassword($("#oldPw").value, $("#newPw").value); toast(t("Parol yangilandi")); e.target.reset(); } catch (err) { handleError(err); }
});

/* ---------- Ko'rinish ---------- */
function markAppearance() {
  $$("[data-theme]").forEach(c => c.classList.toggle("active", c.dataset.theme === document.documentElement.dataset.bsTheme));
  $$("[data-lang]").forEach(c => c.classList.toggle("active", c.dataset.lang === LANG));
}
$$("[data-theme]").forEach(c => c.addEventListener("click", () => { setTheme(c.dataset.theme); markAppearance(); }));
$$("[data-lang]").forEach(c => c.addEventListener("click", () => { if (c.dataset.lang !== LANG) { api.users.update(user.id, { lang: c.dataset.lang }).catch(() => {}); setLang(c.dataset.lang); } }));
markAppearance();

let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredPrompt = e; });
$("#installBtn").addEventListener("click", async () => {
  if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; }
  else $("#installHint").classList.remove("d-none");
});

loadProfile().catch(handleError);

/* ---------- Barmoq izi (WebAuthn) qurilmalari ---------- */
async function passkeys() {
  if (!Passkey.supported()) { $("#pkUnsupported").classList.remove("d-none"); $("#pkAdd").disabled = true; return; }
  const list = await api.passkey.list().catch(() => []);
  $("#pkList").innerHTML = list.length ? `<div class="border rounded-3">${list.map(p => `<div class="list-row">
      <div class="ic-green rounded-3 d-grid" style="width:40px;height:40px;place-items:center"><i class="bi bi-fingerprint fs-5"></i></div>
      <div class="flex-grow-1 min-w-0"><div class="fw-semibold text-truncate">${esc(p.name)}</div><div class="small text-body-secondary">${t("Qo'shilgan")}: ${fmtShort(p.createdAt)}${p.lastUsedAt ? " · " + t("Oxirgi kirish") + ": " + relTime(p.lastUsedAt) : ""}</div></div>
      <button class="btn btn-sm btn-outline-danger" data-pkdel="${p.id}" title="${t("O'chirish")}"><i class="bi bi-trash"></i></button></div>`).join("")}</div>`
    : `<div class="small text-body-secondary">${t("Hozircha qurilma qo'shilmagan.")}</div>`;
  $$("[data-pkdel]").forEach(b => b.addEventListener("click", async () => {
    if (!(await confirmDialog(t("Bu qurilmadan barmoq izi bilan kirish o'chirilsinmi?"), { danger: true }))) return;
    await api.passkey.remove(b.dataset.pkdel); if (list.length === 1) Passkey.forget();
    toast(t("Qurilma o'chirildi"), "secondary"); passkeys();
  }));
}
$("#pkAdd").addEventListener("click", async () => {
  const b = $("#pkAdd"); b.disabled = true;
  try { await api.passkey.register(); toast(t("Barmoq izi bilan kirish yoqildi")); passkeys(); }
  catch (e) { handleError(e); }
  finally { b.disabled = false; }
});
passkeys();
