import { useLocation, useParams } from "react-router-dom";
import Topbar from "../components/Topbar";
import PortalForecast from "../v3/PortalForecast";
import { useLanguage } from "../i18n/LanguageContext";

export default function DistrictDetail() {
  const { id } = useParams();
  const { lang } = useLanguage();
  const role = useLocation().pathname.split("/")[1];
  const expert = role === "pdma";
  const ur = !expert && lang === "ur";
  return (
    <>
      <Topbar
        title={expert ? "Drought outlook" : ur ? "علاقے کا حال" : "Area outlook"}
        subtitle={expert ? "AgriWatch V3" : ur ? "بارش، خشک سالی اور فصلیں — آسان الفاظ میں" : "Rain, drought and crops in plain words"}
      />
      <main className="p-4 sm:p-8 space-y-6" dir={ur ? "rtl" : "ltr"}>
        <PortalForecast role={role} initialId={id} mode="predictions" />
      </main>
    </>
  );
}
