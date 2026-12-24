// The sample shop, which is ours, so the agent is allowed to take things down in it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Finder } from "./finder.ts";
import type { Model } from "./model.ts";
import { itemKey, Runner, type Checked, type Event } from "./runner.ts";
import { toListings } from "./shop.ts";
import type { Store } from "./store.ts";
import type { Recall } from "./types.ts";

const load = <T>(file: string): T => JSON.parse(readFileSync(join(process.cwd(), "data", file), "utf8")) as T;
let kept: { recalls: Recall[]; finder: Finder; pulled: string } | undefined;
export function recallBook() {
  if (!kept) { const { recalls, pulled } = load<{ recalls: Recall[]; pulled: string }>("recalls.json"); kept = { recalls, pulled, finder: new Finder(recalls) }; }
  return kept;
}

export const sampleProducts = (): any[] => load<{ products: any[] }>("sample-shop.json").products;

/** What the sample shop answers right now for one visitor: everything except what the agent took down. */
export async function shelf(store: Store, space: string): Promise<any[]> {
  const down = new Set((await store.list(`${space}/shelf`)).map((n) => n.replace(/^down-/, "")));
  return sampleProducts().filter((p) => !down.has(itemKey(String(p.id))));
}

export interface SampleRun { checked: Checked[]; tookDown: string[]; stillThere: string[]; stopped: boolean }

/** Reads the shop, checks each listing, takes down what the gate says to pull, then reads the shop again to be sure it is gone. */
export async function runSample(o: { store: Store; space: string; model: Model; mayAsk?: (role: string) => void; onEvent?: (e: Event) => void; onDone?: (c: Checked) => void; onDown?: (id: string) => void; stop?: () => Promise<boolean> | boolean; atOnce?: number }): Promise<SampleRun> {
  const { store, space } = o, runner = new Runner({ store, space: `${space}/items`, finder: recallBook().finder, model: o.model, mayAsk: o.mayAsk, onEvent: o.onEvent, turnMs: 25_000, atOnce: o.atOnce ?? 4 });
  const listings = toListings(sampleProducts()), tookDown: string[] = [], checked: Checked[] = [];
  let next = 0, stopped = false;
  await Promise.all(Array.from({ length: o.atOnce ?? 4 }, async () => {
    while (next < listings.length && !stopped) {
      const l = listings[next++];
      if (await o.stop?.()) { stopped = true; break; }
      const c = await runner.check(l); checked.push(c);
      if (c.verdict.answer === "pull") { await store.create(`${space}/shelf/down-${itemKey(l.id)}`, { recall: c.verdict.recallId, rule: c.verdict.rule, at: new Date().toISOString() }); tookDown.push(l.id); o.onDown?.(l.id); }
      o.onDone?.(c);
    }
  }));
  const now = new Set((await shelf(store, space)).map((p) => String(p.id)));
  return { checked, tookDown, stillThere: tookDown.filter((id) => now.has(id)), stopped };
}
