/* Sim Lab: Kingdoms. Each AI is a warrior king who lives in his land and rules it by where he goes.
   - Gold comes from workers in the fields. The king hires workers at his farm and soldiers at his barracks.
   - Land is taken by soldiers, never by the king alone. Most land when time runs out wins.
   - The king fights like about three soldiers, and soldiers near him fight better. He heals only at his castle.
   - Two kings who both offer peace have a pact: no fighting between them, and trade pays both. Attacking a partner breaks it at once, and everyone remembers.
   - Seasons (a year is 40 seconds): the harvest pays best in autumn and almost nothing in winter, and winter wears down soldiers away from their own land.
   - Walls make a castle stronger. A soldier who brings down three becomes a hero. The crown castle in the middle pays whoever holds all of it.
   - Last kingdom standing: castles can be stormed, and a kingdom whose castle falls is out.
   - A beaten king goes down. If a rival reaches him first he is captured: half his gold is paid as ransom and he goes home. */
(function (G) {
'use strict';
const hyp = (a, b) => Math.sqrt(a * a + b * b);
const SL = G.SL, DT = .2, W = 20, H = 26, PW = 10, PH = 13; // the map in cells, and in plots of 2 by 2
const GOALS = ['farm', 'barracks', 'home', 'expand', 'land1', 'land2', 'king1', 'king2', 'defend', 'walls', 'siege'], NG = 11, YEAR = 200, SEASON = ['Spring', 'Summer', 'Autumn', 'Winter'], CROWN = [6 * PW + 4, 6 * PW + 5];
const K = SL.KING = { GOALS, YEAR, SEASON, CROWN, year: [1, 1.1, 1.6, .25], frost: .4, trade: .5, wall: 40, keep: 65, W, H, PW, PH, cost: { worker: 26, soldier: 33 }, maxW: 14, maxS: 18, hp: 30, dmg: 6.5, shp: 14.3, sdmg: 2.1, lead: 1.34, guard: 1.29, heal: 4.8, sp: 2.6, ssp: 2.4, castle: 9.9, arrows: 3.8, reach: 1.25, away: 109, inc: .49 };
const CAST = { 2: [[10, 23], [10, 3]], 3: [[10, 23], [3.5, 5], [16.5, 5]], 4: [[3.5, 22], [16.5, 4], [3.5, 4], [16.5, 22]] }, MAPS = { plains: 'Open plains', gold: 'Gold in the middle', crown: 'Crown castle', forest: 'Deep forest' };
/* the numbers with a game's own rules worked in */
const ruled = r => !r ? K : Object.assign({}, K, { cost: { worker: r.worker ?? K.cost.worker, soldier: r.soldier ?? K.cost.soldier }, hp: K.hp * (r.king ?? 1), dmg: K.dmg * (r.king ?? 1), castle: K.castle * (r.castle ?? 1), keep: K.keep * (r.castle ?? 1), inc: K.inc * (r.harvest ?? 1), trade: K.trade * (r.trade ?? 1), frost: K.frost * (r.winter ?? 1), sp: K.sp * (r.speed ?? 1), ssp: K.ssp * (r.speed ?? 1) });
/* a map someone drew: one letter per plot (. plain, g gold, f forest, w water, c crown castle) and where the castles stand, in plots */
const LAND = SL.KLAND = { blank: () => ({ t: '.'.repeat(PW * PH), c: [[4, 11], [1, 2], [8, 2], [8, 11]] }), at: c => [clampN(c[0] * 2 + 1, 3, 17), clampN(c[1] * 2 + 1, 2.6, 23.4)] };
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
class Realm {
  constructor(o, who, seed) {
    const K = this.K = ruled(o.rules), mine = o.map === 'mine' && o.land;
    this.o = o; this.n = o.kings; this.rand = SL.mulberry(seed); this.t = 0; this.T = Math.round(o.time / DT); this.done = false; this.ev = [];
    const C = mine ? o.land.c.slice(0, this.n).map(LAND.at) : CAST[this.n], j = () => (this.rand() - .5) * .8, D = SL.SIMS.kingdom;
    this.owner = new Int8Array(PW * PH).fill(-1); this.hold = new Float32Array(PW * PH); this.rich = new Uint8Array(PW * PH); this.wood = new Uint8Array(PW * PH); this.lake = null; this.CR = CROWN; if (mine) { const t = o.land.t; this.lake = new Uint8Array(PW * PH); this.CR = []; for (let i = 0; i < PW * PH; i++) { const q = t[i]; if (q === 'g') this.rich[i] = 1; else if (q === 'f') this.wood[i] = 1; else if (q === 'w') this.lake[i] = 1; else if (q === 'c') { this.rich[i] = 2; this.CR.push(i); } } if (this.CR.length) this.crown = -1; }
    if (o.map === 'gold') for (const i of [5 * PW + 4, 5 * PW + 5, 6 * PW + 4, 6 * PW + 5, 7 * PW + 4, 7 * PW + 5]) this.rich[i] = 1;
    if (o.map === 'crown') { for (const i of CROWN) this.rich[i] = 2; this.crown = -1; }
    if (o.map === 'forest') for (let i = 0; i < PW * PH; i++) { const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1; if (C.every(c => hyp(c[0] - x, c[1] - y) > 5) && (Math.sin(i * 2.7) > .35)) this.wood[i] = 1; }
    this.k = C.map((c, i) => { const q = who[i] || { bot: 'farmer' }, up = c[1] > H / 2 ? -1 : 1; return { i, x: c[0] + j(), y: c[1] + up * 1.5 + j(), px: 0, py: 0, hx: c[0], hy: c[1], farm: [c[0] - 2.6, c[1] + up * .6], bar: [c[0] + 2.6, c[1] + up * .6], hp: K.hp, down: 0, safe: 0, away: 0, cap: 0, res: 0, gold: o.rules && o.rules.gold != null ? o.rules.gold : o.gold, work: 3, S: [], goal: 2, follow: true, land: 0, busy: 0, who: q, mem: q.w ? new Float64Array(D.HID) : null, out: new Float64Array(D.OUT), bot: q.bot ? D.bots[q.bot] : null, m: {}, st: { taken: 0, lost: 0, ransom: 0, paid: 0, fallen: 0, hired: 0, trained: 0, earned: 0, kills: 0, peace: 0, broke: 0, stormed: 0, heroes: 0, g: new Array(NG).fill(0) }, K, wall: 0, keep: K.keep, off: new Uint8Array(4), order: q.ai != null && o.orders && o.orders[q.ai] || 'win' }; });
    this.pact = new Int32Array(16).fill(-1); this.grudge = new Int32Array(16).fill(-999); this.start = null; // pact[a * 4 + b]: when it began, -1 for none
    for (const k of this.k) { for (let i = 0; i < PW * PH; i++) { const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1; if (hyp(x - k.hx, y - k.hy) < 3.3) { this.owner[i] = k.i; this.hold[i] = 1; } } for (let s = 0; s < 2; s++) this.recruit(k); k.px = k.x; k.py = k.y; }
    if (this.lake) for (let i = 0; i < PW * PH; i++) if (this.lake[i]) this.owner[i] = -1;
    if (o.start) this.k.forEach((k, i) => { const s = o.start[i]; if (!s) return; k.gold += s.gold || 0; k.work = Math.min(K.maxW, k.work + (s.work || 0)); for (let q = 0; q < (s.soldiers || 0); q++) this.recruit(k); for (let q = 0; q < (s.heroes || 0); q++) { this.recruit(k); const u = k.S[k.S.length - 1]; u.hero = true; u.kills = 3; u.hp = K.shp * 1.6; } k.wall = Math.min(3, s.wall || 0); k.keep += 40 * k.wall; k.st.broke = s.broke || 0; }); // what a kingdom brings along from earlier wars (campaign)
    this.count(); this.start = this.owner.slice();
  }
  allied(a, b) { return this.pact[a.i * 4 + b.i] >= 0; }
  season() { return this.o.seasons ? Math.floor(this.t % YEAR / 50) : -1; }
  join(a, b) { this.pact[a.i * 4 + b.i] = this.pact[b.i * 4 + a.i] = this.t; this.ev.push([this.t, 'pact', a.i, b.i]); }
  part(a, b, how) { this.pact[a.i * 4 + b.i] = this.pact[b.i * 4 + a.i] = -1; this.grudge[a.i * 4 + b.i] = this.grudge[b.i * 4 + a.i] = this.t; if (how === 'betray') a.st.broke++; this.ev.push([this.t, how, a.i, b.i]); }
  recruit(k) { const K = this.K; const a = this.rand() * 6.28; k.S.push({ x: k.bar[0] + Math.cos(a) * .6, y: k.bar[1] + Math.sin(a) * .6, px: k.bar[0], py: k.bar[1], hp: K.shp, a: this.rand() * 6.28, r: .7 + this.rand() * 1.5 }); }
  count() { for (const k of this.k) k.land = 0; for (let i = 0; i < PW * PH; i++) { const o = this.owner[i]; if (o >= 0) this.k[o].land++; } if (this.crown !== undefined) { const a = this.owner[this.CR[0]], h = a >= 0 && this.CR.every(i => this.owner[i] === a) ? a : -1; if (h !== this.crown) { this.crown = h; if (h >= 0 && this.t) this.ev.push([this.t, 'crown', h]); } if (h >= 0) this.k[h].land += 6; } }
  /* the rivals, strongest (most land) first: that's how a king thinks of them */
  rivals(k) { return this.k.filter(q => q !== k && !q.dead).sort((a, b) => b.land - a.land || a.i - b.i); }
  up(q) { return q.down <= 0 && q.away <= 0 && !q.dead; }
  near(k, x, y, r) { let n = 0; for (const s of k.S) if ((s.x - x) ** 2 + (s.y - y) ** 2 < r * r) n++; return n; }
  sense(k, X) {
    const K = this.K; let p = 0; const R = this.rivals(k), home = hyp(k.x - k.hx, k.y - k.hy);
    X[p++] = Math.min(2, k.gold / 60); X[p++] = k.work / K.maxW; X[p++] = k.S.length / 10; X[p++] = k.land / 40; X[p++] = k.hp / K.hp; X[p++] = this.t / this.T; X[p++] = home / 12; X[p++] = this.near(k, k.x, k.y, 3.5) / 8; X[p++] = k.safe > 0 ? 1 : 0;
    let thr = 0, close = 0; for (const q of R) { if (this.allied(k, q)) continue; thr += this.near(q, k.hx, k.hy, 6) + (this.up(q) && hyp(q.x - k.hx, q.y - k.hy) < 6 ? 3 : 0); close += this.near(q, k.x, k.y, 4) + (this.up(q) && hyp(q.x - k.x, q.y - k.y) < 4 ? 3 : 0); }
    X[p++] = thr / 8; X[p++] = close / 8;
    for (let i = 0; i < 2; i++) { const q = i ? R[Math.max(1, R.length - 1)] : R[0]; if (!q) { for (let j = 0; j < 8; j++) X[p++] = 0; continue; }
      X[p++] = 1; X[p++] = q.land / 40; X[p++] = q.S.length / 10; X[p++] = Math.min(2, q.gold / 60); X[p++] = this.up(q) ? q.hp / K.hp : 0; X[p++] = hyp(q.x - k.x, q.y - k.y) / 20; X[p++] = hyp(q.x - q.hx, q.y - q.hy) / 12; X[p++] = this.near(q, q.x, q.y, 3.5) / 8; }
    X[p++] = k.goal === 0 ? 1 : 0; X[p++] = k.goal === 1 ? 1 : 0; X[p++] = k.goal >= 4 && k.goal <= 7 ? 1 : 0; X[p++] = 1;
    // added later: the year, peace, and castles. Older brains start with no connections to these
    const s = this.season(), y = this.t % YEAR / YEAR * 6.2831853; X[p++] = s < 0 ? 0 : Math.sin(y); X[p++] = s < 0 ? 0 : Math.cos(y);
    for (let i = 0; i < 2; i++) { const q = i ? R[Math.max(1, R.length - 1)] : R[0]; if (!q || !this.o.pacts) { X[p++] = 0; X[p++] = 0; X[p++] = 0; continue; } X[p++] = this.allied(k, q) ? 1 : 0; X[p++] = q.off[k.i] ? 1 : 0; X[p++] = Math.min(1, q.st.broke / 3); }
    X[p++] = k.wall / 3; X[p++] = this.crown === undefined ? 0 : this.crown === k.i ? 1 : this.crown < 0 ? 0 : -1; X[p++] = this.o.last ? k.keep / K.keep : 0; const w = R[R.length - 1]; X[p++] = this.o.last && w ? w.keep / K.keep : 0;
  }
  can(g) { return g < 9 || (g === 9 ? !!this.o.walls : !!this.o.last); }
  think(k) {
    const D = SL.SIMS.kingdom, o = k.out;
    const R = this.rivals(k), r1 = R[0], r2 = R[Math.max(1, R.length - 1)]; if (!r1) return;
    if (k.hand) { k.goal = k.hand.goal; k.follow = k.hand.follow; if (k.hand.off) for (const q of R) k.off[q.i] = k.hand.off[q.i] ? 1 : 0; }
    else if (k.bot) { const r = k.bot(k, this); k.goal = GOALS.indexOf(r[0]); k.follow = r[1]; if (this.o.pacts) { const f = D.peace[k.who.bot]; for (const q of R) k.off[q.i] = f && f(k, q, this) ? 1 : 0; } }
    else { this.sense(k, X0); SL.simNet(D, k.who.w, X0, k.mem, o); let b = 0; for (let i = 1; i < 9; i++) if (o[i] > o[b]) b = i; for (let i = 9; i < NG; i++) if (this.can(i) && o[i + 1] > o[b > 8 ? b + 1 : b]) b = i; k.goal = b; k.follow = o[9] > 0; k.off.fill(0); if (this.o.pacts) { k.off[r1.i] = o[12] > 0 ? 1 : 0; if (r2) k.off[r2.i] = o[13] > 0 ? 1 : 0; } }
    if (this.o.pacts && k.goal >= 4) { const g = GOALS[k.goal], q = g === 'land1' || g === 'king1' ? r1 : g === 'land2' || g === 'king2' ? r2 || r1 : g === 'siege' ? R[R.length - 1] : null; if (q && this.allied(k, q)) this.part(k, q, 'betray'); }
    k.st.g[k.goal]++;
  }
  /* where a goal means going, right now */
  aim(k) {
    const g = GOALS[k.goal]; if (g === 'farm') return k.farm; if (g === 'barracks') return k.bar; if (g === 'home' || g === 'walls') return [k.hx, k.hy];
    const R = this.rivals(k); if (!R.length) return [k.hx, k.hy]; if (g === 'siege') { const q = R[R.length - 1]; return [q.hx, q.hy]; }
    if (g === 'defend') { let b = null, bd = 9; for (const q of R) if (!this.allied(k, q)) for (const u of this.up(q) ? q.S.concat(q) : q.S) { const d = hyp(u.x - k.hx, u.y - k.hy); if (d < bd) { bd = d; b = u; } } return b ? [b.x, b.y] : [k.hx, k.hy]; }
    if (g === 'king1' || g === 'king2') { const q = R[g === 'king1' ? 0 : 1] || R[0]; return this.up(q) || q.down > 0 ? [q.x, q.y] : [q.hx, q.hy]; }
    if (k.plot && k.plotG === k.goal && this.t - k.plotT < 5) return k.plot; k.plotG = k.goal; k.plotT = this.t; // looks again once a second
    // the nearest plot worth taking: anyone's or nobody's to expand, a rival's to attack
    const own = g === 'expand' ? -2 : (R[g === 'land1' ? 0 : 1] || R[0]).i; let bx = k.hx, by = k.hy, bd = 1e9;
    for (let i = 0; i < PW * PH; i++) { const w = this.owner[i]; if (w === k.i || (this.lake && this.lake[i]) || (own === -2 ? w !== -1 : w !== own)) continue; const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1, q = w >= 0 ? this.k[w] : null; if (q && (x - q.hx) ** 2 + (y - q.hy) ** 2 < 4.84) continue; const ax = x - k.x, ay = y - k.y, cx = x - k.hx, cy = y - k.hy, d = Math.sqrt(ax * ax + ay * ay) + .35 * Math.sqrt(cx * cx + cy * cy) - (this.rich[i] ? 3 * this.rich[i] : 0); if (d < bd) { bd = d; bx = x; by = y; } }
    if (bd > 1e8 && own === -2) { const F = R.filter(q => !this.allied(k, q)), q = F[F.length - 1]; if (q) for (let i = 0; i < PW * PH; i++) if (this.owner[i] === q.i) { const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1, d = hyp(x - k.x, y - k.y); if (d < bd && hyp(x - q.hx, y - q.hy) > 2.2) { bd = d; bx = x; by = y; } } }
    return (k.plot = [bx, by]);
  }
  move(u, tx, ty, v) { const dx = tx - u.x, dy = ty - u.y, L = Math.sqrt(dx * dx + dy * dy); if (L < .05) return; if (this.wood[Math.min(PH - 1, Math.max(0, Math.floor(u.y / 2))) * PW + Math.min(PW - 1, Math.max(0, Math.floor(u.x / 2)))]) v *= .55; if (this.lake && this.lake[Math.min(PH - 1, Math.max(0, Math.floor(u.y / 2))) * PW + Math.min(PW - 1, Math.max(0, Math.floor(u.x / 2)))]) v *= .22; if (this.cold) v *= .85; const k = Math.min(1, v * DT / L); u.x = Math.min(W - .3, Math.max(.3, u.x + dx * k)); u.y = Math.min(H - .3, Math.max(.3, u.y + dy * k)); }
  step() {
    if (this.done) return; const K = this.K, ks = this.k; this.t++; const season = this.season(); this.cold = season === 3; if (season >= 0 && this.t % 50 === 0) this.ev.push([this.t, 'season', season]);
    if (this.t % 5 === 1) { for (const k of ks) if (this.up(k)) this.think(k);
      if (this.o.pacts) for (let a = 0; a < this.n; a++) for (let b = a + 1; b < this.n; b++) { const p = ks[a], q = ks[b], at = this.pact[a * 4 + b]; if (p.dead || q.dead) continue; if (at < 0) { if (p.off[b] && q.off[a] && this.t - this.grudge[a * 4 + b] > 75) this.join(p, q); } else if (this.t - at > 50 && !(p.off[b] && q.off[a])) this.part(p.off[b] ? q : p, p.off[b] ? p : q, 'end'); } }
    for (const k of ks) {
      if (k.dead) continue; k.px = k.x; k.py = k.y; if (k.safe > 0) k.safe--;
      // income: workers need land to work; gold plots pay extra
      if (this.t % 5 === 0) { let r = 0; for (let i = 0; i < PW * PH; i++) if (this.rich[i] === 1 && this.owner[i] === k.i) r++; let g = Math.min(k.work, k.land / 1.5) * K.inc * (season < 0 ? 1 : K.year[season]) + r * .7; if (this.crown === k.i) g += 1.6; if (this.o.pacts) for (const q of ks) if (q !== k && !q.dead && this.allied(k, q)) { g += K.trade; k.st.peace++; } k.gold += g; k.st.earned += g; }
      if (k.away > 0) { if (--k.away === 0) { k.x = k.hx; k.y = k.hy; k.hp = K.hp * .6; k.safe = 75; } continue; }
      if (k.down > 0) continue;
      const [tx, ty] = this.aim(k), d = hyp(tx - k.x, ty - k.y); this.move(k, tx, ty, K.sp);
      if (hyp(k.x - k.hx, k.y - k.hy) < 1.6) k.hp = Math.min(K.hp, k.hp + K.heal * DT);
      if (k.busy > 0) k.busy--;
      else if (d < 1.1 && k.goal === 0 && k.gold >= K.cost.worker && k.work < K.maxW) { k.gold -= K.cost.worker; k.work++; k.busy = 4; k.st.hired++; }
      else if (d < 1.1 && k.goal === 1 && k.gold >= K.cost.soldier && k.S.length < K.maxS) { k.gold -= K.cost.soldier; this.recruit(k); k.busy = 4; k.st.trained++; }
      else if (d < 1.1 && k.goal === 9 && k.gold >= K.wall && k.wall < 3) { k.gold -= K.wall; k.wall++; k.keep += 40; k.busy = 8; this.ev.push([this.t, 'wall', k.i, k.wall]); }
    }
    // soldiers: with the king, or guarding home; they go for enemies close by
    const all = ks.map(k => { const L = k.dead ? [] : k.S.slice(); if (this.up(k)) L.push(k); return L; }), nk = ks.length;
    const P = this.pact, hostile = this.o.pacts ? (a, b) => a !== b && P[a.i * 4 + b.i] < 0 : (a, b) => a !== b;
    for (const k of ks) for (const s of k.S) {
      s.px = s.x; s.py = s.y; const lead = k.follow && this.up(k), bx = lead ? k.x : k.down > 0 ? k.x : k.hx, by = lead ? k.y : k.down > 0 ? k.y : k.hy; let tx = bx + Math.cos(s.a) * s.r, ty = by + Math.sin(s.a) * s.r, b = null, bd = lead ? 3.2 : 4;
      if (hyp(s.x - bx, s.y - by) < (lead ? 4.5 : 6.5)) for (let j = 0; j < nk; j++) { if (!hostile(ks[j], k)) continue; const L = all[j]; for (let i = 0; i < L.length; i++) { const u = L[i], dx = u.x - s.x, dy = u.y - s.y; if (dx > bd || dx < -bd || dy > bd || dy < -bd) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < bd) { bd = d; b = u; } } }
      if (b) { if (bd > K.reach * .8) this.move(s, b.x, b.y, K.ssp); } else this.move(s, tx, ty, K.ssp);
    }
    // fighting: everyone hits the nearest enemy in reach; kings and castles too
    const hurt = new Map(), hit = (k, x, y, r, dmg, arrows, me) => { let b = null, bd = r; for (let j = 0; j < nk; j++) { const q = ks[j]; if (!hostile(q, k)) continue; const L = all[j]; for (let i = 0; i < L.length; i++) { const u = L[i], dx = u.x - x, dy = u.y - y; if (dx > bd || dx < -bd || dy > bd || dy < -bd || (u === q && q.safe > 0)) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < bd) { bd = d; b = u; } } } if (b) { hurt.set(b, (hurt.get(b) || 0) + dmg * DT); b.by = me || null; b.byK = k; if (arrows) { this.arrow = [x, y, b.x, b.y, this.t]; } } else if (this.o.last && !arrows) for (const q of ks) if (!q.dead && hostile(q, k) && Math.abs(q.hx - x) < 2 && Math.abs(q.hy - y) < 2) { q.keep -= dmg * DT; q.hitK = this.t; q.stormer = k; } };
    for (const k of ks) { const lead = this.up(k); if (k.dead) continue; if (lead) hit(k, k.x, k.y, K.reach, K.dmg); for (const s of k.S) hit(k, s.x, s.y, K.reach, K.sdmg * (s.hero ? 1.5 : 1) * (lead && (s.x - k.x) ** 2 + (s.y - k.y) ** 2 < 12 ? K.lead : 1) * ((s.x - k.hx) ** 2 + (s.y - k.hy) ** 2 < 30 ? K.guard : 1), false, s); /* better beside their king, and on home ground */ hit(k, k.hx, k.hy, K.arrows + .25 * k.wall, K.castle * (1 + .3 * k.wall), true); }
    for (const [u, d] of hurt) { const was = u.hp; u.hp -= d; if (was > 0 && u.hp <= 0) { u.byK.st.kills++; const s = u.by; if (s && this.o.heroes) { s.kills = (s.kills || 0) + 1; if (s.kills === 3) { s.hero = true; s.hp = K.shp * 1.6; u.byK.st.heroes++; this.ev.push([this.t, 'hero', u.byK.i]); } } } }
    if (this.cold) for (const k of ks) for (const s of k.S) { const o = this.owner[Math.min(PH - 1, Math.floor(s.y / 2)) * PW + Math.min(PW - 1, Math.floor(s.x / 2))]; if (o !== k.i && !(o >= 0 && this.allied(k, ks[o]))) { s.hp -= K.frost * DT; if (s.hp <= 0) k.froze = (k.froze || 0) + 1; } } // winter bites anyone camped away from home
    if (this.o.last) for (const k of ks) { if (k.dead) continue; if (k.keep <= 0) { const q = k.stormer, r = Math.floor(k.gold / 2); k.dead = true; k.S = []; k.gold = 0; k.work = 0; if (q) { q.gold += r; q.st.stormed++; } for (let i = 0; i < PW * PH; i++) if (this.owner[i] === k.i) { this.owner[i] = -1; this.hold[i] = 0; } for (let b = 0; b < 4; b++) this.pact[k.i * 4 + b] = this.pact[b * 4 + k.i] = -1; this.ev.push([this.t, 'fall', k.i, q ? q.i : -1]); this.count(); } else if (this.t - (k.hitK || -99) > 25) k.keep = Math.min(K.keep + 40 * k.wall, k.keep + 1.5 * DT); }
    for (const k of ks) {
      if (k.dead) continue; if (k.S.some(s => s.hp <= 0)) k.S = k.S.filter(s => s.hp > 0);
      if (this.up(k) && k.hp <= 0) { k.hp = 0; k.down = 125; k.cap = k.res = 0; k.st.fallen++; this.ev.push([this.t, 'down', k.i]); }
      if (k.down > 0) {
        k.down--; const mine = this.near(k, k.x, k.y, 1.5); let foe = null, fn = 0; for (const q of ks) if (hostile(q, k)) { const n = this.near(q, k.x, k.y, 1.5) + (this.up(q) && hyp(q.x - k.x, q.y - k.y) < 1.5 ? 2 : 0); if (n > fn) { fn = n; foe = q; } }
        if (mine > fn) { if (++k.res >= 20) { k.down = 0; k.hp = K.hp * .35; k.safe = 10; } } else if (foe && fn > mine) { if (++k.cap >= 10) { const r = Math.floor(k.gold / 2); k.gold -= r; foe.gold += r; foe.st.ransom += r; foe.st.taken++; k.st.paid += r; k.st.lost++; this.ev.push([this.t, 'ransom', k.i, foe.i, r]); k.down = 0; k.away = K.away; k.x = k.hx; k.y = k.hy; } }
        else if (k.down === 0) { k.away = 25; k.x = k.hx; k.y = k.hy; }
      }
    }
    // land: soldiers take the plot they stand on; two or more kingdoms on it means nobody does
    if (this.t % 5 === 0) {
      const on = new Map(); for (const k of ks) for (const s of k.S) { const i = Math.min(PH - 1, Math.floor(s.y / 2)) * PW + Math.min(PW - 1, Math.floor(s.x / 2)), o = on.get(i); on.set(i, o === undefined || o === k.i ? k.i : -9); }
      for (const [i, o] of on) { if (o < 0 || (this.lake && this.lake[i])) continue; if (this.owner[i] === o) { this.hold[i] = Math.min(1, this.hold[i] + .34); continue; } if (this.owner[i] >= 0) { const q = this.k[this.owner[i]]; if (this.o.pacts && this.allied(q, this.k[o])) continue; if (hyp(i % PW * 2 + 1 - q.hx, Math.floor(i / PW) * 2 + 1 - q.hy) < 2.2) continue; } this.hold[i] -= .5; if (this.hold[i] <= 0) { this.owner[i] = o; this.hold[i] = .4; } }
      this.count();
    }
    if (this.t >= this.T || (this.o.last && ks.filter(k => !k.dead).length < 2)) this.done = true;
  }
  /* a king can be given a different order than winning: then that's what his line is bred for */
  grade(k, win, tot) {
    const s = k.st, share = k.land / tot; if (k.order === 'rich') return .9 * s.earned / (this.k.reduce((a, q) => a + q.st.earned, 0) || 1) + .1 * share;
    if (k.order === 'war') return .12 * s.taken + .025 * Math.min(40, s.kills) + .3 * s.stormed + .3 * share;
    if (k.order === 'kind') return .7 * s.peace / Math.max(1, (this.n - 1) * this.t / 5) - .25 * s.broke - .015 * Math.min(30, s.kills) + .3 * share;
    if (k.order === 'safe') { let had = 0, kept = 0; for (let i = 0; i < PW * PH; i++) if (this.start[i] === k.i) { had++; if (this.owner[i] === k.i) kept++; } return .6 * kept / (had || 1) + .3 * share - .1 * Math.min(4, s.fallen) - (k.dead ? .5 : 0); }
    return win;
  }
  result() {
    const left = this.k.filter(k => !k.dead); if (this.o.last && left.length === 1) left[0].land = Math.max(left[0].land, 1); const tot = this.k.reduce((a, k) => a + k.land, 0) || 1, top = Math.max(...this.k.map(k => k.land)), n = this.k.filter(k => k.land === top).length;
    return { win: this.k.map(k => k.land === top ? 1 / n : 0), score: this.k.map(k => this.grade(k, k.land / tot + (k.land === top ? .4 / n : 0) + .02 * Math.min(5, k.st.taken - k.st.lost) + (this.o.last ? .15 * k.st.stormed - (k.dead ? .15 : 0) : 0), tot)), stats: this.k.map(k => { const g = k.st.g.reduce((a, b) => a + b, 0) || 1; return { land: k.land / (PW * PH), army: k.S.length, work: k.work, earned: Math.round(k.st.earned), kills: k.st.kills, peace: k.st.peace / Math.max(1, (this.n - 1) * this.t / 5), broke: k.st.broke, stormed: k.st.stormed, dead: k.dead ? 1 : 0, wall: k.wall, heroes: k.st.heroes, walls: (k.st.g[9]) / g, siege: k.st.g[10] / g, captured: k.st.taken, lost: k.st.lost, ransom: k.st.ransom, paid: k.st.paid, farm: k.st.g[0] / g, train: k.st.g[1] / g, home: (k.st.g[2] + k.st.g[8]) / g, expand: k.st.g[3] / g, attack: (k.st.g[4] + k.st.g[5]) / g, hunt: (k.st.g[6] + k.st.g[7]) / g }; }) };
  }
}
const X0 = new Float64Array(43);
const weak = k => k.hp < (k.K || K).hp * .35, threat = (k, R) => { let n = 0; for (const q of R.k) if (q !== k) n += R.near(q, k.hx, k.hy, 6) + (R.up(q) && hyp(q.x - k.hx, q.y - k.hy) < 6 ? 3 : 0); return n; };
SL.SIMS.kingdom = {
  id: 'kingdom', name: 'Kingdoms', IN: 43, HID: 14, OUT: 14, P: 24, K: 3, R: 48, make: (o, who, seed) => new Realm(o, who, seed), seats: o => o.kings, opts: { kings: 3, time: 120, map: 'plains', gold: 50, pacts: true, seasons: true, walls: true, heroes: true, last: false, orders: ['win', 'win', 'win'] }, plain: { pacts: false, seasons: false, walls: false, heroes: false }, MAPS,
  RULES: [['king', 'How strong a king is', .5, 2, .1, 1, '×'], ['castle', 'Castle strength', .5, 2, .1, 1, '×'], ['soldier', 'Price of a soldier', 10, 80, 1, 33, ' gold'], ['worker', 'Price of a worker', 10, 80, 1, 26, ' gold'], ['harvest', 'Harvest', .5, 2, .1, 1, '×'], ['trade', 'What peace pays', 0, 4, .25, 1, '×'], ['winter', 'How hard winter bites', 0, 4, .25, 1, '×'], ['speed', 'How fast everyone moves', .6, 1.6, .1, 1, '×'], ['gold', 'Gold at the start', 0, 300, 10, 50, '']],
  ORDERS: { win: 'Win', rich: 'Get rich', war: 'Make war', safe: 'Play it safe', kind: 'Keep the peace' },
  /* brains from before pacts, seasons and walls: same connections, nothing attached to the new senses, and the new goals out of reach until training finds them */
  upgrade(w) {
    const H = 14, I = 31, O = 10, I2 = 43, O2 = 14; if (w.length !== I * H + H * H + H + H * O + O) return null; const v = new Float32Array(I2 * H + H * H + H + H * O2 + O2); let p = 0, q = 0;
    for (let j = 0; j < H; j++) { for (let i = 0; i < I; i++) v[q + i] = w[p++]; q += I2; } for (let i = 0; i < H * H + H; i++) v[q++] = w[p++];
    for (let k = 0; k < O * H; k++) v[q++] = w[p++]; q += (O2 - O) * H; for (let k = 0; k < O; k++) v[q++] = w[p++]; for (let k = O; k < O2; k++) v[q++] = k < 12 ? -3 : -.5; return v;
  },
  /* who the scripted kings offer peace to. Nobody trusts a king who has broken his word twice */
  peace: { wolf: () => true, turtle: (k, q) => q.st.broke < 2, farmer: (k, q) => q.st.broke < 1, general: (k, q, R) => q.st.broke < 2 && (q.S.length >= k.S.length - 1 || R.t < 150) },
  bots: {
    /* all soldiers, all attack */
    rusher: (k, R) => weak(k) ? ['home', true] : k.m.go ? (k.S.length < 3 ? (k.m.go = 0, ['barracks', false]) : [R.o.last && k.S.length > 7 ? 'siege' : R.t % 200 < 120 ? 'land2' : 'king2', true]) : R.o.last && k.S.length >= 9 ? (k.m.go = 1, ['siege', true]) : k.S.length >= 6 ? (k.m.go = 1, ['king2', true]) : ['barracks', false],
    /* grows a little, then sits tight behind his walls */
    turtle: (k, R) => weak(k) ? ['home', false] : threat(k, R) > 1 ? ['defend', false] : k.land < 15 ? ['expand', true] : k.work < 8 ? ['farm', false] : k.S.length < 9 ? ['barracks', false] : k.land < 26 ? ['expand', true] : R.o.walls && k.wall < 2 ? ['walls', false] : k.land < 40 ? ['expand', true] : ['home', false],
    /* workers first, land second, soldiers when he must */
    farmer: (k, R) => threat(k, R) > 2 ? ['defend', false] : k.work < 10 ? ['farm', false] : k.S.length < 5 ? ['barracks', true] : R.t % 300 < 200 ? ['expand', true] : k.gold > 60 ? ['barracks', true] : ['expand', true],
    /* a king who fights alone while his soldiers guard home */
    wolf: (k, R) => weak(k) ? ['home', false] : k.gold >= 60 && k.S.length < 8 ? ['barracks', false] : [R.t % 200 < 100 ? 'king1' : 'king2', false],
    /* a bit of everything, attacks when he's stronger */
    general: (k, R) => { const q = R.rivals(k), w = q[q.length - 1]; if (weak(k)) return ['home', true]; if (threat(k, R) > 2) return ['defend', true]; if (k.work < 6) return ['farm', true]; if (k.S.length < 5 || (k.gold > 60 && k.S.length < 14)) return ['barracks', true]; if (R.o.last && k.S.length > w.S.length + 5) return R.allied(k, w) && w.st.broke === 0 && k.S.length < 12 ? ['expand', true] : ['siege', true]; if (k.S.length > w.S.length + 2 && !R.allied(k, w)) return ['land2', true]; return ['expand', true]; }
  },
  botNames: { rusher: 'Rusher', turtle: 'Turtle', farmer: 'Farmer', wolf: 'Lone wolf', general: 'General' }
};
})(typeof window !== 'undefined' ? window : globalThis);
