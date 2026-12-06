// Sign-up location picker: District (FastAPI list, searchable) → Tehsil → City / town / village
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Building2, Check, ChevronDown, Loader2, MapPin, Navigation, PencilLine, Search } from "lucide-react";
import { getDistrictLocations, getDistrictMetaLookup, normKey } from "../services/locationService";

const tx = (lang, en, ur) => (lang === "ur" ? ur : en);

/* ---------------- searchable district box ---------------- */
export function DistrictCombo({ districts, value, onChange, label, lang = "en", required = true, loading = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [metaOf, setMetaOf] = useState(() => () => ({ province: "", keys: [] }));
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();

  useEffect(() => { let live = true; getDistrictMetaLookup().then((f) => live && setMetaOf(() => f)); return () => { live = false; }; }, []);
  const provinceOf = (name) => metaOf(name).province;
  useEffect(() => {
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const matches = useMemo(() => {
    const q = normKey(query);
    const list = districts.map((d) => { const m = metaOf(d.name); return { ...d, province: m.province, keys: m.keys }; });
    // match the shown name, old / alternate names (e.g. Nawabshah, DG Khan) and province
    const hit = q ? list.filter((d) => normKey(d.name).includes(q) || d.keys.some((k) => k.includes(q)) || normKey(d.province).startsWith(q)) : list;
    return hit.sort((a, b) => (q ? normKey(a.name).indexOf(q) - normKey(b.name).indexOf(q) : 0) || a.name.localeCompare(b.name)).slice(0, 80);
  }, [districts, query, metaOf]);

  function choose(d) { onChange(d.name, d.province); setQuery(""); setOpen(false); }
  function onKey(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && open && matches[active]) { e.preventDefault(); choose(matches[active]); }
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div className="loc-field" ref={boxRef}>
      <label className="auth-label flex items-center gap-1.5"><MapPin size={12} /> {label}</label>
      <div className={`loc-combo ${open ? "is-open" : ""} ${value ? "has-value" : ""}`}>
        <Search size={15} className="loc-combo-icon" />
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          required={required && !value}
          value={open ? query : value}
          placeholder={loading ? tx(lang, "Loading districts…", "اضلاع لوڈ ہو رہے ہیں…") : tx(lang, "Search your district…", "اپنا ضلع تلاش کریں…")}
          onFocus={() => { setOpen(true); setActive(0); }}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
          onKeyDown={onKey}
          className="loc-combo-input"
          autoComplete="off"
        />
        {value && !open && <span className="loc-combo-prov">{provinceOf(value)}</span>}
        {loading ? <Loader2 size={15} className="animate-spin text-ink/40" /> : <ChevronDown size={15} className="loc-combo-chevron" onClick={() => { setOpen((o) => !o); inputRef.current?.focus(); }} />}
        {open && (
          <ul id={listId} role="listbox" className="loc-combo-list">
            {matches.length === 0 && <li className="loc-combo-empty">{tx(lang, "No district matches", "کوئی ضلع نہیں ملا")}</li>}
            {matches.map((d, i) => (
              <li
                key={d.id ?? d.name}
                role="option"
                aria-selected={d.name === value}
                className={`${i === active ? "is-active" : ""} ${d.name === value ? "is-selected" : ""}`}
                style={{ "--i": Math.min(i, 12) }}
                onPointerDown={(e) => { e.preventDefault(); choose(d); }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="truncate">{d.name}</span>
                {d.province && <em>{d.province}</em>}
                {d.name === value && <Check size={14} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------------- full picker ---------------- */
// District → Tehsil → nearest forecast town (the 1,340 places AgriWatch models).
// value: { district, province, tehsil, city, loc_id }  — loc_id is the forecast area used for this account.
export default function LocationPicker({ districts, value, onChange, lang = "en", requireTehsil = false, districtsLoading = false, districtLabel }) {
  const [info, setInfo] = useState({ province: "", tehsils: [], tehsilIds: {}, towns: [], cities: [], districtId: "", source: "none" });
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [otherTehsil, setOtherTehsil] = useState(false);
  const [villageMode, setVillageMode] = useState(false);
  const [townQuery, setTownQuery] = useState("");
  const cityListId = useId();
  const set = (patch) => onChange({ ...value, ...patch });

  useEffect(() => {
    if (!value.district) { setInfo({ province: "", tehsils: [], tehsilIds: {}, towns: [], cities: [], districtId: "", source: "none" }); return; }
    let live = true;
    setLoadingInfo(true);
    getDistrictLocations(value.district).then((r) => {
      if (!live) return;
      setInfo(r);
      setLoadingInfo(false);
      const patch = {};
      if (r.province && r.province !== value.province) patch.province = r.province;
      if (!value.loc_id && r.districtId) patch.loc_id = r.districtId;
      if (Object.keys(patch).length) onChange({ ...value, ...patch });
      setOtherTehsil(Boolean(value.tehsil) && r.tehsils.length > 0 && !r.tehsils.includes(value.tehsil));
      setVillageMode(Boolean(value.city) && !r.towns.some((t) => t.name === value.city));
    });
    return () => { live = false; };
  }, [value.district]); // eslint-disable-line react-hooks/exhaustive-deps

  const modeled = info.source === "api";
  const tehsilId = info.tehsilIds?.[value.tehsil] || "";
  const areaId = tehsilId || info.districtId || "";
  const townsHere = useMemo(() => {
    const list = value.tehsil && !otherTehsil ? info.towns.filter((t) => t.tehsil === value.tehsil) : info.towns;
    const q = normKey(townQuery);
    return q ? list.filter((t) => normKey(t.name).includes(q)) : list;
  }, [info.towns, value.tehsil, otherTehsil, townQuery]);
  const pickedTown = info.towns.find((t) => t.loc_id === value.loc_id) || null;
  const citySuggestions = useMemo(() => [...new Set([...(info.cities || []), ...(info.tehsils || [])])], [info]);

  const chooseTehsil = (name) => { setOtherTehsil(false); setVillageMode(false); setTownQuery(""); set({ tehsil: name, city: "", loc_id: info.tehsilIds?.[name] || info.districtId || "" }); };
  const chooseTown = (t) => { setVillageMode(false); set({ city: t.name, loc_id: t.loc_id, ...(t.tehsil && !value.tehsil ? { tehsil: t.tehsil } : {}) }); };
  const chooseWholeArea = () => { setVillageMode(false); set({ city: "", loc_id: areaId }); };

  const areaName = pickedTown?.name || (tehsilId ? value.tehsil : value.district);
  const areaKind = pickedTown ? tx(lang, "Town forecast", "قصبے کی پیش گوئی") : tehsilId ? tx(lang, "Tehsil forecast", "تحصیل کی پیش گوئی") : tx(lang, "District forecast", "ضلعی پیش گوئی");

  return (
    <div className="loc-picker">
      <DistrictCombo
        districts={districts}
        value={value.district}
        loading={districtsLoading}
        lang={lang}
        label={districtLabel || tx(lang, "District", "ضلع")}
        onChange={(district, province) => { setOtherTehsil(false); setVillageMode(false); setTownQuery(""); onChange({ district, province: province || "", tehsil: "", city: "", loc_id: "" }); }}
      />

      {value.district && (
        <div className="loc-step" key={`t-${value.district}`}>
          <div className="flex items-center justify-between gap-3">
            <label className="auth-label flex items-center gap-1.5"><Navigation size={12} /> {tx(lang, "Tehsil", "تحصیل")}{!requireTehsil && <span className="normal-case tracking-normal font-medium text-ink/35"> · {tx(lang, "optional", "اختیاری")}</span>}</label>
            {info.source !== "none" && !loadingInfo && <span className="loc-source">{modeled ? tx(lang, "AgriWatch forecast areas", "ایگری واچ پیش گوئی کے علاقے") : tx(lang, "Official revenue list", "سرکاری فہرست")}</span>}
          </div>
          {loadingInfo ? (
            <div className="loc-chips">{[0, 1, 2, 3].map((i) => <span key={i} className="skeleton h-9 w-24" />)}</div>
          ) : (
            <>
              <div className="loc-chips" role="radiogroup" aria-label={tx(lang, "Tehsil", "تحصیل")}>
                {info.tehsils.map((tName, i) => {
                  const on = value.tehsil === tName && !otherTehsil;
                  return (
                    <button type="button" key={tName} role="radio" aria-checked={on} style={{ "--i": i }} className={`loc-chip ${on ? "is-on" : ""}`} onClick={() => chooseTehsil(tName)}>
                      {on && <Check size={13} />}{tName}
                    </button>
                  );
                })}
                <button type="button" role="radio" aria-checked={otherTehsil} style={{ "--i": info.tehsils.length }}
                  className={`loc-chip loc-chip-other ${otherTehsil || !info.tehsils.length ? "is-on" : ""}`}
                  onClick={() => { setOtherTehsil(true); set({ tehsil: "", loc_id: info.districtId || value.loc_id }); }}>
                  <PencilLine size={13} /> {info.tehsils.length ? tx(lang, "Other / not listed", "دیگر / فہرست میں نہیں") : tx(lang, "Type your tehsil", "تحصیل لکھیں")}
                </button>
              </div>
              {(otherTehsil || !info.tehsils.length) && (
                <input className="form-input loc-step-input" required={requireTehsil} value={value.tehsil} maxLength={80} autoFocus={otherTehsil}
                  placeholder={tx(lang, "Enter your tehsil name", "اپنی تحصیل کا نام لکھیں")}
                  onChange={(e) => set({ tehsil: e.target.value.replace(/[^\p{L}\s.'-]/gu, "") })} />
              )}
            </>
          )}
        </div>
      )}

      {value.district && !loadingInfo && modeled && info.towns.length > 0 && (
        <div className="loc-step" key={`town-${value.district}-${value.tehsil}`} style={{ animationDelay: ".06s" }}>
          <div className="flex items-center justify-between gap-3">
            <label className="auth-label flex items-center gap-1.5"><Building2 size={12} /> {tx(lang, "Nearest town", "قریبی قصبہ")}<span className="normal-case tracking-normal font-medium text-ink/35"> · {tx(lang, "for a more local forecast", "زیادہ مقامی پیش گوئی کے لیے")}</span></label>
          </div>
          {(value.tehsil ? townsHere.length > 8 : info.towns.length > 8) && (
            <div className="relative mb-2">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
              <input className="form-input !pl-9 !min-h-[40px] text-sm" value={townQuery} onChange={(e) => setTownQuery(e.target.value)} placeholder={tx(lang, "Search towns…", "قصبہ تلاش کریں…")} />
            </div>
          )}
          <div className="loc-chips loc-chips-scroll" role="radiogroup" aria-label={tx(lang, "Nearest town", "قریبی قصبہ")}>
            <button type="button" role="radio" aria-checked={!pickedTown && !villageMode} className={`loc-chip loc-chip-area ${!pickedTown && !villageMode ? "is-on" : ""}`} onClick={chooseWholeArea}>
              {!pickedTown && !villageMode && <Check size={13} />}{tehsilId ? tx(lang, `Whole ${value.tehsil} tehsil`, `پوری ${value.tehsil} تحصیل`) : tx(lang, "Whole district", "پورا ضلع")}
            </button>
            {townsHere.map((t, i) => {
              const on = pickedTown?.loc_id === t.loc_id;
              return (
                <button type="button" key={t.loc_id} role="radio" aria-checked={on} style={{ "--i": Math.min(i, 14) }} className={`loc-chip ${on ? "is-on" : ""}`} onClick={() => chooseTown(t)} title={t.tehsil ? `${t.name} · ${t.tehsil}` : t.name}>
                  {on && <Check size={13} />}{t.name}{!value.tehsil && t.tehsil && <em className="loc-chip-sub">{t.tehsil}</em>}
                </button>
              );
            })}
            <button type="button" role="radio" aria-checked={villageMode} className={`loc-chip loc-chip-other ${villageMode ? "is-on" : ""}`} onClick={() => { setVillageMode(true); set({ city: "", loc_id: areaId }); }}>
              <PencilLine size={13} /> {tx(lang, "My village isn't listed", "میرا گاؤں فہرست میں نہیں")}
            </button>
          </div>
          {townsHere.length === 0 && townQuery && <p className="text-[11px] text-ink/45 mt-1.5">{tx(lang, "No forecast town matches — choose the whole area or type your village.", "کوئی قصبہ نہیں ملا — پورا علاقہ منتخب کریں یا گاؤں لکھیں۔")}</p>}
          {villageMode && (
            <input className="form-input loc-step-input" value={value.city} maxLength={100} autoFocus
              placeholder={tx(lang, "Your village name", "اپنے گاؤں کا نام")}
              onChange={(e) => set({ city: e.target.value.replace(/[^\p{L}\p{N}\s.'-]/gu, "") })} />
          )}
        </div>
      )}

      {value.district && !loadingInfo && !(modeled && info.towns.length > 0) && (
        <div className="loc-step" key={`c-${value.district}`} style={{ animationDelay: ".08s" }}>
          <label className="auth-label flex items-center gap-1.5"><Building2 size={12} /> {tx(lang, "City / town / village", "شہر / قصبہ / گاؤں")}<span className="normal-case tracking-normal font-medium text-ink/35"> · {tx(lang, "optional", "اختیاری")}</span></label>
          <div className="relative">
            <input className="form-input loc-step-input" list={cityListId} value={value.city} maxLength={100}
              placeholder={citySuggestions[0] ? tx(lang, `e.g. ${citySuggestions[0]}`, `مثلاً ${citySuggestions[0]}`) : tx(lang, "Your city, town or village", "آپ کا شہر، قصبہ یا گاؤں")}
              onChange={(e) => set({ city: e.target.value.replace(/[^\p{L}\p{N}\s.'-]/gu, "") })} />
            <datalist id={cityListId}>{citySuggestions.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
        </div>
      )}

      {value.district && !loadingInfo && (
        <div className="loc-summary" aria-live="polite">
          <span className="loc-summary-icon"><MapPin size={16} /></span>
          <div className="min-w-0">
            <p className="loc-summary-kicker">{modeled && value.loc_id ? areaKind : tx(lang, "Your area", "آپ کا علاقہ")}</p>
            <p className="loc-summary-name">{[villageMode && value.city ? value.city : null, areaName, tehsilId && pickedTown ? value.tehsil : null, areaName !== value.district ? value.district : null, value.province].filter((x, i, arr) => x && arr.indexOf(x) === i).join(" · ")}</p>
            <p className="loc-summary-note">
              {!modeled ? tx(lang, "Forecasts will use your district.", "پیش گوئی آپ کے ضلع کے لیے ہوگی۔")
                : villageMode ? tx(lang, `Your village uses the ${areaName} forecast — the nearest area AgriWatch models.`, `آپ کا گاؤں ${areaName} کی پیش گوئی استعمال کرے گا۔`)
                : tx(lang, "AgriWatch forecasts this area every month. You can change it later.", "ایگری واچ ہر ماہ اس علاقے کی پیش گوئی کرتا ہے۔ آپ بعد میں تبدیل کر سکتے ہیں۔")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
