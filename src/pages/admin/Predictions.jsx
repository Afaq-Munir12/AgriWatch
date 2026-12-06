import Topbar from "../../components/Topbar";
import PdmaPageHero from "../../components/PdmaPageHero";
import PortalForecast from "../../v3/PortalForecast";
export default function Predictions(){return <><Topbar title="Monthly drought predictions" subtitle="AgriWatch V3"/><main className="p-4 sm:p-8 space-y-6 pdma-page"><PdmaPageHero title="Monthly drought predictions" copy="Verified monthly hybrid-model forecasts; observed history and risk warnings are separate. Research use, not an official alert."/><PortalForecast role="pdma" mode="predictions"/></main></>}
