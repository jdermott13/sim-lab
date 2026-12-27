/* Sim Lab — world, physics, sensors and scoring.
   Top-down grid arena with a height layer. Deterministic for a given puzzle, brains and seed. */
(function (G) {
'use strict';
const SL = G.SL = G.SL || {};

const DT = 1 / 15;            // simulation tick (seconds)
const RAY_MAX = 6, RAY_STEP = 0.35;
const STEPS = (() => { const L = []; for (let d = RAY_STEP; d <= RAY_MAX; d += RAY_STEP) L.push(d); return Float64Array.from(L); })(), NSTEP = STEPS.length, PROX = STEPS.map(d => 1 - d / RAY_MAX);
const RAYS = [-135, -90, -55, -28, -9, 9, 28, 55, 90, 135].map(d => d * Math.PI / 180);
const NF = 6, IN0 = RAYS.length * NF + 5 + 13, OUT0 = 10;
/* inputs added Dec 21 go after the original ones (so older brains keep their weights in place):
   10 rays of special floor/levers, health, just hurt, keys carried ×3, belt push ×2, mud, and 3 kinds of ping (direction ×2, strength) */
const NEWIN = RAYS.length + 1 + 1 + 3 + 2 + 1 + 9, IN1 = IN0 + NEWIN, HID = 16, NPING = 3, OUT1 = OUT0 + NPING;
/* added Dec 24, again after the older ones: crosshair, bullets loaded, bullets spare, reloading, how the target moves ×2, and 10 about the
   horde and barricades. Two new outputs: fire, reload */
const GUNIN = 6, HORDEIN = 10, IN2 = IN1 + GUNIN + HORDEIN, OUT = OUT1 + 2, PIN = IN1 - 9;
/* added Dec 25, after those: 6 about being down and reviving, and 10 kept free (always 0 for now) */
const DOWNIN = 6, FREEIN = 10, IN = IN2 + DOWNIN + FREEIN;
const NWF = IN * HID + HID + HID * OUT + OUT, NW = NWF + HID * HID; // last block: memory (hidden → hidden) weights
Object.assign(SL, { DT, IN, PIN, GIN: IN1, HID, OUT, NW, NWF, RAYS, RAY_MAX, RAY_STEP });
SL.MEMORY = true; // short-term memory on (tests can switch it off)
/* tag brains. Hybrid (the default): one shared trunk (senses → hidden layer, plus short-term memory) with a decision layer per role:
   [a whole brain whose output layer is the 'it' head | the runner's output layer]. Dual (older): two whole brains [as 'it' | as a runner].
   fitBrain converts between sizes; anything used outside tag becomes its runner version. */
const HO = IN * HID + HID, HL = NWF - HO, NWH = NW + HL; // output layer offset/length; hybrid size
SL.NWH = NWH;
const runnerOf = w => { if (w.length === NW) return w; if (w.length === 2 * NW) return Float32Array.from(w.subarray(NW)); const r = Float32Array.from(w.subarray(0, NW)); r.set(w.subarray(NW), HO); return r; };
SL.runnerOf = runnerOf;
SL.fitBrain = (w, len) => {
  if (!w) return null; if (w.length === len) return w;
  if (len === NW) return w.length === 2 * NW || w.length === NWH ? runnerOf(w) : null;
  if (len === NWH) {
    if (w.length === NW) { const d = new Float32Array(NWH); d.set(w); d.set(w.subarray(HO, NWF), NW); return d; }
    if (w.length === 2 * NW) { const d = new Float32Array(NWH); d.set(w.subarray(NW)); d.set(w.subarray(HO, NWF), HO); d.set(w.subarray(NW + HO, NW + NWF), NW); return d; }
  }
  if (len === 2 * NW) {
    if (w.length === NW) { const d = new Float32Array(2 * NW); d.set(w); d.set(w, NW); return d; }
    if (w.length === NWH) { const d = new Float32Array(2 * NW); d.set(w.subarray(0, NW)); d.set(runnerOf(w), NW); return d; }
  }
  return null;
};
/* timers: { on, off, start } seconds; "on" phase first */
SL.timerOn = (tm, t) => { if (!tm) return true; const P = (+tm.on || 0) + (+tm.off || 0); if (P <= 0) return true; return (((t * DT + (+tm.start || 0)) % P) + P) % P < (+tm.on || 0); };
/* older brains get zero weights on inputs and outputs they didn't have, so their behaviour is identical */
const NWF0 = IN0 * HID + HID + HID * OUT0 + OUT0, NW0 = NWF0 + HID * HID, HL0 = HID * OUT0 + OUT0;
const NWF1 = IN1 * HID + HID + HID * OUT1 + OUT1, NW1 = NWF1 + HID * HID, HL1 = HID * OUT1 + OUT1;
const growFrom = (w, I, O) => { // one brain with I inputs and O outputs -> today's layout
  const n = new Float32Array(NW), F = I * HID + HID + HID * O + O;
  for (let j = 0; j < HID; j++) n.set(w.subarray(j * I, (j + 1) * I), j * IN);
  n.set(w.subarray(I * HID, I * HID + HID), IN * HID);
  growHead(w.subarray(I * HID + HID, F), n.subarray(HO, NWF), O);
  n.set(w.subarray(F, F + HID * HID), NWF); return n;
};
const growHead = (h, out, O = OUT0) => { out.set(h.subarray(0, HID * O)); out.set(h.subarray(HID * O), HID * OUT); };
const grow = w => growFrom(w, IN0, OUT0);
const NWF2 = IN2 * HID + HID + HID * OUT + OUT, NW2 = NWF2 + HID * HID, HL2 = HID * OUT + OUT;
SL.migrateBrain = function (w) {
  if (!w) return null;
  if (w.length === NW2) return growFrom(w, IN2, OUT);
  if (w.length === 2 * NW2) { const d = new Float32Array(2 * NW); d.set(growFrom(w.subarray(0, NW2), IN2, OUT)); d.set(growFrom(w.subarray(NW2), IN2, OUT), NW); return d; }
  if (w.length === NW2 + HL2) { const d = new Float32Array(NWH); d.set(growFrom(w.subarray(0, NW2), IN2, OUT)); growHead(w.subarray(NW2), d.subarray(NW), OUT); return d; }
  if (w.length === NW1) return growFrom(w, IN1, OUT1);
  if (w.length === 2 * NW1) { const d = new Float32Array(2 * NW); d.set(growFrom(w.subarray(0, NW1), IN1, OUT1)); d.set(growFrom(w.subarray(NW1), IN1, OUT1), NW); return d; }
  if (w.length === NW1 + HL1) { const d = new Float32Array(NWH); d.set(growFrom(w.subarray(0, NW1), IN1, OUT1)); growHead(w.subarray(NW1), d.subarray(NW), OUT1); return d; }
  if (w.length === NW0) return grow(w);
  if (w.length === 2 * NW0) { const d = new Float32Array(2 * NW); d.set(grow(w.subarray(0, NW0))); d.set(grow(w.subarray(NW0)), NW); return d; }
  if (w.length === NW0 + HL0) { const d = new Float32Array(NWH); d.set(grow(w.subarray(0, NW0))); growHead(w.subarray(NW0), d.subarray(NW)); return d; }
  if (w.length === NWF0) { const n = new Float32Array(NW0); n.set(w); return grow(n); } // no memory yet: memory weights start at zero
  const oIN = 10 * 5 + 5 + 12, oNW = oIN * HID + HID + HL0;
  if (w.length !== oNW) return null;
  const n = new Float32Array(NW0), map = i => i < 50 ? Math.floor(i / 5) * NF + (i % 5) : i - 50 + 10 * NF;
  for (let j = 0; j < HID; j++) for (let i = 0; i < oIN; i++) n[j * IN0 + map(i)] = w[j * oIN + i];
  n.set(w.subarray(oIN * HID), IN0 * HID);
  return grow(n);
};

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // ramp uphill directions: right, down, left, up
SL.DIRS = DIRS;

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
SL.mulberry = mulberry;

/* The hot loops below are written for speed: they do the same additions in the same order as the plain version, so results are identical to the last bit.
   Rows are summed four at a time because the processor can run those sums side by side. */
const NZ = new Uint16Array(IN), XV = new Float64Array(IN); // which inputs are non-zero this decision, and their values
/* prev: this brain's hidden layer from its previous decision (its short-term memory); omitted = blank memory */
function forward(w, x, out, hid, prev) {
  let p = IN * HID, nz = 0;
  for (let i = 0; i < IN; i++) { const v = x[i]; if (v !== 0) { NZ[nz] = i; XV[nz++] = v; } }
  for (let j = 0; j < HID; j += 4) {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0; const b = j * IN;
    for (let q = 0; q < nz; q++) { const i = b + NZ[q], v = XV[q]; s0 += w[i] * v; s1 += w[i + IN] * v; s2 += w[i + 2 * IN] * v; s3 += w[i + 3 * IN] * v; }
    hid[j] = s0; hid[j + 1] = s1; hid[j + 2] = s2; hid[j + 3] = s3;
  }
  if (prev && SL.MEMORY) for (let j = 0; j < HID; j += 4) {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0; const b = NWF + j * HID;
    for (let k = 0; k < HID; k++) { const i = b + k, v = prev[k]; s0 += w[i] * v; s1 += w[i + HID] * v; s2 += w[i + 2 * HID] * v; s3 += w[i + 3 * HID] * v; }
    hid[j] += s0; hid[j + 1] += s1; hid[j + 2] += s2; hid[j + 3] += s3;
  }
  for (let j = 0; j < HID; j++) hid[j] = Math.tanh(hid[j] + w[p++]);
  let k = 0;
  for (; k + 3 < OUT; k += 4) {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
    for (let j = 0; j < HID; j++) { const i = p + j, v = hid[j]; s0 += w[i] * v; s1 += w[i + HID] * v; s2 += w[i + 2 * HID] * v; s3 += w[i + 3 * HID] * v; }
    out[k] = s0; out[k + 1] = s1; out[k + 2] = s2; out[k + 3] = s3; p += 4 * HID;
  }
  for (; k < OUT; k++) { let s = 0; for (let j = 0; j < HID; j++) s += w[p++] * hid[j]; out[k] = s; }
  for (let k = 0; k < OUT; k++) out[k] = Math.tanh(out[k] + w[p++]);
}
SL.forward = forward;

function distRect(px, py, cx, cy, hx, hy) {
  const dx = Math.max(Math.abs(px - cx) - hx, 0), dy = Math.max(Math.abs(py - cy) - hy, 0);
  return dx === 0 ? dy : dy === 0 ? dx : Math.hypot(dx, dy); // hypot is slow, and straight lines don't need it
}
/* same as +v.toFixed(2), without going through text */
function cent(v) { const y = v * 100, f = y - Math.floor(y); return f > 0.499999 && f < 0.500001 ? +v.toFixed(2) : Math.round(y) / 100; }
function wrapA(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

/* ---------- Distance fields (static, once per training run) ---------- */
function dijkstra(w, h, sources, cost, link) {
  const n = w * h, d = new Float32Array(n).fill(Infinity), done = new Uint8Array(n);
  for (const s of sources) d[s] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < best) { best = d[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    const ux = u % w, uy = (u / w) | 0;
    for (const [dx, dy] of N4) {
      const vx = ux + dx, vy = uy + dy;
      if (vx < 0 || vy < 0 || vx >= w || vy >= h) continue;
      const v = vy * w + vx, c = cost(v);
      if (c === Infinity) continue;
      if (d[u] + c < d[v]) d[v] = d[u] + c;
    }
    if (link && link[u] >= 0 && d[u] + 1 < d[link[u]]) d[link[u]] = d[u] + 1; // step through a teleporter
  }
  return d;
}

/* teleporter pads come in pairs with the same letter: cell -> partner cell (-1 = none) */
function teleLinks(pz) {
  const T = pz.teles || []; if (!T.length || (pz.banned || {}).blink) return null;
  const L = new Int16Array(pz.w * pz.h).fill(-1);
  for (let ch = 1; ch <= 3; ch++) { const q = T.filter(t => t.ch === ch); if (q.length === 2) { const a = q[0].y * pz.w + q[0].x, b = q[1].y * pz.w + q[1].x; L[a] = b; L[b] = a; } }
  return L;
}
SL.teleLinks = teleLinks;
function fields(pz) {
  const w = pz.w, h = pz.h, doorAt = new Uint8Array(w * h);
  for (const d of pz.doors) doorAt[d.y * w + d.x] = d.ch;
  const t = pz.tools, hasRamp = pz.ramps.length > 0, holeAt = new Uint8Array(w * h);
  for (const i of (pz.pits || [])) holeAt[i] = 2;
  for (const q of (pz.traps || [])) holeAt[q.y * w + q.x] = 1;
  const mudAt = new Uint8Array(w * h); for (const i of (pz.mud || [])) mudAt[i] = 1;
  const link = teleLinks(pz);
  const agentCost = i => {
    if (doorAt[i]) return 3;
    if (mudAt[i]) return 2.2;
    if (holeAt[i]) return holeAt[i] === 2 ? 4 : 1.5;
    const ht = pz.tiles[i];
    if (ht === 0) return 1;
    if (ht === 1) return (t.jump || hasRamp) ? 2.5 : Infinity;
    if (ht === 2) return t.jump ? 5 : Infinity;
    return Infinity;
  };
  const boxCost = i => doorAt[i] ? 2 : holeAt[i] ? (holeAt[i] === 2 ? 4 : 1.5) : (pz.tiles[i] === 0 ? 1 : Infinity);
  const F = { open: Uint8Array.from(pz.tiles, t => t === 0 ? 1 : 0) };
  if (pz.zone.length) {
    F.goal = dijkstra(w, h, pz.zone, agentCost, link);
    F.cargo = dijkstra(w, h, pz.zone, boxCost);
  }
  F.coins = pz.coins.map(c => dijkstra(w, h, [c.y * w + c.x], agentCost, link));
  F.targets = (pz.targets || []).map(c => dijkstra(w, h, [c.y * w + c.x], agentCost, link));
  return F;
}
SL.fields = fields;

// smooth potential from a cell field at a continuous position
/* distance-to-target at a point: the best nearby cell's field value plus the straight line to it.
   A diagonal neighbour only counts if there's real room to pass: through a corner where two blocks meet, there isn't. */
function potential(field, w, h, x, y, open) {
  const cx = Math.floor(x), cy = Math.floor(y);
  let best = Infinity;
  for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) {
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
    if (open && xx !== cx && yy !== cy && !(open[cy * w + xx] && open[yy * w + cx])) continue;
    const v = field[yy * w + xx];
    if (v === Infinity) continue;
    const ex = x - xx - 0.5, ey = y - yy - 0.5;
    if (v + Math.max(Math.abs(ex), Math.abs(ey)) >= best) continue; // can't be shorter, so skip the exact distance
    const c = v + Math.hypot(ex, ey);
    if (c < best) best = c;
  }
  return best;
}
SL.potential = potential;

/* ---------- World ---------- */
class World {
  /* specs: [{slot, w: Float32Array, role}] */
  constructor(pz, specs, seed, F, ban) {
    this.pz = pz; this.F = F || fields(pz);
    this.ban = ban || pz.banned || {};
    const w = this.w = pz.w, h = this.h = pz.h, n = w * h;
    this.rand = mulberry((seed | 0) || 7);
    this.tools = pz.tools;
    this.goal = pz.goal;
    this.mode = specs.length === 1 ? 'race' : pz.mode;
    this.base = Uint8Array.from(pz.tiles);
    this.built = new Int8Array(n).fill(-1);
    this.plate = new Uint8Array(n); this.door = new Uint8Array(n); this.zone = new Uint8Array(n);
    for (const p of pz.plates) this.plate[p.y * w + p.x] = p.ch;
    for (const d of pz.doors) this.door[d.y * w + d.x] = d.ch;
    for (const c of pz.zone) this.zone[c] = 1;
    this.open = [false, false, false, false];
    this.objs = [];
    for (const b of pz.boxes) this.objs.push({ k: 'box', cargo: !!b.cargo, heavy: !!b.heavy, pushT: [-9, -9, -9], pushD: [null, null, null], x: b.x + .5, y: b.y + .5, x0: b.x + .5, y0: b.y + .5, hs: 0.42, held: null, last: -1, vx: 0, vy: 0, thrower: -1, tx0: 0, ty0: 0, pot: 0 });
    for (const r of pz.ramps) this.objs.push({ k: 'ramp', dir: r.dir | 0, x: r.x + .5, y: r.y + .5, x0: r.x + .5, y0: r.y + .5, hs: 0.45, held: null, last: -1, vx: 0, vy: 0, thrower: -1, tx0: 0, ty0: 0 });
    this.coins = pz.coins.map((c, i) => ({ x: c.x + .5, y: c.y + .5, taken: -1, i }));
    this.drones = pz.drones.map(d => ({ x: d.x + .5, y: d.y + .5, ax: d.axis === 'v' ? 0 : 1, ay: d.axis === 'v' ? 1 : 0, dir: 1, sp: 2.2 * (d.sp || 1) * (pz.droneSpeed || 1), tm: d.tm || null, lk: d.lk | 0 }));
    // pits, trapdoors, timed doors, moving platforms
    this.pit = new Uint8Array(n); this.filled = new Uint8Array(n); this.trapAt = new Int16Array(n);
    for (const i of (pz.pits || [])) this.pit[i] = 1;
    this.bridge = new Uint8Array(n); for (const i of (pz.bridges || [])) this.bridge[i] = 1;
    this.traps = (pz.traps || []).map((q, k) => { this.trapAt[q.y * w + q.x] = k + 1; return { x: q.x, y: q.y, i: q.y * w + q.x, tm: q.tm || { on: 2, off: 2, start: 0 }, open: false }; });
    this.doorList = pz.doors.map(d => ({ x: d.x, y: d.y, ch: d.ch, i: d.y * w + d.x, tm: d.tm || null, tmode: d.tmode === 'timer' ? 'timer' : 'or', lock: !!d.lock }));
    this.dopen = new Uint8Array(n);
    this.plats = (pz.plats || []).filter(p => p.route && p.route.length).map(p => ({
      x: p.route[0].x + .5, y: p.route[0].y + .5, route: p.route.map(r => [r.x + .5, r.y + .5]), i: p.route.length > 1 ? 1 : 0, dir: 1,
      loop: !!p.loop, wait: Math.round((+p.wait || 0) / DT), waitT: 0, raised: !!p.raised, tm: p.tm || null, lk: p.lk | 0, sp: +p.speed || 1.6, hs: 0.5 }));
    // keys, levers, belts, teleporters, mud (special[i]: what a vision ray reports for that floor)
    this.keys = (pz.keys || []).map((k, i) => ({ x: k.x + .5, y: k.y + .5, ch: k.ch, by: -1, used: false, i }));
    this.levers = (pz.levers || []).map(l => ({ x: l.x + .5, y: l.y + .5, ch: l.ch, two: !!l.two, on: false, pull: [-99, -99, -99], flipT: -99 }));
    this.unlocked = [false, false, false, false]; this.lock = new Uint8Array(n); for (const d of this.doorList) if (d.lock) this.lock[d.i] = 1;
    this.belt = new Int8Array(n).fill(-1); for (const b of (pz.belts || [])) this.belt[b.y * w + b.x] = b.dir | 0;
    this.mud = new Uint8Array(n); for (const i of (pz.mud || [])) this.mud[i] = 1;
    this.tele = teleLinks(pz) || null; this.teles = pz.teles || [];
    // shooting: the gun everyone carries, what there is to shoot at, bullets in the air
    const gun = pz.gun || {}; this.gun = pz.tools.shoot ? { mag: Math.max(1, gun.mag | 0 || 6), spare: gun.spare == null ? 18 : gun.spare | 0, rel: Math.round((+gun.reload || 1.5) / DT) } : null; // spare -1: never runs out
    this.targets = (pz.targets || []).map((q, i) => ({ i, x: q.x + .5, y: q.y + .5, hp: q.hp || 1, hp0: q.hp || 1, ax: q.move && q.axis !== 'v' ? 1 : 0, ay: q.move && q.axis === 'v' ? 1 : 0, dir: 1, sp: q.move ? 1.5 * (q.sp || 1) : 0, by: -1, hitT: -99 }));
    this.shots = []; this.puffs = [];
    // points and buying: ammo and gun spots are pads on the floor; a paid door blocks its cell until someone pays
    this.shops = pz.goal === 'horde' ? (pz.shops || []).map(q => ({ x: q.x, y: q.y, i: q.y * w + q.x, kind: q.kind || 'ammo', cost: q.cost == null ? SL.SHOP[q.kind || 'ammo'] : q.cost, open: false, at: -99 })) : [];
    for (const q of this.shops) if (q.kind === 'door') this.base[q.i] = 3;
    this.pts = pz.goal === 'horde' ? +(pz.horde || {}).pts || 0 : 0; this.earned = 0; this.spent = 0;
    this.revive = pz.goal === 'horde' && this.mode !== 'race' && pz.revive === true; // knocked down first, out only if nobody helps in time
    // barricades: nobody gets through while a board is up, but bullets and eyes do
    this.barAt = new Uint8Array(n); this.bars = (pz.bars || []).map((q, k) => { this.barAt[q.y * w + q.x] = k + 1; return { x: q.x, y: q.y, i: q.y * w + q.x, max: q.n || 4, n: q.n || 4, hit: 0, at: -99 }; });
    // the horde: enemies come out of the gates in rounds and chase whoever is nearest
    const hd = Object.assign({}, SL.HORDE, pz.horde); this.foes = []; this.gates = (pz.gates || []).map(q => ({ x: q.x + .5, y: q.y + .5 }));
    this.horde = pz.goal === 'horde' ? { rounds: hd.rounds, first: hd.first, more: hd.more, hp: hd.hp, sp: 1.5 * hd.sp, round: 0, left: 0, wait: 30, next: 0, kills: 0, total: SL.hordeSize(hd), won: false, id: 0, all: !!hd.all && SL.effectiveMode(pz) !== 'race', hold: hd.win === 'hold', endless: hd.win === 'endless', kinds: !!hd.kinds, boss: hd.boss | 0, refill: hd.refill !== false } : null;
    this.special = new Float32Array(n);
    for (const b of (pz.belts || [])) this.special[b.y * w + b.x] = -0.5;
    for (const i of (pz.mud || [])) this.special[i] = -1;
    for (const t of this.teles) this.special[t.y * w + t.x] = 1;
    for (const b of this.bars) this.special[b.i] = 0.3;
    for (const l of (pz.levers || [])) this.special[l.y * w + l.x] = 0.6;
    this.hasSpecial = this.special.some(v => v !== 0); this.power = [false, false, false, false];
    this.maxHp = Math.max(1, Math.min(5, pz.health | 0 || 1)); this.pings = !!pz.pings && specs.length > 1;
    this.occ = new Int16Array(n); this.near = new Uint8Array(n); // near[i]: something small may be in this cell (bit per AI, 8 for the rest)
    this.ground = this.plats.length + this.traps.length + (pz.pits || []).length > 0; this.hgt = this.doorList.length || pz.tools.build ? Uint8Array.from(this.base) : this.base; // heights as the rays see them, with doors and built blocks
    this.t = 0; this.T = Math.max(30, Math.round(pz.time / DT));
    const adv = this.goal === 'tag' || this.goal === 'hide';
    this.prepT = adv ? Math.round((pz.prep || 0) / DT) : 0;
    this.done = false; this.results = null;
    this.seenTicks = 0; this.postPrep = 0;
    this.X = new Float32Array(IN); this.H = new Float32Array(HID);
    this.agents = specs.map((sp, i) => {
      // races: each AI has its own copy, so everyone starts from start point A for fair times
      const s = (this.mode === 'race' ? pz.spawns[0] : pz.spawns[sp.slot]) || pz.spawns[0] || { x: 1, y: 1 };
      const a = {
        id: i, slot: sp.slot, w: sp.w, role: adv ? (sp.role || pz.roles[sp.slot] || 'hider') : null,
        x: s.x + .5 + (this.rand() - .5) * 0.2, y: s.y + .5 + (this.rand() - .5) * 0.2,
        a: -Math.PI / 2 + (this.rand() - .5) * 0.8, r: 0.3, elev: 0, jumpT: 0, held: null,
        stam: 1, builds: pz.tools.build ? (pz.buildBlocks | 0) : 0, out: false, why: '', outT: -1, frozenT: 0, lastSeen: null, wp: pz.gun && SL.WEAPONS[pz.gun.kind] ? pz.gun.kind : null, hp: this.maxHp, inv: 0, keys: 0, tele: -1, pp: [false, false, false], pingT: -99, pingK: -1, mag: this.gun ? this.gun.mag : 0, spare: this.gun ? this.gun.spare : 0, relT: 0, coolT: 0, rep: 0, cap: this.gun ? this.gun.mag : 0, big: false, buy: 0, paid: false, down: 0, res: 0, crawl: 0, prl: false, spd: 0,
        o: new Float32Array(OUT), mem: new Float32Array(HID), pg: false, wS: sp.w && (sp.w.length === 2 * NW || sp.w.length === NWH) ? sp.w.subarray(0, NW) : null, wR: sp.w && (sp.w.length === 2 * NW || sp.w.length === NWH) ? runnerOf(sp.w) : null, pj: false, pth: false, pb: false, onPlate: 0,
        reached: -1, coins: 0, px: 0, py: 0,
        st: { path: 0, blocked: 0, blockH: 0, hold: 0, jumps: 0, builds: 0, throws: 0, push: 0, grabs: 0, sprint: 0,
          maxElev: 0, carry: 0, surf: 0, credit: 0, tags: 0, seen: 0, sees: 0, lb: 0, hg: 0, close: 0, near: 0, nearN: 0, itT: 0, tagged: 0, nearIt: 0, nIt: 0, nearH: 0, nH: 0,
          minPot: Infinity, startPot: 0, minCargo: Infinity, mx: 0, my: 0, p6x: 0, p6y: 0, ev: {}, legs: [-1, -1, -1, -1], legSprint: [0, 0, 0, 0], legBlock: [0, 0, 0, 0], legObj: [0, 0, 0, 0], idle: 0 }
      };
      a.px = a.x; a.py = a.y;
      return a;
    });
    if (this.F.goal) for (const a of this.agents) { a.st.startPot = a.st.minPot = this.pot(a); }
    if (this.F.cargo) { this.cargoStart = 0; for (const o of this.objs) if (o.cargo) { o.pot = potential(this.F.cargo, w, h, o.x, o.y, this.F.open); } this.cargoStart = this.cargoSum(); }
    if (this.goal === 'collect') for (const a of this.agents) a.st.startPot = a.st.minPot = this.coinPot(a);
    if (this.goal === 'shoot') for (const a of this.agents) a.st.startPot = a.st.minPot = this.aimPot(a);
    if (this.revive && (pz.horde || {}).hurt && this.agents.length > 1) { const a = this.agents[Math.floor(this.rand() * this.agents.length)]; this.drop(a, 'start'); a.st.falls = 0; } // one of them starts on the ground, a different one from game to game
  }

  pot(a) { const p = potential(this.F.goal, this.w, this.h, a.x, a.y, this.F.open); return p === Infinity ? (this.w * this.h > 320 ? 2 * (this.w + this.h) : 60) : p; }
  coinPot(a) {
    let best = Infinity;
    for (const c of this.coins) if (c.taken < 0) { const p = potential(this.F.coins[c.i], this.w, this.h, a.x, a.y, this.F.open); if (p < best) best = p; }
    return best === Infinity ? 0 : best;
  }
  /* how far the nearest standing target is, beyond comfortable range (4 cells) */
  aimPot(a) {
    let best = Infinity;
    for (const q of this.targets) if (q.hp > 0) { const p = this.F.targets ? potential(this.F.targets[q.i], this.w, this.h, a.x, a.y, this.F.open) : 0; if (p < best) best = p; }
    return best === Infinity ? 0 : Math.max(0, best - 4);
  }
  shotH(cx, cy) { return this.bars.length && cx >= 0 && cy >= 0 && cx < this.w && cy < this.h && this.barAt[cy * this.w + cx] ? 0 : this.tileH(cx, cy); }
  /* ----- points and buying: one purse for the whole team ----- */
  earn(n) { this.pts += n; this.earned += n; }
  wants(a, q) { return q.kind === 'door' ? !q.open : SL.isGun(q.kind) ? !a.big : q.kind === 'armor' ? !a.tough : a.mag < a.cap || (a.spare >= 0 && a.spare < this.gun.spare); }
  /* the spot an AI could buy from right now: in reach, useful to it, and there are enough points */
  counter(a) {
    if (!this.shops.length || this.ban.shopper || a.down || a.held) return null; let b = null, bd = 1.35;
    for (const q of this.shops) if (this.pts >= q.cost && !(this.ban.saver && SL.isGun(q.kind)) && this.wants(a, q)) { const d = Math.hypot(q.x + .5 - a.x, q.y + .5 - a.y); if (d < bd) { bd = d; b = q; } } return b;
  }
  stepShops() {
    for (const a of this.agents) {
      const g = a.o[4] > .5; if (!g) a.paid = false; if (a.out || a.down || !g || a.paid || a.coolT > 0 || this.patient(a) || (this.bars.length && this.fixable(a))) { a.buy = 0; continue; }
      const q = this.counter(a); if (!q) { a.buy = 0; continue; } if (++a.buy < 8) continue; // half a second; then let go before buying again
      a.buy = 0; a.paid = true; this.pts -= q.cost; this.spent += q.cost; q.at = this.t; a.st.buys = (a.st.buys || 0) + 1; a.st['buy_' + q.kind] = (a.st['buy_' + q.kind] || 0) + 1; a.st.ev.shopper = 1; if (SL.isGun(q.kind)) a.st.ev.saver = 1;
      if (q.kind === 'ammo') { a.mag = a.cap; if (a.spare >= 0) a.spare = Math.max(a.spare, this.gun.spare); a.relT = 0; }
      else if (SL.WEAPONS[q.kind]) { a.big = true; a.wp = q.kind; a.cap = Math.max(1, Math.round(this.gun.mag * SL.WEAPONS[q.kind].cap)); a.mag = a.cap; if (a.spare >= 0) a.spare = Math.max(a.spare, this.gun.spare); a.relT = 0; }
      else if (q.kind === 'gun') { a.big = true; a.wp = null; a.cap = this.gun.mag * 2; a.mag = a.cap; if (a.spare >= 0) a.spare = Math.max(a.spare, this.gun.spare); a.relT = 0; }
      else if (q.kind === 'armor') { a.tough = true; a.hp = this.maxHp + 2; }
      else { const Q = [q]; q.open = true; while (Q.length) { const c = Q.pop(); this.base[c.i] = this.hgt[c.i] = 0; for (const o of this.shops) if (o.kind === 'door' && !o.open && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1) { o.open = true; Q.push(o); } } } // doors side by side open together
    }
  }
  /* where to point an AI's senses: the nearest useful spot it can afford, else the cheapest useful one */
  nearShop(a) { let b = null, bv = 1e9; for (const q of this.shops) if (this.wants(a, q)) { const v = this.pts >= q.cost ? Math.hypot(q.x + .5 - a.x, q.y + .5 - a.y) : 1000 + q.cost; if (v < bv) { bv = v; b = q; } } return b; }
  /* ----- down and reviving ----- */
  /* out of health: with reviving on you go down instead. You can still crawl, and nothing can hurt you */
  drop(a, why) {
    if (!this.revive) return this.knockOut(a, why);
    a.hp = 0; a.down = SL.DOWN_T; a.res = 0; a.crawl = 0; a.relT = 0; a.rep = 0; a.st.falls = (a.st.falls || 0) + 1; a.downBy = why; if (a.held) { a.held.held = null; a.held = null; }
  }
  /* the nearest teammate who's down and within reach */
  patient(a) {
    if (!this.revive || this.ban.medic || a.down) return null; let b = null, bd = 1.3;
    for (const q of this.agents) if (q !== a && q.down && !q.out && Math.abs(q.elev - a.elev) <= 1) { const d = Math.hypot(q.x - a.x, q.y - a.y); if (d < bd) { bd = d; b = q; } } return b;
  }
  stepDown() {
    for (const a of this.agents) a.helped = false;
    for (const a of this.agents) {
      if (a.out || a.down || a.held || !(a.o[4] > .5) || a.coolT > 0) continue; const b = this.patient(a); if (!b) continue;
      b.helped = true; if (++b.res >= 45) { // 3 seconds by hand gets them up with one hit of health
        b.down = 0; b.res = 0; b.hp = 1; b.inv = 45; b.upT = this.t; a.st.revs = (a.st.revs || 0) + 1; this.earn(100); a.st.ev.medic = 1; if (b.crawl >= 2) b.st.ev.crawler = 1;
      }
    }
    for (const a of this.agents) if (!a.out) { if (!a.down) a.st.stand = (a.st.stand || 0) + 1; else if (!a.helped) { a.res = Math.max(0, a.res - 1); if (--a.down <= 0) { a.down = 0; this.knockOut(a, 'bled'); } } } // the clock stops while someone's helping
    if (this.agents.every(a => a.out || a.down)) for (const a of this.agents) if (!a.out) { a.down = 0; this.knockOut(a, 'bled'); } // nobody left standing
  }
  /* ----- barricades ----- */
  /* the nearest barricade within arm's reach that's missing boards */
  fixable(a) {
    if (a.elev > 1) return null; let b = null, bd = 1.45;
    for (const q of this.bars) if (q.n < q.max) { const d = Math.hypot(q.x + .5 - a.x, q.y + .5 - a.y); if (d < bd) { bd = d; b = q; } } return b;
  }
  stepBars() {
    // at most two enemies fit at a barricade. One needs 3 seconds a board, two need 1.5
    for (const b of this.bars) { const c = Math.min(2, b.claws || 0); b.claws = 0; if (!c || b.n <= 0) continue; b.wear = (b.wear || 0) + c; if (b.wear >= 45) { b.wear = 0; b.n--; b.hit = this.t; } }
    for (const a of this.agents) {
      if (a.out || a.down || a.held || !(a.o[4] > .5) || a.coolT > 0 || this.ban.handyman || this.patient(a)) { a.rep = 0; continue; }
      const q = this.fixable(a); if (!q || q.mt === this.t) { a.rep = 0; continue; } // one pair of hands per barricade: a second helper adds nothing
      q.mt = this.t; if (++a.rep < SL.MEND) continue; // slower than two enemies tear (22 ticks a board), quicker than one (45); firing starts it over
      const cx = q.x + .5, cy = q.y + .5; if (q.n === 0 && (this.agents.some(b => !b.out && distRect(b.x, b.y, cx, cy, .5, .5) < b.r) || this.foes.some(e => distRect(e.x, e.y, cx, cy, .5, .5) < .2))) continue; // someone's in the way
      a.rep = 0; q.n++; q.at = this.t; this.earn(10); a.st.boards = (a.st.boards || 0) + 1; if (a.st.boards >= 5) a.st.ev.handyman = 1;
    }
  }
  nearBar(a) { let b = null, bd = 1e9; for (const q of this.bars) { const d = Math.hypot(q.x + .5 - a.x, q.y + .5 - a.y) + (q.n < q.max ? 0 : 100); if (d < bd) { bd = d; b = q; } } return b; }
  /* ----- shooting ----- */
  reload(a) { const G0 = this.gun; if (a.relT > 0 || a.mag >= a.cap || a.spare === 0) return; a.relT = G0.rel; a.st.reloads = (a.st.reloads || 0) + 1; }
  shoot(a) {
    const wp = a.wp && SL.WEAPONS[a.wp]; if (a.relT > 0 || a.coolT > 0 || a.held || (this.ban.runGun && a.spd > 1) || (this.ban.kiter && a.o[0] < -.2)) return;
    if (a.mag <= 0) { this.reload(a); return; }
    a.mag--; a.coolT = wp ? wp.cool : a.big ? 3 : 5; a.st.shots = (a.st.shots || 0) + 1;
    // steady when standing still, wilder the faster you move
    const wide = 0.03 + 0.035 * Math.min(5, a.spd), g = a.a + (this.rand() + this.rand() - 1) * wide, dx = Math.cos(g), dy = Math.sin(g);
    if (wp) for (let k = 0; k < wp.pel; k++) { const h = g + (wp.pel > 1 ? (k / (wp.pel - 1) - .5) * 2 * wp.wide : 0) + (this.rand() + this.rand() - 1) * wp.wide * .5, cx = Math.cos(h), cy = Math.sin(h); this.shots.push({ x: a.x + cx * .3, y: a.y + cy * .3, x0: a.x, y0: a.y, px: a.x, py: a.y, dx: cx, dy: cy, d: 0, elev: a.elev, by: a.id, dmg: wp.dmg, far: wp.far, thru: wp.thru, run: a.spd > 2.5, back: a.o[0] < -.2 && a.spd > .5 }); }
    else this.shots.push({ x: a.x + dx * .3, y: a.y + dy * .3, x0: a.x, y0: a.y, px: a.x, py: a.y, dx, dy, d: 0, elev: a.elev, by: a.id, dmg: a.big ? 2 : 1, run: a.spd > 2.5, back: a.o[0] < -.2 && a.spd > .5 });
    if (a.mag === 0) this.reload(a);
  }
  stepShots() {
    for (const a of this.agents) { if (a.coolT > 0) a.coolT--; if (a.relT > 0 && !a.out && --a.relT === 0) { const n = a.spare < 0 ? a.cap - a.mag : Math.min(a.spare, a.cap - a.mag); a.mag += n; if (a.spare > 0) a.spare -= n; } }
    const far = this.ban.deadEye ? 5 : 8;
    for (const b of this.shots) {
      b.px = b.x; b.py = b.y;
      for (let k = 0; k < 8 && !b.end; k++) { // 12 cells a second, checked every tenth of a cell
        b.x += b.dx * .1; b.y += b.dy * .1; b.d += .1;
        const cx = Math.floor(b.x), cy = Math.floor(b.y);
        if (b.d > (b.far ? Math.min(b.far, this.ban.deadEye ? 5 : 99) : far) || this.shotH(cx, cy) > b.elev) { b.end = true; break; }
        if (b.elev === 0) for (const o of this.objs) if (!o.gone && Math.abs(b.x - o.x) <= o.hs && Math.abs(b.y - o.y) <= o.hs) { b.end = true; break; }
        if (b.end) break;
        for (const e of this.foes) if (e.hp > 0 && (b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.kind === 'boss' ? .5 : .16) && !(b.thru && b.last === e.id)) { this.hitFoe(e, b); b.hit = true; if (b.thru && b.thru-- > 0) { b.last = e.id; continue; } b.end = true; break; }
        if (b.end) break;
        for (const q of this.targets) if (q.hp > 0 && (b.x - q.x) ** 2 + (b.y - q.y) ** 2 < .16) {
          const a = this.agents[b.by]; q.hp--; q.hitT = this.t; b.end = b.hit = true; a.st.hitsT = (a.st.hitsT || 0) + 1;
          if (Math.hypot(b.x - b.x0, b.y - b.y0) >= 5) a.st.ev.deadEye = 1; if (b.run && (a.st.runHits = (a.st.runHits || 0) + 1) >= 3) a.st.ev.runGun = 1;
          if (q.hp <= 0) { q.by = a.id; a.st.downed = (a.st.downed || 0) + 1; }
          break;
        }
      }
      if (b.end) this.puffs.push({ x: b.x, y: b.y, t: this.t, hit: !!b.hit });
    }
    if (this.foes.length && this.foes.some(e => e.hp <= 0)) this.foes = this.foes.filter(e => e.hp > 0);
    if (this.shots.length) this.shots = this.shots.filter(b => !b.end); if (this.puffs.length) this.puffs = this.puffs.filter(p => this.t - p.t < 4);
  }
  stepTargets() {
    for (const q of this.targets) {
      q.px = q.x; q.py = q.y; if (!q.sp || q.hp <= 0) continue;
      const nx = q.x + q.ax * q.dir * q.sp * DT, ny = q.y + q.ay * q.dir * q.sp * DT, lx = Math.floor(nx + q.ax * q.dir * .4), ly = Math.floor(ny + q.ay * q.dir * .4);
      if (this.tileH(lx, ly) >= 1 || this.objs.some(o => !o.gone && distRect(nx, ny, o.x, o.y, o.hs, o.hs) < .4)) q.dir *= -1; else { q.x = nx; q.y = ny; }
    }
  }
  /* what the gun is pointing at: a target (closer is stronger), a teammate (negative), or nothing */
  crosshair(a) {
    const ca = Math.cos(a.a), sa = Math.sin(a.a);
    for (let d = .4; d <= 8; d += .2) {
      const x = a.x + ca * d, y = a.y + sa * d; if (this.shotH(Math.floor(x), Math.floor(y)) > a.elev) return 0;
      if (a.elev === 0) for (const o of this.objs) if (!o.gone && o !== a.held && Math.abs(x - o.x) <= o.hs && Math.abs(y - o.y) <= o.hs) return 0;
      for (const q of this.targets) if (q.hp > 0 && (x - q.x) ** 2 + (y - q.y) ** 2 < .16) return 1 - d / 16;
      for (const e of this.foes) if ((x - e.x) ** 2 + (y - e.y) ** 2 < .16) return 1 - d / 16;
      for (const b of this.agents) if (b !== a && !b.out && (x - b.x) ** 2 + (y - b.y) ** 2 < .09) return -.5;
    }
    return 0;
  }
  /* ----- the horde ----- */
  /* walking distance to the nearest living AI from every cell. Enemies clamber over low walls, boxes and walls (slowly); big walls, shut doors and holes stop them */
  foeField() {
    const w = this.w, h = this.h, n = w * h, base = this.base, door = this.door, bars = this.bars;
    if (!this.foeD) { this.foeD = new Float32Array(n); this.foeC = new Float32Array(n); this.foeC0 = new Float32Array(n); this.foeQ = new Int32Array(n * 24); this.foeAt = ''; }
    const D = this.foeD, C = this.foeC;
    for (let i = 0; i < n; i++) {
      let t = base[i]; if (door[i] && !this.dopen[i]) t = 3; if (t < 1 && this.built[i] >= 0) t = 1;
      C[i] = t >= 3 || ((this.pit[i] || (this.trapAt[i] && this.traps[this.trapAt[i] - 1].open)) && !this.filled[i]) ? Infinity : t === 2 ? 4 : t === 1 ? 2 : this.mud[i] ? 2 : 1;
    }
    for (const o of this.objs) if (!o.gone) { const i = Math.floor(o.y) * w + Math.floor(o.x); if (C[i] < 2) C[i] = 2; }
    for (const b of bars) C[b.i] = 1 + 3 * b.n; // breaking in takes time
    // most of the time nobody has changed squares and nothing has moved: the last answer still holds
    let at = ''; for (const a of this.agents) at += a.out || a.down ? '.,' : (Math.floor(a.y) * w + Math.floor(a.x)) + ',';
    const C0 = this.foeC0; let same = at === this.foeAt; for (let i = 0; same && i < n; i++) if (C[i] !== C0[i]) same = false;
    if (same) return; this.foeAt = at; C0.set(C);
    D.fill(Infinity); let Q = this.foeQ, k = 0, m = 0;
    for (const a of this.agents) if (!a.out && !a.down) { const i = Math.floor(a.y) * w + Math.floor(a.x); D[i] = 0; Q[m++] = i; }
    while (k < m) {
      if (m + 4 > Q.length) { const q2 = new Int32Array(Q.length * 2); q2.set(Q); Q = this.foeQ = q2; }
      const u = Q[k++], x = u % w; let v;
      if (x + 1 < w && D[u] + C[v = u + 1] < D[v] - 1e-6) { D[v] = D[u] + C[v]; Q[m++] = v; }
      if (x > 0 && D[u] + C[v = u - 1] < D[v] - 1e-6) { D[v] = D[u] + C[v]; Q[m++] = v; }
      if (u + w < n && D[u] + C[v = u + w] < D[v] - 1e-6) { D[v] = D[u] + C[v]; Q[m++] = v; }
      if (u - w >= 0 && D[u] + C[v = u - w] < D[v] - 1e-6) { D[v] = D[u] + C[v]; Q[m++] = v; }
    }
  }
  foeH(x, y) { const t = this.tileH(Math.floor(x), Math.floor(y)); if (t) return t; for (const o of this.objs) if (!o.gone && Math.abs(x - o.x) <= o.hs && Math.abs(y - o.y) <= o.hs) return 1; return 0; }
  hitFoe(e, b) {
    const a = this.agents[b.by], H = this.horde; const dmg = Math.min(e.hp, b.dmg || 1); e.hp -= dmg; this.earn(10 * dmg); e.hitT = this.t; if (e.kind === 'boss' && !e.mad && e.hp < e.hp0 * .4) { e.mad = true; e.sp *= 1.6; } if (e.kind !== 'big' && e.kind !== 'boss') e.stun = Math.max(e.stun, 3); a.st.hitsT = (a.st.hitsT || 0) + 1;
    if (Math.hypot(b.x - b.x0, b.y - b.y0) >= 5) a.st.ev.deadEye = 1; if (b.run && (a.st.runHits = (a.st.runHits || 0) + 1) >= 3) a.st.ev.runGun = 1;
    if (e.hp <= 0) { this.earn(e.kind === 'boss' ? 400 : 50); H.kills++; a.st.downed = (a.st.downed || 0) + 1; if (b.back && (a.st.backKills = (a.st.backKills || 0) + 1) >= 5) a.st.ev.kiter = 1; }
  }
  stepHorde() {
    const H = this.horde; if (H.won) return;
    if (H.hold) { // holding out: a new wave every so often, whether or not the last one is dealt with
      if (H.round < H.rounds && this.t >= 30 + H.round * (this.T - 30) / H.rounds) {
        H.round++; H.cleared = H.round - 1; H.left += H.first + (H.round - 1) * H.more; H.next = 0;
        if (H.round > 1 && H.refill) for (const a of this.agents) if (!a.out && this.gun && a.spare >= 0) a.spare = Math.max(a.spare, this.gun.spare);
      }
      if (this.t >= this.T - 1 && (H.all ? this.agents.every(a => !a.out && !a.down) : this.agents.some(a => !a.out && !a.down))) { H.won = true; H.cleared = H.rounds; }
    } else if (H.left === 0 && !this.foes.length) {
      if (H.round > 0 && !H.resting) { // round cleared: everyone standing heals one hit and gets their spare bullets back
        H.resting = true; H.cleared = H.round; if (H.endless) { if (H.round >= H.rounds && H.madeT == null) H.madeT = this.t; } else if (H.round >= H.rounds) { if (!H.all) H.won = true; return; }
        H.wait = 45; for (const a of this.agents) if (!a.out && !a.down) { a.hp = Math.min(this.maxHp + (a.tough ? 2 : 0), a.hp + 1); if (this.gun && a.spare >= 0 && H.refill) a.spare = Math.max(a.spare, this.gun.spare); }
      }
      if (!H.endless && H.round >= H.rounds && H.round > 0) { if (this.agents.every(a => !a.out && !a.down)) H.won = true; return; } // everyone has to make it: the last one still needs helping up
      if (H.wait-- > 0) return;
      H.round++; H.resting = false; H.left = H.first + (H.round - 1) * H.more; H.next = 0;
    }
    if (H.left > 0 && H.next-- <= 0 && this.foes.length < 14 && this.gates.length) {
      const g = this.gates[Math.floor(this.rand() * this.gates.length)], q = this.rand() * 6.283; H.next = 9; H.left--;
      this.foes.push({ id: H.id++, x: g.x + Math.cos(q) * .2, y: g.y + Math.sin(q) * .2, px: g.x, py: g.y, vx: 0, vy: 0, hp: H.hp, hp0: H.hp, sp: H.sp * (1 + .08 * (H.round - 1)) * (.9 + .2 * this.rand()), stun: 6, hitT: -99, born: this.t });
      const e = this.foes[this.foes.length - 1]; if (H.endless) e.hp = e.hp0 = H.hp + Math.floor((H.round - 1) / 5); // every fifth round they get tougher
      if (H.boss && H.round % H.boss === 0 && H.bossAt !== H.round) { H.bossAt = H.round; e.kind = 'boss'; e.sp *= .7; e.hp = e.hp0 = H.hp * (8 + 6 * Math.round(H.round / H.boss)) * (this.agents.length > 1 ? 2 : 1); } // one giant leads the round
      else if (H.kinds) { const u = this.rand(), k = Math.min(10, H.round); if (H.round > 1 && u < .2 + .02 * k) { e.kind = 'fast'; e.sp *= 1.6; } else if (H.round > 2 && u > .9 - .015 * k) { e.kind = 'big'; e.sp *= .65; e.hp = e.hp0 = e.hp * 3; } }
    }
    if (this.t % 5 === 0 || !this.foeD) this.foeField();
    const w = this.w, h = this.h, free = (x, y) => x > .2 && y > .2 && x < w - .2 && y < h - .2 && this.tileH(Math.floor(x), Math.floor(y)) < 3 && !this.overHole(x, y);
    for (const e of this.foes) {
      e.px = e.x; e.py = e.y; e.vx = e.vy = 0; if (e.stun > 0) { e.stun--; continue; }
      let tx = 0, ty = 0, L = 0, near = null, nd = 1.3; const lv = this.foeH(e.x, e.y); e.elev = lv;
      for (const a of this.agents) if (!a.out && !a.down) { const d = Math.hypot(a.x - e.x, a.y - e.y); if (d < nd) { nd = d; near = a; } }
      if (near) { tx = near.x - e.x; ty = near.y - e.y; } else { const g = this.gradient(this.foeD, e.x, e.y); if (g) { tx = g[0]; ty = g[1]; } }
      L = Math.hypot(tx, ty); if (L > .05) {
        const v = e.sp * (lv >= 2 ? .35 : lv === 1 ? .55 : this.mud[Math.floor(e.y) * w + Math.floor(e.x)] ? .5 : 1) * DT, k = Math.min(1, v / L), nx = e.x + tx * k, ny = e.y + ty * k;
        if (free(nx, ny)) { e.x = nx; e.y = ny; } else if (free(nx, e.y)) e.x = nx; else if (free(e.x, ny)) e.y = ny;
        if (this.bars.length) { // in front of a boarded-up barricade: tear at it (see stepBars)
          const hx = tx / L, hy = ty / L, i = Math.floor(e.y + hy * .6) * w + Math.floor(e.x + hx * .6), b = i >= 0 && this.barAt[i] ? this.bars[this.barAt[i] - 1] : null;
          if (b && b.n > 0) b.claws = (b.claws || 0) + 1;
        }
      }
      for (const q of this.foes) if (q !== e) { const dx = e.x - q.x, dy = e.y - q.y, d = Math.hypot(dx, dy); if (d < .5 && d > 1e-4) { const p = (.5 - d) / 2 / d, nx = e.x + dx * p, ny = e.y + dy * p; if (free(nx, ny)) { e.x = nx; e.y = ny; } } }
      e.vx = (e.x - e.px) / DT; e.vy = (e.y - e.py) / DT;
      for (const a of this.agents) if (!a.out && !a.down && a.inv <= 0 && Math.abs(a.elev - lv) <= 1 && (a.x - e.x) ** 2 + (a.y - e.y) ** 2 < (e.kind === 'boss' ? .8 : .42)) {
        a.st.hits = (a.st.hits || 0) + 1; a.hp -= e.kind === 'big' || e.kind === 'boss' ? 2 : 1; e.stun = 12; // it stops a moment after a hit
        if (a.hp > 0) a.inv = 22; else this.drop(a, 'mauled'); break;
      }
    }
  }
  nearFoe(a) { let b = null, bd = 1e9; for (const e of this.foes) { const d = Math.hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; b = e; } } return b; }
  nearTarget(a) { let b = null, bd = 1e9; for (const q of this.targets) if (q.hp > 0) { const d = Math.hypot(q.x - a.x, q.y - a.y); if (d < bd) { bd = d; b = q; } } return b; }
  cargoSum() {
    const need = this.need(), pots = [];
    for (const o of this.objs) if (o.cargo) pots.push(o.pot === Infinity ? 40 : o.pot);
    pots.sort((a, b) => a - b);
    let s = 0; for (let i = 0; i < Math.min(need, pots.length); i++) s += pots[i];
    return s;
  }
  need() { const c = this.objs.filter(o => o.cargo).length; return Math.max(1, Math.min(c, this.pz.deliverNeed || c)); }

  tileH(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return 9;
    const i = cy * this.w + cx;
    let h = this.base[i];
    if (this.door[i] && !this.dopen[i]) h = 3;
    if (this.bars.length && this.barAt[i] && this.bars[this.barAt[i] - 1].n > 0) h = 3; // a boarded-up barricade
    if (this.built[i] >= 0 && h < 1) h = 1;
    return h;
  }
  surface(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    let h = this.tileH(cx, cy), src = 'tile', obj = null;
    if (h === 1 && this.built[cy * this.w + cx] >= 0 && this.base[cy * this.w + cx] === 0) src = 'built';
    for (const p of this.plats) if (p.raised && h < 1 && Math.abs(x - p.x) <= .48 && Math.abs(y - p.y) <= .48) { h = 1; src = 'plat'; obj = p; }
    for (const o of this.objs) {
      if (this.boxLike(o) && this.ban.boxStep) continue;
      if (Math.abs(x - o.x) <= o.hs && Math.abs(y - o.y) <= o.hs) {
        let oh = 1;
        if (o.k === 'ramp' && !this.ban.rampRider) { const d = DIRS[o.dir]; oh = ((x - o.x) * d[0] + (y - o.y) * d[1]) >= -0.05 ? 1 : 0; }
        if (oh > h) { h = oh; src = this.boxLike(o) ? 'box' : o.k; obj = o; }
      }
    }
    return { h, src, obj };
  }
  // a box, or a ramp while Ramp Rider is banned (then ramps act exactly like boxes)
  boxLike(o) { return o.k === 'box' || (o.k === 'ramp' && this.ban.rampRider); }
  /* an open hole: a pit (not filled by a box) or an open trapdoor */
  hole(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return false;
    const i = cy * this.w + cx;
    if (this.filled[i]) return false;
    return !!this.pit[i] || (this.trapAt[i] > 0 && this.traps[this.trapAt[i] - 1].open);
  }
  /* a floor-level platform under this point */
  floorPlat(x, y) { for (const p of this.plats) if (!p.raised && Math.abs(x - p.x) <= .5 && Math.abs(y - p.y) <= .5) return p; return null; }
  overHole(x, y) { return this.hole(Math.floor(x), Math.floor(y)) && !this.floorPlat(x, y); }
  /* an AI only falls when it's mostly over the hole (a little edge forgiveness for jumps) */
  falls(x, y) { const m = 0.15; return this.overHole(x - m, y - m) && this.overHole(x + m, y - m) && this.overHole(x - m, y + m) && this.overHole(x + m, y + m); }
  rampOK(a, o) {
    if (this.ban.rampRider) return false;
    const d = DIRS[o.dir], rx = a.x - o.x, ry = a.y - o.y;
    const rel = rx * d[0] + ry * d[1], perp = Math.abs(-rx * d[1] + ry * d[0]);
    return rel < 0 && perp < o.hs + 0.05;
  }
  clear(a) { return a.elev + (a.jumpT > 0 ? 1 : 0); }

  collide(a, nx, ny) {
    const r = a.r, cl = this.clear(a);
    const x0 = Math.floor(nx - r), x1 = Math.floor(nx + r), y0 = Math.floor(ny - r), y1 = Math.floor(ny + r);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      let h = this.tileH(cx, cy);
      if (h === 2 && this.ban.wallHop) h = 3;
      if (this.ban.stairBuilder && cx >= 0 && cy >= 0 && cx < this.w && cy < this.h && this.built[cy * this.w + cx] >= 0 && this.base[cy * this.w + cx] === 0) h = 3;
      if (h >= 3) h = 99; // big walls: nothing gets onto them, not even by jumping from a wall top
      if (h > cl) {
        const dn = distRect(nx, ny, cx + .5, cy + .5, .5, .5);
        if (dn < r && dn < distRect(a.x, a.y, cx + .5, cy + .5, .5, .5) - 1e-9) return { k: 'tile', h };
      }
    }
    if (cl < 1) for (const p of this.plats) {
      if (!p.raised) continue;
      const dn = distRect(nx, ny, p.x, p.y, .48, .48);
      if (dn < r && dn < distRect(a.x, a.y, p.x, p.y, .48, .48) - 1e-9) return { k: 'plat', p };
    }
    for (const o of this.objs) {
      if (cl >= 1 && !(this.ban.boxStep && this.boxLike(o))) continue;
      if (o.k === 'ramp' && this.rampOK(a, o)) continue;
      if (Math.abs(nx - o.x) - o.hs >= r || Math.abs(ny - o.y) - o.hs >= r) continue;
      const dn = distRect(nx, ny, o.x, o.y, o.hs, o.hs);
      if (dn < r && dn < distRect(a.x, a.y, o.x, o.y, o.hs, o.hs) - 1e-9) return { k: 'obj', o };
    }
    for (const b of this.agents) {
      if (b === a || b.out) continue;
      if (Math.abs(this.clear(b) - cl) >= 1) continue;
      if (Math.abs(nx - b.x) >= r + b.r || Math.abs(ny - b.y) >= r + b.r) continue;
      const dn = Math.hypot(nx - b.x, ny - b.y);
      if (dn < r + b.r && dn < Math.hypot(a.x - b.x, a.y - b.y) - 1e-9) return { k: 'agent', b };
    }
    return null;
  }

  axis(a, dx, dy) {
    if (!dx && !dy) return;
    const nx = a.x + dx, ny = a.y + dy;
    let hit = this.collide(a, nx, ny);
    // walking into the box you carry pushes it ahead; if it's stuck, you stop (you can't step onto your own box)
    if (hit && hit.k === 'obj' && hit.o === a.held) { if (this.moveObj(hit.o, dx, dy, a)) hit = this.collide(a, nx, ny); }
    if (hit && hit.k === 'obj' && this.tools.grab && !hit.o.held) {
      if (this.moveObj(hit.o, dx, dy, a)) { hit.o.last = a.id; a.st.push++; this.objTouch(a); hit = this.collide(a, nx, ny); }
    }
    if (!hit) { a.x = nx; a.y = ny; return; }
    a.st.blocked++;
    if (hit.k === 'tile' && hit.h > a.st.blockH) a.st.blockH = Math.min(hit.h, 3);
  }
  moveAgent(a, dx, dy) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.1));
    for (let i = 0; i < n; i++) { this.axis(a, dx / n, 0); this.axis(a, 0, dy / n); }
  }

  /* a heavy box only budges while two AIs push it the same way */
  heave(o, dx, dy, mover) {
    if (this.ban.heaveHo) return false;
    const L = Math.hypot(dx, dy) || 1, d = [dx / L, dy / L], id = mover.id;
    o.pushT[id] = this.t; o.pushD[id] = d;
    for (const b of this.agents) {
      if (b === mover || b.out || this.t - o.pushT[b.id] > 2) continue;
      const e = o.pushD[b.id]; if (e && e[0] * d[0] + e[1] * d[1] > 0.7) { o.heaved = (o.heaved || 0) + 1; if (o.heaved > 8) { mover.st.ev.heaveHo = 1; b.st.ev.heaveHo = 1; } return true; }
    }
    mover.st.heavyTry = (mover.st.heavyTry || 0) + 1;
    return false;
  }
  moveObj(o, dx, dy, mover) {
    if (o.heavy && mover && !this.heave(o, dx, dy, mover)) return false;
    const nx = o.x + dx, ny = o.y + dy, hs = o.hs;
    const x0 = Math.floor(nx - hs), x1 = Math.floor(nx + hs), y0 = Math.floor(ny - hs), y1 = Math.floor(ny + hs);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (this.tileH(cx, cy) >= 1 && Math.abs(nx - cx - .5) < hs + .5 - 1e-6 && Math.abs(ny - cy - .5) < hs + .5 - 1e-6) return false;
    }
    if ((o.k !== 'box' || o.cargo) && this.overHole(nx, ny) && !this.overHole(o.x, o.y)) return false;
    for (const p of this.plats) if (p.raised && Math.abs(nx - p.x) < hs + .48 && Math.abs(ny - p.y) < hs + .48 && !(Math.abs(o.x - p.x) < hs + .48 && Math.abs(o.y - p.y) < hs + .48)) return false;
    for (const q of this.objs) {
      if (q === o) continue;
      const lim = hs + q.hs - 1e-6;
      if (Math.abs(nx - q.x) < lim && Math.abs(ny - q.y) < lim) {
        if (Math.max(Math.abs(nx - q.x), Math.abs(ny - q.y)) < Math.max(Math.abs(o.x - q.x), Math.abs(o.y - q.y))) return false;
      }
    }
    for (const b of this.agents) {
      if (b.out || (this.clear(b) >= 1 && !(this.ban.boxStep && this.boxLike(o)))) continue;
      if (o.held === b) continue;
      const dn = distRect(b.x, b.y, nx, ny, hs, hs);
      if (dn < b.r && dn < distRect(b.x, b.y, o.x, o.y, hs, hs) - 1e-9) return false;
    }
    for (const d of this.drones) if (distRect(d.x, d.y, nx, ny, hs, hs) < 0.35) return false;
    const riders = [];
    if (!this.ban.boxSurfer)
    for (const b of this.agents) {
      if (b.out || b.jumpT > 0 || b.elev < 1 || b === mover) continue;
      if (Math.abs(b.x - o.x) <= hs && Math.abs(b.y - o.y) <= hs && this.tileH(Math.floor(b.x), Math.floor(b.y)) < 1) riders.push(b);
    }
    o.x = nx; o.y = ny;
    if (mover) { o.lastT = this.t; }
    for (const b of riders) {
      if (!this.collide(b, b.x + dx, b.y + dy)) { b.x += dx; b.y += dy; b.st.surf++; if (b.st.surf > 10) b.st.ev.boxSurfer = 1; }
    }
    return true;
  }

  toggleGrab(a) {
    if (a.held) { a.held.held = null; a.held = null; return; }
    if (a.elev !== 0 || a.jumpT > 0) return;
    const fx = Math.cos(a.a), fy = Math.sin(a.a);
    let best = null, bd = 9;
    for (const o of this.objs) {
      if (o.held || o.gone || o.heavy) continue;
      const d = distRect(a.x, a.y, o.x, o.y, o.hs, o.hs);
      if (d > a.r + 0.3) continue;
      const vx = o.x - a.x, vy = o.y - a.y, L = Math.hypot(vx, vy) || 1;
      if ((vx * fx + vy * fy) / L < 0.45) continue;
      if (d < bd) { bd = d; best = o; }
    }
    if (best && this.ban.boxCarrier) return;
    if (best) { best.held = a; a.held = best; best.last = a.id; best.vx = best.vy = 0; a.st.grabs++; this.objTouch(a); }
  }
  /* levers: the grab button next to one flips it. A two-person lever needs two AIs to pull within a second of each other */
  pullLever(a) {
    if (this.ban.leverPull || a.elev !== 0 || a.jumpT > 0 || a.held) return false;
    let l = null, bd = 0.95; for (const q of this.levers) { const d = Math.hypot(q.x - a.x, q.y - a.y); if (d < bd) { bd = d; l = q; } }
    if (!l) return false;
    if (l.two) {
      if (this.ban.twoPull) return true;
      l.pull[a.id] = this.t;
      const mate = this.agents.find(b => b !== a && !b.out && this.t - l.pull[b.id] <= 15 && Math.hypot(l.x - b.x, l.y - b.y) < 0.95);
      if (!mate) return true;
      l.pull = [-99, -99, -99]; a.st.ev.twoPull = 1; mate.st.ev.twoPull = 1;
    }
    l.on = !l.on; l.flipT = this.t; a.st.levers = (a.st.levers || 0) + 1; a.st.ev.leverPull = 1; this.objTouch(a);
    return true;
  }
  dropKeys(a) { for (const k of this.keys) if (k.by === a.id && !k.used) { k.by = -1; k.x = a.x; k.y = a.y; k.wait = 0; } a.keys = 0; }
  knockOut(a, why) { a.out = true; a.why = why; a.outT = this.t; a.hp = 0; if (a.held) { a.held.held = null; a.held = null; } if (a.keys) this.dropKeys(a); }
  /* keys, locked doors, teleporters, belts */
  stepExtras() {
    const w = this.w;
    if (this.keys.length) for (const a of this.agents) {
      if (a.out) continue;
      for (const k of this.keys) if (k.by < 0 && !k.used && a.elev <= 1 && (a.x - k.x) ** 2 + (a.y - k.y) ** 2 < 0.3) { k.by = a.id; a.keys |= 1 << k.ch; a.st.gotKeys = (a.st.gotKeys || 0) + 1; this.objTouch(a); }
      if (a.keys && !this.ban.locksmith) for (const d of this.doorList) if (d.lock && !this.unlocked[d.ch] && (a.keys >> d.ch & 1) && distRect(a.x, a.y, d.x + .5, d.y + .5, .5, .5) < a.r + 0.15) {
        this.unlocked[d.ch] = true; const k = this.keys.find(k => k.by === a.id && k.ch === d.ch && !k.used); if (k) k.used = true;
        if (!this.keys.some(k => k.by === a.id && k.ch === d.ch && !k.used)) a.keys &= ~(1 << d.ch);
        a.st.ev.locksmith = 1; this.objTouch(a);
      }
    }
    if (this.tele) for (const a of this.agents) {
      if (a.out || a.elev > 0 || a.jumpT > 0) continue;
      const i = Math.floor(a.y) * w + Math.floor(a.x), to = this.tele[i];
      if (a.tele >= 0 && a.tele !== i) a.tele = -1; // stepped off the pad: it can be used again
      if (to < 0 || a.tele === i || Math.hypot(a.x - (i % w) - .5, a.y - Math.floor(i / w) - .5) > 0.4) continue;
      const tx = to % w + .5, ty = Math.floor(to / w) + .5;
      if (!this.freeSpot(a, tx, ty)) continue; // someone or something is on the other pad
      if (a.held) { a.held.held = null; a.held = null; }
      a.x = a.px = tx; a.y = a.py = ty; a.tele = to; a.st.teles = (a.st.teles || 0) + 1; a.st.ev.blink = 1; a.portT = this.t;
    }
    if (this.pz.belts && this.pz.belts.length && !this.ban.beltRider) {
      const v = 1.5 * DT;
      for (const a of this.agents) {
        if (a.out || a.elev > 0 || a.jumpT > 0) continue;
        const b = this.belt[Math.floor(a.y) * w + Math.floor(a.x)]; if (b < 0) continue;
        const d = DIRS[b], nx = a.x + d[0] * v, ny = a.y + d[1] * v; if (!this.collide(a, nx, ny)) { a.x = nx; a.y = ny; a.st.belt = (a.st.belt || 0) + 1; if (a.st.belt >= 20) a.st.ev.beltRider = 1; }
      }
      for (const o of this.objs) { if (o.gone || o.held) continue; const b = this.belt[Math.floor(o.y) * w + Math.floor(o.x)]; if (b >= 0) this.moveObj(o, DIRS[b][0] * v, DIRS[b][1] * v, null); }
    }
  }
  carry(a) {
    const o = a.held;
    const tx = a.x + Math.cos(a.a) * (a.r + o.hs + 0.08), ty = a.y + Math.sin(a.a) * (a.r + o.hs + 0.08);
    let dx = tx - o.x, dy = ty - o.y; const d = Math.hypot(dx, dy), mx = 0.45;
    if (d > mx) { dx *= mx / d; dy *= mx / d; }
    const ox = o.x, oy = o.y;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.1));
    for (let i = 0; i < n; i++) { this.moveObj(o, dx / n, 0, a); this.moveObj(o, 0, dy / n, a); }
    a.st.carry += Math.hypot(o.x - ox, o.y - oy); a.st.hold++; if (Math.hypot(o.x - ox, o.y - oy) > 0.01) this.objTouch(a);
    if (a.st.carry > 4) a.st.ev.boxCarrier = 1;
    if (Math.hypot(tx - o.x, ty - o.y) > 0.9) { o.held = null; a.held = null; }
  }
  throwObj(a) {
    const o = a.held; o.held = null; a.held = null;
    const tv = this.ban.longThrow ? 3.5 : 7;
    o.vx = Math.cos(a.a) * tv; o.vy = Math.sin(a.a) * tv; o.thrower = a.id; o.tx0 = o.x; o.ty0 = o.y; o.last = a.id; o.lastT = this.t;
    a.st.throws++; this.objTouch(a);
  }
  build(a) {
    if (a.builds <= 0) return;
    if (this.ban.fortBuilder && a.role && a.role !== 'seeker') return;
    const cx = Math.floor(a.x + Math.cos(a.a) * 0.95), cy = Math.floor(a.y + Math.sin(a.a) * 0.95);
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return;
    const i = cy * this.w + cx;
    if (this.base[i] !== 0 || this.door[i] || this.plate[i] || this.built[i] >= 0 || this.pit[i] || this.trapAt[i] || (this.special[i] && !this.mud[i])) return;
    for (const c of this.coins) if (c.taken < 0 && Math.floor(c.x) === cx && Math.floor(c.y) === cy) return;
    for (const o of this.objs) if (Math.abs(o.x - cx - .5) < o.hs + .5 && Math.abs(o.y - cy - .5) < o.hs + .5) return;
    for (const b of this.agents) if (!b.out && distRect(b.x, b.y, cx + .5, cy + .5, .5, .5) < b.r + 0.02) return;
    for (const d of this.drones) if (distRect(d.x, d.y, cx + .5, cy + .5, .5, .5) < 0.4) return;
    this.built[i] = a.id; a.builds--; a.st.builds++; this.objTouch(a);
  }
  // which quarter of the run the agent is in, for per-leg bookkeeping
  legOf(a) { let i = 0; while (i < 3 && a.st.legs[i] >= 0) i++; return i; }
  objTouch(a) { a.st.legObj[this.legOf(a)]++; }
  updElev(a) {
    const di = Math.floor(a.y) * this.w + Math.floor(a.x);
    if (this.door[di] && !this.dopen[di]) { a.elev = 0; return; } // still in a doorframe that shut
    const s = this.surface(a.x, a.y), prev = a.elev;
    a.elev = a.deck ? 2 : Math.min(s.h, 2);
    if (a.elev > prev) {
      if (s.src === 'ramp') a.st.ev.rampRider = 1;
      if (s.src === 'box' && a.elev === 1) a.st.ev.boxStep = 1;
      if (s.src === 'built' && this.built[Math.floor(a.y) * this.w + Math.floor(a.x)] === a.id) a.st.ev.stairBuilder = 1;
    }
    if (a.elev >= 2) a.st.ev.wallHop = 1;
    if (a.elev > a.st.maxElev) a.st.maxElev = a.elev;
  }

  /* ----- sensors ----- */
  buildOcc() {
    const occ = this.occ; occ.fill(0);
    for (let k = 0; k < this.objs.length; k++) {
      const o = this.objs[k];
      const x0 = Math.floor(o.x - o.hs), x1 = Math.floor(o.x + o.hs), y0 = Math.floor(o.y - o.hs), y1 = Math.floor(o.y + o.hs);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < this.w && y < this.h) occ[y * this.w + x] = k + 1;
    }
  }
  /* which cells could hold an AI, drone, coin, key or raised platform: rays only check those cells closely */
  buildNear() {
    const N = this.near, w = this.w, h = this.h; N.fill(0);
    const mark = (x, y, r, bit) => { const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.floor(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.floor(y + r)); for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) N[cy * w + cx] |= bit; };
    if (this.agents.length > 1) for (const b of this.agents) if (!b.out) mark(b.x, b.y, 0.41, 1 << b.id);
    for (const d of this.drones) mark(d.x, d.y, 0.51, 8);
    for (const c of this.coins) if (c.taken < 0) mark(c.x, c.y, 0.41, 8);
    for (const k of this.keys) if (k.by < 0 && !k.used) mark(k.x, k.y, 0.41, 8);
    for (const q of this.targets) if (q.hp > 0) mark(q.x, q.y, 0.41, 8);
    for (const e of this.foes) mark(e.x, e.y, 0.41, 8);
    for (const p of this.plats) if (p.raised) mark(p.x, p.y, 0.49, 8);
  }
  targetOf(a) {
    // primary vector (dx,dy,dist) + secondary vector, world frame
    const g = this.goal, w = this.w, h = this.h;
    let p = null, s = null;
    const nearestAgent = (filt) => { let b = null, bd = 1e9; for (const q of this.agents) if (q !== a && !q.out && filt(q)) { const d = Math.hypot(q.x - a.x, q.y - a.y); if (d < bd) { bd = d; b = q; } } return b; };
    if (g === 'reach') p = this.nearestZone(a.x, a.y);
    else if (g === 'deliver') {
      let best = null, bd = 1e9;
      for (const o of this.objs) if (o.cargo && !this.zone[Math.floor(o.y) * w + Math.floor(o.x)]) { const d = Math.hypot(o.x - a.x, o.y - a.y); if (d < bd) { bd = d; best = o; } }
      if (best) { p = [best.x - a.x, best.y - a.y, bd]; const gg = this.nearestZone(best.x, best.y); if (gg) s = [gg[0], gg[1]]; }
    } else if (g === 'collect') {
      let bc = null, bp = Infinity;
      for (const c of this.coins) if (c.taken < 0) { const q = Math.hypot(c.x - a.x, c.y - a.y); if (q < bp) { bp = q; bc = c; } }
      if (bc) p = [bc.x - a.x, bc.y - a.y, bp];
      const o = nearestAgent(() => true); if (o) s = [o.x - a.x, o.y - a.y];
    } else if (g === 'horde') {
      const e = this.nearFoe(a); if (e) p = [e.x - a.x, e.y - a.y, Math.hypot(e.x - a.x, e.y - a.y)];
      const o = nearestAgent(() => true); if (o) s = [o.x - a.x, o.y - a.y];
    } else if (g === 'shoot') {
      const q = this.nearTarget(a); if (q) p = [q.x - a.x, q.y - a.y, Math.hypot(q.x - a.x, q.y - a.y)];
      const o = nearestAgent(() => true); if (o) s = [o.x - a.x, o.y - a.y];
    } else if (g === 'survive') {
      let bd = 1e9, d0 = null;
      for (const d of this.drones) { const q = Math.hypot(d.x - a.x, d.y - a.y); if (q < bd) { bd = q; d0 = d; } }
      if (d0) p = [d0.x - a.x, d0.y - a.y, bd];
      const o = nearestAgent(() => true); if (o) s = [o.x - a.x, o.y - a.y];
    } else if (g === 'hide') {
      // hide & seek: nobody has a compass through walls. You know where an opponent is while you can see them, then where you last saw them
      const foe = nearestAgent(q => q.role !== a.role && this.canSee(a, q));
      if (foe) { a.lastSeen = [foe.x, foe.y]; p = [foe.x - a.x, foe.y - a.y, Math.hypot(foe.x - a.x, foe.y - a.y)]; }
      else if (a.lastSeen) {
        const d = Math.hypot(a.lastSeen[0] - a.x, a.lastSeen[1] - a.y);
        if (d < 0.7) a.lastSeen = null; else p = [a.lastSeen[0] - a.x, a.lastSeen[1] - a.y, d];
      }
    } else {
      const foe = nearestAgent(q => q.role !== a.role);
      if (foe) p = [foe.x - a.x, foe.y - a.y, Math.hypot(foe.x - a.x, foe.y - a.y)];
      let best = null, bd = 1e9;
      for (const o of this.objs) { const d = Math.hypot(o.x - a.x, o.y - a.y); if (d < bd) { bd = d; best = o; } }
      if (best) s = [best.x - a.x, best.y - a.y];
    }
    return [p, s];
  }
  nearestZone(x, y) {
    let bd = Infinity, bx = 0, by = 0;
    for (const c of this.pz.zone) { const cx = c % this.w + .5, cy = Math.floor(c / this.w) + .5; if (Math.abs(cx - x) >= bd || Math.abs(cy - y) >= bd) continue; const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; bx = cx; by = cy; } }
    return bd === Infinity ? null : [bx - x, by - y, bd];
  }
  gradient(field, x, y) {
    if (!field) return null;
    const w = this.w, h = this.h, cx = Math.floor(x), cy = Math.floor(y);
    const here = cx >= 0 && cy >= 0 && cx < w && cy < h ? field[cy * w + cx] : Infinity;
    if (here === 0) return [cx + .5 - x, cy + .5 - y, 0];
    let bv = here, bx = -1, by = -1;
    for (const [dx, dy] of N8) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (dx && dy) { if (field[cy * w + nx] === Infinity || field[ny * w + cx] === Infinity) continue; }
      const v = field[ny * w + nx];
      if (v < bv) { bv = v; bx = nx; by = ny; }
    }
    if (bx < 0) return here === Infinity ? null : [0, 0, here];
    return [bx + .5 - x, by + .5 - y, here];
  }
  canSee(s, h) {
    const dx = h.x - s.x, dy = h.y - s.y, d = Math.hypot(dx, dy);
    if (this.ban.lineBreaker && d < 3) return true;
    if (d > 9) return false;
    if (Math.abs(wrapA(Math.atan2(dy, dx) - s.a)) > 1.3) return false;
    const lim = Math.min(this.ban.highGround ? 0 : s.elev, h.elev) + 1;
    const n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++) {
      const t = i / n, px = s.x + dx * t, py = s.y + dy * t;
      if (t * d < 0.3 || (1 - t) * d < 0.3) continue;
      if (this.surface(px, py).h >= lim) return false;
    }
    return true;
  }
  sense(a) {
    const X = this.X, ca = Math.cos(a.a), sa = Math.sin(a.a), w = this.w, h = this.h, ax = a.x, ay = a.y, elev = a.elev, H = this.hgt, occ = this.occ, near = this.near, me = 255 ^ (1 << a.id);
    const extra = this.ground || this.hasSpecial, canClimb = hh => (hh === elev + 1 && hh <= 2 && this.tools.jump) ? 1 : 0;
    if (this.tools.build) for (let i = 0; i < H.length; i++) H[i] = this.built[i] >= 0 && this.base[i] < 1 ? 1 : this.base[i];
    for (let k = 0; k < this.doorList.length; k++) { const i = this.doorList[k].i; H[i] = !this.dopen[i] ? 3 : this.built[i] >= 0 && this.base[i] < 1 ? 1 : this.base[i]; }
    let p = 0;
    for (let r = 0; r < RAYS.length; r++) {
      const ang = a.a + RAYS[r], dx = Math.cos(ang), dy = Math.sin(ang);
      let prox = 0, climb = 0, mov = 0, ag = 0, kind = 0, gnd = 0, spc = 0;
      let pcx = Math.floor(ax), pcy = Math.floor(ay), empty = false;
      for (let q = 0; q < NSTEP; q++) {
        const d = STEPS[q], px = ax + dx * d, py = ay + dy * d, cx = Math.floor(px), cy = Math.floor(py);
        if (cx !== pcx || cy !== pcy) {
          empty = false;
          if (cx !== pcx && cy !== pcy) { // stepped diagonally: a pinch between two blocks blocks the ray too
            const h1 = this.tileH(cx, pcy), h2 = this.tileH(pcx, cy);
            if (h1 > elev && h2 > elev) { prox = PROX[q]; climb = canClimb(Math.min(h1, h2)); break; }
          }
          pcx = cx; pcy = cy;
        } else if (empty) continue; // still in a cell already known to be clear
        if (cx < 0 || cy < 0 || cx >= w || cy >= h) { prox = PROX[q]; climb = canClimb(9); break; }
        const i = cy * w + cx, hh = H[i];
        if (hh > elev) { prox = PROX[q]; climb = canClimb(hh); break; }
        if (!extra && !(near[i] & me) && (elev !== 0 || occ[i] === 0)) { empty = true; continue; }
        // ground: the first hole (negative) or floor platform (positive) along the ray
        if (gnd === 0 && this.ground) { if (this.overHole(px, py)) gnd = -(1 - d / RAY_MAX); else if (this.floorPlat(px, py)) gnd = 1 - d / RAY_MAX; }
        if (this.hasSpecial && spc === 0 && this.special[i] !== 0) spc = this.special[i] * (1 - 0.25 * d / RAY_MAX); // each kind keeps its own range of values, so they can't be mixed up
        let hit = false;
        if (a.elev === 0) for (const pl of this.plats) if (pl.raised && Math.abs(px - pl.x) <= .48 && Math.abs(py - pl.y) <= .48) { prox = 1 - d / RAY_MAX; mov = -0.5; climb = this.tools.jump ? 1 : 0; hit = true; break; }
        if (a.elev === 0 && this.occ[i]) {
          const o = this.objs[this.occ[i] - 1];
          if (Math.abs(px - o.x) <= o.hs && Math.abs(py - o.y) <= o.hs) { prox = 1 - d / RAY_MAX; mov = o.heavy ? -1 : o.k === 'ramp' ? 0.5 : (o.cargo ? 1 : 0.8); climb = this.tools.jump ? 1 : 0; hit = true; }
        }
        if (!hit) for (const b of this.agents) {
          if (b === a || b.out) continue;
          if ((px - b.x) ** 2 + (py - b.y) ** 2 < 0.16) { prox = 1 - d / RAY_MAX; ag = (b.role && b.role !== a.role) ? -1 : 1; hit = true; break; }
        }
        if (!hit) for (const dr of this.drones) if ((px - dr.x) ** 2 + (py - dr.y) ** 2 < 0.25) { prox = 1 - d / RAY_MAX; kind = -1; hit = true; break; }
        if (!hit) for (const c of this.coins) if (c.taken < 0 && (px - c.x) ** 2 + (py - c.y) ** 2 < 0.16) { prox = 1 - d / RAY_MAX; kind = 1; hit = true; break; }
        if (!hit && this.keys.length) for (const k of this.keys) if (k.by < 0 && !k.used && (px - k.x) ** 2 + (py - k.y) ** 2 < 0.16) { prox = 1 - d / RAY_MAX; kind = 0.5; hit = true; break; }
        if (!hit && this.foes.length) for (const e of this.foes) if ((px - e.x) ** 2 + (py - e.y) ** 2 < 0.16) { prox = 1 - d / RAY_MAX; ag = -1; hit = true; break; }
        if (!hit && this.targets.length) for (const q of this.targets) if (q.hp > 0 && (px - q.x) ** 2 + (py - q.y) ** 2 < 0.16) { prox = 1 - d / RAY_MAX; kind = -0.5; hit = true; break; }
        if (hit) break;
      }
      X[IN0 + r] = spc;
      X[p++] = prox; X[p++] = climb; X[p++] = mov; X[p++] = ag; X[p++] = kind; X[p++] = gnd;
    }
    const [pv, sv] = this.targetOf(a);
    if (pv) {
      const L = Math.hypot(pv[0], pv[1]) || 1;
      X[p++] = (pv[0] * ca + pv[1] * sa) / L; X[p++] = (-pv[0] * sa + pv[1] * ca) / L; X[p++] = Math.min(1, pv[2] / 20);
    } else { X[p++] = 0; X[p++] = 0; X[p++] = 1; }
    if (sv) {
      const L = Math.hypot(sv[0], sv[1]) || 1;
      X[p++] = (sv[0] * ca + sv[1] * sa) / L; X[p++] = (-sv[0] * sa + sv[1] * ca) / L;
    } else { X[p++] = 0; X[p++] = 0; }
    const prep = this.t < this.prepT;
    X[p++] = a.elev / 2; X[p++] = a.jumpT > 0 ? 1 : 0; X[p++] = a.held ? (a.held.k === 'ramp' ? .5 : 1) : 0;
    X[p++] = a.stam; X[p++] = this.pz.buildBlocks ? a.builds / this.pz.buildBlocks : 0; X[p++] = this.t / this.T;
    X[p++] = a.role === 'seeker' ? 1 : a.role === 'hider' ? -1 : 0; X[p++] = prep || a.frozenT > 0 ? 1 : 0;
    X[p++] = a.seenNow ? 1 : 0; X[p++] = a.onPlate ? 1 : 0; X[p++] = a.o[8]; X[p++] = a.o[9]; X[p++] = a.ride ? 1 : 0;
    p = IN0 + RAYS.length;
    X[p++] = this.maxHp > 1 ? a.hp / this.maxHp : 1; X[p++] = a.inv > 0 ? 1 : 0;
    X[p++] = a.keys >> 1 & 1; X[p++] = a.keys >> 2 & 1; X[p++] = a.keys >> 3 & 1;
    const ci = Math.floor(a.y) * w + Math.floor(a.x), bl = a.elev === 0 ? this.belt[ci] : -1;
    if (bl >= 0) { const d = DIRS[bl]; X[p++] = d[0] * ca + d[1] * sa; X[p++] = -d[0] * sa + d[1] * ca; } else { X[p++] = 0; X[p++] = 0; }
    X[p++] = this.mud[ci] && a.elev === 0 ? 1 : 0;
    for (let k = 0; k < NPING; k++) { // the freshest ping of each kind from someone on this AI's side
      let bx = 0, by = 0, bs = 0;
      if (this.pings) for (const b of this.agents) {
        if (b === a || b.pingK !== k || this.t - b.pingT > 15 || (a.role && b.role !== a.role)) continue;
        const dx = b.pingX - a.x, dy = b.pingY - a.y, L = Math.hypot(dx, dy) || 1, st = (1 - (this.t - b.pingT) / 20) * Math.max(0.2, 1 - L / 20);
        if (st > bs) { bs = st; bx = (dx * ca + dy * sa) / L; by = (-dx * sa + dy * ca) / L; }
      }
      X[p++] = bx; X[p++] = by; X[p++] = bs;
    }
    if (this.gun) {
      const G0 = this.gun, q = this.nearTarget(a); X[p++] = this.crosshair(a); X[p++] = a.mag / a.cap; X[p++] = a.spare < 0 ? 1 : G0.spare ? Math.min(1, a.spare / G0.spare) : 0; X[p++] = a.relT / G0.rel;
      const e = this.horde ? this.nearFoe(a) : null, vx = e ? e.vx / 3 : q && q.sp ? q.ax * q.dir * q.sp / 3 : 0, vy = e ? e.vy / 3 : q && q.sp ? q.ay * q.dir * q.sp / 3 : 0; X[p++] = vx * ca + vy * sa; X[p++] = -vx * sa + vy * ca;
    }
    if (this.shops.length) { // points, then the spot worth knowing about: where, how close to affording it, what it sells, whether I can buy right now; and whether I have the stronger gun
      p = IN2 + DOWNIN; const q = this.nearShop(a); X[p++] = Math.min(1.5, this.pts / 1000);
      if (q) { const dx = q.x + .5 - ax, dy = q.y + .5 - ay, d = Math.hypot(dx, dy) || 1, k = Math.max(.2, 1 - d / 12) / d; X[p++] = (dx * ca + dy * sa) * k; X[p++] = (-dx * sa + dy * ca) * k; X[p++] = q.cost ? Math.min(1, this.pts / q.cost) : 1; X[p++] = q.kind === 'ammo' ? 1 : 0; X[p++] = SL.isGun(q.kind) ? 1 : 0; X[p++] = q.kind === 'door' ? 1 : 0; } else for (let k = 0; k < 6; k++) X[p++] = 0;
      X[p++] = this.counter(a) ? 1 : 0; X[p++] = a.big ? 1 : 0;
    }
    if (this.revive) { // am I down, how long is left, the nearest teammate who's down (or, when I'm down, who's still standing), their time left, in reach
      p = IN2; let b = null, bd = 1e9; for (const q of this.agents) if (q !== a && !q.out && !!q.down !== !!a.down) { const d = Math.hypot(q.x - ax, q.y - ay); if (d < bd) { bd = d; b = q; } }
      X[p++] = a.down ? 1 : 0; X[p++] = a.down / SL.DOWN_T; const k = b ? Math.max(.2, 1 - bd / 12) / (bd || 1) : 0; X[p++] = b ? ((b.x - ax) * ca + (b.y - ay) * sa) * k : 0; X[p++] = b ? (-(b.x - ax) * sa + (b.y - ay) * ca) * k : 0;
      X[p++] = a.down ? (a.res > 0 ? 1 : 0) : b ? b.down / SL.DOWN_T : 0; X[p++] = this.patient(a) ? 1 : 0;
    }
    if (this.horde) { // how close the nearest enemy is, where the second nearest is, how many there are, and whether it's quiet between rounds
      p = IN1 + GUNIN; let b1 = null, b2 = null, d1 = 1e9, d2 = 1e9; for (const e of this.foes) { const d = Math.hypot(e.x - ax, e.y - ay); if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = e; } else if (d < d2) { d2 = d; b2 = e; } }
      X[p++] = b1 ? Math.max(0, 1 - d1 / 5) : 0; X[p++] = b2 ? ((b2.x - ax) * ca + (b2.y - ay) * sa) / (d2 || 1) : 0; X[p++] = b2 ? (-(b2.x - ax) * sa + (b2.y - ay) * ca) / (d2 || 1) : 0; X[p++] = b2 ? Math.max(0, 1 - d2 / 5) : 0;
      X[p++] = Math.min(1, this.foes.length / 10); X[p++] = this.horde.left === 0 && !this.foes.length ? 1 : 0;
      const q = this.bars.length ? this.nearBar(a) : null; // the nearest barricade missing boards (else the nearest): where, how many are gone, and whether it's in reach
      if (q) { const dx = q.x + .5 - ax, dy = q.y + .5 - ay, d = Math.hypot(dx, dy) || 1, k = Math.max(.2, 1 - d / 12) / d; X[p++] = (dx * ca + dy * sa) * k; X[p++] = (-dx * sa + dy * ca) * k; X[p++] = 1 - q.n / q.max; X[p++] = this.fixable(a) ? 1 : 0; } else { X[p++] = 0; X[p++] = 0; X[p++] = 0; X[p++] = 0; }
    }
  }

  /* ----- one tick ----- */
  step() {
    if (this.done) return;
    const think = (this.t & 1) === 0, prep = this.t < this.prepT, tools = this.tools;
    for (const a of this.agents) { a.px = a.x; a.py = a.y; }
    for (const o of this.objs) { o.px = o.x; o.py = o.y; }
    for (const d of this.drones) { d.px = d.x; d.py = d.y; }
    for (const p of this.plats) { p.px = p.x; p.py = p.y; }
    if (think) {
      this.buildOcc(); this.buildNear();
      for (const a of this.agents) {
        if (a.out) continue;
        this.sense(a);
        if (this.rec && this.rec.slot === a.slot) (this.rec.Hp = this.rec.Hp || []).push(Float32Array.from(a.mem));
        forward(a.wS ? (a.role === 'seeker' ? a.wS : a.wR) : a.w, this.X, a.o, this.H, a.mem); a.mem.set(this.H);
        if (a.human) a.human(a, a.o, this); // someone is playing this one
        if (this.rec && this.rec.slot === a.slot) { this.rec.X.push(Float32Array.from(this.X)); this.rec.O.push(Float32Array.from(a.o)); this.rec.T.push(this.t); }
        const o = a.o, frozen = (prep && a.role === 'seeker') || a.frozenT > 0 || a.down > 0;
        const g = o[4] > 0.5, j = o[5] > 0.5, th = o[6] > 0.5, b = o[7] > 0.5;
        if (!frozen) {
          if (g && !a.pg && !(this.bars.length && !a.held && this.fixable(a)) && !(!a.held && this.patient(a)) && !(this.shops.length && this.counter(a)) && !(this.levers.length && this.pullLever(a)) && tools.grab) this.toggleGrab(a);
          if (this.pings) for (let k = 0; k < NPING; k++) {
            const on = o[OUT0 + k] > 0.5;
            if (on && !a.pp[k] && this.t - a.pingT >= 15) { a.pingT = this.t; a.pingK = k; a.pingX = a.x; a.pingY = a.y; a.st.pings = a.st.pings || [0, 0, 0]; a.st.pings[k]++; }
            a.pp[k] = on;
          }
          if (j && !a.pj && tools.jump && a.jumpT === 0 && !a.held) { a.jumpT = 6; a.st.jumps++; }
          if (th && !a.pth && tools.throw && a.held) this.throwObj(a);
          if (b && !a.pb && tools.build) this.build(a);
          if (this.gun) { const rl = o[OUT1 + 1] > 0.5; if (rl && !a.prl) this.reload(a); a.prl = rl; if (o[OUT1] > 0.5) this.shoot(a); }
        }
        a.pg = g; a.pj = j; a.pth = th; a.pb = b;
      }
    }
    for (const a of this.agents) {
      if (a.out) continue;
      if ((prep && a.role === 'seeker') || a.frozenT > 0) continue;
      const o = a.o;
      let fwd = o[0]; if (fwd < 0) fwd *= 0.5;
      a.a = wrapA(a.a + o[1] * 4 * DT);
      const inMud = a.elev === 0 && a.jumpT === 0 && this.mud[Math.floor(a.y) * this.w + Math.floor(a.x)] === 1;
      const sprint = tools.sprint && o[3] > 0.3 && a.stam > 0.05 && !inMud && !a.down;
      let li = 0; while (li < 3 && a.st.legs[li] >= 0) li++;
      const bl0 = a.st.blocked;
      if (sprint) { a.st.legSprint[li]++; a.stam = Math.max(0, a.stam - 0.4 * DT); a.st.sprint++; } else a.stam = Math.min(1, a.stam + 0.25 * DT);
      const sp = 3 * (sprint ? 1.7 : 1) * (a.held ? 0.8 : 1) * (this.goal === 'tag' && a.role === 'seeker' ? 1.1 : 1) * (inMud ? 0.45 : 1) * (a.down ? (this.ban.crawler ? 0 : 0.2) : 1); // in tag, 'it' is 10% faster
      const ca = Math.cos(a.a), sa = Math.sin(a.a), stf = o[2] * 0.6;
      const ox = a.x, oy = a.y;
      let mx = (ca * fwd - sa * stf) * sp * DT, my = (sa * fwd + ca * stf) * sp * DT;
      if (this.ban.strafeRunner) { const L = Math.hypot(mx, my), lim = sp * DT; if (L > lim) { mx *= lim / L; my *= lim / L; } }
      this.moveAgent(a, mx, my); if (a.down && this.overHole(a.x, a.y)) { a.x = ox; a.y = oy; }
      const mv = Math.hypot(a.x - ox, a.y - oy);
      a.st.path += mv; a.spd = mv / DT; if (a.down) a.crawl += mv;
      if (a.st.blocked > bl0) a.st.legBlock[li]++;
      if (mv < 0.02) a.st.idle++;
      if (mv > sp * DT * 1.06) a.st.strafe = (a.st.strafe || 0) + 1;
      if ((this.t & 3) === 0) { a.st.pts = a.st.pts || []; a.st.pts.push(cent(a.x), cent(a.y)); }
      // bridges: you're on the deck if you came onto it from wall height, or jumped onto it from a low wall or box; otherwise you're underneath
      { const bi = Math.floor(a.y) * this.w + Math.floor(a.x), onB = !!this.bridge[bi];
        if (onB && !a.wasB) a.deck = a.elev >= 2 || (a.jumpT > 0 && a.elev >= 1);
        if (!onB) a.deck = false; a.wasB = onB; }
      if (a.jumpT > 0) { a.jumpT--; if (a.jumpT === 0) this.updElev(a); } else this.updElev(a);
      if (a.held) this.carry(a);
    }
    // thrown / sliding objects
    for (const o of this.objs) {
      if (!o.vx && !o.vy) continue;
      const dx = o.vx * DT, dy = o.vy * DT, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.1));
      for (let i = 0; i < n; i++) {
        if (o.vx && !this.moveObj(o, dx / n, 0, null)) o.vx = 0;
        if (o.vy && !this.moveObj(o, 0, dy / n, null)) o.vy = 0;
        if (o.thrower >= 0) o.lastT = this.t;
      }
      o.vx *= 0.84; o.vy *= 0.84;
      if (Math.hypot(o.vx, o.vy) < 0.3) {
        o.vx = o.vy = 0;
        if (o.thrower >= 0 && Math.hypot(o.x - o.tx0, o.y - o.ty0) > 3) this.agents[o.thrower].st.ev.longThrow = 1;
        o.thrower = -1;
      }
    }
    if (this.keys.length || this.tele || (this.pz.belts || []).length) this.stepExtras();
    if (this.gun) this.stepShots(); if (this.targets.length) this.stepTargets(); if (this.horde) this.stepHorde(); if (this.revive) this.stepDown(); if (this.shops.length) this.stepShops(); if (this.bars.length) this.stepBars();
    this.stepPlats();
    this.stepHoles();
    // drones (a timed drone hovers in place during its off phase, still dangerous)
    for (const d of this.drones) {
      if (!SL.timerOn(d.tm, this.t) || (d.lk && !this.power[d.lk])) continue;
      const nx = d.x + d.ax * d.dir * d.sp * DT, ny = d.y + d.ay * d.dir * d.sp * DT;
      const lx = nx + d.ax * d.dir * 0.35, ly = ny + d.ay * d.dir * 0.35;
      let blocked = this.tileH(Math.floor(lx), Math.floor(ly)) >= 1;
      if (!blocked) for (const o of this.objs) {
        if (o.gone || distRect(nx, ny, o.x, o.y, o.hs, o.hs) >= 0.35) continue;
        // Drone Shield: a box held by an AI deflects it. Drone Block: a box an AI just put there (not held) deflects it
        if (o.held ? this.ban.droneShield : this.ban.droneBlock) continue;
        blocked = true;
        if (o.held) { if (!o.held.out) o.held.st.ev.droneShield = 1; }
        else if (o.last >= 0 && o.lastT != null && this.t - o.lastT <= 60 && !this.agents[o.last].out) this.agents[o.last].st.ev.droneBlock = 1;
        break;
      }
      if (blocked) d.dir *= -1; else { d.x = nx; d.y = ny; }
    }
    // plates and doors
    const w = this.w, pressed = [false, false, false, false], by = [null, null, null, null];
    for (const a of this.agents) {
      a.onPlate = 0;
      if (a.out || a.elev > 0 || a.jumpT > 0) continue;
      const ch = this.plate[Math.floor(a.y) * w + Math.floor(a.x)];
      if (ch && !this.ban.doorOpener && !this.ban.doorHolder) { pressed[ch] = true; a.onPlate = ch; by[ch] = by[ch] || { a }; }
    }
    for (const o of this.objs) {
      if (o.gone) continue;
      const ch = this.plate[Math.floor(o.y) * w + Math.floor(o.x)];
      if (ch && !this.ban.plateJammer) { pressed[ch] = true; if (!by[ch]) by[ch] = { o }; }
    }
    for (const l of this.levers) if (l.on) pressed[l.ch] = true;
    this.power = pressed;
    if (this.doorList.length) this.stepDoors(pressed, by); else for (let ch = 1; ch <= 3; ch++) this.stepChannel(ch, pressed);
    for (const a of this.agents) {
      if (!a.onPlate || a.out || !this.open[a.onPlate]) continue;
      for (const b of this.agents) { const bi = Math.floor(b.y) * w + Math.floor(b.x); if (b !== a && !b.out && this.door[bi] === a.onPlate && this.dopen[bi]) a.st.ev.doorHolder = 1; }
    }
    // interactions
    const goal = this.goal;
    for (const a of this.agents) a.inZone = false;
    for (const a of this.agents) {
      if (a.out) continue;
      const ci = Math.floor(a.y) * w + Math.floor(a.x);
      if (this.zone[ci] && a.reached < 0) a.reached = this.t;
      a.inZone = !!this.zone[ci];
      if (goal === 'collect') for (const c of this.coins) if (c.taken < 0 && (this.bridge[Math.floor(c.y) * this.w + Math.floor(c.x)] ? a.deck : a.elev <= Math.max(1, this.tileH(Math.floor(c.x), Math.floor(c.y)))) && (a.x - c.x) ** 2 + (a.y - c.y) ** 2 < 0.3) { c.taken = a.id; a.coins++; }
      if (a.elev + (a.jumpT > 0 ? 1 : 0) <= 1) for (const d of this.drones) if ((a.x - d.x) ** 2 + (a.y - d.y) ** 2 < 0.38) {
        if (a.inv > 0) break;
        a.st.hits = (a.st.hits || 0) + 1; a.hp--;
        if (a.hp > 0) { a.inv = 22; break; } // hurt: about 1.5 seconds before anything can hurt it again
        this.drop(a, 'zapped'); break;
      }
    }
    // "everyone must reach it": all of them have to be in the zone at the same moment
    if (goal === 'reach' && this.mode === 'shared' && this.pz.teamNeed === 'all' && this.allIn == null && this.agents.every(a => !a.out && a.inZone)) this.allIn = this.t;
    if ((goal === 'tag' || goal === 'hide') && !prep) {
      const seekers = this.agents.filter(a => a.role === 'seeker' && !a.out), hiders = this.agents.filter(a => a.role !== 'seeker' && !a.out);
      const reach = this.ban.escapeArtist ? 0.6 : 0.1, touch = (s, h) => Math.hypot(s.x - h.x, s.y - h.y) < s.r + h.r + reach && Math.abs(s.elev - h.elev) <= 1;
      if (goal === 'hide') for (const s of seekers) for (const h of hiders) {
        if (h.out) continue;
        if (touch(s, h)) { h.out = true; h.why = 'tagged'; h.outT = this.t; s.st.tags++; if (h.held) { h.held.held = null; h.held = null; } }
      }
      if (goal === 'tag') {
        // tag: whoever gets tagged becomes 'it' and is frozen for 2 seconds while the old 'it' runs off
        let swapped = false;
        for (const s of seekers) { if (swapped || s.frozenT > 0) continue; for (const h of hiders) if (touch(s, h)) { s.role = 'hider'; h.role = 'seeker'; h.frozenT = 30; s.st.tags++; h.st.tagged++; s.mem.fill(0); h.mem.fill(0); if (h.held) { h.held.held = null; h.held = null; } swapped = true; break; } }
        for (const a of this.agents) if (a.role === 'seeker') a.st.itT++;
        if (this.pz.territory !== false && !prep && this.t % 15 === 0) this.territory();
      }
      if (goal === 'hide') {
        this.postPrep++;
        let any = false;
        for (const s of seekers) s.seenNow = false;
        for (const h of hiders) {
          h.seenNow = false;
          for (const s of seekers) if (this.canSee(s, h)) { h.seenNow = true; s.seenNow = true; s.st.sees++; if (s.elev >= 1 && !this.ban.highGround) s.st.hg++; }
          if (h.seenNow) { h.st.seen++; any = true; }
          else for (const s of seekers) if (Math.hypot(s.x - h.x, s.y - h.y) < 3) { h.st.lb++; break; }
        }
        if (any) this.seenTicks++;
      }
      for (const h of hiders) for (const s of seekers) if (!h.out && Math.hypot(s.x - h.x, s.y - h.y) < 1.4) { h.st.close++; break; }
    }
    for (const a of this.agents) { if (a.frozenT > 0) a.frozenT--; if (a.inv > 0) a.inv--; }
    // tracking
    if (think) {
      for (const a of this.agents) {
        if (a.out) continue;
        if (this.F.goal && goal === 'reach') { const p = this.pot(a); if (p < a.st.minPot) a.st.minPot = p; }
        if (goal === 'collect') { const p = this.coinPot(a); if (p < a.st.minPot) a.st.minPot = p; }
        if (goal === 'shoot') { const p = this.aimPot(a); if (p < a.st.minPot) a.st.minPot = p; }
        if (goal === 'deliver') {
          for (const o of this.objs) if (o.cargo) { const d = Math.hypot(o.x - a.x, o.y - a.y); if (d < a.st.minCargo) a.st.minCargo = d; }
        }
        const pr = this.progress(a);
        if (pr != null) for (let m = 0; m < 4; m++) if (a.st.legs[m] < 0 && pr >= (m + 1) / 4 - 1e-9) a.st.legs[m] = this.t;
        if (goal === 'tag' || goal === 'hide') {
          let bd = 1e9; for (const b of this.agents) if (b.role !== a.role && !b.out) bd = Math.min(bd, Math.hypot(b.x - a.x, b.y - a.y));
          if (bd < 1e9) { a.st.near += bd; a.st.nearN++; if (a.role === 'seeker') { a.st.nearIt += bd; a.st.nIt++; } else { a.st.nearH += bd; a.st.nH++; } }
        }
      }
    }
    if (goal === 'deliver') {
      for (const o of this.objs) if (o.cargo) {
        const np = potential(this.F.cargo, w, this.h, o.x, o.y, this.F.open), q = np === Infinity ? 40 : np, pp = o.pot === Infinity ? 40 : o.pot;
        if (q !== pp && o.last >= 0) this.agents[o.last].st.credit += pp - q;
        o.pot = np;
      }
    }
    this.t++;
    if (this.t === (this.T >> 1)) for (const a of this.agents) { a.st.mx = a.x; a.st.my = a.y; }
    if (this.t === Math.round(this.T * 0.6)) for (const a of this.agents) { a.st.p6x = a.x; a.st.p6y = a.y; }
    if (this.checkEnd()) this.finish();
  }
  // fraction of the way to the goal (for splitting runs into legs); null where legs make no sense
  progress(a) {
    const g = this.goal;
    if (g === 'reach') { if (a.reached >= 0) return 1; return Math.max(0, 1 - this.pot(a) / Math.max(1, a.st.startPot)); }
    if (g === 'deliver') { if (this.delivered() >= this.need()) return 1; return Math.max(0, 1 - this.cargoSum() / Math.max(1, this.cargoStart)); }
    if (g === 'collect') { const K = this.coins.length || 1; return (this.mode === 'shared' ? this.coins.filter(c => c.taken >= 0).length : a.coins) / K; }
    if (g === 'shoot') return this.targets.filter(q => q.hp <= 0).length / (this.targets.length || 1);
    if (g === 'horde') return this.horde.won ? 1 : Math.min(.99, this.horde.hold ? this.t / this.T : this.horde.endless ? (this.horde.cleared || 0) / this.horde.rounds : this.horde.kills / this.horde.total);
    return null;
  }
  /* doors open and shut; without any, plates and levers still switch their letters (see stepChannel) */
  stepDoors(pressed, by) {
    const w = this.w, reasonOpen = new Uint8Array(this.doorList.length);
    for (let k = 0; k < this.doorList.length; k++) {
      const d = this.doorList[k], tOn = d.tm ? SL.timerOn(d.tm, this.t) : false;
      const want0 = d.lock ? this.unlocked[d.ch] : d.tm ? (d.tmode === 'timer' ? tOn : (pressed[d.ch] || tOn)) : pressed[d.ch];
      const was = !!this.dopen[d.i];
      let open = want0;
      // a door doesn't shut on whatever is in the doorway. With Doorway Hold banned, people don't count:
      // the door shuts and pushes them out to the nearer side
      const objBusy = was && !open && !this.ban.doorstop && this.tileBusy(d, true), anyBusy = was && !open && this.tileBusy(d, false);
      if (!open && was && (objBusy || (anyBusy && !this.ban.doorwayHold))) open = true;
      this.dopen[d.i] = open ? 1 : 0; reasonOpen[k] = want0 ? 1 : 0;
      if (was && !open && anyBusy) { this.shunt([d]); this.shuntObjs([d]); }
    }
    for (let ch = 1; ch <= 3; ch++) {
      const ds = this.doorList.filter(d => d.ch === ch && !d.lock); if (!ds.length) { this.open[ch] = pressed[ch]; continue; }
      const was = this.open[ch], held = ds.filter((d, k) => this.dopen[d.i] && !reasonOpen[this.doorList.indexOf(d)]);
      for (const d of held) {
        if (this.tileBusy(d, true)) {
          // Doorstop: nothing is opening it, an object wedged in the doorway keeps it open; credit whoever moved it there
          for (const o of this.objs) {
            if (o.gone || o.last < 0 || !(Math.abs(o.x - d.x - .5) < o.hs + .5 && Math.abs(o.y - d.y - .5) < o.hs + .5)) continue;
            const ag = this.agents[o.last];
            ag.st.stopT = (ag.st.stopT || 0) + 1;
            if (ag.st.stopT >= 15) ag.st.ev.doorstop = 1;
          }
        }
      }
      if (held.some(d => !this.tileBusy(d, true))) {
        // Doorway Hold: the door is only open because someone is standing in it, and someone else is coming through
        const inDoor = this.agents.filter(a => !a.out && held.some(d => distRect(a.x, a.y, d.x + .5, d.y + .5, .5, .5) < a.r));
        if (inDoor.length >= 2) for (const a of inDoor) a.st.ev.doorwayHold = 1;
      }
      this.open[ch] = pressed[ch];
      if (pressed[ch] && !was && by[ch]) {
        if (by[ch].a) by[ch].a.st.ev.doorOpener = 1;
        else if (by[ch].o) { const o = by[ch].o; if (o.held) o.held.st.ev.doorOpener = 1; else if (o.last >= 0) this.agents[o.last].st.ev.plateJammer = 1; }
      }
    }
  }
  stepChannel(ch, pressed) { this.open[ch] = pressed[ch]; }
  /* push anyone standing in a shutting door of channel ch out to free space on the nearer side */
  shunt(doors) {
    for (const a of this.agents) {
      if (a.out) continue;
      const d = doors.find(d => distRect(a.x, a.y, d.x + .5, d.y + .5, .5, .5) < a.r);
      if (!d) continue;
      const solid = (x, y) => this.tileH(x, y) >= 1 || (this.door[y * this.w + x] === d.ch);
      // the passage runs across the door: if its left and right neighbours are solid, people pass up/down through it
      const vertical = solid(d.x - 1, d.y) || solid(d.x + 1, d.y);
      const cx = d.x + .5, cy = d.y + .5;
      const rel = vertical ? a.y - cy : a.x - cx;
      const sides = rel <= 0 ? [-1, 1] : [1, -1];
      a.jumpT = 0; if (a.held) { a.held.held = null; a.held = null; }
      let placed = false;
      for (const sd of sides) {
        for (let k = 0; k < 6 && !placed; k++) {
          const off = .5 + a.r + .02 + k * .25;
          const nx = vertical ? Math.min(Math.max(a.x, d.x + a.r), d.x + 1 - a.r) : cx + sd * off;
          const ny = vertical ? cy + sd * off : Math.min(Math.max(a.y, d.y + a.r), d.y + 1 - a.r);
          if (this.freeSpot(a, nx, ny)) { a.x = nx; a.y = ny; a.px = nx; a.py = ny; a.elev = 0; placed = true; }
        }
        if (placed) break;
      }
      a.st.shunted = (a.st.shunted || 0) + 1;
    }
  }
  /* objects left in a shutting doorway (Doorstop banned) are pushed out to the nearer side */
  shuntObjs(doors) {
    for (const o of this.objs) {
      if (o.gone) continue;
      const d = doors.find(d => Math.abs(o.x - d.x - .5) < o.hs + .5 && Math.abs(o.y - d.y - .5) < o.hs + .5);
      if (!d) continue;
      if (o.held) { o.held.held = null; o.held = null; }
      const solid = (x, y) => this.tileH(x, y) >= 1;
      const vertical = solid(d.x - 1, d.y) || solid(d.x + 1, d.y);
      const cx = d.x + .5, cy = d.y + .5, rel = vertical ? o.y - cy : o.x - cx;
      let done = false;
      for (const sd of (rel <= 0 ? [-1, 1] : [1, -1])) {
        for (let k = 0; k < 8 && !done; k++) {
          const off = .5 + o.hs + .02 + k * .25;
          const nx = vertical ? cx : cx + sd * off, ny = vertical ? cy + sd * off : cy;
          let ok = true;
          for (let yy = Math.floor(ny - o.hs); yy <= Math.floor(ny + o.hs) && ok; yy++) for (let xx = Math.floor(nx - o.hs); xx <= Math.floor(nx + o.hs); xx++) if (this.tileH(xx, yy) >= 1 && Math.abs(nx - xx - .5) < o.hs + .5 && Math.abs(ny - yy - .5) < o.hs + .5) { ok = false; break; }
          if (ok) for (const q of this.objs) if (q !== o && Math.abs(nx - q.x) < o.hs + q.hs && Math.abs(ny - q.y) < o.hs + q.hs) { ok = false; break; }
          if (ok) for (const b of this.agents) if (!b.out && distRect(b.x, b.y, nx, ny, o.hs, o.hs) < b.r) { ok = false; break; }
          if (ok) { o.x = o.px = nx; o.y = o.py = ny; o.vx = o.vy = 0; done = true; }
        }
        if (done) break;
      }
    }
  }
  freeSpot(a, x, y) {
    const r = a.r;
    for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++)
      if (this.tileH(cx, cy) >= 1 && distRect(x, y, cx + .5, cy + .5, .5, .5) < r) return false;
    for (const o of this.objs) if (distRect(x, y, o.x, o.y, o.hs, o.hs) < r) return false;
    for (const b of this.agents) if (b !== a && !b.out && Math.hypot(b.x - x, b.y - y) < r + b.r) return false;
    return true;
  }
  tileBusy(d, objsOnly) {
    if (!objsOnly) for (const a of this.agents) if (!a.out && distRect(a.x, a.y, d.x + .5, d.y + .5, .5, .5) < a.r) return true;
    for (const o of this.objs) if (!o.gone && Math.abs(o.x - d.x - .5) < o.hs + .5 && Math.abs(o.y - d.y - .5) < o.hs + .5) return true;
    return false;
  }
  /* territory (tag): the share of the open arena a runner can reach before 'it' can, going around walls and cover ('it' is 10% faster),
     weighted by how far 'it' has to travel to reach the runner (path distance ^1.5). On its own, "cells I reach first" grows when you
     step toward the chaser; the distance weight cancels that, while corners still score low because they hold almost no territory.
     Runners collect their own value; 'it' collects how small it keeps the runners' value. */
  territory() {
    const w = this.w, h = this.h, n = w * h, it = this.agents.find(a => a.role === 'seeker'); if (!it) return;
    const dist = (a, speed) => {
      const d = new Float32Array(n).fill(1e9), q = [], s0 = Math.floor(a.y) * w + Math.floor(a.x); d[s0] = 0; q.push(s0);
      for (let qi = 0; qi < q.length; qi++) { // BFS (4-neighbour, unit steps) is plenty at this grid size
        const u = q[qi], ux = u % w, uy = (u / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = ux + dx, y = uy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const v = y * w + x; if (d[v] < 1e9 || this.tileH(x, y) >= 1) continue; d[v] = d[u] + 1; q.push(v); }
      }
      for (let i = 0; i < n; i++) if (d[i] < 1e9) d[i] /= speed;
      return d;
    };
    const dIt = dist(it, 1.1);
    let open = 0; for (let i = 0; i < n; i++) if (dIt[i] < 1e9) open++;
    let sum = 0, cnt = 0;
    for (const r of this.agents) {
      if (r === it || r.out) continue;
      const dR = dist(r, 1); let own = 0;
      for (let i = 0; i < n; i++) if (dR[i] < dIt[i]) own++;
      const ri = Math.floor(r.y) * w + Math.floor(r.x), gap = dIt[ri] < 1e9 ? dIt[ri] * 1.1 : (w + h) / 2;
      const f = (open ? own / open : 0) * Math.pow(gap / ((w + h) / 2), G.TERR_POW ?? 1.5);
      r.st.terr = (r.st.terr || 0) + f; r.st.terrN = (r.st.terrN || 0) + 1;
      sum += f; cnt++;
    }
    if (cnt) { it.st.terrIt = (it.st.terrIt || 0) + sum / cnt; it.st.terrItN = (it.st.terrItN || 0) + 1; }
  }
  /* moving platforms: follow the route, wait at each point, carry whoever stands on them */
  stepPlats() {
    for (const a of this.agents) a.ride = null;
    for (const p of this.plats) {
      if (p.route.length < 2 || !SL.timerOn(p.tm, this.t) || (p.lk && !this.power[p.lk])) { this.ridersOf(p); continue; }
      if (p.waitT > 0) { p.waitT--; this.ridersOf(p); continue; }
      const [tx, ty] = p.route[p.i], ddx = tx - p.x, ddy = ty - p.y, L = Math.hypot(ddx, ddy), st = p.sp * DT;
      let mx = L <= st ? ddx : ddx / L * st, my = L <= st ? ddy : ddy / L * st;
      const riders = this.ridersOf(p), boxes = p.raised ? [] : this.objs.filter(o => !o.gone && !o.held && Math.abs(o.x - p.x) <= .5 && Math.abs(o.y - p.y) <= .5);
      if (p.raised) {
        // a raised platform shoves ground-level AIs and boxes out of its way, or waits if it can't
        let ok = true;
        for (const b of this.agents) if (!b.out && this.clear(b) < 1 && !riders.includes(b) && distRect(b.x, b.y, p.x + mx, p.y + my, .48, .48) < b.r) {
          b.x += mx; b.y += my; if (distRect(b.x, b.y, p.x + mx, p.y + my, .48, .48) < b.r - 0.02 || this.collide(b, b.x, b.y)) { b.x -= mx; b.y -= my; ok = false; }
        }
        for (const o of this.objs) if (!o.gone && Math.abs(o.x - p.x - mx) < o.hs + .48 && Math.abs(o.y - p.y - my) < o.hs + .48) { if (!this.moveObj(o, mx, my, null)) ok = false; }
        if (!ok) continue;
      }
      p.x += mx; p.y += my;
      for (const b of riders) {
        if (this.ban.platformRider) continue;
        if (!this.collide(b, b.x + mx, b.y + my) || p.raised) { b.x += mx; b.y += my; }
        if (this.hole(Math.floor(b.x), Math.floor(b.y))) { b.st.pr = (b.st.pr || 0) + 1; if (b.st.pr >= 8) b.st.ev.platformRider = 1; }
      }
      for (const o of boxes) this.moveObj(o, mx, my, null);
      if (L <= st) {
        p.waitT = p.wait;
        if (p.loop) p.i = (p.i + 1) % p.route.length;
        else { if (p.i + p.dir < 0 || p.i + p.dir >= p.route.length) p.dir *= -1; p.i += p.dir; }
      }
    }
  }
  ridersOf(p) {
    const out = [];
    for (const b of this.agents) {
      if (b.out || b.jumpT > 0 || Math.abs(b.x - p.x) > (p.raised ? .48 : .5) || Math.abs(b.y - p.y) > (p.raised ? .48 : .5)) continue;
      if (p.raised ? b.elev === 1 : b.elev === 0) { out.push(b); b.ride = p; }
    }
    return out;
  }
  /* trapdoors open and close on their timers; boxes fill holes; anyone standing over a hole falls */
  stepHoles() {
    for (const q of this.traps) {
      if (this.filled[q.i]) { q.open = false; continue; }
      let want = SL.timerOn(q.tm, this.t);
      // cargo or a ramp sitting on a closed trapdoor jams it shut
      if (want && !q.open) for (const o of this.objs) if (!o.gone && (o.cargo || o.k === 'ramp') && Math.floor(o.x) === q.x && Math.floor(o.y) === q.y) want = false;
      q.open = want;
    }
    for (const o of this.objs) {
      if (o.gone || o.held || !this.overHole(o.x, o.y)) continue;
      if (o.cargo || o.k !== 'box') continue;
      const i = Math.floor(o.y) * this.w + Math.floor(o.x);
      // Pit Filler: the box drops in and becomes floor (banned: it's just lost)
      if (!this.ban.pitFiller) { this.filled[i] = 1; if (o.last >= 0 && !this.agents[o.last].out) this.agents[o.last].st.ev.pitFiller = 1; }
      o.gone = true; o.x = o.y = o.px = o.py = -1000; o.vx = o.vy = 0;
    }
    for (const a of this.agents) {
      if (a.out) continue;
      const over = this.falls(a.x, a.y);
      if (a.jumpT > 0 && !this.ban.pitJumper) { if (this.overHole(a.x, a.y)) a.st.airPit = 1; continue; }
      if (a.elev === 0 && over && !a.down) { this.knockOut(a, 'fell'); continue; }
      if (a.st.airPit && a.jumpT === 0) { a.st.ev.pitJumper = 1; a.st.airPit = 0; }
    }
  }
  delivered() { let n = 0; for (const o of this.objs) if (o.cargo && this.zone[Math.floor(o.y) * this.w + Math.floor(o.x)]) n++; return n; }
  checkEnd() {
    if (this.t >= this.T) return true;
    const A = this.agents, g = this.goal;
    if (A.every(a => a.out)) return true;
    if (g === 'reach') {
      if (this.mode === 'race' || this.pz.teamNeed !== 'all') return A.some(a => a.reached >= 0);
      return this.allIn != null;
    }
    if (g === 'deliver') return this.delivered() >= this.need();
    if (g === 'collect') return this.coins.every(c => c.taken >= 0);
    if (g === 'horde') return this.horde.won || (this.horde.all && A.some(a => a.out)); // everyone has to make it: losing one ends it
    if (g === 'shoot') return this.targets.every(q => q.hp <= 0) || (!this.shots.length && A.every(a => a.out || (a.mag <= 0 && a.spare === 0 && !a.relT))); // all down, or nobody has a bullet left
    if (g === 'hide') return A.filter(a => a.role !== 'seeker').every(a => a.out);
    return false;
  }

  /* ----- scoring ----- */
  finish() {
    this.done = true;
    const A = this.agents, g = this.goal, T = this.T, t = this.t, race = this.mode === 'race';
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const res = [];
    const adv = g === 'tag' || g === 'hide';
    const hiders = A.filter(a => a.role !== 'seeker'), nH = hiders.length || 1;
    const frac = this.postPrep ? this.seenTicks / this.postPrep : 0;
    for (const a of A) {
      const st = a.st;
      if (!st.nearN) st.nearN = 1;
      let base = 0, score = 0, success = false;
      if (g === 'reach') {
        const fin = this.pot(a);
        const teamOk = !race && (this.pz.teamNeed === 'all' ? this.allIn != null : A.some(b => b.reached >= 0));
        success = race || this.mode === 'teams' ? a.reached >= 0 : teamOk;
        const minP = Math.min(st.minPot, fin);
        base = a.reached >= 0 ? 1000 + 600 * (1 - a.reached / T) : -10 * (0.6 * minP + 0.4 * fin);
        if (teamOk && a.reached < 0) base += 500;
        // "everyone must reach it": the team only really succeeds when all are through, so that is what pays most
        if (!race && this.mode === 'shared' && this.pz.teamNeed === 'all' && teamOk) base += 1500 + 500 * (1 - t / T);
        score = a.reached >= 0 ? 100 : clamp(95 * (1 - minP / Math.max(1, st.startPot)), 0, 95);
        if (teamOk) score = Math.max(score, 100);
      } else if (g === 'deliver') {
        const dl = this.delivered(), need = this.need(), sum = this.cargoSum();
        success = dl >= need;
        base = (success ? 2000 + 800 * (1 - t / T) : 0) + 400 * dl - 30 * sum + 40 * st.credit - 4 * Math.min(st.minCargo, 20);
        score = success ? 100 : clamp(95 * (1 - sum / Math.max(1, this.cargoStart)), 0, 95);
      } else if (g === 'collect') {
        const K = this.coins.length || 1, team = this.coins.filter(c => c.taken >= 0).length;
        const fin = this.coinPot(a);
        success = race ? a.coins === K : (this.mode === 'shared' ? team === K : a.coins > K / 2);
        base = 250 * a.coins + (this.mode === 'shared' ? 100 * team : 0) - 8 * Math.min(fin, st.minPot * 0.5 + fin * 0.5) + (success ? 500 + 600 * (1 - t / T) : 0);
        score = 100 * (this.mode === 'shared' ? team : a.coins) / K;
      } else if (g === 'horde') {
        // pays for enemies brought down, rounds cleared and staying on your feet; clearing the last round pays most
        const H = this.horde, alive = this.revive ? st.stand || 0 : a.out ? a.outT : t, shared = this.mode !== 'race', flat = a.out || a.down;
        success = H.endless ? (H.cleared || 0) >= H.rounds : H.won && (shared || !a.out); const life = 200 + 150 * Math.min(1, a.hp / this.maxHp);
        base = 60 * (st.downed || 0) + 15 * (st.hitsT || 0) + (shared ? 25 * H.kills : 0) + 150 * (H.cleared || 0) + 10 * alive * DT + (success ? 1000 + (H.endless ? 0 : 200 * (1 - t / T)) : 0) + (flat ? 0 : life);
        if (H.hold) base = 25 * alive * DT + (shared ? 25 * t * DT : 0) + 15 * (st.downed || 0) + 5 * (st.hitsT || 0) + (success ? 1000 : 0) + (flat ? 0 : life); // staying alive is what counts
        score = success ? 100 : Math.min(99, H.hold ? 100 * (shared ? t : alive) / T : H.endless ? 100 * (H.cleared || 0) / H.rounds : 100 * H.kills / H.total);
      } else if (g === 'shoot') {
        // like coins: pays for targets brought down (and for hits on tough ones), then for doing it fast
        const K = this.targets.length || 1, team = this.targets.filter(q => q.hp <= 0).length, mine = st.downed || 0, fin = this.aimPot(a), part = this.targets.reduce((n, q) => n + (q.hp > 0 ? 1 - q.hp / q.hp0 : 0), 0);
        success = this.mode === 'teams' ? mine > K / 2 : team === K;
        base = 250 * mine + 150 * part + (this.mode === 'shared' ? 100 * team : 0) - 8 * Math.min(fin, st.minPot * 0.5 + fin * 0.5) + (success ? 500 + 600 * (1 - t / T) : 0);
        score = 100 * (this.mode === 'shared' || race ? team + part : mine) / K; if (!success) score = Math.min(99, score);
      } else if (g === 'survive') {
        const alive = a.out ? a.outT : T;
        const need = this.pz.surviveNeed || (this.mode === 'shared' ? 'all' : 'self');
        const teamWin = this.mode !== 'race' && need === 'all';
        success = teamWin ? A.every(b => !b.out) : !a.out;
        base = 20 * alive * DT + (!a.out ? 300 : 0) + (teamWin && success ? 200 : 0) + (this.maxHp > 1 ? 150 * a.hp / this.maxHp : 0);
        score = 100 * alive / T;
      } else if (g === 'tag') {
        // least time as 'it' wins: staying away when you're a runner, closing in fast when you're it
        const post = Math.max(1, T - this.prepT), itF = st.itT / post;
        success = itF < 1 / A.length;
        base = 1000 * (1 - itF) + 40 * st.tags - 4 * (st.nIt ? st.nearIt / st.nIt : 0) + 3 * (st.nH ? st.nearH / st.nH : 0);
        // territory scoring (setting): runners keep their escape room big, 'it' squeezes it
        if (this.pz.territory !== false) base += 400 * (st.terrN ? st.terr / st.terrN : 0) + 400 * (st.terrItN ? 1 - st.terrIt / st.terrItN : 0);
        score = Math.round(100 * (1 - itF));
      } else if (g === 'hide') {
        const allT = hiders.every(h => h.out);
        if (a.role === 'seeker') {
          success = allT;
          base = 600 * st.tags + (allT ? 600 * (1 - t / T) : 0) - 6 * (st.nearN ? st.near / st.nearN : 0) + 0.5 * st.sees;
          score = 100 * st.tags / nH;
        } else {
          // hiders: survive, and the less you're seen the better
          const alive = a.out ? a.outT : T, unseen = 1 - st.seen / Math.max(1, alive - this.prepT);
          success = !a.out && !allT;
          base = 25 * alive * DT + 3 * (st.nearN ? st.near / st.nearN : 0) + (success ? 300 : 0) + 400 * Math.max(0, unseen);
          score = Math.round(50 * Math.max(0, alive - this.prepT) / Math.max(1, T - this.prepT) + 50 * Math.max(0, unseen));
        }
        if (a.role !== 'seeker' && st.builds >= 2) st.ev.fortBuilder = 1;
        if (st.lb > 15) st.ev.lineBreaker = 1;
        if (st.hg > 10) st.ev.highGround = 1;
      }
      if (((g === 'hide' && a.role !== 'seeker' && !a.out) || (g === 'tag' && st.tagged === 0 && st.nH > 0)) && st.close > 30) st.ev.escapeArtist = 1;
      if (adv && a.role !== 'seeker' && st.builds >= 2 && g === 'tag') st.ev.fortBuilder = 1;
      if (!adv && !success && score > 95) score = 95;
      if (success) for (let m = 0; m < 4; m++) if (st.legs[m] < 0) st.legs[m] = t;
      if (success && !adv && (st.strafe || 0) >= 0.4 * (a.reached >= 0 ? a.reached : t)) st.ev.strafeRunner = 1;
      const late = Math.hypot(a.x - st.p6x, a.y - st.p6y);
      res.push({
        slot: a.slot, role: a.role, success, base, score: Math.round(score), out: !!a.out, zapped: a.why === 'zapped', tagged: a.why === 'tagged', why: a.why, ex: +a.x.toFixed(2), ey: +a.y.toFixed(2), outT: a.outT, hp: a.hp, hits: st.hits || 0, levers: st.levers || 0, gotKeys: st.gotKeys || 0, teles: st.teles || 0, pings: st.pings || null, shots: st.shots || 0, bulls: st.hitsT || 0, downed: st.downed || 0, boards: st.boards || 0, falls: st.falls || 0, revs: st.revs || 0, buys: st.buys || 0, bAmmo: st.buy_ammo || 0, bGun: (st.buy_gun || 0) + (st.buy_shot || 0) + (st.buy_rapid || 0) + (st.buy_rifle || 0), bDoor: st.buy_door || 0, bArmor: st.buy_armor || 0, earned: this.earned, flat: !!a.down, round: this.horde ? this.horde.cleared || 0 : 0, reloads: st.reloads || 0,
        time: success && this.horde && this.horde.madeT || t, T, late, path: st.path, blocked: st.blocked, blockH: st.blockH, alive: a.role && a.role !== 'seeker' ? (a.out ? a.outT : t) : null, itTime: g === 'tag' ? st.itT : null, seenT: st.seen,
        tools: { hold: st.hold, jumps: st.jumps, builds: st.builds, throws: st.throws, push: st.push, sprint: st.sprint },
        maxElev: st.maxElev, ev: Object.keys(st.ev), legs: st.legs.slice(),
        pts: st.pts || [], legSprint: st.legSprint, legBlock: st.legBlock, legObj: st.legObj, idle: st.idle, grabs: st.grabs, carry: st.carry,
        sig: [a.x / this.w, a.y / this.h, st.mx / this.w, st.my / this.h, st.maxElev / 2, Math.min(st.hold / 60, 1), Math.min(st.jumps / 5, 1), Math.min(st.builds / 3, 1), Math.min(st.throws / 2, 1)]
      });
    }
    this.results = res;
  }
}
SL.World = World;

