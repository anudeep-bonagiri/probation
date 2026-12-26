// Reader, part one: turns the CPSC recall feed into short records. Rules only, no model.
import type { Recall } from "./types.ts";

const FEED = "https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=";
export const BOT = "StillForSaleBot/0.1 (student project; reads public recall data)";

export const clean = (s: unknown): string => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const COLORS = "black white red blue green yellow pink purple orange brown gray grey beige tan cream gold silver navy teal ivory natural".split(" ");

/** Codes a person could find on a label: "BHC001", "LDW202103", "07/2022". Sizes such as 15.7 or 30-inch are not codes. */
export function findCodes(text: string): string[] {
  const out = new Set<string>();
  const add = (c: string) => {
    const v = c.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
    if (v.length < 4 || v.length > 30 || !/\d/.test(v)) return;
    if (/^(19|20)\d\d$/.test(v) || /^\d+[\d.,]*(-?(inch|inches|in|mm|cm|ml|oz|lb|lbs|mg|volt|v|w|watt|piece|pc|pcs|ft|foot|feet|gallon|quart|year|month|day|drawer|speed|person|mah|psi|btu))s?$/i.test(v)) return;
    if (/^\d{1,3}(,\d{3})+$/.test(v) || /^\d-?(in|pack|way|tier|piece)-?\d?$/i.test(v)) return;
    if (/^(?:1-)?(?:\d{3}-)?\d{3}-\d{4}$/.test(v)) return;
    out.add(v);
  };
  for (const m of text.split(/[^A-Za-z0-9./-]+/)) if (m.length <= 60 && /\d/.test(m) && /[A-Za-z]/.test(m)) for (const c of m.match(/[A-Za-z0-9]+(?:[-./][A-Za-z0-9]+)*/g) ?? []) if (/\d/.test(c) && /[A-Za-z]/.test(c)) add(c);
  for (const m of text.matchAll(/\b(?:model|item|style|sku|serial|batch|lot|upc|part|date code|number|no\.)s?\b[^.;]{0,60}?["\u201c(]?\b(\d[\d-]{3,})/gi)) if (![...out].some((c) => c.includes(m[1]))) add(m[1]);
  for (const m of text.matchAll(/\b(\d{1,2}\/(?:\d{1,2}\/)?\d{4})\b/g)) add(m[1]);
  return [...out].slice(0, 40);
}

const SOME = [
  /\b(?:or|and) (?:higher|lower|later|earlier|above|below|newer|older|prior)\b|\b(?:expir\w*|best by|use by|sell by) dates?\b/i,
  /\bfollowing\b[^.]{0,60}\bserial\b|\bserial (?:numbers?|nos?\.?)\s*(?:\(|:|ranges?\b)/i,
  /\bcertain\b|\bVINs?\b|\bbatch|\blot (?:numbers?|codes?)|\bdate (?:codes?|stamps?)|\bproduction dates?|\bdates? of (?:manufacture|production)/i,
  /\b(?:manufactur|produc|assembl|made|built)\w* (?:dates?\b|(?:between|from|in|on|before|after|prior to|during)(?: the)?(?: \w+ of)? (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|spring|summer|fall|winter|\d))/i,
  /\bserial (?:numbers?|nos?\.?)[^.]{0,90}\b(?:rang\w*|between|from|begin\w*|start\w*|within|through|thru|ending)\b|\bserial number\(?s?\)?(?: or)? range|\bserial (?:break|prefix|code|suffix|range)|\bdates? rang(?:e|ing)\b|\bmodel and serial numbers? (?:within|in|are|listed)/i,
  /\bserial numbers?\b[^.]{0,130}\bare included\b|\bserial numbers? [^.]{0,60}\d[^.]{0,30} (?:to|through|thru) \w*\d/i,
  /\b(?:first|last) (?:\w+ )?(?:digits|numbers|characters)\b[^.]{0,80}\b(?:serial|code|number)/i,
  /\bonly\b[^.]{0,120}\b(?:included|affected|subject|recalled|involved)\b|\b(?:sold|included|involved) only\b|\b(?:not|n't) (?:apply|included|affected|subject|involved|part of (?:this|the) recall)\b/i,
  /\bcodes? ["\u201c]?[\w/-]*\d[\w/-]*["\u201d]? (?:to|through|thru|and later|or later|or earlier)\b|\b(?:purchased|sold) (?:before|after|prior to|between)\b/i,
];

/** The sentences that limit a recall, copied whole. When some hold a number or a date, only those: "2105 or earlier" says more than "on the back". */
function limitsIn(text: string): string[] {
  const all = text.split(/(?<=[.!?])\s+(?=[A-Z"\u201c])/).filter((s) => s.length < 420 && SOME.some((re) => re.test(s))), exact = all.filter((s) => /\d/.test(s.replace(/\b\d+-(?:digit|inch)\b/g, "")));
  return (exact.length ? exact : all).slice(0, 2);
}

/** The notice itself says it covers all of them: "All Rock 'n Play Sleepers are included", "This recall involves all Ninja Foodi OP300". */
const ALL = /\binvolves all\b|\ball\b[^.]{0,80}\bare (?:included|recalled|affected)\b|^all models\b/i;

/** Older notices list several products, or none and only a title: "CPSC, Acme Announce Recall of Toy Robots". */
function productName(raw: any): string {
  const names = [...new Set((raw.Products ?? []).map((p: any) => clean(p.Name)).filter(Boolean))].join(", ");
  return (names || clean(raw.Title).replace(/^.*?\b(?:recalls?|recall of|recalled)\b:?\s*/i, "") || clean(raw.Title)).slice(0, 300);
}

/** Notices from before about 2006 are press releases. Their letterhead, dates and phone numbers end at the dateline "WASHINGTON, D.C. -". */
function body(description: string): string {
  if (!/NEWS from CPSC|FOR IMMEDIATE RELEASE/i.test(description.slice(0, 900))) return description;
  const line = /\bWASHINGTON, ?D\.? ?C\.?\s*[-\u2013\u2014]+\s*/.exec(description), head = /Release #:?\s*\S+\s*/.exec(description), cut = line && line.index < 1800 ? line : head;
  return cut ? description.slice(cut.index + cut[0].length) : description;
}

export function parseRecall(raw: any): Recall {
  const text = body(clean(raw.Description)), some = SOME.some((re) => re.test(text));
  const sale = clean((raw.Retailers ?? []).map((r: any) => r.Name).join(" "));
  const img = (raw.Images ?? [])[0];
  return {
    id: String(raw.RecallNumber),
    date: String(raw.RecallDate).slice(0, 10),
    url: clean(raw.URL),
    title: clean(raw.Title),
    name: productName(raw),
    text,
    sold: sale.match(/\b(?:from|in|between|since|during) [A-Z][a-z]+ (?:\d{1,2}, )?\d{4}(?: (?:through|to|until|and) [A-Z][a-z]+ (?:\d{1,2}, )?\d{4})?/)?.[0] ?? "",
    price: sale.match(/\$[\d,.]*\d(?: (?:and|to) \$[\d,.]*\d)?/)?.[0] ?? "",
    hazard: clean(raw.Hazards?.[0]?.Name),
    remedy: (raw.RemedyOptions ?? []).map((o: any) => clean(o.Option)).filter(Boolean).join(" or "),
    advice: clean(raw.Remedies?.[0]?.Name).slice(0, 500),
    codes: findCodes(text),
    upcs: (raw.ProductUPCs ?? []).map((u: any) => clean(u.UPC).replace(/\D/g, "")).filter((u: string) => u.length >= 11),
    colors: COLORS.filter((c) => new RegExp(`\\b${c}\\b`, "i").test(text)),
    someUnitsOnly: some,
    limits: some ? limitsIn(text) : [],
    saysAll: !some && (ALL.test(text) || ALL.test(productName(raw))),
    photo: img ? clean(img.URL) : undefined,
    photoCaption: img ? clean(img.Caption) : undefined,
  };
}

/** Notices for the same product carry each other's number only in the text, so the list is kept as the agency sends it. */
export async function pullRecalls(since: string): Promise<{ raw: any[]; recalls: Recall[] }> {
  const res = await fetch(FEED + since, { headers: { "user-agent": BOT }, signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`CPSC feed answered ${res.status}`);
  const raw = (await res.json()) as any[];
  return { raw, recalls: raw.map(parseRecall) };
}
