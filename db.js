// IndexedDB wrapper: stores saved presets in the browser (no server needed).
const DB = (() => {
  let db;
  const open = () => new Promise((res, rej) => {
    if (db) return res(db);
    const r = indexedDB.open('matrixLab', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('presets', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => { db = r.result; res(db); };
    r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction('presets', mode), req = fn(t.objectStore('presets'));
      t.oncomplete = () => res(req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    add: p => tx('readwrite', s => s.add(p)),
    all: () => tx('readonly', s => s.getAll()),
    remove: id => tx('readwrite', s => s.delete(id))
  };
})();
