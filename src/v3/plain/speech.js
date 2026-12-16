// ============================================================
// "Listen" voice for the farmer and public screens.
//
// Urdu:   1) natural Urdu voice from the AgriWatch API  (/speak, works on any phone or PC)
//         2) the phone's own Urdu voice, if it has one  (Android Google voice, Microsoft Edge)
// English: the device's own voice, then the API as a back-up.
// If neither works the button says so instead of reading Urdu with an English voice.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { FORECAST_API } from "../api";

const SPEAK_URL = (import.meta.env.VITE_SPEAK_API_URL || `${FORECAST_API}/speak`).replace(/\/$/, "");
const SERVER_TIMEOUT_MS = 15000;

/** Split into sentence-sized pieces: Chrome stops long utterances after about 15 seconds. */
export function sentences(text, max = 200) {
  const out = [];
  for (const s of String(text || "").split(/(?<=[.!?۔؟])\s+/)) {
    if (!s.trim()) continue;
    if (s.length <= max) { out.push(s.trim()); continue; }
    let buf = "";
    for (const piece of s.split(/(?<=[,،—])\s+/)) {
      if ((buf + " " + piece).length > max && buf) { out.push(buf.trim()); buf = piece; } else buf = buf ? `${buf} ${piece}` : piece;
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

function pickVoice(voices, lang) {
  const want = lang === "ur" ? /^ur/i : /^en/i;
  const ok = voices.filter((v) => want.test(v.lang));
  return ok.find((v) => /PK/i.test(v.lang) && /natural|online|google/i.test(v.name))
    || ok.find((v) => /PK/i.test(v.lang))
    || ok.find((v) => /IN/i.test(v.lang))
    || ok[0] || null;
}

/**
 * const { state, speak, stop, note } = useSpeaker(lang)
 * state: "idle" | "loading" | "speaking"
 */
export function useSpeaker(lang) {
  const [state, setState] = useState("idle");
  const [note, setNote] = useState("");
  const [voices, setVoices] = useState([]);
  const audioRef = useRef(null);
  const runRef = useRef(0);
  const hasSynth = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (!hasSynth) return undefined;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", load);
  }, [hasSynth]);

  const stop = useCallback(() => {
    runRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current = null;
    }
    if (hasSynth) window.speechSynthesis.cancel();
    setState("idle");
  }, [hasSynth]);

  // stop talking when the page or the language changes
  useEffect(() => stop, [stop, lang]);

  function speakWithDevice(text, run) {
    const voice = pickVoice(voices, lang);
    if (!hasSynth || (lang === "ur" && !voice)) return false;
    const parts = sentences(text);
    try {
      window.speechSynthesis.cancel();
    } catch { return false; }
    let queued = 0;
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = voice?.lang || (lang === "ur" ? "ur-PK" : "en-GB");
      try { if (voice) u.voice = voice; } catch { /* some browsers only accept their own voice objects */ }
      u.rate = 0.92;
      if (i === 0) u.onstart = () => { if (runRef.current === run) setState("speaking"); };
      if (i === parts.length - 1) u.onend = () => { if (runRef.current === run) setState("idle"); };
      u.onerror = (e) => { if (runRef.current === run && e.error !== "interrupted" && e.error !== "canceled") setState("idle"); };
      try { window.speechSynthesis.speak(u); queued += 1; } catch { /* counted below */ }
    });
    if (!queued) return false;
    setState("speaking");
    return true;
  }

  // The <audio> element is created inside the click, so phones allow it to play.
  function speakWithServer(text, run) {
    return new Promise((resolve, reject) => {
      const audio = new Audio();
      audio.preload = "auto";
      audioRef.current = audio;
      let started = false;
      const timer = setTimeout(() => { if (!started) reject(new Error("timeout")); }, SERVER_TIMEOUT_MS);
      audio.onplaying = () => { started = true; clearTimeout(timer); if (runRef.current === run) setState("speaking"); resolve(); };
      audio.onended = () => { if (runRef.current === run) setState("idle"); };
      audio.onerror = () => { clearTimeout(timer); if (!started) reject(new Error("audio failed")); else if (runRef.current === run) setState("idle"); };
      audio.src = `${SPEAK_URL}?lang=${lang}&text=${encodeURIComponent(text)}`;
      audio.play().catch((e) => { clearTimeout(timer); if (!started) reject(e); });
    });
  }

  async function speak(text) {
    if (state !== "idle") { stop(); return; }
    if (!text) return;
    stop();
    const run = runRef.current;
    setNote("");
    if (lang !== "ur") {
      try { if (speakWithDevice(text, run)) return; } catch { /* fall through to the API voice */ }
    }
    setState("loading");
    try {
      await speakWithServer(text, run);
    } catch {
      if (runRef.current !== run) return;
      if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
      let spoke = false;
      try { spoke = speakWithDevice(text, run); } catch { spoke = false; }
      if (!spoke) {
        setState("idle");
        setNote(lang === "ur"
          ? "ابھی اردو آواز دستیاب نہیں۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔"
          : "The voice is not available right now. Check your internet and try again.");
      }
    }
  }

  return { state, speak, stop, note };
}
