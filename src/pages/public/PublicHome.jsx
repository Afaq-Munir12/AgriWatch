import {Link} from "react-router-dom";
import Topbar from "../../components/Topbar";
import Card from "../../components/Card";
import {useLanguage} from "../../i18n/LanguageContext";
import {useCurrentProfile} from "../../supabase/useCurrentProfile";
import PortalForecast from "../../v3/PortalForecast";
export default function PublicHome(){
 const {t,lang}=useLanguage(); const profile=useCurrentProfile("public");
 return <><Topbar title={t("ptPublicHomeTitle")} subtitle={profile.district}/><main className="p-4 sm:p-8 space-y-6 public-page" dir={lang==="ur"?"rtl":"ltr"}>
 <PortalForecast role="public"/><Card><h3 className="font-display font-semibold">{t("activeAlert")}</h3><Link className="text-primary underline" to="/public/alerts">{t("commonViewAll")}</Link></Card>
 </main></>
}
