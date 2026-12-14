import { useMemo, useState } from "react";
import { BadgeCheck, FileText, HelpCircle, Loader2, Sprout, X } from "lucide-react";
import Card from "../../components/Card";
import { VerifyBadge } from "../../components/FarmerVerificationForm";
import { useToast } from "../../components/ToastContext";
import {
  FARMING_STATUS,
  PROOF_BY_ID,
  decideVerification,
  displayMaskedCnic,
  openDocument,
} from "../../services/farmerVerificationService";
import { CROP_BY_ID } from "../../v3/crops/cropTable";
import "../../styles/verification.css";

const FILTERS = [
  { id: "pending", label: "Waiting" },
  { id: "needs_info", label: "Asked for more info" },
  { id: "verified", label: "Verified" },
  { id: "rejected", label: "Not accepted" },
];

const DOC_LABEL = { cnic_front: "CNIC front", cnic_back: "CNIC back", proof: "Proof" };
const FARMING_LABEL = Object.fromEntries(FARMING_STATUS.map((f) => [f.id, f.en]));

function when(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function ReviewCard({ row }) {
  const { showToast } = useToast();
  const [checks, setChecks] = useState([false, false, false, false]);
  const [mode, setMode] = useState(null); // null | needs_info | rejected
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const status = row.verification_status || "none";
  const proof = PROOF_BY_ID[row.verification_proof];
  const docs = Array.isArray(row.documents) ? row.documents : [];
  const open = status === "pending";
  const kindCount = {};

  const checklist = [
    "Name on CNIC matches the applicant's name",
    proof ? proof.check.en : "Proof document names this person",
    `District${row.village ? " and village" : ""} on the papers match what the farmer entered`,
    "Photos are clear, complete and not edited",
  ];

  async function view(doc) {
    try {
      window.open(await openDocument(doc.path), "_blank", "noopener,noreferrer");
    } catch (err) {
      showToast(`Couldn't open document: ${err.message}`, "error");
    }
  }

  async function decide(decision) {
    if (decision !== "verified" && !note.trim()) {
      showToast("Write a short note so the farmer knows what to fix.", "error");
      return;
    }
    setBusy(true);
    try {
      await decideVerification(row, decision, note.trim());
      showToast(
        decision === "verified" ? `${row.full_name} is now a verified farmer. Documents deleted.`
          : decision === "needs_info" ? `Asked ${row.full_name} for more information.`
            : `${row.full_name}'s verification was not accepted. Documents deleted.`,
        decision === "verified" ? "success" : "info",
      );
      setMode(null);
      setNote("");
    } catch (err) {
      showToast(err?.message || "Couldn't save the decision.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0"><Sprout size={17} className="text-primary" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display font-semibold truncate">{row.full_name || "Unnamed farmer"}</p>
              <p className="text-xs text-ink/45 mt-0.5">{[row.village, row.tehsil, row.district].filter(Boolean).join(" · ") || "Area not set"}</p>
            </div>
            <VerifyBadge status={status} lang="en" />
          </div>
        </div>
      </div>

      <dl className="vf-facts">
        <div><dt>Proof given</dt><dd>{proof?.en || "—"}</dd></div>
        <div><dt>Farms as</dt><dd>{FARMING_LABEL[row.farming_status] || "—"}</dd></div>
        <div><dt>CNIC</dt><dd className="font-mono" dir="ltr">{displayMaskedCnic(row.cnic_masked)}</dd></div>
        <div><dt>Father / husband</dt><dd>{row.father_name || "—"}</dd></div>
        {row.govt_card_number && <div><dt>Kissan / Hari card</dt><dd className="font-mono">{row.govt_card_number}</dd></div>}
        <div><dt>SIM on own CNIC</dt><dd>{row.sim_own_cnic == null ? "—" : row.sim_own_cnic ? "Yes (farmer says)" : "No"}</dd></div>
        <div><dt>Contact</dt><dd dir="ltr">{row.phone || row.email || "—"}</dd></div>
        <div><dt>Main crop · size</dt><dd>{[CROP_BY_ID[row.crop]?.en || row.crop, row.farm_size].filter(Boolean).join(" · ") || "—"}</dd></div>
        <div><dt>{status === "verified" ? "Verified" : "Sent"}</dt><dd>{when(status === "verified" ? row.verified_at : row.verification_submitted_at)}</dd></div>
      </dl>

      {docs.length > 0 ? (
        <div className="vf-docs">
          {docs.map((doc, i) => {
            const k = doc.kind || "proof";
            kindCount[k] = (kindCount[k] || 0) + 1;
            const label = DOC_LABEL[k] ? `${DOC_LABEL[k]}${k === "proof" && kindCount[k] > 1 ? ` ${kindCount[k]}` : ""}` : doc.name || `Document ${i + 1}`;
            return <button type="button" key={`${doc.path}-${i}`} onClick={() => view(doc)} className="vf-doc"><FileText size={12} /> {label}</button>;
          })}
        </div>
      ) : (
        status !== "none" && <p className="text-xs text-ink/45">Documents deleted after the decision — only the result is kept.</p>
      )}

      {row.verification_note && <p className="vf-note tone-warn"><strong>Note to farmer:</strong> {row.verification_note}</p>}

      {open && (
        <>
          <div className="vf-checklist">
            <p>Check before verifying</p>
            {checklist.map((text, i) => (
              <label key={text} className="vf-tick">
                <input type="checkbox" checked={checks[i]} onChange={(e) => setChecks((c) => c.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span>{text}</span>
              </label>
            ))}
            {proof?.id === "local_letter" && <p className="!normal-case !tracking-normal !font-medium text-[11px] text-ink/55">Not sure? Call the number on the letter before verifying.</p>}
          </div>

          {mode && (
            <div className="vf-note-box">
              <textarea
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                className="form-input"
                placeholder={mode === "needs_info" ? "e.g. The CNIC back photo is blurry — please upload it again." : "e.g. The land record is in another person's name with no link to the applicant."}
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => decide(mode)} className={mode === "needs_info" ? "vf-act-info vf-doc" : "vf-act-no vf-doc"}>
                  {busy && <Loader2 size={13} className="animate-spin" />} {mode === "needs_info" ? "Send request to farmer" : "Confirm: not accepted"}
                </button>
                <button type="button" onClick={() => { setMode(null); setNote(""); }} className="vf-doc">Cancel</button>
              </div>
            </div>
          )}

          {!mode && (
            <div className="vf-actions">
              <button type="button" className="vf-act-ok" disabled={busy || !checks.every(Boolean)} onClick={() => decide("verified")} title={checks.every(Boolean) ? "" : "Tick all four checks first"}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <BadgeCheck size={14} />} Verify farmer
              </button>
              <button type="button" className="vf-act-info" disabled={busy} onClick={() => setMode("needs_info")}><HelpCircle size={14} /> Ask for more info</button>
              <button type="button" className="vf-act-no" disabled={busy} onClick={() => setMode("rejected")}><X size={14} /> Not accepted</button>
            </div>
          )}
          <p className="text-[11px] text-ink/40">Not accepted only removes the badge request. The farmer keeps full access to advice and can send new documents.</p>
        </>
      )}
    </Card>
  );
}

export default function FarmerVerificationQueue({ rows, loading }) {
  const [filter, setFilter] = useState("pending");
  const farmers = useMemo(() => (rows || []).filter((r) => String(r.role).toLowerCase() === "farmer"), [rows]);
  const installed = farmers.some((r) => "verification_status" in r) || farmers.length === 0;
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, farmers.filter((r) => r.verification_status === f.id).length])), [farmers]);
  const shown = useMemo(
    () => farmers
      .filter((r) => r.verification_status === filter)
      .sort((a, b) => String(a.verification_submitted_at || "").localeCompare(String(b.verification_submitted_at || ""))),
    [farmers, filter],
  );

  if (!installed) {
    return (
      <Card className="text-sm text-ink/65">
        Farmer verification is not switched on yet. Run <code className="font-mono text-xs">supabase/AGRIWATCH_FARMER_VERIFICATION.sql</code> in the Supabase SQL Editor, then reload this page.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="text-sm text-ink/65 leading-relaxed">
        Farmers already have full access. This queue only decides the <strong>Verified farmer</strong> badge: check CNIC plus one proof
        (government farmer card, land record, tenancy agreement, or a numberdar / UC / field-assistant letter). Documents are deleted once you verify or decline.
      </Card>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={`btn-animated px-3 py-1.5 rounded-lg text-xs font-medium border ${filter === f.id ? "bg-forest text-white border-forest" : "bg-surface text-ink/60 border-line hover:bg-paper-dim"}`}>
            {f.label} <span className="font-mono opacity-70">{counts[f.id]}</span>
          </button>
        ))}
      </div>
      {loading ? (
        <Card className="text-center py-8"><Loader2 size={18} className="animate-spin text-primary inline" /></Card>
      ) : shown.length === 0 ? (
        <Card className="text-center py-10"><p className="text-sm text-ink/50">{filter === "pending" ? "No farmers waiting for verification." : "Nothing here yet."}</p></Card>
      ) : (
        <div className="vf-review-grid">{shown.map((row) => <ReviewCard key={row.user_id} row={row} />)}</div>
      )}
    </div>
  );
}
