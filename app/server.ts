// What the page's routes share: where state lives, who is asking, and how a finished check is shown.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Limits } from "../agent/limits.ts";
import type { Checked } from "../agent/runner.ts";
import { recallBook } from "../agent/sample.ts";
import { BucketStore, FileStore, type Store } from "../agent/store.ts";
import type { Shown } from "./shown.ts";

let store: Promise<Store> | undefined;
/** The private bucket when its keys are set. On a developer's machine, plain files. Anywhere else there is no live mode. */
export function liveStore(): Promise<Store> | undefined {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, STATE_DIR, ANTHROPIC_API_KEY } = process.env;
  if (!ANTHROPIC_API_KEY) return undefined;
  if (STATE_DIR) return Promise.resolve(new FileStore(STATE_DIR));
  if (!url || !key) return undefined;
  return (store ??= new BucketStore(url, key).open().catch((e) => { store = undefined; throw e; }));
}
const secret = () => createHash("sha256").update(`limits ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.ANTHROPIC_API_KEY ?? ""}`).digest("hex");
export const limits = (s: Store) => new Limits(s, secret());
/** One visitor, for counting. The page is served through a proxy, so many people can arrive from one address: the browser's name is added to tell them apart. The daily total is what really guards the cost. */
export const who = (r: Request) => `${(r.headers.get("x-forwarded-for") ?? r.headers.get("x-real-ip") ?? "local").split(",")[0].trim()} ${(r.headers.get("user-agent") ?? "").slice(0, 300)}`;
export const visitId = (x: unknown): string | undefined => (typeof x === "string" && /^[a-f0-9]{20}$/.test(x) ? x : undefined);

/** Only this site's own pages may start paid work. The browser says so itself, which also holds when a proxy changes the host name. */
export function sameSite(r: Request): boolean {
  const said = r.headers.get("sec-fetch-site"); if (said) return said === "same-origin";
  const origin = r.headers.get("origin"), host = r.headers.get("x-forwarded-host") ?? r.headers.get("host");
  try { return !!origin && (new URL(origin).host === host || origin === "https://anudeepb.tech"); } catch { return false; }
}
export async function smallJson(r: Request, most = 5000): Promise<any> {
  const text = await r.text(); if (text.length > most) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
}
export const no = (why: string, status = 400) => Response.json({ why }, { status, headers: { "cache-control": "no-store" } });

export function show(c: Checked): Shown {
  const r = c.verdict.recallId ? recallBook().recalls.find((x) => x.id === c.verdict.recallId) : undefined, { listing: l, verdict: v } = c;
  return {
    id: l.id, title: l.title, text: l.text, price: l.price, listed: l.listed, answer: v.answer, rule: v.rule, lookFor: v.lookFor,
    facts: v.facts, differences: v.differences,
    recall: r && { id: r.id, name: r.name, date: r.date, url: r.url, text: r.text.slice(0, 900), hazard: r.hazard.slice(0, 260), remedy: r.remedy, photo: r.photo?.replace(/ /g, "%20"), photoCaption: r.photoCaption },
    steps: c.steps.map(({ step, reused, turn, ms, usd, note }) => ({ step, reused, turn, ms, usd, note })),
  };
}

/** A reply that grows one line of JSON at a time. */
export function lines(work: (send: (x: object) => void) => Promise<void>): Response {
  const enc = new TextEncoder(); let open = true;
  const body = new ReadableStream({
    async start(c) {
      const send = (x: object) => { if (open) try { c.enqueue(enc.encode(JSON.stringify(x) + "\n")); } catch { open = false; } };
      try { await work(send); } catch (e) { console.error(e); send({ t: "error" }); }
      if (open) try { c.close(); } catch { /* the visitor left; the work above is saved */ }
    },
    cancel() { open = false; },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

/** The last recorded run of the sample shop, for when live runs are off or used up. The page says that it is a saved one. */
export function savedRun() {
  const s = JSON.parse(readFileSync(join(process.cwd(), "runs", "sample.json"), "utf8")) as { ran: string; seconds: number; calls: number; usd: number; checked: Checked[] };
  return Response.json({ t: "saved", ran: s.ran, seconds: s.seconds, items: s.checked.map(show) }, { headers: { "cache-control": "no-store" } });
}
