"""Service worker kesh versiyasini yangilash.
Frontend fayllarini o'zgartirgandan keyin ishga tushiring:  python update_sw.py
Versiya fayllar mazmunidan (xesh) hisoblanadi — foydalanuvchilarga "yangi versiya" xabari chiqadi."""
import hashlib, re
from pathlib import Path
root = Path(__file__).resolve().parent / "frontend"
files = sorted(str(p.relative_to(root)).replace("\\", "/") for p in root.rglob("*") if p.is_file() and p.name != "sw.js")
h = hashlib.sha1()
for f in files: h.update(f.encode()); h.update((root / f).read_bytes())
ver = h.hexdigest()[:10]
sw = (root / "sw.js").read_text(encoding="utf-8")
sw = re.sub(r'const CACHE = "[^"]*";', f'const CACHE = "sporttop-{ver}";', sw)
lst = ",\n  ".join(f'"{f}"' for f in files)
sw = re.sub(r"const ASSETS = \[.*?\];", 'const ASSETS = [\n  "./",\n  ' + lst + "\n];", sw, flags=re.S)
(root / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js yangilandi: sporttop-{ver} ({len(files)} ta fayl)")
