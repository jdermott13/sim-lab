/* Sim Lab: optional cloud save for the standalone version. One private code ties your devices to one saved lab.
   It needs the small server in worker/index.js; without it (GitHub Pages, a local copy) the buttons say so. */
(function (G) {
'use strict';
if (!G.SIMLAB_ALONE) return;
const K = 'simlab.sync', get = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } }, put = o => { try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) { } };
let c = get(), timer = null, busy = null, note = ''; const subs = new Set(), tell = t => { note = t; subs.forEach(f => f(t)); };
const newCode = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(24)); return Array.from(b, x => A[x % A.length]).join(''); };
const clean = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const call = (m, body, code) => fetch('api/save', { method: m, headers: { 'x-sim-code': code || c.code, ...(body ? { 'x-sim-time': String(body.t) } : {}) }, body: body ? body.blob : undefined, cache: 'no-store' });
const why = r => r.status === 404 && !(r.headers.get('content-type') || '').includes('json') || r.status === 405 || r.status === 501 ? 'Cloud save isn’t set up on this site.' : r.status === 413 ? 'The lab is too big for cloud save.' : r.status === 403 ? 'This site already has as many saved labs as it allows.' : 'Cloud save didn’t answer (' + r.status + ').';
async function push() {
  if (!c.code || busy) return busy; clearTimeout(timer); timer = null;
  busy = (async () => { try { const t = Date.now(), blob = await G.LabFile.pack(await G.SimStore.all()), r = await call('PUT', { t, blob }); if (!r.ok) throw new Error(why(r)); c.at = t; c.dirty = false; put(c); tell('Saved to the cloud ' + new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })); return true; } catch (e) { tell(e instanceof TypeError ? 'Offline. It will save when you’re back online.' : e.message); return false; } finally { busy = null; } })();
  return busy;
}
async function peek(code) { const r = await call('HEAD', null, code); if (r.status === 404 && r.headers.get('x-sim')) return null; if (!r.ok) throw new Error(why(r)); return +r.headers.get('x-sim-time') || 0; }
async function pull(code) { const r = await call('GET', null, code); if (!r.ok) throw new Error(why(r)); const o = await G.LabFile.read(await r.blob()); await G.SimStore.replace(o.docs); return +r.headers.get('x-sim-time') || o.t; }
G.SimSync = {
  get on() { return !!c.code; }, get code() { return c.code || ''; }, get note() { return note; }, get dirty() { return !!c.dirty; },
  watch: f => { subs.add(f); return () => subs.delete(f); },
  async start() { c = { code: newCode(), dirty: true }; const ok = await push(); if (ok) return; const m = note; c = {}; put(c); throw new Error(m); },
  async join(s) { const code = clean(s); if (code.length !== 24) throw new Error('That code should have 24 letters and numbers.'); const t = await peek(code); if (t == null) throw new Error('No saved lab was found under that code.'); const at = await pull(code); c = { code, at, dirty: false }; put(c); },
  stop() { c = {}; put(c); clearTimeout(timer); tell(''); }, push,
  /* on opening: is there something newer in the cloud, saved by another device? */
  async check() { if (!c.code) return null; try { const t = await peek(); if (t && t > (c.at || 0) + 1000) return { t, dirty: !!c.dirty }; if (c.dirty) push(); } catch (e) { tell(e instanceof TypeError ? 'Offline' : e.message); } return null; },
  async take() { const t = await pull(); c.at = t; c.dirty = false; put(c); }
};
// at most one upload every 5 minutes while playing, plus one when you leave
G.SimStore.onWrite(() => { if (!c.code) return; if (!c.dirty) { c.dirty = true; put(c); } if (!timer) timer = setTimeout(push, 300000); });
document.addEventListener('visibilitychange', () => { if (document.hidden && c.code && c.dirty) setTimeout(push, 700); });
})(window);
