import {useLocation,useParams} from "react-router-dom";
import Topbar from "../components/Topbar";
import PortalForecast from "../v3/PortalForecast";
export default function DistrictDetail(){const {id}=useParams();const role=useLocation().pathname.split("/")[1];return <><Topbar title="Drought outlook" subtitle="AgriWatch V3"/><main className="p-4 sm:p-8 space-y-6"><PortalForecast role={role} initialId={id} mode="predictions"/></main></>}
