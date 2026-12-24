// Run by runner.test.ts as its own process, so that it can be killed.
import { Finder } from "../agent/finder.ts";
import { Runner } from "../agent/runner.ts";
import { FileStore } from "../agent/store.ts";
import { fakeModel, items, recalls } from "./fake.ts";

const [, , state, log] = process.argv;
await new Runner({ store: new FileStore(state), finder: new Finder(recalls), model: fakeModel(log, 40), space: "shop", atOnce: 4, turnMs: 400, onEvent: (e) => { if (e.step === "decided") console.log("done", e.item); } }).run(items);
