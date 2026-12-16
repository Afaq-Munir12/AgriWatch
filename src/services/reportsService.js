import { supabase } from "../supabase/config";
import { v3 } from "../v3/api";
import { getAlerts } from "./alertsService";
import { fetchComplaints } from "../supabase/complaintsApi";

// NDMA drought situation reports built from real data:
//   - V3 rainfall-drought forecast, observed drought monitor and V4A-RT crop stress (pipeline API)
//   - NDMA alerts sent in the period (Supabase: drought_alerts)
//   - complaints filed in the period that this officer's account can see (Supabase: complaints)
// Each generated report's numbers are saved (Supabase: ndma_reports), so a report downloads the
// same later even after new data arrives.

export const ALL = "All districts";
export const REPORTS_TABLE = "ndma_reports";
const keyOf = (s) => String(s || "").toLowerCase().replace(/\s+district$/i, "").replace(/[^a-z]/g, "");
const sameDistrict = (a, b) => keyOf(a) === keyOf(b);
const pct = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 1000) / 10);
const countBy = (rows, f) => rows.reduce((m, r) => { const k = f(r) || "—"; m[k] = (m[k] || 0) + 1; return m; }, {});
// calendar date in the officer's own time zone (Pakistan), not UTC
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const PERIODS = [
  { key: "7", en: "Last 7 days", days: 7 },
  { key: "30", en: "Last 30 days", days: 30 },
  { key: "90", en: "Last 90 days", days: 90 },
];

export function periodDates(days, today = new Date()) {
  const to = new Date(today);
  const from = new Date(today);
  from.setDate(from.getDate() - (days - 1));
  return { from: iso(from), to: iso(to) };
}

/** Districts with this month's forecast (for the scope picker). */
export async function reportDistricts(signal) {
  const x = await v3("pdma", "national?level=district", signal);
  return x.items.map((r) => ({ id: r.loc_id, name: r.name, province: r.province })).sort((a, b) => a.name.localeCompare(b.name));
}

async function layer(name, signal) {
  return v3("pdma", `national?level=district&layer=${name}`, signal);
}

/** Build the report's numbers (not yet saved). */
export async function buildReport({ district = ALL, from, to, signal }) {
  const national = district === ALL;
  const [rain, now, crop, alerts, complaints] = await Promise.all([
    layer("rainfall_drought", signal),
    layer("drought_now", signal).catch(() => null),
    layer("crop_stress", signal).catch(() => null),
    getAlerts({ includeWithdrawn: true, limit: 1000 }).catch(() => null),
    fetchComplaints().catch(() => null),
  ]);
  const inScope = (rows) => (national ? rows : rows.filter((r) => sameDistrict(r.name, district)));
  const inPeriod = (d) => { const day = String(d || "").slice(0, 10); return day >= from && day <= to; };

  // --- forecast (the month it was issued for) ---
  const fc = inScope(rain.items);
  const forecast = {
    month: rain.month,
    locations: fc.length,
    drought_warnings: fc.filter((r) => r.warning_group >= 1).length,
    severe_warnings: fc.filter((r) => r.warning_group >= 2).length,
    top: [...fc].sort((a, b) => (b.p_drought || 0) - (a.p_drought || 0)).slice(0, national ? 15 : 1)
      .map((r) => ({ district: r.name, province: r.province, chance_pct: pct(r.p_drought), spi: r.predicted_spi, level: ["No warning", "Drought risk", "Severe risk"][r.warning_group] || "No warning" })),
  };

  // --- drought now (observed, last complete month) ---
  let droughtNow = null;
  if (now) {
    const rows = inScope(now.items);
    droughtNow = {
      month: now.month,
      assessed: rows.length,
      by_category: countBy(rows, (r) => r.category),
      in_drought: rows.filter((r) => r.warning_group >= 2).length,
      driest: [...rows].sort((a, b) => (a.predicted_spi ?? 9) - (b.predicted_spi ?? 9)).slice(0, national ? 10 : 1)
        .map((r) => ({ district: r.name, province: r.province, category: r.category, spi: r.predicted_spi })),
    };
  }

  // --- crop stress (V4A-RT) ---
  let cropStress = null;
  if (crop) {
    const rows = inScope(crop.items);
    cropStress = {
      month: crop.month,
      assessed: rows.length,
      by_risk: countBy(rows, (r) => r.risk_level),
      high: rows.filter((r) => r.risk_level === "high").sort((a, b) => (b.p_drought || 0) - (a.p_drought || 0)).slice(0, national ? 10 : 1)
        .map((r) => ({ district: r.name, province: r.province, stress_pct: pct(r.p_drought) })),
    };
  }

  // --- NDMA alerts sent in the period ---
  let alertsPart = null;
  if (alerts) {
    const rows = alerts.filter((a) => inPeriod(a.created_at) && (national || a.national || sameDistrict(a.district, district)));
    alertsPart = {
      total: rows.length,
      active: rows.filter((a) => a.status === "Active").length,
      by_severity: countBy(rows, (a) => a.severity),
      list: rows.slice(0, 50).map((a) => ({ ref: a.ref, date: a.date, district: a.district, severity: a.severity, audience: a.audience, status: a.status, message: a.message })),
    };
  }

  // --- complaints filed in the period (those this account may see) ---
  let complaintsPart = null;
  if (complaints) {
    const rows = complaints.filter((c) => inPeriod(c.createdAt || c.date) && (national || sameDistrict(c.district, district)));
    complaintsPart = {
      total: rows.length,
      by_status: countBy(rows, (c) => c.status),
      by_category: countBy(rows, (c) => c.category),
      list: rows.slice(0, 50).map((c) => ({ ref: c.id, date: c.date, district: c.district, category: c.category, status: c.status })),
    };
  }

  return {
    scope: district,
    period: { from, to },
    generated_at: new Date().toISOString(),
    forecast,
    drought_now: droughtNow,
    crop_stress: cropStress,
    alerts: alertsPart,
    complaints: complaintsPart,
    sources: [
      "AgriWatch V3 rainfall-drought forecast (NASA IMERG, NOAA CFSv2, MODIS)",
      "AgriWatch drought monitor (SPI-3 / SPI-6, NASA IMERG)",
      "AgriWatch V4A-RT crop stress (MODIS vegetation health)",
      "NDMA alerts and complaints recorded in AgriWatch",
    ],
    notes: [
      "Forecasts are research outputs, not official warnings.",
      complaintsPart ? "Complaints: only those your account is allowed to see are counted." : "Complaints could not be loaded for this account.",
    ],
  };
}

