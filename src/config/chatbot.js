// Farmer Advisory chatbot API (separate FastAPI project on Vercel).
// In your website's Vercel settings set VITE_CHATBOT_API_URL to the API's
// PRODUCTION domain (never a per-deployment URL, those sit behind Vercel login).
export const CHATBOT_API_URL = (
  import.meta.env.VITE_CHATBOT_API_URL ||
  "https://farmer-advisory-api-ashy.vercel.app"
).replace(/\/$/, "");

export const CHATBOT_PREFIX = "/api/advisory";
