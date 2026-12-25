// Checks one item a visitor typed.
import { recallBook } from "../../../agent/book.ts";
import { findCodes } from "../../../agent/recalls.ts";
import { Runner } from "../../../agent/runner.ts";
import { hash, MemoryStore } from "../../../agent/store.ts";
import { begin, no, paidModel, purse, show, who, yes } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";

const tidy = (x: unknown, most: number) => (typeof x === "string" ? x.slice(0, most * 2).replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, most) : "");
export async function POST(req: Request) {
  const b = await begin(req, 20_000); if ("stop" in b) return b.stop;
  const title = tidy(b.body?.title, 200), text = tidy(b.body?.text, 1500);
  if (title.replace(/[^\p{L}\p{N}]/gu, "").length < 3) return no("Type what the item is, for example its brand and name.");
  if (!purse().room(who(req), 0.02)) return no("Today's live checks are used up. Come back tomorrow.", 429);
  const listing = { id: hash([title, text]), title, brand: "", text, codes: findCodes(`${title} ${text}`) };
  return yes({ item: show(await new Runner({ store: new MemoryStore(), finder: recallBook().finder, model: paidModel(who(req)), space: "typed", turnMs: 25_000, turns: 2 }).check(listing)) });
}
