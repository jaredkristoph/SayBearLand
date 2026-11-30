(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MrCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var LANE_X = [-2.3, 0, 2.3];
  var LEN = { block: 1.6, low: 0.8, high: 0.6 };
  var JUMP_V = 9.6, GRAV = 26, SLIDE_T = 0.7, LANE_SPEED = 14;

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function create(seed) {
    var s = { rng: mulberry32(seed == null ? 1 : seed), dist: 0, speed: 13, lane: 1, x: 0, y: 0, vy: 0, slide: 0, slideQ: false, obstacles: [], coins: [], genD: 34, nid: 1, rows: 0, coinN: 0, dead: false, time: 0, ev: [], lastFree: 1 };
    fill(s); return s;
  }
  function fill(s) { while (s.genD < s.dist + 160) addRow(s); }

  function addObs(s, d, lane, kind) { s.obstacles.push({ id: s.nid++, d: d, lane: lane, kind: kind, len: LEN[kind] }); }
  function addRow(s) {
    var rng = s.rng, diff = Math.min(1, s.dist / 1400), r = rng(), d, free, i;
    d = s.genD + Math.max(17, s.speed * 0.95) + rng() * 8; s.genD = d; s.rows++;
    var kind = r < 0.38 ? 'block' : r < 0.68 ? 'low' : r < 0.86 ? 'high' : (diff > 0.25 ? 'combo' : 'block');
    var lanesUsed = [0, 0, 0];
    if (kind === 'block') {
      var two = diff > 0.2 && rng() < 0.45 + diff * 0.3; free = Math.floor(rng() * 3);
      if (!two) { var lane = Math.floor(rng() * 3); addObs(s, d, lane, 'block'); lanesUsed[lane] = 1; free = (lane + 1 + Math.floor(rng() * 2)) % 3; }
      else for (i = 0; i < 3; i++) if (i !== free) { addObs(s, d, i, 'block'); lanesUsed[i] = 1; }
    } else if (kind === 'low') {
      var all = rng() < 0.45 + diff * 0.2, skip = Math.floor(rng() * 3);
      for (i = 0; i < 3; i++) if (all || i !== skip) { addObs(s, d, i, 'low'); lanesUsed[i] = 2; }
      free = all ? 1 : skip;
    } else if (kind === 'high') { for (i = 0; i < 3; i++) { addObs(s, d, i, 'high'); lanesUsed[i] = 3; } free = 1; }
    else { var bl = Math.floor(rng() * 3); for (i = 0; i < 3; i++) { addObs(s, d, i, i === bl ? 'block' : 'low'); lanesUsed[i] = i === bl ? 1 : 2; } free = (bl + 1) % 3; }
    // coins: a line in the gap before the row (in a lane the player can use), or an arc over low barriers
    if (rng() < 0.8) {
      var cl = free, arc = false;
      if (kind === 'low' || kind === 'combo') { var cand = []; for (i = 0; i < 3; i++) if (lanesUsed[i] === 2) cand.push(i); if (cand.length && rng() < 0.6) { cl = cand[Math.floor(rng() * cand.length)]; arc = true; } }
      if (arc) for (i = 0; i < 5; i++) s.coins.push({ id: s.nid++, d: d - 3.4 + i * 1.8, lane: cl, y: 0.9 + 1.25 * Math.sin(i / 4 * Math.PI), got: false });
      else { var n = 5 + Math.floor(rng() * 4); for (i = 0; i < n; i++) s.coins.push({ id: s.nid++, d: d - 3 - n * 1.8 + i * 1.8, lane: cl, y: 0.9, got: false }); }
    }
  }

  function moveLane(s, dir) { if (s.dead) return; var n = clamp(s.lane + dir, 0, 2); if (n !== s.lane) { s.lane = n; s.ev.push({ t: 'lane' }); } }
  function jump(s) { if (s.dead) return; if (s.y <= 0.001 && s.vy <= 0) { s.vy = JUMP_V; s.slide = 0; s.ev.push({ t: 'jump' }); } }
  function slide(s) { if (s.dead) return; if (s.y > 0.001) { s.vy = Math.min(s.vy, -16); s.slideQ = true; } else if (s.slide <= 0) { s.slide = SLIDE_T; s.ev.push({ t: 'slide' }); } }

  function step(s, dt) {
    if (s.dead) return;
    s.time += dt; s.speed = Math.min(28, 13 + s.dist * 0.0045); s.dist += s.speed * dt;
    var dx = LANE_X[s.lane] - s.x; s.x += clamp(dx, -LANE_SPEED * dt, LANE_SPEED * dt);
    if (s.y > 0 || s.vy > 0) { s.vy -= GRAV * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; s.ev.push({ t: 'land' }); if (s.slideQ) { s.slideQ = false; s.slide = SLIDE_T; s.ev.push({ t: 'slide' }); } } }
    if (s.slide > 0) s.slide = Math.max(0, s.slide - dt);
    var i, o, c, pd0 = s.dist - 0.3, pd1 = s.dist + 0.3;
    for (i = 0; i < s.obstacles.length; i++) {
      o = s.obstacles[i]; if (o.d > pd1 || o.d + o.len < pd0) continue;
      if (Math.abs(s.x - LANE_X[o.lane]) >= 1.0) continue;
      if (o.kind === 'block' || (o.kind === 'low' && s.y < 0.85) || (o.kind === 'high' && s.slide <= 0)) { s.dead = true; s.ev.push({ t: 'crash', kind: o.kind }); return; }
    }
    for (i = 0; i < s.coins.length; i++) {
      c = s.coins[i]; if (c.got || Math.abs(c.d - s.dist) > 0.9) continue;
      if (Math.abs(s.x - LANE_X[c.lane]) < 1.2 && Math.abs(s.y + 0.9 - c.y) < 1.2) { c.got = true; s.coinN++; s.ev.push({ t: 'coin', id: c.id }); }
    }
    while (s.obstacles.length && s.obstacles[0].d + s.obstacles[0].len < s.dist - 14) s.obstacles.shift();
    while (s.coins.length && s.coins[0].d < s.dist - 14) s.coins.shift();
    fill(s);
  }
  function score(s) { return Math.floor(s.dist) + s.coinN * 10; }

  // A simple player used by the tests and by the title screen. Picks the cheapest lane for the next row, then jumps or slides on time.
  function bot(s) {
    var i, o, nd = 1e9, row = [];
    for (i = 0; i < s.obstacles.length; i++) { o = s.obstacles[i]; if (o.d + o.len < s.dist - 0.2) continue; if (o.d < nd - 0.01) nd = o.d; }
    for (i = 0; i < s.obstacles.length; i++) { o = s.obstacles[i]; if (Math.abs(o.d - nd) < 0.05) row.push(o); }
    if (!row.length || nd - s.dist > Math.max(24, s.speed * 1.1)) return;
    var cost = [0, 0, 0]; row.forEach(function (o2) { cost[o2.lane] = Math.max(cost[o2.lane], o2.kind === 'block' ? 99 : 1); });
    var cur = s.lane, best = cur;
    if (cost[cur] >= 99) { var order = cur === 0 ? [1, 2] : cur === 2 ? [1, 0] : [0, 2]; best = order.find(function (l) { return cost[l] < 99; }); if (best == null) best = cur; }
    else if (cost[cur] === 1) { var alt = [0, 1, 2].filter(function (l) { return cost[l] === 0; }).sort(function (a, b) { return Math.abs(a - cur) - Math.abs(b - cur); })[0]; if (alt != null && Math.abs(alt - cur) === 1) best = alt; }
    if (best !== s.lane) { var ahead = nd - s.dist; if (Math.abs(LANE_X[best] - s.x) < 5 || ahead > 6) moveLane(s, best > s.lane ? 1 : -1); }
    var mine = row.filter(function (o2) { return o2.lane === s.lane; })[0], kind = mine && Math.abs(s.x - LANE_X[mine.lane]) < 1.4 ? mine.kind : null, gap = nd - s.dist;
    if (kind === 'low' && gap < s.speed * 0.32 && gap > 0) jump(s);
    if (kind === 'high' && gap < s.speed * 0.15 && gap > 0) slide(s);
  }

  return { LANE_X: LANE_X, LEN: LEN, create: create, step: step, moveLane: moveLane, jump: jump, slide: slide, score: score, bot: bot, mulberry32: mulberry32, JUMP_V: JUMP_V, SLIDE_T: SLIDE_T };
});
