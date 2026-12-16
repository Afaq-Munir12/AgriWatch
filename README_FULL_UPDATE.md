# AgriWatch: full update (15 Dec) + home page from GitHub

Unzip into your project folder (same paths, replace files), then run `npm run dev`.
This zip replaces all earlier zips.

## Home page: exactly as your latest GitHub push (817ded2)
src/pages/Home.jsx, src/pages/home.css, src/pages/home3d.css, src/index.css,
src/components/home3d/* (Home3D, journeyScene, spaceWorld, groundWorld, earthTextures, ...),
src/components/LanguageToggle.jsx, src/components/PortalMotion.jsx,
src/utils/ripple.js, src/utils/authAccess.js, public/earth/*.webp
Animations, English and Urdu (Earth on the right in English, mirrored for Urdu) are unchanged.

Only one fix: the live line counted districts with a drought chance of 35% or more
("1 district with a drought warning") instead of the districts the model actually warns for.
It now shows the real count (12 today), the same as the NDMA map.
Changed lines: Home.jsx line 207 and Home3D.jsx lines 28-30. Nothing else differs from GitHub.

## 15 December updates (same as AgriWatch_all_updates_15Dec.zip)
1. Urdu voice for every place: src/v3/plain/urduNames.js, speech.js, plainForecast.js, SimpleForecast.jsx,
   src/v3/PortalForecast.jsx, src/styles/simple-forecast.css
2. Official boundaries, 160 districts and 577 tehsils (OCHA/HDX COD-AB 2022): src/assets/pakistan-districts.geo.json,
   pakistan-tehsils.geo.json, pakistan-districts-lite.geo.json, src/v3/DroughtChoropleth.jsx, src/v3/placeOutlines.js,
   src/pages/GuestDashboard.jsx, src/components/AuthMapArt.jsx, src/config/mapTiles.js
3. Month wording ("No drought expected in December"): IrrigationPlanView, Awareness, CropCalendar,
   ForecastAccuracy, reportsService, admin/Reports, ForecastExtras
4. Urdu place names in "Choose your exact area": src/v3/AreaSetup.jsx

Tested on a clean copy of your latest push: builds; home page in English and Urdu (desktop and phone)
and all portals run with no page errors and no failed API calls.
