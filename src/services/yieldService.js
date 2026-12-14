// Experimental yearly crop-yield estimates (research model Yield V1), from Supabase
// table yield_forecasts (written by the pipeline's yearly "Yield estimates" job).
// District level only, no risk classes. Readable by signed-in users.
import { supabase } from "../supabase/config";
import { modeledLocations } from "../v3/api";
import { findCrop } from "../v3/crops/cropTable";

const MISSING = /relation .*yield_forecasts.* does not exist|Could not find the table|schema cache/i;

// 1 t/ha = 1000 kg / 2.471 acres = 404.7 kg per acre = 10.12 maunds (40 kg) per acre
export const MAUNDS_PER_ACRE_PER_T_HA = 1000 / 2.4710538 / 40;

export const METHOD_INFO = {
  AI_ENSEMBLE: { en: "AI estimate", ur: "اے آئی اندازہ", tone: "ai" },
  DISTRICT_HISTORY: { en: "Usual yield here (too little data for the AI)", ur: "یہاں کی معمول کی پیداوار (اے آئی کے لیے ڈیٹا کم)", tone: "history" },
  NATIONAL_HISTORY: { en: "Pakistan-wide usual yield (no local data)", ur: "ملکی معمول کی پیداوار (مقامی ڈیٹا نہیں)", tone: "national" },
};

// Crop names as written in the Bureau of Statistics tables -> clear names for farmers
const EN = {
  "r&m seed": "Rapeseed & mustard", mattar: "Peas (mattar)", mong: "Mung", masoor: "Lentil (masoor)", mash: "Mash",
  sesamum: "Sesame (til)", soyabean: "Soybean", guarseed: "Guar", castorseed: "Castor", "lady finger": "Okra (bhindi)",
  bajra: "Millet (bajra)", jowar: "Sorghum (jowar)", gram: "Gram (chickpea)", "citrus fruit": "Citrus (all kinds)",
  cotton: "Cotton (lint, not phutti)", "luffa gourd": "Ridge gourd (tori)", "long melon": "Long melon (kakri)", "musk melon": "Melon (kharbooza)", "water melon": "Watermelon",
};
const UR = {
  kinnow: "کینو", lemon: "لیموں", orange: "سنگترہ", mosambi: "موسمی", grapefruit: "چکوترا", "citrus fruit": "ترشاوہ پھل (سب اقسام)",
  coconut: "ناریل", fig: "انجیر", ginger: "ادرک", kohlrabi: "گانٹھ گوبھی", "lotus root": "کمل ککڑی", mulberry: "شہتوت",
  papaya: "پپیتا", persimmon: "جاپانی پھل", phalsa: "فالسہ", purslane: "قلفہ", sapodilla: "چیکو", litchi: "لیچی", "long melon": "ککڑی",
  "r&m seed": "سرسوں و توریا", cotton: "کپاس (روئی، پھٹی نہیں)",
};
const titleCase = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function cropLabel(sourceName, lang = "en") {
  const k = String(sourceName || "").trim().toLowerCase();
  if (lang === "ur") return UR[k] || findCrop(k)?.ur || titleCase(k);
  return EN[k] || titleCase(k);
}

const norm = (s) => String(s || "").toLowerCase().replace(/\bdistrict\b/g, "").replace(/[^a-z]/g, "");

/** Our map district (loc_id, name) for a profile district such as "Rawalpindi District". */
export async function districtFor(name, signal) {
  const rows = await modeledLocations(signal);
  const districts = rows.filter((r) => r.level === "district");
  const k = norm(name);
  if (!k) return null;
  return districts.find((r) => norm(r.name) === k) || districts.find((r) => norm(r.name).startsWith(k) || k.startsWith(norm(r.name))) || null;
}

/** All map districts, each marked with whether it has yield estimates (for the picker). */
export async function yieldDistricts(signal) {
  const [rows, have] = await Promise.all([modeledLocations(signal), districtsWithEstimates()]);
  return rows.filter((r) => r.level === "district")
    .map((r) => ({ ...r, hasYield: have.has(r.loc_id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

let withEstimates = null;
async function districtsWithEstimates() {
  if (!withEstimates) {
    withEstimates = supabase.from("yield_forecasts").select("loc_id").eq("method", "AI_ENSEMBLE").then(({ data, error }) => {
      if (error) { withEstimates = null; throw friendly(error); }
      return new Set((data || []).map((r) => r.loc_id));
    });
  }
  return withEstimates;
}

/** The nearest districts that do have estimates (for a district the crop statistics don't cover). */
export function nearestWithYield(districts, from, n = 3) {
  if (!from || !Number.isFinite(Number(from.lat))) return [];
  const d = (a) => (Number(a.lat) - Number(from.lat)) ** 2 + ((Number(a.lon) - Number(from.lon)) * Math.cos((Number(from.lat) * Math.PI) / 180)) ** 2;
  return districts.filter((x) => x.hasYield && x.loc_id !== from.loc_id && Number.isFinite(Number(x.lat))).sort((a, b) => d(a) - d(b)).slice(0, n);
}

/** Latest issue's estimates for one district, sorted by crop name. */
export async function getYieldEstimates(locId) {
  const { data: latest, error: e1 } = await supabase
    .from("yield_forecasts").select("issue_date").eq("loc_id", locId).order("issue_date", { ascending: false }).limit(1);
  if (e1) throw friendly(e1);
  if (!latest?.length) return { issueDate: null, rows: [] };
  const issueDate = latest[0].issue_date;
  const { data, error } = await supabase
    .from("yield_forecasts")
    .select("crop_id,crop_name,issue_date,target_period_end,predicted_t_ha,usual_t_ha,last_known_t_ha,usual_low_t_ha,usual_high_t_ha,change_vs_usual_pct,method,history_years,latest_outcome_year,model_version")
    .eq("loc_id", locId).eq("issue_date", issueDate);
  if (error) throw friendly(error);
  return { issueDate, rows: data || [] };
}

function friendly(error) {
  if (MISSING.test(error?.message || "")) {
    return new Error("Yield estimates are not set up yet: run sql/004_yield_forecasts.sql in Supabase, then the 'Yield estimates' job in GitHub Actions.");
  }
  return new Error(error?.message || "Could not load yield estimates.");
}

/** Find the farmer's own crop among the estimates (their profile crop may be "cotton", "Wheat", "گندم" …). */
export function rowForCrop(rows, crop) {
  if (!crop) return null;
  const want = findCrop(crop)?.id;
  if (!want) return null;
  const hits = rows.filter((r) => findCrop(r.crop_name)?.id === want && r.method !== "NATIONAL_HISTORY");
  // prefer the AI estimate, then the source row named most like the crop
  return hits.sort((a, b) => (a.method === "AI_ENSEMBLE" ? -1 : 1) - (b.method === "AI_ENSEMBLE" ? -1 : 1))[0] || null;
}
