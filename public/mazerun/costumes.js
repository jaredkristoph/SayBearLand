/* Office hats and costumes, copied from the office (public/office.html, setCostume) so the runner wears exactly the same ones.
   MrCostumes.build(THREE, name, colorHex) returns a Group sized for the office head (radius 0.6), centred on the head. */
(function (root) {
  function build(T, name, color) {
    var cost = new T.Group();
    function M(c, r) { return new T.MeshStandardMaterial({ color: c, roughness: r == null ? .45 : r, metalness: 0 }); }
    function mesh(g, m, x, y, z, sh) { var o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = sh !== false; o.receiveShadow = true; return o; }
    function shade(c, f) { var o = new T.Color(c); o.multiplyScalar(f); return o; }
    var m2=M(shade(color,.78),.4),hood=function(){var h=mesh(new T.SphereGeometry(.6,24,18,0,Math.PI*2,0,Math.PI*.52),m2,0,.04,-.05);h.rotation.x=-.25;cost.add(h)};
    if(name==='cat'){hood();[-1,1].forEach(function(s){var e=mesh(new T.ConeGeometry(.2,.4,4),m2,s*.34,.62,0);e.rotation.z=-s*.25;cost.add(e)})}
    if(name==='bear'){hood();[-1,1].forEach(function(s){cost.add(mesh(new T.SphereGeometry(.2,14,10),m2,s*.4,.5,-.02))})}
    if(name==='duck'){var bk=mesh(new T.SphereGeometry(.3,16,12),M(0xffa31a,.4),0,-.08,.62);bk.scale.set(1,.45,.7);cost.add(bk);cost.add(mesh(new T.SphereGeometry(.14,10,8),M(0xffd166),0,.6,0))}
    if(name==='robot'){cost.add(mesh(new T.CylinderGeometry(.03,.03,.4,8),M(0xa9a3d6),0,.7,0));cost.add(mesh(new T.SphereGeometry(.1,12,10),new T.MeshStandardMaterial({color:0xff4d6d,emissive:0xff4d6d,emissiveIntensity:.9}),0,.95,0));[-1,1].forEach(function(s){cost.add(mesh(new T.BoxGeometry(.1,.28,.28),M(0xa9a3d6),s*.58,0,0))})}
    if(name==='crown'){cost.add(mesh(new T.CylinderGeometry(.34,.3,.22,5),M(0xffd166,.25),0,.64,0));[0,1,2,3,4].forEach(function(i){var a=i/5*Math.PI*2;cost.add(mesh(new T.ConeGeometry(.08,.18,6),M(0xffd166,.25),Math.sin(a)*.3,.84,Math.cos(a)*.3))})}
    var C=function(g,c,x,y,z,e){var o=mesh(g,e?new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.8,roughness:.3}):M(c,.5),x,y,z);cost.add(o);return o};
    var dome=function(c,y,r){return C(new T.SphereGeometry(r||.6,24,16,0,Math.PI*2,0,Math.PI*.5),c,0,y,0)};
    if(name==='cap'){dome(0xe84a5f,.2);C(new T.BoxGeometry(.64,.05,.44),0xc23a4d,0,.26,.64);C(new T.SphereGeometry(.07,8,6),0xffd166,0,.82,0)}
    if(name==='tophat'){C(new T.CylinderGeometry(.58,.58,.06,24),0x1b1535,0,.3,0);C(new T.CylinderGeometry(.34,.36,.62,20),0x1b1535,0,.62,0);C(new T.CylinderGeometry(.365,.365,.12,20),0xe84a5f,0,.4,0)}
    if(name==='wizard'){C(new T.CylinderGeometry(.74,.74,.05,24),0x5646c9,0,.28,0);var wc=C(new T.ConeGeometry(.5,1.05,20),0x6c5ce7,0,.84,0);wc.rotation.z=.12;C(new T.SphereGeometry(.09,10,8),0xffd166,.13,1.38,0,true);C(new T.TorusGeometry(.48,.04,8,24),0xffd166,0,.36,0).rotation.x=Math.PI/2}
    if(name==='cowboy'){var br=C(new T.CylinderGeometry(.82,.82,.05,28),0x9a6a33,0,.3,0);br.scale.set(1,1,.85);C(new T.CylinderGeometry(.34,.42,.42,20),0x9a6a33,0,.52,0);C(new T.CylinderGeometry(.43,.43,.08,20),0x3b2a18,0,.4,0)}
    if(name==='chef'){C(new T.CylinderGeometry(.42,.42,.4,20),0xffffff,0,.48,0);[[-.22,.88,0],[.22,.88,0],[0,.95,.1],[0,.9,-.14]].forEach(function(q){C(new T.SphereGeometry(.28,14,10),0xffffff,q[0],q[1],q[2])})}
    if(name==='party'){C(new T.ConeGeometry(.32,.8,16),0xff7eb6,0,.9,0);C(new T.TorusGeometry(.25,.035,8,16),0xffd166,0,.66,0).rotation.x=Math.PI/2;C(new T.TorusGeometry(.17,.035,8,16),0x3ee6c4,0,.92,0).rotation.x=Math.PI/2;C(new T.SphereGeometry(.1,10,8),0xffd166,0,1.32,0)}
    if(name==='beanie'){dome(0x3ee6c4,.18,.62);C(new T.CylinderGeometry(.63,.63,.16,24),0x1fb89a,0,.22,0);C(new T.SphereGeometry(.15,12,10),0xffffff,0,.84,0)}
    if(name==='propeller'){dome(0x4d8bff,.2);C(new T.CylinderGeometry(.03,.03,.22,8),0x2a2550,0,.9,0);C(new T.BoxGeometry(.95,.03,.14),0xff5d5d,0,1.02,0);C(new T.BoxGeometry(.14,.03,.95),0xffd166,0,1.03,0);C(new T.SphereGeometry(.06,8,6),0x2a2550,0,1.04,0)}
    if(name==='headphones'){var hb=C(new T.TorusGeometry(.62,.055,10,28,Math.PI),0x2a2550,0,0,0);[-1,1].forEach(function(sg){var cup=C(new T.CylinderGeometry(.22,.22,.16,18),0x15122e,sg*.62,0,0);cup.rotation.z=Math.PI/2;var rg=C(new T.CylinderGeometry(.14,.14,.18,18),0x3ee6c4,sg*.62,0,0);rg.rotation.z=Math.PI/2})}
    if(name==='viking'){dome(0x9aa0b5,.2);C(new T.TorusGeometry(.6,.04,8,24),0x6b7088,0,.22,0).rotation.x=Math.PI/2;[-1,1].forEach(function(sg){var h=C(new T.ConeGeometry(.12,.55,10),0xfff1d0,sg*.62,.55,0);h.rotation.z=-sg*.7})}
    if(name==='santa'){var px=0,py=.3,ang=[0,.28,.7,1.15],hs=[.4,.36,.34,.3],rd=[.58,.44,.3,.18,.05];
      for(var si=0;si<4;si++){var th2=ang[si],h2=hs[si],cxs=px-Math.sin(th2)*h2/2,cys=py+Math.cos(th2)*h2/2,sg=C(new T.CylinderGeometry(rd[si+1],rd[si],h2,20),0xd6282f,cxs,cys,0);sg.rotation.z=th2;px-=Math.sin(th2)*h2;py+=Math.cos(th2)*h2}
      C(new T.SphereGeometry(.15,14,10),0xffffff,px-.06,py-.06,0);
      var fb=C(new T.TorusGeometry(.6,.14,12,28),0xffffff,0,.28,0);fb.rotation.x=Math.PI/2;fb.scale.set(1,1,1.1)}
    if(name==='halo'){C(new T.TorusGeometry(.4,.05,10,28),0xffd166,0,.95,0,true).rotation.x=Math.PI/2}
    return cost;
  }
  root.MrCostumes = { build: build, NAMES: ['none', 'bear', 'cat', 'duck', 'robot', 'crown', 'cap', 'tophat', 'wizard', 'cowboy', 'chef', 'party', 'beanie', 'propeller', 'headphones', 'viking', 'halo', 'santa'] };
})(typeof self !== 'undefined' ? self : this);
