// Helpers primitif kartun bersama. Semua deterministik.
export function makeHelpers(THREE) {
  const mat = (color, opts = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });
  const flat = (color) => new THREE.MeshBasicMaterial({ color });

  function mesh(geo, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  const box = (w, h, d, color, x, y, z) =>
    mesh(new THREE.BoxGeometry(w, h, d), mat(color), x, y, z);
  const sphere = (r, color, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(new THREE.SphereGeometry(r, 28, 20), mat(color), x, y, z);
    m.scale.set(sx, sy, sz); return m;
  };
  const cyl = (rt, rb, h, color, x, y, z, seg = 24) =>
    mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color), x, y, z);
  const cone = (r, h, color, x, y, z, seg = 24) =>
    mesh(new THREE.ConeGeometry(r, h, seg), mat(color), x, y, z);
  const capsule = (r, len, color, x, y, z) =>
    mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat(color), x, y, z);

  // Orang kartun prosedural sederhana. group.userData: head, armL, armR, legL, legR, body
  function person({ skin = 0xf2c49b, shirt = 0x3a7bd5, pants = 0x2b2f36, hair = 0x2a211c, scale = 1 } = {}) {
    const g = new THREE.Group();
    const body = capsule(0.34, 0.55, shirt, 0, 1.25, 0); g.add(body);
    const head = sphere(0.34, skin, 0, 2.05, 0); g.add(head);
    const hairM = sphere(0.355, hair, 0, 2.14, -0.03, 1, 0.82, 1); g.add(hairM);
    const eyeL = sphere(0.045, 0x141414, -0.12, 2.08, 0.31);
    const eyeR = sphere(0.045, 0x141414, 0.12, 2.08, 0.31);
    g.add(eyeL, eyeR);
    const mkLimb = (x, y, color, r = 0.11, len = 0.5) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
      const limb = capsule(r, len, color, 0, -(len / 2 + r), 0);
      pivot.add(limb); g.add(pivot); return pivot;
    };
    const armL = mkLimb(-0.45, 1.55, shirt), armR = mkLimb(0.45, 1.55, shirt);
    const legL = mkLimb(-0.18, 0.85, pants, 0.13, 0.55), legR = mkLimb(0.18, 0.85, pants, 0.13, 0.55);
    g.scale.setScalar(scale);
    g.userData = { head, body, armL, armR, legL, legR };
    return g;
  }

  // Label teks sprite (canvas), selalu menghadap kamera.
  function label(text, { size = 64, color = '#ffffff', bg = 'rgba(0,0,0,0.55)', pad = 18, scale = 1 } = {}) {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    ctx.font = `800 ${size}px Arial, sans-serif`;
    c.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
    c.height = size + pad * 2;
    const x = c.getContext('2d');
    x.fillStyle = bg;
    x.beginPath(); x.roundRect(0, 0, c.width, c.height, 22); x.fill();
    x.font = `800 ${size}px Arial, sans-serif`;
    x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, c.width / 2, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    const h = 0.55 * scale;
    sp.scale.set(h * c.width / c.height, h, 1);
    return sp;
  }

  // Easing + interpolasi deterministik
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);
  const easeInOut = (k) => { k = clamp01(k); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
  const easeBack = (k) => { k = clamp01(k); const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  // 0 sebelum t0, naik ke 1 selama dur, easing opsional
  const ramp = (t, t0, dur = 0.5, ease = easeOut) => ease(clamp01((t - t0) / dur));
  // segmen aktif: indeks beat dari daftar batas waktu
  const beatAt = (t, bounds) => { let i = 0; while (i < bounds.length && t >= bounds[i]) i++; return i; };

  return { mat, flat, mesh, box, sphere, cyl, cone, capsule, person, label,
           clamp01, lerp, easeOut, easeInOut, easeBack, ramp, beatAt };
}
