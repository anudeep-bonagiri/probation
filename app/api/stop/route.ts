// Stops a visitor's run after the item in hand. The run looks for this record before each new item.
import { liveStore, no, sameSite, smallJson, visitId } from "../../server.ts";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!sameSite(req)) return no("Open the page first.", 403);
  const body = await smallJson(req), visit = visitId(body?.visit), leg = Number(body?.leg), store = await liveStore()?.catch(() => undefined);
  if (!visit || !store || !Number.isInteger(leg) || leg < 1 || leg > 50 || !(await store.read(`visits/${visit}/start`))) return no("Nothing is running.");
  await store.create(`visits/${visit}/stop-${leg}`, { at: new Date().toISOString() });
  return Response.json({ ok: true });
}
