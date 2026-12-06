import Topbar from "../../components/Topbar";
import {useLanguage} from "../../i18n/LanguageContext";
import PortalForecast from "../../v3/PortalForecast";
export default function RegionalMap(){const {t}=useLanguage();return <><Topbar title={t("navRegionalMap")} subtitle="Your approved area"/><main className="p-4 sm:p-8 space-y-6 public-page"><PortalForecast role="public"/></main></>}
