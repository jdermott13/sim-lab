/* Sim Lab: the level generator's sheet: choose, look, roll again, keep. */
(function () {
'use strict';
const SL = window.SL;
SL.labGen = function (A) {
  const { $, S, esc, sheet, persist } = A; let G = { type: 'any', diff: 2, size: 1 }, cur = null;
  function open() {
    G = Object.assign(G, S.meta.gen); const T = [['any', 'Surprise me'], ...Object.entries(SL.GEN).map(([k, v]) => [k, v[0]])];
    const close = sheet(`<h3>New level, ready made</h3><p class="muted small" style="margin:0 0 8px">Every level is built from parts that can be beaten, then checked. There are millions of them.</p>
      <div class="chips" id="gnT">${T.map(([k, t]) => `<button data-v="${k}" class="${G.type === k ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
      <div class="fld"><label for="gnD">Difficulty: <span id="gnDv">${G.diff}</span> of 5</label><input type="range" id="gnD" min="1" max="5" step="1" value="${G.diff}"></div>
      <div class="fld"><span class="lbl">Size</span><div class="seg" id="gnS">${['Small', 'Medium', 'Large'].map((t, i) => `<button data-v="${i}" class="${G.size === i ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div style="display:flex;gap:12px;margin-top:12px;align-items:flex-start"><canvas id="gnC" style="border-radius:8px;flex:none;touch-action:auto"></canvas><div class="sp"><b class="disp" id="gnN" style="font-size:18px"></b><p class="small muted" id="gnB" style="margin:4px 0"></p></div></div>
      <div class="row" style="margin-top:14px"><button id="gnR">Another one</button><span class="sp"></span><button id="gnX">Close</button><button class="pri" id="gnK">Keep it</button></div>`, () => { });
    const roll = () => { cur = SL.makeLevel(G); S.meta.gen = Object.assign({}, G); const p = cur; if (!p) return; const m = SL.MODES[SL.effectiveMode(p)]; $('#gnN').textContent = p.name; $('#gnB').textContent = `${SL.GEN[p.made.type][1]} ${m}, ${p.time}s, ${p.w} × ${p.h}.`; const cv = $('#gnC'), c = Math.min(150 / p.w, 230 / p.h), d = A.DPR(); cv.width = p.w * c * d; cv.height = p.h * c * d; cv.style.width = p.w * c + 'px'; cv.style.height = p.h * c + 'px'; SL.drawThumb(cv, p, true); };
    const seg = (q, f) => $(q).querySelectorAll('button').forEach(b => b.onclick = () => { f(b.dataset.v); $(q).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); roll(); });
    seg('#gnT', v => { G.type = v; }); seg('#gnS', v => { G.size = +v; }); $('#gnD').oninput = e => { G.diff = +e.target.value; $('#gnDv').textContent = G.diff; roll(); };
    $('#gnR').onclick = roll; $('#gnX').onclick = close; $('#gnK').onclick = () => { if (!cur) return; const p = cur; S.puzzles.push(p); persist('pz', p); persist('meta'); A.saveOrder(); close(); A.setView('home'); A.toast(`<b>“${esc(p.name)}” is at the end of your levels</b><div class="small">Train it, or tap Edit to change it.</div>`); };
    roll();
  }
  return { open };
};
})();
