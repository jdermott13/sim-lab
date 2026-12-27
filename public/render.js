/* Sim Lab — blueprint renderer for worlds, the editor and thumbnails. */
(function (G) {
'use strict';
const SL = G.SL = G.SL || {};
const LINE = '143,208,255';
const CH = ['', '#5ee6ff', '#ff8bd8', '#c9a0ff'];
SL.CH_COLORS = CH;
SL.CH_NAMES = ['', 'A', 'B', 'C'];
const BG = '#0a2340';

function lerp(a, b, f) { return a + (b - a) * f; }
const AMBER = '#ffd166';
/* a little clock ring: full circle outline, filled wedge = how far through its cycle it is (static in the editor) */
function timerRing(ctx, x, y, r, tm, tt, on) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,35,64,.9)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.2; ctx.stroke();
  if (tt != null) {
    const P = (+tm.on || 0) + (+tm.off || 0) || 1, ph = ((((tt * SL.DT + (+tm.start || 0)) % P) + P) % P) / P;
    ctx.fillStyle = on ? AMBER : 'rgba(255,209,102,.4)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r - 1.5, -Math.PI / 2, -Math.PI / 2 + ph * 2 * Math.PI); ctx.closePath(); ctx.fill();
  } else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * .7); ctx.moveTo(x, y); ctx.lineTo(x + r * .5, y); ctx.stroke(); }
  ctx.restore();
}
SL.timerRing = timerRing;
/* bridge decks: drawn over whatever is underneath (see-through), with rails along the open sides */
function drawBridges(ctx, W, c) {
  const B = W.bridge; if (!B) return;
  const w = W.w, h = W.h;
  for (let i = 0; i < w * h; i++) {
    if (!B[i]) continue;
    const cx = i % w, cy = (i / w) | 0, x = cx * c, y = cy * c;
    const nb = (dx, dy) => { const X = cx + dx, Y = cy + dy; return X >= 0 && Y >= 0 && X < w && Y < h && B[Y * w + X]; };
    const horiz = nb(1, 0) || nb(-1, 0) || !(nb(0, 1) || nb(0, -1));
    ctx.fillStyle = 'rgba(150,190,230,.42)'; ctx.fillRect(x, y, c, c);
    ctx.strokeStyle = 'rgba(234,244,255,.45)'; ctx.lineWidth = 1;
    for (let k = 1; k < 4; k++) { ctx.beginPath(); if (horiz) { ctx.moveTo(x + k * c / 4, y + 2); ctx.lineTo(x + k * c / 4, y + c - 2); } else { ctx.moveTo(x + 2, y + k * c / 4); ctx.lineTo(x + c - 2, y + k * c / 4); } ctx.stroke(); }
    ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = 2;
    const rail = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    if (horiz) { rail(x, y + 1, x + c, y + 1); rail(x, y + c - 1, x + c, y + c - 1); }
    else { rail(x + 1, y, x + 1, y + c); rail(x + c - 1, y, x + c - 1, y + c); }
  }
}
SL.drawBridges = drawBridges;
function drawHole(ctx, x, y, c) {
  ctx.fillStyle = '#01070f'; ctx.fillRect(x, y, c, c);
  const g = ctx.createLinearGradient(x, y, x, y + c); g.addColorStop(0, 'rgba(255,77,109,.18)'); g.addColorStop(.35, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(x, y, c, c);
  ctx.strokeStyle = 'rgba(255,77,109,.55)'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.strokeRect(x + .5, y + .5, c - 1, c - 1); ctx.setLineDash([]);
}

const PINGC = ['#7fe3ff', '#ffb86b', '#e58bff'];
SL.PING_COLORS = PINGC;
/* belts, mud, teleporters: flat on the floor, under everything else */
function drawFloor(ctx, W, c, t) {
  const w = W.w, n = w * W.h;
  if (W.mud) for (let i = 0; i < n; i++) if (W.mud[i]) {
    const x = (i % w) * c, y = Math.floor(i / w) * c;
    ctx.fillStyle = 'rgba(150,104,62,.42)'; ctx.fillRect(x, y, c, c);
    ctx.strokeStyle = 'rgba(214,164,112,.75)'; ctx.lineWidth = 1.2;
    for (const [q, k] of [[.3, .12], [.68, .42]]) { ctx.beginPath(); ctx.moveTo(x + c * k, y + c * q); ctx.quadraticCurveTo(x + c * (k + .11), y + c * (q - .12), x + c * (k + .22), y + c * q); ctx.quadraticCurveTo(x + c * (k + .33), y + c * (q + .12), x + c * (k + .44), y + c * q); ctx.stroke(); }
  }
  if (W.belt) for (let i = 0; i < n; i++) if (W.belt[i] >= 0) {
    const x = (i % w) * c, y = Math.floor(i / w) * c, d = SL.DIRS[W.belt[i]], ph = W.editor ? 0 : ((W.t || 0) * SL.DT * 1.5) % .5;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, c, c); ctx.clip();
    ctx.fillStyle = 'rgba(120,150,190,.22)'; ctx.fillRect(x, y, c, c);
    ctx.translate(x + c / 2, y + c / 2); ctx.rotate(Math.atan2(d[1], d[0]));
    ctx.strokeStyle = 'rgba(200,222,250,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-c / 2, -c * .46); ctx.lineTo(c / 2, -c * .46); ctx.moveTo(-c / 2, c * .46); ctx.lineTo(c / 2, c * .46); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,222,250,.9)'; ctx.lineWidth = 1.8;
    for (let k = -1; k < 2; k++) { const q = (k * .5 + ph) * c; ctx.beginPath(); ctx.moveTo(q - c * .1, -c * .22); ctx.lineTo(q + c * .08, 0); ctx.lineTo(q - c * .1, c * .22); ctx.stroke(); }
    ctx.restore();
  }
  for (const q of (W.teles || [])) {
    const x = (q.x + .5) * c, y = (q.y + .5) * c, col = CH[q.ch];
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.fillStyle = col; ctx.globalAlpha = .16; ctx.beginPath(); ctx.arc(x, y, c * .44, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    for (let k = 0; k < 3; k++) { const a = t * 1.6 + k * 2.09; ctx.beginPath(); ctx.arc(x, y, c * (.42 - k * .1), a, a + 3.6); ctx.stroke(); }
    ctx.restore(); letter(ctx, SL.CH_NAMES[q.ch], x, y, c, '#fff');
  }
}
function letter(ctx, txt, x, y, c, col) { ctx.fillStyle = col; ctx.font = `700 ${Math.max(8, c * .26)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + 1); ctx.textBaseline = 'alphabetic'; }
/* a key shape centred at x,y */
function keyShape(ctx, x, y, s, col) {
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.6, s * .22); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x - s * .45, y, s * .36, 0, 7); ctx.moveTo(x - s * .08, y); ctx.lineTo(x + s * .85, y); ctx.moveTo(x + s * .8, y); ctx.lineTo(x + s * .8, y + s * .36); ctx.moveTo(x + s * .48, y); ctx.lineTo(x + s * .48, y + s * .3); ctx.stroke(); ctx.restore();
}
SL.keyShape = keyShape;
function drawLevers(ctx, W, c) {
  for (const l of (W.levers || [])) {
    const x = l.x * c, y = l.y * c, col = CH[l.ch], tip = l.on ? .26 : -.26;
    ctx.save(); ctx.fillStyle = 'rgba(8,28,52,.95)'; ctx.strokeStyle = col; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.rect(x - c * .3, y + c * .08, c * .6, c * .24); ctx.fill(); ctx.stroke();
    ctx.lineWidth = Math.max(2, c * .1); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y + c * .1); ctx.lineTo(x + c * tip, y - c * .26); ctx.stroke();
    ctx.fillStyle = l.on ? '#fff' : col; ctx.beginPath(); ctx.arc(x + c * tip, y - c * .28, c * .1, 0, 7); ctx.fill();
    ctx.restore(); letter(ctx, SL.CH_NAMES[l.ch] + (l.two ? ' ×2' : ''), x, y + c * .4, c * .8, col);
  }
}
function drawKeys(ctx, W, c, t) {
  for (const k of (W.keys || [])) if (k.by < 0 && !k.used) { keyShape(ctx, k.x * c, k.y * c + Math.sin(t * 3 + k.i) * c * .04, c * .34, CH[k.ch]); }
}

function drawTiles(ctx, W, c, t) {
  const w = W.w, h = W.h;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, w * c, h * c);
  // grid
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x++) { ctx.strokeStyle = `rgba(${LINE},${x % 4 === 0 ? .2 : .08})`; ctx.beginPath(); ctx.moveTo(x * c + .5, 0); ctx.lineTo(x * c + .5, h * c); ctx.stroke(); }
  for (let y = 0; y <= h; y++) { ctx.strokeStyle = `rgba(${LINE},${y % 4 === 0 ? .2 : .08})`; ctx.beginPath(); ctx.moveTo(0, y * c + .5); ctx.lineTo(w * c, y * c + .5); ctx.stroke(); }
  // zone
  ctx.fillStyle = 'rgba(110,255,180,.10)';
  for (let i = 0; i < w * h; i++) if (W.zone[i]) ctx.fillRect((i % w) * c, Math.floor(i / w) * c, c, c);
  ctx.strokeStyle = 'rgba(110,255,180,.85)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < w * h; i++) {
    if (!W.zone[i]) continue;
    const x = i % w, y = Math.floor(i / w), z = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && W.zone[yy * w + xx];
    if (!z(x, y - 1)) { ctx.moveTo(x * c, y * c + 1); ctx.lineTo(x * c + c, y * c + 1); }
    if (!z(x, y + 1)) { ctx.moveTo(x * c, y * c + c - 1); ctx.lineTo(x * c + c, y * c + c - 1); }
    if (!z(x - 1, y)) { ctx.moveTo(x * c + 1, y * c); ctx.lineTo(x * c + 1, y * c + c); }
    if (!z(x + 1, y)) { ctx.moveTo(x * c + c - 1, y * c); ctx.lineTo(x * c + c - 1, y * c + c); }
  }
  ctx.stroke(); ctx.setLineDash([]);
  drawFloor(ctx, W, c, t);
  // pits and trapdoors
  if (W.pit) for (let i = 0; i < w * h; i++) {
    const tr = W.trapAt[i] ? W.traps[W.trapAt[i] - 1] : null;
    if (!W.pit[i] && !tr) continue;
    const x = (i % w) * c, y = Math.floor(i / w) * c;
    if (W.filled[i]) { // a box dropped in: now floor
      ctx.strokeStyle = 'rgba(234,244,255,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 3, y + 3, c - 6, c - 6);
      ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + c - 3, y + c - 3); ctx.moveTo(x + c - 3, y + 3); ctx.lineTo(x + 3, y + c - 3); ctx.stroke();
      continue;
    }
    if (W.pit[i] || (tr && tr.open)) drawHole(ctx, x, y, c);
    if (tr) {
      ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5;
      if (tr.open) { ctx.fillStyle = 'rgba(255,209,102,.5)'; ctx.fillRect(x, y, c * .12, c); ctx.fillRect(x + c * .88, y, c * .12, c); }
      else { ctx.fillStyle = 'rgba(255,209,102,.12)'; ctx.fillRect(x + 1, y + 1, c - 2, c - 2); ctx.strokeRect(x + 2, y + 2, c - 4, c - 4); ctx.beginPath(); ctx.moveTo(x + c / 2, y + 3); ctx.lineTo(x + c / 2, y + c - 3); ctx.stroke(); }
    }
  }
  // plates
  for (let i = 0; i < w * h; i++) {
    const ch = W.plate[i]; if (!ch) continue;
    const x = (i % w + .5) * c, y = (Math.floor(i / w) + .5) * c;
    ctx.strokeStyle = CH[ch]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, c * .32, 0, 7); ctx.stroke();
    ctx.globalAlpha = W.open[ch] ? .6 : .15; ctx.fillStyle = CH[ch]; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, y, c * .12, 0, 7); ctx.fillStyle = CH[ch]; ctx.fill();
  }
  // walls
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) * c, y = Math.floor(i / w) * c, b = W.base[i], d = W.door[i];
    if (d) {
      if (W.dopen ? W.dopen[i] : W.open[d]) { ctx.strokeStyle = CH[d]; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeRect(x + 2, y + 2, c - 4, c - 4); ctx.setLineDash([]); }
      else {
        ctx.fillStyle = CH[d]; ctx.globalAlpha = .28; ctx.fillRect(x, y, c, c); ctx.globalAlpha = 1;
        ctx.strokeStyle = CH[d]; ctx.lineWidth = 2;
        for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + k * c / 4, y + 2); ctx.lineTo(x + k * c / 4, y + c - 2); ctx.stroke(); }
        ctx.strokeRect(x + 1, y + 1, c - 2, c - 2);
        if (W.lock && W.lock[i]) { // locked: a padlock with its letter
          const px = x + c / 2, py = y + c * .56, q = c * .2;
          ctx.fillStyle = BG; ctx.fillRect(px - q * 1.3, py - q * 2, q * 2.6, q * 3.3); ctx.strokeStyle = CH[d]; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(px, py - q * .55, q * .72, Math.PI, 0); ctx.stroke(); ctx.fillStyle = CH[d]; ctx.fillRect(px - q, py - q * .5, q * 2, q * 1.6); letter(ctx, SL.CH_NAMES[d], px, py + q * .25, c * .75, BG);
        }
      }
      continue;
    }
    if (b >= 1) {
      const a = b === 1 ? .16 : b === 2 ? .34 : .66;
      ctx.fillStyle = `rgba(${LINE},${a})`; ctx.fillRect(x, y, c, c);
      ctx.strokeStyle = `rgba(${LINE},.9)`; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, c - 1, c - 1);
      if (b < 3) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, c, c); ctx.clip();
        ctx.strokeStyle = `rgba(${LINE},.55)`; ctx.lineWidth = 1;
        const step = b === 1 ? c / 2 : c / 4;
        for (let k = -c; k < c * 2; k += step) { ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + c, y + c); ctx.stroke(); }
        if (b === 2) for (let k = -c; k < c * 2; k += step) { ctx.beginPath(); ctx.moveTo(x + k + c, y); ctx.lineTo(x + k, y + c); ctx.stroke(); }
        ctx.restore();
      }
    }
    if (W.built[i] >= 0) {
      ctx.fillStyle = 'rgba(234,244,255,.22)'; ctx.fillRect(x + 1, y + 1, c - 2, c - 2);
      ctx.strokeStyle = '#eaf4ff'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 2, y + 2, c - 4, c - 4);
      const ag = W.agents && W.agents[W.built[i]];
      if (ag) { ctx.fillStyle = SL.COLORS[ag.slot]; ctx.beginPath(); ctx.arc(x + c / 2, y + c / 2, c * .1, 0, 7); ctx.fill(); }
    }
  }
  const tt = W.editor ? null : W.t, rr = Math.max(4, c * .16);
  for (const d of (W.doorList || [])) if (d.tm) timerRing(ctx, (d.x + .82) * c, (d.y + .18) * c, rr, d.tm, tt, W.dopen[d.i]);
  for (const q of (W.traps || [])) if (!W.filled[q.i]) timerRing(ctx, (q.x + .82) * c, (q.y + .18) * c, rr, q.tm, tt, q.open);
}
function drawPlats(ctx, W, c, f, tt) {
  for (const p of (W.plats || [])) {
    const x = lerp(p.px ?? p.x, p.x, f) * c, y = lerp(p.py ?? p.y, p.y, f) * c, s = c * .47;
    if (p.raised) {
      ctx.fillStyle = 'rgba(0,8,20,.45)'; ctx.fillRect(x - s + c * .06, y - s + c * .08, s * 2, s * 2);
      ctx.fillStyle = 'rgba(64,48,10,.95)'; ctx.fillRect(x - s, y - s, s * 2, s * 2);
      ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.strokeRect(x - s, y - s, s * 2, s * 2); ctx.lineWidth = 1; ctx.strokeRect(x - s * .6, y - s * .6, s * 1.2, s * 1.2);
    } else {
      ctx.fillStyle = 'rgba(255,209,102,.16)'; ctx.fillRect(x - s, y - s, s * 2, s * 2);
      ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.strokeRect(x - s, y - s, s * 2, s * 2);
      ctx.lineWidth = 1; ctx.globalAlpha *= .7; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x - s + k * s / 2, y - s + 2); ctx.lineTo(x - s + k * s / 2, y + s - 2); ctx.stroke(); } ctx.globalAlpha /= .7;
    }
    if (p.tm) timerRing(ctx, x + s * .62, y - s * .62, Math.max(4, c * .14), p.tm, tt, SL.timerOn(p.tm, tt || 0));
  }
}

const AMMO = '#ffb454';
/* targets: a bullseye per target, with a pip per hit it still takes; hit ones flash */
function drawTargets(ctx, W, c, f) {
  for (const q of (W.targets || [])) {
    if (q.hp <= 0) continue; const x = lerp(q.px ?? q.x, q.x, f) * c, y = lerp(q.py ?? q.y, q.y, f) * c, hot = W.t != null && W.t - q.hitT < 4;
    [[.4, AMMO], [.27, '#fff5e6'], [.14, hot ? '#ffffff' : '#ff6b3d']].forEach(([r, col]) => { ctx.fillStyle = hot ? '#ffffff' : col; ctx.beginPath(); ctx.arc(x, y, c * r, 0, 7); ctx.fill(); });
    if (q.hp0 > 1) for (let k = 0; k < q.hp0; k++) { ctx.fillStyle = k < q.hp ? AMMO : 'rgba(255,180,84,.25)'; ctx.fillRect(x + (k - q.hp0 / 2) * c * .22 + 1, y + c * .46, c * .18, Math.max(2, c * .08)); }
  }
}
const FOE = '#c08bff', WOOD = '#d9a066';
/* barricades: a frame across the opening with a plank per board left; a fresh or just-broken plank flashes */
function drawBars(ctx, W, c, all) {
  const w = W.w, h = W.h, solid = (x, y) => x < 0 || y < 0 || x >= w || y >= h || W.base[y * w + x] >= 2;
  (W.bars || []).forEach((b, k) => {
    const x = b.x * c, y = b.y * c, flat = solid(b.x - 1, b.y) || solid(b.x + 1, b.y); ctx.save(); ctx.translate(x + c / 2, y + c / 2); if (!flat) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = 'rgba(217,160,102,.14)'; ctx.fillRect(-c / 2, -c * .34, c, c * .68); ctx.fillStyle = '#8a6238'; ctx.fillRect(-c / 2, -c * .38, c * .1, c * .76); ctx.fillRect(c * .4, -c * .38, c * .1, c * .76);
    const hot = W.t != null && (W.t - (b.hit || -99) < 4 || W.t - b.at < 4), th = Math.min(c * .2, c * .68 / b.max);
    for (let q = 0; q < b.n; q++) { ctx.save(); ctx.translate(0, -c * .34 + (q + .5) * c * .68 / b.max); ctx.rotate((q % 2 ? 1 : -1) * .05); ctx.fillStyle = hot && q === b.n - 1 ? '#fff' : WOOD; ctx.fillRect(-c * .47, -th * .4, c * .94, th * .8); ctx.restore(); }
    ctx.restore();
    if (all) all.forEach((v, s) => { ctx.fillStyle = SL.COLORS[v.agents[0].slot]; for (let q = 0; q < v.bars[k].n; q++) ctx.fillRect(x + 2 + q * c * .2, y + c - 3 - (s + 1) * 4, c * .16, 3); }); // races: boards left in each AI's own copy
  });
}
/* gates enemies come out of */
function drawGates(ctx, W, c, t) {
  for (const g of (W.gates || [])) { const x = g.x * c, y = g.y * c; ctx.save(); ctx.fillStyle = 'rgba(120,60,200,.28)'; ctx.beginPath(); ctx.arc(x, y, c * .46, 0, 7); ctx.fill(); ctx.strokeStyle = FOE; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { const q = t * 1.5 + k * 2.1; ctx.beginPath(); ctx.arc(x, y, c * (.16 + k * .13), q, q + 3.6); ctx.stroke(); } ctx.restore(); }
}
/* enemies: arms out toward where they're going, flashing when hit, slower-looking when stunned */
function drawFoes(ctx, W, c, f, ring) {
  for (const e of (W.foes || [])) {
    const x = lerp(e.px, e.x, f) * c, y = lerp(e.py, e.y, f) * c, up = e.elev || 0, r = Math.max(SL.VB ? 4 : 0, c * (e.kind === 'boss' ? .68 : e.kind === 'big' ? .42 : e.kind === 'fast' ? .23 : .29)) * (1 + .12 * up); if (e.vx || e.vy) e.face = Math.atan2(e.vy, e.vx); const g = e.face ?? 0, hot = W.t - e.hitT < 4;
    ctx.fillStyle = 'rgba(0,8,20,.45)'; ctx.beginPath(); ctx.ellipse(x + up * c * .07, y + r * .2 + up * c * .1, r, r * .8, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = hot ? '#fff' : FOE; ctx.lineWidth = Math.max(2.5, c * .11); ctx.lineCap = 'round';
    for (const s of [-1, 1]) { const ax = Math.cos(g + s * .75) * r * .8, ay = Math.sin(g + s * .75) * r * .8, sw = Math.sin((W.t + f) * .5 + e.id + s) * .12; ctx.beginPath(); ctx.moveTo(x + ax, y + ay); ctx.lineTo(x + ax + Math.cos(g + sw) * r * .9, y + ay + Math.sin(g + sw) * r * .9); ctx.stroke(); }
    ctx.fillStyle = hot ? '#ffffff' : e.kind === 'boss' ? (e.mad ? '#a3174a' : '#3d1f73') : e.kind === 'big' ? '#5d3a9c' : e.kind === 'fast' ? '#c46be8' : '#8d5bd6'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.strokeStyle = ring || BG; ctx.lineWidth = 2; ctx.stroke();
    for (const s of [-1, 1]) { ctx.fillStyle = '#ffe45e'; ctx.beginPath(); ctx.arc(x + Math.cos(g + s * .5) * r * .55, y + Math.sin(g + s * .5) * r * .55, r * .17, 0, 7); ctx.fill(); }
    if (e.kind === 'boss') { ctx.fillStyle = '#ffe45e'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + Math.cos(g + s * .5) * r * .8, y + Math.sin(g + s * .5) * r * .8); ctx.lineTo(x + Math.cos(g + s * .35) * r * 1.5, y + Math.sin(g + s * .35) * r * 1.5); ctx.lineTo(x + Math.cos(g + s * .85) * r * .9, y + Math.sin(g + s * .85) * r * .9); ctx.fill(); } ctx.fillStyle = 'rgba(6,20,40,.8)'; ctx.fillRect(x - c, y - r - c * .3, 2 * c, Math.max(4, c * .16)); ctx.fillStyle = FOE; ctx.fillRect(x - c, y - r - c * .3, 2 * c * e.hp / e.hp0, Math.max(4, c * .16)); }
    else if (e.hp0 > 1) for (let k = 0; k < e.hp0; k++) { ctx.fillStyle = k < e.hp ? FOE : 'rgba(192,139,255,.25)'; ctx.fillRect(x + (k - e.hp0 / 2) * c * .18 + 1, y - r - c * .14, c * .14, Math.max(2, c * .08)); }
  }
}
/* buy spots: a pad with a picture and its price; a paid door is a barrier with a price on it */
const COIN = '#ffd84d';
function drawShops(ctx, W, c) {
  for (const q of (W.shops || [])) {
    const x = (q.x + .5) * c, y = (q.y + .5) * c, can = W.pts >= q.cost, fresh = W.t != null && W.t - q.at < 8; if (q.kind === 'door' && q.open) continue; ctx.save();
    ctx.globalAlpha = can || W.editor || W.t == null ? 1 : .6;
    if (q.kind === 'door') { ctx.fillStyle = '#5a4a1c'; ctx.fillRect(q.x * c + 1, q.y * c + 1, c - 2, c - 2); ctx.strokeStyle = COIN; ctx.lineWidth = 2; ctx.strokeRect(q.x * c + 2, q.y * c + 2, c - 4, c - 4); ctx.beginPath(); for (let k = 1; k < 3; k++) { ctx.moveTo(q.x * c + 3, (q.y + k / 3) * c); ctx.lineTo((q.x + 1) * c - 3, (q.y + k / 3) * c); } ctx.globalAlpha *= .5; ctx.stroke(); ctx.globalAlpha = can || W.editor ? 1 : .6; }
    else {
      ctx.fillStyle = fresh ? 'rgba(255,255,255,.7)' : 'rgba(255,216,77,.14)'; ctx.fillRect(q.x * c + 2, q.y * c + 2, c - 4, c - 4); ctx.strokeStyle = COIN; ctx.lineWidth = 1.8; ctx.strokeRect(q.x * c + 2, q.y * c + 2, c - 4, c - 4);
      if (q.kind === 'ammo') { ctx.fillStyle = COIN; for (let k = -1; k < 2; k++) { const bx = x + k * c * .2; ctx.fillRect(bx - c * .06, y - c * .2, c * .12, c * .26); ctx.beginPath(); ctx.arc(bx, y - c * .2, c * .06, Math.PI, 0); ctx.fill(); } }
      else if (q.kind === 'armor') { ctx.fillStyle = COIN; ctx.beginPath(); ctx.moveTo(x, y + c * .16); ctx.bezierCurveTo(x - c * .5, y - c * .1, x - c * .22, y - c * .42, x, y - c * .2); ctx.bezierCurveTo(x + c * .22, y - c * .42, x + c * .5, y - c * .1, x, y + c * .16); ctx.fill(); }
      else if (SL.WEAPONS[q.kind]) { ctx.fillStyle = COIN; const L = q.kind === 'rifle' ? .84 : .68; ctx.fillRect(x - c * L / 2, y - c * .19, c * L, c * (q.kind === 'shot' ? .15 : .1)); ctx.fillRect(x - c * L / 2, y - c * .12, c * .15, c * .2); if (q.kind === 'rapid') ctx.fillRect(x, y - c * .1, c * .13, c * .24); if (q.kind === 'rifle') ctx.fillRect(x - c * .1, y - c * .3, c * .24, c * .07); if (q.kind === 'shot') ctx.fillRect(x + c * .02, y - c * .05, c * .2, c * .07); }
      else { ctx.fillStyle = COIN; ctx.fillRect(x - c * .32, y - c * .2, c * .64, c * .13); ctx.fillRect(x - c * .24, y - c * .1, c * .13, c * .2); ctx.fillRect(x + c * .02, y - c * .1, c * .08, c * .12); }
    }
    ctx.font = `600 ${Math.max(9, c * .3)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff3c4'; ctx.fillText(String(q.cost), x, (q.y + 1) * c - 4); ctx.restore();
  }
}
/* ---------- camera: zoom and move around a level that's bigger than the screen ---------- */
SL.VB = null; // while a camera is drawing: the visible part of the level in pixels, so banners and the clock stay on screen
const vb = (W, c) => SL.VB || { x: 0, y: 0, w: W.w * c, h: W.h * c };
SL.bigLevel = p => p.w > 16 || p.h > 20;
class Cam {
  constructor(cv, w, h, fit) { this.w = w; this.h = h; this.z = 1; this.x = this.y = 0; this.on(cv, fit); }
  on(cv, fit) { this.cv = cv; this.fit = fit; this.vw = fit * this.w; this.vh = fit * this.h; this.maxZ = Math.max(2, 56 / fit); this.clamp(); return this; }
  get c() { return this.fit * this.z; }
  clamp() { this.z = Math.min(this.maxZ, Math.max(1, this.z)); this.x = Math.max(0, Math.min(this.w - this.vw / this.c, this.x)); this.y = Math.max(0, Math.min(this.h - this.vh / this.c, this.y)); }
  at(e) { const r = this.cv.getBoundingClientRect(); return [this.x + (e.clientX - r.left) / this.c, this.y + (e.clientY - r.top) / this.c]; }
  zoom(z, px, py) { if (px == null) { px = this.vw / 2; py = this.vh / 2; } const wx = this.x + px / this.c, wy = this.y + py / this.c; this.z = Math.min(this.maxZ, Math.max(1, z)); this.x = wx - px / this.c; this.y = wy - py / this.c; this.clamp(); }
  reset() { this.z = 1; this.x = this.y = 0; }
  /* draw through the camera: f(ctx, cell size) */
  draw(ctx, dpr, f) { const c = this.c; ctx.setTransform(dpr, 0, 0, dpr, -Math.round(this.x * c * dpr), -Math.round(this.y * c * dpr)); SL.VB = { x: this.x * c, y: this.y * c, w: this.vw, h: this.vh }; try { f(ctx, c); } finally { SL.VB = null; } }
  /* glide so these points are in view. one: a single AI, kept close up. snap: jump there (a new match) */
  follow(pts, dt, one, snap) {
    if (!pts.length) return; let a = 1e9, b = 1e9, q = -1e9, r = -1e9; for (const p of pts) { a = Math.min(a, p.x); q = Math.max(q, p.x); b = Math.min(b, p.y); r = Math.max(r, p.y); }
    const pad = one ? 6.5 : 4, c = Math.min(30, this.vw / (q - a + 2 * pad), this.vh / (r - b + 2 * pad)), z = Math.min(this.maxZ, Math.max(1, c / this.fit)), k = snap ? 1 : 1 - Math.exp(-dt * 4);
    const mx = this.x + this.vw / this.c / 2, my = this.y + this.vh / this.c / 2, nx = mx + ((a + q) / 2 - mx) * k, ny = my + ((b + r) / 2 - my) * k; this.z += (z - this.z) * k; this.x = nx - this.vw / this.c / 2; this.y = ny - this.vh / this.c / 2; this.clamp();
  }
}
SL.Cam = Cam;
/* fingers on a level: two pinch and move it. One finger draws (h.down/move/up/cancel) or, without those, drags the view. h.moved: the view changed */
SL.camTouch = function (cam, h) {
  const cv = cam.cv, P = new Map(); let multi = false, pin = null, dragged = false; h = h || {};
  const mid = () => { const [a, b] = [...P.values()], r = cv.getBoundingClientRect(); return { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  cv.onpointerdown = e => {
    P.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* the finger is already gone */ }
    if (P.size === 2) { if (!multi && h.cancel) h.cancel(); multi = true; pin = mid(); dragged = true; } else if (P.size === 1) { multi = false; dragged = false; if (h.down) h.down(e); }
  };
  cv.onpointermove = e => {
    const q = P.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (multi) { if (P.size < 2) return; const m = mid(); cam.x -= (m.x - pin.x) / cam.c; cam.y -= (m.y - pin.y) / cam.c; cam.zoom(cam.z * m.d / pin.d, m.x, m.y); pin = m; h.moved && h.moved(); return; }
    if (h.move) return h.move(e);
    if (!dragged && Math.hypot(q.x - q.x0, q.y - q.y0) < 6) return; dragged = true; if (cam.z > 1) { cam.x -= dx / cam.c; cam.y -= dy / cam.c; cam.clamp(); h.moved && h.moved(); }
  };
  const end = ok => e => { if (!P.delete(e.pointerId)) return; if (!multi) { if (ok) { if (h.up) h.up(e); else if (!dragged && h.tap) h.tap(e); } else if (h.cancel) h.cancel(); } if (!P.size) multi = false; else if (P.size > 1) pin = mid(); };
  cv.onpointerup = end(true); cv.onpointercancel = end(false);
  // these touches are ours: otherwise a tap also presses whatever opens on top of the level, and the first tap after a quick drag gets swallowed as if the page were still scrolling
  cv.ontouchstart = cv.ontouchmove = cv.ontouchend = e => { if (e.cancelable) e.preventDefault(); };
  cv.onwheel = e => { e.preventDefault(); const r = cv.getBoundingClientRect(); cam.zoom(cam.z * Math.exp(-e.deltaY * .0025), e.clientX - r.left, e.clientY - r.top); h.moved && h.moved(); };
};
function hordeBar(ctx, W, c, text) {
  const V = vb(W, c); c = Math.min(c, 38); ctx.save(); ctx.translate(V.x, V.y); ctx.font = `600 ${Math.max(12, c * .42)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; const w = ctx.measureText(text).width + 16, h = Math.max(18, c * .62), x = V.w / 2;
  ctx.fillStyle = 'rgba(6,20,40,.72)'; ctx.fillRect(x - w / 2, 3, w, h); ctx.fillStyle = '#eaf4ff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, 3 + h / 2 + 1); ctx.restore();
}
const roundTxt = W => { const H = W.horde, B = W.foes.find(e => e.kind === 'boss'); if (B && !H.won) return `Boss, round ${H.round} · ${Math.ceil(100 * B.hp / B.hp0)}%${W.foes.length > 1 || H.left ? ` · ${W.foes.length - 1 + H.left} more` : ''}`; if (H.all && !H.won && H.round >= H.rounds && !H.left && !W.foes.length && W.agents.some(a => a.down)) return 'Get everyone up!'; if (H.hold) return H.won ? 'Held out!' : `Hold out: ${Math.ceil((W.T - W.t) / 15)}s · wave ${Math.max(1, H.round)} of ${H.rounds}`; if (H.endless) return !H.round ? 'Get ready' : !W.foes.length && !H.left ? `Round ${H.round} cleared` : `Round ${H.round} · goal ${H.rounds} · ${W.foes.length + H.left} left`; return H.won ? `All ${H.rounds} rounds cleared` : !H.round ? 'Get ready' : !W.foes.length && !H.left ? `Round ${H.round} cleared` : `Round ${H.round} of ${H.rounds} · ${W.foes.length + H.left} left`; };
/* bullets in the air and where they stopped */
function drawShots(ctx, W, c, f, col) {
  if (!W.shots) return; ctx.save(); ctx.lineCap = 'round';
  for (const b of W.shots) { const x = lerp(b.px, b.x, f), y = lerp(b.py, b.y, f); ctx.strokeStyle = col || '#ffe9a8'; ctx.lineWidth = Math.max(2, c * .09); ctx.beginPath(); ctx.moveTo((x - b.dx * .35) * c, (y - b.dy * .35) * c); ctx.lineTo(x * c, y * c); ctx.stroke(); }
  for (const p of W.puffs) { const q = (W.t - p.t) / 4; ctx.globalAlpha = 1 - q; ctx.strokeStyle = p.hit ? '#ffffff' : 'rgba(255,233,168,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x * c, p.y * c, c * (.08 + (p.hit ? .4 : .15) * q), 0, 7); ctx.stroke(); }
  ctx.restore();
}
function drawObjs(ctx, W, c, f, t) {
  drawLevers(ctx, W, c); drawKeys(ctx, W, c, t);
  drawPlats(ctx, W, c, f, W.editor ? null : W.t);
  // coins
  for (const k of W.coins) {
    if (k.taken >= 0) continue;
    const x = k.x * c, y = k.y * c, s = c * .2 * (1 + .1 * Math.sin(t * 4 + k.i));
    ctx.save(); ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 8;
    ctx.fillStyle = '#f4fbff'; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * .75, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * .75, y); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // boxes and ramps
  for (const o of W.objs) {
    if (o.gone) continue;
    const ox = lerp(o.px ?? o.x, o.x, f) * c, oy = lerp(o.py ?? o.y, o.y, f) * c, s = o.hs * c;
    ctx.fillStyle = 'rgba(8,28,52,.95)'; ctx.fillRect(ox - s, oy - s, s * 2, s * 2);
    if (o.k === 'box') {
      ctx.strokeStyle = o.cargo ? '#5ee6ff' : '#eaf4ff'; ctx.lineWidth = 1.8;
      ctx.strokeRect(ox - s, oy - s, s * 2, s * 2);
      if (o.cargo) { ctx.fillStyle = 'rgba(94,230,255,.22)'; ctx.fillRect(ox - s, oy - s, s * 2, s * 2); ctx.lineWidth = 1; ctx.strokeRect(ox - s * .55, oy - s * .55, s * 1.1, s * 1.1); }
      else { ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox - s, oy - s); ctx.lineTo(ox + s, oy + s); ctx.moveTo(ox + s, oy - s); ctx.lineTo(ox - s, oy + s); ctx.stroke(); }
      if (o.heavy) { // steel bands and a "2" badge: needs two AIs
        ctx.fillStyle = 'rgba(160,185,215,.55)'; ctx.fillRect(ox - s, oy - s * .72, s * 2, s * .3); ctx.fillRect(ox - s, oy + s * .42, s * 2, s * .3);
        ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(ox, oy, s * .48, 0, 7); ctx.fill(); ctx.strokeStyle = '#eaf4ff'; ctx.lineWidth = 1.5; ctx.stroke(); letter(ctx, '2', ox, oy, c * 1.1, '#eaf4ff');
      }
    } else {
      ctx.strokeStyle = '#eaf4ff'; ctx.lineWidth = 1.6; ctx.strokeRect(ox - s, oy - s, s * 2, s * 2);
      const d = SL.DIRS[o.dir]; ctx.save(); ctx.translate(ox, oy); ctx.rotate(Math.atan2(d[1], d[0]));
      ctx.fillStyle = 'rgba(143,208,255,.25)'; ctx.beginPath(); ctx.moveTo(-s, -s); ctx.lineTo(s, -s); ctx.lineTo(s, s); ctx.lineTo(-s, s); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 1.5;
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(k * s * .5 - s * .2, -s * .55); ctx.lineTo(k * s * .5 + s * .15, 0); ctx.lineTo(k * s * .5 - s * .2, s * .55); ctx.stroke(); }
      ctx.restore();
    }
  }
  drawTargets(ctx, W, c, f); drawGates(ctx, W, c, t); if (W.bars && W.base) drawBars(ctx, W, c); if (W.shops) drawShops(ctx, W, c);
  // drones
  for (const d of W.drones) {
    const x = lerp(d.px ?? d.x, d.x, f) * c, y = lerp(d.py ?? d.y, d.y, f) * c, r = c * .3;
    ctx.save(); ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(255,77,109,.25)'; ctx.beginPath(); ctx.arc(x, y, r * 1.2, 0, 7); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 5);
    ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * Math.PI / 2) * r * 1.35, Math.sin(k * Math.PI / 2) * r * 1.35); } ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(x, y, r * .3, 0, 7); ctx.fill();
    if (d.tm) timerRing(ctx, x + r * 1.1, y - r * 1.1, Math.max(4, c * .14), d.tm, W.editor ? null : W.t, SL.timerOn(d.tm, W.t || 0));
  }
}

function drawAgent(ctx, a, c, f, opt) {
  const x = lerp(a.px, a.x, f) * c, y = lerp(a.py, a.y, f) * c;
  const lift = a.elev + (a.jumpT > 0 ? .7 : 0);
  const r = Math.max(SL.VB ? 5 : 0, c * a.r) * (1 + .14 * lift); // still visible on the whole map of a big level
  const col = SL.COLORS[a.slot];
  // shadow
  ctx.fillStyle = 'rgba(0,8,20,.45)'; ctx.beginPath(); ctx.ellipse(x + lift * c * .07, y + lift * c * .1 + r * .15, r * .95, r * .75, 0, 0, 7); ctx.fill();
  if (opt && opt.gun && !a.out && !a.down) { // the gun, and a small arc for what's left in the magazine (it refills while reloading)
  if (a.buy > 0) { ctx.lineWidth = 3; ctx.strokeStyle = COIN; ctx.beginPath(); ctx.arc(x, y, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, a.buy / 8)); ctx.stroke(); }
    const gx = Math.cos(a.a), gy = Math.sin(a.a); ctx.strokeStyle = '#eaf4ff'; ctx.lineWidth = Math.max(3, c * .13); ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(x + gx * r * .7, y + gy * r * .7); ctx.lineTo(x + gx * r * (a.wp === 'rifle' ? 2.5 : a.big ? 2.1 : 1.65), y + gy * r * (a.wp === 'rifle' ? 2.5 : a.big ? 2.1 : 1.65)); if (a.big) { ctx.strokeStyle = COIN; ctx.lineWidth = Math.max(4, c * .18); } ctx.stroke();
    const q = a.relT > 0 ? 1 - a.relT / opt.gun.rel : a.mag / a.cap; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,180,84,.25)'; ctx.beginPath(); ctx.arc(x, y, r + 4, a.a + Math.PI * .6, a.a + Math.PI * 1.4); ctx.stroke();
    if (q > 0) { ctx.strokeStyle = a.relT > 0 ? '#eaf4ff' : AMMO; ctx.beginPath(); ctx.arc(x, y, r + 4, a.a + Math.PI * .6, a.a + Math.PI * (.6 + .8 * q)); ctx.stroke(); }
  }
  if (a.rep > 0 && !a.out) { ctx.strokeStyle = WOOD; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, a.rep / SL.MEND)); ctx.stroke(); }
  if (a.held) {
    const o = a.held; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(o.x * c, o.y * c); ctx.stroke(); ctx.setLineDash([]);
  }
  if (a.down && !a.out) { // on the ground: flattened, with the time left ticking down in red and a teammate's help filling in white
    const q = a.down / SL.DOWN_T, ca = Math.cos(a.a), sa = Math.sin(a.a); ctx.save(); ctx.translate(x, y); ctx.rotate(a.a); ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, c * .13); ctx.lineCap = 'round'; const w = Math.sin(a.crawl * 9) * r * .25; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r * .3, s * r * .5); ctx.lineTo(r * 1.35 + s * w, s * r * .62); ctx.stroke(); }
    ctx.globalAlpha = .75; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(-r * .15, 0, r * 1.15, r * .68, 0, 0, 7); ctx.fill(); ctx.strokeStyle = BG; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,77,109,.25)'; ctx.beginPath(); ctx.arc(x, y, r + 7, 0, 7); ctx.stroke(); ctx.strokeStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(x, y, r + 7, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * q); ctx.stroke();
    if (a.res > 0) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r + 12, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, a.res / 45)); ctx.stroke(); }
    ctx.font = `600 ${Math.max(10, c * .34)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8fa3'; ctx.fillText((opt && opt.label ? opt.label + ' ' : '') + 'down', x, y - r - 14 - ((opt && opt.stack) || 0) * Math.max(11, c * .36)); return;
  }
  ctx.globalAlpha = a.out ? .35 : a.inv > 0 && a.inv % 6 < 3 ? .45 : 1;
  ctx.fillStyle = a.out ? '#6f86a3' : col;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = BG; ctx.lineWidth = 2; ctx.stroke();
  if (a.role === 'seeker') { ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.stroke(); }
  if (a.frozenT > 0) { ctx.save(); ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * a.frozenT / 30); ctx.stroke(); ctx.restore(); }
  if (!a.out) {
    const fx = Math.cos(a.a), fy = Math.sin(a.a), px = -fy, py = fx;
    for (const sgn of [-1, 1]) {
      const ex = x + fx * r * .45 + px * r * .38 * sgn, ey = y + fy * r * .45 + py * r * .38 * sgn;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, r * .24, 0, 7); ctx.fill();
      ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(ex + fx * r * .09, ey + fy * r * .09, r * .12, 0, 7); ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(x - r * .4, y - r * .4); ctx.lineTo(x + r * .4, y + r * .4); ctx.moveTo(x + r * .4, y - r * .4); ctx.lineTo(x - r * .4, y + r * .4); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (opt && opt.maxHp > 1 && !a.out) { // health: one segment per hit left
    const n = opt.maxHp + (a.tough ? 2 : 0), gap = .16, seg = (Math.PI * 1.5) / n;
    ctx.lineWidth = 2.6; for (let k = 0; k < n; k++) { const s0 = Math.PI * .75 + k * seg; ctx.strokeStyle = k < a.hp ? (a.hp === 1 ? '#ff4d6d' : '#6effb4') : 'rgba(234,244,255,.22)'; ctx.beginPath(); ctx.arc(x, y, r + 4, s0 + gap / 2, s0 + seg - gap / 2); ctx.stroke(); }
  }
  if (a.keys && !a.out) { let k = 0; for (let ch = 1; ch <= 3; ch++) if (a.keys >> ch & 1) keyShape(ctx, x + r + c * .16, y - r * .4 + k++ * c * .2, c * .17, CH[ch]); }
  if (a.human && !a.out) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(x, y, r + 8, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  if (opt && opt.t != null && a.pingK >= 0 && opt.t - a.pingT < 15) {
    const q = (opt.t - a.pingT) / 15, px = a.pingX * c, py = a.pingY * c;
    ctx.save(); ctx.strokeStyle = PINGC[a.pingK]; ctx.globalAlpha = 1 - q; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, c * (.4 + 1.6 * q), 0, 7); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = PINGC[a.pingK]; ctx.beginPath(); ctx.arc(x + r * .9, y - r * 1.1, c * .2, 0, 7); ctx.fill(); letter(ctx, String(a.pingK + 1), x + r * .9, y - r * 1.1, c, BG); ctx.restore();
  }
  if (opt && opt.label && !a.out) {
    ctx.font = `600 ${Math.max(10, c * .34)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center';
    ctx.fillStyle = col; ctx.fillText(opt.label, x, y - r - 5 - (opt.stack || 0) * Math.max(11, c * .36));
  }
}

/* several private worlds drawn as one arena: shared things drawn once, anything an AI changed drawn in its color */
function drawMulti(ctx, G, c, f, t, opt) {
  const ws = G.worlds, W0 = ws[0], n = W0.w * W0.h;
  const comp = Object.create(W0);
  comp.built = new Int8Array(n).fill(-1);
  comp.open = [0, 1, 2, 3].map(ch => ws.some(w => w.open[ch]));
  comp.dopen = new Uint8Array(n); for (const w of ws) for (let i = 0; i < n; i++) if (w.dopen[i]) comp.dopen[i] = 1;
  comp.filled = new Uint8Array(n); for (let i = 0; i < n; i++) if (ws.every(w => w.filled[i])) comp.filled[i] = 1;
  comp.levers = W0.levers.map((l, i) => Object.assign({}, l, { on: ws.some(w => w.levers[i].on) }));
  drawTiles(ctx, comp, c, t); drawLevers(ctx, comp, c); W0.keys.forEach((k, i) => { const nk = ws.filter(w => w.keys[i].by < 0 && !w.keys[i].used).length; if (nk) { ctx.globalAlpha = nk === ws.length ? 1 : .45; drawKeys(ctx, { keys: [W0.keys[i].by < 0 && !W0.keys[i].used ? W0.keys[i] : ws.find(w => w.keys[i].by < 0 && !w.keys[i].used).keys[i]] }, c, t); ctx.globalAlpha = 1; } });
  for (const w of ws) { // pits only some AIs have filled
    const col = SL.COLORS[w.agents[0] ? w.agents[0].slot : 0];
    for (let i = 0; i < n; i++) if (w.filled[i] && !comp.filled[i]) { const x = (i % w.w) * c, y = Math.floor(i / w.w) * c; ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.strokeRect(x + 3, y + 3, c - 6, c - 6); }
  }
  for (const w of ws) {
    const col = SL.COLORS[w.agents[0] ? w.agents[0].slot : 0];
    for (let i = 0; i < n; i++) if (w.built[i] >= 0) {
      const x = (i % w.w) * c, y = Math.floor(i / w.w) * c;
      ctx.globalAlpha = .35; ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, c - 2, c - 2); ctx.globalAlpha = 1;
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.strokeRect(x + 2, y + 2, c - 4, c - 4);
    }
  }
  const same = [], diff = ws.map(() => []);
  W0.objs.forEach((o, i) => {
    const moved = ws.some(w => Math.abs(w.objs[i].x - o.x) > .05 || Math.abs(w.objs[i].y - o.y) > .05 || Math.abs(w.objs[i].x - o.x0) > .05 || Math.abs(w.objs[i].y - o.y0) > .05);
    if (!moved) same.push(o); else ws.forEach((w, k) => diff[k].push(w.objs[i]));
  });
  const coinsAll = W0.coins.filter(cn => ws.every(w => w.coins[cn.i].taken < 0));
  const coinsSome = W0.coins.filter(cn => ws.some(w => w.coins[cn.i].taken < 0) && !coinsAll.includes(cn)).map(cn => Object.assign({}, cn, { taken: -1 }));
  const dronesSame = W0.drones.every((d, i) => ws.every(w => Math.abs(w.drones[i].x - d.x) < .05 && Math.abs(w.drones[i].y - d.y) < .05));
  ws.forEach((w, k) => { if (k === 0 || w.plats.some((p, i) => Math.abs(p.x - W0.plats[i].x) + Math.abs(p.y - W0.plats[i].y) > .05)) { ctx.globalAlpha = k ? .6 : 1; drawPlats(ctx, w, c, f, w.t); ctx.globalAlpha = 1; } });
  const tgSame = W0.targets.map((q, i) => ws.every(w => w.targets[i].hp > 0 && Math.abs(w.targets[i].x - q.x) + Math.abs(w.targets[i].y - q.y) < .05));
  drawObjs(ctx, { gates: W0.gates, targets: W0.targets.filter((q, i) => tgSame[i]), coins: coinsAll, objs: same, drones: dronesSame ? W0.drones : [], t: W0.t }, c, f, t);
  ctx.globalAlpha = .4; drawObjs(ctx, { coins: coinsSome, objs: [], drones: [] }, c, f, t); ctx.globalAlpha = 1;
  ws.forEach((w, k) => {
    const col = SL.COLORS[w.agents[0] ? w.agents[0].slot : k];
    ctx.globalAlpha = .4; drawTargets(ctx, { targets: w.targets.filter((q, i) => !tgSame[i]), t: w.t }, c, f); ctx.globalAlpha = 1; drawShots(ctx, w, c, f, col); if (w.horde) { ctx.globalAlpha = .55; drawFoes(ctx, w, c, f, col); ctx.globalAlpha = 1; }
    ctx.globalAlpha = .75; drawObjs(ctx, { coins: [], objs: diff[k], drones: dronesSame ? [] : w.drones }, c, f, t); ctx.globalAlpha = 1;
    for (const o of diff[k]) {
      const ox = (o.px ?? o.x) + (o.x - (o.px ?? o.x)) * f, oy = (o.py ?? o.y) + (o.y - (o.py ?? o.y)) * f, h = o.hs * c;
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(ox * c - h, oy * c - h, h * 2, h * 2);
    }
  });
  if (W0.bars.length) drawBars(ctx, W0, c, ws); if (W0.shops.length) drawShops(ctx, W0, c);
  const ags = ws.flatMap(w => w.agents).sort((a, b) => a.elev - b.elev);
  ctx.globalAlpha = .9;
  // stack name labels when AIs stand close together (they all start on the same spot in races)
  const placed = [];
  for (const pass of [0, 1]) {
    if (pass === 1) { ctx.globalAlpha = 1; drawBridges(ctx, W0, c); ctx.globalAlpha = .9; }
    for (const a of ags) {
      if (!!a.deck !== (pass === 1)) continue;
      const stack = placed.filter(b => Math.hypot(a.x - b.x, a.y - b.y) < 1.1).length;
      placed.push(a);
      drawAgent(ctx, a, c, f, { label: opt.names ? opt.names[a.slot] : null, stack, maxHp: W0.maxHp, gun: W0.gun, t: G.t });
    }
  }
  ctx.globalAlpha = 1;
  if (W0.horde && G.t != null) hordeBar(ctx, W0, c, ws.length === 1 ? roundTxt(W0) + (W0.shops.length ? ` · ${W0.pts} pts` : '') : (W0.horde.hold ? 'Wave  ' : 'Round  ') + ws.map(w => `${opt.names ? opt.names[w.agents[0].slot] : ''} ${w.agents[0].out ? 'out' : w.horde.won ? '✓' : w.horde.round || 1}${w.shops.length && !w.agents[0].out ? ` (${w.pts})` : ''}`).join(' · '));
  if (opt.see != null) drawVision(ctx, G, c, f, opt.see);
  const V = vb(W0, c); ctx.fillStyle = `rgba(${LINE},.5)`; ctx.fillRect(V.x, V.y + V.h - 3, V.w * (G.t / G.T), 3);
}

SL.drawWorld = function (ctx, W, c, f, t, opt) {
  opt = opt || {};
  if (W.worlds) return drawMulti(ctx, W, c, f, t, opt);
  drawTiles(ctx, W, c, t);
  drawObjs(ctx, W, c, f, t);
  // vision cones in hide & seek
  if (W.goal === 'hide' && W.t >= W.prepT) for (const a of W.agents) {
    if (a.role !== 'seeker' || a.out) continue;
    const x = lerp(a.px, a.x, f) * c, y = lerp(a.py, a.y, f) * c;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 9 * c);
    g.addColorStop(0, a.seenNow ? 'rgba(255,77,109,.22)' : 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 9 * c, a.a - 1.3, a.a + 1.3); ctx.closePath(); ctx.fill();
  }
  drawShots(ctx, W, c, f); if (W.horde) drawFoes(ctx, W, c, f);
  const order = W.agents.slice().sort((a, b) => a.elev - b.elev);
  for (const a of order) if (!a.deck) drawAgent(ctx, a, c, f, { label: opt.names ? opt.names[a.slot] : null, maxHp: W.maxHp, gun: W.gun, t: W.t });
  drawBridges(ctx, W, c); // anyone underneath shows through the deck; anyone on top is drawn after it
  for (const a of order) if (a.deck) drawAgent(ctx, a, c, f, { label: opt.names ? opt.names[a.slot] : null, maxHp: W.maxHp, gun: W.gun, t: W.t });
  if (W.t < W.prepT) {
    const V = vb(W, c); ctx.fillStyle = 'rgba(10,35,64,.75)'; ctx.fillRect(V.x, V.y, V.w, 30);
    ctx.fillStyle = '#eaf4ff'; ctx.font = '600 14px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText((W.goal === 'tag' ? 'Head start: it waits ' : 'Head start: seekers wait ') + Math.ceil((W.prepT - W.t) / 15) + 's', V.x + V.w / 2, V.y + 20);
  }
  if (W.horde) hordeBar(ctx, W, c, roundTxt(W) + (W.shops.length ? ` · ${W.pts} pts` : ''));
  if (opt.see != null) drawVision(ctx, W, c, f, opt.see);
  // timer bar
  const V = vb(W, c); ctx.fillStyle = `rgba(${LINE},.5)`; ctx.fillRect(V.x, V.y + V.h - 3, V.w * (W.t / W.T), 3);
};
/* what an AI senses right now: its 10 vision rays, colored by what each one hits, plus its compass and any pings it hears */
const SEE = { wall: '#8fb7e0', climb: '#6effb4', box: '#ffffff', heavy: '#c3d2e6', cargo: '#5ee6ff', mate: '#ffd43d', foe: '#ff4d6d', drone: '#ff4d6d', target: AMMO, board: WOOD, coin: '#f4fbff', key: '#ffd166', plat: '#ffd166', hole: '#b06cff', belt: '#9db8dc', mud: '#d6a470', lever: '#c9a0ff', tele: '#5ee6ff', none: 'rgba(143,208,255,.28)' };
SL.SEE_COLORS = SEE;
function drawVision(ctx, W0, c, f, slot) {
  const W = W0.worlds ? W0.worlds.find(w => w.agents.some(a => a.slot === slot)) : W0; if (!W || !W.sense) return;
  const a = W.agents.find(a => a.slot === slot); if (!a || a.out) return;
  // sensing here must not disturb the match: put back the one thing it can change
  const ls = a.lastSeen, X0 = Float32Array.from(W.X), occ = W.occ; W.occ = new Int16Array(occ.length); W.buildOcc(); W.sense(a); const X = Float32Array.from(W.X); W.X.set(X0); W.occ = occ; a.lastSeen = ls;
  const x = lerp(a.px, a.x, f) * c, y = lerp(a.py, a.y, f) * c, NR = SL.RAYS.length;
  ctx.save(); ctx.lineCap = 'round';
  for (let r = 0; r < NR; r++) {
    const [prox, climb, mov, ag, kind, gnd] = X.subarray(r * 6, r * 6 + 6), spc = X[78 + r], ang = a.a + SL.RAYS[r];
    const d = prox > 0 ? (1 - prox) * SL.RAY_MAX : SL.RAY_MAX, ex = x + Math.cos(ang) * d * c, ey = y + Math.sin(ang) * d * c;
    const k = ag > 0 ? 'mate' : ag < 0 ? 'foe' : kind === -.5 ? 'target' : kind < 0 ? 'drone' : kind === 1 ? 'coin' : kind > 0 ? 'key' : mov === -1 ? 'heavy' : mov < 0 ? 'plat' : mov === 1 ? 'cargo' : mov > 0 ? 'box' : prox > 0 ? (climb ? 'climb' : 'wall') : 'none';
    ctx.strokeStyle = SEE[k]; ctx.globalAlpha = k === 'none' ? 1 : .9; ctx.lineWidth = k === 'none' ? 1 : 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    if (k !== 'none') { ctx.fillStyle = SEE[k]; ctx.beginPath(); ctx.arc(ex, ey, Math.max(3, c * .11), 0, 7); ctx.fill(); }
    const mark = (v, col) => { const q = (1 - Math.abs(v)) * SL.RAY_MAX, gx = x + Math.cos(ang) * q * c, gy = y + Math.sin(ang) * q * c; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gx, gy, Math.max(3, c * .13), 0, 7); ctx.stroke(); };
    if (gnd) mark(gnd, gnd < 0 ? SEE.hole : SEE.plat);
    if (spc) { const code = [['tele', 1], ['lever', .6], ['board', .3], ['belt', -.5], ['mud', -1]].filter(q => Math.sign(q[1]) === Math.sign(spc)).map(q => ({ k: q[0], u: spc / q[1] })).find(q => q.u <= 1.001 && q.u >= .749); if (code) mark(1 - (1 - code.u) / .25, SEE[code.k]); }
  }
  ctx.globalAlpha = 1;
  const arrow = (fx, fy, col, len) => { const m = Math.hypot(fx, fy); if (m < .05) return; const g = a.a + Math.atan2(fy, fx), ax = x + Math.cos(g) * c * len, ay = y + Math.sin(g) * c * len; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + Math.cos(g) * c * .5, y + Math.sin(g) * c * .5); ctx.lineTo(ax, ay); ctx.lineTo(ax - Math.cos(g - .5) * c * .25, ay - Math.sin(g - .5) * c * .25); ctx.moveTo(ax, ay); ctx.lineTo(ax - Math.cos(g + .5) * c * .25, ay - Math.sin(g + .5) * c * .25); ctx.stroke(); };
  arrow(X[60], X[61], '#ff9de2', 1.25); // compass
  for (let k = 0; k < 3; k++) if (X[SL.PIN + k * 3 + 2] > 0) arrow(X[SL.PIN + k * 3], X[SL.PIN + 1 + k * 3], PINGC[k], 1);
  ctx.restore();
}
SL.drawVision = drawVision;

SL.editorWorld = function (pz) { const W = new SL.World(pz, [], 1, {}); W.editor = true; return W; };
SL.drawEditor = function (ctx, pz, c, t, names) {
  const W = SL.editorWorld(pz);
  drawTiles(ctx, W, c, t);
  drawObjs(ctx, W, c, 0, t);
  drawBridges(ctx, W, c);
  for (const d of (pz.targets || [])) if (d.move) {
    const x = (d.x + .5) * c, y = (d.y + .5) * c; ctx.strokeStyle = 'rgba(255,180,84,.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath();
    if (d.axis === 'v') { ctx.moveTo(x, y - c * .95); ctx.lineTo(x, y + c * .95); } else { ctx.moveTo(x - c * .95, y); ctx.lineTo(x + c * .95, y); } ctx.stroke(); ctx.setLineDash([]);
  }
  for (const d of pz.drones) {
    const x = (d.x + .5) * c, y = (d.y + .5) * c;
    ctx.strokeStyle = 'rgba(255,77,109,.7)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath();
    if (d.axis === 'v') { ctx.moveTo(x, y - c * .9); ctx.lineTo(x, y + c * .9); } else { ctx.moveTo(x - c * .9, y); ctx.lineTo(x + c * .9, y); }
    ctx.stroke(); ctx.setLineDash([]);
    if (d.sp && d.sp !== 1) { // speed tag
      const txt = (+d.sp.toFixed(2)) + '×', fs = Math.max(8, c * .3);
      ctx.font = `600 ${fs}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width + 4, tx = x + c * .02, ty = y + c * .4;
      ctx.fillStyle = 'rgba(10,20,40,.85)'; ctx.fillRect(tx - tw / 2, ty - fs * .55, tw, fs * 1.1);
      ctx.fillStyle = '#ffb3c1'; ctx.fillText(txt, tx, ty);
    }
  }
  // platform routes: dotted path through each stop, numbered; a loop closes back to the start
  (pz.plats || []).forEach((p, k) => {
    const R = p.route || []; if (!R.length) return;
    const sel = SL.selPlat === k;
    ctx.strokeStyle = sel ? AMBER : 'rgba(255,209,102,.6)'; ctx.lineWidth = sel ? 2 : 1.5; ctx.setLineDash([4, 3]);
    ctx.beginPath(); R.forEach((r, j) => { const x = (r.x + .5) * c, y = (r.y + .5) * c; if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    if (p.loop && R.length > 2) ctx.lineTo((R[0].x + .5) * c, (R[0].y + .5) * c);
    ctx.stroke(); ctx.setLineDash([]);
    R.forEach((r, j) => {
      if (!j) return;
      const x = (r.x + .5) * c, y = (r.y + .5) * c;
      ctx.fillStyle = 'rgba(10,35,64,.9)'; ctx.beginPath(); ctx.arc(x, y, c * .2, 0, 7); ctx.fill(); ctx.strokeStyle = AMBER; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = AMBER; ctx.font = `700 ${Math.max(8, c * .24)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(j, x, y + 1); ctx.textBaseline = 'alphabetic';
    });
  });
  const race = SL.effectiveMode(pz) === 'race';
  pz.spawns.forEach((s, i) => {
    if (!s || (race && i > 0)) return;
    const x = (s.x + .5) * c, y = (s.y + .5) * c;
    ctx.strokeStyle = SL.COLORS[i]; ctx.lineWidth = 2; ctx.setLineDash([3, 2]);
    ctx.beginPath(); ctx.arc(x, y, c * .36, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = SL.COLORS[i]; ctx.font = `700 ${Math.max(10, c * .42)}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(race ? '★' : names ? names[i][0] : 'ABC'[i], x, y + 1); ctx.textBaseline = 'alphabetic';
    if (pz.goal === 'hide' && pz.roles[i] === 'seeker') { ctx.strokeStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(x, y, c * .45, 0, 7); ctx.stroke(); }
  });
};

SL.drawThumb = function (canvas, pz) {
  const dpr = Math.min(2, G.devicePixelRatio || 1);
  const cw = canvas.clientWidth || 72, c = cw / pz.w;
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(c * pz.h * dpr);
  canvas.style.height = (c * pz.h) + 'px';
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  SL.drawEditor(ctx, pz, c, 0);
};

/* small icons for the builder tray */
SL.drawIcon = function (canvas, tool) {
  const dpr = Math.min(2, G.devicePixelRatio || 1), S = 30;
  canvas.width = S * dpr; canvas.height = S * dpr; canvas.style.width = canvas.style.height = S + 'px';
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pz = SL.blankPuzzle(1, 1); pz.spawns = [];
  const c = S;
  const id = tool.id;
  if (id === 'copy') { ctx.strokeStyle = '#9fd4ff'; ctx.lineWidth = 2; ctx.strokeRect(5, 5, 14, 14); ctx.fillStyle = '#12395f'; ctx.fillRect(11, 11, 14, 14); ctx.strokeRect(11, 11, 14, 14); return; }
  if (id === 'low') pz.tiles[0] = 1; else if (id === 'wall') pz.tiles[0] = 2; else if (id === 'big') pz.tiles[0] = 3;
  else if (id === 'zone') pz.zone = [0]; else if (id === 'box') pz.boxes = [{ x: 0, y: 0 }]; else if (id === 'cargo') pz.boxes = [{ x: 0, y: 0, cargo: true }];
  else if (id === 'ramp') pz.ramps = [{ x: 0, y: 0, dir: 3 }]; else if (id === 'coin') pz.coins = [{ x: 0, y: 0 }]; else if (id === 'drone') pz.drones = [{ x: 0, y: 0, axis: 'h' }]; else if (id === 'target') pz.targets = [{ x: 0, y: 0 }]; else if (id === 'gate') pz.gates = [{ x: 0, y: 0 }]; else if (id === 'bar') pz.bars = [{ x: 0, y: 0 }]; else if (id === 'shop') { pz.goal = 'horde'; pz.shops = [{ x: 0, y: 0, kind: 'ammo', cost: '' }]; }
  else if (id.startsWith('plate')) pz.plates = [{ x: 0, y: 0, ch: +id.slice(5) }]; else if (id.startsWith('door')) pz.doors = [{ x: 0, y: 0, ch: +id.slice(4) }];
  else if (id === 'pit') pz.pits = [0]; else if (id === 'trap') pz.traps = [{ x: 0, y: 0, tm: { on: 2, off: 2, start: 0 } }];
  else if (id === 'plat') pz.plats = [{ route: [{ x: 0, y: 0 }] }];
  else if (id === 'bridge') pz.bridges = [0]; else if (id === 'heavy') pz.boxes = [{ x: 0, y: 0, heavy: true }];
  else if (id === 'mud') pz.mud = [0]; else if (id === 'belt') pz.belts = [{ x: 0, y: 0, dir: 0 }]; else if (id === 'tele') pz.teles = [{ x: 0, y: 0, ch: 1 }];
  else if (id === 'key') pz.keys = [{ x: 0, y: 0, ch: 1 }]; else if (id === 'lock') pz.doors = [{ x: 0, y: 0, ch: 1, lock: true }]; else if (id === 'lever') pz.levers = [{ x: 0, y: 0, ch: 1 }];
  const W = SL.editorWorld(pz);
  drawTiles(ctx, W, c, 0); drawObjs(ctx, W, c, 0, 0);
  if (id === 'timer') timerRing(ctx, 15, 15, 10, { on: 1, off: 1 }, null, true);
  if (id === 'erase') { ctx.strokeStyle = '#ff8b7a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(22, 22); ctx.moveTo(22, 8); ctx.lineTo(8, 22); ctx.stroke(); }
  if (id.startsWith('spawn')) { const s = +id.slice(5); ctx.fillStyle = SL.COLORS[s]; ctx.beginPath(); ctx.arc(15, 15, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(18, 12, 2.6, 0, 7); ctx.arc(12, 12, 2.6, 0, 7); ctx.fill(); }
};

SL.drawAvatar = function (canvas, slot, size, mood) {
  const dpr = Math.min(2, G.devicePixelRatio || 1);
  canvas.width = size * dpr; canvas.height = size * dpr; canvas.style.width = canvas.style.height = size + 'px';
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = size * .38, x = size / 2, y = size / 2;
  ctx.fillStyle = 'rgba(0,8,20,.45)'; ctx.beginPath(); ctx.ellipse(x + 2, y + r * .25, r * .95, r * .75, 0, 0, 7); ctx.fill();
  ctx.fillStyle = SL.COLORS[slot]; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = BG; ctx.lineWidth = 2; ctx.stroke();
  const look = [[.25, -.15], [0, .1], [-.2, -.1]][slot];
  for (const s of [-1, 1]) {
    const ex = x + s * r * .38, ey = y - r * .15;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, r * .25, 0, 7); ctx.fill();
    ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(ex + look[0] * r * .4, ey + look[1] * r * .4, r * .12, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = BG; ctx.lineWidth = 2; ctx.beginPath();
  if (slot === 0) ctx.arc(x, y + r * .25, r * .3, 0.1, Math.PI - .1);
  else if (slot === 1) { ctx.moveTo(x - r * .2, y + r * .4); ctx.lineTo(x + r * .2, y + r * .4); }
  else { ctx.moveTo(x - r * .25, y + r * .35); ctx.quadraticCurveTo(x, y + r * .55, x + r * .3, y + r * .25); }
  ctx.stroke();
};

})(typeof window !== 'undefined' ? window : globalThis);
