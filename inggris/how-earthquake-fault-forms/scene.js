// How an earthquake fault forms. Deterministic: every pose is a pure function of t.
// Axes in the field and strip sets: the fault runs along z, -z is northwest.
// Left block (x<0) = Pacific plate, moves -z. Right block = North America, moves +z.
// That makes the slip right-lateral, like the real San Andreas.

// Sentence starts, identical to script.json.
const S = [0, 3.7, 5.9, 9.4, 12.5, 15.1, 17.2, 20.1, 22.9, 27.9, 30.4, 32.3];
const DURATION = 36.0;

export function build(THREE, H, { scene, camera }) {
  const { clamp01, lerp, ramp, easeInOut, easeOut, easeBack } = H;
  const root = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const linear = (k) => clamp01(k);
  const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let r = Math.imul(a ^ (a >>> 15), 1 | a);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  }
  const X = V(1, 0, 0), tmpA = V(0, 0, 0), tmpB = V(0, 0, 0), dummy = new THREE.Object3D();
  // Stretch a unit-long box (along x) between two points.
  function between(m, a, b) {
    tmpB.copy(b).sub(a); const len = tmpB.length();
    m.position.copy(a).addScaledVector(tmpB, 0.5);
    m.scale.x = len; m.quaternion.setFromUnitVectors(X, tmpB.normalize());
  }
  const instanced = (geo, material, n, parent) => {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m;
  };
  const put = (inst, i, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => {
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
  };

  // ---------- text pinned to the camera ----------
  const huds = [];
  function hud(text, opts) { const s = H.label(text, opts); s.renderOrder = 999; s.visible = false;
    s.userData.base = s.scale.clone(); root.add(s); huds.push(s); return s; }
  function showHud(s, x, y, k = 1) { // x,y in half-frame units
    if (k <= 0.001) return;
    const d = 5, hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d;
    camera.updateMatrixWorld();
    s.position.set(x * hh * 9 / 16, y * hh, -d).applyMatrix4(camera.matrixWorld);
    s.scale.copy(s.userData.base).multiplyScalar(k); s.visible = true;
  }
  const INK = '#1d2733', CREAM = '#fff6e0';
  const tag = (text, scale, bg = INK, color = CREAM) => hud(text, { size: 80, bg, color, pad: 24, scale });
  const hHook = tag('WHICH CAME FIRST?', 0.47, '#ffcf33', INK);
  const hMiles = tag('800 MILES', 0.62, '#e8472b');
  const hMm = Array.from({ length: 24 }, (_, i) => tag(`${i * 2} mm`, 0.56, '#ffffff', INK));
  const hYear = tag('IN ONE YEAR', 0.36);
  const hBend = tag('bend exaggerated', 0.24, 'rgba(29,39,51,0.72)');
  const h1906 = tag('1906', 0.66, '#e8472b');
  const hRip = tag('RUPTURE  8,300 MPH', 0.4, '#e8472b');
  const hJet = tag('747  550 MPH', 0.4, '#ffffff', INK);
  const hFeet = tag('8.5 FEET', 0.66, '#ffcf33', INK);
  const hFault = tag('A FAULT', 0.62, '#e8472b');
  const hLocked = tag('LOCKED', 0.56);

  // ---------- ground block that can shear ----------
  const strataTex = canvasTex(512, 1024, (g, w, h) => {
    const r = rng(11);
    const bands = [[0, '#6b4a2f'], [0.05, '#c79a5b'], [0.13, '#b97a45'], [0.2, '#d8b67c'], [0.3, '#a8694a'],
      [0.4, '#8f8a86'], [0.55, '#7a7776'], [0.75, '#666468'], [1.01, '#555']];
    for (let i = 0; i < bands.length - 1; i++) {
      g.fillStyle = bands[i][1]; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, bands[i][0] * h + (i ? Math.sin(x / w * Math.PI * 2 + i) * 7 : 0));
      g.lineTo(w, h); g.fill();
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,240,210,.16)' : 'rgba(30,20,15,.16)';
      g.fillRect(r() * w, r() * h, 3 + r() * 12, 2 + r() * 3);
    }
  });
  function groundBlock({ side, width, z0, z1, depth, nx, nz, height, paint, parent, tw = 1024, th = 2048 }) {
    const len = z1 - z0, geo = new THREE.BoxGeometry(width, depth, len, nx, 1, nz);
    const p = geo.attributes.position, base = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // Squash the column spacing toward the fault so the bend is well sampled.
      const f = Math.pow(Math.abs(p.getX(i) + side * width / 2) / width, 1.6);
      const x = side * f * width, z = p.getZ(i) + (z0 + z1) / 2;
      const y = p.getY(i) > 0 ? height(x, z) : -depth;
      p.setXYZ(i, x, y, z); base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      if (geo.attributes.normal.getY(i) > 0.5) geo.attributes.uv.setXY(i, side > 0 ? x / width : 1 + x / width, (z1 - z) / len);
    }
    geo.computeVertexNormals();
    const top = canvasTex(tw, th, (g, w, h) => paint(g, w, h,
      (x) => (side > 0 ? x / width : 1 + x / width) * w, (z) => (z - z0) / len * h));
    const topM = new THREE.MeshStandardMaterial({ map: top, roughness: 0.95 });
    const wall = new THREE.MeshStandardMaterial({ map: strataTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: strataTex, emissiveIntensity: 0.2 });
    const m = new THREE.Mesh(geo, [wall, wall, topM, wall, wall, wall]);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m);
    return (u) => {
      for (let i = 0; i < p.count; i++) p.setZ(i, base[i * 3 + 2] + u(base[i * 3] || side * 1e-6, base[i * 3 + 2]));
      p.needsUpdate = true;
    };
  }

  // ---------- small props ----------
  function tree(s = 1, tone = 0x4f8a4a) {
    const g = new THREE.Group();
    g.add(H.cyl(0.07, 0.11, 0.7, 0x6f4c30, 0, 0.35, 0, 8), H.sphere(0.5, tone, 0, 1.05, 0, 1, 0.9, 1),
      H.sphere(0.36, tone, 0.3, 0.88, 0.12), H.sphere(0.34, tone, -0.3, 0.92, -0.05));
    g.scale.setScalar(s); return g;
  }
  function barn(s = 1, wall = 0xb5382c) {
    const g = new THREE.Group();
    g.add(H.box(2, 1.3, 1.5, wall, 0, 0.65, 0), H.box(0.6, 0.85, 0.05, 0xf4ead6, 0, 0.43, 0.77));
    const roof = H.cyl(0.72, 0.72, 2.2, 0x4b4f58, 0, 1.55, 0, 3); roof.rotation.z = Math.PI / 2; roof.rotation.y = 0;
    roof.scale.set(0.75, 1, 1.35); g.add(roof);
    g.scale.setScalar(s); return g;
  }
  function makeCow() {
    const g = new THREE.Group(), w = 0xfbf7ef, b = 0x2a2625;
    const body = H.capsule(0.36, 0.72, w, 0, 0.86, 0); body.rotation.z = Math.PI / 2; g.add(body);
    g.add(H.sphere(0.24, b, 0.22, 1.02, 0.18, 1.1, 0.9, 0.75), H.sphere(0.22, b, -0.36, 0.92, 0.2, 1, 1, 0.75),
      H.sphere(0.2, b, 0, 1.12, -0.12));
    for (const [x, z] of [[-0.42, 0.18], [-0.42, -0.18], [0.42, 0.18], [0.42, -0.18]]) {
      g.add(H.cyl(0.075, 0.075, 0.55, w, x, 0.32, z, 10), H.cyl(0.085, 0.085, 0.1, b, x, 0.05, z, 10));
    }
    const head = new THREE.Group(); head.position.set(0.74, 1.12, 0.12);
    head.add(H.sphere(0.24, w, 0, 0, 0, 0.9, 1.05, 1), H.sphere(0.16, 0xeeb0a2, 0, -0.12, 0.17, 1.1, 0.75, 0.9),
      H.sphere(0.036, 0x111111, -0.1, 0.07, 0.21), H.sphere(0.036, 0x111111, 0.1, 0.07, 0.21),
      H.sphere(0.1, b, -0.27, 0.08, 0, 1.3, 0.55, 0.5), H.sphere(0.1, b, 0.27, 0.08, 0, 1.3, 0.55, 0.5),
      H.cone(0.045, 0.15, 0xd9c9a4, -0.12, 0.28, 0, 8), H.cone(0.045, 0.15, 0xd9c9a4, 0.12, 0.28, 0, 8));
    g.add(head); g.userData.head = head; return g;
  }
  function makePadlock() {
    const g = new THREE.Group();
    const steel = H.mat(0xc9d2da, { metalness: 0.35, roughness: 0.35 }), brass = H.mat(0xf2b632, { metalness: 0.2, roughness: 0.45 });
    g.add(H.mesh(new THREE.BoxGeometry(1.25, 1, 0.45), brass, 0, 0.5, 0));
    for (const y of [0.14, 0.86]) g.add(H.mesh(new THREE.BoxGeometry(1.31, 0.09, 0.5), H.mat(0xc98d1c), 0, y, 0));
    g.add(H.cyl(0.13, 0.13, 0.03, 0x3a2c14, 0, 0.58, 0.23).rotateX(Math.PI / 2), H.box(0.1, 0.28, 0.03, 0x3a2c14, 0, 0.42, 0.23));
    const sh = new THREE.Group(); sh.position.y = 1;
    const arc = H.mesh(new THREE.TorusGeometry(0.38, 0.09, 12, 28, Math.PI), steel, 0, 0.3, 0);
    sh.add(arc, H.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 12), steel, -0.38, 0.14, 0),
      H.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 12), steel, 0.38, 0.14, 0));
    g.add(sh); g.userData.shackle = sh; return g;
  }
  function arrow(color, len) {
    const g = new THREE.Group(); // points along -z, lies flat
    g.add(H.box(0.26, 0.12, len, color, 0, 0, 0));
    const tip = H.mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 3), H.mat(color), 0, 0, -len / 2 - 0.12);
    tip.rotation.y = Math.PI; g.add(tip); return g;
  }

  // =====================================================================
  // SET 1: the fence field
  // =====================================================================
  const field = new THREE.Group(); root.add(field);
  const D = 2.24, BEND = 1.7, FRONT = 4.6;
  // Reid's elastic rebound: b loads the far sides, s releases the seam.
  const shear = (b, s) => (x) => {
    const e = Math.exp(-Math.abs(x) / BEND);
    return Math.sign(x) * D / 2 * (b * (1 - e) + s * e);
  };
  const fieldH = (x, z) => {
    const k = smooth(-8, -27, z);
    return k * (0.7 + 3.1 * smooth(0.5, 11, Math.abs(x)) + 0.45 * Math.sin(x * 0.8 + z * 0.35) + 0.3 * Math.sin(z * 0.6));
  };
  const setFieldGround = [-1, 1].map((side) => groundBlock({
    side, width: 15, z0: -32, z1: FRONT, depth: 13, nx: 34, nz: 60, height: fieldH, parent: field,
    paint(g, w, h, px, pz) {
      const r = rng(side + 40);
      for (let i = -32; i < 6; i++) { // stripes cross the fault, so any offset shows
        const far = smooth(-6, -24, i), light = ((i % 2) + 2) % 2;
        const c = new THREE.Color(light ? 0x9cc25c : 0x84ad4c).lerp(new THREE.Color(light ? 0xe2c778 : 0xd6b866), far);
        g.fillStyle = `#${c.getHexString()}`; g.fillRect(0, pz(i), w, pz(i + 1) - pz(i) + 1);
      }
      for (let i = 0; i < 5200; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(255,255,200,.13)' : 'rgba(40,70,20,.13)';
        g.fillRect(r() * w, r() * h, 2 + r() * 3, 3 + r() * 7);
      }
      g.fillStyle = '#7b5a3a'; g.beginPath(); g.moveTo(px(0), 0); // bare soil on the trace
      for (let y = 0; y <= h; y += 14) g.lineTo(px(side * (0.09 + r() * 0.13)), y);
      g.lineTo(px(0), h); g.fill();
    },
  }));

  // Fence: posts plus rails, rebuilt from the shear function every frame.
  const POST = 0.95, posts = [], rails = [], stubs = [];
  const wood = [0xe9dcc3, 0xdccdb0, 0xf1e6cf];
  for (let i = -9; i < 9; i++) {
    const x = (i + 0.5) * POST, m = H.box(0.17, 1.3, 0.17, wood[(i + 9) % 3], x, 0.65, 0);
    const cap = H.cone(0.14, 0.14, 0xcbb994, 0, 0.72, 0, 4); cap.rotation.y = Math.PI / 4; m.add(cap);
    field.add(m); posts.push(m);
  }
  const RY = [0.36, 0.7, 1.04];
  for (let i = 0; i < posts.length - 1; i++) for (const y of RY) {
    const m = H.box(1, 0.13, 0.07, wood[(i + Math.round(y * 10)) % 3], 0, y, 0);
    field.add(m); rails.push({ m, i, y, mid: i === posts.length / 2 - 1 });
  }
  for (const y of RY) for (const side of [-1, 1]) {
    const piv = new THREE.Group(), m = H.box(0.5, 0.13, 0.07, 0xe9dcc3, -side * 0.25, 0, 0);
    const chip = H.cone(0.07, 0.2, 0xd2a86a, -side * 0.57, 0, 0, 4); chip.rotation.z = side * Math.PI / 2;
    piv.add(m, chip); field.add(piv); stubs.push({ piv, side, y });
  }
  function setFence(u, broken, droop) {
    posts.forEach((p) => { p.position.z = u(p.position.x); });
    for (const r of rails) {
      r.m.visible = !(r.mid && broken); if (!r.m.visible) continue;
      const a = posts[r.i].position, b = posts[r.i + 1].position;
      between(r.m, tmpA.set(a.x, r.y, a.z + 0.11).clone(), V(b.x, r.y, b.z + 0.11));
    }
    stubs.forEach((s, i) => {
      s.piv.visible = broken; const x = s.side * POST / 2;
      s.piv.position.set(x, s.y, u(x) + 0.11);
      s.piv.rotation.set(0, s.side * (0.35 + 0.12 * (i % 3)) * droop, s.side * (0.3 + 0.17 * ((i * 2) % 3)) * droop);
    });
  }

  // Props ride on the ground, so they shift with it.
  const riders = [];
  const ride = (o, x, z, ry = 0) => { o.position.set(x, fieldH(x, z), z); o.rotation.y = ry; field.add(o); riders.push({ o, x, z }); return o; };
  const cow = ride(makeCow(), -1.85, 2.25, -0.25); cow.scale.setScalar(0.92);
  const farmer = ride(H.person({ shirt: 0xd8492f, pants: 0x35507a, scale: 0.68 }), 1.5, 1.75, -0.35);
  farmer.add(H.cyl(0.56, 0.58, 0.06, 0xe7c56b, 0, 2.32, 0), H.cyl(0.27, 0.34, 0.3, 0xe7c56b, 0, 2.46, 0));
  for (const [k, side] of [['armL', -1], ['armR', 1]]) { const a = farmer.userData[k]; a.position.x = side * 0.33; a.add(H.sphere(0.12, 0xf2c49b, 0, -0.76, 0)); }
  ride(barn(1.5), 4.6, -9.5, -0.35);
  [[-3.4, -6, 1.5], [-5.6, -10, 1.9], [3.2, -14, 1.7], [-2.6, -15, 1.7], [6.5, -5.5, 1.6], [-7, -5, 1.5], [6.8, -17, 2],
    [-6.4, -19, 2.2], [2.1, -21, 1.8]].forEach(([x, z, s], i) => ride(tree(s, [0x4f8a4a, 0x5c9650, 0x437a45][i % 3]), x, z, i));
  const N_TUFT = 420, tufts = instanced(new THREE.ConeGeometry(0.05, 0.26, 5), H.mat(0x6f9a3c), N_TUFT, field), tuftAt = [];
  { const r = rng(5); while (tuftAt.length < N_TUFT) {
    const x = (r() * 2 - 1) * 7.5, z = 4.4 - r() * 13;
    if (Math.abs(x) > 0.3) tuftAt.push([x, z, 0.6 + r() * 0.8, r() * 0.5 - 0.25]); } }

  // Glowing fault trace on the cut face, and the waves it sends out.
  const seamGlow = new THREE.Group(); field.add(seamGlow);
  { const r = rng(9); let a = V(0, 0, 0);
    for (let i = 1; i <= 26; i++) { const b = V((r() - 0.5) * 0.16, -i * 0.42, 0);
      const s = new THREE.Mesh(new THREE.BoxGeometry(1, 0.11, 0.05), H.flat(0xff5a1f)); between(s, a, b); s.scale.x *= 1.12;
      seamGlow.add(s); a = b; } }
  const waves = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), new THREE.MeshBasicMaterial({ color: 0xfff1c9, transparent: true, depthWrite: false }));
    field.add(m); return m; });
  const lock = makePadlock(); field.add(lock);
  const gauge = new THREE.Group(); field.add(gauge); // 8.5 ft measuring bar
  const gBar = H.box(0.1, 0.1, D, 0xffcf33, 0, 0, 0), gA = H.box(0.75, 0.1, 0.1, 0xffcf33, 0, 0, -D / 2), gB = H.box(0.75, 0.1, 0.1, 0xffcf33, 0, 0, D / 2);
  gauge.add(gBar, gA, gB);

  const N_DUST = 170, dust = instanced(new THREE.SphereGeometry(1, 22, 16), H.mat(0xe6d3b3, { emissive: 0xe6d3b3, emissiveIntensity: 0.22, transparent: true, opacity: 0.72, depthWrite: false }), N_DUST, field);
  dust.castShadow = dust.receiveShadow = false;
  const dustP = (() => { const r = rng(21); return Array.from({ length: N_DUST }, () => ({
    z: FRONT - r() * 14, vx: (r() - 0.5) * 2.4, vy: 0.9 + r() * 2.3, s: 0.1 + r() * 0.23, d: r() * 0.25, life: 0.8 + r() * 0.9 })); })();
  const N_CHIP = 26, chips = instanced(new THREE.BoxGeometry(0.22, 0.05, 0.06), H.mat(0xe3b77a), N_CHIP, field);
  const chipP = (() => { const r = rng(33); return Array.from({ length: N_CHIP }, () => ({
    vx: (r() - 0.5) * 4.5, vy: 2 + r() * 3.4, vz: (r() - 0.3) * 4, y: 0.3 + r() * 0.8, w: 5 + r() * 9 })); })();
  function burst(age) { // age < 0 hides everything
    dustP.forEach((p, i) => {
      const a = age - p.d, k = a / p.life;
      if (a <= 0 || k >= 1) return put(dust, i, 0, -30, 0, 0.0001);
      const e = 1 - Math.exp(-2.4 * a);
      put(dust, i, p.vx * e * 0.6, 0.05 + p.vy * e * 0.5, p.z, p.s * Math.sin(Math.PI * Math.pow(k, 0.45)) * 1.25);
    });
    chipP.forEach((p, i) => {
      if (age <= 0) return put(chips, i, 0, -30, 0, 0.0001);
      const y = p.y + p.vy * age - 4.9 * age * age, land = (p.vy + Math.sqrt(p.vy * p.vy + 19.6 * p.y)) / 9.8, a = Math.min(age, land);
      put(chips, i, p.vx * a, Math.max(0.04, y), p.vz * a, 1, 1, 1, p.w * a, a * 3, p.w * a * 0.7);
    });
    dust.instanceMatrix.needsUpdate = true; chips.instanceMatrix.needsUpdate = true;
  }
  // Slip with a springy overshoot; 0 at a=0, settles to 1.
  const snap = (a) => (a <= 0 ? 0 : 1 - Math.exp(-6.5 * a) * Math.cos(15 * a));
  function poseField({ b, s, broken = false, age = -1, shock = 0, t }) {
    const u = shear(b, s);
    setFieldGround.forEach((f) => f(u)); setFence(u, broken, clamp01(age * 5));
    const j = shock * Math.sin(t * 61) * 0.05;
    for (const r of riders) { r.o.position.z = r.z + u(r.x); r.o.position.x = r.x; }
    cow.position.x += j; cow.userData.head.rotation.set(0, 0.25 - 0.45 * ramp(age, 0.5, 0.3, easeInOut), Math.sin(t * 2.2) * 0.04);
    const f = farmer.userData, wob = shock * Math.sin(t * 17);
    farmer.rotation.z = -0.3 * shock + wob * 0.12; farmer.position.x += j;
    f.armL.rotation.z = -(0.15 + 2.1 * shock) + wob * 0.4; f.armR.rotation.z = 0.15 + 2.1 * shock + wob * 0.4;
    f.legL.rotation.x = wob * 0.5; f.legR.rotation.x = -wob * 0.5;
    tuftAt.forEach(([x, z, k, l], i) => put(tufts, i, x, 0.12 * k, z + u(x), k, k, k, l + shock * 0.3 * Math.sin(t * 40 + i), 0, l));
    tufts.instanceMatrix.needsUpdate = true; burst(age);
    seamGlow.visible = false; waves.forEach((w) => { w.visible = false; }); lock.visible = false; gauge.visible = false;
  }

  // =====================================================================
  // SET 2: granite in the press
  // =====================================================================
  const press = new THREE.Group(); root.add(press);
  const W = 1.45, HH = 2.4, PP = 1.95, ZF = 1.2;
  const steelM = H.mat(0x8b9bab, { roughness: 0.5 }), hazard = canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#ffcf33'; g.fillRect(0, 0, w, h); g.fillStyle = '#22272e';
    for (let x = -64; x < w + 64; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 72, 0); g.lineTo(x + 40, 0); g.fill(); } });
  const floor = H.mesh(new THREE.CircleGeometry(40, 64), H.mat(0x9fd0ee), 0, -4.3, 0); floor.rotation.x = -Math.PI / 2; press.add(floor);
  press.add(H.mesh(new THREE.BoxGeometry(5.2, 0.9, 3.4), steelM, 0, -3.85, 0), H.mesh(new THREE.BoxGeometry(3.6, 0.95, 2.9), H.mat(0xbccad6, { roughness: 0.45 }), 0, -2.92, 0));
  press.add(H.mesh(new THREE.PlaneGeometry(5.0, 0.4), new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.7 }), 0, -3.85, 1.72));
  for (const x of [-2.3, 2.3]) press.add(H.mesh(new THREE.CylinderGeometry(0.17, 0.17, 12, 20), H.mat(0xe6edf3, { roughness: 0.3 }), x, 2, -0.9));
  const ram = new THREE.Group(); press.add(ram);
  ram.add(H.mesh(new THREE.BoxGeometry(3.6, 0.75, 2.9), H.mat(0xbccad6, { roughness: 0.45 }), 0, 0.38, 0),
    H.mesh(new THREE.BoxGeometry(5.2, 1.5, 2.4), H.mat(0xff8a35), 0, 1.5, 0), H.mesh(new THREE.CylinderGeometry(0.95, 0.95, 6, 32), steelM, 0, 5.2, 0));
  const dial = new THREE.Group(); dial.position.set(0, 1.5, 1.25); ram.add(dial);
  { const face = canvasTex(256, 256, (g) => {
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 256); g.lineWidth = 26;
    g.strokeStyle = '#7fb069'; g.beginPath(); g.arc(128, 128, 92, Math.PI * 0.8, Math.PI * 1.75); g.stroke();
    g.strokeStyle = '#e03b24'; g.beginPath(); g.arc(128, 128, 92, Math.PI * 1.75, Math.PI * 2.2); g.stroke(); });
    const rim = H.cyl(0.72, 0.72, 0.16, 0x22272e, 0, 0, 0, 40); rim.rotation.x = Math.PI / 2;
    dial.add(rim, H.mesh(new THREE.CircleGeometry(0.64, 40), new THREE.MeshStandardMaterial({ map: face, roughness: 0.6 }), 0, 0, 0.09)); }
  const needle = new THREE.Group(); needle.position.z = 0.13; needle.add(H.box(0.5, 0.07, 0.03, 0x22272e, 0.2, 0, 0), H.sphere(0.08, 0x22272e, 0, 0, 0)); dial.add(needle);

  const graniteTex = canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(77); g.fillStyle = '#ded7cf'; g.fillRect(0, 0, w, h);
    const cols = ['#8d8883', '#efeae2', '#d9a99a', '#3b393b', '#aaa49d', '#f7f3ec', '#c98f80'];
    for (let i = 0; i < 9000; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.35 + r() * 0.5;
      const x = r() * w, y = r() * h, s = 2 + r() * 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y + s * (r() - 0.3));
      g.lineTo(x + s * 0.8, y + s); g.lineTo(x - s * 0.3, y + s * 0.8); g.fill(); } });
  graniteTex.wrapS = graniteTex.wrapT = THREE.RepeatWrapping;
  const plane = []; // jagged break, lower left to upper right, ~37 degrees off the squeeze axis
  { const r = rng(3), n = 26; for (let i = 0; i <= n; i++) { const k = i / n, j = i && i < n ? (r() - 0.5) * 0.17 : 0;
    plane.push([lerp(-W, W, k) + j * 0.8, lerp(-PP, PP, k) - j * 0.6]); } }
  function half(pts) {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: ZF * 2, bevelEnabled: false });
    geo.translate(0, 0, -ZF);
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const side = Math.abs(n.getZ(i)) < 0.5;
      uv.setXY(i, (side ? p.getZ(i) + (Math.abs(n.getX(i)) > 0.5 ? 0 : p.getX(i)) : p.getX(i)) / 3.2 + 0.5, p.getY(i) / 3.2 + 0.5); }
    const m = H.mesh(geo, new THREE.MeshStandardMaterial({ map: graniteTex, roughness: 0.8, emissive: 0xffffff, emissiveMap: graniteTex, emissiveIntensity: 0.2 })); press.add(m); return m;
  }
  const upper = half([...plane, [W, HH], [-W, HH]]), lower = half([[-W, -HH], [W, -HH], ...[...plane].reverse()]);
  // Micro-cracks on the two visible faces, spread evenly on a jittered grid.
  const cracks = [];
  { const r = rng(14);
    const add = (face, a0, a1, cols, rows) => { for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const a = lerp(a0, a1, (i + 0.2 + r() * 0.6) / cols), y = lerp(-HH, HH, (j + 0.2 + r() * 0.6) / rows);
      const k = (a / W + 1) / 2, py = lerp(-PP, PP, face ? 1 : k), dist = Math.abs(y - py) * 0.6;
      cracks.push({ face, a, y, up: y > py, dist, k: face ? 1 : k, at: r(), rot: (r() - 0.5) * 0.75, len: 0.12 + r() * 0.14 }); } };
    add(0, -W, W, 10, 17); add(1, -ZF, ZF, 5, 15); }
  const crackI = instanced(new THREE.BoxGeometry(0.038, 1, 0.038), new THREE.MeshBasicMaterial({ color: 0xffffff }), cracks.length, press);
  crackI.castShadow = false;
  const ripSegs = plane.slice(1).map((b, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.085, 0.05), H.flat(0xff5a1f));
    between(m, V(plane[i][0], plane[i][1], ZF + 0.015), V(b[0], b[1], ZF + 0.015)); m.scale.x *= 1.15; press.add(m); return m; });
  const ripSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 1), H.flat(0xff5a1f)); press.add(ripSide);
  const tip = H.mesh(new THREE.SphereGeometry(0.13, 16, 12), H.flat(0xffe08a)); tip.castShadow = false; press.add(tip);
  const N_GRIT = 60, grit = instanced(new THREE.DodecahedronGeometry(0.06), H.mat(0xb8b1a9), N_GRIT, press);
  const gritP = (() => { const r = rng(8); return Array.from({ length: N_GRIT }, () => ({ k: r(), vx: (r() - 0.5) * 1.8, vy: r() * 1.5, vz: 0.7 + r() * 1.8, s: 0.5 + r() * 1.3 })); })();
  const cDark = new THREE.Color(0x15151a), cFlash = new THREE.Color(0xfff2b0), cHot = new THREE.Color(0xff5a1f), TINT_W = new THREE.Color(0x8fe0ae), TINT_E = new THREE.Color(0xffd27a), cc = new THREE.Color();

  function posePress(t) {
    const load = ramp(t, S[1], S[3] + 0.9 - S[1], linear), run = ramp(t, S[3] + 0.95, 1.35, easeInOut);
    const broke = S[3] + 2.3, slip = 0.95 * ramp(t, broke, 0.35, easeBack) * 0.62 + 0.5 * ramp(t, S[4] + 0.3, 1.5, easeInOut);
    const dl = Math.hypot(W, PP), sx = -W / dl * slip, sy = -PP / dl * slip;
    const thud = ramp(t, S[1] + 0.1, 0.4, (k) => k * k), squeeze = 0.05 * load;
    const buzz = (1 - ramp(t, broke, 0.2)) * load * 0.012 * Math.sin(t * 90);
    upper.position.set(sx + buzz, sy, 0); lower.position.set(buzz, 0, 0);
    ram.position.y = HH + 1.1 * (1 - thud) + (t < broke ? -squeeze * 0.4 : 0) + sy;
    needle.rotation.z = Math.PI * (1.2 - 1.32 * (load * (1 - 0.72 * ramp(t, broke, 0.25)))) + buzz * 4;
    const c0 = S[2] + 0.05, c1 = S[3] + 0.2;
    cracks.forEach((c, i) => {
      const age = t - lerp(c0, c1, c.at), pop = age <= 0 ? 0 : easeBack(age / 0.18);
      const joined = c.dist < 0.24 && run > c.k * 0.98 && t > S[3] + 0.95, ox = c.up ? sx : 0, oy = c.up ? sy : 0;
      const L = pop * c.len * (joined ? 1.7 : 1);
      if (c.face) put(crackI, i, W + ox + 0.004, c.y + oy, c.a, 1, L || 0.0001, 1, c.rot, 0, 0);
      else put(crackI, i, c.a + ox, c.y + oy, ZF + 0.004, 1, L || 0.0001, 1, 0, 0, c.rot);
      cc.copy(cFlash).lerp(cDark, clamp01((age - 0.08) / 0.3)); if (joined) cc.copy(cHot).lerp(cDark, ramp(t, S[4], 0.8));
      crackI.setColorAt(i, cc);
    });
    crackI.instanceMatrix.needsUpdate = true; crackI.instanceColor.needsUpdate = true;
    ripSegs.forEach((m, i) => { m.visible = run > (i + 0.5) / ripSegs.length; });
    ripSide.visible = run > 0.985; ripSide.position.set(W + 0.012, PP, 0); ripSide.scale.z = ZF * 2;
    const q = run * (plane.length - 1), qi = Math.min(plane.length - 2, Math.floor(q)), f = q - qi;
    tip.visible = run > 0.001 && run < 0.999;
    tip.position.set(lerp(plane[qi][0], plane[qi + 1][0], f), lerp(plane[qi][1], plane[qi + 1][1], f), ZF + 0.05);
    tip.scale.setScalar(1 + 0.3 * Math.sin(t * 50));
    const two = ramp(t, S[4], 0.45); // the halves take the two plate colours used on the map
    upper.material.color.set(0xffffff).lerp(TINT_W, two); lower.material.color.set(0xffffff).lerp(TINT_E, two);
    upper.material.emissive.copy(upper.material.color); lower.material.emissive.copy(lower.material.color);
    gritP.forEach((p, i) => { const a = t - broke; if (a <= 0) return put(grit, i, 0, -30, 0, 0.0001);
      const x0 = lerp(-W, W, p.k), y0 = lerp(-PP, PP, p.k);
      put(grit, i, x0 + p.vx * a, Math.max(-4.25, y0 + p.vy * a - 4.9 * a * a), ZF + p.vz * Math.min(a, 1.1), p.s, p.s, p.s, a * 6, a * 4, 0); });
    grit.instanceMatrix.needsUpdate = true;
    return tip.position;
  }

  // =====================================================================
  // SET 3: California, split by its fault
  // =====================================================================
  const cal = new THREE.Group(); root.add(cal);
  const LL = (lon, lat) => [(lon + 119.6) * 0.8 * 0.66, (lat - 37.2) * 0.66];
  const FAULT = [[-124.07, 40.02], [-123.95, 39.5], [-123.72, 38.95], [-123.25, 38.5], [-122.98, 38.22], [-122.68, 37.9], [-122.48, 37.65],
    [-122.2, 37.38], [-121.55, 36.85], [-120.9, 36.2], [-120.4, 35.8], [-119.75, 35.15], [-119.2, 34.85], [-118.6, 34.7], [-117.6, 34.32], [-116.8, 34.02], [-115.9, 33.45], [-115.5, 32.7]];
  const WEST = [...FAULT.slice(2), [-117.12, 32.53], [-117.3, 33.1], [-118.0, 33.65], [-118.4, 33.75], [-118.52, 34.03], [-119.2, 34.15], [-119.65, 34.42],
    [-120.5, 34.45], [-120.65, 34.6], [-120.62, 35.1], [-121.3, 35.7], [-121.9, 36.3], [-121.95, 36.62], [-121.8, 36.85], [-122.08, 36.95], [-122.42, 37.2],
    [-122.52, 37.6], [-122.78, 37.9], [-123.02, 38.0], [-123.0, 38.24], [-123.3, 38.48]];
  const EAST = [...FAULT, [-114.72, 32.72], [-114.5, 33.4], [-114.13, 34.3], [-114.63, 35.0], [-120, 39], [-120, 42], [-124.2, 42], [-124.1, 41], [-124.4, 40.42]];
  const slab = (pts, color, d) => {
    const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(...LL(a, b))));
    return H.mesh(new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }), H.mat(color)); };
  const sea = H.mesh(new THREE.PlaneGeometry(60, 60), H.mat(0x3f9fce, { roughness: 0.6 }), 0, 0, -0.02); cal.add(sea);
  for (let i = 0; i < 3; i++) { // shallow-water contours hugging the coast
    const m = slab([...EAST.slice(FAULT.length - 1), ...WEST.slice(FAULT.length - 2).reverse(), [-123.72, 38.95], [-124.07, 40.02]], [0x5bb4da, 0x79c6e4, 0x9bd8ec][i], 0.02 + i * 0.012);
    m.scale.setScalar(1.13 - i * 0.04); m.position.set(0.07 * (3 - i) * 0.4, 0, 0); m.castShadow = false; cal.add(m); }
  cal.add(slab([[-120, 42], [-120, 39], [-114.63, 35], [-114.13, 34.3], [-114.5, 33.4], [-114.72, 32.72], [-115.5, 32.7], [-117.12, 32.53], [-115.8, 28], [-100, 28], [-100, 47], [-124.2, 47], [-124.2, 42]], 0xe9dcbd, 0.12));
  const calEast = new THREE.Group(), calWest = new THREE.Group(); cal.add(calEast, calWest);
  calEast.add(slab(EAST, 0xe7c06a, 0.42)); calWest.add(slab(WEST, 0x58a878, 0.42));
  { const r = rng(6), peak = (g, lon, lat, s, c, snow) => { const [x, y] = LL(lon, lat), h = s * 1.25;
      const m = H.cone(s * 0.62, h, c, x, y, 0.42 + h / 2, 6); m.rotation.x = Math.PI / 2; g.add(m);
      if (snow) { const n = H.cone(s * 0.25, h * 0.4, 0xffffff, x, y, 0.425 + h * 0.8, 6); n.rotation.x = Math.PI / 2; g.add(n); } };
    for (let i = 0; i < 22; i++) { const k = i / 21; peak(calEast, lerp(-118.3, -121.2, k) + (r() - 0.5) * 0.6, lerp(35.8, 40.4, k) + (r() - 0.5) * 0.4, 0.3 + r() * 0.24, 0xa98a68, i % 2); }
    for (let i = 0; i < 8; i++) peak(calEast, -122.2 - r() * 1.3, 40.4 + r() * 1.3, 0.24 + r() * 0.14, 0x7d9a62, 0);
    for (let i = 0; i < 9; i++) { const k = i / 8; peak(calWest, lerp(-121.55, -119.6, k) + (r() - 0.5) * 0.1, lerp(36.25, 34.68, k), 0.17 + r() * 0.08, 0x3f8a61, 0); } }
  const calSegs = [];
  for (let i = FAULT.length - 1; i > 0; i--) { const a = LL(...FAULT[i]), b = LL(...FAULT[i - 1]);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.11, 0.1), H.flat(0xe8472b)); cal.add(m); calSegs.push({ m, a: V(a[0], a[1], 0.47), b: V(b[0], b[1], 0.47) }); }
  const calHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), H.flat(0xfff0b8)); cal.add(calHead);
  const city = (name, lon, lat, dx, dy) => { const [x, y] = LL(lon, lat), l = H.label(name, { size: 60, bg: 'rgba(29,39,51,.85)', scale: 0.54 });
    cal.add(H.sphere(0.09, 0xffffff, x, y, 0.5)); l.position.set(x + dx, y + dy, 0.9); cal.add(l); };
  city('San Francisco', -122.42, 37.76, -0.62, -0.5); city('Los Angeles', -118.25, 34.05, -1.0, -0.12);
  cal.rotation.x = -0.52;

  // =====================================================================
  // SET 4: fingernail against plate
  // =====================================================================
  const nail = new THREE.Group(); root.add(nail);
  const MM = 0.056; // one millimetre in scene units: finger, ruler and plate share it
  nail.add(H.box(40, 0.4, 40, 0x9fd0ee, 0, -0.95, 0));
  const SKIN = 0xeab08a;
  { const f = H.capsule(0.62, 4.6, SKIN, -1.72, -0.2, 3.35); f.rotation.x = Math.PI / 2; f.scale.y = 1; nail.add(f);
    for (let i = 0; i < 3; i++) nail.add(H.mesh(new THREE.TorusGeometry(0.615, 0.02, 8, 30, Math.PI), H.mat(0xcf8f6b), -1.72, -0.2, 3.15 + i * 0.13)); }
  const nailShape = (w, l, rr) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, l - rr); s.quadraticCurveTo(-w, l, 0, l); s.quadraticCurveTo(w, l, w, l - rr); s.lineTo(w, 0); s.quadraticCurveTo(0, -0.2, -w, 0); return s; };
  // Bend a flat nail over the fingertip.
  const curved = (shape, color, d) => { const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 20 });
    return H.mesh(g, H.mat(color, { roughness: 0.35 })); };
  const bed = curved(nailShape(0.41, 0.95, 0.3), 0xf6c3b4, 0.05); bed.rotation.x = -Math.PI / 2; bed.position.set(-1.72, 0.39, 1.35); nail.add(bed);
  const lunula = curved(nailShape(0.26, 0.24, 0.16), 0xfde3da, 0.01); lunula.rotation.x = -Math.PI / 2; lunula.position.set(-1.72, 0.445, 1.36); nail.add(lunula);
  const free = H.mesh(new THREE.BoxGeometry(0.82, 0.055, 1), H.mat(0xfffbef, { roughness: 0.35 }), -1.72, 0.417, 0); nail.add(free);
  const freeTip = H.mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.055, 32), H.mat(0xfffbef, { roughness: 0.35 }), -1.72, 0.417, 0); freeTip.scale.z = 0.5; nail.add(freeTip);
  const Z0 = 0.62;
  { const tex = canvasTex(160, 1024, (g, w, h) => { g.fillStyle = '#ffcf33'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d2733'; g.font = '800 46px Arial'; g.textAlign = 'right';
      for (let i = 0; i <= 50; i++) { const y = h - 24 - i / 50 * (h - 48), big = i % 10 === 0; g.fillRect(0, y - 2, big ? 62 : i % 5 ? 28 : 44, 4); if (big) g.fillText(String(i), w - 12, y + (i === 50 ? 34 : i ? 16 : 6)); } });
    const L = 50 * MM * 1024 / (1024 - 48), m = H.mesh(new THREE.BoxGeometry(0.46, 0.08, L), [0, 1, 2, 3, 4, 5].map((i) => (i === 2 ? new THREE.MeshStandardMaterial({ map: tex }) : H.mat(0xd9a91c))), -0.62, 0.36, Z0 - 25 * MM); nail.add(m);
    nail.add(H.box(0.4, 1.05, L * 0.98, 0x7fb6d8, -0.62, -0.2, Z0 - 25 * MM)); }
  const mini = (side) => { const g = new THREE.Group();
    const tex = canvasTex(256, 2048, (c, w, h) => { const r = rng(60);
      for (let i = 0; i < 28; i++) { c.fillStyle = (i % 2) ? '#9cc25c' : '#84ad4c'; c.fillRect(0, i * h / 28, w, h / 28 + 1); }
      for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(40,70,20,.14)'; c.fillRect(r() * w, r() * h, 3, 7); }
      c.fillStyle = '#5d6672'; c.fillRect(0, h * 0.5 - 26, w, 52); c.fillStyle = '#fff'; for (let x = 12; x < w; x += 64) c.fillRect(x, h * 0.5 - 3, 34, 6); });
    const wall = new THREE.MeshStandardMaterial({ map: strataTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: strataTex, emissiveIntensity: 0.2 });
    g.add(H.mesh(new THREE.BoxGeometry(1.3, 1.1, 17), [wall, wall, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), wall, wall, wall], 0, -0.2, 0));
    [[-0.25, -2.6], [0.3, 1.1], [-0.3, 2.3], [0.25, -4.6]].forEach(([x, z], i) => { const o = tree(0.5, [0x4f8a4a, 0x437a45, 0x5c9650][i % 3]); o.position.set(x * side, 0.35, z - side * 0.4); g.add(o); });
    const b = barn(0.36, side > 0 ? 0xb5382c : 0x3d6f9e); b.position.set(0.05, 0.35, -1.15); g.add(b);
    g.position.x = 0.98 + (side > 0 ? 1.32 : 0); nail.add(g); return g; };
  const miniW = mini(-1), miniE = mini(1);
  const upArrow = arrow(0xe8472b, 0.9); upArrow.position.set(0, 0.55, 1.05); upArrow.scale.setScalar(0.85); miniW.add(upArrow);

  // =====================================================================
  // SET 5: the rip versus the jumbo jet
  // =====================================================================
  const strip = new THREE.Group(); root.add(strip);
  const coast = (z) => -5.6 - 1.1 * Math.sin(z * 0.16) - 0.5 * Math.sin(z * 0.43);
  const stripH = (x, z) => {
    if (x < 0) { const k = smooth(coast(z) + 0.7, coast(z) - 0.7, x); return lerp(0.55 * smooth(0.6, 4, -x) * (1 + Math.sin(z * 0.5)) * 0.7, -1.6, k); }
    return 2.6 * smooth(3.5, 14, x) * (1 + 0.45 * Math.sin(z * 0.33 + x * 0.4)) + 0.2 * smooth(0.6, 3, x) * Math.sin(z * 0.7); };
  const setStrip = [-1, 1].map((side) => groundBlock({
    side, width: 17, z0: -86, z1: 9, depth: 9, nx: 34, nz: 150, height: stripH, parent: strip, tw: 1024, th: 4096,
    paint(g, w, h, px, pz) {
      const r = rng(90 + side); g.fillStyle = side < 0 ? '#7fae58' : '#a9b65c'; g.fillRect(0, 0, w, h);
      const cols = ['#8fbb5c', '#cdb965', '#76a552', '#dcc77c', '#97b04f', '#b9a657'];
      for (let z = -86; z < 9; z += 4.5) for (let x = 0; x < 17; x += 2.6) { g.fillStyle = cols[Math.floor(r() * cols.length)];
        const a = px(side * x), b = px(side * (x + 2.5)); g.fillRect(Math.min(a, b), pz(z), Math.abs(b - a), pz(z + 4.3) - pz(z)); }
      if (side < 0) for (let z = -86; z < 9; z += 0.15) { g.fillStyle = '#f1e0b0'; g.fillRect(0, pz(z), px(coast(z) + 0.75), pz(z + 0.2) - pz(z) + 1); }
      for (let i = 0; i < 5000; i++) { g.fillStyle = 'rgba(40,60,20,.13)'; g.fillRect(r() * w, r() * h, 5, 5); }
      for (let z = -82; z < 9; z += 9) { g.fillStyle = '#4e5762'; g.fillRect(side < 0 ? px(coast(z) + 0.8) : 0, pz(z), w, pz(z + 0.95) - pz(z)); // roads across the fault
        g.fillStyle = '#ffffff'; for (let x = 0; x < 17; x += 0.9) { const a = px(side * x), b = px(side * (x + 0.45)); if (side > 0 || x < -coast(z) - 0.9) g.fillRect(Math.min(a, b), pz(z + 0.43), Math.abs(b - a), pz(z + 0.09) - pz(z)); } }
    },
  }));
  strip.add(H.mesh(new THREE.BoxGeometry(60, 0.1, 190), H.mat(0x3f9fce, { roughness: 0.5 }), -31.5, -0.3, -40));
  strip.add(H.mesh(new THREE.BoxGeometry(80, 0.1, 190), H.mat(0xc9bb6a), 56, -0.3, -40));
  const N_TREE = 190, tr1 = instanced(new THREE.SphereGeometry(0.34, 10, 8), H.mat(0x4a8447), N_TREE, strip), treeAt = [];
  { const r = rng(71); while (treeAt.length < N_TREE) { const z = 6 - r() * 88, x = r() < 0.4 ? -0.9 - r() * 3 : 0.9 + r() * 9, q = ((z + 82) % 9 + 9) % 9;
    if (q > 1.6 && q < 8.4) treeAt.push([x, z, 0.7 + r() * 0.8]); } }
  const houses = [];
  { const r = rng(72); for (let i = 0; i < 20; i++) { const z = 2 - i * 4.1, side = i % 2 ? 1 : -1, x = side * (1.7 + r() * 1.5), o = barn(0.55, [0xf2ede0, 0xb5382c, 0x3d6f9e, 0xe0a63c][i % 4]);
    const q = ((z + 82) % 9 + 9) % 9, zz = q < 2 ? z - q - 1 : q > 8 ? z - 1.2 : z; o.position.set(x, stripH(x, zz), zz); o.rotation.y = r() * 0.8 - 0.4; strip.add(o); houses.push({ o, x, z: zz }); } }
  const ripLine = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 1), H.flat(0xff5a1f)); strip.add(ripLine);
  const ripHead = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), H.flat(0xffe9a3)); strip.add(ripHead);
  const N_PLUME = 90, plume = instanced(new THREE.SphereGeometry(1, 22, 16), H.mat(0xecdcc0, { emissive: 0xecdcc0, emissiveIntensity: 0.22, transparent: true, opacity: 0.78, depthWrite: false }), N_PLUME, strip); plume.castShadow = plume.receiveShadow = false;
  const plumeP = (() => { const r = rng(73); return Array.from({ length: N_PLUME }, (_, i) => ({ k: (i + r()) / N_PLUME, vx: (r() - 0.5) * 3.4, vy: 1 + r() * 2.2, s: 0.35 + r() * 0.5 })); })();
  const jet = new THREE.Group(); strip.add(jet);
  { const w = 0xf8fafc, teal = 0x12808c, body = H.capsule(0.42, 4.4, w, 0, 0, 0); body.rotation.x = Math.PI / 2; jet.add(body);
    const hump = H.capsule(0.32, 1.1, w, 0, 0.27, -1.45); hump.rotation.x = Math.PI / 2; jet.add(hump);
    jet.add(H.box(0.87, 0.09, 4.3, teal, 0, 0.02, 0), H.box(0.42, 0.1, 0.12, 0x22303c, 0, 0.44, -2.18));
    const wing = (pts, th, color, y, z) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: th, bevelEnabled: false }); g.rotateX(Math.PI / 2); return H.mesh(g, H.mat(color), 0, y, z); };
    jet.add(wing([[0, -0.9], [3.3, 1.35], [3.3, 1.8], [0, 0.75], [-3.3, 1.8], [-3.3, 1.35]], 0.09, 0xdfe6ec, -0.1, 0));
    jet.add(wing([[0, 0], [1.25, 0.75], [1.25, 1.05], [0, 0.75], [-1.25, 1.05], [-1.25, 0.75]], 0.07, 0xdfe6ec, 0.12, 1.75));
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [1.0, 0], [1.35, 1.35], [0.95, 1.35]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.09, bevelEnabled: false });
    fin.rotateY(-Math.PI / 2); jet.add(H.mesh(fin, H.mat(teal), 0.045, 0.3, 1.55));
    for (const x of [-2.1, -1.2, 1.2, 2.1]) { const e = H.cyl(0.17, 0.14, 0.62, teal, x, -0.32, -0.45 + Math.abs(x) * 0.62, 16); e.rotation.x = -Math.PI / 2; jet.add(e); } }
  const RIP0 = 3.5, RIP_V = 17.5; // units per second; the jet gets exactly 1/15 of it
  function poseStrip(t) {
    const a = Math.max(0, t - S[8] - 0.55), front = RIP0 - RIP_V * a, DS = 1.5;
    const u = (x, z) => Math.sign(x) * DS / 2 * smooth(front - 0.2, front + 1.6, z) * (a > 0 ? 1 : 0);
    setStrip.forEach((f) => f(u));
    treeAt.forEach(([x, z, s], i) => { put(tr1, i, x, stripH(x, z) + 0.24 * s, z + u(x, z), s, s * 1.15, s); }); tr1.instanceMatrix.needsUpdate = true;
    houses.forEach((h) => { h.o.position.z = h.z + u(h.x, h.z); });
    ripLine.visible = ripHead.visible = a > 0; const L = Math.max(0.01, 9.7 - front);
    ripLine.scale.z = L; ripLine.position.set(0, 0.06, front + L / 2); ripHead.position.set(0, 0.2, front); ripHead.scale.setScalar(1 + 0.18 * Math.sin(t * 47));
    plumeP.forEach((p, i) => { const born = p.k * 5, b = a - born, k = b / 1.0;
      if (b <= 0 || k >= 1) return put(plume, i, 0, -30, 0, 0.0001);
      put(plume, i, p.vx * k * 0.7, 0.2 + p.vy * k * 0.75, RIP0 - RIP_V * born, p.s * Math.sin(Math.PI * Math.pow(k, 0.5)) * 1.3); });
    plume.instanceMatrix.needsUpdate = true;
    jet.scale.setScalar(0.84); jet.position.set(1.0, 5.1 + Math.sin(t * 1.7) * 0.06, 0.6 - RIP_V / 15 * a); jet.rotation.z = Math.sin(t * 1.3) * 0.05;
    return front;
  }

  // =====================================================================
  // Camera and edit
  // =====================================================================
  const look = V(0, 0, 0);
  function cam(px, py, pz, lx, ly, lz, fov = 42, shake = 0, t = 0) {
    const s = shake * 0.16;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.set(px + s * Math.sin(t * 53), py + s * Math.sin(t * 71 + 1), pz);
    look.set(lx + s * 0.6 * Math.sin(t * 47 + 2), ly + s * 0.6 * Math.sin(t * 67), lz); camera.lookAt(look);
  }
  const HOOK = [-2.5, 8.6, 12.6, 0.1, 0.1, 0.1];
  const sets = [field, press, cal, nail, strip];
  const only = (g) => sets.forEach((s) => { s.visible = s === g; });
  const pop = (t, t0, t1 = 1e9) => (t < t0 || t >= t1 ? 0 : easeBack((t - t0) / 0.28));

  function update(t) {
    huds.forEach((h) => { h.visible = false; });

    if (t < S[1]) {                                   // 1. quake vs fault
      only(field);
      const age = t + 0.07, shock = Math.exp(-1.1 * t), cut = 1.95;
      poseField({ b: 1, s: snap(age), broken: true, age, shock, t });
      if (t < cut) {
        const k = t / cut; cam(lerp(HOOK[0], -2.0, k), lerp(HOOK[1], 7.9, k), lerp(HOOK[2], 11.4, k), ...HOOK.slice(3), 42, shock, t);
        showHud(hHook, 0, 0.66, 1);
      } else {                                        // drop to the cut face: the seam sends the waves
        const k = easeOut((t - cut) / 1.7), zf = FRONT + D / 2;
        cam(-0.9, lerp(0.4, -0.7, k), 17.2 - k * 0.8, 0, lerp(-0.6, -1.9, k), zf, 42, 0.35, t);
        seamGlow.visible = true; seamGlow.position.set(0, 0.02, zf + 0.04);
        waves.forEach((w, i) => { const a = (t - cut) * 0.95 - i * 0.24, q = a / 1.15; w.visible = a > 0 && q < 1; if (!w.visible) return;
          w.position.set(0, -3.1, zf + 0.09); w.scale.setScalar(0.2 + a * 4.6); w.material.opacity = 0.95 * (1 - q); });
      }
    } else if (t < S[5]) {                            // 2-5. granite, cracks, break, fault
      only(press); const tipP = posePress(t);
      if (t < S[2]) { const k = ramp(t, S[1], 2.2, easeOut), hit = Math.exp(-7 * Math.max(0, t - S[1] - 0.5)) * (t > S[1] + 0.5 ? 1 : 0);
        cam(4.4, 1.9 - k * 0.3, 15.6 - k * 1.1, 0, 0.25, 0, 42, hit * 0.8, t); }
      else if (t < S[3]) { const k = ramp(t, S[2], 3.5, linear); cam(lerp(3.2, 4.3, k), lerp(0.7, 1.1, k), lerp(9.6, 8.7, k), 0.25, lerp(-0.35, -0.15, k), 0); }
      else if (t < S[3] + 2.3) { const k = ramp(t, S[3] + 0.5, 1.8, easeInOut), f = 0.45;
        cam(lerp(0.2, 1.7, k), lerp(-0.9, 0.7, k), lerp(8.0, 8.6, k), tipP.x * f, lerp(-1.5, 0.7, k), 0); }
      else { const a = t - S[3] - 2.3, k = ramp(t, S[3] + 2.3, 2.8, easeOut); cam(lerp(1.7, 5.4, k), lerp(0.7, 1.9, k), lerp(10.4, 13.2, k), -0.15, -0.25, 0, 42, Math.exp(-6 * a), t); }
      showHud(hFault, 0.26, -0.2, pop(t, S[4] + 1.35));
    } else if (t < S[6]) {                            // 6. California
      only(cal); const q = ramp(t, S[5] + 0.1, 1.35, easeInOut) * calSegs.length;
      calSegs.forEach(({ m, a, b }, i) => { const f = clamp01(q - i); m.visible = f > 0; if (f > 0) { between(m, a, tmpA.copy(a).lerp(b, f).clone()); m.scale.x += 0.05; if (f < 1) calHead.position.copy(tmpA.copy(a).lerp(b, f)); } });
      calHead.visible = q > 0 && q < calSegs.length;
      const k = ramp(t, S[5], 2.1, easeOut); cam(lerp(0.9, -0.05, k), lerp(-0.8, 0.15, k), lerp(12.2, 14.2, k), lerp(0.7, -0.1, k), lerp(-0.7, -0.25, k), 0);
      showHud(hMiles, 0, 0.7, pop(t, S[5] + 0.75));
    } else if (t < S[7]) {                            // 7. fingernail
      only(nail); const g = ramp(t, S[6] + 0.25, 2.15, linear) * 46, L = g * MM;
      free.scale.z = L + 0.04; free.position.z = Z0 + 0.22 - L / 2; freeTip.position.z = Z0 - L + 0.2; // tip lands on the ruler mark
      miniW.position.z = -0.6 - L; miniE.position.z = -0.6;
      const k = ramp(t, S[6], 2.9, easeOut); cam(lerp(-0.5, 0.25, k), lerp(10.0, 10.8, k), lerp(7.6, 7.0, k), 0.25, 0, lerp(-0.1, -0.35, k));
      showHud(hMm[Math.round(g / 2)], -0.42, 0.7, 1); showHud(hYear, -0.42, 0.57, 1);
    } else if (t < S[8]) {                            // 8. locked, so the rock bends
      only(field); const b = ramp(t, S[7] + 0.55, 2.1, easeInOut);
      poseField({ b, s: 0, t }); lock.visible = true;
      const drop = ramp(t, S[7] + 0.05, 0.3, (k) => k * k), sq = Math.exp(-9 * Math.max(0, t - S[7] - 0.35)) * (t > S[7] + 0.35 ? 1 : 0);
      lock.position.set(0, 3.2 * (1 - drop), 2.5); lock.scale.set(1.05 + sq * 0.2, 1.05 - sq * 0.25, 1.05); lock.rotation.set(0, 0, 0.05 * b * Math.sin(t * 38));
      lock.userData.shackle.position.y = 1 + 0.22 * (1 - drop);
      const k = ramp(t, S[7], 2.8, easeOut); cam(lerp(0.4, 0, k), lerp(9.2, 12.4, k), lerp(12.2, 10.6, k), 0, 0, lerp(0.6, 0.1, k), 42, sq * 0.5, t);
      showHud(hBend, 0, 0.72, pop(t, S[7] + 0.9));
    } else if (t < S[9]) {                            // 9. the rip outruns a 747
      only(strip); const front = poseStrip(t), a = Math.max(0, t - S[8] - 0.55);
      const k = ramp(t, S[8] + 0.4, 4.2, easeInOut); cam(-1.2 + 0.7 * k, lerp(9.6, 11.2, k), lerp(13.5, 11.5, k), 0.2, lerp(1.0, 0.4, k), lerp(-3.5, -8.5, k), 42, 0.5 * Math.exp(-0.9 * a) * (a > 0 ? 1 : 0), t);
      showHud(h1906, 0, 0.72, pop(t, S[8] + 0.05, S[8] + 1.75));
      showHud(hRip, 0, 0.64, pop(t, S[8] + 1.75)); showHud(hJet, 0.36, -0.02, pop(t, S[8] + 2.6));
    } else if (t < S[10]) {                           // 10. the fence jumps
      only(field); const age = t - S[9] - 0.3, shock = age > 0 ? Math.exp(-2.4 * age) : 0;
      poseField({ b: 1, s: snap(age), broken: age > 0, age, shock, t });
      const g = ramp(t, S[9] + 1.0, 0.35, easeBack); gauge.visible = g > 0.01; gauge.position.set(0, 1.5, 0.05); gBar.scale.z = g; gA.position.z = -D / 2 * g; gB.position.z = D / 2 * g;
      const k = ramp(t, S[9], 2.4, easeOut); cam(lerp(-5.0, -5.8, k), lerp(5.6, 6.6, k), lerp(8.4, 7.4, k), 0.05, 0.5, 0.1, 42, shock, t);
      showHud(hFeet, 0, 0.68, pop(t, S[9] + 1.15));
    } else if (t < S[11]) {                           // 11. friction grabs again
      only(field); poseField({ b: 1, s: 1, broken: true, age: 5, t }); lock.visible = true;
      const t1 = S[10] + 0.55, drop = ramp(t, S[10] + 0.1, 0.45, (k) => k * k), sq = t > t1 ? Math.exp(-8 * (t - t1)) : 0;
      lock.position.set(0, 4.5 * (1 - drop), 2.5); lock.rotation.set(0, 0, 0); lock.scale.set(1.05 + sq * 0.3, 1.05 - sq * 0.35, 1.05); lock.userData.shackle.position.y = 1 + 0.24 * (1 - ramp(t, t1 + 0.1, 0.12));
      const k = ramp(t, S[10], 1.9, easeOut); cam(lerp(0.9, 0.5, k), lerp(4.0, 4.6, k), lerp(12.6, 11.9, k), 0, 0.75, 1.2, 42, sq, t);
      showHud(hLocked, 0, 0.66, pop(t, t1 + 0.1));
    } else {                                          // 12. rebuilt fence, loading again, ends on the hook framing
      only(field); const b = ramp(t, S[11] + 0.15, DURATION - S[11] - 0.3, linear), str = b * b;
      poseField({ b, s: 0, t }); lock.visible = t < DURATION - 0.02; lock.position.set(str * 0.02 * Math.sin(t * 80), 0, 2.5); lock.scale.setScalar(1.05); lock.rotation.set(0, 0, str * 0.06 * Math.sin(t * 44)); lock.userData.shackle.position.y = 1 + 0.12 * smooth(0.6, 1, b);
      const k = ramp(t, S[11], 3.4, easeInOut); cam(lerp(3.6, HOOK[0], k), lerp(6.4, HOOK[1], k), lerp(12.0, HOOK[2], k), ...HOOK.slice(3), 42, 0.25 * str, t);
    }
  }

  return { group: root, duration: DURATION, update };
}
