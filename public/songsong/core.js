(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SongCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var BARI_LOW = 38, BARI_HIGH = 66;           // baritone sax sounding range (D2..F#4)
  var WIN = { easy: { perfect: 0.10, good: 0.22 }, normal: { perfect: 0.07, good: 0.15 } };
  var DENSITY = { easy: { minGap: 0.5, perMin: 60 }, normal: { minGap: 0.3, perMin: 110 } };

  function fft(re, im) {
    var n = re.length, i, j = 0, k, t;
    for (i = 1; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < len / 2; k++) {
          var ur = re[i + k], ui = im[i + k];
          var vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
          var vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }

  // Mono samples at any rate -> mono at ~11025 Hz (box average).
  function downmix(samples, sr, target) {
    target = target || 11025;
    var f = Math.max(1, Math.round(sr / target)), n = Math.floor(samples.length / f), out = new Float32Array(n);
    for (var i = 0; i < n; i++) { var s = 0; for (var k = 0; k < f; k++) s += samples[i * f + k]; out[i] = s / f; }
    return { data: out, sr: sr / f };
  }

  // Spectral flux per hop.
  function fluxOf(x, sr) {
    var N = 512, hop = 256, win = new Float32Array(N), re = new Float32Array(N), im = new Float32Array(N), i;
    for (i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    var lo = Math.max(1, Math.floor(60 * N / sr)), hi = Math.min(N / 2 - 1, Math.floor(3000 * N / sr));
    var frames = Math.max(0, Math.floor((x.length - N) / hop)), flux = new Float32Array(frames), prev = new Float32Array(N / 2);
    for (var f = 0; f < frames; f++) {
      for (i = 0; i < N; i++) { re[i] = x[f * hop + i] * win[i]; im[i] = 0; }
      fft(re, im);
      var sum = 0;
      for (var b = lo; b <= hi; b++) {
        var m = Math.log(1 + 30 * Math.sqrt(re[b] * re[b] + im[b] * im[b]));
        var d = m - prev[b]; if (d > 0) sum += d; prev[b] = m;
      }
      flux[f] = sum;
    }
    return { flux: flux, hop: hop, sr: sr };
  }

  function onsetsOf(fl) {
    var flux = fl.flux, n = flux.length, dt = fl.hop / fl.sr, out = [], R = Math.round(0.5 / dt), i;
    var pre = new Float64Array(n + 1);
    for (i = 0; i < n; i++) pre[i + 1] = pre[i] + flux[i];
    var gmax = 0; for (i = 0; i < n; i++) if (flux[i] > gmax) gmax = flux[i];
    for (i = 2; i < n - 2; i++) {
      var a = Math.max(0, i - R), b = Math.min(n, i + R + 1), mean = (pre[b] - pre[a]) / (b - a);
      var thr = mean * 1.5 + gmax * 0.04;
      if (flux[i] > thr && flux[i] >= flux[i - 1] && flux[i] > flux[i + 1] && flux[i] >= flux[i - 2] && flux[i] >= flux[i + 2])
        out.push({ t: i * dt + dt * 1.5, strength: flux[i] / (mean + 1e-6) });
    }
    return out;
  }

  function tempoOf(fl) {
    var f = fl.flux, n = f.length, dt = fl.hop / fl.sr, best = 0, bestBpm = 100, mean = 0, i;
    for (i = 0; i < n; i++) mean += f[i]; mean /= Math.max(1, n);
    for (var bpm = 70; bpm <= 180; bpm += 0.5) {
      var lag = 60 / bpm / dt, s = 0, c = 0;
      for (i = 0; i + Math.ceil(lag) < n; i += 1) {
        var j = i + lag, j0 = Math.floor(j), fr = j - j0;
        s += (f[i] - mean) * ((f[j0] * (1 - fr) + f[j0 + 1] * fr) - mean); c++;
      }
      s = c ? s / c : 0;
      if (s > best) { best = s; bestBpm = bpm; }
    }
    return Math.round(bestBpm);
  }

  // YIN pitch at sample index `start`; returns Hz or null.
  function yin(x, start, W, sr, fmin, fmax) {
    var tauMax = Math.floor(sr / fmin), tauMin = Math.max(2, Math.floor(sr / fmax));
    if (start < 0 || start + W + tauMax >= x.length) return null;
    var d = new Float32Array(tauMax + 1), cm = new Float32Array(tauMax + 1), tau, j;
    for (tau = 1; tau <= tauMax; tau++) { var s = 0; for (j = 0; j < W; j++) { var df = x[start + j] - x[start + j + tau]; s += df * df; } d[tau] = s; }
    var run = 0; cm[0] = 1;
    for (tau = 1; tau <= tauMax; tau++) { run += d[tau]; cm[tau] = run ? d[tau] * tau / run : 1; }
    var pick = -1;
    for (tau = tauMin; tau < tauMax; tau++) if (cm[tau] < 0.18) { while (tau + 1 < tauMax && cm[tau + 1] < cm[tau]) tau++; pick = tau; break; }
    if (pick < 0) { var m = 1e9; for (tau = tauMin; tau < tauMax; tau++) if (cm[tau] < m) { m = cm[tau]; pick = tau; } if (m > 0.4) return null; }
    var a = cm[pick - 1], b = cm[pick], c = cm[pick + 1], den = a - 2 * b + c, off = den ? 0.5 * (a - c) / den : 0;
    return sr / (pick + off);
  }
  function hzToMidi(hz) { return Math.round(69 + 12 * Math.log2(hz / 440)); }
  function fold(m) { while (m > BARI_HIGH) m -= 12; while (m < BARI_LOW) m += 12; return m; }
  var NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function noteName(m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }

  // Lane from melody contour: up = right, down = left, same = middle.
  function assignLanes(notes) {
    var prev = null;
    notes.forEach(function (n, i) {
      if (prev == null) n.lane = 1;
      else { var d = n.midi - prev; n.lane = d >= 2 ? 2 : d <= -2 ? 0 : 1; }
      prev = n.midi;
    });
    // avoid a long run in one lane (keeps it playful)
    for (var i = 3; i < notes.length; i++) if (notes[i].lane === notes[i - 1].lane && notes[i].lane === notes[i - 2].lane && notes[i].lane === notes[i - 3].lane) notes[i].lane = (notes[i].lane + 1) % 3;
    return notes;
  }
  function setDurations(notes, total) {
    for (var i = 0; i < notes.length; i++) {
      var nx = i + 1 < notes.length ? notes[i + 1].t : total;
      notes[i].dur = Math.max(0.22, Math.min(1.1, nx - notes[i].t - 0.04));
    }
    return notes;
  }
  function select(onsets, mode, total) {
    var cfg = DENSITY[mode] || DENSITY.easy, chosen = [];
    var cap = Math.max(8, Math.round(cfg.perMin * total / 60));
    onsets.filter(function (o) { return o.t > 0.6 && o.t < total - 0.3; }).sort(function (a, b) { return b.strength - a.strength; })
      .forEach(function (o) {
        if (chosen.length >= cap) return;
        for (var i = 0; i < chosen.length; i++) if (Math.abs(chosen[i].t - o.t) < cfg.minGap) return;
        chosen.push(o);
      });
    return chosen.sort(function (a, b) { return a.t - b.t; });
  }
  // Beat grid: global tempo + phase, then a gentle phase-locked tracker so the grid follows slow drift.
  function beatGrid(fl, bpm, total) {
    var f = fl.flux, dt = fl.hop / fl.sr, off = dt * 1.5, P = 60 / bpm, n = f.length, i;
    function at(t) { var k = Math.round((t - off) / dt); if (k < 1 || k >= n - 1) return 0; return Math.max(f[k - 1], f[k], f[k + 1]); }
    var bestPh = 0, best = -1;
    for (var ph = 0; ph < P; ph += dt / 2) { var sc = 0; for (var t = ph; t < total - 0.2; t += P) sc += at(t); if (sc > best) { best = sc; bestPh = ph; } }
    var mean = 0; for (i = 0; i < n; i++) mean += f[i]; mean /= Math.max(1, n);
    var beats = [], t2 = bestPh;
    while (t2 < total - 0.3) {
      var a = Math.round((t2 - 0.15 * P - off) / dt), b = Math.round((t2 + 0.15 * P - off) / dt), pk = -1, bi = -1;
      for (i = Math.max(1, a); i <= Math.min(n - 2, b); i++) if (f[i] > pk) { pk = f[i]; bi = i; }
      if (bi >= 0 && pk > mean * 1.8) t2 += 0.3 * (bi * dt + off - t2);
      beats.push(t2); t2 += P;
    }
    return { beats: beats, period: P };
  }
  function rmsAt(x, rate, t, len) {
    var a = Math.max(0, Math.floor(t * rate)), b = Math.min(x.length, a + Math.floor(len * rate)), s = 0;
    for (var i = a; i < b; i++) s += x[i] * x[i];
    return b > a ? Math.sqrt(s / (b - a)) : 0;
  }
  // samples: Float32Array mono at sr. A note on every beat (every 2nd/3rd beat when the tempo is fast).
  function buildChart(samples, sr, opt) {
    opt = opt || {};
    var dm = downmix(samples, sr, 11025), x = dm.data, rate = dm.sr, total = x.length / rate;
    var fl = fluxOf(x, rate), bpm = tempoOf(fl), grid = beatGrid(fl, bpm, total), P = grid.period;
    var minGap = (opt.mode === 'normal') ? 0.34 : 0.5, step = Math.max(1, Math.ceil(minGap / P - 0.05));
    var cand = [], i;
    for (i = 0; i < grid.beats.length; i += step) if (grid.beats[i] > 0.5 && grid.beats[i] < total - 0.4) cand.push(grid.beats[i]);
    var levels = cand.map(function (t) { return rmsAt(x, rate, t, 0.12); }), sorted = levels.slice().sort(function (a, b) { return a - b; });
    var ref = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] : 0, notes = [], last = 52;
    cand.forEach(function (t, k) {
      if (levels[k] < ref * 0.12) return;
      var hz = null, offs = [0.05, 0.1, 0.02, 0.15];
      for (var q = 0; q < offs.length && !hz; q++) hz = yin(x, Math.floor((t + offs[q]) * rate), 1024, rate, 55, 800);
      var raw = hz ? hzToMidi(hz) : null, midi = raw != null ? fold(raw) : last; last = midi;
      notes.push({ t: t, midi: midi, raw: raw, strength: levels[k] });
    });
    assignLanes(notes);
    notes.forEach(function (n) { n.dur = Math.max(0.25, Math.min(1.2, step * P * 0.92)); });
    var drums = addDrums(notes, P * step, opt.mode, 1.4);
    notes = mergeHolds(notes, step, P).concat(drums).sort(function (a, b) { return a.t - b.t; });
    return { notes: notes, bpm: bpm, duration: total, step: step, beat0: grid.beats[0] || 0 };
  }
  // Same pitch on following grid steps becomes one long hold note (hold: true, len seconds).
  function mergeHolds(notes, step, P) {
    var out = [], i = 0, gap = step * P;
    while (i < notes.length) {
      var j = i;
      while (j + 1 < notes.length && j - i < 3 && notes[j + 1].midi === notes[i].midi && notes[j + 1].t - notes[j].t <= gap * 1.25) j++;
      var n = notes[i];
      if (j > i) { n.hold = true; n.len = notes[j].t - n.t + gap * 0.85; n.dur = n.len; }
      out.push(n); i = j + 1;
    }
    return out;
  }
  // Drum notes (lanes 3..5 = kick, snare, hat) sit halfway between neighbouring sax notes, so the hands alternate.
  var DRUM_LANE = { kick: 3, snare: 4, hat: 5 };
  var DRUM_PATTERN = { easy: ['kick', 'snare'], normal: ['kick', 'hat', 'snare', 'hat'] };
  function addDrums(notes, P, mode, maxGap) {
    var pat = DRUM_PATTERN[mode] || DRUM_PATTERN.easy, every = mode === 'normal' ? 1 : 2, out = [], idx = 0;
    for (var k = 0; k + 1 < notes.length; k++) {
      var gap = notes[k + 1].t - notes[k].t;
      if (gap > maxGap * P || gap < 0.5) continue;
      if (k % every !== (every - 1)) continue;
      var name = pat[idx++ % pat.length];
      out.push({ t: notes[k].t + gap / 2, lane: DRUM_LANE[name], drum: name, dur: 0.15 });
    }
    return out;
  }
  function multiplier(sc) { return 1 + Math.min(3, Math.floor(sc.combo / 8)); }
  function holdBonus(sc, ticks) { sc.score += 15 * ticks * multiplier(sc); }

  // Build a chart straight from [midi, beats] pairs (demo song).
  function chartFromMelody(list, bpm) {
    var spb = 60 / bpm, t = 1.0, notes = [];
    list.forEach(function (p) { if (p[0] != null) { var nn = { t: t, midi: fold(p[0]), raw: p[0], dur: Math.max(0.22, p[1] * spb - 0.05) }; if (p[1] >= 1.5) { nn.hold = true; nn.len = p[1] * spb - 0.12; nn.dur = nn.len; } notes.push(nn); } t += p[1] * spb; });
    assignLanes(notes);
    notes = notes.concat(addDrums(notes, spb, 'easy', 2.2)).sort(function (a, b) { return a.t - b.t; });
    return { notes: notes, bpm: bpm, duration: t + 1.5, beat0: 1.0 };
  }

  // ---- scoring ----
  function judge(err, mode) {
    var w = WIN[mode] || WIN.easy, a = Math.abs(err);
    return a <= w.perfect ? 'perfect' : a <= w.good ? 'good' : null;
  }
  function newScore() { return { score: 0, combo: 0, best: 0, perfect: 0, good: 0, miss: 0, total: 0 }; }
  function applyJudge(sc, j) {
    sc.total++;
    if (j === 'perfect' || j === 'good') {
      sc[j]++; sc.combo++; if (sc.combo > sc.best) sc.best = sc.combo;
      var mult = multiplier(sc);
      sc.score += (j === 'perfect' ? 100 : 60) * mult;
    } else { sc.miss++; sc.combo = 0; }
  }
  function accuracy(sc) { return sc.total ? (sc.perfect + sc.good * 0.6) / sc.total : 0; }
  function stars(sc) { var a = accuracy(sc); return a >= 0.85 ? 3 : a >= 0.6 ? 2 : a >= 0.3 ? 1 : 0; }

  // A tap at time t on lane: finds the earliest unhit note in that lane within the good window.
  function tryHit(notes, lane, t, mode) {
    var w = (WIN[mode] || WIN.easy).good, best = null;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.state || n.lane !== lane) continue;
      if (n.t - t > w) break;
      if (Math.abs(n.t - t) <= w && (!best || Math.abs(n.t - t) < Math.abs(best.t - t))) best = n;
    }
    return best;
  }

  var DEMO = { bpm: 96, melody: [[64,1],[64,1],[65,1],[67,1],[67,1],[65,1],[64,1],[62,1],[60,1],[60,1],[62,1],[64,1],[64,1.5],[62,.5],[62,2],
    [64,1],[64,1],[65,1],[67,1],[67,1],[65,1],[64,1],[62,1],[60,1],[60,1],[62,1],[64,1],[62,1.5],[60,.5],[60,2]] };

  return { BARI_LOW: BARI_LOW, BARI_HIGH: BARI_HIGH, WIN: WIN, fft: fft, downmix: downmix, fluxOf: fluxOf, onsetsOf: onsetsOf, tempoOf: tempoOf, yin: yin,
    beatGrid: beatGrid, hzToMidi: hzToMidi, fold: fold, noteName: noteName, assignLanes: assignLanes, buildChart: buildChart, chartFromMelody: chartFromMelody,
    addDrums: addDrums, DRUM_LANE: DRUM_LANE, mergeHolds: mergeHolds, multiplier: multiplier, holdBonus: holdBonus, judge: judge, newScore: newScore, applyJudge: applyJudge, accuracy: accuracy, stars: stars, tryHit: tryHit, DEMO: DEMO, select: select };
});
