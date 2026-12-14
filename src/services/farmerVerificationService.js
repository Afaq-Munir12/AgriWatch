import { supabase } from "../supabase/config";

// ---------------------------------------------------------------------------
// Optional farmer verification.
//
// Every farmer who passes sign-up (phone OTP / email / Google) gets the full
// farmer portal straight away. Verification is a separate badge: a farmer
// uploads CNIC + one proof, an AgriWatch admin checks it by eye, and the
// farmer's reports then count as "verified farmer" reports.
//
// Nothing here talks to NADRA, PLRA or any government system — an FYP has no
// access to them. The check is a person looking at the documents.
// ---------------------------------------------------------------------------

export const DOCS_BUCKET = "verification-documents";
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const FARMING_STATUS = [
  { id: "owner", en: "I own the land", ur: "زمین میری اپنی ہے" },
  { id: "family", en: "Family land (father / family name)", ur: "خاندانی زمین (والد / خاندان کے نام)" },
  { id: "tenant", en: "Rented / leased (theka)", ur: "ٹھیکے پر لی ہوئی زمین" },
  { id: "sharecropper", en: "Sharecropper (batai / hari)", ur: "بٹائی / ہاری" },
];

export const WATER_SOURCES = [
  { id: "canal", en: "Canal", ur: "نہر" },
  { id: "tubewell", en: "Tubewell", ur: "ٹیوب ویل" },
  { id: "both", en: "Canal + tubewell", ur: "نہر + ٹیوب ویل" },
  { id: "rainfed", en: "Rain only (barani)", ur: "صرف بارش (بارانی)" },
];

// 1 acre = 8 kanal = 160 marla (Punjab/KP usage).
export const AREA_UNITS = [
  { id: "acre", en: "acres", ur: "ایکڑ", perAcre: 1 },
  { id: "kanal", en: "kanal", ur: "کنال", perAcre: 8 },
];

export function toAcres(value, unit) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const u = AREA_UNITS.find((x) => x.id === unit) || AREA_UNITS[0];
  return Math.round((n / u.perAcre) * 1000) / 1000;
}

// The four kinds of proof. Each farmer gives CNIC + ONE of these.
export const PROOF_TYPES = [
  {
    id: "govt_card",
    en: "Kissan Card / Benazir Hari Card",
    ur: "کسان کارڈ / بینظیر ہاری کارڈ",
    who: { en: "Already registered in a government scheme", ur: "پہلے سے سرکاری اسکیم میں رجسٹرڈ" },
    upload: { en: "Photo of the card", ur: "کارڈ کی تصویر" },
    check: { en: "Card name and CNIC match the applicant", ur: "کارڈ پر نام اور شناختی کارڈ درخواست گزار سے ملتے ہیں" },
  },
  {
    id: "land_record",
    en: "Land record (Fard / Form VII / jamabandi)",
    ur: "زمین کا ریکارڈ (فرد / فارم VII / جمعبندی)",
    who: { en: "Land owners and family land", ur: "زمین کے مالک یا خاندانی زمین" },
    upload: { en: "Photo of the Fard / land record", ur: "فرد / ریکارڈ کی تصویر" },
    check: { en: "Owner is the applicant or his/her father; mouza and district match", ur: "مالک درخواست گزار یا والد ہے؛ موضع اور ضلع ملتے ہیں" },
  },
  {
    id: "tenancy",
    en: "Lease or batai agreement",
    ur: "ٹھیکہ یا بٹائی کا معاہدہ",
    who: { en: "Tenants and sharecroppers", ur: "ٹھیکیدار اور ہاری" },
    upload: { en: "Photo of the agreement", ur: "معاہدے کی تصویر" },
    check: { en: "Agreement names the applicant and a village in the chosen district", ur: "معاہدے میں درخواست گزار کا نام اور اسی ضلع کا گاؤں ہے" },
  },
  {
    id: "local_letter",
    en: "Letter from numberdar / UC / agriculture field assistant",
    ur: "نمبردار / یونین کونسل / زراعت فیلڈ اسسٹنٹ کا خط",
    who: { en: "Small farmers with no papers", ur: "کاغذات کے بغیر چھوٹے کسان" },
    upload: { en: "Photo of the signed and stamped letter", ur: "دستخط اور مہر والے خط کی تصویر" },
    check: { en: "Signed and stamped, with a phone number you can call", ur: "دستخط، مہر اور فون نمبر موجود ہے" },
  },
];

