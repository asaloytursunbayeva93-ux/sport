/* Kirish sahifasi */
initPage("", { footer: false });

if (api.auth.current()) location.replace(roleHome(api.auth.current().role));

const next = qs("next");
async function doLogin(email, password) {
  const btn = $("#submitBtn"); const err = $("#err");
  err.classList.add("d-none");
  btn.disabled = true; btn.innerHTML = `<span class="spinner-border spinner-border-sm"></span> ${t("Tekshirilmoqda...")}`;
  try {
    const u = await api.auth.login(email, password);
    await offerPasskey(u);
    flash(t("Xush kelibsiz, {name}!", { name: u.name.split(" ")[0] }));
    location.href = next && !next.startsWith("http") ? next : roleHome(u.role);
  } catch (e) {
    err.textContent = errText(e); err.classList.remove("d-none");
    btn.disabled = false; btn.innerHTML = `${t("Kirish")} <i class="bi bi-arrow-right"></i>`;
  }
}

$("#loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("#email").value.trim(), pw = $("#password").value;
  $("#email").classList.toggle("is-invalid", !/^\S+@\S+\.\S+$/.test(email));
  $("#password").classList.toggle("is-invalid", !pw);
  if (!email || !pw) return;
  doLogin(email, pw);
});
$$(".demo-acc").forEach(c => c.addEventListener("click", () => {
  $("#email").value = c.dataset.email; $("#password").value = c.dataset.pw;
  doLogin(c.dataset.email, c.dataset.pw);
}));
$("#togglePw").addEventListener("click", () => {
  const p = $("#password"); p.type = p.type === "password" ? "text" : "password";
  $("#togglePw i").className = p.type === "password" ? "bi bi-eye" : "bi bi-eye-slash";
});
$("#forgot").addEventListener("click", (e) => {
  e.preventDefault();
  modal({
    title: t("Parolni tiklash"), okText: "Havola yuborish",
    body: `<p class="small-muted">${t("Emailingizni kiriting — parolni tiklash havolasini yuboramiz.")}</p><input type="email" class="form-control" id="resetEmail" value="${esc($("#email").value)}" placeholder="email@misol.uz">`,
    onOk: async (el) => {
      const v = el.querySelector("#resetEmail").value;
      if (!/^\S+@\S+\.\S+$/.test(v)) { el.querySelector("#resetEmail").classList.add("is-invalid"); return false; }
      await api.auth.resetPassword(v);
      toast(window.SPORTTOP_API ? t("Agar bu email ro'yxatdan o'tgan bo'lsa, havola yuborildi. Pochtangizni tekshiring.") : t("Havola emailingizga yuborildi (demo)"));
    },
  });
});

/* ---------- Barmoq izi / Face ID ---------- */
const goHome = (u) => { flash(t("Xush kelibsiz, {name}!", { name: u.name.split(" ")[0] })); location.href = next && !next.startsWith("http") ? next : roleHome(u.role); };
if (Passkey.supported()) {
  const pb = $("#passkeyBtn");
  pb.classList.remove("d-none");
  if (Passkey.remembered()) { pb.classList.replace("btn-outline-primary", "btn-primary"); $("#submitBtn").classList.replace("btn-primary", "btn-outline-primary"); }
  pb.addEventListener("click", async () => {
    const err = $("#err"); err.classList.add("d-none");
    pb.disabled = true;
    try { goHome(await api.passkey.login($("#email").value.trim())); }
    catch (e) { err.textContent = errText(e); err.classList.remove("d-none"); pb.disabled = false; }
  });
}
// Parol bilan kirgandan keyin: qurilmada barmoq izi skaneri bo'lsa, uni yoqishni taklif qilish (bir marta)
async function offerPasskey(u) {
  try {
    if (Passkey.remembered() || localStorage.getItem("sporttop_passkey_skip_" + u.id) || !(await Passkey.platform())) return;
    const ok = await modal({
      title: `<i class="bi bi-fingerprint text-primary"></i> ${t("Barmoq izi bilan kirish")}`, okText: "Yoqish", cancelText: "Keyinroq",
      body: `<p class="mb-2">${t("Keyingi safar parol kiritmasdan, barmoq izi yoki Face ID bilan kirishni xohlaysizmi?")}</p><div class="small text-body-secondary">${t("Barmoq izingiz qurilmadan chiqmaydi — saytga faqat xavfsiz kalit yuboriladi.")}</div>`,
      onOk: async () => { await api.passkey.register(); toast(t("Barmoq izi bilan kirish yoqildi")); },
    });
    if (!ok) localStorage.setItem("sporttop_passkey_skip_" + u.id, "1");
  } catch { /* taklif ixtiyoriy — xato kirishga to'sqinlik qilmasin */ }
}
