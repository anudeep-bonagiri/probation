// Reader: NHTSA, the US road safety agency. Child seats, tires and vehicle equipment. Whole vehicles are left out: a shop's listing is not matched to a car.
// The agency publishes one line for each model in a campaign. Here a campaign becomes one record. Rules only, no model.
import type { Kind, Recall } from "./types.ts";
import { BOT, clean, findCodes } from "./recalls.ts";
import { numbersIn, tireSizes } from "./units.ts";

/** NHTSA's own flat files, rebuilt by the agency every night. */
export const NHTSA_FILES = ["https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip", "https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_PRE_2010.zip"];
/** The same agency's newest campaigns, a page at a time. It has the text but not the table of models and dates. */
const NEWEST = "https://api.nhtsa.gov/recalls?max=100&sort=id&order=desc&offset=";
const KIND: Record<string, Kind> = { C: "seat", T: "tire", E: "equipment" };

/** One line of the flat file. The columns are in RCL.txt beside it. */
interface Row { campaign: string; make: string; model: string; year: string; part: string; maker: string; from: string; to: string; type: string; date: string; text: string; risk: string; remedy: string; size: string; number: string }
export function readRow(line: string): Row | undefined {
  const f = line.split("\t"); if (f.length < 22 || !KIND[f[10]]) return undefined;
  return { campaign: f[1], make: clean(f[2]), model: clean(f[3]), year: f[4], part: clean(f[6]), maker: clean(f[7]), from: f[8], to: f[9], type: f[10], date: f[15], text: clean(f[19]), risk: clean(f[20]), remedy: clean(f[21]), size: clean(f[25]), number: clean(f[26]) };
}
const iso = (d: string) => (/^(19|20)\d{6}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : "");
const uniq = (x: string[]) => [...new Set(x.filter(Boolean))];
/** "SNUGRIDE" and "Snugride" are one name. */
const once = (x: string[]) => { const seen = new Set<string>(); return x.filter((s) => s && !seen.has(s.toLowerCase()) && !!seen.add(s.toLowerCase())); };
/** The notice says itself that its list goes on somewhere else. When the feed's own column has the part numbers, that is the list. */
const ELSEWHERE = /\b(?:refer to|please see|see the|see attached|contact)\b[^.]{0,120}\b(?:models?|sizes?|part numbers?|list|product|date codes?|codes?)\b/i;
const phoneless = (s: string) => s.replace(/\b(?:1-)?\d{3}-\d{3}-\d{4}\b/g, " ");

export function parseCampaign(rows: Row[]): Recall {
  const a = rows[0], kind = KIND[a.type], own = rows.filter((r) => r.year === "9999" || !/^\d{4}$/.test(r.year));
  // For a part sold for cars, the lines name the cars. The part is then named by the maker and the component.
  const names = own.length ? once(own.map((r) => (r.model.toLowerCase().startsWith(r.make.toLowerCase()) ? r.model : `${r.make} ${r.model}`))) : [`${a.maker} ${a.part.split(":").reverse().join(" ").toLowerCase()}`];
  const parts = kind === "equipment" ? uniq(rows.flatMap((r) => r.number.split(/[\s,;/]+/)).filter((n) => /\d/.test(n) && n.length >= 4 && n.length <= 30)).slice(0, 60) : [];
  const sizes = kind === "tire" ? uniq([...tireSizes(a.text), ...rows.flatMap((r) => tireSizes(`${r.size} ${r.model}`))]) : [], listed = kind === "tire" ? [] : uniq([...numbersIn(phoneless(a.text)), ...parts, ...own.flatMap((r) => r.model.split(/[\s,()]+/)).filter((w) => w.length >= 5 && (w.match(/\d/g) ?? []).length >= 3)]);
  const made = new Map<string, { model: string; from: string; to: string }>();
  // Some lines have the two dates the wrong way round. Those say nothing.
  for (const r of rows) { const from = iso(r.from), to = iso(r.to); if (from && to && from <= to) made.set(`${r.model}|${from}|${to}`, { model: r.model, from, to }); }
  const text = [a.text, ...(kind === "tire" && sizes.length && !tireSizes(a.text).length ? [`Sizes: ${uniq(rows.map((r) => r.size)).slice(0, 40).join(", ")}.`] : []), ...(parts.length && !parts.some((p) => a.text.includes(p)) ? [`Part numbers: ${parts.join(", ")}.`] : [])].join(" ");
  return record(a.campaign, kind, iso(a.date), a.maker, names, text, a.risk, a.remedy, { made: [...made.values()].slice(0, 200), numbers: listed, sizes, partial: !parts.length && ELSEWHERE.test(a.text) });
}

