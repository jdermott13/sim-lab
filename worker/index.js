/* Sim Lab: the small server behind cloud save. Everything else on the site is plain files.
   GET, HEAD or PUT /api/save with your private code in the x-sim-code header. Codes are stored only as fingerprints. */
const MAX_BYTES = 20 * 1024 * 1024; // KV holds up to 25 MB per value
const MAX_LABS = 5;                 // how many different codes this site will keep, so strangers can't fill it up
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-sim': '1', ...headers } });
async function save(req, env) {
  if (!env.SAVES) return json({ error: 'no storage' }, 501);
  const code = req.headers.get('x-sim-code') || '';
  if (!/^[a-z0-9]{24}$/.test(code)) return json({ error: 'bad code' }, 400);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('simlab:' + code)));
  const key = 'lab:' + Array.from(h, b => b.toString(16).padStart(2, '0')).join('');
  if (req.method === 'GET' || req.method === 'HEAD') {
    const { value, metadata } = await env.SAVES.getWithMetadata(key, 'stream');
    if (!value) return json({ error: 'not found' }, 404);
    if (req.method === 'HEAD') await value.cancel();
    return new Response(req.method === 'HEAD' ? null : value, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-sim': '1', 'x-sim-time': String((metadata && metadata.t) || 0) } });
  }
  if (req.method === 'PUT') {
    const t = Number(req.headers.get('x-sim-time')); if (!(t > 0)) return json({ error: 'bad time' }, 400);
    if (Number(req.headers.get('content-length')) > MAX_BYTES) return json({ error: 'too big' }, 413);
    const body = await req.arrayBuffer(); if (!body.byteLength || body.byteLength > MAX_BYTES) return json({ error: 'too big' }, 413);
    const { keys } = await env.SAVES.list({ prefix: 'lab:' });
    if (!keys.some(k => k.name === key) && keys.length >= MAX_LABS) return json({ error: 'full' }, 403);
    await env.SAVES.put(key, body, { metadata: { t } });
    return json({ ok: true });
  }
  return json({ error: 'method' }, 405);
}
export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/save') { try { return await save(req, env); } catch (e) { return json({ error: 'server' }, 500); } }
    return pathname.startsWith('/api/') ? json({ error: 'not found' }, 404) : env.ASSETS.fetch(req);
  }
};
