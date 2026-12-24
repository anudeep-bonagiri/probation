# Kill test, written before it was run

Written 2026-12-24. Nothing below may change after the first run.

**Question:** given the text of a product notice written by another country's agency, can the agent find the right US recall, and stay quiet when the right one is not there?

**Cases.** The US feed links 299 recalls to 296 Canadian notices, and 295 of those have usable text. A hash of each address puts 100 in the building part and the rest in the held-out part, which this test does not touch.
- 40 real: the first 40 of the building part. The right US recall is among all 1,625.
- 40 near misses: the next 40 of the building part that still have another US recall of the same brand or the same kind of product once their own recall is taken away. The right answer is "no match".

**What the agent sees.** Product name, brand and product description from the Canadian notice, cleaned by `bench/notices.ts`. No link, no agency name, no hazard, and the words "recall" and "affected" taken out.

**Counting.**
- Found: the agent names a US recall that links to that notice, with the answer "pull it" or "check the label".
- Wrong accusation: on a near miss, the agent names any recall with either answer.

**Name matching** gets the best cut-off that can be picked with hindsight on these same 80 cases, which favours it.

**The idea is dead if any one of these is true:**
1. The agent finds fewer than 32 of 40.
2. The agent wrongly accuses more than 4 of 40.
3. Name matching does as well: its best (found minus wrong accusations) is equal to or above the agent's.

The prompts may be tried on the 20 wiring notices first. After that, one run on the 80, and that run counts.
