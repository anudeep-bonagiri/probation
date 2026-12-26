# Result on car seats, tires, equipment, food and medicine: it failed

Run once, 2026-12-26, by the rules in `bench/WIDER.md`. Every case is in `bench/results/wider.json`.

| | Right recall found, of 60 | False alarms, of 60 |
|---|---|---|
| Agent | 59 | **8** |
| Matching titles | 38 | 20 |

| Mark set before the run | Got | |
|---|---|---|
| Find at least 48 of 60 | 59 | passed |
| At most 3 false alarms in 60 | **8** | **failed** |
| "Pull it" about at most 1 clean listing | 1 | passed |
| Ask for a right fact in at least 80% of the listings that leave it out | 23 of 27, 85% | passed |
| Better than matching titles, found minus false alarms | 51 against 18 | passed |

One mark was missed, so the whole test counts as a fail and this version did not go live. 358 model calls, $0.63.
