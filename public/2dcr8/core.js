(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CrCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DT = 1 / 120;
  var XY_LOW = 72, XY_HIGH = 96;                      // xylophone range C5..C7

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function foldXylo(m) { while (m < XY_LOW) m += 12; while (m > XY_HIGH) m -= 12; return m; }

  // ---- sim types ------------------------------------------------------------------------------
  // Coordinates are centred on the ring (0,0). Each type: setup(w), bounce(w, ball, seg, impact), tick(w, dt), caption(w).
  var TYPES = {
    redzone: {
      title: 'Red Zone Takeover', blurb: 'Every red-zone bounce spawns 3 balls and grows the zone, until the whole ring is red.',
      cap: 1200, gravity: 260, nseg: 180,
      setup: function (w) {
        var s0 = Math.floor(w.rng() * w.nseg); w.lo = s0; w.hi = s0 + 13; w.sinceRed = 0; w.flip = 0; w.budget = 1;
        for (var i = 0; i <= 13; i++) w.segs[(s0 + i) % w.nseg] = 1;
        w.redCount = 14;
        addBall(w, 0, -w.R * 0.35, 380, -120, 14, { lead: true, hue: 95 });
        for (var k = 0; k < 4; k++) addBall(w, (w.rng() - .5) * 140, (w.rng() - .5) * 140, (w.rng() - .5) * 600, (w.rng() - .5) * 600, 7, { hue: 12 });
      },
      bounce: function (w, b, seg) {
        if (!w.segs[seg] || w.budget < 1 || b.cool > 0) return 0;
        w.budget -= 1; b.cool = 0.5; w.sinceRed = 0; var made = 0;
        for (var i = 0; i < 3; i++) if (spawnNear(w, b, 7, 12)) made++;
        growRed(w, 1); return made;
      },
      tick: function (w, dt) {
        w.budget = Math.min(8, w.budget + dt * (0.9 + 0.045 * w.balls.length)); w.balls.forEach(function (b) { if (b.cool > 0) b.cool -= dt; });
        w.sinceRed += dt;
        if (w.sinceRed > 2.2 && !w.over) { w.sinceRed = 1.4; growRed(w, 1); }       // pace guard: the zone keeps creeping so it never stalls
        if (w.redCount >= w.nseg && !w.over) w.over = 'complete';
      },
      caption: function (w) { return [['Every ', '#fff'], ['RED ZONE', '#ff6a4d'], [' bounce spawns 3', '#fff'], ['\nuntil the whole ring is ', '#fff'], ['RED', '#ff6a4d']]; },
      counter: function (w) { return 'Balls: ' + w.balls.length; }
    },
    multiply: {
      title: 'Multiply Madness', blurb: 'One ball. Every bounce adds another. Balls shrink as the ring fills up.',
      cap: 700, gravity: 0, nseg: 0,
      setup: function (w) { w.budget = 1; addBall(w, 0, -60, 330, 210, 22, { hue: 190 }); },
      bounce: function (w, b) {
        if (w.budget >= 1 && w.balls.length < w.cap) { w.budget -= 1; return spawnNear(w, b, b.r0, 190 + (w.balls.length * 0.45) % 170) ? 1 : 0; }
        return 0;
      },
      tick: function (w, dt) {
        w.budget = Math.min(6, w.budget + dt * (1.6 + 0.22 * w.balls.length));
        var rs = Math.max(0.3, 1 - w.balls.length / (w.cap * 1.25)); w.balls.forEach(function (b) { b.r = b.r0 * rs; });
        if (w.balls.length >= w.cap && !w.over) { w.capTime = (w.capTime || 0) + dt; if (w.capTime > 4) w.over = 'complete'; }
      },
      caption: function (w) { return [['Every bounce ', '#fff'], ['MULTIPLIES', '#5de6ff'], ['\nthe balls', '#fff']]; },
      counter: function (w) { return 'Balls: ' + w.balls.length; }
    },
    rainbow: {
      title: 'Rainbow Generations', blurb: 'Balls split in two on a bounce and each generation changes colour.',
      cap: 640, gravity: 180, nseg: 0,
      setup: function (w) { w.budget = 1; w.maxGen = 0; addBall(w, 0, -80, 300, 260, 20, { hue: 0, gen: 0 }); },
      bounce: function (w, b) {
        if (b.cool > 0 || w.budget < 1 || w.balls.length >= w.cap) return 0;
        w.budget -= 1; b.cool = 0.6; b.gen++; var c = spawnNear(w, b, b.r0, (b.gen * 37) % 360);
        if (c) { c.gen = b.gen; c.cool = 0.6; b.hue = (b.gen * 37) % 360; if (b.gen > w.maxGen) w.maxGen = b.gen; return 1; } return 0;
      },
      tick: function (w, dt) {
        w.budget = Math.min(5, w.budget + dt * (1.2 + 0.2 * w.balls.length));
        var rs = Math.max(0.35, 1 - w.balls.length / (w.cap * 1.3)); w.balls.forEach(function (b) { b.r = b.r0 * rs; if (b.cool > 0) b.cool -= dt; });
        if (w.balls.length >= w.cap && !w.over) { w.capTime = (w.capTime || 0) + dt; if (w.capTime > 4) w.over = 'complete'; }
      },
      caption: function (w) { return [['Every bounce ', '#fff'], ['SPLITS', '#ffd84d'], [' a ball\nnew generation = new ', '#fff'], ['COLOR', '#ff6bd5']]; },
      counter: function (w) { return 'Generation ' + (w.maxGen || 0) + ' · Balls: ' + w.balls.length; }
    },
    doubleup: {
      title: 'Double Up', blurb: 'One big ball. Every bounce clones it, so the count doubles again and again.',
      cap: 512, gravity: 200, nseg: 0,
      setup: function (w) { w.maxGen = 0; addBall(w, 0, -90, 320, 180, 28, { hue: 0, gen: 0 }); },
      bounce: function (w, b) {
        if (b.cool > 0 || w.balls.length >= w.cap) return 0;
        b.cool = 0.9; b.gen++; var hu = (b.gen * 31) % 360, c = spawnNear(w, b, b.r0, hu);
        if (c) { c.gen = b.gen; c.cool = 0.9; b.hue = hu; if (b.gen > w.maxGen) w.maxGen = b.gen; return 1; } return 0;
      },
      tick: function (w, dt) {
        var rs = Math.max(0.28, 1 - w.balls.length / (w.cap * 1.15)); w.balls.forEach(function (b) { b.r = b.r0 * rs; if (b.cool > 0) b.cool -= dt; });
        if (w.balls.length >= w.cap && !w.over) { w.capTime = (w.capTime || 0) + dt; if (w.capTime > 3) w.over = 'complete'; }
      },
      caption: function (w) { return [['Every bounce ', '#fff'], ['DOUBLES', '#ffd84d'], ['\nthe balls', '#fff']]; },
      counter: function (w) { return 'x' + w.balls.length; }
    },
    fillcircle: {
      title: 'Fill the Ring', blurb: 'Every bounce paints the ring in rainbow colours and adds a ball, until it is fully lit.',
      cap: 240, gravity: 120, nseg: 120, segColors: true,
      setup: function (w) {
        w.budget = 1; w.since = 0;
        addBall(w, 0, -60, 340, 160, 14, { lead: true, hue: 95 });
        for (var k = 0; k < 3; k++) addBall(w, (w.rng() - .5) * 120, (w.rng() - .5) * 120, (w.rng() - .5) * 560, (w.rng() - .5) * 560, 9, { hue: 200 });
      },
      bounce: function (w, b, seg) {
        if (w.segs[seg]) return 0;
        var made = paintSeg(w, seg - 1) + paintSeg(w, seg) + paintSeg(w, seg + 1);
        if (!made) return 0; w.since = 0;
        if (w.budget >= 1 && w.balls.length < w.cap) { w.budget -= 1; return spawnNear(w, b, 9, (seg / w.nseg) * 360) ? 1 : 0; }
        return 0;
      },
      tick: function (w, dt) {
        w.budget = Math.min(4, w.budget + dt * (1.1 + 0.05 * w.balls.length)); w.since += dt;
        if (w.since > 1.4 && !w.over) { w.since = 0.9; var s = Math.floor(w.rng() * w.nseg); for (var j = 0; j < w.nseg; j++) if (paintSeg(w, s + j)) break; }
        if (w.redCount >= w.nseg && !w.over) w.over = 'complete';
      },
      caption: function (w) { return [['Every bounce ', '#fff'], ['PAINTS', '#ff6bd5'], [' the ring\nuntil it is fully ', '#fff'], ['LIT', '#ffd84d']]; },
      counter: function (w) { return 'Lit: ' + Math.round(100 * w.redCount / w.nseg) + '%  ·  Balls: ' + w.balls.length; }
    },
    carillon: {
      title: 'Carillon', blurb: 'A ring of 12 glowing bells. Every ring of a bell adds a ball.',
      cap: 300, gravity: 260, nseg: 12, bells: true,
      setup: function (w) { w.budget = 1; w.flash = []; for (var i = 0; i < 12; i++) { w.segs[i] = 1; w.flash.push(0); } addBall(w, 0, -90, 260, 80, 16, { hue: 30 }); },
      bounce: function (w, b, seg) {
        w.flash[seg] = 1; b.hue = seg * 30;
        if (w.budget >= 1 && w.balls.length < w.cap) { w.budget -= 1; return spawnNear(w, b, 10, seg * 30) ? 1 : 0; } return 0;
      },
      tick: function (w, dt) {
        w.budget = Math.min(5, w.budget + dt * (1.4 + 0.1 * w.balls.length)); for (var i = 0; i < 12; i++) if (w.flash[i] > 0) w.flash[i] = Math.max(0, w.flash[i] - dt * 2.2);
        var rs = Math.max(0.4, 1 - w.balls.length / (w.cap * 1.4)); w.balls.forEach(function (b) { b.r = b.r0 * rs; }); w.redCount = Math.round(12 * w.balls.length / w.cap);
        if (w.balls.length >= w.cap && !w.over) { w.capTime = (w.capTime || 0) + dt; if (w.capTime > 3) w.over = 'complete'; }
      },
      caption: function (w) { return [['Every ', '#fff'], ['BELL', '#ffd84d'], [' you ring\nadds a ball', '#fff']]; },
      counter: function (w) { return 'Balls: ' + w.balls.length; }
    },
    spinner: {
      title: 'Spinner Rods', blurb: 'Rods spin in the middle. Every rod hit splits a ball in two.',
      cap: 420, gravity: 0, nseg: 0,
      setup: function (w) {
        w.budget = 1; w.rods = [{ a: 0, len: 0.78, th: 12, spin: 1.1, hue: 20 }, { a: 2.1, len: 0.55, th: 12, spin: -1.5, hue: 140 }, { a: 4.2, len: 0.34, th: 12, spin: 2.2, hue: 260 }];
        addBall(w, 0, -w.R * 0.8, 240, 20, 16, { hue: 20 }); addBall(w, 0, w.R * 0.8, -240, -20, 12, { hue: 200 }); addBall(w, -w.R * 0.7, 0, 60, 260, 12, { hue: 140 }); addBall(w, w.R * 0.7, 0, -60, -260, 12, { hue: 260 });
      },
      bounce: function (w, b, seg, vn, rod) {
        if (rod && b.cool <= 0 && w.budget >= 1 && w.balls.length < w.cap) { w.budget -= 1; b.cool = 0.25; b.hue = rod.hue; var c = spawnNear(w, b, b.r0, rod.hue); if (c) { c.cool = 0.25; return 1; } }
        return 0;
      },
      tick: function (w, dt) {
        w.rods.forEach(function (r) { r.a += r.spin * dt; });
        w.budget = Math.min(5, w.budget + dt * (1.3 + 0.12 * w.balls.length));
        var rs = Math.max(0.4, 1 - w.balls.length / (w.cap * 1.3)); w.balls.forEach(function (b) { b.r = b.r0 * rs; if (b.cool > 0) b.cool -= dt; });
        if (w.balls.length >= w.cap && !w.over) { w.capTime = (w.capTime || 0) + dt; if (w.capTime > 3) w.over = 'complete'; }
      },
      caption: function (w) { return [['Every ', '#fff'], ['ROD', '#ff9a4d'], [' hit\nSPLITS the ball', '#fff']]; },
      counter: function (w) { return 'Balls: ' + w.balls.length; }
    },
    badapple: {
      title: 'Bad Apple', blurb: 'One ball bounces and triples until the circle is packed, then the balls replay the Bad Apple video as a mosaic.',
      cap: 2100, gravity: 0, nseg: 0,
      setup: function (w) {
        var sp = 14, rh = sp * 0.866, r = sp * 0.47, row = 0; w.minSp = 0; w.label = ''; w.progress = 0; w.mosaic = true; w.slots = []; w.phase = 'grow'; w.budget = 1; w.br = r;
        for (var y = -w.R; y <= w.R; y += rh, row++) for (var x = -w.R + (row % 2 ? sp / 2 : 0); x <= w.R; x += sp) if (Math.hypot(x, y) <= w.R - r - 1.5) w.slots.push([x, y]);
        w.cap = w.slots.length; var b = addBall(w, 0, -60, 260, 190, r, { hue: 0 }); b.kick = 0; b.l = 0.9;
      },
      bounce: function (w, b) {
        if (w.phase !== 'grow' || w.budget < 1 || w.balls.length >= w.cap) return 0;
        w.budget -= 1; var made = 0;
        for (var i = 0; i < 2; i++) { var nb = spawnNear(w, b, w.br, 0); if (nb) { nb.r = nb.r0 = w.br; nb.kick = 0; nb.l = 0.9; made++; } }
        return made;
      },
      tick: function (w, dt) {
        var bs = w.balls, i, b;
        if (w.phase === 'grow') {
          w.budget = Math.min(6, w.budget + dt * (2.4 + 0.3 * bs.length));
          if (w.time > 45 && bs.length < w.cap) { while (bs.length < w.cap) { var a = w.rng() * 6.2832, d = Math.sqrt(w.rng()) * (w.R - w.br - 2), nb = addBall(w, Math.cos(a) * d, Math.sin(a) * d, 0, 0, w.br, { hue: 0 }); nb.kick = 0; nb.l = 0.9; } }
          if (bs.length >= w.cap) { // full: send every ball to its own slot (they pass through each other on the way)
            var free = w.slots.map(function (q, k) { return k; }), left = free.length;
            bs.forEach(function (bb) { var bi = 0, bd = 1e12; for (var f = 0; f < left; f++) { var q = w.slots[free[f]], d2 = (q[0] - bb.x) * (q[0] - bb.x) + (q[1] - bb.y) * (q[1] - bb.y); if (d2 < bd) { bd = d2; bi = f; } } var sl = w.slots[free[bi]]; bb.hx = sl[0]; bb.hy = sl[1]; free[bi] = free[--left]; });
            w.phase = 'settle'; w.ghost = true; w.settleT = 0;
          }
          for (i = 0; i < bs.length; i++) if (bs[i].kick > 0) bs[i].kick = Math.max(0, bs[i].kick - dt * 2.2);
          return;
        }
        for (i = 0; i < bs.length; i++) {
          b = bs[i]; b.vx += ((b.hx - b.x) * 70 - b.vx * 9) * dt; b.vy += ((b.hy - b.y) * 70 - b.vy * 9) * dt;
          if (b.kick > 0) b.kick = Math.max(0, b.kick - dt * 2.2);
        }
        if (w.phase === 'settle') {
          w.settleT += dt; var worst = 0; for (i = 0; i < bs.length; i++) { b = bs[i]; worst = Math.max(worst, Math.hypot(b.x - b.hx, b.y - b.hy) + Math.hypot(b.vx, b.vy) * 0.05); }
          if (worst < 0.8 || w.settleT > 4) { w.phase = 'play'; w.ghost = false; for (i = 0; i < bs.length; i++) { b = bs[i]; b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; } }
        }
      },
      caption: function (w) { return w.phase === 'play' ? [['BAD ', '#fff'], ['APPLE', '#ff4d6d'], ['\nevery ball is a pixel', '#fff']] : [['One ball ', '#fff'], ['TRIPLES', '#ff4d6d'], ['\non every bounce', '#fff']]; },
      counter: function (w) { return w.label || ''; }
    },
    squeeze: {
      title: 'Squeeze', blurb: 'Every bounce adds a ball, and the ring shrinks as the crowd grows.',
      cap: 360, gravity: 0, nseg: 0,
      setup: function (w) { w.budget = 1; w.R0 = w.R; addBall(w, 0, -50, 300, 200, 20, { hue: 200 }); },
      bounce: function (w, b) {
        if (w.budget >= 1 && w.balls.length < w.cap) { w.budget -= 1; return spawnNear(w, b, b.r0, (w.balls.length * 3) % 360) ? 1 : 0; } return 0;
      },
      tick: function (w, dt) {
        w.budget = Math.min(5, w.budget + dt * (1.5 + 0.18 * w.balls.length));
        var p = Math.min(1, w.balls.length / w.cap); w.R = w.R0 * (1 - 0.5 * p);
        var rs = Math.max(0.3, 1 - 0.7 * p); w.balls.forEach(function (b) { b.r = b.r0 * rs; });
        if (w.balls.length >= w.cap && !w.over) { w.capTime = (w.capTime || 0) + dt; if (w.capTime > 3) w.over = 'complete'; }
      },
      caption: function (w) { return [['The ring ', '#fff'], ['SHRINKS', '#ff6bd5'], ['\nwith every new ball', '#fff']]; },
      counter: function (w) { return 'Balls: ' + w.balls.length; }
    }
  };
  function paintSeg(w, s) { s = ((s % w.nseg) + w.nseg) % w.nseg; if (w.segs[s]) return 0; w.segs[s] = 1 + Math.floor(s * 254 / w.nseg); w.redCount++; return 1; }

  function addBall(w, x, y, vx, vy, r, o) {
    o = o || {}; var b = { x: x, y: y, vx: vx, vy: vy, r: r, r0: r, hue: o.hue == null ? 20 : o.hue, gen: o.gen || 0, lead: !!o.lead, cool: 0, id: w.nextId++ };
    w.balls.push(b); return b;
  }
  // new ball next to `b`, flying off with fresh random velocity (same speed scale)
  function spawnNear(w, b, r, hue) {
    if (w.balls.length >= w.cap) return null;
    var a = w.rng() * 6.2832, sp = 230 + w.rng() * 260, off = b.r + r + 1;
    var nx = b.x + Math.cos(a) * off, ny = b.y + Math.sin(a) * off, d = Math.hypot(nx, ny), lim = w.R - r - 1;
    if (d > lim) { nx *= lim / d; ny *= lim / d; }
    var nb = addBall(w, nx, ny, Math.cos(a) * sp, Math.sin(a) * sp, r, { hue: hue });
    nb.r = (b.r0 ? r * (b.r / b.r0) : r);
    return nb;
  }
  function growRed(w, n) {
    for (var i = 0; i < n && w.redCount < w.nseg; i++) {
      var idx;
      if (w.flip++ % 2 === 0) { w.hi++; idx = w.hi % w.nseg; } else { w.lo--; idx = ((w.lo % w.nseg) + w.nseg) % w.nseg; }
      if (!w.segs[idx]) { w.segs[idx] = 1; w.redCount++; } else { /* overlapped the other end: fill the next gap */ for (var j = 0; j < w.nseg; j++) if (!w.segs[j]) { w.segs[j] = 1; w.redCount++; break; } }
    }
  }

  // a played note: kick the ball nearest (px,py) and ripple its neighbours
  function strike(w, px, py, power) {
    var best = null, bd = 1e12, i, b;
    for (i = 0; i < w.balls.length; i++) { b = w.balls[i]; var d = (b.hx - px) * (b.hx - px) + (b.hy - py) * (b.hy - py); if (d < bd) { bd = d; best = b; } }
    if (!best) return null; power = power || 1;
    var a = w.rng() * 6.2832; best.vx += Math.cos(a) * 520 * power; best.vy += Math.sin(a) * 520 * power; best.kick = 1;
    for (i = 0; i < w.balls.length; i++) { b = w.balls[i]; if (b === best) continue; var dx = b.hx - best.hx, dy = b.hy - best.hy, dd = Math.hypot(dx, dy); if (dd < 44 && dd > 0) { var f = (1 - dd / 44) * 150 * power; b.vx += dx / dd * f; b.vy += dy / dd * f; } }
    return best;
  }
  function createWorld(type, o) {
    o = o || {}; var T = TYPES[type]; if (!T) throw new Error('unknown type ' + type);
    var w = { type: type, T: T, rng: mulberry32(o.seed == null ? 1 : o.seed), R: o.R || 320, balls: [], events: [], time: 0, over: null, nextId: 1,
      cap: o.cap || T.cap, g: T.gravity * (o.gm == null ? 1 : o.gm), el: o.el == null ? 1 : o.el, minSp: (o.perp || 0) * 3, nseg: T.nseg, segs: new Uint8Array(T.nseg || 1), redCount: 0, speed: o.speed || 1, bounces: 0 };
    T.setup(w); return w;
  }

  // one fixed step
  function step(w, dt) {
    dt = dt || DT; var T = w.T, balls = w.balls, n = balls.length, i, b;
    var maxR = 0;
    for (i = 0; i < n; i++) {
      b = balls[i]; b.vy += w.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      var sp = Math.hypot(b.vx, b.vy); if (sp > 900) { b.vx *= 900 / sp; b.vy *= 900 / sp; } else if (w.minSp && sp > 1 && sp < w.minSp) { b.vx *= w.minSp / sp; b.vy *= w.minSp / sp; }
      if (b.r > maxR) maxR = b.r;
    }
    // ball-ball (uniform grid)
    if (n > 1 && !w.ghost) {
      var cell = Math.max(4, maxR * 2), half = w.R + maxR + 2, cols = Math.ceil(half * 2 / cell) + 1, head = w._head && w._head.length === cols * cols ? w._head : (w._head = new Int32Array(cols * cols)), next = w._next && w._next.length >= n ? w._next : (w._next = new Int32Array(n + 256));
      head.fill(-1);
      for (i = 0; i < n; i++) { b = balls[i]; var cx = Math.floor((b.x + half) / cell), cy = Math.floor((b.y + half) / cell); cx = cx < 0 ? 0 : cx >= cols ? cols - 1 : cx; cy = cy < 0 ? 0 : cy >= cols ? cols - 1 : cy; b._c = cy * cols + cx; next[i] = head[b._c]; head[b._c] = i; }
      for (i = 0; i < n; i++) {
        b = balls[i]; var bc = b._c, bx = bc % cols, by = (bc - bx) / cols;
        for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
          var nx2 = bx + ox, ny2 = by + oy; if (nx2 < 0 || ny2 < 0 || nx2 >= cols || ny2 >= cols) continue;
          for (var j = head[ny2 * cols + nx2]; j !== -1; j = next[j]) {
            if (j <= i) continue; var c2 = balls[j], dx = c2.x - b.x, dy = c2.y - b.y, rr = b.r + c2.r, d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr || d2 === 0) continue;
            var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = (rr - d) / 2;
            b.x -= nx * pen; b.y -= ny * pen; c2.x += nx * pen; c2.y += ny * pen;
            var vr = (c2.vx - b.vx) * nx + (c2.vy - b.vy) * ny;
            if (vr < 0) { var jj = -(1 + 0.92 * w.el) * vr / 2; b.vx -= jj * nx; b.vy -= jj * ny; c2.vx += jj * nx; c2.vy += jj * ny; }
          }
        }
      }
    }
    // ring wall (gone once the ring is destroyed)
    for (i = 0; i < (w.open ? 0 : n); i++) {
      b = balls[i]; var dd = Math.hypot(b.x, b.y), lim = w.R - b.r;
      if (dd > lim && dd > 0) {
        var wx = b.x / dd, wy = b.y / dd; b.x = wx * lim; b.y = wy * lim;
        var vn = b.vx * wx + b.vy * wy;
        if (vn > 0) {
          b.vx -= (1 + w.el) * vn * wx; b.vy -= (1 + w.el) * vn * wy;
          if (vn > 28) {
            var ang = Math.atan2(b.y, b.x), seg = w.nseg ? Math.floor(((ang + Math.PI) / 6.2831853) * w.nseg) % w.nseg : 0, made = T.bounce(w, b, seg, vn) || 0;
            w.bounces++; w.events.push({ t: w.time, ang: ang, seg: seg, hit: w.nseg ? w.segs[seg] : 0, impact: Math.min(1, vn / 500), hue: b.hue, spawned: made, lead: b.lead, x: b.x, y: b.y });
          }
        }
      }
    }
    if (w.rods) for (i = 0; i < n; i++) {
      b = balls[i];
      for (var ri = 0; ri < w.rods.length; ri++) {
        var rd = w.rods[ri], ca = Math.cos(rd.a), sa = Math.sin(rd.a), L = rd.len * w.R, tt = Math.max(0, Math.min(L, b.x * ca + b.y * sa)), px = ca * tt, py = sa * tt, ex = b.x - px, ey = b.y - py, ed = Math.hypot(ex, ey), mr = b.r + rd.th / 2;
        if (ed >= mr) continue;
        var qx, qy; if (ed < 1e-6) { qx = -sa; qy = ca; } else { qx = ex / ed; qy = ey / ed; }
        b.x = px + qx * mr; b.y = py + qy * mr;
        var rvx = -rd.spin * py, rvy = rd.spin * px, vn2 = (b.vx - rvx) * qx + (b.vy - rvy) * qy;
        if (vn2 < 0) {
          b.vx -= 1.9 * vn2 * qx; b.vy -= 1.9 * vn2 * qy;
          if (-vn2 > 45) { var made2 = T.bounce(w, b, -1, -vn2, rd) || 0; w.bounces++; w.events.push({ t: w.time, ang: Math.atan2(qy, qx), seg: 0, hit: 0, impact: Math.min(1, -vn2 / 500), hue: rd.hue, spawned: made2, lead: false, x: b.x, y: b.y }); }
        }
      }
    }
    if (T.tick) T.tick(w, dt);
    w.time += dt;
  }
  function advance(w, seconds) { var n = Math.round(seconds / DT); for (var i = 0; i < n; i++) step(w, DT); }

  // ---- melody ---------------------------------------------------------------------------------
  function melodyFromNotes(list) { // list of {midi, raw}
    var out = [];
    (list || []).forEach(function (n) { var m = n.raw != null ? n.raw : n.midi; if (m != null) out.push(foldXylo(m)); });
    return out;
  }
  // Beat lengths (0.5..3) from the song's own timing, so the tune keeps its rhythm and stays recognisable.
  function melodyDurs(list) {
    var ns = (list || []).filter(function (n) { return (n.raw != null ? n.raw : n.midi) != null; }), io = [], i;
    for (i = 0; i < ns.length - 1; i++) io.push(Math.max(0.05, ns[i + 1].t - ns[i].t));
    if (!io.length) return ns.map(function () { return 1; });
    var s = io.slice().sort(function (a, b) { return a - b; }), med = s[s.length >> 1], q = [0.5, 1, 1.5, 2, 3];
    var out = io.map(function (x) { var r = x / med, best = 1, bd = 9; q.forEach(function (v) { if (Math.abs(v - r) < bd) { bd = Math.abs(v - r); best = v; } }); return best; });
    out.push(1); return out;
  }

  // ---- MIDI files -> melody -------------------------------------------------------------------
  // Reads a Standard MIDI File (format 0 or 1) into notes [{t (s), dur (s), midi, ch, tr, vel}], honouring tempo changes.
  function parseMidi(bytes) {
    var d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), p = 0;
    function u32() { var v = ((d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]) >>> 0; p += 4; return v; }
    function u16() { var v = (d[p] << 8) | d[p + 1]; p += 2; return v; }
    function tag() { var s = String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3]); p += 4; return s; }
    if (d.length < 14 || tag() !== 'MThd') throw new Error('not a midi file');
    var hl = u32(), fmt = u16(), ntr = u16(), div = u16(); p = 8 + hl;
    var ppq = (div & 0x8000) ? 480 : (div || 480), tempos = [[0, 500000]], raw = [], tr, names = {}, progs = {};
    for (tr = 0; tr < ntr && p + 8 <= d.length; tr++) {
      var id = tag(), len = u32(), end = Math.min(d.length, p + len), tick = 0, run = 0, open = {};
      if (id !== 'MTrk') { p = end; tr--; continue; }
      while (p < end) {
        var dv = 0, b; do { b = d[p++]; dv = (dv << 7) | (b & 127); } while ((b & 128) && p < end); tick += dv;
        var st = d[p]; if (st < 0x80) { st = run; } else { p++; if (st < 0xF0) run = st; }
        if (st === 0xFF) { var mt = d[p++], ml = 0; do { b = d[p++]; ml = (ml << 7) | (b & 127); } while (b & 128); if (mt === 0x51 && ml === 3) tempos.push([tick, (d[p] << 16) | (d[p + 1] << 8) | d[p + 2]]); if (mt === 0x03 && !names[tr]) { var nm = ''; for (var ci = 0; ci < ml; ci++) nm += String.fromCharCode(d[p + ci]); names[tr] = nm.replace(/[^\x20-\x7e]/g, '').trim(); } p += ml; if (mt === 0x2F) break; }
        else if (st === 0xF0 || st === 0xF7) { var sl = 0; do { b = d[p++]; sl = (sl << 7) | (b & 127); } while (b & 128); p += sl; }
        else {
          var ty = st & 0xF0, ch = st & 15, a = d[p++], v = (ty === 0xC0 || ty === 0xD0) ? 0 : d[p++]; if (ty === 0xC0) progs[tr + ':' + ch] = a;
          if (ty === 0x90 && v > 0) { var k = ch * 128 + a; if (open[k] == null) open[k] = []; open[k].push([tick, v]); }
          else if (ty === 0x80 || (ty === 0x90 && v === 0)) { var q = open[ch * 128 + a]; if (q && q.length) { var o = q.shift(); raw.push({ t0: o[0], t1: tick, midi: a, ch: ch, tr: tr, vel: o[1] }); } }
        }
      }
      for (var kk in open) open[kk].forEach(function (o) { raw.push({ t0: o[0], t1: tick, midi: kk % 128, ch: (kk / 128) | 0, tr: tr, vel: o[1] }); });
      p = end;
    }
    tempos.sort(function (x, y) { return x[0] - y[0]; });
    var segs = [], acc = 0, i; for (i = 0; i < tempos.length; i++) { if (i) acc += (tempos[i][0] - tempos[i - 1][0]) * tempos[i - 1][1] / 1e6 / ppq; segs.push([tempos[i][0], acc, tempos[i][1]]); }
    function sec(tk) { var s = segs[0]; for (var j = 0; j < segs.length; j++) if (segs[j][0] <= tk) s = segs[j]; return s[1] + (tk - s[0]) * s[2] / 1e6 / ppq; }
    var res = raw.map(function (n) { var t = sec(n.t0); return { t: t, dur: Math.max(0.02, sec(n.t1) - t), midi: n.midi, ch: n.ch, tr: n.tr, vel: n.vel }; }).sort(function (x, y) { return x.t - y.t || y.midi - x.midi; });
    res.names = names; res.progs = progs; return res;
  }
  var FAMILIES = ['Piano', 'Chromatic perc.', 'Organ', 'Guitar', 'Bass', 'Strings', 'Ensemble', 'Brass', 'Reed', 'Pipe', 'Synth lead', 'Synth pad', 'Synth fx', 'Ethnic', 'Percussive', 'Sound fx'];
  function noteName(m) { return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12] + (Math.floor(m / 12) - 1); }
  // Every pitched line in the file (track + channel), thinned to its top notes, with a "how tune-like is it" score.
  function midiTracks(notes) {
    var groups = {}, out = [];
    (notes || []).forEach(function (n) { if (n.ch === 9) return; var k = n.tr + ':' + n.ch; (groups[k] = groups[k] || []).push(n); });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k]; if (g.length < 4) return;
      var top = chordTop(g), n = top.length, avg = top.reduce(function (s, x) { return s + x.midi; }, 0) / n, poly = 1 - n / g.length, same = 0, distinct = {}, i;
      for (i = 0; i < n; i++) { distinct[top[i].midi] = 1; if (i && top[i].midi === top[i - 1].midi) same++; }
      var dn = Object.keys(distinct).length, rep = same / Math.max(1, n - 1);
      var sc = Math.min(n, 400) * (avg >= 55 ? 1 : 0.45) * (1 - 0.6 * poly) * (avg > 92 ? 0.5 : 1) * (0.25 + Math.min(1, dn / 8)) * (1 - 0.8 * rep);
      var tr = +k.split(':')[0], prog = notes.progs ? notes.progs[k] : null, nm = notes.names && notes.names[tr];
      out.push({ key: k, name: (nm || 'Track ' + (tr + 1)) + (prog != null ? ' · ' + FAMILIES[prog >> 3] : ''), n: n, avg: Math.round(avg), avgName: noteName(Math.round(avg)), score: sc, line: top, raw: g });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }
  // Separates the tune from the backing inside one line: the top note of each chord, minus the low (bass) cluster,
  // and merges "re-struck" pairs (a piano arrangement playing every melody note twice) back into single longer notes.
  function midiLine(tk, opt) {
    opt = opt || {}; var top = tk.line.slice(), i;
    if (opt.melodyOnly !== false && top.length > 20) { // drop notes well below the tune's own register around them (the bass moving while the melody rests)
      var keep = [], lo = 0, hi = 0;
      for (i = 0; i < top.length; i++) {
        while (top[lo].t < top[i].t - 1.6) lo++; while (hi < top.length && top[hi].t <= top[i].t + 1.6) hi++;
        var w = []; for (var j = lo; j < hi; j++) w.push(top[j].midi); w.sort(function (a, b) { return a - b; });
        if (top[i].midi >= w[Math.floor((w.length - 1) * 0.75)] - 7) keep.push(top[i]);
      }
      if (keep.length >= top.length * 0.3) top = keep;
    }
    if (opt.merge !== false && top.length > 8) {
      var runs = [], cur = [top[0]];
      for (i = 1; i < top.length; i++) { var pv = top[i - 1]; if (top[i].midi === pv.midi && top[i].t - pv.t < Math.max(0.05, pv.dur * 1.6)) cur.push(top[i]); else { runs.push(cur); cur = [top[i]]; } }
      runs.push(cur);
      var even = runs.filter(function (r) { return r.length % 2 === 0; }).length;
      if (even >= runs.length * 0.85 && runs.some(function (r) { return r.length > 1; })) {
        var out = []; runs.forEach(function (r) { for (var j = 0; j < r.length; j += 2) { var a = r[j], z = r[Math.min(j + 1, r.length - 1)]; out.push({ t: a.t, dur: z.t + z.dur - a.t, midi: a.midi, ch: a.ch, tr: a.tr, vel: a.vel }); } });
        top = out;
      }
    }
    return top;
  }
  // Picks the line that carries the tune: melodic (varied pitches, not one repeated note), single notes, mid-high register.
  function midiMelody(notes, key, opt) {
    var ts = midiTracks(notes), i, tk = ts[0]; if (key) for (i = 0; i < ts.length; i++) if (ts[i].key === key) tk = ts[i];
    return tk ? midiLine(tk, opt) : [];
  }
  // Keep the tune's shape: shift the whole line by octaves into the xylophone range instead of folding note by note.
  function midiToXylo(line) {
    var ms = (line || []).map(function (n) { return n.midi; }), s = ms.slice().sort(function (a, b) { return a - b; });
    if (!s.length) return [];
    var mid = s[s.length >> 1], sh = Math.round(((XY_LOW + XY_HIGH) / 2 - mid) / 12) * 12;
    return ms.map(function (m) { return foldXylo(m + sh); });
  }
  // Rhythm straight from the file: finer steps than the audio version (16ths, dotted notes, rests as longer gaps).
  function midiDurs(line) {
    var io = [], i; for (i = 0; i < line.length - 1; i++) io.push(Math.max(0.03, line[i + 1].t - line[i].t));
    if (!io.length) return line.map(function () { return 1; });
    var s = io.slice().sort(function (a, b) { return a - b; }), med = s[s.length >> 1], q = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
    var out = io.map(function (x) { var r = x / med, best = 1, bd = 9; q.forEach(function (v) { var dd = Math.abs(Math.log(v / r)); if (dd < bd) { bd = dd; best = v; } }); return best; });
    out.push(1); return out;
  }
  function chordTop(g) { // notes starting within 40 ms of each other count as one chord; keep the highest
    var out = [], i = 0; g = g.slice().sort(function (a, b) { return a.t - b.t; });
    while (i < g.length) { var j = i, hi = g[i]; while (j + 1 < g.length && g[j + 1].t - g[i].t < 0.04) { j++; if (g[j].midi > hi.midi) hi = g[j]; } out.push(hi); i = j + 1; }
    return out;
  }
  function demoDurs() { return ODE.map(function (p) { return p[1]; }); }
  // Steady cadence: a bounce only sounds the next melody note if enough time has passed.
  function createPlayer(melody, minGap, durs) {
    var i = 0, last = -1e9, gap = minGap || 0.11, need = gap, dens = 1, gm = 1, lo = 0, hi = melody.length, free = false, cur = null;
    function hash(k) { return (((k + 1) * 2654435761) >>> 0) % 1000 / 1000; }
    return {
      next: function (t) {
        if (!melody.length || (!free && t - last < need)) return null;
        last = t; var k = lo + (i % Math.max(1, hi - lo)), m = melody[k]; need = gap * gm * (durs && durs[k] ? durs[k] : 1); i++; cur = m;
        if (dens < 1 && hash(i) >= dens && i > 1) return null; // silent step: time passes, tune thins out
        return m;
      },
      index: function () { return lo + (i % Math.max(1, hi - lo)); }, skip: function (n) { i += n; }, setRange: function (a, b) { lo = Math.max(0, Math.min(melody.length - 1, a | 0)); hi = Math.max(lo + 1, Math.min(melody.length, b | 0)); i = 0; }, setGap: function (g) { gap = g; }, setFree: function (f) { free = !!f; }, current: function () { return cur; },
      setReveal: function (p) { p = Math.max(0, Math.min(1, p)); dens = 0.3 + 0.7 * p; gm = 1.6 - 0.6 * p; }, // p: 0 sparse+slow .. 1 full tune
      clearReveal: function () { dens = 1; gm = 1; }
    };
  }
  var ODE = [[64,1],[64,1],[65,1],[67,1],[67,1],[65,1],[64,1],[62,1],[60,1],[60,1],[62,1],[64,1],[64,1.5],[62,.5],[62,2],[64,1],[64,1],[65,1],[67,1],[67,1],[65,1],[64,1],[62,1],[60,1],[60,1],[62,1],[64,1],[62,1.5],[60,.5],[60,2]];
  function demoMelody() { return ODE.map(function (p) { return foldXylo(p[0] + 12); }); }

  return { DT: DT, strike: strike, TYPES: TYPES, createWorld: createWorld, step: step, advance: advance, mulberry32: mulberry32, foldXylo: foldXylo, melodyFromNotes: melodyFromNotes, melodyDurs: melodyDurs, demoDurs: demoDurs, parseMidi: parseMidi, midiMelody: midiMelody, midiTracks: midiTracks, midiToXylo: midiToXylo, midiDurs: midiDurs, createPlayer: createPlayer, demoMelody: demoMelody, XY_LOW: XY_LOW, XY_HIGH: XY_HIGH };
});
