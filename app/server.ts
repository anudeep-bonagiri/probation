// What the page's routes share. The server keeps no state: a run travels in the visitor's browser as signed records.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recallBook, sourceOf, sourceOfId } from "../agent/book.ts";
import { headline } from "../agent/examiner.ts";
import { Purse } from "../agent/limits.ts";
import { claude, type Model } from "../agent/model.ts";
import type { Checked } from "../agent/runner.ts";
import type { Recall, Told } from "../agent/types.ts";
import type { Shown } from "./shown.ts";

export const live = () => !!process.env.ANTHROPIC_API_KEY;
/** One purse for this server. Kept on globalThis because each route is bundled on its own. */
const shared = globalThis as unknown as { purse?: Purse };
export const purse = (): Purse => (shared.purse ??= new Purse());
let real: Model | undefined;
export const paidModel = (address: string): Model => purse().pay(address, (real ??= claude(20_000)));

/** Signs the records a browser carries. It has its own name in the environment; without one it is derived, one way, from the model key. */
export const secret = () => process.env.RUN_SECRET ?? createHash("sha256").update(`run records ${process.env.ANTHROPIC_API_KEY ?? ""}`).digest("hex");
export const who = (r: Request) => (r.headers.get("x-forwarded-for") ?? r.headers.get("x-real-ip") ?? "local").split(",")[0].trim();
export const visitId = (x: unknown): string | undefined => (typeof x === "string" && /^[a-f0-9]{20}$/.test(x) ? x : undefined);

/** Only this site's own pages may start paid work. The browser says so itself, which also holds when a proxy changes the host name. */
function sameSite(r: Request): boolean {
  const said = r.headers.get("sec-fetch-site"); if (said) return said === "same-origin";
  const origin = r.headers.get("origin"), host = r.headers.get("x-forwarded-host") ?? r.headers.get("host");
  try { return !!origin && (new URL(origin).host === host || origin === "https://anudeepb.tech"); } catch { return false; }
}
export const no = (why: string, status = 400, more = {}) => Response.json({ why, ...more }, { status, headers: { "cache-control": "no-store" } });
export const yes = (x: object) => Response.json(x, { headers: { "cache-control": "no-store" } });

/** Everything that is checked before the body is even read: who asks, how often, how big. Then the body, as JSON. */
export async function begin(r: Request, most: number): Promise<{ body: any } | { stop: Response }> {
  if (!sameSite(r)) return { stop: no("Open the page first.", 403) };
  if (Number(r.headers.get("content-length") ?? 0) > most) return { stop: no("That is too large.", 413) };
  if (!live()) return { stop: no("Live checks are off right now.", 503, { off: true }) };
  if (!purse().tryOnce(who(r))) return { stop: no("That is a lot of checks for one day. Come back tomorrow.", 429, { off: true }) };
  const text = await r.text(); if (text.length > most) return { stop: no("That is too large.", 413) };
  try { return { body: JSON.parse(text) }; } catch { return { stop: no("That could not be read.") }; }
}

/** What a person typed after the agent asked. Five short fields and nothing else. */
export function readTold(x: any): Told {
  const out: Told = {}; for (const k of ["made", "lot", "best", "model", "size"] as const) if (typeof x?.[k] === "string" && x[k].trim()) out[k] = x[k].replace(/[<>\u0000-\u001f]/g, " ").trim().slice(0, 60); return out;
}

export function show(c: Checked, found?: Recall): Shown {
  const { listing: l, verdict: v } = c, id = v.recallId ?? "", r = found ?? (id ? recallBook(sourceOfId(id)).finder.byId(id) : undefined);
  return {
    sources: (["cpsc", "nhtsa", "fda"] as const).filter((s) => s === "cpsc" || new RegExp(s === "fda" ? "FDA|all three" : "NHTSA|all three").test(c.steps[0]?.note ?? "")), ask: v.ask,
    id: l.id, title: l.title, text: l.text.slice(0, 1500), price: l.price, listed: l.listed, answer: v.answer, rule: v.rule, lookFor: v.lookFor, limit: v.limit, facts: v.facts, differences: v.differences, dispute: v.dispute,
    recall: r && { id: r.id, source: sourceOf(r), name: r.name, headline: headline(r), date: r.date, url: r.url, text: r.text.slice(0, 6000), hazard: r.hazard.slice(0, 260), remedy: r.remedy, advice: r.advice, photo: r.photo?.replace(/ /g, "%20").replace(/^http:/, "https:"), photoCaption: r.photoCaption },
    steps: c.steps.map(({ step, reused, turn, ms, note, looked }) => ({ step, reused, turn, ms, note, looked })),
  };
}

/** The last recorded run of the sample shop, for when live checks are off or used up. The page says that it is a saved one. */
export function savedRun() {
  const s = JSON.parse(readFileSync(join(process.cwd(), "runs", "sample.json"), "utf8")) as { ran: string; seconds: number; checked: Checked[] };
  return yes({ ran: s.ran, seconds: s.seconds, items: s.checked.map((c) => show(c)) });
}
