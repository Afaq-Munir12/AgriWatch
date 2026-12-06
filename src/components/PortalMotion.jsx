// ============================================================
// AgriWatch — portal motion layer (UI only, no data access)
// ------------------------------------------------------------
// <PortalOutlet portal="farmer" />  → animated route transitions,
//   top progress bar and an ambient animated backdrop per portal.
// <MotionEffects />                → mounted once: scroll-reveal for
//   cards, cursor spotlight on cards, click ripples on primary buttons.
// Everything is disabled automatically for prefers-reduced-motion.
// ============================================================
import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

const REVEAL_SELECTOR = [
  ".dashboard-card", ".farmer-quick-card", ".farmer-metric-card", ".feature-card",
  ".mini-feature", ".role-home-card", ".farmer-form-card", ".farmer-data-card",
  ".aw-map-card", "main table",
].join(",");
const SPOT_SELECTOR = ".dashboard-card, .farmer-quick-card, .farmer-metric-card, .farmer-form-card, .farmer-data-card, .aw-mini-stat";
const RIPPLE_SELECTOR = "button.bg-primary, a.bg-primary, .auth-primary-btn, .aw-panel-cta, .farmer-hero-action, .btn-animated";

function reducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function PortalOutlet({ portal }) {
  const { pathname } = useLocation();
  useEffect(() => {
    // new page → start at the top so the entrance animation is visible
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }, [pathname]);
  return (
    <>
      <div className="aw-route-bar" key={`bar-${pathname}`} aria-hidden="true" />
      <div className="aw-ambient" data-portal={portal} aria-hidden="true">
        <span className="aw-blob aw-blob-a" />
        <span className="aw-blob aw-blob-b" />
        <span className="aw-blob aw-blob-c" />
      </div>
      <div className="aw-route" key={pathname} data-portal={portal}>
        <Outlet />
      </div>
    </>
  );
}

export default function MotionEffects() {
  useEffect(() => {
    if (reducedMotion() || typeof IntersectionObserver === "undefined") return undefined;
    const root = document.documentElement;
    root.classList.add("aw-motion");

    /* ---- scroll reveal ---- */
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("aw-in");
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });

    const seen = new WeakSet();
    const scan = () => {
      let i = 0;
      document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
        if (seen.has(el) || el.closest(".aw-no-reveal, .leaflet-container, [role=dialog]")) return;
        seen.add(el);
        el.classList.add("aw-reveal");
        el.style.setProperty("--aw-rd", `${Math.min(i++, 8) * 45}ms`);
        io.observe(el);
      });
    };
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; scan(); });
    });
    scan();
    mo.observe(document.body, { childList: true, subtree: true });

    /* ---- cursor spotlight on cards ---- */
    let last = null;
    const onMove = (e) => {
      const el = e.target.closest?.(SPOT_SELECTOR);
      if (last && last !== el) last.classList.remove("aw-spot-on");
      if (!el) { last = null; return; }
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
      el.classList.add("aw-spot-on");
      last = el;
    };

    /* ---- ripple on primary buttons ---- */
    const onDown = (e) => {
      const el = e.target.closest?.(RIPPLE_SELECTOR);
      if (!el || el.disabled) return;
      const r = el.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      const dot = document.createElement("span");
      dot.className = "aw-ripple";
      dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
      el.classList.add("aw-ripple-host");
      el.appendChild(dot);
      setTimeout(() => dot.remove(), 650);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      io.disconnect(); mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      root.classList.remove("aw-motion");
    };
  }, []);
  return null;
}
