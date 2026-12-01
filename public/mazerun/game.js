(function () {
  'use strict';
  var T = THREE, C = window.MrCore, TEST = /[?&]test=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var W = 720, H = 1280, cv = $('cv'), g = cv.getContext('2d');
  var COLORS = [0x7aa2ff, 0xff7aa2, 0x7affb0, 0xffd166, 0xc08bff, 0xff9a4d, 0x5de6ff, 0xe8e8e8];
  var cfg = { color: COLORS[0], hat: 'none', rnd: true, vol: 0.8, music: true, auto: false, len: 0, ending: 'finish', speed: 'normal' };
  try { var sv = JSON.parse(localStorage.getItem('mazerun') || '{}'); if (sv.rnd === false) cfg.rnd = false; if (sv.rnd === false) { if (sv.color != null) cfg.color = sv.color; if (sv.hat) cfg.hat = sv.hat; } } catch (e) {}
  function save() { try { localStorage.setItem('mazerun', JSON.stringify({ color: cfg.color, hat: cfg.hat, rnd: cfg.rnd})); } catch (e) {} }

  // ---------------- three.js scene ----------------
  var renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  var scene = new T.Scene(), FOG = 0xa9b9ad; scene.background = new T.Color(FOG); scene.fog = new T.Fog(FOG, 22, 92);
  var cam = new T.PerspectiveCamera(76, W / H, 0.1, 160);
  scene.add(new T.HemisphereLight(0xeef6e6, 0x4a5546, 0.95));
  var sun = new T.DirectionalLight(0xfff2d0, 0.9); sun.position.set(-4, 10, 6); scene.add(sun);

  function canvasTex(w, h, draw, rx, ry) { var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 4; return t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var stoneTex = canvasTex(256, 256, function (x, w, h) {
    x.fillStyle = '#6c7667'; x.fillRect(0, 0, w, h);
    for (var r = 0; r < 4; r++) for (var c = 0; c < 2; c++) { var ox = (r % 2) * 64, bx = c * 128 - ox, by = r * 64; x.fillStyle = 'hsl(' + rnd(85, 120) + ',' + rnd(8, 18) + '%,' + rnd(36, 50) + '%)'; x.fillRect(bx + 3, by + 3, 122, 58); }
    for (var i = 0; i < 26; i++) { x.fillStyle = 'rgba(' + (60 + rnd(0, 30)) + ',' + (110 + rnd(0, 50)) + ',50,' + rnd(.12, .35) + ')'; x.beginPath(); x.arc(rnd(0, w), rnd(0, h), rnd(6, 26), 0, 6.3); x.fill(); }
    x.strokeStyle = 'rgba(20,28,20,.55)'; x.lineWidth = 3; for (var k = 0; k <= 4; k++) { x.beginPath(); x.moveTo(0, k * 64); x.lineTo(w, k * 64); x.stroke(); }
  }, 2, 2);
  var floorTex = canvasTex(256, 256, function (x, w, h) {
    x.fillStyle = '#7b8374'; x.fillRect(0, 0, w, h);
    for (var i = 0; i < 6; i++) { x.fillStyle = 'hsl(' + rnd(70, 110) + ',' + rnd(6, 14) + '%,' + rnd(44, 58) + '%)'; var sx = (i % 2) * 128, sy = Math.floor(i / 2) * 85; x.fillRect(sx + 4, sy + 4, 120, 77); }
    for (i = 0; i < 18; i++) { x.strokeStyle = 'rgba(30,36,28,' + rnd(.2, .5) + ')'; x.lineWidth = rnd(1, 2.5); x.beginPath(); var px = rnd(0, w), py = rnd(0, h); x.moveTo(px, py); for (var j = 0; j < 4; j++) { px += rnd(-26, 26); py += rnd(-26, 26); x.lineTo(px, py); } x.stroke(); }
    for (i = 0; i < 14; i++) { x.fillStyle = 'rgba(70,130,50,' + rnd(.1, .3) + ')'; x.beginPath(); x.arc(rnd(0, w), rnd(0, h), rnd(5, 18), 0, 6.3); x.fill(); }
  }, 1.6, 2.4);
  var mossTex = canvasTex(128, 128, function (x, w, h) { x.clearRect(0, 0, w, h); for (var i = 0; i < 60; i++) { x.fillStyle = 'hsla(' + rnd(80, 125) + ',60%,' + rnd(22, 38) + '%,' + rnd(.5, .95) + ')'; x.beginPath(); x.ellipse(rnd(0, w), rnd(0, h * 0.8), rnd(2, 9), rnd(8, 30), rnd(-.4, .4), 0, 6.3); x.fill(); } }, 1, 1);
  var wallMat = new T.MeshStandardMaterial({ map: stoneTex, roughness: 0.95, color: 0xd5dccf });
  var floorMat = new T.MeshStandardMaterial({ map: floorTex, roughness: 0.9 });
  var ivyMat = new T.MeshStandardMaterial({ map: mossTex, transparent: true, roughness: 1, side: T.DoubleSide, depthWrite: false });
  var blockMat = new T.MeshStandardMaterial({ map: stoneTex, roughness: 0.9, color: 0xb9c4b0 });
  var darkMat = new T.MeshStandardMaterial({ color: 0x4a3d2c, roughness: 0.8 });
  var beamMat = new T.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.75 });
  var coinMat = new T.MeshStandardMaterial({ color: 0xffd21f, emissive: 0xc58a00, emissiveIntensity: 0.65, metalness: 0.5, roughness: 0.3 });
  var LX = C.LANE_X, CL = 12, NCH = 16;

  // corridor chunks, recycled as the runner moves forward
  var chunks = [], wallGeo = new T.BoxGeometry(1.6, 10, CL), floorGeo = new T.PlaneGeometry(9, CL), ivyGeo = new T.PlaneGeometry(CL * 0.8, 6), pillarGeo = new T.BoxGeometry(1.2, 10.6, 1.2);
  for (var ci = 0; ci < NCH; ci++) {
    var ch = new T.Group(), fl = new T.Mesh(floorGeo, floorMat); fl.rotation.x = -Math.PI / 2; ch.add(fl);
    var lw = new T.Mesh(wallGeo, wallMat); lw.position.set(-4.85, 5, 0); ch.add(lw); var rw = new T.Mesh(wallGeo, wallMat); rw.position.set(4.85, 5, 0); ch.add(rw);
    var iv1 = new T.Mesh(ivyGeo, ivyMat); iv1.rotation.y = Math.PI / 2; iv1.position.set(-4.02, 4, 0); ch.add(iv1);
    var iv2 = new T.Mesh(ivyGeo, ivyMat); iv2.rotation.y = -Math.PI / 2; iv2.position.set(4.02, 4, 0); ch.add(iv2);
    var pl = new T.Mesh(pillarGeo, wallMat); pl.position.set(-4.4, 5, -CL / 2); ch.add(pl); var pr = new T.Mesh(pillarGeo, wallMat); pr.position.set(4.4, 5, -CL / 2); ch.add(pr);
    ch.userData = { iv1: iv1, iv2: iv2, k: -99 }; scene.add(ch); chunks.push(ch);
  }
  function layChunks(dist) {
    var first = Math.floor(dist / CL) - 2;
    for (var i = 0; i < NCH; i++) {
      var k = first + i, ch = chunks[((k % NCH) + NCH) % NCH];
      if (ch.userData.k !== k) { ch.userData.k = k; ch.userData.iv1.visible = Math.random() < 0.7; ch.userData.iv2.visible = Math.random() < 0.7; ch.userData.iv1.scale.y = rnd(0.6, 1.2); ch.userData.iv2.scale.y = rnd(0.6, 1.2); }
      ch.position.z = -(k * CL + CL / 2);
    }
  }
  // distant red glow like the reference
  var glow = new T.Mesh(new T.PlaneGeometry(14, 10), new T.MeshBasicMaterial({ color: 0xd94a3a, transparent: true, opacity: 0.55, fog: false })); scene.add(glow);

  // obstacles and coins (meshes follow the core's lists)
  var meshes = {};
  function buildObstacle(o) {
    var gr = new T.Group(), x = LX[o.lane];
    if (o.look === 'fence') { return buildFence(o); }
    if (o.kind === 'block') { var b = new T.Mesh(new T.BoxGeometry(2.0, 2.5, 1.6), blockMat); b.position.y = 1.25; gr.add(b); var cap = new T.Mesh(new T.BoxGeometry(2.1, 0.18, 1.7), wallMat); cap.position.y = 2.55; gr.add(cap); var ivy = new T.Mesh(new T.PlaneGeometry(2, 1.6), ivyMat); ivy.position.set(0, 1.3, 0.82); gr.add(ivy); }
    else if (o.kind === 'low') { var l = new T.Mesh(new T.BoxGeometry(2.0, 0.85, 0.8), blockMat); l.position.y = 0.425; gr.add(l); var tp = new T.Mesh(new T.BoxGeometry(2.1, 0.1, 0.9), wallMat); tp.position.y = 0.9; gr.add(tp); }
    else if (o.kind === 'pit') { return buildPit(o); }
    else if (o.kind === 'wrecker') { return buildWrecker(o); }
    else if (o.kind === 'boulder') { return buildBoulder(o); }
    else if (o.kind === 'wall') { return buildWall(o); }
    else { var bm = new T.Mesh(new T.BoxGeometry(2.4, 0.55, 0.55), beamMat); bm.position.y = 1.7; gr.add(bm); [-1, 1].forEach(function (sx) { var po = new T.Mesh(new T.BoxGeometry(0.3, 2.6, 0.3), darkMat); po.position.set(sx * 1.05, 1.3, 0); gr.add(po); }); var sp = new T.Mesh(new T.BoxGeometry(2.45, 0.08, 0.6), new T.MeshBasicMaterial({ color: 0xd94a3a })); sp.position.y = 1.42; gr.add(sp); }
    gr.position.set(x, 0, -(o.d + o.len / 2)); return gr;
  }
  var pitTex = canvasTex(64, 128, function (x, w, h) { var gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b1f1a'); gr.addColorStop(0.35, '#050705'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }, 1, 1);
  var pitMat = new T.MeshBasicMaterial({ map: pitTex, fog: false }), lipMat = new T.MeshStandardMaterial({ color: 0x9aa392, roughness: 0.9 });
  function buildPit(o) {
    var gr = new T.Group(), len = o.len, hole = new T.Mesh(new T.PlaneGeometry(2.5, len), pitMat); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.03; gr.add(hole);
    [-1, 1].forEach(function (sz) { var lip = new T.Mesh(new T.BoxGeometry(2.6, 0.16, 0.28), lipMat); lip.position.set(0, 0.04, sz * (len / 2 + 0.05)); gr.add(lip); });
    [-1, 1].forEach(function (sx) { var side = new T.Mesh(new T.PlaneGeometry(len, 1.6), new T.MeshBasicMaterial({ color: 0x0a0c09, side: T.DoubleSide, fog: false })); side.rotation.y = Math.PI / 2; side.position.set(sx * 1.25, -0.77, 0); gr.add(side); });
    gr.position.set(LX[o.lane], 0, -(o.d + len / 2)); return gr;
  }
  var woodMat = new T.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9 }), woodDark = new T.MeshStandardMaterial({ color: 0x5e4528, roughness: 0.95 });
  function buildFence(o) {
    var gr = new T.Group(), post = new T.BoxGeometry(0.22, 1.9, 0.22);
    [-1.2, 0, 1.2].forEach(function (x, i) { var p = new T.Mesh(post, woodDark); p.position.set(x, 0.95, 0); p.rotation.z = (i - 1) * 0.04; gr.add(p); });
    [0.55, 1.05, 1.5].forEach(function (y, i) { var r = new T.Mesh(new T.BoxGeometry(2.6, 0.2, 0.12), woodMat); r.position.set(0, y, 0.14); r.rotation.z = (i - 1) * 0.03; gr.add(r); });
    var br = new T.Mesh(new T.BoxGeometry(0.14, 1.9, 0.1), woodMat); br.position.set(0, 1.0, 0.22); br.rotation.z = 0.95; gr.add(br);
    gr.position.set(LX[o.lane], 0, -(o.d + o.len / 2)); return gr;
  }
  var ironMat = new T.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.45, metalness: 0.7 }), PIV = 7.6, ROPE = 6.5;
  function buildWrecker(o) {
    var gr = new T.Group(), beam = new T.Mesh(new T.BoxGeometry(9.4, 0.5, 0.6), beamMat); beam.position.set(0, PIV + 0.2, 0); gr.add(beam);
    var pivot = new T.Group(); pivot.position.set(0, PIV, 0); gr.add(pivot);
    var chain = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, ROPE, 8), ironMat); chain.position.y = -ROPE / 2; pivot.add(chain);
    var ball = new T.Group(), core = new T.Mesh(new T.IcosahedronGeometry(1.0, 1), ironMat); ball.add(core);
    var ico = new T.IcosahedronGeometry(1.0, 0), pos = ico.attributes.position, seen = {};
    for (var i = 0; i < pos.count; i++) { var vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i), key = vx.toFixed(2) + vy.toFixed(2) + vz.toFixed(2); if (seen[key]) continue; seen[key] = 1; var sp = new T.Mesh(new T.ConeGeometry(0.2, 0.55, 8), ironMat), dir = new T.Vector3(vx, vy, vz).normalize(); sp.position.copy(dir).multiplyScalar(1.15); sp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); ball.add(sp); }
    ball.position.y = -ROPE; pivot.add(ball); gr.userData = { pivot: pivot, ball: ball }; gr.position.set(0, 0, -(o.d + o.len / 2)); return gr;
  }
  function buildBoulder(o) { var m = new T.Mesh(new T.SphereGeometry(1.1, 22, 16), new T.MeshStandardMaterial({ map: stoneTex, color: 0xc9d0c0, roughness: 0.95 })); m.position.set(LX[o.lane], 1.1, -o.d); return m; }
  function buildWall(o) {
    var gr = new T.Group(), w = new T.Mesh(new T.BoxGeometry(9, 10, 1.6), new T.MeshStandardMaterial({ map: stoneTex, color: 0xb59a90, roughness: 0.95 })); w.position.y = 5; gr.add(w);
    var x1 = new T.Mesh(new T.BoxGeometry(0.4, 9, 0.2), new T.MeshBasicMaterial({ color: 0xd94a3a })); x1.position.set(0, 4.2, 0.85); x1.rotation.z = 0.9; gr.add(x1); var x2 = x1.clone(); x2.rotation.z = -0.9; gr.add(x2);
    gr.position.set(0, 0, -(o.d + 0.8)); return gr;
  }
  var gateG = new T.Group(); (function () {
    var pm = new T.MeshStandardMaterial({ map: stoneTex, color: 0xd8dccf, roughness: 0.9 });
    [-4.3, 4.3].forEach(function (x) { var p = new T.Mesh(new T.BoxGeometry(1.5, 9, 1.6), pm); p.position.set(x, 4.5, 0); gateG.add(p); });
    var lin = new T.Mesh(new T.BoxGeometry(10.2, 1.6, 1.8), pm); lin.position.set(0, 8.9, 0); gateG.add(lin);
    var lt = new T.Mesh(new T.PlaneGeometry(7.2, 8.2), new T.MeshBasicMaterial({ color: 0xfff3c4, fog: false })); lt.position.set(0, 4.1, -3.2); gateG.add(lt);
    var ring = new T.Mesh(new T.PlaneGeometry(7.6, 8.6), new T.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.45, fog: false })); ring.position.set(0, 4.1, -3.1); gateG.add(ring);
    gateG.visible = false; scene.add(gateG);
  })();
  var coinGeo = new T.CylinderGeometry(0.42, 0.42, 0.1, 22); coinGeo.rotateX(Math.PI / 2);
  function buildCoin(c) { var m = new T.Mesh(coinGeo, coinMat); m.position.set(LX[c.lane], c.y, -c.d); return m; }
  function syncMeshes(s, t) {
    var seen = {}, i, o, c, m;
    for (i = 0; i < s.obstacles.length; i++) { o = s.obstacles[i]; seen['o' + o.id] = 1; m = meshes['o' + o.id]; if (!m) { m = buildObstacle(o); meshes['o' + o.id] = m; scene.add(m); } var od = o.kind === 'boulder' ? o.bd : o.d; m.visible = od + o.len > s.dist - 1.2;
      if (o.kind === 'boulder') { m.position.z = -o.bd; m.rotation.x = (o.d - o.bd) / 1.1; }
      else if (o.kind === 'wrecker') { var bx = C.wreckX(o, s.time), th = Math.asin(Math.max(-0.95, Math.min(0.95, bx / ROPE))); m.userData.pivot.rotation.z = th; m.userData.ball.rotation.y = s.time * 2; m.userData.ball.rotation.z = -th; } }
    for (i = 0; i < s.coins.length; i++) { c = s.coins[i]; seen['c' + c.id] = 1; m = meshes['c' + c.id]; if (!m) { m = buildCoin(c); meshes['c' + c.id] = m; scene.add(m); } m.visible = !c.got && c.d > s.dist - 1.2; m.rotation.y = t * 3 + c.d; }
    gateG.visible = !!(s.finishD && s.ending === 'finish'); if (gateG.visible) gateG.position.z = -s.finishD;
    for (var k in meshes) if (!seen[k]) { scene.remove(meshes[k]); delete meshes[k]; }
  }
  function clearMeshes() { for (var k in meshes) scene.remove(meshes[k]); meshes = {}; }

  // ---------------- the office character ----------------
  var hero = new T.Group(); hero.rotation.y = Math.PI; scene.add(hero); // the model faces +z; turn it so the camera sees its back as it runs away
  var mw = new T.Group(), heroMat = new T.MeshStandardMaterial({ color: cfg.color, roughness: 0.32 }), B = {}, boneReady = false;
  hero.add(mw);
  var shadow = new T.Mesh(new T.CircleGeometry(0.8, 24), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; scene.add(shadow);
  // placeholder jelly (shown until the model loads)
  var ph = new T.Group(); (function () { var b = new T.Mesh(new T.CylinderGeometry(0.55, 0.62, 1.5, 24), heroMat); b.position.y = 1.1; ph.add(b); var h = new T.Mesh(new T.SphereGeometry(0.6, 24, 18), heroMat); h.position.y = 2.2; ph.add(h); [-0.25, 0.25].forEach(function (x) { var e = new T.Mesh(new T.SphereGeometry(0.12, 12, 10), new T.MeshBasicMaterial({ color: 0xffffff })); e.position.set(x, 2.3, 0.5); ph.add(e); }); })();
  mw.add(ph);
  function drive(b, rx, rz, ry) { if (!b) return; var D = new T.Quaternion().setFromEuler(new T.Euler(rx, ry || 0, rz, 'XYZ')); b.quaternion.copy(b.userData.qpi).multiply(D).multiply(b.userData.qp).multiply(b.userData.q0); }
  try {
    new T.GLTFLoader().load('../models/beast.glb', function (gl) {
      gl.scene.updateMatrixWorld(true); var box = new T.Box3().setFromObject(gl.scene), hp = new T.Vector3();
      gl.scene.traverse(function (o) { if (o.isBone && /Hips$/.test(o.name)) o.getWorldPosition(hp); });
      var eyeTex = null;
      try { var mm = null; gl.scene.traverse(function (o) { if (o.isSkinnedMesh && o.material.map) mm = o.material.map; });
        if (mm && mm.image) { var im = mm.image, c2 = document.createElement('canvas'); c2.width = im.width; c2.height = im.height; var cx2 = c2.getContext('2d'); cx2.drawImage(im, 0, 0); var d = cx2.getImageData(0, 0, c2.width, c2.height), px = d.data; for (var q = 0; q < px.length; q += 4) { var m2 = Math.max(0, Math.min(1, (px[q] - 40) / 90)) * 255; px[q] = px[q + 1] = px[q + 2] = m2; px[q + 3] = 255; } cx2.putImageData(d, 0, 0); eyeTex = new T.CanvasTexture(c2); eyeTex.flipY = mm.flipY; eyeTex.wrapS = mm.wrapS; eyeTex.wrapT = mm.wrapT; } } catch (e) {}
      var cl = T.SkeletonUtils.clone(gl.scene), holder = new T.Group(); cl.position.set(-hp.x, -box.min.y, -hp.z); holder.add(cl); holder.scale.setScalar(1.6);
      var bmat = heroMat.clone(); bmat.skinning = true; bmat.map = null; if (eyeTex) { bmat.emissive.set(0xffffff); bmat.emissiveMap = eyeTex; bmat.emissiveIntensity = 1.2; }
      holder.updateMatrixWorld(true);
      cl.traverse(function (o) { if (o.isBone) B[o.name.replace('mixamorig', '')] = o; if (o.isSkinnedMesh) { o.material = bmat; o.frustumCulled = false; } });
      var q0 = new T.Quaternion(); Object.keys(B).forEach(function (k) { var b = B[k]; b.userData.q0 = b.quaternion.clone(); b.parent.getWorldQuaternion(q0); b.userData.qp = q0.clone(); b.userData.qpi = q0.clone().invert(); });
      heroMat = bmat; bmat.color.set(cfg.color); mw.remove(ph); mw.add(holder); boneReady = true; model.ready = true; calibrateHat();
    });
  } catch (e) {}
  var model = { ready: false };
  var phase = 0;
  function poseHero(s, dt, dead, deadT) {
    var spd = s ? s.speed : 13; phase += dt * (6 + spd * 0.22);
    var sn = Math.sin(phase), air = s && s.y > 0.02, sl = s && s.slide > 0;
    mw.rotation.set(0, 0, 0); mw.position.set(0, 0, 0); mw.scale.set(1, 1, 1);
    if (boneReady) {
      var la = air ? 0.9 : sn * 0.7, ra = air ? -0.3 : -sn * 0.7;
      drive(B.RightUpLeg, la, 0); drive(B.LeftUpLeg, ra, 0);
      drive(B.RightLeg, air ? 1.3 : 0.1 + Math.max(0, -sn) * 0.95, 0); drive(B.LeftLeg, air ? 0.3 : 0.1 + Math.max(0, sn) * 0.95, 0);
      if (air) { drive(B.RightArm, -2.4, 1.0); drive(B.LeftArm, -2.4, -1.0); drive(B.RightForeArm, -0.3, 0); drive(B.LeftForeArm, -0.3, 0); }
      else { drive(B.RightArm, -sn * 1.0, 1.4); drive(B.LeftArm, sn * 1.0, -1.4); drive(B.RightForeArm, -1.15, 0); drive(B.LeftForeArm, -1.15, 0); }
      drive(B.Spine, 0.08, 0); drive(B.Head, -0.12, 0);
    }
    var bob = air ? 0 : Math.abs(sn) * 0.08; mw.position.y = bob;
    if (sl) { mw.rotation.x = 0.5; mw.scale.set(1, 0.6, 1); mw.position.y = 0; }
    if (dead) { mw.rotation.x = Math.min(1.45, deadT * 4.5); mw.position.y = -0.1; }
  }
  // hat: an office costume sitting on the head, following the head bone
  var hatW = new T.Group(); hero.add(hatW); var hatOff = new T.Vector3(0, 0.3, 0.02), hatRest = null, _v = new T.Vector3(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), headRel = new T.Vector3();
  function buildHat() {
    while (hatW.children.length) hatW.remove(hatW.children[0]);
    if (cfg.hat && cfg.hat !== 'none' && window.MrCostumes) { var cst = window.MrCostumes.build(T, cfg.hat, cfg.color); cst.position.set(0, 0.14, 0.16); hatW.add(cst); }
    hatW.scale.setScalar(0.64);
  }
  function calibrateHat() { // remember where the head bone sits at rest, so the hat can follow it
    hero.updateMatrixWorld(true); var hb = B.Head; if (!hb) return; hb.getWorldPosition(_v); hero.worldToLocal(_v); hatOff.set(0, 2.16 - _v.y, 0.02 - _v.z); hatOff.x = -_v.x;
    hero.getWorldQuaternion(_q); hb.getWorldQuaternion(_q2); hatRest = _q.invert().multiply(_q2).clone().invert();
  }
  function placeHat() {
    if (!boneReady || !B.Head) { hatW.position.set(0, 2.3 + mw.position.y, 0); return; }
    mw.updateMatrixWorld(true); hero.updateMatrixWorld(true); B.Head.getWorldPosition(_v); hero.worldToLocal(_v); hatW.position.copy(_v).add(hatOff);
    if (hatRest) { hero.getWorldQuaternion(_q); B.Head.getWorldQuaternion(_q2); hatW.quaternion.copy(_q.invert().multiply(_q2).multiply(hatRest)); }
  }
  function syncUI() { [].forEach.call($('cols').children, function (x) { x.classList.toggle('on', +x.dataset.c === cfg.color); }); $('hat').value = cfg.hat; $('rndEach').checked = cfg.rnd; }
  function setColor(c, keep) { cfg.color = c; heroMat.color.set(c); buildHat(); if (!keep) save(); syncUI(); }
  function setHat(h, keep) { cfg.hat = h; buildHat(); if (!keep) save(); syncUI(); }
  COLORS.forEach(function (c) { var b = document.createElement('button'); b.className = 'sw'; b.dataset.c = c; b.style.background = '#' + ('000000' + c.toString(16)).slice(-6); b.onclick = function () { cfg.rnd = false; setColor(c); }; $('cols').appendChild(b); });
  (window.MrCostumes ? window.MrCostumes.NAMES : ['none']).forEach(function (n) { var o = document.createElement('option'); o.value = n; o.textContent = n === 'none' ? 'None' : n === 'santa' ? 'Santa hat' : n[0].toUpperCase() + n.slice(1); $('hat').appendChild(o); });
  $('hat').onchange = function () { cfg.rnd = false; setHat(this.value); };
  $('rndEach').onchange = function () { cfg.rnd = this.checked; save(); };
  function randomLook(keep) {
    var col = new T.Color().setHSL(Math.random(), 0.55 + Math.random() * 0.4, 0.5 + Math.random() * 0.14).getHex(), names = window.MrCostumes ? window.MrCostumes.NAMES : ['none'];
    cfg.color = col; heroMat.color.set(col); cfg.hat = Math.random() < 0.08 ? 'none' : names[1 + Math.floor(Math.random() * (names.length - 1))]; buildHat(); syncUI(); if (!keep) save();
  }
  $('rndLook').onclick = function () { randomLook(true); };
  var officeLook = null;
  $('myLook').onclick = function () { if (officeLook) { cfg.rnd = false; setColor(officeLook.color, true); setHat(officeLook.costume || 'none', true); save(); } };
  // the player's own look from the office account, when signed in
  try { fetch('/api/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (jj) { if (jj && jj.user && typeof jj.user.color === 'number') { officeLook = { color: jj.user.color, costume: jj.user.costume }; $('myLook').hidden = false; } }).catch(function () {}); } catch (e) {}
  if (cfg.rnd) randomLook(true); else { setColor(cfg.color, true); setHat(cfg.hat, true); }

  // ---------------- audio ----------------
  var ctx = null, master = null, dest = null, noise = null, musicOn = false, nextBeat = 0, beatN = 0, coinStep = 0, lastCoin = -9, stepT = 0;
  function initAudio() {
    if (TEST || ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = cfg.vol;
      var comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination); dest = ctx.createMediaStreamDestination(); comp.connect(dest);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }
  function tone(f, t, dur, vol, type, f2) { var o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.02); }
  function puff(t, dur, vol, f0, f1) { var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain(); s.buffer = noise; fl.type = 'bandpass'; fl.Q.value = 0.9; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t); s.stop(t + dur + 0.02); }
  var PENT = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];
  function sfx(ev, now) {
    if (!ctx) return; var t = ctx.currentTime + 0.003;
    if (ev.t === 'coin') { if (now - lastCoin > 1.1) coinStep = 0; lastCoin = now; var m = PENT[Math.min(coinStep, PENT.length - 1)], f = 440 * Math.pow(2, (m - 69) / 12); coinStep++; tone(f, t, 0.35, 0.22, 'sine'); tone(f * 2.76, t, 0.12, 0.05, 'sine'); }
    else if (ev.t === 'jump') { puff(t, 0.22, 0.16, 500, 1800); tone(220, t, 0.18, 0.1, 'triangle', 420); }
    else if (ev.t === 'slide') puff(t, 0.4, 0.2, 2200, 400);
    else if (ev.t === 'lane') puff(t, 0.12, 0.08, 900, 500);
    else if (ev.t === 'land') { tone(90, t, 0.14, 0.22, 'sine', 50); }
    else if (ev.t === 'finish') { [72, 76, 79, 84, 88].forEach(function (m, i) { tone(440 * Math.pow(2, (m - 69) / 12), t + i * 0.09, 0.5, 0.2, 'triangle'); }); }
    else if (ev.t === 'crash' && ev.kind === 'pit') { tone(900, t, 0.9, 0.25, 'sine', 70); }
    else if (ev.t === 'crash') { puff(t, 0.5, 0.5, 600, 90); tone(160, t, 0.6, 0.35, 'sawtooth', 40); }
  }
  function steps(s, dt) { if (!ctx || s.dead || s.y > 0.02 || s.slide > 0) return; stepT -= dt; if (stepT <= 0) { stepT = 0.27 * 13 / s.speed + 0.05; var t = ctx.currentTime; tone(78, t, 0.09, 0.14, 'sine', 55); puff(t, 0.05, 0.06, 2400, 1400); } }
  var BASS = [48, 48, 55, 48, 50, 50, 57, 50], ARP = [72, 79, 76, 79, 74, 81, 77, 81];
  function music(s) {
    if (!ctx || !cfg.music || !s || s.dead) { musicOn = false; return; }
    if (!musicOn) { musicOn = true; nextBeat = ctx.currentTime + 0.1; beatN = 0; }
    var spb = 0.5 * 13 / (13 + (s.speed - 13) * 0.5) * 0.5; // eighth-note length, quickens a little with speed
    while (nextBeat < ctx.currentTime + 0.12) {
      var i = beatN % 8, f1 = 440 * Math.pow(2, (BASS[i] - 69) / 12), f2 = 440 * Math.pow(2, (ARP[(beatN + (beatN >> 3)) % 8] - 69) / 12);
      tone(f1, nextBeat, spb * 1.6, 0.13, 'triangle'); if (i % 2 === 1) tone(f2, nextBeat, spb * 1.4, 0.06, 'sine');
      if (i % 4 === 0) { puff(nextBeat, 0.08, 0.1, 160, 90); tone(60, nextBeat, 0.16, 0.2, 'sine', 40); } else if (i % 4 === 2) puff(nextBeat, 0.05, 0.06, 6000, 3000);
      nextBeat += spb; beatN++;
    }
  }
  $('vol').oninput = function () { cfg.vol = this.value / 100; if (master) master.gain.value = cfg.vol; };
  $('mus').onchange = function () { cfg.music = this.checked; };
  $('auto').onchange = function () { cfg.auto = this.checked; };
  $('spd').onchange = function () { cfg.speed = this.value; };
  $('ending').onchange = function () { cfg.ending = this.value; };
  $('len').onchange = function () { cfg.len = +this.value; };

  // ---------------- game state ----------------
  var s = C.create(5), mode = 'attract', over = null, overT = 0, shake = 0, hint = 0, popT = 0, lastScore = 0, runT = 0, recAt = null;
  function newRun(seed, m) {
    if (cfg.rnd && m !== 'attract') randomLook(true);
    var fin = 0, endk = 'finish'; if (m !== 'attract' && cfg.len > 0) { fin = Math.max(6, cfg.len - 2.6); endk = m === 'bot' ? (cfg.ending === 'surprise' ? (Math.random() < 0.5 ? 'hit' : 'finish') : cfg.ending) : 'finish'; }
    s = C.create(seed == null ? (Math.random() * 1e9) | 0 : seed, { finishT: fin, ending: endk, speed: cfg.speed }); mode = m; over = null; overT = 0; shake = 0; hint = 3.2; popT = 0; lastScore = 0; runT = 0; coinStep = 0; clearMeshes(); musicOn = false;
    if (ctx && ctx.state !== 'running') ctx.resume();
  }
  function startPlay() { initAudio(); newRun(null, cfg.auto ? 'bot' : 'play'); status(''); }
  $('start').onclick = startPlay;
  function act(a) {
    if (mode === 'over') { if (overT > 0.6) startPlay(); return; }
    if (mode === 'attract') { startPlay(); return; }
    if (mode !== 'play') return;
    if (a === 'L') C.moveLane(s, -1); else if (a === 'R') C.moveLane(s, 1); else if (a === 'U') C.jump(s); else if (a === 'D') C.slide(s);
  }
  document.addEventListener('keydown', function (e) {
    var k = e.key, a = k === 'ArrowLeft' || k === 'a' || k === 'A' ? 'L' : k === 'ArrowRight' || k === 'd' || k === 'D' ? 'R' : k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ' ? 'U' : k === 'ArrowDown' || k === 's' || k === 'S' ? 'D' : null;
    if (!a || /INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) return; e.preventDefault(); act(a);
  });
  var tx = 0, ty = 0, tt = 0;
  cv.addEventListener('pointerdown', function (e) { tx = e.clientX; ty = e.clientY; tt = performance.now(); initAudio(); });
  cv.addEventListener('pointerup', function (e) {
    var dx = e.clientX - tx, dy = e.clientY - ty, ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax < 18 && ay < 18) { act('U'); return; }
    if (ax > ay) act(dx > 0 ? 'R' : 'L'); else act(dy > 0 ? 'D' : 'U');
  });

  // ---------------- recording ----------------
  var recording = null, savedBlob = null, savedExt = 'webm', recTimer = null;
  function pickMime() { var c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; for (var i = 0; i < c.length; i++) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} } return ''; }
  function status(t) { $('status').textContent = t || ''; }
  $('rec').onclick = function () {
    if (recording) { stopRec(); return; }
    initAudio(); if (!window.MediaRecorder || !cv.captureStream) { status('This browser cannot record video. Try desktop Chrome.'); return; }
    startPlay(); $('saveRow').hidden = true; savedBlob = null;
    var stream = cv.captureStream(60); if (dest) dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
    var mime = pickMime(), chunks = [];
    try { recording = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8000000 } : {}); } catch (e) { status('Recording is not available here.'); recording = null; return; }
    savedExt = /mp4/.test(recording.mimeType) ? 'mp4' : 'webm';
    recording.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recording.onstop = function () { savedBlob = new Blob(chunks, { type: recording.mimeType || 'video/webm' }); recording = null; recAt = null; $('rec').textContent = '● Record video'; $('saveRow').hidden = false; status('Video ready (' + (savedBlob.size / 1e6).toFixed(1) + ' MB, .' + savedExt + '). Press Save video.'); };
    recording.start(250); recAt = performance.now(); $('rec').textContent = '■ Stop recording'; status('Recording… ' + (cfg.len ? 'stops after ' + cfg.len + ' s.' : 'ends a moment after you crash.'));
    clearTimeout(recTimer); recTimer = setTimeout(stopRec, 150000);
  };
  function stopRec() { clearTimeout(recTimer); if (recording && recording.state !== 'inactive') recording.stop(); }
  $('save').onclick = function () { if (!savedBlob) return; var a = document.createElement('a'); a.href = URL.createObjectURL(savedBlob); a.download = 'mazerun.' + savedExt; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };

  // ---------------- frame ----------------
  var acc = 0, last = 0, clock = 0;
  function update(dt) {
    clock += dt;
    if (mode === 'attract' || mode === 'bot') { C.bot(s); if (s.dead) { if (mode === 'attract') newRun(null, 'attract'); } }
    if (mode === 'attract' || mode === 'bot' || mode === 'play') {
      acc += dt; var n = 0; while (acc >= 1 / 120 && n < 12) { C.step(s, 1 / 120); acc -= 1 / 120; n++; if (mode !== 'play') C.bot(s); } if (n === 12) acc = 0;
      if (mode !== 'attract') runT += dt;
    }
    s.ev.forEach(function (e) { if (mode !== 'attract') sfx(e, clock); if (e.t === 'coin') popT = 1; if (e.t === 'crash') { shake = 1; } });
    var crashed = s.ev.some(function (e) { return e.t === 'crash'; }), won = s.ev.some(function (e) { return e.t === 'finish'; }), ck = ''; s.ev.forEach(function (e) { if (e.t === 'crash') ck = e.look || e.kind; }); s.ev.length = 0;
    if ((crashed || won) && (mode === 'play' || mode === 'bot')) { mode = 'over'; over = { score: C.score(s), win: won, kind: ck }; overT = 0; if (recording) setTimeout(stopRec, 2600); }
    if (won && mode === 'attract') newRun(null, 'attract');
    if (mode === 'over' && over && over.win) C.step(s, dt);
    if (mode === 'over') overT += dt;
    if (recording && cfg.len && recAt && performance.now() - recAt > cfg.len * 1000 + 4000) stopRec();
    if (mode !== 'attract' && mode !== 'over') { steps(s, dt); music(s); } else if (mode === 'over') musicOn = false;
    if (hint > 0) hint -= dt; shake = Math.max(0, shake - dt * 2.2); popT = Math.max(0, popT - dt * 5);
    poseHero(s, dt, s.dead, overT); placeHat();
  }
  function placeScene() {
    layChunks(s.dist);
    var zx = s.x, bounce = s.y;
    if (s.dead && !s.fell) { hero.position.z = 0; bounce = Math.max(0, 0.9 * Math.sin(Math.min(1, overT * 2.2) * Math.PI)); }
    if (s.fell) { bounce = -Math.min(12, overT * overT * 16); shadow.visible = false; } else shadow.visible = true;
    hero.position.set(zx, bounce, -s.dist + (s.dead && !s.fell ? Math.min(2.2, overT * 7) : 0)); shadow.position.set(zx, 0.03, -s.dist); shadow.scale.setScalar(Math.max(0.4, 1 - Math.max(0, bounce) * 0.2));
    var sh = shake * 0.18, shx = (Math.random() - .5) * sh, shy = (Math.random() - .5) * sh;
    cam.position.set(zx * 0.55 + shx, 4.5 + bounce * 0.35 + shy, -s.dist + 7.6); cam.lookAt(zx * 0.45, 1.5, -s.dist - 7);
    glow.position.set(0, 4, -s.dist - 80); glow.visible = true;
    syncMeshes(s, clock);
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function text(t, x, y, size, color, align, weight) { g.font = (weight || 800) + ' ' + size + 'px "Trebuchet MS",sans-serif'; g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(t, x + 2, y + 3); g.fillStyle = color; g.fillText(t, x, y); }
  function hud() {
    var sc = C.score(s), pop = 1 + 0.12 * popT, PX = W - 328, PY = 210;
    // counter, upper right, moved down and in so phone notches and app buttons never cover it
    g.save(); rr(PX, PY, 268, 112, 22); g.fillStyle = 'rgba(10,14,10,.55)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.2)'; g.stroke(); g.restore();
    text('SCORE', PX + 22, PY + 26, 20, '#c9d6c3', 'left', 700);
    g.save(); g.translate(PX + 248, PY + 64); g.scale(pop, pop); text(String(sc), 0, 0, 62, '#fff', 'right'); g.restore();
    text('● ' + s.coinN + (s.finishD && s.ending === 'finish' ? '' : ''), PX + 22, PY + 96, 20, '#ffe27a', 'left', 700);
    if (hint > 0 && !recording && mode !== 'over' && mode !== 'attract') { g.globalAlpha = Math.min(1, hint); text('← → dodge   ↑ jump   ↓ slide', W / 2, H - 280, 34, '#fff', 'center', 700); g.globalAlpha = 1; }
    if (mode === 'attract') {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H); text('MAZE RUN', W / 2, 400, 96, '#ffd24a', 'center'); text('tap, swipe or press Space', W / 2, 480, 34, '#fff', 'center', 700);     }
    if (mode === 'over') {
      var a = Math.min(1, overT * 2.5); g.fillStyle = over.win ? 'rgba(255,240,170,' + (0.18 * a) + ')' : 'rgba(120,10,10,' + (0.28 * a) + ')'; g.fillRect(0, 0, W, H); g.globalAlpha = a;
      var kinds = { pit: 'FELL IN THE HOLE', wrecker: 'SMASHED!', boulder: 'FLATTENED!', block: 'BUMPED!', fence: 'HIT THE FENCE!', low: 'TRIPPED!', high: 'BONK!' }, ttl = over.win ? 'YOU MADE IT!' : (kinds[over.kind] || 'CRASHED');
      text(ttl, W / 2, 470, over.win ? 84 : 72, over.win ? '#7bd96b' : '#ff6a5a', 'center'); text('score ' + over.score, W / 2, 570, 58, '#fff', 'center'); text('● ' + s.coinN + ' coins', W / 2, 640, 36, '#ffd24a', 'center'); if (!recording) text('tap or press Space to run again', W / 2, 720, 30, '#fff', 'center', 700); g.globalAlpha = 1;
    }
  }
  function draw() {
    placeScene();
    var asp = W / H; cam.aspect = asp; cam.fov = 76; cam.updateProjectionMatrix();
    renderer.render(scene, cam); g.drawImage(renderer.domElement, 0, 0, W, H); hud();
  }
  function loop(ts) { var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; update(dt); draw(); requestAnimationFrame(loop); }

  newRun(11, 'attract');
  if (!TEST) requestAnimationFrame(loop); else draw();
  if (TEST) window.__mr = {
    start: function (seed, m, len, ending) { cfg.len = len || 0; cfg.ending = ending || 'finish'; newRun(seed, m || 'bot'); },
    seek: function (kind, gap) { var n = 0; while (n++ < 20000) { var r = null; for (var i = 0; i < s.rowList.length; i++) if (s.rowList[i].kind === kind && s.rowList[i].d > s.dist) { r = s.rowList[i]; break; } if (r && r.d - s.dist < gap) break; update(1 / 60); } draw(); }, advance: function (sec) { var n = Math.round(sec * 60); for (var i = 0; i < n; i++) update(1 / 60); draw(); },
    info: function () { return { won: s.won, fell: s.fell, finishD: s.finishD, ending: s.ending, miss: s.coinMiss, mode: mode, dist: s.dist, coins: s.coinN, dead: s.dead, lane: s.lane, speed: s.speed, model: model.ready, score: C.score(s) }; }, act: act, look: function (c, h) { cfg.rnd = false; setColor(c, true); setHat(h, true); }, random: function () { randomLook(true); return { color: cfg.color, hat: cfg.hat }; }
  };
})();
