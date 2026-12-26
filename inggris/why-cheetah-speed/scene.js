// "The fastest animal on land barely touches land."
// Mekanik visual: savana di atas treadmill raksasa. Cheetah tanah liat polos dirakit
// bagian demi bagian sambil berlari; tutul baru muncul saat hewannya selesai.
// Semua gerak adalah fungsi murni dari t (tidak ada state antar frame).

export const DURATION = 37;

export function build(THREE, H, { scene, camera }) {
  const { clamp01, lerp, easeOut, easeInOut, easeBack, ramp } = H;
  const group = new THREE.Group();
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const TAU = Math.PI * 2;
  const fract = (v) => v - Math.floor(v);
  const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const css = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };

  // ---------------------------------------------------------------- palet
  const CLAY = [250, 240, 222], GOLD = [232, 163, 66], CREAM = [252, 236, 204], INK = [38, 27, 22];
  const C = { grass: 0xe3b654, dirt: 0xa9653a, clay: 0xfaf0de, ink: 0x261b16, teal: 0x12806f, orange: 0xff6a1f };

  // ---------------------------------------------------------------- loft: tabung halus dengan radius berubah
  function loft(rings, segs, material, ref) {
    const geo = new THREE.BufferGeometry();
    const n = (rings + 1) * (segs + 1);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
      const a = i * (segs + 1) + j;
      uv[a * 2] = i / rings; uv[a * 2 + 1] = j / segs;
      if (i < rings && j < segs) { const b = a + segs + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    m.userData = { rings, segs, ref };
    return m;
  }
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  // pts: [x,y,z,rUp,rSide]; cap = porsi ujung yang dibulatkan
  function setLoft(m, pts, cap = 0.05) {
    const { rings, segs, ref } = m.userData, last = pts.length - 1;
    const P = m.geometry.attributes.position, N = m.geometry.attributes.normal;
    const at = (u) => {
      const f = Math.min(u * last, last - 1e-6), i = Math.floor(f), t = f - i;
      const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(last, i + 2)]];
      return [0, 1, 2, 3, 4].map((k) => cr(p[0][k], p[1][k], p[2][k], p[3][k], t));
    };
    const T = V(), B = V(), U = V(), v = V();
    for (let i = 0; i <= rings; i++) {
      const w = i / rings, u = w - Math.sin(TAU * w) / TAU * 0.55; // cincin lebih rapat di ujung
      const q = at(u), a = at(Math.max(0, u - 0.012)), b = at(Math.min(1, u + 0.012));
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (ref === 'z') { B.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); U.crossVectors(B, T); }
      else if (ref === 'x') { B.set(1, 0, 0).addScaledVector(T, -T.x).normalize(); U.crossVectors(B, T); }
      else { U.set(0, 1, 0).addScaledVector(T, -T.y).normalize(); B.crossVectors(T, U); }
      const e = Math.min(u, 1 - u), k = e < cap ? Math.sqrt(Math.max(0, 1 - (1 - e / cap) ** 2)) : 1;
      const slope = e < cap ? (1 - e / cap) * (u < 0.5 ? -1 : 1) * 1.6 : 0;
      for (let j = 0; j <= segs; j++) {
        const th = (j / segs) * TAU + Math.PI, c = Math.cos(th), s = Math.sin(th); // sambungan UV di perut
        const o = i * (segs + 1) + j;
        v.set(q[0], q[1], q[2]).addScaledVector(U, c * q[3] * k).addScaledVector(B, s * q[4] * k);
        P.setXYZ(o, v.x, v.y, v.z);
        v.set(0, 0, 0).addScaledVector(U, c * q[4]).addScaledVector(B, s * q[3]).normalize().addScaledVector(T, slope).normalize();
        N.setXYZ(o, v.x, v.y, v.z);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }

  // ---------------------------------------------------------------- tekstur bulu (progres 0 = tanah liat, 1 = cheetah)
  function canvasTex(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return { c, x: c.getContext('2d'), tex, key: -1 };
  }
  function scatter(seed, n, w, h, minD) {
    const r = rng(seed), out = [];
    for (let i = 0; i < n * 30 && out.length < n; i++) {
      const p = [r() * w, r() * h, 0.75 + r() * 0.5, r() * 3];
      if (out.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > minD)) out.push(p);
    }
    return out;
  }
  // kind: body | leg | tail | skull. order(u) = kapan titik itu terlewati sapuan bulu.
  function coat(kind, w, h, spots, rx, ry, order) {
    const o = canvasTex(w, h);
    o.draw = (p) => {
      const key = Math.round(p * 400); if (key === o.key) return; o.key = key;
      const x = o.x, soft = 0.12;
      const on = (u) => clamp01((p * (1 + soft) - order(u)) / soft);
      for (let i = 0; i < w; i += 4) {
        const k = on(i / w), g = x.createLinearGradient(0, 0, 0, h);
        const side = css(mix3(CLAY, GOLD, k)), belly = css(mix3(CLAY, CREAM, k)), back = css(mix3(CLAY, [214, 139, 48], k));
        if (kind === 'body') { [[0, belly], [0.17, belly], [0.27, side], [0.5, back], [0.73, side], [0.83, belly], [1, belly]].forEach((s) => g.addColorStop(...s)); }
        else if (kind === 'tail') { [[0, belly], [0.2, side], [0.5, back], [0.8, side], [1, belly]].forEach((s) => g.addColorStop(...s)); }
        else if (kind === 'skull') { [[0, back], [0.35, side], [0.58, side], [0.7, belly], [1, belly]].forEach((s) => g.addColorStop(...s)); }
        else { g.addColorStop(0, side); g.addColorStop(1, side); }
        x.fillStyle = g; x.fillRect(i, 0, 5, h);
      }
      x.fillStyle = css(INK);
      for (const s of spots) {
        const u = s[0] / w, k = easeBack(clamp01(on(u) * 1.6 - 0.6));
        if (k <= 0) continue;
        x.beginPath(); x.ellipse(s[0], s[1], rx * s[2] * k, ry * s[2] * k, s[3], 0, TAU); x.fill();
      }
      if (kind === 'tail') {
        [[0.62, 0.05], [0.73, 0.055], [0.84, 0.06]].forEach(([u, d]) => { x.globalAlpha = on(u); x.fillRect(u * w, 0, d * w, h); });
        x.globalAlpha = on(0.93); x.fillStyle = css([255, 250, 240]); x.fillRect(0.925 * w, 0, w, h); x.globalAlpha = 1;
      }
      o.tex.needsUpdate = true;
    };
    return o;
  }
  const bodySpots = scatter(7, 330, 1024, 768, 33).filter((s) => s[1] > 120 && s[1] < 648);
  const coats = {
    body: coat('body', 1024, 768, bodySpots, 11, 12, (u) => (1 - u) * 0.6 + 0.12),
    leg: coat('leg', 512, 256, scatter(21, 120, 400, 256, 21), 7.5, 9, (u) => 0.35 + u * 0.5),
    tail: coat('tail', 512, 128, scatter(33, 60, 300, 128, 17), 7, 9, (u) => 0.62 + u * 0.38),
    skull: coat('skull', 512, 256, scatter(44, 130, 512, 118, 17).filter((s) => Math.abs(s[0] - 256) > 74), 4.4, 4.4, () => 0.02),
  };
  // Gazelle: punggung cokelat, garis gelap, perut putih.
  const gz = canvasTex(64, 256);
  [[0, 256, '#fff8ea'], [88, 80, '#5b3420'], [102, 52, '#c98548']].forEach(([y, h, c]) => { gz.x.fillStyle = c; gz.x.fillRect(0, y, 64, h); });

  // ---------------------------------------------------------------- hewan berkaki empat
  const HIND = [0.10, 0.17], FORE = [0.55, 0.62], DUTY = 0.15; // fase tapak rotary gallop
  const LEGS = [
    { hind: true, z: 1, c: HIND[1] }, { hind: true, z: -1, c: HIND[0] },
    { hind: false, z: 1, c: FORE[0] }, { hind: false, z: -1, c: FORE[1] },
  ];
  const grounded = (p, L) => fract(p - L.c) < DUTY;

  function quad({ gazelle = false } = {}) {
    const g = new THREE.Group(), rig = new THREE.Group(); g.add(rig);
    const tm = (tex, o = {}) => H.mat(0xffffff, { map: tex, roughness: 0.78, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, ...o });
    const bodyM = gazelle ? tm(gz.tex) : tm(coats.body.tex, { transparent: true });
    const legM = gazelle ? H.mat(0xc98548) : tm(coats.leg.tex);
    const tailM = gazelle ? H.mat(0x3a2416) : tm(coats.tail.tex);
    const body = loft(72, 40, bodyM, 'z'); body.renderOrder = 5; rig.add(body);
    const tail = loft(60, 18, tailM, 'y'); rig.add(tail);
    const pawM = gazelle ? H.mat(0x2b1c14) : H.mat(C.clay);
    const legs = LEGS.map((L) => {
      const m = loft(44, 18, legM, 'z'), paw = new THREE.Group();
      const pad = H.mesh(new THREE.SphereGeometry(1, 20, 14), pawM); pad.scale.set(gazelle ? 0.09 : 0.165, 0.085, gazelle ? 0.06 : 0.115);
      paw.add(pad);
      const claws = new THREE.Group();
      if (!gazelle) for (let i = -1.5; i <= 1.5; i++) {
        const toe = H.mesh(new THREE.SphereGeometry(0.05, 12, 10), pawM, 0.13, -0.015, i * 0.052); paw.add(toe);
        const cl = H.cone(0.016, 0.09, C.ink, 0.2, -0.03, i * 0.052, 8); cl.rotation.z = -1.95; claws.add(cl);
      }
      paw.add(claws); rig.add(m, paw);
      return { ...L, m, paw, claws };
    });
    const coil = loft(420, 8, H.mat(C.orange, { roughness: 0.35, emissive: 0xff4a00, emissiveIntensity: 0.35 }), 'x');
    coil.visible = false; if (!gazelle) rig.add(coil);
    const head = gazelle ? gazelleHead() : cheetahHead(); rig.add(head);

    // IK dua tulang di bidang samping
    function ik(a, b, l1, l2, sign, dMin = 0) {
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.max(Math.hypot(dx, dy), dMin), (l1 + l2) * 0.995) || 1e-3;
      const n = Math.hypot(dx, dy) || 1e-3, ux = dx / n, uy = dy / n;
      const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) * sign;
      return { j: [a[0] + ux * k - uy * h, a[1] + uy * k + ux * h], end: [a[0] + ux * d, a[1] + uy * d] };
    }

    // s: phase, stride, flex, stand, leg, tail, fluff, tailYaw, tailLift, claws, headTilt, headBob, coil, xray
    g.userData.pose = (s) => {
      const p = fract(s.phase), run = 1 - (s.stand || 0), ll = s.leg ?? 1;
      const k = Math.cos(TAU * (p - 0.43)) * (s.flex ?? 1) * run;
      const G = Math.max(0, -k), E = Math.max(0, k);
      const hop = (0.13 * Math.cos(2 * TAU * (p - 0.43)) + 0.02) * run * (0.35 + 0.65 * (s.flex ?? 1));
      const H0 = (1.44 + 0.2 * (1 - run)) - (1 - ll) * 1.12 + hop + (s.bob || 0);
      const hip = [-1.15 + 0.32 * G - 0.2 * E, H0 - 0.17 * G];
      const tuck = 0.75 * G - 0.1 * E;
      const rump = [hip[0] - 0.33 * Math.cos(tuck), hip[1] + 0.02 - 0.33 * Math.sin(tuck)];
      const thin = gazelle ? 0.86 : 1;
      const R = (a, b) => [a * thin, b * thin];
      const spine = [
        [...rump, 0, ...R(0.17, 0.16)], [...hip, 0, ...R(0.36, 0.29)],
        [-0.62 + 0.14 * G - 0.08 * E, H0 + 0.05 + 0.25 * G - 0.03 * E, 0, ...R(0.275, 0.24)],
        [-0.04 + 0.03 * G, H0 + 0.0 + 0.27 * G - 0.07 * E, 0, ...R(0.345, 0.285)],
        [0.52 + 0.05 * E - 0.04 * G, H0 - 0.07 + 0.09 * G, 0, ...R(0.455, 0.32)],
        [0.95 + 0.08 * E - 0.06 * G, H0 + 0.02, 0, ...R(0.4, 0.3)],
        [1.3 + 0.1 * E - 0.06 * G, H0 + 0.24 + 0.1 * (1 - run), 0, ...R(0.27, 0.225)],
        [1.58 + 0.12 * E - 0.06 * G - 0.08 * (1 - run), H0 + 0.47 + 0.2 * (1 - run) + (gazelle ? 0.25 : 0), 0, ...R(0.19, 0.175)],
        [1.74 + 0.12 * E - 0.06 * G - 0.08 * (1 - run), H0 + 0.6 + 0.2 * (1 - run) + (gazelle ? 0.25 : 0), 0, 0.12, 0.12],
      ];
      setLoft(body, spine, 0.035);
      bodyM.opacity = 1 - 0.72 * (s.coil || 0);
      if (!gazelle) {
        coil.visible = (s.coil || 0) > 0.01;
        if (coil.visible) {
          const pts = [], turns = 9, N = 126;
          for (let i = 0; i <= N; i++) {
            const f = 0.14 + 0.66 * (i / N), q = f * 7, a = Math.min(6, Math.floor(q)), t = q - a, A = spine[a], B = spine[a + 1];
            const r = 0.17 * easeOut(s.coil), th = (i / N) * turns * TAU, rr = 0.036 * s.coil;
            pts.push([lerp(A[0], B[0], t), lerp(A[1], B[1], t) + 0.06 + r * Math.cos(th), r * Math.sin(th), rr, rr]);
          }
          setLoft(coil, pts, 0.002);
        }
      }
      const S = s.stride ?? 16.3, travel = DUTY * S;
      for (const L of legs) {
        const hz = (L.hind ? 0.17 : 0.18) * L.z * thin, fz = 0.16 * L.z;
        const joint = L.hind ? [hip[0] + 0.02, hip[1] - 0.06] : [0.88 + 0.08 * E - 0.06 * G, H0 - 0.17];
        const cx = L.hind ? lerp(-1.12, -1.07, s.flex ?? 1) : 0.76;
        const q = fract(p - L.c); let fx, fy = 0.085, lift = 0;
        if (q < DUTY) fx = cx + travel / 2 - S * q;
        else { // ayunan: Hermite dengan kecepatan ujung setara tanah
          const w = 1 - DUTY, u = (q - DUTY) / w, tan = -S * w * 0.2, u2 = u * u, u3 = u2 * u;
          fx = (2 * u3 - 3 * u2 + 1) * (cx - travel / 2) + (u3 - 2 * u2 + u) * tan + (3 * u2 - 2 * u3) * (cx + travel / 2) + (u3 - u2) * tan;
          lift = Math.sin(Math.PI * Math.pow(u, 0.85)); fy += lift * ((L.hind ? 0.46 : 0.58) + hop) * lerp(0.6, 1, ll);
        }
        const stX = L.hind ? hip[0] - 0.02 - 0.05 * L.z : joint[0] + 0.04 + 0.07 * L.z;
        fx = lerp(stX, fx, run); fy = lerp(0.085, fy, run); lift *= run;
        if (s.reach && !L.hind && L.z > 0) { fx += s.reach[0]; fy += s.reach[1]; }
        const rel = fx - joint[0];
        let pts, foot;
        if (L.hind) {
          const dx = clamp01(0.5 - 0.27 * rel + 0.2 * lift) - 0.62, ml = 0.5 * ll;
          const mx = dx * ml * 1.3, my = Math.sqrt(Math.max(0.02, ml * ml - mx * mx));
          const r = ik(joint, [fx + mx, fy + my], 0.74 * ll, 0.8 * ll, 1, 0.86 * ll);
          const cap = joint[1] - 0.16 * ll; if (r.j[1] > cap) r.j[1] = cap + 0.05 * Math.tanh((r.j[1] - cap) / 0.3);
          const hk = r.end; foot = [hk[0] - mx, hk[1] - my];
          const kn = r.j, m1 = [lerp(joint[0], kn[0], 0.5) - 0.03, lerp(joint[1], kn[1], 0.5)], m2 = [lerp(kn[0], hk[0], 0.5), lerp(kn[1], hk[1], 0.5)];
          pts = [[joint[0], joint[1] + 0.1, hz * 0.85, 0.2, 0.12], [...m1, hz, 0.25, 0.145], [...kn, hz, 0.165, 0.12], [...m2, lerp(hz, fz, 0.5), 0.1, 0.085],
            [...hk, fz, 0.075, 0.068], [lerp(hk[0], foot[0], 0.5), lerp(hk[1], foot[1], 0.5), fz, 0.062, 0.06], [foot[0], foot[1], fz, 0.07, 0.072]];
        } else {
          const fold = lift * 0.55, wl = 0.27 * ll, an = -0.22 * rel + fold * 1.1;
          const wx = Math.sin(an) * wl, wy = Math.cos(an) * wl;
          const r = ik(joint, [fx + wx, fy + wy], 0.66 * ll, 0.76 * ll, -1);
          const wr = r.end; foot = [wr[0] - wx, wr[1] - wy];
          const el = r.j, m1 = [lerp(joint[0], el[0], 0.5), lerp(joint[1], el[1], 0.5)], m2 = [lerp(el[0], wr[0], 0.5), lerp(el[1], wr[1], 0.5)];
          pts = [[joint[0], joint[1] + 0.16, hz * 0.8, 0.19, 0.11], [...m1, hz, 0.19, 0.125], [...el, hz, 0.125, 0.1], [...m2, lerp(hz, fz, 0.5), 0.09, 0.08],
            [...wr, fz, 0.074, 0.068], [lerp(wr[0], foot[0], 0.5), lerp(wr[1], foot[1], 0.5), fz, 0.066, 0.064], [foot[0], foot[1], fz, 0.07, 0.072]];
        }
        if (gazelle) pts.forEach((v, i) => { const f = i < 2 ? 0.8 : 0.62; v[3] *= f; v[4] *= f; });
        setLoft(L.m, pts, 0.07);
        L.paw.position.set(foot[0] + 0.05, foot[1] - 0.005, fz);
        L.paw.rotation.z = -clamp01(lift) * (L.hind ? 1.0 : 1.15) * (rel < 0.2 ? 1 : 0.5);
        L.claws.scale.setScalar(Math.max(0.001, s.claws ?? 1));
      }
      // ekor: rantai yang membelok ke samping dan melengkung naik di ujung
      const tl = (s.tail ?? 1), fl = s.fluff ?? 1, pts = []; let x = rump[0] + 0.1, y = rump[1] + 0.06, z = 0;
      const len = gazelle ? 0.4 : lerp(0.28, 2.35, tl), n = 7, yaw = s.tailYaw || 0;
      for (let i = 0; i <= n; i++) {
        const f = i / n, r = gazelle ? 0.05 : lerp(0.06, lerp(0.062, 0.105, fl) * (0.8 + 0.45 * f), tl);
        pts.push([x, y, z, r, r]);
        const el = lerp(-0.5, 0.42, f) + (s.tailLift || 0) + 0.22 * Math.sin(TAU * (p - f * 0.4)) * run + (gazelle ? 0.8 : 0) - 0.35 * (1 - run) * (1 - f * 1.4);
        const yw = yaw * (0.45 + 0.75 * f), st = len / n;
        x -= Math.cos(el) * Math.cos(yw) * st; y += Math.sin(el) * st; z += Math.cos(el) * Math.sin(yw) * st;
      }
      setLoft(tail, pts, 0.06);
      const nk = spine[7];
      head.position.set(nk[0] + 0.13, nk[1] + 0.12 - (s.bob || 0) * (s.steady || 0) + (s.headBob || 0), 0);
      head.rotation.set(s.headRoll || 0, s.headYaw || 0, (s.headTilt || 0) - 0.05, 'YXZ');
      if (!gazelle) {
        head.userData.set(s);
        const cp = s.coat ?? 0; Object.values(coats).forEach((c) => c.draw(cp));
        pawM.color.setRGB(...mix3(CLAY, GOLD, clamp01(cp * 3 - 2)).map((v) => v / 255), THREE.SRGBColorSpace);
      }
    };
    g.userData.head = head;
    return g;
  }

  // Kepala cheetah: menghadap +x. Hidung, taring, dan kanal keseimbangan bisa diatur.
  function cheetahHead() {
    const g = new THREE.Group();
    const S = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = H.mesh(new THREE.SphereGeometry(r, 36, 26), m, x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
    const skullM = H.mat(0xffffff, { map: coats.skull.tex, transparent: true, roughness: 0.78, emissive: 0xffffff, emissiveMap: coats.skull.tex, emissiveIntensity: 0.16 });
    const creamM = H.mat(C.clay, { transparent: true }), inkM = H.mat(C.ink, { roughness: 0.4 }), earM = H.mat(C.clay, { transparent: true }), lidM = H.mat(C.clay);
    const skull = S(0.3, skullM, 0, 0.02, 0, 1.06, 0.95, 0.95); skull.rotation.y = Math.PI; // sambungan UV di belakang
    skull.renderOrder = 6;
    const muz = [S(0.135, creamM, 0.27, -0.075, 0.065, 1.05, 0.8, 0.92), S(0.135, creamM, 0.27, -0.075, -0.065, 1.05, 0.8, 0.92)];
    const bridge = S(0.12, creamM, 0.27, 0.02, 0, 1.15, 0.62, 0.78);
    const jaw = new THREE.Group(); jaw.position.set(0.1, -0.13, 0); g.add(jaw);
    const chin = H.mesh(new THREE.SphereGeometry(0.12, 28, 18), creamM, 0.13, -0.045, 0); chin.scale.set(1.15, 0.5, 0.95); jaw.add(chin);
    const mouth = S(0.115, H.mat(0x7a2320), 0.25, -0.125, 0, 1.0, 0.55, 0.95);
    const nose = new THREE.Group(); nose.position.set(0.395, 0.015, 0); g.add(nose);
    const pad = H.mesh(new THREE.SphereGeometry(0.056, 24, 18), H.mat(0x4a2a22, { roughness: 0.45 })); pad.scale.set(0.75, 0.72, 1.1); nose.add(pad);
    const nostrils = [1, -1].map((s) => { const n = H.mesh(new THREE.SphereGeometry(0.02, 16, 12), H.flat(0x080404), 0.03, -0.008, 0.03 * s); n.scale.set(0.8, 0.8, 1); nose.add(n); return n; });
    const fangs = [1, -1].map((s) => { const f = H.cone(0.026, 0.15, 0xfffdf4, 0.345, -0.13, 0.062 * s, 14); f.rotation.x = Math.PI; g.add(f); return f; });
    const lids = [];
    [1, -1].forEach((s) => {
      const e = new THREE.Group(); e.position.set(0.238, 0.09, 0.132 * s); e.rotation.y = -0.46 * s; e.scale.setScalar(1.08); g.add(e);
      const rim = H.mesh(new THREE.SphereGeometry(0.068, 24, 18), inkM); rim.scale.set(0.55, 0.82, 1.08); e.add(rim);
      const iris = H.mesh(new THREE.SphereGeometry(0.055, 24, 18), H.mat(0xf09a1c, { roughness: 0.2 }), 0.017, 0, 0); iris.scale.set(0.6, 0.84, 1); e.add(iris);
      const pup = H.mesh(new THREE.SphereGeometry(0.03, 18, 14), H.mat(0x0a0706, { roughness: 0.1 }), 0.037, 0, 0); pup.scale.set(0.5, 1, 1); e.add(pup);
      const gl = H.mesh(new THREE.SphereGeometry(0.0095, 10, 8), H.flat(0xffffff), 0.052, 0.018, 0.012); e.add(gl);
      const lid = H.mesh(new THREE.SphereGeometry(0.071, 24, 12, 0, TAU, 0, Math.PI * 0.42), lidM, 0.004, 0.006, 0); lid.scale.set(0.86, 0.95, 1.08); e.add(lid); lids.push(lid);
      const ear = S(0.105, earM, -0.09, 0.255, 0.185 * s, 0.45, 0.9, 0.95); ear.rotation.set(0.45 * s, -0.35 * s, 0.12);
      const inner = S(0.074, H.mat(0x5b3a2c), -0.052, 0.257, 0.187 * s, 0.4, 0.86, 0.92); inner.rotation.copy(ear.rotation);
    });
    // garis air mata: diproyeksikan ke permukaan wajah supaya tidak tenggelam
    bridge.scale.z = 0.95; g.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), face = [skull, bridge, ...muz];
    const tears = [1, -1].map((s) => {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const f = i / 14, y = lerp(0.066, -0.115, f), z = s * (0.088 + 0.012 * Math.sin(f * Math.PI) + 0.075 * f * f);
        ray.set(V(1, y, z), V(-1, 0, 0)); const h = ray.intersectObjects(face, false)[0];
        if (h) pts.push(V(h.point.x + 0.002, y, z));
      }
      const m = H.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0125, 8), inkM); g.add(m); return m;
    });
    // organ keseimbangan: tiga kanal setengah lingkaran yang saling tegak lurus
    const canals = new THREE.Group(); canals.position.set(-0.04, 0.03, 0.03); g.add(canals);
    const cM = (c) => H.mat(c, { emissive: c, emissiveIntensity: 0.45, roughness: 0.3 });
    const loops = [[0xff6a1f, 0, 0.75, 0], [0xffb400, 0, -0.75, 0], [0x12a68f, Math.PI / 2, 0, 0]].map(([c, rx, ry, rz], i) => {
      const o = H.mesh(new THREE.TorusGeometry(0.078, 0.013, 14, 48), cM(c), i === 2 ? 0.03 : 0, i === 2 ? 0 : 0.062, 0);
      o.rotation.set(rx, ry, rz); canals.add(o); return o;
    });
    canals.add(H.mesh(new THREE.SphereGeometry(0.036, 20, 14), cM(0xff6a1f)));
    canals.traverse((o) => { o.castShadow = false; });
    g.userData.set = (s) => {
      const cp = s.coat ?? 0, xr = s.xray || 0, nw = s.nose ?? 1, ft = s.fang ?? 0.35, open = s.mouth ?? 0;
      const cream = mix3(CLAY, CREAM, clamp01(cp * 4)).map((v) => v / 255);
      creamM.color.setRGB(...cream, THREE.SRGBColorSpace);
      earM.color.setRGB(...mix3(CLAY, GOLD, clamp01(cp * 4)).map((v) => v / 255), THREE.SRGBColorSpace);
      lidM.color.setRGB(...mix3([236, 224, 204], [206, 134, 48], clamp01(cp * 4)).map((v) => v / 255), THREE.SRGBColorSpace);
      skullM.opacity = 1 - 0.62 * xr; creamM.opacity = earM.opacity = 1 - 0.3 * xr;
      skullM.depthWrite = xr < 0.05;
      canals.visible = xr > 0.02; canals.scale.setScalar(0.9 + 0.35 * xr);
      const st = s.canal ?? 0; loops[0].scale.set(1, lerp(0.62, 1.32, st), 1); loops[1].scale.set(1, lerp(0.62, 1.32, st), 1);
      loops[0].position.y = loops[1].position.y = lerp(0.035, 0.085, st);
      nose.scale.set(1, lerp(0.62, 1.12, nw), lerp(0.55, 1.3, nw));
      nostrils.forEach((n) => n.scale.set(0.8, lerp(0.45, 1.05, nw), lerp(0.45, 1.05, nw)));
      bridge.scale.z = lerp(0.5, 0.95, nw);
      fangs.forEach((f) => { f.scale.set(lerp(0.4, 1, ft), ft, lerp(0.4, 1, ft)); f.position.y = -0.12 - 0.075 * ft; f.visible = open > 0.05; });
      jaw.rotation.z = -0.55 * open; mouth.scale.y = 0.35 + 0.55 * open; mouth.visible = open > 0.03;
      tears.forEach((m) => { m.visible = cp > 0.06; });
      lids.forEach((l) => { l.rotation.z = -(s.lid ?? 0.12); });
    };
    return g;
  }

  function gazelleHead() {
    const g = new THREE.Group(), tan = H.mat(0xc98548), white = H.mat(0xfff8ea), ink = H.mat(0x20140e, { roughness: 0.3 });
    const S = (r, m, x, y, z, sx, sy, sz) => { const o = H.mesh(new THREE.SphereGeometry(r, 24, 18), m, x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
    S(0.2, tan, 0, 0.02, 0, 1.1, 0.95, 0.82); S(0.13, white, 0.23, -0.06, 0, 1.35, 0.78, 0.8); S(0.04, ink, 0.4, -0.035, 0, 0.8, 0.8, 1.1);
    [1, -1].forEach((s) => {
      S(0.045, ink, 0.1, 0.07, 0.145 * s, 1, 1, 0.6);
      const ear = S(0.1, tan, -0.12, 0.12, 0.2 * s, 0.4, 0.62, 1.35); ear.rotation.x = -0.4 * s;
      const c = new THREE.CatmullRomCurve3([V(0, 0.16, 0.06 * s), V(-0.08, 0.38, 0.1 * s), V(-0.2, 0.6, 0.13 * s), V(-0.16, 0.8, 0.12 * s)]);
      g.add(H.mesh(new THREE.TubeGeometry(c, 20, 0.024, 10), ink));
    });
    return g;
  }

  // ---------------------------------------------------------------- treadmill savana
  const L2 = 12, W = 5.4, TH = 1.7, belt = new THREE.Group(); group.add(belt);
  const topT = canvasTex(1024, 512), sideT = canvasTex(1024, 128);
  {
    const x = topT.x, r = rng(5); x.fillStyle = '#e2b452'; x.fillRect(0, 0, 1024, 512);
    const blob = (px, py, a, b, c) => { x.fillStyle = c; for (const o of [-1024, 0, 1024]) { x.beginPath(); x.ellipse(px + o, py, a, b, 0, 0, TAU); x.fill(); } };
    for (let i = 0; i < 90; i++) blob(r() * 1024, r() * 512, 30 + r() * 70, 8 + r() * 18, ['#e9c066', '#d8a645', '#dcae4c'][i % 3]);
    x.fillStyle = '#d29a55'; x.fillRect(0, 166, 1024, 180); // lintasan lari
    for (let i = 0; i < 70; i++) blob(r() * 1024, 160 + r() * 192, 20 + r() * 50, 4 + r() * 8, ['#dba865', '#c98f4b', '#d6a05c'][i % 3]);
    for (let i = 0; i < 260; i++) blob(r() * 1024, r() * 512, 2 + r() * 4, 1.5 + r() * 2, ['#b97e3b', '#f0cf80'][i % 2]);
    const y = sideT.x; y.fillStyle = '#a9653a'; y.fillRect(0, 0, 1024, 128); y.fillStyle = '#8c4f2d'; y.fillRect(0, 74, 1024, 54); y.fillStyle = '#dcae4c'; y.fillRect(0, 0, 1024, 12);
    for (let i = 0; i < 54; i++) { const px = r() * 1024, py = 24 + r() * 96, a = 5 + r() * 13; y.fillStyle = ['#c98352', '#74401f', '#d9a06c'][i % 3]; for (const o of [-1024, 0, 1024]) { y.beginPath(); y.ellipse(px + o, py, a, a * 0.62, 0, 0, TAU); y.fill(); } }
  }
  [topT, sideT].forEach((o) => { o.tex.wrapS = THREE.RepeatWrapping; });
  topT.tex.repeat.set(3, 1); sideT.tex.repeat.set(2, 1); // satu ubin atas = 8 unit
  const top = new THREE.Mesh(new THREE.PlaneGeometry(L2 * 2, W), H.mat(0xffffff, { map: topT.tex, roughness: 1 }));
  top.rotation.x = -Math.PI / 2; top.receiveShadow = true; belt.add(top);
  [1, -1].forEach((s) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(L2 * 2, TH), H.mat(0xffffff, { map: sideT.tex, roughness: 1 }));
    f.position.set(0, -TH / 2, s * W / 2); if (s < 0) { f.rotation.y = Math.PI; f.scale.x = 1; } belt.add(f);
  });
  belt.add(H.box(L2 * 2, 0.04, W, 0x7a4526, 0, -TH, 0));
  const rollers = [1, -1].map((s) => {
    const r = new THREE.Group(); r.position.set(s * L2, -TH / 2, 0); belt.add(r);
    const drum = H.cyl(TH / 2 - 0.002, TH / 2 - 0.002, W, 0xd8a645, 0, 0, 0, 48); drum.rotation.x = Math.PI / 2; r.add(drum);
    [1, -1].forEach((q) => {
      const cap = H.cyl(0.62, 0.62, 0.12, 0x49525c, 0, 0, q * (W / 2 + 0.02), 32); cap.rotation.x = Math.PI / 2; r.add(cap);
      for (let i = 0; i < 3; i++) { const b = H.box(1.0, 0.13, 0.06, 0xf2c14b, 0, 0, q * (W / 2 + 0.1)); b.rotation.z = (i * Math.PI) / 3; r.add(b); }
    });
    return r;
  });

  // dekorasi yang ikut bergulir
  const items = [], ri = rng(99);
  function acacia(sc) {
    const g = new THREE.Group(), tr = 0x6b4630;
    const t = loft(16, 10, H.mat(tr), 'z'); setLoft(t, [[0, -0.1, 0, 0.14, 0.14], [0.08, 0.7, 0, 0.1, 0.1], [-0.04, 1.4, 0, 0.085, 0.085], [0.02, 2.2, 0, 0.05, 0.05]], 0.001); g.add(t);
    [[-0.45, 1.95, 0.1, 0.62], [0.5, 2.05, -0.1, -0.7]].forEach(([x, y, z, a]) => { const b = H.cyl(0.035, 0.06, 1.0, tr, x * 0.6, y - 0.22, z, 10); b.rotation.z = a; g.add(b); });
    [[0, 2.42, 0, 1.0, 0x6f9440], [-0.72, 2.2, 0.15, 0.68, 0x7fa54a], [0.78, 2.28, -0.12, 0.72, 0x648a3a], [0.15, 2.6, 0.1, 0.62, 0x8cb354]].forEach(([x, y, z, r, c]) => g.add(H.sphere(r, c, x, y, z, 1, 0.27, 0.85)));
    g.scale.setScalar(sc); return g;
  }
  const tuft = () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const c = H.cone(0.035, 0.26 + ri() * 0.22, [0xf0cd74, 0xcf9a3a, 0xb9a548][i % 3], (ri() - 0.5) * 0.26, 0.14, (ri() - 0.5) * 0.2, 6); c.rotation.set((ri() - 0.5) * 0.6, 0, (ri() - 0.5) * 0.6); g.add(c); } return g; };
  const rock = () => { const m = H.mesh(new THREE.DodecahedronGeometry(0.2 + ri() * 0.12, 0), H.mat(0xb7a18c, { flatShading: true })); m.scale.y = 0.65; const g = new THREE.Group(); g.add(m); return g; };
  const mound = () => { const g = new THREE.Group(); g.add(H.cone(0.34, 1.25, 0xb8683c, 0, 0.6, 0, 9), H.cone(0.22, 0.8, 0xa85c33, 0.27, 0.38, 0.08, 8)); return g; };
  const add = (g, s, z) => { g.position.z = z; belt.add(g); items.push({ g, s, k: g.scale.x }); };
  [[2.5, -2.05, 0.95], [9.4, -2.2, 1.15], [17.2, -2.0, 1.0]].forEach(([s, z, k]) => add(acacia(k), s, z));
  add(mound(), 6.3, -2.0); add(mound(), 21.2, -2.15);
  for (let i = 0; i < 34; i++) add(tuft(), i * (24 / 34) + ri() * 0.4, (i % 2 ? -1 : 1) * (1.35 + ri() * 1.1));
  for (let i = 0; i < 9; i++) add(rock(), i * 2.66 + ri(), (i % 2 ? 1 : -1) * (1.7 + ri() * 0.7));
  function setScroll(sc) {
    topT.tex.offset.x = fract(sc / 8); sideT.tex.offset.x = fract(sc / 12);
    rollers.forEach((r) => { r.rotation.z = fract(sc / (TAU * TH / 2)) * TAU; });
    for (const i of items) {
      const x = L2 - (((i.s + sc) % 24) + 24) % 24;
      i.g.position.x = x; i.g.scale.setScalar(Math.max(0.001, i.k * easeOut((L2 - Math.abs(x)) / 1.4)));
    }
  }

  // ---------------------------------------------------------------- langit: matahari pucat, awan, pulau jauh
  const sky = new THREE.Group(); group.add(sky);
  const cloud = (x, y, z, s) => { const g = new THREE.Group(), m = H.mat(0xffffff, { emissive: 0xdcefff, emissiveIntensity: 0.35, roughness: 1 }); [[0, 0, 1], [-0.95, -0.18, 0.66], [0.98, -0.14, 0.74], [0.35, 0.36, 0.7]].forEach(([a, b, r]) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), m); o.position.set(a, b, 0); o.scale.y = 0.7; g.add(o); }); g.position.set(x, y, z); g.scale.setScalar(s); sky.add(g); return g; };
  const clouds = [[-9, 9, -26, 1.7], [7, 13, -30, 2.2], [-4, 17, -34, 2.0], [12, 5, -28, 1.5], [-15, 3, -30, 2.1], [34, 7, -9, 2.2], [36, 13, 7, 2.6], [32, 3, 14, 1.7], [-34, 10, 8, 2.4], [-33, 5, -8, 1.9], [30, -7, -14, 2.4], [2, -9, -28, 2.3], [-30, 16, -4, 2.2]].map((a) => cloud(...a));

  // ---------------------------------------------------------------- properti khusus
  const chee = quad(); group.add(chee);
  const gaz = quad({ gazelle: true }); gaz.scale.setScalar(0.86); group.add(gaz);

  // debu tapak
  const puffs = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshStandardMaterial({ color: 0xe6bd80, transparent: true, roughness: 1, depthWrite: false })); group.add(m); return m; });
  function setPuffs(phase, S, x0, z0, amt, moving) {
    puffs.forEach((m, i) => {
      const leg = LEGS[i % 4], j = Math.floor(i / 4) % 3, back = Math.floor(i / 12);
      const age = fract(phase - leg.c) + back, u = age / 1.15;
      m.visible = amt > 0 && u < 1; if (!m.visible) return;
      const fx = leg.hind ? -1.07 : 0.76;
      m.position.set(x0 + fx - (moving ? age * S : 0) - j * 0.2, 0.06 + u * (0.3 + 0.16 * j), z0 + leg.z * (0.2 + 0.2 * u) + (j - 1) * 0.12);
      m.scale.setScalar((0.09 + 0.3 * u) * (0.7 + 0.3 * j) * amt); m.material.opacity = 0.55 * (1 - u) ** 1.3;
    });
  }

  // garis kecepatan
  const rl = rng(61), lines = Array.from({ length: 22 }, () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.018, 0.018), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
    m.userData = { s: rl() * 20, y: 0.3 + rl() * 2.8, z: (rl() < 0.5 ? -1 : 1) * (0.8 + rl() * 1.5), l: 0.8 + rl() * 1.6 }; group.add(m); return m;
  });
  const setLines = (sc, amt) => lines.forEach((m) => { const u = m.userData; m.visible = amt > 0.02; m.position.set(10 - fract((u.s + sc * 1.12) / 20) * 20, u.y, u.z); m.scale.x = u.l * (0.4 + amt); m.material.opacity = 0.6 * amt; });

  // cakar raksasa untuk close-up selip
  const paw = new THREE.Group(); group.add(paw);
  const pawIn = new THREE.Group(); paw.add(pawIn);
  const clayM = H.mat(C.clay, { roughness: 0.78 }), bigClaws = [];
  {
    const arm = loft(40, 28, clayM, 'z'); setLoft(arm, [[-0.75, 4.2, 0, 0.66, 0.6], [-0.62, 2.6, 0, 0.52, 0.48], [-0.4, 1.35, 0, 0.42, 0.42], [-0.1, 0.75, 0, 0.46, 0.5], [0.1, 0.42, 0, 0.4, 0.5]], 0.02); pawIn.add(arm);
    const s = (r, x, y, z, a, b, c) => { const m = H.mesh(new THREE.SphereGeometry(r, 32, 24), clayM, x, y, z); m.scale.set(a, b, c); pawIn.add(m); };
    s(0.62, 0.12, 0.42, 0, 1.12, 0.66, 1.08);
    [-0.51, -0.18, 0.18, 0.51].forEach((z, i) => {
      const x = i === 0 || i === 3 ? 0.58 : 0.76; s(0.235, x, 0.25, z, 1.3, 0.98, 0.82);
      const c = loft(16, 12, H.mat(0x2a1d17, { roughness: 0.32 }), 'z'); setLoft(c, [[-0.1, 0.06, 0, 0.085, 0.07], [0.12, 0.04, 0, 0.075, 0.06], [0.28, -0.08, 0, 0.05, 0.042], [0.36, -0.26, 0, 0.012, 0.012]], 0.01);
      c.position.set(x + 0.2, 0.27, z); pawIn.add(c); bigClaws.push(c);
    });
  }
  const skids = [-0.5, -0.18, 0.18, 0.5].map((z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.2), new THREE.MeshStandardMaterial({ color: 0x9a5f30, roughness: 1, transparent: true, opacity: 0.8 })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.012, z); m.receiveShadow = true; group.add(m); return m; });
  const rc = rng(17), clods = Array.from({ length: 26 }, (_, i) => { const m = H.mesh(new THREE.DodecahedronGeometry(0.05 + rc() * 0.09, 0), H.mat([0x8c4f2d, 0xb87443, 0xd8a645][i % 3], { flatShading: true })); m.userData = { vx: -2.6 + rc() * 3.4, vy: 2 + rc() * 3.4, vz: (rc() - 0.5) * 3.2, z: (rc() - 0.5) * 1.1, r: rc() * 6 }; group.add(m); return m; });

  // pita ukur 23 kaki: 7 m = 16,3 unit pada skala model ini
  const STR = 16.3, tape = new THREE.Group(); group.add(tape);
  const tapeIn = H.box(1, 0.03, 0.42, 0xffd23f, 0, 0.03, 0); tape.add(tapeIn);
  const ticks = Array.from({ length: 24 }, (_, i) => { const big = i % 5 === 0; const m = H.box(0.055, 0.012, big ? 0.36 : 0.2, C.ink, -STR / 2 + (i * STR) / 23, 0.052, big ? 0 : 0.08); tape.add(m); return m; });
  const prints = [-1, 1].map((s) => { const g = new THREE.Group(), m = H.mat(C.orange, { emissive: 0xff5a10, emissiveIntensity: 0.4 }); const c = (r, x, z, sx = 1) => { const o = H.mesh(new THREE.CylinderGeometry(r, r, 0.05, 24), m, x, 0.03, z); o.scale.x = sx; g.add(o); }; c(0.24, 0, 0, 0.85); [-0.27, -0.09, 0.09, 0.27].forEach((z, i) => c(0.085, i % 3 ? 0.36 : 0.27, z, 1.25)); g.position.x = (s * STR) / 2; group.add(g); return g; });

  // waterpas: bukti lucu bahwa kepala goyang / tenang
  const level = new THREE.Group(); chee.userData.head.add(level); level.position.set(0.02, 0.52, 0);
  {
    const b = H.box(0.86, 0.17, 0.15, 0xffd23f, 0, 0, 0); level.add(b);
    const glass = H.capsule(0.05, 0.32, 0x9be35a, 0, 0.012, 0.062); glass.rotation.z = Math.PI / 2; level.add(glass);
    [-0.075, 0.075].forEach((x) => level.add(H.box(0.011, 0.105, 0.012, C.ink, x, 0.012, 0.112)));
  }
  const bubble = H.mesh(new THREE.SphereGeometry(0.036, 18, 14), H.mat(0xf6ffe9, { roughness: 0.2 }), 0, 0.022, 0.092); bubble.scale.set(1.35, 0.9, 0.7); level.add(bubble);

  // aliran udara (ekor & hidung)
  const air = Array.from({ length: 18 }, () => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.34, 4, 10), m); b.rotation.z = Math.PI / 2; const c = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.19, 14), m); c.rotation.z = Math.PI / 2; c.position.x = -0.26; g.add(b, c); g.userData.m = m; group.add(g); return g; });

  const XN = V(-1, 0, 0);
  const aim = (a, dx, dy, dz) => a.quaternion.setFromUnitVectors(XN, V(dx, dy, dz).normalize());

  // ---------------------------------------------------------------- HUD (menempel di kamera; y -1..1, x -0.5625..0.5625)
  const hud = new THREE.Group(); group.add(hud);
  const huds = [];
  function sprite(canvas, height) {
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    s.renderOrder = 100 + huds.length; s.userData = { h: height, a: canvas.width / canvas.height }; hud.add(s); huds.push(s); return s;
  }
  function sticker(text, height, fg = '#261b16', bg = '#ffd23f', tilt = 0) {
    const c = document.createElement('canvas'), f = '900 120px "Arial Black", Arial, sans-serif'; let x = c.getContext('2d'); x.font = f;
    c.width = Math.ceil(x.measureText(text).width) + 90; c.height = 186; x = c.getContext('2d');
    x.fillStyle = 'rgba(38,27,22,.28)'; x.beginPath(); x.roundRect(8, 14, c.width - 16, 166, 34); x.fill();
    x.fillStyle = bg; x.beginPath(); x.roundRect(8, 4, c.width - 16, 164, 34); x.fill();
    x.font = f; x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 92);
    const s = sprite(c, height); s.material.rotation = tilt; return s;
  }
  const show = (s, x, y, k = 1, o = 1) => { s.visible = k > 0.01 && o > 0.01; s.position.set(x, y, 0); s.scale.set(s.userData.h * s.userData.a * k, s.userData.h * k, 1); s.material.opacity = o; };
  const T = {
    hook1: sticker('FASTEST ON LAND', 0.115), hook2: sticker('BARELY TOUCHES IT', 0.115, '#ffffff', '#e2531b'),
    ft: sticker('23 FEET', 0.15), one: sticker('1 STRIDE', 0.095, '#ffffff', '#12806f'),
    legs: sticker('LONG LEGS', 0.1), spine: sticker('SPINE = SPRING', 0.1, '#ffffff', '#e2531b'), stiff: sticker('STIFF BACK', 0.1, '#ffffff', '#49525c'),
    claws: sticker('CLAWS OUT', 0.115), tail: sticker('FLUFFY TAIL', 0.1), ear: sticker('BALANCE CANALS', 0.095, '#ffffff', '#12806f'),
    nose: sticker('WIDE NOSE', 0.1), teeth: sticker('SMALL TEETH', 0.1, '#ffffff', '#12806f'),
    air: sticker('IN THE AIR', 0.082, '#ffffff', '#2a78b8'), gnd: sticker('ON THE GROUND', 0.082, '#ffffff', '#8c4f2d'), paws: sticker('PAWS DOWN', 0.07, '#261b16', '#ffffff'),
  };
  const pawIcon = (col, bg) => { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'); x.fillStyle = bg; x.beginPath(); x.arc(80, 80, 76, 0, TAU); x.fill(); x.fillStyle = col; x.beginPath(); x.ellipse(80, 100, 32, 26, 0, 0, TAU); x.fill(); [[38, 74], [64, 48], [96, 48], [122, 74]].forEach(([a, b]) => { x.beginPath(); x.ellipse(a, b, 12, 16, 0, 0, TAU); x.fill(); }); return c; };
  const offI = LEGS.map(() => sprite(pawIcon('#9fb2bf', '#f4f8fa'), 0.09)), onI = LEGS.map(() => sprite(pawIcon('#ffffff', '#e2531b'), 0.09));
  const solid = (c) => { const k = document.createElement('canvas'); k.width = k.height = 4; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 4, 4); return k; };
  const bars = { a0: sprite(solid('#ffffff'), 1), a1: sprite(solid('#2a78b8'), 1), g0: sprite(solid('#ffffff'), 1), g1: sprite(solid('#8c4f2d'), 1) };
  const bar = (s, x0, y, w, h) => { s.visible = w > 0.002; s.position.set(x0 + w / 2, y, 0); s.scale.set(w, h, 1); };
  function pawCounter(p, y, k) {
    show(T.paws, -0.2, y, k); [3, 1, 2, 0].forEach((li, i) => { const x = 0.05 + i * 0.105, dn = grounded(p, LEGS[li]); show(offI[li], x, y, k, dn ? 0 : 1); show(onI[li], x, y, k * 1.12, dn ? 1 : 0); });
  }
  // porsi udara kumulatif dari gait yang benar-benar dianimasikan
  const airAt = (p) => (LEGS.some((L) => grounded(p, L)) ? 0 : 1);
  const AN = 400, airCum = [0]; for (let i = 0; i < AN; i++) airCum.push(airCum[i] + airAt((i + 0.5) / AN) / AN);
  const airInt = (p) => { const n = Math.floor(p), f = (p - n) * AN, i = Math.floor(f); return n * airCum[AN] + lerp(airCum[i], airCum[Math.min(AN, i + 1)], f - i); };

  // ---------------------------------------------------------------- kamera
  const look = V(), pos = V();
  function cam(px, py, pz, lx, ly, lz, fov = 42, roll = 0) {
    pos.set(px, py, pz); look.set(lx, ly, lz); camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(look);
    if (roll) camera.rotateZ(roll);
    camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const d = 2, s = Math.tan((fov * Math.PI) / 360) * d;
    hud.position.copy(camera.position).addScaledVector(camera.getWorldDirection(V()), d); hud.quaternion.copy(camera.quaternion); hud.scale.setScalar(s);
  }
  const orbit = (az, el, r, ly = 1.3, lx = 0, lz = 0, fov = 42, roll = 0) => cam(lx + Math.sin(az) * Math.cos(el) * r, ly + Math.sin(el) * r, lz + Math.cos(az) * Math.cos(el) * r, lx, ly, lz, fov, roll);

  // ---------------------------------------------------------------- naskah gambar
  const CUT = [0, 2.8, 3.9, 5.65, 7.45, 9.7, 12.25, 14.2, 16.5, 18.0, 20.75, 22.5, 25.8, 27.3, 29.85, 32.75, 34.5, 35.35];
  const DONE = { flex: 1, leg: 1, tail: 1, fluff: 1, claws: 1, nose: 1, fang: 0.35, coat: 1 };
  const START = 0.39; // fase melayang terentang: frame pertama DAN terakhir

  function update(t) {
    t = Math.min(Math.max(t, 0), DURATION);
    let i = 0; while (i + 1 < CUT.length && t >= CUT[i + 1]) i++;
    const u = t - CUT[i], end = (CUT[i + 1] ?? DURATION) - CUT[i], f = clamp01(u / end);
    // bersihkan panggung: setiap frame dibangun dari nol
    huds.forEach((s) => { s.visible = false; });
    [paw, tape, level, gaz, ...skids, ...clods, ...prints, ...air].forEach((o) => { o.visible = false; });
    chee.visible = true; chee.position.set(0, 0, 0); chee.rotation.set(0, 0, 0); chee.scale.setScalar(1);
    sky.position.set(0, 0, 0); clouds.forEach((c, n) => { c.position.y = c.userData.y ?? (c.userData.y = c.position.y); c.position.y += Math.sin((t / DURATION) * TAU * 2 + n) * 0.25; });
    let s = { flex: 0, leg: 1, tail: 0, fluff: 0, claws: 0, nose: 0, fang: 1, coat: 0, stand: 0, stride: 9, phase: 0 };
    let scroll = null, base = 0, dust = 0, wind = 0;
    const pose = (o) => { s = { ...s, ...o }; };

    if (i === 0) { // HOOK: melayang, slow motion, nol tapak di tanah
      const ph = START + 0.085 * u + 1.9 * Math.max(0, u - 1.75) ** 2;
      pose({ ...DONE, stride: STR, phase: ph }); dust = 0.9; wind = 0.35 + ramp(t, 1.75, 0.6) * 0.65;
      orbit(lerp(0.98, 0.66, easeInOut(f)), lerp(0.03, 0.11, f), lerp(8.7, 10.6, easeInOut(f)), 1.62, 0.0);
      show(T.hook1, 0, 0.75, 1); show(T.hook2, 0, 0.625, easeBack((u - 1.15) / 0.28));
      pawCounter(ph, 0.5, 1);
    } else if (i === 1) { // copot semua: kucing tanah liat pendek
      const k = easeOut(u / 0.34), sq = Math.sin(clamp01(u / 0.45) * Math.PI) * 0.16;
      pose({ stand: 1, coat: 1 - clamp01(u / 0.3), leg: lerp(1, 0.5, easeBack(u / 0.42)), tail: 1 - k, fluff: 1 - k, nose: 1 - k, fang: 0.4, headTilt: 0.06, headYaw: lerp(0, -0.75, easeInOut((u - 0.4) / 0.35)) });
      chee.scale.set(1 + sq, 1 - sq, 1 + sq); base = 3;
      orbit(0.82, 0.1, lerp(9.0, 7.8, f), 1.2, 0.35);
    } else if (i === 2) { // kaki memanjang
      const k = easeBack((u - 0.35) / 0.5), rn = ramp(u, 1.15, 0.3, easeInOut);
      pose({ stand: 1 - rn, leg: lerp(0.5, 1, k), phase: 0.3 + Math.max(0, u - 1.15) * 1.6, headTilt: 0.05 });
      base = 3; dust = rn * 0.6; orbit(lerp(1.05, 0.85, f), 0.03, 9.0, 1.45, 0.25); show(T.legs, 0, 0.6, easeBack((u - 0.5) / 0.3));
    } else if (i === 3) { // punggung kaku, langkah pendek
      const ph = 0.2 + u * 2.3; pose({ phase: ph, headTilt: 0.1 * Math.sin(ph * TAU) }); dust = 0.7;
      orbit(-0.1, 0.05, 12.2, 1.5, 0.15); show(T.stiff, 0, 0.6, easeBack((u - 0.2) / 0.3));
    } else if (i === 4) { // pegas
      const k = ramp(u, 0.45, 0.6, easeInOut), ph = 0.3 + 0.75 * u + 0.12 * u * u;
      pose({ flex: k, stride: lerp(9, STR, k), phase: ph, coil: ramp(u, 0.12, 0.35) }); scroll = 13 * u; dust = 0.6;
      orbit(lerp(0.3, 0.7, f), lerp(0.12, 0.26, f), lerp(10.4, 9.2, f), 1.5, 0.1); show(T.spine, 0, 0.6, easeBack((u - 0.55) / 0.3));
    } else if (i === 5) { // satu langkah = 23 kaki; tanah diam, cheetah melintas
      const k = clamp01((u - 0.12) / 1.75), e = lerp(k, easeInOut(k), 0.45), x = lerp(-STR / 2, STR / 2, e);
      const go = 0.4 * Math.max(0, u - 1.87); pose({ flex: 1, stride: STR, phase: 0.62 + e + go }); chee.position.x = x - 0.76 + go * STR; scroll = 5; base = 0;
      tape.visible = true; tape.position.z = 1.05; const w = Math.max(0.01, e * STR); tapeIn.scale.x = w; tapeIn.position.x = -STR / 2 + w / 2; ticks.forEach((m) => { m.visible = m.position.x < x; });
      prints.forEach((p, n) => { p.visible = n === 0 || e > 0.985; p.position.z = -0.16; p.scale.setScalar(n ? lerp(1.6, 1, ramp(u, 1.85, 0.2)) : 1); });
      cam(lerp(16.2, 17.2, f), lerp(6.9, 7.6, f), lerp(3.4, 2.4, f), 2.6, 0.4, 0.3, 44);
      show(T.one, 0, 0.7, easeBack((u - 0.35) / 0.25)); show(T.ft, 0, 0.565, easeBack((u - 1.55) / 0.25));
    } else if (i === 6 || i === 7) { // close-up tapak: selip, lalu cakar
      chee.visible = false; paw.visible = true; scroll = 7.4; const grip = i === 7;
      if (!grip) {
        const c = u / 0.92, q = fract(c), hit = clamp01(q / 0.18), slide = clamp01((q - 0.18) / 0.55), up = clamp01((q - 0.76) / 0.24);
        const x = lerp(0.95, 0.7, hit) - 2.1 * easeOut(slide) + 2.35 * easeInOut(up), y = 0.9 * (1 - easeOut(hit)) + 0.9 * Math.sin(up * Math.PI / 2);
        paw.position.set(x, y, 0); pawIn.rotation.z = 0.05 + 0.24 * Math.sin(slide * Math.PI * 0.9); pawIn.rotation.x = 0.05 * Math.sin(u * 30) * (slide > 0 && slide < 1 ? 1 : 0);
        bigClaws.forEach((b) => b.scale.setScalar(0.001));
        skids.forEach((m) => { const w = 2.1 * easeOut(slide); m.visible = hit >= 1; m.scale.x = Math.max(0.01, w); m.position.x = 1.35 - w / 2; m.material.opacity = 0.8 * (1 - up * 0.6); });
        clods.slice(0, 16).forEach((m, n) => { const a = u - (Math.floor(c) * 0.92 + 0.17 + n * 0.024), v = m.userData; m.visible = a > 0 && a < 0.55; m.position.set(0.8 - n * 0.09 - 2.2 * a, Math.max(0.05, 0.12 + v.vy * 0.45 * a - 5 * a * a), v.z + v.vz * 0.6 * a); m.rotation.set(a * 9 + v.r, a * 7, 0); });
        orbit(0.55, 0.13, 7.0, 1.25, -0.25, 0, 42, 0.02 * Math.sin(u * 9));
      } else {
        const pop = easeBack((u - 0.4) / 0.28), rise = easeInOut(u / 0.4) - easeInOut((u - 0.85) / 0.17), hit = 1.02, a0 = u - hit;
        const jolt = a0 > 0 ? Math.exp(-a0 * 9) * Math.sin(a0 * 60) : 0;
        paw.position.set(0.05, 1.0 * Math.max(0, rise) - (a0 > 0 ? 0.1 : 0), 0); pawIn.rotation.z = 0.32 * Math.max(0, rise) - 0.07 * clamp01(a0 / 0.12);
        bigClaws.forEach((b, n) => b.scale.setScalar(Math.max(0.001, easeBack((u - 0.38 - n * 0.05) / 0.22) * 1.25))); if (pop < 0) paw.visible = true;
        clods.forEach((m) => { const v = m.userData; m.visible = a0 > 0 && a0 < 1.1; m.position.set(0.95 + v.vx * a0 * 0.8, Math.max(0.04, 0.08 + v.vy * a0 - 5.2 * a0 * a0), v.z + v.vz * a0); m.rotation.set(a0 * 9 + v.r, a0 * 6, 0); });
        orbit(lerp(0.85, 0.62, f), 0.1, lerp(5.6, 6.1, f), 0.95 + jolt * 0.05, 0.3, 0, 42, jolt * 0.012); show(T.claws, 0, 0.62, easeBack((u - 0.45) / 0.28));
      }
    } else if (i === 8 || i === 9) { // kejar-kejaran dari belakang
      const tail = i === 9, ph = 0.1 + 1.75 * u + (tail ? 0.4 : 0); gaz.visible = true; dust = 0.8; scroll = STR * 1.0 * u + (tail ? 6 : 0);
      const zg = tail ? 1.25 * Math.sin((u - 0.25) * 2.5) : -1.35 * easeInOut((u - 0.35) / 0.4), dz = (h) => (h(u + 0.03) - h(u - 0.03)) / 0.06;
      gaz.position.set(4.4, 0, zg); const gy = tail ? -0.3 * Math.cos((u - 0.25) * 2.5) : 0.55 * Math.sin(clamp01((u - 0.3) / 0.5) * Math.PI); gaz.rotation.y = gy;
      gaz.userData.pose({ phase: ph * 1.12 + 0.35, stride: 10, flex: 0.45, tail: 0.3, tailLift: 0.5 });
      if (!tail) { // melebar: badan berputar terlambat, pantat terlempar
        const k = clamp01((u - 0.6) / 0.75); chee.position.set(-1.2, 0, 0.75 * easeOut(k)); chee.rotation.y = 0.5 * easeInOut(k); chee.rotation.x = 0.2 * Math.sin(k * Math.PI) ;
        pose({ flex: 1, claws: 1, stride: STR, phase: ph, headYaw: 0.35 * k }); cam(-10.2, 4.0, 0.9, 1.2, 1.05, lerp(0, 0.3, k), 42);
      } else { // ekor mengayun ke luar, badan ikut belok
        const w = 2.5, h = (q) => 0.62 * Math.sin((q - 0.45) * w), v = dz(h), acc = -Math.sin((u - 0.45) * w), g = easeBack((u - 0.35) / 0.55);
        chee.position.set(-1.2, 0, h(u)); chee.rotation.y = -0.17 * v; chee.rotation.x = 0.3 * acc;
        const ty = -0.8 * acc;
        pose({ flex: 1, claws: 1, stride: STR, phase: ph, tail: Math.max(0, g), fluff: ramp(u, 0.95, 0.4, easeBack), tailYaw: ty, tailLift: 0.32 });
        cam(lerp(-10.6, -9.9, f), lerp(3.6, 4.4, f), lerp(-0.2, 0.5, f) + 0.5 * h(u), 0.2, 1.25, 0.7 * h(u) + 0.25 * ty * ramp(u, 0.5, 0.5, easeInOut), 42); show(T.tail, 0, 0.6, easeBack((u - 0.7) / 0.3));
        const sg = Math.sign(ty) || 1, am = clamp01(Math.abs(ty) * 1.6) * ramp(u, 1.0, 0.3);
        air.slice(0, 7).forEach((a, n) => { const q = fract(u * 1.7 + n / 7), row = (n % 3) - 1; a.visible = am > 0.05; a.position.set(lerp(-0.4, -3.9, q), 1.62 + row * 0.24, h(u) + sg * (0.62 + 0.16 * row + 0.7 * q * q)); aim(a, -3.5, 0, sg * 1.4 * q); a.scale.setScalar(1.25); a.userData.m.opacity = am * Math.sin(q * Math.PI); });
      }
    } else if (i === 10 || i === 11) { // kepala: goyang lalu terkunci
      const fix = i === 11, k = fix ? ramp(u, 1.05, 0.45, easeInOut) : 0, ph = 0.2 + 1.5 * u, w = Math.sin(ph * TAU), w2 = Math.sin(ph * TAU * 2 + 0.8);
      const shake = 1 - k; level.visible = true; scroll = 11 * u; dust = 0.5; wind = 0.35;
      const cl = fix ? ramp(u, 0.15, 0.35) * (1 - 0.0 * f) : 0;
      pose({ flex: 1, tail: 1, fluff: 1, claws: 1, stride: STR, phase: ph, headTilt: 0.3 * w * shake + 0.05, headRoll: 0.14 * w2 * shake, headBob: 0.09 * w2 * shake, xray: cl, canal: fix ? ramp(u, 0.75, 0.45, easeBack) : 0, lid: 0.12 });
      const hp = chee.userData;
      hp.pose(s); // perlu posisi kepala untuk kamera dan penguncian
      const hd = hp.head; if (k > 0) { hd.position.x = lerp(hd.position.x, 1.76, k); hd.position.y = lerp(hd.position.y, 2.02, k); }
      bubble.position.x = clamp01(0.5 + 0.9 * (0.3 * w * shake)) * 0.36 - 0.18;
      if (!fix) orbit(0.62, 0.06, 4.3, 2.12, 1.7, 0, 40);
      else { const z = easeInOut((u - 2.05) / 0.6), zi = easeInOut(u / 0.6); orbit(lerp(0.42, 0.85, z), 0.08, lerp(lerp(3.7, 3.0, zi), 8.8, z), lerp(2.2, 1.65, z), lerp(1.78, 0.45, z), 0, 40); show(T.ear, 0, 0.7, easeBack((u - 0.55) / 0.3)); }
      s = null;
    } else if (i === 12 || i === 13) { // muka: napas, hidung melebar, taring mengecil
      const wide = i === 13, k = wide ? easeBack((u - 0.35) / 0.4) : 0, tk = wide ? easeInOut((u - 1.35) / 0.45) : 0, pant = 0.5 + 0.5 * Math.sin(u * 15);
      pose({ stand: 1, flex: 1, tail: 1, fluff: 1, claws: 1, nose: k, fang: lerp(1.15, 0.38, tk), mouth: wide ? lerp(0.75, 0.6, tk) : 0.55 + 0.4 * pant, bob: 0.02 * Math.sin(u * 15), headTilt: 0.03, lid: wide ? 0.05 : -0.12 }); base = 9;
      cam(lerp(5.4, 5.0, f), 2.3, lerp(0.75, 0.42, f), 1.74, 2.36, 0, 27);
      if (wide) {
        chee.userData.pose(s); const hp = chee.userData.head.position; // aliran menuju lubang hidung
        air.slice(0, 14).forEach((a, n) => { const q = fract(u * 1.15 + n / 14), sd = n % 2 ? 1 : -1, r = (1 - q) ** 1.3; a.visible = k > 0.1; const vy = 0.34 * Math.sin(n * 2.4); a.position.set(hp.x + 0.45 + r * 0.55, hp.y + 0.02 + r * vy, sd * (0.03 + r * 0.72)); aim(a, -0.55, -vy, -sd * 0.72); a.scale.setScalar(0.1 + 0.27 * r); a.userData.m.opacity = 0.9 * clamp01(q * 5) * clamp01((1 - q) * 6) * clamp01(k); });
        show(T.nose, 0, 0.79, easeBack((u - 0.4) / 0.28)); show(T.teeth, 0, 0.675, easeBack((u - 1.4) / 0.28));
      }
    } else if (i === 14) { // hitung udara vs tanah dari gait asli
      const p0 = 0.34, ph = p0 + 0.62 * u + 0.06 * u * u; pose({ ...DONE, coat: 0, stride: STR, phase: ph }); dust = 0.8; wind = 0.7;
      orbit(lerp(-0.25, 0.4, easeInOut(f)), 0.07, 12.4, 2.0, 0.1);
      const A = airInt(ph) - airInt(p0), G = ph - p0 - A, full = 0.62 * end + 0.06 * end * end, w = 0.9, x0 = -0.45, sc = w / (full * airCum[AN] * 1.12);
      show(T.air, x0 + 0.17, 0.755, 1); bar(bars.a0, x0 - 0.008, 0.675, w + 0.016, 0.066); bar(bars.a1, x0, 0.675, A * sc, 0.05);
      show(T.gnd, x0 + 0.23, 0.575, 1); bar(bars.g0, x0 - 0.008, 0.495, w + 0.016, 0.066); bar(bars.g1, x0, 0.495, G * sc, 0.05);
      pawCounter(ph, 0.385, 1);
    } else if (i === 15) { // tutul menyapu dari kepala ke ekor
      const c = easeInOut((u - 0.1) / 1.15); pose({ ...DONE, stand: 1, coat: c, headTilt: 0.05, headYaw: lerp(0.0, -0.35, easeInOut(f)), tailLift: 0.15, tailYaw: 0.35 * Math.sin(u * 2.2) }); base = 14;
      orbit(lerp(1.1, 0.72, easeInOut(f)), lerp(0.03, 0.1, f), lerp(7.6, 9.8, easeInOut(f)), 1.5, 0.05);
    } else if (i === 16) { // "No." cheetah menatap kamera, datar
      const bl = u > 0.42 && u < 0.54 ? 1.0 : 0.02; pose({ ...DONE, stand: 1, headTilt: 0.02, headYaw: 0, lid: bl }); base = 14;
      cam(5.8, 2.3, 0.0, 1.74, 2.16, 0, lerp(26, 24, f));
    } else { // "God did." melesat, lalu kembali tepat ke pose frame pertama
      const k = clamp01(u / end); // melambat menuju fase START
      const ph = START + 3 - 4.2 * (1 - k) ** 2 * 0.72 - 0.085 * end * (1 - k); pose({ ...DONE, stride: STR, phase: ph }); dust = 0.9; wind = lerp(1, 0.35, easeOut(k)); base = 48 - 3 * STR; // latar kembali sama dengan frame 0
      orbit(lerp(0.5, 0.98, easeInOut(k)), lerp(0.16, 0.03, easeInOut(k)), lerp(11.2, 8.7, easeInOut(k)), 1.62, 0.0);
    }

    if (s) chee.userData.pose(s);
    const sp = s ? s.phase : 0.2 + 1.5 * u, st = s ? s.stride : STR;
    if (scroll === null) scroll = base + st * (s && s.stand === 1 ? 0 : sp);
    setScroll(scroll);
    setPuffs(sp, st, chee.position.x, chee.position.z, dust, true);
    setLines(scroll, wind);
  }

  return { group, duration: DURATION, update };
}
