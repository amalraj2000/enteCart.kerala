// Seasonal festival cursor: which festival (if any) is on today, in the visitor's local time.
//
// MAINTENANCE — READ THIS:
// * Lunar / regional festival dates move every year. Add a new row to RANGES each year and check it
//   against an official calendar (https://www.drikpanchang.com) before relying on it.
// * Islamic dates (Eid) depend on moon sighting, so each Eid range covers a day either side.
// * Rows marked "(estimate)" are UNCONFIRMED and must be verified.
// * Years with no row simply show no festival for that lunar festival (dates are never invented).
// * Fixed-date festivals and Easter (computed) need no upkeep.

export type SeasonKey =
  | "christmas" | "newyear" | "republic" | "independence" | "holi" | "easter"
  | "eid" | "vishu" | "onam" | "ganesh" | "navratri" | "diwali";

export type Season = { icon: string; burst: string[] };

export const SEASONS: Record<SeasonKey, Season> = {
  christmas: { icon: "🎅", burst: ["❄️", "⭐", "🎄", "🎁"] },
  newyear: { icon: "🎉", burst: ["🎊", "🎆", "✨", "🥂"] },
  republic: { icon: "🇮🇳", burst: ["🇮🇳", "🇮🇳", "🧡", "🤍", "💚"] },
  independence: { icon: "🇮🇳", burst: ["🇮🇳", "🇮🇳", "🧡", "🤍", "💚"] },
  holi: { icon: "🎨", burst: ["🌈", "💜", "💛", "💗", "💙"] },
  easter: { icon: "🐣", burst: ["🥚", "🐣", "🌷", "🐰"] },
  eid: { icon: "🌙", burst: ["🌙", "⭐", "✨", "🕌"] },
  vishu: { icon: "🧨", burst: ["🎆", "🎇", "✨", "🧨"] },
  onam: { icon: "", burst: ["🌼", "🌸", "🏵️", "🌺"] }, // icon is the inline Maveli SVG in components/Cursor.tsx
  ganesh: { icon: "🐘", burst: ["🌺", "🪔", "🐘", "✨"] },
  navratri: { icon: "🔱", burst: ["🌺", "🔱", "🏹", "✨"] },
  diwali: { icon: "🪔", burst: ["🪔", "🎇", "✨", "🧨"] },
};

// Inclusive YYYY-MM-DD ranges.
const RANGES: [SeasonKey, string, string][] = [
  ["holi", "2026-03-03", "2026-03-05"],
  ["holi", "2027-03-21", "2027-03-23"], // (estimate)
  ["eid", "2026-03-19", "2026-03-21"], // Eid al-Fitr
  ["eid", "2026-05-26", "2026-05-28"], // Eid al-Adha (Bakrid)
  ["eid", "2027-03-09", "2027-03-11"], // (estimate) Eid al-Fitr
  ["eid", "2027-05-16", "2027-05-18"], // (estimate) Eid al-Adha
  ["onam", "2026-08-17", "2026-08-27"], // Thiruvonam 26 Aug 2026
  ["onam", "2027-09-03", "2027-09-13"], // Thiruvonam 12 Sep 2027
  ["ganesh", "2026-09-14", "2026-09-16"],
  ["ganesh", "2027-09-04", "2027-09-06"], // (estimate)
  ["navratri", "2026-10-11", "2026-10-20"], // through Dussehra
  ["navratri", "2027-10-10", "2027-10-19"], // (estimate)
  ["diwali", "2026-11-07", "2026-11-09"],
  ["diwali", "2027-10-28", "2027-10-30"], // (estimate)
];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

// Easter Sunday, Gregorian ("anonymous") algorithm. Returns [month 1-12, day].
function easterSunday(y: number): [number, number] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

export function currentSeason(now: Date = new Date(), search?: string): SeasonKey | null {
  const q = search ?? (typeof window !== "undefined" ? window.location.search : "");
  const o = new URLSearchParams(q).get("season");
  if (o === "none") return null;
  if (o && o in SEASONS) return o as SeasonKey;

  const y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
  const today = ymd(y, m, d);
  for (const [key, from, to] of RANGES) if (today >= from && today <= to) return key;

  if (m === 12) return "christmas";
  if (m === 1 && d <= 2) return "newyear";
  if (m === 1 && d === 26) return "republic";
  if (m === 8 && d === 15) return "independence";
  if (m === 4 && d >= 13 && d <= 16) return "vishu";

  const [em, ed] = easterSunday(y);
  const easter = Date.UTC(y, em - 1, ed);
  const t = Date.UTC(y, m - 1, d);
  if (t >= easter - 2 * 86400000 && t <= easter + 86400000) return "easter"; // Good Friday .. Easter Monday
  return null;
}
