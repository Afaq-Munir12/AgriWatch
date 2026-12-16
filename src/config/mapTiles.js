// ============================================================
// Map background (basemap) tiles for the drought map.
// ------------------------------------------------------------
// Put a MapTiler key in frontend/.env (and in Vercel env vars):
//   VITE_MAPTILER_KEY=your_key_here
// Get a free key at https://cloud.maptiler.com/account/keys/ and, in
// MapTiler, restrict it to your website domain(s) — browser map keys are
// always visible to visitors, so domain restriction is what protects it.
//
// Optional: use any other provider's street tiles instead:
//   VITE_STREET_TILE_URL=https://.../{z}/{x}/{y}.png?key=XXXX
//   VITE_STREET_TILE_ATTRIBUTION=© Provider © OpenStreetMap contributors
//
// With no key at all, free OpenStreetMap / Esri tiles are used.
// ============================================================
const KEY = (import.meta.env.VITE_MAPTILER_KEY || "").trim();
const CUSTOM_URL = (import.meta.env.VITE_STREET_TILE_URL || "").trim();
const CUSTOM_ATTR = import.meta.env.VITE_STREET_TILE_ATTRIBUTION || "© OpenStreetMap contributors";

const OSM = "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors";
const MAPTILER = "&copy; <a href=\"https://www.maptiler.com/copyright/\">MapTiler</a> " + OSM;
const NOTE = " · Boundaries: <a href=\"https://data.humdata.org/dataset/cod-ab-pak\">OCHA/HDX COD-AB</a> (CC BY-IGO)";

export const hasMapKey = Boolean(KEY || CUSTOM_URL);

/** Returns Leaflet TileLayer props for a basemap id + current theme.
 *  (Dark mode darkens the street tiles with a CSS filter — see .aw-tiles-streets.) */
export function basemapLayer(id, theme) {
  if (id === "satellite") {
    return KEY
      ? { url: `https://api.maptiler.com/maps/hybrid/{z}/{x}/{y}.jpg?key=${KEY}`, tileSize: 512, zoomOffset: -1, attribution: MAPTILER + NOTE, crossOrigin: true }
      : { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" + NOTE };
  }
  if (id === "light") {
    const style = theme === "dark" ? "dark_all" : "light_all";
    return { url: `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png`, subdomains: "abcd", attribution: OSM + " &copy; CARTO" + NOTE };
  }
  // streets (default)
  if (CUSTOM_URL) return { url: CUSTOM_URL, attribution: CUSTOM_ATTR + NOTE };
  if (KEY) {
    return { url: `https://api.maptiler.com/maps/streets-v4/{z}/{x}/{y}.png?key=${KEY}`, tileSize: 512, zoomOffset: -1, attribution: MAPTILER + NOTE, crossOrigin: true };
  }
  return { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: OSM + NOTE };
}

export const BASEMAPS = [
  ["streets", "Streets"],
  ["satellite", "Satellite"],
  ["light", "Light"],
];
