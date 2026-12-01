/* Bildirishnomalar markazi */
const user = guard();
initPage("");
let filter = "all", page = 1;
const groups = { games: ["reminder", "cancelled", "updated", "new_game", "full", "left"], social: ["request", "accepted", "rejected", "invite", "review", "removed"] };

async function render() {
  let list = await api.notifications.list();
  const unread = list.filter(n => !n.read).length;
  $("#sub").textContent = t("{n} ta o'qilmagan", { n: unread });
  if (filter === "unread") list = list.filter(n => !n.read);
  if (groups[filter]) list = list.filter(n => groups[filter].includes(n.type));
  const all = list;
  list = paginate(all, page, 15, $("#pager"), (p) => { page = p; render(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  if (!all.length) $("#pager").innerHTML = "";
  // Sanalar bo'yicha guruhlash
  const byDay = {};
  list.forEach(n => { const k = fmtDate(n.createdAt, { weekday: false }); (byDay[k] ||= []).push(n); });
  $("#list").innerHTML = list.length ? Object.entries(byDay).map(([day, items]) => `
    <div class="px-3 py-2 small fw-semibold text-body-secondary" style="background:var(--st-muted-bg)">${day}</div>
    ${items.map(n => `<div class="d-flex align-items-center border-bottom">${notifItem(n, false).replace('class="d-flex', 'class="flex-grow-1 d-flex py-3')}
      <button class="btn btn-sm btn-link text-body-tertiary me-2" data-del="${n.id}" title="${t("O'chirish")}"><i class="bi bi-x-lg"></i></button></div>`).join("")}`).join("")
    : emptyState("🔕", "Bildirishnoma yo'q", filter === "unread" ? "Hammasi o'qilgan!" : "");
  $$("[data-del]").forEach(b => b.addEventListener("click", async () => { await api.notifications.remove(b.dataset.del); render(); }));
}
$$("#filter [data-f]").forEach(b => b.addEventListener("click", () => { filter = b.dataset.f; page = 1; $$("#filter .nav-link").forEach(x => x.classList.toggle("active", x === b)); render(); }));
$("#markAll").addEventListener("click", async () => { await api.notifications.markAllRead(); render(); toast(t("Hammasi o'qildi deb belgilandi"), "secondary"); });
$("#clearAll").addEventListener("click", async () => { if (await confirmDialog(t("Barcha bildirishnomalar o'chirilsinmi?"), { danger: true })) { await api.notifications.clear(); render(); } });
api.users.get(user.id).then(u => $("#tgTip").classList.toggle("d-none", !!u.telegramLinked));
api.demo.onNotification(render);
render();