/* Several private worlds (one per AI in a race) stepped together so they can be watched in one arena.
   They never interact: each AI only ever senses its own world. */
class Group {
  constructor(worlds) { this.worlds = worlds; this.goal = worlds[0].goal; this.w = worlds[0].w; this.h = worlds[0].h; this.prepT = 0; }
  step() { for (const w of this.worlds) if (!w.done) w.step(); }
  get done() { return this.worlds.every(w => w.done); }
  get results() { return this.worlds.flatMap(w => w.results || []); }
  get t() { return Math.max(...this.worlds.map(w => w.t)); }
  get T() { return this.worlds[0].T; }
  get agents() { return this.worlds.flatMap(w => w.agents); }
}
SL.Group = Group;

/* ---------- Puzzle helpers ---------- */
SL.GOALS = {
  reach: 'Reach the zone', deliver: 'Deliver cargo', collect: 'Collect coins',
  survive: 'Survive', shoot: 'Shoot targets', horde: 'Survive the horde', tag: 'Tag', hide: 'Hide & seek'
};
SL.MODES = { race: 'Race', shared: 'Shared arena', teams: 'Teams' };

/* the horde's settings: rounds to clear, enemies in round 1, extra each round, hits each takes, speed (× 1.5 cells/s, 8% faster every round) */
SL.MEND = 30; // ticks to put one board back: 2 seconds
/* other guns: ticks between shots, bullets per shot, spread, reach, hits per bullet, magazine (times the level's), how many enemies a bullet passes through */
SL.WEAPONS = { shot: { name: 'Shotgun', cool: 9, pel: 5, wide: .24, far: 4.5, dmg: 1, cap: .8 }, rapid: { name: 'Machine gun', cool: 2, pel: 1, wide: .09, far: 7, dmg: 1, cap: 3 }, rifle: { name: 'Long rifle', cool: 12, pel: 1, wide: .01, far: 11, dmg: 3, cap: .7, thru: 2 } };
SL.isGun = k => k === 'gun' || !!SL.WEAPONS[k];
SL.SHOP = { ammo: 250, gun: 500, shot: 450, rapid: 600, rifle: 550, armor: 500, door: 500 }; // usual prices
SL.DOWN_T = 225; // 15 seconds on the ground before it's over
SL.HORDE = { rounds: 3, first: 3, more: 2, hp: 1, sp: 1 };
SL.hordeSize = h => { const q = Object.assign({}, SL.HORDE, h); return q.rounds * q.first + q.more * q.rounds * (q.rounds - 1) / 2; };
SL.blankPuzzle = function (w, h) {
  w = w || 12; h = h || 16;
  return {
    id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    name: 'New puzzle', w, h, tiles: new Array(w * h).fill(0),
    zone: [], plates: [], doors: [], boxes: [], ramps: [], coins: [], drones: [], pits: [], traps: [], plats: [], bridges: [], keys: [], levers: [], belts: [], teles: [], mud: [], targets: [], gates: [], bars: [], shops: [], horde: Object.assign({}, SL.HORDE), revive: true, gun: { mag: 6, spare: 18, reload: 1.5 }, health: 3, pings: false,
    spawns: [{ x: Math.floor(w / 2) - 2, y: h - 2 }, { x: Math.floor(w / 2), y: h - 2 }, { x: Math.floor(w / 2) + 2, y: h - 2 }],
    goal: 'reach', mode: 'race', roles: ['seeker', 'hider', 'hider'], teamNeed: 'any',
    time: 25, genCap: 150, stopOnSolve: true, prep: 4, buildBlocks: 3, deliverNeed: 0,
    tools: { sprint: true, grab: true, jump: true, build: false, throw: false, shoot: false },
    // exploits start banned; untick them in puzzle settings to allow them
    banned: Object.fromEntries(Object.keys(SL.EXPLOITS || {}).map(k => [k, true])),
    best: null, vary: SL.newVary()
  };
};

