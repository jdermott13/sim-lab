/* Sim Lab — the run recap: at the end of a round of training, a short report and a reel of real runs:
   the very first attempt, this round's first attempt, the breakthroughs and the best run. Every clip is the actual run, replayed. */
(function (G) {
'use strict';
const SL = G.SL;
SL.labRecap = function (A) {
  const { $, S, esc, sheet, plural } = A, nm = s => S.crew[s].name, num = n => n.toLocaleString(), sec = t => (t / 15).toFixed(1) + 's';
  const encR = sp => sp.multi ? { multi: sp.multi.map(A.encSpec) } : A.encSpec(sp), decR = sp => sp.multi ? { multi: sp.multi.map(A.decSpec) } : A.decSpec(sp);
  const whole = sp => !!sp && (sp.multi || [sp]).every(x => x && x.specs.every(q => q.w));
  const world = (p, F, sp) => sp.multi ? new SL.Group(sp.multi.map(x => world(p, F, x))) : new SL.World(p, sp.specs, sp.seed, F, sp.ban || {});
  const percent = v => v == null ? '–' : (v < 1 && v >= .99 ? Math.floor(v * 1000) / 10 : Math.round(v * 100)) + '%';

  /* how a run went, in words */
  function outcome(p, F, sp) {
    const W = world(p, F, sp); while (!W.done) W.step(); const R = W.results, team = !W.worlds && R.length > 1;
    if (p.goal === 'tag') return R.map(r => `${nm(r.slot)} was it for ${sec(r.itTime || 0)}`).join(' · ');
    if (p.goal === 'hide') { const h = R.filter(r => r.role !== 'seeker'); return h.map(r => r.out ? `${nm(r.slot)} was caught at ${sec(r.outT)}` : `${nm(r.slot)} was never caught`).join(' · '); }
    if (p.goal === 'survive') { const n = R.filter(r => !r.out).length; return n === R.length ? (R.length > 1 ? `Everyone survived all ${p.time}s` : `${nm(R[0].slot)} survived all ${p.time}s`) : R.map(r => r.out ? `${nm(r.slot)} lasted ${sec(r.outT)}` : `${nm(r.slot)} survived`).join(' · '); }
    const sum = k => R.reduce((n, r) => n + (r[k] || 0), 0), rv = sum('revs'), bg = [sum('bAmmo') && `bullets ×${sum('bAmmo')}`, sum('bGun') && `stronger gun ×${sum('bGun')}`, sum('bArmor') && `extra health ×${sum('bArmor')}`, sum('bDoor') && 'a door'].filter(Boolean), ups = (rv ? ` · ${plural(rv, 'revive')}` : '') + (bg.length ? ` · bought ${bg.join(', ')}` : '');
    if (p.goal === 'horde' && (p.horde || {}).win === 'hold') { const b = R.reduce((n, r) => n + (r.boards || 0), 0), fix = b ? ` · ${plural(b, 'board')} put back` : '';
      return team ? (R[0].success ? `Held out all ${p.time}s, ${R.filter(r => !r.out).length} still standing` : `The team fell at ${sec(R[0].time)}`) + fix + ups : R.map(r => r.success ? `${nm(r.slot)} held out all ${p.time}s` : `${nm(r.slot)} fell at ${sec(r.outT)}`).join(' · ') + fix; }
    if (p.goal === 'horde' && (p.horde || {}).win === 'endless') { const got = r => r.round ? `got through ${plural(r.round, 'round')}` : 'fell in the first round'; return (team ? `The team ${got(R[0])}` : R.map(r => `${nm(r.slot)} ${got(r)}`).join(' · ')) + ` (goal ${(p.horde || SL.HORDE).rounds})` + ups; }
    if (p.goal === 'horde') { const n = (p.horde || SL.HORDE).rounds, up = r => r.success ? `cleared all ${n} rounds in ${sec(r.time)}` : r.out ? `fell in round ${Math.min(n, r.round + 1)}` : `ran out of time in round ${Math.min(n, r.round + 1)}`;
      return team ? (R[0].success ? `Cleared all ${n} rounds in ${sec(R[0].time)}, ${R.filter(r => !r.out).length} still standing` : R.every(r => r.out) ? `The team fell in round ${Math.min(n, R[0].round + 1)}` : R.some(r => r.out) && (p.horde || {}).all ? `${R.filter(r => r.out).map(r => nm(r.slot)).join(' and ')} didn’t make it` : `Out of time in round ${Math.min(n, R[0].round + 1)}`) + ups : R.map(r => `${nm(r.slot)} ${up(r)}`).join(' · ') + ups; }
    if (team) return R.every(r => r.success) ? `The team did it in ${sec(Math.max(...R.map(r => r.time)))}` : `Not solved: ${R.map(r => `${nm(r.slot)} ${r.score}%`).join(' · ')}`;
    return R.map(r => r.success ? `${nm(r.slot)} ${sec(r.time)}` : r.out ? `${nm(r.slot)} was out at ${sec(r.outT)}` : `${nm(r.slot)} didn’t make it (${r.score}%)`).join(' · ');
  }

  /* the first run ever on this layout, kept with the level. Levels trained before recaps existed use the oldest brains in their history */
  async function firstOf(tr, p, base) {
    const sig = A.pzSig(p); const kept = p.first && p.first.sig === sig && whole(p.first.spec) ? p.first : null; if (kept && kept.how !== 'here') return kept;
    let f = null;
    if (base + tr.roundFirst.gen > 0) {
      let h = null; try { h = (await Promise.race([A.histOf(p.id), new Promise(r => setTimeout(() => r(null), 6000))])); } catch (e) { }
      const e = h && h.list.find(x => x.sig === sig && x.b.every(Boolean) && x.g < base + tr.roundFirst.gen);
      if (e) { const ws = e.b.map(b => SL.decodeBrain(b)), seed = SL.STEADY_SEEDS[0], ban = Object.assign({}, p.banned || {}), one = s => ({ slot: s, w: ws[s], role: p.goal === 'tag' ? (s === 0 ? 'seeker' : 'hider') : p.roles[s] });
        f = { how: 'saved', g: e.g, spec: tr.mode === 'race' ? { multi: [0, 1, 2].map(s => ({ seed, ban, specs: [one(s)] })) } : { seed, ban, specs: [0, 1, 2].map(one) } }; }
    }
    if (!f && kept) return kept; // no older brains turned up: keep the one we have
    if (!f) f = { how: base + tr.roundFirst.gen === 0 ? 'first' : 'here', g: base + tr.roundFirst.gen + 1, spec: tr.roundFirst.spec };
    p.first = { sig, how: f.how, g: f.g, spec: encR(f.spec) }; A.persist('pz', p); return p.first;
  }

  /* the moments worth showing, at most four, never more than two of a kind */
  function moments(tr, p, from) {
    const gain = h => { const m = /(\d+)% → (\d+)%/.exec(h.label); return m ? m[2] - m[1] : 0; };
    const worth = h => h.kind === 'solved' ? 100 : h.kind === 'trick' && /^New trick/.test(h.label) ? 80 : h.kind === 'better' ? (gain(h) >= 3 ? 60 + gain(h) : 0) : h.kind === 'team' ? 70 : h.kind === 'adopt' ? (/→/.test(h.label) ? (gain(h) >= 3 ? 60 + gain(h) : 0) : 40) : h.kind === 'skill' ? 45 : h.kind === 'teamRecord' && tr.pz.goal === 'survive' ? 55 : h.kind === 'record' && tr.adv ? 50 : 0;
    const b0 = p.best0, team = A.isTeam(tr), before = h => h.kind === 'solved' && b0 && (tr.mode === 'race' && b0.firsts ? b0.firsts[h.slot] : b0.solvedGen >= 0); // solved in an earlier session
    const L = tr.highlights.filter(h => h.gen >= from && whole(h.spec) && !before(h)).map(h => ({ h, w: worth(h) })).filter(x => x.w).sort((a, b) => b.w - a.w || a.h.gen - b.h.gen), out = [], n = {};
    for (const { h } of L) { if (out.length >= 4) break; if ((n[h.kind] || 0) >= (team && h.kind === 'solved' ? 1 : 2) || out.some(o => o.gen === h.gen && o.slot === h.slot)) continue; n[h.kind] = (n[h.kind] || 0) + 1; out.push(h); }
    return out.sort((a, b) => a.gen - b.gen);
  }

  async function build(tr, p) {
    const F = SL.fields(p), base = tr.baseGens || 0, from = tr.roundFirst.gen, team = A.isTeam(tr), race = tr.mode === 'race', first = await firstOf(tr, p, base), clips = [];
    const G1 = g => 'gen ' + num(base + g + 1), add = (kind, title, sub, spec) => clips.push({ kind, title, sub, spec, out: outcome(p, F, spec) });
    if (first.how === 'first' ? from + base > 0 : first.g <= base + from) add('ever', first.how === 'first' ? 'Very first attempt' : 'Earliest brains on record', first.how === 'first' ? 'Gen 1 on this level' : `From around gen ${num(first.g)}. Their real first try was before recaps existed`, decR(first.spec));
    add('start', base + from === 0 ? 'Very first attempt' : 'First attempt this run', base + from === 0 ? 'Gen 1 on this level' : cap1(G1(from)) + ', with the brains they came in with', tr.roundFirst.spec);
    const M = moments(tr, p, from);
    for (const h of M) { const who = team && ['team', 'teamRecord', 'solved', 'better', 'adopt'].includes(h.kind) ? '' : nm(h.slot) + ' · '; add('moment', h.kind === 'solved' ? (team ? 'Solved for the first time' : `${nm(h.slot)} solves it for the first time`) : who + h.label, cap1(G1(h.gen)), h.spec); }
    const top = tr.roundTop && tr.roundTop.filter(Boolean);
    if (tr.adv) { const l = tr.pops[0].lastSpec; if (l) add('final', 'Latest top match', cap1(G1(tr.gen - 1)), l); }
    else if (top && top.length) add('final', top.every(t => t.v > 1e6) ? (p.goal === 'survive' ? 'Best run this time' : race ? 'Fastest runs this time' : 'Fastest run this time') : 'Best run so far', race ? top.map(t => `${nm(t.spec.specs[0].slot)} ${G1(t.gen)}`).join(' · ') : cap1(G1(top[0].gen)), race ? { multi: top.map(t => t.spec) } : top[0].spec);
    // the numbers: how often they solve it, before and after this round
    const L = A.allRates(tr, p), at = g => { let r = null; for (const e of L) { if (e.g <= g) r = e; else break; } return r || L.find(e => e.g <= base + from + 25) || null; }, a = at(base + from), b = L[L.length - 1] || null;
    const rows = (team ? [0] : [0, 1, 2]).map(s => { const q = tr.steady && tr.steady[s], q0 = tr.roundFirst.steady && tr.roundFirst.steady[s], t = tr.roundTop && tr.roundTop[race ? s : 0];
      return { s: team ? -1 : s, a: a && a.v[s], b: b && b.v[s], xa: a && a.x ? a.x[s] : null, xb: b && b.x ? b.x[s] : null, ta: q0 && q0.ok && q0.t != null ? q0.t : null, tb: q && q.ok && q.t != null ? q.t : null, best: !tr.adv && p.goal !== 'survive' && t && t.v > 1e6 && (race || team) ? (1e7 - t.v) / 15 : null }; });
    const recs = tr.adv ? tr.pops.map((q, s) => q.bestTime < Infinity ? (p.goal === 'tag' ? `${nm(s)}: least time as it ${sec(q.bestTime)}` : p.roles[s] === 'seeker' ? `${nm(s)}: caught everyone in ${sec(q.bestTime)}` : `${nm(s)}: longest survival ${sec(q.bestTime)}`) : null).filter(Boolean) : null;
    const rep = { pid: p.id, sig: A.pzSig(p), t: Date.now(), name: p.name, goal: p.goal, ran: tr.gen - from, total: base + tr.gen, team, rows, recs, moments: M.length, solved: M.some(h => h.kind === 'solved'), tricks: M.filter(h => h.kind === 'trick').length, top: Math.max(...tr.pops.map(q => q.bestScore || 0)) };
    rep.line = (rep.solved ? 'Solved for the first time! ' : '') + headline(rep); return { rep, clips };
  }
  const cap1 = s => s[0].toUpperCase() + s.slice(1);
  function headline(r) {
    if (r.recs) return `${plural(r.moments, 'big moment')} in ${plural(r.ran, 'generation')}.`;
    const verb = r.goal === 'survive' ? (r.team ? 'survives' : 'survives') : 'solves it', K = r.rows.filter(x => x.b != null), who = x => x.s < 0 ? (r.goal === 'survive' ? 'Everyone' : 'The team') : nm(x.s);
    if (!K.length || K.every(x => !x.b)) return `Not solved yet. The best run got ${r.top}% of the way.`;
    const D = K.map(x => ({ x, d: x.b - (x.a || 0) })).sort((p, q) => q.d - p.d || q.x.b - p.x.b), up = D.filter(e => e.d >= .005), xup = K.filter(x => x.xb != null && x.xa != null && x.xb - x.xa >= .01);
    if (up.length) { const e = up[0]; return `${who(e.x)} ${up.length > 1 ? 'improved most: ' : ''}${verb} ${percent(e.x.b)} of the time now, up from ${percent(e.x.a || 0)}.${K.length > 1 ? (up.length === K.length ? ' The others improved too.' : up.length > 1 ? ` ${up.slice(1).map(q => who(q.x)).join(' and ')} improved too.` : ' The others held steady.') : ''}`; }
    if (xup.length) return `No change on the level itself, but ${xup.map(who).join(' and ')} got better at its variations.`;
    if (r.solved) return `${who(D[0].x)} already ${verb} ${percent(D[0].x.b)} of the time.`;
    return 'No better brains this time, so nothing changed in how often they succeed.';
  }

  /* ---------- keeping the last recap of each level ---------- */
  async function save(p, rc) {
    const c = A.col(p.id); if (!c) return; const { rep, clips } = rc;
    try {
      for (let i = 0; i < clips.length; i++) await c.doc('c' + i).set({ t: rep.t, spec: encR(clips[i].spec) });
      await c.doc('r').set({ t: rep.t, rep: JSON.stringify(rep), clips: JSON.stringify(clips.map(({ spec, ...m }) => m)) });
      p.recapAt = rep.t; A.persist('pz', p);
    } catch (e) { console.warn('recap save', e && e.code); }
  }
  async function load(p) {
    const c = A.col(p.id); if (!c) return null; const q = await c.get(), D = {}; q.docs.forEach(d => { D[d.id] = d.data(); }); if (!D.r) return null;
    const rep = JSON.parse(D.r.rep); if (rep.sig !== A.pzSig(p)) return null;
    const clips = JSON.parse(D.r.clips).map((m, i) => { const k = D['c' + i]; return k && k.t === D.r.t ? Object.assign(m, { spec: decR(k.spec) }) : null; }).filter(x => x && whole(x.spec));
    return clips.length ? { rep, clips } : null;
  }
  async function drop(pid) { const c = A.col(pid); if (!c) return; try { const q = await c.get(); q.docs.forEach(d => c.doc(d.id).delete().catch(() => { })); } catch (e) { } }

  /* called when a round ends (once per round) */
  function finish(tr) {
    if (!tr || !tr.finished || !tr.roundFirst || tr.recapFor === tr.gen) return tr && tr.recap; const p = S.puzzles.find(q => q.id === tr.pz.id); if (!p) return;
    tr.recapFor = tr.gen; tr.recap = build(tr, p).then(rc => { save(p, rc); return rc; }); tr.recap.catch(e => console.warn('recap', e && e.message)); return tr.recap;
  }
  function line(tr, el) { if (el && tr.recap) tr.recap.then(rc => { if (el.isConnected) el.textContent = rc.rep.line; }, () => { el.textContent = ''; }); }
  function open(tr, soFar) {
    const p = A.curPz(); if (!tr.roundFirst || (soFar && !tr.finished && tr.gen <= tr.roundFirst.gen)) return show(p, Promise.resolve(null), 'Nothing to recap yet. Run a generation or two first.');
    show(p, tr.finished ? finish(tr) : build(tr, p), 'The recap couldn’t be made this time.');
  }
  const openLast = p => show(p, load(p), 'The last recap can’t be shown. The level may have changed since.');

  /* ---------- the screen ---------- */
  async function show(p, promise, none) {
    let live = true; const close = sheet('<div class="sheet-top"><h3>Run recap</h3><button class="pri" id="rcX">Done</button></div><div id="rcBody"><p class="muted">Putting the recap together…</p></div>', () => { live = false; });
    $('#rcX').onclick = close; let rc = null; try { rc = await promise; } catch (e) { console.warn('recap', e && e.message); }
    const body = $('#rcBody'); if (!live || !body) return; if (!rc) { body.innerHTML = `<p>${esc(none)}</p>`; return; }
    const { rep, clips } = rc, F = SL.fields(p), nameOf = r => r.s < 0 ? `<b>${rep.goal === 'survive' ? 'Everyone survives' : 'The team solves it'}</b>` : `<b style="color:${SL.COLORS[r.s]}">${esc(nm(r.s))}</b>`;
    const rows = rep.recs ? rep.recs.map(t => `<div class="rc-row"><span>${esc(t)}</span></div>`).join('') : rep.rows.map(r => {
      const d = [r.xb != null ? `variations ${r.xa != null && percent(r.xa) !== percent(r.xb) ? percent(r.xa) + ' → ' : ''}${percent(r.xb)}` : '', r.tb != null ? `usual time ${r.ta != null && r.ta.toFixed(1) !== r.tb.toFixed(1) ? r.ta.toFixed(1) + 's → ' : ''}${r.tb.toFixed(1)}s` : '', r.best != null ? `fastest this run ${r.best.toFixed(1)}s` : ''].filter(Boolean).map(t => t.replace(/ /g, '\u00a0')).join(' · ');
      return `<div class="rc-row"><span>${nameOf(r)}${d ? `<br><span class="small muted">${d}</span>` : ''}</span><span class="big disp">${r.b == null ? 'Not solved' : percent(r.a || 0) === percent(r.b) ? percent(r.b) : `${percent(r.a || 0)} → ${percent(r.b)}`}</span></div>`; }).join('');
    body.innerHTML = `<p style="margin:6px 0 0">${esc(rep.line)}</p><p class="small muted" style="margin:2px 0 0">${plural(rep.ran, 'generation').replace(/^\d+/, num(rep.ran))} this run · ${num(rep.total)} in all on ${esc(rep.name)}</p>
      <div class="rc-bars" id="rcBars">${clips.map(() => '<i></i>').join('')}</div>
      <div class="rc-stage"><canvas id="rcC" aria-label="Recap video"></canvas><div class="rc-card" id="rcT"></div></div>
      <div class="caption" id="rcCap" aria-live="polite"></div>
      <div class="ctl nowrap"><button class="icon" id="rcP" aria-label="Previous clip">⏮</button><button class="icon" id="rcPP" aria-label="Pause or play">⏸</button><button class="icon" id="rcN" aria-label="Next clip">⏭</button>
        <div class="seg">${[1, 2, 4, 8].map(v => `<button data-rcs="${v}">${v}×</button>`).join('')}</div></div>
      <h4 style="margin:14px 0 0">${rep.recs ? 'Best so far' : rep.goal === 'survive' ? 'How often they survive' : 'How often they solve it'}</h4>${rows}
      <h4 style="margin:16px 0 0">The clips</h4><div class="rc-list">${clips.map((c, i) => `<button data-rc="${i}"><b>${esc(c.title)}</b><span class="small muted">${esc(c.sub)}</span><span class="small">${esc(c.out)}</span></button>`).join('')}</div>
      ${rep.moments ? '' : '<p class="small muted">No major breakthroughs this run.</p>'}`;
    /* the player: a title card, the run, then how it ended */
    const cv = $('#rcC'), c = A.fitCanvas(cv, p.w, p.h, .46), ctx = cv.getContext('2d'), card = $('#rcT'), bars = [...$('#rcBars').children], cam = new SL.Cam(cv, p.w, p.h, c), big = SL.bigLevel(p); let free = !big, camW = null; SL.camTouch(cam, { moved: () => { free = cam.z > 1.01 || !big; } }); let i = -1, W = null, phase = 'title', clock = 0, acc = 0, playing = true, last = 0, sp = S.meta.rcSpeed || 2;
    const setCard = (a, b) => { card.innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>`; card.classList.add('on'); };
    const btn = () => { $('#rcPP').textContent = playing ? '⏸' : '▶'; body.querySelectorAll('[data-rcs]').forEach(x => x.classList.toggle('on', +x.dataset.rcs === sp)); };
    const go = k => { i = Math.max(0, Math.min(clips.length - 1, k)); const q = clips[i]; W = world(p, F, q.spec); phase = 'title'; clock = acc = 0; setCard(q.title, q.sub); $('#rcCap').textContent = `${i + 1} of ${clips.length} · ${q.title}`; bars.forEach((x, j) => x.style.setProperty('--p', j < i ? '100%' : '0%')); body.querySelectorAll('[data-rc]').forEach(x => x.classList.toggle('on', +x.dataset.rc === i)); playing = true; btn(); };
    $('#rcP').onclick = () => go(phase === 'title' || (W && W.t < 20) ? i - 1 : i); $('#rcN').onclick = () => go(i + 1);
    $('#rcPP').onclick = () => { if (phase === 'over') return go(0); playing = !playing; btn(); };
    body.querySelectorAll('[data-rcs]').forEach(x => x.onclick = () => { sp = S.meta.rcSpeed = +x.dataset.rcs; btn(); A.persist('meta'); });
    body.querySelectorAll('[data-rc]').forEach(x => x.onclick = () => { go(+x.dataset.rc); cv.closest('.sheet').scrollTo({ top: 0, behavior: 'smooth' }); });
    const loop = now => {
      if (!live || !cv.isConnected) return; const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
      if (playing) {
        clock += dt;
        if (phase === 'title') { if (clock > 2) { phase = 'run'; clock = 0; card.classList.remove('on'); } }
        else if (phase === 'run') { acc += dt * 15 * sp; while (acc >= 1 && !W.done) { W.step(); acc--; } bars[i].style.setProperty('--p', Math.min(100, 100 * W.t / Math.max(1, W.T)) + '%'); if (W.done) { phase = 'end'; clock = 0; bars[i].style.setProperty('--p', '100%'); $('#rcCap').textContent = clips[i].out; } }
        else if (phase === 'end' && clock > 2) { if (i < clips.length - 1) go(i + 1); else { phase = 'over'; playing = false; btn(); setCard('That’s the recap', rep.line); } }
      }
      if (!free) { cam.follow(A.inView(W, 'all'), dt, false, camW !== W); camW = W; }
      cam.draw(ctx, A.DPR(), (ctx, c) => SL.drawWorld(ctx, W, c, phase === 'run' && sp <= 4 && !W.done ? Math.min(1, acc) : 1, now / 1000, { names: A.names() }));
      requestAnimationFrame(loop);
    };
    go(0); requestAnimationFrame(loop);
  }
  return { finish, open, openLast, line, drop };
};
})(typeof window !== 'undefined' ? window : globalThis);
