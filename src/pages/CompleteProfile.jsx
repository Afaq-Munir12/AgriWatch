import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  CheckCircle2,
  Check,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sprout,
  UploadCloud,
  Users2,
  X,
} from "lucide-react";
import logo from "../assets/logo.jpeg";
import AuthBrandPanel from "../components/AuthBrandPanel";
import LanguageToggle from "../components/LanguageToggle";
import ThemeToggle from "../components/ThemeToggle";
import { getDistricts } from "../services/droughtService";
import { getBuiltInDistricts, getModeledDistricts } from "../services/locationService";
import LocationPicker, { DistrictCombo } from "../components/LocationPicker";
import { createFarmerFields } from "../services/farmerFieldService";
import FarmDetailsFields, { EMPTY_FARM, farmDetailsError, farmFieldsForSave, totalAcres } from "../components/FarmDetailsFields";
import { FarmerVerificationForm } from "../components/FarmerVerificationForm";
import { EMPTY_DRAFT, insertSignupRequest, submitVerification, verificationDraftError } from "../services/farmerVerificationService";
import { useLanguage } from "../i18n/LanguageContext";
import { useToast } from "../components/ToastContext";
import { addRipple } from "../utils/ripple";
import {
  normalizePakistanLocalPhone,
  pakistanPhoneError,
  personNameError,
  sanitizeLettersText,
  sanitizePersonName,
  toPakistanE164,
} from "../utils/formValidation";
import { useSupabaseAuth } from "../supabase/useSupabaseAuth";
import { supabase } from "../supabase/config";
import { clearLoginAttempt, grantPortalAccess } from "../utils/authAccess";

const DOCS_BUCKET = "verification-documents";

function routeForRole(role) {
  if (role === "pdma") return "/pdma";
  if (role === "public") return "/public";
  return "/farmer";
}

