import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { BucketStore } from "../agent/store.ts";

/** A small stand-in for the storage service that can misbehave on purpose. */
async function service(misbehave: (n: number) => "ok" | "busy" | "drop" | "write then drop") {
  const kept = new Map<string, string>(); let n = 0;
  const s = createServer(async (q, a) => {
    let body = ""; for await (const c of q) body += c; const how = misbehave(++n), key = q.url!.replace("/storage/v1/object/", "").replace("authenticated/", "");
    if (how === "busy") return a.writeHead(503).end(); if (how === "drop") return void q.socket.destroy();
    if (q.method === "POST") { if (kept.has(key)) return a.writeHead(400).end('{"error":"Duplicate"}'); kept.set(key, body); if (how === "write then drop") return void q.socket.destroy(); return a.end("{}"); }
    return kept.has(key) ? a.end(kept.get(key)) : a.writeHead(404).end('{"error":"not_found"}');
  });
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  return { store: new BucketStore(`http://127.0.0.1:${(s.address() as any).port}`, "key"), stop: () => { s.closeAllConnections(); s.close(); }, count: () => n };
}
test("a busy or dropped storage call is tried again", async () => {
  const x = await service((n) => (n === 1 ? "busy" : n === 2 ? "drop" : "ok"));
  assert.equal(await x.store.create("a/b", { by: 1 }), true); assert.deepEqual(await x.store.read("a/b"), { by: 1 }); x.stop();
});
test("a write whose answer got lost is recognised as ours, somebody else's is not", async () => {
  const x = await service((n) => (n === 1 ? "write then drop" : n === 5 ? "drop" : "ok"));
  assert.equal(await x.store.create("turn", { worker: "me" }), true);
  assert.equal(await x.store.read("other"), undefined);
  assert.equal(await x.store.create("turn", { worker: "you" }), false); x.stop();
});
test("three failures are reported, not hidden", async () => { const x = await service(() => "busy"); await assert.rejects(() => x.store.create("a", 1), /store: 503/); assert.equal(x.count(), 3); x.stop(); });
