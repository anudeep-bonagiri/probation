// Which units of a product does a recall cover? The notices say it with dates, week codes, lot numbers, model numbers and tire sizes.
// Rules read them here, on both sides, and compare them. No model is asked. When a rule cannot be sure it says so, and a person looks.
import type { Kind, Listing, Question, Recall, Told } from "./types.ts";
import { code } from "./words.ts";

/** A stretch of days, "2016-07-01" to "2016-10-31". An empty end is open. `words` is the piece of text it was read from. */
export interface Span { from: string; to: string; words: string }
interface Day extends Span { at: number; end: number }

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), MON = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const two = (n: number) => String(n).padStart(2, "0"), year = (y: string) => (y.length === 4 ? Number(y) : 2000 + Number(y));
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const real = (y: number, m: number, d = 1) => y >= 1950 && y <= 2060 && m >= 1 && m <= 12 && d >= 1 && d <= lastDay(y, m);
const day = (y: number, m: number, d: number) => (real(y, m, d) ? { from: `${y}-${two(m)}-${two(d)}`, to: `${y}-${two(m)}-${two(d)}` } : undefined);
const month = (y: number, m: number) => (real(y, m) ? { from: `${y}-${two(m)}-01`, to: `${y}-${two(m)}-${two(lastDay(y, m))}` } : undefined);
/** Monday to Sunday of a numbered week, the way a DOT code or a date stamp gives it. */
export function week(w: number, y: number): { from: string; to: string } | undefined {
  if (w < 1 || w > 53 || y < 1990 || y > 2060) return undefined;
  const jan4 = Date.UTC(y, 0, 4), monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5, iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { from: iso(monday), to: iso(monday + 6 * 864e5) };
}

