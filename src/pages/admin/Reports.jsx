import { useEffect, useState } from "react";
import Topbar from "../../components/Topbar";
import PdmaPageHero from "../../components/PdmaPageHero";
import { useLanguage } from "../../i18n/LanguageContext";
import Card from "../../components/Card";
import { useToast } from "../../components/ToastContext";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import {
  ALL, PERIODS, buildReport, downloadCsv, listReports, openReportWindow, periodDates, printReport, reportDistricts, saveReport,
} from "../../services/reportsService";

// NDMA drought situation reports from real data: forecasts, observed drought, crop stress,
// alerts sent and complaints filed. Each report is saved, so it downloads the same later.
export default function Reports() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [districts, setDistricts] = useState([]);
  const [district, setDistrict] = useState(ALL);
  const [periodKey, setPeriodKey] = useState("30");
  const [saved, setSaved] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    reportDistricts(ac.signal).then(setDistricts).catch(() => setDistricts([]));
    listReports().then(setSaved).catch((e) => setListError(e.message)).finally(() => setLoadingList(false));
    return () => ac.abort();
  }, []);

  const period = PERIODS.find((p) => p.key === periodKey) || PERIODS[1];

  async function handleGenerate() {
    setBusy(true);
    const win = openReportWindow(); // opened on the click, so pop-up blockers allow it
    try {
      const { from, to } = periodDates(period.days);
      const summary = await buildReport({ district, from, to });
      let row;
      try {
        row = await saveReport(summary);
        setSaved((cur) => [row, ...cur]);
        showToast(`Report ${row.ref} saved`, "success");
      } catch (e) {
        // still give the officer the report, just not saved in the history
        row = { ref: `RPT-${to.replaceAll("-", "")}`, summary };
        showToast(`${e.message} The report opens anyway.`, "error");
      }
      printReport(row.ref, row.summary, win);
    } catch (e) {
      win?.close();
      showToast(e?.message || "Report could not be generated", "error");
    } finally {
      setBusy(false);
    }
  }

  function open(row, kind) {
    try {
      if (kind === "csv") downloadCsv(row.ref, row.summary);
      else printReport(row.ref, row.summary);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <Topbar title={t("ptAdminReportsTitle")} subtitle={t("ptAdminReportsSub")} />
      <main className="p-4 sm:p-8 space-y-6 pdma-page" dir="ltr">
        <PdmaPageHero
          title="Drought situation reports"
          copy="Built from AgriWatch's live data: next month's forecast, drought observed now, crop stress, the alerts NDMA sent and the complaints filed in the period. Download as PDF or CSV."
          stats={[
            { label: "Saved reports", value: loadingList ? "…" : saved.length },
            { label: "Scope", value: district },
            { label: "Period", value: period.en },
          ]}
        />
        <Card className="pdma-form-card pdma-data-card">
          <p className="font-display font-semibold mb-4">New report</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select value={district} onChange={(e) => setDistrict(e.target.value)} className="border border-line rounded-lg px-3 py-2 text-sm bg-surface" aria-label="District">
              <option value={ALL}>{ALL}</option>
              {districts.map((d) => <option key={d.id} value={d.name}>{d.name} · {d.province}</option>)}
            </select>
            <select value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="border border-line rounded-lg px-3 py-2 text-sm bg-surface" aria-label="Period">
              {PERIODS.map((p) => <option key={p.key} value={p.key}>{p.en}</option>)}
            </select>
            <button onClick={handleGenerate} disabled={busy} className="flex items-center justify-center gap-2 bg-primary text-white rounded-lg px-3 py-2 text-sm font-medium hover:bg-primary-light transition-colors disabled:opacity-60">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} {busy ? "Building report…" : "Generate report"}
            </button>
          </div>
          <p className="text-xs text-ink/50 mt-3">
            The period applies to alerts and complaints. Forecast, drought-now and crop-stress figures are the latest available month.
            The report opens in a new tab: use <b>Save as PDF</b> there.
          </p>
        </Card>

        <Card>
          <p className="font-display font-semibold mb-4">Saved reports</p>
          {loadingList ? (
            <p className="text-sm text-ink/50">Loading…</p>
          ) : listError ? (
            <p className="text-sm text-danger">{/does not exist|schema cache/i.test(listError) ? "Reports table missing: run supabase/REAL_ALERTS_AND_REPORTS_SETUP.sql in Supabase." : listError}</p>
          ) : saved.length === 0 ? (
            <p className="text-sm text-ink/50">No reports yet. Generate one above.</p>
          ) : (
            <div className="space-y-2">
              {saved.map((r) => (
                <div key={r.id || r.ref} className="pdma-list-row flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText size={18} className="text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{r.district} · {r.period_from} to {r.period_to}</p>
                      <p className="text-xs text-ink/50 font-mono">
                        {r.ref} · {String(r.created_at || "").slice(0, 10)}{r.created_by_name ? ` · ${r.created_by_name}` : ""}
                        {r.summary?.alerts ? ` · ${r.summary.alerts.total} alerts` : ""}{r.summary?.complaints ? ` · ${r.summary.complaints.total} complaints` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => open(r, "pdf")} className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"><Download size={13} /> PDF</button>
                    <button onClick={() => open(r, "csv")} className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"><FileSpreadsheet size={13} /> CSV</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </main>
    </>
  );
}
