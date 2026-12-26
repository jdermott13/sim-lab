/* Sim Lab: saving without Claude.
   Inside Claude the page saves to your account. Anywhere else this file stands in for it: the same small set of calls
   (collection, doc, get, set, delete, onSnapshot), kept in the browser's own database on this device. Nothing leaves the
   device unless you turn on cloud save (sync.js). */
(function (G) {
'use strict';
if (G.claude && G.claude.use) return;
G.SIMLAB_ALONE = true;
const open = () => new Promise((ok, no) => { const r = indexedDB.open('simlab', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
let base = null; const db0 = () => base || (base = open().then(d => { d.onclose = () => { base = null; }; d.onversionchange = () => { d.close(); base = null; }; return d; }));
const run = async (mode, f) => { const d = await db0(); return new Promise((ok, no) => { const t = d.transaction('docs', mode), r = f(t.objectStore('docs')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(Object.assign(new Error('save'), { code: t.error && t.error.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable' })); }); };
let onWrite = () => { };
const snap = L => ({ empty: !L.length, metadata: { fromCache: false }, docs: L.map(([id, v]) => ({ id, data: () => v })) });
// documents directly inside a collection (its own sub-collections have a slash in the rest of the path)
const list = async path => { const p = path + '/', out = []; const d = await db0(); await new Promise((ok, no) => { const q = d.transaction('docs').objectStore('docs').openCursor(IDBKeyRange.bound(p, p + '\uffff')); q.onsuccess = () => { const c = q.result; if (!c) return ok(); const id = c.key.slice(p.length); if (!id.includes('/')) out.push([id, c.value]); c.continue(); }; q.onerror = () => no(q.error); }); return out; };
const db = { collection: path => ({
  doc: id => ({ set: v => run('readwrite', s => s.put(JSON.parse(JSON.stringify(v)), path + '/' + id)).then(() => onWrite()), delete: () => run('readwrite', s => s.delete(path + '/' + id)).then(() => onWrite()), get: async () => { const v = await run('readonly', s => s.get(path + '/' + id)); return { id, exists: v !== undefined, data: () => v }; } }),
  get: async () => snap(await list(path)),
  onSnapshot: (ok, bad) => { list(path).then(L => ok(snap(L)), e => bad && bad(e)); return () => { }; }
}) };
G.claude = { use: async k => k === 'db' ? db : k === 'user' ? { id: async () => 'me' } : null };
/* the whole lab as one file */
const ROOT = 'data/users/me';
G.SimStore = {
  onWrite: f => { onWrite = f; },
  all: async () => { const d = await db0(), o = {}; await new Promise((ok, no) => { const q = d.transaction('docs').objectStore('docs').openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return ok(); o[c.key.slice(ROOT.length + 1)] = c.value; c.continue(); }; q.onerror = () => no(q.error); }); return o; },
  // replaces everything in one go: either all of it lands or nothing changes
  replace: docs => run('readwrite', s => { s.clear(); for (const [k, v] of Object.entries(docs)) s.put(v, ROOT + '/' + k); })
};
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); // ask the browser not to clear it
if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
})(window);

/* the lab file, in Claude and out of it */
(function (G) {
'use strict';
const gz = async (blob, S) => new Response(blob.stream().pipeThrough(S)).blob();
G.LabFile = {
  async pack(docs) { const b = new Blob([JSON.stringify({ app: 'simlab', v: 1, t: Date.now(), docs })]); return typeof CompressionStream === 'undefined' ? b : gz(b, new CompressionStream('gzip')); },
  async read(blob) {
    const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer()); let o;
    try { o = JSON.parse(await (h[0] === 31 && h[1] === 139 ? await gz(blob, new DecompressionStream('gzip')) : blob).text()); } catch (e) { throw new Error('That isn’t a Sim Lab file, or it’s damaged.'); }
    if (!o || o.app !== 'simlab' || !o.docs || typeof o.docs !== 'object') throw new Error('That isn’t a Sim Lab file.');
    const k = Object.keys(o.docs); if (!k.length || k.some(x => typeof x !== 'string' || x.length > 300 || x.includes('..') || !o.docs[x] || typeof o.docs[x] !== 'object')) throw new Error('That Sim Lab file is damaged.');
    if (!k.includes('crew0') || !k.includes('meta')) throw new Error('That file has no crew in it.');
    return o;
  }
};
})(window);
