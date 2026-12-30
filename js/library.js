/* 匯入圖庫包（zip）：檢查、比對、分批寫入。
   zip 內容：manifest.json、img/<角色>/<類別>/<編號>.webp、face/<角色>.jpg，全部不壓縮。
   圖片存在 limg，鍵是「角色/類別/編號/檢查碼」，內容不會變，所以中斷後只要補缺的鍵；
   目錄存在 meta 的 lib，最後才一次換掉，換掉之前舊圖庫照常可用。 */
const Library = (() => {
  const FORMAT = 1, BATCH = 4 << 20;
  const bad = m => { throw Object.assign(new Error(m), { shown: true }); };
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (~c >>> 0).toString(16).padStart(8, '0'); };
  const cmp = (a, b) => { const x = a.split('.'), y = b.split('.'); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (+x[i] || 0) - (+y[i] || 0); if (d) return Math.sign(d); } return 0; };
  const bytes = async (file, from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);

  // 讀 zip 目錄：檔名 → {at, size, crc, name}
  async function list(file) {
    const from = Math.max(0, file.size - 65557), tail = await bytes(file, from, file.size), v = view(tail);
    let e = tail.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) bad('這個檔案不是 zip，或還沒有下載完整。請重新下載圖庫包再試。');
    const n = v.getUint16(e + 10, true), size = v.getUint32(e + 12, true), at = v.getUint32(e + 16, true);
    if (at + size > from + e) bad('zip 檔不完整，請重新下載圖庫包再試。');
    const d = await bytes(file, at, at + size), w = view(d), out = new Map(), text = new TextDecoder();
    for (let i = 0, p = 0; i < n; i++) {
      if (p + 46 > d.length || w.getUint32(p, true) !== 0x02014b50) bad('zip 檔已損壞，請重新下載圖庫包再試。');
      const len = w.getUint16(p + 28, true), name = text.decode(d.subarray(p + 46, p + 46 + len));
      out.set(name, { name, stored: w.getUint16(p + 10, true) === 0, crc: w.getUint32(p + 16, true).toString(16).padStart(8, '0'), size: w.getUint32(p + 24, true), at: w.getUint32(p + 42, true) });
      p += 46 + len + w.getUint16(p + 30, true) + w.getUint16(p + 32, true);
    }
    return out;
  }
  // 一次讀一段連續的檔案，逐一核對檢查碼
  async function unpack(file, group) {
    const from = group[0].at, last = group[group.length - 1], b = await bytes(file, from, Math.min(file.size, last.at + last.size + 30 + 1024)), v = view(b);
    return group.map(f => {
      const p = f.at - from; if (p + 30 > b.length || v.getUint32(p, true) !== 0x04034b50) bad('zip 檔已損壞，請重新下載圖庫包再試。');
      const s = p + 30 + v.getUint16(p + 26, true) + v.getUint16(p + 28, true), data = b.slice(s, s + f.size);
      if (data.length !== f.size || crc(data) !== f.crc) bad(`圖庫包裡的「${f.name}」已損壞，請重新下載圖庫包再匯入。已經寫入的不用重來。`);
      return data;
    });
  }

  // 檢查圖庫包，回傳 {version, cats, items, faces, files}；files 是 圖片鍵 → {檔案, sig}
  async function read(file) {
    const zip = await list(file), m = zip.get('manifest.json');
    if (!m || !m.stored) bad('這不是圖庫包，或被重新壓縮過。請選原本的「圖庫-（版本）.zip」。');
    let d; try { d = JSON.parse(new TextDecoder().decode((await unpack(file, [m]))[0])); } catch (e) { if (e.shown) throw e; }
    if (d?.app !== 'pjsk-library') bad('這不是圖庫包。請選「圖庫-（版本）.zip」。');
    if (d.format !== FORMAT) bad('這個圖庫包需要新版網頁。請先連上網路、重新開啟網頁，再匯入一次。');
    const ok = /^[\w-]+$/, files = new Map(), items = {}, faces = {};
    if (!/^\d+(\.\d+)+$/.test(d.version) || !Array.isArray(d.cats)) bad('圖庫包的內容不正確，請重新下載。');
    const add = (key, name, sum, sig) => { const f = zip.get(name); if (!f || !f.stored || !f.size || f.crc !== sum) bad(`圖庫包少了檔案或內容不符（${name}），請重新下載。`); files.set(key, { ...f, sig }); };
    for (const [ch, byCat] of Object.entries(d.items)) for (const [cat, rows] of Object.entries(byCat)) {
      if (!ok.test(ch) || !d.cats.some(c => c[0] === cat)) bad('圖庫包的內容不正確，請重新下載。');
      (items[ch] ||= {})[cat] = rows.map(([h, name, sum, sig]) => {
        if (!ok.test(h) || typeof name !== 'string' || !name) bad('圖庫包的內容不正確，請重新下載。');
        add(`${ch}/${cat}/${h}/${sum}`, `img/${ch}/${cat}/${h}.webp`, sum, sig); return [h, name, sum];
      });
    }
    for (const [ch, sum] of Object.entries(d.faces || {})) { add(`face/${ch}/${sum}`, `face/${ch}.jpg`, sum); faces[ch] = sum; }
    return { version: d.version, cats: d.cats, items, faces, files };
  }

  const each = (items, f) => { for (const [ch, x] of Object.entries(items || {})) for (const [cat, rows] of Object.entries(x)) rows.forEach(r => f(`${ch}/${cat}/${r[0]}`, r, ch, cat)); };
  // 新目錄 = 圖庫包 + 圖庫包拿掉、但使用者登錄或修改過的款式
  function merge(old, pack, items, lib) {
    const was = new Map(), now = new Set(), next = { id: 'lib', version: pack.version, cats: [...pack.cats], items: structuredClone(pack.items), faces: { ...old?.faces, ...pack.faces } };
    each(old?.items, (id, r) => was.set(id, r));
    let added = 0, updated = 0, kept = 0;
    each(pack.items, (id, r) => { now.add(id); const o = was.get(id); if (!o) added++; else if (o[1] !== r[1] || o[2] !== r[2]) updated++; });
    const used = new Set([...items.map(i => i.src?.lib), ...lib.filter(r => !r.own && !r.kind && !r.del).map(r => r.id)]);
    const loose = new Set(items.filter(i => i.src && !i.src.lib).map(i => i.src.key)); // 很早期的紀錄沒有款式編號，整類都留
    each(old?.items, (id, r, ch, cat) => {
      if (now.has(id) || !(used.has(id) || loose.has(`${ch}/${cat}/`))) return;
      ((next.items[ch] ||= {})[cat] ||= []).push(r); kept++;
      if (!next.cats.some(c => c[0] === cat)) next.cats.push(old.cats.find(c => c[0] === cat));
    });
    return { next, added, updated, kept };
  }
  const keysOf = idx => { const s = new Set(); each(idx.items, (id, r) => s.add(`${id}/${r[2]}`)); for (const [ch, sum] of Object.entries(idx.faces)) s.add(`face/${ch}/${sum}`); return s; };

  // 寫入缺少的圖片，再換目錄、清掉不再使用的圖片
  async function install(file, pack, progress) {
    const have = new Set(await Store.keys('limg')), need = [...pack.files].filter(([k]) => !have.has(k)).sort((a, b) => a[1].at - b[1].at);
    const total = pack.files.size; let done = total - need.length; const resumed = done; progress(done, total);
    for (let i = 0; i < need.length;) {
      const group = []; let end = need[i][1].at;
      while (i < need.length && need[i][1].at - end < 65536 && (!group.length || need[i][1].at + need[i][1].size - group[0][1].at < BATCH)) { end = need[i][1].at + need[i][1].size; group.push(need[i++]); }
      const data = await unpack(file, group.map(g => g[1]));
      await Store.write(group.map(([id, f], k) => ['put', 'limg', { id, data: data[k], sig: f.sig }]), true);
      progress(done += group.length, total);
    }
    const [old, items, lib] = await Promise.all([Store.get('meta', 'lib'), Store.all('items'), Store.all('lib')]), r = merge(old, pack, items, lib), keep = keysOf(r.next);
    r.next.at = Date.now();
    await Store.write([['put', 'meta', r.next], ...(await Store.keys('limg')).filter(k => !keep.has(k)).map(k => ['del', 'limg', k])]);
    return { ...r, wrote: need.length, resumed };
  }
  return { read, install, merge, cmp, crc };
})();
if (typeof module !== 'undefined') module.exports = Library;
