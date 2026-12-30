{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const charOf = id => CHARS.find(c => c.id === id);
const opts = (rows, sel) => rows.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');

let items = [], txs = [], lib = [], libMap = new Map(), calc = Engine.compute([]), hide = ls.get('hide') === '1';
let unit = '', shown = 120, rshown = 100, qn = {}, qunit = '', editing = null, detailId = null, busy = false, backup = null;
const itemOf = id => items.find(i => i.id === id);
const inv = id => calc.items[id] || { got: 0, held: 0, cost: 0, unknown: 0, lots: [] };
const spare = i => Math.max(0, inv(i.id).held - (i.keep ?? 1));
const fmt = n => (n < 0 ? '−' : '') + 'NT$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const money = n => hide ? 'NT$•••' : n === null || n === undefined ? '不明' : fmt(n);
const signed = n => hide || n === null || n === undefined ? money(n) : `<span class="${n < 0 ? 'neg' : 'pos'}">${n > 0 ? '+' : ''}${fmt(n)}</span>`;
const label = i => i ? i.name + (i.chars?.length && !i.chars.some(c => i.name.includes(charOf(c)?.short)) ? '（' + i.chars.map(c => charOf(c)?.short).join('、') + '）' : '') : '（已刪除）';

/* ---------- 示意圖與照片 ---------- */
const lum = h => [1, 3, 5].reduce((s, p, k) => s + parseInt(h.slice(p, p + 2), 16) * [.299, .587, .114][k], 0);
const onColor = c => lum(c) > 135 ? '#23264a' : '#fff'; // 放在這個底色上的文字顏色
function art(chars, type) {
  const cs = (chars || []).map(charOf).filter(Boolean), a = cs[0]?.color || '#9fb4b7', b = cs[1]?.color || a;
  const t = cs.length > 2 ? cs.length + '人' : cs.map(c => c.short).join('·') || type?.slice(0, 2) || '周邊';
  const size = /^[A-Z]+$/.test(t) ? 15 : Math.min(24, (t.length > 3 ? 70 : 60) / Math.max(2, t.length));
  const txt = y => `<text x="50" y="${y}" text-anchor="middle" font-size="${size}" font-weight="900" fill="${lum(a) > 135 ? '#16282c' : '#fff'}">${esc(t)}</text>`;
  const two = shape => shape(a) + (b !== a ? `<g style="clip-path:inset(0 0 0 50%)">${shape(b)}</g>` : '');
  const body = {
    '徽章': () => `<circle cx="51" cy="54" r="43" fill="#0002"/>` + two(c => `<circle cx="50" cy="50" r="43" fill="${c}"/>`) + `<circle cx="50" cy="50" r="37" fill="none" stroke="#fff8" stroke-width="2"/><path d="M19 38A34 34 0 0 1 42 17" fill="none" stroke="#fffc" stroke-width="5" stroke-linecap="round"/>` + txt(58),
    '壓克力立牌': () => `<ellipse cx="50" cy="90" rx="36" ry="7" fill="#0002"/>` + two(c => `<path d="M28 84V34a22 22 0 0 1 44 0v50z" fill="${c}"/>`) + `<path d="M28 84V34a22 22 0 0 1 44 0v50z" fill="none" stroke="#fffa" stroke-width="3"/><rect x="16" y="82" width="68" height="8" rx="4" fill="${a}" stroke="#fffa" stroke-width="2"/>` + txt(58),
    '吊飾': () => `<circle cx="50" cy="14" r="9" fill="none" stroke="#8fa3a6" stroke-width="4"/><path d="M50 23v10" stroke="#8fa3a6" stroke-width="4"/>` + two(c => `<rect x="18" y="32" width="64" height="60" rx="18" fill="${c}"/>`) + `<rect x="23" y="37" width="54" height="50" rx="14" fill="none" stroke="#fff8" stroke-width="2"/>` + txt(70),
    '卡片': () => `<rect x="24" y="8" width="58" height="86" rx="6" fill="#0002"/>` + two(c => `<rect x="21" y="5" width="58" height="86" rx="6" fill="${c}"/>`) + `<rect x="26" y="10" width="48" height="76" rx="3" fill="none" stroke="#fffa" stroke-width="2"/>` + txt(56),
    '娃娃': () => two(c => `<ellipse cx="50" cy="82" rx="25" ry="15" fill="${c}"/><circle cx="20" cy="32" r="11" fill="${c}"/><circle cx="80" cy="32" r="11" fill="${c}"/><rect x="12" y="16" width="76" height="62" rx="30" fill="${c}"/>`) + txt(56)
  }[type] || (() => two(c => `<rect x="12" y="24" width="76" height="66" rx="6" fill="${c}"/>`) + `<path d="M12 40h76M50 24v16" stroke="#fff8" stroke-width="3"/>` + txt(74));
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${body()}</svg>`;
}
const pic = i => i.photo ? `<img data-ph="${esc(i.photo)}" alt="">` : art(i.chars, i.type);
const urls = new Map();
async function fillPics(root = document) {
  for (const im of root.querySelectorAll('img[data-ph]:not([src])')) {
    const id = im.dataset.ph;
    if (!urls.has(id)) urls.set(id, Store.get('photos', id).then(p => p ? URL.createObjectURL(p.blob) : null, () => null));
    const u = await urls.get(id);
    if (u) im.src = u; else im.alt = '照片遺失';
  }
}
const canvasOf = (im, x, y, w, h) => {
  const k = Math.min(1, 1000 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, x, y, w, h, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('圖片處理失敗，請換一張。')), 'image/jpeg', .86));
};
const imageIn = dt => [...(dt?.files || [])].find(f => f.type.startsWith('image/'));
async function readClip() {
  let list;
  try { list = await navigator.clipboard.read(); } catch { throw new Error('瀏覽器不讓網頁讀取剪貼簿，請改按 Ctrl＋V（Mac 是 ⌘V），或選擇圖片檔。'); }
  for (const c of list) { const t = c.types.find(t => t.startsWith('image/')); if (t) return c.getType(t); }
  throw new Error('剪貼簿裡沒有圖片，請先在圖片上按右鍵或長按，選「複製圖片」。');
}
async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    return await canvasOf(im, 0, 0, im.naturalWidth, im.naturalHeight);
  } catch { throw new Error('這張照片讀不出來，請改用 JPG 或 PNG。'); } finally { URL.revokeObjectURL(u); }
}

/* ---------- 儲存 ---------- */
let toastT;
function toast(msg, undo) {
  $('toast').textContent = msg;
  if (undo) { const b = document.createElement('button'); b.textContent = '復原'; b.onclick = () => { $('toast').hidden = true; undo(); }; $('toast').append(b); }
  // 對話框在最上層，提示要放進去才看得到
  (document.querySelector('dialog#form[open]') || document.querySelector('dialog[open]') || document.body).append($('toast'));
  $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, undo ? 8000 : 3500);
}
async function commit(ops) {
  try { await Store.write(ops); }
  catch (e) { throw new Error(e?.name === 'QuotaExceededError' ? '裝置空間不足，這次沒有存進去。' : '沒有存進去，請再試一次。'); }
  await load();
}
async function load() {
  [items, txs, lib] = await Promise.all([Store.all('items'), Store.all('txs'), Store.all('lib')]);
  libMap = new Map(lib.map(r => [r.id, r]));
  calc = Engine.compute(txs); render();
}
async function guard(btn, errEl, fn) {
  if (busy) return;
  busy = true; btn.disabled = true; errEl.textContent = '';
  try { await fn(); } catch (e) { errEl.textContent = e.message; errEl.scrollIntoView({ block: 'nearest' }); }
  busy = false; btn.disabled = false;
}

/* ---------- 表單共用 ---------- */
const val = id => $(id)?.value.trim() ?? '';
function numF(id, name, { min = 0, int, need } = {}) {
  const s = val(id).replace(/[,，\s]/g, '');
  if (s === '') { if (need) throw new Error(`請填${name}。`); return null; }
  const n = Number(s);
  if (!Number.isFinite(n) || n < min || (int && !Number.isInteger(n))) throw new Error(`${name}要填${int ? '整數' : '數字'}，不能小於 ${min}。`);
  return n;
}
function payF(p) {
  const total = numF(p + 'total', '金額'), cur = val(p + 'cur');
  const rate = cur === 'JPY' ? numF(p + 'rate', '匯率', { need: total !== null }) : null;
  if (rate === 0) throw new Error('匯率要大於 0。');
  if (rate) ls.set('rate', rate);
  return { total, cur, rate };
}
function dateF() {
  const p = val('d-prec'), d = p === 'none' ? '' : val('d-date');
  const re = { day: /^\d{4}-\d\d-\d\d$/, month: /^\d{4}-(0[1-9]|1[0-2])$/, year: /^\d{4}$/ }[p];
  if (re && !re.test(d)) throw new Error({ day: '請選日期。', month: '年月請寫成 2026-05 這樣。', year: '年份請填四位數字。' }[p]);
  return d;
}
const precOf = d => d === '' ? 'none' : { 4: 'year', 7: 'month' }[d?.length] || 'day';
const dateFields = d => `<label>日期精確度<select id="d-prec">${opts([['day', '完整日期'], ['month', '只知道年月'], ['year', '只知道年份'], ['none', '不記得']], precOf(d))}</select></label>
  <label id="d-wrap">日期<input id="d-date" value="${esc(d ?? today())}"></label>`;
function syncDate(reset) {
  const p = val('d-prec'), e = $('d-date');
  if (!e) return;
  const v = e.value; e.type = p === 'day' ? 'date' : 'text'; e.placeholder = p === 'month' ? '2026-05' : '2026';
  $('d-wrap').hidden = p === 'none';
  if (reset) e.value = p === 'none' ? '' : (v.length >= 10 ? v : today()).slice(0, { day: 10, month: 7, year: 4 }[p]);
}
const payFields = (t, name) => `<label>${name}<input id="t-total" inputmode="decimal" value="${esc(t.total)}" placeholder="不記得可留空"></label>
  <label>幣別<select id="t-cur">${opts([['TWD', '台幣'], ['JPY', '日圓']], t.cur)}</select></label>
  <label id="t-ratewrap">匯率（1 日圓＝台幣）<input id="t-rate" inputmode="decimal" value="${esc(t.rate ?? ls.get('rate'))}"></label>`;
const charPick = sel => UNITS.map(u => `<div class="group"><small class="dim" style="width:100%">${esc(u.name)}</small><div class="chips">${CHARS.filter(c => c.unit === u.id).map(c =>
  `<label><input type="checkbox" name="chars" value="${c.id}"${sel.includes(c.id) ? ' checked' : ''}><i style="--c:${c.color}"></i>${esc(c.short)}</label>`).join('')}</div></div>`).join('');
const sortedItems = () => [...items].sort((a, b) => (a.series || '').localeCompare(b.series || '', 'zh-Hant') || a.name.localeCompare(b.name, 'zh-Hant'));

/* ---------- 編輯對話框 ---------- */
function openForm(kind, a = {}) {
  editing = { kind, a };
  const f = $('form'), end = (s, del) => `<p class="err" id="e" role="alert"></p><div class="acts"><button class="main" id="ok">${s}</button>${del ? '<button type="button" class="del" id="del">刪除這筆</button>' : ''}<button type="button" id="no">取消</button></div>`;
  if (kind === 'lib') {
    const c = a.cell, base = c && !c.own;
    f.innerHTML = `<form><h2>${c ? '修改圖庫資料' : '新增周邊到圖庫'}</h2><div class="fields"><label class="wide">名稱<input id="l-name" value="${esc(c?.name)}" placeholder="例如：vol.32 A 新活動" required></label>
      ${base ? '' : catFields(a.cat)}${c?.own ? `<label>角色<select id="l-char">${opts(CHARS.map(x => [x.id, x.name]), c.char)}</select></label>` : ''}
      <div class="wide photo"><div class="pic" id="i-prev">${c ? cellPic(c) : ''}</div><div><label>圖片（可直接貼上或拖進來）<input id="i-photo" type="file" accept="image/*"></label><button type="button" id="i-paste">貼上圖片</button></div></div>
      ${base ? '' : `<label class="wide">商品連結（可不填）<input id="l-url" type="url" value="${esc(c?.url)}" placeholder="https://"></label>`}
      ${c ? '' : `<fieldset class="wide"><legend>角色（選幾位就建立幾款）</legend>${charPick(a.char ? [a.char] : [])}</fieldset>`}</div>
      ${c ? '' : '<p class="dim">有整套的圖？<a href="#crop" id="l-crop">用整套圖一次建立所有角色</a></p>'}
      ${end(c ? '儲存' : '新增到圖庫')}${c ? `<div class="acts">${base && c.edited ? '<button type="button" id="l-reset">改回原本的內容</button>' : ''}<button type="button" class="del" id="l-del">從圖庫刪除</button></div>` : ''}</form>`;
    if ($('l-crop')) $('l-crop').onclick = () => { cropTo = '@new'; f.close(); };
    if (c) $('l-del').onclick = () => guard($('l-del'), $('e'), () => delLib(c));
    if ($('l-reset')) $('l-reset').onclick = () => guard($('l-reset'), $('e'), () => resetLib(c));
  } else if (kind === 'cat') {
    const c = libMap.get(a.id);
    f.innerHTML = `<form><h2>修改類別</h2><div class="fields"><label>類別名稱<input id="k-name" value="${esc(c.name)}"></label><label>種類<input id="k-type" list="dl-type" value="${esc(c.type)}"></label></div>${end('儲存')}<button type="button" class="del" id="k-del">刪除類別</button></form>`;
    $('k-del').onclick = () => guard($('k-del'), $('e'), async () => {
      if (lib.some(r => r.own && r.cat === c.id)) throw new Error('這個類別裡還有周邊，請先把它們移到別的類別或刪除。');
      await commit([['del', 'lib', c.id]]); f.close(); toast('已刪除類別', () => commit([['put', 'lib', c]]).catch(e => toast(e.message)));
    });
  } else if (kind === 'face') {
    const c = charOf(a.char), [no, title] = CARDS[CHARS.indexOf(c)], own = items.filter(i => i.photo && i.chars?.includes(c.id));
    f.innerHTML = `<form><h2>${esc(c.name)}的角色圖</h2><div class="photo"><div class="pic" id="i-prev">${faceHtml(c)}</div><div><label>圖片（可直接貼上或拖進來）<input id="i-photo" type="file" accept="image/*"></label><button type="button" id="i-paste">貼上圖片</button></div></div>
      <p>遊戲裡的預設卡面是一星「${esc(title)}」。可以在<a href="https://sekai.best/card/${no}" target="_blank" rel="noopener noreferrer">卡片頁</a>找到，或用自己的遊戲截圖。</p>
      ${own.length ? `<p>也可以選這位角色的收藏圖：</p><div class="picks">${own.map(i => `<button type="button" class="pic" data-own="${esc(i.photo)}" aria-label="${esc(i.name)}">${pic(i)}</button>`).join('')}</div>` : ''}
      ${end('使用這張圖')}<button type="button" id="f-reset" class="del">改回預設圖</button></form>`;
    fillFaces(f);
    f.querySelectorAll('[data-own]').forEach(b => b.onclick = async () => { const p = await Store.get('photos', b.dataset.own); if (p) usePhoto(p.blob); });
    $('f-reset').onclick = () => guard($('f-reset'), $('e'), async () => { await setFaces([[c.id, null]]); f.close(); });
  } else if (kind === 'item') {
    const i = itemOf(a.id) || { chars: [], type: '徽章', keep: 1 };
    f.innerHTML = `<form><h2>${a.id ? '編輯品項' : '新增品項'}</h2><div class="fields">
      <label class="wide">名稱<input id="i-name" value="${esc(i.name)}" placeholder="例如：Birthday 徽章 初音未來" required></label>
      <label>種類<input id="i-type" list="dl-type" value="${esc(i.type)}"></label>
      <label>系列或活動<input id="i-series" list="dl-series" value="${esc(i.series)}"></label>
      <label>自己要保留幾件<input id="i-keep" inputmode="numeric" value="${esc(i.keep ?? 1)}"></label>
      <label>收納位置<input id="i-loc" list="dl-loc" value="${esc(i.loc)}" placeholder="例如：A 盒"></label>
      <div class="wide photo"><div class="pic" id="i-prev">${pic(i)}</div><div><label>圖片（可直接貼上或拖進來）<input id="i-photo" type="file" accept="image/*"></label><button type="button" id="i-paste">貼上圖片</button></div></div>
      <label class="wide">商品連結<input id="i-url" type="url" value="${esc(i.url)}" placeholder="https://"></label>
      ${i.photo ? '<label class="wide" style="display:flex;gap:8px;align-items:center"><input id="i-nophoto" type="checkbox" style="width:22px;min-height:22px;margin:0">移除目前圖片</label>' : ''}
      <fieldset class="wide"><legend>角色（可多選）</legend>${charPick(i.chars || [])}</fieldset>
      <label class="wide">備註<textarea id="i-note">${esc(i.note)}</textarea></label></div>
      ${a.id ? end('儲存') : end('儲存並登記取得') + '<p class="dim">還沒入手的話，存好後在下一步按取消，就會留在「未入手」。</p>'}</form>`;
  } else {
    const t = txs.find(x => x.id === a.id) || { k: kind, qty: 1, cur: ls.get('cur') || 'TWD', way: kind === 'in' ? 'buy' : 'sell', state: 'done', inQty: 1, item: a.item, date: undefined };
    const i = itemOf(t.item), ask = kind === 'out' && !a.id ? i?.sale?.price ?? null : null; if (ask !== null) { t.total = ask; t.cur = 'TWD'; }
    const n = inv(t.item).held, lots = inv(t.item).lots.filter(l => l.left > 0 || l.id === t.lot);
    const lotF = lots.length > 1 || t.lot ? `<label class="wide">扣哪一批<select id="t-lot"><option value="">自動（最早取得的先扣）</option>${lots.map(l => `<option value="${esc(l.id)}"${l.id === t.lot ? ' selected' : ''}>${esc(l.date || '日期不明')}，剩 ${l.left} 件，成本每件 ${money(l.unit)}</option>`).join('')}</select></label>` : '';
    const head = a.cell ? `<h2>登錄這件周邊</h2><div class="photo"><div class="pic" id="t-pic"></div><label>名稱<input id="t-name" value="${esc(cellName(a.sheet, a.cell))}"></label></div>` : `<h2>${a.id ? '編輯紀錄' : { in: '登記取得', out: '登記售出或讓出', swap: '登記交換' }[kind]}</h2><p>${esc(label(i))}<span class="dim">，目前持有 ${n} 件</span></p>`;
    const note = `<label class="wide">備註<textarea id="t-note">${esc(t.note)}</textarea></label>`;
    if (kind === 'in') f.innerHTML = `<form>${head}<div class="fields">
      <label>取得方式<select id="t-way">${opts(Object.entries(IN_WAYS), t.way)}</select></label>
      <label>數量<input id="t-qty" inputmode="numeric" value="${esc(t.qty)}"></label>
      ${dateFields(t.date)}${payFields(t, '整筆總價')}
      <label>運費、代購費（台幣）<input id="t-fee" inputmode="decimal" value="${esc(t.fee)}"></label>
      <label>店家或來源<input id="t-party" list="dl-party" value="${esc(t.party)}"></label>
      <label>狀況<select id="t-cond">${opts(CONDS.map(c => [c, c]), t.cond)}</select></label>${note}</div>
      <p id="t-sum" class="dim"></p>${end('儲存', a.id)}${a.cell ? '<button type="button" id="wish">還沒有，先標為未入手</button>' : ''}</form>`;
    if (kind === 'out') f.innerHTML = `<form>${head}<div class="fields">
      <label>讓出方式<select id="t-way">${opts(Object.entries(OUT_WAYS), t.way)}</select></label>
      <label>數量<input id="t-qty" inputmode="numeric" value="${esc(t.qty)}"></label>${dateFields(t.date)}
      <div class="fields wide" id="sellbox">${payFields(t, '整筆售價')}
      <label>平台手續費（台幣）<input id="t-fee" inputmode="decimal" value="${esc(t.fee)}"></label>
      <label>我付的運費（台幣）<input id="t-ship" inputmode="decimal" value="${esc(t.ship)}"></label>
      <label>交易平台<input id="t-place" value="${esc(t.place)}" placeholder="例如：賣場、社團、面交"></label>
      <label>進度<select id="t-state">${opts(Object.entries(STATES), t.state)}</select></label></div>
      <label>對象<input id="t-party" list="dl-party" value="${esc(t.party)}"></label>${lotF}${note}</div>
      <p id="t-sum" class="dim"></p>${end('儲存', a.id)}</form>`;
    if (kind === 'swap') f.innerHTML = `<form>${head}<div class="fields">
      <label>換出數量<input id="t-qty" inputmode="numeric" value="${esc(t.qty)}"></label>
      <label>換入數量<input id="t-inqty" inputmode="numeric" value="${esc(t.inQty)}"></label>
      <label class="wide">換到什麼<select id="t-initem"><option value="">請選擇</option><option value="+">＋ 圖鑑裡還沒有，新增一款</option>${opts(sortedItems().filter(x => x.id !== t.item).map(x => [x.id, (x.series ? x.series + '／' : '') + label(x)]), t.inItem)}</select></label>
      <div class="fields wide" id="newbox" hidden><label>新品項名稱<input id="n-name"></label><label>種類<input id="n-type" list="dl-type" value="${esc(i?.type)}"></label>
      <label>角色<select id="n-char"><option value="">不指定</option>${opts(CHARS.map(c => [c.id, c.name]))}</select></label></div>
      ${dateFields(t.date)}
      <label>補貼差額<select id="t-dir">${opts([['0', '沒有補錢'], ['1', '我補給對方'], ['-1', '對方補給我']], String(Math.sign(t.cash || 0)))}</select></label>
      <label id="t-cashwrap">差額（台幣）<input id="t-cash" inputmode="decimal" value="${t.cash ? Math.abs(t.cash) : ''}"></label>
      <label>我付的運費（台幣）<input id="t-fee" inputmode="decimal" value="${esc(t.fee)}"></label>
      <label>交換對象<input id="t-party" list="dl-party" value="${esc(t.party)}"></label>${lotF}${note}</div>
      <p class="dim">換到的周邊會沿用換出那件的成本，再加減差額與運費。</p>${end('儲存', a.id)}</form>`;
  }
  const form = f.querySelector('form');
  newPhoto = null;
  if (kind === 'in' && a.cell) {
    $('t-pic').innerHTML = cellPic(a.cell); fillPics($('t-pic'));
    $('wish').onclick = () => guard($('wish'), $('e'), async () => { const x = await cellItem(a.sheet, a.cell, val('t-name') || cellName(a.sheet, a.cell)); await commit(x.ops); keepSafe(); f.close(); toast('已標為未入手'); });
  }
  if (kind === 'item' || kind === 'face' || kind === 'lib') {
    fillPics(f);
    $('i-photo').onchange = () => usePhoto($('i-photo').files[0]);
    $('i-paste').onclick = () => readClip().then(usePhoto).catch(e => $('e').textContent = e.message);
  }
  $('no').onclick = () => f.close();
  if (kind === 'out' && !a.id && itemOf(a.item)?.sale?.price != null) { // 售圖填過的售價，跟著數量算；自己改過就不再動
    const price = itemOf(a.item).sale.price; let auto = true;
    $('t-total').addEventListener('input', () => auto = false); $('t-qty').addEventListener('input', () => { const n = +val('t-qty'); if (auto && n > 0) $('t-total').value = price * n; });
  }
  if ($('d-prec')) { $('d-prec').onchange = () => syncDate(true); syncDate(); }
  form.oninput = () => syncForm(kind); syncForm(kind);
  form.onsubmit = e => { e.preventDefault(); guard($('ok'), $('e'), async () => {
    if (kind === 'item') return saveItem(a);
    if (kind === 'lib') return saveLib(a);
    if (kind === 'cat') {
      const name = val('k-name'); if (!name) throw new Error('請填類別名稱。');
      if (cats().some(c => c.name === name && c.id !== a.id)) throw new Error('已經有同名的類別。');
      sheet = null; await commit([['put', 'lib', { ...libMap.get(a.id), name, type: val('k-type') || '其他' }]]); f.close(); toast('已儲存'); return;
    }
    if (kind !== 'face') return saveTx(kind, a);
    if (!newPhoto) throw new Error('請先選擇或貼上圖片。');
    await setFaces([[a.char, newPhoto]]); f.close(); toast('已更換角色圖');
  }); };
  if ($('del')) $('del').onclick = () => guard($('del'), $('e'), async () => {
    const t = txs.find(x => x.id === a.id), next = txs.filter(x => x.id !== a.id);
    if (Engine.newShort(txs, next).length) throw new Error('這批周邊後來已經售出或換出，請先刪除那幾筆紀錄。');
    await commit([['del', 'txs', a.id]]); f.close();
    toast('已刪除這筆紀錄', () => commit([['put', 'txs', t]]).catch(e => toast(e.message)));
  });
  if (!f.open) f.showModal();
  f.scrollTop = 0;
}
function syncForm(kind) {
  if ($('l-cat')) $('form').querySelectorAll('[data-newcat]').forEach(e => e.hidden = val('l-cat') !== '+');
  if ($('t-ratewrap')) $('t-ratewrap').hidden = val('t-cur') !== 'JPY';
  if (kind === 'out') $('sellbox').hidden = val('t-way') !== 'sell';
  if (kind === 'swap') { $('newbox').hidden = val('t-initem') !== '+'; $('t-cashwrap').hidden = val('t-dir') === '0'; }
  if ($('t-sum')) {
    const n = +val('t-qty'), g = id => +val(id).replace(/,/g, '') || 0, k = val('t-cur') === 'JPY' ? g('t-rate') : 1, base = g('t-total') * k;
    $('t-sum').textContent = !val('t-total') || (kind === 'out' && val('t-way') !== 'sell') ? '' : kind === 'in'
      ? `總成本 ${fmt(base + g('t-fee'))}${n > 1 ? `，每件約 ${fmt((base + g('t-fee')) / n)}` : ''}` : `實收 ${fmt(base - g('t-fee') - g('t-ship'))}`;
  }
}
let newPhoto = null, prevUrl;
async function usePhoto(file) {
  if (!file) return;
  try {
    const b = await shrink(file);
    if (!$('i-prev')) return;
    newPhoto = b; URL.revokeObjectURL(prevUrl); prevUrl = URL.createObjectURL(b);
    const im = new Image(); im.src = prevUrl; im.alt = '新圖片'; $('i-prev').replaceChildren(im);
    if ($('i-nophoto')) $('i-nophoto').checked = false;
    $('e').textContent = '';
  } catch (e) { if ($('e')) $('e').textContent = e.message; }
}
async function saveItem(a) {
  const old = itemOf(a.id), name = val('i-name');
  if (!name) throw new Error('請填名稱。');
  const row = { ...old, id: old?.id || uid(), at: old?.at || Date.now(), name, type: val('i-type') || '其他', series: val('i-series'),
    keep: numF('i-keep', '保留數', { int: true }) ?? 1, loc: val('i-loc'), url: val('i-url'), note: val('i-note'), chars: [...document.querySelectorAll('[name=chars]:checked')].map(e => e.value) };
  if (row.url && !/^https?:\/\//.test(row.url)) throw new Error('商品連結要以 https:// 開頭。');
  const ops = [];
  if (newPhoto) { const p = { id: uid(), blob: newPhoto }; ops.push(['put', 'photos', p]); row.photo = p.id; }
  else if ($('i-nophoto')?.checked) delete row.photo;
  if (old?.photo && old.photo !== row.photo) ops.push(['del', 'photos', old.photo]);
  ops.push(['put', 'items', row]);
  await commit(ops); keepSafe();
  if (old) { $('form').close(); toast('已儲存'); } else { openForm('in', { item: row.id }); toast('品項已建立'); }
}
async function saveTx(kind, a) {
  const old = txs.find(x => x.id === a.id), ops = [];
  const t = { id: old?.id || uid(), at: old?.at || Date.now(), k: kind, item: old?.item || a.item, qty: numF('t-qty', '數量', { min: 1, int: true, need: true }), date: dateF(), party: val('t-party'), note: val('t-note') };
  if (kind === 'in') Object.assign(t, payF('t-'), { way: val('t-way'), fee: numF('t-fee', '運費'), cond: val('t-cond') });
  if (kind === 'out') {
    t.way = val('t-way');
    if (t.way === 'sell') Object.assign(t, payF('t-'), { fee: numF('t-fee', '手續費'), ship: numF('t-ship', '運費'), place: val('t-place'), state: val('t-state') });
  }
  if (a.cell) { const x = await cellItem(a.sheet, a.cell, val('t-name') || cellName(a.sheet, a.cell)); t.item = x.row.id; ops.push(...x.ops); }
  if (kind !== 'in') t.lot = val('t-lot');
  if (kind === 'swap') {
    t.inQty = numF('t-inqty', '換入數量', { min: 1, int: true, need: true });
    t.cash = +val('t-dir') * (+val('t-dir') ? numF('t-cash', '差額', { need: true }) : 0);
    t.fee = numF('t-fee', '運費'); t.inItem = val('t-initem');
    if (!t.inItem) throw new Error('請選擇換到什麼。');
    if (t.inItem === '+') {
      const name = val('n-name'), from = itemOf(t.item);
      if (!name) throw new Error('請填新品項名稱。');
      const row = { id: uid(), at: Date.now(), name, type: val('n-type') || '其他', series: from?.series || '', keep: 1, loc: '', note: '', chars: val('n-char') ? [val('n-char')] : [] };
      ops.push(['put', 'items', row]); t.inItem = row.id;
    }
  }
  const bad = Engine.newShort(txs, old ? txs.map(x => x.id === t.id ? t : x) : [...txs, t]);
  if (bad.includes(t.id)) throw new Error(t.lot ? '這一批的剩餘數量不夠。' : '持有數不夠，請確認數量。');
  if (bad.length) throw new Error('這樣改會讓之後的售出或交換庫存不足，請先調整那幾筆紀錄。');
  if (t.cur) ls.set('cur', t.cur);
  ops.push(['put', 'txs', t]);
  await commit(ops); keepSafe(); $('form').close(); toast('已儲存');
}

/* ---------- 品項內容 ---------- */
function txText(t, from) {
  const back = t.k === 'swap' && from === t.inItem;
  const who = t.party ? `，${t.party}` : '';
  if (t.k === 'swap') return back ? `換入 ${t.inQty} 件（用 ${label(itemOf(t.item))}×${t.qty}）${who}` : `換出 ${t.qty} 件，換到 ${label(itemOf(t.inItem))}×${t.inQty}${who}`;
  return `${(t.k === 'in' ? IN_WAYS : OUT_WAYS)[t.way]} ${t.qty} 件${who}${t.k === 'out' && t.way === 'sell' && t.state !== 'done' ? `，${STATES[t.state]}` : ''}`;
}
const txAmt = t => { const r = calc.res[t.id]; return t.k === 'in' ? money(r.cost) : t.k === 'swap' ? (t.cash ? money(-t.cash) : '') : t.way === 'sell' ? money(r.net) : ''; };
const txSub = t => { const r = calc.res[t.id]; return [t.cur === 'JPY' && t.total !== null && !hide ? `¥${(+t.total).toLocaleString('en-US')}，匯率 ${esc(t.rate)}` : '', t.k === 'out' && t.way === 'sell' ? `損益 ${signed(r.gain)}` : t.k === 'swap' ? `換入成本 ${money(r.cost)}` : '', esc(t.cond), esc(t.place), esc(t.note)].filter(Boolean).join('　'); };
const byDate = (a, b) => (b.date || '0').localeCompare(a.date || '0') || b.at - a.at;
const recs = (list, from) => list.map(t => `<button class="rec" data-tx="${esc(t.id)}"><time>${esc(t.date || '日期不明')}</time><b>${from ? '' : esc(label(itemOf(t.item))) + '：'}${esc(txText(t, from))}</b><span class="amt">${txAmt(t)}</span>${txSub(t) ? `<small>${txSub(t)}</small>` : ''}</button>`).join('');
function openDetail(id) {
  const i = itemOf(id); if (!i) { $('detail').close(); return; }
  detailId = id;
  const v = inv(id), mine = txs.filter(t => t.item === id || t.inItem === id).sort(byDate), d = $('detail');
  d.innerHTML = `<div class="hd"><div class="pic">${pic(i)}</div><div><h2>${esc(i.name)}</h2>
    <p>${esc((i.chars || []).map(c => charOf(c)?.name).filter(Boolean).join('、') || '未指定角色')}</p><p class="dim">${esc([i.type, i.series, i.loc && '收納：' + i.loc].filter(Boolean).join('　'))}</p>
    <p><b>持有 ${v.held} 件</b>${v.got && !v.held ? '（曾擁有）' : ''}，可交換 ${spare(i)} 件</p><p>庫存成本 ${money(v.cost)}${v.unknown ? `，另有 ${v.unknown} 件成本不明` : ''}</p>${/^https?:\/\//.test(i.url || '') ? `<p><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">看商品頁</a></p>` : ''}${i.note ? `<p>${esc(i.note)}</p>` : ''}</div></div>
    <div class="acts"><button class="main" data-f="in">登記取得</button>${v.held ? '<button data-f="out">售出或讓出</button><button data-f="swap">交換</button>' : ''}${v.held || i.sale?.on ? `<button id="d-sale">${i.sale?.on ? '移出售圖' : '加入售圖'}</button>` : ''}<button data-f="item">編輯</button></div>
    <h3>進出紀錄</h3>${mine.length ? recs(mine, id) : '<p class="dim">還沒有紀錄。</p>'}
    <div class="acts"><button id="d-close">關閉</button>${mine.length ? '' : '<button class="del" id="d-del">刪除品項</button>'}</div>${mine.length ? '<p class="dim">要刪除品項，請先刪除它的進出紀錄。</p>' : ''}`;
  d.querySelectorAll('[data-f]').forEach(b => b.onclick = () => openForm(b.dataset.f, b.dataset.f === 'item' ? { id } : { item: id }));
  $('d-close').onclick = () => d.close();
  if ($('d-sale')) $('d-sale').onclick = () => commit([['put', 'items', { ...i, sale: i.sale?.on ? { ...i.sale, on: false } : saleOf(i) }]]).then(() => toast(i.sale?.on ? '已移出售圖' : '已加入售圖，到「我的收藏 → 做售圖」產生圖片')).catch(e => toast(e.message));
  if ($('d-del')) $('d-del').onclick = async () => {
    try {
      const ids = [i.photo, i.sale?.photo].filter(Boolean), ph = (await Promise.all(ids.map(x => Store.get('photos', x)))).filter(Boolean);
      d.close(); await commit([['del', 'items', id], ...ids.map(x => ['del', 'photos', x])]);
      toast('已刪除品項', () => commit([['put', 'items', i], ...ph.map(p => ['put', 'photos', p])]).catch(e => toast(e.message)));
    } catch (e) { toast(e.message); }
  };
  if (!d.open) { d.showModal(); play(d); }
  fillPics(d);
}
$('detail').onclose = () => detailId = null;
$('form').onclose = () => { editing = null; $('form').textContent = ''; };
for (const d of [$('detail'), $('form')]) d.addEventListener('close', () => document.body.append($('toast')));
document.addEventListener('click', e => {
  const c = e.target.closest('[data-item]'), t = e.target.closest('[data-tx]');
  if (c) openDetail(c.dataset.item);
  if (t) { const x = txs.find(x => x.id === t.dataset.tx); if (x) openForm(x.k, { id: x.id, item: x.item }); }
});

/* ---------- 圖鑑 ---------- */
const card = i => { const v = inv(i.id), s = spare(i); return `<button class="card${v.held ? '' : ' off'}" data-item="${esc(i.id)}"><span class="pic">${pic(i)}</span>${s ? `<span class="n sp">可換 ${s}</span>` : ''}<span class="n">${v.held ? '×' + v.held : v.got ? '曾擁有' : '未入手'}</span><b>${esc(i.name)}</b><small>${esc([i.type, i.series].filter(Boolean).join('　'))}</small></button>`; };
function renderAlbum() {
  const q = val('f-q').toLowerCase(), ch = val('f-char'), ty = val('f-type'), se = val('f-series'), own = val('f-own'), so = val('f-sort');
  const list = items.filter(i => {
    const v = inv(i.id), cs = (i.chars || []).map(charOf).filter(Boolean);
    return (!unit || cs.some(c => c.unit === unit)) && (!ch || i.chars?.includes(ch)) && (!ty || i.type === ty) && (!se || i.series === se)
      && (!own || { held: v.held > 0, spare: spare(i) > 0, none: !v.got, gone: v.got > 0 && !v.held }[own])
      && (!q || [i.name, i.series, i.loc, i.note, i.type, ...cs.map(c => c.name)].join(' ').toLowerCase().includes(q));
  });
  const ci = i => { const n = CHARS.findIndex(c => c.id === i.chars?.[0]); return n < 0 ? 99 : n; };
  list.sort({ new: (a, b) => b.at - a.at, series: (a, b) => (a.series || '\uffff').localeCompare(b.series || '\uffff', 'zh-Hant') || ci(a) - ci(b), char: (a, b) => ci(a) - ci(b), held: (a, b) => inv(b.id).held - inv(a.id).held }[so]);
  const used = [ch, ty, se, own].filter(Boolean).length; $('b-clear').hidden = !used; $('b-filter').querySelector('em').hidden = !used; $('b-filter').querySelector('em').textContent = used;
  $('found').textContent = list.length ? `${list.length} 款` : '沒有符合的周邊，試著放寬篩選。';
  $('grid').innerHTML = list.slice(0, shown).map(card).join('');
  $('more').hidden = list.length <= shown;
  fillPics($('grid'));
}
const unitChips = (sel, all) => (all ? [{ id: '', name: '全部' }] : []).concat(UNITS).map(u => `<button type="button" data-u="${u.id}" aria-pressed="${u.id === sel}">${u.color ? `<i style="--c:${u.color}"></i>` : ''}${esc(u.name)}</button>`).join('');
function keepSel(id, html) { const v = $(id).value; $(id).innerHTML = html; $(id).value = v; if ($(id).selectedIndex < 0) $(id).selectedIndex = 0; }
const uniq = f => [...new Set(items.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));

/* ---------- 整套登錄 ---------- */
const qRows = () => val('q-mode') === 'old' ? items.filter(i => i.series && i.series === val('q-pick')).map(i => ({ id: i.id, chars: i.chars, name: i.name, item: i }))
  : CHARS.filter(c => !qunit || c.unit === qunit).map(c => ({ id: c.id, chars: [c.id], name: c.name }));
function renderQuick() {
  const old = val('q-mode') === 'old';
  $('q-serieswrap').hidden = $('q-typewrap').hidden = $('q-units').hidden = old; $('q-pickwrap').hidden = !old;
  $('q-ratewrap').hidden = val('q-cur') !== 'JPY';
  $('q-units').innerHTML = unitChips(qunit, true);
  const rows = qRows();
  $('qgrid').innerHTML = rows.map(r => `<div class="q${qn[r.id] ? '' : ' zero'}">${r.item ? pic(r.item) : art(r.chars, val('q-type'))}<b>${esc(r.name)}</b><div class="step"><button type="button" data-q="${esc(r.id)}" data-d="-1" aria-label="${esc(r.name)} 減一">−</button><output>${qn[r.id] || 0}</output><button type="button" data-q="${esc(r.id)}" data-d="1" aria-label="${esc(r.name)} 加一">＋</button></div></div>`).join('') || '<p class="dim">還沒有任何系列，請先建立新系列。</p>';
  fillPics($('qgrid')); quickSum();
}
function quickSum() {
  const rows = qRows(), n = rows.reduce((s, r) => s + (qn[r.id] || 0), 0);
  $('q-sum').textContent = `${rows.length} 款，這次取得 ${n} 件。${n ? '總價與運費會依件數平均分攤，之後可逐筆修改。' : ''}`;
}
$('qgrid').onclick = e => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  const id = b.dataset.q, n = qn[id] = Math.max(0, (qn[id] || 0) + +b.dataset.d), box = b.closest('.q');
  box.querySelector('output').textContent = n; box.classList.toggle('zero', !n); quickSum();
};
$('q-units').onclick = e => { const b = e.target.closest('[data-u]'); if (b) { qunit = b.dataset.u; renderQuick(); } };
$('q-mode').onchange = $('q-pick').onchange = () => { qn = {}; renderQuick(); };
$('q-type').onchange = $('q-cur').onchange = renderQuick;
$('qform').onsubmit = e => { e.preventDefault(); guard($('q-save'), $('q-err'), async () => {
  const old = val('q-mode') === 'old', rows = qRows(), ops = [], at = Date.now(), series = val('q-series'), type = val('q-type') || '其他';
  if (!old && !series) throw new Error('請填系列名稱。');
  if (!old && items.some(i => i.series === series && i.type === type && rows.some(r => i.chars?.length === 1 && i.chars[0] === r.id))) throw new Error('這個系列已經有同種類、同角色的款式，請改選「已有的系列」。');
  const got = rows.filter(r => qn[r.id]), qtys = got.map(r => qn[r.id]);
  if (old && !got.length) throw new Error('請至少登錄 1 件。');
  const pay = payF('q-'), fee = numF('q-fee', '運費'), totals = Engine.split(pay.total, qtys), fees = Engine.split(fee, qtys);
  const ids = {};
  if (!old) rows.forEach((r, k) => { ids[r.id] = uid(); ops.push(['put', 'items', { id: ids[r.id], at: at - k, name: `${series} ${r.name}`, type, series, chars: r.chars, keep: 1, loc: '', note: '' }]); });
  got.forEach((r, k) => ops.push(['put', 'txs', { id: uid(), at: at + k, k: 'in', way: val('q-way'), item: ids[r.id] || r.id, qty: qtys[k], date: val('q-date'), ...pay, total: totals[k], fee: fees[k], party: val('q-party'), cond: CONDS[0], note: '' }]));
  await commit(ops); keepSafe();
  qn = {}; for (const id of ['q-series', 'q-total', 'q-fee', 'q-party']) $(id).value = '';
  renderQuick(); location.hash = 'album';
  toast(`已登錄 ${rows.length} 款，取得 ${qtys.reduce((a, b) => a + b, 0)} 件`);
}); };

/* ---------- 圖庫 ---------- */
// 內建圖庫由使用者匯入（js/library.js），平常唯讀；使用者的修改存在 lib，匯入新包不會動到：
//   {id: 內建編號, name?, photo?, del?} 修改或刪除內建款式、{id, own, char, cat, name, photo?, url} 自己新增的款式、{id, kind: 'cat', name, type} 自訂類別
let BASE = { cats: [], items: {}, faces: {} }, baseIds = new Set();
async function loadLib() {
  BASE = await Store.get('meta', 'lib') || { cats: [], items: {}, faces: {} }; baseIds = new Set();
  for (const [ch, x] of Object.entries(BASE.items)) for (const [ct, rows] of Object.entries(x)) for (const [h] of rows) baseIds.add(`${ch}/${ct}/${h}`);
  packs.clear(); faces.clear(); sheet = null;
}
const cats = () => [...BASE.cats.map(([id, name]) => ({ id, name, type: SOURCE_TYPES.find(([p]) => id.startsWith(p))?.[1] || '其他' })), ...lib.filter(r => r.kind === 'cat').sort((a, b) => a.at - b.at)];
const catOf = id => cats().find(c => c.id === id);
const packs = new Map();
function getPack(key) { // 一個角色的一類：圖片鍵 → {blob, url, sig}
  let p = packs.get(key);
  if (!p) {
    p = Store.under('limg', key + '/').then(rows => new Map(rows.map(r => { const blob = new Blob([r.data], { type: 'image/webp' }); return [r.id, { blob, url: URL.createObjectURL(blob), sig: Array.from(atob(r.sig || ''), c => c.charCodeAt(0)) }]; })));
    p.catch(() => packs.delete(key));
  }
  packs.delete(key); packs.set(key, p); // 只留最近看過的幾包，避免佔用太多記憶體
  if (packs.size > 12) { const [k, old] = packs.entries().next().value; packs.delete(k); old.then(m => m.forEach(x => URL.revokeObjectURL(x.url)), () => {}); }
  return p;
}
function entries(ch, cat, rows = new Map()) {
  const base = (BASE.items[ch]?.[cat] || []).map(([h, name, sum], k) => { const id = `${ch}/${cat}/${h}`, o = libMap.get(id), x = rows.get(`${id}/${sum}`); return { id, k, name: o?.name || name, base: name, photo: o?.photo, edited: !!o, del: o?.del, url: '', pic: x?.url, blob: x?.blob, sig: x?.sig.length === 64 ? x.sig : null }; });
  return [...base.filter(e => !e.del), ...lib.filter(r => r.own && r.char === ch && r.cat === cat).sort((a, b) => a.at - b.at).map(r => ({ ...r, k: -1 }))];
}
const cellPic = c => c.photo ? `<img data-ph="${esc(c.photo)}" alt="">` : c.pic ? `<img src="${c.pic}" alt="" decoding="async">` : art([sheet?.char], sheet?.type);
const cellBlob = async c => c.photo ? (await Store.get('photos', c.photo))?.blob : c.blob || null;
const catFields = sel => `<label>類別<select id="l-cat">${opts([...cats().map(c => [c.id, c.name]), ['+', '＋ 建立新類別']], sel)}</select></label>
  <label data-newcat>新類別名稱<input id="l-catname" placeholder="例如：六週年徽章"></label><label data-newcat>種類<input id="l-cattype" list="dl-type" value="徽章"></label>`;
function catF(p, ops) { // 讀類別欄位，需要時建立新類別
  const v = val(p + 'cat'); if (v !== '+') { if (!v) throw new Error('請選類別。'); return v; }
  const name = val(p + 'catname'), type = val(p + 'cattype') || '其他'; if (!name) throw new Error('請填新類別名稱。');
  const old = cats().find(c => c.name === name); if (old) return old.id;
  const id = 'cat-' + uid(); ops.push(['put', 'lib', { id, kind: 'cat', name, type, at: Date.now() }]); return id;
}
const linked = c => items.filter(i => i.src?.lib === c.id || i === c.item || i.id === c.item?.id);
async function saveLib(a) {
  const c = a.cell, name = val('l-name'), url = val('l-url'), ops = [];
  if (!name) throw new Error('請填名稱。');
  if (url && !/^https?:\/\//.test(url)) throw new Error('商品連結要以 https:// 開頭。');
  const addPhoto = blob => { const id = uid(); ops.push(['put', 'photos', { id, blob }]); return id; };
  if (c && !c.own) {
    const row = { ...libMap.get(c.id), id: c.id, name };
    if (newPhoto) { if (row.photo) ops.push(['del', 'photos', row.photo]); row.photo = addPhoto(newPhoto); }
    ops.push(['put', 'lib', row]);
  } else {
    const to = catF('l-', ops);
    if (c) {
      const ch = val('l-char'), row = { ...libMap.get(c.id), name, url, cat: to, char: ch };
      if (newPhoto) { if (row.photo) ops.push(['del', 'photos', row.photo]); row.photo = addPhoto(newPhoto); }
      ops.push(['put', 'lib', row], ...linked(c).map(i => ['put', 'items', { ...i, chars: [ch], src: { ...i.src, key: `${ch}/${to}/` } }]));
    } else {
      const chs = [...document.querySelectorAll('[name=chars]:checked')].map(e => e.value); if (!chs.length) throw new Error('請至少選一位角色。');
      const dup = chs.find(ch => entries(ch, to).some(e => e.name === name)); if (dup) throw new Error(`${charOf(dup).name}在這一類已經有「${name}」，請換一個名稱。`);
      chs.forEach((ch, k) => ops.push(['put', 'lib', { id: uid(), own: true, char: ch, cat: to, name, url, at: Date.now() + k, ...(newPhoto && { photo: addPhoto(newPhoto) }) }]));
      cat = to; ls.set('cat', to);
      if (!chs.includes(cur) || !location.hash.startsWith('#c-')) location.hash = 'c-' + chs[0];
    }
  }
  sheet = null; await commit(ops); keepSafe(); $('form').close(); toast(c ? '已更新圖庫' : '已新增到圖庫，點它就能登錄');
}
async function delLib(c) {
  if (linked(c).length) throw new Error('你已經登錄過這款周邊，請先到收藏裡刪除那個品項。');
  const old = libMap.get(c.id), ph = c.own && c.photo && await Store.get('photos', c.photo);
  const ops = c.own ? [['del', 'lib', c.id], ...(c.photo ? [['del', 'photos', c.photo]] : [])] : [['put', 'lib', { ...old, id: c.id, del: true }]];
  sheet = null; await commit(ops); $('form').close();
  toast('已從圖庫刪除', () => { sheet = null; commit(old ? [['put', 'lib', old], ...(ph ? [['put', 'photos', ph]] : [])] : [['del', 'lib', c.id]]).catch(e => toast(e.message)); });
}
async function resetLib(c) { // 內建款式改回原本的名稱與圖片
  const o = libMap.get(c.id); sheet = null; await commit([['del', 'lib', c.id], ...(o?.photo ? [['del', 'photos', o.photo]] : [])]); $('form').close(); toast('已改回原本的內容');
}
function renderTools() {
  const total = CHARS.reduce((n, c) => n + Object.values(BASE.items[c.id] || {}).reduce((a, x) => a + x.length, 0), 0), own = lib.filter(r => r.own), mine = lib.filter(r => r.kind === 'cat'), gone = lib.filter(r => r.del && baseIds.has(r.id));
  if (!BASE.version) $('z-help').open = true; // 還沒匯入過就直接攤開說明
  $('lib-n').textContent = !BASE.version ? `還沒有匯入圖庫。自己新增 ${own.length} 款。` : `圖庫版本 ${BASE.version}。內建 ${total.toLocaleString('en-US')} 款，自己新增 ${own.length} 款${gone.length ? `，已刪除 ${gone.length} 款` : ''}。`;
  $('lib-cats').innerHTML = mine.map(c => `<button type="button" class="rec" data-cat-edit="${esc(c.id)}"><b>${esc(c.name)}</b><span class="amt">${own.filter(r => r.cat === c.id).length} 款</span><small>${esc(c.type)}</small></button>`).join('');
  $('lib-gone').innerHTML = gone.length ? '<h4>已刪除的內建周邊</h4>' + gone.map(r => { const [ch, ct, h] = r.id.split('/'); return `<div class="rec"><b>${esc(charOf(ch)?.name)}　${esc(r.name || BASE.items[ch]?.[ct]?.find(x => x[0] === h)?.[1] || '')}</b><small>${esc(catOf(ct)?.name)}</small><button type="button" data-back="${esc(r.id)}">恢復</button></div>`; }).join('') : '';
}
$('lib-cats').onclick = e => { const b = e.target.closest('[data-cat-edit]'); if (b) openForm('cat', { id: b.dataset.catEdit }); };
$('lib-gone').onclick = e => { const b = e.target.closest('[data-back]'); if (!b) return; const { del, ...o } = libMap.get(b.dataset.back); commit([o.name || o.photo ? ['put', 'lib', o] : ['del', 'lib', o.id]]).then(() => { sheet = null; toast('已恢復'); }).catch(x => toast(x.message)); };
$('b-lib').onclick = () => openForm('lib', { char: cur, cat });

/* ---------- 匯入圖庫 ---------- */
let importing = false;
const oldLib = () => BASE.version && Library.cmp(BASE.version, LIB_LATEST) < 0;
function renderLibNote() {
  $('lib-note').hidden = importing || !!BASE.version && !oldLib();
  $('lib-note').innerHTML = BASE.version ? `圖庫有新版 ${LIB_LATEST}，你目前是 ${esc(BASE.version)}。<a href="#tools">匯入新的圖庫包</a>` : '還沒有匯入圖庫，所以看不到周邊圖片。<a href="#tools">匯入圖庫</a>';
}
function askLib() { // 每個新版本跳一次，之後留在頁面上方提醒
  if (!oldLib() || ls.get('libask') === LIB_LATEST) return;
  ls.set('libask', LIB_LATEST);
  $('libask').innerHTML = `<h2>圖庫有新版</h2><p>最新是 ${LIB_LATEST}，你目前是 ${esc(BASE.version)}。請匯入「圖庫-${LIB_LATEST}.zip」，收藏紀錄和你自己新增、修改的款式都會保留。</p><div class="acts"><button type="button" class="main" id="la-go">去匯入</button><button type="button" id="la-no">稍後再說</button></div>`;
  $('la-go').onclick = () => { $('libask').close(); location.hash = 'tools'; }; $('la-no').onclick = () => $('libask').close();
  $('libask').showModal();
}
async function importLib(file) {
  const msg = t => $('z-msg').textContent = t, num = n => n.toLocaleString('en-US'); let lock;
  importing = true; $('z-file').disabled = true; $('z-err').textContent = ''; $('z-bar').hidden = false; $('z-bar').removeAttribute('value'); renderLibNote(); msg('正在檢查圖庫包…');
  try {
    const pack = await Library.read(file);
    if (BASE.version && Library.cmp(pack.version, BASE.version) < 0) throw Object.assign(new Error(`這個圖庫包是 ${pack.version}，比目前的 ${BASE.version} 舊，所以沒有匯入。`), { shown: true });
    navigator.wakeLock?.request('screen').then(l => { lock = l; if (!importing) l.release(); }, () => {});
    await navigator.storage?.persist?.().catch(() => {});
    const r = await Library.install(file, pack, (n, all) => { $('z-bar').value = n / all; msg(`正在匯入 ${num(n)}／${num(all)} 張，請讓這個畫面開著。`); });
    await loadLib(); await load();
    msg(`匯入完成，圖庫版本 ${pack.version}：新增 ${num(r.added)} 款，更新 ${num(r.updated)} 款。${r.kept ? `新包已拿掉、但你登錄或修改過的 ${num(r.kept)} 款有保留。` : ''}${r.wrote && r.resumed ? `這次補寫 ${num(r.wrote)} 張圖片，其餘已經有了。` : ''}zip 檔現在可以自行刪除，但請在電腦或雲端留一份，換裝置或重新匯入時會用到。`);
  } catch (e) {
    msg(''); $('z-err').textContent = e.shown ? e.message : e?.name === 'QuotaExceededError' ? '裝置空間不足，匯入沒有完成。清出空間後再匯入一次，會接著補完。' : '匯入中斷了，原本的圖庫和收藏沒有改變。請再匯入一次，會接著補完。';
  }
  importing = false; lock?.release().catch(() => {}); $('z-bar').hidden = true; $('z-file').disabled = false; $('z-file').value = ''; renderLibNote();
}
$('z-file').onchange = e => { const f = e.target.files[0]; if (f && !importing) importLib(f); };
addEventListener('beforeunload', e => { if (importing) e.preventDefault(); });

/* ---------- 角色圖片 ---------- */
// 自己換的圖存在 photos 的 face-角色（會備份）；預設圖來自匯入的圖庫包
const faces = new Map(); 
const faceHtml = c => `<span class="face" data-face="${c.id}" style="--c:${c.color}">${art([c.id], '徽章')}</span>`;
async function findFace(id) {
  const own = await Store.get('photos', 'face-' + id); if (own) return { blob: own.blob };
  const f = BASE.faces?.[id] && await Store.get('limg', `face/${id}/${BASE.faces[id]}`); if (f) return { blob: new Blob([f.data], { type: 'image/jpeg' }) }; throw 0;
}
function getFace(id) {
  if (!faces.has(id)) faces.set(id, findFace(id).then(f => URL.createObjectURL(f.blob)).catch(() => null));
  return faces.get(id);
}
function fillFaces(root) {
  root.querySelectorAll('.face').forEach(async e => {
    const u = await getFace(e.dataset.face); if (!u || !e.isConnected) return;
    const im = new Image(); im.src = u; im.alt = ''; e.classList.add('own'); e.replaceChildren(im);
  });
}
async function setFaces(list) { // [[角色, blob 或 null]]，null 代表改回預設
  await commit(list.map(([id, blob]) => blob ? ['put', 'photos', { id: 'face-' + id, blob }] : ['del', 'photos', 'face-' + id])); keepSafe();
  list.forEach(([id]) => faces.delete(id)); render();
}
function renderFaces() {
  $('fc-grid').innerHTML = CHARS.map(c => `<button type="button" class="who" data-fc="${c.id}">${faceHtml(c)}<b>${esc(c.name)}</b></button>`).join(''); fillFaces($('fc-grid'));
}
$('fc-grid').onclick = e => { const b = e.target.closest('[data-fc]'); if (b) openForm('face', { char: b.dataset.fc }); };
$('fc-crop').onclick = () => { cropTo = '@faces'; };
$('fc-files').onchange = async e => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })), used = new Set(), list = [], rest = [];
  e.target.value = ''; if (!files.length) return;
  $('fc-msg').textContent = '正在處理圖片…';
  try {
    for (const f of files) { const n = +(f.name.match(/res0*(\d+)_no/i)?.[1] || 0), c = CHARS[n - 1]; c && !used.has(c.id) ? (used.add(c.id), list.push([c.id, f])) : rest.push(f); }
    for (const f of rest) { const c = CHARS.find(c => !used.has(c.id)); if (!c) break; used.add(c.id); list.push([c.id, f]); }
    for (const x of list) x[1] = await shrink(x[1]);
    await setFaces(list); $('fc-msg').textContent = `已更換 ${list.length} 位角色的圖片。請核對一次，放錯的可以點角色重換。`;
  } catch (x) { $('fc-msg').textContent = x.message; }
};

/* ---------- 首頁與角色頁 ---------- */
const heldOf = id => items.reduce((s, i) => s + (i.chars?.includes(id) ? inv(i.id).held : 0), 0);
let wallDone = false;
function renderHome() {
  if (!wallDone) {
    wallDone = true;
    $('wall').innerHTML = UNITS.map(u => `<section class="unit" style="--u:${u.color};--ut:${onColor(u.color)}"><h3>${esc(u.name)}<span data-unit="${u.id}"></span></h3><div class="${u.id}">${CHARS.filter(c => c.unit === u.id).map(c => `<a class="who" href="#c-${c.id}">${faceHtml(c)}<b>${esc(c.name)}</b><small data-held="${c.id}"></small></a>`).join('')}</div></section>`).join('');
  }
  $('wall').querySelectorAll('[data-held]').forEach(e => { const n = heldOf(e.dataset.held); e.textContent = n ? `${n} 件` : ''; });
  $('wall').querySelectorAll('[data-unit]').forEach(e => { const n = items.reduce((s, i) => s + (i.chars?.some(c => charOf(c)?.unit === e.dataset.unit) ? inv(i.id).held : 0), 0); e.textContent = n ? `${n} 件` : ''; });
  fillFaces($('wall'));
}
let cur = null, cat = ls.get('cat') || 'glitter-event', sheet = null, mode = '', seq = 0;
const keyOf = () => `${cur}/${cat}/`;
const chip = (attr, id, on, text, n) => `<button type="button" data-${attr}="${esc(id)}" aria-pressed="${on}">${esc(text)}${n ? `<em>${n}</em>` : ''}</button>`;
// 不屬於任何圖庫類別的收藏，另外列在角色頁下方
const isLoose = i => !i.src || !!i.src.key.split('/')[2] || !catOf(i.src.key.split('/')[1]) || !!i.src.lib && !baseIds.has(i.src.lib) && !libMap.has(i.src.lib);
function renderChar(id) {
  if (cur !== id) { cur = id; sheet = null; seq++; }
  const c = charOf(id), mine = items.filter(i => i.chars?.includes(id));
  $('strip').innerHTML = CHARS.map(x => `<a href="#c-${x.id}" aria-label="${esc(x.name)}"${x.id === id ? ' aria-current="page"' : ''}>${faceHtml(x)}</a>`).join('');
  const at = $('strip').querySelector('[aria-current]'); $('strip').scrollLeft = at.offsetLeft - $('strip').clientWidth / 2 + 28;
  $('chead').innerHTML = `${shards(CHEAD)}${faceHtml(c)}<div><h2>${esc(c.name)}</h2><p>${esc(UNITS.find(u => u.id === c.unit).name)}</p><p><b>持有 ${heldOf(id)} 件</b>，共 ${mine.filter(i => inv(i.id).held).length} 款</p><button type="button" id="c-face">換角色圖</button></div>`;
  $('chead').style.setProperty('--u', c.color); $('chead').style.setProperty('--ut', onColor(c.color)); $('c-face').onclick = () => openForm('face', { char: id });
  const extra = mine.filter(isLoose).sort((a, b) => b.at - a.at);
  $('c-own').innerHTML = extra.length ? `<h3 id="own-h" tabindex="-1">其他收藏</h3><div class="cards">${extra.map(card).join('')}</div>` : '';
  fillFaces($('v-char')); fillPics($('c-own')); renderCats();
  if (sheet?.key === keyOf()) { findMatch(); findGrid(); } else if (!$('s-msg').dataset.busy || $('s-msg').dataset.busy !== keyOf()) loadChar();
}
function renderCats() {
  const list = cats(), mine = items.filter(i => i.src?.key.startsWith(cur + '/') && inv(i.id).held); if (!list.length) return;
  if (!list.some(s => s.id === cat)) cat = list[0].id;
  const n = f => mine.filter(i => { const c = catOf(i.src.key.split('/')[1]); return c && f(c); }).reduce((s, i) => s + inv(i.id).held, 0), t = catOf(cat).type, own = items.filter(i => isLoose(i) && i.chars?.includes(cur)).length;
  $('s-types').innerHTML = [...new Set(list.map(s => s.type))].map(x => chip('type', x, x === t, x, n(c => c.type === x))).join('') + (own ? `<button type="button" data-own-jump>其他收藏<em>${own}</em></button>` : '');
  $('s-cats').innerHTML = list.filter(s => s.type === t).map(s => chip('cat', s.id, s.id === cat, s.name, n(c => c.id === s.id))).join('');
  // 手機上分類是可左右滑的單排，把選中的捲到中間
  for (const id of ['s-types', 's-cats']) { const e = $(id), b = e.querySelector('[aria-pressed=true]'); if (b) e.scrollLeft += b.getBoundingClientRect().left - e.getBoundingClientRect().left - (e.clientWidth - b.offsetWidth) / 2; }
}
const pick = c => { cat = c; ls.set('cat', c); renderCats(); loadChar(); };
$('s-types').onclick = e => { if (e.target.closest('[data-own-jump]')) { $('own-h').scrollIntoView({ block: 'start' }); $('own-h').focus(); return; } const b = e.target.closest('[data-type]'); if (b) pick(cats().find(s => s.type === b.dataset.type).id); };
$('s-cats').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) pick(b.dataset.cat); };
$('s-retry').onclick = () => loadChar();
async function loadChar() {
  const me = ++seq, msg = $('s-msg'), live = () => me === seq;
  sheet = null; $('s-prog').hidden = $('s-num').hidden = true; $('s-grid').textContent = ''; $('s-err').textContent = ''; $('s-work').hidden = $('s-batch').hidden = $('s-edit').hidden = $('s-retry').hidden = true;
  msg.dataset.busy = keyOf(); msg.textContent = '正在載入圖片…';
  try {
    const c = catOf(cat); if (!c) throw new Error('還沒有匯入圖庫。請到「更多」選擇圖庫 zip 檔。');
    const key = keyOf(), rows = BASE.items[cur]?.[cat]?.length ? await getPack(`${cur}/${cat}`) : []; if (!live()) return;
    sheet = { key, char: cur, cat, catName: c.name, type: c.type }; sheet.cells = entries(cur, cat, rows).map(x => ({ ...x, n: 0 }));
    findMatch(); findGrid(); play($('s-grid')); enter($('s-prog'));
  } catch (x) { if (live()) { msg.textContent = ''; $('s-err').textContent = x.message; $('s-retry').hidden = false; } }
  if (live()) delete msg.dataset.busy;
}
// 8×8 灰階縮圖，用來認出舊版登錄過的同一款
const sigDiff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 64;
function findMatch() {
  const mine = items.filter(i => i.src?.key.startsWith(sheet.key)), old = mine.filter(i => !i.src.lib && i.src.sig), used = new Set();
  const take = (c, i) => { if (i) { c.item = i; used.add(i.id); } };
  sheet.cells.forEach(c => { c.item = null; take(c, mine.find(i => i.src.lib === c.id)); });
  sheet.cells.forEach(c => { if (!c.item && c.sig) take(c, old.find(i => !used.has(i.id) && i.src.key === sheet.key && i.src.k === c.k && sigDiff(i.src.sig, c.sig) < 25)); });
  for (const i of old) if (!used.has(i.id)) { const [c] = sheet.cells.filter(c => !c.item && c.sig).map(c => [c, sigDiff(i.src.sig, c.sig)]).sort((a, b) => a[1] - b[1]).find(x => x[1] < 16) || []; if (c) take(c, i); }
}
function findGrid() {
  const have = sheet.cells.filter(c => c.item && inv(c.item.id).held).length, batch = mode === 'batch', edit = mode === 'edit';
  $('s-prog').hidden = $('s-num').hidden = !sheet.cells.length; $('s-num').innerHTML = `<b>${have}</b> / ${sheet.cells.length} 款`; $('s-prog').style.setProperty('--c', charOf(cur).color); $('s-prog').firstChild.style.width = have / (sheet.cells.length || 1) * 100 + '%';
  $('s-msg').textContent = !sheet.cells.length ? '這一類還沒有周邊，可以自己新增。' : `${sheet.catName}：${batch ? '點 ＋ 標出件數，最後一起存。' : edit ? '點一款來修改或刪除圖庫資料。' : '點一款來登錄。'}`;
  for (const [id, on, a, b] of [['s-batch', batch, '一次登錄多款', '改回單款登錄'], ['s-edit', edit, '管理圖庫', '結束管理']]) { $(id).hidden = false; $(id).setAttribute('aria-pressed', on); $(id).textContent = on ? b : a; }
  $('s-work').hidden = !batch;
  if (batch && !val('s-date') && !$('s-date').dataset.set) { $('s-date').value = today(); $('s-date').dataset.set = 1; }
  $('s-grid').innerHTML = sheet.cells.map((c, k) => {
    const h = c.item ? inv(c.item.id) : null, up = c.was !== undefined && (h?.held || 0) > c.was; c.was = h?.held || 0; // 剛取得的那款播蓋章動畫
    const tag = h ? `<span class="n${h.held ? ' got' : ''}${up ? ' stamp' : ''}">${h.held ? 'GET ×' + h.held : h.got ? '曾擁有' : '未入手'}</span>` : '', name = c.name, box = `<span class="cv">${cellPic(c)}</span><b>${esc(name)}</b>${tag}`;
    return batch ? `<div class="q s${c.n ? ' on' : ''}">${box}<div class="step"><button type="button" data-k="${k}" data-d="-1" aria-label="${esc(name)} 減一">−</button><output>${c.n}</output><button type="button" data-k="${k}" data-d="1" aria-label="${esc(name)} 加一">＋</button></div></div>`
      : `<button type="button" class="s tile${h?.held ? ' on' : ''}" data-cell="${k}" aria-label="${esc(name)}${edit ? '，修改' : h?.held ? `，持有 ${h.held} 件` : '，登錄'}">${box}</button>`;
  }).join('') + (batch ? '' : '<button type="button" class="s tile add" data-add><span class="cv">＋</span><b>新增周邊</b></button>');
  fillPics($('s-grid')); findSum();
}
const findSum = () => { const n = sheet.cells.reduce((s, c) => s + c.n, 0); $('s-save').textContent = n ? `存進收藏（${n} 件）` : '存進收藏'; };
const setMode = m => { mode = mode === m ? '' : m; sheet.cells.forEach(c => c.n = 0); findGrid(); };
$('s-batch').onclick = () => setMode('batch'); $('s-edit').onclick = () => setMode('edit');
$('s-grid').onclick = e => {
  const t = e.target.closest('[data-cell]'), b = e.target.closest('[data-k]');
  if (e.target.closest('[data-add]')) return openForm('lib', { char: cur, cat });
  if (t) { const c = sheet.cells[t.dataset.cell]; mode === 'edit' ? openForm('lib', { cell: c, char: cur, cat }) : c.item ? openDetail(c.item.id) : openForm('in', { sheet, cell: c }); }
  if (!b) return;
  const c = sheet.cells[b.dataset.k], box = b.closest('.q'); c.n = Math.max(0, c.n + +b.dataset.d);
  box.querySelector('output').textContent = c.n; box.classList.toggle('on', c.n > 0); findSum();
};
const cellName = (s, c) => `${s.catName} ${c.name} ${charOf(s.char).name}`;
async function cellItem(s, c, name, at = Date.now()) { // 圖庫的一款變成一個品項
  const blob = await cellBlob(c), ph = blob && uid(), row = { id: uid(), at, name, type: s.type, series: s.catName, chars: [s.char], keep: 1, loc: '', note: '', url: c.url || '', src: { key: s.key, lib: c.id }, ...(ph && { photo: ph }) };
  return { row, ops: [...(ph ? [['put', 'photos', { id: ph, blob }]] : []), ['put', 'items', row]] };
}
$('s-save').onclick = () => guard($('s-save'), $('s-err'), async () => {
  const s = sheet, all = $('s-all').checked, use = s.cells.filter(c => c.n || (all && !c.item)), got = use.filter(c => c.n), at = Date.now(), ops = [], ids = new Map();
  if (!use.length) throw new Error('請先點 ＋ 選擇你有的款式。');
  const totals = Engine.split(numF('s-total', '金額'), got.map(c => c.n));
  for (const c of use) { if (c.item) { ids.set(c, c.item.id); continue; } const x = await cellItem(s, c, cellName(s, c), at - s.cells.indexOf(c)); ids.set(c, x.row.id); ops.push(...x.ops); }
  got.forEach((c, i) => ops.push(['put', 'txs', { id: uid(), at: at + i, k: 'in', way: 'buy', item: ids.get(c), qty: c.n, date: val('s-date'), total: totals[i], cur: 'TWD', rate: null, fee: null, party: val('s-party'), cond: CONDS[0], note: '' }]));
  const n = got.reduce((a, c) => a + c.n, 0);
  await commit(ops); keepSafe(); s.cells.forEach(c => c.n = 0); $('s-total').value = ''; if (sheet === s) findGrid();
  toast(`已存進收藏：${use.length} 款，取得 ${n} 件`);
});

/* ---------- 切圖 ---------- */
// 座標都是相對原圖的比例 0–1；frame 是外框，boxes 是每一格
let frame = { x: .03, y: .03, r: .97, b: .97 }, boxes = [], pickFor = [], cropUrl;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
let cropTo = '';
let qtyFor = [];
const isNew = () => val('c-series') === '@new';
const fillChars = () => { const f = val('c-fill'); return f === '-' ? [] : CHARS.filter(c => f === 'all' || f === 'vsfirst' || c.unit === f).sort((a, b) => f === 'vsfirst' ? (b.unit === 'vs') - (a.unit === 'vs') : 0); };
const cropItems = () => isNew() ? [{ id: '*', name: '多人或其他' }, ...CHARS.map(c => ({ id: c.id, name: c.name }))] : val('c-series') === '@faces' ? CHARS.map(c => ({ id: c.id, name: c.name, face: true })) : items.filter(i => i.series && i.series === val('c-series')).sort((a, b) => CHARS.findIndex(c => c.id === a.chars?.[0]) - CHARS.findIndex(c => c.id === b.chars?.[0]) || b.at - a.at);
async function cropLoad(file) {
  if (!file) return;
  $('c-err').textContent = '';
  const u = URL.createObjectURL(file), im = $('c-img');
  try { const t = new Image(); t.src = u; await t.decode(); } catch { URL.revokeObjectURL(u); $('c-err').textContent = '這張圖片讀不出來，請改用 JPG 或 PNG。'; return; }
  URL.revokeObjectURL(cropUrl); cropUrl = im.src = u; await im.decode();
  frame = { x: .03, y: .03, r: .97, b: .97 }; $('c-work').hidden = false; cropGrid();
}
function cropGrid() {
  const C = clamp(Math.floor(+val('c-cols')) || 1, 1, 20), R = clamp(Math.floor(+val('c-rows')) || 1, 1, 20), p = +val('c-pad') / 100;
  const w = (frame.r - frame.x) / C, h = (frame.b - frame.y) / R;
  boxes = Array.from({ length: C * R }, (_, k) => ({ x: frame.x + (k % C + p) * w, y: frame.y + (Math.floor(k / C) + p) * h, w: w * (1 - 2 * p), h: h * (1 - 2 * p) }));
  $('c-boxes').innerHTML = boxes.map((_, k) => `<div class="box" data-k="${k}">${k + 1}</div>`).join('');
  cropPlace(); cropMap();
}
function cropPlace() {
  const pc = n => n * 100 + '%';
  [...$('c-boxes').children].forEach((e, k) => { const b = boxes[k]; Object.assign(e.style, { left: pc(b.x), top: pc(b.y), width: pc(b.w), height: pc(b.h) }); });
  Object.assign($('c-tl').style, { left: pc(frame.x), top: pc(frame.y) }); Object.assign($('c-br').style, { left: pc(frame.r), top: pc(frame.b) });
}
function cropThumb(k) {
  const im = $('c-img'), c = $('c-map').querySelector(`canvas[data-k="${k}"]`), b = boxes[k];
  if (!c || !im.naturalWidth) return;
  const w = b.w * im.naturalWidth, h = b.h * im.naturalHeight, s = 120 / Math.max(w, h), g = c.getContext('2d');
  g.clearRect(0, 0, 120, 120); g.drawImage(im, b.x * im.naturalWidth, b.y * im.naturalHeight, w, h, (120 - w * s) / 2, (120 - h * s) / 2, w * s, h * s);
}
function cropMap(reset = true) {
  const mk = isNew();
  $('c-new').hidden = $('c-fillwrap').hidden = $('c-pay').hidden = !mk;
  if (!$('c-fill').options.length) $('c-fill').innerHTML = opts([['-', '不填，自己逐格選'], ['all', '全部角色，從一歌開始'], ['vsfirst', '全部角色，從初音開始'], ...UNITS.map(u => [u.id, u.name])]);
  if ($('c-work').hidden) return;
  if (mk && !$('c-date').dataset.set) { $('c-date').value = today(); $('c-date').dataset.set = 1; }
  const list = cropItems();
  if (reset) { const from = mk ? fillChars() : list; pickFor = boxes.map((_, k) => from[k]?.id || ''); qtyFor = boxes.map(() => 0); }
  $('c-map').innerHTML = boxes.map((_, k) => `<div class="cell"><label><canvas data-k="${k}" width="120" height="120"></canvas>第 ${k + 1} 格<select id="c-pick-${k}" data-k="${k}">${opts([['', '不使用'], ...list.map(i => [i.id, label(i) + (i.photo ? '（會換掉現有圖片）' : '')])], pickFor[k])}</select></label>${mk ? `<div class="step"><button type="button" data-n="${k}" data-d="-1" aria-label="第 ${k + 1} 格減一">−</button><output>${qtyFor[k] || 0}</output><button type="button" data-n="${k}" data-d="1" aria-label="第 ${k + 1} 格加一">＋</button></div>` : ''}</div>`).join('');
  boxes.forEach((_, k) => cropThumb(k)); cropSum();
}
function cropSum() {
  const n = isNew() ? qtyFor.reduce((a, q, k) => a + (pickFor[k] ? q : 0), 0) : 0, m = pickFor.filter(Boolean).length;
  $('c-save').textContent = isNew() ? `建立 ${m} 款${n ? `，取得 ${n} 件` : ''}` : '存進圖鑑';
}
$('c-map').onclick = e => {
  const b = e.target.closest('[data-n]'); if (!b) return;
  const k = b.dataset.n; qtyFor[k] = Math.max(0, (qtyFor[k] || 0) + +b.dataset.d); b.closest('.step').querySelector('output').textContent = qtyFor[k]; cropSum();
};
$('c-fill').onchange = () => { const q = qtyFor; cropMap(); qtyFor = q; cropMap(false); };
const syncCropCat = () => document.querySelectorAll('#c-new [data-newcat]').forEach(e => e.hidden = val('c-cat') !== '+');
$('c-cat').onchange = syncCropCat;
async function cropCreate(im) { // 每格建立一款圖庫資料；有標件數的同時登記取得
  const name = val('c-name'), url = val('c-url'), at = Date.now(), ops = [], seen = {};
  const use = pickFor.map((id, k) => ({ id, b: boxes[k], q: qtyFor[k] || 0 })).filter(x => x.id);
  if (!name) throw new Error('請填款式名稱。');
  if (url && !/^https?:\/\//.test(url)) throw new Error('商品連結要以 https:// 開頭。');
  if (!use.length) throw new Error('請至少替一格選擇角色。');
  if (qtyFor.some((q, k) => q && !pickFor[k])) throw new Error('有標了件數卻沒選角色的格子，請選角色。');
  const to = catF('c-', ops), made = ops[0]?.[2], c = made || catOf(to);
  const dup = use.find(x => x.id !== '*' && entries(x.id, to).some(e => e.name === name));
  if (dup) throw new Error(`${charOf(dup.id).name}在「${c.name}」已經有「${name}」。請改名稱，或到角色頁按「管理圖庫」換圖。`);
  const got = use.filter(x => x.q), totals = Engine.split(numF('c-total', '金額'), got.map(x => x.q)), W = im.naturalWidth, H = im.naturalHeight;
  for (const [k, x] of use.entries()) {
    const n = seen[x.id] = (seen[x.id] || 0) + 1, nm = name + (n > 1 ? ` (${n})` : ''), other = x.id === '*', blob = await canvasOf(im, x.b.x * W, x.b.y * H, x.b.w * W, x.b.h * H), id = uid();
    const photo = () => { const ph = uid(); ops.push(['put', 'photos', { id: ph, blob }]); return ph; };
    if (!other) ops.push(['put', 'lib', { id, own: true, char: x.id, cat: to, name: nm, url, at: at + k, photo: photo() }]);
    if (other || x.q) { x.item = uid(); ops.push(['put', 'items', { id: x.item, at: at - k, name: `${c.name} ${nm} ${other ? '其他' : charOf(x.id).name}`, type: c.type, series: c.name, chars: other ? [] : [x.id], keep: 1, loc: '', note: '', url, photo: photo(), ...(!other && { src: { key: `${x.id}/${to}/`, lib: id } }) }]); }
  }
  got.forEach((x, i) => ops.push(['put', 'txs', { id: uid(), at: at + i, k: 'in', way: 'buy', item: x.item, qty: x.q, date: val('c-date'), total: totals[i], cur: 'TWD', rate: null, fee: null, party: val('c-party'), cond: CONDS[0], note: '' }]));
  sheet = null; await commit(ops); keepSafe();
  $('c-work').hidden = true; for (const id of ['c-file', 'c-name', 'c-url', 'c-total', 'c-party', 'c-catname']) $(id).value = '';
  const first = use.find(x => x.id !== '*'); if (first) { cat = to; ls.set('cat', to); mode = ''; }
  location.hash = first ? 'c-' + first.id : 'album'; toast(`已建立「${c.name} ${name}」${use.length} 款`);
}
function dragging(e, move) {
  e.preventDefault(); const r = $('c-stage').getBoundingClientRect(), el = e.target; let x = e.clientX, y = e.clientY;
  el.setPointerCapture(e.pointerId);
  el.onpointermove = v => { move((v.clientX - x) / r.width, (v.clientY - y) / r.height); x = v.clientX; y = v.clientY; };
  el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; };
}
const moveCorner = (id, dx, dy) => {
  if (id === 'c-tl') { frame.x = clamp(frame.x + dx, 0, frame.r - .03); frame.y = clamp(frame.y + dy, 0, frame.b - .03); }
  else { frame.r = clamp(frame.r + dx, frame.x + .03, 1); frame.b = clamp(frame.b + dy, frame.y + .03, 1); }
  const keep = pickFor, q = qtyFor; cropGrid(); pickFor = keep; qtyFor = q; cropMap(false);
};
for (const id of ['c-tl', 'c-br']) {
  $(id).onpointerdown = e => dragging(e, (x, y) => moveCorner(id, x, y));
  $(id).onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); moveCorner(id, d[0] * .005, d[1] * .005); } };
}
$('c-boxes').onpointerdown = e => { const k = e.target.dataset.k, b = boxes[k]; if (b) dragging(e, (x, y) => { b.x = clamp(b.x + x, 0, 1 - b.w); b.y = clamp(b.y + y, 0, 1 - b.h); cropPlace(); cropThumb(k); }); };
$('c-map').onchange = e => { if (e.target.dataset.k) { pickFor[e.target.dataset.k] = e.target.value; cropSum(); } };
$('c-cols').oninput = $('c-rows').oninput = cropGrid; $('c-pad').oninput = () => moveCorner('c-tl', 0, 0);
$('c-series').onchange = () => cropMap(); $('c-file').onchange = () => cropLoad($('c-file').files[0]);
$('c-paste').onclick = () => readClip().then(cropLoad).catch(e => $('c-err').textContent = e.message);
$('c-save').onclick = () => guard($('c-save'), $('c-err'), async () => {
  if (isNew()) return cropCreate($('c-img'));
  const toFace = val('c-series') === '@faces', use = pickFor.map((id, k) => ({ i: toFace ? charOf(id) : itemOf(id), b: boxes[k] })).filter(x => x.i), im = $('c-img'), ops = [], back = [];
  if (!use.length) throw new Error('請至少替一格選擇款式。');
  if (new Set(use.map(x => x.i.id)).size < use.length) throw new Error('有兩格選了同一款，請修改其中一格。');
  if (toFace) {
    const list = []; for (const { i, b } of use) list.push([i.id, await canvasOf(im, b.x * im.naturalWidth, b.y * im.naturalHeight, b.w * im.naturalWidth, b.h * im.naturalHeight)]);
    await setFaces(list); $('c-work').hidden = true; $('c-file').value = ''; location.hash = 'faces'; toast(`已更換 ${list.length} 位角色的圖片`); return;
  }
  for (const { i, b } of use) {
    const W = im.naturalWidth, H = im.naturalHeight, p = { id: uid(), blob: await canvasOf(im, b.x * W, b.y * H, b.w * W, b.h * H) };
    const old = i.photo && await Store.get('photos', i.photo);
    ops.push(['put', 'photos', p], ['put', 'items', { ...i, photo: p.id }]); back.push(['del', 'photos', p.id], ['put', 'items', i]);
    if (i.photo) ops.push(['del', 'photos', i.photo]);
    if (old) back.push(['put', 'photos', old]);
  }
  await commit(ops); keepSafe();
  $('c-work').hidden = true; $('c-file').value = ''; location.hash = 'album';
  toast(`已放上 ${use.length} 張圖片`, () => commit(back).catch(e => toast(e.message)));
});
// 貼上與拖放：品項表單開著時給該品項，在切圖頁時給切圖
const dropTo = () => editing && ['item', 'face'].includes(editing.kind) ? usePhoto : !$('v-crop').hidden && !document.querySelector('dialog[open]') ? cropLoad : null;
document.addEventListener('paste', e => { const f = imageIn(e.clipboardData), to = dropTo(); if (f && to) { e.preventDefault(); to(f); } });
document.addEventListener('dragover', e => { if (dropTo() && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => { const to = dropTo(); if (to && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); to(imageIn(e.dataTransfer)); } });

/* ---------- 紀錄與總覽 ---------- */
function renderRecords() {
  keepSel('r-year', opts([['', '全部年份'], ...[...new Set(txs.map(t => (t.date || '').slice(0, 4)).filter(Boolean))].sort().reverse().map(y => [y, y + ' 年'])]));
  const k = val('r-kind'), y = val('r-year');
  const list = txs.filter(t => (!y || t.date?.startsWith(y)) && (!k || { in: t.k === 'in', swap: t.k === 'swap', sell: t.way === 'sell', out: t.k === 'out' && t.way !== 'sell', open: t.way === 'sell' && t.state !== 'done' }[k])).sort(byDate);
  $('rlist').innerHTML = recs(list.slice(0, rshown)) || '<p class="dim">沒有符合的紀錄。打開任一件周邊，就能登記取得、售出或交換。</p>';
  $('r-more').hidden = list.length <= rshown;
}
function countSums() {
  const s = calc.sum, [a, b, c, d] = $('sum').querySelectorAll('.figs strong');
  countUp($('sum').querySelector('.hero strong'), s.spent); countUp(a, s.income); countUp(b, s.gain, signed); countUp(c, s.stock); countUp(d, s.due);
}
function renderSummary() {
  const s = calc.sum, un = (n, w) => n ? `<span class="dim">另有 ${n} ${w}</span>` : '';
  $('b-hide').textContent = hide ? '顯示金額' : '隱藏金額';
  const per = CHARS.map(c => ({ c, n: items.reduce((a, i) => a + (i.chars?.includes(c.id) ? inv(i.id).held : 0), 0) })).filter(x => x.n).sort((a, b) => b.n - a.n), max = per[0]?.n;
  $('sum').innerHTML = `<div class="hero">${shards(HERO)}<span><i aria-hidden="true">TOTAL</i>取得總支出</span><strong>${money(s.spent)}</strong>${s.spentUnknown ? `<small>另有 ${s.spentUnknown} 筆金額不明</small>` : ''}</div>
    <div class="figs">
    <div>售出實收<strong>${money(s.income)}</strong><span class="dim">已售出 ${s.sold} 件</span></div>
    <div>售出損益<strong>${signed(s.gain)}</strong>${un(s.gainUnknown, '筆無法計算')}</div>
    <div>目前庫存成本<strong>${money(s.stock)}</strong>${un(s.stockUnknown, '件成本不明')}</div>
    ${s.due ? `<div class="due">已預訂待收款<strong>${money(s.due)}</strong></div>` : ''}</div>
    <p class="dim">支出含運費、代購費與交換差額。實收已扣手續費與運費。已預訂的售出要等收款後才計入。</p>
    <h3>各角色持有數</h3>${per.map(x => `<div class="bar"><span>${esc(x.c.name)}</span><span class="seg"><i style="--c:${x.c.color};width:${x.n / max * 100}%"></i></span><span>${x.n} 件</span></div>`).join('') || '<p class="dim">登錄周邊後會顯示在這裡。</p>'}`;
}

/* ---------- 做售圖 ---------- */
// 售圖設定存在品項的 sale：{on, price 每件台幣, qty, mode, photo 實拍照, real 目前圖片就是實拍}；移出清單只關掉 on，售價留著
const SALE_MODES = { sell: '售', swap: '換', both: '售或換', sold: '已售出' };
const saleOf = i => ({ mode: 'sell', price: null, ...i.sale, on: true, qty: Math.max(1, Math.min(inv(i.id).held, i.sale?.qty || spare(i) || 1)) });
const saleItems = () => sortedItems().filter(i => i.sale?.on);
let saleUrls = [], saleFiles = [];
const saleStale = () => { saleUrls.forEach(u => URL.revokeObjectURL(u)); saleUrls = []; saleFiles = []; $('sa-out').textContent = ''; $('sa-err').textContent = ''; };
async function saveSale(i, patch) { // 直接寫入、不重畫清單，輸入時才不會跳掉
  const old = i.sale; i.sale = { ...i.sale, ...patch }; saleStale();
  try { await Store.write([['put', 'items', i]]); } catch { i.sale = old; renderSale(); toast('沒有存進去，請再試一次。'); }
}
function renderSale() {
  const list = saleItems(), more = items.filter(i => spare(i) && !i.sale?.on);
  if (!val('sa-title')) $('sa-title').value = ls.get('sale-title') || '售／換　世界計畫周邊'; if (!$('sa-note').value) $('sa-note').value = ls.get('sale-note') || '';
  $('sa-spare').hidden = !more.length; $('sa-spare').textContent = `加入可交換的 ${more.length} 款`;
  $('sa-n').textContent = list.length ? `已選 ${list.length} 款${list.length > 12 ? `，會分成 ${Math.ceil(list.length / SaleImage.perPage(list.length))} 張圖` : ''}。` : '還沒有挑周邊。'; $('sa-go').hidden = !list.length;
  $('sa-list').innerHTML = list.map(i => { const v = inv(i.id), s = i.sale; return `<div class="sale" data-sale="${esc(i.id)}"><div class="pic">${s.photo ? `<img data-ph="${esc(s.photo)}" alt="">` : pic(i)}</div><div class="nm"><b>${esc(label(i))}</b>${v.held ? '' : '<p class="dim">已經沒有庫存，圖上會標「已售出」。</p>'}</div>
    <div class="sf"><label>每件售價<input data-s="price" inputmode="decimal" value="${esc(s.price)}" placeholder="歡迎詢價"></label><label>件數（有 ${v.held}）<input data-s="qty" inputmode="numeric" value="${esc(Math.max(1, Math.min(v.held || 1, s.qty || 1)))}"></label><label>狀態<select data-s="mode">${opts(Object.entries(SALE_MODES), s.mode || 'sell')}</select></label></div>
    <div class="acts"><label class="up">${s.photo ? '重換實拍照' : '換成實拍照'}<input type="file" accept="image/*" data-s="file"></label>${s.photo ? '<button type="button" data-s="unphoto">改回原圖</button>' : i.photo ? `<label class="check"><input type="checkbox" data-s="real"${s.real ? ' checked' : ''}>已是實拍</label>` : ''}<button type="button" data-s="out"${v.held ? '' : ' hidden'}>登記售出</button><button type="button" data-s="off">移出</button></div></div>`; }).join('');
  fillPics($('sa-list'));
}
$('sa-list').onchange = async e => {
  const k = e.target.dataset.s, i = k && itemOf(e.target.closest('[data-sale]').dataset.sale), v = e.target.value.replace(/[,，\s]/g, ''); if (!i) return;
  if (k === 'mode') return saveSale(i, { mode: e.target.value });
  if (k === 'real') return saveSale(i, { real: e.target.checked });
  if (k === 'price') { const n = v === '' ? null : Number(v); if (n !== null && !(Number.isFinite(n) && n >= 0)) { e.target.value = i.sale.price ?? ''; return toast('售價要填數字，不能小於 0。'); } return saveSale(i, { price: n }); }
  if (k === 'qty') { const n = Number(v), max = Math.max(1, inv(i.id).held); if (!Number.isInteger(n) || n < 1 || n > max) { e.target.value = Math.min(max, i.sale.qty || 1); return toast(`件數要填 1 到 ${max}。`); } return saveSale(i, { qty: n }); }
  if (k === 'file' && e.target.files[0]) {
    try { const blob = await shrink(e.target.files[0]), id = uid(), now = itemOf(i.id); saleStale(); await commit([['put', 'photos', { id, blob }], ...(now.sale.photo ? [['del', 'photos', now.sale.photo]] : []), ['put', 'items', { ...now, sale: { ...now.sale, photo: id } }]]); toast('已換成實拍照'); } catch (x) { toast(x.message); }
  }
};
$('sa-list').onclick = e => {
  const b = e.target.closest('button[data-s]'); if (!b) return; const i = itemOf(b.closest('[data-sale]').dataset.sale), k = b.dataset.s, back = i;
  if (k === 'out') return openForm('out', { item: i.id });
  saleStale();
  if (k === 'off') commit([['put', 'items', { ...i, sale: { ...i.sale, on: false } }]]).then(() => toast('已移出售圖', () => commit([['put', 'items', { ...itemOf(i.id), sale: back.sale }]]).catch(x => toast(x.message)))).catch(x => toast(x.message));
  if (k === 'unphoto') { const { photo, ...sale } = i.sale; commit([['del', 'photos', photo], ['put', 'items', { ...i, sale }]]).catch(x => toast(x.message)); }
};
$('sa-title').oninput = () => { ls.set('sale-title', $('sa-title').value); saleStale(); }; $('sa-note').oninput = () => { ls.set('sale-note', $('sa-note').value); saleStale(); };
$('sa-spare').onclick = () => { saleStale(); commit(items.filter(i => spare(i) && !i.sale?.on).map(i => ['put', 'items', { ...i, sale: { ...saleOf(i), qty: spare(i) } }])).catch(e => toast(e.message)); };
$('sa-add').onclick = () => {
  const f = $('form'), all = sortedItems().filter(i => inv(i.id).held || i.sale?.on), on = new Set(all.filter(i => i.sale?.on).map(i => i.id));
  f.innerHTML = `<form><h2>挑選周邊</h2><label>搜尋<input id="sp-q" type="search" placeholder="名稱、角色、系列"></label><div id="sp-list"></div><p class="err" id="e" role="alert"></p><div class="acts stick"><button class="main" id="ok"></button><button type="button" id="no">取消</button></div></form>`;
  const count = () => $('ok').textContent = `確定（${on.size} 款）`;
  const show = () => { const q = val('sp-q').toLowerCase(), l = all.filter(i => !q || [i.name, i.series, i.type, ...(i.chars || []).map(c => charOf(c)?.name)].join(' ').toLowerCase().includes(q)); $('sp-list').innerHTML = l.slice(0, 200).map(i => `<label class="pickrow"><input type="checkbox" value="${esc(i.id)}"${on.has(i.id) ? ' checked' : ''}><span class="pic">${pic(i)}</span><span><b>${esc(label(i))}</b><small>持有 ${inv(i.id).held}${spare(i) ? `，可交換 ${spare(i)}` : ''}</small></span></label>`).join('') || `<p class="dim">${all.length ? '沒有符合的周邊。' : '目前沒有持有中的周邊。'}</p>`; if (l.length > 200) $('sp-list').insertAdjacentHTML('beforeend', '<p class="dim">只顯示前 200 款，請用搜尋縮小範圍。</p>'); fillPics($('sp-list')); };
  $('sp-q').oninput = show; $('sp-list').onchange = e => { e.target.checked ? on.add(e.target.value) : on.delete(e.target.value); count(); }; $('no').onclick = () => f.close();
  f.querySelector('form').onsubmit = e => { e.preventDefault(); guard($('ok'), $('e'), async () => { saleStale(); await commit(all.map(x => itemOf(x.id)).filter(i => i && on.has(i.id) !== !!i.sale?.on).map(i => ['put', 'items', { ...i, sale: on.has(i.id) ? saleOf(i) : { ...i.sale, on: false } }])); f.close(); }); };
  show(); count(); f.showModal(); f.scrollTop = 0;
};
$('sa-go').onclick = () => guard($('sa-go'), $('sa-err'), async () => {
  saleStale(); const tmp = [], cells = [];
  try {
    for (const i of saleItems()) {
      const s = i.sale, held = inv(i.id).held, ph = s.photo || i.photo, p = ph && await Store.get('photos', ph); let img = null;
      if (p) { const u = URL.createObjectURL(p.blob); tmp.push(u); img = new Image(); img.src = u; await img.decode().catch(() => img = null); }
      cells.push({ name: label(i), img, color: charOf(i.chars?.[0])?.color, price: s.price ?? null, qty: Math.max(1, Math.min(held || 1, s.qty || 1)), mode: held ? s.mode || 'sell' : 'sold', real: !!(s.photo || s.real) });
    }
    if (!cells.length) throw new Error('請先挑選周邊。');
    const blobs = await SaleImage.make(cells, { title: val('sa-title') || '售／換　世界計畫周邊', note: val('sa-note') });
    saleFiles = blobs.map((b, k) => new File([b], `售圖-${today()}${blobs.length > 1 ? '-' + (k + 1) : ''}.jpg`, { type: 'image/jpeg' })); saleUrls = blobs.map(b => URL.createObjectURL(b));
    $('sa-out').innerHTML = `<h3>做好了</h3><div class="acts"><button type="button" class="main" id="sa-save">${isIOS ? '儲存或分享' : '下載圖片'}${blobs.length > 1 ? `（${blobs.length} 張）` : ''}</button></div>${saleUrls.map((u, k) => `<img src="${u}" alt="售圖第 ${k + 1} 張">`).join('')}`;
    $('sa-save').onclick = async () => { if (await saveFiles(saleFiles)) toast(isIOS ? '已送出' : '已開始下載'); }; $('sa-out').scrollIntoView({ block: 'start' });
  } finally { tmp.forEach(u => URL.revokeObjectURL(u)); }
});

/* ---------- 備份 ---------- */
// iPhone、iPad 用分享面板存檔（可選「儲存到檔案」），其他裝置直接下載。回傳 false 代表使用者取消
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const saveFile = (name, parts, type) => saveFiles([new File(parts, name, { type })]);
async function saveFiles(files) {
  if (isIOS && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  files.forEach(f => download(f.name, [f], f.type)); return true;
}
function download(name, parts, type) {
  const u = URL.createObjectURL(new Blob(parts, { type })), a = document.createElement('a');
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
const toData = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
const fromData = s => { const [h, d] = s.split(','), bin = atob(d); return new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: h.slice(5).split(';')[0] }); };
$('x-json').onclick = async () => {
  $('x-json').disabled = true;
  try {
    const photos = await Store.all('photos'), parts = [`{"app":"pjsk-goods","v":1,"items":${JSON.stringify(items)},"txs":${JSON.stringify(txs)},"lib":${JSON.stringify(lib)},"photos":[`];
    for (const [k, p] of photos.entries()) parts.push((k ? ',' : '') + JSON.stringify({ id: p.id, data: await toData(p.blob) }));
    if (await saveFile(`周邊圖鑑備份-${today()}.json`, [...parts, ']}'], 'application/json')) { ls.set('backup', Date.now()); renderBackupNote(); toast('備份檔已送出，請確認有存到檔案'); }
  } catch { toast('備份沒有成功，請再試一次。'); }
  $('x-json').disabled = false;
};
// 開頭是 = + - @ 的文字會被試算表當公式，前面補單引號
const csv = rows => ['\ufeff' + rows.map(r => r.map(v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n')];
const r2 = n => n === null || n === undefined ? '' : Math.round(n * 100) / 100;
$('x-items').onclick = () => download(`周邊庫存-${today()}.csv`, csv([['名稱', '角色', '種類', '系列', '持有', '保留', '可交換', '庫存成本(台幣)', '成本不明件數', '收納位置', '備註'],
  ...sortedItems().map(i => { const v = inv(i.id); return [i.name, (i.chars || []).map(c => charOf(c)?.name).join('、'), i.type, i.series, v.held, i.keep, spare(i), r2(v.cost), v.unknown, i.loc, i.note]; })]), 'text/csv');
$('x-txs').onclick = () => download(`周邊進出紀錄-${today()}.csv`, csv([['日期', '類型', '品項', '數量', '換入品項', '換入數量', '金額', '幣別', '匯率', '手續費或運費(台幣)', '售出運費(台幣)', '交換差額(台幣)', '取得成本(台幣)', '售出實收(台幣)', '損益(台幣)', '對象或來源', '平台', '進度', '狀況', '備註'],
  ...[...txs].sort(byDate).map(t => { const r = calc.res[t.id]; return [t.date, t.k === 'swap' ? '交換' : (t.k === 'in' ? IN_WAYS : OUT_WAYS)[t.way], label(itemOf(t.item)), t.qty, t.inItem ? label(itemOf(t.inItem)) : '', t.inQty, t.total, t.cur, t.rate, t.fee, t.ship, t.cash, r2(r.cost), r2(r.net), r2(r.gain), t.party, t.place, t.way === 'sell' ? STATES[t.state] : '', t.cond, t.note]; })]), 'text/csv');
$('i-file').onchange = async e => {
  backup = null; $('i-go').hidden = true;
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text()), id = r => typeof r?.id === 'string' && r.id, q = n => Number.isInteger(n) && n > 0, s = (o, ...ks) => ks.every(k => o[k] == null || typeof o[k] === 'string');
    const okSale = x => x == null || (typeof x === 'object' && (x.price == null || (Number.isFinite(x.price) && x.price >= 0)) && (x.qty == null || q(x.qty)) && (x.mode == null || Object.hasOwn(SALE_MODES, x.mode)) && s(x, 'photo'));
    const okItem = i => id(i) && typeof i.name === 'string' && s(i, 'type', 'series', 'loc', 'note', 'photo', 'url') && okSale(i.sale) && (i.chars == null || Array.isArray(i.chars))
      && (i.src == null || (typeof i.src.key === 'string' && s(i.src, 'lib') && (i.src.sig == null || (Array.isArray(i.src.sig) && i.src.sig.length === 64))));
    const okLib = r => id(r) && s(r, 'name', 'photo', 'url', 'char', 'cat', 'type', 'kind') && (r.kind !== 'cat' || (r.name && r.type)) && (!r.own || (charOf(r.char) && r.cat && r.name));
    const okTx = t => id(t) && typeof t.item === 'string' && q(t.qty) && s(t, 'date', 'party', 'note', 'place', 'lot', 'cond')
      && (t.k === 'in' ? t.way in IN_WAYS : t.k === 'out' ? t.way in OUT_WAYS : t.k === 'swap' && typeof t.inItem === 'string' && q(t.inQty));
    if (d.app !== 'pjsk-goods' || d.v !== 1 || !d.items.every(okItem) || !d.txs.every(okTx) || !(d.lib ||= []).every(okLib) || !d.photos.every(p => id(p) && /^data:image\/[a-z]+;base64,/.test(p.data))) throw 0;
    backup = d; $('i-msg').textContent = `備份裡有 ${d.items.length} 款周邊、${d.txs.length} 筆紀錄、${d.lib.length} 筆圖庫修改、${d.photos.length} 張照片。`; $('i-go').hidden = false;
  } catch { $('i-msg').textContent = '這不是周邊圖鑑的備份檔，或檔案已損壞。'; }
};
$('i-go').onclick = () => guard($('i-go'), $('i-msg'), async () => {
  const d = backup, merged = new Map(txs.map(t => [t.id, t])); d.txs.forEach(t => merged.set(t.id, t));
  if (Engine.newShort(txs, [...merged.values()]).length) throw new Error('還原後會有售出數量超過庫存的紀錄，所以沒有還原。請確認備份檔與目前資料是同一份收藏。');
  await commit([...d.items.map(r => ['put', 'items', r]), ...d.txs.map(r => ['put', 'txs', r]), ...d.lib.map(r => ['put', 'lib', r]), ...d.photos.map(p => ['put', 'photos', { id: p.id, blob: fromData(p.data) }])]);
  urls.clear(); faces.clear(); sheet = null; render(); keepSafe(); backup = null; $('i-file').value = ''; $('i-go').hidden = true; $('i-msg').textContent = '還原完成。';
});
function keepSafe() { navigator.storage?.persist?.().catch(() => {}); }
function renderBackupNote() {
  const last = +ls.get('backup') || 0, first = Math.min(...items.map(i => i.at)), days = Math.floor((Date.now() - (last || first)) / 864e5);
  $('status').hidden = !items.length || days < 30;
  $('status').innerHTML = `${last ? `上次備份是 ${days} 天前` : '你還沒有備份過'}。資料只存在這個瀏覽器，<a href="#backup">現在下載備份</a>`;
  $('b-last').textContent = last ? `上次備份：${new Date(last).toLocaleDateString('zh-TW')}` : '還沒有備份過。';
}

/* ---------- 動畫 ---------- */
// 只在換頁、換類別時播放；存檔後重畫同一頁不重播。系統開啟「減少動態效果」時全部關閉
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const enterT = new WeakMap();
function enter(e) {
  if (calm.matches) return;
  clearTimeout(enterT.get(e)); e.classList.remove('enter'); void e.offsetWidth; e.classList.add('enter');
  enterT.set(e, setTimeout(() => e.classList.remove('enter'), 1100));
}
// 卡片進場：在畫面內的依序出現，下面的捲到才播。元素本來就看得到，動畫沒跑也不會少東西
const MOVES = { rise: { opacity: 0, translate: '0 18px' }, slide: { opacity: 0, translate: '-26px 0' }, pop: { opacity: 0, scale: .6 }, grow: { clipPath: 'inset(0 100% 0 0)' } };
const PLAY = [['.unit', 'rise', 60], ['.unit .who', 'pop', 30], ['#strip>*', 'pop', 18], ['#s-types>*,#s-cats>*', 'slide', 25], ['#s-grid>*,#grid>*,#c-own .card', 'rise', 28],
  ['#fc-grid>*', 'pop', 20], ['#z-help li', 'pop', 70], ['.rec', 'slide', 35], ['.sale', 'rise', 50], ['#qgrid>*', 'rise', 28], ['#c-map>*', 'rise', 28],
  ['.figs>*', 'rise', 70], ['.bar', 'slide', 45], ['.bar .seg i', 'grow', 45], ['.hd .pic', 'pop', 0], ['.hd>div:last-child>*', 'rise', 35]];
const move = (e, kind, delay = 0) => { e.getAnimations().forEach(a => a.id === 'in' && a.cancel()); e.animate([MOVES[kind], {}], { id: 'in', duration: kind === 'grow' ? 650 : 360, delay, easing: kind === 'pop' ? 'cubic-bezier(.3,1.5,.5,1)' : 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }); };
const later = new WeakMap(), seen = new IntersectionObserver(es => { const n = {}; for (const x of es) if (x.isIntersecting) { seen.unobserve(x.target); const [kind, gap] = later.get(x.target); n[kind] = (n[kind] ?? -1) + 1; move(x.target, kind, Math.min(n[kind], 8) * gap); } }, { rootMargin: '0px 0px 30px' });
function play(root, from = 0) {
  if (calm.matches) return;
  for (const [sel, kind, gap] of PLAY) {
    let n = 0; const list = [...root.querySelectorAll(sel)].slice(from).map(e => [e, e.getBoundingClientRect()]); // 先量完再動，避免反覆重排
    for (const [e, r] of list) { if (!r.width && !r.height) continue; if (r.top < innerHeight && r.bottom > 0) move(e, kind, Math.min(n++, 12) * gap); else { later.set(e, [kind, gap]); seen.observe(e); } }
  }
}
const bump = e => { if (e && !calm.matches) e.animate([{ scale: 1 }, { scale: 1.35, offset: .35 }, { scale: 1 }], { duration: 320, easing: 'ease-out' }); };
document.addEventListener('click', e => bump(e.target.closest('.step button')?.closest('.step').querySelector('output')));
function countUp(e, n, show = fmt) { // 金額從 0 跳到定值；中途重畫時 e 已移除，就停下
  if (!e || calm.matches || hide || !n) return;
  const end = e.textContent, t0 = performance.now(), step = t => { if (!e.isConnected) return; const k = Math.min(1, Math.max(0, (t - t0) / 650)); e.textContent = k < 1 ? show(n * (1 - (1 - k) ** 3)) : end; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
let lastView = '';
const tri = (c, fill) => `<path d="M0-10 8.700 5H-8.700z" ${fill ? `fill="${c}"` : `fill="none" stroke="${c}" stroke-width="2"`}/>`;
// 卡片裡的碎片：[左右位置 %, 大小, 秒數, 顏色, 實心, 濃度]。位置依時間推算，存檔重畫時才不會跳回原點
const shards = list => `<span class="shards" aria-hidden="true">${list.map(([x, size, sec, c, fill, o], k) => {
  const at = ((k * 37 + 11) / 100 + performance.now() / 1000 / sec) % 1;
  return `<u style="--x:${x}%;--s:${size}px;--t:${sec}s;--d:${(-sec * at).toFixed(2)}s;--y:${95 - (k * 37 + 11) % 100}%;--o:${o};--r:${k * 47 % 120}deg;--turn:${k % 2 ? -240 : 300}deg"><svg viewBox="-12 -12 24 24">${tri(c, fill)}</svg></u>`;
}).join('')}</span>`;
const HERO = [[60, 14, 9, '#33ccbb', 0, .6], [67, 22, 13, '#aa77ee', 1, .6], [73, 13, 8, '#ffcc33', 1, .7], [79, 28, 16, '#33ccbb', 0, .6], [84, 17, 11, '#ff5599', 0, .7], [89, 15, 10, '#33ccbb', 1, .6], [94, 24, 14, '#ffcc33', 0, .6], [97, 14, 12, '#ff5599', 1, .6], [40, 16, 15, '#5588ff', 1, .3], [22, 20, 18, '#aa77ee', 0, .3]];
const CHEAD = [[34, 14, 12, '#fff', 0, .35], [48, 22, 16, '#fff', 1, .22], [60, 13, 10, '#fff', 1, .35], [70, 26, 18, '#fff', 0, .35], [82, 16, 13, '#fff', 1, .28], [93, 20, 15, '#fff', 0, .4]];
document.querySelector('header').insertAdjacentHTML('afterbegin', shards([[4, 16, 14, '#33ccbb', 1, .4], [20, 20, 19, '#aaddff', 0, .3], [36, 13, 12, '#ffcc33', 1, .5], [44, 18, 15, '#5588ff', 1, .6], [50, 14, 11, '#ff5599', 0, .7], [57, 24, 18, '#aaddff', 0, .5], [68, 14, 13, '#33ccbb', 1, .6], [77, 20, 16, '#ff5599', 0, .6], [88, 15, 12, '#ffcc33', 1, .5], [97, 22, 17, '#aaddff', 0, .5]]));
// 背景碎片：[左右位置 %, 大小, 秒數, 顏色, 實心]。靠邊的明顯，中間的很淡，不干擾文字
$('bg').innerHTML = [[2, 22, 24, '#33ccbb', 1], [5, 14, 31, '#ff5599', 0], [1, 30, 38, '#5588ff', 0], [4, 12, 20, '#ffcc33', 1], [98, 24, 27, '#ff5599', 1], [95, 16, 22, '#33ccbb', 0], [99, 32, 41, '#aa77ee', 0], [96, 13, 33, '#ffcc33', 1],
  [16, 26, 36, '#5588ff', 1], [30, 18, 29, '#33ccbb', 0], [44, 34, 46, '#ff5599', 0], [58, 20, 34, '#ffcc33', 1], [70, 28, 40, '#33ccbb', 1], [84, 18, 30, '#aa77ee', 0]].map(([x, size, sec, c, fill], k) => {
  const at = (k * 37 + 11) % 100; // 目前飄到哪裡（0 在底部），錯開才不會排成一列
  return `<svg viewBox="-12 -12 24 24" style="--x:${x}%;--s:${size}px;--t:${sec}s;--d:${-sec * at / 100}s;--y:${100 - at}vh;--r:${k * 47 % 120}deg;--turn:${k % 2 ? -200 : 240}deg;--o:${x < 8 || x > 92 ? .55 : .16}">${tri(c, fill)}</svg>`;
}).join('');

/* ---------- 畫面切換 ---------- */
const VIEWS = ['home', 'char', 'faces', 'tools', 'album', 'sale', 'quick', 'crop', 'records', 'summary', 'backup'];
const PARENT = { char: 'home', faces: 'tools', sale: 'album', quick: 'tools', crop: 'tools', backup: 'tools' };
function render() {
  const h = location.hash.slice(1), who = h.startsWith('c-') && charOf(h.slice(2)), v = who ? 'char' : VIEWS.includes(h) && h !== 'char' ? h : 'home';
  VIEWS.forEach(x => $('v-' + x).hidden = x !== v);
  document.querySelectorAll('header nav a').forEach(a => a.hash === '#' + (PARENT[v] || v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const was = [...$('counts').querySelectorAll('dd')].map(e => e.textContent);
  $('counts').innerHTML = [['款持有', items.filter(i => inv(i.id).held).length], ['件庫存', calc.sum.held], ['件可交換', items.reduce((s, i) => s + spare(i), 0)]].map(([t, n]) => `<div><dt>${t}</dt><dd>${n}</dd></div>`).join('');
  $('counts').querySelectorAll('dd').forEach((e, k) => { if (was[k] !== undefined && was[k] !== e.textContent) bump(e); }); // 數字有變就跳一下
  $('empty').hidden = items.length > 0; $('albumbox').hidden = !items.length;
  $('units').innerHTML = unitChips(unit, true);
  keepSel('f-char', opts([['', '全部角色'], ...CHARS.filter(c => !unit || c.unit === unit).map(c => [c.id, c.name])]));
  keepSel('f-type', opts([['', '全部種類'], ...uniq(i => i.type).map(t => [t, t])]));
  keepSel('f-series', opts([['', '全部系列'], ...uniq(i => i.series).map(t => [t, t])]));
  const sers = uniq(i => i.series).map(t => [t, t]);
  keepSel('q-pick', opts(sers)); { const v = val('c-cat') || cat; $('c-cat').innerHTML = opts([...cats().map(c => [c.id, c.name]), ['+', '＋ 建立新類別']], v); if ($('c-cat').selectedIndex < 0) $('c-cat').selectedIndex = 0; syncCropCat(); }
  keepSel('c-series', opts([['@new', '建立新系列'], ['@faces', '角色圖片（首頁用）'], ...sers.map(([v]) => [v, '換圖：' + v])]));
  const dl = (id, a) => $(id).innerHTML = [...new Set(a)].filter(Boolean).map(x => `<option value="${esc(x)}">`).join('');
  dl('dl-type', [...TYPES, ...uniq(i => i.type)]); dl('dl-series', uniq(i => i.series)); dl('dl-loc', uniq(i => i.loc)); dl('dl-party', txs.map(t => t.party));
  if (v === 'album') renderAlbum();
  if (v === 'sale') renderSale();
  if (v === 'quick') { if (!val('q-date')) $('q-date').value = today(); renderQuick(); }
  if (v === 'home') renderHome();
  if (v === 'char') renderChar(who.id); else { seq++; delete $('s-msg').dataset.busy; }
  if (v === 'faces') renderFaces();
  if (v === 'tools') renderTools();
  if (v === 'crop') { if (cropTo) { $('c-series').value = cropTo; cropTo = ''; } cropMap(); }
  if (v === 'records') renderRecords();
  if (v === 'summary') renderSummary();
  const key = who ? v + who.id : v; if (key !== lastView) { lastView = key; enter($('v-' + v)); play($('v-' + v)); if (v === 'summary') countSums(); }
  renderBackupNote(); renderLibNote();
  if (detailId && $('detail').open) openDetail(detailId);
}
$('empty').innerHTML = `<h2>還沒有收藏</h2><p class="lead">從圖鑑選一位角色，點你有的周邊就能登錄。登錄過的都會集中在這裡。</p><div class="acts"><a class="btn main" href="#home">選角色</a><a class="btn" href="#backup">從備份還原</a></div>`;
// 深淺色：沒按過就跟著系統，按過就記住選擇
const sysDark = matchMedia('(prefers-color-scheme:dark)'), isDark = () => (document.documentElement.dataset.theme || (sysDark.matches ? 'dark' : 'light')) === 'dark';
function renderTheme() {
  const d = isDark(); $('b-theme').setAttribute('aria-checked', d); $('b-theme').title = d ? '切換成淺色' : '切換成深色';
}
$('b-theme').onclick = () => { const t = isDark() ? 'light' : 'dark'; ls.set('theme', t); const go = () => { document.documentElement.dataset.theme = t; renderTheme(); }; document.startViewTransition && !calm.matches ? document.startViewTransition(go) : go(); };
sysDark.addEventListener('change', renderTheme); renderTheme();
$('b-new').onclick = () => openForm('item');
$('q-way').innerHTML = opts(Object.entries(IN_WAYS), 'buy'); $('q-rate').value = ls.get('rate') || '';
$('units').onclick = e => { const b = e.target.closest('[data-u]'); if (b) { unit = b.dataset.u; $('f-char').value = ''; shown = 120; render(); play($('grid')); } };
for (const id of ['f-q', 'f-char', 'f-type', 'f-series', 'f-own', 'f-sort']) $(id).oninput = () => { shown = 120; renderAlbum(); if (id !== 'f-q') play($('grid')); }; // 打字搜尋時不播，才不會一直閃
$('b-filter').onclick = () => { const on = $('filters').classList.toggle('open'); $('b-filter').setAttribute('aria-expanded', on); };
$('b-clear').onclick = () => { for (const id of ['f-char', 'f-type', 'f-series', 'f-own']) $(id).value = ''; shown = 120; renderAlbum(); play($('grid')); $('f-char').focus(); };
$('more').onclick = () => { shown += 120; renderAlbum(); play($('grid'), shown - 120); };
$('r-kind').onchange = $('r-year').onchange = () => { rshown = 100; renderRecords(); play($('rlist')); };
$('z-help').addEventListener('toggle', () => { if ($('z-help').open) play($('z-help')); });
$('r-more').onclick = () => { rshown += 100; renderRecords(); play($('rlist'), rshown - 100); };
$('b-hide').onclick = () => { hide = !hide; ls.set('hide', hide ? '1' : '0'); renderSummary(); countSums(); };
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
Store.onChange(() => loadLib().then(load));
// 清掉舊版連線時存下的圖
const dropOld = async () => { const old = (await Store.all('cache')).map(c => ['del', 'cache', c.id]); if (old.length) await Store.write(old, true); };
Store.open().then(() => dropOld().catch(() => {})).then(loadLib).then(load).then(askLib).catch(() => { $('status').hidden = false; $('status').textContent = '這個瀏覽器無法儲存資料。請關閉無痕模式，或換一個瀏覽器再開啟。'; });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // 第一次安裝不提示；之後換成新版時請使用者重新整理，不自動重整以免打斷輸入
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) $('new-note').hidden = false; had = true; });
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
}
$('b-reload').onclick = () => location.reload();
}
