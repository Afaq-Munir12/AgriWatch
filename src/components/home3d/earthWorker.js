// Web worker: paints the Earth's textures off the main thread so the page never freezes.
import landTopo from "world-atlas/land-50m.json";
import countriesTopo from "world-atlas/countries-110m.json";
import { paintEarth } from "./earthPaint";

self.onmessage = (e) => {
  try {
    const t = paintEarth({ ...e.data, landTopo, countriesTopo });
    self.postMessage({ ok: true, t }, [t.map.buffer, t.specularMap.buffer, t.emissiveMap.buffer, t.clouds.buffer]);
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) });
  }
};