type Form = [RegExp, (m: RegExpExecArray) => { from: string; to: string } | undefined];
const FORMS: Form[] = [
  [new RegExp(`\\b${MON}[\\s./-]*(\\d{1,2})(?:st|nd|rd|th)?[\\s,./-]+(\\d{4}|\\d{2})(?!\\d)`, "gi"), (m) => day(year(m[3]), MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]))],
  [new RegExp(`(?<![\\d/])(\\d{1,2})[\\s./-]*${MON}[\\s,./-]*(\\d{4}|\\d{2})(?!\\d)`, "gi"), (m) => day(year(m[3]), MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]))],
  [new RegExp(`\\b${MON}[\\s.,/-]*'?(\\d{4}|\\d{2})(?!\\d)`, "gi"), (m) => month(year(m[2]), MONTHS.indexOf(m[1].toLowerCase()) + 1)],
  [/(?<![\d/.-])(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?![\d/-])/g, (m) => day(Number(m[1]), Number(m[2]), Number(m[3]))],
  [/(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/-])/g, (m) => day(year(m[4]), Number(m[1]), Number(m[3])) ?? day(year(m[4]), Number(m[3]), Number(m[1]))],
  [/(?<![\d/.-])(\d{4})[/-](\d{1,2})(?![\d/-])/g, (m) => month(Number(m[1]), Number(m[2]))],
  [/(?<![\d/.-])(\d{1,2})[/-](\d{4})(?![\d/-])/g, (m) => month(Number(m[2]), Number(m[1]))],
  // "exp 07/28" is July 2028. Without a word like that in front, "11/22" is anyone's guess and is left alone.
  [/(?<=\b(?:exp\w*|best by|bb|use by|best before|sell by|date)[\s.:#]{0,4})(\d{1,2})[/-](\d{2})(?![\d/-])/gi, (m) => month(year(m[2]), Number(m[1]))],
];

/** "January 24 through May 29, 2010" and "March and April 2012" say the year once. Each date gets its own. */
const spread = (t: string) => t.replace(new RegExp(`\\b(${MON}(?:\\s+\\d{1,2})?)(,?\\s+(?:through|thru|to|and|until|-|\u2013)\\s+)(${MON}(?:\\s+\\d{1,2})?,?\\s+(\\d{4}))\\b`, "gi"), (_, a, _m, join, b, _n, y) => `${a}, ${y}${join}${b}`);

/** Every date in a text, in order. */
export function days(raw: string): Day[] {
  const t = spread(raw), out: Day[] = [];
  for (const [re, read] of FORMS) for (const m of t.matchAll(re)) {
    const at = m.index, end = at + m[0].length; if (out.some((d) => at < d.end && end > d.at)) continue;
    const got = read(m); if (got) out.push({ ...got, words: m[0].trim(), at, end });
  }
  return out.sort((a, b) => a.at - b.at);
}

const JOIN = /^\s*,?\s*(?:through|thru|to|until|till|and|up to|-|\u2013|\u2014)\s*(?:and including)?\s*(?:date codes?|weeks?|dot)?\s*$/i;
const UNTIL = /(?:\b(?:before|prior to|through|thru|until|up to|on or before|earlier than|no later than)(?: and including)?|<=?)\s*$/i, SINCE = /\b(?:after|since|later than|starting|beginning|from)\s*$/i;
const OR_EARLIER = /^\W{0,3}(?:\([^)]{0,30}\)\W{0,2})?(?:(?:and|or)\s+(?:any\s+|all\s+)?(?:earlier|before|prior|older|below|lower)|and any earlier)\b/i, OR_LATER = /^\W{0,3}(?:and|or)\s+(?:later|after|newer|beyond|above|higher)\b/i;

/** Joins dates that belong together: "A through B", "before A", "A and earlier". A lone date stands for itself. */
export function spans(raw: string, found: (t: string) => Day[] = days): Span[] {
  const t = spread(raw), all = found(raw), out: Span[] = [];
  for (let i = 0; i < all.length; i++) {
    const a = all[i], b = all[i + 1], before = t.slice(Math.max(0, a.at - 34), a.at), after = t.slice(a.end, a.end + 40), gap = b ? t.slice(a.end, b.at) : "";
    const and = /^\s*,?\s*and\s*$/i.test(gap);
    if (b && JOIN.test(gap) && (!and || /\bbetween\s*$/i.test(before)) && a.from <= b.to) { out.push({ from: a.from, to: b.to, words: t.slice(a.at, b.end) }); i++; }
    else if (UNTIL.test(before) || OR_EARLIER.test(after)) out.push({ from: "", to: a.to, words: `${UNTIL.exec(before)?.[0].trim() ?? ""} ${t.slice(a.at, a.end)}${OR_EARLIER.exec(after)?.[0] ?? ""}`.trim() });
    else if ((SINCE.test(before) && !/\bfrom\s*$/i.test(before)) || OR_LATER.test(after)) out.push({ from: a.from, to: "", words: `${SINCE.exec(before)?.[0].trim() ?? ""} ${t.slice(a.at, a.end)}${OR_LATER.exec(after)?.[0] ?? ""}`.trim() });
    else out.push({ from: a.from, to: a.to, words: a.words });
  }
  return out;
}

/** Four digits that name a week. A tire says week then year ("4124"). Most other stamps say year then week ("2105"). */
const weeksIn = (yearFirst: boolean) => (raw: string): Day[] => [...spread(raw).matchAll(/(?<![\d/.-]|\bof )(\d{2})(\d{2})(?![\d/-]|\.\d)/g)].flatMap((m) => {
  const w = yearFirst ? week(Number(m[2]), 2000 + Number(m[1])) : week(Number(m[1]), 2000 + Number(m[2])); return w ? [{ ...w, words: m[0], at: m.index, end: m.index + 4 }] : [];
});
/** The week codes of a tire notice, taken only from what follows "date code", "DOT" or "week". The plant code in "A33TKWUY 0818" is dropped. */
const CODES = /\b(?:date codes?|DOT(?: (?:date|serial))?(?: codes?| numbers?)?|weeks?)\b[^.;]{0,140}/gi;
export const dotSpans = (text: string): Span[] => [...text.matchAll(CODES)].flatMap((m) => spans(m[0].replace(/\b(?=[A-Z0-9 ]*[A-Z])[A-Z0-9]{4,9}\s+(?=\d{4}\b)/g, "").replace(/\b(\d{4})\s?[-\u2013]\s?(\d{4})\b/g, "$1 to $2"), weeksIn(false)));

const MADE = /\b(?:manufactur\w*|made|produc\w*|built|assembled|mfg|mfd|dom|date codes?|date stamps?)\b/i;
/** When the units were made, as the notice's own sentences say it. */
export function madeSpans(r: Pick<Recall, "text" | "kind">): Span[] {
  if (r.kind === "tire") { const dot = dotSpans(r.text); if (dot.length) return dot; }
  if (/\bYYWW\b/.test(r.text)) return r.text.split(/(?<=[.!?])\s+/).filter((s) => /\bdate stamps?\b/i.test(s) && !/\bformat\b/i.test(s)).flatMap((s) => spans(s.replace(/\bsupplier number \d+/gi, " "), weeksIn(true)));
  return r.text.split(/(?<=[a-z)0-9]{2}[.!?])\s+(?=[A-Z])/).filter((s) => MADE.test(s) && !/\b(?:mailed|sold only|letters?)\b/i.test(s)).flatMap((s) => spans(s.slice(Math.max(0, s.search(MADE) - 60))));
}

