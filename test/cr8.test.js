const assert = require('assert');
const C = require('../public/2dcr8/core.js');

// melody helpers
assert.strictEqual(C.foldXylo(60), 72); assert.strictEqual(C.foldXylo(100), 88); assert.ok(C.foldXylo(55) >= 72 && C.foldXylo(55) <= 96);
assert.deepStrictEqual(C.melodyFromNotes([{ midi: 40, raw: 62 }, { midi: 50, raw: null }, { midi: null }]), [74, 62 + 12 * 2 > 96 ? 50 : C.foldXylo(50)].slice(0, 2));
const pl = C.createPlayer([72, 74, 76], 0.1);
assert.strictEqual(pl.next(0), 72); assert.strictEqual(pl.next(0.05), null); assert.strictEqual(pl.next(0.11), 74); assert.strictEqual(pl.next(0.3), 76); assert.strictEqual(pl.next(0.5), 72);
assert.ok(C.demoMelody().length >= 20 && C.demoMelody().every(m => m >= 72 && m <= 96));

function run(type, seed, maxSec) {
  const w = C.createWorld(type, { seed });
  let t = 0, peak = 0, events = 0, maxOut = 0;
  while (t < maxSec && !w.over) {
    for (let i = 0; i < 60; i++) { C.step(w, C.DT); }
    t += 0.5; peak = Math.max(peak, w.balls.length);
    w.balls.forEach(b => { const d = Math.hypot(b.x, b.y) + b.r - w.R; if (d > maxOut) maxOut = d; if (!isFinite(b.x) || !isFinite(b.y)) throw new Error('NaN position'); });
    events += w.events.length; w.events.length = 0;
  }
  return { w, t, peak, events, maxOut };
}
for (const type of Object.keys(C.TYPES).filter(t => t !== 'badapple')) { // badapple is ended by the game when the song finishes
  const res = [];
  for (const seed of [1, 2, 3]) {
    const r = run(type, seed, 150);
    assert.ok(r.maxOut < 1.5, type + ' stays inside ring: ' + r.maxOut);
    assert.ok(r.peak <= C.TYPES[type].cap, 'cap respected');
    assert.ok(r.w.over === 'complete', type + ' seed ' + seed + ' completes (t=' + r.t + ', balls ' + r.w.balls.length + ', red ' + r.w.redCount + ')');
    assert.ok(r.t >= 12 && r.t <= 120, type + ' pace ' + r.t + 's (ADHD-friendly: not instant, not endless)');
    assert.ok(r.events > 50, 'lots of bounces: ' + r.events);
    res.push(Math.round(r.t) + 's/' + r.peak);
  }
  console.log(type, 'complete in', res.join(' '));
}
// red zone semantics
{
  const w = C.createWorld('redzone', { seed: 5 });
  assert.strictEqual(w.redCount, 14); const before = w.balls.length;
  const b = w.balls[0]; const seg = w.lo % w.nseg; assert.ok(w.segs[seg]);
  const made = C.TYPES.redzone.bounce(w, b, seg, 300); assert.strictEqual(made, 3); assert.strictEqual(w.balls.length, before + 3); assert.strictEqual(w.redCount, 15);
  const off = (w.hi + 40) % w.nseg; assert.strictEqual(w.segs[off], 0); assert.strictEqual(C.TYPES.redzone.bounce(w, b, off, 300), 0);
}
{ const nn=[0,1,2,3,5,6].map(x=>({t:x,midi:60})); const d=C.melodyDurs(nn); assert.strictEqual(d.length,6); assert.strictEqual(d[4],1); assert.ok(d[3]===2||d[3]>1.5); const pl=C.createPlayer([72,74],0.5,[2,1]); assert.strictEqual(pl.next(0),72); assert.strictEqual(pl.next(0.9),null); assert.strictEqual(pl.next(1.0),74); assert.strictEqual(pl.next(1.4),null); assert.strictEqual(pl.next(1.5),72); }
{ const mel=[72,74,76,77,79,81,83,84,86,88,89,91,93,95,72,74,76,77,79,81]; const run=(p)=>{const pl=C.createPlayer(mel,0.1); if(p!=null)pl.setReveal(p); let n=0,t=0; for(let s=0;s<400;s++){ if(pl.next(t)!=null)n++; t+=0.05;} return n;}; const lo=run(0),hi=run(1),full=run(null); assert.ok(lo<hi,'reveal sparse<full '+lo+' '+hi); assert.ok(hi>=full*0.9); }
{ const g0=C.createWorld('redzone',{seed:1}), g2=C.createWorld('redzone',{seed:1,gm:2}), g00=C.createWorld('redzone',{seed:1,gm:0}); assert.strictEqual(g2.g, g0.g*2); assert.strictEqual(g00.g,0);
  const mk=(el)=>{const w=C.createWorld('multiply',{seed:2,el}); C.advance(w,4); let s=0; w.balls.forEach(b=>s+=Math.hypot(b.vx,b.vy)); return s/w.balls.length;}; assert.ok(mk(0.5)<mk(1),'lower bounciness is slower');
  const kp=C.createWorld('multiply',{seed:2,el:0.5,perp:60}); C.advance(kp,6); const av=(w)=>w.balls.reduce((s,b)=>s+Math.hypot(b.vx,b.vy),0)/w.balls.length; const nk=C.createWorld('multiply',{seed:2,el:0.5}); C.advance(nk,6); assert.ok(av(kp)>av(nk)+10,'keep moving raises speed '+av(kp)+' vs '+av(nk)); }
{ const pl=C.createPlayer([72,74,76,77,79,81],0.1); pl.setRange(2,4); const got=[]; let tt=0; for(let s=0;s<60;s++){const m=pl.next(tt); if(m!=null)got.push(m); tt+=0.1;} assert.deepStrictEqual(got.slice(0,4),[76,77,76,77]); const p2=C.createPlayer([72,74,76,77,79,81],0.1); p2.skip(3); assert.strictEqual(p2.next(0),77); }

