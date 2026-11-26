const assert = require('assert');
const S = require('../public/songsong/core.js');
const SR = 22050;

function synth(notes, total) { // notes: [t, midi, dur]
  const x = new Float32Array(Math.floor(total * SR));
  notes.forEach(([t, m, d]) => {
    const f = 440 * Math.pow(2, (m - 69) / 12), s0 = Math.floor(t * SR), n = Math.floor(d * SR);
    for (let i = 0; i < n && s0 + i < x.length; i++) {
      const env = Math.min(1, i / (0.01 * SR)) * Math.min(1, (n - i) / (0.06 * SR)) * Math.exp(-i / SR * 2.5);
      let v = 0; for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * f * h * i / SR) / h;
      x[s0 + i] += 0.3 * env * v;
    }
  });
  return x;
}
// pitch + folding
assert.strictEqual(S.fold(80), 68 - 0 > 66 ? 56 : 68);
assert.strictEqual(S.fold(30), 42);
assert.ok(S.fold(72) >= S.BARI_LOW && S.fold(72) <= S.BARI_HIGH);
assert.strictEqual(S.noteName(60), 'C4');
{
  const f = 220, x = new Float32Array(4096); for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * f * i / 11025) + 0.4 * Math.sin(4 * Math.PI * f * i / 11025);
  const hz = S.yin(x, 100, 1024, 11025, 55, 800); assert.ok(Math.abs(hz - f) < 2, 'yin ' + hz);
}
// chart from synthetic melody
const melody = [[1.0, 57], [1.6, 60], [2.2, 64], [2.8, 62], [3.4, 55], [4.0, 59], [4.6, 67], [5.2, 64]];
const audio = synth(melody.map(m => [m[0], m[1], 0.5]), 6.5);
const chart = S.buildChart(audio, SR, { mode: 'easy' });
const chartDrums = chart.notes.filter(n => n.lane >= 3); chart.notes = chart.notes.filter(n => n.lane < 3);
assert.ok(chart.notes.length >= 7 && chart.notes.length <= 9, 'notes ' + chart.notes.length);
melody.forEach(([t, m]) => {
  const n = chart.notes.find(n => Math.abs(n.t - t) < 0.07);
  assert.ok(n, 'onset near ' + t);
  assert.strictEqual(((n.raw % 12) + 12) % 12, m % 12, 'pitch class at ' + t + ' got ' + n.raw);
  assert.ok(n.midi >= S.BARI_LOW && n.midi <= S.BARI_HIGH);
  assert.ok(n.lane >= 0 && n.lane <= 2 && n.dur >= 0.22);
});
// notes sit on a steady beat
for (let i = 1; i < chart.notes.length; i++) { const g = chart.notes[i].t - chart.notes[i - 1].t, k = Math.round(g / 0.6); assert.ok(k >= 1 && Math.abs(g - k * 0.6) < 0.08, 'gap ' + g); }
// lanes follow contour
const c2 = S.assignLanes([{ midi: 50 }, { midi: 55 }, { midi: 55 }, { midi: 48 }]);
assert.deepStrictEqual(c2.map(n => n.lane), [1, 2, 1, 0]);
// density: easy has fewer notes and min gap
const busy = []; for (let i = 0; i < 40; i++) busy.push({ t: 1 + i * 0.2, strength: 1 + (i % 5) });
const e = S.select(busy, 'easy', 10), n = S.select(busy, 'normal', 10);
assert.ok(e.length < n.length);
for (let i = 1; i < e.length; i++) assert.ok(e[i].t - e[i - 1].t >= 0.5 - 1e-9);
// scoring
assert.strictEqual(S.judge(0.05, 'easy'), 'perfect'); assert.strictEqual(S.judge(0.2, 'easy'), 'good'); assert.strictEqual(S.judge(0.2, 'normal'), null);
const sc = S.newScore(); for (let i = 0; i < 10; i++) S.applyJudge(sc, 'perfect'); S.applyJudge(sc, null);
assert.strictEqual(sc.miss, 1); assert.strictEqual(sc.combo, 0); assert.strictEqual(sc.best, 10); assert.strictEqual(S.stars(sc), 3);
// tryHit picks nearest unhit note in lane
const ns = [{ t: 1, lane: 0 }, { t: 1.1, lane: 1 }, { t: 2, lane: 0 }];
assert.strictEqual(S.tryHit(ns, 1, 1.05, 'easy'), ns[1]);
assert.strictEqual(S.tryHit(ns, 2, 1.05, 'easy'), null);
ns[0].state = 'hit'; assert.strictEqual(S.tryHit(ns, 0, 1.0, 'easy'), null);
// drums sit halfway between sax notes, in lanes 3..5
{
  const sax = chart.notes, dr = chartDrums;
  assert.ok(dr.length >= 2 && sax.length >= 6, 'drums ' + dr.length);
  dr.forEach(d => { assert.ok(['kick', 'snare', 'hat'].includes(d.drum) && S.DRUM_LANE[d.drum] === d.lane); assert.ok(sax.some((a, i) => sax[i + 1] && a.t < d.t && sax[i + 1].t > d.t && Math.abs(d.t - (a.t + sax[i + 1].t) / 2) < 1e-6)); });
  const nm = S.buildChart(audio, SR, { mode: 'normal' }).notes.filter(n => n.lane >= 3);
  assert.ok(nm.length > dr.length && nm.some(n => n.drum === 'hat'), 'normal has more drums incl. hat');
  const ns = [{ t: 1, lane: 3 }, { t: 1.2, lane: 0 }]; assert.strictEqual(S.tryHit(ns, 3, 1.05, 'easy'), ns[0]);
  assert.ok(S.chartFromMelody(S.DEMO.melody, S.DEMO.bpm).notes.some(n => n.lane >= 3));
}
// long holds
const hm = S.mergeHolds([{ t: 1, midi: 50 }, { t: 1.6, midi: 50 }, { t: 2.2, midi: 50 }, { t: 2.8, midi: 55 }], 1, 0.6);
assert.strictEqual(hm.length, 2); assert.ok(hm[0].hold && Math.abs(hm[0].len - (1.2 + 0.51)) < 1e-9); assert.ok(!hm[1].hold);
const m = S.newScore(); m.combo = 0; assert.strictEqual(S.multiplier(m), 1); m.combo = 8; assert.strictEqual(S.multiplier(m), 2); m.combo = 99; assert.strictEqual(S.multiplier(m), 4);
S.holdBonus(m, 2); assert.strictEqual(m.score, 15 * 2 * 4);
assert.ok(S.chartFromMelody(S.DEMO.melody, S.DEMO.bpm).notes.some(n => n.hold && n.len > 1));
// demo chart
const d = S.chartFromMelody(S.DEMO.melody, S.DEMO.bpm); assert.ok(d.notes.filter(n => n.lane < 3).length === S.DEMO.melody.length && d.duration > 20);
console.log('songsong core ok (' + chart.notes.length + ' notes, bpm ' + chart.bpm + ')');
