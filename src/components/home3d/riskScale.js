// Drought-chance colour scale shared by the 3D scene and the page legend.
// Kept apart from the three.js scene files so the page can use it without loading three.js.
export const RISK_COLORS = ["#4ade80", "#facc15", "#fb923c", "#ef4444"];
export function riskGroup(p) {
  if (p == null || Number.isNaN(p)) return 0;
  if (p < 0.2) return 0;
  if (p < 0.35) return 1;
  if (p < 0.5) return 2;
  return 3;
}
