// Crop picker for farmers: search (English, Urdu or local name) + group tabs.
// Shows the farmer's chosen crop first, then the crops of the open group.
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { CROPS, CROP_GROUPS, findCrop } from "./crops/cropTable";

const COMMON = ["wheat", "rice", "cotton", "sugarcane", "maize", "potato", "onion", "tomato", "chillies", "mango", "citrus", "berseem"];

export default function CropPicker({ value, onChange, chip, ur = false }) {
  const [group, setGroup] = useState("common");
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t) {
      const alias = findCrop(t);
      const hits = CROPS.filter((c) => c.en.toLowerCase().includes(t) || c.ur.includes(q.trim()) || c.id.includes(t));
      return alias && !hits.includes(alias) ? [alias, ...hits] : hits;
    }
    if (group === "common") return COMMON.map((id) => CROPS.find((c) => c.id === id)).filter(Boolean);
    return CROPS.filter((c) => c.group === group);
  }, [group, q]);
  const current = CROPS.find((c) => c.id === value);
  const tabs = [{ id: "common", en: "Common", ur: "عام فصلیں" }, ...CROP_GROUPS.filter((g) => CROPS.some((c) => c.group === g.id))];
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 rounded-xl border border-[#d8e2d6] bg-white px-3 py-2 focus-within:border-[#1f6b2a]">
        <Search size={16} className="opacity-50 shrink-0" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} className="flex-1 min-w-0 bg-transparent outline-none text-[15px]"
          placeholder={ur ? "فصل تلاش کریں (مثلاً بھنڈی، آم)" : "Search crop (e.g. bhindi, mango, masoor)"} aria-label={ur ? "فصل تلاش کریں" : "Search crop"} />
      </div>
      {!q.trim() && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="tablist">
          {tabs.map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={group === g.id} onClick={() => setGroup(g.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold border transition ${group === g.id ? "bg-[#1f6b2a] text-white border-[#1f6b2a]" : "bg-white text-[#3c4a3f] border-[#d8e2d6] hover:border-[#1f6b2a]"}`}>
              {ur ? g.ur : g.en}
            </button>
          ))}
        </div>
      )}
      {current && !list.includes(current) && (
        <p className="text-[13px] text-[#5d6b60]">{ur ? "منتخب فصل:" : "Selected:"} <b>{ur ? current.ur : current.en}</b></p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-0.5">
        {list.map((c) => (
          <button key={c.id} type="button" className={chip(c.id === value)} onClick={() => { onChange(c); setQ(""); }}>{ur ? c.ur : c.en}</button>
        ))}
        {!list.length && <p className="col-span-full text-[14px] text-[#5d6b60]">{ur ? "یہ فصل نہیں ملی۔" : "No crop found."}</p>}
      </div>
    </div>
  );
}
