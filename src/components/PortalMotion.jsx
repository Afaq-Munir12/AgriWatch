// ============================================================
// AgriWatch — portal motion layer (UI only, no data access)
// ------------------------------------------------------------
// <PortalOutlet portal="farmer" />  → animated route transitions,
//   top progress bar and an ambient animated backdrop per portal.
// <MotionEffects />                → mounted once: scroll-reveal for
//   cards, cursor spotlight on cards, click ripples on primary buttons.
// Everything is disabled automatically for prefers-reduced-motion.
// ============================================================
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

const REVEAL_SELECTOR = [
  ".dashboard-card", ".farmer-quick-card", ".farmer-metric-card", ".feature-card",
  ".mini-feature", ".role-home-card", ".farmer-form-card", ".farmer-data-card",
  ".aw-map-card", "main table",
  // v2: cards built with Tailwind utility classes, auth + setup cards, forecast panels
  ".aw-cond", ".aw-now", ".aw-area-setup", ".aw-sublist", ".aw-panel-grid > *",
  "main section.rounded-2xl", "main div.rounded-2xl.bg-white", "main details.rounded-2xl",
  "main .rounded-2xl.border", ".card",
].join(",");
// big numbers that count up from zero the first time they appear
const COUNT_SELECTOR = ".aw-kpi strong, .aw-stat-value, .aw-cond-big, .aw-tip-val, .aw2-count, [data-aw-count]";
// children that get an index so CSS can stagger them
const INDEX_SELECTOR = ".awa-card form, .aw-sublist, .aw2-tiles";
const SPOT_SELECTOR = ".dashboard-card, .farmer-quick-card, .farmer-metric-card, .farmer-form-card, .farmer-data-card, .aw-mini-stat";
const RIPPLE_SELECTOR = "button.bg-primary, a.bg-primary, .auth-primary-btn, .aw-panel-cta, .farmer-hero-action, .btn-animated";

function reducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// In-app "Calm" switch for slow phones (stored per browser).
export function motionIsCalm() {
  try { return localStorage.getItem("aw_motion") === "calm"; } catch { return false; }
}
export function setMotionCalm(calm) {
  try { localStorage.setItem("aw_motion", calm ? "calm" : "full"); } catch { /* storage off */ }
  document.documentElement.classList.toggle("aw-calm", calm);
  window.dispatchEvent(new Event("aw-motion-change"));
}
if (typeof document !== "undefined" && motionIsCalm()) document.documentElement.classList.add("aw-calm");

const NUM_RE = /^(\D*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/s;
function firstTextNode(el) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/\d/.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
  return w.nextNode();
}
// Counts a number up from 0. Stops at once if React rewrites the text meanwhile.
function countUp(el) {
  const node = firstTextNode(el);
  if (!node) return;
  const m = node.data.match(NUM_RE);
  if (!m) return;
  const [, pre, raw, post] = m;
  const target = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(target) || Math.abs(target) < 2) return;
  if (/^\d{4}$/.test(raw) && target >= 1900 && target <= 2100) return; // a year, not a count
  const decimals = (raw.split(".")[1] || "").length;
  const commas = raw.includes(",");
  const fmt = (v) => {
    const t = v.toFixed(decimals);
    return commas ? Number(t).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : t;
  };
  const final = node.data;
  const dur = Math.min(1400, 600 + Math.log10(Math.abs(target) + 1) * 250);
  const t0 = performance.now();
  let written = `${pre}${fmt(0)}${post}`;
  node.data = written;
  el.classList.add("aw2-counting");
  const step = (now) => {
    if (node.data !== written) { el.classList.remove("aw2-counting"); return; } // React changed it: leave React's value
    const k = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - k, 3);
    written = k < 1 ? `${pre}${fmt(target * eased)}${post}` : final;
    node.data = written;
    if (k < 1) requestAnimationFrame(step);
    else { el.classList.remove("aw2-counting"); el.classList.add("aw2-bump"); setTimeout(() => el.classList.remove("aw2-bump"), 500); }
  };
  requestAnimationFrame(step);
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
  const [calm, setCalm] = useState(motionIsCalm);
  useEffect(() => {
    const on = () => setCalm(motionIsCalm());
    window.addEventListener("aw-motion-change", on);
    return () => window.removeEventListener("aw-motion-change", on);
  }, []);
  useEffect(() => {
    if (calm || reducedMotion() || typeof IntersectionObserver === "undefined") return undefined;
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

    const counted = new WeakSet();
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { cio.unobserve(e.target); countUp(e.target); }
      });
    }, { threshold: 0.4 });

    const seen = new WeakSet();
    const scan = () => {
      const batch = new Map(); // parent -> how many children revealed in this scan
      document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
        if (seen.has(el) || el.closest(".aw-no-reveal, .leaflet-container, [role=dialog], .awa-card")) return;
        seen.add(el);
        // a card inside a card already animating: let the outer one carry it
        if (el.parentElement?.closest(".aw-reveal")) return;
        const parent = el.parentElement;
        const n = batch.get(parent) || 0;
        batch.set(parent, n + 1);
        el.classList.add("aw-reveal");
        el.style.setProperty("--aw-rd", `${Math.min(n, 8) * 60}ms`);
        io.observe(el);
      });
      document.querySelectorAll(COUNT_SELECTOR).forEach((el) => {
        if (counted.has(el) || el.closest(".aw-no-count")) return;
        counted.add(el);
        cio.observe(el);
      });
      document.querySelectorAll(INDEX_SELECTOR).forEach((host) => {
        Array.from(host.children).forEach((c, i) => { if (!c.style.getPropertyValue("--aw2-i")) c.style.setProperty("--aw2-i", String(Math.min(i, 12))); });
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
      io.disconnect(); mo.disconnect(); cio.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      root.classList.remove("aw-motion");
    };
  }, [calm]);
  return null;
}
