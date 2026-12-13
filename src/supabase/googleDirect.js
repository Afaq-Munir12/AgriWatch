// "Sign in with Google" that shows YOUR website on Google's screen instead of
// <project>.supabase.co.
//
// How: the browser goes to Google itself (not through Supabase), Google sends an
// ID token back to /auth/callback on this website, and Supabase checks that token
// with signInWithIdToken. Supabase still creates the same user and session.
// Free, no custom domain needed. Turned on by setting VITE_GOOGLE_CLIENT_ID.
import { supabase } from "./config";

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
export const googleDirectEnabled = Boolean(GOOGLE_CLIENT_ID);

const KEY = "aw_google_direct";

function randomString(bytes = 32) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Send the browser to Google's account chooser. */
export async function startGoogleDirect({ forceAccountChoice = true } = {}) {
  const nonce = randomString(), state = randomString(16);
  sessionStorage.setItem(KEY, JSON.stringify({ nonce, state, at: Date.now() }));
  const p = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: `${window.location.origin}/auth/callback`,
    response_type: "id_token",
    scope: "openid email profile",
    nonce: await sha256Hex(nonce), // Google gets the hashed nonce, Supabase the raw one
    state,
  });
  if (forceAccountChoice) p.set("prompt", "select_account");
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${p}`);
  return new Promise(() => {}); // the page is leaving
}

/** On /auth/callback: if Google sent an ID token, turn it into a Supabase session. Returns the user or null. */
export async function finishGoogleDirect(fragment) {
  const idToken = fragment.get("id_token");
  if (!idToken) return null;
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { /* ignore */ }
  sessionStorage.removeItem(KEY);
  // remove the token from the address bar straight away
  window.history.replaceState(window.history.state, "", window.location.pathname);
  if (!saved || saved.state !== fragment.get("state") || Date.now() - saved.at > 15 * 60 * 1000) {
    throw new Error("Google sign-in expired or was started in another tab. Please try again.");
  }
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: "google", token: idToken, nonce: saved.nonce });
  if (error) throw error;
  if (!data?.user) throw new Error("Google signed you in, but Supabase did not accept the session.");
  return data.user;
}
