// Runner: moves every listing through planner, finder, examiner, doubter and gate, and saves each finished step.
// When code proves that one recall does not cover this unit, it looks for another recall of the same product before it says "no match".
// Kill it anywhere and start it again: finished steps are read back, the step that was in the air is taken over when its turn runs out.
import { randomUUID } from "node:crypto";
import { AGENCY, sourceOf, sourceOfId, type Desk } from "./book.ts";
import { doubt, readDoubted } from "./doubter.ts";
import { examine, readExamined } from "./examiner.ts";
import { codeFacts, codeNames } from "./facts.ts";
import type { Finder } from "./finder.ts";
import { decide } from "./gate.ts";
import { plan, readPlanned } from "./planner.ts";
import { GiveUp, TryAgain, type Ask, type Model, type Said } from "./model.ts";
import { hash, type Store } from "./store.ts";
import { judge } from "./units.ts";
import type { Candidate, Doubted, Examined, Listing, Planned, Recall, Source, Told, Verdict } from "./types.ts";

export type Step = "planned" | "found" | "examined" | "doubted" | "decided";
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
  onEvent?: (e: Event) => void; onDone?: (c: Checked) => Promise<void> | void;
  hide?: ReadonlySet<string>;
  /** All three agencies. Without it there is no planner, and only `finder` is searched. */
  desk?: Desk;
}

const UNIT = new Set(["made", "lot", "best", "size", "model"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const itemKey = (id: string): string => (/^[A-Za-z0-9_-]{1,60}$/.test(id) ? id : hash(id));

export class Runner {
  private readonly o: Required<Omit<Options, "onEvent" | "onDone" | "hide" | "desk">> & Options;
  private readonly worker = randomUUID();
  constructor(o: Options) { this.o = { round: new Date().toISOString().slice(0, 10), atOnce: 6, turns: 3, turnMs: 60_000, backoffMs: 1500, ...o }; }

  async run(listings: Listing[]): Promise<Checked[]> {
    const out: Checked[] = new Array(listings.length); let next = 0;
    await Promise.all(Array.from({ length: Math.min(this.o.atOnce, listings.length) }, async () => {
      while (next < listings.length) { const i = next++; out[i] = await this.check(listings[i]); await this.o.onDone?.(out[i]); }
    }));
    return out;
  }

  /** `told` is what a person read off the item after the agent asked. It costs nothing: the paid steps are already saved, and code reads the answer. */
  async check(l: Listing, told: Told = {}): Promise<Checked> {
    const { finder } = this.o, item = itemKey(l.id), steps: Event[] = [], desk: Desk = this.o.desk ?? (() => finder);
    const log = (e: Omit<Event, "item">) => { const x = { item: l.id, ...e }; steps.push(x); this.o.onEvent?.(x); };
    let also: Exclude<Source, "cpsc">[] = [], label: Told = {};
    if (this.o.desk) {
      // A planner that cannot be reached means looking everywhere, not looking less.
      try { const p = readPlanned((await this.ask<Planned>(item, "planned", plan(l), log)).value, l); also = p.also; label = p.label; steps.at(-1)!.note = `${p.what || "An item"}: look in ${["cpsc", ...also].map((s) => AGENCY[s as Source]).join(" and ")}`; }
      catch (e) { also = ["nhtsa", "fda"]; log({ step: "planned", reused: false, turn: 1, ms: 0, usd: 0, note: `no plan (${(e as Error).message}): look in all three` }); }
    }
    let hide = this.o.hide, last: { verdict: Verdict; candidates: Candidate[]; seen?: Examined; doubted?: Doubted } | undefined;
    for (let round = 1; ; round++) {
      const now = await this.look(l, item, also, desk, hide, told, label, log, round);
      // A second look only counts when it flags something. Otherwise the first answer, with its proof, stands.
      if (!last || now.verdict.answer === "check" || now.verdict.answer === "pull") last = now;
      // Code cleared this unit from one recall. Is there another recall of the same product by name? Then around again, twice at most.
      const spent = now.verdict.answer === "none" && now.verdict.differences.some((d) => UNIT.has(d.kind)) ? now.verdict.recallId : undefined; if (!spent || round === 3) break;
      const same = now.candidates.some((c) => c.recall.source && c.recall.id !== spent && !hide?.has(c.recall.id) && codeFacts(l, c.recall, desk(sourceOf(c.recall)).rarity).some((f) => f.kind === "name" || f.kind === "code")); if (!same) break;
      hide = new Set([...(hide ?? []), spent]);
    }
    const { verdict, candidates, seen, doubted } = last;
    await this.o.store.create(`${this.o.space}/${item}/decided-${hash([l, candidates.map((c) => c.recall.id), seen, doubted, verdict])}`, { value: verdict, at: new Date().toISOString() });
    log({ step: "decided", reused: false, turn: 1, ms: 0, usd: 0, note: verdict.rule });
    return { listing: l, verdict, steps };
  }

  /** Once around: search, examine, doubt, decide. */
  private async look(l: Listing, item: string, also: Source[], desk: Desk, hide: ReadonlySet<string> | undefined, told: Told, label: Told, log: (e: Omit<Event, "item">) => void, round: number) {
    const start = Date.now(), wide = also.length > 0, first = desk("cpsc").find(l, 5, hide), more = also.map((s) => ({ s, found: desk(s).find(l, 5, hide) })), candidates = [...more.flatMap((m) => m.found), ...first];
    const count = [...more.map((m) => `${m.found.length} from ${AGENCY[m.s]}`), ...(wide ? [`${first.length} from CPSC`] : [])].join(", ");
    log({ step: "found", reused: false, turn: 1, ms: Date.now() - start, usd: 0, note: `${round > 1 ? "looked for another recall of it: " : ""}${candidates.length ? (wide ? `recalls that look similar: ${count}` : `${candidates.length} recalls look similar`) : "no recall looks similar"}` });
    let seen: Examined | undefined, doubted: Doubted | undefined, recall: Recall | undefined, stopped = "";
    const book = (r: Recall) => desk(sourceOf(r));
    try {
      if (candidates.length) {
        const s = await this.ask<Examined>(item, "examined", examine(l, candidates, desk, hide, wide), log); seen = readExamined(s.value, desk, s.used, hide);
        // The examiner names a recall, or code objects because it can see two facts on one the examiner passed over.
        recall = seen.recall ? desk(sourceOfId(seen.recall)).byId(seen.recall) : candidates.find((c) => codeNames(l, c.recall, book(c.recall).rarity))?.recall;
      }
      // When code already sees that this unit is outside the recall, the second model has nothing to argue about.
      if (recall && !(recall.source && judge(l, recall, told, label).state === "out")) {
        // If the doubter cannot be reached the gate still answers, but never with "pull it", and never with "no match".
        try { doubted = readDoubted((await this.ask<Doubted>(item, "doubted", doubt(l, recall), log)).value); }
        catch (e) { stopped = (e as Error).message; }
      }
    } catch (e) { stopped = (e as Error).message; }
    const verdict: Verdict = stopped && !seen
      ? { answer: "person", facts: [], differences: [], rule: `Not checked, a person should look: ${stopped}.` }
      : decide(l, recall, seen, doubted, book(recall ?? ({} as Recall)).rarity, told, label);
    return { verdict, candidates, seen, doubted };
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
