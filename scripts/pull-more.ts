// Pulls the two other agencies into data/nhtsa.json.gz and data/fda.json.gz, from their own bulk files. Usage: node scripts/pull-more.ts [folder that already holds the zips]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync, inflateRawSync } from "node:zlib";
import { FDA_FILES, forSale, parseEnforcement, type FdaKind } from "../agent/fda.ts";
import { NHTSA_FILES, parseCampaign, parseFlatFile } from "../agent/nhtsa.ts";
import type { Recall } from "../agent/types.ts";

const [folder] = process.argv.slice(2);
/** The one file inside a zip, found through the zip's own table of contents. */
function unzip(z: Buffer): Buffer {
  const end = z.lastIndexOf(Buffer.from("504b0506", "hex")), at = z.readUInt32LE(end + 16), size = z.readUInt32LE(at + 20), local = z.readUInt32LE(at + 42), start = local + 30 + z.readUInt16LE(local + 26) + z.readUInt16LE(local + 28);
  return inflateRawSync(z.subarray(start, start + size), { maxOutputLength: 2 ** 31 });
}
async function bytes(url: string): Promise<Buffer> {
  const saved = folder && join(folder, basename(url)); if (saved && existsSync(saved)) return readFileSync(saved);
  const res = await fetch(url, { signal: AbortSignal.timeout(600_000) }); if (!res.ok) throw new Error(`${url} answered ${res.status}`); return Buffer.from(await res.arrayBuffer());
}
function save(file: string, all: Recall[]) {
  const recalls = all.filter((r) => r.name && r.text && r.date).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), n = (f: (r: Recall) => unknown) => recalls.filter(f).length;
  writeFileSync(file, gzipSync(JSON.stringify({ pulled: new Date().toISOString(), from: recalls[0].date, to: recalls.at(-1)!.date, recalls }), { level: 9 }));
  console.log(`${file}: ${recalls.length} recalls from ${recalls[0].date} to ${recalls.at(-1)!.date}, ${JSON.stringify(Object.fromEntries([...new Set(recalls.map((r) => r.kind))].map((k) => [k, n((r) => r.kind === k)])))}. Made dates in the feed: ${n((r) => r.made?.length)}. Numbers listed: ${n((r) => r.numbers?.length)}. Lots listed: ${n((r) => r.lots && (r.lots.lots.length || r.lots.ranges.length))}. No limit named: ${n((r) => r.lots?.all)}.`);
}
const rows = new Map(); for (const f of NHTSA_FILES) parseFlatFile(unzip(await bytes(f)), rows);
save("data/nhtsa.json.gz", [...rows.values()].map(parseCampaign));
const fda: Recall[] = []; for (const kind of Object.keys(FDA_FILES) as FdaKind[]) for (const r of JSON.parse(unzip(await bytes(FDA_FILES[kind])).toString("utf8")).results) if (forSale(r, kind)) fda.push(parseEnforcement(r, kind));
save("data/fda.json.gz", fda);
