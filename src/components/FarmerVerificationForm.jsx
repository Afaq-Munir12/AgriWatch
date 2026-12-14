import { useEffect, useState } from "react";
import { BadgeCheck, Camera, Clock, FileText, Info, Loader2, ShieldCheck, X, AlertTriangle } from "lucide-react";
import {
  EMPTY_DRAFT,
  PROOF_TYPES,
  VERIFY_STATUS,
  PROOF_BY_ID,
  checkFile,
  cnicDigits,
  cnicError,
  formatCnic,
  getMyVerification,
  submitVerification,
  verificationDraftError,
} from "../services/farmerVerificationService";
import "../styles/verification.css";

// One photo slot (CNIC front, CNIC back, proof…)
function FileSlot({ label, file, onPick, onClear, ur }) {
  const [err, setErr] = useState("");
  return (
    <div className={`vf-slot ${file ? "has-file" : ""}`}>
      {file ? (
        <>
          <FileText size={16} className="text-primary shrink-0" />
          <span className="vf-slot-name">{file.name}</span>
          <button type="button" onClick={onClear} aria-label={ur ? "ہٹائیں" : "Remove"} className="vf-slot-x"><X size={14} /></button>
        </>
      ) : (
        <label className="vf-slot-pick">
          <Camera size={16} className="text-primary shrink-0" />
          <span>{label}</span>
          <input
            type="file"
            accept="image/*,.pdf"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const problem = checkFile(f, ur);
              setErr(problem);
              if (!problem) onPick(f);
            }}
          />
        </label>
      )}
      {err && <p className="vf-err">{err}</p>}
    </div>
  );
}

