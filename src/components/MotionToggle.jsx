import { useEffect, useState } from "react";
import { Sparkles, Pause } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { motionIsCalm, setMotionCalm } from "./PortalMotion";

// "Calm" turns animations off for slow phones; the choice is kept in this browser.
export default function MotionToggle({ className = "" }) {
  const { lang } = useLanguage();
  const [calm, setCalm] = useState(motionIsCalm);
  useEffect(() => {
    const on = () => setCalm(motionIsCalm());
    window.addEventListener("aw-motion-change", on);
    return () => window.removeEventListener("aw-motion-change", on);
  }, []);
  const ur = lang === "ur";
  const label = calm ? (ur ? "حرکت چلائیں" : "Animations on") : (ur ? "سادہ موڈ" : "Calm mode");
  return (
    <button
      type="button"
      onClick={() => setMotionCalm(!calm)}
      aria-pressed={calm}
      title={ur ? "سست فون کے لیے حرکت بند کریں" : "Turn animations off for slow phones"}
      className={`aw2-motion-btn text-xs font-medium border border-line rounded-lg px-3 py-1.5 bg-surface hover:bg-paper-dim transition-colors ${className}`}
    >
      {calm ? <Sparkles size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
      {label}
    </button>
  );
}
