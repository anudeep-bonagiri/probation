// Looks at a public Shopify shop a visitor names. The answer goes to that visitor only and never says more than "looks like".
// Nothing about the shop is saved under its name, and the page shows no name either.
import { allowance, LIMITS } from "../../../agent/limits.ts";
import { claude } from "../../../agent/model.ts";
import { Blocked, shopHost } from "../../../agent/net.ts";
import { Runner, type Checked } from "../../../agent/runner.ts";
import { recallBook } from "../../../agent/sample.ts";
import { readShop } from "../../../agent/shop.ts";
import { hash } from "../../../agent/store.ts";
import { limits, liveStore, no, sameSite, show, smallJson, who } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";
const MOST_ITEMS = 12, MOST_CALLS = 20;

export async function POST(req: Request) {
  if (!sameSite(req)) return no("Open the page to check a shop.", 403);
  const body = await smallJson(req, 1000); let host: string;
  try { host = shopHost(String(body?.address ?? "")); } catch (e) { return no(e instanceof Blocked ? e.message : "That is not a web address."); }
  const store = await liveStore()?.catch(() => undefined); if (!store) return no("Live checks are off right now.", 503);
  const l = limits(store);
  if (!(await l.visitor(who(req), "shop", LIMITS.shopsPerVisitor))) return no(`That is ${LIMITS.shopsPerVisitor} shops today, the most for one visitor.`, 429);
  const turn = await l.shop(host);
  if (turn !== "ok") return no(turn === "rest" ? "That shop was read a moment ago. We leave each shop alone for half an hour." : "Today's shop checks are used up. Come back tomorrow.", 429);
  try {
    const listings = await readShop(host), { finder } = recallBook();
    // Plain search looks at everything. The paid part looks only at the listings most like a recall.
    const alike = listings.map((x) => ({ x, top: finder.find(x, 1)[0]?.score ?? 0 })).filter((y) => y.top > 0).sort((a, b) => b.top - a.top), picked = alike.slice(0, MOST_ITEMS).map((y) => y.x);
    if (picked.length && !(await l.book(MOST_CALLS))) return no("Today's live checks are used up. Come back tomorrow.", 429);
    const out: Checked[] = await new Runner({ store, finder, model: claude(20_000), space: `looks/${hash([host, Date.now()])}`, mayAsk: allowance(MOST_CALLS), turnMs: 25_000, turns: 2 }).run(picked);
    const items = out.filter((c) => c.verdict.answer === "pull" || c.verdict.answer === "check").map((c) => ({ ...show(c), answer: "check" as const }));
    return Response.json({ read: listings.length, looked: picked.length, notLooked: alike.length - picked.length, items }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return no(e instanceof Blocked ? e.message : "That shop could not be read.", 422);
  }
}
