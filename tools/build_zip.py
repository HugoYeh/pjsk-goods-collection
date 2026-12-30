"""把圖庫資料夾和角色圖打包成網頁用的圖庫包。產物含圖片，只供私下使用，不要放進儲存庫。

用法：python3 tools/build_zip.py <library 資料夾> <faces.json> <版本，例如 2026.12> <輸出資料夾>
faces.json：{"角色": "data:image/jpeg;base64,..."}
圖庫包換版本後，也要把 js/data.js 的 LIB_LATEST 改成同一個版本，網頁才會提醒匯入。
"""
import base64, json, re, sys, zipfile, zlib
from pathlib import Path

SKIP = {'sticker-event', 'sticker-special', 'sticker-sign'}
lib, faces, ver, out = Path(sys.argv[1]), json.load(open(sys.argv[2])), sys.argv[3], Path(sys.argv[4])
assert re.fullmatch(r'\d+(\.\d+)+', ver), '版本要像 2026.12'
idx = json.loads((lib / 'index.js').read_text('utf-8').split('=', 1)[1])
crc = lambda b: f'{zlib.crc32(b):08x}'
files, items = [], {}
for ch, cats in idx['items'].items():
    for cat, rows in cats.items():
        if cat in SKIP or not rows: continue
        t = (lib / ch / f'{cat}.js').read_text('utf-8')
        pack = json.loads(t[t.index(',') + 1:t.rindex(')')])
        assert len(pack) == len(rows) and len({r[0] for r in rows}) == len(rows), (ch, cat)
        dst = items.setdefault(ch, {}).setdefault(cat, [])
        for (h, name), (sig, img) in zip(rows, pack):
            b = base64.b64decode(img)
            files.append((f'img/{ch}/{cat}/{h}.webp', b)); dst.append([h, name, crc(b), sig])
fc = {}
for ch, d in faces.items():
    b = base64.b64decode(d.split(',', 1)[1]); fc[ch] = crc(b); files.append((f'face/{ch}.jpg', b))
man = {'app': 'pjsk-library', 'format': 1, 'version': ver, 'cats': [c for c in idx['cats'] if c[0] not in SKIP], 'items': items, 'faces': fc}
path = out / f'圖庫-{ver}.zip'
with zipfile.ZipFile(path, 'w', zipfile.ZIP_STORED) as z:
    for n, b in [('manifest.json', json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode())] + files:
        z.writestr(zipfile.ZipInfo(n, (2020, 1, 1, 0, 0, 0)), b)
print(path, len(files) - len(fc), '款', len(fc), '張角色圖', round(path.stat().st_size / 1e6, 1), 'MB')
