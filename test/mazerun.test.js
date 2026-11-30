const assert = require('assert');
const M = require('../public/mazerun/core.js');
// generation fairness: every row leaves at least one lane that needs no lane change dodge into a block
for (const seed of [1, 2, 3, 4, 5]) {
  const s = M.create(seed); M.step(s, 1 / 60);
  const rows = {}; s.obstacles.forEach(o => { (rows[o.d.toFixed(3)] = rows[o.d.toFixed(3)] || []).push(o); });
  Object.values(rows).forEach(r => { const blocked = new Set(r.filter(o => o.kind === 'block').map(o => o.lane)); assert.ok(blocked.size < 3, 'a row never blocks all lanes'); });
}
// idle player eventually crashes; actions behave
{ const s = M.create(2); let t = 0; while (!s.dead && t < 60) { M.step(s, 1 / 60); t += 1 / 60; } assert.ok(s.dead, 'idle player crashes'); }
{ const s = M.create(3); M.jump(s); M.step(s, 1 / 60); assert.ok(s.y > 0 && s.vy > 0, 'jump lifts'); let peak = 0; for (let i = 0; i < 90; i++) { M.step(s, 1 / 60); peak = Math.max(peak, s.y); } assert.ok(peak > 1.4 && peak < 2.4, 'jump height ' + peak); assert.ok(s.y === 0 || s.dead, 'lands'); }
{ const s = M.create(3); M.moveLane(s, -1); M.moveLane(s, -1); assert.strictEqual(s.lane, 0); M.moveLane(s, 1); assert.strictEqual(s.lane, 1); }
// the bot (perfect timing) survives a long run on several seeds, collects coins, speed ramps and stays capped
for (const seed of [1, 2, 3, 4, 5, 6]) {
  const s = M.create(seed); let t = 0; const dt = 1 / 60;
  while (!s.dead && t < 150) { M.bot(s); M.step(s, dt); s.ev.length = 0; t += dt; }
  assert.ok(!s.dead, 'bot survives 150s on seed ' + seed + ' (died at ' + Math.round(s.dist) + 'm)');
  assert.ok(s.coinN > 30, 'coins collected ' + s.coinN); assert.ok(s.speed <= 28.0001 && s.speed > 20);
  console.log('seed', seed, 'dist', Math.round(s.dist), 'coins', s.coinN, 'score', M.score(s));
}
console.log('mazerun core ok');
