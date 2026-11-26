(function () {
  'use strict';
  var S = window.SongCore;
  var TEST = /[?&]test=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), g2 = cv.getContext('2d');
  var LEAD = 2.2;

  function fit() { $('stage').style.transform = 'scale(' + Math.min(innerWidth / 960, innerHeight / 540) + ')'; }
  addEventListener('resize', fit); fit();

  // ---------- settings ----------
  var cfg = { mode: 'easy', vol: 0.3, off: 0, bit: 0.7, speed: 1.5 };
  try { var sv = JSON.parse(localStorage.getItem('songsong') || '{}'); if (sv.mode) cfg.mode = sv.mode; if (typeof sv.vol === 'number') cfg.vol = sv.vol; if (typeof sv.off === 'number') cfg.off = sv.off; if (typeof sv.bit === 'number') cfg.bit = sv.bit; if (typeof sv.speed === 'number') cfg.speed = sv.speed; } catch (e) {}
  function save() { try { localStorage.setItem('songsong', JSON.stringify(cfg)); } catch (e) {} }
  [].forEach.call(document.querySelectorAll('#speed button'), function (b) {
    b.classList.toggle('on', +b.dataset.s === cfg.speed);
    b.onclick = function () { cfg.speed = +b.dataset.s; [].forEach.call(document.querySelectorAll('#speed button'), function (x) { x.classList.toggle('on', x === b); }); save(); if (song && song.chart) showReady(); };
  });
  $('vol').value = cfg.vol * 100; $('bit').value = cfg.bit * 100; $('off').value = cfg.off; $('offv').textContent = cfg.off + ' ms';
  [].forEach.call(document.querySelectorAll('#mode button'), function (b) {
    b.classList.toggle('on', b.dataset.m === cfg.mode);
    b.onclick = function () { cfg.mode = b.dataset.m; [].forEach.call(document.querySelectorAll('#mode button'), function (x) { x.classList.toggle('on', x === b); }); save(); if (song && song.raw) rebuild(); };
  });
  function mixGains() { if (songGain) songGain.gain.value = cfg.vol * (1 - 0.85 * cfg.bit); if (crushGain) crushGain.gain.value = cfg.vol * cfg.bit * 0.9; }
  $('vol').oninput = function () { cfg.vol = this.value / 100; mixGains(); save(); };
  $('bit').oninput = function () { cfg.bit = this.value / 100; mixGains(); save(); };
  $('off').oninput = function () { cfg.off = +this.value; $('offv').textContent = cfg.off + ' ms'; save(); };

  // ---------- audio ----------
  var ctx = null, master = null, echo = null, verbSend = null, noiseBuf = null, songGain = null, songSrc = null, crushGain = null, crushSrc = null;
  function initAudio() {
    if (TEST || ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9;
      var comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
      verbSend = ctx.createConvolver(); var ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.1), ctx.sampleRate); for (var chn = 0; chn < 2; chn++) { var id = ir.getChannelData(chn); for (var q = 0; q < id.length; q++) id[q] = (Math.random() * 2 - 1) * Math.pow(1 - q / id.length, 2.6); } verbSend.buffer = ir; var vg = ctx.createGain(); vg.gain.value = 0.2; verbSend.connect(vg); vg.connect(master);
      echo = ctx.createDelay(1); echo.delayTime.value = 0.2; var fb = ctx.createGain(), wet = ctx.createGain(); fb.gain.value = 0.22; wet.gain.value = 0.14; echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }
  // Baritone sax voice. A reed-like harmonic stack opened by a "blat" of breath at each tap (filter sweeps open
  // then settles), a short pitch scoop, a chiff of air, body resonances and a small room. Every tap is its own breath.
  function reedWave(C) {
    if (C.__reed) return C.__reed;
    var N = 40, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    for (var n = 1; n <= N; n++) im[n] = Math.pow(n, -1.05) * (n === 2 ? 1.25 : n === 3 ? 1.1 : n === 5 ? 1.2 : n === 4 ? 0.8 : 1);
    return (C.__reed = C.createPeriodicWave(re, im));
  }
  function playSax(midi, dur, when, C, bus) {
    C = C || ctx; if (!C) return null;
    bus = bus || { out: master, echo: echo, verb: verbSend, noise: noiseBuf };
    var t = Math.max(when || 0, C.currentTime), f = 440 * Math.pow(2, (midi - 69) / 12), rel = 0.12, end = t + dur;
    var out = C.createGain(), lp = C.createBiquadFilter(), body = C.createBiquadFilter(), bell = C.createBiquadFilter(), tame = C.createBiquadFilter();
    var open = Math.min(5200, f * 9 + 400), settle = Math.min(3000, f * 5.5 + 300);
    lp.type = 'lowpass'; lp.Q.value = 1.1; lp.frequency.setValueAtTime(f * 2.5 + 150, t); lp.frequency.linearRampToValueAtTime(open, t + 0.035); lp.frequency.exponentialRampToValueAtTime(settle, t + 0.28);
    body.type = 'peaking'; body.frequency.value = 760; body.Q.value = 2.2; body.gain.value = 7;
    bell.type = 'peaking'; bell.frequency.value = 1750; bell.Q.value = 2; bell.gain.value = 4;
    tame.type = 'highshelf'; tame.frequency.value = 4200; tame.gain.value = -7;
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(0.38, t + 0.022); out.gain.exponentialRampToValueAtTime(0.27, t + 0.24);
    out.gain.setValueAtTime(0.26, Math.max(t + 0.25, end - 0.02)); out.gain.linearRampToValueAtTime(0.0001, end + rel);
    var lfo = C.createOscillator(), lfoG = C.createGain(); lfo.frequency.value = 5; lfoG.gain.setValueAtTime(0, t);
    if (dur > 0.7) { lfoG.gain.setValueAtTime(0, t + 0.35); lfoG.gain.linearRampToValueAtTime(11, t + 0.9); }
    lfo.connect(lfoG);
    [[0, 0.6], [7, 0.4]].forEach(function (p) {
      var o = C.createOscillator(), og = C.createGain(); o.setPeriodicWave(reedWave(C)); o.detune.value = p[0]; og.gain.value = p[1];
      o.frequency.setValueAtTime(f * 0.972, t); o.frequency.setTargetAtTime(f, t, 0.025);
      lfoG.connect(o.detune); o.connect(og); og.connect(lp); o.start(t); o.stop(end + rel + 0.05);
    });
    lfo.start(t); lfo.stop(end + rel + 0.05);
    lp.connect(body); body.connect(bell); bell.connect(tame); tame.connect(out); out.connect(bus.out);
    if (bus.echo) { var es = C.createGain(); es.gain.value = 0.5; out.connect(es); es.connect(bus.echo); }
    if (bus.verb) { var vs = C.createGain(); vs.gain.value = 0.8; out.connect(vs); vs.connect(bus.verb); }
    // breath: a chiff at the start of every tap, then a little air under the note
    var ns = C.createBufferSource(), nb = C.createBiquadFilter(), ng = C.createGain(); ns.buffer = bus.noise; ns.loop = true; nb.type = 'bandpass'; nb.frequency.value = 2300; nb.Q.value = 0.8;
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.14, t + 0.012); ng.gain.exponentialRampToValueAtTime(0.035, t + 0.14); ng.gain.linearRampToValueAtTime(0.028, t + 0.4); ng.gain.setValueAtTime(0.028, Math.max(t + 0.41, end - 0.02)); ng.gain.linearRampToValueAtTime(0.0001, end + rel);
    ns.connect(nb); nb.connect(ng); ng.connect(bus.out); ns.start(t); ns.stop(end + rel + 0.05);
    return { stop: function () { try { var n = C.currentTime; if (out.gain.cancelAndHoldAtTime) out.gain.cancelAndHoldAtTime(n); else out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0.0001, n, 0.03); ng.gain.cancelScheduledValues(n); ng.gain.setTargetAtTime(0.0001, n, 0.03); } catch (e) {} } };
  }
  // A tap with no note still breathes: a soft puff of air.
  function breathPuff() {
    if (!ctx) return; var t = ctx.currentTime, ns = ctx.createBufferSource(), nb = ctx.createBiquadFilter(), ng = ctx.createGain();
    ns.buffer = noiseBuf; nb.type = 'bandpass'; nb.frequency.value = 1500; nb.Q.value = 0.7;
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.09, t + 0.015); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    ns.connect(nb); nb.connect(ng); ng.connect(master); ns.start(t); ns.stop(t + 0.15);
  }
  // Drums on J K L: kick, snare, hi-hat. They are notes in the chart like the sax notes.
  var DRUMS = ['kick', 'snare', 'hat'];
  function drumSound(name, when) {
    if (!ctx) return; var t = Math.max(when || 0, ctx.currentTime);
    if (name === 'kick') {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
      var cl = ctx.createBufferSource(), cg = ctx.createGain(), cf = ctx.createBiquadFilter(); cl.buffer = noiseBuf; cf.type = 'lowpass'; cf.frequency.value = 1200; cg.gain.setValueAtTime(0.25, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.015); cl.connect(cf); cf.connect(cg); cg.connect(master); cl.start(t); cl.stop(t + 0.03);
    } else if (name === 'snare') {
      var ns = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); ns.buffer = noiseBuf; nf.type = 'bandpass'; nf.frequency.value = 2000; nf.Q.value = 0.6;
      ng.gain.setValueAtTime(0.7, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); ns.connect(nf); nf.connect(ng); ng.connect(master); ns.start(t); ns.stop(t + 0.25);
      var to = ctx.createOscillator(), tg = ctx.createGain(); to.type = 'triangle'; to.frequency.setValueAtTime(240, t); to.frequency.exponentialRampToValueAtTime(150, t + 0.08); tg.gain.setValueAtTime(0.45, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); to.connect(tg); tg.connect(master); to.start(t); to.stop(t + 0.15);
    } else {
      var hs = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain(); hs.buffer = noiseBuf; hf.type = 'highpass'; hf.frequency.value = 7500;
      hg.gain.setValueAtTime(0.35, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); hs.connect(hf); hf.connect(hg); hg.connect(master); hs.start(t); hs.stop(t + 0.1);
    }
  }
  function woodtick(t, strong) {
    if (!ctx) return; var o = ctx.createOscillator(), gg = ctx.createGain();
    o.type = 'sine'; o.frequency.value = strong ? 1500 : 1100; gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(strong ? 0.12 : 0.07, t + 0.003); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.07);
  }
  function clack() { breathPuff(); }
  // 8-bit treatment: sample-and-hold at ~8 kHz and 6-bit steps, so the song stays recognisable.
  function crush(buf) {
    var sr = buf.sampleRate, RATE = 16000, n = Math.floor(buf.length * RATE / sr), out = ctx.createBuffer(1, n, RATE), o = out.getChannelData(0), ch = buf.numberOfChannels, lv = 32, data = [], c, j;
    for (c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    var hold = 0;
    for (j = 0; j < n; j++) {
      if (j % 2 === 0) { var idx = Math.floor(j * sr / RATE), v = 0; for (c = 0; c < ch; c++) v += data[c][idx]; hold = Math.max(-1, Math.min(1, Math.round(v / ch * lv) / lv * 1.15)); }
      o[j] = hold * 0.85;
    }
    return out;
  }
  // Demo backing track: square-wave lead, triangle bass, noise hat.
  function demoBuffer(chart) {
    var sr = 22050, n = Math.ceil(chart.duration * sr), d = new Float32Array(n), spb = 60 / chart.bpm, t = 1.0, i, beat = 0;
    function add(f, t0, dur, vol, kind) {
      var a = Math.floor(t0 * sr), len = Math.floor(dur * sr);
      for (var k = 0; k < len && a + k < n; k++) {
        var ph = (f * k / sr) % 1, env = Math.min(1, k / (0.004 * sr)) * Math.max(0, 1 - k / len) * (kind === 'sq' ? 1 : 0.9), w = kind === 'sq' ? (ph < 0.25 ? 1 : -1) : kind === 'tri' ? 4 * Math.abs(ph - 0.5) - 1 : (Math.random() * 2 - 1);
        d[a + k] += w * env * vol;
      }
    }
    S.DEMO.melody.forEach(function (p) {
      if (p[0] != null) { add(440 * Math.pow(2, (p[0] - 69) / 12), t, p[1] * spb * 0.92, 0.17, 'sq'); }
      for (var b = 0; b < p[1]; b += 1) { if ((beat++) % 2 === 0 && p[0] != null) add(440 * Math.pow(2, ((p[0] <= 62 ? 43 : 48) - 69) / 12), t + b * spb, spb * 0.8, 0.2, 'tri'); add(0, t + b * spb + spb / 2, 0.03, 0.05, 'noise'); }
      t += p[1] * spb;
    });
    var buf = ctx.createBuffer(1, n, sr); buf.copyToChannel(d, 0); return buf;
  }

  // ---------- song loading ----------
  var song = null;            // {name, raw:{samples,sr}|null, buffer, chart}
  var T = 0;                  // manual test clock
  function setStatus(s) { $('status').textContent = s || ''; }
  function show(id) { ['title', 'ready', 'pause', 'end'].forEach(function (i) { $(i).hidden = i !== id; }); $('pads').hidden = id !== null && id !== 'pause'; $('pausebtn').hidden = id !== null; if (id !== null && id !== 'pause') mode = id === 'end' ? 'ended' : id; }
  function decodeFile(file) {
    return file.arrayBuffer().then(function (ab) {
      var c = ctx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
      return new Promise(function (res, rej) { var p = c.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    });
  }
  function mono(buf) {
    var n = buf.length, out = new Float32Array(n), ch = buf.numberOfChannels;
    for (var c = 0; c < ch; c++) { var d = buf.getChannelData(c); for (var i = 0; i < n; i++) out[i] += d[i] / ch; }
    return out;
  }
  function loadBuffer(buf, name) {
    setStatus('Finding the beat and melody…');
    setTimeout(function () {
      try {
        var dm = S.downmix(mono(buf), buf.sampleRate, 11025);
        song = { name: name, buffer: buf, crushed: ctx ? crush(buf) : null, raw: { samples: dm.data, sr: dm.sr } };
        rebuild(); setStatus('');
      } catch (e) { setStatus('Could not analyse that song.'); }
    }, 40);
  }
  function decodeBytes(ab) {
    var c = ctx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
    return new Promise(function (res, rej) { var p = c.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
  }
  function loadFile(file) {
    if (!file) return;
    initAudio(); setStatus('Listening to "' + file.name + '"…');
    file.arrayBuffer().then(decodeBytes).then(function (buf) { loadBuffer(buf, file.name.replace(/\.[^.]+$/, '')); }, function () { setStatus('Could not read that file. Try an mp3 or wav.'); });
  }
  function loadBuiltin() {
    initAudio(); setStatus('Loading "Earrings"…');
    return fetch('earrings.mp3').then(function (r) { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); }).then(decodeBytes)
      .then(function (buf) { loadBuffer(buf, 'Earrings (baritone sax lesson)'); }, function () { setStatus('Could not load the song. Use the upload box instead.'); });
  }
  $('earr').onclick = loadBuiltin;
  function rebuild() {
    song.chart = S.buildChart(song.raw.samples, song.raw.sr, { mode: cfg.mode });
    if (song.chart.notes.length < 4) { setStatus('Not enough clear beats in that song. Try another.'); return; }
    showReady();
  }
  function showReady() {
    $('songname').textContent = song.name;
    $('songinfo').textContent = song.chart.notes.length + ' notes · about ' + Math.round(song.chart.bpm * cfg.speed) + ' BPM (' + cfg.speed + 'x speed) · ' + (cfg.mode === 'easy' ? 'Easy' : 'Normal') + ' · ' + Math.round(song.chart.duration / cfg.speed / 60 * 10) / 10 + ' min';
    show('ready');
  }
  $('file').onchange = function () { loadFile(this.files[0]); };
    ['dragover', 'dragenter'].forEach(function (ev) { $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.remove('over'); }); });
  $('drop').addEventListener('drop', function (e) { loadFile(e.dataTransfer.files[0]); });
  $('demo').onclick = function () { initAudio(); var ch = S.chartFromMelody(S.DEMO.melody, S.DEMO.bpm); song = { name: 'Ode to Joy (8-bit demo)', raw: null, isDemo: true, buffer: ctx ? demoBuffer(ch) : null, chart: ch }; showReady(); };
  $('back').onclick = function () { show('title'); };
  $('other').onclick = function () { show('title'); };

  // ---------- play ----------
  var mode = 'title', notes = [], sc = S.newScore(), t0 = 0, popups = [], puffs = [], padFlash = [0, 0, 0, 0, 0, 0], endAt = 0;
  var cur = { bpm: 100, duration: 10, beat0: 0 }, down = [false, false, false, false, false, false], playingUntil = 0, curMidi = 60, bearJump = 0, bearSad = 0, hstats = { done: 0, broke: 0 };
  function now() { return TEST ? T : ctx ? ctx.currentTime : performance.now() / 1000; }
  function gtime() { return now() - t0 - LEAD - cfg.off / 1000; }
  function stopSong() { try { if (songSrc) songSrc.stop(); } catch (e) {} try { if (crushSrc) crushSrc.stop(); } catch (e) {} songSrc = null; crushSrc = null; }
  function play() {
    initAudio(); if (ctx && ctx.state !== 'running') ctx.resume();
    stopSong();
    var sp = cfg.speed; cur = { bpm: song.chart.bpm * sp, duration: song.chart.duration / sp, beat0: (song.chart.beat0 || 0) / sp };
    notes = song.chart.notes.map(function (n) { return { t: n.t / sp, lane: n.lane, midi: n.midi, dur: Math.max(0.2, n.dur / sp), drum: n.drum || null, hold: !!n.hold, len: (n.len || 0) / sp, state: null, voice: null, tickAt: 0 }; });
    sc = S.newScore(); popups = []; puffs = []; padFlash = [0, 0, 0, 0, 0, 0]; down = [false, false, false, false, false, false]; playingUntil = 0; bearJump = 0; bearSad = 0; hstats = { done: 0, broke: 0 };
    t0 = now() + 0.05; endAt = cur.duration + 1;
    if (ctx && song.buffer) {
      var when = t0 + LEAD;
      songSrc = ctx.createBufferSource(); songSrc.buffer = song.buffer; songSrc.playbackRate.value = sp; songGain = ctx.createGain(); songSrc.connect(songGain); songGain.connect(master);
      if (song.crushed) { crushSrc = ctx.createBufferSource(); crushSrc.buffer = song.crushed; crushSrc.playbackRate.value = sp; crushGain = ctx.createGain(); crushSrc.connect(crushGain); crushGain.connect(master); crushSrc.start(when); }
      else { crushGain = null; }
      if (song.isDemo) { songGain.gain.value = Math.min(1, cfg.vol * 1.6 + 0.2); } else mixGains();
      songSrc.start(when);
    }
    mode = 'playing'; show(null);
  }
  $('start').onclick = play; $('again').onclick = play;
  function pause() {
    if (mode === 'playing') { mode = 'paused'; $('pause').hidden = false; if (ctx) ctx.suspend(); }
    else if (mode === 'paused') { mode = 'playing'; $('pause').hidden = true; if (ctx) ctx.resume(); }
  }
  $('pausebtn').onclick = pause; $('resume').onclick = pause;
  document.addEventListener('visibilitychange', function () { if (document.hidden && mode === 'playing') pause(); });

  function say(txt, lane, col) { popups.push({ txt: txt, lane: lane, life: 0.7, col: col }); }
  function press(lane, ts) {
    if (mode !== 'playing') return;
    down[lane] = true;
    var t = (ts == null ? now() : ts) - t0 - LEAD - cfg.off / 1000;
    padFlash[lane] = 1;
    var n = S.tryHit(notes, lane, t, cfg.mode);
    if (!n) { if (lane >= 3) drumSound(DRUMS[lane - 3], 0); else breathPuff(); return; }
    var j = S.judge(n.t - t, cfg.mode), before = S.multiplier(sc);
    S.applyJudge(sc, j);
    say(j === 'perfect' ? 'PERFECT' : 'GOOD', lane, j === 'perfect' ? '#7be07b' : '#ffe36a');
    if (S.multiplier(sc) > before) say('x' + S.multiplier(sc) + '!', 1, '#ffffff');
    var start = t0 + LEAD + cfg.off / 1000 + n.t, len = n.hold ? n.len : Math.min(n.dur, 0.55);
    if (n.drum) { drumSound(n.drum, start); n.state = 'hit'; bearJump = 1; return; }
    n.voice = playSax(n.midi, len, start);
    n.state = n.hold ? 'holding' : 'hit'; n.tickAt = n.t + 0.25;
    playingUntil = Math.max(now(), start) + len; curMidi = n.midi; bearJump = 1;
    for (var i = 0; i < 4; i++) puffs.push({ x: 232 + Math.random() * 20, y: 360, vx: 10 + Math.random() * 30, vy: -30 - Math.random() * 30, life: 1, ch: Math.random() < .5 ? '♪' : '♫' });
  }
  function release(lane, ts) {
    down[lane] = false;
    if (mode !== 'playing') return;
    var t = (ts == null ? now() : ts) - t0 - LEAD - cfg.off / 1000;
    notes.forEach(function (n) {
      if (n.state !== 'holding' || n.lane !== lane) return;
      if (t < n.t + n.len - 0.2) { n.state = 'broke'; hstats.broke++; if (n.voice) n.voice.stop(); playingUntil = 0; sc.combo = 0; say('LET GO TOO SOON', lane, '#ff9b6b'); bearSad = 1; }
      else { n.state = 'done'; hstats.done++; S.holdBonus(sc, 2); say('HELD!', lane, '#7be07b'); }
    });
  }
  var KEYMAP = { a: 0, s: 1, d: 2, arrowleft: 0, arrowdown: 1, arrowright: 2, j: 3, k: 4, l: 5 };
  addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase(); if (e.repeat) return;
    if (k === 'p' || k === 'escape') { pause(); return; }
    if (k in KEYMAP) { e.preventDefault(); press(KEYMAP[k]); }
  });
  addEventListener('keyup', function (e) { var k = e.key.toLowerCase(); if (k in KEYMAP) release(KEYMAP[k]); });
  [].forEach.call(document.querySelectorAll('.pad'), function (b) {
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); press(+b.dataset.l); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { if (down[+b.dataset.l]) release(+b.dataset.l); }); });
  });

  function finish() {
    mode = 'ended'; stopSong(); show('end'); $('pads').hidden = true;
    var st = S.stars(sc); $('endstars').textContent = '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st);
    $('endt').textContent = st === 3 ? 'Superb sax!' : st === 2 ? 'Nice playing!' : st === 1 ? 'Good start!' : 'Keep practising!';
    $('endp').textContent = 'Score ' + sc.score + ' · accuracy ' + Math.round(S.accuracy(sc) * 100) + '% · best streak ' + sc.best + ' · long notes held ' + hstats.done + ' · perfect ' + sc.perfect + ', good ' + sc.good + ', missed ' + sc.miss;
  }

  // ---------- draw ----------
  var HX = 255, LW = 80, NL = 6, HITY = 398, TOPY = 30, HUDX = 752;
  var COL = ['#3fb6c4', '#e8b84a', '#ee6a56', '#9b7bff', '#ff7ab8', '#7be0a8'], KEYS = ['A', 'S', 'D', 'J', 'K', 'L'], DNAME = ['KICK', 'SNARE', 'HAT'], MCOL = ['#f6efdc', '#3fb6c4', '#e8b84a', '#ee6a56'];
  function approach() { return cfg.mode === 'easy' ? 2.0 : 1.5; }
  function ell(c, x, y, rx, ry, fill, rot) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, 6.3); c.fill(); }
  // The dancing bear: bobs and sways on the beat, plays the sax, puffs its cheeks, jumps on a hit, droops on a mistake.
  function drawBear(c, gt) {
    c.save(); c.translate(-34, 0);
    var per = song ? 60 / cur.bpm : 0.6, b0 = song ? (cur.beat0) : 0, u = (gt - b0) / per;
    var ph = ((u % 1) + 1) % 1, beatN = Math.floor(u), side = beatN % 2 === 0 ? 1 : -1;
    var playing = now() < playingUntil, live = gt > -0.5;
    var bob = live ? Math.sin(Math.PI * ph) * 12 : Math.sin(now() * 2) * 3, sway = live ? Math.sin(u * Math.PI) * 0.09 : 0;
    var jump = bearJump * 14, lean = playing ? -0.1 : 0;
    c.save(); c.translate(150, 470); c.rotate(sway + lean); c.translate(-150, -470 - bob - jump);
    var fur = '#8a5a34', fur2 = '#6f4526', belly = '#d1a273';
    // legs (alternate stepping)
    ell(c, 122, 462 - (side > 0 ? Math.sin(Math.PI * ph) * 10 : 0), 22, 14, fur2); ell(c, 178, 462 - (side < 0 ? Math.sin(Math.PI * ph) * 10 : 0), 22, 14, fur2);
    // body
    ell(c, 150, 385, 62, 82, fur); ell(c, 150, 395, 40, 60, belly);
    // sax strap + sax
    c.strokeStyle = '#5a3a1c'; c.lineWidth = 7; c.beginPath(); c.moveTo(120, 318); c.lineTo(178, 392); c.stroke();
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#a97a1f'; c.lineWidth = 24; c.beginPath(); c.moveTo(188, 290); c.lineTo(205, 300); c.lineTo(205, 410); c.quadraticCurveTo(205, 452, 240, 440); c.lineTo(250, 392); c.stroke();
    c.strokeStyle = '#e8b84a'; c.lineWidth = 17; c.stroke();
    c.strokeStyle = 'rgba(255,245,200,.6)'; c.lineWidth = 4; c.beginPath(); c.moveTo(200, 316); c.lineTo(200, 408); c.stroke();
    c.fillStyle = '#7a5410'; for (var i = 0; i < 4; i++) { c.beginPath(); c.arc(205, 330 + i * 24, 4.5, 0, 6.3); c.fill(); }
    ell(c, 250, 386, 23, 11, playing ? '#fff3b0' : '#e8b84a'); c.strokeStyle = '#8a6516'; c.lineWidth = 3; c.beginPath(); c.ellipse(250, 386, 23, 11, 0, 0, 6.3); c.stroke();
    if (playing) { c.fillStyle = 'rgba(255,230,120,.25)'; c.beginPath(); c.arc(250, 386, 44, 0, 6.3); c.fill(); }
    // arms on the sax
    ell(c, 118, 352, 14, 36, fur2, 0.5); ell(c, 190, 350, 14, 34, fur2, -0.4); ell(c, 202, 336, 11, 10, fur); ell(c, 203, 380, 11, 10, fur);
    // head
    var hy = 285 + (playing ? -4 : 0) + (bearSad > 0 ? 8 * bearSad : 0), tilt = playing ? -0.12 : sway * 0.6;
    c.save(); c.translate(150, hy + 40); c.rotate(tilt); c.translate(-150, -hy - 40);
    ell(c, 106, hy - 38, 17, 17, fur2); ell(c, 194, hy - 38, 17, 17, fur2); ell(c, 106, hy - 38, 9, 9, '#c98c6a'); ell(c, 194, hy - 38, 9, 9, '#c98c6a');
    ell(c, 150, hy, 52, 48, fur);
    ell(c, 150, hy + 14, 24, 18, belly + ''); ell(c, 150, hy + 7, 8, 6, '#2a1a10');
    var puff = playing ? 8 : 0; if (puff) { ell(c, 118, hy + 16, 12 + 2, 12, 'rgba(255,170,150,.55)'); ell(c, 182, hy + 16, 14, 12, 'rgba(255,170,150,.55)'); }
    if (playing) { c.strokeStyle = '#2a1a10'; c.lineWidth = 4; c.beginPath(); c.arc(132, hy - 6, 8, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.beginPath(); c.arc(168, hy - 6, 8, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else if (bearSad > 0.2) { ell(c, 132, hy - 6, 5, 6, '#2a1a10'); ell(c, 168, hy - 6, 5, 6, '#2a1a10'); c.strokeStyle = '#2a1a10'; c.lineWidth = 3; c.beginPath(); c.moveTo(122, hy - 20); c.lineTo(140, hy - 15); c.moveTo(178, hy - 20); c.lineTo(160, hy - 15); c.stroke(); }
    else { ell(c, 132, hy - 6, 5.5, 7, '#2a1a10'); ell(c, 168, hy - 6, 5.5, 7, '#2a1a10'); ell(c, 134, hy - 9, 2, 2, '#fff'); ell(c, 170, hy - 9, 2, 2, '#fff'); }
    // mouthpiece line from the sax neck to the mouth
    c.strokeStyle = '#7a5410'; c.lineWidth = 7; c.beginPath(); c.moveTo(190, 290); c.lineTo(160, hy + 16); c.stroke();
    c.restore();
    // bow tie
    c.fillStyle = '#d6453a'; c.beginPath(); c.moveTo(150, 330); c.lineTo(128, 320); c.lineTo(128, 340); c.closePath(); c.fill(); c.beginPath(); c.moveTo(150, 330); c.lineTo(172, 320); c.lineTo(172, 340); c.closePath(); c.fill(); ell(c, 150, 330, 5, 5, '#a8302a');
    c.restore();
    if (playing) { c.fillStyle = '#fff'; c.font = '700 22px sans-serif'; c.textAlign = 'center'; c.fillText(S.noteName(curMidi), 250, 330 - bob - jump); }
    // shadow
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(150, 478, 70 - bob, 8, 0, 0, 6.3); c.fill();
    c.restore();
  }
  // Karaoke-style line at the bottom: the next keys to press, in order. The first one is the one to hit now.
  function drawLyrics(c, gt) {
    var up = [], i, ev = [];
    for (i = 0; i < notes.length && up.length < 40; i++) {
      var n = notes[i];
      if (n.state === 'hit' || n.state === 'done' || n.state === 'broke' || n.state === 'miss') continue;
      if (n.t - gt < -0.3 && n.state !== 'holding') continue;
      up.push(n);
    }
    up.forEach(function (n) {
      var last = ev[ev.length - 1];
      if (last && Math.abs(n.t - last.t) < 0.12) last.ns.push(n); else ev.push({ t: n.t, ns: [n] });
    });
    c.fillStyle = 'rgba(10,6,18,.88)'; c.fillRect(0, 502, 960, 38);
    c.fillStyle = '#a99bc0'; c.font = '700 12px sans-serif'; c.textAlign = 'left'; c.fillText('PRESS', 18, 525);
    var x = 100;
    for (var k = 0; k < Math.min(9, ev.length); k++) {
      var e = ev[k], first = k === 0, size = first ? 26 : 20, tx = first ? x : x + 14;
      var label = e.ns.map(function (n) { return KEYS[n.lane] + (n.hold ? '…' : ''); }).join(' + ');
      c.globalAlpha = first ? 1 : Math.max(0.25, 0.85 - k * 0.09);
      c.font = '800 ' + size + 'px sans-serif'; var w = c.measureText(label).width;
      if (first) { var soon = Math.max(0, Math.min(1, 1 - (e.t - gt) / 1.0)); c.fillStyle = COL[e.ns[0].lane]; c.beginPath(); if (c.roundRect) c.roundRect(x - 10, 505, w + 20, 32, 9); else c.rect(x - 10, 505, w + 20, 32); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2 + 3 * soon; c.stroke(); c.fillStyle = '#1a1224'; }
      else c.fillStyle = COL[e.ns[0].lane];
      c.textAlign = 'left'; c.fillText(label, first ? x : tx, 528);
      x += (first ? w + 38 : w + 30);
      c.globalAlpha = 1;
      if (x > 930) break;
    }
  }
  function draw(gt, dt) {
    var c = g2; c.clearRect(0, 0, 960, 540);
    var bg = c.createLinearGradient(0, 0, 0, 540); bg.addColorStop(0, '#2a1d44'); bg.addColorStop(1, '#0e0a17'); c.fillStyle = bg; c.fillRect(0, 0, 960, 540);
    c.fillStyle = '#120c1d'; c.fillRect(HX, TOPY, LW * NL, 540 - TOPY);
    for (var l = 0; l < NL; l++) {
      var g = c.createLinearGradient(0, TOPY, 0, HITY); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, COL[l] + '33'); c.fillStyle = g; c.fillRect(HX + l * LW + 3, TOPY, LW - 6, HITY - TOPY + 50);
      if (padFlash[l] > 0 || down[l]) { var a = Math.max(padFlash[l], down[l] ? 0.5 : 0); c.fillStyle = COL[l] + Math.round(a * 90).toString(16).padStart(2, '0'); c.fillRect(HX + l * LW + 3, HITY - 70, LW - 6, 120); padFlash[l] = Math.max(0, padFlash[l] - dt * 5); }
    }
    c.strokeStyle = '#4a3a68'; c.lineWidth = 2; for (var q = 0; q <= NL; q++) { c.strokeStyle = q === 3 ? '#8a78b0' : '#4a3a68'; c.lineWidth = q === 3 ? 4 : 2; c.beginPath(); c.moveTo(HX + q * LW, TOPY); c.lineTo(HX + q * LW, 540); c.stroke(); }
    // beat flashes on the lane edges
    if (song && gt > 0) { var per = 60 / cur.bpm, pp = (((gt - (cur.beat0)) / per) % 1 + 1) % 1; if (pp < 0.15) { c.fillStyle = 'rgba(255,255,255,' + (0.18 * (1 - pp / 0.15)) + ')'; c.fillRect(HX, HITY - 2, LW * NL, 4); } }
    for (var h = 0; h < NL; h++) { c.strokeStyle = COL[h]; c.lineWidth = 4; c.beginPath(); if (h < 3) c.arc(HX + h * LW + LW / 2, HITY, 30, 0, 6.3); else (c.roundRect ? (c.roundRect(HX + h * LW + 12, HITY - 22, LW - 24, 44, 10)) : c.rect(HX + h * LW + 12, HITY - 22, LW - 24, 44)); c.stroke(); c.fillStyle = COL[h]; c.font = '700 20px sans-serif'; c.textAlign = 'center'; c.fillText(KEYS[h], HX + h * LW + LW / 2, HITY + 7); }
    // notes
    var ap = approach(), span = HITY - TOPY;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i], dtn = n.t - gt;
      if (dtn > ap) break;
      var holding = n.state === 'holding', endIn = n.t + n.len - gt;
      if (n.hold ? (n.state === 'done' || n.state === 'broke' || endIn < -0.3) : (dtn < -0.6 || n.state === 'hit')) continue;
      var x = HX + n.lane * LW + LW / 2, y = holding ? HITY : HITY - dtn / ap * span, a2 = n.state === 'miss' ? 0.3 : 1;
      c.globalAlpha = a2;
      if (n.hold) {
        var top = HITY - (endIn) / ap * span; if (!holding) top = y - n.len / ap * span; top = Math.max(TOPY, top);
        c.fillStyle = COL[n.lane] + (holding ? 'cc' : '77'); c.beginPath(); c.roundRect ? c.roundRect(x - 14, top, 28, Math.max(0, y - top), 12) : c.rect(x - 14, top, 28, Math.max(0, y - top)); c.fill();
        c.fillStyle = '#fff6'; c.fillRect(x - 2, top + 4, 4, Math.max(0, y - top - 8));
      }
      if (n.drum) { c.fillStyle = COL[n.lane]; c.beginPath(); if (c.roundRect) c.roundRect(x - 28, y - 19, 56, 38, 9); else c.rect(x - 28, y - 19, 56, 38); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#1a1224'; c.font = '800 13px sans-serif'; c.textAlign = 'center'; c.fillText(DNAME[n.lane - 3], x, y + 5); }
      else { c.fillStyle = COL[n.lane]; c.beginPath(); c.arc(x, y, holding ? 31 : 26, 0, 6.3); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = n.hold ? 5 : 3; c.stroke();
      c.fillStyle = '#1a1224'; c.font = '700 14px sans-serif'; c.textAlign = 'center'; c.fillText(n.hold && !holding ? 'HOLD' : S.noteName(n.midi), x, y + 5); }
      c.globalAlpha = 1;
    }
    drawLyrics(c, gt);
    drawBear(c, gt);
    for (var p = puffs.length - 1; p >= 0; p--) { var u2 = puffs[p]; u2.life -= dt * 1.2; u2.x += u2.vx * dt; u2.y += u2.vy * dt; if (u2.life <= 0) { puffs.splice(p, 1); continue; } c.globalAlpha = u2.life; c.fillStyle = '#ffe9a0'; c.font = '24px sans-serif'; c.textAlign = 'left'; c.fillText(u2.ch, u2.x, u2.y); c.globalAlpha = 1; }
    for (var k = popups.length - 1; k >= 0; k--) { var pu = popups[k]; pu.life -= dt; if (pu.life <= 0) { popups.splice(k, 1); continue; } c.globalAlpha = Math.min(1, pu.life * 2); c.fillStyle = pu.col; c.font = '800 22px sans-serif'; c.textAlign = 'center'; c.fillText(pu.txt, HX + pu.lane * LW + LW / 2, HITY - 60 - (0.7 - pu.life) * 40); c.globalAlpha = 1; }
    // HUD: score + big multiplier with a meter to the next level
    var m = S.multiplier(sc);
    c.textAlign = 'left'; c.fillStyle = '#f6efdc'; c.font = '800 34px sans-serif'; c.fillText(String(sc.score), HUDX, 80);
    c.font = '600 14px sans-serif'; c.fillStyle = '#a99bc0'; c.fillText('SCORE', HUDX, 100);
    c.fillStyle = MCOL[m - 1]; c.font = '900 64px sans-serif'; c.fillText('x' + m, HUDX, 190);
    c.font = '700 13px sans-serif'; c.fillStyle = '#a99bc0'; c.fillText('MULTIPLIER' + (m === 4 ? ' · MAX' : ''), HUDX, 210);
    c.fillStyle = '#2a2040'; c.fillRect(HUDX, 220, 170, 10); c.fillStyle = MCOL[Math.min(3, m)]; c.fillRect(HUDX, 220, 170 * (m === 4 ? 1 : (sc.combo % 8) / 8), 10);
    c.fillStyle = '#f6efdc'; c.font = '700 18px sans-serif'; c.fillText(sc.combo + ' in a row', HUDX, 262);
    c.fillStyle = '#a99bc0'; c.font = '600 14px sans-serif'; c.fillText('Accuracy ' + Math.round(S.accuracy(sc) * 100) + '%', HUDX, 286);
    if (song && gt < 0) { c.textAlign = 'center'; c.fillStyle = '#ffe9a0'; c.font = '800 34px sans-serif'; c.fillText(gt < -1.2 ? 'Get ready…' : 'Go!', HX + LW * 3, 250); }
    var pr = song ? Math.max(0, Math.min(1, gt / cur.duration)) : 0; c.fillStyle = '#2a2040'; c.fillRect(HX, 8, LW * NL, 8); c.fillStyle = '#e8b84a'; c.fillRect(HX, 8, LW * NL * pr, 8);
    c.textAlign = 'left'; c.fillStyle = '#a99bc0'; c.font = '600 13px sans-serif'; c.fillText(song ? song.name : '', 24, 30);
  }

  var last = 0;
  function tick(dt) {
    var gt = gtime();
    if (bearJump > 0) bearJump = Math.max(0, bearJump - dt * 4); if (bearSad > 0) bearSad = Math.max(0, bearSad - dt * 0.8);
    if (mode === 'playing') {
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i]; if (n.t - gt > 0.3 && n.state !== 'holding') { if (!n.state) break; else continue; }
        if (!n.state && gt - n.t > S.WIN[cfg.mode].good) { n.state = 'miss'; S.applyJudge(sc, null); say('MISS', n.lane, '#ff6b6b'); bearSad = 1; }
        else if (n.state === 'holding') {
          while (gt >= n.tickAt && n.tickAt < n.t + n.len) { S.holdBonus(sc, 1); n.tickAt += 0.25; }
          if (gt >= n.t + n.len) { n.state = 'done'; hstats.done++; S.holdBonus(sc, 2); say('HELD!', n.lane, '#7be07b'); }
        }
      }
      if (gt > endAt) finish();
    }
    if (mode === 'playing' || mode === 'ended') draw(gt, dt);
    else if (mode === 'title' || mode === 'ready') { g2.clearRect(0, 0, 960, 540); }
  }
  function loop(ts) { var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; if (mode !== 'paused') tick(dt); requestAnimationFrame(loop); }
  if (!TEST) requestAnimationFrame(loop);
  show('title'); mode = 'title';

  if (TEST) window.__ss = {
    ready: function () { return !!(song && song.chart); },
    demo: function () { $('demo').click(); },
    setMode: function (m) { cfg.mode = m; },
    setSpeed: function (v) { cfg.speed = v; },
    renderSax: function (midi, dur) { var sr = 44100, oc = new OfflineAudioContext(1, Math.floor(sr * (dur + 0.6)), sr), nb = oc.createBuffer(1, sr, sr), d = nb.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; var g = oc.createGain(); g.gain.value = 0.9; g.connect(oc.destination); playSax(midi, dur, 0.05, oc, { out: g, noise: nb }); return oc.startRendering().then(function (b) { var x = b.getChannelData(0), pk = 0, e = 0, n = 0, i2; for (i2 = 0; i2 < x.length; i2++) { var a = Math.abs(x[i2]); if (a > pk) pk = a; e += x[i2] * x[i2]; } var zc = 0; for (i2 = Math.floor(sr * 0.3); i2 < Math.floor(sr * 0.5); i2++) if ((x[i2] < 0) !== (x[i2 - 1] < 0)) zc++; return { peak: pk, rms: Math.sqrt(e / x.length), nan: !isFinite(e), freqEst: zc / 2 / 0.2, attackPeak: Math.max.apply(null, Array.prototype.slice.call(x, Math.floor(sr * 0.05), Math.floor(sr * 0.11)).map(Math.abs)) }; }); },
    builtin: function () { return loadBuiltin(); },
    start: function () { play(); },
    advance: function (dt) { var n = Math.max(1, Math.round(dt * 60)); for (var i = 0; i < n; i++) { T += dt / n; tick(dt / n); } },
    press: press, release: release, now: now,
    info: function () { return { mode: mode, score: sc.score, combo: sc.combo, best: sc.best, perfect: sc.perfect, good: sc.good, miss: sc.miss, total: sc.total, notes: notes.length, holds: notes.filter(function (n) { return n.hold; }).length, drums: notes.filter(function (n) { return !!n.drum; }).length, held: hstats.done, broke: hstats.broke, mult: S.multiplier(sc), gt: gtime(), chart: song && song.chart ? { n: song.chart.notes.length, bpm: cur.bpm } : null, stars: S.stars(sc) }; },
    bot: function (kind, max) {
      var idx = 0, rel = [], early = kind === 'sloppy' ? 0.12 : 0;
      for (var n = 0; n < max * 60 && mode !== 'ended'; n++) {
        this.advance(1 / 60);
        if (kind === 'idle') continue;
        var gt = gtime();
        while (idx < notes.length && gt >= notes[idx].t - early) {
          var nt = notes[idx], ts = t0 + LEAD + cfg.off / 1000 + nt.t - early;
          press(kind === 'wrong' ? (nt.lane < 3 ? (nt.lane + 1) % 3 : 3 + (nt.lane - 2) % 3) : nt.lane, ts);
          if (nt.hold && (kind === 'perfect' || kind === 'dropper')) rel.push({ lane: nt.lane, at: nt.t + (kind === 'dropper' ? 0.3 : nt.len + 0.02) });
          else if (!nt.hold) rel.push({ lane: nt.lane, at: nt.t + 0.08 });
          idx++;
        }
        for (var r = rel.length - 1; r >= 0; r--) if (gt >= rel[r].at) { release(rel[r].lane, t0 + LEAD + cfg.off / 1000 + rel[r].at); rel.splice(r, 1); }
      }
      return this.info();
    }
  };
})();
