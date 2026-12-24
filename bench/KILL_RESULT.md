# Kill test result: failed

Run once, 2026-12-24. The rules were committed first (`bench/KILL_TEST.md`, commit 10ec211). Every case is in `bench/results/kill.json`.

| | Found, of 40 | Wrong accusations, of 40 |
|---|---|---|
| Agent | 40 | **7** (limit was 4) |
| Name matching, best cut-off with hindsight | 38 | 10 |
| Barcode | 3 | 0 |

Rule 1 passed (32 needed). Rule 3 passed (40 minus 7 is 33, name matching 28). **Rule 2 failed, so by the rules written before the run the idea is dead.** Work stopped here. The held-out notices have not been touched.

## What the 7 were

All 7 answers were "check the label". None was "pull it". In all 7 the agent named another US recall of the same product line:

| Item | Recall taken away | Recall the agent named |
|---|---|---|
| Igloo 90-quart coolers | 25253, the expansion | 25136, the first recall |
| Igloo 90-quart coolers | 25136, the first recall | 25253, the expansion |
| ESR HaloLock power bank | 26011, the expansion | 25437, the first recall, same model numbers |
| IKEA LETTAN mirror | 24024, the expansion | 23159, the first recall |
| Amana through-the-wall units | 26581 | 26734, a second recall of the same line |
| Vornado SRTH heater | 26532 | 23148, an earlier recall of one date code |
| woom ORIGINAL bikes | 23239 | 25043, a later recall that covers the size 6 |

The test took away one recall and assumed the item was then not recalled. For these 7 that was not true. That is a fault in how the near misses were built, and it was not noticed before the run.

This is an explanation after the fact, not a pass. On the other 33 near misses the agent accused nobody, and name matching does better too: 39 of 40 found with 4 of 33 wrong. Two agencies often write a joint notice in nearly the same words, so this text makes name matching look stronger, and the agent too, than a real shop listing would.

Other limits: 34 of the 40 found were "check the label" and only 6 were "pull it".

## What a fair second test would need

New cases, a near miss only when no other US recall covers the same product line, that check done by a person before the run, and the same limits. Whether to run one is the owner's call.

Cost of the 20 wiring notices and this run: $0.38.
