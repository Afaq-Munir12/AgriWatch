import { useLocation } from "react-router-dom";
import Topbar from "../components/Topbar";
import Card from "../components/Card";
import LiveAccuracy from "../v3/LiveAccuracy";
import { useLanguage } from "../i18n/LanguageContext";

// Live forecast accuracy for every portal (/pdma, /farmer, /public)
export default function ForecastAccuracy() {
  const { t, lang } = useLanguage();
  const role = useLocation().pathname.split("/")[1];
  if (role !== "pdma") {
    const ur = lang === "ur";
    return (
      <>
        <Topbar title={ur ? "کیا ہماری پیش گوئی درست نکلی؟" : "Were our forecasts right?"} subtitle={ur ? "پیش گوئی بمقابلہ اصل بارش" : "Forecasts compared with the real rain"} />
        <main className="p-4 sm:p-8 space-y-6" dir={ur ? "rtl" : "ltr"}>
          <Card>
            <h2 className="font-display text-xl font-semibold">{ur ? "ہم اپنا ریکارڈ کیسے جانچتے ہیں" : "How we check ourselves"}</h2>
            <p className="text-sm text-ink/70 mt-2 leading-relaxed">{ur
              ? "ہر مہینے کے شروع میں ہم 1,340 علاقوں کے لیے بتاتے ہیں کہ وہ مہینہ خشک ہو سکتا ہے یا نہیں۔ دو مہینے بعد، جب اصل بارش ناپی جا چکی ہو، ہم ہر پیش گوئی کو خود جانچتے ہیں۔"
              : "At the start of every month we say, for 1,340 areas, whether that month may be dry. About two months later, when the real rain has been measured, we check every forecast automatically."}</p>
          </Card>
          <LiveAccuracy models={["V3"]} simple lang={lang} />
        </main>
      </>
    );
  }
  const models = ["V3", "V4A_RT"];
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
