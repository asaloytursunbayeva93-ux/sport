"""Ma'lumotnomalar (frontenddagi js/data.js bilan bir xil)."""

DISTRICTS = [
    {"id": 1, "name": "Bektemir", "lat": 41.2090, "lng": 69.3340, "region": "toshkent"},
    {"id": 2, "name": "Chilonzor", "lat": 41.2750, "lng": 69.2040, "region": "toshkent"},
    {"id": 3, "name": "Mirobod", "lat": 41.2870, "lng": 69.2810, "region": "toshkent"},
    {"id": 4, "name": "Mirzo Ulug'bek", "lat": 41.3380, "lng": 69.3350, "region": "toshkent"},
    {"id": 5, "name": "Olmazor", "lat": 41.3460, "lng": 69.2150, "region": "toshkent"},
    {"id": 6, "name": "Sergeli", "lat": 41.2270, "lng": 69.2220, "region": "toshkent"},
    {"id": 7, "name": "Shayxontohur", "lat": 41.3180, "lng": 69.2290, "region": "toshkent"},
    {"id": 8, "name": "Uchtepa", "lat": 41.2900, "lng": 69.1700, "region": "toshkent"},
    {"id": 9, "name": "Yakkasaroy", "lat": 41.2850, "lng": 69.2550, "region": "toshkent"},
    {"id": 10, "name": "Yashnobod", "lat": 41.2900, "lng": 69.3400, "region": "toshkent"},
    {"id": 11, "name": "Yunusobod", "lat": 41.3650, "lng": 69.2850, "region": "toshkent"},
    {"id": 12, "name": "Yangihayot", "lat": 41.2050, "lng": 69.1800, "region": "toshkent"},
    # Namangan viloyati
    {"id": 13, "name": "Namangan shahri", "lat": 41.0011, "lng": 71.6683, "region": "namangan"},
    {"id": 14, "name": "Chortoq", "lat": 41.0690, "lng": 71.8230, "region": "namangan"},
    {"id": 15, "name": "Chust", "lat": 41.0030, "lng": 71.2370, "region": "namangan"},
    {"id": 16, "name": "Kosonsoy", "lat": 41.2570, "lng": 71.5470, "region": "namangan"},
    {"id": 17, "name": "Mingbuloq", "lat": 40.8633, "lng": 71.4597, "region": "namangan"},
    {"id": 18, "name": "Namangan tumani", "lat": 40.9233, "lng": 71.5719, "region": "namangan"},
    {"id": 19, "name": "Norin", "lat": 40.9061, "lng": 72.1194, "region": "namangan"},
    {"id": 20, "name": "Pop", "lat": 40.8740, "lng": 71.1090, "region": "namangan"},
    {"id": 21, "name": "To'raqo'rg'on", "lat": 41.0000, "lng": 71.5158, "region": "namangan"},
    {"id": 22, "name": "Uchqo'rg'on", "lat": 41.1150, "lng": 72.0810, "region": "namangan"},
    {"id": 23, "name": "Uychi", "lat": 41.0810, "lng": 71.9200, "region": "namangan"},
    {"id": 24, "name": "Yangiqo'rg'on", "lat": 41.1900, "lng": 71.7300, "region": "namangan"},
]
REGIONS = {"toshkent": "Toshkent shahri", "namangan": "Namangan viloyati"}
DISTRICT_BY_ID = {d["id"]: d for d in DISTRICTS}

LEVELS = ("beginner", "intermediate", "pro", "any")
ROLES = ("organizer", "player", "admin")
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
TIME_SLOTS = {"morning": (6, 12), "afternoon": (12, 17), "evening": (17, 23)}

AVATAR_COLORS = ["#0a7f47", "#c2410c", "#0369a1", "#7c3aed", "#be185d", "#0f766e", "#a16207", "#b91c1c", "#4f46e5", "#475569"]

SPORTS = [
    {"key": "football", "uz": "Futbol", "ru": "Футбол", "en": "Football", "emoji": "⚽", "color": "#16a34a",
     "positions": ["Darvozabon", "Himoyachi", "Yarim himoyachi", "Hujumchi"]},
    {"key": "futsal", "uz": "Mini-futbol", "ru": "Мини-футбол", "en": "Futsal", "emoji": "🥅", "color": "#0d9488",
     "positions": ["Darvozabon", "Himoyachi", "Universal", "Hujumchi"]},
    {"key": "basketball", "uz": "Basketbol", "ru": "Баскетбол", "en": "Basketball", "emoji": "🏀", "color": "#f97316",
     "positions": ["Rozigrishchi", "Hujumchi", "Markaziy"]},
    {"key": "volleyball", "uz": "Voleybol", "ru": "Волейбол", "en": "Volleyball", "emoji": "🏐", "color": "#ca8a04",
     "positions": ["Bog'lovchi", "Hujumchi", "Blokchi", "Libero"]},
    {"key": "tennis", "uz": "Tennis", "ru": "Теннис", "en": "Tennis", "emoji": "🎾", "color": "#65a30d", "positions": []},
    {"key": "pingpong", "uz": "Stol tennisi", "ru": "Настольный теннис", "en": "Table tennis", "emoji": "🏓", "color": "#dc2626", "positions": []},
    {"key": "badminton", "uz": "Badminton", "ru": "Бадминтон", "en": "Badminton", "emoji": "🏸", "color": "#7c3aed", "positions": []},
    {"key": "running", "uz": "Yugurish", "ru": "Бег", "en": "Running", "emoji": "🏃", "color": "#0284c7", "positions": []},
    {"key": "chess", "uz": "Shaxmat", "ru": "Шахматы", "en": "Chess", "emoji": "♟️", "color": "#475569", "positions": []},
]

BADGES = [
    ("first", "🎉", "Birinchi o'yin", "1 ta o'yinda qatnashgan"),
    ("five", "🔥", "Faol o'yinchi", "5 ta o'yinda qatnashgan"),
    ("ten", "🏆", "10 ta o'yin", "10 ta o'yinda qatnashgan"),
    ("reliable", "🛡️", "Ishonchli", "3+ o'yin, 95%+ ishonchlilik"),
    ("star", "⭐", "Yulduz", "O'rtacha baho 4.5+ (3+ sharh)"),
    ("org", "📣", "Tashkilotchi", "5+ o'yin tashkil qilgan"),
    ("multi", "🧩", "Ko'p qirrali", "3+ sport turi bilan shug'ullanadi"),
    ("early", "🌅", "Erta turuvchi", "Soat 9:00 dan oldingi o'yinda"),
    ("social", "💬", "Suhbatdosh", "Chatda 5+ xabar yozgan"),
]
