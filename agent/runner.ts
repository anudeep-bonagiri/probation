// Runner: moves every listing through finder, examiner, doubter and gate, and saves each finished step.
// Kill it anywhere and start it again: finished steps are read back, the step that was in the air is taken over when its turn runs out.
import { randomUUID } from "node:crypto";
import { doubt, readDoubted } from "./doubter.ts";
import { examine, readExamined } from "./examiner.ts";
import { codeNames } from "./facts.ts";
import type { Finder } from "./finder.ts";
import { decide } from "./gate.ts";
import { GiveUp, TryAgain, type Ask, type Model, type Said } from "./model.ts";
import { hash, type Store } from "./store.ts";
import type { Doubted, Examined, Listing, Recall, Verdict } from "./types.ts";

export type Step = "found" | "examined" | "doubted" | "decided";
export interface Saved<T> { value: T; at: string; model?: string; ms?: number; usd?: number; tokensIn?: number; tokensOut?: number; turn?: number; used?: { tool: string; asked: string }[] }
export interface Event { item: string; step: Step; reused: boolean; turn: number; ms: number; usd: number; note: string; looked?: { tool: string; asked: string }[] }
export interface Checked { listing: Listing; verdict: Verdict; steps: Event[] }

export interface Options {
  store: Store; finder: Finder; model: Model;
  /** The shop's own folder of records. Two shops never share one. */
  space: string;
  /** Turns are counted per round, so a listing that failed three times today gets three new turns tomorrow. */
  round?: string;
  atOnce?: number; turns?: number; turnMs?: number; backoffMs?: number;
  /** Asked before every paid call. Throwing GiveUp here is how a spending cap stops a run. */
  mayAsk?: (role: string) => Promise<void> | void;
  onEvent?: (e: Event) => void; onDone?: (c: Checked) => void;
  hide?: ReadonlySet<string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const itemKey = (id: string): string => (/^[A-Za-z0-9_-]{1,60}$/.test(id) ? id : hash(id));

export class Runner {
  private readonly o: Required<Omit<Options, "onEvent" | "onDone" | "mayAsk" | "hide">> & Options;
  private readonly worker = randomUUID();
  constructor(o: Options) { this.o = { round: new Date().toISOString().slice(0, 10), atOnce: 6, turns: 3, turnMs: 60_000, backoffMs: 1500, ...o }; }

  async run(listings: Listing[]): Promise<Checked[]> {
    const out: Checked[] = new Array(listings.length); let next = 0;
    await Promise.all(Array.from({ length: Math.min(this.o.atOnce, listings.length) }, async () => {
      while (next < listings.length) { const i = next++; out[i] = await this.check(listings[i]); this.o.onDone?.(out[i]); }
    }));
    return out;
  }

  async check(l: Listing): Promise<Checked> {
    const { finder, hide } = this.o, item = itemKey(l.id), steps: Event[] = [];
    const log = (e: Omit<Event, "item">) => { const x = { item: l.id, ...e }; steps.push(x); this.o.onEvent?.(x); };
    const start = Date.now(), candidates = finder.find(l, 5, hide);
    log({ step: "found", reused: false, turn: 1, ms: Date.now() - start, usd: 0, note: candidates.length ? `${candidates.length} recalls look similar` : "no recall looks similar" });
    let seen: Examined | undefined, doubted: Doubted | undefined, recall: Recall | undefined, stopped = "";
    try {
      if (candidates.length) {
        const s = await this.ask<Examined>(item, "examined", examine(l, candidates, finder, hide), log); seen = readExamined(s.value, finder, s.used, hide);
        // The examiner names a recall, or code objects because it can see two facts on one the examiner passed over.
        recall = seen.recall ? finder.byId(seen.recall) : candidates.find((c) => codeNames(l, c.recall, finder.rarity))?.recall;
      }
      if (recall) {
        // If the doubter cannot be reached the gate still answers, but never with "pull it", and never with "no match".
        try { doubted = readDoubted((await this.ask<Doubted>(item, "doubted", doubt(l, recall), log)).value); }
        catch (e) { stopped = (e as Error).message; }
      }
    } catch (e) { stopped = (e as Error).message; }
    const verdict: Verdict = stopped && !seen
      ? { answer: "person", facts: [], differences: [], rule: `Not checked, a person should look: ${stopped}.` }
      : decide(l, recall, seen, doubted, finder.rarity);
    await this.o.store.create(`${this.o.space}/${item}/decided-${hash([l, candidates.map((c) => c.recall.id), seen, doubted, verdict])}`, { value: verdict, at: new Date().toISOString() });
    log({ step: "decided", reused: false, turn: 1, ms: 0, usd: 0, note: verdict.rule });
    return { listing: l, verdict, steps };
  }

  /** One paid step, done once. The record's name is a hash of everything the model is shown, so any change means a new step. */
  private async ask<T>(item: string, step: Step, a: Ask, log: (e: Omit<Event, "item">) => void): Promise<Saved<T>> {
    const { store, turns, turnMs, backoffMs, space, round } = this.o, name = `${space}/${item}/${step}-${hash(a)}`;
    const finished = async () => { const d = await store.read<Saved<T>>(name); if (d) log({ step, reused: true, turn: d.turn ?? 1, ms: 0, usd: 0, note: "already saved", looked: d.used }); return d; };
    const before = await finished(); if (before) return before;
    let why = "ran out of turns";
    for (let turn = 1; turn <= turns; turn++) {
      const mine = `${name}.${round}.turn${turn}`;
      if (!(await store.create(mine, { worker: this.worker, until: Date.now() + turnMs }))) {
        // Someone took this turn: a live worker, one that failed, or one that died.
        const held = (await store.read<{ until: number }>(mine))?.until ?? 0;
        for (;;) {
          const failed = await store.read<{ why: string; final: boolean }>(`${mine}.failed`);
          if (failed?.final) throw new GiveUp(failed.why);
          const done = await finished(); if (done) return done;
          if (failed || Date.now() >= held) break;
          await sleep(Math.min(500, Math.max(20, held - Date.now())));
        }
        continue;
      }
      try {
        await this.o.mayAsk?.(a.role);
        const said: Said<T> = await this.o.model<T>(a);
        await store.create(name, { value: said.data, at: new Date().toISOString(), model: said.model, ms: said.ms, usd: said.usd, tokensIn: said.tokensIn, tokensOut: said.tokensOut, turn, used: said.used } satisfies Saved<T>);
        log({ step, reused: false, turn, ms: said.ms, usd: said.usd, note: said.model, looked: said.used });
        return (await store.read<Saved<T>>(name))!;
      } catch (e) {
        why = (e as Error).message; const final = !(e instanceof TryAgain);
        await store.create(`${mine}.failed`, { why, final });
        if (final) throw e;
        if (turn < turns) await sleep((e as TryAgain).waitMs ?? backoffMs * 2 ** (turn - 1) * (0.75 + Math.random() / 2));
      }
    }
    throw new GiveUp(why);
  }
}
