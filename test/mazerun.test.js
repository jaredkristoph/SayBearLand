const assert = require('assert');
const M = require('../public/mazerun/core.js');
// fairness: a row never blocks every lane, and every row has a lane the runner can pass
for (const seed of [1, 2, 3, 4, 5]) {
  const s = M.create(seed); M.step(s, 1 / 60);
  s.rowList.forEach(r => { if (r.allowed) assert.ok(r.allowed.some(Boolean), 'row has a passable lane'); });
  const kinds = new Set(s.rowList.map(r => r.kind)); assert.ok(kinds.has('pit') && kinds.has('wrecker') && kinds.has('boulder'), 'cliff, wrecking ball and boulder show up early');
}
// idle player eventually crashes; actions behave
{ const s = M.create(2); let t = 0; while (!s.dead && t < 60) { M.step(s, 1 / 60); t += 1 / 60; } assert.ok(s.dead, 'idle player crashes'); }
{ const s = M.create(3); M.jump(s); M.step(s, 1 / 60); assert.ok(s.y > 0 && s.vy > 0, 'jump lifts'); let peak = 0; for (let i = 0; i < 90; i++) { M.step(s, 1 / 60); peak = Math.max(peak, s.y); } assert.ok(peak > 1.4 && peak < 2.4, 'jump height ' + peak); }
{ const s = M.create(3); M.moveLane(s, -1); M.moveLane(s, -1); assert.strictEqual(s.lane, 0); M.moveLane(s, 1); assert.strictEqual(s.lane, 1); }
// the bot survives long runs and gets EVERY coin (dt 1/60 and 1/30)
const seen = {};
for (const sp of ['normal', 'fast', 'crazy']) for (const dt of [1 / 60, 1 / 30]) for (let seed = 1; seed <= 24; seed++) {
  const s = M.create(seed, { speed: sp }); let t = 0;
  while (!s.dead && t < 150) { M.bot(s); M.step(s, dt); s.ev.forEach(e => { if (e.t === 'crash') seen[e.kind] = 1; }); s.ev.length = 0; t += dt; }
  assert.ok(!s.dead, sp + ' bot survives 150s on seed ' + seed + ' dt ' + dt.toFixed(3) + ' (died at ' + Math.round(s.dist) + 'm)');
  assert.strictEqual(s.coinMiss, 0, 'missed coins ' + s.coinMiss + ' seed ' + seed + ' dt ' + dt.toFixed(3));
  const ahead = s.coins.filter(c => !c.got && c.d > s.dist - 1).length; assert.ok(s.coinN > 60 && s.coinN + ahead >= s.coinGen - 1, 'coins ' + s.coinN + '+' + ahead + '/' + s.coinGen);
}
// cliffs kill a runner that does not jump; wrecking balls and boulders can hit
for (const k of ['pit', 'wrecker', 'boulder']) {
  let hit = false;
  for (let seed = 1; seed <= 12 && !hit; seed++) { const s = M.create(seed); const row = s.rowList.find(r => r.kind === k); let t = 0; while (!s.dead && t < 40) { // dodge everything else but ignore this kind
      const r = s.rowList.find(q => q.end > s.dist - 0.2); const orig = s.rowList; if (r && r.kind !== k) M.bot(s); M.step(s, 1 / 60); t += 1 / 60; if (s.ev.some(e => e.t === 'crash' && e.kind === k)) hit = true; s.ev.length = 0; } }
  assert.ok(hit, k + ' can kill');
}
// finish ending: reaches the gate at about the chosen length; hit ending: crashes into the wall there
for (const T of [15, 30, 60]) for (const seed of [1, 2, 3, 4]) {
  let s = M.create(seed, { finishT: T, ending: 'finish' }), t = 0;
  while (!s.won && !s.dead && t < T + 10) { M.bot(s); M.step(s, 1 / 60); t += 1 / 60; }
  assert.ok(s.won && !s.dead, 'finish reached T ' + T + ' seed ' + seed); assert.ok(Math.abs(t - T) < 0.6, 'finish time ' + t); assert.strictEqual(s.coinMiss, 0);
  for (const doom of ['fence', 'cliff', 'boulder']) { s = M.create(seed, { finishT: T, ending: 'hit', doom }); t = 0;
  while (!s.dead && !s.won && t < T + 10) { M.bot(s); M.step(s, 1 / 60); t += 1 / 60; }
  assert.ok(s.dead && !s.won, 'hit ending ' + doom + ' crashes T ' + T + ' seed ' + seed); assert.ok(Math.abs(t - T) < 0.6, 'hit time ' + t + ' ' + doom); assert.strictEqual(s.coinMiss, 0); }
}
console.log('mazerun core ok', Object.keys(seen).join(',') || '');
