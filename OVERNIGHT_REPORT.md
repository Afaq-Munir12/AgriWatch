# Overnight report: 17–18 Dec 2026

All four repos: work committed locally on `main`. Nothing pushed, deployed or run against the
live database. No keys in git (diffs scanned). Changes that were already uncommitted before tonight
were left as they were: `AgriWatch-main` (`.vscode/settings.json`, `pubspec.lock`,
`functions/node_modules.zip`) and `irrigation-module` (`irrigation_app/irrigation-config.example.json`).

## Test results (before → after)

| Repo | Check | Before | After |
| --- | --- | --- | --- |
| farmer-advisory-api | pytest | 58 pass | **67 pass** |
| irrigation-module backend | pytest | 37 pass, 1 skip | **46 pass, 1 skip** |
| AgriWatch-main | flutter analyze | 1 warning (old) | 1 warning (same, `firestore_complaint_repository.dart:105`) |
| AgriWatch-main | flutter test | 146 pass | **160 pass** |
| AgriWatch-main | functions `npm test` | 49 pass | **55 pass** |
| AgriWatch-main | SQL migrations (local Docker Postgres, `supabase/tests/local/run.sh`) | none | **pass** (idempotent, RLS isolation) |
| AgriWatch_web | `npm run lint` | 0 errors, 168 warnings | 0 errors, **163 warnings** |
| AgriWatch_web | `npm run build` | ok | ok |
| AgriWatch_web | `node --test test/` | 4 pass | **8 pass** |

No phase had to be reverted.

## Phase 1: one identity (Supabase Auth)

**Done**
- Both APIs accept Supabase access tokens: issuer `<SUPABASE_URL>/auth/v1`, keys from the JWKS
  (ES256/RS256), legacy HS256 secret optional. Anonymous sessions are rejected.
  - Firebase is still accepted while `FIREBASE_AUTH_ENABLED=true` (the default).
  - New tests: valid, expired, wrong signature, wrong issuer, wrong audience, missing subject,
    anonymous, HS256, Firebase switch.
  - Each API also has a one-time `scripts/migrate_identities.sql` that re-keys migrated users.
    It updates rows and deletes nothing.
- App: phone **SMS OTP on Supabase**. Email/password, Google and reset were already there.
  - All three backends get the Supabase token.
  - Everything is behind `USE_NATIVE_SUPABASE_AUTH=true`.
- Web: the advisory chat and the irrigation agent use the Supabase session
  (`src/services/backendAuth.js`). `VITE_ADVISORY_AUTH` and the Firebase personal-account path
  are gone.
- `docs/migration/AUTH_MIGRATION.md` covers:
  - user export/creation;
  - the `auth_identity_map` table;
  - the reset/OTP path;
  - every RLS policy that relies on the Firebase `sub`;
  - risks.
- `functions/scripts/migrate-users-to-supabase.js` is a dry run by default; `--apply` makes
  changes. Its matching rules are tested.

**Commits**
- advisory `3f71d63`
- irrigation `ec3fa8e`
- app: `fbd2215`, `a7bee68`
- web: `e8f2d28`

## Phase 2: one data model

**Done.** Details are in `docs/migration/DATA_MIGRATION.md`.
- Chosen homes for each kind of data:
  - profiles → `website_signup_requests`;
  - fields → `farmer_fields`;
  - irrigation → the Irrigation Agent API;
  - farmer drought reports → `complaints`.
- Migrations:
  - `20261219` is add-only: new columns, a revision table and trigger, `read_/save_my_farm_fields_v1`,
    and an `auth.uid()` read policy on `complaints`.
  - `20261220` is an idempotent data copy through the uid map. It never changes old tables.
- App: `USE_SHARED_DATA=true` saves fields to the shared table.

**Commits**
- app: `37b4a92`, `e9f5106`
- web: `50c47b1`

## Phase 3: ML prediction in the app

**Done.** New `lib/features/predictions/` with four screens:
- drought prediction (with history);
- yield risk (from `yield_forecasts`);
- crop recommendations (same thresholds and wording as the web);
- predictions overview, for admin/officer/authority/NGO roles only.

It uses the same API (`agri-watch-backend`, `DROUGHT_API_URL`) and table as the web. Entry
points are a home card for farmers and citizens, and an app-bar button in the authority
workspace. Urdu and English, with 8 widget tests including RTL.

**Commit:** app `07beb61`

## Phase 4: advisory and irrigation on the web

**Done**
- Advisory chat:
  - every source listed (title · section; linked only when it has a URL);
  - a "Photo check (estimate)" card, never called a diagnosis, with a warning when `note` is set
    or `consistent` is false;
  - 8 crops with Urdu names;
  - fallback URL changed to the `-ashy` production domain;
  - dead `AdvisoryChat.jsx` deleted.
- `src/v3/irrigation-agent/`:
  - farm form, today's decision and 7-day plan (firm/outlook), agent chat with "How the agent
    decided", and "I irrigated today";
  - it is now the sidebar and mobile-tab "Irrigation" entry, and `/farmer/irrigation` and
    `/farmer/water` open it;
  - `/farmer/schedule` is renamed "Seasonal schedule";
  - deleted as unused: `WaterCalculator.jsx` and `useIrrigationForecast.js`.
    `waterCalc.js` stays because the seasonal schedule uses it.
