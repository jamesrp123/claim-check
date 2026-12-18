// Recordings live in this extension's IndexedDB (videos are too large for storage.local).
const DB = 'claim-check';
const STORE = 'recordings';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}
export const putRecording = (r) => tx('readwrite', (s) => { s.put(r); return r; });
export const getRecording = (id) => tx('readonly', (s) => s.get(id));
export const deleteRecording = (id) => tx('readwrite', (s) => s.delete(id));
export async function listRecordings() {
  const all = await tx('readonly', (s) => s.getAll());
  return all.map(({ blob, ...meta }) => ({ ...meta, bytes: blob?.size || 0 })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function updateRecording(id, patch) {
  const r = await getRecording(id);
  if (!r) return null;
  return putRecording({ ...r, ...patch });
}
