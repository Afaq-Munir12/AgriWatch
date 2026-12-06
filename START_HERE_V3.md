AGRIWATCH V3 — ORIGINAL WEBSITE / SUPABASE PORTAL EDITION
Use this version instead of the standalone research login and prior integration previews.

BACKEND:
1. Stop both servers. Back up your project. Extract the backend ZIP into the directory containing your existing backend folder (replace code files only). Keep .venv, historical_data and forecast_database_target.json.
2. In backend PowerShell:
   .venv\Scripts\python.exe -m pip install -r requirements-local.txt
   .venv\Scripts\python.exe -m pip check
   .venv\Scripts\python.exe -m unittest test_portal_api
   .venv\Scripts\python.exe verify_installed_history.py
   .venv\Scripts\python.exe start_local.py
   The previous FastAPI telemetry issue is avoided by pinning FastAPI 0.128.2, tested locally.
3. Startup asks for the FORECAST database CA path and restricted reader password. The forecast target remains staging unless the prior authorized migration created forecast_database_target.json. If the original database migration was already verified, use its reader password and CA instead. Never use administrator credentials for reading.
4. Startup also asks for ORIGINAL application Supabase URL and public anon/publishable key from the original frontend .env. This is where the existing accounts and website_signup_requests approval records are verified. No Firebase admin JSON or tester UID is needed. No migration is executed by startup.
5. Health: http://127.0.0.1:8000/health should show auth=supabase. The verified batch is read once from the configured database during startup, then served from the verified session snapshot. Restart to reverify.

FRONTEND:
1. Extract the website ZIP into a new directory. Copy your ORIGINAL application's .env into frontend. Do not overwrite original Supabase credentials with staging credentials; keep existing Firebase OTP configuration. Never put a database reader password or service key in frontend.
2. cd frontend; npm ci; npm run dev
3. Open http://127.0.0.1:5173/ (the original homepage). Use your existing Google/Supabase sign-in and approved portal role. No separate V3 login.
4. Farmer/Public: district and its modeled subareas only. Tehsil/city selection and optional village name are local preferences per signed-in user on this device; no profile migration was made. A custom village inherits the selected modeled area explicitly.
5. NDMA: /pdma, /pdma/map, /pdma/predictions, /pdma/compare. Full national map with province/level filters and paginated searchable table. Risk warnings and SPI conditions distinct. National route denied to farmer/public at API level. Existing external legacy service access controls are outside this package.
6. Original landing page, main route tree, authentication/approval, OTP, sidebar/layouts, existing unrelated functionality retained. Forecast screen sections use original styling components, not exact pixel-for-pixel reconstruction. Guest forecast preview requires existing login. No public alert is sent by the V3 API. Existing manual alert workflow is separate.
7. Legacy advisory/crop/irrigation/awareness services remain connected as before and are identified as legacy. They are not newly validated V3 predictions. The old backend may still be required for existing alerts, advice, etc.

TESTING: 41 local API tests passed (15 new role-scoping/auth contract tests, 26 previous tests); all 133 JS/JSX files parse; 10 model bundle artifact checksums verified. Used actual exported December rows with simulated Supabase identity/reader and mocked historical parquet reads. Real Supabase login, live role queries, actual history HTTP reads, React build/browser and Windows inference not verified in this environment. No remote mutation performed. No rolling daily forecast or future batch publication implemented.
