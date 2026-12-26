// Di kota ini semua orang punya antena, kecuali aku.
// Satu "set" per kalimat. Semua gerak murni fungsi dari t (tanpa state antar-frame).
export function build(THREE, H, { scene, camera }) {
  const { lerp, clamp01, easeOut, easeInOut, easeBack, ramp } = H;
  const DUR = 37.8;
  // Awal tiap kalimat (sama dengan script.json).
  const S = [0, 3.1, 5.0, 6.7, 9.6, 12.2, 15.0, 17.5, 20.2, 21.8, 24.1, 26.7, 28.8, 30.4, 32.0, 33.7, DUR];
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const pulse = (t, a, b) => (t >= a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) : 0);
  const seeded = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  // ───────── material + geometri bersama ─────────
  const matCache = new Map();
  const M = (c, rough = 0.8, flat = false) => {
    const k = `${c}|${rough}|${flat}`;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough, flatShading: flat }));
    return matCache.get(k);
  };
  const glow = (c, opacity = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, fog: false });
  const G_SPH = new THREE.SphereGeometry(1, 28, 20);
  const asMat = (m) => (typeof m === 'number' ? M(m) : m);
  const add = (p, geo, m, x = 0, y = 0, z = 0, shadow = true) => {
    const o = new THREE.Mesh(geo, asMat(m));
    o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = shadow; p.add(o); return o;
  };
  const ball = (p, m, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(p, G_SPH, m, x, y, z); o.scale.set(r * sx, r * sy, r * sz); return o; };
  const cyl = (p, m, rt, rb, h, x, y, z, seg = 24) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
  const caps = (p, m, r, len, x, y, z) => add(p, new THREE.CapsuleGeometry(r, len, 6, 16), m, x, y, z);
  const lathe = (p, m, pts, x, y, z, seg = 32) => add(p, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), m, x, y, z);
  const sub = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  // Gabungkan mesh statis per material: jauh lebih sedikit draw call saat render.
  function satukan(root, lewati = []) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(), ember = new Map(), buang = [];
    const jalan = (o) => {
      if (lewati.includes(o)) return;
      if (o.isMesh && !o.material.map && !o.isInstancedMesh) {
        const k = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
        if (!ember.has(k)) ember.set(k, []); ember.get(k).push(o); buang.push(o);
      }
      o.children.forEach(jalan);
    };
    root.children.forEach(jalan);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4();
    ember.forEach((list) => {
      const P = [], N = [], I = [];
      list.forEach((o) => {
        const g = o.geometry, a = g.attributes.position, b = g.attributes.normal, off = P.length / 3;
        m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m4); P.push(v.x, v.y, v.z); v.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); }
        if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + off); else for (let i = 0; i < a.count; i++) I.push(i + off);
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
      const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; root.add(m);
    });
    buang.forEach((o) => o.parent.remove(o));
  }
  // Kotak bersudut tumpul, biar kena cahaya di tepinya.
  function rbox(p, m, w, h, d, x, y, z, r = 0.06) {
    r = Math.min(r, w / 2.1, h / 2.1, d / 2.1);
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r, c = 0.001;
    s.moveTo(-a, -b - c); s.lineTo(a, -b - c); s.lineTo(a + c, -b); s.lineTo(a + c, b); s.lineTo(a, b + c); s.lineTo(-a, b + c); s.lineTo(-a - c, b); s.lineTo(-a - c, -b);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 3, steps: 1 });
    g.translate(0, 0, -(d - 2 * r) / 2);
    return add(p, g, m, x, y, z);
  }
  // Bidang teks (papan nama, badge, kartu).
  function teks(p, lines, w, h, { bg = '#ffffff', fg = '#222222', size = 0.5, radius = 0.12, x = 0, y = 0, z = 0, lit = false } = {}) {
    const W = 768, HH = Math.round((768 * h) / w), c = document.createElement('canvas');
    c.width = W; c.height = HH;
    const k = c.getContext('2d');
    if (bg) { k.fillStyle = bg; k.beginPath(); k.roundRect(0, 0, W, HH, Math.min(W, HH) * radius); k.fill(); }
    const L = Array.isArray(lines) ? lines : [lines];
    k.textAlign = 'center'; k.textBaseline = 'middle';
    L.forEach((ln, i) => {
      const o = typeof ln === 'string' ? { s: ln } : ln;
      let px = (o.size || size) * (HH / L.length);
      k.font = `800 ${px}px Arial, sans-serif`;
      const mw = k.measureText(o.s).width; if (mw > W * 0.9) { px *= (W * 0.9) / mw; k.font = `800 ${px}px Arial, sans-serif`; }
      k.fillStyle = o.fg || fg; k.fillText(o.s, W / 2, (HH * (i + 0.53)) / L.length);
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = lit ? new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8 })
      : new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); p.add(o); return o;
  }
  const seruan = (p, s, w, h, fg = '#ffd23c') => teks(p, s, w, h, { bg: '#1f2a44', fg, size: 0.66, radius: 0.28 });

  // ───────── langit, cahaya, cuaca ─────────
  let sun = null, hemi = null;
  scene.traverse((o) => { if (o.isDirectionalLight && !sun) sun = o; if (o.isHemisphereLight && !hemi) hemi = o; });
  if (sun) { sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5; }
  const fill = new THREE.DirectionalLight(0xdcecff, 0.5); fill.position.set(-7, 5, 9); group.add(fill, fill.target);
  const domeGeo = new THREE.SphereGeometry(90, 32, 24);
  {
    const pos = domeGeo.attributes.position, col = new Float32Array(pos.count * 3), a = new THREE.Color(0xd6eefa), b = new THREE.Color(0x4fa9e2), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { c.copy(a).lerp(b, Math.pow(clamp01(pos.getY(i) / 55), 0.7)); c.toArray(col, i * 3); }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  group.add(new THREE.Mesh(domeGeo, domeMat));
  scene.fog = new THREE.Fog(0xd6eefa, 24, 62);
  const cDay = new THREE.Color(0xffffff), cStorm = new THREE.Color(0x5a6b8c), cFogD = new THREE.Color(0xd6eefa), cFogS = new THREE.Color(0x64748f), cW = new THREE.Color(0xffffff);
  const awanCerah = new THREE.Group(), cAwan = new THREE.Color(0xffffff), cAwanS = new THREE.Color(0x7d8aa3);
  function mood(storm, flash = 0, sunK = 1) {
    domeMat.color.copy(cDay).lerp(cStorm, storm).multiplyScalar(sunK).lerp(cW, flash * 0.6);
    scene.fog.color.copy(cFogD).lerp(cFogS, storm).multiplyScalar(sunK).lerp(cW, flash * 0.6);
    if (sun) sun.intensity = lerp(2.2, 0.95, storm) * sunK + flash * 1.3;
    if (hemi) hemi.intensity = lerp(1.15, 1.0, storm) + flash * 0.9;
    fill.intensity = lerp(0.55, 0.7, storm);
    awanCerah.children.forEach((g) => { const m = g.children[0].material; m.color.copy(cAwan).lerp(cAwanS, storm); m.emissive.copy(m.color); });
  }
  // Hujan: posisi tiap tetes fungsi langsung dari t.
  const RN = 320, rainMat = new THREE.MeshBasicMaterial({ color: 0xcfe2f5, transparent: true, opacity: 0.5, depthWrite: false });
  const rain = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.42, 0.014), rainMat, RN);
  rain.frustumCulled = false; group.add(rain);
  const rr = seeded(77), drops = Array.from({ length: RN }, () => [rr() * 12 - 6, rr() * 11, rr() * 12 - 7, 13 + rr() * 5]);
  const mtx = new THREE.Matrix4();
  function hujan(t, k) {
    rain.visible = k > 0.01; if (!rain.visible) return;
    rainMat.opacity = 0.5 * k;
    drops.forEach(([x, y, z, v], i) => { const yy = (((y - t * v) % 11) + 11) % 11; rain.setMatrixAt(i, mtx.makeTranslation(x - yy * 0.06, yy, z)); });
    rain.instanceMatrix.needsUpdate = true;
  }

  // ───────── antena ─────────
  const KUNING = 0xffc62e, MERAH = 0xf0503c, PERAK = 0xdfe5ea;
  function antena(parent, tipe, warna = MERAH, panjang = 1) {
    const g = sub(parent), segs = [], n = 6, met = M(tipe === 'emas' ? KUNING : PERAK, 0.35);
    const rantai = (p, len, tilt) => {
      const base = sub(p); base.rotation.z = tilt; let cur = base; const arr = [];
      for (let i = 0; i < n; i++) {
        const s = sub(cur, 0, i ? len / n : 0, 0), r = 0.038 - i * 0.0028;
        cyl(s, met, r - 0.0028, r, (len / n) * 1.04, 0, len / n / 2, 0, 12); arr.push(s); cur = s;
      }
      segs.push(arr); return sub(cur, 0, len / n, 0);
    };
    ball(g, met, 0.1, 0, 0, 0, 1, 0.55, 1);
    let tip;
    const lampu = new THREE.MeshStandardMaterial({ color: warna, emissive: warna, emissiveIntensity: 0.35, roughness: 0.35 });
    if (tipe === 'kelinci') {
      tip = rantai(g, 0.95 * panjang, 0.42); ball(tip, lampu, 0.085, 0, 0, 0);
      ball(rantai(g, 0.95 * panjang, -0.42), lampu, 0.085, 0, 0, 0);
    } else tip = rantai(g, 1.05 * panjang, 0);
    if (tipe === 'bola') ball(tip, lampu, 0.14, 0, 0.04, 0);
    if (tipe === 'bakso') [0.02, -0.2, -0.39].forEach((y, i) => ball(tip, M(0x9b6b4a, 0.55), 0.13 - i * 0.012, 0, y, 0));
    if (tipe === 'yagi' || tipe === 'emas') {
      const y = sub(tip, 0, 0, 0); y.rotation.y = 0.62; y.rotation.x = 0.16;
      const k = tipe === 'emas' ? 1.05 : 1;
      cyl(y, met, 0.026, 0.026, 1.1 * k, 0, 0, 0, 10).rotation.z = Math.PI / 2;
      for (let i = 0; i < 6; i++) { const b = cyl(y, i === 5 ? lampu : met, 0.022, 0.022, (0.85 - i * 0.1) * k, (0.5 - i * 0.2) * k, 0, 0, 10); b.rotation.x = Math.PI / 2; }
      ball(y, lampu, 0.09, 0, 0.1, 0);
    }
    if (tipe === 'parabola') {
      const d = sub(tip, 0, 0.02, 0); d.rotation.x = 0.95;
      const dm = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.6, side: THREE.DoubleSide });
      lathe(d, dm, [[0.02, 0], [0.18, 0.03], [0.32, 0.11], [0.41, 0.22]], 0, 0, 0);
      cyl(d, met, 0.014, 0.014, 0.3, 0, 0.15, 0, 8); ball(d, lampu, 0.065, 0, 0.32, 0);
    }
    if (tipe === 'spiral') {
      const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60; pts.push(V(Math.cos(a * 19) * 0.15 * (1 - a * 0.5), a * 0.52 - 0.45, Math.sin(a * 19) * 0.15 * (1 - a * 0.5))); }
      add(tip, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.024, 8), lampu); ball(tip, lampu, 0.09, 0, 0.12, 0);
    }
    if (tipe === 'tanya') { // antena yang melengkung jadi tanda tanya
      const pts = [[0, 0], [0.02, 0.12], [0.2, 0.28], [0.26, 0.46], [0.12, 0.64], [-0.1, 0.64], [-0.24, 0.5]].map(([a, b]) => V(a, b, 0));
      add(tip, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 50, 0.05, 10), lampu); ball(tip, lampu, 0.05, -0.24, 0.5, 0); ball(tip, lampu, 0.08, 0, -0.2, 0);
    }
    const bend = (z, x = 0) => segs.forEach((a) => a.forEach((s) => { s.rotation.z = z / n; s.rotation.x = x / n; }));
    return { g, tip, bend, lampu };
  }

  // ───────── warga ─────────
  const KULIT = [0xe9b48a, 0xc98d62, 0xf1c7a0, 0xa9714c];
  const SOOT = new THREE.Color(0x666d7a); // abu dingin kebiruan, jelas jelaga dan bukan warna kulit
  function warga(parent, o = {}) {
    const g = sub(parent, o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.ry || 0; g.scale.setScalar(o.s || 1);
    const mats = [];
    const pm = (c, r = 0.75) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: r }); m.userData.c = new THREE.Color(c); mats.push(m); return m; };
    const kulit = pm(o.kulit ?? KULIT[0], 0.65), baju = pm(o.baju ?? 0x3f7fc4), bawah = pm(o.celana ?? 0x35415a), rambut = pm(o.rambut ?? 0x2b211d), sandal = pm(o.sepatu ?? 0x6b4531), aksen = pm(o.aksen ?? 0xffffff);
    const b = sub(g); // badan utuh, untuk squash dan lompat
    const kaki = [-1, 1].map((s) => {
      const p = sub(b, s * 0.17, 0.62, 0); caps(p, o.rok ? kulit : bawah, 0.125, 0.3, 0, -0.27, 0);
      ball(p, sandal, 0.16, 0, -0.54, 0.06, 0.85, 0.5, 1.25); return p;
    });
    if (o.rok) lathe(b, baju, [[0, 0], [0.44, 0], [0.45, 0.05], [0.36, 0.45], [0.29, 0.8], [0.17, 1.02], [0, 1.04]], 0, 0.28, 0);
    else {
      lathe(b, baju, [[0, 0], [0.29, 0.0], [0.35, 0.07], [0.36, 0.25], [0.31, 0.52], [0.2, 0.74], [0.12, 0.8], [0, 0.8]], 0, 0.52, 0);
      cyl(b, bawah, 0.31, 0.27, 0.12, 0, 0.55, 0);
    }
    if (o.kancing) [0.78, 0.95, 1.11].forEach((y, i) => ball(b, aksen, 0.034, 0, y, 0.35 - i * 0.05));
    if (o.sabuk) { cyl(b, aksen, 0.365, 0.365, 0.08, 0, 0.74, 0); }
    if (o.celemek) { const c = lathe(b, aksen, [[0.375, 0], [0.38, 0.25], [0.32, 0.52]], 0, 0.52, 0); c.geometry = new THREE.LatheGeometry([[0.36, -0.12], [0.385, 0.1], [0.38, 0.25], [0.325, 0.52]].map(([q, w]) => new THREE.Vector2(q, w)), 24, -0.95, 1.9); c.material.side = THREE.DoubleSide; }
    const lengan = [-1, 1].map((s) => {
      const p = sub(b, s * 0.31, 1.18, 0); caps(p, baju, 0.105, 0.26, 0, -0.18, 0); caps(p, kulit, 0.075, 0.16, 0, -0.4, 0); ball(p, kulit, 0.105, 0, -0.54, 0.01);
      return p;
    });
    // Kepala besar gaya mainan vinil.
    const k = sub(b, 0, 1.28, 0);
    ball(k, kulit, 0.45, 0, 0.4, 0, 1.03, 0.95, 0.95);
    if (o.gaya !== 'jilbab') [-1, 1].forEach((s) => ball(k, kulit, o.aku ? 0.15 : 0.11, s * 0.47, 0.37, 0, 0.55, 1, 0.8));
    ball(k, kulit, 0.055, 0, 0.35, 0.44);
    const pipi = pm(o.pipi ?? 0xe88a78); [-1, 1].forEach((s) => ball(k, pipi, 0.07, s * 0.28, 0.27, 0.345, 1, 0.65, 0.35));
    const putih = M(0xffffff, 0.4), hitam = M(0x17171c, 0.3);
    const mata = [-1, 1].map((s) => {
      const e = sub(k, s * 0.16, 0.45, 0.375); ball(e, putih, 0.108, 0, 0, 0, 1, 1.12, 0.55);
      const p = sub(e, 0, 0, 0.045); ball(p, hitam, 0.058, 0, 0, 0, 1, 1.1, 0.55); ball(p, glow(0xffffff), 0.017, 0.022, 0.026, 0.03);
      return { e, p };
    });
    const alis = [-1, 1].map((s) => { const a = caps(k, rambut, 0.022, 0.11, s * 0.17, 0.635, 0.375); a.rotation.z = Math.PI / 2; return a; });
    const bibir = M(0x5b2a26, 0.6), mulut = {
      datar: caps(k, bibir, 0.017, 0.12, 0, 0.215, 0.405),
      senyum: add(k, new THREE.TorusGeometry(0.095, 0.018, 8, 20, Math.PI), bibir, 0, 0.255, 0.4),
      o: ball(k, bibir, 0.065, 0, 0.2, 0.4, 0.85, 1, 0.4),
    };
    mulut.datar.rotation.z = Math.PI / 2; mulut.senyum.rotation.z = Math.PI;
    const topi = (r, tl) => new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, tl);
    if (o.gaya === 'jilbab') {
      ball(k, aksen, 0.505, 0, 0.4, -0.125, 1.03, 1, 1);
      lathe(k, aksen, [[0.46, -0.3], [0.44, -0.12], [0.36, 0.08], [0.3, 0.2]], 0, 0.02, -0.02);
    } else if (o.gaya !== 'botak') { const h = add(k, topi(0.475, 1.5), rambut, 0, 0.42, -0.02); h.rotation.x = -0.36; h.scale.set(1.04, 1, 1); }
    else { const h = add(k, topi(0.47, 0.75), rambut, 0, 0.38, -0.06); h.rotation.x = -1.75; h.scale.set(1.06, 1, 1); }
    if (o.gaya === 'cepol') { ball(k, rambut, 0.2, 0, 0.78, -0.3); }
    if (o.gaya === 'peci') { cyl(k, pm(0x1d1d24), 0.36, 0.4, 0.27, 0, 0.8, -0.03, 36); }
    if (o.gaya === 'topi') { const c = add(k, topi(0.5, 1.35), aksen, 0, 0.44, -0.02); c.rotation.x = -0.12; ball(k, aksen, 0.3, 0, 0.58, 0.42, 1, 0.12, 0.85); }
    if (o.gaya === 'helm') { const c = add(k, topi(0.56, 1.62), aksen, 0, 0.45, -0.05); c.rotation.x = -0.5; c.material.side = THREE.DoubleSide; const v = add(k, topi(0.57, 1.9), pm(0x2f3a4a), 0, 0.42, -0.04); v.rotation.x = -0.5; v.scale.set(1, 0.1, 1); v.position.y = 0.52; }
    if (o.kumis) [-1, 1].forEach((s) => { const m = caps(k, rambut, 0.035, 0.1, s * 0.075, 0.275, 0.425); m.rotation.z = Math.PI / 2 + s * 0.25; });
    if (o.kacamata) [-1, 1].forEach((s) => add(k, new THREE.TorusGeometry(0.135, 0.016, 8, 28), hitam, s * 0.16, 0.45, 0.45));
    if (o.aku) [-0.35, 0.1, 0.5].forEach((r, i) => { const j = caps(k, rambut, 0.03, 0.14, r * 0.18, 0.93, -0.02); j.rotation.z = -r * 1.2; j.scale.y = 1 - i * 0.15; });
    // Rambut meledak, muncul hanya saat gosong.
    const jabrik = sub(k, 0, 0.42, -0.04), rj = seeded(31);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 * 3.24, e = 0.25 + (i / 26) * 1.15, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e) - 0.12).normalize();
      const c = add(jabrik, new THREE.ConeGeometry(0.075, 0.26 + rj() * 0.14, 7), rambut, d.x * 0.52, d.y * 0.52, d.z * 0.52); c.quaternion.setFromUnitVectors(V(0, 1, 0), d);
    }
    satukan(jabrik); jabrik.visible = false;
    const top = o.gaya === 'peci' ? 0.93 : o.gaya === 'topi' ? 0.93 : o.gaya === 'jilbab' ? 0.9 : 0.87;
    const ant = o.antena ? antena(k, o.antena, o.warnaAntena, o.panjang || 1) : null; if (ant) { ant.g.position.set(0, top, -0.03); ant.g.traverse((m) => { m.castShadow = false; }); }
    const p = { g, b, k, kaki, lengan, mata, alis, ant, dasar: { x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 } };
    p.mulut = (n) => { for (const q in mulut) mulut[q].visible = q === n; };
    p.lihat = (x, y) => mata.forEach((m) => { m.p.position.x = x * 0.045; m.p.position.y = y * 0.05; });
    p.kedip = (t, fase = 0) => { const c = (t + fase + 0.35) % 2.3; const s = c < 0.13 ? 0.12 : 1; mata.forEach((m) => { m.e.scale.y = s; }); };
    p.tangan = (lz, lx, rz, rx) => { lengan[0].rotation.set(lx, 0, -lz); lengan[1].rotation.set(rx, 0, rz); };
    p.jalan = (f, a = 0.6) => { kaki[0].rotation.x = Math.sin(f) * a; kaki[1].rotation.x = -Math.sin(f) * a; b.position.y = Math.abs(Math.cos(f)) * 0.07 * (a / 0.6); };
    p.gosong = (v) => { mats.forEach((m) => m.color.copy(m.userData.c).lerp(SOOT, v * 0.94)); jabrik.visible = v > 0.5 && !!o.jabrik; };
    p.alisNaik = (v) => alis.forEach((a, i) => { a.position.y = 0.635 + v * 0.07; a.rotation.z = Math.PI / 2 + (i ? -1 : 1) * v * 0.18; });
    p.mulut(o.mulut || 'datar'); p.tangan(0.16, 0, 0.16, 0);
    return p;
  }
  const RUPA = {
    aku: { aku: true, baju: 0xffc928, celana: 0x3c5a86, sepatu: 0xe4573d, kulit: KULIT[2], rambut: 0x3a2618, s: 0.92 },
    ibu: { gaya: 'jilbab', aksen: 0x2f9e94, baju: 0x3fb5a8, rok: true, kulit: KULIT[0], antena: 'kelinci', warnaAntena: 0xff7a59, jabrik: false },
    rt: { gaya: 'peci', baju: 0x7a5bb5, kancing: true, celana: 0x2e2e3a, kulit: KULIT[1], kumis: true, antena: 'yagi', panjang: 1.05, s: 1.08 },
    muda: { gaya: 'cepol', baju: 0xe8688a, rok: true, kulit: KULIT[2], antena: 'spiral', warnaAntena: 0x4fc3e8, jabrik: true },
    hansip: { gaya: 'botak', baju: 0x5d8a4a, celana: 0x43583a, sabuk: true, aksen: 0x3b2c22, kulit: KULIT[3], kacamata: true, antena: 'parabola', jabrik: true, s: 1.04 },
    bakso: { gaya: 'topi', aksen: 0xf4f4f0, celemek: true, baju: 0x2f7fc1, kulit: KULIT[1], antena: 'bakso', kumis: true },
    bocah: { baju: 0x57b0e6, celana: 0xb14b3a, kulit: KULIT[0], antena: 'bola', jabrik: true, s: 0.82 },
  };
  const W = (p, nama, o = {}) => warga(p, { ...RUPA[nama], ...o });
  const polos = { antena: null };
  const tmp = V(0, 0, 0);
  const ujung = (p) => { p.ant.tip.updateWorldMatrix(true, false); return p.ant.tip.getWorldPosition(tmp); };

  // ───────── sinyal, petir, asap, awan ─────────
  function cincin(p, warna = 0xffe14d, n = 3) {
    const rs = Array.from({ length: n }, () => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 44), glow(warna, 0.9)); p.add(r); return r; });
    return (t, v, on = 1, maks = 0.8) => rs.forEach((r, i) => {
      const f = (((t * 1.25 + i / n) % 1) + 1) % 1; r.visible = on > 0.01; if (!r.visible) return;
      r.position.copy(v); r.quaternion.copy(camera.quaternion); r.scale.setScalar(0.12 + f * maks); r.material.opacity = (1 - f) * 0.95 * on;
    });
  }
  function petir(p, seed) {
    const g = sub(p), varian = [0, 1].map((q) => {
      const v = sub(g), rnd = seeded(seed * 31 + q * 977 + 5), n = 8, pts = [];
      for (let i = 0; i <= n; i++) pts.push(V(i === 0 ? 0 : (rnd() - 0.5) * 0.95, i / n, i === 0 ? 0 : (rnd() - 0.5) * 0.3));
      const ruas = (a, b, r) => { [[r, 0xfffbe0, 1], [r * 2.1, 0xffe67a, 0.3]].forEach(([rad, c, op]) => {
        const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 1, 8), glow(c, op));
        m.userData = { a, b }; m.position.copy(a).addScaledVector(d, 0.5); v.add(m); }); };
      for (let i = 0; i < n; i++) ruas(pts[i], pts[i + 1], 0.045 + i * 0.006);
      [3, 5].forEach((i) => ruas(pts[i], pts[i].clone().add(V((rnd() > 0.5 ? 1 : -1) * (0.5 + rnd() * 0.4), -0.13, 0)), 0.03));
      return v;
    });
    const up = V(0, 1, 0), d = V(0, 0, 0);
    // Sambar dari ketinggian yTop ke titik v pada waktu t0.
    return (t, t0, v, yTop, lama = 0.34) => {
      const on = t >= t0 && t < t0 + lama; g.visible = on; if (!on) return;
      const h = yTop - v.y; g.position.copy(v);
      varian.forEach((q, i) => {
        q.visible = Math.floor((t - t0) / 0.07) % 2 === i;
        q.children.forEach((m) => { const { a, b } = m.userData; d.set(b.x - a.x, (b.y - a.y) * h, b.z - a.z); m.scale.y = d.length() * 1.03; m.position.set((a.x + b.x) / 2, ((a.y + b.y) / 2) * h, (a.z + b.z) / 2); m.quaternion.setFromUnitVectors(up, d.normalize()); });
      });
    };
  }
  const kilat = (t, list) => list.reduce((m, t0) => Math.max(m, t >= t0 && t < t0 + 0.4 ? Math.pow(1 - (t - t0) / 0.4, 2) : 0), 0);
  function asap(p, n = 5) {
    const as = Array.from({ length: n }, () => { const m = new THREE.Mesh(G_SPH, new THREE.MeshStandardMaterial({ color: 0x8d8d95, transparent: true, roughness: 1 })); p.add(m); return m; });
    return (t, x, y, z, on) => as.forEach((m, i) => {
      const f = (((t * 0.7 + i / n) % 1) + 1) % 1; m.visible = on > 0.01; m.position.set(x + Math.sin(f * 5 + i * 2) * 0.16, y + f * 1.15, z);
      m.scale.setScalar(0.07 + f * 0.17); m.material.opacity = (1 - f) * 0.7 * on;
    });
  }
  function awan(p, warna, s, x, y, z) {
    const g = sub(p, x, y, z), m = new THREE.MeshStandardMaterial({ color: warna, roughness: 1, emissive: warna, emissiveIntensity: warna === 0xffffff ? 0.5 : 0.42 });
    [[0, 0, 0, 1], [-1.05, -0.12, 0.1, 0.75], [1.05, -0.14, 0.05, 0.8], [-0.5, 0.42, -0.1, 0.72], [0.55, 0.38, 0, 0.66], [-1.75, -0.3, 0, 0.48], [1.8, -0.32, 0, 0.5]].forEach(([a, b, c, r]) => { const q = ball(g, m, r, a, b, c, 1, 0.82, 0.8); q.castShadow = false; q.receiveShadow = false; });
    g.scale.setScalar(s); return g;
  }

  // ───────── kampung ─────────
  const antenaAtap = [], kusen = M(0xfffaf0), lampuJendela = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, emissive: 0xffc25a, emissiveIntensity: 0, roughness: 0.3 });
  function rumah(p, { x = 0, z = 0, w = 3, h = 2.4, d = 2.6, dinding = 0xf4c95d, atap = 0xc8553d, pintu = 0x2f6f73, ry = 0, tiang = true, buka = false } = {}) {
    const g = sub(p, x, 0, z); g.rotation.y = ry;
    rbox(g, dinding, w, h, d, 0, h / 2 + 0.12, 0, 0.05); rbox(g, 0xd9cdb8, w + 0.3, 0.24, d + 0.3, 0, 0.12, 0, 0.05);
    rbox(g, kusen, w + 0.05, 0.12, d + 0.05, 0, h * 0.98 + 0.1, 0, 0.03);
    for (let i = 0; i < 4; i++) { // atap genteng bertingkat
      const r0 = (w / 2 + 0.42) * Math.SQRT2 * (1 - i * 0.235), r1 = r0 - (w / 2 + 0.42) * Math.SQRT2 * 0.27, a = cyl(g, M(atap, 0.85, true), Math.max(0.02, r1), r0, 0.36, 0, h + 0.34 + i * 0.31, 0, 4);
      a.geometry.rotateY(Math.PI / 4); a.scale.z = (d + 0.84) / (w + 0.84);
    }
    const zf = d / 2; let daun = null;
    const px = buka ? 0.35 : -w * 0.2, pw = buka ? 1.25 : 0.72, ph = buka ? 2.12 : 1.5;
    rbox(g, kusen, pw + 0.2, ph + 0.12, 0.1, px, ph / 2 + 0.24, zf + 0.02, 0.03);
    if (buka) add(g, new THREE.PlaneGeometry(pw, ph), glow(0x4a3428), px, ph / 2 + 0.24, zf + 0.075, false);
    daun = sub(g, px + pw / 2, 0.24, zf + 0.08); const dn = rbox(daun, pintu, pw, ph, 0.07, -pw / 2, ph / 2, 0, 0.02); dn.receiveShadow = true;
    [0.28, 0.7].forEach((q) => rbox(daun, new THREE.Color(pintu).multiplyScalar(1.25).getHex(), pw * 0.66, ph * 0.3, 0.05, -pw / 2, ph * q, 0.03, 0.02)); ball(daun, KUNING, 0.05, -pw * 0.88, ph * 0.48, 0.08);
    const jx = buka ? -w * 0.33 : w * 0.24, jw = buka ? 0.85 : 0.9;
    rbox(g, kusen, jw + 0.16, 0.98, 0.1, jx, 1.5, zf + 0.02, 0.03); rbox(g, lampuJendela, jw, 0.82, 0.06, jx, 1.5, zf + 0.06, 0.02); rbox(g, kusen, 0.05, 0.82, 0.05, jx, 1.5, zf + 0.09, 0.01); rbox(g, kusen, jw, 0.05, 0.05, jx, 1.5, zf + 0.09, 0.01);
    if (tiang) { const a = antena(g, 'yagi', MERAH, 0.95); a.g.position.set(w * 0.22, h + 0.95, 0); a.g.scale.setScalar(1.1); satukan(a.g); antenaAtap.push(a.g); }
    satukan(g, [daun, ...antenaAtap]); satukan(daun); return { g, daun };
  }
  function pohon(p, x, z, s = 1, hijau = 0x5fae5a) {
    const g = sub(p, x, 0, z); cyl(g, 0x8a6242, 0.09, 0.15, 1.4, 0, 0.7, 0, 12);
    [[0, 1.9, 0, 0.72], [-0.45, 1.6, 0.1, 0.5], [0.46, 1.65, 0, 0.52], [0.1, 2.4, 0, 0.5]].forEach(([a, b, c, r]) => ball(g, hijau, r, a, b, c)); g.scale.setScalar(s); return g;
  }
  function pisang(p, x, z, s = 1) {
    const g = sub(p, x, 0, z); cyl(g, 0x9dbb63, 0.1, 0.16, 1.5, 0, 0.75, 0, 12);
    for (let i = 0; i < 7; i++) { const q = sub(g, 0, 1.45, 0); q.rotation.y = i * 0.9; q.rotation.order = 'YXZ'; q.rotation.x = 0.75 + (i % 3) * 0.22; ball(q, i % 2 ? 0x6cbb52 : 0x58a648, 0.62, 0, 0.6, 0, 0.27, 1, 0.07); }
    g.scale.setScalar(s); return g;
  }
  function tiangListrik(p, x, z) { cyl(p, 0x7b8794, 0.06, 0.09, 5.2, x, 2.6, z, 12); rbox(p, 0x7b8794, 1.1, 0.09, 0.09, x, 4.8, z, 0.02); [-0.45, 0, 0.45].forEach((q) => cyl(p, 0xf1ede2, 0.05, 0.06, 0.14, x + q, 4.92, z, 10)); }
  function kabel(p, a, b) { const m = a.clone().lerp(b, 0.5); m.y -= 0.55; add(p, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 24, 0.016, 5), 0x3b4452); }
  function tanah(p, warna, jalan) {
    const a = add(p, new THREE.CircleGeometry(70, 48), warna, 0, -0.02, 0); a.rotation.x = -Math.PI / 2; a.castShadow = false;
    const b = add(p, new THREE.CircleGeometry(7.2, 64), jalan, 0, 0, 0); b.rotation.x = -Math.PI / 2; b.castShadow = false;
  }
  const kampung = sub(group); tanah(kampung, 0x93c47d, 0xecdcb9);
  for (let i = 0; i < 3; i++) { const r = add(kampung, new THREE.RingGeometry(1.9 + i * 1.9, 1.98 + i * 1.9, 72), 0xd9c59c, 0, 0.006, 0); r.rotation.x = -Math.PI / 2; r.castShadow = false; }
  const blok = sub(kampung); // deretan rumah, bisa diputar sedikit tiap shot
  rumah(blok, { x: -3.5, z: -6.2, w: 3.1, h: 2.5, dinding: 0xf7d070, atap: 0xc4573f, pintu: 0x2f7a78, ry: 0.22 });
  rumah(blok, { x: 3.6, z: -6.4, w: 3.2, h: 2.7, dinding: 0x8fd0c4, atap: 0xb84a45, pintu: 0xe07a4b, ry: -0.24 });
  rumah(blok, { x: -7.6, z: -4.4, w: 2.9, h: 2.4, dinding: 0xf2a08c, atap: 0x9d4b45, ry: 0.6 });
  rumah(blok, { x: 7.7, z: -4.4, w: 2.9, h: 2.4, dinding: 0xb9a7de, atap: 0xc4573f, ry: -0.6 });
  rumah(blok, { x: -1.5, z: -11.6, w: 3.4, h: 3.7, dinding: 0xf5ead2, atap: 0xd27045 });
  rumah(blok, { x: 2.9, z: -12.4, w: 3.2, h: 3.3, dinding: 0xf3b27a, atap: 0xa94a42 });
  rumah(blok, { x: -6.2, z: -12, w: 3.4, h: 3.2, dinding: 0x9cc7ea, atap: 0xc4573f });
  rumah(blok, { x: 7.2, z: -12, w: 3.4, h: 3.4, dinding: 0xf7d070, atap: 0xb84a45 });
  [[-1.5, -8.6, 0.95], [5.8, -8, 1.2], [-5.7, -8.4, 1.1], [9.6, -7, 1.4], [-10, -8, 1.5]].forEach(([x, z, s]) => pohon(blok, x, z, s));
  pisang(blok, 1.5, -8.2, 1.15); pisang(blok, -5.6, -3.8, 1); pisang(blok, 5.7, -4.1, 0.95);
  tiangListrik(blok, -1.95, -5.2); tiangListrik(blok, 6.2, -5.6); tiangListrik(blok, -9, -5.2);
  [-0.45, 0.45].forEach((q) => { kabel(blok, V(-1.95 + q, 4.98, -5.2), V(6.2 + q, 4.98, -5.6)); kabel(blok, V(-9 + q, 4.98, -5.2), V(-1.95 + q, 4.98, -5.2)); });
  for (let i = 0; i < 6; i++) { const a = -2.5 + i * 0.37, c = sub(blok, Math.cos(a) * 9.4 * 1.1, 0, Math.sin(a) * 6 + 0.6); ball(c, 0x6fb35f, 0.5, 0, 0.25, 0, 1.3, 0.8, 1); ball(c, 0x7fc06b, 0.35, 0.55, 0.2, 0.1); }
  satukan(blok, antenaAtap);
   awan(awanCerah, 0xffffff, 1.5, -5.5, 12.5, -26); awan(awanCerah, 0xffffff, 1.1, 5.4, 15, -28); awan(awanCerah, 0xffffff, 0.9, 1, 10.2, -30);
  kampung.add(awanCerah);
  // Gapura pintu kota.
  const gapura = sub(kampung, 0, 0, -3.6);
  [-1, 1].forEach((s) => { rbox(gapura, 0xf5ead2, 0.55, 3.6, 0.55, s * 2.25, 1.8, 0); rbox(gapura, 0xc4573f, 0.75, 0.2, 0.75, s * 2.25, 3.65, 0); rbox(gapura, 0xc4573f, 0.75, 0.3, 0.75, s * 2.25, 0.15, 0); });
  rbox(gapura, 0x24505e, 5.1, 0.95, 0.3, 0, 4.15, 0, 0.1); cyl(gapura, M(0xc4573f, 0.85, true), 1.2, 3.75, 0.55, 0, 4.88, 0, 4).geometry.rotateY(Math.PI / 4); gapura.children[gapura.children.length - 1].scale.z = 0.16;
  satukan(gapura);
  const plang1 = teks(gapura, 'KOTA ANTENA', 4.7, 0.76, { bg: null, fg: '#ffe9a8', size: 0.78, y: 4.15, z: 0.17 });
  const plang2 = teks(gapura, 'KOTA TANPA ANTENA', 4.7, 0.76, { bg: null, fg: '#ffe9a8', size: 0.78, y: 4.15, z: 0.17 });

  // ───────── kamera ─────────
  const cam = (x, y, z, lx, ly, lz) => { camera.position.set(x, y, z); camera.lookAt(lx, ly, lz); };
  const camK = (a, b, k) => cam(...[0, 1, 2, 3, 4, 5].map((i) => lerp(a[i], b[i], k)));
  const goyang = (t, k) => { camera.position.x += Math.sin(t * 71) * 0.07 * k; camera.position.y += Math.cos(t * 83) * 0.06 * k; };
  const latar = (geser = 0, putar = 0, g = true) => { kampung.visible = true; blok.position.x = geser; blok.rotation.y = putar; gapura.visible = g; };

  const sets = [], cincinSemua = [], ORIGIN = V(0, 0, 0);
  const set = (a, b, bikin) => { const g = sub(group); const upd = bikin(g); sets.push({ a: S[a], b: S[b], g, upd }); };
  const BARIS = [['ibu', -1.12, 0.1, 0.12], ['rt', 1.2, -0.1, -0.12], ['muda', -2.25, -1.75, 0.16], ['hansip', 2.28, -1.8, -0.16]];

  // 1-2 HOOK: petir menyambar tetangga satu-satu, aku bersih di tengah.
  set(0, 2, (g) => {
    const aku = W(g, 'aku', { z: 1 }), org = BARIS.map(([n, x, z, ry]) => W(g, n, { x, z, ry }));
    const T0 = [0.62, -0.06, 2.1, 1.35], bolts = org.map((_, i) => petir(g, i + 3)), sm = org.map(() => asap(g)), aw = awan(g, 0x59647a, 1.25, 0, 7.1, -1.2), aw2 = awan(g, 0x6b768c, 0.9, -1.9, 7.5, -2.4);
    return (t) => {
      latar(); mood(0.32, kilat(t, T0) * 0.75); const z = easeInOut(clamp01((t - 2.75) / 0.8));
      camK([0, 2.1, 11.6, 0, 3.05, 0], [0, 1.95, 6.3, 0, 1.75, 0], z); camera.position.x += Math.sin(t * 0.7) * 0.12; goyang(t, kilat(t, T0));
      aw.position.x = Math.sin(t * 0.9) * 0.2; aw2.position.x = -1.9 + t * 0.1;
      org.forEach((p, i) => {
        const dt = t - T0[i], kena = dt >= 0, jolt = kena ? Math.max(0, 1 - dt / 0.5) : 0;
        p.g.position.x = p.dasar.x + Math.sin(t * 90 + i) * 0.05 * jolt; p.b.position.y = Math.sin(clamp01(dt / 0.42) * Math.PI) * 0.42;
        p.gosong(kena ? ramp(dt, 0.05, 0.15) : 0); p.mulut(kena ? (dt < 0.9 ? 'o' : 'datar') : 'senyum');
        const up = kena ? 1 - ramp(dt, 0.45, 0.35, easeInOut) : 0; p.tangan(0.16 + up * 2.2, 0, 0.16 + up * 2.2, 0);
        p.alisNaik(kena ? 1 - ramp(dt, 0.8, 0.4) : 0); p.kedip(t, i * 0.61); p.lihat(kena && dt > 0.9 ? Math.sign(-p.dasar.x) * 0.7 : 0, kena ? 0 : 0.8);
        p.ant.bend(kena ? Math.sin(dt * 16) * Math.exp(-dt * 2.4) * 0.9 + ramp(dt, 0.5, 0.5) * (i % 2 ? -0.5 : 0.5) : Math.sin(t * 5) * 0.3); p.ant.g.updateWorldMatrix(true, true);
        bolts[i](t, T0[i], ujung(p), 6.1); sm[i](t + i * 0.3, p.dasar.x * 0.99, p.g.scale.y * 2.25, p.dasar.z, kena ? ramp(dt, 0.2, 0.3) : 0);
      });
      const pilih = t < 0.62 ? 0.9 : t < 1.35 ? -0.9 : t < 2.1 ? 0.9 : t < 2.75 ? -0.9 : 0;
      aku.lihat(pilih, 0.1); aku.k.rotation.y = pilih * 0.3; aku.mulut('datar'); aku.kedip(t, t > 3 ? 1.1 : 0.4); aku.alisNaik(t < 2.7 ? 0.7 : 0);
      // Kalimat 2: menepis abu dari pundak.
      const u = ramp(t, 3.35, 0.3) * (1 - ramp(t, 4.45, 0.3)); aku.tangan(0.16, 0, lerp(0.16, -0.75, u) + Math.sin(t * 20) * 0.12 * u, -2.0 * u); aku.k.rotation.z = u * 0.1;
    };
  });

  // 3 Padahal dulu aku iri: hanger di kepala, jatuh.
  set(2, 3, (g) => {
    const aku = W(g, 'aku', { z: 1.2, x: 0 }), lewat = ['muda', 'hansip', 'ibu', 'rt'].map((n, i) => W(g, n, { z: -0.9 - (i % 2) * 0.7, ry: Math.PI / 2 * 0.8 })), rg = lewat.map(() => cincin(group));
    const han = sub(g), hm = M(0x4d8fd6, 0.4), seg = [[-0.5, 0, 0, 0.27], [0, 0.27, 0.5, 0], [0.5, 0, -0.5, 0]];
    seg.forEach(([a, b, c, d]) => { const l = Math.hypot(c - a, d - b), m = caps(han, hm, 0.03, l, (a + c) / 2, (b + d) / 2, 0); m.rotation.z = Math.atan2(d - b, c - a) - Math.PI / 2; });
    const kait = add(han, new THREE.TorusGeometry(0.1, 0.024, 8, 24, Math.PI * 1.35), hm, 0, 0.44, 0); kait.rotation.z = -0.85; caps(han, hm, 0.024, 0.08, 0, 0.3, 0);
    lewat.forEach((_, i) => cincinSemua.push(rg[i]));
    return (t) => {
      latar(0.6, -0.05, false); mood(0); camK([0.5, 1.9, 7.2, 0, 1.95, 0], [0.25, 1.85, 6.2, 0, 1.85, 0], clamp01(t / 1.7));
      lewat.forEach((p, i) => {
        p.g.position.x = -2.6 + i * 1.5 + t * 0.85; p.jalan(t * 9 + i, 0.5); p.tangan(0.12, Math.sin(t * 9 + i) * 0.5, 0.12, -Math.sin(t * 9 + i) * 0.5);
        p.mulut('senyum'); p.lihat(0.5, 0); p.ant.bend(Math.sin(t * 6) * 0.5); rg[i](t + i * 0.1, ujung(p), 0.85, 0.5);
      });
      const jatuh = clamp01((t - 0.85) / 0.45), jj = jatuh * jatuh; han.position.set(0.02 + jatuh * 0.75, lerp(1.98, 0.25, jj) + Math.sin(jatuh * 3.1) * 0.25, 1.25); han.rotation.z = Math.sin(t * 9) * 0.1 * (1 - jatuh) - jatuh * 2.6;
      aku.mulut(t < 0.85 ? 'senyum' : 'datar'); aku.lihat(t < 0.85 ? 0 : 0.8, t < 0.85 ? 0.9 : lerp(0.3, -0.9, jatuh)); aku.k.rotation.z = -jatuh * 0.12; aku.alisNaik(t < 0.85 ? 1 : 0);
      const u = 1 - ramp(t, 0.9, 0.3); aku.tangan(0.2 + u * 0.9, -0.2, 0.2 + u * 0.9, -0.2);
    };
  });

  // 4 Tukang bakso: mangkuk disodorkan ke kamera sebelum diminta.
  set(3, 4, (g) => {
    const tk = W(g, 'bakso', { x: 0.42, z: 0.1, ry: -0.05 }), c = sub(g, -1.05, 0, -0.6); c.rotation.y = 0.3;
    rbox(c, 0x2f86c9, 2.1, 0.95, 1.05, 0, 0.98, 0); rbox(c, 0xffffff, 2.14, 0.2, 1.09, 0, 1.1, 0, 0.03); rbox(c, 0xf2efe6, 2.3, 0.1, 1.2, 0, 1.5, 0, 0.03);
    [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]].forEach(([x, z]) => cyl(c, 0xf2efe6, 0.035, 0.035, 1.35, x, 2.18, z, 10));
    rbox(c, 0xe4573d, 2.5, 0.14, 1.4, 0, 2.9, 0, 0.05); for (let i = 0; i < 6; i++) rbox(c, i % 2 ? 0xffffff : 0xe4573d, 0.4, 0.28, 0.05, -1.0 + i * 0.4, 2.74, 0.7, 0.02);
    teks(c, 'BAKSO', 1.5, 0.42, { bg: '#ffd23c', fg: '#c23a26', size: 0.8, y: 0.8, z: 0.56 });
    const gelas = new THREE.MeshStandardMaterial({ color: 0xd8f0fa, transparent: true, opacity: 0.25, roughness: 0.1 }), et = add(c, new THREE.BoxGeometry(1, 0.72, 0.8), gelas, -0.45, 1.92, 0); et.castShadow = false;
    const rb = seeded(9); for (let i = 0; i < 16; i++) ball(c, 0x9b6b4a, 0.12, -0.8 + (i % 5) * 0.18, 1.66 + Math.floor(i / 10) * 0.18, -0.2 + rb() * 0.45);
    cyl(c, 0xc9d0d6, 0.32, 0.32, 0.5, 0.55, 1.8, 0); cyl(c, 0x7a5135, 0.29, 0.29, 0.02, 0.55, 2.06, 0);
    [-0.65, 0.65].forEach((x) => { const r = add(c, new THREE.TorusGeometry(0.33, 0.07, 12, 32), 0x2b2f38, x, 0.4, 0.55); r.position.y = 0.4; for (let i = 0; i < 3; i++) { const j = cyl(c, 0xdfe5ea, 0.02, 0.02, 0.64, x, 0.4, 0.55, 8); j.rotation.z = (i * Math.PI) / 3; } });
    satukan(c);
    const mangkuk = () => { const m = sub(g); lathe(m, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, side: THREE.DoubleSide }), [[0.14, 0], [0.16, 0.05], [0.31, 0.16], [0.4, 0.33]], 0, 0, 0); const r = add(m, new THREE.TorusGeometry(0.39, 0.018, 8, 40), 0xd63c2c, 0, 0.32, 0); r.rotation.x = Math.PI / 2;
      cyl(m, 0xd99a55, 0.36, 0.34, 0.03, 0, 0.27, 0, 32); [[0, 0.02], [0.17, 0.1], [-0.16, 0.08], [0.02, -0.18]].forEach(([x, z]) => ball(m, M(0x94623f, 0.5), 0.115, x, 0.33, z)); [0, 1, 2].forEach((i) => { const q = add(m, new THREE.TorusGeometry(0.1 + i * 0.03, 0.016, 6, 24), 0xffe08a, -0.12 + i * 0.1, 0.3, -0.12); q.rotation.x = 1.4; }); [[0.2, -0.1], [-0.2, -0.05], [0.08, 0.2], [-0.05, 0.22]].forEach(([x, z]) => ball(m, 0x5bb04a, 0.05, x, 0.33, z, 1, 0.4, 1)); return m; };
    const m1 = mangkuk(), m2 = mangkuk(), st = asap(g, 6), masuk = cincin(group, 0xff9a5c, 1), rr2 = [0, 1, 2].map(() => cincin(group, 0xff9a5c, 1)); cincinSemua.push(masuk, ...rr2);
    return (t) => {
      latar(-1.2, 0.05, false); mood(0); const k = easeOut(clamp01(t / 2.9)); camK([0.35, 2.0, 7.4, 0.05, 1.95, 0], [0.3, 2.1, 6.5, 0.1, 1.85, 0], k);
      const a = ramp(t, 0.72, 0.3, easeBack), b = ramp(t, 1.75, 0.3, easeBack);
      tk.ant.bend(Math.sin(t * 22) * 0.5 * pulse(t, 0.45, 1.0) + Math.sin(t * 5) * 0.1); tk.alisNaik(pulse(t, 0.5, 1.4)); tk.kedip(t, 1.2); tk.mulut(t > 1.9 ? 'senyum' : 'datar'); tk.lihat(-0.15, 0); tk.g.position.z = 0.1 + a * 0.15;
      tk.tangan(0.1, -1.2 * a, 0.1, -1.2 * b);
      const tip = ujung(tk).clone(); // sinyal lapar: datang dari arah penonton
      rr2.forEach((r, i) => { const f = clamp01((t - 0.02 - i * 0.16) / 0.55); r(0.5, V(lerp(0.1, tip.x, f), lerp(1.0, tip.y, f), lerp(4.6, tip.z, f)), f > 0 && f < 1 ? 0.9 : 0, lerp(0.75, 0.2, f)); });
      masuk(t, tip, pulse(t, 0.5, 1.1), 0.7);
      m1.position.set(0.0, lerp(0.8, 0.98, a), lerp(0.2, 1.15, a)); m1.scale.setScalar(Math.max(0.001, a * 0.85)); m1.rotation.x = 0.35; m2.position.set(0.8, lerp(0.8, 0.98, b), lerp(0.2, 1.15, b)); m2.scale.setScalar(Math.max(0.001, b * 0.85)); m2.rotation.x = 0.35;
      st(t, -0.45, 2.15, -0.7, 0.55);
    };
  });

  // 5 Rapat RT tanpa suara; aku satu-satunya yang tidak dengar apa-apa.
  set(4, 5, (g) => {
    const tk = rbox(g, 0xc9854e, 4.3, 0.06, 3.7, 0, 0.03, 0, 0.02); tk.receiveShadow = true; for (let i = 0; i < 7; i++) rbox(g, i % 2 ? 0xe0b070 : 0x9e4f3b, 4.32, 0.065, 0.13, 0, 0.034, -1.6 + i * 0.53, 0.01);
    const pos = sub(g, 0, 0, -3.1); [-1.9, 1.9].forEach((x) => cyl(pos, 0x8a6242, 0.09, 0.1, 3.3, x, 1.65, 0, 14)); cyl(pos, M(0xb84a45, 0.85, true), 0.2, 3.3, 1.0, 0, 3.75, -0.3, 4).geometry.rotateY(Math.PI / 4); pos.children[2].scale.z = 0.55;
    rbox(pos, 0xf5ead2, 3.6, 1.5, 0.12, 0, 0.9, -0.6); teks(pos, 'RAPAT RT', 2.9, 0.62, { bg: '#c23a26', fg: '#fff3cf', size: 0.8, y: 3.66, z: 1.08 }); const kt = caps(pos, 0x6e452b, 0.13, 0.55, 1.35, 1.9, 0.2); kt.rotation.z = 0.06; satukan(pos);
    const dud = [['rt', 90], ['ibu', 138], ['hansip', 42], ['muda', 186], ['bocah', -4]].map(([n, d]) => { const a = (d * Math.PI) / 180, x = Math.cos(a) * 1.62, z = -Math.sin(a) * 1.5; return W(g, n, { x, z, y: -0.38, ry: Math.atan2(-x, -z) * 0.72, panjang: n === 'rt' ? 1.05 : 0.8 }); });
    const aku = W(g, 'aku', { x: 0, z: 1.35, y: -0.38, ry: Math.PI * 0.86 }); [...dud, aku].forEach((p) => p.kaki.forEach((l, i) => { l.rotation.x = -1.45; l.rotation.z = (i ? -1 : 1) * 0.35; }));
    cyl(g, 0xf4f1e8, 0.34, 0.3, 0.05, 0, 0.09, 0); [[0, 0], [0.13, 0.08], [-0.13, 0.06], [0.02, -0.14]].forEach(([x, z]) => ball(g, 0xd9973f, 0.1, x, 0.17, z, 1.2, 0.8, 0.8));
    const bola = Array.from({ length: 8 }, () => ball(g, glow(0xffe14d), 0.06, 0, 0, 0)), rg = cincin(group); cincinSemua.push(rg);
    return (t) => {
      latar(2.4, 0, false); mood(0); camK([-0.9, 5.0, 10.3, 0, 1.4, -0.6], [0.6, 4.4, 9.7, 0, 1.5, -0.6], easeInOut(clamp01(t / 2.6)));
      const ang = pulse(t, 0.75, 1.15) + pulse(t, 1.15, 1.55), vote = ramp(t, 1.75, 0.22, easeBack);
      dud.forEach((p, i) => { p.k.rotation.x = ang * 0.3; p.ant.bend(Math.sin(t * 6.5) * 0.35); p.mulut('datar'); p.kedip(t, 0.2); p.tangan(0.2, -0.75, lerp(0.2, 2.75, vote), lerp(-0.75, 0, vote)); p.lihat(0, 0); });
      const u = dud.map((p) => ujung(p).clone()); rg(t, u[0], 0.9, 0.75);
      bola.forEach((b, i) => { const a = u[i % 5], c = u[(i * 2 + 1 + Math.floor(i / 5)) % 5 === i % 5 ? (i + 1) % 5 : (i * 2 + 1 + Math.floor(i / 5)) % 5], f = (t * 1.35 + i * 0.283) % 1; b.position.lerpVectors(a, c, f); b.position.y += Math.sin(f * Math.PI) * 0.55; b.scale.setScalar(0.062 * (0.4 + Math.sin(f * Math.PI))); });
      const v2 = ramp(t, 2.12, 0.2, easeBack); aku.k.rotation.y = Math.sin(t * 4.2) * 0.75 * (1 - v2); aku.lihat(Math.sin(t * 4.2), 0); aku.tangan(0.2, -0.75, lerp(0.2, 2.6, v2), lerp(-0.75, 0, v2)); aku.kedip(t);
    };
  });

  // 6 Kucing: sinyal masuk terus, tidak dibalas.
  let badgePop = [0.25, 0.75, 1.2, 1.65];
  set(5, 6, (g) => {
    const tb = sub(g, 0, 0, -0.1); rbox(tb, 0xe9826a, 5.4, 1.5, 0.6, 0, 0.75, 0, 0.04); rbox(tb, 0xf5ead2, 5.6, 0.16, 0.78, 0, 1.56, 0, 0.05);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) if ((r * 3 + c * 5) % 4 < 2) rbox(tb, (r + c) % 2 ? 0xdb735c : 0xf09a83, 0.56, 0.2, 0.05, -2.4 + c * 0.67 + (r % 2) * 0.3, 0.2 + r * 0.28, 0.3, 0.02);
    const k = sub(g, 0.15, 1.64, 0), or = 0xf29a3f, tua = 0xd9762a, putih = 0xfff4e2; ball(k, or, 0.62, 0, 0.5, -0.05, 0.92, 0.95, 0.9); ball(k, putih, 0.4, 0, 0.42, 0.26, 0.85, 1.05, 0.7); [-1, 1].forEach((s) => { ball(k, or, 0.3, s * 0.42, 0.2, 0.1, 0.8, 0.75, 1.1); ball(k, putih, 0.14, s * 0.18, 0.08, 0.5, 1, 0.65, 1.2); });
    const h = sub(k, 0, 1.05, 0.12); ball(h, or, 0.5, 0, 0.28, 0, 1.12, 0.92, 0.92); [-1, 1].forEach((s) => { const e = add(h, new THREE.ConeGeometry(0.19, 0.34, 4), or, s * 0.34, 0.74, 0); e.rotation.z = -s * 0.28; const f = add(h, new THREE.ConeGeometry(0.11, 0.22, 4), 0xf7b6a0, s * 0.335, 0.72, 0.08); f.rotation.z = -s * 0.28; ball(h, putih, 0.14, s * 0.1, 0.14, 0.4, 1, 0.8, 0.7); for (let i = 0; i < 2; i++) { const w = cyl(h, 0xffffff, 0.008, 0.008, 0.42, s * 0.42, 0.16 - i * 0.08, 0.42, 6); w.rotation.z = Math.PI / 2 + s * (0.12 - i * 0.2); } });
    ball(h, 0xe0705f, 0.05, 0, 0.21, 0.505, 1.2, 0.8, 0.7); [-0.14, 0, 0.14].forEach((x) => { const s = caps(h, tua, 0.03, 0.12, x, 0.65, 0.29); s.rotation.x = -0.75; }); const mt = [-1, 1].map((s) => { const e = sub(h, s * 0.2, 0.36, 0.405); ball(e, M(0xd9e86a, 0.3), 0.115, 0, 0, 0, 1, 1, 0.5); const p = sub(e, 0, 0, 0.05); ball(p, M(0x17171c, 0.3), 0.06, 0, 0, 0, 0.6, 1.4, 0.4); const l = caps(h, tua, 0.026, 0.2, s * 0.2, 0.44, 0.445); l.rotation.z = Math.PI / 2; return { e, p, l }; });
    const a = antena(h, 'kelinci', 0x57d08c, 0.85); a.g.position.set(0, 0.72, 0.05); const ek = sub(k, 0.5, 0.15, -0.1), ekor = []; let cur = ek; for (let i = 0; i < 8; i++) { cur = sub(cur, 0, i ? 0.15 : 0, 0); ball(cur, i > 5 ? putih : i % 2 ? tua : or, 0.105, 0, 0, 0); ekor.push(cur); }
    satukan(tb);
    const ibu = W(g, 'ibu', { x: -0.95, z: 0.8, ry: 0.6, s: 0.74 }), rg = cincin(group), rk = cincin(group, 0x57d08c); cincinSemua.push(rg, rk);
    const jln = [0, 1, 2, 3].map(() => ball(g, glow(0xffe14d), 0.07, 0, 0, 0)), badge = ['1', '12', '57', '99+'].map((s) => { const b = teks(g, s, 0.72, 0.55, { bg: '#e8392f', fg: '#ffffff', size: 0.7, radius: 0.5, x: 0.95, y: 4.5, z: 0.5 }); b.renderOrder = 5; return b; });
    pisang(g, 2.4, -1.4, 1.35); pohon(g, -2.7, -2, 1.35, 0x6fb95f);
    return (t) => {
      latar(-2.2, 0.08, false); mood(0); camK([0.25, 2.35, 8.0, 0.02, 2.3, 0], [0.05, 2.75, 7.0, 0.04, 2.6, 0], easeInOut(clamp01(t / 2.8)));
      const pal = ramp(t, 1.7, 0.6, easeInOut); h.rotation.y = pal * 0.85; h.rotation.x = -pal * 0.18; h.rotation.z = Math.sin(t * 2) * 0.03; const buka = lerp(0.62, 0.06, ramp(t, 2.0, 0.3)); mt.forEach((m) => { m.e.scale.y = buka; m.l.position.y = 0.355 + 0.115 * buka; m.p.position.x = lerp(-0.03, 0.03, pal); });
      ekor.forEach((q, i) => { q.rotation.z = -0.25 + Math.sin(t * 3 - i * 0.4) * 0.2 + (i > 3 ? 0.3 : 0); }); a.bend(Math.sin(t * 14) * 0.18, 0); k.scale.y = 1 + Math.sin(t * 3) * 0.012;
      ibu.tangan(0.2, -0.3, 2.5 + Math.sin(t * 12) * 0.35, 0); ibu.k.rotation.x = -0.3; ibu.lihat(0.4, 0.8); ibu.ant.bend(Math.sin(t * 9) * 0.5); ibu.mulut(t > 1.9 ? 'datar' : 'senyum');
      const s0 = ujung(ibu).clone(); a.tip.updateWorldMatrix(true, false); const s1 = a.tip.getWorldPosition(V(0, 0, 0)); rg(t, s0, 0.9, 0.45); rk(t, s1, 0.75, 0.35);
      jln.forEach((b, i) => { const f = (t * 1.5 + i * 0.25) % 1; b.position.lerpVectors(s0, s1, f); b.position.y += Math.sin(f * Math.PI) * 0.6; });
      badge.forEach((b, i) => { b.visible = t >= badgePop[i] && t < (badgePop[i + 1] ?? 9); b.scale.setScalar(ramp(t, badgePop[i] - 0.03, 0.22, easeBack) * (1 + i * 0.09)); b.quaternion.copy(camera.quaternion); });
    };
  });

  // 7 Aku harus ngetuk pintu. Tetangga: antenanya jadi tanda tanya.
  set(6, 7, (g) => {
    const r = rumah(g, { x: 0.35, z: -1.6, w: 5.2, h: 3.0, d: 2.6, dinding: 0xf2a08c, atap: 0x9d4b45, pintu: 0x2f7a78, buka: true, tiang: false }), aku = W(g, 'aku', { x: -0.62, z: 0.5, ry: 1.75 });
    const tg = W(g, 'hansip', { x: 0.75, z: -0.62, y: 0.12, ry: -0.35, antena: 'tanya', panjang: 0.55, s: 0.86 }); rbox(g, 0xb5533c, 1.5, 0.05, 0.7, 0.7, 0.03, 0.35, 0.02);
    [[-2.05, 0x5fae5a], [2.35, 0x6fb95f]].forEach(([x, c]) => { cyl(g, 0xc96f4a, 0.27, 0.2, 0.42, x, 0.21, 0.35); ball(g, c, 0.36, x, 0.65, 0.35); ball(g, 0xf7d070, 0.07, x - 0.15, 0.85, 0.62); ball(g, 0xf26d6d, 0.07, x + 0.16, 0.7, 0.68); });
    const tok = [[-0.85, 2.7], [0.05, 3.08], [0.85, 2.72]].map(([x, y], i) => { const s = seruan(g, 'TOK', 0.88, 0.45); s.position.set(x, y, 0.9); s.rotation.z = [0.12, -0.06, -0.14][i]; return s; });
    return (t) => {
      latar(0, 0, false); blok.visible = false; mood(0); const k = easeInOut(clamp01((t - 1.2) / 0.7)); camK([-0.5, 1.95, 7.6, 0.05, 1.9, 0], [0.12, 1.85, 6.5, 0.02, 1.8, 0], k);
      const T = [0.55, 0.85, 1.15], kn = T.reduce((m, q) => m + pulse(t, q - 0.12, q + 0.1), 0); aku.tangan(0.12, 0, 0.12, -1.05 - kn * 0.55); tok.forEach((s, i) => { s.visible = t >= T[i] && t < 1.72; s.scale.setScalar(ramp(t, T[i], 0.14, easeBack)); });
      const b = ramp(t, 1.45, 0.3); r.daun.rotation.y = b * 1.9; tg.g.visible = t > 1.4; tg.g.position.z = lerp(-1.0, -0.05, b); tg.ant.bend(Math.sin(t * 8) * 0.14); tg.alisNaik(1); tg.lihat(-0.8, 0); tg.mulut('datar'); tg.kedip(t, 0.6);
      const nol = ramp(t, 1.75, 0.3, easeInOut); aku.k.rotation.y = -nol * 1.25; aku.g.rotation.y = lerp(1.75, 1.35, nol); aku.kedip(t, 0.25); aku.lihat(nol * -0.3, 0); if (t > 1.6) aku.tangan(0.12, 0, 0.12, lerp(-1.05, 0, ramp(t, 1.6, 0.3)));
    };
  });

  // 8 Pesanan sembilan tahun: aku tumbuh, pohon tumbuh, status tetap.
  set(7, 8, (g) => {
    const aku = W(g, 'aku', { x: 0.45, z: 0.6, ry: -0.12 }), ph = pohon(g, -1.75, -1.2, 1, 0x5fae5a), kp = sub(g, -0.72, 0, 0.75); cyl(kp, 0x8a6242, 0.06, 0.07, 1.1, 0, 0.55, 0, 12); const ks = rbox(kp, 0xe4573d, 0.62, 0.46, 0.5, 0, 1.25, 0, 0.1); rbox(kp, 0x2b2f38, 0.36, 0.05, 0.03, 0, 1.32, 0.26, 0.01); rbox(kp, KUNING, 0.05, 0.3, 0.05, 0.35, 1.42, 0, 0.01);
    rumah(g, { x: 1.7, z: -3.2, w: 3.2, h: 2.5, dinding: 0x8fd0c4, atap: 0xb84a45, pintu: 0xe07a4b, ry: -0.15, tiang: false });
    const rmp = Array.from({ length: 16 }, (_, i) => { const c = add(g, new THREE.ConeGeometry(0.06, 0.55, 5), i % 2 ? 0x6fb95f : 0x86c76f, -1.3 + ((i * 0.37) % 2.9), 0, 0.25 + ((i * 0.53) % 0.8) - 0.1); c.geometry.translate(0, 0.27, 0); c.rotation.z = ((i * 7) % 5 - 2) * 0.12; return c; });
    const kartu = Array.from({ length: 9 }, (_, i) => teks(g, [{ s: 'Pesanan: 1 antena', fg: '#33415c', size: 0.5 }, { s: `Tahun ke-${i + 1}`, fg: '#e8392f', size: 0.82 }, { s: 'Status: sedang dikemas', fg: '#2c8f6f', size: 0.46 }], 3.0, 1.45, { bg: '#ffffff', radius: 0.12, y: 4.05, z: 0.2 }));
    return (t) => {
      latar(0, 0, false); blok.visible = false; const th = Math.min(8, Math.floor(clamp01((t - 0.15) / 1.95) * 8.99)), f = clamp01((t - 0.15) / 1.95), sg = 0.5 + 0.5 * Math.cos(f * Math.PI * 2 * 4); mood(0, 0, lerp(0.72, 1, sg)); camK([0.2, 2.3, 9.0, 0, 2.4, 0], [0, 2.25, 8.1, 0, 2.35, 0], clamp01(t / 2.7));
      kartu.forEach((c, i) => { c.visible = i === th; c.scale.setScalar(ramp(t, 0, 0.25, easeBack) * (1 + 0.05 * Math.sin(clamp01(((f * 8.99) % 1) * 2) * Math.PI) * (f < 1 ? 1 : 0))); });
      const s = lerp(0.42, 0.92, f); aku.g.scale.setScalar(s); aku.mulut(t < 0.5 ? 'senyum' : 'datar'); aku.lihat(t > 2.2 ? 0 : -0.7, t > 2.2 ? 0 : 0.1); aku.k.rotation.y = t > 2.15 ? 0 : -0.45; aku.kedip(t, 0.05); aku.b.scale.y = 1 + Math.sin(t * 9) * 0.015; ph.scale.setScalar(lerp(0.3, 1.3, f)); rmp.forEach((r) => { r.scale.y = 0.05 + f * 1.05; }); kp.rotation.z = f * 0.16; ks.rotation.z = 0;
    };
  });

  // 9 Musim hujan: payung semua orang ada lubang buat antena.
  set(8, 9, (g) => {
    const org = [['ibu', -1.35, 0.4, 0xf26d6d], ['rt', 0.1, -0.7, 0xffc62e], ['muda', 1.45, 0.3, 0x57b0e6]].map(([n, x, z, c]) => { const p = W(g, n, { x, z }), u = sub(g, x, 0, z), m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide, flatShading: true }); add(u, new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0.07, 1.08), m, 0, 1.75, 0).scale.set(0.85, 0.75, 0.85); cyl(u, 0x3b4452, 0.02, 0.02, 1.35, 0.42, 1.75, 0.22, 8); return { p, u }; });
    const aw = [[-6, 7.2, -2, 1.7], [6.5, 7.6, -3, 1.8], [-4.5, 9, -6, 2.2], [5.5, 9.4, -7, 2.4]].map(([x, y, z, s], i) => ({ g: awan(g, i % 2 ? 0x667389 : 0x545f76, s, x, y, z), x }));
    return (t) => {
      latar(0, 0, true); plang1.visible = true; plang2.visible = false; const k = ramp(t, 0, 0.75, easeInOut); mood(k); hujan(t, ramp(t, 0.35, 0.4)); camK([0, 2.9, 12.2, 0, 3.4, 0], [0, 2.3, 10.6, 0, 3.1, 0], easeOut(t / 1.6));
      aw.forEach((a, i) => { a.g.position.x = lerp(a.x * 1.7, a.x * 0.24, k) + (i > 1 ? 0 : Math.sin(t) * 0.1); });
      org.forEach(({ p, u }, i) => { const o = ramp(t, 0.25 + i * 0.13, 0.28, easeBack); u.scale.set(0.12 + 0.88 * o, 1, 0.12 + 0.88 * o); u.children[0].position.y = 1.72 + 0.08 * o; p.tangan(0.2, 0, 0.35, -1.5); p.ant.bend(Math.sin(t * 6 + i) * 0.22); p.kedip(t, i); p.lihat(0, 0.9 * (1 - o)); p.k.rotation.x = -0.12 * (1 - o); });
    };
  });

  // 10 Petir suka yang tinggi dan runcing: kamera di pucuk antena.
  set(9, 10, (g) => {
    const rt = W(g, 'rt', { x: 0.35, panjang: 2.3, jabrik: true }), aku = W(g, 'aku', { x: -1.0, z: 0.45, ry: 0.2 }), b1 = petir(g, 21), b2 = petir(g, 34), sm = asap(g, 7), aw = awan(g, 0x545f76, 1.5, 0.3, 8.4, -1.5);
    const T = [0.3, 1.45];
    return (t) => {
      latar(1.4, 0.05, false); hujan(t, 1); const fl = kilat(t, T); mood(1, fl); camK([1.7, 5.7, 6.6, 0.35, 5.0, 0], [0.1, 2.5, 8.8, -0.2, 2.9, 0], ramp(t, 0.72, 0.6, easeInOut)); goyang(t, fl); aw.position.x = 0.3 + Math.sin(t) * 0.1;
      const d1 = t - T[0], d2 = t - T[1], d = d2 > 0 ? d2 : d1, j = d > 0 ? Math.max(0, 1 - d / 0.45) : 0; rt.ant.bend(d > 0 ? Math.sin(d * 18) * Math.exp(-d * 3) * 0.5 : Math.sin(t * 5) * 0.08); rt.gosong(d1 > 0 ? (d2 > 0 ? 1 : 0.55) * ramp(d1, 0, 0.12) : 0); rt.b.position.y = d > 0 ? Math.sin(clamp01(d / 0.4) * Math.PI) * 0.3 : 0; rt.g.position.x = 0.35 + Math.sin(t * 95) * 0.05 * j; rt.tangan(0.2 + j * 2.1, 0, 0.2 + j * 2.1, 0); rt.mulut(j > 0 ? 'o' : 'datar'); rt.lihat(0, j > 0 ? 0 : 0.2); rt.kedip(t, 1);
      const u = ujung(rt); b1(t, T[0], u, 7.9); b2(t, T[1], u, 7.9); sm(t, 0.35, 2.35, 0, ramp(t, 0.6, 0.3)); aku.k.rotation.set(-0.15, 0.35, 0); aku.lihat(0.8, 0.7); aku.mulut(d1 > 0 && d1 < 0.8 || d2 > 0 ? 'o' : 'datar'); aku.alisNaik(1);
    };
  });

  // 11 Panik dalam diam: lari keliling, antena layu, mulut tertutup.
  set(10, 11, (g) => {
    const org = ['rt', 'ibu', 'hansip', 'muda', 'bakso', 'bocah'].map((n) => W(g, n)), aku = W(g, 'aku');
    const ik = sub(g, 0, 4.15, 0); const pn = teks(ik, 'TIDAK ADA SINYAL', 3.1, 0.62, { bg: '#e8392f', fg: '#ffffff', size: 0.62, radius: 0.3 }); pn.renderOrder = 5;
    return (t) => {
      latar(-0.6, -0.04, false); hujan(t, 0.8); mood(0.92); camK([0, 7.4, 10.2, 0, 1.35, 0], [0.4, 6.4, 9.4, 0, 1.4, 0], easeInOut(clamp01(t / 2.6)));
      org.forEach((p, i) => { const a = (i / 6) * Math.PI * 2 + t * 2.1, r = 1.72; p.g.position.set(Math.cos(a) * r, 0, -Math.sin(a) * r * 1.3); p.g.rotation.y = a + Math.PI + 0.25; p.jalan(t * 17 + i * 1.3, 0.85); p.tangan(2.6 + Math.sin(t * 20 + i) * 0.3, 0, 2.6 - Math.sin(t * 20 + i) * 0.3, 0); p.ant.bend((i % 2 ? 1 : -1) * 2.5 + Math.sin(t * 15 + i) * 0.35, 0.3); p.mulut('datar'); p.alisNaik(1); p.lihat(0, 0); });
      ik.quaternion.copy(camera.quaternion); pn.scale.setScalar(ramp(t, 0.02, 0.22, easeBack)); pn.visible = t < 1.35 ? (t * 5) % 1 < 0.82 : true;
      aku.k.rotation.y = Math.sin(t * 2.4) * 0.6; aku.lihat(Math.sin(t * 2.4) * 0.8, 0); aku.kedip(t, 0.9); aku.mulut('datar');
    };
  });

  // 12 Dari pintu ke pintu.
  set(11, 12, (g) => {
    const X = [-5.2, 0, 5.2], rs = [[0xf7d070, 0xc4573f, 0x2f7a78], [0x9cc7ea, 0xb84a45, 0xe07a4b], [0xb9a7de, 0x9d4b45, 0xd64f4f]].map(([d, a, p], i) => rumah(g, { x: X[i] - 0.35, z: -1.6, w: 4.7, h: 2.9, dinding: d, atap: a, pintu: p, buka: true }));
    const tg = ['ibu', 'bakso', 'muda'].map((n, i) => W(g, n, { x: X[i] + 0.12, y: 0.12, s: 0.85, ry: -0.3 })), aku = W(g, 'aku', { z: 0.75 }), tok = X.map((x) => { const s = seruan(g, 'TOK TOK', 1.75, 0.56); s.position.set(x - 0.1, 3.1, 0.9); return s; });
    return (t) => {
      latar(0, 0, false); blok.visible = false; hujan(t, 0.75); mood(0.85); lampuJendela.emissiveIntensity = 0.75;
      const T = [0.05, 0.75, 1.45], hx = X.map((x) => x - 1.0); const k1 = easeInOut(clamp01((t - 0.38) / 0.32)), k2 = easeInOut(clamp01((t - 1.08) / 0.32)), x = lerp(lerp(hx[0], hx[1], k1), hx[2], k2), lari = Math.max(pulse(t, 0.38, 0.7), pulse(t, 1.08, 1.4)); aku.g.position.x = x; aku.jalan(t * 26, 0.95 * lari); aku.g.rotation.y = 1.45; cam(x + 0.9, 2.0, 8.4, x + 0.95, 2.1, 0);
      const kn = T.reduce((m, q) => m + pulse(t, q, q + 0.13) + pulse(t, q + 0.15, q + 0.28), 0); aku.tangan(0.12, Math.sin(t * 26) * lari, 0.12, lari > 0 ? -Math.sin(t * 26) * lari : -1.0 - kn * 0.6);
      T.forEach((q, i) => { tok[i].visible = t >= q; tok[i].scale.setScalar(ramp(t, q, 0.13, easeBack)); tok[i].rotation.z = (i % 2 ? -1 : 1) * 0.07; const b = ramp(t, q + 0.24, 0.2); rs[i].daun.rotation.y = b * 1.9; const p = tg[i]; p.g.visible = b > 0; p.g.position.z = lerp(-1, -0.02, b); p.ant.bend((i % 2 ? 1 : -1) * 2.3 + Math.sin(t * 12) * 0.2, 0.3); p.alisNaik(1); p.lihat(-0.7, 0); });
      if (t > 1.78) { aku.k.rotation.y = -1.0 * ramp(t, 1.78, 0.2); } else aku.k.rotation.y = -0.25; aku.kedip(t, 0.5);
    };
  });

  // 13 "Copot dulu antenanya."
  set(12, 13, (g) => {
    const aku = W(g, 'aku', { z: 0.6 }), org = [['ibu', -1.5, 0.3], ['rt', -0.5, -0.3], ['hansip', 0.55, -0.3], ['muda', 1.52, 0.3]].map(([n, x, z]) => W(g, n, { x, z, s: 0.98, jabrik: false })), pl = org.map((p) => { const s = seruan(g, 'PLOP', 0.92, 0.46); s.position.set(p.dasar.x, 2.75, 0.8); return s; });
    const T = [0.74, 0.9, 1.06, 1.22];
    return (t) => {
      latar(2.2, 0.05, false); hujan(t, 0.7); mood(0.85); const satu = t < 0.62; aku.g.visible = satu; org.forEach((p) => { p.g.visible = !satu; });
      if (satu) { camK([0.15, 1.9, 5.2, 0, 1.75, 0], [0, 1.9, 4.7, 0, 1.75, 0], t / 0.62); aku.mulut(Math.floor(t * 9) % 2 ? 'o' : 'datar'); aku.tangan(0.16, 0, 2.35 + Math.sin(t * 14) * 0.12, -0.35); aku.kedip(t, 1); aku.lihat(0, 0); } else camK([0, 2.2, 10.8, 0, 2.7, 0], [0, 2.2, 10.2, 0, 2.7, 0], (t - 0.62));
      org.forEach((p, i) => { const d = t - T[i], tar = clamp01((t - 0.62) / (T[i] - 0.62)), a = p.ant.g; const top = 0.9; if (d < 0) { a.position.set(0, top, -0.03); a.rotation.z = 0; p.b.scale.y = 1 + tar * 0.07; p.ant.bend(0); } else { a.position.set((p.dasar.x) * d * 0.7, top + d * 6.4 - d * d * 4.2, -0.03); a.rotation.z = -d * 9 * (i % 2 ? 1 : -1); p.b.scale.y = 1 - Math.sin(clamp01(d / 0.25) * Math.PI) * 0.12; } const u = d < 0 ? 1 : 1 - ramp(d, 0.05, 0.2); p.tangan(0.16 + u * 2.5, 0, 0.16 + u * 2.5, 0); p.mulut(d < 0 ? 'datar' : d < 0.25 ? 'o' : 'senyum'); p.alisNaik(d < 0 ? 0 : 1); p.lihat(0, d < 0 ? 0.4 : 0.9); pl[i].visible = d >= 0 && d < 0.45; pl[i].scale.setScalar(ramp(d, 0, 0.12, easeBack)); pl[i].position.y = 2.65 + d * 0.5; });
      if (satu) pl.forEach((s) => { s.visible = false; });
    };
  });

  // 14 Petirnya bingung: turun, celingak-celinguk, balik lagi.
  set(13, 14, (g) => {
    const org = [...BARIS.slice(0, 2).map(([n, x, z]) => [n, x * 1.1, z]), ['hansip', 2.0, -1.3], ['muda', -2.0, -1.3]].map(([n, x, z]) => W(g, n, { x, z, ...polos })), aku = W(g, 'aku', { z: 0.9 }), aw = awan(g, 0x545f76, 1.45, 0, 7.0, -0.6);
    const pt = sub(g, 0, 5, 0.3), sh = new THREE.Shape(); [[-0.15, 1.9], [0.62, 1.9], [0.25, 0.7], [0.72, 0.7], [-0.32, -1.25], [-0.05, 0.12], [-0.55, 0.12]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
    add(pt, new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 4 }), new THREE.MeshStandardMaterial({ color: 0xffd02b, emissive: 0xffb300, emissiveIntensity: 0.55, roughness: 0.45 }), 0, 0, -0.11);
    const mt = [-0.17, 0.2].map((x) => { const e = sub(pt, x, 0.5, 0.2); ball(e, M(0xffffff, 0.4), 0.17, 0, 0, 0, 1, 1.15, 0.5); const p = ball(e, M(0x17171c, 0.3), 0.085, 0, 0, 0.07, 1, 1, 0.5); return p; }); const tn = teks(g, '?', 0.7, 0.85, { bg: null, fg: '#ffffff', size: 1.0, x: 1.0, y: 5.6, z: 0.8 });
    return (t) => {
      latar(0, 0, false); hujan(t, 0.5 * (1 - ramp(t, 1.1, 0.4))); mood(lerp(0.8, 0.45, ramp(t, 1.15, 0.45))); cam(Math.sin(t) * 0.15, 2.2, 11.4, 0, 3.35, 0);
      const tr = ramp(t, 0, 0.3, easeBack), nk = ramp(t, 1.3, 0.25, easeInOut); pt.position.y = lerp(8.2, 4.3, tr) + nk * 4.2 + Math.sin(t * 9) * 0.05; const L = t < 0.4 ? 0 : t < 0.78 ? -1 : t < 1.15 ? 1 : 0; mt.forEach((p) => { p.position.x = L * 0.075; p.position.y = t < 0.4 || t > 1.15 ? -0.06 : -0.03; }); pt.rotation.z = L * 0.13; pt.rotation.y = L * 0.4; pt.visible = nk < 0.98;
      tn.visible = t > 0.45 && t < 1.35; tn.scale.setScalar(ramp(t, 0.45, 0.2, easeBack)); tn.rotation.z = Math.sin(t * 8) * 0.12;
      [...org, aku].forEach((p) => { p.k.rotation.x = -0.28; p.k.rotation.y = -Math.sign(p.dasar.x) * 0.15; p.lihat(L * 0.4, 0.95); p.kedip(t, 1.5); p.mulut('datar'); });
    };
  });

  // 15 Besoknya paket datang.
  set(14, 15, (g) => {
    const kr = warga(g, { gaya: 'helm', aksen: 0xf26a2e, baju: 0xf26a2e, celana: 0x2e3440, kulit: KULIT[1], x: 1.22, z: 0.0, ry: -0.6 }), aku = W(g, 'aku', { x: -1.18, z: 0.2, ry: 0.5 });
    const pk = sub(g, 0, 0, 0.8); rbox(pk, 0xc9935c, 0.95, 0.62, 0.75, 0, 0.31, 0, 0.03); rbox(pk, 0xead9b0, 0.17, 0.63, 0.76, 0, 0.315, 0, 0.03); teks(pk, 'ANTENA', 0.62, 0.22, { bg: '#ffffff', fg: '#c23a26', size: 0.72, y: 0.33, z: 0.395 }); const tutup = [-1, 1].map((s) => { const q = sub(pk, s * 0.475, 0.62, 0); rbox(q, 0xd8a56e, 0.475, 0.04, 0.75, -s * 0.2375, 0.02, 0, 0.01); return q; });
    const an = antena(pk, 'emas', MERAH, 1.35), rg = cincin(group); cincinSemua.push(rg); rumah(g, { x: -2.4, z: -3.8, w: 3.2, h: 2.5, dinding: 0xf7d070, atap: 0xc4573f, ry: 0.25, tiang: false }); pohon(g, 2.6, -3.2, 1.3);
    return (t) => {
      latar(0, 0, false); blok.visible = false; mood(0); camK([0.2, 2.2, 8.8, 0, 1.95, 0], [0, 2.05, 8.1, 0, 1.95, 0.2], easeInOut(clamp01((t - 0.3) / 1.1)));
      const j = clamp01(t / 0.38); pk.position.y = lerp(1.5, 0, j * j) + Math.sin(clamp01((t - 0.38) / 0.22) * Math.PI) * 0.12; pk.scale.y = 1 - pulse(t, 0.36, 0.52) * 0.15; const b = ramp(t, 0.8, 0.22, easeBack); tutup[0].rotation.z = b * 2.2; tutup[1].rotation.z = -b * 2.2; const u = ramp(t, 0.86, 0.4, easeBack); an.g.visible = t > 0.84; an.g.position.y = lerp(-0.7, 0.62, u); an.g.scale.setScalar(lerp(0.35, 0.8, clamp01(u))); an.bend(Math.sin(t * 20) * 0.5 * Math.exp(-(t - 0.86) * 3));
      an.tip.updateWorldMatrix(true, false); rg(t, an.tip.getWorldPosition(V(0, 0, 0)), ramp(t, 1.15, 0.2), 0.8);
      const l = 1 - ramp(t, 0.15, 0.3); kr.tangan(0.15, -1.3 * l, 0.15 + 2.3 * ramp(t, 1.0, 0.25), -1.3 * l); kr.mulut('senyum'); kr.lihat(-0.5, -0.4); aku.tangan(0.2, -0.5 * u, 0.2, -0.5 * u); aku.lihat(0.5, lerp(-0.8, 0.2, clamp01(u))); aku.k.rotation.x = lerp(0.22, 0, clamp01(u)); aku.mulut(u > 0.5 ? 'senyum' : 'datar'); aku.alisNaik(clamp01(u));
    };
  });

  // 16 Dibalik: sekarang cuma aku yang punya antena. Awan kembali. Loop ke hook.
  set(15, 16, (g) => {
    const aku = W(g, 'aku', { z: 1, antena: 'emas', panjang: 1.05, jabrik: true }), org = BARIS.map(([n, x, z, ry]) => W(g, n, { x, z, ry, ...polos })), aw = awan(g, 0x59647a, 1.25, 0, 7.1, -1.2), bt = petir(g, 4), rg = cincin(group), sm = asap(g); cincinSemua.push(rg); const TB = 3.68;
    return (t) => {
      latar(); plang1.visible = false; plang2.visible = true; const fl = kilat(t, [TB]), ms = ramp(t, 2.0, 0.9, easeInOut); mood(0.32 * ms, fl * 0.9); camK([0, 1.95, 7.6, 0, 2.15, 0], [0, 2.1, 11.6, 0, 3.05, 0], ramp(t, 0.5, 1.5, easeInOut)); goyang(t, fl);
      aw.position.x = lerp(-7.5, 0, ms); const mundur = ramp(t, 2.55, 0.25, easeInOut) * 0.42 + ramp(t, 3.05, 0.25, easeInOut) * 0.42;
      org.forEach((p, i) => { const s = Math.sign(p.dasar.x), f = pulse(t, 2.55, 2.8) + pulse(t, 3.05, 3.3); p.g.position.x = p.dasar.x + s * mundur * (i < 2 ? 0.55 : 0.12); p.b.position.y = f * 0.12; const atas = ramp(t, 2.2, 0.3); p.k.rotation.x = -0.22 * atas * (1 - ramp(t, 3.3, 0.2)); p.lihat(t > 3.3 ? -s * 0.9 : 0, t > 3.3 ? 0 : atas * 0.95); p.kedip(Math.min(t, 3.0), i * 0.61); p.mulut(t < 2.2 ? 'senyum' : 'datar'); p.tangan(0.16, 0, 0.16, 0); });
      const d = t - TB; aku.mulut(d >= 0 ? 'o' : t < 3.2 ? 'senyum' : 'datar'); aku.lihat(0, d >= 0 ? 0 : ramp(t, 3.2, 0.2) * 0.95); aku.kedip(t, 0.7); const pg = ramp(t, 0.1, 0.35, easeBack) * (1 - ramp(t, 3.15, 0.3)); aku.tangan(0.16 + pg * 0.75 + (d >= 0 ? 2.2 : 0), 0, 0.16 + pg * 0.75 + (d >= 0 ? 2.2 : 0), 0);
      aku.gosong(d >= 0 ? ramp(d, 0.05, 0.15) : 0); aku.b.position.y = d >= 0 ? Math.sin(clamp01(d / 0.42) * Math.PI) * 0.42 : 0; aku.ant.bend(Math.sin(t * 5) * 0.2); aku.ant.g.updateWorldMatrix(true, true); const u = ujung(aku); bt(t, TB, u, 6.1, 0.6); rg(t, u, d >= 0 ? 0 : 0.9, 0.85); sm(t, 0, 2.2, 1, d >= 0.1 ? 0.8 : 0);
    };
  });

  function update(t) {
    t = Math.min(Math.max(t, 0), DUR - 1e-4);
    // Kembalikan semua yang dipakai bersama ke keadaan awal, supaya frame tidak bergantung urutan.
    blok.visible = true; plang1.visible = true; plang2.visible = false; rain.visible = false; antenaAtap.forEach((a) => { a.visible = t < S[13]; }); lampuJendela.emissiveIntensity = 0;
    cincinSemua.forEach((r) => r(0, ORIGIN, 0));
    for (const s of sets) { s.g.visible = t >= s.a && t < s.b; }
    for (const s of sets) if (s.g.visible) { camera.up.set(0, 1, 0); s.g.updateWorldMatrix(true, false); s.upd(t - s.a); }
  }
  return { group, duration: DUR, update };
}
