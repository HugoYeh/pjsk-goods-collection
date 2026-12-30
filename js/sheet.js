/* 從「世界計畫週邊圖鑑」的整理圖找出每一格。整理圖是黑線表格：圖片列下面接一到多列文字。
   輸入 RGBA 像素，回傳 [{x,y,w,h, caps:[{x,y,w,h}]}]，caps 是該格下方的文字格。 */
(root => {
  function findCells(px, W, H) {
    const dark = (x, y) => { const i = (y * W + x) * 4; return px[i] < 70 && px[i + 1] < 70 && px[i + 2] < 70 && px[i + 3] > 200; };
    const runs = (n, test) => { const out = []; for (let i = 0; i < n; i++) if (test(i)) { const s = i; while (i + 1 < n && test(i + 1)) i++; out.push([s, i]); } return out; };
    // 表格左緣：最左邊那條長直線。橫線：從左緣開始連續的黑線，沒排滿的列也抓得到
    let x0 = -1;
    for (let x = 0; x < W * .1 && x0 < 0; x++) { let run = 0; for (let y = 0; y < H; y++) { run = dark(x, y) ? run + 1 : 0; if (run > 120) { x0 = x; break; } } }
    if (x0 < 0) return [];
    const hs = runs(H, y => { for (let x = x0 + 1; x < x0 + 130; x++) if (!dark(x, y)) return false; return true; }).filter(([a, b]) => b - a < 20);
    const cols = (top, bot) => {
      // 圖片四周有白邊，所以真正的格線一定從頂端就是黑的；中段可能被標籤蓋住
      const vs = runs(W, x => { for (let y = top; y < top + 8; y++) if (!dark(x, y)) return false; let d = 0, n = 0; for (let y = top; y <= bot; y += 2) { n++; if (dark(x, y)) d++; } return d / n > .72; }).filter(([a, b]) => b - a < 20);
      const c = []; for (let i = 0; i + 1 < vs.length; i++) if (vs[i + 1][0] - vs[i][1] > 30) c.push([vs[i][1] + 1, vs[i + 1][0] - 1]);
      return c;
    };
    const bands = [];
    for (let i = 0; i + 1 < hs.length; i++) { const a = hs[i][1] + 1, b = hs[i + 1][0] - 1; if (b - a > 12) bands.push({ a, b, cells: cols(a, b) }); }
    // 圖片列有顏色，文字列幾乎只有黑白
    const tone = b => { let c = 0, n = 0; for (const [l, r] of b.cells) for (let y = b.a + 4; y < b.b - 4; y += 4) for (let x = l + 4; x < r - 4; x += 4) { const k = (y * W + x) * 4, v = [px[k], px[k + 1], px[k + 2]]; n++; if (Math.max(...v) > 60 && Math.min(...v) < 215) c++; } return n ? c / n : 0; };
    for (const b of bands) b.pic = b.b - b.a > 90 && tone(b) > .15;
    const out = [];
    bands.forEach((b, i) => {
      if (!b.pic) return;
      const text = []; for (let j = i + 1; j < bands.length && !bands[j].pic && bands[j].cells.length; j++) text.push(bands[j]);
      for (const [l, r] of b.cells) {
        const w = r - l + 1, h = b.b - b.a + 1;
        let ink = 0, n = 0; // 空白格略過
        for (let y = b.a + 6; y < b.b - 6; y += 6) for (let x = l + 6; x < r - 6; x += 6) { const k = (y * W + x) * 4; n++; if (px[k + 3] > 30 && px[k] + px[k + 1] + px[k + 2] < 735) ink++; }
        if (!n || ink / n < .03) continue;
        const mid = (l + r) / 2, caps = [];
        for (const t of text) { const c = t.cells.find(([p, q]) => p <= mid && mid <= q); if (c) caps.push({ x: c[0], y: t.a, w: c[1] - c[0] + 1, h: t.b - t.a + 1 }); }
        out.push({ x: l, y: b.a, w, h, caps });
      }
    });
    return out;
  }
  const api = { findCells };
  if (typeof module !== 'undefined') module.exports = api; else root.Sheet = api;
})(globalThis);
