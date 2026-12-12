// Builds the Earth's textures in a background worker and wraps them as three.js textures.
// If the browser can't paint off the main thread, the globe simply stays plain ocean blue.
import * as THREE from "three";

export function buildEarthTextures({ mobile, pakistan }) {
  return new Promise((resolve, reject) => {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") { reject(new Error("no worker painting")); return; }
    let worker;
    try { worker = new Worker(new URL("./earthWorker.js", import.meta.url), { type: "module" }); }
    catch (e) { reject(e); return; }
    worker.onmessage = (e) => {
      worker.terminate();
      if (!e.data.ok) { reject(new Error(e.data.error)); return; }
      const tex = ({ w, h, buffer }, srgb = true) => {
        const t = new THREE.DataTexture(new Uint8Array(buffer), w, h, THREE.RGBAFormat);
        t.flipY = true;                       // canvas rows run north → south
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.anisotropy = 4; t.needsUpdate = true;
        return t;
      };
      const d = e.data.t;
      resolve({ map: tex(d.map), specularMap: tex(d.specularMap, false), emissiveMap: tex(d.emissiveMap), clouds: tex(d.clouds) });
    };
    worker.onerror = (e) => { worker.terminate(); reject(e); };
    worker.postMessage({ mobile, pakistan });
  });
}
