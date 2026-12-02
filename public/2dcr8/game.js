(function () {
  'use strict';
  var C = window.CrCore, SC = window.SongCore;
  var TEST = /[?&]test=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), g = cv.getContext('2d');
  var FORMATS = { v: { W: 720, H: 1280 }, s: { W: 720, H: 720 }, h: { W: 1280, H: 720 } };
  var GAPS = { 0.35: 0.85, 0.5: 0.5, 0.85: 0.34, 1.3: 0.2 };
  var cfg = { type: 'redzone', fmt: 'v', speed: 0.5, vol: 0.8, under: false, every: true, trails: false, reveal: false, inst: 'xylo', oct: 0, echo: 0.35, mode: 'classic', gm: 1, el: 1, perp: 0, seed: null, dmin: 50, dmax: 70, pal: 'fire', shape: 'circle', size: 1, cBall: null, cRing: null, cBg: null, lock: true, tempo: 1 };
  var PALS = { fire: { ball: '#ff6a4d', ring: '#ff6a4d', lead: '#b6f23a', bg: '#050507', hr: [0, 60] }, ocean: { ball: '#3ad0ff', ring: '#3a8bff', lead: '#fff27a', bg: '#03070d', hr: [170, 240] }, neon: { ball: '#ff3df0', ring: '#b84dff', lead: '#3dffb0', bg: '#07040d', hr: [270, 330] }, candy: { ball: '#ff8fc8', ring: '#ff5fa8', lead: '#7af0ff', bg: '#10060c', hr: [300, 360] }, forest: { ball: '#5dff8a', ring: '#2ecc71', lead: '#ffd84d', bg: '#030a05', hr: [90, 160] }, rainbow: { ball: '#ffd84d', ring: '#ff6a4d', lead: '#ffffff', bg: '#050507', hr: [0, 360], cyc: true }, mono: { ball: '#ffffff', ring: '#cfcfcf', lead: '#ffd84d', bg: '#000000', hr: null } };
  try { var sv = JSON.parse(localStorage.getItem('2dcr8') || '{}'); ['type', 'fmt'].forEach(function (k) { if (sv[k]) cfg[k] = sv[k]; }); if (sv.speed) cfg.speed = sv.speed >= 1.2 ? 1.3 : sv.speed >= 0.8 ? 0.85 : sv.speed <= 0.4 ? 0.35 : 0.5; ['pal', 'shape', 'size', 'cBall', 'cRing', 'cBg', 'inst', 'oct', 'echo', 'mode', 'every'].forEach(function (k) { if (sv[k] != null) cfg[k] = sv[k]; }); } catch (e) {}
  function save() { try { localStorage.setItem('2dcr8', JSON.stringify({ type: cfg.type, fmt: cfg.fmt, speed: cfg.speed, pal: cfg.pal, shape: cfg.shape, size: cfg.size, cBall: cfg.cBall, cRing: cfg.cRing, cBg: cfg.cBg, inst: cfg.inst, oct: cfg.oct, echo: cfg.echo, mode: cfg.mode, every: cfg.every })); } catch (e) {} }

  // ---------- audio: xylophone ----------
  var flashes = [], wetG = null, ctx = null, master = null, dest = null, noiseBuf = null, underSrc = null, underGain = null;
  function initAudio() {
    if (TEST || ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = cfg.vol; var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800; var comp = ctx.createDynamicsCompressor(); master.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
      var dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), dlp = ctx.createBiquadFilter(); dl.delayTime.value = 0.23; fb.gain.value = 0.42; wetG = wet; wet.gain.value = cfg.echo; dlp.type = 'lowpass'; dlp.frequency.value = 2200; lp.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(wet); wet.connect(comp);
      dest = ctx.createMediaStreamDestination(); comp.connect(dest);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }
  function voice(f, t, vel, parts, att, lp) {
    var out = master; if (lp) { var fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; fl.connect(master); out = fl; }
    parts.forEach(function (p) {
      var o = ctx.createOscillator(), gn = ctx.createGain(); o.type = p[3] || 'sine'; o.frequency.value = f * p[0];
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.42 * vel * p[1], t + att); gn.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      o.connect(gn); gn.connect(out); o.start(t); o.stop(t + p[2] + 0.02);
    });
  }
  function xylo(midi, vel, lite) {
    if (!ctx) return; midi = Math.max(48, Math.min(108, midi + 12 * cfg.oct));
    var t = ctx.currentTime + 0.004, f = 440 * Math.pow(2, (midi - 69) / 12), dec = Math.max(0.5, 1.5 - f / 2500), inst = cfg.inst;
    if (lite) { voice(f, t, vel, [[1, 1, Math.min(dec, 0.45), inst === 'synth' ? 'square' : 'sine']], 0.006); return; }
    if (inst === 'marimba') voice(f, t, vel, [[1, 1, dec * 0.8], [4, 0.22, dec * 0.2]], 0.01);
    else if (inst === 'musicbox') voice(f * 2, t, vel * 0.8, [[1, 1, 0.9], [2, 0.3, 0.5], [3.01, 0.16, 0.3], [5.4, 0.05, 0.15]], 0.003);
    else if (inst === 'piano') voice(f, t, vel, [[1, 1, 1.7, 'triangle'], [2, 0.35, 1.0], [3, 0.14, 0.6], [4, 0.07, 0.4]], 0.004, 3200);
    else if (inst === 'harp') voice(f, t, vel, [[1, 1, 1.1, 'sawtooth'], [2, 0.3, 0.6, 'triangle']], 0.002, 1500);
    else if (inst === 'bell') voice(f, t, vel * 0.8, [[1, 0.8, 2.4], [2.76, 0.5, 1.8], [5.4, 0.3, 1.0], [8.93, 0.12, 0.5]], 0.004);
    else if (inst === 'synth') voice(f, t, vel * 0.5, [[1, 0.5, 0.28, 'square'], [2, 0.15, 0.15, 'square']], 0.002, 2600);
    else {
      voice(f, t, vel, [[1, 1, dec], [3.93, 0.12, dec * 0.3], [9.1, 0.02, dec * 0.1]], 0.012);
      var ns = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); ns.buffer = noiseBuf; nf.type = 'bandpass'; nf.frequency.value = 3200; nf.Q.value = 1.2;
      ng.gain.setValueAtTime(0.05 * vel, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); ns.connect(nf); nf.connect(ng); ng.connect(master); ns.start(t); ns.stop(t + 0.05);
    }
  }
  function chime() { if (!ctx) return; [72, 76, 79, 84, 88].forEach(function (m, i) { setTimeout(function () { xylo(m, 0.9); }, i * 90); }); }

  // ---------- song -> melody ----------
  var mtimes = null, rFrom = 0, rTo = 100, melody = C.demoMelody(), durs = C.demoDurs(), melodyName = 'Ode to Joy (demo tune)', songBuf = null;
  function fmtT(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function rangeIdx() { var n = melody.length; return [Math.floor(n * rFrom / 100), Math.max(Math.floor(n * rFrom / 100) + 1, Math.ceil(n * rTo / 100))]; }
  // ---- tempo lock: the tune keeps the song's real timing and the balls are nudged so a bounce lands on every note ----
  var lock = { k: 0, k0: 0, hi: 0, off: 1, t: 0, steered: -1, log: [], started: false };
  function lockActive() { return !!(cfg.lock && mtimes && mtimes.length === melody.length && melody.length > 1); }
  function lockReset() { var r = rangeIdx(); lock.k = lock.k0 = r[0]; lock.hi = Math.min(r[1], melody.length); lock.off = 1; lock.t = 0; lock.steered = -1; lock.log = []; lock.started = false; }
  function lockDue(k) { return (mtimes[k] - mtimes[lock.k0]) / cfg.tempo + lock.off; }
  function lockSteer(w) {
    var k = lock.k; if (k >= lock.hi || lock.steered === k || w.open) return;
    if (!lock.started) return;   // the very first note simply waits for the first natural bounce
    var rem = lockDue(k) - lock.t, sp = cfg.speed * (cfg.reveal ? 0.8 : 1), best = null, bg = 1e9, i, b, nat = false;
    if (w.balls.length < 6) { // few balls: only a gentle turn of a ball already heading that way, never a hop or a sudden pull
      var pick = null, pe = 0.045, pv = null;
      for (i = 0; i < w.balls.length; i++) {
        b = w.balls[i]; var dd = Math.hypot(b.x, b.y), s = Math.hypot(b.vx, b.vy); if (dd < 1 || s < 120) continue;
        var ux = b.x / dd, uy = b.y / dd, cx = b.vx / s, cy = b.vy / s, ang = Math.acos(Math.max(-1, Math.min(1, cx * ux + cy * uy))), turn = Math.min(ang, 0.7), sg = (cx * uy - cy * ux) > 0 ? -1 : 1;
        var ca = Math.cos(sg * turn), sa = Math.sin(sg * turn), nx = cx * ca - cy * sa, ny = cx * sa + cy * ca, vr = s * (nx * ux + ny * uy), gap2 = (w.R - b.r) - dd;
        if (vr < 80) continue;
        var e = Math.abs(gap2 / vr / sp - rem); if (e < pe) { pe = e; pick = b; pv = [nx * s, ny * s]; }
      }
      if (pick) { pick.vx = pv[0]; pick.vy = pv[1]; lock.steered = k; }
      return;
    }
    for (i = 0; i < w.balls.length; i++) {
      b = w.balls[i]; var d = Math.hypot(b.x, b.y), gap = (w.R - b.r) - d, vr = d > 1 ? (b.x * b.vx + b.y * b.vy) / d : 0;
      if (gap < bg) { bg = gap; best = b; }
      if (vr > 30 && Math.abs(gap / vr / sp - rem) < 0.05) nat = true;   // a ball is already on course for the beat
    }
    if (nat) { lock.steered = k; return; }
    if (!best || rem * sp > Math.max(0.12, Math.min(0.3, bg / 620))) return;
    var d2 = Math.hypot(best.x, best.y), ux = d2 > 1 ? best.x / d2 : 1, uy = d2 > 1 ? best.y / d2 : 0, rs = Math.max(0.02, rem * sp), v = Math.max(300, Math.min(880, bg / rs)), nd = Math.max(0, (w.R - best.r) - v * rs);
    best.x = ux * nd; best.y = uy * nd;   // set the run-up so the hit lands on the beat (a small hop if it was too far or too close)
    best.vx = ux * v; best.vy = uy * v; lock.steered = k;
  }
  function lockNext(now, nb) {
    while (nb >= 6 && lock.k + 1 < lock.hi && lockDue(lock.k + 1) < lock.t - 0.18) lock.k++;   // fell behind: skip ahead instead of trailing
    if (lock.k < lock.hi && (!lock.started || lock.t >= lockDue(lock.k) - 0.07)) { var m = melody[lock.k]; if (!lock.started) { lock.started = true; lock.off = lock.t; } else if (nb < 6) lock.off += Math.max(0, lock.t - lockDue(lock.k)); if (lock.log.length < 4000) lock.log.push([lock.t, lockDue(lock.k), lock.k]); lock.k++; return m; }
    return null;
  }
  function applyRange() {
    var r = rangeIdx(); if (player) player.setRange(r[0], r[1]); if (mtimes) lockReset();
    $('rngV').textContent = mtimes ? fmtT(mtimes[Math.min(r[0], mtimes.length - 1)]) + ' – ' + fmtT(mtimes[Math.min(r[1], mtimes.length) - 1]) : rFrom + '% – ' + rTo + '%';
  }
  function setSongLabel() { $('song').textContent = 'Melody: ' + melodyName + ' · ' + melody.length + ' notes'; }
  setSongLabel(); 
  $('demoTune').onclick = function () { melody = C.demoMelody(); durs = C.demoDurs(); mtimes = null; melodyName = 'Ode to Joy (demo tune)'; songBuf = null; $('trackRow').hidden = true; setSongLabel(); status('Demo tune loaded.'); if (world) restart(); };
  function status(t) { $('status').textContent = t || ''; }
  var midiNotes = null, midiBase = '';
  function useMidiLine(line, label) {
    var m = C.midiToXylo(line);
    if (m.length < 4) { status('That track has too few notes. Pick another one.'); return; }
    melody = m; durs = C.midiDurs(line); mtimes = line.map(function (x) { return x.t; }); melodyName = label; songBuf = null; rFrom = 0; rTo = 100; $('rFrom').value = 0; $('rTo').value = 100; setSongLabel(); status('MIDI loaded. Every bounce plays the next note of the tune.'); if (world) restart();
  }
  function loadMidi(file) {
    status('Reading "' + file.name + '"…');
    file.arrayBuffer().then(function (ab) {
      midiNotes = C.parseMidi(new Uint8Array(ab)); midiBase = file.name.replace(/\.[^.]+$/, '');
      var ts = C.midiTracks(midiNotes); if (!ts.length) { status('That MIDI has no clear melody line. Try another.'); return; }
      var sel = $('trackSel'); sel.innerHTML = ''; ts.forEach(function (t, i) { var o = document.createElement('option'); o.value = t.key; o.textContent = (i === 0 ? '★ ' : '') + t.name + ' · ' + t.n + ' notes · ~' + t.avgName; sel.appendChild(o); });
      $('trackRow').hidden = false; reMidi();
    }).catch(function () { status('Could not read that MIDI file.'); });
  }
  function reMidi() { if (midiNotes) useMidiLine(C.midiMelody(midiNotes, $('trackSel').value, { melodyOnly: $('melOnly').checked }), midiBase); }
  $('trackSel').onchange = reMidi; $('melOnly').onchange = reMidi;
  function loadSong(file) {
    if (!file) return; initAudio();
    if (/\.midi?$/i.test(file.name) || /midi/i.test(file.type || '')) { loadMidi(file); return; }
    status('Listening to "' + file.name + '"…');
    file.arrayBuffer().then(function (ab) {
      var c = ctx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
      return new Promise(function (res, rej) { var p = c.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    }).then(function (buf) {
      status('Finding the melody…');
      setTimeout(function () {
        try {
          var n = buf.length, mono = new Float32Array(n), ch = buf.numberOfChannels, i, c;
          for (c = 0; c < ch; c++) { var d = buf.getChannelData(c); for (i = 0; i < n; i++) mono[i] += d[i] / ch; }
          var dm = SC.downmix(mono, buf.sampleRate, 11025), chart = SC.buildChart(dm.data, dm.sr, { mode: 'normal' });
          var sax = chart.notes.filter(function (x) { return x.lane < 3; }), m = C.melodyFromNotes(sax), dd = C.melodyDurs(sax);
          if (m.length < 8) { status('Could not find a clear melody in that song. Try another.'); return; }
          melody = m; durs = dd; mtimes = sax.filter(function (x) { return (x.raw != null ? x.raw : x.midi) != null; }).map(function (x) { return x.t; }); melodyName = file.name.replace(/\.[^.]+$/, ''); songBuf = buf; rFrom = 0; rTo = 100; $('rFrom').value = 0; $('rTo').value = 100; setSongLabel(); status('Ready. Every bounce plays the next note of your song.'); if (world) restart();
        } catch (e) { status('Could not analyse that song.'); }
      }, 40);
    }, function () { status('Could not read that file. Try an mp3 or wav.'); });
  }
  $('rFrom').oninput = function () { rFrom = Math.min(+this.value, rTo - 1); this.value = rFrom; applyRange(); };
  $('rTo').oninput = function () { rTo = Math.max(+this.value, rFrom + 1); this.value = rTo; applyRange(); };
  $('skipB').onclick = function () { if (lockActive()) { lock.k0 = lock.k = Math.min(lock.hi - 1, lock.k + 8); lock.off = lock.t + 0.6; status('Skipped ahead 8 notes.'); } else if (player) { player.skip(8); status('Skipped ahead 8 notes.'); } };
  $('songStart').onclick = function () { if (player) { applyRange(); status('Back to the start of your chosen part.'); } };
  document.addEventListener('keydown', function (e) { if (e.key === 's' && !/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '') && player) $('skipB').click(); });
  $('file').onchange = function () { loadSong(this.files[0]); };
  ['dragover', 'dragenter'].forEach(function (ev) { $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.remove('over'); }); });
  $('drop').addEventListener('drop', function (e) { loadSong(e.dataTransfer.files[0]); });

  // ---------- controls ----------
  var typesEl = $('types');
  Object.keys(C.TYPES).forEach(function (k) {
    var b = document.createElement('button'); b.className = 'type' + (k === cfg.type ? ' on' : ''); b.dataset.t = k; b.innerHTML = '<b>' + C.TYPES[k].title + '</b><small>' + C.TYPES[k].blurb + '</small>';
    b.onclick = function () { cfg.type = k; [].forEach.call(typesEl.children, function (x) { x.classList.toggle('on', x === b); }); save(); restart(); };
    typesEl.appendChild(b);
  });
  [].forEach.call(document.querySelectorAll('#fmt button'), function (b) { b.classList.toggle('on', b.dataset.f === cfg.fmt); b.onclick = function () { cfg.fmt = b.dataset.f; [].forEach.call(document.querySelectorAll('#fmt button'), function (x) { x.classList.toggle('on', x === b); }); save(); applyFormat(); }; });
  [].forEach.call(document.querySelectorAll('#spd button'), function (b) { b.classList.toggle('on', +b.dataset.s === cfg.speed); b.onclick = function () { cfg.speed = +b.dataset.s; [].forEach.call(document.querySelectorAll('#spd button'), function (x) { x.classList.toggle('on', x === b); }); if (player) player.setGap(GAPS[cfg.speed] || 0.34); save(); }; });
  $('vol').oninput = function () { cfg.vol = this.value / 100; if (master) master.gain.value = cfg.vol; };
  $('every').onchange = function () { cfg.every = this.checked; save(); };
  $('lock').onchange = function () { cfg.lock = this.checked; if (world) restart(); };
  $('tempo').onchange = function () { cfg.tempo = +this.value; if (mtimes) lockReset(); };
  $('reveal').onchange = function () { cfg.reveal = this.checked; if (player && !cfg.reveal) player.clearReveal(); };
  $('under').onchange = function () { cfg.under = this.checked; };
  function pal() { var p = PALS[cfg.pal] || PALS.fire; return { ball: cfg.cBall || p.ball, ring: cfg.cRing || p.ring, lead: p.lead, bg: cfg.cBg || p.bg, hr: cfg.cBall ? null : p.hr, cyc: p.cyc && !cfg.cRing }; }
  var palEl = $('pals'); Object.keys(PALS).forEach(function (k) { var b = document.createElement('button'); b.className = 'sw' + (k === cfg.pal ? ' on' : ''); b.title = k; b.style.background = 'linear-gradient(135deg,' + PALS[k].ball + ',' + PALS[k].ring + ')'; b.onclick = function () { cfg.pal = k; cfg.cBall = cfg.cRing = cfg.cBg = null; syncStyle(); save(); }; b.dataset.k = k; palEl.appendChild(b); });
  function syncStyle() { var p = pal(); [].forEach.call(palEl.children, function (x) { x.classList.toggle('on', x.dataset.k === cfg.pal); }); [].forEach.call(document.querySelectorAll('#shp button'), function (x) { x.classList.toggle('on', x.dataset.h === cfg.shape); }); $('cBall').value = p.ball; $('cRing').value = p.ring; $('cBg').value = p.bg; $('bsz').value = Math.round(cfg.size * 100); }
  [].forEach.call(document.querySelectorAll('#shp button'), function (b) { b.onclick = function () { cfg.shape = b.dataset.h; syncStyle(); save(); }; });
  $('bsz').oninput = function () { cfg.size = this.value / 100; save(); };
  $('cBall').oninput = function () { cfg.cBall = this.value; save(); }; $('cRing').oninput = function () { cfg.cRing = this.value; save(); }; $('cBg').oninput = function () { cfg.cBg = this.value; save(); };
  $('cReset').onclick = function () { cfg.cBall = cfg.cRing = cfg.cBg = null; cfg.size = 1; syncStyle(); save(); };
  $('every').checked = cfg.every; $('inst').value = cfg.inst; $('inst').onchange = function () { cfg.inst = this.value; save(); initAudio(); [72, 76, 79, 84].forEach(function (m, i) { setTimeout(function () { xylo(m, 0.8); }, i * 170); }); };
  [].forEach.call(document.querySelectorAll('#oct button'), function (b) { b.classList.toggle('on', +b.dataset.o === cfg.oct); b.onclick = function () { cfg.oct = +b.dataset.o; [].forEach.call(document.querySelectorAll('#oct button'), function (x) { x.classList.toggle('on', x === b); }); save(); initAudio(); xylo(76, 0.8); }; });
  $('echo').value = Math.round(cfg.echo * 100); $('echo').oninput = function () { cfg.echo = this.value / 100; if (wetG) wetG.gain.value = cfg.echo; save(); };
  var MODETIP = { classic: 'Plays once and finishes.', loop: 'When it finishes, a new sim starts by itself, forever. Good for long relaxing videos.', destroy: 'At the end the ring shatters and every ball falls away.' };
  function syncMode() { [].forEach.call(document.querySelectorAll('#mode button'), function (x) { x.classList.toggle('on', x.dataset.m === cfg.mode); }); $('modeTip').textContent = MODETIP[cfg.mode]; }
  [].forEach.call(document.querySelectorAll('#mode button'), function (b) { b.onclick = function () { cfg.mode = b.dataset.m; syncMode(); save(); }; }); syncMode();
  // ---------- surprise me ----------
  var INSTS = ['xylo', 'marimba', 'musicbox', 'piano', 'harp', 'bell', 'synth'], INAME = { xylo: 'Xylophone', marimba: 'Marimba', musicbox: 'Music box', piano: 'Soft piano', harp: 'Harp pluck', bell: 'Glass bell', synth: '8-bit synth' };
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function refreshUI() {
    [].forEach.call(typesEl.children, function (x) { x.classList.toggle('on', x.dataset.t === cfg.type); });
    [].forEach.call(document.querySelectorAll('#spd button'), function (x) { x.classList.toggle('on', +x.dataset.s === cfg.speed); });
    [].forEach.call(document.querySelectorAll('#oct button'), function (x) { x.classList.toggle('on', +x.dataset.o === cfg.oct); });
    $('inst').value = cfg.inst; $('echo').value = Math.round(cfg.echo * 100); $('reveal').checked = cfg.reveal; $('every').checked = cfg.every; $('gm').value = Math.round(cfg.gm * 100); $('el').value = Math.round(cfg.el * 100); $('pd').value = cfg.perp;
    syncStyle(); syncMode(); physUI();
  }
  function surprise(keepRunning) {
    cfg.type = pick(Object.keys(C.TYPES)); cfg.pal = pick(Object.keys(PALS)); cfg.cBall = cfg.cRing = cfg.cBg = null;
    cfg.shape = pick(['circle', 'circle', 'circle', 'star', 'heart', 'square', 'tri']); cfg.size = pick([0.9, 1, 1, 1.2]);
    cfg.inst = pick(INSTS); cfg.oct = pick([0, 0, 1, -1]); cfg.echo = pick([0.25, 0.35, 0.5]);
    cfg.speed = pick([0.35, 0.5, 0.5, 0.85]); cfg.reveal = Math.random() < 0.25;
    cfg.gm = pick([0.6, 0.8, 1, 1, 1.3]); cfg.el = pick([0.9, 0.95, 1, 1]); cfg.perp = pick([0, 0, 20]); cfg.seed = null;
    refreshUI(); save(); initAudio(); restart();
    status('🎲 ' + C.TYPES[cfg.type].title + ' · ' + cfg.pal + ' · ' + cfg.shape + ' · ' + INAME[cfg.inst] + (cfg.reveal ? ' · reveal' : ''));
  }
  $('surprise').onclick = function () { surprise(); };
  $('auto').onchange = function () { cfg.auto = this.checked; };
  function applyFormat() { var f = FORMATS[cfg.fmt]; cv.width = f.W; cv.height = f.H; layoutFor(); }

  // ---------- physics + length search ----------
  function physUI() { $('gmV').textContent = cfg.gm.toFixed(1); $('elV').textContent = Math.round(cfg.el * 100) + '%'; $('pdV').textContent = Math.round(cfg.perp); $('durV').textContent = cfg.dmin + '–' + cfg.dmax + ' s'; $('rand').hidden = cfg.seed == null; }
  $('gm').oninput = function () { cfg.gm = this.value / 100; cfg.seed = cfg.seed; physUI(); };
  $('el').oninput = function () { cfg.el = this.value / 100; physUI(); };
  $('pd').oninput = function () { cfg.perp = +this.value; physUI(); };
  ['gm', 'el', 'pd'].forEach(function (id) { $(id).onchange = function () { restart(); }; });
  $('dmin').oninput = function () { cfg.dmin = +this.value; if (cfg.dmax < cfg.dmin) { cfg.dmax = cfg.dmin; $('dmax').value = cfg.dmax; } physUI(); };
  $('dmax').oninput = function () { cfg.dmax = +this.value; if (cfg.dmin > cfg.dmax) { cfg.dmin = cfg.dmax; $('dmin').value = cfg.dmin; } physUI(); };
  $('phReset').onclick = function () { cfg.gm = 1; cfg.el = 1; cfg.perp = 0; $('gm').value = 100; $('el').value = 100; $('pd').value = 0; physUI(); restart(); };
  $('rand').onclick = function () { cfg.seed = null; physUI(); restart(); status('Random sim again.'); };
  var searching = false;
  function videoSecs(w) { return w.time / (cfg.speed * (cfg.reveal ? 0.78 : 1)) + 3; }
  function searchSeed(lo, hi) {
    return new Promise(function (resolve) {
      var s = 0, best = null, bestD = 1e9, t0 = performance.now();
      function one() {
        s++; var w = C.createWorld(cfg.type, { seed: s, gm: cfg.gm, el: cfg.el, perp: cfg.perp }), guard = 0;
        while (!w.over && w.time < 240 && guard++ < 480) for (var i = 0; i < 60 && !w.over; i++) C.step(w, C.DT);
        var d = w.over ? videoSecs(w) : 1e9, off = d < lo ? lo - d : d > hi ? d - hi : 0;
        if (off < bestD) { bestD = off; best = { seed: s, secs: d }; }
        if (off === 0 || s >= 60 || performance.now() - t0 > 25000) return resolve({ seed: best.seed, secs: best.secs, exact: bestD === 0 });
        status('Searching… tried ' + s + ' sims (closest so far ' + Math.round(best.secs) + ' s)'); setTimeout(one, 0);
      }
      setTimeout(one, 0);
    });
  }
  $('find').onclick = function () {
    if (searching) return; searching = true; $('find').disabled = true; status('Searching for a ' + cfg.dmin + '–' + cfg.dmax + ' s sim…');
    searchSeed(cfg.dmin, cfg.dmax).then(function (r) { searching = false; $('find').disabled = false; cfg.seed = r.seed; physUI(); initAudio(); restart();
      status(r.exact ? 'Found one: about ' + Math.round(r.secs) + ' s at this speed. Press Record to capture exactly this sim.' : 'Closest I could find is about ' + Math.round(r.secs) + ' s. Change the speed (Zen is slower, Hyper is faster) to reach ' + cfg.dmin + '–' + cfg.dmax + ' s.'); });
  };

  // ---------- run state ----------
  var world = null, player = null, notesPlayed = 0, parts = [], trail = [], pulse = 0, flash = 0, doneAt = null, lastCount = 0, popT = 0, lay = null;
  var recording = null, recAuto = null;
  function layoutFor() {
    var W = cv.width, H = cv.height, R = 320;
    if (cfg.fmt === 'v') lay = { cx: W / 2, cy: H * 0.47, rr: W * 0.345, capX: W / 2, capY: H * 0.15, capW: W * 0.78, capSize: 42, align: 'center', cntX: W / 2, cntY: H * 0.755, cntSize: 58, cntAlign: 'center', barY: H * 0.795 }; // inside the notch / TikTok UI safe zones
    else if (cfg.fmt === 's') lay = { cx: W / 2, cy: H * 0.55, rr: W * 0.355, capX: W / 2, capY: H * 0.075, capW: W * 0.94, capSize: 32, align: 'center', cntX: W / 2, cntY: H * 0.945, cntSize: 40, cntAlign: 'center', barY: H * 0.975 };
    else lay = { cx: W / 2, cy: H * 0.47, rr: H * 0.405, capX: W * 0.03, capY: H * 0.4, capW: W * 0.27, capSize: 30, align: 'left', cntX: W * 0.97, cntY: H * 0.5, cntSize: 44, cntAlign: 'right', barY: H * 0.955 };
    lay.k = lay.rr / R;
  }
  function restart(opts) {
    opts = opts || {};
    stopUnder();
    world = C.createWorld(cfg.type, { seed: opts.seed != null ? opts.seed : cfg.seed != null ? cfg.seed : (Math.random() * 1e9) | 0, gm: cfg.gm, el: cfg.el, perp: cfg.perp });
    player = C.createPlayer(melody, GAPS[cfg.speed] || 0.34, durs); applyRange(); flashes = []; notesPlayed = 0; parts = []; trail = []; pulse = 0; flash = 0; doneAt = null; lastCount = world.balls.length; popT = 0; acc = 0; baReset();
    if (ctx && ctx.state !== 'running') ctx.resume();
    if (cfg.under && songBuf && ctx) { underSrc = ctx.createBufferSource(); underSrc.buffer = songBuf; underGain = ctx.createGain(); underGain.gain.value = 0.22; underSrc.connect(underGain); underGain.connect(master); underSrc.start(); }
  }
  function stopUnder() { try { if (underSrc) underSrc.stop(); } catch (e) {} underSrc = null; }
  $('start').onclick = function () { initAudio(); restart(); status(''); };

  // ---------- recording ----------
  function pickMime() { var c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; for (var i = 0; i < c.length; i++) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} } return ''; }
  var savedBlob = null, savedExt = 'webm', recT0 = 0, recTick = 0;
  $('rec').onclick = function () {
    if (recording) { stopRec(); return; }
    initAudio();
    if (!window.MediaRecorder || !cv.captureStream) { status('This browser cannot record video. Try desktop Chrome.'); return; }
    restart(); $('saveRow').hidden = true; savedBlob = null;
    var stream = cv.captureStream(60); if (dest) dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
    var mime = pickMime(), chunks = [];
    try { recording = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8000000 } : {}); } catch (e) { status('Recording is not available here.'); recording = null; return; }
    savedExt = /mp4/.test(recording.mimeType) ? 'mp4' : 'webm';
    recording.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recording.onstop = function () { savedBlob = new Blob(chunks, { type: recording.mimeType || 'video/webm' }); var secs = (Date.now() - recT0) / 1000; clearInterval(recTick); recording = null; $('rec').textContent = '● Record video'; $('saveRow').hidden = false; status('Video ready (' + fmtT(secs) + ', ' + (savedBlob.size / 1e6).toFixed(1) + ' MB, .' + savedExt + '). Press Save video.'); };
    recording.start(250); recT0 = Date.now(); clearInterval(recTick); recTick = setInterval(function () { if (recording) $('rec').textContent = '■ Stop recording · ' + fmtT((Date.now() - recT0) / 1000); }, 500); $('rec').textContent = '■ Stop recording · 0:00'; status('Recording… it stops by itself a moment after the sim finishes.');
    recAuto = setTimeout(stopRec, 330000);
  };
  $('fmtTag').textContent = (function () { var m = pickMime(); return m ? (/mp4/.test(m) ? 'saves as MP4' : 'saves as WEBM') : ''; })();
  function stopRec() { clearTimeout(recAuto); if (recording && recording.state !== 'inactive') recording.stop(); }
  $('save').onclick = function () {
    if (!savedBlob) return; var a = document.createElement('a'); a.href = URL.createObjectURL(savedBlob); a.download = '2dcr8-' + cfg.type + '.' + savedExt; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  };

  // ---------- frame ----------
  var acc = 0, last = 0;

  // ---------- Bad Apple mosaic: balls are pixels, the MIDI strikes them ----------
  var ba = { t: 0, k: 0, k0: 0, hi: 0, due: [], vid: null, vOff: 0, sc: document.createElement('canvas'), px: null, ok: false };
  ba.sc.width = ba.sc.height = 64; ba.sg = ba.sc.getContext('2d', { willReadFrequently: true });
  function baReset() {
    var r = rangeIdx(), k, real = mtimes && mtimes.length === melody.length;
    ba.intro = 0; ba.k = ba.k0 = r[0]; ba.hi = Math.min(r[1], melody.length); ba.t = 0; ba.due = []; var c = 1;
    for (k = ba.k0; k < ba.hi; k++) { ba.due[k] = real ? (mtimes[k] - mtimes[ba.k0]) / cfg.tempo + 1 : c; c += 0.34 * (durs && durs[k] ? durs[k] : 1) / cfg.tempo; }
    if (ba.vid) { try { ba.vid.pause(); ba.vid.currentTime = Math.max(0, baVidT(0)); } catch (e) {} }
    $('baRow').hidden = cfg.type !== 'badapple';
  }
  function baVidT(t) { return (mtimes && mtimes.length === melody.length ? mtimes[ba.k0] : 0) + ba.vOff + Math.max(0, t - 1) * cfg.tempo; }
  function baDemo(t) { // procedural black & white animation used until a real video is loaded
    var c = ba.sg, sc = Math.floor(t / 5) % 4, u = t % 5, i; c.fillStyle = '#000'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#fff'; c.strokeStyle = '#fff';
    if (sc === 0) { var pr = 15 + 3 * Math.sin(t * 5); c.beginPath(); c.arc(25, 38, pr, 0, 6.2832); c.arc(39, 38, pr, 0, 6.2832); c.fill(); c.fillRect(30, 14, 4, 12); c.beginPath(); c.ellipse(41, 17, 8, 4, -0.5, 0, 6.2832); c.fill(); }
    else if (sc === 1) { c.lineWidth = 6; for (i = 0; i < 3; i++) { var a = t * 1.6 + i * 2.094; c.beginPath(); c.moveTo(32 - Math.cos(a) * 30, 32 - Math.sin(a) * 30); c.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); c.stroke(); } }
    else if (sc === 2) { c.lineWidth = 4; for (i = 0; i < 4; i++) { var rr = ((u * 14 + i * 12) % 48); c.beginPath(); c.arc(32, 32, rr, 0, 6.2832); c.stroke(); } }
    else { for (i = 0; i < 4; i++) { c.beginPath(); c.arc(32 + Math.sin(t * (1.1 + i * 0.4) + i) * 22, 32 + Math.cos(t * (0.9 + i * 0.5) + i * 2) * 22, 7 + i * 2, 0, 6.2832); c.fill(); } }
  }
  function baSample(w) {
    var v = ba.vid;
    if (v && v.readyState >= 2 && v.videoWidth) { // cover-crop to a square
      var vw = v.videoWidth, vh = v.videoHeight, m = Math.min(vw, vh); ba.sg.drawImage(v, (vw - m) / 2, (vh - m) / 2, m, m, 0, 0, 64, 64);
    } else if (v) return;   // video still seeking: keep the last picture
    else baDemo(Math.max(0, ba.t - 1));
    try { ba.px = ba.sg.getImageData(0, 0, 64, 64).data; } catch (e) { ba.px = null; }
    if (!ba.px) return; var R2 = w.R * 2, bs = w.balls, i, b, ix, iy, o, l;
    for (i = 0; i < bs.length; i++) {
      b = bs[i]; var sx = b.hx != null ? b.hx : b.x, sy = b.hy != null ? b.hy : b.y; ix = Math.min(63, Math.max(0, Math.floor((sx / R2 + 0.5) * 64))); iy = Math.min(63, Math.max(0, Math.floor((sy / R2 + 0.5) * 64)));
      o = (iy * 64 + ix) * 4; l = (ba.px[o] * 0.3 + ba.px[o + 1] * 0.59 + ba.px[o + 2] * 0.11) / 255; l = l < 0.12 ? 0 : l > 0.88 ? 1 : l;
      b.l += (l - b.l) * 0.65;
    }
  }
  function baFire(w, k) {
    var m = melody[k], rr = w.R * 0.88, px = ((m - C.XY_LOW) / (C.XY_HIGH - C.XY_LOW) - 0.5) * 2 * rr, lim = Math.sqrt(Math.max(1, rr * rr - px * px)), py = (Math.random() * 2 - 1) * lim * 0.95;
    notesPlayed++; xylo(m, 0.85, false);
    if (w.phase === 'play') C.strike(w, px, py, 1); else { var nb = null, nd = 1e12; w.balls.forEach(function (b) { var d = (b.x - px) * (b.x - px) + (b.y - py) * (b.y - py); if (d < nd) { nd = d; nb = b; } }); if (nb) nb.kick = 1; } pulse = Math.min(1, pulse + 0.3);
    if (flashes.length < 40) flashes.push({ ang: Math.atan2(py, px), life: 1, hue: (m * 13) % 360, big: 0.6 });
  }
  function baFrame(w, dt) {
    var ev = w.events, q; for (q = 0; q < Math.min(ev.length, 5); q++) { pulse = Math.min(1, pulse + 0.1); if (flashes.length < 40) flashes.push({ ang: ev[q].ang, life: 1, hue: ev[q].spawned ? 200 : 20, big: ev[q].spawned ? 1 : 0.5 }); }
    ba.t += dt;
    while (ba.k < ba.hi && ba.due[ba.k] <= ba.t) { baFire(w, ba.k); ba.k++; }
    var v = ba.vid;
    if (v) { try { var tg = baVidT(ba.t); v.playbackRate = Math.max(0.25, cfg.tempo); if (ba.t >= 1) { if (v.paused) { v.currentTime = tg; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else if (Math.abs(v.currentTime - tg) > 0.3) v.currentTime = tg; } } catch (e) {} }
    baSample(w);
    var endT = ba.hi > ba.k0 ? ba.due[ba.hi - 1] : 1, sec = Math.min(Math.max(0, ba.t - 1), Math.max(0, endT - 1)); w.label = w.phase === 'grow' ? w.balls.length + ' balls' : '';
    w.progress = Math.max(0, Math.min(1, sec / Math.max(1, endT - 1)));
    if (ba.k >= ba.hi && ba.t > endT + 2 && !w.over) { w.over = 'complete'; if (ba.vid) try { ba.vid.pause(); } catch (e) {} }
  }
  $('vidFile').onchange = function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (ba.vid) { try { ba.vid.pause(); } catch (e) {} URL.revokeObjectURL(ba.vid.src); }
    var v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(f);
    v.onloadeddata = function () { status('Video loaded: ' + f.name + ' (' + fmtT(v.duration) + '). Press Start. Nudge "Video offset" if the picture and notes are not in step.'); };
    v.onerror = function () { status('This browser cannot play that video file. Try an .mp4 (H.264) or .webm.'); ba.vid = null; };
    ba.vid = v; $('vidName').textContent = f.name; if (world) restart();
  };
  $('vidOff').onchange = function () { ba.vOff = +this.value || 0; if (world) restart(); };
  $('vidClear').onclick = function () { if (ba.vid) { try { ba.vid.pause(); } catch (e) {} URL.revokeObjectURL(ba.vid.src); } ba.vid = null; $('vidName').textContent = 'none (built-in demo animation)'; $('vidFile').value = ''; if (world) restart(); };
  function consume(w) {
    var ev = w.events, i, played = 0; if (!ev.length) return;
    var now = TEST ? w.time : (ctx ? ctx.currentTime : performance.now() / 1000), crowd = Math.max(0.3, 1 - w.balls.length / 1400);
    for (i = 0; i < ev.length; i++) {
      var e = ev[i], m = lockActive() ? lockNext(now, w.balls.length) : player.next(now);
      if (m != null) { notesPlayed++; xylo(m, (0.6 + 0.4 * e.impact) * crowd, false); }                       // main tune note: full voice
      else if (cfg.every && played < 12) { var cn = lockActive() ? (lock.k > lock.k0 ? melody[lock.k - 1] : null) : player.current(); if (cn != null) { played++; notesPlayed++; xylo(cn, (0.1 + 0.1 * e.impact) * crowd, true); } } // every other bounce: its own soft note
      pulse = Math.min(1, pulse + 0.25 * e.impact + (e.spawned ? 0.15 : 0));
      if (flashes.length < 40) flashes.push({ ang: e.ang, life: 1, hue: e.hit ? 12 : e.hue, big: e.spawned ? 1 : 0.6 });
      if (parts.length < 160) for (var k = 0; k < (e.spawned ? 4 : 2); k++) { var a = e.ang + Math.PI + (Math.random() - .5) * 1.6, sp = 80 + Math.random() * 160; parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.3, hue: e.hit ? 12 : e.hue }); }
    }
    ev.length = 0;
  }
  function frame(dt) {
    if (!world) return;
    var w = world;
    if (!w.over) {
      if (w.type === 'badapple') baFrame(w, dt); else if (lockActive()) { lock.t += dt; lockSteer(w); }
      var prog0 = w.nseg ? w.redCount / w.nseg : Math.min(1, w.balls.length / w.cap), rv = cfg.reveal ? Math.min(1, prog0 * 1.25) : 1; if (cfg.reveal) player.setReveal(rv);
      acc += dt * (w.type === 'badapple' ? 1 : cfg.speed) * (cfg.reveal ? 0.55 + 0.45 * rv : 1); var n = 0;
      while (acc >= C.DT && n < 16) { C.step(w, C.DT); acc -= C.DT; n++; }
      if (n === 16) acc = 0;
    } else {
      acc += dt * cfg.speed; var n2 = 0; while (acc >= C.DT && n2 < 6) { C.step(w, C.DT); acc -= C.DT; n2++; } w.events.length = Math.min(w.events.length, 4);
      if (doneAt == null) {
        doneAt = w.time; flash = 1; chime();
        if (cfg.mode === 'destroy') { w.open = true; w.g = Math.max(w.g, 520); for (var q = 0; q < 70; q++) { var qa = Math.random() * 6.2832; parts.push({ x: Math.cos(qa) * w.R, y: Math.sin(qa) * w.R, vx: Math.cos(qa) * (80 + Math.random() * 220), vy: Math.sin(qa) * (80 + Math.random() * 220) - 60, life: 1.2 + Math.random(), hue: (qa / 6.2832) * 360 }); } }
        if (recording && cfg.mode !== 'loop') setTimeout(stopRec, cfg.mode === 'destroy' ? 4200 : 2800);
      }
      if (cfg.mode === 'loop' && w.time - doneAt > 2.2) { if (cfg.auto) surprise(true); else restart(); return; }
    }
    if (w.type === 'badapple') w.events.length = 0;
    consume(w);
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; if (p.life <= 0) parts.splice(i, 1); }
    var lead = w.balls[0]; if (lead && lead.lead) { trail.push({ x: lead.x, y: lead.y }); if (trail.length > 16) trail.shift(); } else trail.length = 0;
    for (var fi = flashes.length - 1; fi >= 0; fi--) { flashes[fi].life -= dt * 3.2; if (flashes[fi].life <= 0) flashes.splice(fi, 1); }
    pulse = Math.max(0, pulse - dt * 3); if (flash > 0) flash = Math.max(0, flash - dt * 0.5);
    if (w.balls.length !== lastCount) { popT = 1; lastCount = w.balls.length; } popT = Math.max(0, popT - dt * 6);
    draw(w);
  }
  function runs(caption) { // [[text,color]] -> words with colours, '\n' = line break
    var words = []; caption.forEach(function (r) { r[0].split(/(\n)/).forEach(function (part) { if (part === '\n') words.push({ nl: true }); else part.split(' ').forEach(function (wd, i, arr) { if (wd) words.push({ t: wd, c: r[1], sp: i < arr.length - 1 || /\s$/.test(part) }); }); }); }); return words;
  }
  function drawCaption(w) {
    var L = lay, words = runs(w.T.caption(w)), size = L.capSize; g.font = '800 ' + size + 'px "Trebuchet MS",sans-serif'; g.textBaseline = 'middle';
    var lines = [[]], cur = 0, sp = g.measureText(' ').width, lw = [0];
    words.forEach(function (wd) { if (wd.nl) { lines.push([]); lw.push(0); cur++; return; } var ww = g.measureText(wd.t).width; if (lw[cur] > 0 && lw[cur] + sp + ww > L.capW) { lines.push([]); lw.push(0); cur++; } lines[cur].push(wd); lw[cur] += (lw[cur] > 0 ? sp : 0) + ww; });
    var lh = size * 1.25, y0 = L.capY - ((lines.length - 1) * lh) / 2;
    lines.forEach(function (ln, li) {
      var x = L.align === 'center' ? L.capX - lw[li] / 2 : L.capX; g.textAlign = 'left';
      ln.forEach(function (wd) { g.fillStyle = '#000'; g.fillText(wd.t, x + 2, y0 + li * lh + 2); g.fillStyle = wd.c; g.fillText(wd.t, x, y0 + li * lh); x += g.measureText(wd.t).width + sp; });
    });
  }
  function shapePath(x, y, r) {
    var s = cfg.shape, i;
    if (s === 'circle') { g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.2832); }
    else if (s === 'square') g.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
    else if (s === 'tri') { g.moveTo(x, y - r * 1.1); g.lineTo(x + r * 1.0, y + r * 0.8); g.lineTo(x - r * 1.0, y + r * 0.8); g.closePath(); }
    else if (s === 'star') { for (i = 0; i < 10; i++) { var rr = i % 2 ? r * 0.5 : r * 1.2, a = -1.5708 + i * 0.6283; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
    else { g.moveTo(x, y + r * 0.95); g.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.95); }
  }
  function ballsPath(w, k, filter, hue) {
    g.beginPath(); var bs = w.balls;
    for (var i = 0; i < bs.length; i++) { var b = bs[i]; if (!filter(b)) continue; shapePath(b.x * k, b.y * k, b.r * k * cfg.size); }
  }
  function draw(w) {
    var L = lay, W = cv.width, H = cv.height, k = L.k, T = w.T, P = pal(), hueBase = (w.time * 18) % 360;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = P.bg;
    if (cfg.trails && !TEST && w.type !== 'badapple') { // outside the ring: clear fully. Inside: fade, so every ball leaves a soft motion trail.
      var ir = w.R * k + 1; g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(L.cx, L.cy, ir, 0, 6.2832, true); g.clip('evenodd'); g.fillRect(0, 0, W, H); g.restore();
      g.save(); g.beginPath(); g.arc(L.cx, L.cy, ir, 0, 6.2832); g.clip(); g.globalAlpha = 0.34; g.fillRect(L.cx - ir, L.cy - ir, ir * 2, ir * 2); g.restore();
    } else g.fillRect(0, 0, W, H);
    var vg = g.createRadialGradient(L.cx, L.cy, L.rr * 0.2, L.cx, L.cy, L.rr * 1.5); vg.addColorStop(0, 'rgba(255,255,255,0.025)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(L.cx, L.cy);
    var ringA = w.open && doneAt != null ? Math.max(0, 1 - (w.time - doneAt) / 0.9) : 1; g.globalAlpha = ringA;
    // ring
    var rw = (16 + pulse * 8) * k * 1.4;
    g.lineCap = 'butt'; g.lineWidth = rw;
    if (w.nseg) {
      g.globalAlpha = 0.16 * ringA; g.strokeStyle = P.ring; g.beginPath(); g.arc(0, 0, w.R * k + rw / 2, 0, 6.2832); g.stroke(); g.globalAlpha = ringA;
      var N = w.nseg, i0 = 0, a = -Math.PI, da = 6.2831853 / N; g.shadowColor = P.ring; g.shadowBlur = 18 + pulse * 22; g.strokeStyle = P.ring;
      var i = 0; if (T.segColors) { g.shadowBlur = 10 + pulse * 18; for (i = 0; i < N; i++) if (w.segs[i]) { var t01 = (w.segs[i] - 1) / 254; g.strokeStyle = P.hr ? 'hsl(' + (P.hr[0] + t01 * (P.hr[1] - P.hr[0])) + ',92%,58%)' : P.ring; g.shadowColor = g.strokeStyle; g.beginPath(); g.arc(0, 0, w.R * k + rw / 2, a + i * da, a + (i + 1) * da + 0.012); g.stroke(); } i = N; }
      if (T.bells) { g.lineWidth = rw * 1.25; for (i = 0; i < N; i++) { var fl = w.flash[i], hb = P.hr ? P.hr[0] + (i / N) * (P.hr[1] - P.hr[0]) : null; g.strokeStyle = hb != null ? 'hsl(' + hb + ',90%,' + (38 + 30 * fl) + '%)' : (fl > 0.3 ? '#fff' : P.ring); g.shadowColor = g.strokeStyle; g.shadowBlur = 8 + 30 * fl; g.beginPath(); g.arc(0, 0, w.R * k + rw / 2, a + i * da + 0.025, a + (i + 1) * da - 0.025); g.stroke(); } i = N; g.lineWidth = rw; }
      while (i < N) { if (w.segs[i]) { var j = i; while (j < N && w.segs[j]) j++; g.beginPath(); g.arc(0, 0, w.R * k + rw / 2, a + i * da, a + j * da); g.stroke(); i = j; } else i++; }
      g.shadowBlur = 0;
    } else {
      var rc = P.cyc ? 'hsl(' + hueBase + ',90%,58%)' : P.ring; g.shadowColor = rc; g.shadowBlur = 20 + pulse * 25; g.strokeStyle = rc; g.beginPath(); g.arc(0, 0, w.R * k + rw / 2, 0, 6.2832); g.stroke(); g.shadowBlur = 0;
    }
    flashes.forEach(function (f) { var rr = w.R * k + rw / 2; g.globalAlpha = Math.max(0, f.life) * 0.9 * (w.open ? 0 : 1); g.strokeStyle = '#fff'; g.shadowColor = 'hsl(' + f.hue + ',100%,65%)'; g.shadowBlur = 26; g.lineWidth = rw * (1.1 + 0.5 * f.big); g.beginPath(); g.arc(0, 0, rr, f.ang - 0.07 - 0.1 * f.life, f.ang + 0.07 + 0.1 * f.life); g.stroke(); g.globalAlpha = Math.max(0, f.life) * 0.5; g.lineWidth = 3; g.shadowBlur = 0; g.strokeStyle = 'hsl(' + f.hue + ',100%,70%)'; g.beginPath(); g.arc(Math.cos(f.ang) * (rr - rw), Math.sin(f.ang) * (rr - rw), (1 - f.life) * 46 * k + 6, 0, 6.2832); g.stroke(); });
    g.globalAlpha = ringA; g.shadowBlur = 0; g.lineWidth = rw;
    if (w.rods) { g.shadowBlur = 14; g.lineCap = 'round'; w.rods.forEach(function (rd) { var rc = P.hr ? 'hsl(' + (P.hr[0] + (rd.hue / 360) * (P.hr[1] - P.hr[0])) + ',92%,62%)' : P.ring; g.strokeStyle = rc; g.shadowColor = rc; g.lineWidth = rd.th * k * 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(rd.a) * rd.len * w.R * k, Math.sin(rd.a) * rd.len * w.R * k); g.stroke(); }); g.shadowBlur = 0; g.lineCap = 'butt'; }
    g.globalAlpha = 1;
    // balls (batched by colour bucket)
    if (w.type === 'badapple') {
      for (var lv = 0; lv < 9; lv++) { var gv = Math.round(22 + (255 - 22) * Math.pow(lv / 8, 0.9)); g.fillStyle = 'rgb(' + gv + ',' + gv + ',' + Math.min(255, gv + (lv < 8 ? 9 : 0)) + ')'; ballsPath(w, k, function (b) { return b.kick <= 0 && Math.round(b.l * 8) === lv; }); g.fill(); }
      w.balls.forEach(function (b) { if (b.kick <= 0) return; g.fillStyle = 'hsl(' + ((b.id * 47 + w.time * 120) % 360) + ',95%,' + (58 + 12 * b.kick) + '%)'; g.beginPath(); shapePath(b.x * k, b.y * k, b.r * k * cfg.size * (1 + 0.55 * b.kick)); g.fill(); });
    } else if (w.type === 'redzone') {
      g.fillStyle = P.ball; ballsPath(w, k, function (b) { return !b.lead; }); g.fill();
    } else {
      for (var bk = 0; bk < 24; bk++) { var lo = bk * 15 + 7; g.fillStyle = P.hr ? 'hsl(' + (P.hr[0] + lo / 360 * (P.hr[1] - P.hr[0])) + ',92%,60%)' : P.ball; ballsPath(w, k, function (b) { return Math.floor((((b.hue % 360) + 360) % 360) / 15) === bk; }); g.fill(); }
    }
    var lead = w.balls[0];
    if (lead && lead.lead) {
      for (var t = 0; t < trail.length; t++) { var f = t / trail.length; g.globalAlpha = 0.05 + 0.3 * f; g.fillStyle = P.lead; g.beginPath(); shapePath(trail[t].x * k, trail[t].y * k, lead.r * k * cfg.size * (0.45 + 0.55 * f)); g.fill(); } g.globalAlpha = 1;
      g.shadowColor = P.lead; g.shadowBlur = 24; g.fillStyle = P.lead; g.beginPath(); shapePath(lead.x * k, lead.y * k, lead.r * k * cfg.size); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    }
    parts.forEach(function (p) { g.globalAlpha = Math.max(0, p.life * 1.6); g.fillStyle = 'hsl(' + p.hue + ',95%,65%)'; g.fillRect(p.x * k - 2, p.y * k - 2, 4, 4); }); g.globalAlpha = 1;
    g.restore();
    // text
    drawCaption(w);
    var txt = T.counter(w), sz = L.cntSize * (1 + 0.12 * popT); g.font = '800 ' + sz + 'px "Trebuchet MS",sans-serif'; var mw = g.measureText(txt).width, lim = cfg.fmt === 'h' ? W * 0.3 : W * 0.94; if (mw > lim) { sz = sz * lim / mw; g.font = '800 ' + sz + 'px "Trebuchet MS",sans-serif'; } g.textAlign = L.cntAlign; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(txt, L.cntX + 3, L.cntY + 3); g.fillStyle = '#fff'; g.fillText(txt, L.cntX, L.cntY);
    var prog = w.progress != null ? w.progress : w.nseg ? w.redCount / w.nseg : Math.min(1, w.balls.length / w.cap), bw = Math.min(W * 0.7, 520), bx = cfg.fmt === 'h' ? L.cntX - bw : (W - bw) / 2;
    if (w.type !== 'badapple') { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(bx, L.barY, bw, 10); g.fillStyle = w.nseg ? P.ring : P.ball; g.fillRect(bx, L.barY, bw * prog, 10); }
    if (w.over && !(w.open && w.time - doneAt > 2.5)) { g.globalAlpha = Math.min(1, 0.4 + flash); var msg = { redzone: '100% RED!', multiply: 'MAX BALLS!', rainbow: 'RAINBOW!', doubleup: 'x' + w.balls.length + '!', fillcircle: 'FULLY LIT!', carillon: 'ENCORE!', spinner: 'SPUN OUT!', squeeze: 'PACKED!', badapple: 'BAD APPLE!' }[w.type]; g.font = '900 ' + Math.round(W * (cfg.fmt === 'h' ? 0.07 : 0.14)) + 'px "Trebuchet MS",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(msg, L.cx + 4, L.cy + 4); g.fillStyle = '#ffe24d'; g.fillText(msg, L.cx, L.cy); g.globalAlpha = 1; }
  }
  function loop(ts) { var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; frame(dt); requestAnimationFrame(loop); }

  physUI(); syncStyle(); applyFormat(); restart({ seed: 7 });
  if (!TEST) requestAnimationFrame(loop); else draw(world);

  if (TEST) window.__cr = {
    start: function (type, o) { o = o || {}; cfg.type = type; if (o.fmt) { cfg.fmt = o.fmt; applyFormat(); } if (o.speed) cfg.speed = o.speed; if (o.mode) cfg.mode = o.mode; if (o.pal) cfg.pal = o.pal; if (o.shape) cfg.shape = o.shape; if (o.size) cfg.size = o.size; restart({ seed: o.seed }); },
    vinfo: function () { var v = ba.vid; return v && { rs: v.readyState, ct: v.currentTime, p: v.paused, w: v.videoWidth, err: v.error && v.error.code }; },
    ba: function () { return { t: ba.t, k: ba.k, hi: ba.hi, due: ba.due.slice(0, 5), lum: world.balls.reduce(function (a, b) { return a + b.l; }, 0) / world.balls.length }; },
    advance: function (sec) { var n = Math.round(sec * 60); for (var i = 0; i < n; i++) frame(1 / 60); },
    info: function () { return { type: world.type, balls: world.balls.length, red: world.redCount, over: world.over, open: !!world.open, time: world.time, notes: notesPlayed, bounces: world.bounces }; },
    loadTune: function (m, d, tm) { melody = m; durs = d; mtimes = tm; rFrom = 0; rTo = 100; restart({ seed: 5 }); }, lockLog: function () { return lock.log; }, setLock: function (v) { cfg.lock = v; },
    search: function (lo, hi) { return searchSeed(lo, hi); }, surprise: function () { surprise(); }, setReveal: function (v) { cfg.reveal = v; }, skip: function (n) { player.skip(n); }, setRange: function (a, b) { rFrom = a; rTo = b; applyRange(); }, setMelody: function (m) { melody = m; durs = null; }
  };
})();
