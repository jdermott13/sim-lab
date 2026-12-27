/* Sim Lab: background thread. Trains and runs tests so the screen stays smooth; started as a helper, it plays games for the trainer (par.js). */
importScripts('engine.js', 'evo.js', 'par.js', 'sims.js', 'lay.js', 'kingdom.js', 'wild.js', 'race.js', 'trade.js', 'more.js', 'eco.js', 'simhost.js', 'host.js');
{
  let h = null;
  self.onmessage = e => {
    const m = e.data;
    if (m.helper === 'shared') { self.postMessage({ up: 1 }); self.SL.helperLoop(m.sab, m.me, m.k); return; }
    if (m.helper === 'post') { self.postMessage({ up: 1 }); return; }
    if (m.play) { self.postMessage({ id: m.id, r: self.SL.helperPlay(m) }); return; }
    if (!h) h = self.SL.host(x => self.postMessage(x), 40, 'worker.js'); h(m);
  };
  self.postMessage({ cmd: 'ready' });
}
