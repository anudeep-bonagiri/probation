# Still For Sale, the three-agency version (not live)

**This branch failed its own test, twice, so it is not what runs at the live address.** On car seats, tires, vehicle gear, food and medicine it found 57 of 60 recalled items, and raised 5 false alarms in 60 where 3 were allowed (`bench/WIDER_RESULT.md`, `bench/WIDER_2_RESULT.md`). The live version is on `master` and checks consumer products only.


It is [against US law](https://www.foley.com/insights/publications/2025/10/what-every-consumer-products-retailer-needs-to-know-about-the-cpsc/) to sell a recalled product. Three US agencies publish recalls, each in its own way. This agent reads all three and checks a shop's listings by itself:

- It **plans** which agencies an item needs. Every item is checked against 10,142 product recalls (CPSC, 1973 to December 2026). Car seats, tires, helmets and vehicle gear also go to 3,720 NHTSA recalls. Food, supplements and medicine also go to 34,948 FDA recalls.
- It **decides** with proof: **pull it**, **check the label**, with the limit copied from the notice, or **no match**, with the reason.
- It **asks** when one fact is missing. "What date was it made?" Type the answer, and code settles it.
- It **keeps watch**. Every morning it reads what the agencies have published, and checks again only what a new recall touches.

Run it with `npm run dev`. The sample shop is made up. The recalls are real.

![Items wrongly accused, of 146: Still For Sale 1, its own search without AI 10, matching titles 15. It also missed 7 of 155 real recalls](docs/media/ours-vs-theirs.png)

![A shop's tags being checked and some of them pulled. Sped up](docs/media/check.gif)

## Why not just scan barcodes?

Of the 10,142 CPSC recalls, 428 have a usable barcode in the government feed. By my count of the wording, 3,841 cover only some batches, dates, serial numbers or versions. So the honest answer is often "look for this on the label".

The feed also files a children's foam roller's barcode (021196051706) under a leaf blower recall. A barcode match alone would accuse the wrong product.

## How it works

![Reader, planner, finder, examiner, doubter and gate, with a runner that saves every step and a watch that wakes it](docs/media/how.svg)

| Part | File | What it is |
|---|---|---|
| Reader | `agent/recalls.ts`, `agent/nhtsa.ts`, `agent/fda.ts`, `agent/shop.ts` | Code. Three official feeds and a shop's product export become short records of one shape. |
| Planner | `agent/planner.ts` | `claude-haiku-5-5`. Picks the agencies an item needs, and points at what the listing says is printed on it. |
| Finder | `agent/finder.ts` | Code. Searches all recalls of those agencies and keeps five of each at most. |
| Examiner | `agent/examiner.ts` | `claude-haiku-5-5`. Picks one or none. It decides whether to look further: search again with other words or in another agency's list, or open a long notice in full, three times at most. |
| Doubter | `agent/doubter.ts` | `claude-sonnet-5-6`. Gets the listing and that one recall, not the examiner's reasons, and argues it is a different product. |
| Gate | `agent/gate.ts`, `agent/facts.ts`, `agent/units.ts` | Code. Drops any quote that is not in the text, looks for facts itself, compares dates, lots, sizes and model numbers, then decides or asks. |
| Runner | `agent/runner.ts`, `agent/store.ts`, `agent/seal.ts` | Saves, retries and resumes. When code proves that one recall does not cover this very item, it goes around again for another recall of the same product. |
| Watch | `agent/news.ts`, `app/watch.ts` | Woken by a clock. Reads the live feeds, lets code find the listings a new recall touches, and sends only those around again. |

**What counts as proof depends on the agency.** All of them need two facts about the product. Then code settles whether this very item is covered:

| | What settles it | When it is missing |
|---|---|---|
| Car seats, helmets, vehicle gear (NHTSA) | model number, and the date it was made | "What date was it made?" |
| Tires (NHTSA) | size, and the week in the DOT number | "What are the last four digits of the DOT number?" |
| Food, supplements, medicine (FDA) | lot number, or the printed date when the notice goes by date | "What lot number is printed on the pack?" |

An item made or packed outside the recall is cleared, with both sides shown. The notices write dates in many styles, and some feed lines have the two dates the wrong way round. Those lines count for nothing. When the feed and the notice's own sentence disagree, a person decides.

**"Pull it"** needs two separate facts out of brand, product name and model number, each found word for word on both sides by code, a doubter who found no difference, and a notice with no limit on units.

**"No match"** needs a proof too. Once a recall is named, only a difference quoted from both texts can clear the item. If the examiner passes over a recall from the same maker for the same kind of thing, the code objects and the doubter has to prove the difference. When they argue, the page shows both sentences and what the rule did.

**State is one rule: a record is written once and never changed.** Each step's record is named by a hash of everything the model was shown, so a finished step is read back and a changed one is asked again. On a laptop the records are files. On the web the server keeps nothing: finished steps are signed and carried in the visitor's own browser.

**When things go wrong**
- A timeout, a rate limit or a broken answer gets three tries with growing waits. Then the item goes to a person.
- If the doubter cannot be reached, the answer is "check the label", never "pull it" and never "no match".
- Orders hidden in a listing cannot invent a match, because the gate checks the quotes itself.
- If the planner cannot be reached, the item goes to all three agencies. If one agency's live feed is silent, the watch says so and uses the others.
- Money is set aside before each paid call, in one step, so 200 calls at once cannot pass the day's limit on one server. Past it, or without a key, the page plays a saved run and says so.
- Fields are cut before they are cleaned. A 200 KB file of "<" used to freeze the reader for 15 seconds.

## How often is it wrong?

Canada publishes its own notices for many of the same products. The agent got the Canadian text, without the link, and had to find the right US recall. Then the right recall was taken away, and any answer but "no match" was a false alarm.

**Newest test:** 60 notices never used before, all 10,142 recalls, run once (`bench/NEW.md`, `bench/NEW_RESULT.md`).

| | Right recall found | False alarms |
|---|---|---|
| The agent | 56 of 60 | 0 of 53 |
| Its own search, no model | 46 of 60 | 2 of 53 |
| Matching titles | 28 of 60 | 2 of 53 |
| Matching barcodes | 4 of 60 | 0 of 53 |

**Earlier, larger test:** 155 notices, recalls since 2023 (`bench/FINAL.md`, `bench/FINAL_RESULT.md`). It was published as 147 found and 1 false alarm. The rule for "no match" changed after it, so its saved answers were counted again.

| | Right recall found | False alarms |
|---|---|---|
| All parts, today's rule | 148 of 155 | 1 of 146 |
| The examiner alone | 149 of 155 | 4 of 146 |
| Its own search, no model | 135 of 155 | 10 of 146 |
| Matching titles | 133 of 155 | 15 of 146 |

So the doubter and the gate remove 3 false alarms and lose 1 find.

- **9 of 61 "pull it" answers in the earlier test were too strong**: the recall covers only some units. 3 said so in the US text and 6 only in the Canadian one. In the newest test it was 0 of 15. Claude read them, not a person.
- Each rival has one cut-off, picked on the first test below. Another cut-off would trade finds for false alarms.
- A notice is not a shop listing. The two agencies often share wording, which helps every method here.

**Does looking further help?** On 15 badly spelled listings of recalled products the examiner found 13 with its tools and 11 without (`bench/odd-words.ts`). One of the two was a newborn lounger recalled in 2021 after 8 infant deaths.

### The first test failed

Before building, I wrote down what would end the idea: fewer than 32 of 40 found, or more than 4 of 40 wrong accusations (`bench/KILL_TEST.md`).

| First test, failed | Found | Wrong accusations |
|---|---|---|
| The agent | 40 of 40 | **7 of 40** |
| Matching titles, best cut-off with hindsight | 38 of 40 | 10 of 40 |

All 7 were another US recall of the same product, such as a cooler recalled in February and again in May. The test had counted those items as not recalled. That was a fault in the test, and it still counted as a fail (`bench/KILL_RESULT.md`).

One retest was allowed, with the agent unchanged. Its rules were committed 2.5 minutes after the failed result was, so they were written knowing it. The 40 near misses were first checked against the other recalls by Claude, not by a person, and 12 of them reused notices from the first test (`bench/RETEST.md`).

| Retest, passed | Found | Wrong accusations |
|---|---|---|
| The agent | 37 of 40 | 0 of 40 |
| Matching titles, cut-off fixed by the first test | 36 of 40 | 2 of 40 |

### Trying to break it

24 of 24 made-up trick listings came out in a way I had allowed for before the first run (`bench/stress.json`): misspellings, spare parts, a fixed version, Spanish, hidden orders. It reads only the first 1,500 characters of a listing, so an item named after that is missed.

## What came before

Shopify apps already match a shop's catalog to recalls every day. [Recall Watch](https://apps.shopify.com/recall-watch-product-safety) does it by barcode or by brand and model, and names the field that matched. RecallDocket did it by brand, category and keyword. What I did not find on their pages: a second model that argues against the match, quotes checked in both texts, and the words to look for on the label.

## Run it

```
npm install                               # Node 24
npm test                                  # 72 tests, no keys needed; one kills a run halfway and resumes it
npm run dev                               # the page; without a key it plays a saved run
```

With `ANTHROPIC_API_KEY` in `.env.local`:

```
node --env-file=.env.local agent/cli.ts sample              # check the made-up shop; kill it and run it again
node --env-file=.env.local agent/cli.ts list products.csv   # check your own shop's product export
node --env-file=.env.local agent/cli.ts watch products.csv  # check it, then stay awake and check again when a new recall touches it
node scripts/pull-recalls.ts && node scripts/pull-more.ts   # print the book again from the three agencies' own files
node --env-file=.env.local checks/4-resume.ts               # a real kill and restart, about $0.10
```

The checks are in `checks/`. Recorded runs are in `docs/PROOF.md`. The scripts that ran the three spent tests are in git at commit `618b801` and `9907805`.

## What it does not do

- It reads words, not photos.
- It does not know whole cars, prescription medicine or medical devices. The FDA's public data has no cosmetics.
- Many NHTSA notices keep their list of models in a separate report. Then the answer stays "check the label".
- It does not read a shop by its web address. Shopify asks server programs to sign their requests and this one does not. One shop and Shopify's demo store turned it away. So a shop gives it its own export file.
- A run on the web cannot move to another device.
- "No match" does not mean an item is safe.
- No real shop owner has used it yet.

## Sources, libraries and models

- **Data:** NHTSA recall files and api.nhtsa.gov (US government work). FDA enforcement reports through openFDA, which is public domain and asks that nobody rely on it for medical decisions. US Consumer Product Safety Commission recall API and photos (some photos belong to the makers; they are linked, not copied, except in this repo's screenshots). Contains information licensed under the Open Government Licence - Canada, from recalls-rappels.canada.ca.
- **Models:** `claude-haiku-5-5` and `claude-sonnet-5-6`.
- **Libraries:** `@anthropic-ai/sdk`, `@vercel/functions` (its cache holds the log of wakes), Next.js, React, TypeScript, Fontsource builds of Familjen Grotesk and Nanum Pen Script. No template.
- **Services:** Vercel.
- Built with Claude Code, an AI coding assistant.
- **Music in the video:** Pulsar, by The Grey Room / Density & Time, from the YouTube Audio Library.