/* Map legend: . floor  - low wall(1)  # wall(2)  @ big wall(3)  b box  c cargo
   > < ^ V ramp (uphill dir)  Z zone  o coin  q coin on a low wall  x drone(h)  y drone(v)  1 2 3 plate  D E F door  A B C spawn */
SL.fromMap = function (rows, opt) {
  const h = rows.length, w = rows[0].length, pz = SL.blankPuzzle(w, h);
  pz.spawns = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const i = y * w + x;
    switch (ch) {
      case '-': pz.tiles[i] = 1; break;
      case '#': pz.tiles[i] = 2; break;
      case '@': pz.tiles[i] = 3; break;
      case 'b': pz.boxes.push({ x, y }); break;
      case 'c': pz.boxes.push({ x, y, cargo: true }); break;
      case '>': pz.ramps.push({ x, y, dir: 0 }); break;
      case 'V': pz.ramps.push({ x, y, dir: 1 }); break;
      case '<': pz.ramps.push({ x, y, dir: 2 }); break;
      case '^': pz.ramps.push({ x, y, dir: 3 }); break;
      case 'Z': pz.zone.push(i); break;
      case 'o': pz.coins.push({ x, y }); break;
      case 'q': pz.coins.push({ x, y }); pz.tiles[i] = 1; break;
      case '$': pz.shops.push({ x, y, kind: 'ammo' }); break;
      case '*': pz.shops.push({ x, y, kind: 'gun' }); break;
      case '%': pz.shops.push({ x, y, kind: 'door' }); break;
      case 'W': pz.bars.push({ x, y }); break;
      case 'G': pz.gates.push({ x, y }); break;
      case 't': pz.targets.push({ x, y }); break;
      case 'h': pz.targets.push({ x, y, move: true, axis: 'h' }); break;
      case 'v': pz.targets.push({ x, y, move: true, axis: 'v' }); break;
      case 'x': pz.drones.push({ x, y, axis: 'h' }); break;
      case 'y': pz.drones.push({ x, y, axis: 'v' }); break;
      case '1': case '2': case '3': pz.plates.push({ x, y, ch: +ch }); break;
      case 'D': case 'E': case 'F': pz.doors.push({ x, y, ch: 'DEF'.indexOf(ch) + 1 }); break;
      case 'A': case 'B': case 'C': pz.spawns['ABC'.indexOf(ch)] = { x, y }; break;
    }
  }));
  for (let s = 0; s < 3; s++) if (!pz.spawns[s]) pz.spawns[s] = { x: 1 + s, y: h - 1 };
  pz.vary = null; // starters keep to their one layout unless you switch it on
  pz.health = 1; // the starter puzzles were designed for one-hit drones
  return Object.assign(pz, opt, { tools: Object.assign({}, pz.tools, opt && opt.tools) });
};

