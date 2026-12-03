/**
 * Shop search: typo tolerant, understands Malayalam script and "Manglish" spellings, suggests corrections ("Did you mean").
 * Pure functions only (no database, no React) so they can be unit-tested and used on both the server and in the cache layer.
 *
 * How a word is compared (best match wins):
 *   exact → same sound ("saree" = "sari" = "saari" = "സാരി") → prefix → substring → one/two typos → same consonants
 * Malayalam letters are first turned into Latin letters (mlToRoman), so a Malayalam query finds English/Manglish product names and the reverse.
 */

export type SearchDoc = { id: number; title: string; category?: string; description?: string };
export type Scored<T> = T & { _score: number };

/* ───────────────────────── Malayalam → Latin ───────────────────────── */

const CONS: Record<string, string> = {
  ക: "k", ഖ: "kh", ഗ: "g", ഘ: "gh", ങ: "ng", ച: "ch", ഛ: "chh", ജ: "j", ഝ: "jh", ഞ: "nj", ട: "t", ഠ: "th", ഡ: "d", ഢ: "dh", ണ: "n",
  ത: "th", ഥ: "th", ദ: "d", ധ: "dh", ന: "n", പ: "p", ഫ: "f", ബ: "b", ഭ: "bh", മ: "m", യ: "y", ര: "r", ല: "l", വ: "v", ശ: "sh", ഷ: "sh",
  സ: "s", ഹ: "h", ള: "l", ഴ: "zh", റ: "r",
};
const IND_VOWEL: Record<string, string> = { അ: "a", ആ: "aa", ഇ: "i", ഈ: "ee", ഉ: "u", ഊ: "oo", ഋ: "ru", എ: "e", ഏ: "e", ഐ: "ai", ഒ: "o", ഓ: "o", ഔ: "au" };
const SIGN: Record<string, string> = { "ാ": "aa", "ി": "i", "ീ": "ee", "ു": "u", "ൂ": "oo", "ൃ": "ru", "െ": "e", "േ": "e", "ൈ": "ai", "ൊ": "o", "ോ": "o", "ൌ": "au", "ൗ": "au" };
const CHILLU: Record<string, string> = { "ൻ": "n", "ൺ": "n", "ർ": "r", "ൽ": "l", "ൾ": "l", "ൿ": "k" };
const VIRAMA = "്";

export const hasMalayalam = (s: string) => /[ഀ-ൿ]/.test(s);

/** "സാരി" → "saari". Rough sound-alike spelling, good enough for matching (not a perfect transliteration). */
export function mlToRoman(s: string): string {
  const t = s.normalize("NFC");
  let out = "";
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (CONS[ch]) {
      const next = t[i + 1];
      out += CONS[ch];
      if (next === VIRAMA) {                            // consonant with no vowel: a cluster, or a word-final soft "u" (മുണ്ട് = mundu)
        i++;
        const after = t[i + 1];
        if (!after || !hasMalayalam(after)) out += "u";
        continue;
      }
      if (next && SIGN[next]) { out += SIGN[next]; i++; continue; }
      out += "a";                                       // inherent vowel
    } else if (IND_VOWEL[ch]) out += IND_VOWEL[ch];
    else if (CHILLU[ch]) out += CHILLU[ch];
    else if (ch === "ം") out += "m";
    else if (ch === "ഃ") out += "h";
    else if (ch === VIRAMA || (ch >= "ഀ" && ch <= "ൿ")) continue; // unknown Malayalam mark: skip
    else out += ch;
  }
  return out;
}

/* ───────────────────────── Normalising words ───────────────────────── */

