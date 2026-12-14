import { Plus, Trash2, Home, Droplets } from "lucide-react";
import { CROPS, CROP_GROUPS } from "../v3/crops/cropTable";
import { FARMING_STATUS, WATER_SOURCES, AREA_UNITS, toAcres } from "../services/farmerVerificationService";
import { positiveDecimal, sanitizeFieldName } from "../utils/formValidation";
import "../styles/verification.css";

export const EMPTY_FIELD = { fieldName: "", crop: "", area: "", unit: "acre", waterSource: "" };
export const EMPTY_FARM = { village: "", farmingStatus: "", fields: [{ ...EMPTY_FIELD }] };

const CROPS_BY_GROUP = CROP_GROUPS
  .map((g) => ({ ...g, crops: CROPS.filter((c) => c.group === g.id).sort((a, b) => a.en.localeCompare(b.en)) }))
  .filter((g) => g.crops.length);

// Returns an error message, or "" when the farm details are complete.
export function farmDetailsError(farm, ur = false) {
  const L = (en, u) => (ur ? u : en);
  if (!farm.farmingStatus) return L("Tell us how you farm this land (own, family, rented or batai).", "بتائیں آپ یہ زمین کیسے کاشت کرتے ہیں (اپنی، خاندانی، ٹھیکہ یا بٹائی)۔");
  const bad = farm.fields.find((f) => !f.fieldName.trim() || !f.crop || toAcres(f.area, f.unit) <= 0 || !f.waterSource);
  if (bad) return L("For every field, add a name, crop, area and water source.", "ہر کھیت کا نام، فصل، رقبہ اور پانی کا ذریعہ لکھیں۔");
  return "";
}

// Shape that createFarmerFields() understands (area always in acres).
export function farmFieldsForSave(farm) {
  return farm.fields.map((f) => ({ fieldName: f.fieldName.trim(), crop: f.crop, areaAcres: toAcres(f.area, f.unit), waterSource: f.waterSource }));
}

export function totalAcres(farm) {
  return Math.round(farm.fields.reduce((s, f) => s + toAcres(f.area, f.unit), 0) * 100) / 100;
}

export default function FarmDetailsFields({ value, onChange, lang }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const set = (patch) => onChange({ ...value, ...patch });
  const setField = (i, patch) => set({ fields: value.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });

  return (
    <div className="vf-stack">
      <div>
        <label className="auth-label">{L("Village / mouza", "گاؤں / موضع")} <span className="vf-opt">{L("(deh in Sindh)", "(سندھ میں دیہہ)")}</span></label>
        <div className="vf-input-icon mt-1.5">
          <Home size={15} />
          <input value={value.village} maxLength={80} onChange={(e) => set({ village: e.target.value.replace(/[^\p{L}\p{N} .,'-]/gu, "") })} placeholder={L("e.g. Chak 45 GB", "مثلاً چک 45 گ ب")} className="form-input" />
        </div>
        <p className="vf-hint">{L("Optional, but it helps officers match land records.", "اختیاری، مگر اس سے ریکارڈ ملانے میں آسانی ہوتی ہے۔")}</p>
      </div>

      <fieldset>
        <legend className="auth-label">{L("How do you farm this land?", "آپ یہ زمین کیسے کاشت کرتے ہیں؟")}</legend>
        <div className="vf-choice-grid mt-1.5">
          {FARMING_STATUS.map((s) => (
            <button key={s.id} type="button" aria-pressed={value.farmingStatus === s.id} onClick={() => set({ farmingStatus: s.id })} className={`vf-choice ${value.farmingStatus === s.id ? "is-on" : ""}`}>
              {ur ? s.ur : s.en}
            </button>
          ))}
        </div>
        <p className="vf-hint">{L("Tenants and sharecroppers are farmers too — everyone gets the same advice.", "ٹھیکیدار اور ہاری بھی کسان ہیں — سب کو یکساں مشورہ ملتا ہے۔")}</p>
      </fieldset>

      <div className="vf-stack">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="auth-label">{L("Your fields", "آپ کے کھیت")}</p>
            <p className="vf-hint !mt-0.5">{L("Add each field separately if crops or water differ.", "اگر فصل یا پانی الگ ہو تو ہر کھیت الگ لکھیں۔")}</p>
          </div>
          {value.fields.length < 10 && (
            <button type="button" onClick={() => set({ fields: [...value.fields, { ...EMPTY_FIELD }] })} className="text-xs text-primary font-semibold flex items-center gap-1 shrink-0">
              <Plus size={13} /> {L("Add field", "کھیت شامل کریں")}
            </button>
          )}
        </div>

        {value.fields.map((f, i) => (
          <div key={i} className="profile-field-card">
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold">{L("Field", "کھیت")} {i + 1}</span>
              {value.fields.length > 1 && (
                <button type="button" onClick={() => set({ fields: value.fields.filter((_, j) => j !== i) })} className="text-xs text-danger flex gap-1 items-center">
                  <Trash2 size={12} /> {L("Remove", "ہٹائیں")}
                </button>
              )}
            </div>
            <input value={f.fieldName} onChange={(e) => setField(i, { fieldName: sanitizeFieldName(e.target.value) })} placeholder={L("Field name, e.g. Near the canal", "کھیت کا نام، مثلاً نہر والا")} className="form-input" aria-label={L("Field name", "کھیت کا نام")} />
            <select value={f.crop} onChange={(e) => setField(i, { crop: e.target.value })} className="form-select" aria-label={L("Crop", "فصل")}>
              <option value="">{L("Choose crop", "فصل منتخب کریں")}</option>
              {CROPS_BY_GROUP.map((g) => (
                <optgroup key={g.id} label={ur ? g.ur : g.en}>
                  {g.crops.map((c) => <option key={c.id} value={c.id}>{ur ? `${c.ur} (${c.en})` : `${c.en} (${c.ur})`}</option>)}
                </optgroup>
              ))}
            </select>
            <div className="vf-area">
              <input inputMode="decimal" value={f.area} onChange={(e) => setField(i, { area: positiveDecimal(e.target.value) })} placeholder={L("Area", "رقبہ")} className="form-input" aria-label={L("Area", "رقبہ")} />
              <div className="vf-seg" role="group" aria-label={L("Unit", "اکائی")}>
                {AREA_UNITS.map((u) => (
                  <button key={u.id} type="button" aria-pressed={f.unit === u.id} onClick={() => setField(i, { unit: u.id })} className={f.unit === u.id ? "is-on" : ""}>{ur ? u.ur : u.en}</button>
                ))}
              </div>
            </div>
            {f.unit === "kanal" && Number(f.area) > 0 && <p className="vf-hint !mt-0">= {toAcres(f.area, "kanal")} {L("acres (8 kanal = 1 acre)", "ایکڑ (8 کنال = 1 ایکڑ)")}</p>}
            <div>
              <p className="vf-mini-label"><Droplets size={12} /> {L("Water for this field", "اس کھیت کا پانی")}</p>
              <div className="vf-chip-row">
                {WATER_SOURCES.map((w) => (
                  <button key={w.id} type="button" aria-pressed={f.waterSource === w.id} onClick={() => setField(i, { waterSource: w.id })} className={`vf-chip ${f.waterSource === w.id ? "is-on" : ""}`}>{ur ? w.ur : w.en}</button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
