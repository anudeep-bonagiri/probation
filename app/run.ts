"use client";
// The run, on the visitor's side. Each finished item and its signed steps are written to this browser before the next one starts,
// so closing the tab loses only what was in the air. The server keeps nothing.
import type { Week } from "../agent/news.ts";
import type { Wake } from "./watch.ts";
import type { Told } from "../agent/types.ts";
import type { Shown } from "./shown.ts";

export interface Kept { visit: string; done: Record<string, Shown>; saved: Record<string, unknown[]>; told?: Record<string, Told>; over?: boolean }
const KEY = "still-for-sale-3";
export const load = (): Kept | undefined => { try { const k = JSON.parse(localStorage.getItem(KEY) ?? "null"); return k?.visit && k.done && k.saved ? k : undefined; } catch { return undefined; } };
export const keep = (k: Kept) => { try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* private window: the run still works, it cannot be picked up after a reload */ } };
export const start = (): Kept => ({ visit: [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, "0")).join(""), done: {}, saved: {} });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** No more live checks right now: the page plays the saved run instead. */
export class Off extends Error {}

async function ask<T>(send: () => Promise<Response>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      const r = await send(), got = await r.json(); if (r.ok) return got as T;
      if (got.off) throw new Off(); if (r.status < 500) throw new TypeError(got.why);
    } catch (e) { if (e instanceof Off || tries === 3) throw e; }
    // A dropped line or a stumbling server gets three tries.
    await wait(800 * 2 ** tries);
  }
}
const post = (body: object): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Hands the agent the fact it asked for. The finished steps go along, so the models are not asked again. */
export async function tell(id: string, told: Told, k: Kept): Promise<Shown> {
  const all = { ...k.told?.[id], ...told }, got = await ask<{ item: Shown; saved: unknown[] }>(() => fetch("/api/check", post({ visit: k.visit, id, saved: k.saved[id] ?? [], told: all })));
  k.told = { ...k.told, [id]: all }; k.saved[id] = [...(k.saved[id] ?? []), ...got.saved]; k.done[id] = got.item; keep(k); return got.item;
}
/** What the agent would have said on the morning of a day, before that day's recalls came out. */
export async function asOf(id: string, before: string, k: Kept): Promise<Shown> {
  const got = await ask<{ item: Shown; saved: unknown[] }>(() => fetch("/api/check", post({ visit: k.visit, id, before, saved: k.saved[id] ?? [] }))); k.saved[id] = [...(k.saved[id] ?? []), ...got.saved]; keep(k); return got.item;
}
export const lastWakes = () => ask<{ wakes: Wake[] }>(() => fetch("/api/watch")).then((x) => x.wakes);
export const playBack = () => ask<{ from: string; weeks: Week[] }>(() => fetch("/api/watch", post({})));

/** Six listings at a time. Returns false when it was stopped before the end. */
export async function checkShop(ids: string[], k: Kept, on: { busy: (id: string) => void; item: (x: Shown) => void; stopped: () => boolean }): Promise<boolean> {
  const todo = ids.filter((id) => !k.done[id]);
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (todo.length && !on.stopped()) {
      const id = todo.shift()!; on.busy(id);
      let got: { item: Shown; saved: unknown[] };
      for (let again = 0; ; again++) {
        got = await ask(() => fetch("/api/check", post({ visit: k.visit, id, saved: k.saved[id] ?? [] })));
        k.saved[id] = [...(k.saved[id] ?? []), ...got.saved];
        // Half an answer: the first model's step is saved, so only the second is asked again.
        if (again || got.item.rule !== "The second look did not finish.") break;
      }
      k.done[id] = got.item; keep(k); on.item(got.item);
    }
  }));
  return ids.every((id) => k.done[id]);
}

/** Reads the shop again with the take-downs this browser carries, and says which of them are still for sale. */
export async function stillForSale(k: Kept, pulled: string[]): Promise<{ left: number; still: number }> {
  const down = Object.values(k.saved).flat().filter((r: any) => String(r?.name).startsWith("shelf/"));
  const { products } = await ask<{ products: { id: number }[] }>(() => fetch("/api/shop", post({ visit: k.visit, saved: down }))), now = new Set(products.map((p) => String(p.id)));
  return { left: products.length, still: pulled.filter((id) => now.has(id)).length };
}
