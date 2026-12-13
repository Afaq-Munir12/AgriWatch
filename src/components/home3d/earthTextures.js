// The Earth's textures.
// Fast path: small pre-rendered WebP images in /public/earth (about 170 KB on desktop,
// 60 KB on phones). They are painted once from the same real map data by earthPaint.js
// (see gen-earth.html / scripts/gen-earth.py), so visitors no longer download the
// 660 KB world map and repaint the globe on every visit.
// Fallback: paint them in a background worker, as before.
import * as THREE from "three";

const KEYS = ["map", "specularMap", "emissiveMap", "clouds"];
const SRGB = { map: true, specularMap: false, emissiveMap: true, clouds: true };

function finish(t, srgb) {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function loadImages(mobile) {
  const size = mobile ? "1k" : "2k";
  const loader = new THREE.TextureLoader();
  const base = `${import.meta.env.BASE_URL || "/"}earth/`;
  return Promise.all(KEYS.map((k) => loader.loadAsync(`${base}${k}-${size}.webp`).then((t) => finish(t, SRGB[k]))))
    .then((list) => Object.fromEntries(KEYS.map((k, i) => [k, list[i]])));
}

function paintInWorker({ mobile, pakistan }) {
  return new Promise((resolve, reject) => {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") { reject(new Error("no worker painting")); return; }
    let worker;
    try { worker = new Worker(new URL("./earthWorker.js", import.meta.url), { type: "module" }); }
    catch (e) { reject(e); return; }
    worker.onmessage = (e) => {
      worker.terminate();
      if (!e.data.ok) { reject(new Error(e.data.error)); return; }
      const tex = ({ w, h, buffer }, srgb) => {
        const t = new THREE.DataTexture(new Uint8Array(buffer), w, h, THREE.RGBAFormat);
        t.flipY = true; // canvas rows run north → south, like the images
        return finish(t, srgb);
      };
      const d = e.data.t;
      resolve(Object.fromEntries(KEYS.map((k) => [k, tex(d[k], SRGB[k])])));
    };
    worker.onerror = (e) => { worker.terminate(); reject(e); };
    worker.postMessage({ mobile, pakistan });
  });
}

/** Images first; if they can't load, paint (needs Pakistan's outline, so it is passed lazily). */
export function buildEarthTextures({ mobile, getPakistan }) {
  return loadImages(mobile).catch(() => getPakistan().then((pakistan) => paintInWorker({ mobile, pakistan })));
}