export const PROOF_BY_ID = Object.fromEntries(PROOF_TYPES.map((p) => [p.id, p]));

export const VERIFY_STATUS = {
  none: { en: "Not verified", ur: "تصدیق شدہ نہیں", tone: "muted" },
  pending: { en: "Under review", ur: "جانچ جاری ہے", tone: "warn" },
  needs_info: { en: "More information needed", ur: "مزید معلومات درکار", tone: "warn" },
  verified: { en: "Verified farmer", ur: "تصدیق شدہ کسان", tone: "good" },
  rejected: { en: "Not accepted", ur: "منظور نہیں ہوا", tone: "bad" },
};

// ---- CNIC ----------------------------------------------------------------

export function cnicDigits(value) {
  return String(value || "").replace(/\D/g, "").slice(0, 13);
}

// 3520112345671 -> 35201-1234567-1 (while typing)
export function formatCnic(value) {
  const d = cnicDigits(value);
  if (d.length <= 5) return d;
  if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
  return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
}

export function cnicError(value, ur = false) {
  const d = cnicDigits(value);
  if (d.length !== 13) return ur ? "شناختی کارڈ نمبر 13 ہندسوں کا ہوتا ہے۔" : "CNIC must be 13 digits.";
  if (!/^[1-7]/.test(d)) return ur ? "شناختی کارڈ نمبر 1 سے 7 سے شروع ہوتا ہے (صوبے کا کوڈ)۔" : "CNIC should start with 1–7 (your province code).";
  return "";
}

// Only this masked form leaves the browser.
export function maskCnic(value) {
  const d = cnicDigits(value);
  return d.length === 13 ? `${d.slice(0, 5)}-*******-${d.slice(12)}` : null;
}

export function displayMaskedCnic(masked) {
  return masked ? masked.replace(/\*/g, "•") : "—";
}

// ---- Files ---------------------------------------------------------------

