// GET: when the agent last woke, what was new, and what it did about it. POST: plays back the last three weeks of the book, day by day, without any model.
import { desk } from "../../../agent/book.ts";
import { playBack } from "../../../agent/news.ts";
import { sampleProducts } from "../../../agent/sample.ts";
import { toListings } from "../../../agent/shop.ts";
import { begin, yes } from "../../server.ts";
import { wakes } from "../../watch.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";

export const GET = async (req: Request) => { try { return yes({ wakes: await wakes(/^vercel-cron\//.test(req.headers.get("user-agent") ?? "")) }); } catch { return yes({ wakes: [] }); } };
export async function POST(req: Request) { const b = await begin(req, 2000); return "stop" in b ? b.stop : yes(playBack(toListings(sampleProducts()), 21, desk)); }
