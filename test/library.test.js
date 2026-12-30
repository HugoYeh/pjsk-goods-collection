const { test, beforeEach } = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
const L = require('../js/library.js');
let db, failAt;
beforeEach(() => {
  db = { limg: new Map(), meta: new Map(), items: new Map(), lib: new Map() }; failAt = Infinity;
  global.Store = {
    keys: async n => [...db[n].keys()], get: async (n, k) => db[n].get(k), all: async n => [...db[n].values()],
    write: async ops => { if (--failAt < 0) throw new Error('中斷'); for (const [op, n, v] of ops) op === 'put' ? db[n].set(v.id, v) : db[n].delete(v); }
  };
});
const hex = b => zlib.crc32(b).toString(16).padStart(8, '0');
function zip(entries) { // 不壓縮的 zip
  const body = [], dir = []; let at = 0;
  for (const [name, b] of entries) {
    const n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt32LE(zlib.crc32(b), 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt32LE(zlib.crc32(b), 16); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    body.push(h, n, b); dir.push(c, n); at += 30 + n.length + b.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...body, d, e]);
}
const img = s => Buffer.alloc(3 << 20, s); // 每張 3 MB，每批只放得下一張
function pack(version, rows, over = {}) {
  const man = { app: 'pjsk-library', format: 1, version, cats: [['a', '甲']], items: { emu: { a: rows.map(([h, n, s]) => [h, n, hex(img(s)), '']) } }, faces: {}, ...over };
  return zip([['manifest.json', Buffer.from(JSON.stringify(man))], ...rows.map(([h, , s]) => [`img/emu/a/${h}.webp`, img(s)])]);
}
const run = async buf => { const f = new Blob([buf]); return L.install(f, await L.read(f), () => {}); };
const names = () => db.meta.get('lib').items.emu.a.map(r => r[1]);

test('匯入與重複匯入', async () => {
  const z = pack('2026.12', [['x', 'X', 'x'], ['y', 'Y', 'y']]);
  let r = await run(z); assert.deepEqual([r.added, r.updated, r.wrote], [2, 0, 2]);
  r = await run(z); assert.deepEqual([r.added, r.updated, r.wrote], [0, 0, 0]);
});
test('中斷後目錄不變，再匯入只補缺的', async () => {
  await run(pack('2026.12', [['x', 'X', 'x']]));
  const z = pack('2027.3', [['x', 'X2', 'z'], ['y', 'Y', 'y'], ['w', 'W', 'w']]);
  failAt = 2; await assert.rejects(run(z)); failAt = Infinity;
  assert.deepEqual([db.meta.get('lib').version, names()], ['2026.12', ['X']]);
  assert.ok(db.limg.has(`emu/a/x/${hex(img('x'))}`));
  const r = await run(z); assert.deepEqual([r.added, r.updated, r.wrote, r.resumed], [2, 1, 1, 2]);
  assert.equal(db.limg.size, 3);
});
test('拿掉的款式：登錄或修改過的保留，其他清掉', async () => {
  await run(pack('2026.12', [['x', 'X', 'x'], ['y', 'Y', 'y'], ['w', 'W', 'w'], ['v', 'V', 'v']]));
  db.items.set('i', { id: 'i', src: { key: 'emu/a/', lib: 'emu/a/x' } }); db.lib.set('emu/a/w', { id: 'emu/a/w', name: '自訂' }); db.lib.set('emu/a/v', { id: 'emu/a/v', del: true });
  const before = JSON.stringify([...db.items, ...db.lib]), r = await run(pack('2027.3', [['n', 'N', 'n']]));
  assert.deepEqual([names(), r.kept, db.limg.size], [['N', 'X', 'W'], 2, 3]);
  assert.equal(JSON.stringify([...db.items, ...db.lib]), before);
  assert.deepEqual((await run(pack('2027.4', [['n', 'N', 'n']]))).kept, 2);
});
test('擋下不正確的檔案', async () => {
  const z = pack('2026.12', [['x', 'X', 'x']]), no = (b, re) => assert.rejects(run(b), re);
  await no(Buffer.from('hello'), /不是 zip/); await no(z.subarray(0, z.length - 50), /zip/); await no(zip([['a.txt', Buffer.from('a')]]), /不是圖庫包/);
  await no(pack('2026.12', [['x', 'X', 'x']], { format: 2 }), /新版網頁/);
  const bad = Buffer.from(z); bad[2 << 20] ^= 1; await no(bad, /已損壞/); assert.equal(db.meta.size, 0);
});
test('版本比較', () => { assert.deepEqual([L.cmp('2026.12', '2027.3'), L.cmp('2026.12', '2026.9'), L.cmp('2026.12.1', '2026.12'), L.cmp('2026.12', '2026.12')], [-1, 1, 1, 0]); });
