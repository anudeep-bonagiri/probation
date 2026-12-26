// The recall book: every recall on file, ready to search. Three agencies, one shape. Each agency's part is loaded when somebody first needs it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { Finder } from "./finder.ts";
import type { Recall, Source } from "./types.ts";

export interface Book { recalls: Recall[]; finder: Finder; pulled: string; from: string; to: string }
const FILE: Record<Source, string> = { cpsc: "recalls.json.gz", nhtsa: "nhtsa.json.gz", fda: "fda.json.gz" }, kept = new Map<Source, Book>();
export const AGENCY: Record<Source, string> = { cpsc: "CPSC", nhtsa: "NHTSA", fda: "FDA" };
export const sourceOf = (r: Pick<Recall, "source">): Source => r.source ?? "cpsc";

export function recallBook(source: Source = "cpsc"): Book {
  let b = kept.get(source);
  if (!b) {
    const { recalls, pulled, from, to } = JSON.parse(gunzipSync(readFileSync(join(process.cwd(), "data", FILE[source]))).toString("utf8")) as Omit<Book, "finder">;
    kept.set(source, (b = { recalls, pulled, from, to, finder: new Finder(recalls) }));
  }
  return b;
}
/** Where the agent looks things up. A small one can be handed in for tests. */
export type Desk = (source: Source) => Finder;
export const desk: Desk = (source) => recallBook(source).finder;
/** The three kinds of number never look alike: "26138", "26C006000", "F-0123-2026". */
export const sourceOfId = (id: string): Source => (/^\d\d[A-Z]\d/.test(id) ? "nhtsa" : /^[A-Z]/.test(id) ? "fda" : "cpsc");
/** The same desk with newer recalls added. The search is built again only for the agencies that have news. */
export function deskWith(fresh: Recall[]): Desk {
  const more = new Map<Source, Finder>();
  for (const source of new Set(fresh.map(sourceOf))) { const { recalls, finder } = recallBook(source), add = fresh.filter((r) => sourceOf(r) === source && !finder.byId(r.id)); if (add.length) more.set(source, new Finder([...recalls, ...add])); }
  return (source) => more.get(source) ?? recallBook(source).finder;
}