/* ---------- Variations: extra layouts made from a level you built ----------
   pz.vary = { on, seeds: [n ×5] }. Each seed turns the level as it is now into one layout, so editing the level updates them too.
   Walls shift up to 2 cells (walls that start on the same row move together), gaps and pieces move, then the layout is flipped or turned.
   A layout only counts if the goal can be reached and it needs a box exactly when the original does,
   and the route is about as long. */
SL.NVARY = 5;
SL.newVary = () => ({ on: true, seeds: Array.from({ length: SL.NVARY }, () => 1 + Math.floor(Math.random() * 1e9)) });
/* why a level can't have variations yet (null = it can) */
SL.varyWhy = function (p) {
  if (p.goal === 'tag' || p.goal === 'hide' || p.goal === 'survive') return 'They work on Reach, Deliver, Collect, Shoot and Horde levels so far.';
  if (SL.effectiveMode(p) !== 'race') return 'They work in Race mode so far, not on team levels.';
  return (p.boxes || []).some(b => b.heavy) ? "They don't work with heavy boxes." : null;
};
/* steps from a cell to everywhere an AI can stand (0 = can't get there, 1 = the start itself) */
function standable(p, from, box, maxH) {
  const { w, h, tiles } = p, seen = new Uint16Array(w * h), q = [from.y * w + from.x]; seen[q[0]] = 1;
  for (let n = 0; n < q.length; n++) {
    const i = q[n], x = i % w, y = (i / w) | 0, e = tiles[i], up = Math.min(maxH, e + (p.tools.jump && maxH ? 1 : 0) + (e === 0 && box ? 1 : 0));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a; if (!seen[j] && tiles[j] <= up) { seen[j] = seen[i] + 1; q.push(j); } }
  }
  return seen;
}
function varyFacts(p) {
  const at = o => o.y * p.w + o.x, s = p.spawns[0], canBox = p.tools.jump && (p.boxes.length > 0 || (p.tools.build && p.buildBlocks > 0));
  const no = standable(p, s, false, 2), yes = standable(p, s, canBox, 2), floor = standable(p, s, false, 0);
  if (p.goal === 'deliver') {
    // cargo needs a floor route to the zone and room around it to push from any side
    const cargo = p.boxes.filter(b => b.cargo);
    const ok = cargo.length > 0 && p.zone.some(z => floor[z]) && cargo.every(b => { if (!floor[at(b)] || b.x < 1 || b.y < 1 || b.x > p.w - 2 || b.y > p.h - 2) return false; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) if (p.tiles[at(b) + dy * p.w + dx]) return false; return true; });
    const far = ok ? Math.max(...cargo.map(b => { const d = standable(p, b, false, 0); return Math.min(...p.zone.map(z => d[z] || 999)); })) : 0;
    return { ok, needsBox: false, far };
  }
  const all = p.goal === 'collect', G = all ? p.coins.map(at) : p.zone, hit = f => G.length > 0 && (all ? G.every(z => f[z]) : G.some(z => f[z])), needsBox = !hit(no);
  return { ok: hit(yes) && (!needsBox || !p.boxes.length || p.boxes.some(b => floor[at(b)])), needsBox, far: hit(yes) ? (all ? Math.max(...G.map(z => yes[z])) : Math.min(...G.map(z => yes[z] || 999))) : 0 };
}
function varyOnce(p, r, move) {
  const w = p.w, h = p.h, ri = (a, b) => a + Math.floor(r() * (b - a + 1)); let T = p.tiles.slice(), zone = p.zone.slice(), boxes = p.boxes, coins = p.coins, sp = p.spawns[0];
  if (move) {
    T = new Array(w * h).fill(0); const seen = new Set(), comps = [], shift = {};
    for (let i = 0; i < w * h; i++) if (p.tiles[i] && !seen.has(i)) {
      const t = p.tiles[i], c = [], q = [i]; seen.add(i);
      while (q.length) { const k = q.pop(), x = k % w, y = (k / w) | 0; c.push(k); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < w && b < h) { const j = b * w + a; if (p.tiles[j] === t && !seen.has(j)) { seen.add(j); q.push(j); } } }
      comps.push({ t, c });
    }
    for (const { t, c } of comps) {
      const ys = c.map(k => (k / w) | 0), xs = c.map(k => k % w), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...xs), x1 = Math.max(...xs);
      if (!shift[y0]) shift[y0] = [ri(-2, 2), ri(-2, 2)];
      const L = x0 === 0, R = x1 === w - 1, U = y0 === 0, D = y1 === h - 1, flat = y0 === y1, upright = x0 === x1, dy = U && D ? 0 : shift[y0][0], dx = L && R ? 0 : shift[y0][1];
      for (const k of c) { const x = k % w + dx, y = ((k / w) | 0) + dy; if (y >= 0 && y < h && x >= 0 && x < w) T[y * w + x] = t; }
      // a wall that touched the edge still does: it gets longer or shorter instead of leaving a new hole there
      if (y0 + dy >= 0 && y0 + dy < h && flat && L !== R) for (let x = L ? 0 : Math.max(0, x0 + dx); x < (L ? Math.min(w, x1 + dx + 1) : w); x++) T[(y0 + dy) * w + x] = t;
      if (x0 + dx >= 0 && x0 + dx < w && upright && U !== D) for (let y = U ? 0 : Math.max(0, y0 + dy); y < (U ? Math.min(h, y1 + dy + 1) : h); y++) T[y * w + x0 + dx] = t;
    }
    const used = new Set(), zx = ri(-3, 3), zy = ri(-1, 1), Z = zone.map(i => [i % w + zx, ((i / w) | 0) + zy, p.tiles[i]]);
    if (Z.some(([x, y, t]) => x < 0 || y < 0 || x >= w || y >= h || T[y * w + x] !== t)) return null;
    zone = Z.map(([x, y]) => y * w + x); zone.forEach(i => used.add(i));
    // pieces stay at the height they were on, so a coin on a wall is still on a wall
    const mv = (o, R) => { const t = p.tiles[o.y * w + o.x]; for (let k = 0; k < 60; k++) { const x = o.x + ri(-R, R), y = o.y + ri(-R, R), i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && T[i] === t && !used.has(i)) { used.add(i); return Object.assign({}, o, { x, y }); } } return null; };
    boxes = boxes.map(b => mv(b, 4)); coins = coins.map(c => mv(c, 4)); sp = mv(sp, 3);
    if (!sp || boxes.includes(null) || coins.includes(null)) return null;
  }
  let q = { w, h, tiles: T, zone, boxes, coins, sp };
  const turn = (q, f, W, H) => {
    const N = new Array(W * H).fill(0), pt = o => { const [x, y] = f(o.x, o.y); return Object.assign({}, o, { x, y }); }, ix = i => { const [x, y] = f(i % q.w, (i / q.w) | 0); return y * W + x; };
    q.tiles.forEach((t, i) => { N[ix(i)] = t; }); return { w: W, h: H, tiles: N, zone: q.zone.map(ix), boxes: q.boxes.map(pt), coins: q.coins.map(pt), sp: pt(q.sp) };
  };
  if (r() < 0.5) { const W = q.w; q = turn(q, (x, y) => [W - 1 - x, y], q.w, q.h); }
  if (r() < 0.5) { const H = q.h; q = turn(q, (x, y) => [x, H - 1 - y], q.w, q.h); }
  if (r() < 0.5) q = turn(q, (x, y) => [y, x], q.h, q.w);
  const s = q.sp; delete q.sp; q.spawns = [s, s, s].map(o => ({ x: o.x, y: o.y }));
  return Object.assign({}, p, q, { mem: null, best: null, best0: null, vary: null });
}
/* Levels with ramps, doors, pits, drones or any of the newer pieces: these depend on how the parts are connected, so the layout keeps its connections.
   Open space gets stretched here and squeezed there, doorways and gaps slide along their own wall, and every loose piece moves only within the area it was in
   (so a key never ends up behind the door it opens, and a pit stays as wide as it was). Then the layout is flipped or turned like the others. */
