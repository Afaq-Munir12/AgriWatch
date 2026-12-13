import { Suspense, lazy, useEffect, useState } from "react";
import { LoaderCircle, MessageCircle, X } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import "./advisoryChatWidget.css";

// The full chat is only downloaded the first time the farmer opens it.
const AdvisoryChatPanel = lazy(() => import("../v3/advisory/AdvisoryChatPanel"));

// Round chat button (Crop Recommendations). Opens the AgriWatch advisory chat as a large panel.
// After the first open the panel stays mounted (just hidden), so closing and reopening keeps
// the conversation.
export default function AdvisoryChatWidget({ district = "", crop = "" }) {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const rtl = lang === "ur";

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // no page scrolling behind the chat
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prevOverflow; };
  }, [open]);

  function toggle() {
    setLoaded(true);
    setOpen((v) => !v);
  }

  return (
    <>
      {loaded && (
        <div className={`chatw-sheet ${open ? "is-open" : ""}`} aria-hidden={!open}>
          <button type="button" className="chatw-scrim" tabIndex={-1} aria-label={t("chatClose")} onClick={() => setOpen(false)} />
          <div className="chatw-sheet-body" role="dialog" aria-modal="true" aria-label={t("chatTitle")}>
            <Suspense fallback={<div className="chatw-loading"><LoaderCircle className="aw-ad-spin" size={26} aria-hidden="true" /></div>}>
              <AdvisoryChatPanel onClose={() => setOpen(false)} district={district} crop={crop} />
            </Suspense>
          </div>
        </div>
      )}
      {!open && (
        <div className="chatw-root" dir={rtl ? "rtl" : "ltr"}>
          <button type="button" className="chatw-fab" onClick={toggle} aria-label={t("chatOpen")} aria-expanded={open}>
            <span className="chatw-pulse" />
            <MessageCircle size={24} className="chatw-fab-ic chatw-ic-chat" />
            <X size={24} className="chatw-fab-ic chatw-ic-x" />
            <span className="chatw-tip">{t("chatOpen")}</span>
          </button>
        </div>
      )}
    </>
  );
}
