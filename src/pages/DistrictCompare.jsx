import Topbar from "../components/Topbar";
import PdmaPageHero from "../components/PdmaPageHero";
import PortalForecast from "../v3/PortalForecast";
export default function DistrictCompare(){return <><Topbar title="Compare drought forecasts" subtitle="AgriWatch V3"/><main className="p-4 sm:p-8 space-y-6 pdma-page"><PdmaPageHero title="Location comparison" copy="Select any two modeled locations and compare their forecasts and observed history."/><div className="grid xl:grid-cols-2 gap-5"><PortalForecast role="pdma" mode="predictions"/><PortalForecast role="pdma" mode="predictions"/></div></main></>}
