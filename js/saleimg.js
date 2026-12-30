/* 把要賣或要換的周邊畫成售圖（canvas）。只負責畫圖，不碰資料庫。
   cells: [{name, img?, color, price, qty, mode: sell|swap|both|sold, real}]，price 為每件台幣，null 代表沒填。 */
const SaleImage = (() => {
  const W = 1080, M = 40, GAP = 24, FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const NAVY = '#3b3f63', PINK = '#d6246e', TEAL = '#0b7f76';
  const colsOf = n => n <= 1 ? 1 : n <= 4 ? 2 : 3;
  const perPage = n => n <= 4 ? 4 : 12;
  const money = n => 'NT$' + Math.round(n).toLocaleString('en-US');
  // 依寬度斷行，超過行數時結尾加 …
  function wrap(measure, text, width, max) {
    const out = []; let cut = false;
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.match(/\([A-Za-z0-9]{1,4}\)|[A-Za-z0-9.,$@#/:_-]+|[\s\S]/gu) || ['']) {
        for (const c of measure(w) > width ? [...w] : [w]) { if (line && measure(line + c) > width) { out.push(line.trimEnd()); line = c.trimStart(); } else line += c; }
      }
      out.push(line);
    }
    if (out.length > max) { out.length = max; cut = true; }
    if (cut) { let l = out[max - 1]; while (l && measure(l + '…') > width) l = l.slice(0, -1); out[max - 1] = l + '…'; }
    return out;
  }
  const font = (g, size, weight = 700, it = false) => { g.font = `${it ? 'italic ' : ''}${weight} ${size}px ${FONT}`; return s => g.measureText(s).width; };
  const poly = (g, pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } };
  const cut = (x, y, w, h, k) => [[x + k, y], [x + w, y], [x + w, y + h - k], [x + w - k, y + h], [x, y + h], [x, y + k]];
  const plate = (g, x, y, w, h, fill, k = 10) => poly(g, [[x + k, y], [x + w, y], [x + w - k, y + h], [x, y + h]], fill);
  const text = (g, s, x, y, fill, align = 'left') => { g.fillStyle = fill; g.textAlign = align; g.fillText(s, x, y); };

  // 一頁：opts {title, note, page, pages, cols}
  function draw(cells, { title, note, page = 1, pages = 1, cols = colsOf(cells.length) }) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), w = cols === 1 ? 720 : (W - 2 * M - GAP * (cols - 1)) / cols, big = cols < 3;
    const pic = w, nameSize = big ? 32 : 25, priceSize = big ? 54 : 40, textH = nameSize * 2.7 + priceSize * 1.35 + 18, h = pic + textH, rows = Math.ceil(cells.length / cols), top = 176;
    const lines = note ? wrap(font(g, 30, 500), note, W - 2 * M - 64, 10) : [], noteH = lines.length ? lines.length * 44 + 48 : 0;
    cv.width = W; cv.height = Math.round(top + rows * (h + GAP) + (noteH ? noteH + GAP : 0) + M - GAP);
    const H = cv.height, stripe = (a, b, c) => poly(g, [[0, a], [W, a - 620], [W, b - 620], [0, b]], c);
    g.fillStyle = '#f3f8fb'; g.fillRect(0, 0, W, H); for (let y = 700; y < H + 700; y += 900) { stripe(y, y + 220, '#33ccbb1c'); stripe(y + 420, y + 480, '#ff55991c'); }
    // 標題列
    const gr = g.createLinearGradient(0, 0, W, 90); gr.addColorStop(0, '#0d8f86'); gr.addColorStop(.6, '#1391a6'); gr.addColorStop(1, '#3d74dc');
    poly(g, [[0, 0], [W, 0], [W, 112], [W - 220, 144], [0, 144]], gr); poly(g, [[W, 112], [W, 124], [W - 176, 144], [W - 220, 144]], '#ffcc33');
    for (const [x, y, r, c, f] of [[770, 28, 15, '#ffcc33', 1], [842, 96, 12, '#ff5599', 0], [905, 34, 20, '#33ccbb', 0], [990, 66, 13, '#ff5599', 1], [700, 112, 11, '#aaddff', 0]]) { g.globalAlpha = .6; poly(g, [[x, y - r], [x + r * .87, y + r / 2], [x - r * .87, y + r / 2]]); if (f) { g.fillStyle = c; g.fill(); } else { g.strokeStyle = c; g.lineWidth = 3; g.stroke(); } g.globalAlpha = 1; }
    plate(g, M, 40, 12, 66, '#fff', 5);
    let size = 54; const room = W - 2 * M - 40 - (pages > 1 ? 130 : 0); while (size > 28 && font(g, size, 900, true)(title) > room) size -= 2;
    text(g, wrap(font(g, size, 900, true), title, room, 1)[0], M + 32, 73 + size * .36, '#fff');
    if (pages > 1) { plate(g, W - M - 110, 44, 110, 54, '#fff'); font(g, 30, 900, true); text(g, `${page}/${pages}`, W - M - 56, 82, NAVY, 'center'); }
    // 每一款
    cells.forEach((c, i) => {
      const x0 = cols === 1 ? (W - w) / 2 : M, x = x0 + (i % cols) * (w + GAP), y = top + Math.floor(i / cols) * (h + GAP), sold = c.mode === 'sold', k = 18;
      poly(g, cut(x, y, w, h, k), sold ? '#b9bdd0' : c.color || '#33ccbb'); poly(g, cut(x + 4, y + 4, w - 8, h - 8, k - 2), '#fff');
      if (c.img) { const pad = 18, s = pic - 2 * pad, iw = c.img.naturalWidth || c.img.width, ih = c.img.naturalHeight || c.img.height, r = Math.min(s / iw, s / ih); g.save(); if (sold) g.globalAlpha = .35; g.imageSmoothingQuality = 'high'; g.drawImage(c.img, x + pad + (s - iw * r) / 2, y + pad + (s - ih * r) / 2, iw * r, ih * r); g.restore(); }
      else { poly(g, cut(x + 18, y + 18, pic - 36, pic - 36, 14), '#e6f1f6'); font(g, 30); text(g, '沒有圖片', x + w / 2, y + pic / 2 + 10, '#5f6488', 'center'); }
      if (c.img && !c.real) { const m = font(g, 20); plate(g, x + 12, y + pic - 42, m('示意圖') + 28, 30, '#3b3f63cc', 6); text(g, '示意圖', x + 26, y + pic - 20, '#fff'); }
      if (c.mode === 'both') { const m = font(g, big ? 28 : 22, 900); plate(g, x + w - m('可換') - 38, y, m('可換') + 38, big ? 46 : 38, TEAL); text(g, '可換', x + w - m('可換') - 14, y + (big ? 33 : 27), '#fff'); }
      if (sold) { g.save(); g.translate(x + w / 2, y + pic / 2); g.rotate(-.14); plate(g, -w * .36, -w * .1, w * .72, w * .2, NAVY, 18); font(g, w * .125, 900); text(g, '已售出', 0, w * .046, '#fff', 'center'); g.restore(); }
      const tx = x + 20, tw = w - 40; let ty = y + pic + nameSize; const ms = font(g, nameSize, 700);
      for (const l of wrap(ms, c.name, tw, 2)) { text(g, l, tx, ty, sold ? '#7b80a3' : NAVY); ty += nameSize * 1.28; }
      const py = y + h - 24, qty = c.qty > 1 && !sold ? `共 ${c.qty} 件` : '', qw = qty ? font(g, big ? 28 : 22, 700)(qty) : 0;
      if (qty) text(g, qty, x + w - 20, py, '#5f6488', 'right');
      const label = sold ? '' : c.mode === 'swap' ? '可交換' : c.price === null || c.price === undefined ? '歡迎詢價' : money(c.price) + (c.qty > 1 ? '/件' : '');
      let ps = priceSize; while (ps > 20 && font(g, ps, 900, true)(label) > tw - (qw ? qw + 14 : 0)) ps -= 2; font(g, ps, 900, true); text(g, label, tx, py, c.mode === 'swap' ? TEAL : PINK);
    });
    if (noteH) { const y = H - M - noteH, x = M; poly(g, cut(x, y, W - 2 * M, noteH, 18), '#fff'); g.fillStyle = '#ff5599'; g.fillRect(x, y + 18, 8, noteH - 18); font(g, 30, 500); lines.forEach((l, i) => text(g, l, x + 36, y + 58 + i * 44, NAVY)); }
    return cv;
  }
  // 全部款式分頁畫完，回傳 JPEG blob 陣列
  async function make(cells, { title, note }) {
    const per = perPage(cells.length), pages = Math.ceil(cells.length / per), out = [];
    for (let p = 0; p < pages; p++) {
      const cv = draw(cells.slice(p * per, (p + 1) * per), { title, note, page: p + 1, pages, cols: colsOf(cells.length) });
      out.push(await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('圖片產生失敗，請減少款數再試。')), 'image/jpeg', .92))); cv.width = cv.height = 0;
    }
    return out;
  }
  return { make, wrap, perPage, colsOf };
})();
if (typeof module !== 'undefined') module.exports = SaleImage;