/** Lower-case, no accents, Malayalam turned into Latin. */
export function norm(word: string): string {
  const w = word.toLowerCase();
  return (hasMalayalam(w) ? mlToRoman(w) : w).normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Same-sound key: "saree", "sari", "saari" → "sari";  "thengaa"/"thenga" → "tenga";  "chaya"/"chaaya" → "kaya". */
export function phon(word: string): string {
  let w = norm(word).replace(/[^a-z0-9]/g, "");
  w = w.replace(/ck/g, "k").replace(/zh/g, "l").replace(/sh/g, "s").replace(/ch/g, "#").replace(/th/g, "t").replace(/dh/g, "d")
    .replace(/kh/g, "k").replace(/gh/g, "g").replace(/bh/g, "b").replace(/ph/g, "p").replace(/jh/g, "j").replace(/nj/g, "nj");
  w = w.replace(/d/g, "t").replace(/q/g, "k").replace(/x/g, "ks").replace(/w/g, "v").replace(/z/g, "s").replace(/f/g, "p").replace(/c(?=[aou]|$)/g, "k").replace(/c/g, "s").replace(/#/g, "c");
  w = w.replace(/(aa|ah)/g, "a").replace(/(ee|ii|ie|ey)/g, "i").replace(/(oo|uu|ou)/g, "u").replace(/ay/g, "e").replace(/y(?=$)/g, "i").replace(/au/g, "o");
  w = w.replace(/(.)\1+/g, "$1");                       // double letters: "thaalam" "pattu" → "tatu"
  w = w.replace(/e(?=$)/g, "i");                         // trailing e/i: "saree/sari", "kurtie"
  return w;
}

/** Only the consonants of the sound key: a last resort that links "shirt"/"shart"/"ഷർട്ട്". */
export const skeleton = (word: string) => phon(word).replace(/[aeiou]/g, "");

/** Edit distance (a swap of two neighbouring letters counts as one change), stopping early once it is certain to be above `max`. */
export function lev(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(rows[i - 1][j] + 1, cur[j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2][j - 2] + 1);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    rows.push(cur);
  }
  return rows[a.length][b.length];
}

/** Words of a text. Keeps Malayalam letters together with their vowel signs. */
export function words(text: string): string[] {
  return (text.match(/[\p{L}\p{M}\p{N}]+/gu) || []).map((w) => w.toLowerCase());
}

/* ───────────────────────── Synonyms (English / Manglish / Malayalam) ───────────────────────── */

// Words in one group mean the same thing. Add more here whenever customers search for something that is not found.
const GROUPS: string[][] = [
  ["slipper", "slippers", "sandal", "sandals", "chappal", "chappals", "ചെരുപ്പ്", "footwear"],
  ["shoe", "shoes", "ഷൂ", "sneaker", "sneakers"],
  ["cloth", "fabric", "thuni", "തുണി", "textile"],
  ["necklace", "mala", "മാല", "chain"],
  ["bangle", "bangles", "vala", "വള"],
  ["earring", "earrings", "kammal", "കമ്മൽ", "jhumka", "jhumkas"],
  ["umbrella", "kuda", "കുട"],
  ["toy", "toys", "kalippattam", "കളിപ്പാട്ടം"],
  ["saree", "sari", "സാരി"],
  ["shirt", "shirts", "ഷർട്ട്"],
  ["tshirt", "tee", "ടീഷർട്ട്", "t-shirt"],
  ["kurta", "kurti", "kurtis", "കുർത്തി"],
  ["mundu", "dhoti", "മുണ്ട്", "veshti"],
  ["pant", "pants", "trouser", "trousers", "പാന്റ്"],
  ["dress", "frock", "frocks", "ഡ്രസ്സ്", "ഫ്രോക്ക്", "gown"],
  ["bag", "bags", "handbag", "ബാഗ്", "purse"],
  ["watch", "watches", "വാച്ച്"],
  ["phone", "mobile", "smartphone", "ഫോൺ"],
  ["headphone", "headphones", "earphone", "earphones", "earbud", "earbuds", "ഹെഡ്ഫോൺ"],
  ["oil", "enna", "എണ്ണ"],
  ["soap", "sabun", "സോപ്പ്"],
  ["tea", "chaya", "ചായ"],
  ["coffee", "kappi", "കാപ്പി"],
  ["honey", "then", "തേൻ"],
  ["coconut", "thenga", "തേങ്ങ", "നാളികേരം"],
  ["banana", "pazham", "പഴം", "nendran"],
  ["chips", "upperi", "ഉപ്പേരി"],
  ["pickle", "achar", "achaar", "അച്ചാർ"],
  ["spice", "spices", "masala", "മസാല"],
  ["rice", "ari", "അരി"],
  ["kasavu", "kasavu", "കസവ്", "set-mundu"],
  ["knife", "knives", "kathi", "കത്തി"],
  ["bottle", "bottles", "kuppi", "കുപ്പി", "flask"],
  ["blender", "mixer", "mixie", "മിക്സി", "juicer", "grinder"],
  ["brush", "brushes", "ബ്രഷ്"],
  ["container", "containers", "box", "boxes", "dabba", "ഡബ്ബ", "storage"],
  ["perfume", "perfumes", "scent", "സുഗന്ധം", "attar"],
];
const SYN: Map<string, string[]> = new Map();
for (const g of GROUPS) for (const w of g) { const k = phon(w); if (k.length >= 3) SYN.set(k, g); }

/** Other words that mean the same as `word` (not including itself). */
export function synonyms(word: string): string[] {
  const g = SYN.get(phon(word));
  if (!g) return [];
  const self = phon(word);
  return g.filter((x) => phon(x) !== self);
}

/* ───────────────────────── Scoring ───────────────────────── */

type Prepared = { raw: string; n: string; p: string; s: string };
const prep = (w: string): Prepared => { const n = norm(w); return { raw: w, n, p: phon(w), s: skeleton(w) }; };

/** How well one query word matches one document word (0 = not at all, 10 = identical). */
export function wordScore(q: Prepared, d: Prepared, asYouType = false, strict = false): number {
  if (!q.n || !d.n) return 0;
  if (q.n === d.n) return 10;
  if (q.p === d.p && q.p.length >= 2) return 8;
  if (d.n.startsWith(q.n) && q.n.length >= 2) return 7;
  if (d.p.startsWith(q.p) && q.p.length >= 2) return 6;
  if (asYouType) return q.n.length >= 3 && d.n.includes(q.n) ? 5 : 0;
  if (q.n.length >= 3 && d.n.includes(q.n)) return 5;
  if (strict) return 0; // long free text (descriptions): only solid matches, or typos would match random words
  if (q.p.length >= 5 && d.p.length >= 5 && q.p[0] === d.p[0]) { // typos rarely hit the first letter; short words ("care" vs "kati") differ by one letter too often
    const allow = q.p.length >= 8 ? 2 : 1;
    if (lev(q.p, d.p, allow) <= allow) return 4;
  }
  if (q.s.length >= 3 && q.s === d.s && q.n.length >= 5) return 3;
  return 0;
}

type Indexed<T extends SearchDoc> = { doc: T; title: Prepared[]; cat: Prepared[]; desc: Prepared[] };
const indexDoc = <T extends SearchDoc>(doc: T): Indexed<T> => ({
  doc,
  title: words(doc.title).map(prep),
  cat: words(doc.category || "").map(prep),
  desc: words((doc.description || "").slice(0, 600)).map(prep),
});
const bestIn = (q: Prepared, ws: Prepared[], typing: boolean, strict = false) => { let b = 0; for (const d of ws) { const s = wordScore(q, d, typing, strict); if (s > b) b = s; if (b === 10) break; } return b; };

/** Score of one query word (and its synonyms) against a document. Title counts most, then category, then description. */
function termScore<T extends SearchDoc>(term: string, ix: Indexed<T>, typing: boolean): number {
  const variants = [term, ...synonyms(term)].map((v, i) => ({ q: prep(v), k: i === 0 ? 1 : 0.9 }));
  let best = 0;
  for (const { q, k } of variants) {
    const t = bestIn(q, ix.title, typing) * 3, c = bestIn(q, ix.cat, typing) * 2, d = bestIn(q, ix.desc, typing, true) * 1;
    best = Math.max(best, Math.max(t, c, d) * k);
  }
  return best;
}

export type SearchResult<T> = {
  hits: Scored<T>[];
  /** Why these hits are shown: exactly what was typed, a spelling fix, or only some of the words. */
  mode: "exact" | "corrected" | "partial" | "none";
  /** Corrected spelling: the one that was used (mode "corrected"), or one worth offering next to the hits ("Did you mean …?"). */
  suggestion: string | null;
};

/** Every query word must match (AND). `typing` = search-as-you-type: the last word may be unfinished and fuzzy matching is off. */
function run<T extends SearchDoc>(q: string, items: Indexed<T>[], opts: { typing?: boolean; any?: boolean }): Scored<T>[] {
  const terms = words(q);
  if (!terms.length) return [];
  const out: Scored<T>[] = [];
  for (const ix of items) {
    let total = 0, ok = true, matched = 0;
    for (const t of terms) { const s = termScore(t, ix, !!opts.typing); if (s > 0) { total += s; matched++; } else ok = false; }
    if (opts.any ? matched > 0 : ok) out.push({ ...ix.doc, _score: total + (ok ? 5 : 0) });
  }
  return out.sort((a, b) => b._score - a._score || b.id - a.id);
}

/** Closest real word from the shop's own vocabulary (product names and categories) for a misspelt word. */
function closest(word: string, vocab: Map<string, number>): string | null {
  const q = prep(word);
  if (q.n.length < 5 || q.p.length < 4) return null; // short words are too easily "one letter away" from unrelated words
  let best: string | null = null, bestD = 99, bestFreq = 0;
  for (const [w, freq] of vocab) {
    const p = prep(w);
    if (p.n.length < 4) continue;
    const max = q.n.length >= 7 ? 2 : 1;
    const d = Math.min(lev(q.n, p.n, max), q.p.length >= 5 && p.p.length >= 5 ? lev(q.p, p.p, max) : 99);
    if (d <= max && (d < bestD || (d === bestD && freq > bestFreq))) { best = w; bestD = d; bestFreq = freq; }
  }
  return best;
}

/** "Did you mean": rewrites each word that matches nothing in the shop with the closest word that does. null when nothing needs fixing. */
export function didYouMean<T extends SearchDoc>(q: string, items: Indexed<T>[]): string | null {
  const vocab = new Map<string, number>();
  for (const ix of items) for (const w of [...ix.title, ...ix.cat]) vocab.set(w.raw, (vocab.get(w.raw) || 0) + 1);
  let changed = false;
  const fixed = words(q).map((t) => {
    const known = [...vocab.keys()].some((v) => wordScore(prep(t), prep(v)) >= 5) || synonyms(t).length > 0;
    if (known) return t;
    const c = closest(t, vocab);
    if (c) { changed = true; return c; }
    return t;
  });
  return changed ? fixed.join(" ") : null;
}

/** Full search used by the results page and by the suggestion box. */
export function searchItems<T extends SearchDoc>(q: string, items: T[], opts: { typing?: boolean } = {}): SearchResult<T> {
  const ix = items.map(indexDoc);
  const exact = run(q, ix, opts);
  const fix = didYouMean(q, ix);
  if (exact.length) return { hits: exact, mode: "exact", suggestion: fix }; // a suggestion next to real hits = "Did you mean …?"
  if (fix) {
    const fixed = run(fix, ix, opts);
    if (fixed.length) return { hits: fixed, mode: "corrected", suggestion: fix };
  }
  if (opts.typing) return { hits: [], mode: "none", suggestion: fix };
  const some = run(q, ix, { any: true });
  return some.length ? { hits: some, mode: "partial", suggestion: fix } : { hits: [], mode: "none", suggestion: fix };
}
