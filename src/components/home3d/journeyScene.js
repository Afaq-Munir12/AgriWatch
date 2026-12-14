// ============================================================
// AgriWatch home page — one scroll journey from orbit to the field.
//   stage 0  a large satellite at the top, Earth's limb below
//   stage 1  pull back: the satellite circles and scans Pakistan
//   stage 2  zoom on Pakistan: real district drought columns
//   stage 3  dive through the clouds (DOM overlay hides the cut)
//   stage 4  daylight over swaying wheat, mustard and sugarcane
//   stage 5  golden hour
// setStage(s) takes a fractional section index from the page.
// ============================================================
import * as THREE from "three";
import { buildSpace } from "./spaceWorld";
import { buildGround } from "./groundWorld";
import { clamp01, lerp, sampleKeys } from "./geo";
export { RISK_COLORS, riskGroup } from "./riskScale";

const SPACE_KEYS = [
  // opening: the whole Earth and the satellite together on the right
  { cam: [0, 0.12, 3.75], look: [0, 0.12, 0], sat: [0.22, 0.4, 2.2], satScale: 0.46, roll: -0.25, beam: 1, cols: 0.4, ripple: 0.7, lock: 0.85, viewX: 0.25 },
  // the satellite travels in its orbit and scans Pakistan
  { cam: [0, 0.3, 3.3], look: [0, 0.05, 0], sat: [1.05, 0.72, 0.95], satScale: 0.38, roll: 0.3, beam: 1, cols: 0.35, ripple: 1, lock: 1, viewX: -0.18 },
  // zoom on Pakistan: district drought columns
  { cam: [0, 0, 1.95], look: [0, 0, 0], sat: [1.25, 0.95, 0.45], satScale: 0.26, roll: 0.2, beam: 0.35, cols: 1, ripple: 0.4, lock: 1, viewX: 0.2 },
  // keep diving straight down onto Pakistan
  { cam: [0, 0, 1.1], look: [0, 0, 0], sat: [1.25, 0.95, 0.45], satScale: 0.0, roll: 0.2, beam: 0, cols: 0, ripple: 0, lock: 1, viewX: 0 },
];
// ground keys at explicit stage positions; altitude is interpolated on a log scale so the
// descent feels like an even zoom from high above down to the crops
const GROUND_KEYS = [
  { at: 3.0, cam: [0, 2600, 60], look: [0, 0, -4], golden: 0, marker: 0.9 },
  { at: 3.65, cam: [4, 110, 16], look: [6, 0, -6], golden: 0, marker: 1 },
  { at: 4.0, cam: [-6, 5.2, 27], look: [9, 0.6, -8], golden: 0.04, marker: 1 },
  { at: 5.0, cam: [24, 7, 21], look: [-8, 1.2, -40], golden: 1, marker: 0.55 },
];
const BLEND = [2.72, 3.22]; // space fades into the ground view across this range

function sampleGround(s) {
  let i = 0;
  while (i < GROUND_KEYS.length - 2 && s > GROUND_KEYS[i + 1].at) i++;
  const a = GROUND_KEYS[i], b = GROUND_KEYS[i + 1];
  const t0 = clamp01((s - a.at) / (b.at - a.at));
  const t = t0 * t0 * (3 - 2 * t0);
  const lg = (x, y) => Math.exp(lerp(Math.log(x), Math.log(y), t0)); // altitude: even zoom, no easing kink
  return {
    cam: [lerp(a.cam[0], b.cam[0], t), lg(a.cam[1], b.cam[1]), lerp(a.cam[2], b.cam[2], t)],
    look: a.look.map((v, n) => lerp(v, b.look[n], t)),
    golden: lerp(a.golden, b.golden, t),
    marker: lerp(a.marker, b.marker, t),
  };
}

