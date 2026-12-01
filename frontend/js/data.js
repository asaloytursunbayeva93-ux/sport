/* =========================================================
   SportTop — ma'lumotnomalar va demo ma'lumotlar generatori
   Backend ulanganda bu fayl faqat ma'lumotnomalar (sport
   turlari, tumanlar) uchun qoladi; seed backendga ko'chadi.
   ========================================================= */

const SPORTS = [
  { id: 1, key: "football",   name: { uz: "Futbol",        ru: "Футбол",          en: "Football" },     emoji: "⚽", color: "#16a34a",
    positions: ["Darvozabon", "Himoyachi", "Yarim himoyachi", "Hujumchi"] },
  { id: 2, key: "futsal",     name: { uz: "Mini-futbol",   ru: "Мини-футбол",     en: "Futsal" },       emoji: "🥅", color: "#0d9488",
    positions: ["Darvozabon", "Himoyachi", "Universal", "Hujumchi"] },
  { id: 3, key: "basketball", name: { uz: "Basketbol",     ru: "Баскетбол",       en: "Basketball" },   emoji: "🏀", color: "#f97316",
    positions: ["Rozigrishchi", "Hujumchi", "Markaziy"] },
  { id: 4, key: "volleyball", name: { uz: "Voleybol",      ru: "Волейбол",        en: "Volleyball" },   emoji: "🏐", color: "#ca8a04",
    positions: ["Bog'lovchi", "Hujumchi", "Blokchi", "Libero"] },
  { id: 5, key: "tennis",     name: { uz: "Tennis",        ru: "Теннис",          en: "Tennis" },       emoji: "🎾", color: "#65a30d", positions: [] },
  { id: 6, key: "pingpong",   name: { uz: "Stol tennisi",  ru: "Настольный теннис", en: "Table tennis" }, emoji: "🏓", color: "#dc2626", positions: [] },
  { id: 7, key: "badminton",  name: { uz: "Badminton",     ru: "Бадминтон",       en: "Badminton" },    emoji: "🏸", color: "#7c3aed", positions: [] },
  { id: 8, key: "running",    name: { uz: "Yugurish",      ru: "Бег",             en: "Running" },      emoji: "🏃", color: "#0284c7", positions: [] },
  { id: 9, key: "chess",      name: { uz: "Shaxmat",       ru: "Шахматы",         en: "Chess" },        emoji: "♟️", color: "#475569", positions: [] },
];

