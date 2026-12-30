/* 本機儲存：IndexedDB。資料只留在這個瀏覽器，不會上傳。
   items 品項、txs 進出紀錄、photos 照片（{id, blob}）、lib 對圖庫的新增與修改、
   limg 匯入的圖庫圖片、meta 匯入的圖庫目錄、cache 舊版用過，已停用。 */
const Store = (() => {
  const NAMES = ['items', 'txs', 'photos', 'cache', 'lib', 'limg', 'meta'];
  let db;
  const chan = 'BroadcastChannel' in self ? new BroadcastChannel('goods') : null;
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('pjsk-goods', 4);
    r.onupgradeneeded = () => NAMES.filter(n => !r.result.objectStoreNames.contains(n)).forEach(n => r.result.createObjectStore(n, { keyPath: 'id' }));
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); db.onclose = () => open().catch(() => {}); ok(); };
    r.onerror = () => no(r.error);
  });
  const all = name => new Promise((ok, no) => {
    const r = db.transaction(name).objectStore(name).getAll();
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const get = (name, id) => new Promise((ok, no) => {
    const r = db.transaction(name).objectStore(name).get(id);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const keys = name => new Promise((ok, no) => {
    const r = db.transaction(name).objectStore(name).getAllKeys();
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const under = (name, prefix) => new Promise((ok, no) => {
    const r = db.transaction(name).objectStore(name).getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'));
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  // ops: [['put', 'items', row] | ['del', 'items', id]]，同一批全部成功或全部不寫
  const write = (ops, quiet) => new Promise((ok, no) => {
    const t = db.transaction(NAMES, 'readwrite');
    t.oncomplete = () => { if (!quiet) chan?.postMessage(1); ok(); };
    t.onabort = t.onerror = () => no(t.error);
    for (const [op, name, v] of ops) op === 'put' ? t.objectStore(name).put(v) : t.objectStore(name).delete(v);
  });
  const onChange = f => { if (chan) chan.onmessage = f; };
  return { open, all, get, keys, under, write, onChange };
})();
