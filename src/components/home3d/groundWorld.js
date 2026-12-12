// Ground half of the home-page journey: a sky with a moving sun, patchwork
// fields of wheat, mustard and sugarcane swaying in the wind, a canal and a
// tubewell, trees, and one stressed wheat field that the satellite still marks.
import * as THREE from "three";
import { cloudTexture, glowTexture, lerp } from "./geo";

// time-of-day presets; k.golden blends day → golden hour
const DAY = {
  top: new THREE.Color("#2f7fd6"), horizon: new THREE.Color("#cfe6f2"), bottom: new THREE.Color("#a9b98c"),
  sun: new THREE.Vector3(0.35, 0.72, -0.6).normalize(), sunCol: new THREE.Color("#fff6df"), light: new THREE.Color("#ffffff"), hemi: 1.15,
};
const GOLD = {
  top: new THREE.Color("#3d5f9e"), horizon: new THREE.Color("#f7c38a"), bottom: new THREE.Color("#b49565"),
  sun: new THREE.Vector3(-0.42, 0.13, -0.9).normalize(), sunCol: new THREE.Color("#ffb257"), light: new THREE.Color("#ffd2a0"), hemi: 0.95,
};

const RAIN = {
  top: new THREE.Color("#56616c"), horizon: new THREE.Color("#98a2a8"), bottom: new THREE.Color("#68705e"),
  sun: DAY.sun.clone(), sunCol: new THREE.Color("#c9d0d4"), light: new THREE.Color("#a2abb0"), hemi: 0.8,
};
const NIGHT = {
  top: new THREE.Color("#02060f"), horizon: new THREE.Color("#0f1a33"), bottom: new THREE.Color("#070b07"),
  sun: new THREE.Vector3(0.3, 0.2, -0.93).normalize(), sunCol: new THREE.Color("#a9c0ff"), light: new THREE.Color("#2c3a60"), hemi: 0.16,
};

const CROPS = {
  wheat: { ground: "#6d7f3b", blade: "#6f9a3a", tip: "#d9c36a", tipFrom: 0.78, h: 0.95, w: 0.11, dens: 1 },
  stressed: { ground: "#9b8a4c", blade: "#b39b55", tip: "#cfae62", tipFrom: 0.7, h: 0.7, w: 0.1, dens: 0.8 },
  mustard: { ground: "#6f8b36", blade: "#5e8b35", tip: "#f6d21c", tipFrom: 0.68, h: 1.05, w: 0.12, dens: 1 },
  sugarcane: { ground: "#3d6a2d", blade: "#3f7d2c", tip: "#6aa645", tipFrom: 0.85, h: 2.5, w: 0.14, dens: 0.45 },
  fallow: { ground: "#9a7752" },
};

// field layout: columns along x, rows going away from the camera (-z)
const COLS = 11, PW = 12, PD = 16, GAP = 1.2, X0 = -66;
const ROW_FRONT = [24, 2.8, -14.4, -31.6, -48.8, -66, -83.2, -100.4, -117.6, -134.8];
const CANAL_Z = 4.6; // canal runs along x between row 0 and row 1
export const STRESSED = { col: 6, row: 1 };

function plotType(c, r) {
  if (c === STRESSED.col && r === STRESSED.row) return "stressed";
  const h = Math.abs(Math.sin(c * 12.9898 + r * 78.233) * 43758.5453) % 1;
  if (h < 0.46) return "wheat";
  if (h < 0.68) return "mustard";
  if (h < 0.84) return "sugarcane";
  return "fallow";
}

