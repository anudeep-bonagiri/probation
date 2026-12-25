# Second held-out result

Run once, 2026-12-24, by the rules in `bench/NEW.md`. Every case is in `bench/results/new.json`. The rivals are counted by `node bench/recount.ts`.

| | Right recall found, of 60 | False alarms, of 53 |
|---|---|---|
| Agent | 56 | 0 |
| This project's own search, no model | 46 | 2 |
| Title matching | 28 | 2 |
| Barcode | 4 | 0 |

183 model calls, $0.52, a median of 4.8 seconds of model time per item. The rivals' cut-offs were picked on the first kill test, scored against all 10,142 recalls. Another cut-off would trade finds for false alarms.

**The 4 misses.** Two notices about furnace drain pans were matched to another recall of the same pans. A range and a refrigerator were cleared because the Canadian notice lists model numbers that the US one does not.

**"Pull it"** was the answer 15 times. Claude read all 15 beside both agencies' texts: none has a limit on units in either text, and one (Hanna Andersson) has an empty-looking "Date Code" column in the Canadian one.

**After this run** one bug was fixed: when a listing had no brand field and its title was exactly the product's name, code saw one fact where there were two. The fix can turn "check" into "pull it" and can call the doubter more often. The reader also stopped keeping the press letterhead and phone numbers of old notices. The table is from before both.
