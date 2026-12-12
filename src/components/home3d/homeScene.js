// ============================================================
// AgriWatch home page — 3D background (three.js, no React).
// A night-side Earth that turns to Pakistan and zooms in as the
// page scrolls. Real data on it:
//   * district outlines from src/assets/pakistan-districts.geo.json
//   * one glowing column per modelled district, at its real lat/lon,
//     coloured and sized by this month's drought probability
//     (FastAPI /map/rainfall_drought joined to /locations)
// Plus a satellite with a scan beam, a scan ripple over Pakistan,
// stars and rain. setStage(s) takes a fractional section index.
// ============================================================
import * as THREE from "three";

const DEG = Math.PI / 180;
const PK = { lat: 30.2, lon: 69.4 };            // centre of Pakistan for the camera
const BBOX = { w: 60.8, e: 77.9, s: 23.6, n: 37.1 };

export function latLonToVec3(lat, lon, r = 1) {
  const la = lat * DEG, lo = lon * DEG;
  return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
}

import { RISK_COLORS, riskGroup } from "./riskScale";
export { RISK_COLORS, riskGroup };

// camera / globe keyframes per page section
//  d: camera distance, x/y: where the globe sits on screen (fraction of width/height from centre), lock: 0 free spin .. 1 Pakistan facing,
//  cols: column height 0..1, rain: 0..1, sat: satellite visibility, ripple: scan ripple strength
const STAGES = [
  { d: 3.5, x: 0.2, y: 0.0, lock: 0.0, cols: 0.25, rain: 0.0, sat: 0.7, ripple: 0.3 },     // hero
  { d: 3.1, x: -0.2, y: 0.0, lock: 0.75, cols: 0.3, rain: 0.0, sat: 0.4, ripple: 0.2 },    // problem
  { d: 2.45, x: 0.2, y: 0.0, lock: 1.0, cols: 0.45, rain: 0.0, sat: 1.0, ripple: 1.0 },    // satellites
  { d: 1.85, x: 0.2, y: 0.0, lock: 1.0, cols: 1.0, rain: 0.15, sat: 0.0, ripple: 0.4 },   // forecast
  { d: 2.2, x: -0.2, y: 0.0, lock: 1.0, cols: 0.8, rain: 1.0, sat: 0.0, ripple: 0.2 },     // farmers
  { d: 3.9, x: 0.0, y: -0.12, lock: 0.6, cols: 0.5, rain: 0.25, sat: 0.7, ripple: 0.3 },   // closing
];
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
function stageAt(s) {
  const i = Math.max(0, Math.min(STAGES.length - 1, Math.floor(s)));
  const j = Math.min(STAGES.length - 1, i + 1);
  const t = ease(Math.max(0, Math.min(1, s - i)));
  const a = STAGES[i], b = STAGES[j];
  const out = {};
  for (const k of Object.keys(a)) out[k] = lerp(a[k], b[k], t);
  return out;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function polygonsOf(geo) {
  const polys = [];
  for (const f of geo.features || []) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === "Polygon") polys.push(g.coordinates);
    else if (g.type === "MultiPolygon") g.coordinates.forEach((p) => polys.push(p));
  }
  return polys.map((rings) => {
    let w = 180, e = -180, s = 90, n = -90;
    rings[0].forEach(([x, y]) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); });
    return { rings, w, e, s, n };
  });
}
function insidePakistan(polys, lon, lat) {
  for (const p of polys) {
    if (lon < p.w || lon > p.e || lat < p.s || lat > p.n) continue;
    if (pointInRing(lon, lat, p.rings[0]) && !p.rings.slice(1).some((h) => pointInRing(lon, lat, h))) return true;
  }
  return false;
}