- `.env.example` now lists `VITE_IRRIGATION_API_URL`.

**Commits:** web `7fc56df`, `9e4e0a5`

## Decisions taken without you

1. **App default stays Firebase.** Supabase login is behind `USE_NATIVE_SUPABASE_AUTH` (and
   shared data behind `USE_SHARED_DATA`), so nothing breaks before the migration. Flip both at
   cutover.
2. **Users are matched only on a verified email (or Google) or a confirmed phone.** Everything
   else goes to `review.csv`, so no account is linked by guess.
3. **Migrated farmer and PDMA roles start as `pending`.** Approval is never granted by a
   migration. Admins are not copied; they stay in `admins`.
4. **Old irrigation rows are not copied.** These are `irrigation_routines/events` (app) and
   `irrigation_plans` (web). The agent API needs location, soil and sowing date, which those rows
   lack. In shared mode the app keeps its manual watering routines on the phone, per account.
5. **One UPDATE in the data copy.** `complaints.user_id` is filled only where it is empty; the
   Firebase uid is kept. A new `auth.uid()` read policy keeps those rows visible to their owner.
6. **Firebase policies are not removed.** Removal is destructive, so it is left for a later,
   reviewed migration.
7. **Farm location on the web is the district centre.** It comes from the pipeline's district
   list, as agreed in the irrigation handoff. A map pin can come later.
8. **Migrations live in `AgriWatch-main/supabase/migrations`.** That repo has the existing
   migration history; the docs are in this repo.
9. **Web commits use the `eng-ui` noreply identity, passed per command.** This repo had no git
   identity, and global config was not changed.

## Blocked or not verified

- Supabase **Phone provider is off** in project `gtbfmrefgwodphjurvdq`. Phone OTP shows "SMS
  sign-in is not available yet" until it is enabled.
- Not tried on a real device or browser with a live login:
  - the web irrigation page and chat were checked only by build, lint and unit tests;
  - the app screens only by widget tests.
- SQL was run only against a local Postgres with Supabase stubs. Live table shapes are assumed
  from the repo's SQL; step 1 of `DATA_MIGRATION.md` checks them.
- The advisory API's CORS rejects `https://agri-watch-rho.vercel.app`. The irrigation API already
  allows it. Confirm that this is the web's production domain.

## Morning checklist

1. **Review and push** the commits above, then let Vercel deploy:
   - backends first;
   - web after (the web irrigation page needs the deployed APIs).
2. **Vercel: `farmer-advisory-api` project**
   - set `SUPABASE_URL=https://gtbfmrefgwodphjurvdq.supabase.co`;
   - add the web origin to `CORS_ORIGINS`, e.g. `["https://agri-watch-rho.vercel.app"]`;
   - keep `FIREBASE_AUTH_ENABLED` unset (true).
3. **Vercel: `irrigation-module` project:** set the same `SUPABASE_URL`. `CORS_ORIGINS` already
   allows agri-watch-rho.
4. **Vercel: web project:**
   - `VITE_CHATBOT_API_URL=https://farmer-advisory-api-ashy.vercel.app` (already in local `.env`);
   - `VITE_IRRIGATION_API_URL=https://irrigation-module.vercel.app`;
   - delete `VITE_ADVISORY_AUTH` if it is set.
5. **Test the web** as a farmer:
   - Crop Recommendations → chat: ask a question and check the sources; send a wheat photo and
     check the Photo check card;
   - Irrigation: create a farm (canal + warabandi day), check today and the 7 days, ask "Aaj bijli
     nahi hai", open "How the agent decided", press "I irrigated today";
   - Urdu: everything is right-to-left;
   - Seasonal schedule still opens.
6. **SQL, in this order**, after the read-only inventory
   (`AgriWatch-main/supabase/rollout/backend_inventory_read_only.sql`):
   1. `AgriWatch-main/supabase/migrations/20261218_auth_identity_map.sql`
   2. user migration: dry run → resolve `review.csv` → `--apply` (`AUTH_MIGRATION.md` §2)
   3. `20261219_shared_data_model.sql`
   4. `20261220_shared_data_copy.sql` (check the 3 counts)
   5. each API's `scripts/migrate_identities.sql` with `identity_map.csv`
7. **Supabase dashboard:**
   - enable the Phone provider (SMS sender);
   - add `agriwatch://auth-callback/` to the redirect allowlist.
8. **Test the phone app** with
   `--dart-define-from-file=.local/flutter-defines.json --dart-define=USE_NATIVE_SUPABASE_AUTH=true --dart-define=USE_SHARED_DATA=true`:
   - sign in by email, Google and phone OTP, and reset a password;
   - check the same user ID and fields on the web;
   - submit a drought report and see it on the web;
   - check the advisory chat and Smart irrigation (Supabase token);
   - open AI predictions (drought, yield, crop advice, and overview as an officer), in Urdu and
     English.
9. **Approve migrated farmers** in the admin portal.
10. **Later:** set `FIREBASE_AUTH_ENABLED=false` on both APIs once no Firebase build is in use.
    Then remove the Firebase policies in a separate, reviewed migration.
