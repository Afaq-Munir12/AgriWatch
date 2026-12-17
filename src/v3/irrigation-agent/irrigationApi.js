// Client for the Irrigation Agent API (FastAPI on Vercel, repo irrigation-module), the one
// irrigation engine shared with the mobile app. Contract (all need the Supabase token):
//   GET/POST    /api/irrigation/farms                 -> [Farm] / Farm   (max 10 per user)
//   PUT/DELETE  /api/irrigation/farms/{id}
//   GET/POST    /api/irrigation/farms/{id}/events     {date, amount_mm?, source}  ("I irrigated")
//   GET         /api/irrigation/farms/{id}/plan       -> {plan:[day], soil, start_depletion_mm}  (no LLM)
//   POST        /api/irrigation/farms/{id}/agent      {message, language} -> advice + plan + trace
// Errors: {error:{code, message}}. Daily agent limit -> 429 "daily_limit".
import { supabaseAccessToken } from "../../services/backendAuth";
import { todayPk } from "./farm";

export { CROPS, SOILS, WATER_SOURCES, todayPk, toFarmInput, usesCanal, usesTubewell } from "./farm";

export const IRRIGATION_API_URL = (
  import.meta.env.VITE_IRRIGATION_API_URL || "https://irrigation-module.vercel.app"
).replace(/\/$/, "");

export class IrrigationError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

async function call(path, { method = "GET", body, timeout = 30000 } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    let token;
    try { token = await supabaseAccessToken(attempt > 0); }
    catch (e) { throw new IrrigationError(e.message, 401, "no_session"); }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(`${IRRIGATION_API_URL}/api/irrigation${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      if (response.status === 401 && attempt === 0) continue;
      if (response.status === 204) return null;
      let data = {};
      try { data = await response.json(); } catch { /* non-JSON error page */ }
      if (!response.ok) {
        throw new IrrigationError(data.error?.message || `Request failed (${response.status}).`, response.status, data.error?.code);
      }
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new IrrigationError("The irrigation service took too long. Try again.", 0, "timeout");
      if (error instanceof TypeError) {
        console.warn(`[Irrigation] Could not reach ${IRRIGATION_API_URL} from ${window.location.origin} (server down or CORS).`, error);
        throw new IrrigationError("Couldn't reach the irrigation service. Check your internet and try again.", 0, "network");
      }
      throw error;
    } finally { clearTimeout(timer); }
  }
  throw new IrrigationError("Please log in to AgriWatch again.", 401, "auth");
}

export const listFarms = () => call("/farms");
export const saveFarm = (farm, id) => call(id ? `/farms/${id}` : "/farms", { method: id ? "PUT" : "POST", body: farm });
export const deleteFarm = (id) => call(`/farms/${id}`, { method: "DELETE" });
export const getPlan = (id) => call(`/farms/${id}/plan`);
export const listEvents = (id) => call(`/farms/${id}/events`);
export const logIrrigation = (id, { date = todayPk(), amountMm = null, source = "unknown" } = {}) =>
  call(`/farms/${id}/events`, { method: "POST", body: { date, source, ...(amountMm ? { amount_mm: amountMm } : {}) } });
export const askAgent = (id, message, language) =>
  call(`/farms/${id}/agent`, { method: "POST", body: { message, language }, timeout: 100000 });
