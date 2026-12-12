import Topbar from "../../components/Topbar";
import PdmaPageHero from "../../components/PdmaPageHero";
import NdmaOverview from "../../v3/NdmaOverview";
export default function Dashboard(){return <><Topbar title="National overview" subtitle="AgriWatch V3"/><main className="p-4 sm:p-8 space-y-6 pdma-page"><PdmaPageHero title="National overview" copy="What AgriWatch monitors and how Pakistan's districts stand this month. Open the Drought Map for the interactive map. Research forecasts, not official alerts."/><NdmaOverview role="pdma"/></main></>}
