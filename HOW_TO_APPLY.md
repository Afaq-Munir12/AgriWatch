# AgriWatch QA fixes (17 Dec 2026)

Built on your latest push (commit 92dc5e3). Copy everything in this folder over your project
folder (same paths), keeping the folder structure. Nothing is deleted except the extra files
listed in CLEANUP_LIST.txt.

## Test locally first
    npm install
    npm test          # 30 unit tests, should all pass
    npm run dev       # check the farmer portal, public complaint, PDMA map, login

## Then push
    git rm --pathspec-from-file=CLEANUP_LIST.txt   # removes the 49 extra files + the water calculator page
    git add -A
    git commit -m "QA fixes: complaints on sign-in, phone validation, accessibility, caching and security headers, tests"
    git push

## What changed
- Farmer portal: Water calculator and Forecast accuracy removed (sidebar, phone menu, search menu,
  home quick action). Old links /farmer/irrigation and /farmer/water open the irrigation schedule;
  /farmer/accuracy opens the farmer home. App.jsx, FarmerLayout.jsx, FarmerHome.jsx, CommandPalette.jsx,
  translations.js; src/v3/WaterCalculator.jsx is deleted (listed in CLEANUP_LIST.txt).
  PDMA and public portals still have Forecast accuracy.
- src/store/ComplaintsContext.jsx: complaints load only when signed in, and reload on sign-in/out
  (before: a 401 switched the app to offline mode, so a complaint could stay only on the device)
- src/pages/public/PublicComplaint.jsx + translations.js: Pakistani mobile number check (saved as +92...)
- src/pages/shared/ReportIssue.jsx: message when the form is empty
- Alerts.jsx, AdminPortalUsers.jsx, PortalForecast.jsx, NdmaOverview.jsx, DroughtChoropleth.jsx:
  screen-reader names for drop-downs, map pins and scrolling tables
- index.css, crop-calendar.css, simple-forecast.css, verification.css: readable text contrast
  (deeper green / grey for small text in the farmer portal and login; brand colour unchanged; home untouched)
- vercel.json: JS/CSS cached for a year; 5 security headers (nosniff, referrer, permissions, no framing)
- index.html + public/robots.txt: page title, search description, robots file
- package.json: "npm test"; tests/: the 30 unit tests
- supabase/AGRIWATCH_SECURITY_FIX_2026_12.sql: the admin security fix you already ran (kept for the record)
- supabase/AGRIWATCH_FARMER_VERIFICATION.sql: restored (it was emptied to ";" in your last push)

Also merge pipeline PR #10 (CORS fix for cached API answers + 53 automated tests).
No .env and no node_modules are included.