/** One span against many. Outside all of them is out. Inside one of them is in when they all belong to one product, otherwise it must be inside every one. */
export function place(own: { from: string; to: string }, all: { from: string; to: string }[], one = true): "in" | "out" | "unsure" {
  const inside = (s: { from: string; to: string }) => (!s.from || own.from >= s.from) && (!s.to || own.to <= s.to), outside = (s: { from: string; to: string }) => (!!s.from && own.to < s.from) || (!!s.to && own.from > s.to);
  return (one ? all.some(inside) : all.every(inside)) ? "in" : all.every(outside) ? "out" : "unsure";
}

const SIZE = /\b((?:LT|ST|P)?\s?\d{3})\s?\/\s?(\d{2,3})\s?-?\s?(?:Z?R|B|D|-|\/)?F?\s?-?(\d{2}(?:\.5)?)(?!\d)|\b(\d{2}(?:\.\d{1,2})?)\s?[xX]\s?(\d{1,2}(?:\.\d{1,2})?)\s?-?R?-?\s?(\d{2}(?:\.5)?)(?!\d)|\b(\d{1,2}(?:\.\d{2})?)R(\d{2}(?:\.5)?)\b/g;
const plainSize = (s: string) => { const m = [...s.matchAll(SIZE)][0]; return m ? m.slice(1).filter(Boolean).join("/").replace(/\s/g, "").replace(/^(?:LT|ST|P)/i, "") : ""; };
/** The tire sizes in a text, as written, each once: "LT285/75R16" and "285 / 75 R 16" are one size. */
export const tireSizes = (t: string): string[] => { const seen = new Set<string>(); return [...t.matchAll(SIZE)].map((m) => m[0].trim()).filter((s) => !seen.has(plainSize(s)) && !!seen.add(plainSize(s))); };

