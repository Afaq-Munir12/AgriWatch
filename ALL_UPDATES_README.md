# AgriWatch: all updates from 15 December (one zip)

Copy every file into your project (same paths), test locally, then push.
This one zip contains everything from today, so you can skip the earlier zips
(AgriWatch_urdu_voice.zip, AgriWatch_official_boundaries.zip, AgriWatch_map_fix.zip).

1. Urdu voice for every place (Listen button)
   src/v3/plain/urduNames.js (new), src/v3/plain/speech.js (new), src/v3/plain/plainForecast.js,
   src/v3/plain/SimpleForecast.jsx, src/v3/PortalForecast.jsx, src/styles/simple-forecast.css
   Needs the API's /speak (already merged and deployed: PR #9).

2. Official district and tehsil boundaries (160 districts, 577 tehsils; OCHA/HDX COD-AB 2022)
   src/assets/pakistan-districts.geo.json, src/assets/pakistan-tehsils.geo.json,
   src/assets/pakistan-districts-lite.geo.json (new), src/v3/DroughtChoropleth.jsx, src/v3/placeOutlines.js,
   src/pages/GuestDashboard.jsx, src/components/AuthMapArt.jsx, src/components/home3d/Home3D.jsx, src/config/mapTiles.js

3. Accurate month wording: the forecast for December is issued at the start of December,
   so pages now say "No drought expected in December" instead of "next month"
   src/v3/IrrigationPlanView.jsx, src/pages/public/Awareness.jsx, src/pages/CropCalendar.jsx,
   src/pages/ForecastAccuracy.jsx, src/pages/Home.jsx (one sentence only), src/services/reportsService.js,
   src/pages/admin/Reports.jsx, src/v3/ForecastExtras.jsx

4. Urdu place names in the "Choose your exact area" box: src/v3/AreaSetup.jsx

Checked on a clean copy of your latest push (817ded2): builds, no new lint errors,
every page tested with the live database's data: no page errors, no failed API calls.
