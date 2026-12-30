"""把切好的格子做成離線圖庫。用法：build_library.py <工作資料夾> <輸出資料夾>
工作資料夾要有 lib/<角色>__<類別>.png（整理圖）、cells/<同名>.json（tools/sheet.js 的 findCells 結果）、names.json（每格品名）、cfg.json（來源的 config）。
產出的圖片只供自己使用，不要放進儲存庫。"""
import base64, collections, glob, hashlib, io, json, os, sys
from multiprocessing import Pool
from PIL import Image
W, O = sys.argv[1], sys.argv[2]
NAMES = json.load(open(f'{W}/names.json', encoding='utf-8'))
def pack(p):
    n = os.path.basename(p)[:-5]; ch, cat = n.split('__')
    im = Image.open(f'{W}/lib/{n}.png').convert('RGBA'); bg = Image.new('RGBA', im.size, 'white'); bg.alpha_composite(im); im = bg.convert('RGB')
    rows, idx, seen, ids = [], [], collections.Counter(), collections.Counter()
    for k, c in enumerate(json.load(open(p))):
        a = im.crop((c['x'], c['y'], c['x'] + c['w'], c['y'] + c['h'])); h = hashlib.sha1(a.tobytes()).hexdigest()[:10]
        ids[h] += 1; h += '' if ids[h] == 1 else f'-{ids[h]}'
        name = NAMES[f'{n}|{k}']; seen[name] += 1; name += '' if seen[name] == 1 else f' ({seen[name]})'
        o = io.BytesIO(); a.save(o, 'WEBP', quality=74, method=5)
        sig = base64.b64encode(a.convert('L').resize((8, 8), Image.BOX).tobytes()).decode()
        idx.append([h, name]); rows.append([sig, base64.b64encode(o.getvalue()).decode()])
    os.makedirs(f'{O}/{ch}', exist_ok=True)
    with open(f'{O}/{ch}/{cat}.js', 'w', encoding='utf-8') as f: f.write(f'LIBPACK({json.dumps(ch + "/" + cat)},{json.dumps(rows, separators=(",", ":"))})\n')
    return ch, cat, idx
if __name__ == '__main__':
    items = {}
    with Pool(4) as p:
        for ch, cat, idx in p.imap_unordered(pack, sorted(glob.glob(f'{W}/cells/*.json')), 4): items.setdefault(ch, {})[cat] = idx
    cats = [[s['id'], s['name']] for s in sorted(json.load(open(f'{W}/cfg.json'))['series'], key=lambda s: s['order'])]
    with open(f'{O}/index.js', 'w', encoding='utf-8') as f: f.write('self.LIB=' + json.dumps({'cats': cats, 'items': items}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(sum(len(v) for c in items.values() for v in c.values()), '款')
