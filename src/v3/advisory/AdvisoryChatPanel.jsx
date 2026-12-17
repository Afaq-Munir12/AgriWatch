import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, ArrowUp, Camera, Check, Droplets, History, Leaf, LoaderCircle, MessageSquare, Mic, Paperclip, Plus, Sprout, Square,
  ThumbsDown, ThumbsUp, Trash2, X,
} from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import { findCrop } from "../crops/cropTable";
import { ADVISORY_CROPS, request, upload } from "./advisoryApi";
import { useRecorder } from "./useRecorder";
import "../advisory.css";

const T = {
  title: { en: "Ask AgriWatch", ur: "AgriWatch سے پوچھیں" },
  close: { en: "Close chat", ur: "چیٹ بند کریں" },
  hello: { en: "How can we help your crop today?", ur: "آج آپ کی فصل کے لیے کیا مدد کریں؟" },
  helloSub: { en: "Type a question, send a photo of the plant, or record your voice.", ur: "سوال لکھیں، پودے کی تصویر بھیجیں یا اپنی آواز ریکارڈ کریں۔" },
  crop: { en: "Crop", ur: "فصل" }, district: { en: "District", ur: "ضلع" }, any: { en: "Not specified", ur: "نہیں بتایا" },
  ctxNote: { en: "This helps the answer fit your field. Set before the first question.", ur: "اس سے جواب آپ کے کھیت کے مطابق ہوتا ہے۔ پہلے سوال سے پہلے منتخب کریں۔" },
  chats: { en: "Your chats", ur: "آپ کی گفتگو" }, newChat: { en: "New chat", ur: "نئی گفتگو" },
  noChats: { en: "Your chats will appear here.", ur: "آپ کی گفتگو یہاں نظر آئے گی۔" },
  more: { en: "More", ur: "مزید" },
  you: { en: "You", ur: "آپ" }, bot: { en: "AgriWatch assistant", ur: "AgriWatch معاون" },
  understood: { en: "Understood as", ur: "سوال یوں سمجھا گیا" },
  sources: { en: "Sources", ur: "ذرائع" }, useful: { en: "Was this useful?", ur: "کیا یہ مفید تھا؟" },
  placeholder: { en: "Ask about your crop, soil or water…", ur: "اپنی فصل، زمین یا پانی کے بارے میں پوچھیں…" },
  attach: { en: "Photo or audio", ur: "تصویر یا آواز" }, camera: { en: "Take photo", ur: "تصویر لیں" },
  record: { en: "Record voice", ur: "آواز ریکارڈ کریں" }, stop: { en: "Stop", ur: "روکیں" },
  recording: { en: "Recording", ur: "ریکارڈنگ" }, waitingMic: { en: "Waiting for microphone…", ur: "مائیکروفون کا انتظار…" },
  hint: { en: "One photo or voice clip · up to 60 s", ur: "ایک تصویر یا آواز · 60 سیکنڈ تک" },
  send: { en: "Send", ur: "بھیجیں" },
  starting: { en: "Starting your chat…", ur: "گفتگو شروع ہو رہی ہے…" },
  uploading: { en: "Uploading…", ur: "اپ لوڈ ہو رہا ہے…" },
  thinking: { en: "Preparing your answer…", ur: "جواب تیار ہو رہا ہے…" },
  retry: { en: "Try the same question again", ur: "یہی سوال دوبارہ بھیجیں" },
  editNew: { en: "Edit as a new question", ur: "نیا سوال بنائیں" },
  saved: { en: "Your question is kept so you can try again.", ur: "آپ کا سوال محفوظ ہے، دوبارہ کوشش کر سکتے ہیں۔" },
  general: { en: "General guidance only. For pesticide or fertiliser doses, ask your local agriculture officer.", ur: "صرف عمومی رہنمائی۔ زہر یا کھاد کی مقدار کے لیے اپنے زرعی افسر سے پوچھیں۔" },
  privacy: { en: "Questions and photos are processed by Google Gemini on the assistant server. Uploads are deleted after 24 hours.", ur: "سوال اور تصاویر معاون سرور پر Google Gemini سے پروسیس ہوتی ہیں۔ اپ لوڈ 24 گھنٹے بعد حذف ہو جاتے ہیں۔" },
  answerLang: { en: "Answer in", ur: "جواب کی زبان" },
  delete: { en: "Delete chat", ur: "گفتگو حذف کریں" },
  remove: { en: "Remove", ur: "ہٹائیں" },
  photoQ: { en: "[Photo question]", ur: "[تصویر والا سوال]" }, audioQ: { en: "[Voice question]", ur: "[آواز والا سوال]" },
  badFile: { en: "Choose a JPEG, PNG or WebP photo, or an audio file.", ur: "JPEG، PNG یا WebP تصویر یا آڈیو فائل منتخب کریں۔" },
  bigFile: { en: "Photos and audio must be 4 MB or smaller.", ur: "تصویر اور آواز 4 MB یا اس سے کم ہونی چاہیے۔" },
};
const STATUS = {
  answered: { en: "General guidance", ur: "عمومی رہنمائی" },
  needs_information: { en: "Needs a little more detail", ur: "تھوڑی مزید تفصیل درکار" },
  insufficient_evidence: { en: "Limited evidence", ur: "محدود معلومات" },
  out_of_scope: { en: "Farming questions only", ur: "صرف کاشتکاری کے سوال" },
};
const CROP_NAMES = {
  wheat: { en: "Wheat", ur: "گندم" }, rice: { en: "Rice", ur: "چاول" }, cotton: { en: "Cotton", ur: "کپاس" },
  sugarcane: { en: "Sugarcane", ur: "گنا" }, maize: { en: "Maize", ur: "مکئی" }, potato: { en: "Potato", ur: "آلو" },
  gram: { en: "Gram (chickpea)", ur: "چنا" }, lentil: { en: "Lentil (masoor)", ur: "مسور" },
};
// Wheat photos only: the rust models' estimate. It is a photo check, never a diagnosis.
const PHOTO = {
  title: { en: "Photo check (estimate)", ur: "تصویر کی جانچ (اندازہ)" },
  rust: { en: "Rust visible on the leaves", ur: "پتوں پر نظر آنے والی کنگی" },
  reaction: { en: "Reaction class", ur: "ردِعمل کی درجہ بندی" },
  sure: { en: "confidence", ur: "یقین" },
  unsure: { en: "The two photo models do not agree. Take a clearer photo in daylight, or show the plant to your agriculture officer.", ur: "دونوں تصویری ماڈل متفق نہیں۔ دن کی روشنی میں واضح تصویر لیں یا پودا زرعی افسر کو دکھائیں۔" },
  footer: { en: "Automatic estimate from one photo, not a diagnosis. Confirm in the field.", ur: "ایک تصویر سے خودکار اندازہ، تشخیص نہیں۔ کھیت میں تصدیق کریں۔" },
};
const BANDS = { none: "کوئی نہیں", trace: "بہت معمولی", light: "ہلکی", low: "کم", moderate: "درمیانی", medium: "درمیانی", heavy: "زیادہ", high: "زیادہ", severe: "شدید" };

