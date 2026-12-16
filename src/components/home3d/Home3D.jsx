// Full-screen 3D background for the home page (orbit → Pakistan → fields).
// Watches every element with [data-stage] and tells the scene which
// section is in view (fractional, so the camera glides between them).
import { useEffect, useRef, useState } from "react";
import { modeledLocations, mapLayer } from "../../v3/api";
import { motionIsCalm } from "../PortalMotion";
import { riskGroup } from "./riskScale";

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}

// Live numbers for the page: district-level drought probabilities for the latest month.
async function loadRisk(signal) {
  // same cached downloads the portals use, so a returning visitor gets them instantly
  const [locs, map] = await Promise.all([modeledLocations(signal), mapLayer("rainfall_drought", signal)]);
  const rows = Array.isArray(map) ? map : map.data || map.rows || [];
  const month = Array.isArray(map) ? null : map.month_or_date || null;
  const byId = new Map(rows.map((r) => [r.loc_id, r]));
  const all = Array.isArray(locs) ? locs : locs.items || locs.rows || [];
  const districts = all.filter((l) => (!l.level || l.level === "district") && l.lat != null && l.lon != null);
  const points = districts.map((l) => ({ lat: Number(l.lat), lon: Number(l.lon), p: byId.get(l.loc_id)?.p_drought ?? null, name: l.name }));
  const groups = [0, 0, 0, 0];
  points.forEach((p) => { if (p.p != null) groups[riskGroup(p.p)] += 1; });
  // districts the model actually warns for (drought or severe), the same count the portals and NDMA map show
  const warnings = districts.filter((l) => ["drought", "severe"].includes(byId.get(l.loc_id)?.warning_level)).length;
  return { points, month, districts: districts.length, groups, warnings };
}

export default function Home3D({ onData, rtl = false }) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const rtlRef = useRef(rtl);
  rtlRef.current = rtl;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!webglOk()) { setFailed(true); return undefined; }
    const reduced = motionIsCalm() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia?.("(max-width: 820px)").matches;
    let scene = null, alive = true;
    const ac = new AbortController();

    // start downloading the 3D code and the live numbers at once; build the scene
    // after the page text and buttons have painted
    const sceneCode = import("./journeyScene");
    const risk = loadRisk(ac.signal);
    risk.catch(() => {});
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 120));
    const boot = () => sceneCode.then(({ createJourney }) => {
      if (!alive || !canvasRef.current) return;
      try { scene = createJourney(canvasRef.current, { reduced, mobile, rtl: rtlRef.current }); sceneRef.current = scene; }
      catch { setFailed(true); return; }
      import("../../assets/pakistan-districts.geo.json").then((m) => alive && scene.setBoundary(m.default || m));
      risk
        .then((d) => { if (!alive) return; scene.setRisk(d.points.filter((p) => p.p != null).length ? d.points : d.points.map((p) => ({ ...p, p: 0.05 }))); onData?.(d); })
        .catch(() => { onData?.(null); });
      onStage();
    });
    const bootId = idle(boot, { timeout: 700 });

    // which section is in view → fractional stage
    const onStage = () => {
      if (!scene) return;
      const secs = Array.from(document.querySelectorAll("[data-stage]"));
      if (!secs.length) return;
      const mid = window.innerHeight * 0.5;
      // stage = index of the section under the middle of the screen;
      // during the last 40% of a section it glides toward the next one
      let s = 0;
      for (const el of secs) {
        const r = el.getBoundingClientRect();
        const idx = Number(el.dataset.stage);
        if (r.top <= mid) {
          const f = (mid - r.top) / Math.max(1, r.height);
          s = idx + Math.max(0, Math.min(1, (f - 0.6) / 0.4));
        }
      }
      scene.setStage(s);
      canvasRef.current?.closest(".h3d-page")?.classList.toggle("is-day", s >= 3);
    };
    let ticking = false;
    const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; onStage(); }); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    const onVis = () => { if (!scene) return; if (document.hidden) scene.pause(); else scene.resume(); };
    document.addEventListener("visibilitychange", onVis);
    const onMotion = () => scene?.setReduced(motionIsCalm());
    const onWeather = (e) => scene?.setWeather(e.detail);
    window.addEventListener("aw-weather", onWeather);
    window.addEventListener("aw-motion-change", onMotion);

    return () => {
      alive = false; ac.abort(); (window.cancelIdleCallback || clearTimeout)(bootId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("aw-motion-change", onMotion);
      window.removeEventListener("aw-weather", onWeather);
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [onData]);
  // switching English ⇄ Urdu moves the Earth to the side opposite the text
  useEffect(() => { sceneRef.current?.setRtl(rtl); }, [rtl]);

  if (failed) return <div className="h3d-fallback" aria-hidden="true" />;
  return (
    <>
      <canvas ref={canvasRef} className="h3d-canvas" aria-hidden="true" />
    </>
  );
}