/** Save a generated report. Returns the saved row. */
export async function saveReport(summary) {
  const { data: u } = await supabase.auth.getUser();
  const meta = u?.user?.user_metadata || {};
  const { data, error } = await supabase.from(REPORTS_TABLE).insert({
    district: summary.scope,
    period_from: summary.period.from,
    period_to: summary.period.to,
    summary,
    created_by_name: (meta.full_name || meta.name || u?.user?.email || "").slice(0, 120) || null,
  }).select().single();
  if (error) {
    if (/row-level security|permission denied/i.test(error.message || "")) throw new Error("Only approved NDMA officers can save reports.");
    if (/does not exist|schema cache/i.test(error.message || "")) throw new Error("Reports table missing: run supabase/REAL_ALERTS_AND_REPORTS_SETUP.sql.");
    throw new Error(error.message || "Report could not be saved");
  }
  return data;
}

export async function listReports(limit = 30) {
  const { data, error } = await supabase.from(REPORTS_TABLE).select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message || "Could not load reports");
  return data || [];
}

// ---------- downloads ----------
const cell = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function reportToCsv(ref, s) {
  const out = [];
  const row = (...c) => out.push(c.map(cell).join(","));
  row("AgriWatch drought situation report", ref);
  row("Scope", s.scope); row("Period", `${s.period.from} to ${s.period.to}`); row("Generated", s.generated_at);
  row();
  row("RAINFALL-DROUGHT FORECAST FOR THE MONTH", s.forecast.month);
  row("Locations", s.forecast.locations); row("Drought warnings", s.forecast.drought_warnings); row("Severe warnings", s.forecast.severe_warnings);
  row("District", "Province", "Drought chance %", "Predicted SPI", "Level");
  s.forecast.top.forEach((r) => row(r.district, r.province, r.chance_pct, r.spi, r.level));
  if (s.drought_now) {
    row(); row("DROUGHT NOW (OBSERVED)", s.drought_now.month);
    row("Assessed", s.drought_now.assessed); row("In drought (moderate or worse)", s.drought_now.in_drought);
    Object.entries(s.drought_now.by_category).forEach(([k, v]) => row(`Category: ${k}`, v));
    row("District", "Province", "Category", "SPI");
    s.drought_now.driest.forEach((r) => row(r.district, r.province, r.category, r.spi));
  }
  if (s.crop_stress) {
    row(); row("CROP STRESS (V4A-RT)", s.crop_stress.month);
    Object.entries(s.crop_stress.by_risk).forEach(([k, v]) => row(`Risk: ${k}`, v));
    row("District", "Province", "Stress chance %");
    s.crop_stress.high.forEach((r) => row(r.district, r.province, r.stress_pct));
  }
  if (s.alerts) {
    row(); row("NDMA ALERTS SENT IN PERIOD", s.alerts.total);
    row("Ref", "Date", "District", "Severity", "Audience", "Status", "Message");
    s.alerts.list.forEach((a) => row(a.ref, a.date, a.district, a.severity, a.audience, a.status, a.message));
  }
  if (s.complaints) {
    row(); row("COMPLAINTS FILED IN PERIOD", s.complaints.total);
    Object.entries(s.complaints.by_status).forEach(([k, v]) => row(`Status: ${k}`, v));
    row("Ref", "Date", "District", "Category", "Status");
    s.complaints.list.forEach((c) => row(c.ref, c.date, c.district, c.category, c.status));
  }
  row(); s.sources.forEach((x) => row("Source", x)); s.notes.forEach((x) => row("Note", x));
  return out.join("\n");
}

