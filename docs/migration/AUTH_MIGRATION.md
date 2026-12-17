# Auth migration: one login (Supabase Auth)

Goal: the web app, the Flutter app and both APIs (Farmer Advisory, Irrigation Agent) use one
login, **Supabase Auth** in project `gtbfmrefgwodphjurvdq`. Firebase Auth is kept only until
existing app users have moved.

## 1. What is already in the code (committed, not deployed)

| Part | Change | Switch |
| --- | --- | --- |
| `farmer-advisory-api`, `irrigation-module/irrigation_backend` | Accept Supabase access tokens (issuer `<SUPABASE_URL>/auth/v1`, keys from its JWKS; legacy HS256 secret optional). Firebase still accepted. Tests: valid, expired, wrong signature, wrong issuer, wrong audience, anonymous, HS256 | `SUPABASE_URL` turns Supabase on; `FIREBASE_AUTH_ENABLED=true` (default) keeps Firebase |
| Flutter app | Email/password, Google, password reset (already there) and now **phone SMS OTP** on Supabase. Supabase token sent to Supabase, advisory and irrigation APIs | `--dart-define=USE_NATIVE_SUPABASE_AUTH=true` (default build stays Firebase) |
| Web | Advisory chat and irrigation agent send the Supabase session token (`src/services/backendAuth.js`); `VITE_ADVISORY_AUTH` and the Firebase "personal account" requirement are gone | none |

## 2. Moving existing Firebase users

Firebase password hashes (scrypt with project-specific parameters) **cannot be imported** into
Supabase Auth. Users are created without a password and sign in by a method that proves
ownership again.

1. **Apply** `AgriWatch-main/supabase/migrations/20261218_auth_identity_map.sql` (add-only:
   `public.auth_identity_map(firebase_uid, supabase_uid, matched_by)` and two helper functions).
2. **Dry run** (changes nothing; writes `migration-output/review.csv`, which contains personal
   data and is git-ignored):
   ```
   cd AgriWatch-main/functions
   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… GOOGLE_APPLICATION_CREDENTIALS=… \
     node scripts/migrate-users-to-supabase.js
   ```
   Rules (`functions/identity-migration.js`, tested):
   - **link**: an existing Supabase user has the same **verified** email (Firebase
     `emailVerified` or a Google account) or the same **confirmed** phone;
   - **create**: no match; a Supabase user is created with the email/phone marked confirmed, no
     password, `app_metadata.firebase_uid` (server-only, users cannot edit it);
   - **review** (nothing done): unverified email, anonymous, disabled, email and phone matching
     two different Supabase users, or a Supabase user already mapped to someone else.
3. Resolve `review.csv` by hand (insert `matched_by='manual'` rows), then rerun with `--apply`.
   Reruns skip users already in the map. `--apply` also writes `identity_map.csv` for step 5.
4. **First sign-in after the move**:
   - Phone users: "Sign in with phone" sends a Supabase SMS code (needs the Phone provider).
   - Google users: "Continue with Google" lands in the same Supabase user (same verified email).
   - Email/password users: "Forgot password" → Supabase reset email → set a new password
     (`CompletePasswordRecoveryScreen` in the app, `/auth/reset-password` on the web). The app
     should show this once: *"AgriWatch has a new login. Set a new password or sign in with an
     SMS code."*
5. **API data**: run `scripts/migrate_identities.sql` in each API repo against that API's
   Postgres with `identity_map.csv`. It re-keys the user row (no delete) so conversations, farms
   and irrigation logs follow the user.
6. **Supabase data**: run the Phase 2 data-copy SQL (`DATA_MIGRATION.md`); it uses the map.
7. **Cut over**: build the app with `USE_NATIVE_SUPABASE_AUTH=true`; set
   `FIREBASE_AUTH_ENABLED=false` on both APIs once no Firebase-only build is in use.

## 3. RLS policies that rely on the Firebase subject today

From the migration files in `AgriWatch-main/supabase/migrations` (the live database may differ:
check with `supabase/rollout/backend_inventory_read_only.sql` before changing anything).

**A. Use the Firebase `sub` (`auth.jwt() ->> 'sub'` with issuer `securetoken.google.com/agriwatch-pakistan`):**

| Table / function | Policy | File |
| --- | --- | --- |
| `firebase_bridge_test_rows` | bridge test users insert own rows / read own rows | `20261004_firebase_bridge_test.sql` |
| `mobile_firebase_profiles` | read own row / create own row / update own row | `20261004_mobile_firebase_profiles.sql` |
| `access_requests` | mobile firebase access requests insert own / read own; restrictive *select / insert scope* (`firebase_uid = sub`) | `20261004_mobile_firebase_access_requests.sql` |
| `access_requests` | restrictive *update / delete scope* and all rewritten admin policies (`case when is_agriwatch_firebase_request() then false …`) | same file |
| `complaints` | M08 complaint owner or staff read; M08 complaint owner insert (`firebase_uid` branch) | `20261007_m08_shared_complaints.sql` |
| `complaints` | M08 complaint owner admin or assigned PDMA read; M08 drought report owner insert (`firebase_uid` branch) | `20261008_m08_drought_report_review.sql` |
| `farmer_workspaces`, `farm_fields`, `irrigation_routines`, `irrigation_events` | `own_farmer` (owner_uid = sub + `mobile_firebase_profiles.role='farmer'`) | `20261203_farmer_workspace.sql`, `20261204_farmer_workspace_hardening.sql` |
| functions | `save_farmer_workspace`, `read_farmer_workspace`, `require_farmer_workspace_owner` (issuer must be Firebase) | `20261203`, `20261204`, `20261205` |

**B. Use the Supabase uid through an issuer-checking helper instead of `auth.uid()`:**
`agriwatch_complaints_web_uid_v1()` (complaints policies, `agriwatch_complaints_staff_v1`) and
`agriwatch_access_requests_supabase_auth_uid_v1()` (access_requests admin policies). They return
`auth.uid()` for Supabase tokens and NULL for Firebase tokens; once Firebase is off they are
equivalent to `auth.uid()` and can be simplified.

**Web-only SQL** (`AgriWatch_web/supabase/*.sql`) already uses `auth.uid()`.
`firebase_phone_links` (`AGRIWATCH_PHONE_LINKS_ADD_ONLY.sql`) is service-role only.

**Target:** every policy compares a uuid owner column to `auth.uid()`. The Phase 2 migration adds
`auth.uid()` policies on the chosen tables (`DATA_MIGRATION.md`); the Firebase policies above stay
until the cutover, then are removed in a later, separately reviewed migration (not written
tonight: removal is a destructive change).

## 4. Risks

| Risk | Mitigation |
| --- | --- |
| Wrong account linked (same email, different person) | Only verified emails / confirmed phones match; conflicts go to review |
| Users locked out (no password) | OTP, Google and reset-email paths; banner in the app; Supabase Phone provider must be on **before** cutover |
| SMS cost / provider not configured | Phone provider is currently off in Project A; enable with a Pakistani-capable SMS sender |
| Data split during transition (Firebase and Supabase identities both active) | APIs key users by (issuer, subject); the cutover scripts re-key; keep the transition short |
| Revocation: Supabase access tokens are stateless JWTs | 1 h expiry; ban/delete the user in Supabase for immediate effect on Supabase data |
| Live policies differ from migration files | Run the read-only inventory first |
