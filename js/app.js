{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const charOf = id => CHARS.find(c => c.id === id);
const opts = (rows, sel) => rows.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');

let items = [], txs = [], calc = Engine.compute([]), hide = ls.get('hide') === '1';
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
  [items, txs] = await Promise.all([Store.all('items'), Store.all('txs')]);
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
  if (kind === 'item') {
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
    const i = itemOf(t.item), n = inv(t.item).held, lots = inv(t.item).lots.filter(l => l.left > 0 || l.id === t.lot);
    const lotF = lots.length > 1 || t.lot ? `<label class="wide">扣哪一批<select id="t-lot"><option value="">自動（最早取得的先扣）</option>${lots.map(l => `<option value="${esc(l.id)}"${l.id === t.lot ? ' selected' : ''}>${esc(l.date || '日期不明')}，剩 ${l.left} 件，成本每件 ${money(l.unit)}</option>`).join('')}</select></label>` : '';
    const head = `<h2>${a.id ? '編輯紀錄' : { in: '登記取得', out: '登記售出或讓出', swap: '登記交換' }[kind]}</h2><p>${esc(label(i))}<span class="dim">，目前持有 ${n} 件</span></p>`;
    const note = `<label class="wide">備註<textarea id="t-note">${esc(t.note)}</textarea></label>`;
    if (kind === 'in') f.innerHTML = `<form>${head}<div class="fields">
      <label>取得方式<select id="t-way">${opts(Object.entries(IN_WAYS), t.way)}</select></label>
      <label>數量<input id="t-qty" inputmode="numeric" value="${esc(t.qty)}"></label>
      ${dateFields(t.date)}${payFields(t, '整筆總價')}
      <label>運費、代購費（台幣）<input id="t-fee" inputmode="decimal" value="${esc(t.fee)}"></label>
      <label>店家或來源<input id="t-party" list="dl-party" value="${esc(t.party)}"></label>
      <label>狀況<select id="t-cond">${opts(CONDS.map(c => [c, c]), t.cond)}</select></label>${note}</div>
      <p id="t-sum" class="dim"></p>${end('儲存', a.id)}</form>`;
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
  if (kind === 'item') {
    fillPics(f);
    $('i-photo').onchange = () => usePhoto($('i-photo').files[0]);
    $('i-paste').onclick = () => readClip().then(usePhoto).catch(e => $('e').textContent = e.message);
  }
  $('no').onclick = () => f.close();
  if ($('d-prec')) { $('d-prec').onchange = () => syncDate(true); syncDate(); }
  form.oninput = () => syncForm(kind); syncForm(kind);
  form.onsubmit = e => { e.preventDefault(); guard($('ok'), $('e'), () => kind === 'item' ? saveItem(a) : saveTx(kind, a)); };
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
    <div class="acts"><button class="main" data-f="in">登記取得</button>${v.held ? '<button data-f="out">售出或讓出</button><button data-f="swap">交換</button>' : ''}<button data-f="item">編輯</button></div>
    <h3>進出紀錄</h3>${mine.length ? recs(mine, id) : '<p class="dim">還沒有紀錄。</p>'}
    <div class="acts"><button id="d-close">關閉</button>${mine.length ? '' : '<button class="del" id="d-del">刪除品項</button>'}</div>${mine.length ? '<p class="dim">要刪除品項，請先刪除它的進出紀錄。</p>' : ''}`;
  d.querySelectorAll('[data-f]').forEach(b => b.onclick = () => openForm(b.dataset.f, b.dataset.f === 'item' ? { id } : { item: id }));
  $('d-close').onclick = () => d.close();
  if ($('d-del')) $('d-del').onclick = async () => {
    try {
      const ph = i.photo && await Store.get('photos', i.photo);
      d.close(); await commit([['del', 'items', id], ...(i.photo ? [['del', 'photos', i.photo]] : [])]);
      toast('已刪除品項', () => commit([['put', 'items', i], ...(ph ? [['put', 'photos', ph]] : [])]).catch(e => toast(e.message)));
    } catch (e) { toast(e.message); }
  };
  if (!d.open) d.showModal();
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
  $('found').textContent = list.length ? `${list.length} 款` : '沒有符合的周邊，試著放寬篩選。';
  $('grid').innerHTML = list.slice(0, shown).map(i => { const v = inv(i.id), s = spare(i);
    return `<button class="card${v.held ? '' : ' off'}" data-item="${esc(i.id)}"><span class="pic">${pic(i)}</span>${s ? `<span class="n sp">可換 ${s}</span>` : ''}<span class="n">${v.held ? '×' + v.held : v.got ? '曾擁有' : '未入手'}</span><b>${esc(i.name)}</b><small>${esc([i.type, i.series].filter(Boolean).join('　'))}</small></button>`; }).join('');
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

/* ---------- 找圖登錄 ---------- */
let src = null, srcWait = null, sheet = null; // sheet: {im, cells:[{...格子, sig, item, n}], char, cat, sub}
const netErr = '載入不到圖片，請確認網路後再試一次。來源網站也可能暫時無法使用。';
async function findInit() {
  if (!val('s-char')) $('s-char').innerHTML = opts(CHARS.map(c => [c.id, c.name]));
  if (!val('s-date') && !sheet) $('s-date').value = today();
  if (sheet) { findMatch(); findGrid(); }
  if (src || srcWait) return;
  $('s-load').disabled = true;
  try {
    srcWait = fetch(SOURCE + 'config.json').then(r => { if (!r.ok) throw 0; return r.json(); });
    src = await srcWait; $('s-err').textContent = '';
    $('s-cat').innerHTML = opts([...src.series].sort((a, b) => a.order - b.order).map(s => [s.id, s.name])); findSub();
  } catch { src = null; $('s-err').textContent = netErr + '重新切換到這一頁會再試一次。'; }
  srcWait = null; $('s-load').disabled = !src;
}
const srcEntry = () => { const k = Object.keys(src.images).find(k => k.replace(/^\d+_/, '') === val('s-char')); return k && src.images[k][val('s-cat')]; };
function findSub() {
  const e = src && srcEntry(), s = src?.series.find(s => s.id === val('s-cat')), names = Object.fromEntries((s?.subCategories?.options || []).map(o => [o.id, o.name]));
  const subs = e && typeof e === 'object' ? Object.keys(e).filter(k => k !== 'base') : [];
  $('s-subwrap').hidden = !subs.length;
  $('s-sub').innerHTML = opts([['', '全部'], ...subs.map(k => [k, names[k] || k])]);
}
// 8×8 灰階縮圖，用來認出已經登錄過的同一款
function sigOf(im, c) {
  const k = document.createElement('canvas'); k.width = k.height = 8; const g = k.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(im, c.x, c.y, c.w, c.h, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data, o = []; for (let i = 0; i < 256; i += 4) o.push(Math.round((d[i] + d[i + 1] + d[i + 2]) / 3)); return o;
}
const sigDiff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 64;
function findMatch() {
  const key = [sheet.char, sheet.cat, sheet.sub].join('/'), mine = items.filter(i => i.src?.key === key), used = new Set();
  sheet.cells.forEach(c => c.item = null);
  sheet.cells.forEach((c, k) => { const i = mine.find(i => i.src.k === k && sigDiff(i.src.sig, c.sig) < 6); if (i) { c.item = i; used.add(i.id); } });
  sheet.cells.forEach(c => { if (c.item) return; const i = mine.find(i => !used.has(i.id) && sigDiff(i.src.sig, c.sig) < 2); if (i) { c.item = i; used.add(i.id); } });
}
$('s-load').onclick = () => guard($('s-load'), $('s-err'), async () => {
  const e = srcEntry(), path = typeof e === 'string' ? e : e?.[val('s-sub') || 'base'];
  $('s-work').hidden = true; sheet = null;
  if (!path || !/^images\/[\w./-]+$/.test(path) || path.includes('..')) throw new Error('這個角色沒有這個類別的圖。');
  $('s-msg').textContent = '正在載入圖片…';
  let im, u;
  try {
    const r = await fetch(SOURCE + path);
    if (r.status === 404) throw new Error('404');
    if (!r.ok) throw 0;
    const size = +r.headers.get('content-length'), rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('s-msg').textContent = `正在載入圖片… ${(got / 1e6).toFixed(1)}${size ? ' / ' + (size / 1e6).toFixed(1) : ''} MB`; }
    u = URL.createObjectURL(new Blob(parts)); im = new Image(); im.src = u; await im.decode();
  } catch (x) { $('s-msg').textContent = ''; throw new Error(x?.message === '404' ? '這個角色沒有這個類別的圖。' : netErr); }
  $('s-msg').textContent = '正在辨識每一款…';
  const c = document.createElement('canvas'), W = c.width = im.naturalWidth, H = c.height = im.naturalHeight, g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0); const cells = Sheet.findCells(g.getImageData(0, 0, W, H).data, W, H);
  URL.revokeObjectURL(u); $('s-msg').textContent = '';
  if (!cells.length) throw new Error('這張圖裡認不出周邊格子，可能還沒有內容，或來源改了版面。');
  sheet = { im: c, cells: cells.map(x => ({ ...x, n: 0, sig: sigOf(c, x) })), char: val('s-char'), cat: val('s-cat'), sub: val('s-sub'), catName: $('s-cat').selectedOptions[0].text };
  $('s-work').hidden = false; findMatch(); findGrid();
});
// 把圖片和下方的文字說明畫在一起
function cellCanvas(c, max = 700) {
  const W = c.w, hs = c.caps.map(p => p.h * Math.min(1, W / p.w)), H = c.h + hs.reduce((a, b) => a + b, 0), k = Math.min(2, max / Math.max(W, H));
  const v = document.createElement('canvas'); v.width = Math.round(W * k); v.height = Math.round(H * k);
  const g = v.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, v.width, v.height); g.scale(k, k); g.imageSmoothingQuality = 'high';
  g.drawImage(sheet.im, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
  let y = c.h; c.caps.forEach((p, i) => { const s = hs[i] / p.h; g.drawImage(sheet.im, p.x, p.y, p.w, p.h, (W - p.w * s) / 2, y, p.w * s, hs[i]); y += hs[i]; });
  return v;
}
function findGrid() {
  $('s-msg').textContent = `${charOf(sheet.char).name}的${sheet.catName}，共 ${sheet.cells.length} 款。`;
  $('s-grid').innerHTML = sheet.cells.map((c, k) => `<div class="q s${c.n ? ' on' : ''}"><div class="cv"></div><small>${c.item ? `已登錄，持有 ${inv(c.item.id).held}` : '&nbsp;'}</small><div class="step"><button type="button" data-k="${k}" data-d="-1" aria-label="第 ${k + 1} 款減一">−</button><output>${c.n}</output><button type="button" data-k="${k}" data-d="1" aria-label="第 ${k + 1} 款加一">＋</button></div></div>`).join('');
  $('s-grid').querySelectorAll('.cv').forEach((e, k) => e.append(cellCanvas(sheet.cells[k], 260)));
  findSum();
}
const findSum = () => { const n = sheet.cells.reduce((s, c) => s + c.n, 0); $('s-save').textContent = n ? `存進圖鑑（${n} 件）` : '存進圖鑑'; };
$('s-grid').onclick = e => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  const c = sheet.cells[b.dataset.k], box = b.closest('.q'); c.n = Math.max(0, c.n + +b.dataset.d);
  box.querySelector('output').textContent = c.n; box.classList.toggle('on', c.n > 0); findSum();
};
$('s-char').onchange = $('s-cat').onchange = () => src && findSub();
$('s-save').onclick = () => guard($('s-save'), $('s-err'), async () => {
  const all = $('s-all').checked, use = sheet.cells.map((c, k) => ({ c, k })).filter(x => x.c.n || (all && !x.c.item)), got = use.filter(x => x.c.n), at = Date.now(), ops = [];
  if (!use.length) throw new Error('請先點 ＋ 選擇你有的款式。');
  const total = numF('s-total', '金額'), totals = Engine.split(total, got.map(x => x.c.n)), ch = charOf(sheet.char);
  const type = SOURCE_TYPES.find(([p]) => sheet.cat.startsWith(p))?.[1] || '其他', sub = sheet.sub ? $('s-sub').querySelector(`option[value="${CSS.escape(sheet.sub)}"]`)?.text : '';
  for (const { c, k } of use) {
    c.id = c.item?.id || uid();
    if (c.item) continue;
    const blob = await new Promise((ok, no) => cellCanvas(c).toBlob(b => b ? ok(b) : no(new Error('圖片處理失敗，請再試一次。')), 'image/jpeg', .88)), ph = uid();
    ops.push(['put', 'photos', { id: ph, blob }], ['put', 'items', { id: c.id, at: at - k, name: `${sheet.catName} ${ch.name} ${k + 1}`, type, series: sheet.catName + (sub ? ' ' + sub : ''), chars: [ch.id], keep: 1, loc: '', note: '', url: '', photo: ph, src: { key: [sheet.char, sheet.cat, sheet.sub].join('/'), k, sig: c.sig } }]);
  }
  got.forEach(({ c }, i) => ops.push(['put', 'txs', { id: uid(), at: at + i, k: 'in', way: 'buy', item: c.id, qty: c.n, date: val('s-date'), total: totals[i], cur: 'TWD', rate: null, fee: null, party: val('s-party'), cond: CONDS[0], note: '' }]));
  const n = got.reduce((s, x) => s + x.c.n, 0);
  sheet.cells.forEach(c => c.n = 0); $('s-total').value = '';
  await commit(ops); keepSafe();
  toast(`已存進圖鑑：${use.length} 款，取得 ${n} 件`);
});

/* ---------- 切圖 ---------- */
// 座標都是相對原圖的比例 0–1；frame 是外框，boxes 是每一格
let frame = { x: .03, y: .03, r: .97, b: .97 }, boxes = [], pickFor = [], cropUrl;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const cropItems = () => items.filter(i => i.series && i.series === val('c-series')).sort((a, b) => CHARS.findIndex(c => c.id === a.chars?.[0]) - CHARS.findIndex(c => c.id === b.chars?.[0]) || b.at - a.at);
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
  if ($('c-work').hidden) return;
  const list = cropItems();
  if (reset) pickFor = boxes.map((_, k) => list[k]?.id || '');
  $('c-map').innerHTML = boxes.map((_, k) => `<label><canvas data-k="${k}" width="120" height="120"></canvas>第 ${k + 1} 格<select id="c-pick-${k}" data-k="${k}">${opts([['', '不使用'], ...list.map(i => [i.id, label(i) + (i.photo ? '（會換掉現有圖片）' : '')])], pickFor[k])}</select></label>`).join('');
  boxes.forEach((_, k) => cropThumb(k));
  $('c-err').textContent = list.length ? '' : '還沒有任何系列，請先到「整套登錄」建立。';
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
  const keep = pickFor; cropGrid(); pickFor = keep; cropMap(false);
};
for (const id of ['c-tl', 'c-br']) {
  $(id).onpointerdown = e => dragging(e, (x, y) => moveCorner(id, x, y));
  $(id).onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); moveCorner(id, d[0] * .005, d[1] * .005); } };
}
$('c-boxes').onpointerdown = e => { const k = e.target.dataset.k, b = boxes[k]; if (b) dragging(e, (x, y) => { b.x = clamp(b.x + x, 0, 1 - b.w); b.y = clamp(b.y + y, 0, 1 - b.h); cropPlace(); cropThumb(k); }); };
$('c-map').onchange = e => { if (e.target.dataset.k) pickFor[e.target.dataset.k] = e.target.value; };
$('c-cols').oninput = $('c-rows').oninput = cropGrid; $('c-pad').oninput = () => moveCorner('c-tl', 0, 0);
$('c-series').onchange = () => cropMap(); $('c-file').onchange = () => cropLoad($('c-file').files[0]);
$('c-paste').onclick = () => readClip().then(cropLoad).catch(e => $('c-err').textContent = e.message);
$('c-save').onclick = () => guard($('c-save'), $('c-err'), async () => {
  const use = pickFor.map((id, k) => ({ i: itemOf(id), b: boxes[k] })).filter(x => x.i), im = $('c-img'), ops = [], back = [];
  if (!use.length) throw new Error('請至少替一格選擇款式。');
  if (new Set(use.map(x => x.i.id)).size < use.length) throw new Error('有兩格選了同一款，請修改其中一格。');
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
const dropTo = () => editing?.kind === 'item' ? usePhoto : !$('v-crop').hidden && !document.querySelector('dialog[open]') ? cropLoad : null;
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
function renderSummary() {
  const s = calc.sum, un = (n, w) => n ? `<span class="dim">另有 ${n} ${w}</span>` : '';
  $('b-hide').textContent = hide ? '顯示金額' : '隱藏金額';
  const per = CHARS.map(c => ({ c, n: items.reduce((a, i) => a + (i.chars?.includes(c.id) ? inv(i.id).held : 0), 0) })).filter(x => x.n).sort((a, b) => b.n - a.n), max = per[0]?.n;
  $('sum').innerHTML = `<div class="figs">
    <div>取得總支出<strong>${money(s.spent)}</strong>${un(s.spentUnknown, '筆金額不明')}</div>
    <div>售出實收<strong>${money(s.income)}</strong><span class="dim">已售出 ${s.sold} 件</span></div>
    <div>售出損益<strong>${signed(s.gain)}</strong>${un(s.gainUnknown, '筆無法計算')}</div>
    <div>目前庫存成本<strong>${money(s.stock)}</strong>${un(s.stockUnknown, '件成本不明')}</div>
    ${s.due ? `<div>已預訂待收款<strong>${money(s.due)}</strong></div>` : ''}</div>
    <p class="dim">支出含運費、代購費與交換差額。實收已扣手續費與運費。已預訂的售出要等收款後才計入。</p>
    <h3>各角色持有數</h3>${per.map(x => `<div class="bar"><span>${esc(x.c.name)}</span><i style="--c:${x.c.color};width:${x.n / max * 100}%"></i><span>${x.n} 件</span></div>`).join('') || '<p class="dim">登錄周邊後會顯示在這裡。</p>'}`;
}

/* ---------- 備份 ---------- */
function download(name, parts, type) {
  const u = URL.createObjectURL(new Blob(parts, { type })), a = document.createElement('a');
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
const toData = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
const fromData = s => { const [h, d] = s.split(','), bin = atob(d); return new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: h.slice(5).split(';')[0] }); };
$('x-json').onclick = async () => {
  $('x-json').disabled = true;
  try {
    const photos = await Store.all('photos'), parts = [`{"app":"pjsk-goods","v":1,"items":${JSON.stringify(items)},"txs":${JSON.stringify(txs)},"photos":[`];
    for (const [k, p] of photos.entries()) parts.push((k ? ',' : '') + JSON.stringify({ id: p.id, data: await toData(p.blob) }));
    download(`周邊圖鑑備份-${today()}.json`, [...parts, ']}'], 'application/json');
    ls.set('backup', Date.now()); renderBackupNote(); toast('備份檔已開始下載');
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
    const okItem = i => id(i) && typeof i.name === 'string' && s(i, 'type', 'series', 'loc', 'note', 'photo', 'url') && (i.chars == null || Array.isArray(i.chars))
      && (i.src == null || (typeof i.src.key === 'string' && Array.isArray(i.src.sig) && i.src.sig.length === 64));
    const okTx = t => id(t) && typeof t.item === 'string' && q(t.qty) && s(t, 'date', 'party', 'note', 'place', 'lot', 'cond')
      && (t.k === 'in' ? t.way in IN_WAYS : t.k === 'out' ? t.way in OUT_WAYS : t.k === 'swap' && typeof t.inItem === 'string' && q(t.inQty));
    if (d.app !== 'pjsk-goods' || d.v !== 1 || !d.items.every(okItem) || !d.txs.every(okTx) || !d.photos.every(p => id(p) && /^data:image\/[a-z]+;base64,/.test(p.data))) throw 0;
    backup = d; $('i-msg').textContent = `備份裡有 ${d.items.length} 款周邊、${d.txs.length} 筆紀錄、${d.photos.length} 張照片。`; $('i-go').hidden = false;
  } catch { $('i-msg').textContent = '這不是周邊圖鑑的備份檔，或檔案已損壞。'; }
};
$('i-go').onclick = () => guard($('i-go'), $('i-msg'), async () => {
  const d = backup, merged = new Map(txs.map(t => [t.id, t])); d.txs.forEach(t => merged.set(t.id, t));
  if (Engine.newShort(txs, [...merged.values()]).length) throw new Error('還原後會有售出數量超過庫存的紀錄，所以沒有還原。請確認備份檔與目前資料是同一份收藏。');
  await commit([...d.items.map(r => ['put', 'items', r]), ...d.txs.map(r => ['put', 'txs', r]), ...d.photos.map(p => ['put', 'photos', { id: p.id, blob: fromData(p.data) }])]);
  urls.clear(); render(); keepSafe(); backup = null; $('i-file').value = ''; $('i-go').hidden = true; $('i-msg').textContent = '還原完成。';
});
function keepSafe() { navigator.storage?.persist?.().catch(() => {}); }
function renderBackupNote() {
  const last = +ls.get('backup') || 0, first = Math.min(...items.map(i => i.at)), days = Math.floor((Date.now() - (last || first)) / 864e5);
  $('status').hidden = !items.length || days < 30;
  $('status').innerHTML = `${last ? `上次備份是 ${days} 天前` : '你還沒有備份過'}。資料只存在這個瀏覽器，<a href="#backup">現在下載備份</a>`;
  $('b-last').textContent = last ? `上次備份：${new Date(last).toLocaleDateString('zh-TW')}` : '還沒有備份過。';
}

/* ---------- 畫面切換 ---------- */
const VIEWS = ['album', 'quick', 'find', 'crop', 'records', 'summary', 'backup'];
function render() {
  const h = location.hash.slice(1), v = VIEWS.includes(h) ? h : 'album';
  VIEWS.forEach(x => $('v-' + x).hidden = x !== v);
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('counts').innerHTML = [['款持有', items.filter(i => inv(i.id).held).length], ['件庫存', calc.sum.held], ['件可交換', items.reduce((s, i) => s + spare(i), 0)]].map(([t, n]) => `<div><dt>${t}</dt><dd>${n}</dd></div>`).join('');
  $('empty').hidden = items.length > 0; $('albumbox').hidden = !items.length;
  $('units').innerHTML = unitChips(unit, true);
  keepSel('f-char', opts([['', '全部角色'], ...CHARS.filter(c => !unit || c.unit === unit).map(c => [c.id, c.name])]));
  keepSel('f-type', opts([['', '全部種類'], ...uniq(i => i.type).map(t => [t, t])]));
  keepSel('f-series', opts([['', '全部系列'], ...uniq(i => i.series).map(t => [t, t])]));
  for (const id of ['q-pick', 'c-series']) keepSel(id, opts(uniq(i => i.series).map(t => [t, t])));
  const dl = (id, a) => $(id).innerHTML = [...new Set(a)].filter(Boolean).map(x => `<option value="${esc(x)}">`).join('');
  dl('dl-type', [...TYPES, ...uniq(i => i.type)]); dl('dl-series', uniq(i => i.series)); dl('dl-loc', uniq(i => i.loc)); dl('dl-party', txs.map(t => t.party));
  if (v === 'album') renderAlbum();
  if (v === 'quick') { if (!val('q-date')) $('q-date').value = today(); renderQuick(); }
  if (v === 'find') findInit();
  if (v === 'crop') cropMap();
  if (v === 'records') renderRecords();
  if (v === 'summary') renderSummary();
  renderBackupNote();
  if (detailId && $('detail').open) openDetail(detailId);
}
$('empty').innerHTML = `<div class="wall">${CHARS.map((c, k) => art([c.id], TYPES[[0, 1, 0, 2, 3, 0, 4][k % 7]])).join('')}</div><h2>把你的第一件周邊放進來</h2><p class="lead">從現成的周邊圖裡點選你有的款式最快，也可以自己新增或一次建立整個系列。資料和照片都只留在這個瀏覽器。</p><div class="acts"><button class="main" id="e-find">找圖登錄</button><button id="e-new">自己新增</button><button id="e-quick">整套登錄</button><button id="e-import">從備份還原</button></div>`;
$('e-new').onclick = $('b-new').onclick = () => openForm('item');
$('e-find').onclick = () => location.hash = 'find';
$('e-quick').onclick = () => location.hash = 'quick'; $('e-import').onclick = () => location.hash = 'backup';
$('q-way').innerHTML = opts(Object.entries(IN_WAYS), 'buy'); $('q-rate').value = ls.get('rate') || '';
$('units').onclick = e => { const b = e.target.closest('[data-u]'); if (b) { unit = b.dataset.u; $('f-char').value = ''; shown = 120; render(); } };
for (const id of ['f-q', 'f-char', 'f-type', 'f-series', 'f-own', 'f-sort']) $(id).oninput = () => { shown = 120; renderAlbum(); };
$('more').onclick = () => { shown += 120; renderAlbum(); };
$('r-kind').onchange = $('r-year').onchange = () => { rshown = 100; renderRecords(); };
$('r-more').onclick = () => { rshown += 100; renderRecords(); };
$('b-hide').onclick = () => { hide = !hide; ls.set('hide', hide ? '1' : '0'); renderSummary(); };
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
Store.onChange(() => load());
Store.open().then(load).catch(() => { $('status').hidden = false; $('status').textContent = '這個瀏覽器無法儲存資料。請關閉無痕模式，或換一個瀏覽器再開啟。'; });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
