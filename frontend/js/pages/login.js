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