const RICH = ['ramps', 'plates', 'doors', 'drones', 'pits', 'traps', 'plats', 'bridges', 'keys', 'levers', 'belts', 'teles', 'mud', 'targets', 'gates', 'bars', 'shops'];
const isRich = p => RICH.some(k => (p[k] || []).length);
const PTS = ['boxes', 'coins', 'ramps', 'plates', 'doors', 'drones', 'traps', 'keys', 'levers', 'belts', 'teles', 'targets', 'gates', 'bars', 'shops'], IXS = ['zone', 'pits', 'bridges', 'mud'];
/* the whole level with every cell sent through f(x, y); dir and axis say what happens to directions */
function remap(q, f, W, H, dir, swap) {
  const pt = o => { const [x, y] = f(o.x, o.y), n = Object.assign({}, o, { x, y }); if (n.dir != null) n.dir = dir(n.dir | 0); if (n.axis && swap) n.axis = n.axis === 'v' ? 'h' : 'v'; return n; }, ix = i => { const [x, y] = f(i % q.w, (i / q.w) | 0); return y * W + x; };
  const o = Object.assign({}, q, { w: W, h: H, tiles: new Array(W * H).fill(0) }); q.tiles.forEach((t, i) => { o.tiles[ix(i)] = t; });
  for (const k of PTS) o[k] = (q[k] || []).map(pt); for (const k of IXS) o[k] = (q[k] || []).map(ix);
  o.spawns = q.spawns.map(pt); o.plats = (q.plats || []).map(p => Object.assign({}, p, { route: (p.route || []).map(pt) })); return o;
}
const flipX = q => remap(q, (x, y) => [q.w - 1 - x, y], q.w, q.h, d => [2, 1, 0, 3][d]), flipY = q => remap(q, (x, y) => [x, q.h - 1 - y], q.w, q.h, d => [0, 3, 2, 1][d]), swapXY = q => remap(q, (x, y) => [y, x], q.h, q.w, d => [1, 0, 3, 2][d], true);
/* take out one plain row and add one somewhere else: everything in between moves over by one */
function restretch(q, r) {
  const { w, h } = q, busy = new Uint8Array(h), pit = new Set(q.pits), look = [];
  for (const k of PTS) for (const o of q[k]) busy[o.y] = 1; for (const k of ['zone', 'bridges', 'mud']) for (const i of q[k]) busy[(i / w) | 0] = 1;
  busy[q.spawns[0].y] = 1; for (const p of q.plats) for (const s of p.route) busy[s.y] = 1;
  const v = i => q.tiles[i] + (pit.has(i) ? 10 : 0);
  for (let y = 0; y < h; y++) { let run = 0; look.push(''); for (let x = 0; x < w; x++) { const c = v(y * w + x); look[y] += c + ','; run = c && x && v(y * w + x - 1) === c ? run + 1 : c ? 1 : 0; if (run > 2) busy[y] = 1; } }
  const out = [], add = []; // rows that look just like both rows beside them can go; anything can be added next to its twin
  for (let y = 1; y < h - 1; y++) if (!busy[y]) { const a = look[y - 1] === look[y], b = look[y + 1] === look[y]; if (a && b) { out.push(y); add.push(y); } else if ((a || b) && !/[1-9]/.test(look[y])) add.push(y); }
  if (!out.length) return q; const a = out[Math.floor(r() * out.length)], L = add.filter(y => Math.abs(y - a) > 1); if (!L.length) return q; const b = L[Math.floor(r() * L.length)];
  const src = []; for (let y = 0; y < h; y++) { if (y === a) continue; src.push(y); if (y === b) src.push(y); }
  const to = new Int16Array(h).fill(-1); src.forEach((y, n) => { if (to[y] < 0) to[y] = n; });
  const o = Object.assign({}, q), pt = p => Object.assign({}, p, { y: to[p.y] }), ix = i => to[(i / w) | 0] * w + i % w;
  o.tiles = src.flatMap(y => q.tiles.slice(y * w, y * w + w)); for (const k of PTS) o[k] = q[k].map(pt); for (const k of ['zone', 'bridges', 'mud']) o[k] = q[k].map(ix);
  o.pits = src.flatMap((y, n) => { const L = []; for (let x = 0; x < w; x++) if (pit.has(y * w + x)) L.push(n * w + x); return L; });
  o.spawns = q.spawns.map(pt); o.plats = q.plats.map(p => Object.assign({}, p, { route: p.route.map(pt) })); return o;
}
/* which area each cell belongs to: same height, not cut by a door, hole, belt or bridge (0 = not a place to put things) */
function areas(q, shut) {
  const { w, h } = q, n = w * h, no = new Uint8Array(n), A = new Int16Array(n), at = o => o.y * w + o.x; let k = 0;
  for (const c of ['doors', 'traps', 'belts', 'bars', 'shops']) for (const o of q[c]) no[at(o)] = 1; for (const c of ['pits', 'bridges']) for (const i of q[c]) no[i] = 1; for (const p of q.plats) for (const s of p.route) no[at(s)] = 1; if (shut) for (const i of shut) no[i] = 1;
  for (let i = 0; i < n; i++) if (!no[i] && !A[i] && q.tiles[i] < 3) { A[i] = ++k; const Q = [i]; while (Q.length) { const c = Q.pop(), x = c % w; for (const j of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) if (j >= 0 && j < n && !no[j] && !A[j] && q.tiles[j] === q.tiles[c]) { A[j] = k; Q.push(j); } } }
  return A;
}
/* slide each doorway or gap that sits in a wall running left to right (the other direction is done turned) */
function slideGaps(q, r) {
  const { w, h } = q, at = o => o.y * w + o.x, door = new Map(q.doors.map(d => [at(d), d])), keep = new Set();
  for (const k of PTS) if (k !== 'doors') for (const o of q[k]) keep.add(at(o)); for (const k of IXS) for (const i of q[k]) keep.add(i); keep.add(at(q.spawns[0])); for (const p of q.plats) for (const s of p.route) keep.add(at(s));
  const o = Object.assign({}, q, { tiles: q.tiles.slice(), doors: q.doors.map(d => Object.assign({}, d)) });
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) {
    const open = X => X >= 0 && X < w && (door.has(y * w + X) || (!q.tiles[y * w + X] && !keep.has(y * w + X))), wall = X => X >= 0 && X < w && o.tiles[y * w + X] >= 2 && !door.has(y * w + X);
    if (!open(x) || open(x - 1)) continue; let e = x; while (open(e + 1)) e++; const n = e - x + 1, isDoor = door.has(y * w + x);
    if (n > 3 || !(wall(x - 1) || x === 0) || !(wall(e + 1) || e === w - 1) || (!wall(x - 1) && !wall(e + 1))) { x = e; continue; }
    if (!isDoor) { let W = 0; for (let X = x - 1; wall(X); X--) W++; for (let X = e + 1; wall(X); X++) W++; if (W < 5) { x = e; continue; } } // a gap in a real wall, not the space beside a short one
    let same = true; for (let X = x; X <= e; X++) if (door.has(y * w + X) !== isDoor) same = false; if (!same) { x = e; continue; }
    const cells = []; for (let X = x; X <= e; X++) cells.push(y * w + X); const A = areas(o, cells), up = A[(y - 1) * w + x], dn = A[(y + 1) * w + x]; if (!up || !dn) { x = e; continue; }
    const t = o.tiles[y * w + (wall(x - 1) ? x - 1 : e + 1)], fits = s => { for (let X = x + s; X <= e + s; X++) { if (X < 0 || X >= w) return false; const i = y * w + X; if (!(X >= x && X <= e) && (o.tiles[i] !== t || keep.has(i) || door.has(i))) return false; if (A[i - w] !== up || A[i + w] !== dn || o.tiles[i - w] || o.tiles[i + w]) return false; } for (let X = Math.min(x, x + s); X <= Math.max(e, e + s); X++) if (!(X >= x && X <= e) && o.tiles[y * w + X] !== t) return false; return true; };
    const S = [-3, -2, -1, 1, 2, 3].filter(fits); if (S.length && r() < 0.8) {
      const s = S[Math.floor(r() * S.length)]; for (let X = x; X <= e; X++) o.tiles[y * w + X] = t; for (let X = x + s; X <= e + s; X++) o.tiles[y * w + X] = 0;
      if (isDoor) o.doors.forEach((d, k) => { if (q.doors[k].y === y && q.doors[k].x >= x && q.doors[k].x <= e) d.x = q.doors[k].x + s; });
      break; // one per row
    }
    x = e;
  }
  return o;
}
function varyRich(p, r, move) {
  let q = Object.assign({}, p); for (const k of PTS.concat(IXS, ['plats'])) q[k] = (p[k] || []).slice(); q.spawns = [p.spawns[0]];
  if (move) {
    for (let k = 0; k < 3; k++) { if (r() < 0.75) q = restretch(q, r); if (r() < 0.75) q = swapXY(restretch(swapXY(q), r)); }
    q = slideGaps(q, r); q = swapXY(slideGaps(swapXY(q), r));
    const { w, h } = q, at = o => o.y * w + o.x, A = areas(q), used = new Set(), n = i => { let c = 0; const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j < 0 || j >= w * h || A[j] !== A[i]) c++; return c; };
    for (const k of PTS) for (const o of q[k]) used.add(at(o)); for (const i of q.mud) used.add(i); used.add(at(q.spawns[0]));
    const lane = (x, y) => q.drones.some(d => d.axis === 'v' ? d.x === x : d.y === y);
    // the zone slides as one piece
    { const zx = Math.floor(r() * 5) - 2, zy = Math.floor(r() * 3) - 1, old = new Set(q.zone), Z = q.zone.map(i => { const x = i % w + zx, y = ((i / w) | 0) + zy; return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; }); if (Z.length && Z.every((j, k) => j >= 0 && A[j] && A[j] === A[q.zone[k]] && (old.has(j) || !used.has(j)))) q.zone = Z; }
    const goal = new Set(q.zone);
    const mv = (o, R, ok) => { const i0 = at(o), a = A[i0]; if (!a) return o; for (let k = 0; k < 40; k++) { const x = o.x + Math.floor(r() * (2 * R + 1)) - R, y = o.y + Math.floor(r() * (2 * R + 1)) - R; if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (A[j] !== a || (j !== i0 && used.has(j)) || (goal.has(j) && !goal.has(i0)) || (ok && !ok(j, i0, x, y))) continue; used.delete(i0); used.add(j); return Object.assign({}, o, { x, y }); } return o; };
    const room = (j, i0) => n(j) <= n(i0); // never tucked in tighter than it was, so it can still be pushed
    const clear = j => { const x = j % w, y = (j / w) | 0; if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (A[j + a * w + b] !== A[j]) return false; return true; };
    q.boxes = q.boxes.map(o => mv(o, 3, o.cargo && clear(at(o)) ? j => clear(j) : room));
    q.ramps = q.ramps.map(o => n(at(o)) ? o : mv(o, 2, (j, i0) => !n(j))); // a ramp set against something stays there
    for (const k of ['coins', 'keys', 'plates', 'levers', 'teles', 'targets', 'gates']) q[k] = q[k].map(o => mv(o, 3, k === 'coins' ? null : room));
    q.spawns = [mv(q.spawns[0], 3, (j, i0, x, y) => !lane(x, y) || lane(q.spawns[0].x, q.spawns[0].y))];
    // drones start somewhere else along the line they fly
    q.drones = q.drones.map(d => { const v = d.axis === 'v', free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && q.tiles[y * w + x] === q.tiles[at(d)]; const k = Math.floor(r() * 7) - 3, s = Math.sign(k); let x = d.x, y = d.y; for (let m = 0; m < Math.abs(k); m++) { const a = x + (v ? 0 : s), b = y + (v ? s : 0); if (!free(a, b) || q.doors.some(o => o.x === a && o.y === b)) break; x = a; y = b; } return Object.assign({}, d, { x, y }); });
    if (q.drones.some(d => at(d) === at(q.spawns[0]))) return null;
  }
  if (r() < 0.5) q = flipX(q); if (r() < 0.5) q = flipY(q); if (r() < 0.5) q = swapXY(q);
  const s = q.spawns[0]; q.spawns = [s, s, s].map(o => ({ x: o.x, y: o.y }));
  return Object.assign({}, p, q, { mem: null, best: null, best0: null, vary: null });
}
const varyKey = q => JSON.stringify([q.w, q.h, q.tiles, q.zone, q.boxes, q.coins, q.spawns[0]].concat(RICH.map(k => q[k] || [])));
/* the level's variations as playable puzzles, or null when it has none */
SL.variations = function (p) {
  if (!p.vary || !p.vary.on || SL.varyWhy(p) || !p.spawns[0]) return null;
  const rich = isRich(p), f = rich ? null : varyFacts(p), out = [], seen = new Set([varyKey(p)]);
  p.vary.seeds.forEach((sd, si) => {
    const r = SL.mulberry(sd); let q = null;
    for (let k = 0; k < 340 && !q; k++) { // unusual levels that can't be rearranged safely just get flipped or turned
      const c = (rich ? varyRich : varyOnce)(p, r, k < 300); if (!c || seen.has(varyKey(c))) continue;
      if (rich) { if (k < 300 && SL.validate(c).length) continue; q = c; continue; }
      if (k < 300) { const g = varyFacts(c); if (!g.ok || g.needsBox !== f.needsBox || g.far < 0.65 * f.far || g.far > 1.5 * f.far + 2) continue; } // same kind of level, about as long a route
      q = c;
    }
    if (q) { seen.add(varyKey(q)); q.varySeed = si; out.push(q); }
  });
  return out.length ? out : null;
};