const DISTRICTS = [
  { id: 1,  name: "Bektemir",        lat: 41.2090, lng: 69.3340, region: "toshkent" },
  { id: 2,  name: "Chilonzor",       lat: 41.2750, lng: 69.2040, region: "toshkent" },
  { id: 3,  name: "Mirobod",         lat: 41.2870, lng: 69.2810, region: "toshkent" },
  { id: 4,  name: "Mirzo Ulug'bek",  lat: 41.3380, lng: 69.3350, region: "toshkent" },
  { id: 5,  name: "Olmazor",         lat: 41.3460, lng: 69.2150, region: "toshkent" },
  { id: 6,  name: "Sergeli",         lat: 41.2270, lng: 69.2220, region: "toshkent" },
  { id: 7,  name: "Shayxontohur",    lat: 41.3180, lng: 69.2290, region: "toshkent" },
  { id: 8,  name: "Uchtepa",         lat: 41.2900, lng: 69.1700, region: "toshkent" },
  { id: 9,  name: "Yakkasaroy",      lat: 41.2850, lng: 69.2550, region: "toshkent" },
  { id: 10, name: "Yashnobod",       lat: 41.2900, lng: 69.3400, region: "toshkent" },
  { id: 11, name: "Yunusobod",       lat: 41.3650, lng: 69.2850, region: "toshkent" },
  { id: 12, name: "Yangihayot",      lat: 41.2050, lng: 69.1800, region: "toshkent" },
  // Namangan viloyati
  { id: 13, name: "Namangan shahri", lat: 41.0011, lng: 71.6683, region: "namangan" },
  { id: 14, name: "Chortoq", lat: 41.0690, lng: 71.8230, region: "namangan" },
  { id: 15, name: "Chust", lat: 41.0030, lng: 71.2370, region: "namangan" },
  { id: 16, name: "Kosonsoy", lat: 41.2570, lng: 71.5470, region: "namangan" },
  { id: 17, name: "Mingbuloq", lat: 40.8633, lng: 71.4597, region: "namangan" },
  { id: 18, name: "Namangan tumani", lat: 40.9233, lng: 71.5719, region: "namangan" },
  { id: 19, name: "Norin", lat: 40.9061, lng: 72.1194, region: "namangan" },
  { id: 20, name: "Pop", lat: 40.8740, lng: 71.1090, region: "namangan" },
  { id: 21, name: "To'raqo'rg'on", lat: 41.0000, lng: 71.5158, region: "namangan" },
  { id: 22, name: "Uchqo'rg'on", lat: 41.1150, lng: 72.0810, region: "namangan" },
  { id: 23, name: "Uychi", lat: 41.0810, lng: 71.9200, region: "namangan" },
  { id: 24, name: "Yangiqo'rg'on", lat: 41.1900, lng: 71.7300, region: "namangan" },
];
const REGIONS = [
  { key: "toshkent", name: { uz: "Toshkent shahri", ru: "г. Ташкент", en: "Tashkent city" }, lat: 41.3111, lng: 69.2797, zoom: 11 },
  { key: "namangan", name: { uz: "Namangan viloyati", ru: "Наманганская область", en: "Namangan region" }, lat: 41.0011, lng: 71.6683, zoom: 10 },
];

const LEVELS = {
  beginner:     { uz: "Boshlang'ich", ru: "Начальный",   en: "Beginner",     cls: "chip-info" },
  intermediate: { uz: "O'rta",        ru: "Средний",     en: "Intermediate", cls: "chip-accent" },
  pro:          { uz: "Professional", ru: "Профи",       en: "Pro",          cls: "chip-danger" },
  any:          { uz: "Har qanday",   ru: "Любой",       en: "Any level",    cls: "" },
};

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_NAMES = {
  uz: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"],
  ru: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};
const TIME_SLOTS = [
  { key: "morning",   uz: "Ertalab",  ru: "Утро",   en: "Morning",   range: [6, 12] },
  { key: "afternoon", uz: "Kunduzi",  ru: "День",   en: "Afternoon", range: [12, 17] },
  { key: "evening",   uz: "Kechqurun", ru: "Вечер", en: "Evening",   range: [17, 23] },
];

const AVATAR_COLORS = ["#0a7f47", "#c2410c", "#0369a1", "#7c3aed", "#be185d", "#0f766e", "#a16207", "#b91c1c", "#4f46e5", "#475569"];

