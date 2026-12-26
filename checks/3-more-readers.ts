// Part 3 is done when the book's NHTSA and FDA records say what the agencies' own live services say. 15 random ones of each, picked by a hash.
// Usage: node checks/3-more-readers.ts      no key needed
import { createHash } from "node:crypto";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { recallBook } from "../agent/book.ts";
import { BOT, clean } from "../agent/recalls.ts";
import { words } from "../agent/words.ts";
import type { Recall } from "../agent/types.ts";
setDefaultAutoSelectFamilyAttemptTimeout(3000);

const need = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
const pick = (all: Recall[]) => all.map((r) => ({ r, h: createHash("sha256").update("live check " + r.id).digest("hex") })).sort((a, b) => a.h.localeCompare(b.h)).slice(0, 15).map((x) => x.r);
const get = async (url: string) => { const res = await fetch(url, { headers: { "user-agent": BOT }, signal: AbortSignal.timeout(30_000) }); if (!res.ok) return undefined; return res.json() as Promise<any>; };
const share = (mine: string, theirs: string) => { const on = new Set(words(theirs)), w = [...new Set(words(mine))]; return w.filter((x) => on.has(x)).length / Math.max(1, w.length); };
const nhtsa = recallBook("nhtsa").recalls, fda = recallBook("fda").recalls;
for (const [name, all] of [["NHTSA", nhtsa], ["FDA", fda]] as const) {
  need(new Set(all.map((r) => r.id)).size === all.length && all.every((r) => r.name && r.text && /^\d{4}-\d\d-\d\d$/.test(r.date)), `${name}: ${all.length} recalls held, each once, each with a product, a text and a date`);
  need(all.every((r) => (r.made ?? []).every((m) => m.from <= m.to) && (r.sizes ?? []).every((s) => s)), `${name}: no date range runs backwards`);
}
let same = 0; for (const r of pick(nhtsa)) {
  const got = await get(`https://api.nhtsa.gov/recalls/campaignNumber?campaignNumber=${r.id}`), theirs = (got?.results ?? []).map((x: any) => clean(`${x.Manufacturer} ${x.Make} ${x.Model} ${x.Summary} ${x.Component}`)).join(" ");
  if (share(`${r.name} ${r.text.split(" Part numbers:")[0].split(" Sizes:")[0]}`, theirs) >= 0.9) same++; else console.log(`     differs: ${r.id}, ${got?.results?.length ?? 0} lines there`); await new Promise((ok) => setTimeout(ok, 400));
}
need(same >= 13, `NHTSA: ${same} of 15 random campaigns say what api.nhtsa.gov says`);
same = 0; for (const r of pick(fda.filter((x) => /^[DFH]-/.test(x.id)))) {
  const got = await get(`https://api.fda.gov/${r.kind}/enforcement.json?search=recall_number:%22${r.id}%22`), x = got?.results?.find((y: any) => String(y.event_id) === r.event), line = clean(`${x?.code_info} ${x?.more_code_info ?? ""}`);
  if (x && share(r.text, `${x.product_description} codes ${line}`) >= 0.95 && (r.lots?.lots ?? []).every((l) => line.toLowerCase().includes(l.toLowerCase()))) same++; else console.log(`     differs: ${r.id}`); await new Promise((ok) => setTimeout(ok, 300));
}
need(same >= 13, `FDA: ${same} of 15 random reports say what api.fda.gov says, every lot letter for letter`);
