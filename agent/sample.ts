// The sample shop, which is ours, so the agent is allowed to take things down in it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recallBook } from "./book.ts";
import type { Model } from "./model.ts";
import { itemKey, Runner, type Checked } from "./runner.ts";
import { toListings } from "./shop.ts";
import type { Store } from "./store.ts";

const load = <T>(file: string): T => JSON.parse(readFileSync(join(process.cwd(), "data", file), "utf8")) as T;
export const sampleProducts = (): any[] => load<{ products: any[] }>("sample-shop.json").products;

/** What the sample shop answers right now: everything except what the agent took down. */
export async function shelf(store: Store, folder = "shelf"): Promise<any[]> {
  const down = new Set((await store.list(folder)).map((n) => n.replace(/^down-/, "")));
  return sampleProducts().filter((p) => !down.has(itemKey(String(p.id))));
}

/** Takes one item down in our own sample shop, and writes down why. */
export const takeDown = (store: Store, c: Checked, folder = "shelf") => store.create(`${folder}/down-${itemKey(c.listing.id)}`, { recall: c.verdict.recallId, rule: c.verdict.rule });

export interface SampleRun { checked: Checked[]; tookDown: string[]; stillThere: string[] }

/** The whole shop in one go, for the command line: checks each listing, takes down what the gate says to pull, then reads the shop again to be sure it is gone. */
export async function runSample(o: { store: Store; space: string; model: Model; onDone?: (c: Checked) => void }): Promise<SampleRun> {
  const folder = `${o.space}/shelf`, tookDown: string[] = [];
  const checked = await new Runner({ store: o.store, space: `${o.space}/items`, finder: recallBook().finder, model: o.model, turnMs: 25_000, atOnce: 4, onDone: async (c) => { o.onDone?.(c); if (c.verdict.answer === "pull") { await takeDown(o.store, c, folder); tookDown.push(c.listing.id); } } }).run(toListings(sampleProducts()));
  const now = new Set((await shelf(o.store, folder)).map((p) => String(p.id)));
  return { checked, tookDown, stillThere: tookDown.filter((id) => now.has(id)) };
}
