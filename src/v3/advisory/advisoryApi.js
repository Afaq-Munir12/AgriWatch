// Client for the Farmer Advisory chat backend (FastAPI + Gemini), built by the team.
// Same API contract as the team's standalone demo (API.zip: api.js / App.jsx):
//   POST   /api/advisory/conversations          {language, crop_context:{crop, district}} -> {id}
//   GET    /api/advisory/conversations?limit&offset                             -> {items:[{id,title,language}]}
//   GET    /api/advisory/conversations/{id}/messages?limit&offset                -> {items:[{id,role,content,response?}]}
//   DELETE /api/advisory/conversations/{id}                                     -> 204
//   POST   /api/advisory/attachments  (multipart: conversation_id, file)        -> {attachment_id}
//   POST   /api/advisory/chat  {conversation_id, client_request_id, message, language, attachment_ids}
//          -> {message_id, answer, status, interpreted_question, follow_up_questions, sources}
//   POST   /api/advisory/feedback {message_id, helpful}
// Errors come back as {error:{message, code}}.
//
// Login: the farmer's AgriWatch (Supabase Auth) access token. The backend verifies it
// (SUPABASE_URL on the API project); no separate Firebase sign-in.
// Used by the chat button on Crop Recommendations (components/AdvisoryChatWidget.jsx).

import { supabaseAccessToken } from "../../services/backendAuth";
import { CHATBOT_API_URL, CHATBOT_PREFIX } from "../../config/chatbot";

// Address: VITE_CHATBOT_API_URL (see src/config/chatbot.js).
const BASE = `${CHATBOT_API_URL}${CHATBOT_PREFIX}`;

// crops the advisory knowledge base covers (official Punjab production plans)
export const ADVISORY_CROPS = ["wheat", "rice", "cotton", "sugarcane", "maize", "potato", "gram", "lentil"];

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

async function getToken(forceRefresh = false) {
  try {
    return await supabaseAccessToken(forceRefresh);
  } catch (error) {
    throw new ApiError(error.message, 401, "no_session");
  }
}

export async function request(path, { method = "GET", body, timeout = 60000 } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(BASE + path, {
        method,
        headers: { Authorization: `Bearer ${await getToken(attempt > 0)}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      if (response.status === 401 && attempt === 0) continue;
      if (response.status === 204) return null;
      let data = {};
      try { data = await response.json(); } catch { /* non-JSON error page */ }
      if (!response.ok) throw new ApiError(data.error?.message || data.detail || `Request failed (${response.status}).`, response.status, data.error?.code);
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new ApiError("The connection timed out. Retry to check the same question.", 0, "network_timeout");
      if (error instanceof TypeError) {
        // The browser hides the real reason. Usually: server offline, wrong address, or the server
        // doesn't allow this website's address (CORS). Details for developers in the console:
        console.warn(`[Ask AgriWatch] Could not connect to ${BASE + path} from ${window.location.origin}. Check that the server is up and its CORS settings allow this origin.`, error);
        throw new ApiError(navigator.onLine === false
          ? "You're offline. Check your internet and try again."
          : "Couldn't connect to the assistant server. Please try again later.", 0, "network");
      }
      throw error;
    } finally { clearTimeout(timer); }
  }
  throw new ApiError("The assistant couldn't verify your AgriWatch login.", 401, "auth");
}

export async function upload(conversationId, file, onProgress) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const authToken = await getToken(attempt > 0);
    try {
      return await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${BASE}/attachments`);
        xhr.timeout = 45000;
        xhr.setRequestHeader("Authorization", `Bearer ${authToken}`);
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
        xhr.onerror = () => reject(new ApiError("Upload failed. Check your internet.", 0, "upload_network"));
        xhr.ontimeout = () => reject(new ApiError("Upload timed out. Try again.", 0, "upload_timeout"));
        xhr.onload = () => {
          let data;
          try { data = JSON.parse(xhr.responseText); } catch { return reject(new ApiError("Upload returned an invalid response.", xhr.status)); }
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new ApiError(data.error?.message || "Upload failed.", xhr.status, data.error?.code));
        };
        const form = new FormData();
        form.append("conversation_id", conversationId);
        form.append("file", file);
        xhr.send(form);
      });
    } catch (error) {
      if (error.status === 401 && attempt === 0) continue;
      throw error;
    }
  }
  throw new ApiError("The assistant couldn't verify your AgriWatch login.", 401, "auth");
}
