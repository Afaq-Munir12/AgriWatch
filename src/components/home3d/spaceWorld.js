// Space half of the home-page journey: stars, the Earth turned to Pakistan,
// a detailed satellite with a scan beam, and the district drought columns.
import * as THREE from "three";
import {
  DEG, PK, latLonToVec3, polygonsOf, glowTexture, panelTexture,
} from "./geo";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildEarthTextures } from "./earthTextures";
import { RISK_COLORS, riskGroup } from "./riskScale";

// crinkled foil bump so the gold / silver insulation catches light like the real thing
function crinkleTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, l = 6 + Math.random() * 26, a = Math.random() * Math.PI;
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${0.08 + Math.random() * 0.22})`;
    g.lineWidth = 0.6 + Math.random() * 1.8;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildSatellite() {
  const sat = new THREE.Group();
  const crinkle = crinkleTexture();
  const panels = panelTexture();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a63e, metalness: 1, roughness: 0.32, bumpMap: crinkle, bumpScale: 1.2 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 1, roughness: 0.28, bumpMap: crinkle, bumpScale: 1.2 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f2f0, metalness: 0.05, roughness: 0.55 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 0.9, roughness: 0.35 });
  const black = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.4, roughness: 0.45 });
  const cells = new THREE.MeshStandardMaterial({ map: panels, color: 0xffffff, metalness: 0.2, roughness: 0.3, emissive: 0xffffff, emissiveMap: panels, emissiveIntensity: 0.5, side: THREE.DoubleSide });
  const cellBack = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.7, roughness: 0.5 });

  // bus: gold upper section, silver lower section (−z faces the Earth)
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.14), gold);
  upper.position.z = 0.05; sat.add(upper);
  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.175, 0.11), silver);
  lower.position.z = -0.075; sat.add(lower);
  // white radiator panels on two sides
  for (const sgn of [-1, 1]) {
    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.15, 0.2), white);
    rad.position.set(0, sgn * 0.0895, 0); rad.rotation.z = Math.PI / 2; sat.add(rad);
  }
  // Earth-facing instruments
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), black);
  scanner.position.set(0.035, 0.02, -0.155); sat.add(scanner);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 28), alu);
  lens.rotation.x = Math.PI / 2; lens.position.set(-0.035, -0.03, -0.155); sat.add(lens);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.019, 28), new THREE.MeshStandardMaterial({ color: 0x0a2a1e, metalness: 1, roughness: 0.05, emissive: 0x1a6b45, emissiveIntensity: 0.6 }));
  glass.position.set(-0.035, -0.03, -0.181); glass.rotation.y = Math.PI; sat.add(glass);
  // high-gain antenna on a boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 8), alu);
  boom.position.set(-0.06, 0.13, 0.06); boom.rotation.z = 0.5; sat.add(boom);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.07, 32, 12, 0, Math.PI * 2, 0, Math.PI / 3.4), white);
  dish.material = white.clone(); dish.material.side = THREE.DoubleSide;
  dish.position.set(-0.1, 0.2, 0.06); dish.rotation.set(-0.9, 0, 0.5); sat.add(dish);
  const feed = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.04, 10), alu);
  feed.position.set(-0.1, 0.18, 0.03); sat.add(feed);
  // star trackers / small boxes on the top deck
  for (const [x, y] of [[0.05, -0.05], [-0.05, -0.06]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 14), black);
    st.rotation.x = Math.PI / 2; st.position.set(x, y, 0.135); sat.add(st);
  }
  // one long solar wing on a yoke (like Terra / Aqua)
  const wings = new THREE.Group();
  const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8), alu);
  yoke.rotation.z = Math.PI / 2; yoke.position.x = 0.16; wings.add(yoke);
  for (let k = 0; k < 5; k++) {
    const panel = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.22), cells);
    face.rotation.x = -Math.PI / 2; face.position.y = 0.0016; panel.add(face);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.003, 0.22), cellBack);
    panel.add(back);
    const face2 = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.22), cells);
    face2.rotation.x = Math.PI / 2; face2.position.y = -0.0016; panel.add(face2);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.154, 0.005, 0.006), alu);
    frame.position.z = 0.112; panel.add(frame);
    const frame2 = frame.clone(); frame2.position.z = -0.112; panel.add(frame2);
    panel.position.x = 0.32 + k * 0.155;
    wings.add(panel);
  }
  sat.add(wings);
  // a short counter-wing so it looks balanced in silhouette
  const stub = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.003, 0.16), cellBack);
  stub.position.set(-0.17, 0, 0); sat.add(stub);
  const stubFace = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.16), cells);
  stubFace.rotation.x = -Math.PI / 2; stubFace.position.set(-0.17, 0.0016, 0); sat.add(stubFace);

  // blinking navigation light
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff4040 }));
  blink.position.set(0.085, 0.085, 0.125); sat.add(blink);

  // scan beam from the instrument toward the Earth
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      void main(){ float bands = .55 + .45 * sin(vUv.y * 46. + uT * 6.);
        gl_FragColor = vec4(.45,.95,.6, (1. - vUv.y) * .3 * bands * uA); }`,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1, 48, 1, true), beamMat);
  beam.rotation.x = Math.PI / 2;
  const beamHolder = new THREE.Group();
  beamHolder.position.set(-0.035, -0.03, -0.18);
  beamHolder.add(beam);
  sat.add(beamHolder);
  return { sat, wings, blink, beam, beamMat, textures: [crinkle, panels] };
}