const NUMBERED = /\b(?:p\/n(?:os?|s)?\.?|models?|part|item|style|catalog|sku|product)(?:\s+(?:numbers?|nos?\.?|codes?|#s?|prefix\w*))?(?:\s*\([^)]{0,24}\))?\s*(?:is|are|include|:|#)?\s*/gi;
/** The model or part numbers a notice lists: "model numbers 1910130, 1923980 and 1926539", "models E9LU65M, E9LU65P". */
export function numbersIn(text: string): string[] {
  const out = new Set<string>(), flat = text.replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, " ");
  for (const m of flat.matchAll(NUMBERED)) {
    let rest = flat.slice(m.index + m[0].length, m.index + m[0].length + 1600);
    const stop = rest.search(/\b(?:manufactured|made|produced|built|sold|with dates?|between|in sizes?|sizes?|equipped|that|which|designed|may|FMVSS)\b|\.\s+[A-Z][a-z]|;/); if (stop >= 0) rest = rest.slice(0, stop);
    for (const w of rest.match(/[A-Za-z0-9][A-Za-z0-9./-]*[A-Za-z0-9]/g) ?? []) if (/\d/.test(w) && code(w).length >= 4 && !/^(?:19|20)\d\d(?:-(?:19|20)?\d\d)?$/.test(w) && !/^\d+-?(?:in|to|way|point|inch|ton|volt|lbs?|mm|cm|pack|piece)\b/i.test(w)) out.add(w);
  }
  return [...out].slice(0, 400);
}

/** What the lot line of an FDA notice says. */
export interface Lots { all: boolean; lots: string[]; ranges: { head: string; lo: number; hi: number; wide: number }[]; best: Span[]; open: boolean }
const NOT_A_LOT = /^(?:\d+\.\d+|\d{1,2}\/\d{2}|wt\.?\d*|\d+(?:st|nd|rd|th|-?(?:oz|ozs|g|kg|mg|ml|l|lb|lbs|ct|count|pk|pack|packs|case|cases|digit|digits|day|days|month|months|fl|gal|x))|\d{1,2}|(?:19|20)\d\d)$/i;
export function lotsIn(line: string): Lots {
  const open = /\betc\b|\bmultiple\b|\bvarious\b|\band others\b|\bincluding but not\b|\bsee attach/i.test(line) || line.length >= 8000;
  // Barcodes and catalog numbers name the product, not the batch.
  const t = line.replace(/\b(?:item|style|product|catalog|cat|ref|sku)s?\.?\s*(?:codes?|numbers?|nos?\.?|#s?)\s*[:#]*\s*[A-Z0-9-]*\d[A-Z0-9-]*/gi, " ").replace(/\blot[-#]?(?=[A-Z]*\d)/gi, "lot ").replace(/\b(?:UPC|GTIN|EAN|NDC|SKU|SCC|bar ?code)s?\b(?:\s*(?:codes?|numbers?|nos?\.?))?\s*[#:]*\s*\d[\d\s-]{6,17}\d/gi, " ").replace(/\b\d[\d ]{9,15}\d\b/g, (x) => (x.replace(/\D/g, "").length >= 12 ? " " : x));
  // The day a thing was sold or shipped is not printed on it.
  const ship = /\b(?:sold|sale|purchas\w*|distribut\w*|ship\w*|deliver\w*|received)\b[^.;:]{0,60}$/i, found = days(t), told = spread(t), best = spans(t).filter((b) => { const at = told.indexOf(b.words); return at < 0 || !ship.test(told.slice(Math.max(0, at - 70), at)); }), rest = [...found].reverse().reduce((s, d) => s.slice(0, d.at) + " | ".padEnd(d.end - d.at) + s.slice(d.end), spread(t));
  // "Z324-Z350" is a run of lots, "072010-22" is one lot.
  const codes = rest.replace(/\b([A-Z]{0,4})(\d{3,})-\1(\d{3,})\b/gi, (x, _h, a, b) => (a.length === b.length && Number(a) < Number(b) && Number(b) - Number(a) < 2000 ? x.replace("-", " to ") : x));
  const lots: string[] = [], ranges: Lots["ranges"] = [], words = [...codes.matchAll(/[A-Za-z0-9][A-Za-z0-9./+-]*[A-Za-z0-9]|\d/g)].map((m) => ({ w: m[0], at: m.index, end: m.index + m[0].length })).filter((x) => /\d/.test(x.w) && !NOT_A_LOT.test(x.w) && code(x.w).length >= 3);
  // A line of the store's own item numbers names products, not batches.
  if (/\bSKUs?\b/i.test(line) && !/\b(?:lots?|batch\w*|codes?)\b/i.test(line)) words.length = 0;
  for (let i = 0; i < words.length; i++) {
    const a = words[i], b = words[i + 1], split = (s: string) => /^(.*?)(\d+)$/.exec(code(s));
    const p = split(a.w), q = b && split(b.w);
    if (b && p && q && p[1] === q[1] && p[2].length === q[2].length && Number(p[2]) < Number(q[2]) && /^\s*(?:through|thru|to|-|\u2013)\s*$/i.test(codes.slice(a.end, b.at))) { ranges.push({ head: p[1], lo: Number(p[2]), hi: Number(q[2]), wide: p[2].length }); i++; }
    else lots.push(a.w);
  }
  const limited = /\b(?:up to|prior to|before|through|thru)\s+(?:and including\s+)?(?:lots?\s*)?[#:]?\s*[A-Z-]{0,4}\d|\b(?:or|and) (?:lower|higher|earlier|later)\b/i.test(rest);
  const nothing = !lots.length && !ranges.length && !best.length;
  return { all: nothing && !found.length && !/\d/.test(rest), lots: [...new Set(lots)], ranges, best, open: open || (limited && !!lots.length) };
}
/** Does a printed code belong to the list? A pack often prints more around the lot number, so a listed lot inside it counts. */
function inLots(printed: string, l: Lots): "in" | "out" | "unsure" {
  const c = code(printed), all = l.lots.map(code); if (!c) return "unsure";
  if (all.includes(c) || all.some((x) => x.length >= 5 && c.includes(x))) return "in";
  const p = /^(.*?)(\d+)$/.exec(c); if (p && l.ranges.some((r) => r.head === p[1] && r.wide === p[2].length && Number(p[2]) >= r.lo && Number(p[2]) <= r.hi)) return "in";
  return l.open || all.some((x) => c.length >= 3 && x.includes(c)) || (!all.length && !l.ranges.length) ? "unsure" : "out";
}

/** One date from a few words that are known to be a date: "06/13" is June 2013 here, and "09152021" is a day. */
const oneDate = (s: string): Span | undefined => days(`date ${s.trim()}`)[0] ?? days(s.replace(/\b(\d{2})(\d{2})((?:19|20)\d{2})\b/, "$1/$2/$3").replace(/\b((?:19|20)\d{2})(\d{2})(\d{2})\b/, "$1-$2-$3"))[0];
const wholeYear = (s: string): Span | undefined => { const y = /\b(?:19[5-9]\d|20[0-5]\d)\b/.exec(s)?.[0]; return y ? { from: `${y}-01-01`, to: `${y}-12-31`, words: y } : undefined; };
/** What the item in hand says about itself, plus what a person has read off it. Told beats listed. */
export interface Own { made?: Span; best?: Span; lots: string[]; model: string[]; sizes: string[]; misread?: Question["fact"] }
export function ownUnits(l: Listing, kind: Kind | undefined, told: Told = {}, stamps = false, label: Told = {}): Own {
  const t = `${l.title}. ${l.text}`, out: Own = { lots: [], model: [], sizes: tireSizes(t) }, weeks = kind === "tire" ? weeksIn(false) : weeksIn(true);
  const near = (word: RegExp) => { for (const m of t.matchAll(word)) { const d = days(t.slice(m.index, m.index + m[0].length + 40))[0]; if (d) return d; } return undefined; };
  if (kind === "tire") { const dot = [...t.matchAll(/\b(?:DOT|date code|week code|code)\b[^;,\n]{0,34}?(?<![\d/])(\d{4})(?![\d/])/gi)][0], w = dot && weeks(dot[1])[0]; if (w) out.made = { ...w, words: dot[1] }; }
  out.made ??= near(/\b(?:manufactur\w*|made|mfg|mfd|dom|built|produced|production|dated?(?= (?:on|code|stamp|reads|says)))\b(?:[ :.]*(?:date|on|in|of|the|a|label|box|says|reads|sticker|stamp|code|is|was)\b){0,5}[ :.]*/gi);
  out.best = near(/\b(?:exp\w*|best(?: if used)? (?:by|before)|bb|use by|sell by|freeze by|enjoy by)\b(?:[ :.]*(?:date|on|in|of|is)\b){0,3}[ :.]*/gi);
  for (const m of t.matchAll(/\b(?:lot|batch)(?:\s*(?:number|no\.?|code|#))?\s*[:#]?\s*([A-Z0-9][A-Z0-9./+-]*(?: \d[A-Z0-9-]*)?)/gi)) if (/\d/.test(m[1])) out.lots.push(m[1]);
  // A number the seller calls the model or part number. "Model 2015" is a year, not a number to compare.
  for (const m of t.matchAll(/\b(?:model|part|item|style|p\/n)\s*(?:numbers?|nos?\.?|#)?\s*(?:is|:|#)?\s*([A-Z0-9][A-Z0-9./-]*\d[A-Z0-9./-]*)/gi)) if ((m[1].match(/\d/g) ?? []).length >= 3 && !/^(?:19|20)\d\d$/.test(m[1])) out.model.push(m[1].replace(/[./-]+$/, ""));
  // What the planner pointed at in the listing. The words are really there; the rules above only read the plain cases.
  if (label.made) { const d = (kind === "tire" ? weeks(label.made.trim().slice(-4))[0] : undefined) ?? oneDate(label.made) ?? wholeYear(label.made); if (d) out.made = d; }
  if (label.best) { const d = oneDate(label.best); if (d) out.best = d; }
  if (label.lot && /\d/.test(label.lot)) out.lots = [label.lot, ...out.lots]; if (label.model && /\d/.test(label.model)) out.model = [label.model, ...out.model]; if (label.size) { const s = tireSizes(label.size); if (s.length) out.sizes = s; }
  if (told.made) { const w = kind === "tire" || stamps ? weeks(told.made.trim().slice(kind === "tire" ? -4 : 0))[0] : undefined, d = w ?? oneDate(told.made) ?? wholeYear(told.made); if (d) out.made = d; else out.misread = "made"; }
  if (told.best) { const d = oneDate(told.best); if (d) out.best = d; else out.misread = "best"; }
  if (told.lot) { if (/\d/.test(told.lot)) { out.lots = [told.lot]; const d = days(told.lot)[0]; if (d) out.best ??= d; } else out.misread = "lot"; }
  if (told.model) { if (/[a-z0-9]{3}/i.test(told.model)) out.model = [told.model]; else out.misread = "model"; }
  if (told.size) { const s = tireSizes(told.size); if (s.length) out.sizes = s; else out.misread = "size"; }
  return out;
}

export interface Judged {
  /** in: this very unit is recalled. out: proven not to be. ask: one fact is missing. unsure: the notice or the item says too little. all: the notice names no limit. */
  state: "in" | "out" | "ask" | "unsure" | "all";
  /** What settled it, in words from each side. */
  proof: { kind: "made" | "lot" | "best" | "model" | "size"; listing_words: string; recall_words: string }[];
  ask?: Question;
}
const ASK: Record<Question["fact"], (k?: Kind) => string> = {
  model: () => "What model number is on the label?", size: () => "What size is on the sidewall?", lot: () => "What lot number is printed on the pack?", best: () => "What date is printed on the pack?",
  made: (k) => (k === "tire" ? "What are the last four digits of the DOT number on the sidewall?" : "What date was it made? It is on the label."),
};
const short = (s: string) => (s.length > 90 ? `${s.slice(0, 90).replace(/\s\S*$/, "")} ...` : s);

/** Compares one item with the units one recall covers. Each check says in, out, unsure, or that the item has not told us yet. */
export function judge(l: Listing, r: Recall, told: Told = {}, label: Told = {}): Judged {
  const stamps = /\bYYWW\b/.test(r.text), own = ownUnits(l, r.kind, told, stamps, label), proof: (Judged["proof"][number] & { state: string })[] = [], states: string[] = []; let missing: Question["fact"] | undefined;
  const add = (kind: Judged["proof"][number]["kind"], state: string, mine: string, theirs: string) => { states.push(state); proof.push({ kind, listing_words: short(mine), recall_words: short(theirs), state }); };
  if (r.lots) {
    const L = r.lots, listed = L.lots.length + L.ranges.length > 0; if (L.all) return { state: "all", proof: [] };
    // "Bag clip code 17721B": a listed lot counts wherever the listing prints it.
    const seen = `${l.title} ${l.text}`.split(/[\s,;:()]+/).find((w) => (w.match(/\d/g) ?? []).length >= 3 && L.lots.some((x) => code(x) === code(w))); if (seen && !told.lot) own.lots.unshift(seen);
    // "Date on lid 09152021" can be the very thing the notice lists as a run of codes.
    if (!told.lot) for (const x of [label.best, label.made]) if (x && inLots(x, L) === "in") own.lots.unshift(x);
    if (listed && own.lots.length) { const got = own.lots.map((x) => inLots(x, L)), i = got.indexOf("in"), all = L.lots.slice(0, 4).join(", ") || L.ranges.slice(0, 2).map((x) => `${x.head}${x.lo} to ${x.head}${x.hi}`).join(", "); add("lot", i >= 0 ? "in" : got.every((x) => x === "out") ? "out" : "unsure", own.lots[Math.max(i, 0)], i >= 0 ? L.lots.find((x) => code(own.lots[i]).includes(code(x))) ?? all : all); }
    else if (L.best.length && own.best) {
      const where = L.best.map((s) => place(own.best!, [s])), hit = where.indexOf("in"), out = where.every((x) => x === "out") && !L.open;
      if (out) add("best", "out", own.best.words, L.best.slice(0, 3).map((s) => s.words).join(", ")); else if (hit >= 0 && !listed) add("best", "in", own.best.words, L.best[hit].words); else if (listed) missing = "lot"; else states.push("unsure");
    } else if (listed || L.best.length) missing = listed ? "lot" : "best"; else states.push("unsure");
  } else {
    const mine = [...own.model, ...l.codes, ...(`${l.title} ${l.text}`.match(/[A-Za-z0-9][A-Za-z0-9./-]{2,}/g) ?? [])], known = new Map((r.numbers ?? []).map((n) => [code(n).replace(/x{2,}$/, ""), n]));
    if (r.kind === "tire") { const sizes = r.sizes ?? []; if (sizes.length) { if (!own.sizes.length) missing = "size"; else { const same = (a: string) => sizes.find((b) => plainSize(a) === plainSize(b)), hit = own.sizes.find(same); add("size", hit ? "in" : r.partial ? "unsure" : "out", hit ?? own.sizes[0], hit ? same(hit)! : sizes.slice(0, 4).join(", ")); } } }
    else if (known.size) {
      // "R120" is a name with a number in it. A model number has the length or the pattern of the ones in the notice.
      const like = (c: string) => code(c).replace(/\d/g, "9").replace(/[a-z]/g, "a"), forms = new Set([...known.keys()].map(like)); own.model = told.model ? own.model : own.model.filter((c) => (c.match(/\d/g) ?? []).length >= 3 && (forms.has(like(c)) || code(c).length >= 5));
      const hit = mine.find((c) => known.has(code(c)) && /\d/.test(c)), near = own.model.some((c) => [...known.keys()].some((k) => k.includes(code(c)) || code(c).includes(k)));
      if (hit) add("model", "in", hit, known.get(code(hit))!); else if (own.model.length) add("model", near || r.partial ? "unsure" : "out", own.model[0], (r.numbers ?? []).slice(0, 4).join(", ")); else missing = "model";
    }
    // A campaign can give each model its own dates. Only the rows that name this one count, or all of them when none does.
    const said = ` ${`${l.title} ${l.text}`.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `, rows = r.made ?? [], ours = rows.filter((x) => x.model && x.model.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").every((w) => said.includes(` ${w} `)));
    const feed = (ours.length ? ours : rows).map((x) => ({ from: x.from, to: x.to, words: `${x.from} to ${x.to}` })), text = madeSpans(r), names = new Set(rows.map((x) => x.model)).size;
    if (feed.length + text.length) {
      if (!own.made) missing ??= "made"; else {
        // The feed's own fields and the notice's sentence should agree. When one says in and the other says out, a person decides.
        const a = text.length ? place(own.made, text, text.length === 1 || (names <= 1 && !(known.size > 1 && text.length <= known.size))) : undefined, b = feed.length ? place(own.made, feed, ours.length > 0 || names <= 1) : undefined, both = [a, b].filter(Boolean);
        add("made", both.includes("in") && !both.includes("out") ? "in" : both.every((x) => x === "out") ? "out" : "unsure", own.made.words, (text[0] ?? feed[0]).words);
      }
    }
  }
  // Whatever the notice leaves open, a thing made after the recall was filed is not part of it.
  if (r.source === "nhtsa" && own.made && own.made.from > r.date) { states.push("out"); proof.push({ kind: "made", listing_words: own.made.words, recall_words: `filed ${r.date}`, state: "out" }); }
  const state = states.includes("out") ? "out" : states.includes("unsure") ? "unsure" : missing ? "ask" : states.includes("in") ? "in" : "unsure";
  return { state, proof: proof.filter((p) => p.state === (state === "out" ? "out" : "in")).map(({ state: _, ...p }) => p), ...(missing && state === "ask" ? { ask: { fact: missing, words: ASK[missing](r.kind), ...(own.misread === missing || (own.misread && told[missing]) ? { misread: true } : {}) } } : {}) };
}