// Controlled form: value = draft, onChange(draft)
export function FarmerVerificationForm({ value, onChange, lang }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const d = value || EMPTY_DRAFT;
  const set = (patch) => onChange({ ...d, ...patch });
  const proof = PROOF_BY_ID[d.proof];
  const cnicMsg = cnicDigits(d.cnic).length === 13 ? cnicError(d.cnic, ur) : "";

  return (
    <div className="vf-stack">
      <fieldset>
        <legend className="auth-label">{L("Which proof can you give?", "آپ کون سا ثبوت دے سکتے ہیں؟")}</legend>
        <div className="vf-proof-grid mt-1.5">
          {PROOF_TYPES.map((p) => (
            <button key={p.id} type="button" aria-pressed={d.proof === p.id} onClick={() => set({ proof: p.id })} className={`vf-proof ${d.proof === p.id ? "is-on" : ""}`}>
              <strong>{ur ? p.ur : p.en}</strong>
              <span>{ur ? p.who.ur : p.who.en}</span>
            </button>
          ))}
        </div>
        <p className="vf-hint">{L("Any one is enough. No papers at all? Ask your numberdar or agriculture field assistant for a short signed letter.", "کوئی ایک کافی ہے۔ کوئی کاغذ نہیں؟ نمبردار یا زراعت فیلڈ اسسٹنٹ سے دستخط شدہ مختصر خط لے لیں۔")}</p>
      </fieldset>

      <div className="vf-two">
        <div>
          <label className="auth-label">{L("CNIC number", "شناختی کارڈ نمبر")}</label>
          <input
            value={formatCnic(d.cnic)}
            onChange={(e) => set({ cnic: cnicDigits(e.target.value) })}
            inputMode="numeric"
            autoComplete="off"
            placeholder="35201-1234567-1"
            className={`form-input mt-1.5 font-mono ${cnicMsg ? "!border-danger" : ""}`}
            dir="ltr"
          />
          <p className={cnicMsg ? "vf-err" : "vf-hint"}>{cnicMsg || L("Only the first 5 and last digit are saved.", "صرف پہلے 5 اور آخری ہندسہ محفوظ ہوتا ہے۔")}</p>
        </div>
        <div>
          <label className="auth-label">{L("Father's / husband's name", "والد / شوہر کا نام")} <span className="vf-opt">{L("(optional)", "(اختیاری)")}</span></label>
          <input value={d.fatherName} maxLength={80} onChange={(e) => set({ fatherName: e.target.value.replace(/[^\p{L} .'-]/gu, "") })} className="form-input mt-1.5" placeholder={L("As on your CNIC / Fard", "جیسا شناختی کارڈ / فرد پر ہے")} />
          <p className="vf-hint">{L("Helps match a Fard that is in your father's name.", "والد کے نام والی فرد ملانے میں مدد دیتا ہے۔")}</p>
        </div>
      </div>

      {d.proof === "govt_card" && (
        <div>
          <label className="auth-label">{L("Kissan Card / Hari Card number", "کسان کارڈ / ہاری کارڈ نمبر")}</label>
          <input value={d.govtCard} maxLength={40} onChange={(e) => set({ govtCard: e.target.value.replace(/[^A-Za-z0-9 -]/g, "") })} className="form-input mt-1.5 font-mono" dir="ltr" />
        </div>
      )}

      <div>
        <p className="auth-label">{L("Photos", "تصاویر")}</p>
        <div className="vf-slots mt-1.5">
          <FileSlot ur={ur} label={L("CNIC — front", "شناختی کارڈ — سامنے")} file={d.cnicFront} onPick={(f) => set({ cnicFront: f })} onClear={() => set({ cnicFront: null })} />
          <FileSlot ur={ur} label={L("CNIC — back", "شناختی کارڈ — پیچھے")} file={d.cnicBack} onPick={(f) => set({ cnicBack: f })} onClear={() => set({ cnicBack: null })} />
          {d.proofFiles.map((f, i) => (
            <FileSlot key={`${f.name}-${i}`} ur={ur} label="" file={f} onPick={() => {}} onClear={() => set({ proofFiles: d.proofFiles.filter((_, j) => j !== i) })} />
          ))}
          {d.proofFiles.length < 3 && (
            <FileSlot
              ur={ur}
              label={proof ? (ur ? proof.upload.ur : proof.upload.en) + (d.proofFiles.length ? L(" (another page)", " (اگلا صفحہ)") : "") : L("Proof document", "ثبوت کی دستاویز")}
              file={null}
              onPick={(f) => set({ proofFiles: [...d.proofFiles, f] })}
              onClear={() => {}}
            />
          )}
        </div>
        <p className="vf-hint">{L("Clear photo, all four corners visible. Photo or PDF, under 5 MB each.", "صاف تصویر، چاروں کونے نظر آئیں۔ تصویر یا PDF، ہر ایک 5 MB سے کم۔")}</p>
      </div>

      <label className="vf-tick">
        <input type="checkbox" checked={Boolean(d.simOwn)} onChange={(e) => set({ simOwn: e.target.checked })} />
        <span>{L("The SIM I signed up with is registered on my own CNIC.", "جس سم سے سائن اپ کیا وہ میرے اپنے شناختی کارڈ پر رجسٹرڈ ہے۔")}</span>
      </label>

      <p className="vf-privacy"><ShieldCheck size={14} /> {L("Only AgriWatch admins see these photos. They are deleted as soon as a decision is made — we keep only the result.", "یہ تصاویر صرف AgriWatch ایڈمن دیکھتے ہیں۔ فیصلہ ہوتے ہی حذف کر دی جاتی ہیں — صرف نتیجہ رکھا جاتا ہے۔")}</p>
    </div>
  );
}

export function VerifyBadge({ status, lang, small = false }) {
  const s = VERIFY_STATUS[status] || VERIFY_STATUS.none;
  const Icon = status === "verified" ? BadgeCheck : status === "pending" ? Clock : status === "none" ? Info : AlertTriangle;
  return (
    <span className={`vf-badge tone-${s.tone} ${small ? "is-small" : ""}`}>
      <Icon size={small ? 11 : 13} /> {lang === "ur" ? s.ur : s.en}
    </span>
  );
}

// Self-contained card for the farmer's Settings page.
export function FarmerVerificationCard({ userId, lang }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    getMyVerification(userId).then((r) => live && setInfo(r || { verification_status: "none" })).catch(() => live && setInfo({ verification_status: "none" }));
    return () => { live = false; };
  }, [userId]);

  if (!info) return <div className="vf-card"><Loader2 size={16} className="animate-spin text-primary" /></div>;

  const status = info.verification_status || "none";
  const canSubmit = ["none", "needs_info", "rejected"].includes(status) && !info.notInstalled;

  async function submit(e) {
    e.preventDefault();
    const problem = verificationDraftError(draft, ur);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await submitVerification(userId, draft, ur);
      setInfo((p) => ({ ...p, verification_status: "pending", verification_note: null, verification_proof: draft.proof, verification_submitted_at: new Date().toISOString() }));
      setOpen(false);
      setDraft(EMPTY_DRAFT);
    } catch (err) {
      setError(err?.message || L("Could not send your documents.", "دستاویزات نہیں بھیجی جا سکیں۔"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="vf-card" dir={ur ? "rtl" : "ltr"}>
      <div className="vf-card-head">
        <div>
          <h3>{L("Farmer verification", "کسان کی تصدیق")} <span className="vf-opt">{L("(optional)", "(اختیاری)")}</span></h3>
          <p>{L("You already have full access. Verification adds a badge so your reports count as official farm data.", "آپ کو پہلے ہی مکمل رسائی حاصل ہے۔ تصدیق سے آپ کی رپورٹس سرکاری زرعی ڈیٹا میں شمار ہوتی ہیں۔")}</p>
        </div>
        <VerifyBadge status={status} lang={lang} />
      </div>

      {status === "pending" && (
        <p className="vf-note tone-warn">{L("An AgriWatch admin will check your documents, usually within a few days. You can keep using everything meanwhile.", "AgriWatch ایڈمن عام طور پر چند دنوں میں آپ کے کاغذات دیکھے گا۔ اس دوران آپ سب کچھ استعمال کر سکتے ہیں۔")}</p>
      )}
      {status === "verified" && (
        <p className="vf-note tone-good">{L("Verified", "تصدیق شدہ")}{info.verification_proof ? ` · ${ur ? PROOF_BY_ID[info.verification_proof]?.ur : PROOF_BY_ID[info.verification_proof]?.en}` : ""}{info.verified_at ? ` · ${new Date(info.verified_at).toLocaleDateString()}` : ""}</p>
      )}
      {(status === "needs_info" || status === "rejected") && info.verification_note && (
        <p className="vf-note tone-warn"><strong>{L("Admin's note:", "ایڈمن کا پیغام:")}</strong> {info.verification_note}</p>
      )}
      {info.notInstalled && <p className="vf-note">{L("Verification will open once the admin finishes setting it up.", "ایڈمن کی سیٹنگ مکمل ہونے پر تصدیق شروع ہو گی۔")}</p>}

      {canSubmit && !open && (
        <button type="button" onClick={() => setOpen(true)} className="btn-animated auth-primary-btn !w-auto px-5">
          <ShieldCheck size={15} /> {status === "none" ? L("Get verified", "تصدیق کروائیں") : L("Send documents again", "دستاویزات دوبارہ بھیجیں")}
        </button>
      )}

      {canSubmit && open && (
        <form onSubmit={submit} className="vf-stack">
          <FarmerVerificationForm value={draft} onChange={(v) => { setDraft(v); setError(""); }} lang={lang} />
          {error && <div className="auth-error">{error}</div>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-animated auth-primary-btn !w-auto px-5">
              {busy && <Loader2 size={15} className="animate-spin" />} {L("Send for checking", "جانچ کے لیے بھیجیں")}
            </button>
            <button type="button" onClick={() => { setOpen(false); setError(""); }} className="vf-ghost">{L("Cancel", "منسوخ")}</button>
          </div>
        </form>
      )}
    </section>
  );
}
