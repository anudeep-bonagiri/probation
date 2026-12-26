// Reader: the FDA's enforcement reports, through openFDA. Food, supplements, and medicine sold without a prescription. Rules only, no model.
// openFDA's enforcement data has no cosmetics.
import type { Recall } from "./types.ts";
import { BOT, clean } from "./recalls.ts";
import { lotsIn } from "./units.ts";
import { code } from "./words.ts";

export const FDA_FILES = { food: "https://download.open.fda.gov/food/enforcement/food-enforcement-0001-of-0001.json.zip", drug: "https://download.open.fda.gov/drug/enforcement/drug-enforcement-0001-of-0001.json.zip" };
export type FdaKind = keyof typeof FDA_FILES;
const API = (kind: FdaKind, from: string, to: string) => `https://api.fda.gov/${kind}/enforcement.json?search=report_date:[${from}+TO+${to}]&limit=1000`;

/** Medicine a shop cannot put on a shelf: prescription only, or made for a hospital or a pharmacist. */
const NOT_RETAIL = /\bRx\b|\bprescription\b|\binject|\bvials?\b|\bsyringes?\b|\binfusion\b|\bintravenous\b|\bcompound|\bMDV\b|\bpellets?\b|\bintrathecal\b|\bophth\b|\bIV bags?\b|\bampules?\b|\bhospital\b|\bveterinar/i;
export const forSale = (raw: any, kind: FdaKind): boolean => kind === "food" || !(NOT_RETAIL.test(String(raw.product_description)) || (raw.openfda?.product_type ?? []).includes("HUMAN PRESCRIPTION DRUG"));

const iso = (d: unknown) => { const s = String(d ?? ""); return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : ""; };
/** The description runs on into weights, addresses and ingredients. The product's name is what comes before them. */
const nameOf = (s: string) => { const cut = s.search(/[;,(]?\s*\b(?:net\.? wt|net weight|upc|ndc|distributed by|dist\.? by|manufactured (?:by|for)|mfg|ingredients?|packaged in|packed in|item (?:number|no|#)|product of|keep refrigerated|sold in|contains)\b/i); return (cut > 8 ? s.slice(0, cut) : s).replace(/[\s,;:.-]+$/, "").slice(0, 200); };
/** Barcodes are printed with spaces and dashes: "UPC 0 70852 54400 7". */
export const barcodes = (s: string): string[] => [...new Set([...s.matchAll(/(?<![\d.])\d(?:[ -]?\d){10,13}(?![\d.])/g)].map((m) => m[0].replace(/\D/g, "")).filter((d) => d.length >= 11 && d.length <= 14))].slice(0, 20);

export function parseEnforcement(raw: any, kind: FdaKind): Recall {
  const about = clean(raw.product_description), line = clean([raw.code_info, raw.more_code_info].filter(Boolean).join(" ")), firm = clean(raw.recalling_firm), name = nameOf(about), lots = lotsIn(line.slice(0, 8000));
  const text = `${about.slice(0, 1500)}${line ? ` Codes: ${line.slice(0, 1500)}` : ""}`;
  // A few reports have no number of their own yet. The event's number and the product stand in for it.
  const id = /^[A-Z]{1,2}-?\d/.test(String(raw.recall_number)) ? String(raw.recall_number) : `E${raw.event_id}-${code(about).slice(0, 24)}`;
  return {
    id, source: "fda", kind, event: String(raw.event_id ?? ""), date: iso(raw.report_date), url: `https://www.accessdata.fda.gov/scripts/ires/?Event=${encodeURIComponent(String(raw.event_id ?? ""))}`,
    title: `${firm} recalls ${name}`, name, text, sold: "", price: "", hazard: clean(raw.reason_for_recall).slice(0, 400), remedy: "", advice: "",
    codes: lots.lots.slice(0, 40), upcs: [...new Set([...barcodes(about), ...[...line.matchAll(/\b(?:UPC|GTIN|EAN)[^;]{0,60}/gi)].flatMap((m) => barcodes(m[0]))])].slice(0, 20), colors: [], someUnitsOnly: !lots.all, limits: lots.all ? [] : [line.slice(0, 300)], saysAll: lots.all, lots: { ...lots, lots: lots.lots.slice(0, 1500) },
  };
}

const get = async (url: string) => { const res = await fetch(url, { headers: { "user-agent": BOT }, signal: AbortSignal.timeout(20_000) }); if (res.status === 404) return []; if (!res.ok) throw new Error(`openFDA answered ${res.status}`); return ((await res.json()) as { results: any[] }).results; };
/** What the FDA has published after a day. Its own word for "nothing" is 404. */
export async function newestFda(since: string, today = new Date().toISOString().slice(0, 10)): Promise<Recall[]> {
  const from = new Date(Date.parse(since) + 864e5).toISOString().slice(0, 10); if (from > today) return [];
  const all = await Promise.all((["food", "drug"] as const).map(async (kind) => (await get(API(kind, from.replaceAll("-", ""), today.replaceAll("-", "")))).filter((r) => forSale(r, kind)).map((r) => parseEnforcement(r, kind))));
  return all.flat().filter((r) => r.name && r.id);
}
