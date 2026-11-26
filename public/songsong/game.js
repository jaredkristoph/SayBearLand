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
  var cfg = { mode: 'easy', vol: 0.3, off: 0 };
  try { var sv = JSON.parse(localStorage.getItem('songsong') || '{}'); if (sv.mode) cfg.mode = sv.mode; if (typeof sv.vol === 'number') cfg.vol = sv.vol; if (typeof sv.off === 'number') cfg.off = sv.off; } catch (e) {}
  function save() { try { localStorage.setItem('songsong', JSON.stringify(cfg)); } catch (e) {} }
  $('vol').value = cfg.vol * 100; $('off').value = cfg.off; $('offv').textContent = cfg.off + ' ms';
  [].forEach.call(document.querySelectorAll('#mode button'), function (b) {
    b.classList.toggle('on', b.dataset.m === cfg.mode);
    b.onclick = function () { cfg.mode = b.dataset.m; [].forEach.call(document.querySelectorAll('#mode button'), function (x) { x.classList.toggle('on', x === b); }); save(); if (song && song.raw) rebuild(); };
  });
  $('vol').oninput = function () { cfg.vol = this.value / 100; if (songGain) songGain.gain.value = cfg.vol; save(); };
  $('off').oninput = function () { cfg.off = +this.value; $('offv').textContent = cfg.off + ' ms'; save(); };

  // ---------- audio ----------
  var ctx = null, master = null, echo = null, noiseBuf = null, songGain = null, songSrc = null, nextTick = 0;
  function initAudio() {
    if (TEST || ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9;
      var comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
      echo = ctx.createDelay(1); echo.delayTime.value = 0.21; var fb = ctx.createGain(), wet = ctx.createGain(); fb.gain.value = 0.28; wet.gain.value = 0.22; echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }
  // Baritone sax voice: soft, warm and legato (saw + triangle + sub, gentle filter, delayed vibrato, a little echo).
  function playSax(midi, dur, when) {
    if (!ctx) return;
    var t = Math.max(when || 0, ctx.currentTime), f = 440 * Math.pow(2, (midi - 69) / 12);
    var out = ctx.createGain(), lp = ctx.createBiquadFilter(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
    var top = Math.min(1700, f * 4.5 + 300);
    lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.setValueAtTime(f * 2.2 + 200, t); lp.frequency.linearRampToValueAtTime(top, t + 0.16); lp.frequency.linearRampToValueAtTime(top * 0.8, t + dur);
    f1.type = 'peaking'; f1.frequency.value = 500; f1.Q.value = 0.9; f1.gain.value = 4;
    f2.type = 'peaking'; f2.frequency.value = 1100; f2.Q.value = 0.9; f2.gain.value = 3;
    var rel = 0.2;
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(0.5, t + 0.06);
    out.gain.setValueAtTime(0.46, t + Math.max(0.08, dur - 0.05)); out.gain.linearRampToValueAtTime(0.0001, t + dur + rel);
    var lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 4.8; lfoG.gain.setValueAtTime(0, t); lfoG.gain.setValueAtTime(0, t + 0.3); lfoG.gain.linearRampToValueAtTime(9, t + 0.8); lfo.connect(lfoG);
    [['sawtooth', 1, 0, 0.28], ['sawtooth', 1, 4, 0.18], ['triangle', 1, 0, 0.5], ['sine', 0.5, 0, 0.34]].forEach(function (p) {
      var o = ctx.createOscillator(), og = ctx.createGain(); o.type = p[0]; o.frequency.value = f * p[1]; o.detune.value = p[2]; og.gain.value = p[3];
      lfoG.connect(o.detune); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + rel + 0.05);
    });
    lfo.start(t); lfo.stop(t + dur + rel + 0.05);
    lp.connect(f1); f1.connect(f2); f2.connect(out); out.connect(master); if (echo) out.connect(echo);
    var ns = ctx.createBufferSource(), nb = ctx.createBiquadFilter(), ng = ctx.createGain(); ns.buffer = noiseBuf; ns.loop = true; nb.type = 'bandpass'; nb.frequency.value = 1800; nb.Q.value = 0.7;
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.035, t + 0.04); ng.gain.linearRampToValueAtTime(0.008, t + 0.3); ng.gain.linearRampToValueAtTime(0.0001, t + dur + rel);
    ns.connect(nb); nb.connect(ng); ng.connect(master); ns.start(t); ns.stop(t + dur + rel + 0.05);
  }
  function woodtick(t, strong) {
    if (!ctx) return; var o = ctx.createOscillator(), gg = ctx.createGain();
    o.type = 'sine'; o.frequency.value = strong ? 1500 : 1100; gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(strong ? 0.12 : 0.07, t + 0.003); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.07);
  }
  function clack(ok) {
    if (!ctx) return; var t = ctx.currentTime, o = ctx.createOscillator(), gg = ctx.createGain();
    o.type = 'square'; o.frequency.value = ok ? 900 : 120; gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(ok ? 0.05 : 0.12, t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.09);
  }

  // ---------- song loading ----------
  var song = null;            // {name, raw:{samples,sr}|null, buffer, chart}
  var T = 0;                  // manual test clock
  function setStatus(s) { $('status').textContent = s || ''; }
  function show(id) { ['title', 'ready', 'pause', 'end'].forEach(function (i) { $(i).hidden = i !== id; }); $('pads').hidden = id !== null && id !== 'pause'; $('pausebtn').hidden = id !== null; }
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
  function loadFile(file) {
    if (!file) return;
    initAudio(); setStatus('Listening to "' + file.name + '"…');
    decodeFile(file).then(function (buf) {
      setStatus('Finding the beat and melody…');
      setTimeout(function () {
        try {
          var samples = mono(buf);
          song = { name: file.name.replace(/\.[^.]+$/, ''), buffer: buf, raw: { samples: samples, sr: buf.sampleRate } };
          rebuild(); setStatus('');
        } catch (e) { setStatus('Could not analyse that file.'); }
      }, 40);
    }, function () { setStatus('Could not read that file. Try an mp3 or wav.'); });
  }
  function rebuild() {
    song.chart = S.buildChart(song.raw.samples, song.raw.sr, { mode: cfg.mode });
    if (song.chart.notes.length < 4) { setStatus('Not enough clear beats in that song. Try another.'); return; }
    showReady();
  }
  function showReady() {
    $('songname').textContent = song.name;
    $('songinfo').textContent = song.chart.notes.length + ' notes · about ' + song.chart.bpm + ' BPM · ' + (cfg.mode === 'easy' ? 'Easy' : 'Normal') + ' · ' + Math.round(song.chart.duration / 60 * 10) / 10 + ' min';
    show('ready');
  }
  $('file').onchange = function () { loadFile(this.files[0]); };
  $('drop').onclick = function () { $('file').click(); };
  ['dragover', 'dragenter'].forEach(function (ev) { $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.remove('over'); }); });
  $('drop').addEventListener('drop', function (e) { loadFile(e.dataTransfer.files[0]); });
  $('demo').onclick = function () { initAudio(); song = { name: 'Ode to Joy (demo)', raw: null, buffer: null, chart: S.chartFromMelody(S.DEMO.melody, S.DEMO.bpm) }; showReady(); };
  $('back').onclick = function () { show('title'); };
  $('other').onclick = function () { show('title'); };

  // ---------- play ----------
  var mode = 'title', notes = [], sc = S.newScore(), t0 = 0, popups = [], puffs = [], padFlash = [0, 0, 0], current = null, endAt = 0, pausedAt = 0;
  function now() { return TEST ? T : ctx ? ctx.currentTime : performance.now() / 1000; }
  function gtime() { return now() - t0 - LEAD - cfg.off / 1000; }
  function play() {
    initAudio(); if (ctx && ctx.state !== 'running') ctx.resume();
    notes = song.chart.notes.map(function (n) { return { t: n.t, lane: n.lane, midi: n.midi, dur: n.dur, state: null }; });
    sc = S.newScore(); popups = []; puffs = []; current = null; padFlash = [0, 0, 0];
    nextTick = 0; t0 = now() + 0.05; endAt = song.chart.duration + 1;
    if (ctx && song.buffer) {
      songSrc = ctx.createBufferSource(); songSrc.buffer = song.buffer; songGain = ctx.createGain(); songGain.gain.value = cfg.vol;
      songSrc.connect(songGain); songGain.connect(master); songSrc.start(t0 + LEAD - cfg.off / 1000 * 0);
    }
    mode = 'playing'; show(null);
  }
  $('start').onclick = play; $('again').onclick = play;
  function stopSong() { try { if (songSrc) songSrc.stop(); } catch (e) {} songSrc = null; }
  function pause() {
    if (mode === 'playing') { mode = 'paused'; $('pause').hidden = false; if (ctx) ctx.suspend(); }
    else if (mode === 'paused') { mode = 'playing'; $('pause').hidden = true; if (ctx) ctx.resume(); }
  }
  $('pausebtn').onclick = pause; $('resume').onclick = pause;
  document.addEventListener('visibilitychange', function () { if (document.hidden && mode === 'playing') pause(); });

  function press(lane, ts) {
    if (mode !== 'playing') return;
    var t = (ts == null ? now() : ts) - t0 - LEAD - cfg.off / 1000;
    padFlash[lane] = 1;
    var n = S.tryHit(notes, lane, t, cfg.mode);
    if (!n) { clack(false); return; }
    var j = S.judge(n.t - t, cfg.mode);
    n.state = 'hit'; S.applyJudge(sc, j);
    popups.push({ txt: j === 'perfect' ? 'PERFECT' : 'GOOD', lane: lane, life: 0.7, col: j === 'perfect' ? '#7be07b' : '#ffe36a' });
    playSax(n.midi, n.dur, t0 + LEAD + cfg.off / 1000 + n.t); current = { midi: n.midi, until: now() + n.dur };
    for (var i = 0; i < 4; i++) puffs.push({ x: 175 + Math.random() * 30, y: 330, vx: 10 + Math.random() * 30, vy: -30 - Math.random() * 30, life: 1, ch: Math.random() < .5 ? '♪' : '♫' });
  }
  var KEYMAP = { a: 0, s: 1, d: 2, arrowleft: 0, arrowdown: 1, arrowright: 2, j: 0, k: 1, l: 2 };
  addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase(); if (e.repeat) return;
    if (k === 'p' || k === 'escape') { pause(); return; }
    if (k in KEYMAP) { e.preventDefault(); press(KEYMAP[k]); }
  });
  [].forEach.call(document.querySelectorAll('.pad'), function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); press(+b.dataset.l); }); });

  function finish() {
    mode = 'ended'; stopSong(); show('end'); $('pads').hidden = true;
    var st = S.stars(sc); $('endstars').textContent = '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st);
    $('endt').textContent = st === 3 ? 'Superb sax!' : st === 2 ? 'Nice playing!' : st === 1 ? 'Good start!' : 'Keep practising!';
    $('endp').textContent = 'Score ' + sc.score + ' · accuracy ' + Math.round(S.accuracy(sc) * 100) + '% · best streak ' + sc.best + ' · perfect ' + sc.perfect + ', good ' + sc.good + ', missed ' + sc.miss;
  }

  // ---------- draw ----------
  var HX = 285, LW = 130, HITY = 428, TOPY = 30;
  var COL = ['#3fb6c4', '#e8b84a', '#ee6a56'], KEYS = ['A', 'S', 'D'];
  function approach() { return cfg.mode === 'easy' ? 2.0 : 1.5; }
  function drawSax(gl) {
    var c = g2; c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#a97a1f'; c.lineWidth = 30; c.beginPath(); c.moveTo(70, 108); c.lineTo(130, 96); c.lineTo(150, 112); c.lineTo(150, 330); c.quadraticCurveTo(150, 392, 205, 380); c.lineTo(215, 300); c.stroke();
    c.strokeStyle = '#e8b84a'; c.lineWidth = 22; c.stroke();
    c.strokeStyle = 'rgba(255,245,200,.55)'; c.lineWidth = 5; c.beginPath(); c.moveTo(144, 130); c.lineTo(144, 320); c.stroke();
    c.fillStyle = '#7a5410'; for (var i = 0; i < 6; i++) { c.beginPath(); c.arc(150, 150 + i * 30, 6, 0, 6.3); c.fill(); }
    c.fillStyle = gl > 0 ? 'rgba(255,240,170,' + (0.5 + gl * 0.5) + ')' : '#e8b84a'; c.beginPath(); c.ellipse(215, 292, 30, 14, 0, 0, 6.3); c.fill(); c.strokeStyle = '#8a6516'; c.lineWidth = 3; c.stroke();
    if (gl > 0) { c.fillStyle = 'rgba(255,230,120,' + gl * .25 + ')'; c.beginPath(); c.arc(215, 292, 50, 0, 6.3); c.fill(); }
    c.fillStyle = '#6b4a12'; c.fillRect(60, 100, 22, 14);
    c.restore();
  }
  function draw(gt, dt) {
    var c = g2; c.clearRect(0, 0, 960, 540);
    var bg = c.createLinearGradient(0, 0, 0, 540); bg.addColorStop(0, '#2a1d44'); bg.addColorStop(1, '#0e0a17'); c.fillStyle = bg; c.fillRect(0, 0, 960, 540);
    // highway
    c.fillStyle = '#120c1d'; c.fillRect(HX, TOPY, LW * 3, 540 - TOPY);
    for (var l = 0; l < 3; l++) {
      var g = c.createLinearGradient(0, TOPY, 0, HITY); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, COL[l] + '33'); c.fillStyle = g; c.fillRect(HX + l * LW + 3, TOPY, LW - 6, HITY - TOPY + 50);
      if (padFlash[l] > 0) { c.fillStyle = COL[l] + Math.round(padFlash[l] * 90).toString(16).padStart(2, '0'); c.fillRect(HX + l * LW + 3, HITY - 70, LW - 6, 120); padFlash[l] = Math.max(0, padFlash[l] - dt * 5); }
    }
    c.strokeStyle = '#4a3a68'; c.lineWidth = 2; for (var q = 0; q <= 3; q++) { c.beginPath(); c.moveTo(HX + q * LW, TOPY); c.lineTo(HX + q * LW, 540); c.stroke(); }
    // hit line + targets
    for (var h = 0; h < 3; h++) { c.strokeStyle = COL[h]; c.lineWidth = 5; c.beginPath(); c.arc(HX + h * LW + LW / 2, HITY, 34, 0, 6.3); c.stroke(); c.fillStyle = COL[h]; c.font = '700 20px sans-serif'; c.textAlign = 'center'; c.fillText(KEYS[h], HX + h * LW + LW / 2, HITY + 7); }
    // notes
    var ap = approach(), span = HITY - TOPY;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i], dtn = n.t - gt;
      if (dtn > ap) break;
      if (dtn < -0.6) continue;
      if (n.state === 'hit') continue;
      var y = HITY - dtn / ap * span, x = HX + n.lane * LW + LW / 2, tail = Math.max(0, n.dur) / ap * span * 0.6;
      var a = n.state === 'miss' ? 0.3 : 1;
      c.globalAlpha = a; c.fillStyle = COL[n.lane] + '55'; c.fillRect(x - 12, y - tail, 24, tail);
      c.fillStyle = COL[n.lane]; c.beginPath(); c.arc(x, y, 30, 0, 6.3); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#1a1224'; c.font = '700 15px sans-serif'; c.textAlign = 'center'; c.fillText(S.noteName(n.midi), x, y + 5); c.globalAlpha = 1;
    }
    // sax + puffs
    var gl = current && now() < current.until ? 1 : 0; drawSax(gl);
    if (current && gl) { c.fillStyle = '#fff'; c.font = '700 22px sans-serif'; c.textAlign = 'center'; c.fillText(S.noteName(current.midi), 215, 255); }
    for (var p = puffs.length - 1; p >= 0; p--) { var u = puffs[p]; u.life -= dt * 1.2; u.x += u.vx * dt; u.y += u.vy * dt; if (u.life <= 0) { puffs.splice(p, 1); continue; } c.globalAlpha = u.life; c.fillStyle = '#ffe9a0'; c.font = '24px sans-serif'; c.fillText(u.ch, u.x, u.y); c.globalAlpha = 1; }
    for (var k = popups.length - 1; k >= 0; k--) { var pu = popups[k]; pu.life -= dt; if (pu.life <= 0) { popups.splice(k, 1); continue; } c.globalAlpha = Math.min(1, pu.life * 2); c.fillStyle = pu.col; c.font = '800 22px sans-serif'; c.textAlign = 'center'; c.fillText(pu.txt, HX + pu.lane * LW + LW / 2, HITY - 60 - (0.7 - pu.life) * 40); c.globalAlpha = 1; }
    // HUD
    c.textAlign = 'left'; c.fillStyle = '#f6efdc'; c.font = '800 34px sans-serif'; c.fillText(String(sc.score), 710, 80);
    c.font = '600 15px sans-serif'; c.fillStyle = '#a99bc0'; c.fillText('SCORE', 710, 100);
    if (sc.combo >= 2) { c.fillStyle = sc.combo >= 8 ? '#ffe36a' : '#f6efdc'; c.font = '800 30px sans-serif'; c.fillText(sc.combo + ' in a row', 710, 170); var m = 1 + Math.min(3, Math.floor(sc.combo / 8)); if (m > 1) { c.fillStyle = '#7be07b'; c.font = '700 18px sans-serif'; c.fillText('x' + m + ' bonus', 710, 196); } }
    c.fillStyle = '#a99bc0'; c.font = '600 15px sans-serif'; c.fillText('Accuracy ' + Math.round(S.accuracy(sc) * 100) + '%', 710, 250);
    if (song && gt < 0) { c.textAlign = 'center'; c.fillStyle = '#ffe9a0'; c.font = '800 34px sans-serif'; c.fillText(gt < -1.2 ? 'Get ready…' : 'Go!', HX + LW * 1.5, 250); }
    var pr = song ? Math.max(0, Math.min(1, gt / song.chart.duration)) : 0; c.fillStyle = '#2a2040'; c.fillRect(HX, 8, LW * 3, 8); c.fillStyle = '#e8b84a'; c.fillRect(HX, 8, LW * 3 * pr, 8);
    c.textAlign = 'left'; c.fillStyle = '#a99bc0'; c.font = '600 13px sans-serif'; c.fillText(song ? song.name : '', 24, 30);
  }

  var last = 0;
  function tick(dt) {
    var gt = gtime();
    if (mode === 'playing') {
      for (var i = 0; i < notes.length; i++) { var n = notes[i]; if (n.t - gt > 0.3) break; if (!n.state && gt - n.t > S.WIN[cfg.mode].good) { n.state = 'miss'; S.applyJudge(sc, null); popups.push({ txt: 'MISS', lane: n.lane, life: 0.5, col: '#ff6b6b' }); } }
      if (ctx && song && !song.buffer && song.chart.bpm) { var per = 60 / song.chart.bpm; while (ctx && nextTick * per + 1.0 < gtime() + 0.35) { woodtick(t0 + LEAD + cfg.off / 1000 + 1.0 + nextTick * per, nextTick % 4 === 0); nextTick++; } }
      if (gt > endAt) finish();
    }
    if (mode === 'playing' || mode === 'ended') draw(gt, dt);
    else if (mode === 'title' || mode === 'ready') { g2.clearRect(0, 0, 960, 540); }
  }
  function loop(ts) { var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; if (mode !== 'paused') tick(dt); requestAnimationFrame(loop); }
  if (!TEST) requestAnimationFrame(loop);
  show('title'); mode = 'title';
  var _show = show; show = function (id) { _show(id); mode = id === null ? mode : (id === 'pause' ? mode : id === 'end' ? 'ended' : id); };

  if (TEST) window.__ss = {
    ready: function () { return !!(song && song.chart); },
    demo: function () { $('demo').click(); },
    setMode: function (m) { cfg.mode = m; },
    start: function () { play(); },
    advance: function (dt) { var n = Math.max(1, Math.round(dt * 60)); for (var i = 0; i < n; i++) { T += dt / n; tick(dt / n); } },
    press: press, now: now,
    info: function () { return { mode: mode, score: sc.score, combo: sc.combo, best: sc.best, perfect: sc.perfect, good: sc.good, miss: sc.miss, total: sc.total, notes: notes.length, gt: gtime(), chart: song && song.chart ? { n: song.chart.notes.length, bpm: song.chart.bpm } : null, stars: S.stars(sc), missed: notes.filter(function (n) { return n.state === 'miss'; }).map(function (n) { return n.t.toFixed(2) + '/L' + n.lane; }) }; },
    bot: function (kind, max) {
      var idx = 0; for (var n = 0; n < max * 60 && mode !== 'ended'; n++) {
        this.advance(1 / 60);
        if (kind === 'idle') continue;
        while (idx < notes.length && gtime() >= notes[idx].t - (kind === 'sloppy' ? 0.12 : 0)) { press(kind === 'wrong' ? (notes[idx].lane + 1) % 3 : notes[idx].lane, t0 + LEAD + cfg.off / 1000 + notes[idx].t - (kind === 'sloppy' ? 0.12 : 0)); idx++; }
      }
      return this.info();
    }
  };
})();
