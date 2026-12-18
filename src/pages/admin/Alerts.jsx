import { mapLayer, modeledLocations } from "../../v3/api";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useSearchParams,
} from "react-router-dom";

import Topbar from "../../components/Topbar";
import PdmaPageHero from "../../components/PdmaPageHero";

import {
  useLanguage,
} from "../../i18n/LanguageContext";

import Card, {
  SeverityBadge,
} from "../../components/Card";

import { Send } from "lucide-react";

import {
  addRipple,
} from "../../utils/ripple";

import {
  useToast,
} from "../../components/ToastContext";

import {
  getAlerts,
  createAlert,
  withdrawAlert,
  subscribeAlerts,
  NATIONAL,
} from "../../services/alertsService";


// ============================================================
// HELPERS
// ============================================================

function normalizeSeverity(
  level,
  probability = 0
) {
  const value = String(
    level || ""
  ).toLowerCase();

  const p = Number(
    probability || 0
  );

  if (
    value.includes("extreme") ||
    value.includes("critical")
  ) {
    return "Extreme";
  }

  if (
    value.includes("severe") ||
    value.includes("high")
  ) {
    return "Severe";
  }

  if (
    value.includes("moderate") ||
    value.includes("medium")
  ) {
    return "Moderate";
  }

  if (
    value.includes("normal") ||
    value.includes("low") ||
    value.includes("no drought")
  ) {
    return "Normal";
  }

  // Fallback from ML probability
  if (p >= 0.8) return "Extreme";

  if (p >= 0.6) return "Severe";

  if (p >= 0.3) return "Moderate";

  return "Normal";
}


function safeNumber(
  value,
  fallback = 0
) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
}


// ============================================================
// ALERTS PAGE
// ============================================================