function PhotoCheck({ a, lang }) {
  const p = (k) => PHOTO[k][lang] || PHOTO[k].en;
  const pct = Number(a.rust_percent);
  const band = a.rust_band ? (lang === "ur" ? BANDS[String(a.rust_band).toLowerCase()] || a.rust_band : a.rust_band) : "";
  const confidence = Number(a.class_confidence);
  const warn = Boolean(a.note) || a.consistent === false;
  return (
    <section className="aw-ad-photo" aria-label={p("title")}>
      <b>{p("title")}</b>
      {Number.isFinite(pct) && <p>{p("rust")}: <strong>{pct.toFixed(pct < 10 ? 1 : 0)}%</strong>{band && ` (${band})`}</p>}
      {a.severity_class && (
        <p>{p("reaction")}: <strong>{a.severity_class}</strong>{a.severity_meaning && <span dir="auto"> · {a.severity_meaning}</span>}
          {Number.isFinite(confidence) && confidence > 0 && <span className="aw-ad-muted"> ({Math.round(confidence * 100)}% {p("sure")})</span>}
        </p>
      )}
      {warn && (
        <p className="aw-ad-photo-warn" role="note"><AlertTriangle size={14} aria-hidden="true" />
          <span dir="auto">{a.note || p("unsure")}</span>
        </p>
      )}
      <p className="aw-ad-muted">{p("footer")}</p>
    </section>
  );
}
const SUGGEST = [
  { icon: Sprout, en: "Crop health", ur: "فصل کی صحت", q: { ur: "میری گندم کے پتے پیلے ہو رہے ہیں۔ کیا وجہ ہو سکتی ہے؟", en: "My wheat leaves are turning yellow. What could be the reason?" } },
  { icon: Droplets, en: "Water", ur: "پانی", q: { ur: "آبپاشی سے پہلے مٹی کی نمی کیسے دیکھوں؟", en: "How do I check soil moisture before irrigating?" } },
  { icon: Leaf, en: "Care", ur: "دیکھ بھال", q: { ur: "اس موسم میں فصل کی دیکھ بھال کے بارے میں عمومی معلومات دیں۔", en: "Give me general advice on caring for my crop this season." } },
];
const MAX_BYTES = 4 * 1024 * 1024;

