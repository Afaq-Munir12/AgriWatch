import { useLocation } from "react-router-dom";
import Topbar from "../components/Topbar";
import Card from "../components/Card";
import LiveAccuracy from "../v3/LiveAccuracy";
import { useLanguage } from "../i18n/LanguageContext";

// Live forecast accuracy for every portal (/pdma, /farmer, /public)
export default function ForecastAccuracy() {
  const { t } = useLanguage();
  const role = useLocation().pathname.split("/")[1];
  const models = role === "public" ? ["V3"] : ["V3", "V4A_RT"];
  return (
    <>
      <Topbar title={t("navAccuracy")} subtitle="Forecasts compared with what actually happened" />
      <main className="p-4 sm:p-8 space-y-6">
        <Card>
          <h2 className="font-display text-xl font-semibold">How accurate are AgriWatch forecasts?</h2>
          <p className="text-sm text-ink/65 mt-1">
            Every month the pipeline publishes forecasts for 1,340 districts, tehsils and towns. When the real rainfall and
            satellite crop health for that month arrive, each forecast is checked automatically: a <b>hit</b> is a warning
            followed by drought, a <b>missed drought</b> had no warning, and a <b>false alarm</b> warned but no drought came.
          </p>
        </Card>
        <LiveAccuracy models={models} />
      </main>
    </>
  );
}