SL.validate = function (pz) {
  const issues = [];
  if (pz.spawns.filter(Boolean).length < 3) issues.push('Place all three start points (A, B, C).');
  if ((pz.goal === 'reach' || pz.goal === 'deliver') && !pz.zone.length) issues.push('Paint a goal zone.');
  if (pz.goal === 'deliver' && !pz.boxes.some(b => b.cargo)) issues.push('Add at least one cargo box.');
  if (pz.goal === 'collect' && !pz.coins.length) issues.push('Add some coins.');
  if (pz.goal === 'horde') {
    const H = Object.assign({}, SL.HORDE, pz.horde), g = pz.gun || {}, last = (H.first + (H.rounds - 1) * H.more) * H.hp, have = g.spare === -1 ? Infinity : ((g.mag || 6) + (g.spare == null ? 18 : g.spare)) * (SL.effectiveMode(pz) === 'race' ? 1 : 3), G0 = pz.gates || [];
    if (!G0.length) issues.push('Add at least one enemy gate.'); if (!pz.tools.shoot) issues.push('Turn on Shoot in the tools, or nobody can fight back.');
    const SP = pz.shops || [], team = SL.effectiveMode(pz) === 'race' ? 1 : 3, all = Math.round(SL.hordeSize(H) * H.hp * (H.kinds ? 1.3 : 1)) + (H.boss ? Math.floor(H.rounds / H.boss) * 14 * H.hp : 0);
    if (H.refill === false && H.win !== 'hold' && g.spare !== -1) { if (all > have && !SP.some(q => (q.kind || 'ammo') === 'ammo')) issues.push(`Not enough bullets: the horde takes ${all} hits, there are only ${have} bullets, and there's nowhere to buy more.`); }
    else if (last > have && H.win !== 'hold') issues.push(`Not enough bullets: the last round takes ${last} hits and there are only ${have} bullets a round.`);
    if (G0.length && pz.spawns.filter(Boolean).some(s => G0.some(q => Math.hypot(q.x - s.x, q.y - s.y) < 3))) issues.push('An enemy gate is too close to a start point. Leave at least 3 cells.');
    if (G0.length && pz.spawns[0]) { const F = dijkstra(pz.w, pz.h, [pz.spawns[0].y * pz.w + pz.spawns[0].x], i => pz.tiles[i] >= 3 || (pz.pits || []).includes(i) ? Infinity : 1); if (G0.some(q => F[q.y * pz.w + q.x] === Infinity)) issues.push('Enemies can’t get out of one of the gates. Big walls and pits stop them.'); }
  }
  if (pz.goal === 'shoot') {
    const T = pz.targets || [], hits = T.reduce((n, q) => n + (q.hp || 1), 0), g = pz.gun || {}, have = g.spare === -1 ? Infinity : ((g.mag || 6) + (g.spare == null ? 18 : g.spare)) * (SL.effectiveMode(pz) === 'race' ? 1 : 3);
    if (!T.length) issues.push('Add at least one target.'); if (!pz.tools.shoot) issues.push('Turn on Shoot in the tools, or nobody can hit the targets.');
    if (hits > have) issues.push(`Not enough bullets: the targets take ${hits} hits and there are only ${have} bullets.`);
  }
  if (pz.goal === 'collect' && pz.coins.length) {
    // trace where an AI can stand: jumping climbs one level (floor → low wall → wall); a ramp, or a box/built block plus jumping, gives a step up from the floor
    const t = pz.tools, W = pz.w, H = pz.h, step = t.jump ? 1 : 0;
    const boost = (pz.ramps.length || ((pz.boxes.length || (t.build && pz.buildBlocks > 0)) && t.jump)) ? 1 : 0;
    const seen = new Uint8Array(W * H), q = [], tl = teleLinks(pz);
    pz.spawns.filter(Boolean).forEach(sp => { const i = sp.y * W + sp.x; if (!seen[i]) { seen[i] = 1; q.push(i); } });
    while (q.length) {
      const i = q.pop(), x = i % W, y = (i / W) | 0, h = pz.tiles[i], up = h + step + (h === 0 ? boost : 0);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx; if (!seen[j] && pz.tiles[j] <= Math.min(2, up)) { seen[j] = 1; q.push(j); }
      }
      const tj = tl ? tl[i] : -1; if (tj >= 0 && !seen[tj]) { seen[tj] = 1; q.push(tj); }
    }
    // a bridge deck is reachable if a connected bridge cell touches a reachable wall top, or a low wall / box to jump from
    const br = new Set(pz.bridges || []), deckOK = new Set();
    for (const b0 of br) {
      if (deckOK.has(b0)) continue;
      const grp = [b0], gs = new Set(grp); for (let k = 0; k < grp.length; k++) { const u = grp[k]; for (const v of [u - 1, u + 1, u - W, u + W]) if (br.has(v) && !gs.has(v) && Math.abs((v % W) - (u % W)) <= 1) { gs.add(v); grp.push(v); } }
      const ok = grp.some(u => [u - 1, u + 1, u - W, u + W].some(v => v >= 0 && v < W * H && Math.abs((v % W) - (u % W)) <= 1 && !br.has(v) && seen[v] && (pz.tiles[v] === 2 || ((pz.tiles[v] === 1 || pz.boxes.length) && t.jump))));
      if (ok) grp.forEach(u => deckOK.add(u));
    }
    const stuck = pz.coins.filter(c => br.has(c.y * W + c.x) ? !deckOK.has(c.y * W + c.x) : !seen[c.y * W + c.x]);
    if (stuck.length) {
      const hi = stuck.some(c => pz.tiles[c.y * W + c.x] === 2), lo = stuck.some(c => pz.tiles[c.y * W + c.x] === 1);
      issues.push(`${stuck.length === 1 ? 'A coin' : stuck.length + ' coins'} can't be reached.${hi ? ' A wall coin needs jumping plus a low wall, box, ramp or building blocks to climb from.' : lo ? ' A low-wall coin needs jumping or a ramp.' : ' Something walls it off.'}`);
    }
  }
  for (let ch = 1; ch <= 3; ch++) {
    const L = 'ABC'[ch - 1], nT = (pz.teles || []).filter(t => t.ch === ch).length, lockN = pz.doors.filter(d => d.lock && d.ch === ch).length;
    if (nT && nT !== 2) issues.push(`Teleporter ${L} needs exactly two pads (it has ${nT}).`);
    if (lockN && !(pz.keys || []).some(k => k.ch === ch)) issues.push(`Locked door ${L} has no key.`);
  }
  if (SL.effectiveMode(pz) === 'race') {
    if (pz.boxes.some(b => b.heavy)) issues.push('Heavy boxes need two AIs pushing together, so they can’t move in a race. Use Shared arena or Teams.');
    if ((pz.levers || []).some(l => l.two)) issues.push('Two-person levers can’t be pulled in a race, where each AI is alone. Use Shared arena or Teams.');
  }
  if (pz.goal === 'survive' && !pz.drones.length) issues.push('Add at least one drone to survive.');
  if (pz.goal === 'hide') {
    if (!pz.roles.includes('seeker') || !pz.roles.includes('hider')) issues.push('Pick at least one seeker and one hider.');
  }
  return issues;
};
SL.effectiveMode = pz => (pz.goal === 'tag' || pz.goal === 'hide') ? 'teams' : pz.mode;
/* team puzzles (shared, not tag/hide) use each AI's team brain; everything else uses its solo brain */
SL.isTeamPz = pz => SL.effectiveMode(pz) === 'shared';

})(typeof window !== 'undefined' ? window : globalThis);
