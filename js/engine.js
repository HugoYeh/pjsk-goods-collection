/* 庫存與成本計算。純函式，不碰畫面與資料庫，可用 node --test 測試。
   紀錄（tx）有三種：
   in   取得：{k:'in', way, item, qty, total, cur, rate, fee, date, at}
   out  讓出：{k:'out', way, item, qty, total, cur, rate, fee, ship, state, lot, date, at}
   swap 交換：{k:'swap', item, qty, inItem, inQty, cash, fee, lot, date, at}  cash>0 是我補錢
   total 是整筆金額（原幣），fee / ship / cash 一律台幣。成本 null 代表不明。 */
(root => {
  const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? null : +v;
  const toTwd = t => {
    const n = num(t.total);
    if (n === null) return null;
    if (t.cur !== 'JPY') return n;
    const r = num(t.rate);
    return r === null ? null : n * r;
  };
  // 日期可只有年或年月；取得日不明視為最早，讓出日不明視為最晚
  const key = t => {
    const d = t.date || (t.k === 'out' ? '9999' : '0000');
    return d + '-00-00'.slice(d.length === 4 ? 0 : d.length === 7 ? 3 : 6);
  };
  const rank = { in: 0, swap: 1, out: 2 };
  const order = (a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1
    : rank[a.k] - rank[b.k] || (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1);

  function compute(txs) {
    const items = {}, res = {}, short = [];
    const it = id => items[id] ||= { got: 0, held: 0, cost: 0, unknown: 0, lots: [] };
    const add = (t, id, qty, cost) => {
      const i = it(id);
      i.got += qty; i.held += qty;
      i.lots.push({ id: t.id, date: t.date || '', qty, left: qty, unit: cost === null ? null : cost / qty });
    };
    // 先進先出；指定批次時只從該批扣。不夠就回傳 undefined，且不動庫存
    const take = t => {
      const i = it(t.item);
      const lots = t.lot ? i.lots.filter(l => l.id === t.lot) : i.lots;
      if (lots.reduce((s, l) => s + l.left, 0) < t.qty) return undefined;
      let need = t.qty, cost = 0;
      for (const l of lots) {
        const n = Math.min(need, l.left);
        if (!n) continue;
        l.left -= n; need -= n;
        cost = cost === null || l.unit === null ? null : cost + n * l.unit;
      }
      i.held -= t.qty;
      return cost;
    };
    const run = t => {
      const fee = num(t.fee) || 0;
      if (t.k === 'in') {
        let base = toTwd(t);
        if (base === null && num(t.total) === null && (t.way === 'gift' || t.way === 'prize')) base = 0;
        const cost = base === null ? null : base + fee;
        add(t, t.item, t.qty, cost);
        res[t.id] = { cost };
        return true;
      }
      const cost = take(t);
      if (cost === undefined) return false;
      if (t.k === 'swap') {
        const c = cost === null ? null : cost + (num(t.cash) || 0) + fee;
        add(t, t.inItem, t.inQty, c);
        res[t.id] = { cost: c, outCost: cost };
      } else {
        const sale = t.way === 'sell' ? toTwd(t) : null;
        const net = sale === null ? null : sale - fee - (num(t.ship) || 0);
        res[t.id] = { cost, net, gain: net === null || cost === null ? null : net - cost };
      }
      return true;
    };
    // 日期記錯先後時，讓出會等到庫存足夠再扣，而不是直接算錯
    let wait = [];
    for (const t of [...txs].sort(order)) {
      if (!run(t)) { wait.push(t); continue; }
      for (let again = t.k !== 'out'; again;) {
        again = false;
        for (const w of wait) if (run(w)) { wait = wait.filter(x => x !== w); again = w.k === 'swap'; if (again) break; }
      }
    }
    for (const t of wait) { short.push(t.id); res[t.id] = { cost: null, net: null, gain: null, short: true }; }

    const sum = { spent: 0, spentUnknown: 0, income: 0, incomeUnknown: 0, gain: 0, gainUnknown: 0, sold: 0, due: 0, stock: 0, stockUnknown: 0, held: 0 };
    for (const i of Object.values(items)) {
      for (const l of i.lots) l.unit === null ? i.unknown += l.left : i.cost += l.left * l.unit;
      sum.stock += i.cost; sum.stockUnknown += i.unknown; sum.held += i.held;
    }
    for (const t of txs) {
      const r = res[t.id];
      if (t.k === 'in') r.cost === null ? sum.spentUnknown++ : sum.spent += r.cost;
      else if (t.k === 'swap') sum.spent += (num(t.cash) || 0) + (num(t.fee) || 0);
      else if (t.way === 'sell' && !r.short) {
        if (t.state === 'reserved') { sum.due += r.net || 0; continue; }
        sum.sold += t.qty;
        r.net === null ? sum.incomeUnknown++ : sum.income += r.net;
        r.gain === null ? sum.gainUnknown++ : sum.gain += r.gain;
      }
    }
    return { items, res, short, sum };
  }

  // 這次修改會不會讓某筆讓出或交換變成庫存不足
  const newShort = (before, after) => {
    const old = new Set(compute(before).short);
    return compute(after).short.filter(id => !old.has(id));
  };

  // 把整筆金額依件數分攤，尾數補在前面，加總必等於原金額
  function split(total, qtys) {
    if (num(total) === null) return qtys.map(() => null);
    const n = qtys.reduce((a, b) => a + b, 0);
    if (!n) return qtys.map(() => 0);
    const f = Number.isInteger(+total) ? 1 : 100, all = Math.round(total * f);
    const each = Math.floor(all / n);
    let rest = all - each * n;
    return qtys.map(q => { const x = Math.min(q, rest); rest -= x; return (each * q + x) / f; });
  }

  const api = { compute, newShort, split, toTwd, key, num };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(globalThis);