/* ---------- Demo ma'lumotlar generatori ---------- */
function buildSeed() {
  // Takrorlanuvchi tasodifiy sonlar (har safar bir xil natija)
  let s = 20261121;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const between = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const sample = (arr, n) => { const c = [...arr]; const out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; };

  const now = new Date();
  const iso = (d) => d.toISOString();
  const dayOffset = (n, h = 18, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d; };

  const firstNames = ["Jasur", "Bekzod", "Sardor", "Aziz", "Otabek", "Sherzod", "Dilshod", "Javohir", "Ulug'bek", "Shoxrux", "Islom", "Akmal",
    "Madina", "Dilnoza", "Sevara", "Nodira", "Kamola", "Zarina", "Abdulloh", "Muhammadali", "Bobur", "Temur", "Asilbek", "Farrux", "Nilufar", "Rustam"];
  const lastNames = ["Karimov", "Toshmatov", "Rahimov", "Yusupov", "Ergashev", "Aliyev", "Qodirov", "Saidov", "Nazarov", "Xolmatov", "Abdullayev", "Mirzayev"];
  const female = new Set(["Madina", "Dilnoza", "Sevara", "Nodira", "Kamola", "Zarina", "Nilufar"]);
  const fullName = (f) => {
    let l = pick(lastNames);
    if (female.has(f)) l = l.replace(/ov$/, "ova").replace(/ev$/, "eva").replace(/yev$/, "yeva");
    return `${f} ${l}`;
  };
  const randAvail = () => {
    const a = {};
    DAYS.forEach((d, i) => {
      a[d] = [];
      if (i >= 5) { if (rnd() > .25) a[d].push("morning"); if (rnd() > .3) a[d].push("afternoon"); }
      if (rnd() > .35) a[d].push("evening");
    });
    return a;
  };
  const bios = [
    "Futbolni bolalikdan sevaman, hafta oxiri doim o'ynayman.",
    "Jamoaviy o'yinlarni yaxshi ko'raman, intizomli o'yinchiman.",
    "Sport — hayot tarzi. Yangi do'stlar orttirishga tayyorman.",
    "Universitet terma jamoasida o'ynaganman.",
    "Ishdan keyin kechqurunlari bo'shman, chaqirsangiz boraman.",
    "Professional darajaga intilaman, har kuni mashq qilaman.",
  ];

  const users = [];
  let uid = 1;
  const addUser = (o) => {
    const u = {
      id: uid++, phone: `+99890${between(1000000, 9999999)}`, bio: "", telegram: "", telegramLinked: false,
      blocked: false, createdAt: iso(dayOffset(-between(20, 300), 10)), noShows: 0, lastSeen: iso(now),
      lang: "uz", ...o,
    };
    u.avatarColor = AVATAR_COLORS[u.id % AVATAR_COLORS.length];
    users.push(u);
    return u;
  };

  // Admin (ro'yxatdan o'tishda tanlanmaydi — oldindan yaratilgan)
  addUser({ name: "Tizim Administratori", email: "admin@sporttop.uz", password: "admin123", role: "admin",
    districtId: 9, sports: [], level: "any", availability: randAvail(), bio: "Platforma administratori." });

  // Demo tashkilotchi va o'yinchi (kirish sahifasidagi tezkor tugmalar uchun)
  addUser({ name: "Jasur Karimov", email: "tashkilotchi@sporttop.uz", password: "123456", role: "organizer",
    districtId: 2, sports: [1, 2], level: "intermediate", availability: randAvail(), telegram: "@jasur_k", telegramLinked: true,
    bio: "Chilonzorda har hafta mini-futbol va futbol o'yinlarini tashkil qilaman." });
  addUser({ name: "Bekzod Rahimov", email: "oyinchi@sporttop.uz", password: "123456", role: "player",
    districtId: 2, sports: [1, 2, 3], level: "intermediate", availability: randAvail(), telegram: "@bekzod_r",
    bio: "Hujumchi. Kechqurunlari va dam olish kunlari bo'shman.", position: "Hujumchi" });

  const orgNames = ["Sardor", "Otabek", "Dilshod", "Madina", "Rustam"];
  orgNames.forEach((f) => addUser({ name: fullName(f), email: `${f.toLowerCase().replace("'", "")}.org@sporttop.uz`, password: "123456",
    role: "organizer", districtId: pick(DISTRICTS.filter(d => d.region === "toshkent")).id, sports: sample(SPORTS.map(s => s.id), between(1, 3)), level: pick(["beginner", "intermediate", "pro"]),
    availability: randAvail(), bio: pick(bios) }));

  const playerFirst = sample(firstNames.filter(f => !["Jasur", "Bekzod", ...orgNames].includes(f)), 18);
  playerFirst.forEach((f) => {
    const sp = sample(SPORTS.map(s => s.id), between(1, 3));
    const posSport = SPORTS.find(s => s.id === sp[0]);
    addUser({ name: fullName(f), email: `${f.toLowerCase().replace("'", "")}@sporttop.uz`, password: "123456", role: "player",
      districtId: pick(DISTRICTS.filter(d => d.region === "toshkent")).id, sports: sp, level: pick(["beginner", "intermediate", "intermediate", "pro"]),
      availability: randAvail(), bio: pick(bios), position: posSport.positions.length ? pick(posSport.positions) : "",
      telegram: rnd() > .5 ? `@${f.toLowerCase().replace("'", "")}_${between(10, 99)}` : "" });
  });

  const organizers = users.filter(u => u.role === "organizer");
  const players = users.filter(u => u.role === "player");

  // Joylar
  const venues = [
    { name: "Bunyodkor stadioni yonidagi mini-maydon", districtId: 2 }, { name: "Chilonzor 9-kvartal sun'iy maydon", districtId: 2 },
    { name: "Yunusobod sport majmuasi", districtId: 11 }, { name: "Universitet sport zali", districtId: 4 },
    { name: "Olmazor 'Champion' arena", districtId: 5 }, { name: "Bobur bog'i maydonchasi", districtId: 9 },
    { name: "Sergeli Sport Park", districtId: 6 }, { name: "'Gol' futzal markazi", districtId: 8 },
    { name: "Markaziy tennis korti", districtId: 3 }, { name: "Olimpiya zaxira kolleji zali", districtId: 10 },
    { name: "Anhor bo'yi yugurish yo'lagi", districtId: 7 }, { name: "Yoshlar markazi", districtId: 12 },
    { name: "Bektemir basketbol maydoni", districtId: 1 }, { name: "'Ankhor' shaxmat klubi", districtId: 11 },
  ];
  const titles = {
    1: ["Hafta oxiri futbol", "Do'stona futbol o'yini", "11x11 katta maydonda o'yin", "Kechki futbol"],
    2: ["Mini-futbol 5x5", "Futzal: 2 ta o'yinchi kerak", "Kechki mini-futbol", "Futzal turniri"],
    3: ["Basketbol 3x3", "Streetball o'yini", "Kechki basketbol 5x5"],
    4: ["Voleybol ishqibozlari", "Aralash voleybol jamoasi", "Plyaj voleyboli mashqi"],
    5: ["Tennis juftlik o'yini", "Tennis sparring sherigi kerak"],
    6: ["Stol tennisi turniri", "Ping-pong kechasi"],
    7: ["Badminton juftlik", "Ertalabki badminton"],
    8: ["Ertalabki 5 km yugurish", "Anhor bo'yi yugurish klubi"],
    9: ["Blits shaxmat kechasi", "Shaxmat: tezkor partiyalar"],
  };
  const descs = [
    "Yaxshi kayfiyat va halol o'yin kafolatlanadi. Forma va suv o'zingizdan.",
    "Kechikmasdan keling, o'yin aniq vaqtda boshlanadi. Maydon ijarasi teng bo'linadi.",
    "Yangi o'yinchilarni kutib qolamiz! Daraja muhim emas, asosiysi — ishtiyoq.",
    "Doimiy guruhimizga qo'shimcha o'yinchilar kerak. Yaxshi o'ynasangiz, doimiy tarkibga olamiz.",
    "Yopiq zal, kiyinish xonasi va dush bor. Sport poyabzali majburiy.",
  ];
  const capacity = { 1: [14, 22], 2: [8, 12], 3: [6, 10], 4: [8, 12], 5: [2, 4], 6: [4, 8], 7: [2, 4], 8: [5, 15], 9: [4, 10] };

  const games = [];
  let gid = 1;
  const makeGame = (organizer, offset, opts = {}) => {
    const sportId = opts.sportId || pick(organizer.sports.length ? organizer.sports : [1]);
    const venue = opts.venue || pick(venues);
    const d = DISTRICTS.find(x => x.id === venue.districtId);
    const [cmin, cmax] = capacity[sportId];
    const needed = between(cmin, cmax);
    const hour = opts.hour ?? pick([7, 9, 10, 16, 18, 19, 20, 21]);
    const g = {
      id: gid++, organizerId: organizer.id, sportId,
      title: opts.title || pick(titles[sportId]),
      description: pick(descs),
      startsAt: iso(dayOffset(offset, hour, pick([0, 0, 30]))),
      duration: pick([60, 90, 90, 120]),
      districtId: d.id, address: venue.name,
      lat: +(d.lat + (rnd() - .5) * .02).toFixed(5), lng: +(d.lng + (rnd() - .5) * .025).toFixed(5),
      needed, level: pick(["any", "beginner", "intermediate", "intermediate", "pro"]),
      price: pick([0, 0, 15000, 20000, 25000, 30000, 40000]),
      positions: SPORTS.find(s => s.id === sportId).positions.length && rnd() > .4 ? sample(SPORTS.find(s => s.id === sportId).positions, between(1, 2)) : [],
      recurring: rnd() > .7, status: "open", participants: [], noShowIds: [],
      createdAt: iso(dayOffset(Math.min(offset, 0) - between(1, 6), 12)), views: between(12, 260),
    };
    // Ishtirokchilar
    // O'yinchilar o'z hududidagi (Toshkent / Namangan) o'yinlarga qo'shiladi
    const regionOf = (id) => DISTRICTS.find(x => x.id === id)?.region;
    const local = players.filter(p => regionOf(p.districtId) === d.region);
    const fit = local.filter(p => p.sports.includes(sportId));
    const pool = fit.length >= 3 ? fit : local;
    const fill = opts.fill ?? between(Math.floor(needed * .3), needed);
    g.participants = sample(pool, Math.min(fill, pool.length)).map(p => p.id);
    if (g.participants.length >= needed) g.status = "full";
    if (offset < 0) g.status = "finished";
    games.push(g);
    return g;
  };

  const demoOrg = users[1], demoPlayer = users[2];
  // Demo tashkilotchining o'yinlari
  const g1 = makeGame(demoOrg, 1, { sportId: 2, venue: venues[1], hour: 19, title: "Kechki mini-futbol 5x5", fill: 6 });
  const g2 = makeGame(demoOrg, 3, { sportId: 1, venue: venues[0], hour: 18, title: "Katta maydonda futbol", fill: 12 });
  const g3 = makeGame(demoOrg, 6, { sportId: 2, venue: venues[7], hour: 20, fill: 3 });
  const g4 = makeGame(demoOrg, -3, { sportId: 2, venue: venues[1], hour: 19, title: "O'tgan haftadagi futzal", fill: 9 });
  const g5 = makeGame(demoOrg, -9, { sportId: 1, venue: venues[0], hour: 17, title: "Do'stona futbol o'yini", fill: 14 });
  g1.recurring = true; g1.level = "intermediate"; g1.price = 25000;
  [g4, g5].forEach(g => { if (!g.participants.includes(demoPlayer.id)) g.participants.push(demoPlayer.id); });
  if (!g2.participants.includes(demoPlayer.id)) g2.participants.push(demoPlayer.id);

  // Boshqa tashkilotchilar o'yinlari
  for (let i = 0; i < 20; i++) {
    const o = pick(organizers.slice(1));
    makeGame(o, between(0, 13));
  }
  for (let i = 0; i < 6; i++) makeGame(pick(organizers), -between(1, 20));
  // Bitta bekor qilingan o'yin
  const gc = makeGame(pick(organizers.slice(1)), 2); gc.status = "cancelled";

  // ---- Namangan viloyati
  const namOrgs = [
    addUser({ name: "Abdulaziz Tursunov", email: "abdulaziz.org@sporttop.uz", password: "123456", role: "organizer", districtId: 13,
      sports: [1, 2, 4], level: "intermediate", availability: randAvail(), telegram: "@abdulaziz_nam",
      bio: "Namangan shahrida har hafta futbol va voleybol o'yinlari tashkil qilaman." }),
    addUser({ name: "Sanjar Mamatov", email: "sanjar.org@sporttop.uz", password: "123456", role: "organizer", districtId: 21,
      sports: [2, 3], level: "intermediate", availability: randAvail(), bio: "To'raqo'rg'onda mini-futbol va basketbol bo'yicha o'yinlar." }),
  ];
  [["Doniyor", 13], ["Ibrohim", 13], ["Mirjalol", 21], ["Xurshid", 21], ["Shahzoda", 15], ["Sarvar", 14], ["Elyor", 23], ["Gulnoza", 16]].forEach(([f, did]) => {
    const sp = sample(SPORTS.map(x => x.id), between(1, 3));
    const posSport = SPORTS.find(x => x.id === sp[0]);
    players.push(addUser({ name: fullName(f), email: `${f.toLowerCase()}.nam@sporttop.uz`, password: "123456", role: "player", districtId: did,
      sports: sp, level: pick(["beginner", "intermediate", "pro"]), availability: randAvail(), bio: pick(bios),
      position: posSport.positions.length ? pick(posSport.positions) : "" }));
  });
  const namVenues = [
    { name: "Namangan markaziy stadioni yonidagi mini-maydon", districtId: 13 }, { name: "Navbahor sport majmuasi", districtId: 13 },
    { name: "Afsonalar vodiysi yonidagi futzal maydoni", districtId: 13 }, { name: "To'raqo'rg'on markaziy stadioni", districtId: 21 },
    { name: "To'raqo'rg'on bolalar sport maktabi zali", districtId: 21 }, { name: "Chust sport majmuasi", districtId: 15 },
    { name: "Chortoq basketbol maydoni", districtId: 14 }, { name: "Uychi yoshlar markazi", districtId: 23 }, { name: "Kosonsoy sport zali", districtId: 16 },
  ];
  [[1, 0, 1, 18], [2, 2, 2, 20], [4, 1, 3, 17], [2, 3, 1, 19], [3, 4, 4, 18], [1, 5, 5, 16], [3, 6, 2, 19], [2, 7, 6, 20], [4, 8, 3, 18], [2, 3, -4, 19], [1, 0, -8, 17]]
    .forEach(([sportId, v, off, hour]) => makeGame([21, 23].includes(namVenues[v].districtId) ? namOrgs[1] : namOrgs[0], off, { sportId, venue: namVenues[v], hour }));

  // No-show (kelmadi) belgilari — ishonchlilik uchun
  const finished = games.filter(g => g.status === "finished");
  finished.forEach(g => { if (rnd() > .55 && g.participants.length > 3) { const x = pick(g.participants.filter(p => p !== demoPlayer.id)); if (x) g.noShowIds.push(x); } });
  users.forEach(u => { u.noShows = finished.filter(g => g.noShowIds.includes(u.id)).length; });

  // Qo'shilish so'rovlari
  const requests = [];
  let rid = 1;
  const reqMsgs = ["Salom! Qo'shilsam bo'ladimi?", "Hujumchi sifatida o'ynay olaman.", "Vaqtida yetib kelaman, iltimos qabul qiling.", "", "Do'stim bilan kelsak bo'ladimi?"];
  [g1, g2, g3].forEach(g => {
    sample(players.filter(p => !g.participants.includes(p.id) && p.id !== demoPlayer.id), between(2, 3)).forEach(p => {
      requests.push({ id: rid++, gameId: g.id, playerId: p.id, status: "pending", message: pick(reqMsgs), createdAt: iso(dayOffset(0, between(8, 13))) });
    });
  });
  // Demo o'yinchining so'rovlari
  const otherOpen = games.filter(g => g.status === "open" && g.organizerId !== demoOrg.id && !g.participants.includes(demoPlayer.id) && DISTRICTS.find(x => x.id === g.districtId).region === "toshkent");
  sample(otherOpen, 3).forEach((g, i) => {
    requests.push({ id: rid++, gameId: g.id, playerId: demoPlayer.id, status: ["pending", "accepted", "rejected"][i], message: pick(reqMsgs), createdAt: iso(dayOffset(-1, 15)) });
    if (i === 1) g.participants.push(demoPlayer.id);
  });

  // Takliflar
  const invitations = [];
  let iid = 1;
  const invGame = sample(otherOpen.filter(g => !g.participants.includes(demoPlayer.id)), 2);
  invGame.forEach(g => invitations.push({ id: iid++, gameId: g.id, organizerId: g.organizerId, playerId: demoPlayer.id, status: "pending", createdAt: iso(dayOffset(0, 9)) }));
  sample(players.filter(p => p.id !== demoPlayer.id), 2).forEach(p => invitations.push({ id: iid++, gameId: g3.id, organizerId: demoOrg.id, playerId: p.id, status: "pending", createdAt: iso(dayOffset(0, 10)) }));

  // Sharhlar
  const reviews = [];
  let rvid = 1;
  const comments = {
    5: ["Ajoyib o'yinchi, jamoaviy o'ynaydi!", "Juda yaxshi tashkil qilingan, rahmat!", "Vaqtida keldi, zo'r o'yin ko'rsatdi.", "Eng yaxshi sheriklardan biri."],
    4: ["Yaxshi o'yin, yana chaqiramiz.", "Tashkilot yaxshi, faqat biroz kechikdik.", "Yaxshi o'yinchi, harakatchan."],
    3: ["Yomon emas, lekin biroz kechikdi.", "O'rtacha, yanada yaxshi bo'lishi mumkin."],
    2: ["Kechikib keldi, o'yin kech boshlandi."],
  };
  finished.forEach(g => {
    const people = [g.organizerId, ...g.participants];
    for (let k = 0; k < Math.min(6, g.participants.length); k++) {
      const from = pick(people), to = pick(people);
      if (from === to || reviews.some(r => r.gameId === g.id && r.fromId === from && r.toId === to)) continue;
      const rating = g.noShowIds.includes(to) ? between(2, 3) : pick([5, 5, 5, 4, 4, 3]);
      reviews.push({ id: rvid++, gameId: g.id, fromId: from, toId: to, rating, comment: pick(comments[rating]), createdAt: g.startsAt });
    }
  });
  // Demo o'yinchiga yaxshi sharhlar
  [[g4, demoOrg.id, 5, "Bekzod — haqiqiy hujumchi, 3 ta gol urdi!"], [g5, g5.participants[0], 4, "Yaxshi sherik, jamoaviy o'ynaydi."]].forEach(([g, from, r, c]) => {
    if (from !== demoPlayer.id) reviews.push({ id: rvid++, gameId: g.id, fromId: from, toId: demoPlayer.id, rating: r, comment: c, createdAt: g.startsAt });
  });

  // Chat xabarlari
  const messages = [];
  let mid = 1;
  const chatLines = ["Salom hammaga! 👋", "Men 10 daqiqa oldin yetib boraman.", "Kim to'p olib keladi?", "Men olib kelaman ⚽", "Forma rangi qanaqa bo'ladi?",
    "Oq va qora jamoalarga bo'linamiz", "Ok, kelishdik 👍", "Parkovka bormi u yerda?", "Ha, kirish oldida bor."];
  [g1, g2].forEach(g => {
    const people = [g.organizerId, ...g.participants];
    chatLines.forEach((t, i) => {
      if (rnd() > .2) messages.push({ id: mid++, gameId: g.id, userId: i === 0 ? g.organizerId : pick(people), text: t, createdAt: iso(new Date(now.getTime() - (chatLines.length - i) * 17 * 60000)) });
    });
  });

  // Bildirishnomalar
  const notifications = [];
  let nid = 1;
  const notif = (userId, type, tpl, link, hoursAgo, read = false, vars = {}) => {
    let text = tpl; for (const k in vars) text = text.replaceAll(`{${k}}`, vars[k]);
    notifications.push({ id: nid++, userId, type, tpl, vars, text, link, read, createdAt: iso(new Date(now.getTime() - hoursAgo * 3600000)) });
  };
  requests.filter(r => [g1.id, g2.id, g3.id].includes(r.gameId)).forEach((r, i) => {
    const p = users.find(u => u.id === r.playerId);
    notif(demoOrg.id, "request", "{name} \"{title}\" o'yiniga qo'shilish so'rovini yubordi", `organizer.html#requests`, i + 1, i > 2, { name: p.name, title: games.find(g => g.id === r.gameId).title });
  });
  notif(demoOrg.id, "review", "Sizga yangi baho qoldirildi: {stars}", `profile.html?id=${demoOrg.id}`, 30, true, { stars: "★★★★★" });
  notif(demoPlayer.id, "accepted", "So'rovingiz qabul qilindi! O'yin tafsilotlarini ko'ring.", `player.html#games`, 3);
  notif(demoPlayer.id, "invite", "Sizni yangi o'yinga taklif qilishdi", `player.html#invites`, 5);
  notif(demoPlayer.id, "reminder", "Eslatma: \"{title}\" o'yini yaqinlashmoqda", `game.html?id=${g2.id}`, 8, false, { title: g2.title });
  notif(demoPlayer.id, "review", "Sizga yangi baho qoldirildi: {stars}", `profile.html?id=${demoPlayer.id}`, 50, true, { stars: "★★★★★" });
  notif(demoPlayer.id, "rejected", "Afsuski, bitta so'rovingiz rad etildi", `player.html#requests`, 26, true);

  // Shaxsiy xabarlar (o'yinchi ↔ tashkilotchi)
  const dms = [];
  [[demoPlayer.id, demoOrg.id, "Assalomu alaykum! Shanbadagi o'yinda darvozabon kerakmi? Men ham darvozada tura olaman.", 300, g2.id],
   [demoOrg.id, demoPlayer.id, "Va alaykum assalom! Ha, kerak. So'rov yuboring, qabul qilaman 👍", 280],
   [demoPlayer.id, demoOrg.id, "Rahmat! Maydon ijarasi qancha bo'ladi?", 270],
   [demoOrg.id, demoPlayer.id, "Har kishiga 25 000 so'm, joyida to'lanadi.", 250]]
    .forEach(([fromId, toId, text, mins, gameId], i) => dms.push({ id: i + 1, fromId, toId, text, gameId: gameId || null, read: true, createdAt: iso(new Date(now.getTime() - mins * 60000)) }));
  dms.push({ id: 5, fromId: players[4].id, toId: demoOrg.id, text: "Salom! Kechki mini-futbolga 2 kishi bo'lib kelsak bo'ladimi?", gameId: g1.id, read: false, createdAt: iso(new Date(now.getTime() - 40 * 60000)) });

  // Sevimlilar
  const favorites = sample(otherOpen, 3).map(g => ({ userId: demoPlayer.id, gameId: g.id }));

  // Shikoyatlar
  const reports = [
    { id: 1, fromId: players[3].id, targetType: "user", targetId: players[7].id, reason: "O'yinga kelmadi va ogohlantirmadi", status: "open", createdAt: iso(dayOffset(-1, 11)) },
    { id: 2, fromId: players[5].id, targetType: "game", targetId: games[10].id, reason: "E'londagi manzil noto'g'ri ko'rsatilgan", status: "open", createdAt: iso(dayOffset(-2, 16)) },
    { id: 3, fromId: demoPlayer.id, targetType: "user", targetId: players[9].id, reason: "O'yin davomida qo'pol muomala", status: "resolved", createdAt: iso(dayOffset(-6, 20)) },
  ];

  return {
    version: 2, seededAt: iso(now),
    sports: SPORTS.map(({ positions, ...s }) => ({ ...s, positions })),
    users, games, requests, invitations, reviews, messages, notifications, favorites, reports, dms,
  };
}
