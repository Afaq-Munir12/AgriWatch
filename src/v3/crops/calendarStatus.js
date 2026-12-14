import { halvesSince, halvesUntil, inWin } from "./calendarData";

const STARTS = ["nursery", "sow", "plant", "transplant"];

/**
 * What a crop is doing in half-month h:
 * harvest | sow / plant / nursery / transplant | late | soon | growing | orchard | off
 */
export function cropStatus(cal, h, isFruit = false) {
  if (!cal) return { key: "off" };
  const starts = STARTS.flatMap((k) => (cal[k] || []).map((win) => ({ k, win })));
  const harvest = cal.harvest || [];

  const hv = harvest.find((win) => inWin(h, win));
  const now = starts.find(({ win }) => inWin(h, win));
  if (now && (!hv || !cal.perennial)) return { key: now.k, win: now.win };
  if (hv) return { key: "harvest", win: hv };

  // sowing window just closed (within a month) — late sowing still happens
  const sowLike = starts.filter(({ k }) => k === "sow" || k === "plant" || k === "transplant");
  const late = sowLike.map((s) => ({ ...s, since: halvesSince(h, s.win) })).filter((s) => s.since > 0 && s.since <= 2).sort((a, b) => a.since - b.since)[0];

  const soon = starts.map((s) => ({ ...s, until: halvesUntil(h, s.win) })).filter((s) => s.until > 0 && s.until <= 2).sort((a, b) => a.until - b.until)[0];

  // between a start window and the harvest that follows it
  // (each start is paired with the harvest that comes next after it)
  let growing = false;
  for (const s of starts) {
    // a harvest that starts inside the sowing window (fodder cuts) has no separate growing spell
    const gaps = harvest.filter((hw) => !inWin(hw.from, s.win)).map((hw) => (hw.from - s.win.to + 24) % 24).filter((g) => g > 0);
    if (!gaps.length) continue;
    const since = halvesSince(h, s.win);
    if (since > 0 && since < Math.min(...gaps)) growing = true;
  }

  if (late && !cal.perennial) return { key: "late", win: late.win, kind: late.k, growing };
  if (soon) return { key: "soon", win: soon.win, kind: soon.k, until: soon.until };
  if (cal.perennial) return { key: isFruit ? "orchard" : "growing" };
  if (growing) return { key: "growing" };
  return { key: "off" };
}

export const STATUS_TEXT = {
  sow: { en: "Sow now", ur: "ابھی بوائی کریں", tone: "sow" },
  plant: { en: "Plant now", ur: "ابھی لگائیں", tone: "sow" },
  nursery: { en: "Raise nursery now", ur: "ابھی پنیری لگائیں", tone: "nursery" },
  transplant: { en: "Transplant now", ur: "ابھی منتقل کریں", tone: "sow" },
  harvest: { en: "Harvest now", ur: "ابھی کٹائی / چنائی", tone: "harvest" },
  late: { en: "Sowing time just ended", ur: "بوائی کا وقت ابھی ختم ہوا", tone: "late" },
  soon: { en: "Starts soon", ur: "جلد شروع", tone: "soon" },
  growing: { en: "Growing", ur: "فصل کھیت میں", tone: "grow" },
  orchard: { en: "Orchard care", ur: "باغ کی دیکھ بھال", tone: "grow" },
  off: { en: "Not in season", ur: "موسم نہیں", tone: "off" },
};
