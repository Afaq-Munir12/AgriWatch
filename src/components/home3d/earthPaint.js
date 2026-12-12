// Painting core for the Earth's textures (runs inside a web worker, on OffscreenCanvas).
// Paints from real map data:
//   land: world-atlas land-50m (Natural Earth), borders: countries-110m,
//   Pakistan: the project's own district boundaries.
// Output: colour map, specular map (oceans shine), emissive map (Pakistan glows),
// and a separate cloud layer.
import { feature, mesh } from "topojson-client";

// --- tiny value-noise fbm (deterministic) ---
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return s;
}

// noise sampled on a coarse grid and interpolated: ~30x fewer noise calls than per pixel
function noiseGrid(W, H, step, fx, fy, oct) {
  const gw = Math.ceil(W / step) + 2, gh = Math.ceil(H / step) + 2;
  const g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = fbm((i * step) / W * fx, (j * step) / H * fy, oct);
  return (x, y) => {
    const gx = x / step, gy = y / step, i = gx | 0, j = gy | 0, u = gx - i, v = gy - j;
    const a = g[j * gw + i], b = g[j * gw + i + 1], c = g[(j + 1) * gw + i], d = g[(j + 1) * gw + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

// rough dry regions (lat/lon boxes) so deserts read as deserts
// [south, north, west, east, strength]
const DRY = [
  [12, 35, -17, 60, 1], [16, 34, 34, 60, 1], [25, 40, 44, 74, 0.95],      // Sahara, Arabia, Iran–Afghanistan–Balochistan
  [23, 31, 66, 75, 0.9], [37, 46, 50, 70, 0.85], [36, 48, 75, 118, 0.9],  // Thar / lower Indus, Turkmen–Uzbek, Taklamakan–Gobi
  [14, 28, 70, 88, 0.45], [-32, -18, 116, 146, 1], [-29, -17, 12, 25, 0.9], // Indian plains (seasonal), Australia, Kalahari
  [23, 38, -117, -103, 0.9], [-28, -17, -71, -68, 1], [-50, -38, -71, -65, 0.5],
];
function dryness(lat, lon) {
  let d = 0;
  for (const [s, n, w, e, k] of DRY) {
    if (lat >= s && lat <= n && lon >= w && lon <= e) {
      const edge = Math.min(lat - s, n - lat, lon - w, e - lon);
      d = Math.max(d, Math.min(1, edge / 3.5) * k);
    }
  }
  return d;
}

function drawRings(ctx, rings, W, H) {
  // unwrap longitudes so shapes that cross 180° don't smear, then draw at -W, 0, +W
  for (const off of [-W, 0, W]) {
    ctx.beginPath();
    for (const ring of rings) {
      let prev = null, shift = 0;
      ring.forEach(([lon, lat], i) => {
        if (prev !== null) {
          const d = lon + shift - prev;
          if (d > 180) shift -= 360; else if (d < -180) shift += 360;
        }
        const L = lon + shift;
        prev = L;
        const x = ((L + 180) / 360) * W + off, y = ((90 - lat) / 180) * H;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }
}
function polysOf(geo) {
  const out = [];
  const add = (g) => {
    if (!g) return;
    if (g.type === "Polygon") out.push(g.coordinates);
    else if (g.type === "MultiPolygon") g.coordinates.forEach((p) => out.push(p));
    else if (g.type === "GeometryCollection") g.geometries.forEach(add);
  };
  if (geo.type === "FeatureCollection") geo.features.forEach((f) => add(f.geometry));
  else if (geo.type === "Feature") add(geo.geometry);
  else add(geo);
  return out;
}

export function paintEarth({ mobile, pakistan, landTopo, countriesTopo }) {
  const W = mobile ? 1024 : 2048, H = W / 2;
  const mk = () => new OffscreenCanvas(W, H);

  // land mask
  const mask = mk(), mctx = mask.getContext("2d", { willReadFrequently: true });
  mctx.fillStyle = "#000"; mctx.fillRect(0, 0, W, H);
  mctx.fillStyle = "#fff";
  polysOf(feature(landTopo, landTopo.objects.land)).forEach((rings) => drawRings(mctx, rings, W, H));
  const landPx = mctx.getImageData(0, 0, W, H).data;

  // blurred mask → shallow water near coasts
  const blur = mk(), bctx = blur.getContext("2d", { willReadFrequently: true });
  bctx.filter = `blur(${Math.round(W / 300)}px)`;
  bctx.drawImage(mask, 0, 0);
  const nearPx = bctx.getImageData(0, 0, W, H).data;

  // Pakistan mask
  const pkC = mk(), pctx = pkC.getContext("2d", { willReadFrequently: true });
  pctx.fillStyle = "#fff";
  polysOf(pakistan).forEach((rings) => drawRings(pctx, rings, W, H));
  const pkPx = pctx.getImageData(0, 0, W, H).data;

  const N1 = noiseGrid(W, H, 4, 24, 12, 4), N2 = noiseGrid(W, H, 3, 90, 45, 3);
  const color = mk(), cctx = color.getContext("2d", { willReadFrequently: true });
  const img = cctx.createImageData(W, H), px = img.data;
  const spec = mk(), sctx = spec.getContext("2d", { willReadFrequently: true });
  const simg = sctx.createImageData(W, H), sp = simg.data;

  for (let y = 0; y < H; y++) {
    const lat = 90 - (y / H) * 180;
    const alat = Math.abs(lat);
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const lon = (x / W) * 360 - 180;
      const land = landPx[i] / 255;
      const n = N1(x, y);
      let r, g, b;
      if (land > 0.5) {
        const dry = dryness(lat, lon);
        // base greens by latitude
        if (alat < 12) { r = 34; g = 78; b = 30; }                  // tropical forest
        else if (alat < 45) { r = 88; g = 100; b = 56; }            // temperate / savanna
        else if (alat < 62) { r = 46; g = 72; b = 40; }             // boreal
        else { r = 128; g = 124; b = 110; }                          // tundra
        // deserts
        r = r + (196 - r) * dry; g = g + (164 - g) * dry; b = b + (112 - b) * dry;
        const k = 0.78 + n * 0.45;
        r *= k; g *= k; b *= k;
        // mountains-ish darkening speckle
        const m = N2(x, y);
        const md = m > 0.62 ? (m - 0.62) * 1.3 : 0;
        r *= 1 - md; g *= 1 - md; b *= 1 - md * 0.8;
        // Pakistan: highlighted
        if (pkPx[i] > 127) { r = r * 0.35 + 70; g = g * 0.35 + 190; b = b * 0.35 + 90; }
        sp[i] = sp[i + 1] = sp[i + 2] = 12;
      } else {
        const near = nearPx[i] / 255;
        const deep = [6, 30, 74], shallow = [22, 104, 140];
        const t = Math.min(1, near * 1.6);
        r = deep[0] + (shallow[0] - deep[0]) * t; g = deep[1] + (shallow[1] - deep[1]) * t; b = deep[2] + (shallow[2] - deep[2]) * t;
        const k = 0.88 + n * 0.22;
        r *= k; g *= k; b *= k;
        sp[i] = sp[i + 1] = sp[i + 2] = 200;
      }
      // polar ice
      const ice = Math.max(0, Math.min(1, (alat - (lat > 0 ? 74 : 64) + (n - 0.5) * 8) / 5));
      if (ice > 0) { r += (236 - r) * ice; g += (242 - g) * ice; b += (248 - b) * ice; sp[i] = sp[i + 1] = sp[i + 2] = 40; }
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
      sp[i + 3] = 255;
    }
  }
  cctx.putImageData(img, 0, 0);
  sctx.putImageData(simg, 0, 0);

  // faint country borders, then Pakistan's own outline on top
  const borders = mesh(countriesTopo, countriesTopo.objects.countries, (a, b) => a !== b);
  cctx.strokeStyle = "rgba(255,255,255,.22)";
  cctx.lineWidth = W / 2400;
  for (const line of borders.coordinates) {
    cctx.beginPath();
    let prev = null;
    line.forEach(([lon, lat], i) => {
      const x = ((lon + 180) / 360) * W, y = ((90 - lat) / 180) * H;
      if (i === 0 || (prev !== null && Math.abs(lon - prev) > 180)) cctx.moveTo(x, y); else cctx.lineTo(x, y);
      prev = lon;
    });
    cctx.stroke();
  }

  // emissive: Pakistan glows softly, even on the shaded side
  // draw Pakistan crisp once, then blur the whole layer a single time
  // (a blur filter left on while drawing would re-blur the full image for every district)
  const crisp = mk(), kctx = crisp.getContext("2d");
  kctx.fillStyle = "#3fbf5a";
  polysOf(pakistan).forEach((rings) => drawRings(kctx, rings, W, H));
  const emis = mk(), ectx = emis.getContext("2d", { willReadFrequently: true });
  ectx.fillStyle = "#000"; ectx.fillRect(0, 0, W, H);
  ectx.filter = `blur(${Math.round(W / 700)}px)`;
  ectx.drawImage(crisp, 0, 0);
  ectx.filter = "none";

  // clouds (alpha) — thinner over Pakistan so the highlight stays readable
  const CW = mobile ? 512 : 1024, CH = CW / 2;
  const NC = noiseGrid(CW, CH, 3, 10, 6, 5);
  const cl = new OffscreenCanvas(CW, CH);
  const clx = cl.getContext("2d", { willReadFrequently: true }), cimg = clx.createImageData(CW, CH), cp = cimg.data;
  for (let y = 0; y < CH; y++) {
    const lat = 90 - (y / CH) * 180;
    const band = 0.55 + 0.45 * Math.cos(lat * Math.PI / 180 * 3);       // stormy mid-latitudes, ITCZ
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4;
      const lon = (x / CW) * 360 - 180;
      let v = NC(x, y) * band;
      v = Math.max(0, (v - 0.36) * 2.6);
      const dpk = Math.hypot(lat - 30, (lon - 69.5) * 0.87);
      v *= 0.15 + 0.85 * Math.min(1, Math.max(0, (dpk - 7) / 12)); // clear skies over Pakistan, fading out smoothly
      cp[i] = cp[i + 1] = cp[i + 2] = 255; cp[i + 3] = Math.min(255, v * 255);
    }
  }
  clx.putImageData(cimg, 0, 0);

  const out = (c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height); return { w: c.width, h: c.height, buffer: d.data.buffer }; };
  return { map: out(color), specularMap: out(spec), emissiveMap: out(emis), clouds: out(cl) };
}
