# AgriWatch: Urdu voice for every place

Copy these files into your project. The paths are the same as in the zip.

| File | What changed |
|---|---|
| src/v3/plain/urduNames.js (new) | Urdu spellings of all 982 place names (districts, tehsils, towns), plus "Chak 112/9-L"-style names |
| src/v3/plain/speech.js (new) | The Listen voice: API Urdu voice first, then the phone's own Urdu voice; a clear note if neither works |
| src/v3/plain/plainForecast.js | spokenText(): the report read aloud (place, status, 4 readings, what to do) |
| src/v3/plain/SimpleForecast.jsx | Listen button uses the new voice; Loading / Stop states |
| src/v3/PortalForecast.jsx | Place names and the area picker shown in Urdu when Urdu is on |
| src/styles/simple-forecast.css | Spinner and note styles |

The voice itself comes from the API: merge PR #9 in agriwatch-pipeline (adds `/speak`).
Until then, Urdu works only on devices that have an Urdu voice (Edge, many Android phones).
