const { test } = require('node:test');
const eq = require('node:assert/strict').deepEqual;
const E = require('../js/engine.js');
let n = 0;
const tx = o => ({ id: 't' + ++n, at: n, qty: 1, cur: 'TWD', date: '2026-01-01', ...o });
const buy = o => tx({ k: 'in', way: 'buy', item: 'a', ...o });
const sell = o => tx({ k: 'out', way: 'sell', item: 'a', state: 'done', date: '2026-02-01', ...o });

test('先進先出，扣手續費與運費', () => {
  const s = sell({ qty: 3, total: 900, fee: 30, ship: 60 });
  const r = E.compute([buy({ qty: 2, total: 200 }), buy({ qty: 2, total: 400, date: '2026-01-05' }), s]);
  eq(r.res[s.id], { cost: 400, net: 810, gain: 410 });
  eq([r.items.a.held, r.items.a.cost, r.sum.spent], [1, 200, 600]);
});
test('指定批次', () => {
  const b = buy({ total: 300, date: '2026-01-09' }), s = sell({ total: 500, lot: b.id });
  eq(E.compute([buy({ total: 100 }), b, s]).res[s.id].gain, 200);
});
test('日圓換算加台幣費用；缺匯率為不明', () => {
  eq(E.compute([buy({ total: 1000, cur: 'JPY', rate: 0.2, fee: 50 })]).sum.spent, 250);
  eq(E.compute([buy({ total: 1000, cur: 'JPY' })]).sum.spentUnknown, 1);
});
test('交換帶走成本並加上補貼', () => {
  const w = tx({ k: 'swap', item: 'a', inItem: 'b', inQty: 2, cash: 50, fee: 10, date: '2026-01-03' });
  const s = sell({ item: 'b', total: 200 });
  const r = E.compute([buy({ total: 100 }), w, s]);
  eq([r.items.a.held, r.items.b.held, r.res[s.id].gain, r.sum.spent], [0, 1, 120, 160]);
});
test('對方補錢會降低成本', () => {
  const w = tx({ k: 'swap', item: 'a', inItem: 'b', inQty: 1, cash: -30 });
  eq(E.compute([buy({ total: 100 }), w]).items.b.cost, 70);
});
test('受贈未填金額為 0，購入未填為不明', () => {
  const s = sell({ total: 100 });
  const r = E.compute([buy({ total: null }), buy({ way: 'gift', total: null, item: 'b' }), s]);
  eq([r.items.b.unknown, r.items.b.cost, r.res[s.id].gain, r.sum.gainUnknown], [0, 0, null, 1]);
});
test('不能超賣；刪掉來源會被擋', () => {
  const b = buy({ total: 1 }), s = sell({ total: 5 }), s2 = sell({ total: 5 });
  eq(E.newShort([b, s], [b, s, s2]), [s2.id]);
  eq(E.newShort([b, s], [s]), [s.id]);
});
test('售出日早於購入日仍可扣庫存', () => {
  const r = E.compute([sell({ total: 9, date: '2025-01-01' }), buy({ total: 4 })]);
  eq([r.short, r.sum.gain, r.items.a.held], [[], 5, 0]);
});
test('連續交換且日期顛倒', () => {
  const w1 = tx({ k: 'swap', item: 'a', inItem: 'b', inQty: 1, date: '2025-02' });
  const w2 = tx({ k: 'swap', item: 'b', inItem: 'c', inQty: 1, date: '2025' });
  const r = E.compute([w2, w1, buy({ total: 80 })]);
  eq([r.short, r.items.c.cost], [[], 80]);
});
test('已預訂先扣庫存，但只算待收款', () => {
  const r = E.compute([buy({ total: 100 }), sell({ total: 300, state: 'reserved' })]);
  eq([r.sum.held, r.sum.due, r.sum.income, r.sum.gain], [0, 300, 0, 0]);
});
test('分攤金額加總不變', () => {
  eq(E.split(100, [1, 1, 1]), [34, 33, 33]);
  eq(E.split(1000, [2, 0, 5]).reduce((a, b) => a + b), 1000);
  eq(E.split('', [1, 2]), [null, null]);
});