export default function Alerts() {

  const { t } = useLanguage();

  const { showToast } = useToast();

  const [searchParams] =
    useSearchParams();


  // ==========================================================
  // STATE
  // ==========================================================

  // Every forecast place: 160 districts, 577 tehsils and 603 towns (settlements).
  const [places, setPlaces] =
    useState([]);

  const districts = useMemo(
    () => places.filter((p) => p.level === "district"),
    [places]
  );

  // district loc_id -> its tehsils, then its towns (each A-Z)
  const placesByDistrict = useMemo(() => {
    const out = new Map();
    for (const p of places) {
      if (p.level === "district" || !p.distId) continue;
      if (!out.has(p.distId)) out.set(p.distId, []);
      out.get(p.distId).push(p);
    }
    for (const list of out.values()) {
      list.sort((a, b) => (a.level === b.level ? a.name.localeCompare(b.name) : a.level === "tehsil" ? -1 : 1));
    }
    return out;
  }, [places]);

  const placeById = useMemo(
    () => new Map(places.map((p) => [p.locId, p])),
    [places]
  );

  const [alerts, setAlerts] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [
    alertsLoading,
    setAlertsLoading,
  ] = useState(true);

  const [
    sending,
    setSending,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  const [
    form,
    setForm,
  ] = useState({

    district: "",

    placeId: "",

    severity: "Moderate",

    message: "",

    audience: "Farmers + Public",

  });


  // ==========================================================
  // LOAD ALL 1,340 FORECAST PLACES (districts, tehsils, towns)
  // ==========================================================

  useEffect(() => {

    let cancelled = false;


    async function loadDistricts() {

      try {

        setLoading(true);

        setError("");


        // Straight from the AgriWatch forecast API (the same two calls the maps use):
        // the full list of 1,340 places, plus this month's V3 forecast for each one.
        // A place without a forecast row is still listed, so no district goes missing.
        const [locs, map] = await Promise.all([
          modeledLocations(),
          mapLayer("rainfall_drought"),
        ]);
        const month = String(map?.month_or_date || "").slice(0, 10);
        const forecastById = new Map((map?.data || []).map((d) => [d.loc_id, d]));
        const RISK = { normal: "Normal", drought: "Moderate", severe: "Severe" };
        const result = {
          districts: (locs || []).map((r) => {
            const f = forecastById.get(r.loc_id);
            const p = Number(f?.p_drought);
            return {
              id: r.loc_id,
              district: r.name,
              province: r.province,
              level: r.level,
              dist_id: r.dist_id,
              parent_district: r.district,
              drought_probability: Number.isFinite(p) ? p : 0,
              drought_probability_percent: Number.isFinite(p) ? p * 100 : 0,
              risk_level: f ? RISK[f.warning_level] || "Normal" : "Normal",
              prediction_status: f ? `V3 research risk warning · ${month.slice(0, 7)}` : "No V3 forecast for this place",
              forecast_month: f ? month : null,
            };
          }),
        };


        console.log(
          "ALERT PAGE REAL MAP DATA:",
          result
        );


        const apiDistricts =
          Array.isArray(result)
            ? result
            : result?.districts || [];


        const cleaned =
          apiDistricts.map(
            (item, index) => {

              const probability =
                safeNumber(
                  item.drought_probability
                );


              const percent =
                safeNumber(
                  item.drought_probability_percent,
                  probability * 100
                );


              return {

                id:
                  item.id ??
                  `${item.district}-${index}`,

                name:
                  item.district ||
                  item.name ||
                  "Unknown District",

                province:
                  item.province ||
                  "Unknown",

                droughtProbability:
                  probability,

                droughtPercent:
                  percent,

                severity:
                  normalizeSeverity(
                    item.risk_level,
                    probability
                  ),

                predictionStatus:
                  item.prediction_status ||
                  "Unknown",
                locId: item.id,
                forecastMonth: item.forecast_month,
                level: item.level || "district",
                distId: item.dist_id || (item.level === "district" ? item.id : ""),
                parentDistrict: item.parent_district || "",

              };

            }
          );


        // Parent district name = the district row's own name, so alerts for a tehsil or
        // town reach everyone whose saved district is that district.
        const districtName = new Map(
          cleaned.filter((p) => p.level === "district").map((p) => [p.locId, p.name])
        );
        for (const p of cleaned) {
          p.districtName = p.level === "district" ? p.name : districtName.get(p.distId) || p.parentDistrict || p.name;
        }

        // Alphabetical dropdown
        cleaned.sort(
          (a, b) =>
            a.name.localeCompare(
              b.name
            )
        );


        if (cancelled) {
          return;
        }


        setPlaces(cleaned);


        console.log(
          "ALERT PLACES:",
          cleaned.length
        );


        // --------------------------------------------
        // CHECK QUERY PARAMETER
        // --------------------------------------------

        const norm = (v) => String(v || "").toLowerCase().replace(/\s+district$/, "").replace(/[^a-z]/g, "");
        const prefillLoc = searchParams.get("loc");
        const prefillDistrict = searchParams.get("district");
        const districtRows = cleaned.filter((p) => p.level === "district");

        let target =
          (prefillLoc && cleaned.find((p) => p.locId === prefillLoc)) ||
          (prefillDistrict && districtRows.find((p) => norm(p.name) === norm(prefillDistrict))) ||
          districtRows[0] ||
          null;

        if (target) {
          setForm((current) => ({
            ...current,
            district: target.distId || target.locId,
            placeId: target.level === "district" ? "" : target.locId,
            severity: target.severity,
          }));
        }


      } catch (err) {

        console.error(
          "Alert district loading error:",
          err
        );


        if (!cancelled) {

          setError(
            err?.message ||
            "Failed to load districts."
          );

        }


      } finally {

        if (!cancelled) {

          setLoading(false);

        }

      }

    }


    loadDistricts();


    return () => {

      cancelled = true;

    };

  }, [searchParams]);


  // ==========================================================
  // LOAD REAL ALERT HISTORY
  // ==========================================================

  useEffect(() => {

    let cancelled = false;


    async function loadAlertHistory() {

      try {

        setAlertsLoading(true);


        const result =
          await getAlerts({ includeWithdrawn: true });


        console.log(
          "REAL AGRIWATCH ALERTS:",
          result
        );


        const history =
          Array.isArray(result)
            ? result
            : result?.alerts || [];


        if (!cancelled) {

          setAlerts(history);

        }


      } catch (err) {

        console.error(
          "Alert history loading error:",
          err
        );


        if (!cancelled) {

          showToast(
            "Could not load alert history",
            "error"
          );

        }


      } finally {

        if (!cancelled) {

          setAlertsLoading(false);

        }

      }

    }


    loadAlertHistory();
    // live: another officer's alert (or a withdrawal) shows up without a refresh
    const unsubscribe = subscribeAlerts(() => {
      getAlerts({ includeWithdrawn: true }).then((rows) => { if (!cancelled) setAlerts(rows); }).catch(() => {});
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };

  }, []);


  // ==========================================================
  // CURRENT SELECTED DISTRICT
  // ==========================================================

  // The place the alert is for: the chosen tehsil/town, else the whole district
  const selectedDistrict =
    useMemo(() => {
      if (form.district === NATIONAL) return undefined;
      return placeById.get(form.placeId || form.district);
    }, [placeById, form.district, form.placeId]);

  const placeLabel = (p) =>
    !p
      ? NATIONAL
      : p.level === "district"
      ? `${p.name} district`
      : `${p.name} ${p.level === "tehsil" ? "tehsil" : "town"} (${p.districtName} district)`;


  // ==========================================================
  // DISTRICT CHANGE
  // ==========================================================

  function handleDistrictChange(e) {
    const id = e.target.value;
    const district = placeById.get(id);
    setForm((current) => ({
      ...current,
      district: id,
      placeId: "",
      // the real V3 forecast severity of the chosen place
      severity: district?.severity || current.severity,
    }));
  }

  function handlePlaceChange(e) {
    const id = e.target.value;
    const place = placeById.get(id || form.district);
    setForm((current) => ({
      ...current,
      placeId: id,
      severity: place?.severity || current.severity,
    }));
  }


  // ==========================================================
  // GENERATE SUGGESTED MESSAGE
  // ==========================================================

  function generateSuggestedMessage() {

    if (!selectedDistrict) {
      return;
    }


    const district =
      placeLabel(selectedDistrict);


    const probability =
      selectedDistrict
        .droughtPercent
        .toFixed(1);


    let message = "";


    switch (
      selectedDistrict.severity
    ) {

      case "Extreme":

        message =
          `Extreme drought risk detected in ${district}. ` +
          `V3 monthly forecast drought probability is ${probability}%. ` +
          `Immediate water conservation and drought response measures are advised.`;

        break;


      case "Severe":

        message =
          `Severe drought conditions are predicted in ${district}. ` +
          `V3 monthly forecast drought probability is ${probability}%. ` +
          `Farmers are advised to conserve water and monitor crop stress closely.`;

        break;


      case "Moderate":

        message =
          `Moderate drought risk has been detected in ${district}. ` +
          `V3 monthly forecast drought probability is ${probability}%. ` +
          `Please monitor water availability and crop conditions.`;

        break;


      default:

        message =
          `Current drought monitoring for ${district} shows low drought risk. ` +
          `V3 monthly forecast drought probability is ${probability}%. ` +
          `Continue monitoring local environmental conditions.`;

        break;

    }


    setForm(
      (current) => ({

        ...current,

        message,

      })
    );

  }


  // ==========================================================
  // DISPATCH ALERT
  // ==========================================================

  async function handleWithdraw(alert) {
    if (!window.confirm(`Withdraw alert ${alert.ref || ""} for ${alert.district}? Farmers and the public will stop seeing it.`)) return;
    try {
      const updated = await withdrawAlert(alert.id);
      setAlerts((current) => current.map((a) => (a.id === updated.id ? updated : a)));
      showToast("Alert withdrawn", "success");
    } catch (err) {
      showToast(err?.message || "Could not withdraw the alert", "error");
    }
  }

  async function handleSend(e) {

    e.preventDefault();


    if (!form.district) {

      showToast(
        "Please select a district or place",
        "error"
      );

      return;

    }


    if (!form.message.trim()) {

      showToast(
        "Please enter an alert message",
        "error"
      );

      return;

    }


    try {

      setSending(true);


      const payload = {
        province: selectedDistrict?.province,
        locId: selectedDistrict?.locId,
        probability: selectedDistrict?.droughtProbability,
        forecastMonth: selectedDistrict?.forecastMonth,
        // Recipients are matched by district name, so a tehsil/town alert
        // reaches everyone in its district; loc_id records the exact place.
        district:
          form.district === NATIONAL
            ? NATIONAL
            : selectedDistrict?.districtName || selectedDistrict?.name || "",

        severity:
          form.severity,

        message:
          form.message.trim(),

        audience:
          form.audience,

      };


      console.log(
        "DISPATCHING ALERT:",
        payload
      );


      const result =
        await createAlert(
          payload
        );


      const newAlert =
        result?.alert;


      if (newAlert) {
        setAlerts((current) => [newAlert, ...current.filter((a) => a.id !== newAlert.id)]);
      }


      setForm(
        (current) => ({

          ...current,

          message: "",

        })
      );


      showToast(
        `Alert sent to ${placeLabel(selectedDistrict)}. Farmers and the public there see it now.`,
        "success"
      );


    } catch (err) {

      console.error(
        "Dispatch error:",
        err
      );


      showToast(
        err?.message ||
        "Failed to dispatch alert",
        "error"
      );


    } finally {

      setSending(false);

    }

  }


  // ==========================================================
  // UI
  // ==========================================================

  return (
    <>

      <Topbar
        title={t(
          "ptAdminAlertsTitle"
        )}
        subtitle={t(
          "ptAdminAlertsSub"
        )}
      />


      <main
        className="p-4 sm:p-8 space-y-6 pdma-page"
        dir="ltr"
      >
        <PdmaPageHero
          title="Alert command center"
          copy="Review V3 monthly research risk warnings before manually creating an alert. Independent confirmation is required; a model warning is not an official alert."
          stats={[
            { label: "Places available", value: places.length },
            { label: "Alerts recorded", value: alerts.length },
            { label: "Selected severity", value: form.severity },
          ]}
        />

        {/* ==================================================
            ERROR
        ================================================== */}

        {error && (

          <Card>

            <p className="text-sm font-semibold text-red-600">
              Could not load the forecast places.
            </p>

            <p className="text-xs text-ink/50 mt-1">
              {error}
            </p>

          </Card>

        )}


        {/* ==================================================
            CREATE ALERT
        ================================================== */}

        <Card className="pdma-form-card pdma-data-card">

          <div className="flex items-center justify-between mb-4">

            <div>

              <p className="font-display font-semibold">
                Create Alert
              </p>

              <p className="text-xs text-ink/40 mt-1">
                Pick a district, then optionally one of its tehsils or towns. Severity is pre-filled from that place's V3 forecast.
              </p>

            </div>

          </div>


          <form
            onSubmit={handleSend}
            className="grid grid-cols-1 md:grid-cols-5 gap-3"
          >


            {/* DISTRICT */}

            <select
              aria-label="District"
              value={form.district}
              onChange={handleDistrictChange}
              disabled={loading}
              className="border border-line rounded-lg px-3 py-2 text-sm bg-surface disabled:opacity-50"
            >
              {loading && <option>Loading places...</option>}
              {!loading && (
                <option value={NATIONAL}>
                  All Pakistan (national alert)
                </option>
              )}
              {!loading &&
                districts.map((district) => (
                  <option key={district.locId} value={district.locId}>
                    {district.name} — {district.province}
                  </option>
                ))}
            </select>


            {/* TEHSIL / TOWN inside the district */}

            <select
              aria-label="Tehsil or town"
              value={form.placeId}
              onChange={handlePlaceChange}
              disabled={loading || form.district === NATIONAL || !(placesByDistrict.get(form.district) || []).length}
              className="border border-line rounded-lg px-3 py-2 text-sm bg-surface disabled:opacity-50"
            >
              <option value="">
                {form.district === NATIONAL ? "Whole country" : "Whole district"}
              </option>
              {(() => {
                const list = placesByDistrict.get(form.district) || [];
                const tehsils = list.filter((p) => p.level === "tehsil");
                const towns = list.filter((p) => p.level !== "tehsil");
                return (
                  <>
                    {tehsils.length > 0 && (
                      <optgroup label={`Tehsils (${tehsils.length})`}>
                        {tehsils.map((p) => (
                          <option key={p.locId} value={p.locId}>{p.name}</option>
                        ))}
                      </optgroup>
                    )}
                    {towns.length > 0 && (
                      <optgroup label={`Towns (${towns.length})`}>
                        {towns.map((p) => (
                          <option key={p.locId} value={p.locId}>{p.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </>
                );
              })()}
            </select>


            {/* SEVERITY */}

            <select
              aria-label="Severity"
              value={
                form.severity
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  severity:
                    e.target.value,
                })
              }
              className="border border-line rounded-lg px-3 py-2 text-sm bg-surface"
            >

              {[
                "Normal",
                "Moderate",
                "Severe",
                "Extreme",
              ].map(
                (severity) => (

                  <option
                    key={
                      severity
                    }
                  >
                    {severity}
                  </option>

                )
              )}

            </select>


            {/* AUDIENCE */}

            <select
              aria-label="Audience"
              value={
                form.audience
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  audience:
                    e.target.value,
                })
              }
              className="border border-line rounded-lg px-3 py-2 text-sm bg-surface"
            >

              <option>
                Farmers + Public
              </option>

              <option>
                Farmers
              </option>

              <option value="Public">
                General Public
              </option>

            </select>


            {/* DISPATCH */}

            <button
              type="submit"
              onMouseDown={
                addRipple
              }
              disabled={
                sending ||
                loading
              }
              className="btn-animated flex items-center justify-center gap-2 bg-primary text-white rounded-lg px-3 py-2 text-sm font-medium hover:bg-primary-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >

              <Send size={15} />

              {sending
                ? "Dispatching..."
                : "Dispatch"}

            </button>


            {/* CURRENT ML INFO */}

            {selectedDistrict && (

              <div className="md:col-span-5 flex flex-wrap items-center gap-3 text-xs">

                <span className="text-ink/50">
                  V3 research risk warning:
                </span>

                <SeverityBadge
                  level={
                    selectedDistrict.severity
                  }
                />

                <span className="font-mono text-ink/60">
                  Risk{" "}
                  {selectedDistrict
                    .droughtPercent
                    .toFixed(2)}
                  %
                </span>


                <button
                  type="button"
                  onClick={
                    generateSuggestedMessage
                  }
                  className="text-primary font-medium hover:underline"
                >
                  Generate alert message
                </button>

              </div>

            )}


            {/* MESSAGE */}

            <textarea
              value={
                form.message
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  message:
                    e.target.value,
                })
              }
              placeholder="Alert message (will be sent in the recipient's chosen language — English or Urdu)"
              className="border border-line rounded-lg px-3 py-2 text-sm bg-surface md:col-span-5"
              rows={3}
            />

          </form>

        </Card>


        {/* ==================================================
            ALERT HISTORY
        ================================================== */}

        <Card>

          <div className="flex items-center justify-between mb-4">

            <div>

              <p className="font-display font-semibold">
                Alert History
              </p>

              <p className="text-xs text-ink/40 mt-1">
                Previously dispatched drought alerts
              </p>

            </div>


            {!alertsLoading && (

              <span className="text-xs text-ink/40">
                {alerts.length} alerts
              </span>

            )}

          </div>


          <div className="overflow-x-auto">

            <table className="w-full text-sm">

              <thead>

                <tr className="text-left text-xs uppercase text-ink/40 border-b border-line">

                  <th className="pb-2 font-medium">
                    ID
                  </th>

                  <th className="pb-2 font-medium">
                    Place
                  </th>

                  <th className="pb-2 font-medium">
                    Severity
                  </th>

                  <th className="pb-2 font-medium">
                    Message
                  </th>

                  <th className="pb-2 font-medium">
                    Audience
                  </th>

                  <th className="pb-2 font-medium">
                    Status
                  </th>

                  <th className="pb-2 font-medium">
                    Date
                  </th>

                </tr>

              </thead>


              <tbody>

                {alertsLoading ? (

                  <tr>

                    <td
                      colSpan={7}
                      className="py-10 text-center text-sm text-ink/40"
                    >
                      Loading alert history...
                    </td>

                  </tr>

                ) : alerts.length === 0 ? (

                  <tr>

                    <td
                      colSpan={7}
                      className="py-10 text-center"
                    >

                      <p className="text-sm font-medium">
                        No alerts dispatched yet
                      </p>

                      <p className="text-xs text-ink/40 mt-1">
                        New alerts will appear here after dispatch.
                      </p>

                    </td>

                  </tr>

                ) : (

                  alerts.map(
                    (alert) => (

                      <tr
                        key={
                          alert.id
                        }
                        className="border-b border-line last:border-0 hover:bg-paper-dim/60"
                      >

                        <td className="py-2.5 font-mono text-xs text-ink/50">
                          {alert.ref || alert.id}
                        </td>


                        <td className="py-2.5 font-medium">
                          {(() => {
                            const p = alert.locId && placeById.get(alert.locId);
                            return p && p.level !== "district" ? placeLabel(p) : alert.district;
                          })()}
                        </td>


                        <td className="py-2.5">

                          <SeverityBadge
                            level={
                              alert.severity
                            }
                          />

                        </td>


                        <td
                          className="py-2.5 text-ink/60 max-w-xs truncate"
                          title={
                            alert.message
                          }
                        >
                          {alert.message}
                        </td>


                        <td className="py-2.5 text-ink/60">
                          {alert.sentTo ||
                            alert.audience}
                        </td>


                        <td className="py-2.5">

                          <span
                            className={
                              alert.status === "Active"
                                ? "text-green-700 text-xs font-medium"
                                : "text-ink/50 text-xs line-through"
                            }
                          >
                            {alert.status}
                          </span>
                          {alert.status === "Active" && (
                            <button
                              type="button"
                              className="ms-2 text-xs font-medium text-danger hover:underline"
                              onClick={() => handleWithdraw(alert)}
                            >
                              Withdraw
                            </button>
                          )}

                        </td>


                        <td className="py-2.5 font-mono text-xs text-ink/50">
                          {alert.date}
                        </td>

                      </tr>

                    )
                  )

                )}

              </tbody>

            </table>

          </div>

        </Card>

      </main>

    </>
  );
}