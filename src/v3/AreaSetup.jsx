// ============================================================
// AgriWatch — one-time "choose your exact area" step for accounts created
// before the sign-up area picker existed (they only have a district saved).
// District is fixed (it was approved at sign-up); the user picks tehsil and
// nearest modeled town, and the choice is saved to their account.
// ============================================================
import { useMemo, useState } from "react";
import { Check, Loader2, MapPin, Navigation, Building2 } from "lucide-react";
import { saveMyArea } from "./api";

const tx = (ur, en, u) => (ur ? u : en);

import { urduName } from "./plain/urduNames";

export default function AreaSetup({ role, items, districtId, lang, onSaved, onLater }) {
  const ur = lang === "ur";
  const nm = (name) => (ur ? urduName(name) : name);
  const district = items.find((r) => r.loc_id === districtId);
  const tehsils = useMemo(() => items.filter((r) => r.level === "tehsil" && r.dist_id === districtId).sort((a, b) => a.name.localeCompare(b.name)), [items, districtId]);
  const [tehsil, setTehsil] = useState(null);
  const [town, setTown] = useState(null);
  const towns = useMemo(() => items.filter((r) => r.level === "settlement" && r.dist_id === districtId && (!tehsil || r.teh_id === tehsil.loc_id)).sort((a, b) => a.name.localeCompare(b.name)), [items, districtId, tehsil]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const area = town || tehsil || district;

  async function save() {
    if (!area) return;
    setBusy(true); setError("");
    try {
      await saveMyArea(role, { loc_id: area.loc_id, tehsil: tehsil?.name || "", city: town?.name || "" });
      onSaved(area.loc_id);
    } catch (e) {
      setError(e?.message || "Could not save your area. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!district) return null;
  return (
    <section className="aw-area-setup animate-fade-up" dir={ur ? "rtl" : "ltr"}>
      <div className="aw-area-setup-head">
        <span className="loc-summary-icon"><MapPin size={16} /></span>
        <div>
          <h3>{tx(ur, "Choose your exact area", "اپنا درست علاقہ منتخب کریں")}</h3>
          <p>{tx(ur, `Your account has ${district.name} district. Pick your tehsil and nearest town so your forecasts are for your own area. You only need to do this once.`, `آپ کے اکاؤنٹ میں ضلع ${nm(district.name)} ہے۔ اپنی تحصیل اور قریبی قصبہ منتخب کریں تاکہ پیش گوئی آپ کے اپنے علاقے کی ہو۔ یہ صرف ایک بار کرنا ہے۔`)}</p>
        </div>
      </div>

      <div className="loc-step">
        <label className="auth-label flex items-center gap-1.5"><Navigation size={12} /> {tx(ur, "Tehsil", "تحصیل")}</label>
        <div className="loc-chips" role="radiogroup">
          <button type="button" className={`loc-chip loc-chip-area ${!tehsil ? "is-on" : ""}`} onClick={() => { setTehsil(null); setTown(null); }}>
            {!tehsil && <Check size={13} />}{tx(ur, "Whole district", "پورا ضلع")}
          </button>
          {tehsils.map((t) => (
            <button type="button" key={t.loc_id} className={`loc-chip ${tehsil?.loc_id === t.loc_id ? "is-on" : ""}`} onClick={() => { setTehsil(t); setTown(null); }}>
              {tehsil?.loc_id === t.loc_id && <Check size={13} />}{nm(t.name)}
            </button>
          ))}
        </div>
      </div>

      {towns.length > 0 && (
        <div className="loc-step" key={tehsil?.loc_id || "all"}>
          <label className="auth-label flex items-center gap-1.5"><Building2 size={12} /> {tx(ur, "Nearest town (optional)", "قریبی قصبہ (اختیاری)")}</label>
          <div className="loc-chips loc-chips-scroll" role="radiogroup">
            <button type="button" className={`loc-chip loc-chip-area ${!town ? "is-on" : ""}`} onClick={() => setTown(null)}>
              {!town && <Check size={13} />}{tehsil ? tx(ur, `Whole ${tehsil.name} tehsil`, `پوری ${nm(tehsil.name)} تحصیل`) : tx(ur, "No specific town", "کوئی خاص قصبہ نہیں")}
            </button>
            {towns.map((t) => (
              <button type="button" key={t.loc_id} className={`loc-chip ${town?.loc_id === t.loc_id ? "is-on" : ""}`} onClick={() => setTown(t)}>
                {town?.loc_id === t.loc_id && <Check size={13} />}{nm(t.name)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="loc-summary">
        <span className="loc-summary-icon"><MapPin size={16} /></span>
        <div className="min-w-0">
          <p className="loc-summary-kicker">{town ? tx(ur, "Town forecast", "قصبے کی پیش گوئی") : tehsil ? tx(ur, "Tehsil forecast", "تحصیل کی پیش گوئی") : tx(ur, "District forecast", "ضلعی پیش گوئی")}</p>
          <p className="loc-summary-name">{[town?.name, tehsil?.name, district.name, district.province].filter((x, i, a) => x && a.indexOf(x) === i).map(nm).join(" · ")}</p>
        </div>
      </div>

      {error && <div className="auth-error mt-3">{error}</div>}
      <div className="aw-area-setup-actions">
        <button type="button" className="auth-primary-btn !w-auto px-6" disabled={busy} onClick={save}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {tx(ur, "Save my area", "میرا علاقہ محفوظ کریں")}
        </button>
        <button type="button" className="aw-area-later" onClick={onLater} disabled={busy}>{tx(ur, "Later", "بعد میں")}</button>
      </div>
    </section>
  );
}
