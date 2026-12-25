// Pull every recall in the CPSC feed into data/recalls.json.gz. Usage: node scripts/pull-recalls.ts [since]
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pullRecalls } from "../agent/recalls.ts";

const since = process.argv[2] ?? "1970-01-01";
const { raw, recalls: all } = await pullRecalls(since), recalls = all.filter((r) => r.name && r.text);
const days = recalls.map((r) => r.date).sort();
writeFileSync("data/recalls.json.gz", gzipSync(JSON.stringify({ pulled: new Date().toISOString(), from: days[0], to: days.at(-1), recalls }), { level: 9 }));
const n = (f: (r: (typeof recalls)[number]) => unknown) => recalls.filter(f).length;
console.log(`${recalls.length} recalls from ${days[0]} to ${days.at(-1)}, ${raw.length - recalls.length} left out for having no text. With the barcode field: ${raw.filter((r) => r.ProductUPCs?.length).length}. With a usable barcode: ${n((r) => r.upcs.length)}. With a code to look for: ${n((r) => r.codes.length)}. Some units only: ${n((r) => r.someUnitsOnly)}. Says all: ${n((r) => r.saysAll)}.`);
