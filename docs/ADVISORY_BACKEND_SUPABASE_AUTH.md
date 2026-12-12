# Connecting the Farmer Advisory chat backend to AgriWatch

The chat button on **Crop Recommendations** (`src/components/AdvisoryChatWidget.jsx`, which opens
`src/v3/advisory/AdvisoryChatPanel.jsx`) talks to
the team's advisory backend (FastAPI + Gemini) using the same API as the standalone demo
(`/api/advisory/conversations`, `/chat`, `/attachments`, `/feedback`).

The demo asked farmers to sign in again with Firebase. On the website they are already signed
in, so the page sends their existing login token instead. Choose one of the two modes.

## Mode A (recommended): the backend accepts AgriWatch (Supabase) logins

Farmers use the portal login they already have. One change on the backend: where it now calls
`firebase_admin.auth.verify_id_token(token)`, call this instead.

```python
# requirements: PyJWT[crypto]>=2.8
import os
import jwt
from jwt import PyJWKClient

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")         # same project URL as the website
ISSUER = f"{SUPABASE_URL}/auth/v1"
_jwks = PyJWKClient(f"{ISSUER}/.well-known/jwks.json", cache_keys=True)
_legacy_secret = os.environ.get("SUPABASE_JWT_SECRET")        # only for projects on the old HS256 secret

def verify_agriwatch_token(token: str) -> dict:
    """Return {'uid', 'email'} for a valid AgriWatch login, or raise jwt.InvalidTokenError."""
    alg = jwt.get_unverified_header(token).get("alg")
    if alg == "HS256":
        if not _legacy_secret:
            raise jwt.InvalidTokenError("HS256 token but SUPABASE_JWT_SECRET is not set")
        key, algorithms = _legacy_secret, ["HS256"]
    else:
        key, algorithms = _jwks.get_signing_key_from_jwt(token).key, ["ES256", "RS256"]
    claims = jwt.decode(token, key, algorithms=algorithms, audience="authenticated", issuer=ISSUER)
    return {"uid": claims["sub"], "email": claims.get("email")}
```

Use `uid` wherever the code used the Firebase `uid` (conversation ownership, rate limits).
Never accept a token without verifying it, and keep the two algorithm lists separate as above.

## Mode B: keep Firebase on the backend

If the backend checks tokens from the Firebase project **agriwatch-pakistan** (the AgriWatch
personal account), set `VITE_ADVISORY_AUTH=firebase` on the website. The page then sends that
account's Firebase token. Farmers must also be signed in to their personal account, so Mode A
is simpler for them.

## Backend settings

- Allow the website's origins in CORS: your Vercel domain and `http://localhost:5173`.
  Allow the `Authorization` and `Content-Type` headers and methods GET, POST, DELETE.
- Host it on HTTPS (Render, Railway, Google Cloud Run, …). Microphone recording in the browser
  needs the website itself on HTTPS or localhost.
- Keep the Gemini key and any Firebase Admin credentials only on the backend, never in the website.

## Website settings (Vercel → Project → Settings → Environment Variables, and local `.env`)

```
VITE_CHATBOT_API_URL=https://your-advisory-backend.example.com
# optional, default supabase
VITE_ADVISORY_AUTH=supabase
```

`src/config/chatbot.js` reads this; restart `npm run dev` or redeploy after changing it.
