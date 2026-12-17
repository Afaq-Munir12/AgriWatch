// The AgriWatch login (Supabase Auth) for our own backends: the Farmer Advisory API and the
// Irrigation Agent API both verify this Supabase access token (issuer <SUPABASE_URL>/auth/v1).
// No second (Firebase) sign-in is needed.
import { supabase } from "../supabase/config";

export class BackendAuthError extends Error {
  constructor(message) { super(message); this.status = 401; this.code = "no_session"; }
}

/** Current Supabase access token; `refresh` forces a new one (after a 401). */
export async function supabaseAccessToken(refresh = false) {
  if (refresh) {
    const { data } = await supabase.auth.refreshSession();
    if (data?.session?.access_token) return data.session.access_token;
  }
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new BackendAuthError("Please log in to AgriWatch again.");
  return token;
}
