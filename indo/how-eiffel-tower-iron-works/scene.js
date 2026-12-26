// Menara Eiffel kalau dilelehkan cuma setebal 6 cm.
// Semua gerak dihitung langsung dari t: tanpa Math.random, tanpa jam dinding,
// tanpa state antar-frame. Tiap shot punya set sendiri, hanya satu yang tampil.

export const DURATION = 38.4;

// Batas shot (detik). Kalimat naskah di script.json memakai batas yang sama.
const CUT = {
  melt: 0, feet: 1.75, cube: 3.4, sheet: 6.1, brittle: 9.3, puddle: 12.7,
  tough: 16.2, frame: 18.8, build: 22.2, rivet: 26.5, wind: 30.1, top: 31.9,
  inside: 33.6, air: 36.5, end: DURATION,
};

export function build(THREE, H, { scene, camera }) {
  const { clamp01, lerp, easeOut, easeInOut, easeBack, ramp } = H;
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
  const fract = (v) => v - Math.floor(v);
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  // ---------- Palet khas: cokelat Eiffel, besi cair, krem bengkel ----------
  const C = {
    iron: 0x92643f, ironDark: 0x5d4030, castIron: 0x59606a, wrought: 0x9a7152,
    steel: 0x3b4149, sand: 0xe6d3ae, stone: 0xd9c7a3, lawn: 0x86b45c, path: 0xecdcb8,
    brick: 0xb5593c, brickDark: 0x8d4230, coal: 0x17171a, accent: 0xff7a1a, cream: 0xfff4de,
  };
  const HOT = new THREE.Color(5.2, 1.55, 0.18), WHITEHOT = new THREE.Color(6.5, 4.2, 1.4);
  const ORANGE = new THREE.Color(2.3, 0.62, 0.06), tmpC = new THREE.Color();
  const heatColor = (base, k) => {
    tmpC.copy(base);
    if (k <= 0) return tmpC;
    return k < 0.6 ? tmpC.lerp(HOT, k / 0.6) : tmpC.copy(HOT).lerp(WHITEHOT, (k - 0.6) / 0.4);
  };

  // ---------- Langit, kabut, cahaya bara ----------
  const HAZE = 0xd3ebf7;
  { const g = new THREE.SphereGeometry(150, 32, 48), pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const lo = new THREE.Color(HAZE), mid = new THREE.Color(0x93cdf0), hi = new THREE.Color(0x4a9fdd), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const el = Math.asin(clamp01(pos.getY(i) / 150)) / (Math.PI / 2); // 0 horizon, 1 zenit
      if (el < 0.16) c.copy(lo).lerp(mid, smooth((el - 0.015) / 0.145)); else c.copy(mid).lerp(hi, smooth((el - 0.16) / 0.4)); c.toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -10; group.add(sky); }
  scene.fog = new THREE.Fog(HAZE, 22, 80);
  const ember = new THREE.PointLight(0xff7a20, 0, 14, 1.6);
  group.add(ember);

  // ---------- Balok dua-ujung (instanced): bahan utama semua rangka ----------
  const UP = V(0, 1, 0), dirV = V(0, 0, 0), midV = V(0, 0, 0), sclV = V(1, 1, 1);
  const quat = new THREE.Quaternion(), mtx = new THREE.Matrix4();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function beams(n, opts = {}) {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), H.mat(0xffffff, { roughness: 0.7, ...opts }), n);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    const col = new THREE.Color(1, 1, 1);
    for (let i = 0; i < n; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, col); }
    return m;
  }
  function putBeam(m, i, ax, ay, az, bx, by, bz, w, d = w) {
    dirV.set(bx - ax, by - ay, bz - az);
    const len = dirV.length();
    if (len < 1e-5) { m.setMatrixAt(i, ZERO); return; }
    dirV.divideScalar(len); quat.setFromUnitVectors(UP, dirV);
    midV.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    m.setMatrixAt(i, mtx.compose(midV, quat, sclV.set(w, len, d)));
  }
  const flush = (m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
  function staticBeams(list, color) { // [ax,ay,az,bx,by,bz,w,d?]
    const m = beams(list.length), c = new THREE.Color(color);
    list.forEach((s, i) => { putBeam(m, i, ...s); m.setColorAt(i, c); });
    flush(m); return m;
  }

  // Balok bersegmen yang titiknya dihitung ulang dari bentuk asalnya tiap frame (tanpa sambungan terlihat).
  function flexBox(w, h, d, sx, sy, color, opts = {}) {
    const m = H.mesh(new THREE.BoxGeometry(w, h, d, sx, sy, 1), H.mat(color, opts)); m.frustumCulled = false;
    const pos = m.geometry.attributes.position, base = Float32Array.from(pos.array), o = [0, 0, 0];
    m.userData.shape = (fn) => { for (let i = 0; i < pos.count; i++) { fn(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], o); pos.setXYZ(i, o[0], o[1], o[2]); } pos.needsUpdate = true; m.geometry.computeVertexNormals(); };
    return m;
  }

  // ---------- Teks: selalu ditempatkan di ruang layar agar ukurannya konsisten ----------
  const labels = [];
  function text(str, dark = false) {
    const sp = H.label(str, dark
      ? { size: 72, color: '#fff4de', bg: 'rgba(58,38,24,0.94)', pad: 24 }
      : { size: 72, color: '#3a2618', bg: 'rgba(255,246,228,0.96)', pad: 24 });
    sp.userData.ratio = sp.scale.x / sp.scale.y;
    sp.renderOrder = 50; sp.material.fog = false; sp.visible = false;
    labels.push(sp); group.add(sp); return sp;
  }
  const hudV = V(0, 0, 0);
  // nx, ny: -1..1 layar; size: tinggi label relatif tinggi layar; k: 0..1 kemunculan
  function hud(sp, nx, ny, size, k = 1) {
    if (k <= 0.01) return;
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 5, hw = hh * camera.aspect;
    hudV.set(nx * hw, ny * hh, -5).applyMatrix4(camera.matrixWorld);
    sp.position.copy(hudV);
    const s = size * 2 * hh * k; sp.scale.set(s * sp.userData.ratio, s, 1); sp.visible = true;
  }
  const prV = V(0, 0, 0);
  function tag(sp, x, y, z, size, k = 1, dx = 0, dy = 0) {
    prV.set(x, y, z).project(camera); hud(sp, prV.x + dx, prV.y + dy, size, k);
  }
  function cam(px, py, pz, lx, ly, lz, fov = 42) {
    camera.up.set(0, 1, 0); camera.fov = fov; camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }

  // ================= MODEL MENARA (1 unit = 40,5 m, tinggi 324 m = 8 unit) =================
  const U = 8 / 324;
  const PROF = [[0, 62.5], [57, 34], [115, 19], [190, 9.8], [276, 5.6], [300, 4.2]];
  const halfW = (m) => { // lebar luar, interpolasi eksponensial antar titik
    for (let i = 1; i < PROF.length; i++) if (m <= PROF[i][0]) {
      const [a, wa] = PROF[i - 1], [b, wb] = PROF[i]; const k = (m - a) / (b - a);
      return Math.exp(lerp(Math.log(wa), Math.log(wb), k));
    }
    return 4.2;
  };
  const legW = (m) => lerp(25, 10.5, clamp01(m / 115));
  const segs = [], joints = [];
  const seg = (a, b, w, d = w) => segs.push({ a: a.map(v => v * U), b: b.map(v => v * U), w: w * U, d: d * U });
  // rangka kotak bersilang antara dua penampang (masing-masing 4 titik)
  function panel(p, q, chord, brace) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      seg(p[i], q[i], chord); seg(q[i], q[j], brace * 1.15);
      seg(p[i], q[j], brace); seg(p[j], q[i], brace);
      joints.push(q[i].map(v => v * U));
    }
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const sec = (m) => { const o = halfW(m), n = o - legW(m);
      return [[sx * o, m, sz * o], [sx * n, m, sz * o], [sx * n, m, sz * n], [sx * o, m, sz * n]]; };
    const lv = [0, 11, 22, 33, 44, 55, 66, 77, 87, 97, 106, 115];
    for (let i = 1; i < lv.length; i++) panel(sec(lv[i - 1]), sec(lv[i]), 2.5, 1.15);
  }
  const shaft = (m) => { const o = halfW(m); return [[o, m, o], [-o, m, o], [-o, m, -o], [o, m, -o]]; };
  {
    let m = 115;
    while (m < 275) { const n = Math.min(276, m + Math.max(6.5, halfW(m) * 0.95)); panel(shaft(m), shaft(n), 2.3, 1.0);
      if (n < 190) for (let i = 0; i < 4; i++) { // kolom tengah tiap sisi di bagian bawah batang
        const p = shaft(m), q = shaft(n), j = (i + 1) % 4;
        seg(p[i].map((v, c) => (v + p[j][c]) / 2), q[i].map((v, c) => (v + q[j][c]) / 2), 1.1);
      }
      m = n; }
  }
  // lantai 1, 2, 3 berupa cincin (tengahnya bolong)
  function ring(m, out, inn, th) {
    const c = (out + inn) / 2, w = out - inn;
    seg([-out, m, c], [out, m, c], th, w); seg([-out, m, -c], [out, m, -c], th, w);
    seg([c, m, -inn], [c, m, inn], w, th); seg([-c, m, -inn], [-c, m, inn], w, th);
  }
  ring(57, 37.5, 23, 3.2); ring(62, 36, 33.5, 2.0); ring(115, 21.5, 11.5, 2.8); ring(119, 20.5, 18.8, 1.6); ring(276, 8.6, 2.2, 2.4);
  // empat lengkung di bawah lantai 1
  for (let s = 0; s < 4; s++) {
    const N = 16, at = (i, r) => { const th = Math.PI * i / N, y = 6 + Math.sin(th) * (41 + r), x = Math.cos(th) * (36 + r);
      const z = halfW(y) - 0.6; return s === 0 ? [x, y, z] : s === 1 ? [x, y, -z] : s === 2 ? [z, y, x] : [-z, y, x]; };
    for (let i = 0; i < N; i++) { seg(at(i, 0), at(i + 1, 0), 1.5); seg(at(i, 5), at(i + 1, 5), 1.3); if (i) seg(at(i, 0), at(i, 5), 0.8); }
  }
  // puncak: kabin, kubah, antena
  seg([0, 277, 0], [0, 288, 0], 9.5); seg([0, 288, 0], [0, 291, 0], 12); seg([0, 291, 0], [0, 300, 0], 5.5); seg([0, 300, 0], [0, 324, 0], 1.7);

  const N = segs.length;
  segs.forEach((s, i) => {
    s.y = (s.a[1] + s.b[1]) / 2; s.r1 = hash(i + 1); s.r2 = hash(i + 501); s.r3 = hash(i + 907);
    s.color = new THREE.Color(C.iron).multiplyScalar(0.86 + 0.26 * s.r1);
  });
  const tower = beams(N);
  // mode dasar: menara utuh dengan goyangan sway di puncak
  function towerWhole(sway = 0) {
    for (let i = 0; i < N; i++) { const s = segs[i];
      const da = sway * (s.a[1] / 8) ** 2, db = sway * (s.b[1] / 8) ** 2;
      putBeam(tower, i, s.a[0] + da, s.a[1], s.a[2], s.b[0] + db, s.b[1], s.b[2], s.w, s.d); tower.setColorAt(i, s.color); }
    flush(tower);
  }
  // meleleh: menara tenggelam ke kolamnya sendiri, bagian dekat kolam memijar dan melorot
  function towerMelt(sink, t) {
    const amt = smooth(sink / 0.8);
    const sag = (p, y, o) => { const h = clamp01(1 - y / 1.3) * amt; return p + Math.sin(p * 6 + y * 5 + o) * 0.1 * h; };
    for (let i = 0; i < N; i++) { const s = segs[i];
      let ay = s.a[1] - sink, by = s.b[1] - sink;
      if (ay < 0 && by < 0) { tower.setMatrixAt(i, ZERO); continue; }
      ay = Math.max(0, ay); by = Math.max(0, by);
      const heat = amt * Math.pow(clamp01(1 - Math.min(ay, by) / 2.3), 1.3) * (0.93 + 0.07 * Math.sin(t * 17 + i));
      const fat = 1 + heat * 0.9;
      putBeam(tower, i, sag(s.a[0], ay, 0), ay, sag(s.a[2], ay, 2), sag(s.b[0], by, 0), by, sag(s.b[2], by, 2), s.w * fat, s.d * (s.d > 0.2 ? 1 : fat));
      tower.setColorAt(i, heatColor(s.color, heat)); }
    flush(tower);
  }
  // dirakit: tiap potong terbang ke tempatnya, dari kaki ke puncak
  function towerBuild(p) {
    for (let i = 0; i < N; i++) { const s = segs[i];
      const k0 = clamp01((p * 1.28 - (s.y / 8) * 0.95 - s.r1 * 0.08) / 0.2);
      if (k0 <= 0) { tower.setMatrixAt(i, ZERO); continue; }
      const k = easeOut(k0), f = 1 - k, ang = s.r2 * Math.PI * 2;
      const ox = Math.cos(ang) * 3.4 * f, oz = Math.sin(ang) * 3.4 * f, oy = (s.r3 * 2.2 + 0.6) * f;
      const hx = (s.b[0] - s.a[0]) / 2, hy = (s.b[1] - s.a[1]) / 2, hz = (s.b[2] - s.a[2]) / 2;
      const mx = (s.a[0] + s.b[0]) / 2 + ox, my = s.y + oy, mz = (s.a[2] + s.b[2]) / 2 + oz;
      const c = Math.cos(f * 2.5 * (s.r3 - 0.5)), sn = Math.sin(f * 2.5 * (s.r3 - 0.5));
      const rx = hx * c - hy * sn, ry = hx * sn + hy * c;
      putBeam(tower, i, mx - rx, my - ry, mz - hz, mx + rx, my + ry, mz + hz, s.w * (1 + f * 0.5), s.d);
      tower.setColorAt(i, s.color); }
    flush(tower);
  }

  // ================= LATAR =================
  const park = new THREE.Group(), shop = new THREE.Group(), clouds = new THREE.Group();
  group.add(park, shop, clouds);
  const floor = (color, y = 0, r = 110) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), H.mat(color, { roughness: 1 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; return m; };
  park.add(floor(C.lawn));
  const slab = (w, d, color, x, z, y) => { const m = H.box(w, 0.02, d, color, x, y, z); m.castShadow = false; park.add(m); return m; };
  slab(5.2, 5.2, C.path, 0, 0, 0.004); slab(1.7, 60, C.path, 0, 0, 0.002); slab(60, 1.3, C.path, 0, 0, 0.001);
  slab(80, 4.2, 0x6fb2d2, 0, -12.5, 0.006); // sungai
  const piers = new THREE.Group(); park.add(piers);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]])
    piers.add(H.box(0.78, 0.1, 0.78, C.stone, sx * 50 * U, 0.05, sz * 50 * U));
  // pohon & blok rumah Paris (instanced, seed tetap)
  const inst = (geo, color, n) => { const m = new THREE.InstancedMesh(geo, H.mat(color), n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; park.add(m); return m; };
  const trees = [];
  for (let i = 0; i < 26; i++) for (const s of [-1, 1]) for (const r of [2.2, 3.1])
    if (i * 1.05 - 13 < -3.1) trees.push([s * r, i * 1.05 - 13 + hash(i * 3 + r) * 0.3, 0.26 + hash(i + r * 9 + s) * 0.13]);
  const crowns = inst(new THREE.SphereGeometry(1, 12, 9), 0x4d8a3e, trees.length), trunks = inst(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 6), 0x6b4a30, trees.length);
  const qi = new THREE.Quaternion();
  trees.forEach(([x, z, r], i) => { if (z < -9) z -= 7;
    crowns.setMatrixAt(i, mtx.compose(midV.set(x, 0.24 + r, z), qi, sclV.set(r, r * 1.12, r)));
    trunks.setMatrixAt(i, mtx.compose(midV.set(x, 0.14, z), qi, sclV.set(1, 1, 1))); });
  const nb = 90, walls = inst(new THREE.BoxGeometry(1, 1, 1), 0xefe3cb, nb), roofs = inst(new THREE.BoxGeometry(1, 1, 1), 0x7f8c9b, nb);
  for (let i = 0; i < nb; i++) { const a = (i / nb) * Math.PI * 2, r = 19 + (i % 3) * 4.2 + hash(i) * 1.5, h = 0.75 + hash(i + 40) * 0.55, w = 1.3 + hash(i + 80) * 0.9;
    qi.setFromAxisAngle(UP, -a);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    walls.setMatrixAt(i, mtx.compose(midV.set(x, h / 2, z), qi, sclV.set(1.3, h, w)));
    roofs.setMatrixAt(i, mtx.compose(midV.set(x, h + 0.1, z), qi, sclV.set(1.1, 0.24, w * 0.95))); }
  // awan
  for (let i = 0; i < 9; i++) { const c = new THREE.Group(), n = 4;
    for (let j = 0; j < n; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false }));
      s.position.set((j - 1.5) * 1.15, hash(i * 7 + j) * 0.5, 0); const r = 0.75 + hash(i * 5 + j) * 0.6; s.scale.set(r * 1.25, r * 0.7, r * 0.7); c.add(s); }
    c.position.set((hash(i + 3) - 0.5) * 44, 11 + hash(i + 17) * 15, -38 - hash(i) * 8); clouds.add(c); }
  // bengkel: lantai krem, garis ubin, tumpukan batang, menara setengah jadi di kejauhan
  shop.add(floor(C.sand));
  { const g = [];
    for (let i = -9; i <= 9; i++) { g.push([i * 1.6, 0.003, -26, i * 1.6, 0.003, 8, 0.025, 0.006]); g.push([-15, 0.003, i * 1.6 - 9, 15, 0.003, i * 1.6 - 9, 0.006, 0.025]); }
    const m = staticBeams(g, 0xcdb78c); m.castShadow = false; shop.add(m); }
  { const far = beams(N); const cc = new THREE.Color(0xa98a72);
    segs.forEach((s, i) => { putBeam(far, i, ...s.a, ...s.b, s.w, s.d); far.setColorAt(i, cc); });
    flush(far); far.castShadow = false; far.scale.setScalar(1.25); far.position.set(-5.2, 0, -30); shop.add(far); }
  const stock = new THREE.Group(); shop.add(stock);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) stock.add(H.box(0.26, 0.26, 3.2, r % 2 ? C.wrought : C.iron, 3.5 + i * 0.32 + r * 0.16, 0.14 + r * 0.28, -5.5));

  // pembuat set
  const sets = {};
  const mkSet = (name) => { const g = new THREE.Group(); sets[name] = g; group.add(g); return g; };
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });

  // ================= SET 1: KOLAM BESI CAIR =================
  const sMelt = mkSet('melt');
  sMelt.add(tower);
  const S = 125 * U; // sisi alas
  const pool = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), H.mat(0xffffff, { roughness: 0.4 }));
  pool.receiveShadow = true; pool.position.y = 0.045; sMelt.add(pool);
  const poolCore = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), glow(0xffc04a, 0.99)); poolCore.rotation.x = -Math.PI / 2; sMelt.add(poolCore);
  const rip = []; for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, depthWrite: false })); r.rotation.x = -Math.PI / 2; sMelt.add(r); rip.push(r); }
  const drops = []; for (let i = 0; i < 34; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.05 + hash(i) * 0.045, 10, 8), glow(i % 3 ? 0xff8a1e : 0xffd25a)); sMelt.add(d); drops.push(d); }
  const glass = new THREE.Mesh(new THREE.BoxGeometry(S, 8, S), new THREE.MeshBasicMaterial({ color: 0xeafaff, transparent: true, opacity: 0.2, depthWrite: false })); glass.position.y = 4; sMelt.add(glass);
  const e = S / 2, gEdge = []; for (const y of [0.02, 8]) { gEdge.push([-e, y, -e, e, y, -e, 0.035], [-e, y, e, e, y, e, 0.035], [-e, y, -e, -e, y, e, 0.035], [e, y, -e, e, y, e, 0.035]); }
  for (const x of [-e, e]) for (const z of [-e, e]) gEdge.push([x, 0, z, x, 8, z, 0.035]);
  const glassEdge = staticBeams(gEdge, 0xffffff); glassEdge.castShadow = false; glassEdge.material.transparent = true; sMelt.add(glassEdge);
  // partikel sambungan (kilat paku keling saat dirakit)
  const spark = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), glow(0xffa030), joints.length); spark.frustumCulled = false; sMelt.add(spark);
  // garis angin
  const streaks = []; for (let i = 0; i < 46; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 1.5, 3, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.rotation.z = Math.PI / 2; sMelt.add(m); streaks.push(m); }
  const flag = [0x2456b8, 0xffffff, 0xd8343a].map((c) => { const m = flexBox(0.2, 0.34, 0.01, 10, 1, c); sMelt.add(m); return m; });
  const plumb = staticBeams([[0, 6.3, 0, 0, 8.7, 0, 0.014]], 0xffffff); plumb.material = new THREE.MeshBasicMaterial({ color: 0xff3b1f, depthTest: false }); plumb.renderOrder = 20; plumb.castShadow = false; sMelt.add(plumb);

  // sink: seberapa dalam menara sudah tenggelam (0 = utuh, 8.2 = habis)
  const SINK0 = 2.35;
  function poolState(sink, t) {
    const k = smooth(sink / 2.6), size = lerp(S * 0.92, S, k), on = sink > 0.02;
    pool.visible = poolCore.visible = on;
    pool.scale.set(size, lerp(0.2, 1.3, smooth(sink / 5)), size);
    pool.material.color.copy(heatColor(new THREE.Color(C.iron), smooth(sink / 0.9) * 0.62));
    poolCore.scale.set(size * 0.93, size * 0.93, 1); poolCore.position.y = 0.045 + 0.026 * pool.scale.y + 0.004;
    poolCore.material.color.setRGB(1, 0.42 + 0.1 * k, 0.07 + 0.04 * Math.sin(t * 9)); poolCore.material.transparent = true; poolCore.material.opacity = smooth(sink / 0.9) * 0.97;
    rip.forEach((r, i) => { const p = fract(t * 0.9 + i / 5); r.visible = on && sink > 0.4; r.scale.setScalar(0.2 + p * 1.2); r.position.y = poolCore.position.y + 0.004 + i * 0.0006; r.material.opacity = (1 - p) * 0.55; });
    drops.forEach((d, i) => { const life = 0.75, p = fract(t / life + hash(i + 60)), a = hash(i + 20) * Math.PI * 2, r0 = 0.5 + hash(i + 33) * 0.8;
      d.visible = on && sink > 0.5; const r = r0 + p * (0.35 + hash(i) * 0.7);
      d.position.set(Math.cos(a) * r, 0.1 + (1.2 + hash(i + 8) * 2.6) * p * (1 - p) * 1.7, Math.sin(a) * r); d.scale.setScalar(1 - p * 0.6); });
    ember.position.set(0, 1.0, 1.4); ember.intensity = on ? smooth(sink / 1.2) * 8 : 0;
    piers.scale.y = Math.max(0.01, 1 - smooth(sink / 0.8));
  }
  const hideMeltExtras = () => { piers.scale.y = 1; for (const o of [pool, poolCore, glass, glassEdge, spark, plumb, ...rip, ...drops, ...streaks, ...flag]) o.visible = false; };

  // ================= SET 2: SEPATU DI ATAS LEMPENG 6 CM (1 cm = 0,1 unit) =================
  const sFeet = mkSet('feet');
  { const plate = H.box(60, 0.6, 90, C.iron, 0, 0.3, -45); sFeet.add(plate);
    const lip = H.box(60, 0.05, 0.05, 0xc9956a, 0, 0.59, 0.01); sFeet.add(lip);
    const seams = []; for (let i = -6; i <= 6; i++) seams.push([i * 3.1 + 0.5, 0.602, -80, i * 3.1 + 0.5, 0.602, -0.03, 0.03, 0.004]);
    for (let i = 1; i < 14; i++) seams.push([-30, 0.602, -i * 4.4, 30, 0.602, -i * 4.4, 0.004, 0.05]);
    const m = staticBeams(seams, C.ironDark); m.castShadow = false; sFeet.add(m); }
  function shoe(side) { const g = new THREE.Group();
    g.add(H.box(1.02, 0.17, 2.5, 0xf7f2e8, 0, 0.085, 0.45));
    const toeS = H.cyl(0.51, 0.51, 0.17, 0xf7f2e8, 0, 0.085, 1.7); g.add(toeS);
    for (const [z, sx, sy, sz] of [[1.62, 1, 1.0, 1.05], [0.75, 0.98, 1.5, 1.7], [-0.2, 0.98, 2.1, 1.1]]) { // kubah: rata di sol
      const m = H.mesh(new THREE.SphereGeometry(0.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), H.mat(0xd8432f), 0, 0.17, z); m.scale.set(sx, sy, sz); g.add(m); }
    for (let i = 0; i < 3; i++) { const l = H.capsule(0.05, 0.42, 0xffffff, 0, 0.9 - i * 0.13, 0.72 + i * 0.27); l.rotation.z = Math.PI / 2; l.rotation.y = (i % 2 ? 1 : -1) * 0.18; g.add(l); }
    g.add(H.cyl(0.5, 0.44, 0.35, 0xffffff, 0, 1.15, -0.2)); const leg = H.cyl(0.78, 0.62, 9, 0x31476b, 0, 5.75, -0.2); g.add(leg);
    g.add(H.cyl(0.68, 0.68, 0.3, 0x4a648f, 0, 1.4, -0.2));
    g.rotation.y = side * 0.13; sFeet.add(g); return g; }
  const shoeL = shoe(-1), shoeR = shoe(1);
  const ruler = new THREE.Group(); sFeet.add(ruler);
  ruler.add(H.box(0.62, 1.24, 0.06, 0xffd34d, 0, 0.62, 0));
  for (let i = 0; i <= 12; i++) { const w = i % 5 === 0 ? 0.36 : 0.2; const m = H.box(w, i === 6 ? 0.03 : 0.018, 0.02, i === 6 ? 0xd0301c : 0x3a2618, -0.31 + w / 2, i * 0.1 + 0.001, 0.035); m.castShadow = false; ruler.add(m); }
  const brk = staticBeams([[0, 0.02, 0, 0, 0.6, 0, 0.045], [-0.13, 0.02, 0, 0.13, 0.02, 0, 0.045], [-0.13, 0.6, 0, 0.13, 0.6, 0, 0.045]], 0xffffff); brk.material = glow(0xff4a1c); brk.castShadow = false; sFeet.add(brk);

  // ================= SET 3: SELURUH BESI JADI SATU KUBUS (sisi 9,8 m) =================
  const sCube = mkSet('cube');
  const cubeG = new THREE.Group(); sCube.add(cubeG);
  const CS = 3.45;
  { const n = 5, c = CS / n, ing = new THREE.InstancedMesh(new THREE.BoxGeometry(c * 0.955, c * 0.93, c * 0.955), H.mat(0xffffff, { roughness: 0.6, metalness: 0.15 }), n ** 3); ing.castShadow = ing.receiveShadow = true; ing.frustumCulled = false;
    let i = 0; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) { ing.setMatrixAt(i, mtx.makeTranslation((x - 2) * c, (y + 0.5) * c, (z - 2) * c)); ing.setColorAt(i, new THREE.Color(C.iron).multiplyScalar(0.8 + 0.4 * hash(i + 5))); i++; }
    cubeG.add(ing); cubeG.add(H.box(CS * 0.95, CS * 0.97, CS * 0.95, 0x3a281c, 0, CS / 2, 0)); }
  const cubeMan = H.person({ shirt: 0xf2b33d, pants: 0x35506f, scale: 0.255 }); sCube.add(cubeMan);
  const dust = []; for (let i = 0; i < 26; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 9), H.mat(0xf3e4c4)); d.castShadow = false; sCube.add(d); dust.push(d); }
  const dimC = staticBeams([[0, 0, 0, 0, CS, 0, 0.05], [-0.16, 0.02, 0, 0.16, 0.02, 0, 0.05], [-0.16, CS, 0, 0.16, CS, 0, 0.05]], 0xffffff); dimC.material = glow(0xffc93c); dimC.castShadow = false; sCube.add(dimC);

  // ================= SET 4: LEMPENG TIPIS DISURUH BERDIRI =================
  const sSheet = mkSet('sheet');
  const SN = 60, sheet = flexBox(2.5, 1, 0.045, 1, SN, 0xa06c45, { metalness: 0.1 }); sSheet.add(sheet);
  const holdA = H.person({ shirt: 0x2f7d6b, pants: 0x3a3f49, scale: 0.62 }), holdB = H.person({ shirt: 0xe0673a, pants: 0x35506f, hair: 0x6a4428, scale: 0.62 }); sSheet.add(holdA, holdB);
  const mast = []; for (let i = 0; i < 9; i++) mast.push([-2.35, i * 0.84, 0, -2.35, i * 0.84 + 0.46, 0, 0.045]); mast.push([-2.55, 0.02, 0, -2.15, 0.02, 0, 0.05], [-2.55, 7.18, 0, -2.15, 7.18, 0, 0.05]);
  const mastM = staticBeams(mast, 0x3a2618); mastM.castShadow = false; sSheet.add(mastM);

  // ================= SET 5 & 7: PALU JATUH, BESI COR vs BESI ADUK =================
  const sHam = mkSet('hammer');
  for (const x of [-1.75, 1.75]) { sHam.add(H.box(0.2, 7.6, 0.34, C.steel, x, 3.8, -0.75)); sHam.add(H.box(0.05, 7.6, 0.05, 0x8b95a1, x * 0.93, 3.8, -0.56)); }
  sHam.add(H.box(4.1, 0.42, 0.6, C.steel, 0, 7.5, -0.75), H.box(4.6, 0.3, 2.2, 0x4a5059, 0, 0.15, -0.1));
  for (const x of [-1.42, 1.42]) { sHam.add(H.box(0.66, 1.2, 1.1, 0x6d7681, x, 0.9, 0)); const r = H.cyl(0.13, 0.13, 1.1, 0xc4ccd4, x, 1.56, 0); r.rotation.x = Math.PI / 2; sHam.add(r); }
  const ram = new THREE.Group(); sHam.add(ram);
  ram.add(H.box(3.1, 1.15, 0.9, 0xc23a2a, 0, 1.55, -0.3), H.box(3.12, 0.16, 0.92, 0xffc93c, 0, 1.2, -0.3), H.box(0.7, 0.75, 0.9, 0x767f8a, 0, 0.66, -0.12));
  { const nose = H.cyl(0.34, 0.34, 0.92, 0x8f99a4, 0, 0.32, -0.12); nose.rotation.x = Math.PI / 2; ram.add(nose); }
  ram.add(H.cyl(0.07, 0.07, 6, 0x2a2e34, 0, 5.1, -0.3));
  // batang getas: dua belahan berputar di tumpuannya
  const BY = 1.86, BH = 0.34, halves = [];
  for (const s of [-1, 1]) { const g = new THREE.Group(); const b = H.box(1.98, BH, 0.72, C.castIron, -s * 0.72 + s * 0.29, 0, 0); b.position.x = -s * 0.43; g.add(b);
    for (let i = 0; i < 6; i++) { const c = H.cone(0.09, 0.2 + hash(i + s) * 0.12, 0xaab2bb, -s * 1.42, -0.12 + (i % 3) * 0.12, -0.2 + Math.floor(i / 3) * 0.38, 5); c.rotation.z = s * Math.PI / 2; g.add(c); }
    for (let i = 0; i < 17; i++) { const f = H.sphere(0.05, C.coal, -s * (-0.48 + hash(i * 3 + s) * 1.85), (hash(i * 5 + s) - 0.5) * 0.24, 0.355, 1.7, 0.75, 0.4); f.rotation.z = hash(i) * 3; f.castShadow = false; g.add(f); }
    sHam.add(g); halves.push(g); }
  const shards = []; for (let i = 0; i < 22; i++) { const m = H.mesh(new THREE.TetrahedronGeometry(0.06 + hash(i) * 0.1), H.mat(i % 4 ? C.castIron : C.coal), 0, 0, 0); sHam.add(m); shards.push(m); }
  // batang ulet: satu lengkung menyambung
  const BN = 60, bend = flexBox(3.84, BH, 0.72, BN, 1, 0xa77a56); sHam.add(bend);
  // kaca pembesar isi logam
  const lens = new THREE.Group(); sHam.add(lens);
  { const ringM = H.mesh(new THREE.TorusGeometry(1.02, 0.1, 14, 48), H.mat(0x3a2618), 0, 0, 0); lens.add(ringM);
    const hd = H.capsule(0.11, 0.7, 0x3a2618, 0.98, -0.98, 0); hd.rotation.z = Math.PI / 4; lens.add(hd); }
  const lensCast = new THREE.Group(), lensWr = new THREE.Group(); lens.add(lensCast, lensWr);
  lensCast.add(new THREE.Mesh(new THREE.CircleGeometry(1, 48), glow(0x9aa4b0))); lensWr.add(new THREE.Mesh(new THREE.CircleGeometry(1, 48), glow(0xc99b72)));
  for (let i = 0; i < 34; i++) { const a = i * 2.39996, r = 0.86 * Math.sqrt((i + 0.5) / 34); const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.13 + hash(i) * 0.12, 4, 8), glow(C.coal)); f.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.03); f.rotation.z = hash(i + 4) * 3.14; f.scale.z = 0.2; lensCast.add(f); }
  for (let i = 0; i < 15; i++) { const y = -0.84 + i * 0.12, w = Math.sqrt(1 - y * y) * 1.62; const f = new THREE.Mesh(new THREE.BoxGeometry(w * (0.6 + 0.35 * hash(i)), 0.022, 0.01), glow(0x8a6040)); f.position.set((hash(i + 9) - 0.5) * 0.18, y, 0.02); lensWr.add(f); }
  for (let i = 0; i < 2; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), glow(C.coal)); f.position.set(i ? 0.4 : -0.35, i ? -0.3 : 0.38, 0.03); f.scale.z = 0.2; lensWr.add(f); }

  // ================= SET 6: TUNGKU ADUK (dibelah) =================
  const sPud = mkSet('puddle');
  { const br = [], add = (x, y, z, w, h, d) => br.push([x, y, z, w, h, d]);
    // dinding bata: belakang, kanan, lantai bak, atap miring, cerobong
    for (let r = 0; r < 11; r++) for (let c = 0; c < 8; c++) add(-0.55 + c * 0.44 + (r % 2 ? 0.22 : 0), 0.14 + r * 0.24, -1.25, 0.41, 0.215, 0.3);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) add(-0.55 + c * 0.44 + (r % 2 ? 0.22 : 0), 0.12 + r * 0.22, 0.85, 0.41, 0.2, 0.28);
    for (let r = 0; r < 11; r++) for (let c = 0; c < 4; c++) add(2.85, 0.14 + r * 0.24, -1.0 + c * 0.5 + (r % 2 ? 0.12 : 0), 0.3, 0.215, 0.47);
    for (let r = 0; r < 26; r++) for (let c = 0; c < 3; c++) add(1.75 + c * 0.44 + (r % 2 ? 0.1 : 0), 3.0 + r * 0.24, -1.05, 0.41, 0.215, 0.7);
    for (let c = 0; c < 8; c++) for (let z = 0; z < 2; z++) add(-0.5 + c * 0.44, 2.8 - Math.abs(c - 5) * 0.045, -1.05 + z * 0.5, 0.42, 0.24, 0.47);
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), H.mat(0xffffff, { roughness: 0.95 }), br.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; qi.identity();
    br.forEach((b, i) => { m.setMatrixAt(i, mtx.compose(midV.set(b[0], b[1], b[2]), qi, sclV.set(b[3], b[4], b[5]))); m.setColorAt(i, new THREE.Color(hash(i) > 0.75 ? C.brickDark : C.brick).multiplyScalar(0.88 + hash(i + 70) * 0.3)); });
    sPud.add(m); sPud.add(H.box(3.5, 2.75, 0.1, 0x6b3a2c, 1.0, 1.4, -1.4), H.box(1.2, 6.2, 0.5, 0x6b3a2c, 2.24, 5.95, -1.05), H.box(0.1, 2.7, 2.0, 0x6b3a2c, 2.93, 1.38, -0.3)); sPud.add(H.box(3.4, 0.3, 1.9, 0x5a4a44, 1.05, 0.15, -0.2));
    sPud.add(H.box(0.24, 1.5, 2.0, C.steel, -0.82, 2.0, -0.35), H.box(0.24, 0.55, 2.0, C.steel, -0.82, 0.28, -0.35)); // bibir pintu
  }
  const bath = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.42, 1.75), glow(0xff8a1e)); bath.position.set(1.0, 0.5, -0.2); sPud.add(bath);
  const swirl = []; for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.2 + i * 0.12, 0.022, 6, 36, 4.2), glow(0xfff0a8)); r.rotation.x = -Math.PI / 2; sPud.add(r); swirl.push(r); }
  const flames = []; for (let i = 0; i < 16; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb52e : 0xff6a1a, transparent: true, opacity: 0.8, depthWrite: false })); sPud.add(f); flames.push(f); }
  const carbon = []; for (let i = 0; i < 46; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: C.coal })); sPud.add(m); carbon.push(m); }
  const puddler = H.person({ shirt: 0xf1e6d2, pants: 0x4a3a30, scale: 1.0 }); puddler.rotation.y = Math.PI / 2; sPud.add(puddler);
  { const apron = H.box(0.56, 0.95, 0.08, 0x7a5236, 0, 1.12, 0.33); puddler.add(apron); const cap = H.cyl(0.36, 0.37, 0.16, 0x4a4f58, 0, 2.3, 0); puddler.add(cap); const brim = H.box(0.5, 0.05, 0.3, 0x4a4f58, 0, 2.24, 0.36); puddler.add(brim); }
  const rod = beams(2); sPud.add(rod);
  const gauge = new THREE.Group(); sPud.add(gauge);
  gauge.add(H.box(0.5, 2.5, 0.12, 0xfff4de, 0, 0, 0)); const gFill = H.box(0.34, 1, 0.14, C.coal, 0, 0, 0.03); gauge.add(gFill);

  // ================= SET 8: KOTAK MIRING, SEGITIGA TIDAK =================
  const sFrame = mkSet('frame');
  const FN = 9, frame = beams(FN); sFrame.add(frame);
  const fw = 2.1, pins = []; for (let i = 0; i < 6; i++) { const p = H.cyl(0.2, 0.2, 0.46, 0xe8c15a, 0, 0, 0); p.rotation.x = Math.PI / 2; sFrame.add(p); pins.push(p); }
  const triG = [0, 1, 2, 3].map((i) => { const g = new THREE.BufferGeometry(); const a = [[0, 0, fw, 0, 0, fw], [fw, 0, fw, fw, 0, fw], [0, fw, fw, fw, fw, fw * 2], [0, fw, fw, fw * 2, 0, fw * 2]][i];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a[0] - fw / 2, a[1] + 0.3, -0.02, a[2] - fw / 2, a[3] + 0.3, -0.02, a[4] - fw / 2, a[5] + 0.3, -0.02]), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb03a : 0xff7a1a, transparent: true, side: THREE.DoubleSide, depthWrite: false })); sFrame.add(m); return m; });
  sFrame.add(H.box(3.4, 0.2, 1.3, C.stone, 0, 0.1, 0));
  const pusher = H.person({ shirt: 0x2d6cc0, pants: 0x3a3f49, scale: 0.92 }); pusher.rotation.y = Math.PI / 2; sFrame.add(pusher);
  const skid = []; for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff6e2, transparent: true })); sFrame.add(d); skid.push(d); }

  // ================= SET 9: PAKU KELING DIBELAH =================
  const sRiv = mkSet('rivet');
  const PT = 0.62, plateTop = new THREE.Group(), plateBot = new THREE.Group(); sRiv.add(plateTop, plateBot);
  const section = (g, color, cut, lean) => { for (const s of [-1, 1]) { g.add(H.box(2.6, PT, 3, color, s * 1.72, 0, -1.5)); const f = H.box(2.6, PT, 0.02, cut, s * 1.72, 0, 0.012); f.castShadow = false; g.add(f);
      const hs = []; for (let i = 0; i < 9; i++) { const x = s * 1.72 - 1.15 + i * 0.28; hs.push([x - lean * 0.2, -PT / 2 + 0.03, 0.026, x + lean * 0.2, PT / 2 - 0.03, 0.026, 0.028, 0.006]); } const h = staticBeams(hs, color); h.castShadow = false; g.add(h); }
    g.add(H.box(0.85, PT, 2.5, color, 0, 0, -1.75)); };
  section(plateTop, C.iron, 0xd9a77c, 1); section(plateBot, 0x7c543a, 0xc08f68, -1);
  for (const x of [-1.6, 1.6]) for (const z of [-0.8, -2.0]) plateTop.add(H.sphere(0.36, C.ironDark, x, PT / 2, z, 1, 0.6, 1)); // tetangganya, sudah terpasang
  const rivMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const shank = H.mesh(new THREE.CylinderGeometry(0.4, 0.4, 1, 32), rivMat); const headB = H.mesh(new THREE.SphereGeometry(0.74, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), rivMat); headB.rotation.x = Math.PI; const capB = new THREE.Mesh(new THREE.CircleGeometry(0.74, 32), rivMat); capB.rotation.x = Math.PI / 2; headB.add(capB);
  const headT = H.mesh(new THREE.SphereGeometry(0.74, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), rivMat); sRiv.add(shank, headB, headT);
  const die = new THREE.Group(); sRiv.add(die); die.add(H.cyl(0.62, 0.86, 0.75, 0x6d7681, 0, 0.6, 0), H.cyl(0.5, 0.5, 1.5, 0x3b4149, 0, 1.7, 0), H.box(1.7, 0.95, 1.0, 0xc23a2a, 0, 2.8, 0), H.box(1.72, 0.14, 1.02, 0xffc93c, 0, 2.55, 0));
  const buck = new THREE.Group(); sRiv.add(buck); buck.add(H.cyl(0.86, 0.7, 0.6, 0x6d7681, 0, -0.45, 0), H.cyl(0.45, 0.45, 4, 0x3b4149, 0, -2.6, 0));
  const rs = []; for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(i % 2 ? 0xffc04a : 0xff7a1a)); sRiv.add(m); rs.push(m); }
  const arrows = []; for (const [x, up] of [[-1.4, 1], [1.4, 1], [-1.4, -1], [1.4, -1]]) { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.46, 24), glow(0xffffff)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 16), glow(0xffffff)); c.position.y = 0.23; c.rotation.x = Math.PI; b.position.y = 0.72; g.add(c, b); g.rotation.z = up > 0 ? 0 : Math.PI; g.userData = { x, up }; sRiv.add(g); arrows.push(g); }

  // ================= LABEL =================
  const L = {
    hook: text('SEMUA BESINYA = 6 CM', true), six: text('6 cm'), area: text('seluas alas menara: 125 × 125 m'),
    ton: text('7.300 TON', true), cube: text('9,8 m'), tall: text('300 m lebih'),
    cast: text('BESI COR', true), carb: text('karbon'), wr: text('BESI ADUK', true), pud: text('puddled iron'),
    gauge: text('KARBON'), sq: text('KOTAK', true), tri: text('SEGITIGA', true),
    parts: text('18.038 POTONG', true), rivs: text('2,5 JUTA PAKU KELING', true),
    hot: text('MERAH PANAS', true), cold: text('DINGIN = MENYUSUT', true),
    windL: text('angin lewat di sela rangka'), nine: text('maks. 9 cm', true), exag: text('gerakan dilebih-lebihkan'), air: text('99,98% UDARA', true),
  };

  // Kamera menara bersama: frame terakhir (air) = frame pertama (melt), supaya loop mulus.
  const orbit = (ang, dist, h, ly, fov = 42) => cam(Math.sin(ang) * dist, h, Math.cos(ang) * dist, 0, ly, 0, fov);
  const LOOP = { ang: 0.52, dist: 14.6, h: 3.6, ly: 3.0 };

  // ================= SHOT =================
  const shots = {
    melt(lt, t) {
      hideMeltExtras();
      const k = lt / (CUT.feet - CUT.melt), sink = lerp(SINK0, 8.6, Math.pow(k, 1.15));
      towerMelt(sink, t); poolState(sink, t);
      const z = easeInOut(k);
      orbit(LOOP.ang + z * 0.1, lerp(LOOP.dist, 8.6, z), lerp(LOOP.h, 4.4, z), lerp(LOOP.ly, 0.5, z));
      hud(L.hook, 0, 0.66, 0.056);
    },
    feet(lt) {
      const st = (g, x, t0) => { const k = clamp01((lt - t0) / 0.26); g.position.set(x, 0.6 + (1 - k * k) * 1.7, -2.55 - (1 - k) * 0.7); g.rotation.x = -(1 - k) * 0.4; };
      st(shoeL, -1.02, -0.2); st(shoeR, 0.18, 0.08);
      const r = easeBack(clamp01((lt - 0.12) / 0.35)); ruler.position.set(1.2, -1.7 * (1 - r), 0.16); ruler.rotation.z = 0;
      const b = ramp(lt, 0.5, 0.25); brk.visible = b > 0; brk.scale.set(1, Math.max(0.01, b), 1); brk.position.set(0.68, 0, 0.2);
      const z = easeOut(lt / 1.65); cam(lerp(-0.7, 0.35, z), lerp(1.9, 1.35, z), lerp(9.4, 7.5, z), 0.1, lerp(1.45, 0.95, z), -0.4, 40);
      tag(L.six, 0.68, 0.3, 0.2, 0.066, easeBack(clamp01((lt - 0.55) / 0.3)), -0.36, -0.01);
      hud(L.area, 0, 0.66, 0.04, ramp(lt, 0.15, 0.25));
    },
    cube(lt) {
      const hit = 0.42, fall = clamp01(lt / hit), y = (1 - fall * fall) * 6.5, a = lt - hit;
      const sq = a > 0 ? Math.exp(-a * 9) * Math.cos(a * 30) * 0.05 : 0;
      cubeG.position.set(-0.35, y, -0.8); cubeG.rotation.y = 0.5; cubeG.scale.set(1 + sq, 1 - sq, 1 + sq);
      const j = a > 0 && a < 0.6 ? Math.sin((a / 0.6) * Math.PI) * 0.75 : 0;
      cubeMan.position.set(1.75, j, 1.9); cubeMan.rotation.y = lerp(0.3, -2.4, ramp(lt, 1.1, 0.5));
      const w = j > 0 ? -2.6 : -0.15; cubeMan.userData.armL.rotation.x = cubeMan.userData.armR.rotation.x = w; cubeMan.userData.head.rotation.x = 0;
      dust.forEach((d, i) => { const p = clamp01(a / (0.7 + hash(i) * 0.5)), an = (i / 26) * Math.PI * 2; d.visible = a > 0 && p < 1; const r = 1.9 + easeOut(p) * (0.9 + hash(i + 50) * 1.5); d.position.set(-0.35 + Math.cos(an) * r, 0.08 + p * (0.2 + hash(i + 9) * 0.6), -0.8 + Math.sin(an) * r); d.scale.setScalar(Math.sin(Math.min(1, p * 1.15 + 0.12) * Math.PI) * (0.25 + hash(i + 4) * 0.6) + 0.001); });
      const sh = a > 0 ? Math.exp(-a * 7) * Math.sin(a * 55) * 0.16 : 0, z = easeInOut(lt / 2.7);
      cam(lerp(1.6, 0.4, z), 2.4 + sh, lerp(14.2, 12.8, z), -0.1, 2.3 + sh, 0);
      const d = ramp(lt, 1.15, 0.4); dimC.visible = d > 0; dimC.position.set(-0.96, 0, 1.52); dimC.scale.set(1, Math.max(0.01, d), 1);
      hud(L.ton, 0, 0.62, 0.075 * (1 + 0.1 * Math.exp(-Math.max(0, a) * 8)), a > 0 ? 1 : 0);
      tag(L.cube, -0.96, 1.75, 1.52, 0.05, ramp(lt, 1.3, 0.3), 0.26);
    },
    sheet(lt) {
      const rise = easeOut(lt / 0.75), fall = Math.pow(clamp01((lt - 1.15) / 1.1), 1.8);
      const wob = Math.sin(lt * 11) * 0.09 * rise * (1 - fall) * clamp01(lt / 0.7);
      const lean = lerp(1.45, 0, rise) + fall * 0.62, curl = wob + fall * 2.0;
      const ds = 7.2 / SN, bounce = lt > 2.25 ? Math.abs(Math.sin((lt - 2.25) * 11)) * Math.exp(-(lt - 2.25) * 5) * 0.12 : 0;
      // garis tengah pelat: r = jarak mendatar searah jatuh, y = tinggi, th = kemiringan
      const line = [[0, 0.03, lean]];
      for (let i = 1; i <= SN; i++) { const f = i / SN, th = lean + curl * Math.pow(f, 1.15), q = line[i - 1]; line.push([q[0] + Math.sin(th) * ds, Math.max(0.03, q[1] + Math.cos(th) * ds + bounce * f * 0.1), th]); }
      sheet.userData.shape((x, y, z, o) => { const [r, h, th] = line[Math.round((y + 0.5) * SN)], n = r + z * Math.cos(th); // (0,62; 0,78) arah jatuh, (0,78; -0,62) arah lebar
        o[0] = n * 0.62 + x * 0.78; o[1] = h - z * Math.sin(th); o[2] = n * 0.78 - x * 0.62; });
      ember.color.setHex(0xfff0dc); ember.position.set(0.7, 1.3, 0.6); ember.intensity = 5 * fall;
      sheet.position.set(-0.35, 0, -1.6);
      const flee = ramp(lt, 1.3, 0.8, easeInOut);
      holdA.position.set(-1.35 - flee * 0.35, 0, -0.2 - flee * 0.3); holdB.position.set(1.55 - flee * 1.75, 0, -1.6 + flee * 2.7);
      holdA.rotation.y = lerp(2.6, 1.2, flee); holdB.rotation.y = lerp(-1.6, flee < 1 ? -0.5 : 1.0, flee);
      for (const [p, o] of [[holdA, 0], [holdB, 1.5]]) { const u = p.userData, r = Math.sin(lt * 18 + o) * 0.7 * (flee > 0 && flee < 1 ? 1 : 0); u.legL.rotation.x = r; u.legR.rotation.x = -r; u.armL.rotation.x = u.armR.rotation.x = lerp(-1.5, -2.7, flee); }
      mastM.position.set(0, 0, 0);
      const z = easeInOut(lt / 3.2); cam(lerp(-1.2, 0.8, z), lerp(1.6, 2.6, z), lerp(13.6, 13.2, z), -0.1, 3.0, 0);
      tag(L.tall, -2.35, 5.2, 0, 0.038, ramp(lt, 0.35, 0.3), 0.12);
    },
    brittle(lt, t) { hammer(lt, t, false); },
    tough(lt, t) { hammer(lt, t, true); },
    puddle(lt, t) {
      const a = lt * 4.6, tipX = 1.0 + Math.cos(a) * 0.75, tipZ = 0.05 + Math.sin(a) * 0.42, hx = -1.0 + Math.cos(a) * 0.13, hz = 0.12 + Math.sin(a) * 0.08;
      puddler.position.set(-1.72 + Math.cos(a) * 0.09, 0, 0.12); puddler.rotation.x = 0; puddler.rotation.z = -0.1 - Math.cos(a) * 0.05;
      const u = puddler.userData; u.armL.rotation.x = -1.18 + Math.sin(a) * 0.08; u.armR.rotation.x = -1.02 + Math.sin(a) * 0.08; u.armL.rotation.z = 0.45; u.armR.rotation.z = -0.45; u.legL.rotation.x = 0.28; u.legR.rotation.x = -0.28;
      const bx = hx - (tipX - hx) * 0.22, by = 1.27 + 0.13;
      putBeam(rod, 0, bx, by, hz, tipX, 0.66, tipZ, 0.075); putBeam(rod, 1, tipX, 0.72, tipZ - 0.2, tipX, 0.72, tipZ + 0.2, 0.13); const rc = new THREE.Color(0x4a4f58); rod.setColorAt(0, rc); rod.setColorAt(1, HOT); flush(rod);
      const pure = smooth(lt / 3.3); bath.material.color.setRGB(1, lerp(0.36, 0.66, pure), lerp(0.05, 0.22, pure));
      swirl.forEach((r, i) => { r.position.set(tipX, 0.725 + i * 0.001, tipZ * 0.4 - 0.15); r.rotation.z = a + i * 0.5; const f = 1 + i * 0.05; r.scale.set(f, f * 0.75, 1); });
      flames.forEach((f, i) => { const p = (t * 1.5 + hash(i + 2)) % 1; f.position.set(lerp(2.55, 0.1, p), 1.75 + Math.sin(p * 3.1) * 0.5, -0.95 + hash(i + 11) * 0.5); f.rotation.z = 1.25 - p * 0.35; const s = Math.sin(p * Math.PI); f.scale.set(0.5 + s * 0.7, 1.2 + s * 1.6, 0.5 + s * 0.7); f.material.opacity = s * 0.6; });
      carbon.forEach((m, i) => { const t0 = 0.15 + (i / 46) * 2.5, p = clamp01((lt - t0) / 0.95), x = -0.3 + hash(i + 31) * 2.6, z = -0.75 + hash(i + 77) * 1.25;
        m.position.set(x + Math.sin(p * 5 + i) * 0.14 * p, 0.73 + easeOut(p) * (1.0 + hash(i) * 0.55), z + p * 0.2); m.visible = p < 1; const burn = smooth((p - 0.35) / 0.3);
        m.scale.setScalar((1.25 + burn * 0.5) * (1 - smooth((p - 0.7) / 0.3))); m.material.color.setRGB(lerp(0.01, 1, burn), lerp(0.01, 0.55, burn), lerp(0.012, 0.08, burn)); });
      ember.position.set(1.0, 1.5, 0.5); ember.intensity = 10 + Math.sin(t * 13) * 1.2;
      const lv = lerp(2.3, 0.14, smooth((lt - 0.2) / 2.9)); gauge.position.set(-1.55, 4.45, -0.4); gFill.scale.y = lv; gFill.position.y = -1.15 + lv / 2;
      const z = easeInOut(lt / 3.5); cam(lerp(-0.8, 0.6, z), lerp(3.4, 3.0, z), lerp(13.0, 11.6, z), 0.2, 2.45, 0);
      tag(L.gauge, -1.55, 5.7, -0.4, 0.036, 1, 0.02, 0.05);
    },
    frame(lt) {
      const second = lt >= 2.15, l2 = lt - 2.15; let sh;
      const push = second ? 0 : easeInOut((lt - 0.6) / 1.35);
      sh = second ? 0.05 * Math.sin(l2 * 26) * Math.exp(-Math.max(0, l2 - 0.45) * 5) * (l2 > 0.45 ? 1 : 0) : push * 0.66;
      const P = (ix, iy) => { const L0 = iy * fw; return [ix * fw - fw / 2 + Math.sin(sh) * L0, 0.3 + Math.cos(sh) * L0]; };
      const pt = [P(0, 0), P(1, 0), P(0, 1), P(1, 1), P(0, 2), P(1, 2)];
      const bars = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 5], [1, 2], [2, 5]], c = new THREE.Color(C.iron), dc = new THREE.Color(0xff8a2a);
      bars.forEach(([a, b], i) => { let [ax, ay] = pt[a], [bx, by] = pt[b]; const diag = i > 6;
        if (diag) { if (!second) { frame.setMatrixAt(i, ZERO); return; } const k = easeBack(clamp01((l2 - 0.02 - (i - 7) * 0.12) / 0.3)), off = (1 - k) * 2.2; ay += off; by += off; if (l2 < (i - 7) * 0.12 + 0.02) { frame.setMatrixAt(i, ZERO); return; } }
        putBeam(frame, i, ax, ay, diag ? 0.16 : 0, bx, by, diag ? 0.16 : 0, 0.2, 0.2); frame.setColorAt(i, diag ? dc : c); }); flush(frame);
      pins.forEach((p, i) => p.position.set(pt[i][0], pt[i][1], 0.05));
      triG.forEach((m, i) => { m.visible = second && l2 > 0.42; m.material.opacity = 0.36 * ramp(l2, 0.42 + i * 0.06, 0.2); });
      const contact = P(0, 0)[0] + Math.sin(sh) * 1.35, slide = second ? (l2 > 0.4 ? (l2 * 1.4 % 0.42) : 0) : 0, u = pusher.userData;
      pusher.position.set(contact - 0.92 - slide * 0.35, 0, 0.0); pusher.rotation.z = -0.22 - (second ? 0.12 : push * 0.12);
      u.armL.rotation.x = u.armR.rotation.x = -1.45; u.armL.rotation.z = 0; const st = second ? Math.sin(l2 * 17) * 0.55 : Math.sin(lt * 9) * 0.45 * (push > 0 && push < 1 ? 1 : 0.4); u.legL.rotation.x = 0.35 + st; u.legR.rotation.x = 0.35 - st;
      skid.forEach((d, i) => { const p = (l2 * 1.8 + i / 6) % 1; d.visible = second && l2 > 0.45; d.position.set(pusher.position.x - 0.35 - p * 0.55, 0.1 + p * 0.3, 0.25 - (i % 3) * 0.2); d.scale.setScalar(0.4 + p); d.material.opacity = (1 - p) * 0.8; });
      const z = second ? 1 : 0, dl = second ? l2 : lt; cam(second ? -1.0 + dl * 0.15 : 0.6 + push * 0.6, 2.5, second ? 11.8 - dl * 0.35 : 12.4 + push * 0.9, second ? -0.35 : 0.1 + push * 0.75, 2.2, 0);
      if (!second) hud(L.sq, 0, 0.7, 0.062, ramp(lt, 0.05, 0.2)); else hud(L.tri, 0, 0.7, 0.062, ramp(l2, 0.1, 0.2));
    },
    build(lt, t) {
      hideMeltExtras(); const p = clamp01(0.16 + (lt / 3.0) * 0.84); towerBuild(p); ember.intensity = 0;
      const f0 = lt - 2.05; spark.visible = true;
      for (let i = 0; i < joints.length; i++) { const j = joints[i], w = clamp01((f0 - (j[1] / 8) * 1.35 - hash(i) * 0.15) / 0.5), s = w > 0 && w < 1 ? Math.sin(w * Math.PI) * lerp(1.5, 0.75, j[1] / 8) : 0; mtx.makeScale(s, s, s); mtx.setPosition(j[0], j[1], j[2]); spark.setMatrixAt(i, mtx); } spark.instanceMatrix.needsUpdate = true;
      const z = easeInOut(lt / 3.4); orbit(lerp(-0.75, 0.25, lt / 4.3), lerp(9.5, 16.8, z), lerp(1.2, 3.2, z), lerp(1.9, 3.75, z));
      const second = lt >= 2.05; if (!second) hud(L.parts, 0, 0.76, 0.062, ramp(lt, 0.05, 0.2)); else hud(L.rivs, 0, 0.76, 0.056, ramp(lt, 2.05, 0.2));
    },
    rivet(lt, t) {
      const inn = easeOut(clamp01((lt + 0.12) / 0.5)), hits = [0.5, 0.74, 0.98], cool = smooth((lt - 1.15) / 1.5), base = 2.9;
      let form = 0; hits.forEach((h, i) => { form += clamp01((lt - h) / 0.06) / 3; });
      const gap = 0.24 * (1 - cool); plateTop.position.y = base + PT / 2 + gap / 2; plateBot.position.y = base - PT / 2 - gap / 2;
      const top = base + PT + gap / 2, bot = base - PT - gap / 2, drop = (1 - inn) * -2.6, ext = lerp(0.95, 0.05, form);
      const sLen = top - bot + ext; shank.scale.y = sLen; shank.position.set(0, bot + sLen / 2 + drop, 0); headB.position.set(0, bot + drop, 0); headB.scale.set(1, 0.72, 1);
      headT.visible = form > 0; headT.position.set(0, top, 0); headT.scale.set(lerp(0.6, 1, form), lerp(1.25, 0.72, form), lerp(0.6, 1, form));
      rivMat.color.setHex(0x6b4a36).lerp(tmpC.setRGB(1.5, 0.3, 0.03), 1 - cool); rivMat.emissive.setRGB(0.75, 0.13, 0.005).multiplyScalar(1 - cool);
      let dy = 1.8; for (const h of hits) { const q = (lt - h) / 0.15; if (q > -1 && q < 1) dy = Math.min(dy, 1.8 * q * q); } if (lt > 1.06) dy = 1.8 + easeInOut((lt - 1.06) / 0.4) * 5;
      die.position.y = top + 0.32 + ext * 0.9 + dy; buck.position.y = bot - 0.38 + drop - ramp(lt, 1.15, 0.5, easeInOut) * 4;
      rs.forEach((m, i) => { const h = hits[i % 3], p = (lt - h) / 0.38, a = hash(i + 6) * Math.PI * 2; m.visible = p > 0 && p < 1; m.position.set(Math.cos(a) * (0.6 + p * 2.0), top + 0.35 + p * (1 - p) * 3.2 * hash(i + 2), 0.2 + Math.abs(Math.sin(a)) * p * 1.5); m.scale.setScalar(1.2 - p); });
      ember.position.set(0, base + 1.2, 1.8); ember.intensity = (1 - cool) * 4;
      const ak = ramp(lt, 1.75, 0.3), press = Math.sin(clamp01((lt - 1.75) / 1.2) * Math.PI * 2.5) * 0.08; arrows.forEach((g) => { g.visible = ak > 0; g.scale.setScalar(Math.max(0.01, ak)); g.position.set(g.userData.x, (g.userData.up > 0 ? top : bot) + g.userData.up * (0.12 + press + (1 - ak) * 0.8), 0.3); });
      const z = easeInOut(lt / 3.6), hs = hits.reduce((s, h) => s + (lt > h ? Math.exp(-(lt - h) * 16) * 0.07 : 0), 0);
      cam(lerp(2.6, -1.2, z), lerp(5.2, 4.2, z) - hs, lerp(11.2, 9.6, z), 0, 2.75 - hs, -0.3);
      if (lt < 1.1) hud(L.hot, 0, 0.66, 0.058, ramp(lt, 0.02, 0.2)); else hud(L.cold, 0, 0.66, 0.058, ramp(lt, 1.12, 0.2));
    },
    wind(lt, t) { windy(lt, t); orbit(0.12 + lt * 0.05, 15.6 - lt * 0.5, 1.3, 3.85); hud(L.windL, 0, 0.77, 0.042, ramp(lt, 0.1, 0.25)); },
    top(lt, t) {
      const sw = windy(lt + 1.8, t); plumb.visible = true; plumb.position.z = 0;
      cam(1.2 - lt * 0.25, 7.55, 4.6, 0.12, 7.28, 0, 38); hud(L.nine, 0, 0.62, 0.062, ramp(lt, 0.1, 0.25)); hud(L.exag, 0, 0.5, 0.03, ramp(lt, 0.25, 0.25)); return sw;
    },
    inside(lt) {
      hideMeltExtras(); towerWhole(0); const k = easeInOut(lt / 2.9), y = lerp(0.12, 1.15, k), a = 0.35 + lt * 0.22;
      // gelombang pijar merambat ke atas: beban/bentuk ada di susunan batang
      for (let i = 0; i < N; i++) { const w = lt * 3.5 - 1.0 - segs[i].y, g = w > 0 ? Math.exp(-w * 0.9) : 0; if (g > 0.02 && segs[i].d < 0.2) tower.setColorAt(i, tmpC.copy(segs[i].color).lerp(ORANGE, g * 0.8)); }
      flush(tower); ember.color.setHex(0xfff0dc); ember.position.set(0.2, 0.35, 0.2); ember.intensity = 7;
      camera.fov = lerp(80, 60, k); camera.position.set(Math.sin(a) * 0.26 * (1 - k * 0.5), y, Math.cos(a) * 0.26 * (1 - k * 0.5)); camera.up.set(Math.sin(a + 0.4), 0, Math.cos(a + 0.4));
      camera.lookAt(0, 9, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    },
    air(lt, t) {
      hideMeltExtras(); const D = CUT.end - CUT.air, m = clamp01((lt - 0.95) / (D - 0.95)), sink = SINK0 * Math.pow(m, 1.35);
      towerMelt(sink, t - DURATION); poolState(sink, t - DURATION);
      const g = ramp(lt, 0.0, 0.3) * (1 - ramp(lt, 0.95, 0.35)); glass.visible = glassEdge.visible = g > 0.01; glass.material.opacity = 0.24 * g; glassEdge.material.opacity = g; const gh = Math.max(0.01, ramp(lt, 0, 0.35)); glassEdge.scale.y = glass.scale.y = gh; glass.position.y = 4 * gh;
      const z = easeInOut(lt / D); orbit(lerp(LOOP.ang - 0.28, LOOP.ang, z), lerp(17.6, LOOP.dist, z), LOOP.h, lerp(4.0, LOOP.ly, z));
      if (lt < 1.25) hud(L.air, 0, 0.8, 0.062, ramp(lt, 0.05, 0.2)); else hud(L.hook, 0, 0.66, 0.056, ramp(lt, 1.45, 0.25));
    },
  };

  // Angin menembus rangka; goyangan puncak sengaja dilebihkan (label menyebutkannya).
  function windy(lt, t) {
    hideMeltExtras(); const sw = 0.1 + Math.sin(lt * 3.6) * 0.17; towerWhole(sw); ember.intensity = 0;
    streaks.forEach((m, i) => { const p = (lt * (0.75 + hash(i) * 0.5) + hash(i + 90)) % 1, y = 0.5 + ((i * 0.618) % 1) * 8.2; m.visible = true;
      m.position.set(lerp(-6.5, 6.5, p), y + Math.sin(p * 7 + i) * 0.1, (hash(i + 44) - 0.5) * (y > 3 ? 1.1 : 2.8)); m.material.opacity = Math.sin(p * Math.PI) * 0.85; });
    flag.forEach((m, i) => { m.visible = true; m.position.set(sw * 0.97 + 0.03, 7.78, 0);
      m.userData.shape((x, y, z, o) => { const u = x + 0.1 + i * 0.2; o[0] = u; o[1] = y + Math.sin(lt * 15 - u * 11) * 0.05 * u; o[2] = z + Math.sin(lt * 14 - u * 11) * 0.13 * u; }); });
    return sw;
  }

  // Dipakai dua kali dengan bingkai yang sama supaya bedanya langsung terbaca.
  function hammer(lt, t, tough) {
    const hit = tough ? 1.42 : 2.6, REST = 3.7, a = lt - hit, fall = clamp01((lt - (hit - 0.32)) / 0.32);
    const stop = tough ? BY - 0.55 : BY - 0.95, y0 = REST + 0.12 * Math.sin(lt * 5) * (1 - fall);
    let ry = a < 0 ? lerp(y0, BY + 0.17, fall * fall) : lerp(BY + 0.17, stop + 0.17, clamp01(a / 0.09)); if (a > 0.5) ry = lerp(ry, tough ? REST : stop + 0.17, easeInOut((a - 0.5) / 0.6)); ram.position.y = ry + 0.02;
    halves.forEach((g, i) => { const s = i ? 1 : -1; g.visible = !tough; const k = a > 0 ? easeOut(a / 0.22) : 0; g.position.set(s * (1.42 + k * 0.12), BY + 0.0 - k * 0.0, 0); g.rotation.z = s * k * 0.62; });
    shards.forEach((m, i) => { const p = a; m.visible = !tough && a > 0 && a < 1.3; const vx = (hash(i + 3) - 0.5) * 6.5, vy = 2.5 + hash(i + 13) * 4.2, yy = BY + vy * p - 7.5 * p * p; m.position.set(vx * p, Math.max(0.36, yy), 0.3 + hash(i + 23) * 2.2 * p); m.rotation.set(p * 9 * hash(i), p * 7, p * 5 * hash(i + 1)); });
    bend.visible = tough; if (tough) { const A = a > 0 ? 0.72 * easeOut(a / 0.1) * (1 + 0.05 * Math.sin(a * 34) * Math.exp(-a * 7)) : 0; const yb = (x) => { const u = Math.abs(x) / 1.42; return BY + A * (Math.sqrt(u * u + 0.09) - 1.044) * 0.95; };
      bend.userData.shape((x, y, z, o) => { const sl = (yb(x + 0.01) - yb(x - 0.01)) / 0.02, q = Math.hypot(1, sl); o[0] = x - (y * sl) / q; o[1] = yb(x) + y / q; o[2] = z; }); }
    const lk = easeBack(clamp01((lt - 0.1) / 0.35)); lens.visible = lk > 0.01 && (tough || a < 0.05); lensCast.visible = !tough; lensWr.visible = tough; lens.scale.setScalar(Math.max(0.01, lk) * 0.82); lens.position.set(-0.75, 3.35, 1.7);
    if (tough) { lens.position.x = -0.75; lens.visible = lk > 0.01 && lt < hit - 0.25; } else lens.visible = lk > 0.01 && lt < hit - 0.3;
    const sh = a > 0 ? Math.exp(-a * 8) * Math.sin(a * 60) * 0.13 : 0, z = easeInOut(lt / 3.2);
    cam(lerp(1.5, 0.7, z), 3.1 + sh, lerp(12.4, 10.6, z), 0, 2.85 + sh, 0);
    hud(tough ? L.wr : L.cast, 0, 0.7, 0.062, ramp(lt, 0.05, 0.2)); if (tough) hud(L.pud, 0, 0.585, 0.034, ramp(lt, 0.2, 0.2));
    if (!tough && lens.visible) tag(L.carb, -0.75, 2.35, 1.7, 0.036, ramp(lt, 0.4, 0.25), 0, -0.03);
  }

  const order = ['melt', 'feet', 'cube', 'sheet', 'brittle', 'puddle', 'tough', 'frame', 'build', 'rivet', 'wind', 'top', 'inside', 'air'];
  const setOf = { melt: 'melt', build: 'melt', wind: 'melt', top: 'melt', inside: 'melt', air: 'melt', brittle: 'hammer', tough: 'hammer' };
  const parkShots = new Set(['melt', 'build', 'wind', 'top', 'inside', 'air']);

  function update(t) {
    t = Math.min(Math.max(t, 0), DURATION);
    let name = order[0]; for (const n of order) if (t >= CUT[n] - 1e-6) name = n;
    const act = setOf[name] || name; for (const k in sets) sets[k].visible = k === act;
    park.visible = parkShots.has(name); shop.visible = !park.visible; stock.visible = name !== 'feet';
    clouds.position.x = t * 0.06; for (const l of labels) l.visible = false; ember.intensity = 0; ember.color.setHex(0xff7a20);
    shots[name](t - CUT[name], t);
  }
  update(0);
  return { group, duration: DURATION, update };
}
