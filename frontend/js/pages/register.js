/* Ro'yxatdan o'tish (2 qadamli) */
initPage("", { footer: false });
if (api.auth.current()) location.replace(roleHome(api.auth.current().role));

let role = ["player", "organizer"].includes(qs("role")) ? qs("role") : null;
const selectedSports = new Set();

function selectRole(r) {
  role = r;
  $$(".role-card").forEach(c => c.classList.toggle("active", c.dataset.role === r));
  $("#toStep2").disabled = !r;
}
$$(".role-card").forEach(c => c.addEventListener("click", () => selectRole(c.dataset.role)));
if (role) selectRole(role);

function goStep(n) {
  $("#step1").classList.toggle("d-none", n !== 1);
  $("#step2").classList.toggle("d-none", n !== 2);
  $("#s2dot").classList.toggle("bg-secondary", n !== 2);
  if (n === 2) { $("#roleBadge").innerHTML = roleChip(role); $("#name").focus(); }
}
$("#toStep2").addEventListener("click", () => goStep(2));
$("#back").addEventListener("click", (e) => { e.preventDefault(); goStep(1); });
if (role && qs("role")) goStep(2);

// Ma'lumotnomalar
$("#district").innerHTML = districtOptions(2);
$$("#level option").forEach(o => o.textContent = levelName(o.value));
$("#sports").innerHTML = api.sports.list().map(s => `<span class="chip chip-select" data-sport="${s.id}">${s.emoji} ${esc(sportName(s))}</span>`).join("");
$$("[data-sport]").forEach(c => c.addEventListener("click", () => {
  const id = +c.dataset.sport;
  selectedSports.has(id) ? selectedSports.delete(id) : selectedSports.add(id);
  c.classList.toggle("active"); $("#sportsErr").classList.add("d-none");
}));

// Parol kuchi
$("#password").addEventListener("input", () => {
  const v = $("#password").value;
  let s = 0; if (v.length >= 6) s++; if (v.length >= 10) s++; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++; if (/\d/.test(v)) s++; if (/[^A-Za-z0-9]/.test(v)) s++;
  const lv = [["#e5484d", "Juda zaif"], ["#e5484d", "Zaif"], ["#f5a524", "O'rtacha"], ["#84cc16", "Yaxshi"], ["#0f9d58", "Kuchli"], ["#0f9d58", "Juda kuchli"]][s];
  $("#pwBar").style.width = `${Math.max(8, s * 20)}%`; $("#pwBar").style.background = lv[0];
  $("#pwText").textContent = v ? t(lv[1]) : "";
});

$("#step2").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = (id) => $("#" + id).value.trim();
  const checks = {
    name: v("name").length >= 3,
    email: /^\S+@\S+\.\S+$/.test(v("email")),
    phone: !v("phone") || /^\+?998[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}$/.test(v("phone")),
    password: $("#password").value.length >= 6,
    password2: $("#password2").value === $("#password").value && $("#password2").value,
    terms: $("#terms").checked,
  };
  Object.entries(checks).forEach(([id, ok]) => $("#" + id).classList.toggle("is-invalid", !ok));
  $("#sportsErr").classList.toggle("d-none", selectedSports.size > 0);
  if (Object.values(checks).some(x => !x) || !selectedSports.size) return;

  const btn = $("#submitBtn"); btn.disabled = true; btn.innerHTML = `<span class="spinner-border spinner-border-sm"></span>`;
  try {
    const u = await api.auth.register({
      role, name: v("name"), email: v("email"), phone: v("phone"), password: $("#password").value,
      districtId: +v("district"), level: v("level"), sports: [...selectedSports],
    });
    flash(t("Muvaffaqiyatli ro'yxatdan o'tdingiz! 🎉"));
    location.href = roleHome(u.role);
  } catch (err) {
    $("#err").textContent = errText(err); $("#err").classList.remove("d-none");
    btn.disabled = false; btn.innerHTML = `${t("Ro'yxatdan o'tish")} <i class="bi bi-check-lg"></i>`;
  }
});
