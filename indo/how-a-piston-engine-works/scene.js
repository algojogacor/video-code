// "Piston mobilmu berhenti 100 kali tiap detik" — cara kerja mesin piston.
// Semua gerak diturunkan dari satu sudut engkol theta(t) + rumus engkol-setang asli
// (langkah 86 mm, setang 139 mm). 1 unit scene = 43 mm (jari-jari engkol).
export function build(THREE, H, { scene, camera }) {
  const group = new THREE.Group();
  const D = 36.4;
  const { clamp01, lerp, easeOut, easeInOut, easeBack } = H;
  const PI = Math.PI, TAU = PI * 2;
  const R = 1, L = 139 / 43;              // engkol & setang, skala asli
  const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const win = (t, a, b, f = 0.18) => smooth(a, a + f, t) * (1 - smooth(b - f, b, t));
  const pop = (t, a, dur = 0.32) => (t < a ? 0 : easeBack((t - a) / dur));
  const rnd = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7 + 4.3) * 43758.5453; return v - Math.floor(v); };

  // ------------------------------------------------------------------ palet
  const C = {
    cream: 0xf4ead6, cut: 0xe4553a, jacket: 0x3fb4e6, steel: 0xc3ccd6, dark: 0x4a5668,
    navy: 0x24364f, yellow: 0xf7b52c, orange: 0xff7a1f, red: 0xd92b2b, floor: 0xa9d6f0,
    intake: 0x4fb2f0, exhaust: 0x8a8f98, teal: 0x1f9d8f,
  };

  // Peta pantulan studio (canvas equirect) supaya logam tidak terlihat seperti plastik abu.
  const envTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#b9def5');
    g.addColorStop(0.5, '#e9f4fb'); g.addColorStop(0.54, '#6f8ea6'); g.addColorStop(1, '#41566b');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#ffffff';
    for (const [px, w] of [[40, 46], [190, 26], [300, 60], [430, 22]]) x.fillRect(px, 28, w, 84);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const metal = (color, rough = 0.32, m = 0.75) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: m, envMap: envTex, envMapIntensity: 1.0 });
  const paint = (color, rough = 0.5) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, envMap: envTex, envMapIntensity: 0.35 });
  const mSteel = metal(C.steel), mPiston = metal(0xe3e8ee, 0.28, 0.6), mDark = metal(C.dark, 0.42, 0.6);
  const mWeb = metal(0x8796ab, 0.4, 0.55);
  const mGroove = paint(0x39424e, 0.7), mCream = paint(C.cream), mCut = paint(C.cut, 0.6);
  const mYellow = paint(C.yellow, 0.4), mOrange = paint(C.orange, 0.45);

  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = H.mesh(geo, mat, x, y, z); parent.add(m); return m; };
  const cylZ = (r, h, seg = 40) => new THREE.CylinderGeometry(r, r, h, seg).rotateX(PI / 2);
  const extrude = (shape, depth, bevel = 0) => new THREE.ExtrudeGeometry(shape,
    { depth, curveSegments: 28, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  const poly = (pts) => { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); s.closePath(); return s; };
  const rrect = (w, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  };

  // ------------------------------------------------------- kinematika engkol
  const pinY = (th) => Math.cos(th) * R + Math.sqrt(L * L - Math.sin(th) ** 2);
  const dPin = (th) => -(Math.sin(th) + Math.sin(th) * Math.cos(th) / Math.sqrt(L * L - Math.sin(th) ** 2));
  const KMH = 0.043 * (3000 / 60) * TAU * 3.6;            // |dy/dtheta| -> km/jam di 3.000 RPM
  const CROWN = 0.62;                                      // pin ke puncak piston
  const HEAD = L + R + CROWN + 0.24;                       // dasar kepala silinder
  const phase = (th) => ((th % (4 * PI)) + 4 * PI) % (4 * PI); // 0 = TMA pembakaran
  const stopK = (th) => { const u = th / PI; return clamp01(1 - Math.abs(u - Math.round(u)) / 0.17); };

  // theta(t) dalam satuan PI, potongan monoton: poros TIDAK PERNAH diam.
  // Tiap segmen: [t0, t1, theta0, theta1, kecepatan awal/akhir relatif]
  const TH = [
    [0.0, 3.25, 0.1, 6.0, 1, 1],        // hook: berhenti berulang
    [3.25, 5.3, 0.0, 9.0, 1, 1],         // mobil
    [5.3, 9.75, 2.95, 5.4, 1, 1],        // TMA lalu TMB, pas "berhenti dulu"
    [9.75, 14.15, 3.7, 5.0, 1, 1],       // spidometer: 0 -> 50 (pas diucapkan) -> 0
    [14.15, 17.55, 3.78, 4.86, 1, 1],// busi menyala, gas mendorong
    [17.55, 20.6, 4.1, 7.3, 1, 1],      // setang -> putaran
    [20.6, 24.0, 2.02, 4.97, 1.7, 0.4], // isap, kompresi, lalu tenaga ditahan; buang menyambung di beat berikut
    [24.0, 28.15, 5.0, 12.0, 1, 1],     // roda gila
    [28.15, 32.3, 0.0, 7.6, 1, 1],       // empat silinder
    [32.3, D, 0.8, 8.1, 1, 1], // payoff, menyambung ke sudut awal hook
  ];
  const theta = (t) => {
    let s = TH[0]; for (const k of TH) if (t >= k[0]) s = k;
    const u = clamp01((t - s[0]) / (s[1] - s[0])), d = s[3] - s[2];
    const h = (u * u * u - 2 * u * u + u) * s[4] + (-2 * u * u * u + 3 * u * u) + (u * u * u - u * u) * s[5];
    return (s[2] + d * h) * PI;
  };

  // --------------------------------------------------------------- panggung
  const HORIZON = 0xcfeafa;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 p; void main(){ float k=smoothstep(-0.02,0.55,normalize(p).y);
      gl_FragColor=vec4(mix(vec3(0.62,0.82,0.95),vec3(0.16,0.47,0.80),k),1.0);
      #include <colorspace_fragment>
    }`,
  }));
  group.add(sky);
  scene.fog = new THREE.Fog(HORIZON, 30, 85);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(88, 64), new THREE.MeshStandardMaterial({ color: C.floor, roughness: 0.95 }));
  floor.rotation.x = -PI / 2; floor.receiveShadow = true; group.add(floor);
  const podium = new THREE.Group(); group.add(podium);
  add(podium, new THREE.CylinderGeometry(4.5, 4.7, 0.24, 72), paint(0xd5e6f0, 0.85), 0, 0.12, 0).castShadow = false;
  add(podium, new THREE.TorusGeometry(4.6, 0.05, 10, 90).rotateX(PI / 2), mYellow, 0, 0.14, 0);

  // ----------------------------------------------- unit piston + setang + engkol
  const rodGeo = (() => {
    const s = new THREE.Shape();                            // siluet setang, big end di y=0
    const a = 0.40, b = 0.25, rb = 0.56, rs = 0.34;
    s.absarc(0, 0, rb, PI / 2 + a, PI / 2 - a + TAU, false);
    s.lineTo(b * 0.62, L - rs * 0.9);
    s.absarc(0, L, rs, -PI / 2 + 0.5, PI * 1.5 - 0.5, false);
    s.closePath();
    const h1 = new THREE.Path(); h1.absarc(0, 0, 0.36, 0, TAU, true); s.holes.push(h1);
    const h2 = new THREE.Path(); h2.absarc(0, L, 0.17, 0, TAU, true); s.holes.push(h2);
    const g = extrude(s, 0.26, 0.03); g.translate(0, 0, -0.13); return g;
  })();
  const rodInset = (() => { const g = extrude(poly([[-0.115, 0.72], [0.115, 0.72], [0.075, L - 0.5], [-0.075, L - 0.5]]), 0.02); g.translate(0, 0, 0.155); return g; })();
  const webGeo = (() => {                                   // pipi engkol + bobot imbang; pin di +y
    const s = new THREE.Shape();
    s.absarc(0, R, 0.46, 0.15, PI - 0.15, false);
    s.lineTo(-0.52, 0.05); s.lineTo(-1.02, -0.28);
    s.absarc(0, 0, 1.3, PI + 0.42, TAU - 0.42, false);
    s.lineTo(1.02, -0.28); s.lineTo(0.52, 0.05); s.closePath();
    return extrude(s, 0.26, 0.03);
  })();
  const crownGeo = new THREE.LatheGeometry([[0, 0.60], [0.70, 0.60], [0.78, 0.62], [0.95, 0.62], [0.985, 0.59], [0.985, 0.08], [0.80, 0.08], [0.78, 0.3], [0, 0.3]]
    .map(p => new THREE.Vector2(...p)), 56);
  const ringGeo = new THREE.TorusGeometry(0.975, 0.026, 8, 64).rotateX(PI / 2);

  function makePiston(skirtMat = mPiston) {
    const g = new THREE.Group();
    add(g, crownGeo, skirtMat);
    for (const y of [0.50, 0.38, 0.26]) add(g, ringGeo, mGroove, 0, y, 0);
    for (const s of [0, PI]) {                              // rok piston kiri/kanan, depan terbuka
      const sk = new THREE.CylinderGeometry(0.98, 0.94, 0.62, 24, 1, true, PI / 2 - 0.72 + s, 1.44);
      const m = skirtMat.clone(); m.side = THREE.DoubleSide; add(g, sk, m, 0, -0.2, 0);
    }
    add(g, cylZ(0.165, 1.3, 24), mDark);
    return g;
  }
  function makeUnit({ frontWeb = false, rodMat = mSteel.clone() } = {}) {
    const g = new THREE.Group();
    const piston = makePiston(mPiston.clone()); g.add(piston);
    const rod = new THREE.Group(); g.add(rod);
    add(rod, rodGeo, rodMat); add(rod, rodInset, mDark);
    for (const s of [-1, 1]) add(rod, cylZ(0.075, 0.36, 12), mDark, s * 0.46, 0, 0).visible = !frontWeb;
    const crank = new THREE.Group(); g.add(crank);
    add(crank, webGeo, mWeb, 0, 0, -0.52);
    if (frontWeb) add(crank, webGeo, mWeb, 0, 0, 0.26);
    const pin = add(crank, cylZ(0.345, 0.62), mOrange, 0, R, -0.02);
    return {
      g, piston, rod, crank, pin, rodMat,
      set(th) {                                              // engkol searah jarum jam dari depan
        const px = Math.sin(th) * R, py = Math.cos(th) * R, y = pinY(th);
        piston.position.y = y; rod.position.set(px, py, 0);
        rod.rotation.z = Math.atan2(px, y - py); crank.rotation.z = -th;
      },
    };
  }

  // Roda gila: piringan besi, gigi starter, garis penanda putaran
  function makeFlywheel(r = 2.75, th = 0.55) {
    const g = new THREE.Group();
    const s = new THREE.Shape(); s.absarc(0, 0, r, 0, TAU, false);
    for (let i = 0; i < 6; i++) { const h = new THREE.Path(), a = i * TAU / 6; h.absarc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.13, 0, TAU, true); s.holes.push(h); }
    const geo = extrude(s, th, 0.04); geo.translate(0, 0, -th / 2); add(g, geo, mYellow);
    for (const z of [-1, 1]) add(g, cylZ(r * 0.27, 0.12), mDark, 0, 0, z * (th / 2 + 0.06));
    for (const z of [-1, 1]) add(g, new THREE.TorusGeometry(r * 0.86, 0.045, 8, 80), mOrange, 0, 0, z * (th / 2 + 0.04));
    const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.13, th * 0.6), mDark, 72);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; q.setFromAxisAngle(ax, a); m.compose(new THREE.Vector3(Math.cos(a) * (r + 0.05), Math.sin(a) * (r + 0.05), 0), q, new THREE.Vector3(1, 1, 1)); teeth.setMatrixAt(i, m); }
    teeth.castShadow = true; g.add(teeth);
    for (let i = 0; i < 6; i++) for (const z of [-1, 1]) add(g, cylZ(0.075, 0.1, 12), mSteel, Math.cos((i + 0.5) * TAU / 6) * r * 0.2, Math.sin((i + 0.5) * TAU / 6) * r * 0.2, z * (th / 2 + 0.14));
    return g;
  }

  // ------------------------------------------------ mesin utama (potongan melintang)
  const Y0 = 3.35;                                          // tinggi poros dari lantai
  const main = new THREE.Group(); main.position.y = Y0; group.add(main);
  const unit = makeUnit(); main.add(unit.g);
  add(unit.crank, cylZ(0.44, 2.3), mSteel, 0, 0, -1.66);     // jurnal utama ke belakang
  add(unit.crank, cylZ(0.2, 0.06), mYellow, 0, 0, -0.2);
  const fly = makeFlywheel(); fly.position.z = -2.65; main.add(fly);

  const housing = new THREE.Group(); main.add(housing);
  const DEPTH = 1.5, BORE = 1.03, W = 1.78;
  {
    // blok silinder: penampang XZ dengan lubang setengah lingkaran, ditarik ke atas
    const s = new THREE.Shape();
    s.moveTo(-W, 0); s.lineTo(-BORE, 0); s.absarc(0, 0, BORE, PI, 0, true); s.lineTo(W, 0);
    s.lineTo(W, DEPTH); s.lineTo(-W, DEPTH); s.closePath();
    const h = HEAD - 2.05, g = extrude(s, h); g.rotateX(-PI / 2); // y bentuk -> -z, depth -> +y
    add(housing, g, mCream, 0, 2.05, 0);
    const liner = new THREE.CylinderGeometry(BORE - 0.005, BORE - 0.005, h, 48, 1, true, PI / 2, PI);
    const lm = metal(0x8f9dac, 0.4, 0.45); lm.side = THREE.DoubleSide; add(housing, liner, lm, 0, 2.05 + h / 2, 0).castShadow = false;
    for (const sx of [-1, 1]) {                             // muka potongan merah + jaket air biru
      add(housing, new THREE.BoxGeometry(W - BORE, h - 0.02, 0.05), mCut, sx * (W + BORE) / 2, 2.05 + h / 2, 0.02);
      add(housing, new THREE.BoxGeometry(0.06, h - 0.02, 0.07), mSteel, sx * (BORE + 0.03), 2.05 + h / 2, 0.02);
      const j = extrude(rrect(0.27, 1.75, 0.12), 0.03); add(housing, j, paint(C.jacket, 0.25), sx * 1.43, HEAD - 1.2, 0.035);
    }
    // bak engkol
    const top = 2.08, y1 = Math.sqrt(1.78 ** 2 - BORE ** 2), a1 = Math.atan2(y1, BORE);
    const k = new THREE.Shape();
    k.moveTo(-BORE, top); k.lineTo(-BORE, y1); k.absarc(0, 0, 1.78, PI - a1, a1 + TAU, false);
    k.lineTo(BORE, top); k.lineTo(2.3, top); k.lineTo(2.3, -1.45); k.quadraticCurveTo(2.3, -2.2, 1.6, -2.2);
    k.lineTo(-1.6, -2.2); k.quadraticCurveTo(-2.3, -2.2, -2.3, -1.45); k.lineTo(-2.3, top); k.closePath();
    const kg = extrude(k, DEPTH); kg.translate(0, 0, -DEPTH); add(housing, kg, mCream);
    const kf = extrude(k, 0.05); add(housing, kf, mCut, 0, 0, 0);
    add(housing, new THREE.BoxGeometry(4.5, 4.25, 0.12), paint(0x2f5d73, 0.8), 0, -0.05, -DEPTH - 0.04);
    for (const sx of [-1, 1]) for (const y of [1.75, -1.75]) add(housing, cylZ(0.13, 0.1, 6), mSteel, sx * 2.03, y, 0.09);
    // kaki dudukan
    for (const sx of [-1, 1]) {
      add(main, new THREE.BoxGeometry(0.55, 1.35, 0.9), paint(C.navy, 0.6), sx * 1.7, -2.65, -0.75);
      add(main, new THREE.BoxGeometry(1.1, 0.2, 1.5), paint(C.navy, 0.6), sx * 1.8, -3.05, -0.75);
    }
  }
  // kepala silinder: saluran isap (kiri) & buang (kanan) terpotong jelas
  const HT = 1.95;
  {
    const lower = (sx) => { const s = new THREE.Shape(); s.moveTo(sx * W, 0); s.lineTo(sx * 0.86, 0); s.lineTo(sx * 0.86, 0.12); s.quadraticCurveTo(sx * 0.92, 0.5, sx * W, 0.62); s.closePath(); return s; };
    const mid = new THREE.Shape();
    mid.moveTo(-0.16, 0); mid.lineTo(0.16, 0); mid.lineTo(0.2, 0.25); mid.quadraticCurveTo(0.35, 1.05, W, 1.18);
    mid.lineTo(W, HT); mid.lineTo(-W, HT); mid.lineTo(-W, 1.18); mid.quadraticCurveTo(-0.35, 1.05, -0.2, 0.25); mid.closePath();
    for (const s of [lower(-1), mid, lower(1)]) {
      const g = extrude(s, DEPTH); g.translate(0, 0, -DEPTH); add(housing, g, mCream, 0, HEAD, 0);
      add(housing, extrude(s, 0.05), mCut, 0, HEAD, 0);
    }
    add(housing, new THREE.BoxGeometry(W, 1.3, 0.1), paint(0x2c7fb8, 0.7), -W / 2, HEAD + 0.65, -0.95);
    add(housing, new THREE.BoxGeometry(W, 1.3, 0.1), paint(0x6d5a52, 0.8), W / 2, HEAD + 0.65, -0.95);
    // pipa masuk & buang
    for (const sx of [-1, 1]) {
      const crv = new THREE.CatmullRomCurve3([[W, 0.9], [2.3, 0.95], [2.85, sx < 0 ? 1.35 : 0.55], [3.0, sx < 0 ? 2.3 : -0.6]].map(p => new THREE.Vector3(sx * p[0], HEAD + p[1], -0.5)));
      add(housing, new THREE.TubeGeometry(crv, 30, 0.34, 20), sx < 0 ? paint(C.intake, 0.4) : metal(0x9a8f88, 0.4, 0.6));
      add(housing, new THREE.CylinderGeometry(0.5, 0.5, 0.14, 24).rotateZ(PI / 2), mDark, sx * (W + 0.1), HEAD + 0.9, -0.5);
    }
  }
  // klep, per, nok
  const valves = [-1, 1].map((sx) => {
    const g = new THREE.Group(); g.position.set(sx * 0.51, HEAD, 0.02); main.add(g);
    const m = metal(sx < 0 ? 0x9cc7e8 : 0xd8b8a0, 0.3, 0.6);
    add(g, new THREE.LatheGeometry([[0, 0], [0.33, 0], [0.33, 0.06], [0.14, 0.2], [0.07, 0.42], [0.07, 2.55], [0, 2.55]].map(p => new THREE.Vector2(...p)), 28), m);
    add(g, new THREE.CylinderGeometry(0.26, 0.26, 0.09, 24), mDark, 0, 2.5, 0);
    const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU * 5; pts.push(new THREE.Vector3(Math.cos(a) * 0.19, i / 90, Math.sin(a) * 0.19)); }
    const spring = add(main, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.035, 6), mSteel, sx * 0.51, HEAD + HT, 0.02);
    const cam = new THREE.Group(); cam.position.set(sx * 0.51, HEAD + 2.92, 0.02); main.add(cam);
    const e = new THREE.Shape(); e.absarc(0, 0, 0.36, 0.35, PI - 0.35, false); e.lineTo(-0.13, -0.56); e.absarc(0, -0.5, 0.14, PI + 0.4, TAU - 0.4, false); e.closePath();
    const eg = extrude(e, 0.34, 0.02); eg.translate(0, 0, -0.17); add(cam, eg, mYellow);
    add(cam, cylZ(0.13, 0.5, 20), mDark, 0, 0, 0.02);
    return { g, spring, cam, sx };
  });
  // busi
  const plug = new THREE.Group(); plug.position.set(0, HEAD, 0.05); main.add(plug);
  add(plug, new THREE.CylinderGeometry(0.11, 0.09, 0.7, 20), mSteel, 0, 0.33, 0);
  add(plug, new THREE.CylinderGeometry(0.17, 0.17, 0.22, 6), mDark, 0, 0.8, 0);
  add(plug, new THREE.CylinderGeometry(0.09, 0.13, 0.85, 20), paint(0xffffff, 0.25), 0, 1.33, 0);
  add(plug, new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), mDark, 0, -0.05, 0);
  const spark = new THREE.Group(); spark.position.set(0, -0.1, 0.2); plug.add(spark);
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.62, 4), H.flat(i % 2 ? 0xffffff : 0x9fe4ff)); const a = i / 8 * TAU; m.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0); m.rotation.z = a - PI / 2; spark.add(m); }

  // ---------------------------------------- gas: butiran + volume warna + bola api
  const NP = 90;
  const gasMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const gas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.062, 12, 10), gasMat, NP); gas.frustumCulled = false; main.add(gas);
  const NF = 26;
  const flowIn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ color: 0x2f9bec }), NF);
  const flowOut = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 12, 10), new THREE.MeshBasicMaterial({ color: 0x666c76 }), NF);
  flowIn.frustumCulled = flowOut.frustumCulled = false; main.add(flowIn, flowOut);
  const vol = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1, 40, 1, false), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
  main.add(vol);
  const blobGeo = new THREE.SphereGeometry(1, 18, 14);
  function makeFlame() {                                     // gumpalan api 3 lapis di ruang satuan [-1,1]
    const g = new THREE.Group();
    [[0xff5312, 15, 0.70, 0.36], [0xffa21c, 12, 0.52, 0.32], [0xfff1a6, 8, 0.30, 0.27]].forEach(([col, n, spread, r], i) => {
      const m = new THREE.InstancedMesh(blobGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, depthTest: true }), n);
      const o = new THREE.Matrix4();
      for (let k = 0; k < n; k++) {
        const a = k * 2.39996 + i, q = Math.sqrt((k + 0.5) / n), s = r * (0.75 + 0.5 * rnd(k, 50 + i));
        o.makeScale(s, s * 1.15, s); o.setPosition(Math.cos(a) * q * spread, (rnd(k, 60 + i) * 2 - 1) * spread * 0.95 + 0.06 * (2 - i), Math.sin(a) * q * spread);
        m.setMatrixAt(k, o);
      }
      m.frustumCulled = false; m.renderOrder = 2 + i; g.add(m);
    });
    return g;
  }
  const flame = makeFlame(); main.add(flame);
  const fireLight = new THREE.PointLight(0xff8a2a, 0, 9, 1.6); fireLight.position.set(0, HEAD - 0.6, 1.6); main.add(fireLight);
  const mtx = new THREE.Matrix4(), qI = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const portIn = new THREE.CatmullRomCurve3([[-2.9, 1.7], [-2.3, 0.95], [-1.4, 0.88], [-0.75, 0.6], [-0.62, 0.05], [-0.75, -0.5]].map(p => new THREE.Vector3(p[0], HEAD + p[1], 0)));
  const portOut = new THREE.CatmullRomCurve3([[0.6, -0.5], [0.55, 0.05], [0.7, 0.6], [1.4, 0.88], [2.3, 0.95], [3.2, 1.05]].map(p => new THREE.Vector3(p[0], HEAD + p[1], 0)));
  const colA = new THREE.Color(), colB = new THREE.Color();

  function setGas(th, t) {
    const f = phase(th) / PI, st = Math.floor(f), u = f - st;   // 0 tenaga,1 buang,2 isap,3 kompresi
    const y0 = unit.piston.position.y + CROWN + 0.03, h = HEAD - y0 - 0.02;
    const fill = st === 2 ? smooth(0, 0.75, u) : st === 1 ? 1 - smooth(0.25, 1, u) : 1;
    for (let i = 0; i < NP; i++) {
      const a = rnd(i, 1) * TAU + Math.sin(t * 2.1 + i) * 0.16, r = Math.sqrt(rnd(i, 2)) * 0.88;
      const yy = (rnd(i, 3) + 0.05 * Math.sin(t * (3 + rnd(i, 4) * 3) + i * 1.7));
      v3.set(Math.cos(a) * r, y0 + 0.06 + clamp01(yy) * Math.max(0.02, h - 0.12), Math.sin(a) * r);
      s3.setScalar(rnd(i, 5) < fill ? 0.75 + rnd(i, 6) * 0.6 : 0.0001);
      gas.setMatrixAt(i, mtx.compose(v3, qI, s3));
    }
    gas.instanceMatrix.needsUpdate = true;
    if (st === 0) { colA.set(0xffd23a); colB.set(0xe8502a); colA.lerp(colB, u); }
    else if (st === 1) colA.set(0x6d727c);
    else if (st === 2) colA.set(0x2f9bec);
    else { colA.set(0x2f9bec); colB.set(0xf08a2c); colA.lerp(colB, u * u); }
    gasMat.color.copy(colA);
    vol.material.color.copy(colA); vol.material.opacity = 0.16 + 0.26 * fill;
    vol.position.y = y0 + h / 2; vol.scale.y = Math.max(0.05, h);
    // api: membesar cepat setelah TMA lalu memudar sepanjang langkah tenaga
    const burn = st === 0 ? smooth(0, 0.07, u) * (1 - smooth(0.42, 0.92, u)) : 0;
    flame.visible = burn > 0.01;
    if (flame.visible) {
      const w = 0.97 * (0.55 + 0.45 * smooth(0, 0.16, u)), hh = Math.min(h, 1.5) * 0.52;
      flame.position.set(0, HEAD - hh - 0.02, 0);
      flame.children.forEach((m, i) => {
        const k = 1 + 0.06 * Math.sin(t * 31 + i * 2.1);
        m.scale.set(w * k, hh * (2 - k), w * k); m.rotation.y = t * (1.5 + i) * (i % 2 ? 1 : -1); m.material.opacity = burn * [0.82, 0.92, 1][i];
      });
    }
    fireLight.intensity = burn * 9;
    spark.scale.setScalar(st === 3 && u > 0.93 ? (u - 0.93) / 0.07 : st === 0 && u < 0.08 ? 1 - u / 0.08 : 0.0001);
    spark.rotation.z = t * 9;
    // klep & nok
    const lift = [st === 2 ? Math.sin(PI * u) : 0, st === 1 ? Math.sin(PI * u) : 0];
    valves.forEach((v, i) => {
      const l = lift[i] * 0.3;
      v.g.position.y = HEAD - l; v.spring.scale.y = 0.5 - l;
      v.cam.rotation.z = -(phase(th) - (i ? 1.5 : 2.5) * PI) / 2;
    });
    // aliran di saluran
    [[flowIn, portIn, lift[0]], [flowOut, portOut, lift[1]]].forEach(([m, c, k]) => {
      m.visible = k > 0.05;
      for (let i = 0; i < NF; i++) {
        const p = (i / NF + t * 1.1) % 1; c.getPoint(p, v3);
        v3.y += (rnd(i, 7) - 0.5) * 0.26; v3.x += (rnd(i, 8) - 0.5) * 0.1; v3.z = -0.15 + rnd(i, 9) * 0.3;
        s3.setScalar(Math.max(0.0001, k * Math.sin(PI * p) * 1.2)); m.setMatrixAt(i, mtx.compose(v3, qI, s3));
      }
      m.instanceMatrix.needsUpdate = true;
    });
  }
  function setMain(th, t) { unit.set(th); fly.rotation.z = -th; setGas(th, t); }

  // ------------------------------------------------------- anotasi di dunia
  const glow = (color, op = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, depthWrite: false });
  function arrow(color, len = 1.1, w = 0.2) {                // panah datar menunjuk +y dengan outline
    const g = new THREE.Group();
    const mk = (o, c, ro) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(poly([[-w - o, -o], [w + o, -o], [w + o, len - o * 0.2], [w * 2.3 + o * 2.2, len - o * 0.2], [0, len + w * 2.9 + o * 1.7], [-w * 2.3 - o * 2.2, len - o * 0.2], [-w - o, len - o * 0.2]])), glow(c));
      m.renderOrder = ro; g.add(m);
    };
    mk(0.07, 0xffffff, 20); mk(0, color, 21); return g;
  }
  const pushArrow = arrow(C.orange, 0.8, 0.17); main.add(pushArrow);
  const dirArrow = arrow(C.teal, 0.9, 0.16); main.add(dirArrow);
  // panah lingkar poros: ekor pita yang menyusut di belakang kepala panah
  const spin = new THREE.Group(); main.add(spin);
  {
    const ribbon = (r, w0, c, ro) => {
      const n = 60, span = PI * 1.35, pos = [], idx = [];
      for (let i = 0; i <= n; i++) { const k = i / n, a = k * span, w = w0 * (0.15 + 0.85 * (1 - k)); pos.push(Math.cos(a) * (r + w), Math.sin(a) * (r + w), 0, Math.cos(a) * (r - w), Math.sin(a) * (r - w), 0); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, glow(c)); m.material.side = THREE.DoubleSide; m.renderOrder = ro; spin.add(m);
    };
    ribbon(1.95, 0.24, 0xffffff, 18); ribbon(1.95, 0.17, C.yellow, 19);
    for (const [o, c, ro] of [[0.09, 0xffffff, 18], [0, C.yellow, 19]]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(poly([[1.95 - 0.44 - o * 1.6, 0.04 + o * 0.6], [1.95 + 0.44 + o * 1.6, 0.04 + o * 0.6], [1.95, -0.66 - o * 1.4]])), glow(c)); m.renderOrder = ro; spin.add(m); }
  }
  // garis titik mati atas/bawah (tinggi puncak piston)
  const deadLines = [L + R, L - R].map((y, i) => {
    const g = new THREE.Group(); g.position.set(0, y + CROWN, 0); main.add(g);
    for (let k = 0; k < 9; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.075), glow(C.red)); m.position.set(-1.72 + k * 0.43, 0, 1.05); m.renderOrder = 15; g.add(m); }
    const l = H.label(i ? 'BAWAH' : 'ATAS', { size: 60, bg: 'rgba(217,43,43,0.95)', scale: 1.0 });
    l.position.set(-2.3, 0.02, 1.1); l.renderOrder = 16; g.add(l); return g;
  });
  // rambu STOP segi delapan
  const stopSign = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 320; const x = c.getContext('2d');
    const oct = (r, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 8; i++) { const a = PI / 8 + i * PI / 4; x.lineTo(160 + Math.cos(a) * r, 160 + Math.sin(a) * r); } x.closePath(); x.fill(); };
    oct(156, '#ffffff'); oct(140, '#d92b2b');
    x.fillStyle = '#fff'; x.font = '900 104px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STOP', 160, 168);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.renderOrder = 30; return s;
  })();
  main.add(stopSign);
  // garis kecepatan di samping piston
  const streaks = []; for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 1), glow(0xffffff, 0.8)); m.renderOrder = 12; main.add(m); streaks.push(m); }

  // energi roda gila -> piston
  const NE = 34;
  const energy = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff27a, depthTest: false, transparent: true }), NE);
  energy.renderOrder = 14; energy.frustumCulled = false; main.add(energy);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, HEAD - 2.05, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.28, roughness: 0.05, envMap: envTex, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.y = 2.05 + (HEAD - 2.05) / 2; main.add(glass);
  const glassTop = add(main, new THREE.CylinderGeometry(1.2, 1.2, 0.16, 48), mSteel, 0, HEAD + 0.08, 0);

  // -------------------------------------------------------- empat silinder
  const FIRE = [0, 3, 1, 2];                                // silinder 1,2,3,4 -> urutan 1-3-4-2
  function makeFour(big) {
    const g = new THREE.Group(), SP = 2.3, units = [];
    for (let i = 0; i < 4; i++) {
      const u = makeUnit({ frontWeb: true }); u.g.position.z = (1.5 - i) * SP; g.add(u.g);
      const f = makeFlame(); u.g.add(f);
      const j = add(u.g, cylZ(0.44, SP - 1.0), mSteel, 0, 0, -SP / 2);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, HEAD - 2.2, 40, 1, true), glass.material); gl.position.y = 2.2 + (HEAD - 2.2) / 2; gl.renderOrder = 6; u.g.add(gl);
      add(u.g, new THREE.TorusGeometry(1.06, 0.06, 8, 48).rotateX(PI / 2), mCream, 0, 2.2, 0);
      const cap = add(u.g, new THREE.CylinderGeometry(1.14, 1.14, 0.2, 48), mCream, 0, HEAD + 0.12, 0);
      add(u.g, new THREE.CylinderGeometry(0.12, 0.12, 0.7, 16), paint(0xffffff, 0.3), 0, HEAD + 0.55, 0);
      let tag = null;
      if (big) { tag = [0, 1].map(on => { const l = H.label(String(i + 1), { size: 80, bg: on ? 'rgba(255,106,20,1)' : 'rgba(36,54,79,0.9)', scale: 1.5 }); l.userData.b = l.scale.clone(); l.position.set(0, HEAD + 1.5, 0); u.g.add(l); return l; }); }
      units.push({ ...u, f, tag, j, cap });
    }
    const fw = makeFlywheel(2.3, 0.5); fw.position.z = -1.5 * SP - 1.75; g.add(fw);
    return {
      g, fw, units,
      set(th, t) {
        fw.rotation.z = -th;
        units.forEach((u, i) => {
          const a = th - FIRE[i] * PI; u.set(a);
          const f = phase(a) / PI, on = f < 1, top = HEAD - (u.piston.position.y + CROWN);
          const b = on ? smooth(0, 0.08, f) * (1 - smooth(0.6, 1, f)) : 0;
          u.f.visible = b > 0.01; const hh = Math.max(0.1, Math.min(top, 1.7) * 0.52);
          u.f.position.y = HEAD - hh;
          u.f.children.forEach((m, k) => { const w = 0.97 * (1 + 0.05 * Math.sin(t * 30 + k * 2 + i)); m.scale.set(w, hh, w); m.rotation.y = t * 2 + k; m.material.opacity = b * [0.8, 0.9, 1][k]; });
          if (u.tag) { u.tag[1].visible = on; u.tag[0].visible = !on; const s = on ? 1.15 + 0.35 * (1 - smooth(0, 0.35, f)) : 1; u.tag[1].scale.copy(u.tag[1].userData.b).multiplyScalar(s); u.tag[0].scale.copy(u.tag[0].userData.b); }
        });
      },
    };
  }
  const four = makeFour(true); four.g.position.y = 2.9; four.g.rotation.y = -0.74; group.add(four.g);
add(four.g, cylZ(0.44, 1.0), mSteel, 0, 0, 4.4);
  add(four.g, cylZ(0.85, 0.3), mCut, 0, 0, 5.0); add(four.g, cylZ(0.5, 0.36), mCream, 0, 0, 5.0);
  for (const z of [-4.35, 4.45]) {                          // dudukan bantalan ramping
    add(four.g, new THREE.BoxGeometry(0.62, 2.45, 0.26), paint(C.navy, 0.6), 0, -1.35, z);
    add(four.g, cylZ(0.6, 0.27), paint(C.navy, 0.6), 0, 0, z);
    add(four.g, new THREE.BoxGeometry(1.7, 0.2, 0.8), paint(C.navy, 0.6), 0, -2.56, z);
  }

  // ------------------------------------------------------------------ mobil
  const road = new THREE.Group(); group.add(road);
  add(road, new THREE.BoxGeometry(80, 0.1, 6.4), paint(0x56616e, 0.95), 0, 0.02, 0).castShadow = false;
  for (const z of [-3.0, 3.0]) add(road, new THREE.BoxGeometry(80, 0.02, 0.14), paint(0xffffff, 0.9), 0, 0.085, z).castShadow = false;
  const grass = add(road, new THREE.BoxGeometry(160, 0.06, 60), paint(0x8ccf7e, 1), 0, 0.0, -10); grass.castShadow = false;
  const scroll = [];
  for (let i = 0; i < 12; i++) { const d = add(road, new THREE.BoxGeometry(1.7, 0.02, 0.16), paint(0xffffff, 0.9), 0, 0.085, 2.1); d.castShadow = false; scroll.push([d, i * 3.6, 43.2, 1]); }
  for (let i = 0; i < 9; i++) {
    const tr = new THREE.Group(), s = 0.9 + rnd(i, 11) * 0.7; tr.position.z = -5.4 - rnd(i, 12) * 7; tr.scale.setScalar(s); road.add(tr);
    add(tr, new THREE.CylinderGeometry(0.16, 0.22, 1.5, 10), paint(0x8a6240, 0.9), 0, 0.75, 0);
    for (const [y, r] of [[1.9, 1.0], [2.8, 0.78], [3.5, 0.5]]) add(tr, new THREE.IcosahedronGeometry(r, 2), paint(rnd(i, 13) > 0.5 ? 0x4aa564 : 0x5fb86a, 0.95), (rnd(i, y) - 0.5) * 0.3, y, 0);
    scroll.push([tr, i * 5, 45, 1]);
  }
  for (let i = 0; i < 6; i++) { const h = add(road, new THREE.SphereGeometry(7 + rnd(i, 20) * 4, 28, 16), paint(0x79c08a, 1), 0, -4.4, -26 - rnd(i, 21) * 8); h.castShadow = false; scroll.push([h, i * 15, 90, 0.25]); }

  for (let i = 0; i < 14; i++) {                             // semak depan: parallax cepat
    const b = new THREE.Group(); b.position.z = 4.6 + rnd(i, 70) * 3.4; road.add(b);
    for (let k = 0; k < 3; k++) add(b, new THREE.IcosahedronGeometry(0.34 + 0.2 * rnd(i, 71 + k), 2), paint([0x58b368, 0x46a05a, 0x74c57c][k], 0.95), (k - 1) * 0.42, 0.22, rnd(i, 75 + k) * 0.3);
    if (i % 2) for (let k = 0; k < 4; k++) add(b, new THREE.SphereGeometry(0.09, 10, 8), paint(k % 2 ? 0xffd34d : 0xffffff, 0.8), (rnd(i, 80 + k) - 0.5) * 1.1, 0.6 + rnd(i, 85 + k) * 0.14, 0.25);
    scroll.push([b, i * 2.7 + rnd(i, 90), 37.8, 1]);
  }
  for (let i = 0; i < 5; i++) {                              // awan
    const cl = new THREE.Group(), y = 9.5 + rnd(i, 91) * 7; cl.position.set(0, y, -24); road.add(cl);
    for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(1.1 + rnd(i, 92 + k) * 0.7, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x9fc4dd, emissiveIntensity: 0.35, fog: false })); p.position.set((k - 1.5) * 1.35, rnd(i, 97 + k) * 0.6, 0); p.scale.y = 0.72; cl.add(p); }
    scroll.push([cl, i * 9 + 3, 45, 0.12]);
  }

  const car = new THREE.Group(); group.add(car);
  const wheels = [];
  {
    const mBody = paint(0x18a999, 0.28); mBody.envMapIntensity = 0.7;
    // bodi hatchback, menghadap +x; ruang mesin depan sengaja dipotong terbuka
    const b = new THREE.Shape();
    b.moveTo(-3.35, 0.55); b.lineTo(-2.95, 0.55); b.absarc(-2.1, 0.55, 0.82, PI, 0, true); b.lineTo(1.2, 0.55);
    b.lineTo(1.2, 1.72); b.lineTo(0.95, 1.85); b.lineTo(-3.05, 1.95); b.quadraticCurveTo(-3.5, 1.7, -3.45, 1.0); b.closePath();
    const bg = extrude(b, 2.5, 0.1); bg.translate(0, 0, -1.25); add(car, bg, mBody);
    const n = new THREE.Shape();                            // hidung + lengkung roda depan, sisi jauh
    n.moveTo(1.2, 0.55); n.lineTo(1.38, 0.55); n.absarc(2.2, 0.55, 0.82, PI, 0, true); n.lineTo(3.4, 0.55); n.quadraticCurveTo(3.55, 1.1, 3.25, 1.45); n.lineTo(1.2, 1.78); n.closePath();
    const ng = extrude(n, 0.18, 0.08); add(car, ng, mBody, 0, 0, -1.25);
    const lip = new THREE.Shape(); lip.moveTo(1.2, 0.55); lip.lineTo(1.38, 0.55); lip.absarc(2.2, 0.55, 0.82, PI, 0, true); lip.lineTo(3.4, 0.55); lip.lineTo(3.42, 0.78); lip.lineTo(3.14, 0.78); lip.absarc(2.2, 0.55, 0.97, 0.24, PI - 0.24, false); lip.lineTo(1.2, 0.78); lip.closePath();
    add(car, extrude(lip, 0.1, 0.06), mBody, 0, 0, 1.12);
    add(car, new THREE.BoxGeometry(0.3, 0.62, 2.5), mBody, 3.3, 0.9, 0);
    const cab = (s, m, d, z) => { const g = extrude(s, d, 0.07); g.translate(0, 0, -d / 2); return add(car, g, m, 0, 0, z); };
    cab(poly([[-3.0, 1.9], [0.9, 1.85], [-0.25, 3.05], [-2.55, 3.05]]), paint(0x20384a, 0.12), 2.12, 0);
    cab(poly([[-2.75, 2.98], [-0.1, 2.98], [-0.3, 3.14], [-2.5, 3.14]]), mBody, 2.18, 0);
    for (const z of [-1.12, 1.12]) for (const [x0, x1] of [[-1.35, -1.35]]) add(car, new THREE.BoxGeometry(0.16, 1.2, 0.08), mBody, x0, 2.48, z);
    add(car, new THREE.BoxGeometry(0.05, 1.1, 0.02), paint(0x0e7468, 0.6), -0.95, 1.25, 1.36);
    add(car, new THREE.BoxGeometry(0.36, 0.07, 0.05), mSteel, -0.55, 1.6, 1.37);
    add(car, new THREE.BoxGeometry(0.12, 0.28, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff4c4 }), 3.42, 1.18, -0.95);
    add(car, new THREE.BoxGeometry(0.12, 0.28, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff4c4 }), 3.42, 1.18, 0.95);
    add(car, new THREE.BoxGeometry(0.08, 0.4, 0.5), paint(C.red, 0.3), -3.5, 1.45, 0.9);
    for (const x of [-2.1, 2.2]) for (const z of [-1.12, 1.12]) {
      const w = new THREE.Group(); w.position.set(x, 0.66, z); car.add(w); wheels.push(w);
      add(w, cylZ(0.62, 0.42, 36), paint(0x20252c, 0.8)); add(w, cylZ(0.4, 0.46, 30), mSteel);
      for (let k = 0; k < 5; k++) { const s = add(w, new THREE.BoxGeometry(0.1, 0.36, 0.5), mDark); s.position.set(Math.sin(k * TAU / 5) * 0.2, Math.cos(k * TAU / 5) * 0.2, 0); s.rotation.z = -k * TAU / 5; }
    }
  }
  const mini = makeFour(false); mini.g.scale.setScalar(0.19); mini.g.rotation.y = PI / 2; mini.g.position.set(2.02, 1.38, 0.55); car.add(mini.g);
  mini.fw.visible = false;

  // -------------------------------------------------------------------- HUD
  const hud = new THREE.Group(); group.add(hud);             // menempel pada kamera, z = -10
  function textPlate(w, h, draw, sw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * h / w), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    m.renderOrder = 50; m.position.z = -10; hud.add(m);
    let last = null;
    m.userData.set = (k) => { if (k === last) return; last = k; x.clearRect(0, 0, w, h); draw(x, k, w, h); tex.needsUpdate = true; };
    m.userData.show = (op, sc = 1) => { m.visible = op > 0.01 && sc > 0.01; m.material.opacity = clamp01(op); m.scale.setScalar(Math.max(0.001, sc)); };
    return m;
  }
  const outlined = (x, s, px, py, size, fill = '#fff', line = '#10202f', lw = 0.2) => {
    x.font = `900 ${size}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = size * lw; x.strokeStyle = line; x.strokeText(s, px, py); x.fillStyle = fill; x.fillText(s, px, py);
  };
  const hook = textPlate(1000, 430, (x) => {
    outlined(x, 'BERHENTI', 500, 78, 112);
    outlined(x, '100×', 500, 225, 200, '#ffd02e');
    outlined(x, 'TIAP DETIK', 500, 372, 92);
  }, 3.3);
  hook.position.y = 2.72;
  const pill = (w, bg, fg, size) => (x, s, W2, H2) => { x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, W2 - 8, H2 - 8, (H2 - 8) / 2); x.fill(); x.fillStyle = fg; x.font = `800 ${size}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, W2 / 2, H2 / 2 + 3); };
  const rpm = textPlate(620, 84, pill(0, 'rgba(16,32,47,0.85)', '#ffffff', 44), 1.75); rpm.position.y = 1.83;
  const tempT = textPlate(900, 250, (x) => { outlined(x, '> 2.000 °C', 450, 125, 158, '#ffe14a', '#8c1d00'); }, 3.2); tempT.position.y = 2.75;
  const flyT = textPlate(900, 210, (x) => outlined(x, 'RODA GILA', 450, 105, 146, '#ffd02e'), 3.1); flyT.position.y = 2.85;
  const rodT = textPlate(900, 240, (x, s) => { outlined(x, 'LURUS', 215, 120, 104); outlined(x, '→', 450, 114, 120, '#ffd02e'); outlined(x, 'PUTAR', 690, 120, 104); }, 3.4); rodT.position.y = 2.8;
  const endT = textPlate(1000, 320, (x, s) => { if (s === 'a') { outlined(x, 'PISTON:', 500, 80, 92); outlined(x, 'BERHENTI TERUS', 500, 222, 104, '#ff6a55', '#3a0808'); } else { outlined(x, 'POROS:', 500, 80, 92); outlined(x, 'NGGAK PERNAH', 500, 222, 114, '#ffd02e'); } }, 3.5); endT.position.y = 2.75;
  const kokT = textPlate(1000, 210, (x) => outlined(x, 'KOK MULUS?', 500, 105, 150, '#ffd02e'), 3.4); kokT.position.y = 2.65;
  // empat kartu langkah
  const NAMES = ['ISAP', 'KOMPRESI', 'TENAGA', 'BUANG'], CARDX = [-1.41, -0.47, 0.47, 1.41];
  const cards = NAMES.map((n, i) => {
    const p = textPlate(300, 330, (x, s, w, h) => {
      const on = s === 'on', pw = i === 2;
      x.fillStyle = on ? (pw ? '#ff6a14' : '#2f86d6') : 'rgba(20,38,56,0.72)';
      x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 34); x.fill();
      if (on) { x.lineWidth = 12; x.strokeStyle = '#fff'; x.stroke(); }
      x.fillStyle = on ? '#fff' : '#b9c9d6'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '900 150px Arial, sans-serif'; x.fillText(String(i + 1), w / 2, 126);
      x.font = `900 ${n.length > 6 ? 46 : 58}px Arial, sans-serif`; x.fillText(n, w / 2, 250);
    }, 0.92); p.position.x = CARDX[i]; p.position.y = 2.55; return p;
  });
  const cardNote = textPlate(760, 100, (x, s, w, h) => pill(0, s[0] === '+' ? '#ff6a14' : 'rgba(16,32,47,0.88)', '#fff', 54)(x, s.slice(1), w, h), 2.35); cardNote.position.y = 1.78;
  // spidometer piston
  const dial = textPlate(720, 560, (x, s) => {
    const v = Number(s), cx = 360, cy = 330, r = 292, a = (k) => PI * (1 + k / 60);
    x.fillStyle = 'rgba(14,28,43,0.94)'; x.beginPath(); x.arc(cx, cy, r + 22, 0, TAU); x.fill();
    x.save(); x.beginPath(); x.rect(0, 0, 720, 560); x.clip();
    x.lineWidth = 34; x.strokeStyle = '#33475c'; x.beginPath(); x.arc(cx, cy, r - 24, PI, TAU); x.stroke();
    x.strokeStyle = v > 38 ? '#ff6a14' : '#ffd02e'; x.beginPath(); x.arc(cx, cy, r - 24, PI, a(Math.max(0.01, v))); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#d6e4ef'; x.font = '800 40px Arial, sans-serif';
    for (let k = 0; k <= 60; k += 10) x.fillText(String(k), cx + Math.cos(a(k)) * (r - 82), cy + Math.sin(a(k)) * (r - 82) - (k % 60 ? 0 : 18));
    x.lineWidth = 14; x.lineCap = 'round'; x.strokeStyle = '#ffffff'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a(v)) * (r - 116), cy + Math.sin(a(v)) * (r - 116)); x.stroke();
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, 20, 0, TAU); x.fill();
    x.font = '900 128px Arial, sans-serif'; x.fillText(String(Math.round(v)), cx, cy + 106);
    x.font = '800 42px Arial, sans-serif'; x.fillStyle = '#9fc0d6'; x.fillText('km/jam', cx, cy + 196); x.restore();
  }, 2.5); dial.position.y = 2.38;

  // ----------------------------------------------------------------- kamera
  // [t, posisi, target]; potongan keras di batas beat
  const HOME = [[2.7, 8.4, 16.2], [0, 7.0, -0.2]];
  const CAM = [
    [[0, ...HOME], [3.25, [1.5, 8.1, 14.8], [0, 7.1, -0.2]]],
    [[3.25, [9.6, 4.6, 15.8], [0.1, 2.1, 0]], [5.3, [6.2, 3.6, 16.2], [0.3, 2.1, 0]]],
    [[5.3, [-1.6, 7.9, 16.2], [-0.05, 6.9, 0]], [9.75, [0.8, 7.5, 15.2], [-0.05, 6.8, 0]]],
    [[9.75, [3.6, 7.4, 11.2], [0, 7.35, 0]], [14.15, [-2.4, 7.2, 11.2], [0, 7.35, 0]]],
    [[14.15, [0.9, 8.6, 7.6], [0, 8.05, 0]], [15.1, [0.5, 8.4, 7.2], [0, 7.95, 0]], [17.55, [-1.0, 7.6, 11.2], [0, 7.1, 0]]],
    [[17.55, [-4.2, 6.8, 14.8], [0.1, 5.9, 0]], [20.6, [1.6, 5.4, 15.0], [0.1, 5.5, 0]]],
    [[20.6, [1.0, 8.2, 14.8], [0, 7.5, 0]], [24.0, [-1.0, 8.0, 13.8], [0, 7.5, 0]]],
    [[24.0, [-9.0, 8.4, 14.8], [0, 5.6, 1.2]], [26.3, [-5.4, 6.6, 15.6], [0, 5.4, 1.2]], [28.15, [-3.6, 5.2, 12.6], [0, 4.9, 2]]],
    [[28.15, [3.4, 10.2, 21.6], [-0.1, 5.7, 0]], [32.3, [-1.6, 8.8, 20.6], [-0.1, 5.7, 0]]],
    [[32.3, [-0.6, 8.4, 13.4], [0.1, 7.6, 0]], [33.9, [0.4, 7.9, 12.8], [0.1, 7.5, 0]], [34.5, [1.2, 5.0, 13.8], [0, 5.1, -0.3]], [35.5, [1.8, 5.2, 14.2], [0, 5.2, -0.3]], [D, ...HOME]],
  ];
  const cp = new THREE.Vector3(), ct = new THREE.Vector3();
  function setCamera(t, beat) {
    const ks = CAM[beat]; let i = 0; while (i < ks.length - 2 && t >= ks[i + 1][0]) i++;
    const a = ks[i], b = ks[i + 1], k = easeInOut((t - a[0]) / (b[0] - a[0]));
    cp.fromArray(a[1]).lerp(v3.fromArray(b[1]), k); ct.fromArray(a[2]).lerp(v3.fromArray(b[2]), k);
    camera.position.copy(cp); camera.up.set(0, 1, 0); camera.lookAt(ct); camera.updateMatrixWorld();
    hud.position.copy(camera.position); hud.quaternion.copy(camera.quaternion);
  }
  const showStop = (th, hold = 0, x = 1.95) => {
    const s = Math.max(stopK(th), hold); stopSign.visible = s > 0.02;
    const sc = 1.6 * easeBack(clamp01(s * 2.6)); stopSign.scale.set(Math.max(0.01, sc), Math.max(0.01, sc), 1);
    stopSign.position.set(x, unit.piston.position.y + 0.15, 1.1);
  };
  const hideAll = () => {
    stopSign.material.rotation = 0;
    for (const o of [stopSign, pushArrow, dirArrow, spin, energy, glass, glassTop, ...deadLines, ...streaks]) o.visible = false;
    for (const p of hud.children) p.userData.show(0);
  };

  // ----------------------------------------------------------------- update
  function update(tIn) {
    const t = Math.min(Math.max(tIn, 0), D - 1e-4);
    let beat = 0; TH.forEach((k, i) => { if (t >= k[0]) beat = i; });
    const s0 = TH[beat][0], th = theta(t);
    main.rotation.y = beat === 7 ? PI : 0;                   // roda gila menghadap cahaya & kamera
    const isCar = beat === 1, isFour = beat === 8, isFly = beat === 7;
    main.visible = !isCar && !isFour; four.g.visible = isFour; podium.visible = !isCar;
    car.visible = road.visible = isCar;
    hideAll(); setCamera(t, beat);
    unit.rodMat.color.set(C.steel); unit.rodMat.emissive.set(0x000000);
    if (main.visible) setMain(th, t);
    housing.visible = plug.visible = !isFly;
    valves.forEach(v => { v.g.visible = v.spring.visible = v.cam.visible = !isFly; });

    if (beat === 0) {                                        // berhenti 100x tiap detik
      const beatK = stopK(th);
      hook.userData.set('h'); hook.userData.show(1, 1 + 0.05 * beatK);
      rpm.userData.set('mesin di 3.000 RPM'); rpm.userData.show(smooth(0.5, 0.8, t));
      showStop(th, 1 - smooth(0.4, 0.55, t));               // STOP pertama ditahan supaya terbaca
      const slam = 1 + 0.32 * (1 - easeOut(t / 0.3)); stopSign.scale.multiplyScalar(slam); stopSign.material.rotation = 0.16 * (1 - easeOut(t / 0.3));
    } else if (beat === 1) {                                 // mobil tetap mulus
      const run = (t - s0) * 15;
      scroll.forEach(([m, o, span, k]) => { m.position.x = ((((o - run * k) % span) + span) % span) - span / 2; });
      wheels.forEach(w => { w.rotation.z = -run / 0.62; });
      car.position.y = 0.025 * Math.sin(t * 9); car.rotation.z = 0.004 * Math.sin(t * 7 + 1);
      mini.set(th, t);
      kokT.userData.set('k'); kokT.userData.show(smooth(3.95, 4.1, t), 0.8 + 0.2 * pop(t, 3.95));
    } else if (beat === 2) {                                 // naik turun, wajib berhenti
      deadLines[0].visible = t > 5.5; deadLines[1].visible = t > 5.8;
      const k = 1 - smooth(0.35, 0.95, stopK(th)), up = dPin(th) > 0 ? 1 : -1;
      dirArrow.visible = k > 0.03; dirArrow.scale.set(k, k * up, 1); dirArrow.position.set(2.2, unit.piston.position.y - 0.55 * up * k, 1.1);
      showStop(th);
    } else if (beat === 3) {                                 // 0 -> 50 km/jam -> 0
      const v = Math.abs(dPin(th)) * KMH;
      dial.userData.set(v.toFixed(1)); dial.userData.show(1, pop(t, s0 + 0.02, 0.3));
      const up = dPin(th) > 0 ? 1 : -1;
      streaks.forEach((m, i) => {
        m.visible = v > 12; const side = i % 2 ? 1 : -1, l = v / 51 * (0.7 + rnd(i, 30));
        m.scale.y = Math.max(0.01, l); m.material.opacity = 0.85 * smooth(12, 40, v);
        m.position.set(side * (0.45 + 0.3 * (i >> 1) * 0.55), unit.piston.position.y - up * (0.75 + l / 2 + rnd(i, 31) * 0.3), 1.12);
      });
    } else if (beat === 4) {                                 // pembakaran
      const f = phase(th) / PI;
      tempT.userData.set('x'); tempT.userData.show(smooth(15.55, 15.7, t), 0.85 + 0.15 * pop(t, 15.55));
      const k = f < 1 ? smooth(0.12, 0.3, f) : 0;
      pushArrow.visible = k > 0.02; pushArrow.scale.set(k, -k, 1); pushArrow.position.set(0, unit.piston.position.y + CROWN + 1.35 * k, 1.15);
      if (f < 0.35) { const s = (1 - f / 0.35) * 0.07; camera.position.x += Math.sin(t * 83) * s; camera.position.y += Math.sin(t * 97 + 1) * s; hud.position.copy(camera.position); }
    } else if (beat === 5) {                                 // setang: lurus -> putar
      const g = win(t, 17.6, 19.6, 0.3);
      unit.rodMat.color.set(C.steel).lerp(colB.set(C.yellow), smooth(17.6, 17.9, t)); unit.rodMat.emissive.set(0xffa000).multiplyScalar(0.25 * g + 0.12);
      rodT.userData.set('r'); rodT.userData.show(smooth(17.7, 17.9, t), pop(t, 17.7));
      const k = pop(t, 18.7, 0.4); spin.visible = k > 0.01; spin.scale.setScalar(Math.max(0.01, k)); spin.position.set(0, 0, 1.0); spin.rotation.z = -th + 0.9;
      const up = dPin(th) > 0 ? 1 : -1, q = 1 - stopK(th);
      dirArrow.visible = q > 0.05; dirArrow.scale.set(q, q * up, 1); dirArrow.position.set(2.25, unit.piston.position.y - 0.6 * up * q, 1.1);
    } else if (beat === 6) {                                 // empat langkah, satu bertenaga
      const f = phase(th) / PI, act = [2, 3, 0, 1][Math.floor(f)];
      cards.forEach((c, i) => { c.userData.set(i === act ? 'on' : 'off'); c.userData.show(1, (i === act ? 1.1 : 0.96) * pop(t, s0 + 0.03 + i * 0.05, 0.25)); });
      cardNote.userData.set(act === 2 ? '+ada tenaga' : '-nggak ada tenaga'); cardNote.userData.show(smooth(20.8, 21.0, t), act === 2 ? 1.12 : 1);
    } else if (beat === 7) {                                 // roda gila menggendong tiga langkah
      const f = phase(th) / PI, act = [2, 3, 0, 1][Math.floor(f)], give = act !== 2;
      glass.visible = glassTop.visible = true;
      flyT.userData.set('f'); flyT.userData.show(smooth(25.3, 25.45, t), 0.8 + 0.2 * pop(t, 25.3));
      cards.forEach((c, i) => { c.userData.set(i === act ? 'on' : 'off'); c.userData.show(1 - smooth(25.1, 25.25, t), i === act ? 1.1 : 0.96); });
      flowIn.visible = flowOut.visible = false; energy.visible = t < 27.2; energy.material.color.set(give ? 0xfff27a : 0xff6a14);
      const px = Math.sin(th), py = Math.cos(th), pt = unit.piston.position.y;
      for (let i = 0; i < NE; i++) {                          // dari pelek -> poros -> pin -> piston (atau sebaliknya)
        const arm = i % 2 ? 1 : -1; let p = (i / NE + (t - s0) * 0.75) % 1; if (!give) p = 1 - p;
        const a = -th + (arm > 0 ? 0 : PI) + rnd(i, 40) * 0.3;
        if (p < 0.4) { const k = 1 - p / 0.4; v3.set(Math.cos(a) * 2.3 * k, Math.sin(a) * 2.3 * k, -3.05); }
        else if (p < 0.6) { const k = (p - 0.4) / 0.2; v3.set(px * k, py * k, lerp(-3.05, -0.6, k)); }
        else { const k = (p - 0.6) / 0.4; v3.set(px * (1 - k), lerp(py, pt + 0.3, k), -0.45); }
        s3.setScalar(Math.max(0.001, Math.sin(PI * clamp01(p)) * 1.15)); energy.setMatrixAt(i, mtx.compose(v3, qI, s3));
      }
      energy.instanceMatrix.needsUpdate = true;
    } else if (beat === 8) {                                 // empat piston bergantian
      four.set(th, t);
      rpm.userData.set('urutan nyala 1 · 3 · 4 · 2'); rpm.userData.show(smooth(29.0, 29.3, t)); 
    } else {                                                 // payoff + sambungan loop
      const b = t >= 34.25, out = 1 - smooth(35.75, 35.95, t);
      endT.userData.set(b ? 'b' : 'a'); endT.userData.show(b ? out : 1, b ? pop(t, 34.25, 0.3) : pop(t, 32.35, 0.3));
      if (!b || t > 35.8) showStop(th);
      const k = b ? pop(t, 34.3, 0.35) * out : 0; spin.visible = k > 0.01; spin.scale.setScalar(Math.max(0.01, k)); spin.position.set(0, 0, 1.0); spin.rotation.z = -th + 0.9;
      const h = smooth(35.95, 36.25, t); if (h > 0) { hook.userData.set('h'); hook.userData.show(h); }
    }
    rpm.position.y = beat === 8 ? 2.95 : 1.83; rpm.scale.multiplyScalar(beat === 8 ? 1.5 : 1);
  }
  return { group, duration: D, update };
}
