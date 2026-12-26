# Result of the retest: it failed as well

Run once, 2026-12-26, by the rules in `bench/WIDER_2.md`. Every case is in `bench/results/wider-2.json`.

| | Right recall found, of 60 | False alarms, of 60 |
|---|---|---|
| Agent | 57 | **5** |
| Matching titles | 32 | 20 |

| Mark set before the run | Got | |
|---|---|---|
| Find at least 48 of 60 | 57 | passed |
| At most 3 false alarms in 60 | **5** | **failed** |
| "Pull it" about at most 1 clean listing | 0 | passed |
| Ask for a right fact in at least 80% of the listings that leave it out | 20 of 23, 87% | passed |
| Better than matching titles, found minus false alarms | 52 against 12 | passed |

One mark was missed again, so this counts as a fail. As written before the run, there is no third test, and the live page keeps checking products only. 339 model calls, $0.58.
