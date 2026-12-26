// The watch over the sample shop. A clock wakes it every morning, and the first visitor after six quiet hours does too. It reads what the three
// agencies have published since the book was printed, lets code find which listings a new recall touches, and asks the models again only about those.
import { getCache } from "@vercel/functions";
import { sampleProducts } from "../agent/sample.ts";
import { deskWith, pullNews, SOURCES, touched } from "../agent/news.ts";
import { recallBook, sourceOf } from "../agent/book.ts";
import { Runner } from "../agent/runner.ts";
import { toListings } from "../agent/shop.ts";
import { MemoryStore } from "../agent/store.ts";
import type { Source } from "../agent/types.ts";
import { live, paidModel, show } from "./server.ts";
import type { Shown } from "./shown.ts";

export interface Wake { at: string; by: "clock" | "visitor"; counts: Record<Source, number>; silent: Source[]; since: string; touched: { title: string; item: Shown }[] }
const HOUR = 3600_000, KEPT = 14, KEY = "wakes-1";
/** The log of wakes sits in the host's own cache, which may drop it. Then the next wake starts a new one. Nothing about a visitor is in it. */
const cache = () => getCache({ namespace: "still-for-sale" });
const read = async (): Promise<Wake[]> => { try { const x = await cache().get(KEY); return Array.isArray(x) ? x as Wake[] : []; } catch { return []; } };
const shared = globalThis as unknown as { waking?: Promise<Wake[]> };

export async function wakes(clock: boolean): Promise<Wake[]> {
  const log = await read(), age = log[0] ? Date.now() - Date.parse(log[0].at) : Infinity;
  if (age < (clock ? HOUR : 6 * HOUR)) return log;
  // Many visitors at once wait for the same look.
  return (shared.waking ??= look(clock, log).finally(() => { shared.waking = undefined; }));
}
async function look(clock: boolean, log: Wake[]): Promise<Wake[]> {
  const { at, fresh, silent } = await pullNews(), shop = toListings(sampleProducts()), desk = deskWith(fresh), hits = touched(shop, fresh, desk), n = (s: Source) => fresh.filter((r) => sourceOf(r) === s).length;
  const again = hits.length && live() ? await new Runner({ store: new MemoryStore(), finder: desk("cpsc"), desk, model: paidModel("the watch"), space: "watch", turnMs: 25_000, turns: 2 }).run(shop.filter((l) => hits.some((h) => h.listing === l.id)).slice(0, 4)) : [];
  const wake: Wake = { at, by: clock ? "clock" : "visitor", counts: { cpsc: n("cpsc"), nhtsa: n("nhtsa"), fda: n("fda") }, silent, since: SOURCES.map((s) => recallBook(s).to).sort()[0], touched: again.map((c) => ({ title: c.listing.title, item: show(c, fresh.find((r) => r.id === c.verdict.recallId)) })) };
  const next = [wake, ...log].slice(0, KEPT); if (silent.length < SOURCES.length) await cache().set(KEY, next, { ttl: 30 * 24 * 3600 }).catch(() => {}); return next;
}
