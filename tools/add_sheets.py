"""把新品（整套圖上的格子）附加到現有的離線圖庫。用法：add_sheets.py <plan.json> <圖庫資料夾>
plan.json 是 [{char, cat, name, img, box:[x,y,w,h]}...]；img 相對於 plan.json 所在資料夾。
新款一律接在尾端，既有款式的編號與順序不動，已登錄的收藏才對得回來；同一份清單重跑不會重複加入。
產出的圖片只供自己使用，不要放進儲存庫。"""
import base64, collections, hashlib, io, json, os, sys
from PIL import Image
P, O = sys.argv[1], sys.argv[2]
D = os.path.dirname(os.path.abspath(P))
lib = json.loads(open(f'{O}/index.js', encoding='utf-8').read().split('=', 1)[1])
groups = collections.defaultdict(list); ims = {}; added = 0
for p in json.load(open(P, encoding='utf-8')): groups[p['char'], p['cat']].append(p)
for (ch, cat), ps in groups.items():
    f = f'{O}/{ch}/{cat}.js'; idx = lib['items'].setdefault(ch, {}).setdefault(cat, []); rows = []
    if os.path.exists(f): t = open(f, encoding='utf-8').read(); rows = json.loads(t[t.index(',') + 1:t.rindex(')')])
    assert len(rows) == len(idx), (ch, cat)
    ids = {r[0] for r in idx}; names = {r[1] for r in idx}
    for p in ps:
        if p['img'] not in ims: ims[p['img']] = Image.open(os.path.join(D, p['img'])).convert('RGB')
        im = ims[p['img']]; x, y, w, h = p['box']
        a = im.crop((max(0, x), max(0, y), min(im.width, x + w), min(im.height, y + h)))
        if max(a.size) > 320: a.thumbnail((320, 320), Image.LANCZOS)
        i = hashlib.sha1(a.tobytes()).hexdigest()[:10]
        if i in ids: continue
        n, k = p['name'], 1
        while n in names: k += 1; n = f"{p['name']} ({k})"
        o = io.BytesIO(); a.save(o, 'WEBP', quality=80, method=5)
        sig = base64.b64encode(a.convert('L').resize((8, 8), Image.BOX).tobytes()).decode()
        ids.add(i); names.add(n); idx.append([i, n]); rows.append([sig, base64.b64encode(o.getvalue()).decode()]); added += 1
    os.makedirs(f'{O}/{ch}', exist_ok=True)
    with open(f, 'w', encoding='utf-8') as g: g.write(f'LIBPACK({json.dumps(ch + "/" + cat)},{json.dumps(rows, separators=(",", ":"))})\n')
with open(f'{O}/index.js', 'w', encoding='utf-8') as g: g.write('self.LIB=' + json.dumps(lib, ensure_ascii=False, separators=(',', ':')) + '\n')
print('新增', added, '款，共', sum(len(v) for c in lib['items'].values() for v in c.values()), '款')
