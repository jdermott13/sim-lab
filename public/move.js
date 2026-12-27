/* Sim Lab: move or keep a copy of the whole lab: lab files everywhere, cloud save in the standalone version. */
(function () {
'use strict';
const SL = window.SL, ALONE = !!window.SIMLAB_ALONE;
SL.labMove = function (A) {
  const { $, S, esc, sheet, toast } = A;
  const subs = () => [...S.puzzles.flatMap(p => [['hist/' + p.id, A.hist(p.id)], ['recap/' + p.id, A.rec(p.id)]]), ...(S.backups || []).map(b => ['backup/' + b.id, A.bak(b.id)])];
  async function gather() {
    if (ALONE) return window.SimStore.all();
    const c = A.main(); if (!c) throw new Error('Your account save isn’t available right now. Try again in a moment.');
    const o = {}, take = async (pre, q) => { for (const d of (await q.get()).docs) o[pre + d.id] = JSON.parse(JSON.stringify(d.data())); };
    await take('', c); for (const [k, q] of subs()) if (q) await take(k + '/', q); return o;
  }
  async function put(docs) {
    S.frozen = true; // nothing on screen may overwrite what's being loaded
    if (ALONE) return window.SimStore.replace(docs);
    const c = A.main(), db = A.root(); if (!c) throw new Error('Your account save isn’t available right now.');
    const have = (await c.get()).docs.map(d => d.id); for (const [k, v] of Object.entries(docs)) { const q = k.split('/'), id = q.pop(); await (q.length ? db(q.join('/')) : c).doc(id).set(v); }
    for (const id of have) if (!docs[id]) await c.doc(id).delete();
  }
  const settle = async () => { if (S.trainer) A.commitCareer(true); await A.flushConsol(); await A.settle(); };
  const fname = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `sim-lab ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.simlab`; };
  let ready = null;
  async function saveFile() {
    if (ready) { const f = ready; ready = null; await navigator.share({ files: [f], title: 'Sim Lab' }); return; }
    await settle(); const docs = await gather(), blob = await window.LabFile.pack(docs), name = fname();
    if (!ALONE) { const dl = await window.claude.use('downloads'); if (!dl) throw new Error('This view of the app can’t save files. Try it in a browser.'); await dl.save({ filename: name.replace('.simlab', '.json'), data: JSON.stringify({ app: 'simlab', v: 1, t: Date.now(), docs }) }); return; }
    const f = new File([blob], name, { type: 'application/octet-stream' });
    // an installed iPhone app can't download, but it can share a file to Files
    if (navigator.canShare && /iP(hone|ad)|Android/.test(navigator.userAgent) && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Sim Lab' }); return; } catch (e) { if (e.name === 'AbortError') throw new Error('Not saved.'); if (e.name === 'NotAllowedError') { ready = f; throw new Error('Packed. Tap “Save a lab file” once more to choose where it goes.'); } } } // iPhones only open the share panel right after a tap
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const reload = () => setTimeout(() => location.reload(), 300);
  function open(msg) {
    const y = window.SimSync, sure = (b, t) => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = t; return false; };
    const nice = c => c.replace(/(.{4})(?=.)/g, '$1-');
    const close = sheet(`<h3>Save and move</h3>
      <p class="small muted" style="margin:0 0 10px">${ALONE ? 'Your lab is saved in this browser, on this device. Keep a copy: a phone can clear a website’s data, especially if it isn’t on your home screen.' : 'Your lab is saved to your Claude account. A lab file lets you take all of it to the version that runs without Claude, or keep a copy.'}</p>
      <div class="fld"><span class="lbl">Lab file</span><div class="row"><button class="pri" id="mvS">Save a lab file</button><button id="mvL">Open a lab file</button></div><input type="file" id="mvF" style="display:none"><span class="note">Holds everything: levels, brains, records, history, recaps, backups${SL.simDocs ? ' and simulations' : ''}. Opening one replaces what’s here now.</span></div>
      ${!y ? '' : y.on ? `<div class="fld"><span class="lbl">Cloud save is on</span><div style="font:600 18px/1.5 ui-monospace,monospace;word-break:break-all" id="mvC">${nice(y.code)}</div><span class="note">Your private code. Anyone with it can open or change this lab, so keep it to yourself and write it down: it can’t be recovered.</span><div class="row"><button id="mvN">Save now</button><button id="mvK">Copy code</button><button id="mvO">Turn off here</button></div></div>`
      : `<div class="fld"><span class="lbl">Cloud save</span><div class="row"><button id="mvY">Turn on</button><button id="mvJ">I have a code</button></div><div class="row hide" id="mvJR"><input id="mvI" placeholder="Your 24-character code" autocapitalize="off" autocomplete="off" style="flex:1"><button id="mvG">Open that lab</button></div><span class="note">Keeps a copy on your own Cloudflare site and lets your other devices open the same lab. Train on one device at a time: the last one to save wins.</span></div>`}
      <p class="small" id="mvM" role="status" style="min-height:20px">${esc(msg || (y && y.on && y.note) || '')}</p>
      <div class="row"><span class="sp"></span><button id="mvX">Close</button></div>`, () => { un && un(); });
    const say = t => { if ($('#mvM')) $('#mvM').textContent = t; }; let un = y && y.watch(say);
    const busy = async (b, t, f) => { const all = [...document.querySelectorAll('#overlay button')]; all.forEach(x => { x.disabled = true; }); say(t); try { return await f(); } catch (e) { S.frozen = false; say(e && e.message ? e.message : 'That didn’t work.'); } finally { all.forEach(x => { x.disabled = false; }); } };
    $('#mvX').onclick = close;
    $('#mvS').onclick = e => busy(e.target, 'Packing your lab…', async () => { await saveFile(); say('Done. Check your downloads or files.'); });
    $('#mvL').onclick = () => $('#mvF').click();
    $('#mvF').onchange = e => { const f = e.target.files[0]; if (!f) return; busy(null, 'Reading…', async () => {
      const o = await window.LabFile.read(f); say(''); const q = document.createElement('div'); q.className = 'fld'; const n = Object.keys(o.docs).filter(k => /^pz_/.test(k)).length;
      q.innerHTML = `<span><b>Replace this lab?</b> The file has ${n} level${n === 1 ? '' : 's'} and was saved ${esc(new Date(o.t).toLocaleString())}. What’s here now will be gone unless you save a lab file first.</span><div class="row"><button class="pri" id="mvR">Replace</button><button id="mvZ">Keep mine</button></div>`;
      $('#mvM').before(q); $('#mvZ').onclick = () => q.remove(); $('#mvR').onclick = () => busy(null, 'Loading it…', async () => { A.dropTrainer(); await put(o.docs); say('Loaded. Reopening…'); reload(); });
    }); e.target.value = ''; };
    if (y && y.on) {
      $('#mvN').onclick = () => busy(null, 'Saving…', async () => { await settle(); await y.push(); say(y.note); });
      $('#mvK').onclick = () => navigator.clipboard.writeText(y.code).then(() => say('Copied.'), () => say('Couldn’t copy. Press and hold the code instead.'));
      $('#mvO').onclick = e => { if (sure(e.target, 'Tap again')) { y.stop(); close(); open('Cloud save is off on this device. The saved copy is still there under your code.'); } };
    } else if (y) {
      $('#mvY').onclick = () => busy(null, 'Setting up…', async () => { await settle(); await y.start(); close(); open('Cloud save is on.'); });
      $('#mvJ').onclick = () => { $('#mvJR').classList.remove('hide'); $('#mvI').focus(); };
      $('#mvG').onclick = e => { if (!sure(e.target, 'Tap again to replace this lab')) return; busy(null, 'Opening…', async () => { A.dropTrainer(); S.frozen = true; await y.join($('#mvI').value); say('Loaded. Reopening…'); reload(); }); };
    }
  }
  /* on opening: another device saved something newer */
  async function onOpen() {
    const y = window.SimSync, r = y && await y.check(); if (!r) return;
    const close = sheet(`<h3>There’s a newer lab in the cloud</h3><p>Another device saved it ${esc(new Date(r.t).toLocaleString())}.${r.dirty ? ' This device also has changes that were never uploaded. Opening the cloud lab replaces them.' : ''}</p><div class="row"><button class="pri" id="ncY">Open the cloud lab</button><button id="ncN">Keep this device’s</button></div>`);
    $('#ncY').onclick = async () => { $('#ncY').disabled = true; $('#ncY').textContent = 'Opening…'; try { S.frozen = true; await y.take(); location.reload(); } catch (e) { S.frozen = false; close(); toast(esc(e.message)); } };
    $('#ncN').onclick = () => { close(); y.push(); };
  }
  return { open, onOpen, gather, put };
};
})();