// MIDI import: a tiny hand-built file with a bass line, a melody (with tempo change) and drums
{
  function vlq(n) { const b = [n & 127]; n >>= 7; while (n) { b.unshift((n & 127) | 128); n >>= 7; } return b; }
  function trk(ev) { const b = []; ev.forEach(e => b.push(...e)); b.push(0, 0xFF, 0x2F, 0); return [0x4D, 0x54, 0x72, 0x6B, (b.length >>> 24) & 255, (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255, ...b]; }
  const note = (dt, ch, n, on) => [...vlq(dt), (on ? 0x90 : 0x80) | ch, n, on ? 90 : 0];
  const tempo = [...vlq(0), 0xFF, 0x51, 3, 0x07, 0xA1, 0x20]; // 500000 us/beat
  const mel = [72, 74, 76, 77, 79, 77, 76, 74], ev = [];
  mel.forEach((n, i) => { ev.push(note(i === 0 ? 0 : 0, 0, n, true), note(240, 0, n, false)); }); // quarter notes at 480 ppq = 240 -> eighths
  const bass = [], drums = []; for (let i = 0; i < 8; i++) { bass.push(note(i ? 0 : 0, 1, 36, true), note(240, 1, 36, false)); drums.push(note(0, 9, 38, true), note(240, 9, 38, false)); }
  const file = new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 4, 0x01, 0xE0, ...trk([tempo]), ...trk(ev), ...trk(bass), ...trk(drums)]);
  const notes = C.parseMidi(file);
  assert.strictEqual(notes.length, 8 + 8 + 8, 'all notes parsed');
  const line = C.midiMelody(notes), m = C.melodyFromNotes(line);
  assert.strictEqual(line.length, 8, 'melody line picked (not bass or drums)');
  assert.deepStrictEqual(line.map(n => n.midi), mel, 'melody pitches kept in order');
  assert.ok(Math.abs(line[1].t - 0.25) < 0.01, 'timing follows tempo: ' + line[1].t);
  assert.ok(m.every(x => x >= C.XY_LOW && x <= C.XY_HIGH), 'folded into xylophone range');
  const bx = C.midiToXylo(line); for (let i = 1; i < bx.length; i++) assert.strictEqual(bx[i] - bx[i - 1], mel[i] - mel[i - 1], 'contour kept (whole-line octave shift)');
  const tk = C.midiTracks(notes); assert.ok(tk.length >= 2 && tk[0].n === 8 && tk[0].avg > tk[1].avg, 'tracks listed, melody first');
  assert.ok(C.midiDurs(line).every(x => x === 1), 'even rhythm stays even');
  assert.throws(() => C.parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])), 'rejects non-midi');
}

