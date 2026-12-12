// Small helpers shared by the space and ground worlds.
import * as THREE from "three";

export const DEG = Math.PI / 180;
export const PK = { lat: 30.2, lon: 69.4 }; // centre of Pakistan
export const BBOX = { w: 60.8, e: 77.9, s: 23.6, n: 37.1 };

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const smooth = (t) => t * t * (3 - 2 * t);

export function latLonToVec3(lat, lon, r = 1) {
  const la = lat * DEG, lo = lon * DEG;
  return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
}

// keyframes: array of objects with numbers or [x,y,z] arrays; s is fractional
export function sampleKeys(keys, s) {
  const i = Math.max(0, Math.min(keys.length - 1, Math.floor(s)));
  const j = Math.min(keys.length - 1, i + 1);
  const t = smooth(clamp01(s - i));
  const a = keys[i], b = keys[j], out = {};
  for (const k of Object.keys(a)) {
    out[k] = Array.isArray(a[k]) ? a[k].map((v, n) => lerp(v, b[k][n], t)) : lerp(a[k], b[k], t);
  }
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
export function polygonsOf(geo) {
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
export function insidePakistan(polys, lon, lat) {
  for (const p of polys) {
    if (lon < p.w || lon > p.e || lat < p.s || lat > p.n) continue;
    if (pointInRing(lon, lat, p.rings[0]) && !p.rings.slice(1).some((h) => pointInRing(lon, lat, h))) return true;
  }
  return false;
}

function canvasTexture(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const glowTexture = () => canvasTexture(64, (g) => {
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,.85)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
});

// soft puffy cloud made of overlapping blobs
export const cloudTexture = () => canvasTexture(256, (g) => {
  for (let i = 0; i < 26; i++) {
    const x = 50 + Math.random() * 156, y = 95 + Math.random() * 70, r = 28 + Math.random() * 46;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, "rgba(255,255,255,.55)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
});

// solar panel cells
export const panelTexture = () => canvasTexture(256, (g, n) => {
  g.fillStyle = "#0d1f4d"; g.fillRect(0, 0, n, n);
  const cells = 8, cw = n / cells;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const grd = g.createLinearGradient(i * cw, j * cw, (i + 1) * cw, (j + 1) * cw);
    grd.addColorStop(0, "#1e3f9a"); grd.addColorStop(1, "#122b6b");
    g.fillStyle = grd; g.fillRect(i * cw + 2, j * cw + 2, cw - 4, cw - 4);
  }
  g.strokeStyle = "rgba(180,200,255,.35)"; g.lineWidth = 2;
  for (let i = 0; i <= cells; i++) { g.beginPath(); g.moveTo(i * cw, 0); g.lineTo(i * cw, n); g.stroke(); g.beginPath(); g.moveTo(0, i * cw); g.lineTo(n, i * cw); g.stroke(); }
});

// gold foil (multi-layer insulation) on the satellite body
export const foilTexture = () => canvasTexture(128, (g, n) => {
  g.fillStyle = "#b8892a"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,230,150" : "120,80,20"},${0.08 + Math.random() * 0.18})`;
    const x = Math.random() * n, y = Math.random() * n;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 40 - 20, y + Math.random() * 40 - 20); g.lineTo(x + Math.random() * 30 - 15, y + Math.random() * 30); g.fill();
  }
});