export function downloadCsv(ref, summary) {
  const blob = new Blob(["﻿" + reportToCsv(ref, summary)], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${ref || "agriwatch-report"}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${
  rows.length ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${head.length}">None</td></tr>`}</tbody></table>`;
const counts = (obj) => Object.entries(obj || {}).map(([k, v]) => `<span class="chip">${esc(k)}: <b>${v}</b></span>`).join(" ");

export function openReportWindow() {
  const w = window.open("", "_blank");
  if (w) w.document.write("<p style='font-family:system-ui;padding:24px'>Building the AgriWatch report…</p>");
  return w;
}

/** Opens a print-ready page (or fills one opened earlier); the browser's "Save as PDF" makes the PDF. */
export function printReport(ref, s, win = null) {
  const w = win || window.open("", "_blank");
  if (!w) throw new Error("Allow pop-ups for this site to download the PDF.");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(ref)} · AgriWatch report</title>
<style>
body{font-family:system-ui,Segoe UI,Arial,sans-serif;color:#17251a;margin:28px;font-size:12px}
h1{font-size:20px;margin:0}h2{font-size:14px;margin:22px 0 6px;color:#0f3d1f;border-bottom:2px solid #0f3d1f;padding-bottom:3px}
.meta{color:#5d6b60;margin:4px 0 0}.kpis{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}
.kpi{border:1px solid #dcdcd2;border-radius:8px;padding:8px 12px}.kpi b{display:block;font-size:18px}
table{border-collapse:collapse;width:100%;margin-top:6px}th,td{border:1px solid #dcdcd2;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#eef5ea}.chip{display:inline-block;border:1px solid #dcdcd2;border-radius:999px;padding:2px 8px;margin:2px}
.foot{margin-top:20px;color:#5d6b60;font-size:11px}@media print{.noprint{display:none}}
</style></head><body>
<button class="noprint" onclick="window.print()" style="float:right;padding:8px 14px">Save as PDF / Print</button>
<h1>AgriWatch drought situation report</h1>
<p class="meta">${esc(ref)} · Scope: <b>${esc(s.scope)}</b> · Period: ${esc(s.period.from)} to ${esc(s.period.to)} · Generated ${esc(new Date(s.generated_at).toLocaleString())}</p>
<h2>Rainfall-drought forecast for ${esc(String(s.forecast.month || "").slice(0, 7))}</h2>
<div class="kpis"><div class="kpi">Locations<b>${s.forecast.locations}</b></div><div class="kpi">Drought warnings<b>${s.forecast.drought_warnings}</b></div><div class="kpi">Severe warnings<b>${s.forecast.severe_warnings}</b></div></div>
${table(["District", "Province", "Drought chance %", "Predicted SPI", "Level"], s.forecast.top.map((r) => [r.district, r.province, r.chance_pct, r.spi, r.level]))}
${s.drought_now ? `<h2>Drought now, observed (${esc(String(s.drought_now.month || "").slice(0, 7))})</h2>
<div class="kpis"><div class="kpi">Assessed<b>${s.drought_now.assessed}</b></div><div class="kpi">In drought (moderate+)<b>${s.drought_now.in_drought}</b></div></div>
<p>${counts(s.drought_now.by_category)}</p>${table(["District", "Province", "Category", "SPI"], s.drought_now.driest.map((r) => [r.district, r.province, r.category, r.spi]))}` : ""}
${s.crop_stress ? `<h2>Crop stress, V4A-RT (${esc(String(s.crop_stress.month || "").slice(0, 7))})</h2><p>${counts(s.crop_stress.by_risk)}</p>
${table(["District", "Province", "Stress chance %"], s.crop_stress.high.map((r) => [r.district, r.province, r.stress_pct]))}` : ""}
${s.alerts ? `<h2>NDMA alerts sent in the period: ${s.alerts.total}</h2><p>${counts(s.alerts.by_severity)}</p>
${table(["Ref", "Date", "District", "Severity", "Audience", "Status", "Message"], s.alerts.list.map((a) => [a.ref, a.date, a.district, a.severity, a.audience, a.status, a.message]))}` : ""}
${s.complaints ? `<h2>Complaints filed in the period: ${s.complaints.total}</h2><p>${counts(s.complaints.by_status)}</p><p>${counts(s.complaints.by_category)}</p>
${table(["Ref", "Date", "District", "Category", "Status"], s.complaints.list.map((c) => [c.ref, c.date, c.district, c.category, c.status]))}` : ""}
<div class="foot"><b>Sources:</b> ${s.sources.map(esc).join(" · ")}<br>${s.notes.map(esc).join("<br>")}</div>
</body></html>`;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
}
