# Data migration: one data model (web + app)

Web and app keep different UIs but read and write the same rows, owned by the Supabase uid
(`auth.uid()`). Read `AUTH_MIGRATION.md` first: the data copy needs the uid map.

## Chosen tables

| Kind of data | One home | Old duplicates (kept, untouched) | Why |
| --- | --- | --- | --- |
| Profile + roles | `website_signup_requests` (PK `user_id, role`), `admins` allowlist | `mobile_firebase_profiles`; app `access_requests` rows with `firebase_uid` | Web and the app's Supabase mode already use it; it carries the approval status |
| Fields | `farmer_fields` (+ `client_id`, `legacy_owner_uid`, `farmer_field_revisions`) | `farm_fields`, `farmer_workspaces` | Already `auth.uid()`-owned; the app keeps its atomic "save my list" through `save_my_farm_fields_v1` |
| Irrigation (farm profile, plan, "I irrigated" log) | **Irrigation Agent API** (its own Postgres) | `irrigation_plans` (web seasonal schedule), `irrigation_routines`, `irrigation_events` | One irrigation engine. The API needs location, soil and sowing date, which old rows lack, so they are not copied |
| Drought reports from farmers | `complaints` (already shared) | none | `agriwatch_report_access_v1()` is the reviewers' permission function, not a second table |
| Officer alerts / NDMA summaries / site issues | `drought_alerts`, `ndma_reports`, `issue_reports` | none | No app duplicate exists; the app can read `drought_alerts` later |

## Files (in `AgriWatch-main/supabase/migrations`)

| File | Kind | What it does |
| --- | --- | --- |
| `20261218_auth_identity_map.sql` | add-only | `auth_identity_map` + helper functions (Phase 1) |
| `20261219_shared_data_model.sql` | add-only | `farmer_fields.client_id/legacy_owner_uid`, `farmer_field_revisions` + trigger, `read_my_farm_fields_v1()`, `save_my_farm_fields_v1()`, complaints policy *Shared owner reads own reports* (`user_id = auth.uid()`) |
| `20261220_shared_data_copy.sql` | data copy, idempotent | profiles → `website_signup_requests`; `farm_fields` → `farmer_fields`; fills `complaints.user_id` where empty |

Checked locally (not on the live database) with `bash supabase/tests/local/run.sh`: a throwaway
Postgres with Supabase auth stubs runs every file twice, then tests the RPCs (owner isolation,
stale-revision and bad-input rejection, anonymous rejection, hidden map table).

## Exact order

1. **Read-only inventory** of the live project: `supabase/rollout/backend_inventory_read_only.sql`.
   Confirm `farmer_fields`, `website_signup_requests` (PK or unique `user_id, role`; columns
   `email, full_name, district, phone, documents, submitted_at`) and `complaints.firebase_uid`
   exist as the files assume. Stop if not.
2. Run `20261218_auth_identity_map.sql`.
3. Run the user migration (dry run, review, `--apply`), see `AUTH_MIGRATION.md` §2.
4. Run `20261219_shared_data_model.sql`. Safe for the live web: it only adds; `farmer_fields`
   gains two nullable columns and a revision trigger.
5. Run `20261220_shared_data_copy.sql`. Check the three counts it prints. Rerunning is safe.
6. Run each API's `scripts/migrate_identities.sql` with the `identity_map.csv` from step 3.
7. Build the app with `USE_NATIVE_SUPABASE_AUTH=true USE_SHARED_DATA=true`, test (checklist in
   `OVERNIGHT_REPORT.md`), then release.
8. Approve migrated farmers in the admin portal: the copy marks farmer and PDMA roles `pending` on
   purpose (approval is never granted by a migration).
9. Later, in a separate reviewed change: remove the Firebase policies listed in
   `AUTH_MIGRATION.md` §3 and archive the old tables. Not written tonight (destructive).

## Client switches

| Client | Switch | Effect |
| --- | --- | --- |
| App | `USE_SHARED_DATA=true` (needs `USE_NATIVE_SUPABASE_AUTH=true`) | Fields via `read_/save_my_farm_fields_v1` (`SharedFarmWorkspaceRepository`); manual watering routines/events stay on the phone per account; profiles via `website_signup_requests`; reports via `complaints.user_id` |
| App | default build | unchanged (Firebase-owned workspace when `ENABLE_FARM_PERSISTENCE` is set) |
| Web | none needed | Already on the chosen tables; irrigation uses the agent API (`/farmer/irrigation`) |

## Not copied, on purpose

- `irrigation_routines`, `irrigation_events`, `irrigation_plans`: see the table above.
- Firebase `access_requests` (NGO/officer): re-submitted and decided through the web queue.
- `mobile_firebase_profiles` rows with role `admin`: admins are managed in `admins` only.
- Rows of Firebase users that are not in `auth_identity_map` (review list): copied on a rerun
  once they are mapped.
