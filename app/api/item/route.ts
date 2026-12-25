// Checks one item a visitor typed.
import { allowance, LIMITS } from "../../../agent/limits.ts";
import { claude } from "../../../agent/model.ts";
import { findCodes } from "../../../agent/recalls.ts";
import { Runner } from "../../../agent/runner.ts";
import { recallBook } from "../../../agent/sample.ts";
import { hash } from "../../../agent/store.ts";
import { limits, liveStore, no, sameSite, show, smallJson, who } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";

const tidy = (x: unknown, most: number) => (typeof x === "string" ? x.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, most) : "");
export async function POST(req: Request) {
  if (!sameSite(req)) return no("Open the page to check an item.", 403);
  const body = await smallJson(req), title = tidy(body?.title, 200), text = tidy(body?.text, 1500);
  if (title.replace(/[^\p{L}\p{N}]/gu, "").length < 3) return no("Type what the item is, for example its brand and name.");
  const store = await liveStore()?.catch(() => undefined); if (!store) return no("Live checks are off right now.", 503);
  const l = limits(store), listing = { id: hash([title, text]), title, brand: "", text, codes: findCodes(`${title} ${text}`) }, { finder } = recallBook();
  // Nothing alike in any recall: answered by plain search, with no paid call and no count against the visitor.
  if (finder.find(listing).length) {
    if (!(await l.visitor(who(req), "item", LIMITS.itemsPerVisitor))) return no(`That is ${LIMITS.itemsPerVisitor} items today, the most for one visitor. Come back tomorrow.`, 429);
    if (!(await l.book(2))) return no("Today's live checks are used up. Come back tomorrow.", 429);
  }
  const checked = await new Runner({ store, finder, model: claude(20_000), space: "typed", mayAsk: allowance(4), turnMs: 25_000, turns: 2 }).check(listing);
  return Response.json({ item: show(checked) }, { headers: { "cache-control": "no-store" } });
}
