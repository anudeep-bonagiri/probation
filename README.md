# Still For Sale

It is [against US law](https://www.foley.com/insights/publications/2025/10/what-every-consumer-products-retailer-needs-to-know-about-the-cpsc/) to sell a recalled product. This agent reads every US consumer product recall since 2023, checks a shop's listings against them, and says **pull it**, **check the label for these words**, or **no match**, with the recall and the reason.

Live: https://anudeepb.tech/hackathon/zyrelyx. The sample shop there is made up. The recalls are real.

![A shop's tags being checked, five of them pulled](docs/media/check.gif)

## Why not just scan barcodes?

Of 1,625 US recalls since January 2023, 55 have a barcode in the government feed, and none fill in the model field. By my count of the wording, about 540 cover only some batches, dates or serial numbers. So the honest answer is often "look for this code on the label", and the agent finds that code.

## How it works

![Reader, finder, examiner, doubter and gate, with a runner that saves every step](docs/media/how.svg)

| Part | File | What it is |
|---|---|---|
| Reader | `agent/recalls.ts`, `agent/shop.ts` | Code. The recall feed and a shop's product export become short records. |
| Finder | `agent/finder.ts` | Code. Searches all recalls and keeps five at most. |
| Examiner | `agent/examiner.ts` | `claude-haiku-5-5`. Picks one or none, and quotes matching words from both sides. |
| Doubter | `agent/doubter.ts` | `claude-sonnet-5-6`. Gets the listing and that one recall, not the examiner's answer, and argues it is a different product. |
| Gate | `agent/gate.ts` | Code. Drops any quote that is not in the text, then decides. |
| Runner | `agent/runner.ts`, `agent/store.ts` | Saves, retries, shares and resumes work. |

**A match is never "proven" by a model.** "Pull it" needs two separate facts out of brand, product name and model number, each found word for word on both sides by code, a doubter who found no difference, and a recall that is not limited to some units.

**State is one rule: a record is written once and never changed.** Each step's record is named by a hash of everything the model was shown. That gives crash recovery, locking between workers, and a nightly re-check that pays only for what changed.

**When things go wrong**
- A timeout, a rate limit or a broken answer gets three tries with growing waits. Then the item goes to a person.
- If the doubter cannot be reached, the answer is never stronger than "check the label".
- Text in a listing that gives the model orders cannot invent a match, because the gate checks the quotes itself.
- The public page has a daily cap on model calls and a limit per visitor. Past those, or without keys, it plays a saved run and says so.

## How often is it wrong?

Canada publishes its own notices for many of the same products. The agent got the Canadian text, without the link, and had to find the right US recall out of 1,625. Then the right recall was taken away, and any answer but "no match" was a false alarm.

**Final test** on 155 held-out notices, run once (`bench/FINAL.md`, `bench/FINAL_RESULT.md`):

| | Right recall found | False alarms |
|---|---|---|
| The agent | 147 of 155 | 1 of 146 |
| Matching names | 133 of 155 | 15 of 146 |
| Matching barcodes | 5 of 155 | 0 of 146 |

- I read all 61 "pull it" answers. **6 were too strong**: the recall covers only some serial numbers or years. 2 were wording my rule missed, since added. 4 were limits only the Canadian notice mentions.
- A notice is not a shop listing. The two agencies often share wording, which helps every method here.

### The first test failed

Before building, I wrote down what would end the idea: fewer than 32 of 40 found, or more than 4 of 40 wrong accusations (`bench/KILL_TEST.md`).

| First test, failed | Found | Wrong accusations |
|---|---|---|
| The agent | 40 of 40 | **7 of 40** |
| Matching names, best cut-off with hindsight | 38 of 40 | 10 of 40 |

All 7 were another US recall of the same product, such as a cooler recalled in February and again in May. The test had taken one recall away and counted the item as not recalled. That was a fault in the test, and it still counted as a fail (`bench/KILL_RESULT.md`).

One retest was allowed, with the agent unchanged, 40 other finds and 40 near misses that had each been checked by reading the other recalls first (`bench/RETEST.md`, `bench/retest.json`). In 28 cases the near miss is one of those finds with its recall taken away.

| Second test, passed | Found | Wrong accusations |
|---|---|---|
| The agent | 37 of 40 | 0 of 40 |
| Matching names, cut-off fixed by the first test | 36 of 40 | 2 of 40 |

That lead over name matching was 3 right calls in 80. On the larger final test it was 28 in 301. The gate was improved between the two, using only answers already saved.

### Trying to break it

24 of 24 made-up trick listings came out in a way I had allowed for before the run (`bench/stress.json`): misspellings, spare parts, a fixed version, Spanish, a listing with hidden orders. It reads only the first 1,500 characters of a listing, so an item named after that is missed.

A finding on the way: the government feed files a children's foam roller's barcode (021196051706) under a leaf blower recall as well as its own. A barcode match alone would have accused the wrong product.

## Run it

```
npm install
npm test                                  # 37 tests, no keys needed; one kills a run halfway and resumes it
npm run dev                               # the page; without keys it plays a saved run
```

With `ANTHROPIC_API_KEY` in `.env.local`:

```
node --env-file=.env.local agent/cli.ts sample              # check the made-up shop; kill it and run it again
node --env-file=.env.local agent/cli.ts list products.csv   # check your own shop's product export
STATE_DIR=state npm run dev                                 # the live page with state in local files
node --env-file=.env.local checks/4-resume.ts               # a real kill and restart, about $0.05
```

The public page keeps its state in a private Supabase bucket and also needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The checks are in `checks/`. Recorded runs are in `docs/PROOF.md`.

## What it does not do

- It reads words, not photos.
- It does not know recalls before 2023, or food, drugs and cars, which other agencies recall.
- It does not read a shop by its web address. Shopify asks server programs to sign their requests, this one does not, and shops answered it with 429. So a shop gives it its own export file.
- "No match" does not mean an item is safe.
- No real shop owner has used it yet.

## Sources, libraries and models

- **Data:** US Consumer Product Safety Commission recall API and photos (some photos belong to the makers; they are linked, not copied, except in this repo's screenshots). Contains information licensed under the Open Government Licence - Canada, from recalls-rappels.canada.ca.
- **Models:** `claude-haiku-5-5` and `claude-sonnet-5-6`.
- **Libraries:** `@anthropic-ai/sdk`, Next.js, React, TypeScript, Fontsource builds of Familjen Grotesk and Nanum Pen Script. No template.
- **Services:** Vercel, Supabase Storage.
- Built with Claude Code, an AI coding assistant.
