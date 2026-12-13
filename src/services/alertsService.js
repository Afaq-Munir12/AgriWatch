import { supabase } from "../supabase/config";

// Drought alerts sent by NDMA officers, stored in Supabase (table: drought_alerts,
// supabase/REAL_ALERTS_AND_REPORTS_SETUP.sql). Replaces the old backend's /alerts endpoint.
//
// Who can do what is enforced by the database, not by this file:
//   - anyone (guests, farmers, public, the phone app) reads ACTIVE alerts
//   - approved NDMA officers and admins send alerts, withdraw them and see withdrawn ones

export const ALERTS_TABLE = "drought_alerts";
export const NATIONAL = "All Pakistan";
export const AUDIENCES = ["Farmers + Public", "Farmers", "Public"];

// Clear message when the Supabase setup file hasn't been run yet
const MISSING = /does not exist|schema cache|relation .*drought_alerts|Could not find the table/i;
const SETUP_HINT = "Alerts table not set up yet: run supabase/REAL_ALERTS_AND_REPORTS_SETUP.sql in the Supabase SQL editor.";

const normDistrict = (s) => String(s || "").toLowerCase().replace(/\s+district$/i, "").replace(/[^a-z]/g, "");

// Row → the shape the alert pages already use
export function alertFromRow(r) {
  return {
    id: r.id,
    ref: r.ref,
    district: r.district,
    province: r.province || "",
    locId: r.loc_id || "",
    severity: r.severity,
    message: r.message,
    audience: r.audience,
    probability: r.p_drought,
    forecastMonth: r.forecast_month,
    status: r.status === "withdrawn" ? "Withdrawn" : "Active",
    sender: r.created_by_name || "",
    created_at: r.created_at,
    createdAt: r.created_at,
    date: String(r.created_at || "").slice(0, 10),
    national: r.district === NATIONAL,
  };
}

/** Does this alert concern this user? (their district, or a national alert; and their audience) */
export function alertConcerns(alert, { district = "", audience = "" } = {}) {
  if (audience === "farmers" && alert.audience === "Public") return false;
  if (audience === "public" && alert.audience === "Farmers") return false;
  if (!district) return true;
  return alert.national || normDistrict(alert.district) === normDistrict(district);
}

/**
 * Latest alerts, newest first.
 * audience: "farmers" | "public" | undefined (all); district: limit to this district + national.
 */
export async function getAlerts({ audience, district, limit = 100, includeWithdrawn = false } = {}) {
  let q = supabase.from(ALERTS_TABLE).select("*").order("created_at", { ascending: false }).limit(limit);
  if (!includeWithdrawn) q = q.eq("status", "active");
  if (audience === "farmers") q = q.in("audience", ["Farmers + Public", "Farmers"]);
  if (audience === "public") q = q.in("audience", ["Farmers + Public", "Public"]);
  const { data, error } = await q;
  if (error) throw new Error(MISSING.test(error.message || "") ? SETUP_HINT : error.message || "Could not load alerts");
  const rows = (data || []).map(alertFromRow);
  return district ? rows.filter((a) => alertConcerns(a, { district })) : rows;
}

/** NDMA: send an alert. Returns { alert }. */
export async function createAlert({ district, severity, message, audience, province, locId, probability, forecastMonth, senderName }) {
  if (!senderName) {
    const { data: u } = await supabase.auth.getUser();
    const meta = u?.user?.user_metadata || {};
    senderName = meta.full_name || meta.name || u?.user?.email || "";
  }
  const row = {
    district: String(district || "").trim(),
    severity,
    message: String(message || "").trim(),
    audience: AUDIENCES.includes(audience) ? audience : "Farmers + Public",
    province: province || null,
    loc_id: locId || null,
    p_drought: Number.isFinite(Number(probability)) ? Math.min(1, Math.max(0, Number(probability))) : null,
    forecast_month: forecastMonth ? String(forecastMonth).slice(0, 10) : null,
    created_by_name: senderName ? String(senderName).slice(0, 120) : null,
  };
  const { data, error } = await supabase.from(ALERTS_TABLE).insert(row).select().single();
  if (error) {
    if (MISSING.test(error.message || "")) throw new Error(SETUP_HINT);
    if (/row-level security|permission denied/i.test(error.message || "")) {
      throw new Error("Only approved NDMA officers can send alerts.");
    }
    throw new Error(error.message || "Alert could not be sent");
  }
  return { alert: alertFromRow(data) };
}

/** NDMA: withdraw an alert (it disappears for farmers and the public; stays in NDMA history). */
export async function withdrawAlert(id) {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase.from(ALERTS_TABLE)
    .update({ status: "withdrawn", withdrawn_at: new Date().toISOString(), withdrawn_by: u?.user?.id || null })
    .eq("id", id).select().single();
  if (error) throw new Error(error.message || "Could not withdraw the alert");
  return alertFromRow(data);
}

/** Live updates: calls onChange() whenever an alert is sent or withdrawn. Returns an unsubscribe function. */
export function subscribeAlerts(onChange) {
  const channel = supabase
    .channel(`drought-alerts-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: ALERTS_TABLE }, () => onChange())
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}
