# Sahifa shablonlarini yig'ish: pages_src/*.html -> *.html
import re, pathlib, sys
root = pathlib.Path(__file__).parent
head = (root/'_head.tpl').read_text(); foot = (root/'_foot.tpl').read_text()
for src in sorted((root/'pages_src').glob('*.html')):
    txt = src.read_text()
    m = re.match(r'<!--\s*(.*?)\s*-->\n', txt, re.S)
    meta = dict(x.split('=',1) for x in m.group(1).split(';') if '=' in x); body = txt[m.end():]
    libs = meta.get('libs','').split(',')
    css = ''; js = ''
    if 'leaflet' in libs: css += '  <link rel="stylesheet" href="vendor/leaflet/leaflet.css">\n'; js += '  <script src="vendor/leaflet/leaflet.js"></script>\n'
    if 'chart' in libs: js += '  <script src="vendor/chartjs/chart.umd.js"></script>\n'
    if 'qr' in libs: js += '  <script src="vendor/qrcode/qrcode.min.js"></script>\n'
    mapjs = '  <script src="js/map.js"></script>\n' if 'leaflet' in libs else ''
    desc = meta.get('desc', "Futbol, basketbol, voleybol va boshqa sport turlari bo'yicha yaqin atrofingizdagi o'yinlarni toping yoki jamoangizga o'yinchi yig'ing.")
    out = head.replace('__TITLE__', meta['title']).replace('__DESC__', desc).replace('__EXTRA_CSS__', css) + body.rstrip()+'\n' + foot.replace('__EXTRA_JS__', js).replace('__MAP_JS__', mapjs).replace('__PAGE__', meta['page'])
    (root/src.name).write_text(out)
    print('built', src.name)

# ---- Service worker: fayllar ro'yxati va avtomatik versiya (kontent xeshi) ----
import hashlib
files = sorted(str(p.relative_to(root)) for p in root.rglob('*') if p.is_file()
               and not str(p.relative_to(root)).startswith(('pages_src', '_', 'tests')) and p.name != 'sw.js')
h = hashlib.sha1()
for f in files: h.update(f.encode()); h.update((root/f).read_bytes())
ver = h.hexdigest()[:10]
sw = (root/'sw.js').read_text()
sw = re.sub(r'const CACHE = "[^"]*";', f'const CACHE = "sporttop-{ver}";', sw)
lst = ',\n  '.join(f'"{f}"' for f in files)
sw = re.sub(r'const ASSETS = \[.*?\];', 'const ASSETS = [\n  "./",\n  ' + lst + '\n];', sw, flags=re.S)
(root/'sw.js').write_text(sw)
print('sw version', ver, len(files), 'files')