export function createJourney(canvas, { reduced = false, mobile = false, rtl = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1200);

  const space = buildSpace({ mobile, renderer, onChange: () => { if (reduced) renderOnce(); } });
  // the field world is only needed at the end of the scroll: build it when the browser is idle
  // (or straight away if the visitor gets there first), so the first seconds stay smooth
  let ground = null, pendingWeather = "sun";
  function ensureGround() {
    if (ground || disposed) return ground;
    ground = buildGround({ mobile });
    ground.setWeather(pendingWeather);
    if (renderer.compileAsync) renderer.compileAsync(ground.scene, camera).catch(() => {});
    return ground;
  }
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
  const groundTimer = setTimeout(() => idle(() => ensureGround(), { timeout: 3000 }), 3500);

  let stage = 0, smoothS = 0, width = 1, height = 1, raf = 0, running = true, disposed = false, time = 0, last = performance.now();
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const look = new THREE.Vector3();
  let viewX = 0;

  // cross-fade: space is drawn into a texture and laid over the ground view
  let target = null;
  const fadeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fadeMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const fadeScene = new THREE.Scene();
  fadeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fadeMat));
  function ensureTarget() {
    const pr = renderer.getPixelRatio();
    const w = Math.round(width * pr), h = Math.round(height * pr);
    if (!target || target.width !== w || target.height !== h) {
      target?.dispose();
      target = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace });
      fadeMat.map = target.texture; fadeMat.needsUpdate = true;
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width); height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function frame(now) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduced) time += dt;
    smoothS += (stage - smoothS) * (reduced ? 1 : Math.min(1, dt * 3));
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 2.5);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 2.5);
    const narrow = width < 900;
    const s = smoothS;
    const m = { x: mouse.sx, y: mouse.sy };

    if (s > 2.3) ensureGround();
    const blend = ground ? clamp01((s - BLEND[0]) / (BLEND[1] - BLEND[0])) : 0;
    const drawSpace = blend < 1, drawGround = blend > 0;

    if (drawSpace) {
      const k = sampleKeys(SPACE_KEYS, Math.min(3, s));
      const f = narrow ? (s < 1 ? lerp(1.55, 1.45, clamp01(s)) : s < 2 ? 1.45 : lerp(1.45, 1, clamp01(s - 2))) : 1;
      camera.position.set(k.cam[0] * f, k.cam[1] * f, k.cam[2] * f);
      look.set(k.look[0], k.look[1], k.look[2]);
      if (narrow) { k.satScale *= 0.7; k.sat[0] *= 0.3; }
      // Urdu (right-to-left): the text sits on the other side, so the Earth and satellite swap sides too
      const side = rtl ? -1 : 1;
      k.sat = [k.sat[0] * side, k.sat[1], k.sat[2]];
      k.roll = (k.roll || 0) * side;
      viewX += ((narrow ? 0 : k.viewX * side) - viewX) * Math.min(1, dt * 4);
      const vy = narrow ? lerp(0.3, 0, clamp01(s)) : 0;
      camera.setViewOffset(width, height, -viewX * width, vy * height, width, height);
      camera.near = 0.01; camera.far = 100; camera.updateProjectionMatrix();
      camera.lookAt(look);
      space.update(k, time, m);
      if (drawGround) { ensureTarget(); renderer.setRenderTarget(target); renderer.clear(); renderer.render(space.scene, camera); renderer.setRenderTarget(null); }
      else renderer.render(space.scene, camera);
    }
    if (drawGround) {
      const k = sampleGround(Math.max(3, s));
      const low = clamp01((300 - k.cam[1]) / 280); // drift and parallax only near the ground
      const drift = Math.sin(time * 0.07) * 1.6 * low;
      camera.position.set(k.cam[0] + drift + m.x * 1.2 * low, k.cam[1] + m.y * -0.4 * low, k.cam[2]);
      look.set(k.look[0] + drift * 0.5, k.look[1], k.look[2]);
      camera.setViewOffset(width, height, 0, 0, width, height);
      camera.near = Math.max(0.1, k.cam[1] * 0.02); camera.far = k.cam[1] * 4 + 1500; camera.updateProjectionMatrix();
      camera.lookAt(look);
      ground.update(k, time, camera);
      renderer.render(ground.scene, camera);
      if (drawSpace) { fadeMat.opacity = 1 - blend; renderer.autoClear = false; renderer.render(fadeScene, fadeCam); renderer.autoClear = true; }
    }
    if (running && !reduced) raf = requestAnimationFrame(frame);
  }

  function renderOnce() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
  function start() { running = true; last = performance.now(); renderOnce(); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  const onMouse = (e) => { mouse.x = (e.clientX / window.innerWidth - 0.5) * 2; mouse.y = (e.clientY / window.innerHeight - 0.5) * 2; };
  window.addEventListener("pointermove", onMouse, { passive: true });
  const ro = new ResizeObserver(() => { resize(); if (reduced) renderOnce(); });
  ro.observe(canvas);
  resize();
  // compile the space shaders in the background (parallel compile where supported), then start drawing
  const kick = () => { if (!disposed) start(); };
  if (renderer.compileAsync) {
    camera.position.set(0, 0.12, 3.75); camera.lookAt(0, 0.12, 0);
    renderer.compileAsync(space.scene, camera).then(kick, kick);
  } else kick();

  return {
    setBoundary: (g) => { space.setBoundary(g); if (reduced) renderOnce(); },
    setRisk: (p) => { space.setRisk(p); if (reduced) renderOnce(); },
    setStage: (s) => { stage = s; if (reduced) { smoothS = s; renderOnce(); } },
    setRtl: (r) => { rtl = Boolean(r); renderOnce(); },
    setWeather: (w) => { pendingWeather = w; ground?.setWeather(w); if (reduced) renderOnce(); },
    setReduced: (r) => { reduced = r; if (!r) start(); else renderOnce(); },
    pause: stop,
    resume: () => { if (!reduced) start(); },
    dispose: () => {
      disposed = true; stop(); ro.disconnect();
      window.removeEventListener("pointermove", onMouse);
      clearTimeout(groundTimer); space.dispose(); ground?.dispose(); target?.dispose(); fadeMat.dispose(); renderer.dispose();
    },
  };
}
