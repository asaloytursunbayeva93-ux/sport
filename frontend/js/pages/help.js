/* Yo'riqnoma, savol-javob, telefonga o'rnatish va "Ilova haqida" */
initPage("");
const helpUser = api.auth.current();

const steps = (list) => `<div class="d-grid gap-3">${list.map((s, i) => `<div class="help-step"><span class="n">${i + 1}</span><div><div class="fw-semibold">${t(s[0])}</div><div class="small text-body-secondary">${t(s[1])}</div></div></div>`).join("")}</div>`;
const card = (icon, title, body) => `<div class="st-card p-3 p-md-4 mb-3"><h5 class="fw-bold mb-3"><i class="bi ${icon} text-primary me-2"></i>${t(title)}</h5>${body}</div>`;

const SECTIONS = {
  player: () => card("bi-rocket-takeoff", "Boshlash", steps([
      ["Ro'yxatdan o'ting", "\"Ro'yxatdan o'tish\" sahifasida \"O'yinchi\" rolini tanlang, ism, email, tuman va parolni kiriting."],
      ["Profilni to'ldiring", "Sozlamalarda sport turlaringiz, darajangiz, pozitsiyangiz va bo'sh vaqtlaringizni belgilang — tavsiyalar shunga qarab tuziladi."],
      ["Barmoq izini yoqing", "Sozlamalar → Xavfsizlik bo'limida \"Barmoq izi bilan kirish\"ni yoqsangiz, keyingi safar parolsiz kirasiz."],
    ])) +
    card("bi-search", "O'yin topish va qo'shilish", steps([
      ["O'yinlarni qidiring", "Pastki menyudagi \"O'yinlar\" bo'limida sport turi, tuman, daraja, sana va narx bo'yicha filtrlang yoki xaritada ko'ring."],
      ["So'rov yuboring", "O'yin sahifasida \"Qo'shilish\" tugmasini bosing. Tashkilotchiga izoh yozishingiz mumkin."],
      ["Javobni kuting", "So'rov qabul qilinsa, sayt va Telegram orqali xabar keladi, o'yin chati ochiladi."],
      ["Savolingiz bo'lsa", "\"Tashkilotchiga yozish\" tugmasi orqali qo'shilishdan oldin ham shaxsiy xabar yuborish mumkin."],
    ])) +
    card("bi-star", "O'yindan keyin", steps([
      ["Baholang", "O'yin tugagach ishtirokchilar va tashkilotchini 1–5 ball bilan baholang."],
      ["Hisobotni ko'ring", "\"Hisobotlar\" bo'limida o'ynagan o'yinlaringiz, xarajat, reyting va ishonchlilik ko'rsatkichi jamlangan."],
    ])),
  organizer: () => card("bi-megaphone", "E'lon berish", steps([
      ["Tashkilotchi sifatida ro'yxatdan o'ting", "Ro'yxatdan o'tishda \"Tashkilotchi (jamoa)\" rolini tanlang."],
      ["Yangi e'lon yarating", "Pastki menyudagi to'q sariq \"+\" tugmasini bosing: sport turi, sarlavha, vaqt, manzil, o'yinchilar soni, daraja va narxni kiriting."],
      ["Joylashuvni belgilang", "Xaritada maydon joyini bosing — o'yinchilar masofani va yo'lni ko'radi."],
      ["Har hafta takrorlash", "\"Har hafta takrorlanadi\" belgisi qo'yilsa, o'yin tugagach keyingi haftaga avtomatik e'lon yaratiladi."],
    ])) +
    card("bi-people", "O'yinchilarni yig'ish", steps([
      ["So'rovlarni ko'rib chiqing", "Bosh sahifa yoki \"Kelgan so'rovlar\" bo'limida so'rovchining reytingi va ishonchliligini ko'rib, qabul yoki rad eting."],
      ["O'zingiz taklif qiling", "\"O'yinchilar\" katalogida sport turi, daraja, tuman va pozitsiya bo'yicha qidirib, \"Taklif\" tugmasini bosing."],
      ["Jamoalarga bo'ling", "O'yin sahifasidagi \"Jamoalarga bo'lish\" tugmasi o'yinchilarni darajasiga qarab teng ikki jamoaga ajratadi."],
      ["Kelmaganlarni belgilang", "O'yindan keyin kelmagan ishtirokchini belgilang — bu uning ishonchlilik ko'rsatkichiga ta'sir qiladi."],
    ])) +
    card("bi-bar-chart-line", "Hisobotlar", `<p class="small text-body-secondary mb-0">${t("\"Hisobotlar\" bo'limida e'lonlar soni, ishtirokchilar, to'lish darajasi, so'rovlar holati va yig'ilgan ishtirok haqi ko'rsatiladi. Jadvalni CSV faylga yuklab olish yoki PDF sifatida chop etish mumkin.")}</p>`),
  admin: () => card("bi-shield-check", "Administrator vazifalari", steps([
      ["Kirish", "Administrator akkaunti tizimda oldindan yaratilgan, ro'yxatdan o'tishda tanlab bo'lmaydi."],
      ["Foydalanuvchilar", "\"Foydalanuvchilar\" bo'limida qidirish, bloklash, blokdan chiqarish va o'chirish mumkin."],
      ["Shikoyatlar", "\"Shikoyatlar\" bo'limida foydalanuvchi yoki e'lon ustidan kelgan shikoyatlarni ko'rib chiqing: bloklash, e'lonni o'chirish yoki rad etish."],
      ["Sport turlari", "Yangi sport turini, uning belgisi, rangi va pozitsiyalarini qo'shish yoki tahrirlash mumkin."],
      ["Hisobotlar", "Platforma bo'yicha ro'yxatdan o'tishlar, e'lonlar, sport turlari va tumanlar statistikasi; CSV va PDF."],
    ])),
  faq: () => card("bi-question-circle", "Ko'p beriladigan savollar", `<div class="accordion accordion-flush" id="faq">${[
      ["Platformadan foydalanish pullikmi?", "Yo'q, platforma bepul. Ishtirok narxini (maydon ijarasi) tashkilotchi belgilaydi va o'yinda to'lanadi."],
      ["Barmoq izi bilan qanday kiraman?", "Avval parol bilan kiring, so'ng Sozlamalar → Xavfsizlik bo'limida \"Ushbu qurilmani qo'shish\"ni bosing. Keyingi safar kirish sahifasida \"Barmoq izi bilan kirish\" tugmasi chiqadi. Barmoq izingiz qurilmadan chiqmaydi — serverda faqat ochiq kalit saqlanadi."],
      ["Telegram bildirishnomalarini qanday ulayman?", "Sozlamalar → Telegram bot bo'limida \"Botni ulash\" tugmasini bosing va botda START ni bosing."],
      ["Parolimni unutdim", "Kirish sahifasida \"Parolni unutdingizmi?\" havolasini bosing — emailingizga tiklash havolasi yuboriladi."],
      ["Nega so'rovim rad etildi?", "Tashkilotchi daraja, pozitsiya yoki joy yetishmasligi sababli rad etishi mumkin. Boshqa mos o'yinlarni \"Siz uchun\" bo'limida ko'ring."],
      ["Ishonchlilik ko'rsatkichi nima?", "Qatnashishga rozi bo'lgan o'yinlaringizning nechtasiga haqiqatda kelganingizni ko'rsatadi. Kelmaslik uni kamaytiradi."],
    ].map((q, i) => `<div class="accordion-item"><h3 class="accordion-header"><button class="accordion-button ${i ? "collapsed" : ""} fw-semibold" type="button" data-bs-toggle="collapse" data-bs-target="#q${i}">${t(q[0])}</button></h3>
      <div id="q${i}" class="accordion-collapse collapse ${i ? "" : "show"}" data-bs-parent="#faq"><div class="accordion-body small text-body-secondary">${t(q[1])}</div></div></div>`).join("")}</div>`),
  install: () => card("bi-phone", "Ilovani telefonga o'rnatish", `
      <p class="small text-body-secondary">${t("SportTop'ni telefon bosh ekraniga ilova kabi qo'shish mumkin: u to'liq ekranda ochiladi va tezroq ishlaydi.")}</p>
      <button class="btn btn-primary mb-3 d-none" id="installNow"><i class="bi bi-download"></i> ${t("Hozir o'rnatish")}</button>
      <div class="row g-3">
        <div class="col-md-6"><div class="st-card p-3 h-100"><div class="fw-bold mb-2"><i class="bi bi-android2 text-success"></i> Android (Chrome)</div>${steps([["Menyuni oching", "Brauzerning yuqori o'ng burchagidagi ⋮ belgisini bosing."], ["Ilovani o'rnating", "\"Ilovani o'rnatish\" yoki \"Bosh ekranga qo'shish\" bandini tanlang."]])}</div></div>
        <div class="col-md-6"><div class="st-card p-3 h-100"><div class="fw-bold mb-2"><i class="bi bi-apple"></i> iPhone (Safari)</div>${steps([["Ulashish tugmasi", "Pastdagi ulashish belgisini (kvadrat va strelka) bosing."], ["Bosh ekranga", "\"Bosh ekranga qo'shish\" (Add to Home Screen) ni tanlang."]])}</div></div>
      </div>`),
  about: () => card("bi-info-circle", "Ilova haqida", `
      <div class="d-flex align-items-center gap-3 mb-3"><span class="st-brand fs-3"><span class="logo"><i class="bi bi-trophy-fill"></i></span>Sport<span class="accent">Top</span></span><span class="chip chip-primary">v${APP_VERSION}</span></div>
      <p>${t("SportTop — sport jamoasi va o'yinchi topish platformasi. Tashkilotchilar o'yin e'lonini joylaydi va o'yinchi yig'adi, o'yinchilar esa yaqin atrofdagi mos o'yinni topib qo'shiladi.")}</p>
      <div class="row g-2 small mb-3">
        ${[["bi-geo-alt", "Hududlar", "Toshkent shahri va Namangan viloyati"], ["bi-dribbble", "Sport turlari", "Futbol, mini-futbol, basketbol, voleybol, tennis va boshqalar"],
           ["bi-translate", "Tillar", "O'zbekcha, ruscha, inglizcha"], ["bi-shield-lock", "Xavfsizlik", "Shifrlangan parol, JWT token, barmoq izi (WebAuthn)"],
           ["bi-broadcast", "Real vaqt", "Chat va bildirishnomalar (WebSocket), Telegram bot"], ["bi-code-slash", "Texnologiyalar", "HTML5, Bootstrap 5, JavaScript, Python FastAPI, PostgreSQL"]]
          .map(x => `<div class="col-md-6"><div class="d-flex gap-2 p-2 rounded-3" style="background:var(--st-muted-bg)"><i class="bi ${x[0]} text-primary"></i><div><b>${t(x[1])}:</b> ${t(x[2])}</div></div></div>`).join("")}
      </div>
      <div class="small text-body-secondary">${t("Kurs loyihasi: \"Web tizimlar\" fani, Namangan davlat texnika universiteti, 2026-yil.")}</div>
      <div class="small text-body-secondary mt-1"><i class="bi bi-envelope me-1"></i>info@sporttop.uz</div>`),
};

function show(key) {
  if (!SECTIONS[key]) key = helpUser?.role || "player";
  $$("#helpTabs [data-h]").forEach(b => { const on = b.dataset.h === key; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); });
  $("#helpBody").innerHTML = SECTIONS[key]();
  applyI18n($("#helpBody"));
  const ib = $("#installNow");
  if (ib) { const upd = () => ib.classList.toggle("d-none", !window.__installPrompt); upd(); document.addEventListener("installready", upd);
    ib.onclick = () => { window.__installPrompt?.prompt(); window.__installPrompt = null; ib.classList.add("d-none"); }; }
}
$$("#helpTabs [data-h]").forEach(b => b.addEventListener("click", () => { history.replaceState(null, "", "#" + b.dataset.h); show(b.dataset.h); }));
window.addEventListener("hashchange", () => show(location.hash.slice(1)));
// Admin bo'lmaganlarga admin yo'riqnomasi ko'rsatilmaydi
if (helpUser?.role !== "admin") $("#helpTabs [data-h=admin]").remove();
show(location.hash.slice(1));