function record(campaign: string, kind: Kind, date: string, maker: string, names: string[], text: string, risk: string, remedy: string, units: Pick<Recall, "made" | "numbers" | "sizes" | "partial">): Recall {
  const name = names.join(", ").slice(0, 400);
  return {
    id: campaign, source: "nhtsa", kind, date, url: `https://www.nhtsa.gov/recalls?nhtsaId=${campaign}`, title: `${maker} recalls ${name}`, name, text, sold: "", price: "", hazard: risk, remedy: "", advice: remedy.slice(0, 500),
    codes: [...new Set([...(units.numbers ?? []), ...findCodes(phoneless(text))])].slice(0, 80), upcs: [], colors: [], someUnitsOnly: !/\ball\b[^.]{0,60}\b(?:child|seats|tires|helmets)\b/i.test(text), limits: limit(text), saysAll: false, ...units,
  };
}
/** The sentence that says which ones. */
function limit(text: string): string[] {
  const all = text.split(/(?<=[a-z)0-9]{2}[.!?])\s+(?=[A-Z])/).filter((s) => s.length < 900 && /\b(?:manufactured|produced|made between|built|date codes?|DOT|model numbers?|models?|part numbers?|sizes?|refer to|recall report)\b/i.test(s));
  return [...all.filter((s) => /\d{4}/.test(s)), ...all].slice(0, 1).map((s) => s.trim());
}

/** Reads the lines of a flat file one by one, so a file of 300 MB never becomes one string. */
export function parseFlatFile(file: Buffer, into = new Map<string, Row[]>()): Map<string, Row[]> {
  const utf8 = new TextDecoder("utf-8", { fatal: true }), latin = new TextDecoder("windows-1252");
  for (let at = 0; at < file.length;) {
    let end = file.indexOf(10, at); if (end < 0) end = file.length;
    const bytes = file.subarray(at, end); at = end + 1; let line: string; try { line = utf8.decode(bytes); } catch { line = latin.decode(bytes); }
    const r = readRow(line.replace(/\r$/, "")); if (r) (into.get(r.campaign) ?? into.set(r.campaign, []).get(r.campaign)!).push(r);
  }
  return into;
}

/** The newest campaigns, straight from the agency. Used between two rebuilds of the file. */
export async function newestNhtsa(since: string): Promise<Recall[]> {
  const out: Recall[] = [];
  for (let offset = 0; offset < 500; offset += 100) {
    const res = await fetch(NEWEST + offset, { headers: { "user-agent": BOT }, signal: AbortSignal.timeout(20_000) }); if (!res.ok) throw new Error(`NHTSA answered ${res.status}`);
    const { results } = (await res.json()) as { results: any[] }; if (!results.length) break;
    for (const x of results) { const kind = KIND[x.typeCode], date = String(x.recall573ReceivedDate ?? x.createDate).slice(0, 10); if (kind && date > since) out.push(fromApi(x, kind, date)); }
    if (results.every((x) => String(x.createDate).slice(0, 10) <= since)) break;
  }
  return out;
}
export function fromApi(x: any, kind: Kind, date: string): Recall {
  const text = clean(x.description), maker = clean(x.manufacturerName), what = /\bis recalling (?:certain |all |one )?(.{4,220}?)(?:,? (?:manufactured|produced|with (?:part|model|date)|size|sold|part numbers?|model numbers?)|\. )/i.exec(text)?.[1] ?? clean(x.subject);
  return record(String(x.campaignId), kind, date, maker, [what], text, clean(x.consequence), clean(x.correctiveAction), { made: [], numbers: kind === "tire" ? [] : numbersIn(phoneless(text)), sizes: kind === "tire" ? tireSizes(text) : [], partial: ELSEWHERE.test(text) });
}
