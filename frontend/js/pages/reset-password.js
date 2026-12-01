/* Parolni tiklash: emailga yuborilgan havola orqali ochiladi (reset-password.html?token=...) */
initPage("", { footer: false });
const tokenParam = qs("token");
if (!tokenParam || !api.auth.confirmReset) {
  $("#resetForm").innerHTML = `<div class="alert alert-warning small mb-0">${t(api.auth.confirmReset ? "Havola noto'g'ri yoki to'liq emas. Kirish sahifasida qaytadan so'rov yuboring." : "Parolni tiklash faqat backend ulangan rejimda ishlaydi.")}</div>`;
}
$("#resetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const a = $("#pw1").value, b = $("#pw2").value;
  $("#pw2").classList.toggle("is-invalid", a !== b);
  if (a !== b) return;
  const btn = $("#submitBtn"); btn.disabled = true; $("#err").classList.add("d-none");
  try {
    const u = await api.auth.confirmReset(tokenParam, a);
    flash(t("Parol yangilandi"));
    location.href = roleHome(u.role);
  } catch (err) { $("#err").textContent = errText(err); $("#err").classList.remove("d-none"); btn.disabled = false; }
});
