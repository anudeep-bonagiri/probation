// News: recalls published after the book was printed, straight from the three agencies' live feeds, read by the same readers as the book.
// And the watch: which listings does a new recall touch? Code answers that for the whole shop, so only those are asked again.
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { deskWith, recallBook, sourceOf, type Desk } from "./book.ts";
import { codeNames } from "./facts.ts";
import { newestFda } from "./fda.ts";
import { newestNhtsa } from "./nhtsa.ts";
import { pullRecalls } from "./recalls.ts";
import type { Listing, Recall, Source } from "./types.ts";

// Node gives each address a quarter of a second to answer. On a slow line that fails before the agency has said anything.
setDefaultAutoSelectFamilyAttemptTimeout(3000);
export const SOURCES: Source[] = ["cpsc", "nhtsa", "fda"];
export interface News { at: string; fresh: Recall[]; /** An agency that did not answer. The others still count. */ silent: Source[] }

const PULL: Record<Source, (since: string) => Promise<Recall[]>> = { cpsc: async (since) => (await pullRecalls(since)).recalls.filter((r) => r.name && r.text), nhtsa: newestNhtsa, fda: newestFda };
export async function pullNews(sources: Source[] = SOURCES): Promise<News> {
  const got = await Promise.allSettled(sources.map(async (s) => { const { to, finder } = recallBook(s); return (await PULL[s](to)).filter((r) => !finder.byId(r.id)); }));
  return { at: new Date().toISOString(), fresh: got.flatMap((g) => (g.status === "fulfilled" ? g.value : [])), silent: sources.filter((_, i) => got[i].status === "rejected") };
}

export interface Touch { listing: string; recall: string }
/** A new recall touches a listing when it is among the five most like it and code sees the same names on both sides. */
export function touched(listings: Listing[], fresh: Recall[], desk: Desk, hide?: ReadonlySet<string>): Touch[] {
  const isNew = new Set(fresh.map((r) => r.id)), sources = [...new Set(fresh.map(sourceOf))];
  return listings.flatMap((l) => sources.flatMap((s) => desk(s).find(l, 5, hide).filter((c) => isNew.has(c.recall.id) && codeNames(l, c.recall, desk(s).rarity)).slice(0, 1).map((c) => ({ listing: l.id, recall: c.recall.id }))));
}
export { deskWith };

export interface Week { date: string; counts: Record<Source, number>; touched: Touch[] }
/** Plays back the last weeks of the book one publishing day at a time: what came out, and what it touched. No model is asked. */
export function playBack(listings: Listing[], days: number, desk: Desk): { from: string; weeks: Week[] } {
  const books = SOURCES.map((s) => recallBook(s)), end = books.map((b) => b.to).sort().at(-1)!, from = new Date(Date.parse(end) - days * 864e5).toISOString().slice(0, 10);
  const late = books.flatMap((b) => b.recalls.filter((r) => r.date > from)), dates = [...new Set(late.map((r) => r.date))].sort();
  return { from, weeks: dates.map((date) => {
    const fresh = late.filter((r) => r.date === date), hide = new Set(late.filter((r) => r.date > date).map((r) => r.id)), n = (s: Source) => fresh.filter((r) => sourceOf(r) === s).length;
    return { date, counts: { cpsc: n("cpsc"), nhtsa: n("nhtsa"), fda: n("fda") }, touched: touched(listings, fresh, desk, hide) };
  }) };
}
/** Every recall after a day, so a listing can be checked as if it were still that day. */
export const after = (date: string): Set<string> => new Set(SOURCES.flatMap((s) => recallBook(s).recalls.filter((r) => r.date >= date).map((r) => r.id)));
