import { useEffect, useRef, useState } from "react";

// Animated number: eases from the previous value to the new one.
// Falls back to the plain value when the user prefers reduced motion.
export default function CountUp({ value, decimals = 0, duration = 900, className = "" }) {
  const target = Number(value);
  const [shown, setShown] = useState(Number.isFinite(target) ? 0 : value);
  const from = useRef(0);
  useEffect(() => {
    if (!Number.isFinite(target)) { setShown(value); return; }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setShown(target); from.current = target; return; }
    const start = performance.now(), a = Number(from.current) || 0;
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(a + (target - a) * e);
      if (t < 1) raf = requestAnimationFrame(tick); else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, value, duration]);
  if (!Number.isFinite(target)) return <span className={className}>{value}</span>;
  return <span className={`tabular-nums ${className}`}>{Number(shown).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>;
}