// A one-track piano arrangement: melody notes struck twice (16ths) over a low bass, with rests in the melody
{
  function vlq(n) { const b = [n & 127]; n >>= 7; while (n) { b.unshift((n & 127) | 128); n >>= 7; } return b; }
  const ev = [], mel = [75, 77, 78, 80, 82, 80, 78, 77, 75, 77, 78, 80]; let pend = 0;
  const on = (dt, n) => ev.push([...vlq(dt), 0x90, n, 90]), off = (dt, n) => ev.push([...vlq(dt), 0x80, n, 0]);
  mel.forEach((n, i) => { // two 16ths at 120 ticks each, bass under every note, a 16th rest after note 4
    on(pend, n); on(0, 51); off(120, n); off(0, 51); on(0, n); on(0, 51); off(120, n); off(0, 51); pend = (i === 3) ? 120 : 0; });
  const body = []; ev.forEach(e => body.push(...e)); body.push(0, 0xFF, 0x2F, 0);
  const file = new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xE0, 0x4D, 0x54, 0x72, 0x6B, (body.length >>> 24) & 255, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255, ...body]);
  const notes = C.parseMidi(file), line = C.midiMelody(notes);
  assert.deepStrictEqual(line.map(n => n.midi), mel, 'bass dropped and doubled notes merged');
  assert.ok(Math.abs(line[0].dur - 0.25) < 0.01 || line[0].dur > 0.2, 'merged note lasts both strikes: ' + line[0].dur);
  assert.strictEqual(C.midiMelody(notes, null, { melodyOnly: false, merge: false }).length, mel.length * 2, 'merge off keeps every strike');
  const dd = C.midiDurs(line); assert.ok(dd[3] > dd[2], 'the rest after note 4 lengthens its beat: ' + dd.slice(0, 5));
}

// Bad Apple mosaic: one ball triples on every bounce until packed, flies to its slot, then a stable lattice
{
  const w = C.createWorld('badapple', { seed: 3 });
  assert.strictEqual(w.balls.length, 1, 'starts with a single ball'); assert.strictEqual(w.phase, 'grow');
  let t = 0, max = 0; while (w.phase !== 'play' && t < 80) { C.step(w, C.DT); t += C.DT; max = Math.max(max, w.balls.length); }
  assert.strictEqual(w.phase, 'play', 'reaches the mosaic phase (t=' + t.toFixed(1) + ', balls ' + w.balls.length + ')'); assert.ok(t < 60, 'intro under a minute: ' + t.toFixed(1));
  assert.ok(w.balls.length > 1500 && w.balls.length <= 2100, 'lattice size ' + w.balls.length);
  assert.ok(w.balls.every(b => Math.hypot(b.x - b.hx, b.y - b.hy) < 0.01), 'every ball sits on its own slot');
  assert.strictEqual(new Set(w.balls.map(b => b.hx + ',' + b.hy)).size, w.balls.length, 'slots are unique');
  assert.ok(w.balls.every(b => Math.hypot(b.x, b.y) <= w.R - b.r + 0.01), 'all balls inside the ring');
  const hit = C.strike(w, 0, 0, 1); assert.ok(hit && hit.kick === 1, 'strike kicks a ball');
  let far = 0; for (let i = 0; i < 60; i++) { C.step(w, C.DT); far = Math.max(far, Math.hypot(hit.x - hit.hx, hit.y - hit.hy)); }
  assert.ok(far > 5, 'kicked ball moves ' + far);
  for (let i = 0; i < 600; i++) C.step(w, C.DT);
  assert.ok(w.balls.every(b => Math.hypot(b.x - b.hx, b.y - b.hy) < 1), 'balls return home');
  console.log('badapple intro', t.toFixed(1) + 's');
}
console.log('2dcr8 core ok');
