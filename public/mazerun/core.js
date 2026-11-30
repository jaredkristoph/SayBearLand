(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MrCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var LANE_X = [-2.3, 0, 2.3];
  var LEN = { block: 1.6, low: 0.8, high: 0.6, wrecker: 1.8, boulder: 2.2, wall: 1.6 };
  var JUMP_V = 9.6, GRAV = 26, SLIDE_T = 0.7, LANE_SPEED = 14;
  var WRECK_AMP = 3.3, BOULDER_V = 9, BOULDER_ON = 30;
  var JF = { low: 0.32, pit: 0.2 }; // jump trigger distance, in seconds of running

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var PROFS = { normal: [13, 0.0045, 28], fast: [22, 0.012, 34], crazy: [28, 0.02, 40] }, PROF = PROFS.normal;
  function speedAt(d) { return Math.min(PROF[2], PROF[0] + d * PROF[1]); }
  function distAtTime(T) { var t = 0, d = 0, dt = 0.005; while (t < T) { d += speedAt(d) * dt; t += dt; } return d; }
  function wreckX(o, time) { return WRECK_AMP * Math.sin(2 * Math.PI * time / o.per + o.ph); }
  // seconds until the runner (at distance dist) reaches distance d, keeping the normal speed profile
  function eta(dist, d) { var t = 0, x = dist; while (x < d) { var st = Math.min(1, d - x); x += st; t += st / speedAt(x); } return t; }

  function create(seed, opt) {
    opt = opt || {}; PROF = PROFS[opt.speed] || PROFS.normal;
    var s = { rng: mulberry32(seed == null ? 1 : seed), dist: 0, speed: speedAt(0), lane: 1, x: 0, y: 0, vy: 0, slide: 0, slideQ: false, obstacles: [], coins: [], rowList: [], genD: 34, lastEnd: 20, nid: 1, rows: 0, coinN: 0, coinGen: 0, coinMiss: 0, dead: false, won: false, winT: 0, fell: false, time: 0, ev: [], finishD: 0, ending: 'finish', genDone: false };
    if (opt.finishT > 0) { s.finishD = distAtTime(opt.finishT); s.ending = opt.ending === 'hit' ? 'hit' : 'finish';
      if (s.ending === 'hit') { // the finale: a fence across the corridor, a cliff, or a boulder, picked at random
        var dr = mulberry32((seed == null ? 1 : seed) * 7 + 13), dk = opt.doom || ['fence', 'cliff', 'boulder'][Math.floor(dr() * 3)]; s.doom = dk;
        if (dk === 'fence') for (var fi = 0; fi < 3; fi++) addObs(s, s.finishD, fi, 'block', { look: 'fence' });
        else if (dk === 'cliff') for (var ci = 0; ci < 3; ci++) addObs(s, s.finishD - 1, ci, 'pit', { len: 5, doom: true });
      } }
    fill(s); return s;
  }
  function fill(s) { while (!s.genDone && s.genD < s.dist + 170) addRow(s); }
  function addObs(s, d, lane, kind, extra) { var o = { id: s.nid++, d: d, lane: lane, kind: kind, len: LEN[kind] || 1 }; if (extra) for (var k in extra) o[k] = extra[k]; s.obstacles.push(o); return o; }

  var INTRO = ['block', 'pit', 'low', 'wrecker', 'boulder', 'high'];
  function pickKind(s) {
    if (s.rows < INTRO.length) return INTRO[s.rows];
    var r = s.rng(), diff = Math.min(1, s.genD / 1200);
    if (r < 0.2) return 'block'; if (r < 0.36) return 'low'; if (r < 0.46) return 'high';
    if (r < 0.56) return diff > 0.1 ? 'combo' : 'block';
    if (r < 0.74) return 'pit'; if (r < 0.88) return 'wrecker'; return 'boulder';
  }

  function addRow(s) {
    var rng = s.rng, kind = pickKind(s), v0 = speedAt(s.genD), diff = Math.min(1, s.genD / 1200), i;
    var gap = Math.max(20, v0 * 1.0) + rng() * 8; if (kind === 'boulder') gap = Math.max(gap, 58 + rng() * 6);
    var d = s.genD + gap, v = speedAt(d), len, allowed = [1, 1, 1], laneKind = ['none', 'none', 'none'], objs = [];
    if (s.finishD && d > s.finishD - 60) { s.genDone = true; return; }
    s.genD = d; s.rows++;
    if (kind === 'block') {
      len = LEN.block; var two = rng() < 0.3 + diff * 0.35, free = Math.floor(rng() * 3), bl = Math.floor(rng() * 3);
      for (i = 0; i < 3; i++) { var blocked = two ? i !== free : i === bl; if (blocked) { objs.push(addObs(s, d, i, 'block')); allowed[i] = 0; laneKind[i] = 'block'; } }
    } else if (kind === 'low') {
      len = LEN.low; var all = rng() < 0.45 + diff * 0.2, skip = Math.floor(rng() * 3);
      for (i = 0; i < 3; i++) if (all || i !== skip) { objs.push(addObs(s, d, i, 'low')); laneKind[i] = 'low'; }
    } else if (kind === 'high') {
      len = LEN.high; for (i = 0; i < 3; i++) { objs.push(addObs(s, d, i, 'high')); laneKind[i] = 'high'; }
    } else if (kind === 'combo') {
      len = LEN.block; var cb = Math.floor(rng() * 3);
      for (i = 0; i < 3; i++) { var kk = i === cb ? 'block' : 'low'; objs.push(addObs(s, d, i, kk)); laneKind[i] = kk; if (kk === 'block') allowed[i] = 0; }
    } else if (kind === 'pit') {
      len = 4 + rng() * 2; var np = rng() < 0.4 + diff * 0.2 ? 3 : (rng() < 0.5 ? 1 : 2), order = [0, 1, 2].sort(function () { return rng() - 0.5; });
      for (i = 0; i < np; i++) { objs.push(addObs(s, d, order[i], 'pit', { len: len })); laneKind[order[i]] = 'pit'; }
    } else if (kind === 'wrecker') {
      len = LEN.wrecker; objs.push(addObs(s, d, 1, 'wrecker', { per: 2.6 + rng() * 0.8, ph: rng() * 6.283 })); allowed = null;
    } else { // boulder
      len = LEN.boulder; var bn = Math.floor(rng() * 3); objs.push(addObs(s, d, bn, 'boulder', { bd: d, on: false })); allowed[bn] = 0; laneKind[bn] = 'boulder';
    }
    var row = { id: s.rows, d: d, end: d + len, kind: kind, allowed: allowed, laneKind: laneKind, objs: objs, cl: -1 };
    // coins: a line (or an arc over a jump) in a lane the runner can use; none before swinging balls
    if (kind !== 'wrecker' && rng() < 0.88) {
      var cand = []; for (i = 0; i < 3; i++) if (allowed[i]) cand.push(i);
      var cl = cand[Math.floor(rng() * cand.length)], lk = laneKind[cl], jf = lk === 'low' ? JF.low : lk === 'pit' ? JF.pit : 0, ws = s.lastEnd + 0.33 * v + 4, we = d - (jf ? jf * v + 3 : 7), n = Math.floor((we - ws) / 1.8) + 1;
      row.cl = cl;
      if (n >= 3) { n = Math.min(n, 7); for (i = 0; i < n; i++) s.coins.push({ id: s.nid++, d: ws + i * 1.8, lane: cl, y: 0.9, got: false }), s.coinGen++; }
      if (jf) row.arcEnd = d - jf * v + v * 0.62;
      if (jf) for (i = 0; i < 5; i++) { var t = 0.18 + i * 0.11; s.coins.push({ id: s.nid++, d: d - jf * v + v * t, lane: cl, y: 0.9 + JUMP_V * t - 0.5 * GRAV * t * t, got: false }); s.coinGen++; }
    }
    if (row.arcEnd) row.end = Math.max(row.end, row.arcEnd + 1.0);
    s.rowList.push(row); s.lastEnd = row.end;
  }

  function moveLane(s, dir) { if (s.dead || s.won) return; var n = clamp(s.lane + dir, 0, 2); if (n !== s.lane) { s.lane = n; s.ev.push({ t: 'lane' }); } }
  function jump(s) { if (s.dead || s.won) return; if (s.y <= 0.001 && s.vy <= 0) { s.vy = JUMP_V; s.slide = 0; s.ev.push({ t: 'jump' }); } }
  function slide(s) { if (s.dead || s.won) return; if (s.y > 0.001) { s.vy = Math.min(s.vy, -16); s.slideQ = true; } else if (s.slide <= 0) { s.slide = SLIDE_T; s.ev.push({ t: 'slide' }); } }

  function kill(s, kind, look) { s.dead = true; if (kind === 'pit') s.fell = true; s.ev.push({ t: 'crash', kind: kind, look: look }); }

  function step(s, dt) {
    if (s.dead) return;
    s.time += dt;
    if (s.won) { s.winT += dt; s.speed = Math.max(0, s.speed - 42 * dt); s.dist += s.speed * dt; var dxw = LANE_X[1] - s.x; s.x += clamp(dxw, -LANE_SPEED * dt, LANE_SPEED * dt); if (s.y > 0 || s.vy > 0) { s.vy -= GRAV * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } } if (s.slide > 0) s.slide = Math.max(0, s.slide - dt); return; }
    if (s.doom === 'boulder' && !s.doomed && s.finishD - s.dist < 70) { s.doomed = true; var vv = speedAt(s.finishD); addObs(s, s.finishD + BOULDER_ON - BOULDER_ON * vv / (vv + BOULDER_V), s.lane, 'boulder', { bd: s.finishD + BOULDER_ON - BOULDER_ON * vv / (vv + BOULDER_V), on: false }); }
    var pd = s.dist; s.speed = speedAt(s.dist); s.dist += s.speed * dt;
    var dx = LANE_X[s.lane] - s.x; s.x += clamp(dx, -LANE_SPEED * dt, LANE_SPEED * dt);
    if (s.y > 0 || s.vy > 0) { s.vy -= GRAV * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; s.ev.push({ t: 'land' }); if (s.slideQ) { s.slideQ = false; s.slide = SLIDE_T; s.ev.push({ t: 'slide' }); } } }
    if (s.slide > 0) s.slide = Math.max(0, s.slide - dt);
    var i, o, c;
    for (i = 0; i < s.obstacles.length; i++) {
      o = s.obstacles[i];
      if (o.kind === 'boulder') {
        if (!o.on && o.d - s.dist < BOULDER_ON) o.on = true;
        if (o.on) o.bd -= BOULDER_V * dt;
        if (Math.abs(s.x - LANE_X[o.lane]) < 1.15 && s.dist + 0.3 > Math.min(o.bd, o.bd + BOULDER_V * dt) - 1.1 && pd - 0.3 < o.bd + 1.1 + 0.2 && s.dist - 0.3 < Math.max(o.bd, pd) + 1.1) { kill(s, 'boulder'); return; }
        continue;
      }
      if (o.kind === 'wrecker') {
        if (s.dist > o.d - 0.3 && pd < o.d + o.len + 0.3 && Math.abs(s.x - wreckX(o, s.time)) < 1.3) { kill(s, 'wrecker'); return; }
        continue;
      }
      if (o.kind === 'wall') { if (s.dist + 0.3 > o.d) { kill(s, 'wall'); return; } continue; }
      if (o.d > s.dist + 0.3 || o.d + o.len < pd - 0.3) continue;
      if (Math.abs(s.x - LANE_X[o.lane]) >= 1.0) continue;
      if (o.kind === 'pit') { if (s.y < 0.35 && s.dist > o.d + 0.35 && s.dist < o.d + o.len - 0.35) { kill(s, 'pit'); return; } continue; }
      if (o.kind === 'block' || (o.kind === 'low' && s.y < 0.85) || (o.kind === 'high' && s.slide <= 0)) { kill(s, o.kind, o.look); return; }
    }
    for (i = 0; i < s.coins.length; i++) {
      c = s.coins[i]; if (c.got || c.d < pd - 0.9 || c.d > s.dist + 0.9) continue;
      if (Math.abs(s.x - LANE_X[c.lane]) < 1.2 && Math.abs(s.y + 0.9 - c.y) < 1.2) { c.got = true; s.coinN++; s.ev.push({ t: 'coin', id: c.id }); }
    }
    if (s.finishD && s.ending === 'finish' && s.dist >= s.finishD) { s.won = true; s.ev.push({ t: 'finish' }); }
    s.obstacles = s.obstacles.filter(function (q) { return (q.kind === 'boulder' ? q.bd + q.len : q.d + q.len) >= s.dist - 14; });
    while (s.coins.length && s.coins[0].d < s.dist - 14) { if (!s.coins[0].got) s.coinMiss++; s.coins.shift(); }
    while (s.rowList.length && s.rowList[0].end < s.dist - 14) s.rowList.shift();
    fill(s);
  }
  function score(s) { return Math.floor(s.dist) + s.coinN * 10; }

  // Autopilot: plans one row at a time. It always sits in the lane that holds the next coins, so it picks up every one.
  function bot(s) {
    if (s.dead || s.won) return;
    var i, r = null; for (i = 0; i < s.rowList.length; i++) if (s.rowList[i].end > s.dist - 0.2) { r = s.rowList[i]; break; }
    if (!r) { if (s.lane !== 1 && s.dist > 0) { /* nothing ahead: stay */ } return; }
    var target = s.lane, gap = r.d - s.dist;
    if (r.kind === 'wrecker') {
      var o = r.objs[0], ta = eta(s.dist, r.d + 0.9) + s.time, cl3 = [0, 0, 0], L, k, ok = [];
      for (L = 0; L < 3; L++) { var cc = 99; for (k = -3; k <= 3; k++) cc = Math.min(cc, Math.abs(wreckX(o, ta + k * 0.06) - LANE_X[L])); cl3[L] = cc; if (cc >= 1.9) ok.push(L); }
      if (cl3[s.lane] >= 1.9 || !ok.length) target = ok.length ? s.lane : cl3.indexOf(Math.max.apply(null, cl3));
      else target = ok.sort(function (p, q) { return Math.abs(p - s.lane) - Math.abs(q - s.lane); })[0];
    } else if (r.cl >= 0) target = r.cl;
    else { var bestL = s.lane, bl = 9; for (i = 0; i < 3; i++) if (r.allowed[i]) { var cost = (r.laneKind[i] === 'none' ? 0 : 3) + Math.abs(i - s.lane); if (cost < bl) { bl = cost; bestL = i; } } target = bestL; }
    if (r.kind !== 'wrecker' && r.allowed && !r.allowed[target]) target = s.lane;
    if (target !== s.lane && gap > 1.0) moveLane(s, target > s.lane ? 1 : -1);
    var lk = r.laneKind[s.lane], ob = null; for (i = 0; i < r.objs.length; i++) if (r.objs[i].lane === s.lane) ob = r.objs[i];
    if (ob && Math.abs(s.x - LANE_X[s.lane]) < 1.4 && gap > 0) {
      if (lk === 'low' && gap < s.speed * JF.low) jump(s);
      else if (lk === 'pit' && gap < s.speed * JF.pit) jump(s);
      else if (lk === 'high' && gap < s.speed * 0.15) slide(s);
    }
  }

  return { LANE_X: LANE_X, LEN: LEN, create: create, step: step, moveLane: moveLane, jump: jump, slide: slide, score: score, bot: bot, mulberry32: mulberry32, JUMP_V: JUMP_V, SLIDE_T: SLIDE_T, distAtTime: distAtTime, wreckX: wreckX, speedAt: speedAt, WRECK_AMP: WRECK_AMP, BOULDER_V: BOULDER_V };
});