export function buildSpace({ mobile, renderer, onChange = () => {} }) {
  const scene = new THREE.Scene();
  // studio reflections so the metal and foil look real — made a moment after start so the
  // first frames come quickly
  let pmrem = null, envTex = null;
  const envTimer = setTimeout(() => {
    pmrem = new THREE.PMREMGenerator(renderer);
    envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    onChange();
  }, 1200);
  const glow = glowTexture();
  scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x0b1424, 0.5));
  const sun = new THREE.DirectionalLight(0xfff5e6, 2.6);
  sun.position.set(-2.5, 2.2, 3.4);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7fe0a0, 0.9);
  rim.position.set(2, -1, -2);
  scene.add(rim);

  // stars
  const starCount = mobile ? 1000 : 2400;
  const sp = new Float32Array(starCount * 3), sc = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 22);
    sp.set([v.x, v.y, v.z], i * 3);
    const b = 0.55 + Math.random() * 0.45, warm = Math.random() < 0.15;
    sc.set(warm ? [b, b * 0.9, b * 0.7] : [b * 0.85, b * 0.95, b], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.09, map: glow, vertexColors: true, transparent: true, depthWrite: false }));
  scene.add(stars);

  // Earth: tilt (x) > spin (y)
  const tilt = new THREE.Group(), spin = new THREE.Group();
  scene.add(tilt); tilt.add(spin);
  const pkSpin = -(PK.lon + 90) * DEG, pkTilt = PK.lat * DEG;
  const globeMat = new THREE.MeshPhongMaterial({ color: 0x0b2a52, specular: 0x3a5a78, shininess: 22, emissive: 0xffffff, emissiveIntensity: 0 });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, mobile ? 72 : 128, mobile ? 54 : 96), globeMat);
  spin.add(globe);
  const cloudMat = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, shininess: 4 });
  const cloudShell = new THREE.Mesh(new THREE.SphereGeometry(1.012, mobile ? 64 : 96, mobile ? 48 : 72), cloudMat);
  spin.add(cloudShell);
  // thin blue atmosphere
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.085, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "varying vec3 vN; void main(){ float i = pow(.7 - dot(vN, vec3(0,0,1.)), 3.); gl_FragColor = vec4(.35,.62,1.,1.) * i * .95; }",
  }));
  scene.add(atmo);
  const rimMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1. - max(dot(vN, vV), 0.), 3.5); gl_FragColor = vec4(.45,.7,1.,1.) * f * .8; }",
  });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(1.004, 96, 72), rimMat));

  // Pakistan layers
  const pk = new THREE.Group();
  spin.add(pk);
  const outlineMat = new THREE.LineBasicMaterial({ color: 0xc8ffb0, transparent: true, opacity: 0.6, depthWrite: false });
  let columns = null, colData = [];
  const rippleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      void main(){ float d = length(vUv - .5) * 2.; float t = fract(uT * .35);
        float r1 = smoothstep(.06, .0, abs(d - t)) * (1. - t);
        float r2 = smoothstep(.04, .0, abs(d - fract(t + .5))) * (1. - fract(t + .5));
        gl_FragColor = vec4(.55,1.,.6, (r1 + r2 * .6) * uA * step(d, 1.)); }`,
  });
  const ripple = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), rippleMat);
  const pkCenter = latLonToVec3(PK.lat, PK.lon, 1.006);
  ripple.position.copy(pkCenter);
  ripple.lookAt(pkCenter.clone().multiplyScalar(2));
  pk.add(ripple);

  const S = buildSatellite();
  scene.add(S.sat);

  let earthTex = null, disposedTex = false, gotPakistan;
  const pakistanReady = new Promise((r) => { gotPakistan = r; });
  // the Earth's pictures load straight away, alongside the scene (pre-rendered images, so no painting)
  buildEarthTextures({ mobile, getPakistan: () => pakistanReady }).then((t) => {
    if (disposedTex) { Object.values(t).forEach((x) => x.dispose()); return; }
    earthTex = t;
    globeMat.map = t.map; globeMat.specularMap = t.specularMap; globeMat.emissiveMap = t.emissiveMap;
    globeMat.color.set(0xffffff); globeMat.emissiveIntensity = 0.55; globeMat.needsUpdate = true;
    cloudMat.alphaMap = null; cloudMat.map = t.clouds; cloudMat.opacity = 0.75; cloudMat.needsUpdate = true;
    onChange();
  }).catch((e) => console.warn("Earth texture", e));
  function setBoundary(geo) {
    const polys = polygonsOf(geo);
    const seg = [];
    for (const p of polys) for (const ring of p.rings) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = latLonToVec3(ring[i][1], ring[i][0], 1.0035), b = latLonToVec3(ring[i + 1][1], ring[i + 1][0], 1.0035);
        seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    const og = new THREE.BufferGeometry();
    og.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
    pk.add(new THREE.LineSegments(og, outlineMat));
    gotPakistan(geo);
  }

  function setRisk(points) {
    if (columns) { pk.remove(columns); columns.geometry.dispose(); columns.material.dispose(); }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    columns = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, toneMapped: false }), points.length);
    const color = new THREE.Color();
    colData = points.map((pt, i) => {
      const g = riskGroup(pt.p);
      color.set(RISK_COLORS[g]);
      columns.setColorAt(i, color);
      const n = latLonToVec3(pt.lat, pt.lon, 1).normalize();
      return { pos: n.clone().multiplyScalar(1.004), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), h: 0.015 + Math.max(0, pt.p || 0) * 0.17, phase: Math.random() * 6.28, g };
    });
    columns.instanceColor.needsUpdate = true;
    pk.add(columns);
  }
  const m4 = new THREE.Matrix4(), sv = new THREE.Vector3();

  // k: sampled keyframe (see journeyScene.js)
  const target = new THREE.Vector3();
  function update(k, time, mouse) {
    spin.rotation.y = pkSpin + Math.sin(time * 0.1) * 0.35 * (1 - k.lock) + mouse.x * 0.12;
    tilt.rotation.x = pkTilt + mouse.y * 0.06;
    outlineMat.opacity = 0.35 + 0.35 * k.lock;
    rippleMat.uniforms.uT.value = time;
    rippleMat.uniforms.uA.value = k.ripple;
    cloudShell.rotation.y = time * 0.004;
    if (columns) {
      colData.forEach((c, i) => {
        const pulse = c.g >= 2 ? 1 + 0.12 * Math.sin(time * 3 + c.phase) : 1;
        const w = c.g >= 2 ? 0.0055 : 0.0042;
        sv.set(w, Math.max(0.0001, c.h * k.cols * pulse), w);
        m4.compose(c.pos, c.q, sv);
        columns.setMatrixAt(i, m4);
      });
      columns.instanceMatrix.needsUpdate = true;
    }
    // satellite: keyframed position + gentle drift; it always looks at Pakistan
    S.sat.position.set(k.sat[0] + Math.sin(time * 0.4) * 0.03, k.sat[1] + Math.sin(time * 0.55) * 0.02, k.sat[2]);
    target.set(0, 0, 1).multiplyScalar(0.98);
    S.sat.lookAt(target);
    S.sat.rotateY(Math.PI);           // instrument (-z) faces the Earth
    S.sat.rotateZ(Math.sin(time * 0.25) * 0.25 + k.roll);
    S.wings.rotation.x = Math.sin(time * 0.2) * 0.35;
    S.sat.scale.setScalar(k.satScale);
    S.sat.visible = k.satScale > 0.02;
    S.blink.visible = Math.sin(time * 4) > 0.6;
    const len = Math.max(0.2, S.sat.position.distanceTo(target) / k.satScale - 0.2);
    S.beam.scale.set(1, len, 1);
    S.beam.position.z = -len / 2;
    S.beamMat.uniforms.uT.value = time;
    S.beamMat.uniforms.uA.value = k.beam;
    stars.rotation.y = time * 0.004 + mouse.x * 0.03;
  }

  function dispose() {
    scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose()); });
    glow.dispose(); S.textures.forEach((t) => t.dispose()); clearTimeout(envTimer); envTex?.dispose(); pmrem?.dispose();
    disposedTex = true;
    if (earthTex) Object.values(earthTex).forEach((t) => t.dispose());
  }
  return { scene, update, setBoundary, setRisk, dispose };
}