// patchwork farmland as seen from high above (fills the land beyond the 3D fields)
function farmlandTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d");
  g.fillStyle = "#a88a60"; g.fillRect(0, 0, 1024, 1024);
  const pal = ["#6d7f3b", "#7a8c3f", "#5f7a34", "#8a9a3a", "#3d6a2d", "#9a7752", "#b39a62", "#6f8b36", "#557a30", "#a08a58"];
  const cols = 12, rows = 9, cw = 1024 / cols, rh = 1024 / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    // some plots split in two strips, like real Punjab / Sindh holdings
    const split = Math.random() < 0.35;
    const parts = split ? 2 : 1;
    for (let k = 0; k < parts; k++) {
      g.fillStyle = pal[(Math.random() * pal.length) | 0];
      const x = i * cw + 3, w = cw - 6;
      const y = j * rh + 3 + k * ((rh - 6) / parts), h = (rh - 6) / parts - (split ? 2 : 0);
      g.fillRect(x, y, w, h);
      g.globalAlpha = 0.18;
      for (let r = 0; r < 6; r++) { g.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#000000"; g.fillRect(x, y + (r / 6) * h, w, h / 12); }
      g.globalAlpha = 1;
    }
  }
  // a few village clusters and tree lines
  for (let v = 0; v < 6; v++) {
    const x = Math.random() * 1024, y = Math.random() * 1024;
    g.fillStyle = "#c9b48e"; g.beginPath(); g.arc(x, y, 14 + Math.random() * 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#355e2b"; for (let t = 0; t < 14; t++) { g.beginPath(); g.arc(x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 50, 3 + Math.random() * 4, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function buildGround({ mobile }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(DAY.horizon.clone(), 40, 230);
  const hemi = new THREE.HemisphereLight(0xdff1ff, 0x6b5a3a, DAY.hemi);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1.6);
  scene.add(sunLight);

  // ---------- sky dome (follows the camera) ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: DAY.top.clone() }, uHor: { value: DAY.horizon.clone() }, uBot: { value: DAY.bottom.clone() },
      uSun: { value: DAY.sun.clone() }, uSunCol: { value: DAY.sunCol.clone() }, uSunAmt: { value: 1 },
      uMoon: { value: NIGHT.sun.clone() }, uMoonAmt: { value: 0 }, uStars: { value: 0 }, uFlash: { value: 0 },
    },
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uBot; uniform vec3 uSun; uniform vec3 uSunCol;
      uniform float uSunAmt; uniform vec3 uMoon; uniform float uMoonAmt; uniform float uStars; uniform float uFlash;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){ vec3 dir = normalize(vDir); float h = dir.y;
        vec3 c = h > 0. ? mix(uHor, uTop, pow(h, .55)) : mix(uHor, uBot, pow(-h, .35));
        float d = max(dot(dir, uSun), 0.);
        c += uSunCol * (pow(d, 900.) * 3. + pow(d, 24.) * .35 + pow(d, 4.) * .12) * uSunAmt;
        float m = max(dot(dir, uMoon), 0.);
        c += vec3(.92,.95,1.) * (smoothstep(.99955, .99975, m) * 1.4 + pow(m, 60.) * .25) * uMoonAmt;
        vec3 cell = floor(dir * 320.);
        float st = step(.9975, hash(cell)) * smoothstep(.02, .25, h);
        c += vec3(.9,.93,1.) * st * uStars * (.55 + .45 * hash(cell + 7.));
        c += vec3(.75,.8,1.) * uFlash * (.4 + .6 * smoothstep(-.1, .6, h));
        gl_FragColor = vec4(c, 1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);

  // clouds
  const cloudTex = cloudTexture();
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
    const s = new THREE.Sprite(m);
    const sc = 50 + Math.random() * 70;
    s.scale.set(sc * 1.8, sc, 1);
    s.position.set(-320 + Math.random() * 640, 70 + Math.random() * 60, -380 + Math.random() * 300);
    s.userData.v = 1 + Math.random() * 2;
    scene.add(s);
    clouds.push(s);
  }

  // high clouds over the fields: the camera drops through them on the way down
  const highClouds = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.6 });
    const sp = new THREE.Sprite(m);
    const sc = 120 + Math.random() * 160;
    sp.scale.set(sc * 1.6, sc, 1);
    sp.position.set(-420 + Math.random() * 840, 260 + Math.random() * 520, -380 + Math.random() * 640);
    scene.add(sp);
    highClouds.push(sp);
  }

  // ---------- ground, road, plots ----------
  // far land: patchwork farmland reaching the horizon (and what you see when diving in from above)
  const farTex = farmlandTexture();
  const LAND = 9000;
  farTex.repeat.set(LAND / 158, LAND / 154);
  const landMat = new THREE.MeshLambertMaterial({ map: farTex, color: "#ffffff" });
  const land = new THREE.Mesh(new THREE.PlaneGeometry(LAND, LAND), landMat);
  land.rotation.x = -Math.PI / 2; land.position.y = -0.06;
  scene.add(land);
  // plain soil under the 3D fields, so the bunds between plots read as earth
  const groundMat = new THREE.MeshLambertMaterial({ color: "#a88a60" });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(262, 345), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -139);
  scene.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(LAND, 4), new THREE.MeshLambertMaterial({ color: "#c2a77c" }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, 28.5);
  scene.add(road);

  const plotGeo = new THREE.PlaneGeometry(PW, PD);
  plotGeo.rotateX(-Math.PI / 2);
  const plotMats = {};
  const plots = [];
  for (let r = 0; r < ROW_FRONT.length; r++) for (let c = 0; c < COLS; c++) {
    const type = plotType(c, r);
    const cx = X0 + c * (PW + GAP), cz = ROW_FRONT[r] - PD / 2;
    const key = type;
    plotMats[key] ||= new THREE.MeshLambertMaterial({ color: CROPS[type].ground });
    const m = new THREE.Mesh(plotGeo, plotMats[key]);
    m.position.set(cx, 0.03, cz);
    scene.add(m);
    plots.push({ c, r, type, cx, cz });
  }
  // far plots beyond the grid so the patchwork reaches the horizon
  const farGeo = new THREE.PlaneGeometry(PW, PD); farGeo.rotateX(-Math.PI / 2);
  for (let r = 0; r < 8; r++) for (let c = -4; c < COLS + 4; c++) {
    if (r < 0) continue;
    const type = plotType(c + 31, r + 17);
    plotMats[type] ||= new THREE.MeshLambertMaterial({ color: CROPS[type].ground });
    const m = new THREE.Mesh(farGeo, plotMats[type]);
    m.position.set(X0 + c * (PW + GAP), 0.025, ROW_FRONT[ROW_FRONT.length - 1] - (r + 1) * (PD + GAP) - PD / 2);
    scene.add(m);
  }
  for (let r = 0; r < ROW_FRONT.length; r++) for (const side of [-1, 1]) for (let c = 1; c <= 4; c++) {
    const type = plotType(c * 7 + side, r * 5);
    plotMats[type] ||= new THREE.MeshLambertMaterial({ color: CROPS[type].ground });
    const m = new THREE.Mesh(farGeo, plotMats[type]);
    m.position.set(side < 0 ? X0 - c * (PW + GAP) : X0 + (COLS - 1 + c) * (PW + GAP), 0.025, ROW_FRONT[r] - PD / 2);
    scene.add(m);
  }

  // ---------- canal with moving water ----------
  const canalMat = new THREE.ShaderMaterial({
    fog: true, transparent: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uSky: { value: DAY.horizon.clone() } }]),
    vertexShader: `varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform vec3 uSky;
      #include <fog_pars_fragment>
      void main(){ float w = sin(vUv.x * 900. - uT * 3. + sin(vUv.y * 12.) * 2.) * .5 + .5;
        float edge = smoothstep(0., .2, vUv.y) * smoothstep(1., .8, vUv.y);
        vec3 c = mix(vec3(.18,.38,.46), uSky * .9, .25 + w * .25) * (.75 + .25 * edge);
        gl_FragColor = vec4(c, 1.);
      #include <fog_fragment>
      }`,
  });
  const canal = new THREE.Mesh(new THREE.PlaneGeometry(LAND, 1.6), canalMat);
  canal.rotation.x = -Math.PI / 2; canal.position.set(0, 0.04, CANAL_Z);
  scene.add(canal);
  for (const dz of [-1.15, 1.15]) {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(LAND, 0.25, 0.6), new THREE.MeshLambertMaterial({ color: "#b39468" }));
    bank.position.set(0, 0.12, CANAL_Z + dz); scene.add(bank);
  }

  // ---------- tubewell house ----------
  const tw = new THREE.Group();
  const wall = new THREE.MeshLambertMaterial({ color: "#e8e1d2" });
  const roofM = new THREE.MeshLambertMaterial({ color: "#7a6a58" });
  const house = new THREE.Mesh(new THREE.BoxGeometry(3, 2.3, 2.4), wall); house.position.y = 1.15; tw.add(house);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 2.8), roofM); roof.position.y = 2.4; tw.add(roof);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.5), new THREE.MeshLambertMaterial({ color: "#4f6b8a" })); door.position.set(0.6, 0.75, 1.21); tw.add(door);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 12), new THREE.MeshLambertMaterial({ color: "#6b7280" }));
  pipe.rotation.x = Math.PI / 2; pipe.position.set(-0.6, 0.55, -1.6); tw.add(pipe);
  const water = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.22), new THREE.MeshBasicMaterial({ color: "#9fd4f0", transparent: true, opacity: 0.8 }));
  water.position.set(-0.6, 0.3, -2.4); tw.add(water);
  tw.position.set(-14, 0, CANAL_Z + 3.0);
  scene.add(tw);

  // ---------- trees ----------
  const treeN = mobile ? 70 : 140;
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: "#3f6b2e", flatShading: true }), treeN);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1, 6), new THREE.MeshLambertMaterial({ color: "#6b4f35" }), treeN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const tc = new THREE.Color();
  for (let i = 0; i < treeN; i++) {
    let x, z;
    if (i < treeN * 0.35) { x = -120 + (i / (treeN * 0.35)) * 240 + Math.random() * 3; z = 32 + Math.random() * 3; }      // along the road
    else if (i < treeN * 0.7) { x = -200 + Math.random() * 400; z = -190 - Math.random() * 40; }                            // far tree line
    else { x = (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 60); z = 20 - Math.random() * 180; }                 // sides
    const hgt = 3 + Math.random() * 3.5, rad = 1.6 + Math.random() * 1.6;
    m4.compose(v.set(x, hgt * 0.5, z), q.identity(), s.set(1, hgt, 1)); trunk.setMatrixAt(i, m4);
    m4.compose(v.set(x, hgt + rad * 0.6, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6), s.set(rad, rad * (0.85 + Math.random() * 0.35), rad)); canopy.setMatrixAt(i, m4);
    canopy.setColorAt(i, tc.set("#3f6b2e").offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.1));
  }
  scene.add(canopy, trunk);

  // ---------- crops: instanced blades that sway in the wind ----------
  const bladeGeo = new THREE.PlaneGeometry(1, 1, 1, 4);
  bladeGeo.translate(0, 0.5, 0);
  const count = mobile ? 14000 : 40000;
  const aColor = new Float32Array(count * 3), aTip = new Float32Array(count * 3), aPhase = new Float32Array(count), aShape = new Float32Array(count * 3);
  const bladeMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uWind: { value: 1 }, uLight: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: DAY.sun.clone() } }]),
    vertexShader: `attribute vec3 aColor; attribute vec3 aTip; attribute float aPhase; attribute vec3 aShape;
      uniform float uT; uniform float uWind; varying vec3 vColor; varying vec3 vTip; varying float vH; varying float vTipFrom; varying float vShade;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position; float h = p.y;
        p.x *= aShape.y * (1. - h * .8);      // width, narrowing to the tip
        p.y *= aShape.x;                       // height
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.);
        float gust = sin(uT * .55 + wp.x * .045 - wp.z * .03) * .5 + .5;
        float sway = sin(uT * 1.9 + aPhase + wp.x * .35 + wp.z * .22) * (.35 + .65 * gust);
        float bend = h * h * aShape.x;
        wp.x += sway * uWind * bend * .28; wp.z += (sway * .4 - .15 * gust) * uWind * bend * .2; wp.y -= abs(sway) * bend * .04;
        vColor = aColor; vTip = aTip; vH = h; vTipFrom = aShape.z; vShade = .78 + .22 * sin(aPhase * 3.1);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uLight; varying vec3 vColor; varying vec3 vTip; varying float vH; varying float vTipFrom; varying float vShade;
      #include <fog_pars_fragment>
      void main(){
        vec3 c = mix(vColor * .42, vColor * 1.08, smoothstep(0., .8, vH));
        c = mix(c, vTip, smoothstep(vTipFrom, min(1., vTipFrom + .12), vH));
        c *= uLight * vShade;
        gl_FragColor = vec4(c, 1.);
        #include <fog_fragment>
      }`,
  });
  const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, count);
  blades.frustumCulled = false;
  const nearPlots = plots.filter((p) => p.type !== "fallow" && p.cz > -75 && Math.abs(p.cx) < 50);
  const col = new THREE.Color(), tip = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  let n = 0, guard = 0;
  while (n < count && guard < count * 12) {
    guard++;
    const p = nearPlots[(Math.random() * nearPlots.length) | 0];
    const cr = CROPS[p.type];
    // denser close to where the camera flies (x≈0, z≈0)
    const x = p.cx + (Math.random() - 0.5) * (PW - 0.6), z = p.cz + (Math.random() - 0.5) * (PD - 0.6);
    const dist = Math.hypot(x - 2, z - 4);
    if (Math.random() > cr.dens * Math.exp(-dist / 38)) continue;
    const hj = cr.h * (0.8 + Math.random() * 0.4);
    m4.compose(v.set(x, 0.03, z), q.setFromAxisAngle(up, Math.random() * Math.PI), s.set(1, 1, 1));
    blades.setMatrixAt(n, m4);
    col.set(cr.blade).offsetHSL((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.08);
    tip.set(cr.tip).offsetHSL((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.06);
    aColor.set([col.r, col.g, col.b], n * 3);
    aTip.set([tip.r, tip.g, tip.b], n * 3);
    aShape.set([hj, cr.w * (0.8 + Math.random() * 0.4), cr.tipFrom], n * 3);
    aPhase[n] = Math.random() * 6.283;
    n++;
  }
  blades.count = n;
  bladeGeo.setAttribute("aColor", new THREE.InstancedBufferAttribute(aColor, 3));
  bladeGeo.setAttribute("aTip", new THREE.InstancedBufferAttribute(aTip, 3));
  bladeGeo.setAttribute("aShape", new THREE.InstancedBufferAttribute(aShape, 3));
  bladeGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(aPhase, 1));
  scene.add(blades);

  // ---------- satellite marker over the stressed field ----------
  const st = plots.find((p) => p.type === "stressed");
  const markerMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      void main(){ float a = (1. - vUv.y) * .32 * (.7 + .3 * sin(vUv.y * 60. - uT * 5.)); gl_FragColor = vec4(1., .75, .25, a * uA); }`,
  });
  const markerBeam = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.5, 90, 40, 1, true), markerMat);
  markerBeam.position.set(st.cx, 45, st.cz);
  scene.add(markerBeam);
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      void main(){ float d = length(vUv - .5) * 2.; float t = fract(uT * .4);
        float r = smoothstep(.05, .0, abs(d - t)) * (1. - t) + smoothstep(.03, .0, abs(d - .92)) * .5;
        gl_FragColor = vec4(1., .78, .3, r * uA * step(d, 1.)); }`,
  });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.set(st.cx, 1.4, st.cz);
  scene.add(ring);

  // ---------- pollen / dust in the sunlight ----------
  const dustN = mobile ? 250 : 600;
  const dp = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) dp.set([-40 + Math.random() * 80, 0.5 + Math.random() * 7, -50 + Math.random() * 80], i * 3);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  const glow = glowTexture();
  const dph = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) dph[i] = Math.random() * 6.283;
  dustGeo.setAttribute("aPhase", new THREE.BufferAttribute(dph, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uNight: { value: 0 }, uDay: { value: 1 }, uScale: { value: 300 } },
    vertexShader: `attribute float aPhase; uniform float uT; uniform float uNight; uniform float uScale; varying float vA; varying float vPhase;
      void main(){ vec3 p = position; p.y += sin(uT * .6 + aPhase) * .4 * uNight; p.x += cos(uT * .4 + aPhase * 1.3) * .5 * uNight;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; vPhase = aPhase;
        gl_PointSize = mix(.16, .3, uNight) * uScale / max(.5, -mv.z); }`,
    fragmentShader: `uniform float uT; uniform float uNight; uniform float uDay; varying float vPhase;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., 0., d);
        float blink = pow(.5 + .5 * sin(uT * 2.6 + vPhase * 3.), 4.);
        vec3 col = mix(vec3(1., .94, .75), vec3(.75, 1., .35), uNight);
        float alpha = a * (.32 * uDay + uNight * blink * 1.2);
        gl_FragColor = vec4(col, alpha); }`,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // ---------- weather: rain streaks, lightning, night window light ----------
  const rainN = mobile ? 1800 : 4500;
  const rp = new Float32Array(rainN * 6), rseed = [];
  for (let i = 0; i < rainN; i++) rseed.push([Math.random() * 70 - 35, Math.random() * 30, Math.random() * 60 - 45, 18 + Math.random() * 10]);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xc9d6e0, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);
  const windowMat = new THREE.MeshBasicMaterial({ color: "#3a3a34" });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), windowMat);
  win.position.set(-0.7, 1.4, 1.21); tw.add(win);
  const lamp = new THREE.PointLight(0xffc870, 0, 30, 1.6);
  lamp.position.set(-0.5, 2.0, 2.2); tw.add(lamp);
  const baseColors = new Map();
  [...Object.values(plotMats), groundMat, landMat, road.material, canopy.material].forEach((m) => baseColors.set(m, m.color.clone()));

  const weather = { rain: 0, night: 0, tRain: 0, tNight: 0, flash: 0, lastT: 0 };
  function setWeather(mode) {
    weather.tRain = mode === "rain" ? 1 : 0;
    weather.tNight = mode === "night" ? 1 : 0;
  }

  // ---------- per-frame ----------
  const tmpC = new THREE.Color();
  const P = { top: new THREE.Color(), horizon: new THREE.Color(), bottom: new THREE.Color(), sun: new THREE.Vector3(), sunCol: new THREE.Color(), light: new THREE.Color(), hemi: 1 };
  function mixPreset(out, a, t) {
    out.top.lerp(a.top, t); out.horizon.lerp(a.horizon, t); out.bottom.lerp(a.bottom, t);
    out.sunCol.lerp(a.sunCol, t); out.light.lerp(a.light, t); out.hemi = lerp(out.hemi, a.hemi, t);
  }
  function update(k, time, camera) {
    const dt = Math.max(0, Math.min(0.1, time - weather.lastT)); weather.lastT = time;
    const ease = dt > 0 ? Math.min(1, dt * 1.4) : 1;
    weather.rain += (weather.tRain - weather.rain) * ease;
    weather.night += (weather.tNight - weather.night) * ease;
    const g = k.golden;
    const r = weather.rain * (1 - g), nt = weather.night * (1 - g);

    P.top.copy(DAY.top); P.horizon.copy(DAY.horizon); P.bottom.copy(DAY.bottom); P.sunCol.copy(DAY.sunCol); P.light.copy(DAY.light); P.hemi = DAY.hemi;
    mixPreset(P, GOLD, g); mixPreset(P, RAIN, r); mixPreset(P, NIGHT, nt);
    P.sun.copy(DAY.sun).lerp(GOLD.sun, g).normalize();

    // lightning in heavy rain
    if (r > 0.6 && Math.random() < dt * 0.35) weather.flash = 1;
    weather.flash *= Math.pow(0.02, dt);
    const fl = weather.flash * (Math.random() < 0.7 ? 1 : 0.4) * r;

    const u = skyMat.uniforms;
    u.uTop.value.copy(P.top); u.uHor.value.copy(P.horizon); u.uBot.value.copy(P.bottom);
    u.uSun.value.copy(P.sun); u.uSunCol.value.copy(P.sunCol);
    u.uSunAmt.value = (1 - r * 0.95) * (1 - nt);
    u.uMoonAmt.value = nt * (1 - r * 0.85); u.uStars.value = nt * (1 - r * 0.9); u.uFlash.value = fl;
    scene.fog.color.copy(P.horizon);
    const alt = Math.max(1, camera.position.y);
    scene.fog.near = Math.max(lerp(lerp(40, 12, r), 25, nt * (1 - r)), alt * 0.9);
    scene.fog.far = Math.max(lerp(lerp(230, 115, r), 170, nt * (1 - r)), alt * 5);
    canalMat.uniforms.fogColor.value.copy(scene.fog.color);
    bladeMat.uniforms.fogColor.value.copy(scene.fog.color);
    canalMat.uniforms.uSky.value.copy(P.horizon);
    // the key light is the sun by day and the moon by night
    sunLight.position.copy(nt > 0.5 ? NIGHT.sun : P.sun).multiplyScalar(100);
    sunLight.color.copy(DAY.light).lerp(GOLD.light, g).lerp(RAIN.light, r).lerp(NIGHT.light, nt);
    sunLight.intensity = lerp(lerp(lerp(1.6, 1.25, g), 0.45, r), 0.28, nt) + fl * 3;
    hemi.intensity = P.hemi + fl * 1.2;
    bladeMat.uniforms.uLight.value.copy(P.light).multiplyScalar(1 + fl * 0.8);
    bladeMat.uniforms.uT.value = time;
    bladeMat.uniforms.uWind.value = (0.8 + 0.4 * Math.sin(time * 0.13)) * (1 + r * 0.9);
    // wet, darker ground in rain; dim at night
    const dim = (1 - 0.28 * r) * lerp(1, 0.2, nt) * (1 + fl * 0.6);
    baseColors.forEach((c, m) => m.color.copy(c).multiplyScalar(dim));
    canalMat.uniforms.uT.value = time;
    markerMat.uniforms.uT.value = time; ringMat.uniforms.uT.value = time;
    markerMat.uniforms.uA.value = k.marker; ringMat.uniforms.uA.value = k.marker;
    sky.position.copy(camera.position);
    const cloudCol = tmpC.set("#ffffff").lerp(new THREE.Color("#ffd6a8"), g).lerp(new THREE.Color("#7c858c"), r).lerp(new THREE.Color("#1c2640"), nt);
    clouds.forEach((c) => {
      c.position.x += c.userData.v * 0.016 * (1 + r * 2);
      if (c.position.x > 340) c.position.x = -340;
      c.material.color.copy(cloudCol);
      c.material.opacity = lerp(0.85, 0.98, r);
    });
    highClouds.forEach((c) => {
      c.material.color.copy(cloudCol);
      // fade out as the camera gets close so it never fills the screen with a flat sprite
      const d = c.position.distanceTo(camera.position);
      c.material.opacity = 0.6 * Math.min(1, Math.max(0, (d - 60) / 220));
    });
    // rain streaks follow the camera
    rainMat.opacity = 0.5 * r;
    rain.visible = r > 0.02;
    if (rain.visible) {
      const pos = rainGeo.attributes.position.array, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      for (let i = 0; i < rainN; i++) {
        const q = rseed[i];
        q[1] -= q[3] * dt;
        if (q[1] < -2) q[1] = 28;
        const x = cx + q[0], y = cy - 6 + q[1], z = cz + q[2];
        pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x + 0.08; pos[i * 6 + 4] = y + 0.9; pos[i * 6 + 5] = z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    // tubewell house window and lamp at night
    windowMat.color.set("#3a3a34").lerp(new THREE.Color("#ffd27a"), nt);
    lamp.intensity = nt * 9;
    dustMat.uniforms.uT.value = time;
    dustMat.uniforms.uNight.value = nt;
    dustMat.uniforms.uDay.value = (1 - r) * (1 - nt) * (0.6 + 0.6 * g);
    dustMat.uniforms.uScale.value = 300;
    dust.rotation.y = Math.sin(time * 0.05) * 0.1;
  }

  function dispose() {
    scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose()); });
    cloudTex.dispose(); glow.dispose(); farTex.dispose();
  }
  return { scene, update, dispose, setWeather, stressedAt: new THREE.Vector3(st.cx, 0, st.cz) };
}
