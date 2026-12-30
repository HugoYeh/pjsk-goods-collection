const { test } = require('node:test'), assert = require('node:assert'), S = require('../js/saleimg.js');
const m = s => [...s].length * 10;
test('斷行：中文逐字、英數不拆、超過行數加 …', () => {
  assert.deepEqual(S.wrap(m, '一二三四五六', 30, 5), ['一二三', '四五六']);
  assert.deepEqual(S.wrap(m, '賣 NT$250 起', 70, 5), ['賣', 'NT$250', '起']);
  assert.deepEqual(S.wrap(m, '一二三四五六七', 30, 2), ['一二三', '四五…']);
  assert.deepEqual(S.wrap(m, '甲\n\n乙', 30, 5), ['甲', '', '乙']);
  assert.deepEqual(S.wrap(m, 'abcdefgh', 30, 5), ['abc', 'def', 'gh']);
});
test('分頁與欄數', () => { assert.deepEqual([1, 4, 5, 12, 13].map(n => [S.colsOf(n), Math.ceil(n / S.perPage(n))]), [[1, 1], [2, 1], [3, 1], [3, 1], [3, 2]]); });
