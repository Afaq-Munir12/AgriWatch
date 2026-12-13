// Search box for every modeled place: districts, tehsils and cities / towns.
// Matches the start of words first ("kah" → Kahuta), then anywhere in the name.
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, MapPin, X } from "lucide-react";

const LEVEL = { district: "District", tehsil: "Tehsil", settlement: "City / town" };
const RANK = { settlement: 0, tehsil: 1, district: 2 };
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, "");

export function searchPlaces(items, query, limit = 8) {
  const q = norm(query).trim();
  if (!q) return [];
  const out = [];
  for (const r of items) {
    const n = norm(r.name);
    const score = n === q ? 0 : n.startsWith(q) ? 1 : n.split(" ").some((w) => w.startsWith(q)) ? 2 : n.includes(q) ? 3 : -1;
    if (score >= 0) out.push([score, r]);
  }
  out.sort((a, b) => a[0] - b[0] || (RANK[a[1].level] ?? 3) - (RANK[b[1].level] ?? 3) || a[1].name.localeCompare(b[1].name));
  return out.slice(0, limit).map((x) => x[1]);
}

/**
 * items: location rows ({loc_id, name, level, province, dist_id, teh_id})
 * onSelect(row): called with the chosen place
 */
export default function PlaceSearch({ items = [], onSelect, placeholder = "Search district, tehsil or town…", className = "", loading = false, dir }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef(null);
  const byId = useMemo(() => new Map(items.map((r) => [r.loc_id, r])), [items]);
  const results = useMemo(() => searchPlaces(items, q), [items, q]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    const off = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, []);
  const where = (r) => {
    const parts = [];
    if (r.level === "settlement" && r.teh_id && byId.get(r.teh_id)) parts.push(`${byId.get(r.teh_id).name} tehsil`);
    if (r.level !== "district" && r.dist_id && byId.get(r.dist_id)) parts.push(`${byId.get(r.dist_id).name} district`);
    if (r.province) parts.push(r.province);
    return parts.join(" · ");
  };
  const choose = (r) => { onSelect?.(r); setQ(""); setOpen(false); };
  const onKey = (e) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (!results.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(results[active]); }
  };
  return (
    <div className={`aw-place-search ${className}`} ref={ref}>
      <div className="aw-place-search-box">
        {loading ? <span className="btn-spinner !w-3.5 !h-3.5 !border-primary/30 !border-t-primary" /> : <Search size={15} />}
        <input value={q} dir={dir} placeholder={placeholder} aria-label={placeholder}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
        {q && <button type="button" aria-label="Clear search" onClick={() => setQ("")}><X size={14} /></button>}
      </div>
      {open && q.trim() && (
        <div className="aw-place-search-list" role="listbox">
          {results.length ? results.map((r, i) => (
            <button type="button" key={r.loc_id} role="option" aria-selected={i === active} className={i === active ? "is-on" : ""}
              onMouseEnter={() => setActive(i)} onClick={() => choose(r)}>
              <span className={`aw-place-ico aw-place-ico-${r.level}`}><MapPin size={13} /></span>
              <span className="min-w-0 flex-1">
                <span className="aw-place-name">{r.name}</span>
                <span className="aw-place-where">{where(r)}</span>
              </span>
              <em>{LEVEL[r.level] || "Place"}</em>
            </button>
          )) : <p className="aw-place-none">{loading ? "Loading places…" : `No district, tehsil or town matches “${q}”.`}</p>}
        </div>
      )}
    </div>
  );
}
