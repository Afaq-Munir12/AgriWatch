// NDMA top-bar search: every modeled district, tehsil and city / town.
// Choosing one opens the drought map zoomed to that place.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "../i18n/LanguageContext";
import { modeledLocations } from "../v3/api";
import PlaceSearch from "./PlaceSearch";

export default function DistrictSearch() {
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ac = new AbortController();
    modeledLocations(ac.signal)
      .then((rows) => setItems(rows))
      .catch(() => {})
      .finally(() => { if (!ac.signal.aborted) setLoading(false); });
    return () => ac.abort();
  }, []);

  return (
    <div data-tour="district-search" className="hidden md:block w-72">
      <PlaceSearch
        items={items}
        loading={loading}
        dir={lang === "ur" ? "rtl" : undefined}
        placeholder={lang === "ur" ? "ضلع، تحصیل یا شہر تلاش کریں…" : "Search district, tehsil or town…"}
        onSelect={(r) => navigate(`/pdma/map?place=${encodeURIComponent(r.loc_id)}`)}
      />
    </div>
  );
}