// soft round sprite for points
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,.85)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createHomeScene(canvas, { reduced = false, mobile = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  camera.position.set(0, 0, 3.4);
  scene.add(camera);
  const glow = glowTexture();

  scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x0b1f12, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 2, 4);
  scene.add(sun);

  // ---------- stars ----------
  const starCount = mobile ? 900 : 2200;
  const sp = new Float32Array(starCount * 3);
  const sc = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 22);
    sp.set([v.x, v.y, v.z], i * 3);
    const warm = Math.random() < 0.15;
    const b = 0.55 + Math.random() * 0.45;
    sc.set(warm ? [b, b * 0.9, b * 0.7] : [b * 0.85, b * 0.95, b], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.09, map: glow, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.85 }));
  scene.add(stars);

  // ---------- globe hierarchy: root (screen shift) > tilt (x) > spin (y) ----------
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  scene.add(root);
  root.add(tilt);
  tilt.add(spin);
  const pkSpin = -(PK.lon + 90) * DEG;
  const pkTilt = PK.lat * DEG;

  // ocean / land shell with lat-lon grid and rim light
  const globeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vView; varying vec2 vUv;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position,1.); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vView; varying vec2 vUv; uniform float uTime;
      void main(){
        float fres = pow(1. - max(dot(vN, vView), 0.), 2.6);
        vec3 base = mix(vec3(.015,.05,.06), vec3(.02,.09,.07), vUv.y);
        float gx = abs(fract(vUv.x * 36.) - .5), gy = abs(fract(vUv.y * 18.) - .5);
        float grid = smoothstep(.485, .5, max(gx, gy)) * .22;
        float scan = smoothstep(.0, .02, abs(fract(vUv.y * 1. - uTime * .03) - .5) - .47) * .0;
        vec3 col = base + vec3(.18,.42,.25) * grid + vec3(.35,.75,.45) * fres * .45 + scan;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(1, mobile ? 64 : 96, mobile ? 48 : 72), globeMat));

  // atmosphere
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 64, 48),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec3 vN; void main(){ float i = pow(.72 - dot(vN, vec3(0,0,1.)), 3.2); gl_FragColor = vec4(.32,.85,.5,1.) * i * .7; }`,
    }),
  );
  root.add(atmo);

  // faint dots all over the globe (texture of "measurement everywhere")
  const fibN = mobile ? 3500 : 7000;
  const fp = new Float32Array(fibN * 3);
  for (let i = 0; i < fibN; i++) {
    const y = 1 - (i / (fibN - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * Math.PI * (3 - Math.sqrt(5));
    fp.set([Math.cos(th) * r * 1.002, y * 1.002, Math.sin(th) * r * 1.002], i * 3);
  }
  const fibGeo = new THREE.BufferGeometry();
  fibGeo.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  spin.add(new THREE.Points(fibGeo, new THREE.PointsMaterial({ size: 0.006, color: 0x3f8f5c, transparent: true, opacity: 0.55, depthWrite: false })));

  // Pakistan group (outlines + lit land + columns + ripple) lives on the spin group
  const pk = new THREE.Group();
  spin.add(pk);
  let outline = null, land = null, columns = null, colData = [];
  const outlineMat = new THREE.LineBasicMaterial({ color: 0x9be37a, transparent: true, opacity: 0.55, depthWrite: false });
  const landMat = new THREE.PointsMaterial({ size: mobile ? 0.011 : 0.009, map: glow, color: 0x7fd17a, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });

  // scan ripple on the surface at Pakistan
  const rippleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      void main(){ float d = length(vUv - .5) * 2.; float t = fract(uT * .35);
        float ring = smoothstep(.06, .0, abs(d - t)) * (1. - t);
        float ring2 = smoothstep(.04, .0, abs(d - fract(t + .5))) * (1. - fract(t + .5));
        gl_FragColor = vec4(.55,1.,.6, (ring + ring2 * .6) * uA * step(d, 1.)); }`,
  });
  const ripple = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), rippleMat);
  const pkCenter = latLonToVec3(PK.lat, PK.lon, 1.006);
  ripple.position.copy(pkCenter);
  ripple.lookAt(pkCenter.clone().multiplyScalar(2));
  pk.add(ripple);

  // ---------- satellite with scan beam ----------
  const sat = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd9dde3, metalness: 0.75, roughness: 0.3 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.4, roughness: 0.35, emissive: 0x0b2a7a, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.09), bodyMat);
  sat.add(body);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.02, 16), bodyMat);
  dish.rotation.x = Math.PI / 2; dish.position.z = -0.055;
  sat.add(dish);
  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.006), bodyMat);
    arm.position.x = sgn * 0.055; sat.add(arm);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.055), panelMat);
    panel.position.x = sgn * 0.16; panel.rotation.x = -Math.PI / 2;
    sat.add(panel);
  }
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      void main(){ float bands = .55 + .45 * sin(vUv.y * 40. + uT * 6.);
        gl_FragColor = vec4(.45,.95,.6, (1. - vUv.y) * .0 + vUv.y * .28 * bands * uA); }`,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1, 40, 1, true), beamMat);
  beam.rotation.x = Math.PI / 2; // tip at the satellite, opening toward the Earth (-z of sat)
  beam.position.z = -0.5;
  const beamHolder = new THREE.Group();
  beamHolder.add(beam);
  sat.add(beamHolder);
  root.add(sat);

  // ---------- rain (camera space) ----------
  const rainN = mobile ? 500 : 1100;
  const rp = new Float32Array(rainN * 6);
  const rainSeed = [];
  for (let i = 0; i < rainN; i++) {
    const x = (Math.random() - 0.5) * 4, y = (Math.random() - 0.5) * 3, z = -0.6 - Math.random() * 2.4;
    rainSeed.push({ x, y, z, v: 0.9 + Math.random() * 0.9 });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x9fd7ff, transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  camera.add(rain);

  // ---------- state ----------
  let stage = 0, stageSmooth = 0;
  const view = { x: STAGES[0].x, y: 0 };
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  let width = 1, height = 1, raf = 0, running = true, last = performance.now(), time = 0, disposed = false;

  function setBoundary(geo) {
    const polys = polygonsOf(geo);
    // outlines
    const seg = [];
    for (const p of polys) for (const ring of p.rings) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = latLonToVec3(ring[i][1], ring[i][0], 1.0035), b = latLonToVec3(ring[i + 1][1], ring[i + 1][0], 1.0035);
        seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    const og = new THREE.BufferGeometry();
    og.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
    outline = new THREE.LineSegments(og, outlineMat);
    pk.add(outline);
    // lit land dots inside Pakistan
    const step = mobile ? 0.26 : 0.19, lp = [];
    for (let lat = BBOX.s; lat <= BBOX.n; lat += step) {
      for (let lon = BBOX.w; lon <= BBOX.e; lon += step) {
        const jl = lon + (Math.random() - 0.5) * step * 0.6, ja = lat + (Math.random() - 0.5) * step * 0.6;
        if (insidePakistan(polys, jl, ja)) { const v = latLonToVec3(ja, jl, 1.004); lp.push(v.x, v.y, v.z); }
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
    land = new THREE.Points(lg, landMat);
    pk.add(land);
  }

  // points: [{lat, lon, p}] → one column each
  function setRisk(points) {
    if (columns) { pk.remove(columns); columns.geometry.dispose(); columns.material.dispose(); }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0); // grow from the base
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, toneMapped: false });
    columns = new THREE.InstancedMesh(geo, mat, points.length);
    const color = new THREE.Color();
    colData = points.map((pt, i) => {
      const g = riskGroup(pt.p);
      color.set(RISK_COLORS[g]);
      columns.setColorAt(i, color);
      const n = latLonToVec3(pt.lat, pt.lon, 1).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      return { pos: n.clone().multiplyScalar(1.004), q, h: 0.015 + Math.max(0, pt.p || 0) * 0.17, phase: Math.random() * Math.PI * 2, g };
    });
    columns.instanceColor.needsUpdate = true;
    pk.add(columns);
  }

  // placeholder columns until the API answers: real district centres, neutral height
  const m4 = new THREE.Matrix4(), sv = new THREE.Vector3();
  function updateColumns(grow) {
    if (!columns) return;
    colData.forEach((c, i) => {
      const pulse = c.g >= 2 ? 1 + 0.12 * Math.sin(time * 3 + c.phase) : 1;
      const w = c.g >= 2 ? 0.0055 : 0.0042;
      sv.set(w, Math.max(0.0001, c.h * grow * pulse), w);
      m4.compose(c.pos, c.q, sv);
      columns.setMatrixAt(i, m4);
    });
    columns.instanceMatrix.needsUpdate = true;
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
    stageSmooth += (stage - stageSmooth) * (reduced ? 1 : Math.min(1, dt * 3.2));
    const k = stageAt(stageSmooth);
    const narrow = width < 900;

    // globe placement: shift the camera's view frame so the globe (and Pakistan on it)
    // sits left or right of the text without ever leaving the screen
    const xShift = narrow ? 0 : k.x;
    const yShift = narrow ? (stageSmooth < 0.6 ? 0.2 : 0.06) : k.y;
    view.x += (xShift - view.x) * Math.min(1, dt * 4);
    view.y += (yShift - view.y) * Math.min(1, dt * 4);
    camera.setViewOffset(width, height, -view.x * width, view.y * height, width, height);
    const dist = narrow ? k.d * 1.3 : k.d;
    camera.position.z += (dist - camera.position.z) * Math.min(1, dt * 3);

    // rotation: free drift → locked on Pakistan, plus mouse parallax
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 2.5);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 2.5);
    const drift = Math.sin(time * 0.12) * 1.25 + time * 0.0;
    spin.rotation.y = pkSpin + drift * (1 - k.lock) + mouse.sx * 0.18;
    tilt.rotation.x = lerp(0.18, pkTilt, k.lock) + mouse.sy * 0.1;
    tilt.rotation.z = -0.08 * (1 - k.lock);

    // Pakistan layers
    outlineMat.opacity = 0.35 + 0.35 * k.lock;
    landMat.opacity = 0.45 + 0.4 * k.lock;
    rippleMat.uniforms.uT.value = time;
    rippleMat.uniforms.uA.value = k.ripple;
    updateColumns(k.cols);
    globeMat.uniforms.uTime.value = time;

    // near-polar orbit (like Terra/Aqua carrying MODIS): passes over and under the globe,
    // staying in front of it so it never crosses the text column
    const orbitR = 1.42;
    const a = time * 0.32 + 0.9;
    sat.position.set(Math.sin(a) * 0.28, Math.cos(a) * orbitR, 0.35 + Math.abs(Math.sin(a)) * 0.5);
    sat.lookAt(root.position);
    sat.rotateY(Math.PI); // dish (-z) faces the Earth
    const satVis = k.sat;
    // hide it when the camera flies in close, so it never fills the screen
    sat.visible = satVis > 0.05 && camera.position.z - sat.position.z > 1.45;
    sat.scale.setScalar(0.6 + 0.4 * satVis);
    beamMat.uniforms.uT.value = time;
    beamMat.uniforms.uA.value = satVis;
    beam.scale.set(1, sat.position.distanceTo(root.position) - 0.95, 1);
    beam.position.z = -beam.scale.y / 2;

    // rain in front of the camera
    rainMat.opacity = 0.42 * k.rain;
    rain.visible = k.rain > 0.02;
    if (rain.visible) {
      const pos = rainGeo.attributes.position.array;
      for (let i = 0; i < rainN; i++) {
        const r = rainSeed[i];
        r.y -= r.v * dt * 1.6;
        if (r.y < -1.6) r.y = 1.6;
        pos[i * 6] = r.x; pos[i * 6 + 1] = r.y; pos[i * 6 + 2] = r.z;
        pos[i * 6 + 3] = r.x - 0.012; pos[i * 6 + 4] = r.y - 0.07; pos[i * 6 + 5] = r.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    stars.rotation.y = time * 0.004 + mouse.sx * 0.03;
    stars.rotation.x = mouse.sy * 0.02;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (running && !reduced) raf = requestAnimationFrame(frame);
  }

  function renderOnce() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
  function start() { if (!running) { running = true; last = performance.now(); } renderOnce(); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  const onMouse = (e) => { mouse.x = (e.clientX / window.innerWidth - 0.5) * 2; mouse.y = (e.clientY / window.innerHeight - 0.5) * 2; };
  window.addEventListener("pointermove", onMouse, { passive: true });
  const ro = new ResizeObserver(() => { resize(); if (reduced) renderOnce(); });
  ro.observe(canvas);
  resize();
  start();

  return {
    setBoundary: (g) => { setBoundary(g); if (reduced) renderOnce(); },
    setRisk: (p) => { setRisk(p); if (reduced) renderOnce(); },
    setStage: (s) => { stage = s; if (reduced) { stageSmooth = s; renderOnce(); } },
    setReduced: (r) => { reduced = r; if (!r) start(); else renderOnce(); },
    pause: stop,
    resume: () => { if (!reduced) start(); },
    dispose: () => {
      disposed = true; stop(); ro.disconnect();
      window.removeEventListener("pointermove", onMouse);
      scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose()); });
      glow.dispose(); renderer.dispose();
    },
  };
}
