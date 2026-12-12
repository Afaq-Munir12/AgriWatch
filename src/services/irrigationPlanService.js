import { supabase } from "../supabase/config";

// Saved irrigation plans. Uses the Supabase table `irrigation_plans`
// (supabase/irrigation_plans_setup.sql). If the table isn't there yet, or the farmer is
// offline, plans are kept in this browser so the page still works.

const LOCAL_KEY = "aw_irrigation_plans";

const readLocal = () => {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]"); } catch { return []; }
};
const writeLocal = (rows) => {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(rows)); } catch { /* storage off */ }
};

const toRow = (userId, p) => ({
  user_id: userId,
  field_id: p.fieldId || null,
  name: (p.name || "My field").trim(),
  crop: p.cropId,
  sow_date: p.sowDate || null,
  acres: Number(p.acres) || 1,
  loc_id: p.locId || null,
  field_lat: p.fieldPoint ? p.fieldPoint[0] : null,
  field_lon: p.fieldPoint ? p.fieldPoint[1] : null,
  soil: p.soil || "loam",
  efficiency: Number(p.efficiency) || 0.6,
  last_watered: p.lastWatered || null,
  canal: p.canal || {},
  tubewell: p.tubewell || {},
  updated_at: new Date().toISOString(),
});

export const fromRow = (r) => ({
  id: r.id, fieldId: r.field_id, name: r.name, cropId: r.crop, sowDate: r.sow_date || "",
  acres: Number(r.acres), locId: r.loc_id || "",
  fieldPoint: r.field_lat != null && r.field_lon != null ? [Number(r.field_lat), Number(r.field_lon)] : null, soil: r.soil, efficiency: Number(r.efficiency),
  lastWatered: r.last_watered || "", canal: r.canal || {}, tubewell: r.tubewell || {},
});

export async function listPlans(userId) {
  if (!userId) return { plans: readLocal(), where: "local" };
  const { data, error } = await supabase.from("irrigation_plans").select("*").eq("user_id", userId).order("created_at");
  if (error) return { plans: readLocal(), where: "local", error };
  return { plans: (data || []).map(fromRow), where: "cloud" };
}

export async function savePlan(userId, plan) {
  if (userId) {
    const row = toRow(userId, plan);
    const q = plan.id && !String(plan.id).startsWith("local-")
      ? supabase.from("irrigation_plans").update(row).eq("id", plan.id).select().single()
      : supabase.from("irrigation_plans").insert(row).select().single();
    let { data, error } = await q;
    if (error && /field_lat|field_lon/.test(error.message || "")) {
      // table created before the map columns existed: save without them
      const { field_lat, field_lon, ...rest } = row; // eslint-disable-line no-unused-vars
      ({ data, error } = plan.id && !String(plan.id).startsWith("local-")
        ? await supabase.from("irrigation_plans").update(rest).eq("id", plan.id).select().single()
        : await supabase.from("irrigation_plans").insert(rest).select().single());
    }
    if (!error && data) return { plan: fromRow(data), where: "cloud" };
  }
  const rows = readLocal();
  const id = plan.id || `local-${Date.now()}`;
  const next = { ...plan, id };
  writeLocal([...rows.filter((r) => r.id !== id), next]);
  return { plan: next, where: "local" };
}

export async function deletePlan(userId, id) {
  if (userId && id && !String(id).startsWith("local-")) {
    await supabase.from("irrigation_plans").delete().eq("id", id);
  }
  writeLocal(readLocal().filter((r) => r.id !== id));
}