export default function CompleteProfile() {
  const { user, loading: authLoading, signOut } = useSupabaseAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState(() =>
    localStorage.getItem("pendingSignupRole") === "admin"
      ? "pdma"
      : localStorage.getItem("pendingSignupRole") || "farmer"
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState("");
  const [tehsil, setTehsil] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [forecastLocId, setForecastLocId] = useState("");
  const [districts, setDistricts] = useState([]);
  const [districtsLoading, setDistrictsLoading] = useState(true);
  const [farm, setFarm] = useState(EMPTY_FARM);
  const [verifyNow, setVerifyNow] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const [designation, setDesignation] = useState("");
  const [files, setFiles] = useState([]);
  const [needsBackupPassword] = useState(() => localStorage.getItem("agriwatch_require_backup_password") === "1");
  const [backupPassword, setBackupPassword] = useState("");
  const [confirmBackupPassword, setConfirmBackupPassword] = useState("");
  const [showBackupPassword, setShowBackupPassword] = useState(false);
  const [showConfirmBackupPassword, setShowConfirmBackupPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const nameValidation = useMemo(() => (fullName ? personNameError(fullName) : ""), [fullName]);
  const phoneValidation = useMemo(() => (phone ? pakistanPhoneError(phone) : ""), [phone]);
  const backupPasswordChecks = useMemo(() => ({
    length: backupPassword.length > 8,
    letter: /[A-Za-z]/.test(backupPassword),
    number: /\d/.test(backupPassword),
    match: Boolean(backupPassword) && backupPassword === confirmBackupPassword,
  }), [backupPassword, confirmBackupPassword]);
  const backupPasswordReady = Object.values(backupPasswordChecks).every(Boolean);

  useEffect(() => {
    if (!authLoading && !user) navigate("/login", { replace: true });
  }, [authLoading, user, navigate]);

  useEffect(() => {
    let cancelled = false;
    getModeledDistricts()
      .then((modeled) => {
        if (cancelled) return;
        if (modeled?.length) { setDistricts(modeled); return; }
        return getDistricts().then((result) => {
          const list = Array.isArray(result) ? result : result?.districts || [];
          const clean = list.map((d, i) => ({ id: d.id ?? i, name: d.name || d.district })).filter((d) => d.name);
          if (!clean.length) throw new Error("empty");
          if (!cancelled) setDistricts(clean);
        });
      })
      .catch(() => getBuiltInDistricts().then((d) => !cancelled && setDistricts(d)).catch((err) => setError(err.message || "Could not load districts.")))
      .finally(() => !cancelled && setDistrictsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  function addFiles(e) {
    const chosen = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...chosen]);
    e.target.value = "";
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const nameErr = personNameError(fullName);
    if (nameErr) return setError(nameErr);
    const phoneErr = pakistanPhoneError(phone);
    if (phoneErr) return setError(phoneErr);
    if (!district) return setError("Please select your district.");

    if (role === "farmer") {
      if (!tehsil.trim()) return setError("Please choose or type your tehsil.");
      const farmErr = farmDetailsError(farm, ur);
      if (farmErr) return setError(farmErr);
      if (verifyNow) {
        const vErr = verificationDraftError(draft, ur);
        if (vErr) return setError(vErr);
      }
    }

    if (role === "pdma" && !designation.trim()) {
      return setError("Please enter your NDMA designation.");
    }

    // Public can keep signing in with Google; a backup password is optional
    // later in their profile, not a condition of the simple Public signup.
    if (role !== "public" && needsBackupPassword && !backupPasswordReady) {
      return setError("Create a backup password with more than 8 characters, including a letter and a number, and make sure both passwords match.");
    }

    if (role === "pdma" && files.length === 0) {
      return setError("Attach your NDMA / PDMA ID card or appointment letter.");
    }

    setBusy(true);
    try {
      const { data: existingRole, error: existingRoleError } = await supabase
        .from("website_signup_requests")
        .select("status, role, user_id")
        .eq("user_id", user.id)
        .eq("role", role)
        .maybeSingle();
      if (existingRoleError) throw existingRoleError;
      if (existingRole) {
        throw new Error(`This Google account is already registered as ${role === "pdma" ? "NDMA Officer" : role}. Use Log in and select that role.`);
      }

      if (role !== "public" && needsBackupPassword) {
        const { error: passwordError } = await supabase.auth.updateUser({
          password: backupPassword,
        });
        if (passwordError) throw passwordError;
      }

      const uploaded = [];
      // Officer documents only. Farmer documents go through the optional
      // verification step below, Public never uploads anything.
      for (const file of role === "pdma" ? files : []) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${user.id}/${Date.now()}_${safeName}`;
        const { error: uploadErr } = await supabase.storage.from(DOCS_BUCKET).upload(path, file);
        if (uploadErr) throw uploadErr;
        uploaded.push({ name: file.name, path });
      }

      // Only officers wait for approval; farmer verification is optional.
      const roleStatus = role === "pdma" ? "pending" : "approved";

      const payload = {
        user_id: user.id,
        email: user.email,
        full_name: fullName.trim(),
        role,
        phone: toPakistanE164(phone),
        district,
        tehsil: role === "pdma" ? null : tehsil.trim() || null,
        city: role === "pdma" ? null : city.trim() || null,
        crop: role === "farmer" ? farm.fields[0]?.crop || null : null,
        farm_size: role === "farmer" ? `${totalAcres(farm)} acres` : null,
        designation: role === "pdma" ? designation.trim() : null,
        documents: uploaded,
        status: roleStatus,
        ...(role === "farmer" ? { village: farm.village.trim() || city?.trim() || null, farming_status: farm.farmingStatus } : {}),
      };
      const saved = await insertSignupRequest(payload);

      // The exact forecast area goes on the account too, so the portal opens on it.
      try {
        await supabase.auth.updateUser({ data: { district: district || null, tehsil: tehsil.trim() || null, city: city.trim() || null, province: province || null, forecast_loc_id: role === "pdma" ? null : forecastLocId || null } });
      } catch { /* convenience copy; never block sign-up on it */ }

      let verifyFailed = "";
      if (role === "farmer") {
        await createFarmerFields(user.id, farmFieldsForSave(farm));
        if (verifyNow && saved.status === "approved") {
          try {
            await submitVerification(user.id, draft, ur);
            showToast(L("Documents sent for checking.", "کاغذات جانچ کے لیے بھیج دیے گئے۔"), "success");
          } catch (err) {
            verifyFailed = err?.message || "";
          }
        }
      }

      localStorage.removeItem("pendingSignupRole");
      localStorage.removeItem("agriwatch_require_backup_password");
      clearLoginAttempt();

      if (role === "public" || (role === "farmer" && saved.status === "approved")) {
        grantPortalAccess(user.id, role);
        if (verifyFailed) {
          showToast(`${L("Account created, but documents were not sent:", "اکاؤنٹ بن گیا، مگر کاغذات نہیں گئے:")} ${verifyFailed}`, "error", 7000);
          navigate("/farmer/settings", { replace: true });
        } else {
          navigate(routeForRole(role), { replace: true });
        }
      } else {
        await signOut();
        navigate("/login", { replace: true });
      }
    } catch (err) {
      console.error("Failed to submit verification request:", err);
      setError(err.message || "Something went wrong submitting your request.");
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="awa-auth" style={{ display: "grid", placeItems: "center" }}>
        <Loader2 size={26} className="animate-spin text-primary" />
      </div>
    );
  }

  const brandSteps = role === "public"
    ? ["Signed in with Google", "Add your name, area and contact number", "Immediate access — no documents or approval"]
    : role === "farmer"
      ? ["Signed in with Google", "Add your area and your fields", "Start at once — verification is optional"]
      : ["Signed in with Google", "Add your office, district and documents", "Approval by the AgriWatch team, then full access"];

  return (
    <div className="awa-auth">
      <AuthBrandPanel mode="signup" steps={brandSteps} highlight={district} />

      <main className="awa-main">
        <div className="awa-topbar">
          <Link to="/" className="awa-mobile-logo"><img src={logo} alt="" /><strong>AgriWatch Pakistan</strong></Link>
          <div className="awa-tools"><ThemeToggle /><LanguageToggle /></div>
        </div>

        <div className="awa-card awa-card-wide animate-fade-up">
          <header className="awa-card-head">
            <p className="awa-eyebrow">Complete profile</p>
            <h1>Finish your account setup</h1>
            <p>
              Signed in with Google as <span className="font-semibold text-ink">{user?.email}</span>.{" "}
              <button type="button" onClick={() => signOut().then(() => navigate("/login", { replace: true }))} className="text-primary hover:underline font-semibold">Not you? Sign out</button>
            </p>
          </header>

          <form onSubmit={handleSubmit} className="space-y-4">

              <div className="signup-progress !mb-5">
                <div className="signup-progress-item is-complete"><div className="signup-step-badge"><CheckCircle2 size={15} /></div><span>Google</span></div>
                <div className="signup-progress-item is-active"><div className="signup-step-badge">2</div><span>Profile</span></div>
                {role === "pdma" && <div className="signup-progress-item"><div className="signup-step-badge">3</div><span>Approval</span></div>}
              </div>

              {role === "pdma" ? (
                <div className="vf-optin">
                  <div className="vf-optin-head">
                    <ShieldCheck size={18} className="text-primary shrink-0" />
                    <div>
                      <strong className="text-sm">{L("NDMA / PDMA officer registration", "NDMA / PDMA افسر رجسٹریشن")}</strong>
                      <p>{L("Officer accounts are checked and approved by the AgriWatch team before they open.", "افسر اکاؤنٹ AgriWatch ٹیم کی منظوری کے بعد کھلتے ہیں۔")}</p>
                    </div>
                  </div>
                  <p className="vf-officer-link"><button type="button" onClick={() => setRole("farmer")}>{L("← I'm not an officer", "← میں افسر نہیں ہوں")}</button></p>
                </div>
              ) : (
                <div>
                  <p className="auth-label mb-2">{L("Do you grow crops or work on a farm?", "کیا آپ فصل اگاتے ہیں یا کھیت پر کام کرتے ہیں؟")}</p>
                  <div className="vf-who mb-2">
                    <button type="button" aria-pressed={role === "farmer"} onMouseDown={addRipple} onClick={() => setRole("farmer")} className={role === "farmer" ? "is-on" : ""}>
                      <strong><Sprout size={16} /> {L("Yes, I farm", "جی ہاں، میں کسان ہوں")}</strong>
                      <span>{L("My own land, family land, rented land or batai", "اپنی، خاندانی، ٹھیکے کی یا بٹائی کی زمین")}</span>
                    </button>
                    <button type="button" aria-pressed={role === "public"} onMouseDown={addRipple} onClick={() => setRole("public")} className={role === "public" ? "is-on" : ""}>
                      <strong><Users2 size={16} /> {L("No, drought info for my area", "نہیں، اپنے علاقے کی خشک سالی کی معلومات")}</strong>
                      <span>{L("Residents, students, NGOs, shopkeepers, media", "رہائشی، طلبہ، این جی او، دکاندار، میڈیا")}</span>
                    </button>
                  </div>
                  <p className="vf-officer-link">{L("Government officer?", "سرکاری افسر؟")} <button type="button" onClick={() => setRole("pdma")}>{L("Register as NDMA / PDMA officer", "NDMA / PDMA افسر کے طور پر رجسٹر کریں")}</button></p>
                </div>
              )}

              <Field label="Full name" hint="Letters only">
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(sanitizePersonName(e.target.value))}
                  placeholder="Your full name"
                  className={`form-input ${nameValidation ? "!border-danger" : fullName ? "!border-primary" : ""}`}
                  autoComplete="name"
                />
                {nameValidation && <p className="text-[11px] text-danger mt-1">{nameValidation}</p>}
              </Field>

              <Field label="Pakistani phone number" hint="10 digits after +92">
                <div className={`phone-control ${phoneValidation ? "field-invalid" : phone.length === 10 ? "field-valid" : ""}`} dir="ltr">
                  <span className="text-lg">🇵🇰</span>
                  <span className="font-semibold text-sm">+92</span>
                  <span className="w-px h-6 bg-line" />
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(normalizePakistanLocalPhone(e.target.value))}
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="3XX XXXXXXX"
                    className="outline-none bg-transparent w-full text-sm font-mono"
                  />
                  {phone.length === 10 && !phoneValidation && <CheckCircle2 size={17} className="text-primary" />}
                </div>
                <p className={`text-[11px] mt-1 ${phoneValidation ? "text-danger" : "text-ink/40"}`}>
                  {phoneValidation || "Numbers only. Pakistani mobile numbers start with 3."}
                </p>
              </Field>

              {role === "pdma" ? (
                <DistrictCombo districts={districts} loading={districtsLoading} value={district} onChange={(d, prov) => { setDistrict(d); setProvince(prov || ""); setError(""); }} label="Assigned district" />
              ) : (
                <LocationPicker
                  districts={districts}
                  districtsLoading={districtsLoading}
                  requireTehsil={role === "farmer"}
                  districtLabel="District"
                  value={{ district, tehsil, city, province, loc_id: forecastLocId }}
                  onChange={(loc) => { setDistrict(loc.district || ""); setTehsil(loc.tehsil || ""); setCity(loc.city || ""); setProvince(loc.province || ""); setForecastLocId(loc.loc_id || ""); setError(""); }}
                />
              )}

              {role === "farmer" && (
                <>
                  <FarmDetailsFields value={farm} onChange={(v) => { setFarm(v); setError(""); }} lang={lang} />
                  <div className="vf-optin">
                    <label className="vf-tick">
                      <input type="checkbox" checked={verifyNow} onChange={(e) => { setVerifyNow(e.target.checked); setError(""); }} />
                      <span>
                        <strong>{L("Verify me now", "ابھی تصدیق کروائیں")}</strong> <span className="vf-opt">{L("(optional)", "(اختیاری)")}</span><br />
                        <span className="vf-hint">{L("You get full access either way. A verified badge makes your reports count as official farm data. You can also do this later from Settings.", "دونوں صورتوں میں مکمل رسائی ملتی ہے۔ تصدیق شدہ بیج سے آپ کی رپورٹس سرکاری زرعی ڈیٹا میں شمار ہوتی ہیں۔ یہ بعد میں سیٹنگز سے بھی ہو سکتا ہے۔")}</span>
                      </span>
                    </label>
                    {verifyNow && <FarmerVerificationForm value={draft} onChange={(v) => { setDraft(v); setError(""); }} lang={lang} />}
                  </div>
                </>
              )}

              {role === "pdma" && (
                <Field label="Designation" hint="Letters only">
                  <input required value={designation} onChange={(e) => setDesignation(sanitizeLettersText(e.target.value))} placeholder="e.g. Field Officer" className="form-input" />
                </Field>
              )}

              {role !== "public" && needsBackupPassword && (
              <div className="rounded-2xl border border-primary/15 bg-primary/[0.045] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <KeyRound size={17} className="text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Create backup AgriWatch password</p>
                    <p className="text-[11px] text-ink/45 mt-1 leading-relaxed">
                      Use your Google email plus this password later if Google sign-in is unavailable on another device.
                    </p>
                  </div>
                </div>

                <PasswordBox
                  label="Backup password"
                  value={backupPassword}
                  onChange={setBackupPassword}
                  show={showBackupPassword}
                  onToggle={() => setShowBackupPassword((value) => !value)}
                />
                <PasswordBox
                  label="Confirm backup password"
                  value={confirmBackupPassword}
                  onChange={setConfirmBackupPassword}
                  show={showConfirmBackupPassword}
                  onToggle={() => setShowConfirmBackupPassword((value) => !value)}
                />

                <div className="grid sm:grid-cols-2 gap-2">
                  {[
                    [backupPasswordChecks.length, "More than 8 characters"],
                    [backupPasswordChecks.letter, "Contains a letter"],
                    [backupPasswordChecks.number, "Contains a number"],
                    [backupPasswordChecks.match, "Passwords match"],
                  ].map(([ok, label]) => (
                    <div key={label} className={`password-rule ${ok ? "is-valid" : ""}`}>
                      <span className="password-rule-icon">{ok ? <Check size={12} /> : "•"}</span>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {role === "pdma" && (
              <Field label="NDMA ID card / appointment letter" hint="Image or PDF">
                <label className="signup-upload-zone">
                  <UploadCloud size={19} className="text-primary" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink">Choose verification document</p>
                    <p className="text-[11px] text-ink/40 mt-0.5">Click to attach one or more files.</p>
                  </div>
                  <input type="file" multiple accept="image/*,.pdf" onChange={addFiles} className="hidden" />
                </label>
                {files.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {files.map((file, index) => (
                      <li key={`${file.name}-${index}`} className="flex items-center justify-between text-xs bg-surface border border-line rounded-lg px-3 py-2">
                        <span className="truncate flex items-center gap-2"><FileCheck2 size={13} className="text-primary" /> {file.name}</span>
                        <button type="button" onClick={() => removeFile(index)} className="text-ink/40 hover:text-danger shrink-0 ms-2"><X size={13} /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </Field>
              )}

              {role === "public" && (
                <p className="rounded-xl border border-primary/20 bg-primary/[0.05] p-3 text-sm text-ink/70">
                  No documents or admin approval are required. Your phone is saved as a contact number (no SMS verification); your Google account secures your login.
                </p>
              )}

              {error && <div className="auth-error">{error}</div>}

              <button
                type="submit"
                disabled={busy || Boolean(nameValidation) || Boolean(phoneValidation)}
                onMouseDown={addRipple}
                className="btn-animated auth-primary-btn"
              >
                {busy && <Loader2 size={15} className="animate-spin" />}
                {role === "public" ? "Create Public Account" : role === "farmer" ? L("Create farmer account", "کسان اکاؤنٹ بنائیں") : "Submit for approval"}
              </button>
          </form>
        </div>
      </main>
    </div>
  );
}

function PasswordBox({ label, value, onChange, show, onToggle }) {
  return (
    <div>
      <label className="auth-label">{label}</label>
      <div className="relative mt-1.5">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="new-password"
          placeholder="•••••••••"
          className="form-input !pr-11"
          dir="ltr"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/40 hover:text-ink"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label className="auth-label">{label}</label>
        {hint && <span className="text-[10px] text-ink/35">{hint}</span>}
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
