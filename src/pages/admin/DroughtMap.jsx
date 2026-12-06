import Topbar from "../../components/Topbar";
import PdmaPageHero from "../../components/PdmaPageHero";
import PortalForecast from "../../v3/PortalForecast";
export default function DroughtMap(){return <><Topbar title="National drought monitoring map" subtitle="AgriWatch V3"/><main className="p-4 sm:p-8 space-y-6 pdma-page"><PdmaPageHero title="National drought monitoring map" copy="Verified monthly hybrid-model forecasts; observed history and risk warnings are separate. Research use, not an official alert."/><PortalForecast role="pdma" mode="map"/></main></>}
