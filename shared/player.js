// Player bersama: muat scene.js + script.json dari folder video,
// sediakan window.__seek(t), window.__duration, window.__ready untuk render.mjs.
import * as THREE from 'three';
import { makeHelpers } from './helpers.js';

const params = new URLSearchParams(location.search);
const parts = location.pathname.split('/').filter(Boolean);
const fromPath = (parts.length >= 3 && ['indo', 'inggris'].includes(parts[parts.length - 3]))
  ? parts.slice(-3, -1).join('/') : parts.slice(-2, -1)[0];
const slug = params.get('v') || fromPath; // '<bahasa>/<slug>'

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1080, 1920, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec9ee);
const camera = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.1, 200);
camera.position.set(0, 3.2, 11);
camera.lookAt(0, 1.8, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x7a9a6a, 1.05));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(6, 12, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -4;
scene.add(sun);

const captionEl = document.getElementById('caption');
const H = makeHelpers(THREE);

async function boot() {
  const base = slug ? (slug.includes('/') ? `../${slug}/` : `../videos/${slug}/`) : './';
  const [mod, script] = await Promise.all([
    import(`${base}scene.js`),
    fetch(`${base}script.json`).then(r => r.json()).catch(() => ({ captions: [] })),
  ]);
  const built = mod.build(THREE, H, { scene, camera });
  if (built.group) scene.add(built.group);
  const duration = built.duration;
  const caps = script.captions || [];

  function seek(t) {
    built.update(t, { scene, camera, THREE, H });
    let text = '';
    for (const c of caps) if (t >= c.start && t < c.end) { text = c.text; break; }
    if (captionEl.textContent !== text) captionEl.textContent = text;
    captionEl.style.opacity = text ? '1' : '0';
    renderer.render(scene, camera);
  }
  window.__seek = seek;
  window.__duration = duration;
  seek(0);
  window.__ready = true;

  // Mode tonton di browser: putar loop bila bukan mode render.
  if (!params.has('render')) {
    const t0 = performance.now();
    const tick = () => {
      const t = ((performance.now() - t0) / 1000) % (duration + 0.6);
      seek(Math.min(t, duration));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
boot().catch(e => { document.title = 'ERROR ' + e.message; console.error(e); });
