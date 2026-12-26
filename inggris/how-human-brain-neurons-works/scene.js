// "Every Thought You Have Hits a Dead End" - how brain neurons work.
// Deterministic: everything is a pure function of t. No unseeded randomness.
// One prop language throughout: sender cell = coral, receiver cell = plum,
// spark = yellow, sodium = white, transmitter = mint, yes = green, no = red.

const D = 35;
// Shot boundaries (match script.json sentence starts).
const T = [0, 2.3, 6.3, 9.7, 13.3, 16.8, 19.2, 21.6, 23.5, 26.7, 28.5, 30.3, 32.3, D];

const C = {
  sender: 0xff7657, senderIn: 0xffb39c, senderCut: 0xffd9cb,
  recv: 0x7352b8, recvIn: 0xa78be0, recvCut: 0xcdbcf2,
  myelin: 0xfff1dc, spark: 0xffd21f, sodium: 0xffffff, mint: 0x12b99a,
  yes: 0x2dbb63, no: 0xe5344a, ink: 0x1c2340, sign: 0xffc914, copper: 0xc9733a,
  floor: 0xb9def4, sky: 0x8ec9ee,
};

export function build(THREE, H, { scene, camera }) {
  const { lerp, clamp01, easeOut, easeInOut, easeBack, ramp } = H;
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const TAU = Math.PI * 2;

  // ---------- studio tuning ----------
  scene.fog = new THREE.Fog(C.sky, 20, 46);
  scene.traverse((o) => {
    if (o.isDirectionalLight) { o.shadow.normalBias = 0.05; o.shadow.bias = -0.0004; o.shadow.radius = 5; }
    if (o.isHemisphereLight) o.groundColor.set(0x9fb4d8);
  });

  // ---------- small utilities ----------
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const soft = (color, o = {}) => H.mat(color, { roughness: 0.55, ...o });
  const bump = (t, t0, d) => { const k = (t - t0) / d; return k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k); };
  const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const add = (parent, ...objs) => { parent.add(...objs); return objs[0]; };

  // Tube with a varying radius: the basis for every dendrite, axon and wire.
  function taper(pts, rFn, material, seg = 28, rad = 12) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const fr = curve.computeFrenetFrames(seg, false);
    const pos = [], nor = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const p = curve.getPointAt(i / seg), r = rFn(i / seg);
      for (let j = 0; j <= rad; j++) {
        const a = (j / rad) * TAU, c = Math.cos(a), s = Math.sin(a);
        const nx = c * fr.normals[i].x + s * fr.binormals[i].x;
        const ny = c * fr.normals[i].y + s * fr.binormals[i].y;
        const nz = c * fr.normals[i].z + s * fr.binormals[i].z;
        pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); nor.push(nx, ny, nz);
        if (i < seg && j < rad) {
          const q = i * (rad + 1) + j;
          idx.push(q, q + 1, q + rad + 1, q + 1, q + rad + 2, q + rad + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const m = H.mesh(g, material);
    m.material.side = THREE.DoubleSide;
    m.userData.curve = curve;
    return m;
  }

  // Fuse meshes that share one material into a single draw call.
  function fuse(meshes, material) {
    const pos = [], nor = [], idx = []; let base = 0;
    for (const m of meshes) {
      m.updateMatrix();
      const g = m.geometry.clone().applyMatrix4(m.matrix), p = g.attributes.position.array, n = g.attributes.normal.array, ix = g.index.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
      for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base);
      base += p.length / 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    material.side = THREE.DoubleSide;
    return H.mesh(g, material);
  }

  // Slightly lumpy cell body.
  function blob(r, material, seed = 1, amp = 0.05) {
    const g = new THREE.SphereGeometry(r, r < 0.9 ? 32 : 56, r < 0.9 ? 24 : 40);
    const p = g.attributes.position, v = V(0, 0, 0), n0 = [];
    const f = (x, y, z) => 1 + amp * (Math.sin(3.1 * x + seed) * Math.cos(2.7 * y - seed * 2) + 0.6 * Math.sin(4.3 * z + 2 * y + seed));
    const at = (d) => d.multiplyScalar(r * f(d.x, d.y, d.z));
    const a = V(0, 0, 0), b = V(0, 0, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      // analytic-style normals from two tangents: no visible UV seam
      t1.set(-v.z, 0, v.x); if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0); t1.normalize();
      t2.crossVectors(v, t1);
      const c = at(v.clone());
      at(a.copy(v).addScaledVector(t1, 0.01).normalize()).sub(c);
      at(b.copy(v).addScaledVector(t2, 0.01).normalize()).sub(c);
      a.cross(b).normalize(); if (a.dot(v) < 0) a.negate();
      n0.push(a.x, a.y, a.z);
      p.setXYZ(i, c.x, c.y, c.z);
    }
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n0, 3));
    return H.mesh(g, material);
  }

  // Deadpan eyes. set(open 0..1, yaw, pitch)
  function eyes(r, lidColor, gap = 0.36, up = 0.14) {
    const g = new THREE.Group(), parts = [];
    const er = r * 0.25;
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      const d = V(s * gap, up, 1).normalize().multiplyScalar(r * 0.93);
      e.position.copy(d);
      const ball = new THREE.Group();
      const white = H.mesh(new THREE.SphereGeometry(er, 28, 20), soft(0xffffff, { roughness: 0.3 }));
      const pupil = H.mesh(new THREE.SphereGeometry(er * 0.5, 20, 14), soft(0x14141c, { roughness: 0.2 }), 0, 0, er * 0.62);
      const glint = H.mesh(new THREE.SphereGeometry(er * 0.13, 10, 8), H.flat(0xffffff), er * 0.18, er * 0.22, er * 1.06);
      white.castShadow = pupil.castShadow = glint.castShadow = false;
      ball.add(white, pupil, glint);
      const lid = H.mesh(new THREE.SphereGeometry(er * 1.1, 28, 14, 0, TAU, 0, Math.PI / 2), soft(lidColor, { side: THREE.DoubleSide }));
      lid.castShadow = false;
      e.add(ball, lid); g.add(e); parts.push({ ball, lid });
    }
    g.userData.set = (open = 0.6, yaw = 0, pitch = 0) => {
      for (const p of parts) { p.lid.rotation.x = lerp(1.3, -1.25, open); p.ball.rotation.set(-pitch, yaw, 0); }
    };
    g.userData.set();
    return g;
  }

  // Whole neuron: soma + branching dendrites + optional face.
  function neuron({ r = 1, color = C.recv, lid = null, seed = 1, dend = 7, reach = 2.2, face = true, skip = null, twigs = true }) {
    const g = new THREE.Group(), rand = rng(seed * 977), m = soft(color);
    const bits = [blob(r, m, seed)], put = (x) => { bits.push(x); return x; };
    const dirs = [];
    for (let i = 0; i < dend * 3 && dirs.length < dend; i++) {
      const y = 1 - (2 * (i + 0.5)) / (dend * 1.6), a = i * 2.39996 + rand() * 0.5;
      if (Math.abs(y) > 1) continue;
      const q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q);
      if (face && d.z > 0.45) d.z = -d.z;
      if (skip && d.dot(skip) > 0.6) continue;
      dirs.push(d);
    }
    for (const d of dirs) {
      const L = r * reach * (0.75 + rand() * 0.5);
      const w = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(L * 0.55);
      const p1 = d.clone().multiplyScalar(r * 0.7), p3 = d.clone().multiplyScalar(r + L).add(w);
      const p2 = p1.clone().lerp(p3, 0.5).addScaledVector(w, -0.35);
      const R = (u) => r * (0.09 + 0.33 * Math.pow(1 - u, 3.2));
      const tube = put(taper([p1, p2, p3], R, m, 20, 10));
      put(H.mesh(new THREE.SphereGeometry(r * 0.092, 12, 10), m, p3.x, p3.y, p3.z));
      if (twigs) for (const s of [-1, 1]) {
        const b0 = tube.userData.curve.getPointAt(0.52 + 0.12 * s);
        const side = V(-d.y, d.x, s * 0.5).normalize().multiplyScalar(s * L * 0.36);
        const b1 = b0.clone().add(side).addScaledVector(d, L * 0.3);
        put(taper([b0, b0.clone().lerp(b1, 0.5).addScaledVector(d, L * 0.06), b1], (u) => r * lerp(0.1, 0.05, u), m, 10, 8));
        put(H.mesh(new THREE.SphereGeometry(r * 0.053, 10, 8), m, b1.x, b1.y, b1.z));
      }
    }
    g.add(fuse(bits, m));
    const ey = face ? add(g, eyes(r, lid ?? new THREE.Color(color).multiplyScalar(0.72).getHex())) : null;
    g.userData = { mat: m, look: ey ? ey.userData.set : () => {} };
    return g;
  }

  // Text without a box: white, thick ink outline. Same voice as the captions.
  function text(str, h = 0.6, color = '#ffffff', stroke = '#1c2340') {
    const s = 120, c = document.createElement('canvas');
    let x = c.getContext('2d'); const font = `900 ${s}px Arial, "Liberation Sans", sans-serif`;
    x.font = font;
    c.width = Math.ceil(x.measureText(str).width) + 60; c.height = s + 60;
    x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = 26; x.strokeStyle = stroke; x.strokeText(str, c.width / 2, c.height / 2 + 4);
    x.fillStyle = color; x.fillText(str, c.width / 2, c.height / 2 + 4);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
    sp.renderOrder = 20;
    const w = (h * c.width) / c.height;
    sp.userData.pop = (k) => { sp.visible = k > 0.01; sp.scale.set(w * k, h * k, 1); };
    sp.userData.pop(1);
    return sp;
  }

  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,246,190,0.95)'); g.addColorStop(0.35, 'rgba(255,224,90,0.5)'); g.addColorStop(1, 'rgba(255,214,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  function halo(size) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(size, size, 1); s.userData.size = (k, o = 1) => { s.scale.set(size * k, size * k, 1); s.material.opacity = o; s.visible = k * o > 0.01; };
    return s;
  }

  // The spark: a small, worried star.
  function spark(r = 0.36, face = 1) {
    const g = new THREE.Group(), spin = new THREE.Group();
    const m = soft(C.spark, { emissive: 0xffb300, emissiveIntensity: 0.75, roughness: 0.4 });
    const pts = [H.mesh(new THREE.SphereGeometry(r, 24, 18), m)];
    const up = V(0, 1, 0);
    for (let i = 0; i < 16; i++) {
      const y = 1 - (2 * (i + 0.5)) / 16, a = i * 2.39996, q = Math.sqrt(1 - y * y);
      const d = V(Math.cos(a) * q, y, Math.sin(a) * q);
      const k = H.mesh(new THREE.ConeGeometry(r * 0.3, r * 0.75, 8), m);
      k.position.copy(d).multiplyScalar(r * 1.22); k.quaternion.setFromUnitVectors(up, d); pts.push(k);
    }
    spin.add(fuse(pts, m));
    const f = new THREE.Group();
    for (const s of [-1, 1]) {
      f.add(H.mesh(new THREE.SphereGeometry(r * 0.27, 14, 10), soft(0xffffff), s * r * 0.36, r * 0.2, r * 0.92));
      f.add(H.mesh(new THREE.SphereGeometry(r * 0.14, 12, 8), soft(0x14141c), s * r * 0.36, r * 0.2, r * 1.14));
    }
    f.visible = !!face;
    const h = halo(r * 5);
    g.add(spin, f, h);
    g.userData = { spin, f, set: (t, k = 1) => { spin.rotation.set(t * 5, t * 7, 0); g.scale.setScalar(Math.max(k, 0.001)); g.visible = k > 0.01; h.userData.size(1 + 0.12 * Math.sin(t * 23), 1); } };
    return g;
  }

  const dummy = new THREE.Object3D(), col = new THREE.Color();
  function inst(geo, material, n, shadow = true) {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow;
    m.userData.put = (i, x, y, z, s = 1) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(Math.max(s, 1e-4));
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    };
    m.userData.done = () => { m.instanceMatrix.needsUpdate = true; };
    return m;
  }
  const floor = (y) => {
    const f = H.mesh(new THREE.CircleGeometry(70, 48), soft(C.floor, { roughness: 1 }), 0, y, 0);
    f.rotation.x = -Math.PI / 2; f.castShadow = false; return f;
  };

  // Hinged gate used on axon walls and on receptors. open 0..1
  function gate(w, h, frameColor, doorColor) {
    const g = new THREE.Group(), fm = soft(frameColor), dm = soft(doorColor);
    for (const s of [-1, 1]) g.add(H.mesh(new THREE.CapsuleGeometry(h * 0.2, h * 0.75, 6, 16), fm, s * (w / 2 + h * 0.2), 0, 0));
    const doors = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(s * w / 2, 0, 0);
      p.add(H.mesh(new THREE.BoxGeometry(w / 2, h * 0.28, h * 0.6), dm, -s * w / 4, 0, 0)); g.add(p); return [p, s];
    });
    g.userData.open = (k) => doors.forEach(([p, s]) => { p.rotation.z = s * k * 1.45; });
    return g;
  }

  // Voltage gauge: -70 rest, -55 threshold.
  function gauge() {
    const g = new THREE.Group(), y0 = 0.75, per = 0.29, R = 0.42, top = y0 + per * 18;
    const Y = (mv) => y0 + (mv + 70) * per;
    const glass = H.mesh(new THREE.CylinderGeometry(R, R, top, 36, 1, true), soft(0xffffff, { transparent: true, opacity: 0.26, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide }), 0, top / 2, 0);
    glass.castShadow = false; glass.renderOrder = 4;
    const cap = H.mesh(new THREE.TorusGeometry(R, 0.06, 12, 36), soft(0xffffff), 0, top, 0); cap.rotation.x = Math.PI / 2;
    const base = H.mesh(new THREE.CylinderGeometry(R * 1.5, R * 1.75, 0.34, 40), soft(C.ink), 0, -0.1, 0);
    const liqM = soft(C.spark, { emissive: 0xffa800, emissiveIntensity: 0.35 });
    const liq = H.mesh(new THREE.CylinderGeometry(R * 0.8, R * 0.8, 1, 32), liqM);
    g.add(base, glass, cap, liq);
    for (let mv = -70; mv <= -55; mv++) {
      const big = mv === -70 || mv === -55;
      g.add(H.mesh(new THREE.BoxGeometry(big ? 0.34 : 0.2, 0.035, 0.05), H.flat(C.ink), -R - (big ? 0.18 : 0.1), Y(mv), 0.12));
    }
    const lineM = soft(C.no, { emissive: C.no, emissiveIntensity: 0.3 });
    const line = H.mesh(new THREE.TorusGeometry(R + 0.07, 0.055, 12, 40), lineM, 0, Y(-55), 0); line.rotation.x = Math.PI / 2;
    g.add(line);
    g.userData = { Y, line, lineM, liqM, level: (mv) => { const h = Y(mv); liq.scale.y = h; liq.position.y = h / 2; } };
    return g;
  }

  const sets = {};
  const mk = (name) => { const g = new THREE.Group(); group.add(g); sets[name] = g; return g; };

  // ============================================================
  // SET A: the chase. Axon road -> cliff -> next cell. (hook + payoff)
  // ============================================================
  const A = mk('chase');
  const ellTop = (z) => { const u = (z - 1.2) / 1.5; return Math.abs(u) < 1 ? 1.6 + 1.3 * Math.sqrt(1 - u * u) : 0; };
  const roadTop = (z) => Math.max(2.52, ellTop(z));
  A.add(floor(-5));
  A.add(taper([V(0, 1.6, 30), V(0, 1.6, 16), V(0, 1.6, 1.4)], () => 0.68, soft(C.sender), 40, 24));
  for (let i = 0; i < 9; i++) {
    const s = H.mesh(new THREE.CapsuleGeometry(0.92, 1.35, 12, 32), soft(C.myelin), 0, 1.6, 4.6 + i * 3.35);
    s.rotation.x = Math.PI / 2; A.add(s);
  }
  const bulbA = H.mesh(new THREE.SphereGeometry(1.5, 48, 36), soft(C.sender), 0, 1.6, 1.2); bulbA.scale.set(1.12, 0.866, 1); A.add(bulbA);
  const nextA = neuron({ r: 2.25, color: C.recv, seed: 4, dend: 9, reach: 1.5, skip: V(0, -0.5, 0.9).normalize() });
  nextA.position.set(0, 3.1, -6.6); A.add(nextA);
  A.add(taper([V(0, 1.8, -5), V(0, 1.2, -3.8), V(0, 1.55, -2.5)], (u) => lerp(0.95, 0.5, u), soft(C.recv), 20, 20));
  const padA = H.mesh(new THREE.SphereGeometry(0.95, 36, 26), soft(C.recv), 0, 1.6, -2.7); padA.scale.set(1.15, 0.95, 0.6); A.add(padA);
  // The road sign (front: DEAD END, back: NO)
  const signFace = (l1, l2, bg, fg) => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 512, 512); x.strokeStyle = fg; x.lineWidth = 16; x.strokeRect(24, 24, 464, 464);
    x.translate(256, 256); x.rotate(Math.PI / 4); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (l2) { x.font = '900 150px Arial, "Liberation Sans", sans-serif'; x.fillText(l1, 0, -66); x.fillText(l2, 0, 82); }
    else { x.font = '900 270px Arial, "Liberation Sans", sans-serif'; x.fillText(l1, 0, 12); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.42 });
  };
  const signG = new THREE.Group(); signG.position.set(1.0, 2.1, 0.7); A.add(signG);
  signG.add(H.cyl(0.055, 0.055, 1.45, 0xdfe6ee, 0, 0.6, 0));
  const plate = new THREE.Group(); plate.position.set(0, 2.35, 0); signG.add(plate);
  const slab = H.mesh(new THREE.BoxGeometry(1.5, 1.5, 0.08), soft(C.ink)); slab.rotation.z = Math.PI / 4; plate.add(slab);
  const fA = H.mesh(new THREE.PlaneGeometry(1.44, 1.44), signFace('DEAD', 'END', '#ffc914', '#1c2340'), 0, 0, 0.05); fA.rotation.z = Math.PI / 4;
  const fB = H.mesh(new THREE.PlaneGeometry(1.44, 1.44), signFace('NO', '', '#e5344a', '#ffffff'), 0, 0, -0.05); fB.rotation.set(0, Math.PI, Math.PI / 4);
  plate.add(fA, fB);
  const sparkA = spark(0.36); sparkA.userData.f.rotation.y = Math.PI; A.add(sparkA);
  const trailA = inst(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe36b }), 26, false); A.add(trailA);
  const crumbs = inst(new THREE.IcosahedronGeometry(0.09, 0), soft(C.sender), 14); A.add(crumbs);

  const V0 = (2 * 6.05) / 1.5; // spark speed at t=0, so the loop has no velocity jump
  function chase(t) {
    const end = t >= T[12], tl = end ? t - T[12] : t;
    const tail = end && t > 34.35;
    let z;
    if (!end) z = lerp(6.5, 0.45, 1 - Math.pow(1 - clamp01(tl / 1.5), 2));
    else if (!tail) z = lerp(4.6, 0.45, 1 - Math.pow(1 - clamp01(tl / 0.7), 2));
    else z = 6.5 + V0 * (D - t);
    const stop = end ? 0.7 : 1.35, wob = tl > stop && !tail ? Math.exp(-(tl - stop) * 2.2) : 0;
    const bounce = Math.abs(Math.sin(z * 1.9)) * 0.22 * clamp01((z - 0.6) / 2);
    const gone = end && !tail ? 1 - ramp(tl, 1.65, 0.35, easeInOut) : 1;
    sparkA.position.set(-0.32, roadTop(z) + 0.42 + bounce, z);
    sparkA.userData.set(t - (tail ? D : 0), gone);
    sparkA.rotation.set(tl > stop && !tail ? -0.25 - 0.4 * wob * Math.cos((tl - stop) * 13) : -0.15, 0, wob * 0.25 * Math.sin((tl - stop) * 17));
    for (let i = 0; i < 26; i++) {
      const speed = tail || (!end && tl < 1.5) ? (tail ? 1 : 1 - tl / 1.5) : end ? clamp01(1 - tl / 0.7) : 0;
      const zz = z + 0.35 + i * 0.13 * (0.25 + speed);
      const j = Math.sin(i * 12.9) * 0.16;
      trailA.userData.put(i, -0.32 + j, roadTop(zz) + 0.38 + Math.cos(i * 7.3) * 0.16, zz, speed * (1 - i / 26));
    }
    trailA.userData.done();
    for (let i = 0; i < 14; i++) {
      const tt = tl - stop + 0.35 - i * 0.045, r1 = Math.sin(i * 5.7), r2 = Math.cos(i * 3.1);
      const on = tt > 0 && !tail ? 1 : 0;
      crumbs.userData.put(i, -0.32 + r1 * 0.6, 2.35 + tt * 0.9 - 6.5 * tt * tt, -0.35 - tt * (0.8 + 0.5 * r2), on * (0.7 + 0.5 * Math.abs(r2)));
    }
    crumbs.userData.done();
    // sign: spins to NO on the last line, back before the loop closes
    const spin = end ? ramp(tl, 1.05, 0.45, easeBack) * Math.PI + ramp(t, 34.45, 0.4, easeInOut) * Math.PI : 0;
    plate.rotation.y = spin; plate.rotation.z = 0.05 * wob * Math.sin((tl - stop) * 20);
    // the next cell watches, then refuses
    const refuse = end ? ramp(tl, 1.0, 0.3) * (1 - ramp(t, 34.4, 0.35)) : 0;
    nextA.rotation.y = refuse * 0.34 * Math.sin((tl - 1.0) * 9.5);
    nextA.userData.look(lerp(0.62, 0.36, refuse), 0, -0.22);
    // camera
    const base = [[-1.35, 5.0, 6.5 + 7.2], [0.15, 3.15, 0]];
    let p, l;
    if (!end) {
      const k = ramp(tl, 0, 1.75, easeInOut), k2 = ramp(tl, 1.35, 0.95, easeInOut);
      p = mix3(base[0], [-2.6, 5.4, 9.2], k); l = mix3(base[1], [0.25, 2.9, -1.2], k);
      p = mix3(p, [-10.8, 4.9, 6.4], k2); l = mix3(l, [0.1, 2.6, -0.95], k2);
    } else {
      p = mix3([-3.4, 4.3, 10.4], [-2.6, 4.5, 9.4], ramp(tl, 0, 2, easeInOut)); l = [0.3, 2.95, -2.0];
      const k = ramp(t, 34.3, 0.7, easeInOut); p = mix3(p, base[0], k); l = mix3(l, base[1], k);
    }
    return { p, l, fov: 42, fog: [22, 50] };
  }

  // ============================================================
  // SET B: the crowd. 86 billion cells, then dive into one gap.
  // ============================================================
  const B = mk('crowd'), G0 = V(0.25, 4.35, 0.5), links = [];
  const cellA = neuron({ r: 1.0, color: C.sender, seed: 2, dend: 8, reach: 1.5 }); cellA.position.set(-1.15, 8.1, 0); B.add(cellA);
  const cellB = neuron({ r: 1.05, color: C.recv, seed: 7, dend: 8, reach: 1.5, skip: V(-0.2, 1, 0.2).normalize() }); cellB.position.set(0.75, 1.35, 0.2); B.add(cellB);
  const axB = taper([V(-1.0, 7.4, 0.1), V(-0.6, 6.5, 0.4), V(0.3, 5.7, 0.5), V(0.25, 4.95, 0.5)], (u) => 0.13 + 0.2 * Math.pow(1 - u, 5), soft(C.sender), 36, 12); B.add(axB);
  const kn = H.mesh(new THREE.SphereGeometry(0.33, 28, 20), soft(C.sender), 0.25, 4.86, 0.5); kn.scale.set(1.15, 0.8, 1.15); B.add(kn);
  B.add(taper([V(0.7, 2.0, 0.3), V(0.55, 2.9, 0.45), V(0.25, 3.8, 0.5)], (u) => 0.16 + 0.24 * Math.pow(1 - u, 3), soft(C.recv), 24, 12));
  const kn2 = H.mesh(new THREE.SphereGeometry(0.33, 28, 20), soft(C.recv), 0.25, 3.84, 0.5); kn2.scale.set(1.15, 0.8, 1.15); B.add(kn2);
  links.push(axB.userData.curve);
  const crowdPos = [[-3.0, 4.6, -2.6], [3.0, 6.4, -2.2], [2.9, 10.2, -3.4], [-3.3, 11.2, -3.6], [-2.9, 0.3, -2.4], [3.4, -1.2, -3.2], [0.2, 11.6, -5.5], [-5.6, 7.6, -6.5], [5.6, 3.2, -6], [-0.8, -2.2, -3.4], [0.3, 5.6, -7], [-4.6, 1.8, -8.5], [5.2, 8.8, -9]];
  const crowdCol = [0xf4a63a, C.recv, C.sender, 0x3f8fd1, C.sender, 0xf4a63a, C.recv, 0xe9729b, C.sender, 0x3f8fd1, 0xe9729b, C.recv, 0xf4a63a];
  const crowd = crowdPos.map((p, i) => {
    const n = neuron({ r: 0.62 + 0.13 * ((i * 7) % 4) / 2, color: crowdCol[i], seed: 11 + i, dend: 7, reach: 1.9, twigs: i < 7 });
    n.position.set(...p); n.rotation.y = Math.sin(i * 4.1) * 0.35; B.add(n); return n;
  });
  crowdPos.forEach((p, i) => {
    const q = crowdPos[(i + 1) % crowdPos.length], a = V(...p), b = V(...q), d = b.clone().sub(a);
    const e = a.clone().addScaledVector(d, 1 - 1.5 / d.length()), side = V(-d.y, d.x, 0).normalize().multiplyScalar(i % 2 ? 0.9 : -0.9);
    const m = soft(crowdCol[i]);
    const tb = taper([a, a.clone().lerp(e, 0.35).add(side), a.clone().lerp(e, 0.7).addScaledVector(side, 0.6), e], () => 0.07, m, 40, 8);
    // nothing may cross the one gap we dive into
    for (let u = 0; u <= 20; u++) { const s = tb.userData.curve.getPointAt(u / 20); if (Math.abs(s.x - 0.25) < 1.5 && Math.abs(s.y - 4.35) < 1.6 && s.z > -7.5) return; }
    B.add(tb, H.mesh(new THREE.SphereGeometry(0.17, 16, 12), m, e.x, e.y, e.z)); links.push(tb.userData.curve);
  });
  // thousands of far cells dissolving into the sky
  const farN = 900, farBody = inst(new THREE.SphereGeometry(0.26, 10, 8), soft(0xffffff), farN, false);
  const farArm = inst(new THREE.CylinderGeometry(0.03, 0.05, 1.5, 5), soft(0xffffff), farN * 3, false);
  { const r = rng(42), pal = [C.sender, C.recv, 0xf4a63a, 0xe9729b, 0x3f8fd1];
    for (let i = 0; i < farN; i++) {
      const z = -9 - r() * 24, w = 6 + -z * 0.5, x = (r() - 0.5) * 2 * w, y = 4.5 + (r() - 0.5) * 2.6 * w;
      farBody.userData.put(i, x, y, z, 0.8 + r() * 0.7); col.set(pal[Math.floor(r() * 5)]); farBody.setColorAt(i, col);
      for (let k = 0; k < 3; k++) {
        dummy.position.set(x, y, z); dummy.rotation.set(r() * 3, r() * 3, r() * 3); dummy.scale.setScalar(1); dummy.updateMatrix();
        farArm.setMatrixAt(i * 3 + k, dummy.matrix); farArm.setColorAt(i * 3 + k, col);
      }
    } B.add(farBody, farArm); }
  const pulses = inst(new THREE.SphereGeometry(0.15, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffe14d }), links.length * 2, false); B.add(pulses);
  const ringB = H.mesh(new THREE.TorusGeometry(0.85, 0.05, 12, 60), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), G0.x, G0.y, G0.z + 0.2); ringB.castShadow = false; B.add(ringB);
  const lab86 = text('86 billion', 1.15, '#ffe14d'); lab86.position.set(0, 5.1, 3); B.add(lab86);
  const tmp = V(0, 0, 0);
  function crowdShot(t) {
    const tl = t - T[1];
    links.forEach((c, i) => { for (let k = 0; k < 2; k++) {
      const u = (tl * (0.55 + 0.1 * (i % 3)) + i * 0.37 + k * 0.5) % 1; c.getPointAt(u, tmp);
      pulses.userData.put(i * 2 + k, tmp.x, tmp.y, tmp.z, (i ? 1 : 1.15) * Math.min(1, (1 - u) * 8, u * 8)); } });
    pulses.userData.done();
    crowd.forEach((n, i) => { n.rotation.z = 0.05 * Math.sin(tl * 1.6 + i); n.userData.look(0.6, 0.3 * Math.sin(tl * 1.3 + i * 2), 0); });
    cellA.userData.look(0.6, 0.15, -0.5); cellB.userData.look(0.62, -0.1, 0.5);
    lab86.userData.pop(ramp(tl, 0.05, 0.3, easeBack) * (1 - ramp(tl, 1.65, 0.25)));
    const k = ramp(tl, 1.55, 1.25, easeInOut), rk = ramp(tl, 2.6, 0.35, easeBack);
    ringB.scale.setScalar(Math.max(0.001, rk * (1 + 0.05 * Math.sin(tl * 12)))); ringB.visible = rk > 0.01;
    const p = mix3([lerp(-1.6, -0.9, clamp01(tl / 1.6)), 5.0, 18.6 - tl * 0.8], [0.75, 4.75, 6.6 - tl * 0.12], k);
    return { p, l: mix3([0, 4.1, 0], [0.25, 4.0, 0.5], k), fov: 42, fog: [17, 38] };
  }

  // ============================================================
  // SET C: the gap, side-on. Twenty nanometers. The spark can't.
  // ============================================================
  const Cg = mk('gap');
  Cg.add(floor(-2.2));
  const termC = new THREE.Group(); Cg.add(termC);
  termC.add(taper([V(0.2, 14, -0.4), V(-0.25, 10.5, -0.1), V(0, 7.2, 0)], (u) => 0.55 + 0.35 * Math.pow(u, 6), soft(C.sender), 40, 28));
  const bC = H.mesh(new THREE.SphereGeometry(1.75, 56, 40), soft(C.sender), 0, 6.35, 0); bC.scale.set(1.08, 0.78, 1); termC.add(bC);
  const recvC = neuron({ r: 2.0, color: C.recv, seed: 5, dend: 8, reach: 1.1, skip: V(0, 1, 0) }); recvC.position.set(0, 1.35, 0); Cg.add(recvC);
  const bar = (y) => H.mesh(new THREE.BoxGeometry(1.2, 0.05, 0.05), H.flat(C.ink), 1.75, y, 1.2);
  const bTop = bar(5.0), bBot = bar(3.38), bV = H.mesh(new THREE.BoxGeometry(0.06, 1.62, 0.05), H.flat(C.ink), 1.95, 4.19, 1.2);
  const aUp = H.mesh(new THREE.ConeGeometry(0.13, 0.26, 16), H.flat(C.ink), 1.95, 4.84, 1.2), aDn = H.mesh(new THREE.ConeGeometry(0.13, 0.26, 16), H.flat(C.ink), 1.95, 3.54, 1.2); aDn.rotation.x = Math.PI;
  const rule = new THREE.Group(); rule.add(bTop, bBot, bV, aUp, aDn); rule.traverse((o) => { o.castShadow = false; }); Cg.add(rule);
  const lab20 = text('20 nm', 0.85, '#ffe14d'); lab20.position.set(0.95, 4.2, 2.2); Cg.add(lab20);
  const sparkC = spark(0.34); Cg.add(sparkC);
  const fizz = inst(new THREE.TetrahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0xffd21f }), 22, false); Cg.add(fizz);
  function gapShot(t) {
    const tl = t - T[2];
    // two attempts: run down, leap, die in the middle
    const tries = [[0, 0.65, 1.3], [1.55, 2.15, 2.75]], att = tl < 1.55 ? tries[0] : tries[1];
    const [a, b, c] = att, down = ramp(tl, a, b - a, easeInOut), leap = clamp01((tl - b) / (c - b));
    const y = tl < b ? lerp(10.5, 5.45, down) : 5.45 + 0.5 * Math.sin(leap * Math.PI) * 0.6 - 1.25 * leap;
    const live = tl < b ? 1 : 1 - Math.pow(leap, 5);
    sparkC.position.set(-0.62 - 0.1 * leap, y, 1.95 - 0.25 * leap + (tl < b ? (1 - down) * -0.6 : 0)); sparkC.userData.set(tl, live * 1.0);
    const s = c - 0.1;
    for (let i = 0; i < 22; i++) {
      const q = tl - s, an = i * 2.4, sp = 1.4 + (i % 5) * 0.35, k = q > 0 && q < 0.6 ? 1 - q / 0.6 : 0;
      fizz.userData.put(i, -0.72 + Math.cos(an) * sp * q, 4.2 + Math.sin(an) * sp * q - 2.2 * q * q, 1.7 + Math.sin(i * 1.7) * q, k * 1.2);
    }
    fizz.userData.done();
    termC.position.y = 0.05 * Math.sin(tl * 3);
    const rk = ramp(tl, 0.3, 0.35, easeBack); rule.scale.set(1, Math.max(rk, 0.001), 1); rule.position.y = 4.19 * (1 - Math.max(rk, 0.001));
    lab20.userData.pop(ramp(tl, 0.5, 0.3, easeBack));
    recvC.userData.look(tl > c && tl < c + 0.35 ? 0.35 : 0.64, -0.12, clamp01(0.55 - 0.25 * leap));
    const k = ramp(tl, 1.45, 0.5, easeInOut);
    return { p: mix3([-1.2 + tl * 0.12, 4.5, 14.8], [-0.7, 4.2, 12.9 - (tl - 1.5) * 0.25], k), l: mix3([0.15, 3.5, 0], [0.2, 2.95, 0], k), fov: 42, fog: [18, 40] };
  }

  // ============================================================
  // SET D: inside the axon. Sodium through gate after gate.
  // ============================================================
  const Dg = mk('gates'), LV = 8, gy = (i) => 11.5 - i * 1.9, doorsD = [], glows = [];
  const half = (r, color, len, y, side = THREE.DoubleSide) => { const m = H.mesh(new THREE.CylinderGeometry(r, r, len, 48, 1, true, Math.PI / 2, Math.PI), soft(color, { side }), 0, y, 0); m.castShadow = false; return m; };
  for (let i = -1; i <= LV; i++) {
    const y = gy(i) - 0.95, L = 1.3;           // myelin sleeve between two gates
    Dg.add(half(1.78, C.myelin, L, y), half(1.42, C.senderIn, 1.95, y));
    for (const s of [-1, 1]) {
      const c1 = H.mesh(new THREE.CapsuleGeometry(0.2, L - 0.35, 8, 20), soft(C.myelin), s * 1.62, y, 0); c1.scale.set(1, 1, 0.7); Dg.add(c1);
    }
    if (i >= 0 && i < LV) {
      for (const s of [-1, 1]) {
        const g = gate(0.34, 0.42, C.sender, 0xb93f24); g.rotation.z = -s * Math.PI / 2; g.position.set(s * 1.6, gy(i), 0.12); g.scale.setScalar(0.95); Dg.add(g); doorsD.push([g, i]);
      }
      const gl = halo(3.6); gl.position.set(0, gy(i), -0.4); Dg.add(gl); glows.push(gl);
    }
  }
  const NA = 9, naM = inst(new THREE.SphereGeometry(0.17, 18, 14), soft(C.sodium, { roughness: 0.35 }), LV * 2 * NA + 150); Dg.add(naM);
  const labNa = text('sodium', 0.8); Dg.add(labNa);
  const sparkD = spark(0.42); Dg.add(sparkD);
  const naRand = (() => { const r = rng(8); return Array.from({ length: LV * 2 * NA + 150 }, () => [r(), r(), r()]); })();
  function gatesShot(t) {
    const tl = t - T[3], front = -0.4 + tl * 1.85;      // gate index the wave has reached
    const fy = gy(front);
    doorsD.forEach(([g, i]) => g.userData.open(ramp(front, i - 0.25, 0.35, easeBack)));
    glows.forEach((g, i) => { const k = ramp(front, i, 0.4); g.userData.size(0.6 + 0.4 * k, k * (1 - 0.72 * ramp(front, i + 1.0, 1.8))); });
    let n = 0;
    for (let i = 0; i < LV; i++) for (const s of [-1, 1]) for (let k = 0; k < NA; k++, n++) {
      const [a, b, c] = naRand[n], go = clamp01((front - i - k * 0.075) / 0.75), e = easeInOut(go);
      const ox = s * (2.15 + a * 0.85), oy = gy(i) + (b - 0.5) * 1.5, oz = 0.1 + c * 0.7;
      const ix = s * (0.15 + a * 0.95), iy = gy(i) + (b - 0.5) * 1.35 - 0.1, iz = -0.75 + c * 1.1;
      const mx = s * 1.6, my = gy(i), mz = 0.12;
      const q = e < 0.5 ? mix3([ox, oy, oz], [mx, my, mz], e * 2) : mix3([mx, my, mz], [ix, iy, iz], e * 2 - 1);
      const w = 0.05 * Math.sin(tl * 6 + n);
      naM.userData.put(n, q[0] + w, q[1] + 0.05 * Math.cos(tl * 5 + n * 2), q[2], 1);
    }
    for (let i = 0; i < 150; i++, n++) {               // ambient sodium outside the cell
      const [a, b, c] = naRand[n], s = i % 2 ? 1 : -1;
      naM.userData.put(n, s * (2.5 + a * 3.2) + 0.08 * Math.sin(tl * 2 + i), 13.5 - b * 19, -3.4 + c * 3.4, 0.75 + 0.3 * c);
    }
    naM.userData.done();
    sparkD.position.set(0.08 * Math.sin(tl * 14), fy, 0.55); sparkD.userData.set(tl, 1.0);
    labNa.position.set(0, fy - 1.25, 2); labNa.userData.pop(ramp(tl, 0.45, 0.3, easeBack) * (1 - ramp(tl, 2.0, 0.3)));
    return { p: [lerp(1.5, -1.3, tl / 3.6), fy + 0.4, 11.6 - 0.35 * tl], l: [0, fy - 0.75, 0], fov: 42, fog: [12, 26] };
  }

  // ============================================================
  // SET E: the synapse, cut open. Bubbles burst, molecules cross, locks open.
  // ============================================================
  const E = mk('synapse'), HB = 5.0, HT = 3.15;
  // cutaway shell from a 2D wall profile: back half lathe + flat cut faces
  function cutShell(outer, inner, cOut, cIn, cCut) {
    const g = new THREE.Group(), v2 = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
    g.add(H.mesh(new THREE.LatheGeometry(v2(outer), 48, Math.PI / 2, Math.PI), soft(cOut, { side: THREE.DoubleSide })));
    g.add(H.mesh(new THREE.LatheGeometry(v2(inner), 48, Math.PI / 2, Math.PI), soft(cIn, { side: THREE.DoubleSide })));
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(); outer.forEach(([x, y], i) => (i ? sh.lineTo(s * x, y) : sh.moveTo(s * x, y)));
      [...inner].reverse().forEach(([x, y]) => sh.lineTo(s * x, y)); sh.closePath();
      const m = H.mesh(new THREE.ShapeGeometry(sh), soft(cCut, { side: THREE.DoubleSide }), 0, 0, 0.01); g.add(m);
    }
    g.traverse((o) => { o.castShadow = false; if (o.isMesh) { o.material.emissive.copy(o.material.color); o.material.emissiveIntensity = 0.16; } });
    return g;
  }
  const smooth = (pts, n = 40) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
  const oT = [...smooth([[0.72, 14], [0.72, 10.6], [0.95, 9.4], [1.9, 8.3], [2.45, 6.9], [2.3, 5.7], [1.75, 5.08], [1.3, HB]]), [0, HB]];
  const iT = [...smooth([[0.52, 14], [0.52, 10.6], [0.75, 9.3], [1.7, 8.15], [2.22, 6.9], [2.08, 5.8], [1.65, 5.3], [1.25, HB + 0.2]]), [0, HB + 0.2]];
  E.add(cutShell(oT, iT, C.sender, C.senderIn, C.senderCut));
  const oR = [[0, HT], ...smooth([[1.9, HT], [2.5, HT - 0.12], [2.85, HT - 0.7], [2.9, 1.2], [3.1, -9]])];
  const iR = [[0, HT - 0.22], ...smooth([[1.85, HT - 0.22], [2.32, HT - 0.35], [2.62, HT - 0.85], [2.68, 1.2], [2.88, -9]])];
  E.add(cutShell(oR, iR, C.recv, C.recvIn, C.recvCut));
  const recX = [-1.75, -0.875, 0, 0.875, 1.75], recT = [17.25, 17.0, 17.45, 17.15, 17.6];
  const recs = recX.map((x) => { const g = gate(0.36, 0.52, 0xf28ab2, 0xb83c74); g.position.set(x, HT - 0.02, 0.18); E.add(g); return g; });
  const recGlow = recX.map((x) => { const h = halo(1.9); h.position.set(x, HT - 0.95, 0.1); E.add(h); return h; });
  const VES = 13, MOL = 20;
  const ves = Array.from({ length: VES }, (_, i) => {
    const r = rng(300 + i), x = -1.5 + (i % 5) * 0.75 + (r() - 0.5) * 0.12, row = Math.floor(i / 5);
    return { x0: (i % 5 - 2) * 0.62 * (row === 2 ? 0.8 : 1) + (row % 2 ? 0.25 : 0), y0: 6.1 + row * 0.95, x: Math.max(-1.5, Math.min(1.5, x)), tb: 14.35 + i * 0.235, r: 0.4 };
  });
  const shellM = () => new THREE.MeshStandardMaterial({ color: 0xd6fff5, transparent: true, opacity: 0.42, roughness: 0.15, depthWrite: false });
  ves.forEach((v) => { v.m = H.mesh(new THREE.SphereGeometry(v.r, 28, 20), shellM()); v.m.castShadow = false; v.m.renderOrder = 3; E.add(v.m); });
  const molM = inst(new THREE.SphereGeometry(0.082, 12, 9), soft(C.mint, { emissive: C.mint, emissiveIntensity: 0.25 }), VES * MOL); E.add(molM);
  const molR = (() => { const r = rng(77); return Array.from({ length: VES * MOL }, () => { const y = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - y * y), d = 0.28 * Math.cbrt(r()); return { o: [Math.cos(a) * q * d, y * d, Math.sin(a) * q * d], rec: Math.floor(r() * 5), a: r(), b: r(), c: r() }; }); })();
  const inNa = inst(new THREE.SphereGeometry(0.1, 14, 10), soft(0xffffff), 50); E.add(inNa);
  const sparkE = spark(0.36); E.add(sparkE);
  const flashE = halo(5); flashE.position.set(0, 7, -0.6); E.add(flashE);
  function synapseShot(t) {
    const tl = t - T[4];
    sparkE.position.set(0.05 * Math.sin(t * 30), lerp(11.8, 8.7, ramp(tl, 0, 0.75, easeInOut)), 0.45); sparkE.userData.set(t, 1 - ramp(tl, 0.75, 0.3, easeInOut));
    flashE.userData.size(0.6 + ramp(tl, 0.7, 0.4), bump(tl, 0.65, 1.0) * 0.9);
    ves.forEach((v, i) => {
      const go = ramp(t, v.tb - 0.55, 0.5, easeInOut), wob = 0.04 * Math.sin(t * 4 + i * 2) * (1 - go);
      const x = lerp(v.x0, v.x, go) + wob, y = lerp(v.y0, HB + 0.3, go) + wob, burst = clamp01((t - v.tb) / 0.22);
      v.m.position.set(x, y, 0.42); v.m.scale.setScalar(1 + burst * 0.5); v.m.material.opacity = 0.42 * (1 - burst); v.m.visible = burst < 1;
      for (let k = 0; k < MOL; k++) {
        const m = molR[i * MOL + k], f = clamp01((t - v.tb - m.a * 0.18) / (0.95 + m.b * 0.75)), e = f * (2 - f);
        const tx = lerp(recX[m.rec], v.x + (m.b - 0.5) * 2.2, m.c > 0.7 ? 0.7 : 0) + (m.a - 0.5) * 0.3, ty = HT + 0.22 + m.c * m.c * 0.6;
        const wa = Math.sin(f * Math.PI) * 0.28;
        molM.userData.put(i * MOL + k, lerp(x + m.o[0], tx, e) + wa * Math.sin(m.b * 40 + t * 5), lerp(y + m.o[1], ty, e) + wa * 0.4 * Math.cos(m.a * 30 + t * 6), lerp(0.42 + m.o[2], 0.25 + m.b * 0.35, e), 1);
      }
    });
    molM.userData.done();
    recs.forEach((g, i) => { const k = ramp(t, recT[i], 0.3, easeBack); g.userData.open(k); recGlow[i].userData.size(0.5 + 0.5 * k, clamp01(k) * 0.85); });
    for (let i = 0; i < 50; i++) {
      const j = i % 5, u = (t - recT[j]) * 1.15 - Math.floor(i / 5) * 0.16, r = molR[i];
      inNa.userData.put(i, recX[j] + (r.a - 0.5) * 0.2 * (1 + 3 * clamp01(u)), HT + 0.5 - u * 1.9, 0.22 + r.b * 0.25, u > 0 && u < 1.6 ? Math.min(1, u * 6) : 0);
    }
    inNa.userData.done();
    if (t < T[5]) return { p: mix3([0.9, 8.0, 12.6], [-0.6, 6.6, 11.6], ramp(tl, 0, 3.5, easeInOut)), l: mix3([0, 7.0, 0], [0, 5.1, 0], ramp(tl, 0.2, 2.4, easeInOut)), fov: 42, fog: [16, 36] };
    const k = ramp(t, T[5], 2.4, easeInOut);
    return { p: mix3([2.2, 5.6, 9.4], [0.7, 4.5, 9.0], k), l: [0, lerp(2.95, 2.6, k), 0], fov: 42, fog: [16, 36] };
  }

  // ============================================================
  // SET F: one push = one millivolt. The bar is at fifteen.
  // ============================================================
  const F = mk('push'); F.add(floor(0));
  const cellF = neuron({ r: 1.45, color: C.recv, seed: 9, dend: 8, reach: 0.95, skip: V(-0.35, 1, 0).normalize() }); cellF.position.set(-1.15, 2.6, 0); F.add(cellF);
  const gF = gauge(); gF.position.set(1.45, 0.25, 0.6); F.add(gF);
  const pokeF = new THREE.Group(); F.add(pokeF);
  pokeF.add(taper([V(-3.2, 11, -1.5), V(-2.4, 8, -0.8), V(-1.65, 5.2, 0)], (u) => 0.2 + 0.16 * Math.pow(u, 5), soft(C.sender), 36, 16));
  const pb = H.mesh(new THREE.SphereGeometry(0.62, 36, 26), soft(C.sender), -1.6, 4.95, 0); pb.scale.set(1.1, 0.75, 1.1); pokeF.add(pb);
  const lab1 = text('+1 mV', 0.78, '#8dffb0'); F.add(lab1);
  const lab55 = text('fires: \u221255', 0.46, '#ffffff', '#a81c30'), lab70 = text('rest: \u221270', 0.46); F.add(lab55, lab70);
  const stack = Array.from({ length: 15 }, (_, i) => { const m = H.mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.23, 32), soft(C.yes, { emissive: C.yes, emissiveIntensity: 0.25 }), 0, gF.userData.Y(-70 + i) + 0.145, 0); gF.add(m); return m; });
  const counts = Array.from({ length: 15 }, (_, i) => { const s = text(String(i + 1), 0.8, '#8dffb0'); F.add(s); return s; });
  function pushShot(t) {
    const tl = t - T[6], close = t >= T[7], tc = t - T[7], yy = (mv) => gF.position.y + gF.userData.Y(mv);
    const hit = clamp01((tl - 0.75) / 0.12) * Math.exp(-Math.max(0, tl - 0.87) * 1.1);
    const wind = bump(tl, 0.15, 0.6), press = bump(tl, 0.7, 0.45);
    pokeF.position.y = 0.55 + wind * 0.55 - press * 0.72;
    const sq = press * 0.09; cellF.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
    gF.userData.level(-70 + (close ? 0 : hit));
    cellF.userData.look(close ? 0.62 : tl < 0.7 ? 0.66 : tl < 1.2 ? 0.85 : 0.52, tl > 1.2 ? 0.55 : -0.05, tl < 1.1 ? 0.6 : 0);
    lab1.position.set(0.62, yy(-69) + 0.55, 2.0); lab1.userData.pop(close ? 0 : ramp(tl, 0.85, 0.25, easeBack));
    lab55.position.set(1.35, yy(-55) + 1.2, 1.4); lab70.position.set(1.35, yy(-70) - 0.35, 1.8);
    lab55.userData.pop(1); lab70.userData.pop(1);
    const nUp = close ? Math.min(15, Math.floor(clamp01((tc - 0.1) / 1.15) * 15 + 0.001)) : 0;
    stack.forEach((m, i) => { const k = close ? ramp(tc, 0.1 + (i + 1) * (1.15 / 15), 0.12) : 0; m.visible = k > 0.01; m.scale.set(k, k, k); });
    counts.forEach((s, i) => { s.position.set(0.35, yy(-70 + i) + 0.2, 2.0); s.userData.pop(close && nUp === i + 1 ? 1 : 0); });
    const full = close ? ramp(tc, 1.3, 0.2) : 0;
    gF.userData.lineM.emissiveIntensity = 0.3 + full * 0.9; gF.userData.line.scale.setScalar(1 + 0.16 * full * Math.abs(Math.cos((tc - 1.3) * 10)));
    if (!close) return { p: [lerp(-1.6, -0.9, tl / 2.4), 4.2, 14.2 - tl * 0.35], l: [0.1, 2.7, 0], fov: 42, fog: [18, 40] };
    const k = ramp(tc, 0.1, 1.2, easeInOut);
    return { p: mix3([-0.2, 2.0, 8.0], [0.2, 4.9, 10.2], k), l: mix3([0.75, 1.5, 0.6], [0.8, 3.75, 0.6], k), fov: 42, fog: [18, 40] };
  }

  // ============================================================
  // SET G: the vote. Thousands of contacts, green pushes, red pulls back.
  // ============================================================
  const Gg = mk('vote'), gc = V(0, 4.3, 0), GR = 1.75; Gg.add(floor(-3.2));
  const cellG = neuron({ r: GR, color: C.recv, seed: 13, dend: 7, reach: 1.2, skip: V(0, -1, 0.3).normalize() }); cellG.position.copy(gc); Gg.add(cellG);
  const axG = taper([V(0, 3.1, 0.2), V(-0.1, 1.9, 0.8), V(-0.55, 0.2, 2.2), V(-1.2, -2.6, 5.4)], (u) => 0.2 + 0.42 * Math.pow(1 - u, 4), soft(C.recv), 40, 20); Gg.add(axG);
  const isNo = (i) => (i * 7 + 3) % 10 < 3;
  const BN = 1500, bout = inst(new THREE.SphereGeometry(0.068, 10, 8), soft(0xffffff), BN);
  const boutP = []; for (let i = 0; i < BN; i++) { const y = 1 - (2 * (i + 0.5)) / BN, a = i * 2.39996, q = Math.sqrt(1 - y * y); boutP.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
  for (let i = 0; i < BN; i++) bout.setColorAt(i, col.set(0xffffff));
  Gg.add(bout);
  const lines = [];
  { const r = rng(55); for (let i = 0, n = 0; n < 44 && i < 120; i++) {
      const y = 1 - (2 * (i + 0.5)) / 66, a = i * 2.39996; if (y < -0.75) break;
      const q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q);
      if (d.z > 0.5 && Math.abs(d.y - 0.05) < 0.62) continue;            // keep the face clear
      const no = isNo(n), c = no ? C.no : C.yes, m = soft(c, { emissive: c, emissiveIntensity: 0.1 }), g = new THREE.Group();
      const s0 = d.clone().multiplyScalar(GR + 0.3), far = d.clone().multiplyScalar(6 + r() * 2).add(V((r() - 0.5) * 3, (r() - 0.3) * 3, -1.5 * r()));
      const mid = s0.clone().lerp(far, 0.45).add(V((r() - 0.5) * 1.3, (r() - 0.5) * 1.3, 0));
      const tb = taper([s0, mid, far], (u) => 0.075, m, 26, 8), bb = H.mesh(new THREE.SphereGeometry(0.27, 24, 18), m, s0.x, s0.y, s0.z);
      bb.scale.setScalar(1); g.add(tb, bb);
      const ic = text(no ? '\u2212' : '+', 0.42, '#ffffff', no ? '#a81c30' : '#15773a'); ic.material.depthTest = true; ic.position.copy(d).multiplyScalar(GR + 0.72); if (d.z > -0.25) g.add(ic);
      g.position.copy(gc); Gg.add(g); lines.push({ g, d, no, m, curve: tb.userData.curve, ph: r() }); n++;
    } }
  const votes = inst(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe14d }), lines.length, false); Gg.add(votes);
  const gG = gauge(); gG.scale.setScalar(0.78); gG.position.set(2.45, 1.5, 1.2); Gg.add(gG);
  const sparkG = spark(0.4); Gg.add(sparkG);
  const haloG = halo(8.5); haloG.position.set(0, 4.3, -1.2); Gg.add(haloG);
  const cY = new THREE.Color(C.yes), cN = new THREE.Color(C.no), cDim = new THREE.Color(0x8a78b8);
  function voteShot(t) {
    const mode = t < T[9] ? 0 : t < T[10] ? 1 : 2, tl = t - T[8 + mode];
    // how loud each camp is
    const loudY = mode === 0 ? 1 : mode === 1 ? 1 : 1 - ramp(tl, 0.0, 0.6) * 0.85;
    const loudN = mode === 0 ? ramp(tl, 1.7, 0.4) : mode === 1 ? 0.1 : 1;
    for (let i = 0; i < BN; i++) {
      const p = boutP[i], no = isNo(i), face = p[2] > 0.62 && Math.abs(p[1] - 0.12) < 0.42 && Math.abs(p[0]) < 0.66, L = no ? loudN : loudY;
      const pl = Math.max(0, Math.sin(t * 9 + i * 1.7)) * L, rr = GR * 1.02 + 0.03;
      bout.userData.put(i, gc.x + p[0] * rr, gc.y + p[1] * rr, gc.z + p[2] * rr, face ? 0 : 0.75 + 0.5 * pl);
      col.copy(cDim).lerp(no ? cN : cY, 0.25 + 0.75 * L); bout.setColorAt(i, col);
    }
    bout.userData.done(); bout.instanceColor.needsUpdate = true;
    lines.forEach((l, i) => {
      const L = l.no ? loudN : loudY, u = (t * 1.5 + l.ph) % 1, hit = Math.exp(-u * 5) * L;
      l.g.position.copy(gc).addScaledVector(l.d, 0.16 - 0.2 * hit); l.m.emissiveIntensity = 0.05 + 0.55 * hit;
      l.curve.getPointAt(1 - u, tmp).add(l.g.position); votes.userData.put(i, tmp.x, tmp.y, tmp.z, (l.off ? 0 : 1) * L * Math.min(1, u * 5));
    });
    votes.userData.done();
    gG.visible = mode > 0; lines.forEach((l) => { l.off = mode > 0 && (l.d.x > 0.72 || (l.d.x > 0.4 && l.d.z > -0.2 && l.d.y < 0.3)); l.g.visible = !l.off; });
    const fire = mode === 1 ? ramp(tl, 0.78, 0.12) : 0;
    const mv = mode === 1 ? lerp(-66, -54.6, ramp(tl, 0, 0.8, easeInOut)) : lerp(-58.5, -69.5, ramp(tl, 0.1, 0.9, easeInOut));
    gG.userData.level(mv); gG.userData.lineM.emissiveIntensity = 0.3 + fire;
    haloG.userData.size(0.7 + 0.35 * fire, fire * 0.95 * (1 - 0.4 * ramp(tl, 1.1, 0.6)));
    cellG.userData.mat.emissive.set(0xffb020); cellG.userData.mat.emissiveIntensity = fire * 0.45 * (1 - 0.5 * ramp(tl, 1.1, 0.6));
    const jolt = mode === 1 ? bump(tl, 0.76, 0.35) : 0; cellG.scale.setScalar(1 + 0.05 * jolt);
    const su = mode === 1 ? clamp01((tl - 0.85) / 0.8) : 0; axG.userData.curve.getPointAt(Math.min(0.999, su), tmp);
    sparkG.position.set(tmp.x, tmp.y + 0.2, tmp.z + 0.4); sparkG.userData.set(t, su > 0 ? 1 : 0);
    if (mode === 0) { cellG.userData.look(0.7, 0.5 * Math.sin(tl * 5), 0.25 * Math.cos(tl * 3.7)); return { p: [lerp(-3.6, 3.0, tl / 3.2), 5.6 - 0.2 * tl, 12.6 - 0.75 * tl], l: [0, 3.95, 0], fov: 42, fog: [18, 40] }; }
    if (mode === 1) { cellG.userData.look(0.75 + 0.25 * fire, 0, 0); return { p: [-1.2 + 0.03 * Math.sin(tl * 60) * jolt, 3.4, 14.6 - tl * 0.5], l: [0.6, 3.3, 0], fov: 42, fog: [18, 40] }; }
    cellG.userData.look(lerp(0.7, 0.04, ramp(tl, 0.25, 0.8, easeInOut)), 0, 0);
    return { p: [1.4 - 0.15 * tl, 5.0, 13.4 + tl * 0.35], l: [0.75, 3.5, 0], fov: 42, fog: [18, 40] };
  }

  // ============================================================
  // SET W: the alternative. Cells soldered together: everyone fires.
  // ============================================================
  const W = mk('wire'); W.add(floor(-3.4));
  const wp = [[-1.15, 8.1, -1.6], [1.2, 6.6, -0.8], [-1.15, 5.05, 0], [1.2, 3.5, 0.6], [-1.0, 2.1, 1.0]].map((a) => V(...a));
  const cells = wp.map((p, i) => { const n = neuron({ r: 0.82, color: i % 2 ? C.recv : C.sender, seed: 21 + i, dend: 7, reach: 0.8, twigs: false }); n.position.copy(p); W.add(n); return n; });
  const wires = [], wm = H.mat(C.copper, { metalness: 0.55, roughness: 0.32 });
  const nodes = [V(-3.6, 10.6, -1.8), ...wp, V(3.8, 0.7, 1.6)];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1], m = a.clone().lerp(b, 0.5).add(V(0, 0.32, 0.2));
    const w = taper([a, m, b], () => 0.13, wm, 24, 12); W.add(w); wires.push(w.userData.curve);
    for (const [p, q] of [[a, b], [b, a]]) { const d = q.clone().sub(p).normalize(), k = H.mesh(new THREE.TorusGeometry(0.2, 0.08, 10, 24), wm); k.position.copy(p).addScaledVector(d, 0.86); k.lookAt(q); if (i > 0 && i < nodes.length - 2) W.add(k); }
  }
  const sparkW = spark(0.33); W.add(sparkW);
  const wHalo = wp.map((p) => { const h = halo(4.2); h.position.set(p.x, p.y, p.z - 0.9); W.add(h); return h; });
  function wireShot(t) {
    const tl = t - T[11], u = Math.min(5.999, 0.25 + tl * 3.3), i = Math.floor(u);
    wires[i].getPointAt(u - i, tmp); sparkW.position.set(tmp.x, tmp.y + 0.1, tmp.z + 0.85); sparkW.userData.set(t, 1);
    cells.forEach((n, k) => {
      const f = ramp(u, k + 0.85, 0.25), j = bump(u, k + 0.85, 0.9);
      n.userData.look(lerp(0.5, 1, f), 0, k > u ? 0.4 : 0); n.position.y = wp[k].y + 0.12 * j; n.scale.setScalar(1 + 0.12 * j);
      n.userData.mat.emissive.set(0xffb020); n.userData.mat.emissiveIntensity = 0.5 * f;
      wHalo[k].userData.size(0.7 + 0.3 * f, f * 0.85);
    });
    const k = ramp(tl, 0, 2, easeInOut);
    return { p: mix3([-1.4, 6.4, 13.6], [0.8, 5.2, 13.2], k), l: mix3([0, 4.4, 0], [0, 4.0, 0], k), fov: 42, fog: [18, 40] };
  }

  const shots = [['chase', chase], ['crowd', crowdShot], ['gap', gapShot], ['gates', gatesShot], ['synapse', synapseShot], ['synapse', synapseShot],
    ['push', pushShot], ['push', pushShot], ['vote', voteShot], ['vote', voteShot], ['vote', voteShot], ['wire', wireShot], ['chase', chase]];

  function update(t) {
    t = Math.min(D, Math.max(0, t));
    let i = 0; while (i < shots.length - 1 && t >= T[i + 1] - 1e-6) i++;
    const [name, fn] = shots[i];
    for (const k in sets) sets[k].visible = k === name;
    const c = fn(t);
    scene.fog.near = c.fog[0]; scene.fog.far = c.fog[1];
    camera.fov = c.fov; camera.updateProjectionMatrix();
    camera.position.set(...c.p); camera.up.set(0, 1, 0); camera.lookAt(...c.l);
  }
  update(0);
  return { group, duration: D, update };
}