function Attachment({ file, onRemove, label }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return (
    <div className="aw-ad-attach">
      {file.type.startsWith("image/") ? <img src={url} alt="" /> : <audio src={url} controls />}
      <span className="truncate">{file.name}</span>
      <button type="button" className="aw-ad-icon" aria-label={label} onClick={onRemove}><X size={16} /></button>
    </div>
  );
}

// Full chat (history, photo, voice, sources, feedback). Opened from the chat button on
// Crop Recommendations; the page passes the farmer's district and crop.
export default function AdvisoryChatPanel({ onClose, district: initialDistrict = "", crop: initialCrop = "" }) {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const t = (k) => (T[k] ? T[k][lang] || T[k].en : k);

  const [answerLang, setAnswerLang] = useState(ur ? "ur" : "en");
  const [crop, setCrop] = useState(() => findCrop(initialCrop)?.id || "");
  const [district, setDistrict] = useState(initialDistrict);
  const [chats, setChats] = useState([]);
  const [moreChats, setMoreChats] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [moreMessages, setMoreMessages] = useState(false);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [votes, setVotes] = useState({});
  const picker = useRef(null);
  const cameraPick = useRef(null);
  const bottom = useRef(null);
  const lock = useRef(false);
  const recorder = useRecorder(selectFile, setError);

  async function loadChats(append = false) {
    try {
      const data = await request(`/conversations?limit=30&offset=${append ? chats.length : 0}`);
      setChats((prev) => (append ? [...prev, ...data.items] : data.items));
      setMoreChats(data.items.length === 30);
    } catch (e) { setError(e.message); }
  }
  useEffect(() => { loadChats(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the chat first opens
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);

  function selectFile(selected) {
    if (!selected) return;
    const image = selected.type.startsWith("image/"), audio = selected.type.startsWith("audio/");
    if ((!image && !audio) || (image && !["image/jpeg", "image/png", "image/webp"].includes(selected.type))) { setError(t("badFile")); return; }
    if (selected.size > MAX_BYTES) { setError(t("bigFile")); return; }
    setFile(selected); setError("");
  }

  function newChat() {
    if (lock.current) return;
    recorder.cancel();
    setConversation(null); setMessages([]); setPending(null); setDraft(""); setFile(null); setError(""); setMoreMessages(false); setShowHistory(false);
  }

  async function openChat(chat, append = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const data = await request(`/conversations/${chat.id}/messages?limit=100&offset=${append ? messages.length : 0}`);
      setConversation(chat.id);
      if (chat.language) setAnswerLang(chat.language);
      setMessages((prev) => (append ? [...prev, ...data.items] : data.items));
      setMoreMessages(data.items.length === 100); setPending(null); setFile(null); setDraft(""); setShowHistory(false);
    } catch (e) { setError(e.message); } finally { lock.current = false; setBusy(false); }
  }

  async function send(e) {
    e?.preventDefault();
    if (lock.current || recorder.recording || (!draft.trim() && !file && !pending)) return;
    lock.current = true; setBusy(true); setError("");
    let submitted = pending;
    try {
      let id = conversation;
      if (!id) {
        setPhase(t("starting"));
        const created = await request("/conversations", { method: "POST", body: { language: answerLang, crop_context: { crop: crop || null, district: district.trim() || null } } });
        id = created.id; setConversation(id);
      }
      if (!submitted) {
        let attachments = [];
        if (file) {
          setPhase(t("uploading")); setProgress(0);
          const att = await upload(id, file, setProgress);
          attachments = [att.attachment_id];
        }
        submitted = { conversation_id: id, client_request_id: crypto.randomUUID(), message: draft.trim(), language: answerLang, attachment_ids: attachments };
        setPending(submitted);
      }
      setPhase(t("thinking"));
      const answer = await request("/chat", { method: "POST", body: submitted, timeout: 110000 });
      setMessages((prev) => [...prev,
        { id: submitted.client_request_id, role: "user", content: submitted.message || (file?.type.startsWith("image/") ? t("photoQ") : t("audioQ")) },
        { id: answer.message_id, role: "assistant", content: answer.answer, response: answer },
      ]);
      setDraft(""); setFile(null); setPending(null);
      loadChats();
    } catch (err) {
      setError(err.message || "Couldn't reach the assistant.");
      // keep the same request id only when the result is uncertain, so a retry can't double-answer
      const canRetry = !err.status || ["request_pending", "conversation_busy"].includes(err.code) || err.status === 401;
      if (!canRetry) setPending(null);
    } finally { lock.current = false; setBusy(false); setPhase(""); }
  }

  async function deleteChat(id) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      await request(`/conversations/${id}`, { method: "DELETE" });
      if (id === conversation) { setConversation(null); setMessages([]); setFile(null); setPending(null); setDraft(""); }
      await loadChats();
    } catch (e) { setError(e.message); } finally { lock.current = false; setBusy(false); }
  }

  async function feedback(id, helpful) {
    try { await request("/feedback", { method: "POST", body: { message_id: id, helpful } }); setVotes((v) => ({ ...v, [id]: helpful })); }
    catch (e) { setError(e.message); }
  }

  const locked = busy || Boolean(pending) || recorder.recording || recorder.requesting;

  return (
    <div className="aw-ad" dir={ur ? "rtl" : "ltr"}>
        {/* ---------- history ---------- */}
        <aside className={`aw-ad-side ${showHistory ? "is-open" : ""}`} aria-label={t("chats")}>
          <button type="button" className="aw-ad-new" onClick={newChat} disabled={locked}><Plus size={18} aria-hidden="true" />{t("newChat")}</button>
          <div className="aw-ad-side-title">{t("chats")}</div>
          <nav className="aw-ad-history">
            {!chats.length && <p className="aw-ad-muted">{t("noChats")}</p>}
            {chats.map((c) => (
              <div key={c.id} className={`aw-ad-row ${conversation === c.id ? "is-active" : ""}`}>
                <button type="button" disabled={locked} onClick={() => openChat(c)}><MessageSquare size={15} aria-hidden="true" /><span dir="auto">{c.title}</span></button>
                <button type="button" className="aw-ad-del" aria-label={`${t("delete")}: ${c.title}`} disabled={locked} onClick={() => deleteChat(c.id)}><Trash2 size={14} /></button>
              </div>
            ))}
            {moreChats && <button type="button" className="aw-ad-link" onClick={() => loadChats(true)} disabled={locked}>{t("more")}</button>}
          </nav>
        </aside>
        {showHistory && <button type="button" className="aw-ad-scrim" aria-label="Close" onClick={() => setShowHistory(false)} />}

        {/* ---------- chat ---------- */}
        <section className="aw-ad-main">
          <div className="aw-ad-bar">
            <div className="aw-ad-title"><Leaf size={18} aria-hidden="true" />{t("title")}</div>
            <button type="button" className="aw-ad-chip aw-ad-only-mobile" onClick={() => setShowHistory(true)}><History size={16} aria-hidden="true" />{t("chats")}</button>
            <button type="button" className="aw-ad-chip aw-ad-only-mobile" onClick={newChat} disabled={locked}><Plus size={16} aria-hidden="true" />{t("newChat")}</button>
            <label className="aw-ad-chip">
              {t("answerLang")}
              <select value={answerLang} disabled={locked} onChange={(e) => setAnswerLang(e.target.value)}>
                <option value="ur">اردو</option>
                <option value="ur-Latn">Roman Urdu</option>
                <option value="en">English</option>
              </select>
            </label>
            <button type="button" className="aw-ad-icon aw-ad-close" onClick={onClose} aria-label={t("close")} title={t("close")}><X size={20} /></button>
          </div>

          <div className="aw-ad-scroll">
            {!messages.length ? (
              <div className="aw-ad-welcome">
                <span className="aw-ad-mark"><Sprout size={34} aria-hidden="true" /></span>
                <h2>{t("hello")}</h2>
                <p>{t("helloSub")}</p>
                <div className="aw-ad-suggest">
                  {SUGGEST.map((s) => {
                    const q = s.q[answerLang === "en" ? "en" : "ur"];
                    return (
                      <button key={s.en} type="button" disabled={locked} onClick={() => setDraft(q)}>
                        <s.icon size={20} aria-hidden="true" /><b>{ur ? s.ur : s.en}</b><span dir="auto">{q}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="aw-ad-context">
                  <label>{t("crop")}
                    <select value={crop} disabled={locked || Boolean(conversation)} onChange={(e) => setCrop(e.target.value)}>
                      <option value="">{t("any")}</option>
                      {[...new Set([...ADVISORY_CROPS, crop].filter(Boolean))].map((c) => <option key={c} value={c}>{CROP_NAMES[c]?.[lang] || findCrop(c)?.[lang] || c}</option>)}
                    </select>
                  </label>
                  <label>{t("district")}
                    <input value={district} maxLength={100} disabled={locked || Boolean(conversation)} placeholder={ur ? "مثلاً فیصل آباد" : "e.g. Faisalabad"} onChange={(e) => setDistrict(e.target.value)} />
                  </label>
                  <p>{t("ctxNote")}</p>
                </div>
              </div>
            ) : (
              <div className="aw-ad-msgs" aria-live="polite">
                {messages.map((m) => {
                  const a = m.response;
                  return (
                    <article key={m.id} className={`aw-ad-msg ${m.role === "assistant" ? "is-bot" : "is-you"}`}>
                      <div className="aw-ad-who">{m.role === "assistant" ? <><Leaf size={14} aria-hidden="true" />{t("bot")}</> : t("you")}</div>
                      {a?.status && STATUS[a.status] && <span className={`aw-ad-status s-${a.status}`}>{STATUS[a.status][lang] || STATUS[a.status].en}</span>}
                      {a?.interpreted_question && <p className="aw-ad-interp" dir="auto">{t("understood")}: {a.interpreted_question}</p>}
                      <p className="aw-ad-text" dir="auto">{m.content}</p>
                      {a?.follow_up_questions?.length > 0 && (
                        <div className="aw-ad-follow">{a.follow_up_questions.map((q, i) => <button key={i} type="button" dir="auto" disabled={locked} onClick={() => setDraft(q)}>{q}</button>)}</div>
                      )}
                      {a?.image_assessment && <PhotoCheck a={a.image_assessment} lang={lang} />}
                      {a?.sources?.length > 0 && (
                        <div className="aw-ad-sources"><span>{t("sources")}</span>
                          <ul>
                            {a.sources.map((s, i) => {
                              const label = `${s.title || s.id}${s.section ? ` · ${s.section}` : ""}`;
                              return (
                                <li key={s.id || s.url || i} dir="auto">
                                  {/^https?:\/\//.test(s.url || "") ? <a href={s.url} target="_blank" rel="noreferrer">{label}</a> : label}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                      {m.role === "assistant" && (
                        <div className="aw-ad-feedback"><span>{t("useful")}</span>
                          {[true, false].map((v) => (
                            <button key={String(v)} type="button" className="aw-ad-icon" aria-pressed={votes[m.id] === v} aria-label={v ? "Helpful" : "Not helpful"} disabled={locked} onClick={() => feedback(m.id, v)}>
                              {v ? <ThumbsUp size={15} /> : <ThumbsDown size={15} />}
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
                {moreMessages && <button type="button" className="aw-ad-link" disabled={locked} onClick={() => openChat({ id: conversation, language: answerLang }, true)}>{t("more")}</button>}
              </div>
            )}
            {busy && phase && (
              <div className="aw-ad-working" role="status"><LoaderCircle className="aw-ad-spin" size={18} aria-hidden="true" />{phase}{phase === t("uploading") && <progress value={progress} max="100" />}</div>
            )}
            <div ref={bottom} />
          </div>

          {/* ---------- composer ---------- */}
          <div className="aw-ad-compose-wrap">
            <div className="aw-ad-note"><Check size={14} aria-hidden="true" />{t("general")}</div>
            {error && (
              <div className="aw-ad-error" role="alert">
                <span>{error}</span>
                {pending && !busy && <button type="button" onClick={send}>{t("retry")}</button>}
                <button type="button" className="aw-ad-icon" aria-label="Dismiss" onClick={() => setError("")}><X size={16} /></button>
              </div>
            )}
            {pending && !busy && <p className="aw-ad-muted text-[13px]">{t("saved")} <button type="button" className="aw-ad-link" onClick={() => { setPending(null); setError(""); }}>{t("editNew")}</button></p>}
            <form className="aw-ad-compose" onSubmit={send}>
              {file && <Attachment file={file} label={t("remove")} onRemove={() => { if (!locked) setFile(null); }} />}
              <textarea
                aria-label={t("placeholder")} dir={answerLang === "ur" ? "rtl" : "ltr"} lang={answerLang === "ur" ? "ur" : "en"}
                placeholder={t("placeholder")} value={draft} maxLength={4000} disabled={locked} rows={2}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
              />
              <div className="aw-ad-tools">
                <div className="aw-ad-tools-l">
                  <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp,audio/*" onChange={(e) => { selectFile(e.target.files?.[0]); e.target.value = ""; }} />
                  <input ref={cameraPick} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { selectFile(e.target.files?.[0]); e.target.value = ""; }} />
                  <button type="button" className="aw-ad-tool" title={t("camera")} aria-label={t("camera")} disabled={locked} onClick={() => cameraPick.current?.click()}><Camera size={20} /></button>
                  <button type="button" className="aw-ad-tool" title={t("attach")} aria-label={t("attach")} disabled={locked} onClick={() => picker.current?.click()}><Paperclip size={20} /></button>
                  <button type="button" className={`aw-ad-tool ${recorder.recording ? "is-rec" : ""}`} aria-label={recorder.recording ? t("stop") : t("record")} title={recorder.recording ? t("stop") : t("record")}
                    disabled={busy || Boolean(pending) || recorder.requesting} onClick={recorder.recording ? recorder.stop : recorder.start}>
                    {recorder.recording ? <Square size={18} /> : <Mic size={20} />}
                  </button>
                  <span className="aw-ad-hint">{recorder.recording ? `${t("recording")} ${recorder.seconds}s / 60s` : recorder.requesting ? t("waitingMic") : t("hint")}</span>
                </div>
                <button type="submit" className="aw-ad-send" aria-label={t("send")} disabled={busy || recorder.recording || recorder.requesting || Boolean(pending) || (!draft.trim() && !file)}>
                  {busy ? <LoaderCircle className="aw-ad-spin" size={20} /> : <ArrowUp size={22} />}
                </button>
              </div>
            </form>
            <p className="aw-ad-privacy">{t("privacy")}</p>
          </div>
        </section>
    </div>
  );
}
