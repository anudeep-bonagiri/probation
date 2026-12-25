# Final benchmark result

Run once, 2026-12-24, by the rules in `bench/FINAL.md`. Every case is in `bench/results/final.json`.

| | Right recall found, of 155 | False alarms, of 146 | Right calls, of 301 |
|---|---|---|---|
| Agent | 147 | 1 | 292 |
| Name matching, cut-off fixed by the first kill test | 133 | 15 | 264 |
| Barcode | 5 | 0 | 151 |

456 model calls, $0.90, a median of 2.4 seconds of model time per item. The finder had the right recall among its five every time.

**What it got wrong**
- 2 finds named another recall: an IKEA mirror got the later, expanded recall of the same mirror, and a Polaris ATV notice lists Sportsman 450 and 570 models while the feed links it to a Sportsman 1000 recall. The one false alarm is that same Polaris notice.
- 4 finds got "nothing matches": Atomi heaters, a Skip Hop toy part, a fidget bracelet and Epic boilers.
- 2 finds picked the right recall but no fact could be proven word for word: Caframo cabinet heaters and Insignia air fryers.
- **6 of its 61 "pull it" answers were too strong** and should have been "check the label". 2 notices limit the serial numbers in wording the rule missed (Husqvarna snow blowers, Petzl ice axes). 4 are limited only in Canada's notice, and the US text does not say so (Kubota tractors, Recon LT transceivers, Husqvarna trimmers, Rinnai boilers).

**After this run** the missed wording was added to the rule. That can only turn "pull it" into "check the label", so the table is not affected.

**What this does not show.** A notice from another agency is not a shop listing. It often repeats the US wording, which helps every method here.
