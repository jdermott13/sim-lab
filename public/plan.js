/* Sim Lab: training plans. A list of levels trained one after another on its own: each until they're good enough, have leveled off, or hit the limit.
   What they learned on one level is a starting point for the next. */
(function () {
'use strict';
const SL = window.SL;
const ZED = ['starter9', 'starter10', 'starter11', 'starter20', 'starter13', 'starter17', 'starter18', 'starter12', 'starter15', 'starter14', 'starter16', 'starter19', 'starter21', 'starter23', 'starter24', 'starter25', 'starter22', 'starter26'];
SL.labPlan = function (A) {
  const { $, S, esc, sheet, toast, persist } = A; let live = false, busy = false, top = null; // live: this visit is running the plan
  const get = () => S.meta.plan, pz = id => S.puzzles.find(p => p.id === id), avg = v => { v = (v || []).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const can = p => p.goal !== 'tag' && p.goal !== 'hide' && !SL.validate(p).length, now = p => { const r = A.rateNowOf(p); return r ? avg(r.v) : null; };
  const sv = () => persist('meta');
  async function begin(k) {
    const P = get(); busy = true; top = null;
    try {
      while (k < P.ids.length && (!pz(P.ids[k]) || !can(pz(P.ids[k])))) k++; // deleted or broken since
      P.k = k; if (k >= P.ids.length) { finish(); return; } sv();
      await A.openTrain(P.ids[k], true); const tr = S.trainer; if (!tr || S.tpid !== P.ids[k]) { stop('Couldn’t open that level.'); return; }
      if (tr.finished) return; // tick() sees it's done
      tr.keepGoing = true; tr.cap = tr.gen + P.cap; tr.runStart = tr.gen; tr.runN = P.cap; tr.waiting = false; tr.planned = true; S.tv.paused = false; A.refresh();
    } finally { busy = false; chip(); }
  }
  function finish() { const P = get(); P.on = false; P.done = true; live = false; sv(); chip(); toast(`<b style="color:var(--go)">Training plan finished</b><div class="small">${P.res.filter(r => r.v != null && r.v >= P.goal).length} of ${P.ids.length} levels reached ${Math.round(100 * P.goal)}%. The plan has the details.</div>`); }
  function stop(why) { const P = get(); if (P) { P.on = false; sv(); } live = false; const t = S.trainer; if (t && t.planned && !t.finished) { S.tv.paused = true; t.planned = false; A.refresh(); } chip(); if (why) toast(`<b>Training plan paused</b><div class="small">${why}</div>`); }
  function tick() {
    const P = get(); if (!live || busy || !P || !P.on) return; const tr = S.trainer;
    if (!tr || S.tpid !== P.ids[P.k] || !tr.planned) { stop('Another level was opened. Continue it from the home screen.'); return; }
    if (tr.finished) { if (tr.drained && !tr.events.length) { const v = tr.rates.length ? avg(tr.rates[tr.rates.length - 1].v) : null; P.res = P.res.filter(r => r.id !== S.tpid); P.res.push({ id: S.tpid, g: tr.gen - (tr.runStart || 0), v: v == null ? null : +v.toFixed(3), why: tr.planWhy || 'limit' }); begin(P.k + 1); } else tr.drained = true; return; }
    if (tr.planWhy || S.tv.paused) return;
    const r = tr.rates[tr.rates.length - 1]; if (!r) return; const v = avg(r.v); if (v == null) return; const g = tr.gen - (tr.runStart || 0);
    if (!top || v > top.v + .02) top = { v, g };
    if (v >= P.goal) tr.planWhy = 'good'; else if (g >= 250 && g - top.g >= 200) tr.planWhy = 'level';
    if (tr.planWhy) tr.cap = tr.gen + 1; // ends the run the normal way, with its recap and memories
    chip();
  }
  setInterval(tick, 700);
  const WHY = { good: 'good enough', level: 'leveled off', limit: 'reached the limit' };
  function rows(P) { return P.ids.map((id, i) => { const p = pz(id), r = P.res.find(x => x.id === id), cur = i === P.k && !P.done; if (!p) return ''; const v = r ? r.v : cur && S.tpid === id && S.trainer && S.trainer.rates.length ? avg(S.trainer.rates[S.trainer.rates.length - 1].v) : now(p); return `<div class="it"><span style="width:22px;color:var(--dim)">${r ? r.v != null && r.v >= P.goal ? '<b style="color:var(--go)">✓</b>' : '•' : cur ? '<b style="color:var(--line)">▶</b>' : i + 1}</span><div class="sp"><b>${esc(p.name)}</b>${r ? `<div class="small muted">${A.plural(r.g, 'generation')}, ${WHY[r.why]}</div>` : cur && live ? `<div class="small muted">Generation ${S.trainer && S.tpid === id ? S.trainer.gen : 0}</div>` : ''}</div><span class="disp">${v == null ? '–' : Math.round(100 * v) + '%'}</span></div>`; }).join(''); }
  function chip() { const el = $('#planB'); if (el) { const P = get(), on = P && P.on && live; el.textContent = on ? `Plan: level ${P.k + 1} of ${P.ids.length}` : P && !P.done && P.k != null && P.ids && P.ids.length ? 'Continue training plan' : 'Training plan'; el.classList.toggle('on', !!on); } const b = $('#planL'); if (b && get()) b.innerHTML = rows(get()); }
  function open() { const P = get(); if (P && P.ids && P.ids.length && !P.edit) status(); else edit(); }
  function status() {
    const P = get(), on = P.on && live;
    const close = sheet(`<h3>Training plan</h3><p class="muted small">Each level trains until they solve it ${Math.round(100 * P.goal)}% of the time, stop improving, or reach ${P.cap} generations. Then the next one starts by itself, from what they’ve learned so far. ${on ? 'Keep the app open; you can look around meanwhile.' : ''}</p>
      <div class="list" id="planL">${rows(P)}</div><div class="row" style="margin-top:14px"><button id="plN">${on ? 'Skip this level' : 'New plan'}</button><span class="sp"></span>${on ? '<button id="plS">Pause</button>' : P.done ? '' : '<button class="pri" id="plG">Continue</button>'}<button id="plX">Close</button></div>`, () => { });
    $('#plX').onclick = close; if ($('#plS')) $('#plS').onclick = () => { close(); stop(); }; if ($('#plG')) $('#plG').onclick = () => { close(); P.on = true; live = true; begin(P.k || 0); };
    $('#plN').onclick = () => { close(); if (on) { const t = S.trainer; if (t && !t.finished) { t.planWhy = 'limit'; t.cap = t.gen + 1; } } else edit(); };
  }
  function edit() {
    const L = S.puzzles.filter(can), zed = ZED.filter(id => L.some(p => p.id === id)), old = get(); let ids = zed.slice(), goal = (old && old.goal) || .7, cap = (old && old.cap) || 600;
    const close = sheet(`<h3>Training plan</h3><p class="muted small">Pick levels and leave it running. They train one after another, and each level starts from the best of what they learned before.</p>
      <div class="row"><button id="plZ">All zombie levels</button><button id="plU">Everything below target</button><button id="plC">Clear</button></div><div class="list" id="plL" style="max-height:38vh;overflow:auto;margin-top:8px"></div>
      <div class="fld"><label for="plT">Move on once they solve it: <span id="plTv">${Math.round(goal * 100)}</span>% of the time</label><input type="range" id="plT" min="30" max="95" step="5" value="${Math.round(goal * 100)}"></div>
      <div class="fld"><label for="plM">Most generations on one level</label><input type="number" id="plM" inputmode="numeric" min="20" max="5000" value="${cap}"><span class="note">It also moves on after 200 generations without getting better.</span></div>
      <div class="row" style="margin-top:12px"><button id="plX">Cancel</button><span class="sp"></span><button class="pri" id="plG">Start</button></div>`, () => { });
    const draw = () => { const order = ids.map(pz).concat(L.filter(p => !ids.includes(p.id))); $('#plL').innerHTML = order.map(p => { const k = ids.indexOf(p.id), v = now(p); return `<button class="it" data-pp="${esc(p.id)}" style="width:100%;text-align:left;padding:0 12px"><span style="width:24px;color:${k >= 0 ? 'var(--line)' : 'var(--dim)'};font-weight:700">${k >= 0 ? k + 1 : '+'}</span><span class="sp" style="${k >= 0 ? '' : 'opacity:.6'}">${esc(p.name)}</span><span class="small muted">${v == null ? 'new' : Math.round(100 * v) + '%'}</span></button>`; }).join(''); $('#plL').querySelectorAll('[data-pp]').forEach(b => b.onclick = () => { const id = b.dataset.pp, y = $('#plL').scrollTop; ids = ids.includes(id) ? ids.filter(x => x !== id) : ids.concat(id); draw(); $('#plL').scrollTop = y; }); $('#plG').disabled = !ids.length; $('#plG').textContent = ids.length ? `Start ${A.plural(ids.length, 'level')}` : 'Start'; };
    draw(); $('#plZ').onclick = () => { ids = zed.slice(); draw(); }; $('#plC').onclick = () => { ids = []; draw(); }; $('#plU').onclick = () => { ids = L.filter(p => (now(p) ?? 0) < goal).map(p => p.id); draw(); }; $('#plT').oninput = e => { goal = +e.target.value / 100; $('#plTv').textContent = e.target.value; }; $('#plX').onclick = close;
    $('#plG').onclick = () => { cap = Math.max(20, Math.min(5000, Math.round(+$('#plM').value) || 600)); S.meta.plan = { on: true, ids, k: 0, goal, cap, res: [] }; live = true; sv(); close(); begin(0); toast(`<b>Training plan started</b><div class="small">${A.plural(ids.length, 'level')}. Keep the app open.</div>`); };
  }
  return { open, chip, get on() { return live; } };
};
})();