export function checkFile(file, ur = false) {
  if (!file) return "";
  if (file.size > MAX_FILE_BYTES) return ur ? "ہر فائل 5 MB سے کم ہونی چاہیے۔" : "Each file must be under 5 MB.";
  if (!/^image\//.test(file.type) && file.type !== "application/pdf") return ur ? "تصویر یا PDF استعمال کریں۔" : "Use a photo or a PDF.";
  return "";
}

// draft = { proof, cnic, fatherName, govtCard, simOwn, cnicFront, cnicBack, proofFiles[] }
export function verificationDraftError(draft, ur = false) {
  if (!draft) return "";
  const L = (en, u) => (ur ? u : en);
  if (!draft.proof) return L("Choose which proof you are giving.", "بتائیں آپ کون سا ثبوت دے رہے ہیں۔");
  const c = cnicError(draft.cnic, ur);
  if (c) return c;
  if (draft.proof === "govt_card" && !String(draft.govtCard || "").trim()) return L("Enter your Kissan Card / Hari Card number.", "کسان کارڈ / ہاری کارڈ نمبر لکھیں۔");
  if (!draft.cnicFront || !draft.cnicBack) return L("Add photos of the front and back of your CNIC.", "شناختی کارڈ کے سامنے اور پیچھے کی تصاویر لگائیں۔");
  if (!draft.proofFiles?.length) return L("Add a photo of your proof document.", "ثبوت کی دستاویز کی تصویر لگائیں۔");
  for (const f of [draft.cnicFront, draft.cnicBack, ...draft.proofFiles]) {
    const e = checkFile(f, ur);
    if (e) return e;
  }
  return "";
}

export const EMPTY_DRAFT = { proof: "", cnic: "", fatherName: "", govtCard: "", simOwn: false, cnicFront: null, cnicBack: null, proofFiles: [] };

async function uploadOne(userId, file, kind) {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
  const path = `${userId}/${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safe}`;
  const { error } = await supabase.storage.from(DOCS_BUCKET).upload(path, file, { upsert: false });
  if (error) throw error;
  return { name: file.name, path, kind };
}

// Uploads the files, then asks the database to mark the farmer "pending".
export async function submitVerification(userId, draft, ur = false) {
  const problem = verificationDraftError(draft, ur);
  if (problem) throw new Error(problem);

  const uploaded = [];
  try {
    uploaded.push(await uploadOne(userId, draft.cnicFront, "cnic_front"));
    uploaded.push(await uploadOne(userId, draft.cnicBack, "cnic_back"));
    for (const f of draft.proofFiles.slice(0, 3)) uploaded.push(await uploadOne(userId, f, "proof"));

    const { error } = await supabase.rpc("submit_farmer_verification", {
      p_proof: draft.proof,
      p_documents: uploaded,
      p_cnic_masked: maskCnic(draft.cnic),
      p_father_name: String(draft.fatherName || "").trim() || null,
      p_govt_card: String(draft.govtCard || "").trim() || null,
      p_sim_own: Boolean(draft.simOwn),
    });
    if (error) {
      if (/submit_farmer_verification|function .* does not exist|PGRST202/i.test(`${error.message} ${error.code}`)) {
        throw new Error("Verification is not switched on yet. The admin needs to run AGRIWATCH_FARMER_VERIFICATION.sql in Supabase.");
      }
      throw error;
    }
    return uploaded;
  } catch (err) {
    // Don't leave orphaned CNIC photos behind if the submit failed.
    if (uploaded.length) await supabase.storage.from(DOCS_BUCKET).remove(uploaded.map((u) => u.path)).catch(() => {});
    throw err;
  }
}

const VERIFY_COLUMNS = "verification_status, verification_proof, verification_note, verification_submitted_at, verified_at, cnic_masked, village, farming_status";

export async function getMyVerification(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from("website_signup_requests")
    .select(VERIFY_COLUMNS)
    .eq("user_id", userId)
    .eq("role", "farmer")
    .maybeSingle();
  if (error) {
    if (/verification_status|column/i.test(error.message)) return { verification_status: "none", notInstalled: true };
    throw error;
  }
  return data;
}

// ---- Admin side ----------------------------------------------------------

export async function openDocument(path) {
  const { data, error } = await supabase.storage.from(DOCS_BUCKET).createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

// decision: verified | needs_info | rejected
export async function decideVerification(row, decision, note) {
  const docs = Array.isArray(row.documents) ? row.documents : [];
  // Privacy: once a decision is final, the papers are deleted; only the
  // decision (who, when, which proof type) is kept.
  if (decision !== "needs_info" && docs.length) {
    const { error: rmErr } = await supabase.storage.from(DOCS_BUCKET).remove(docs.map((d) => d.path).filter(Boolean));
    if (rmErr) throw rmErr;
  }
  const { error } = await supabase.rpc("decide_farmer_verification", {
    p_user_id: row.user_id,
    p_decision: decision,
    p_note: note || null,
  });
  if (error) throw error;
}

// ---- Sign-up insert with graceful fallback -------------------------------
// Until AGRIWATCH_FARMER_VERIFICATION.sql is run, the new columns don't exist
// and the old policy only lets farmers sign up as 'pending'. This keeps
// sign-up working either way.
const NEW_COLUMNS = ["city", "village", "farming_status"];

export async function insertSignupRequest(payload) {
  let row = { ...payload };
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { error } = await supabase.from("website_signup_requests").insert(row);
    if (!error) return row;
    const text = `${error.message} ${error.details || ""} ${error.hint || ""}`;
    const missing = NEW_COLUMNS.find((c) => c in row && new RegExp(`'${c}'|"${c}"|\\b${c}\\b column`, "i").test(text));
    if (missing) {
      const { [missing]: _drop, ...rest } = row;
      row = rest;
      continue;
    }
    if (row.role === "farmer" && row.status === "approved" && /row-level security|violates/i.test(text)) {
      row = { ...row, status: "pending" };
      continue;
    }
    throw error;
  }
  throw new Error("Could not save your account details. Please try again.");
}
