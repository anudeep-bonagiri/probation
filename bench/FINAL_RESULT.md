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
- **9 of its 61 "pull it" answers were too strong** and should have been "check the label". An earlier version of this page said 6; that was too low. In 3 the US notice limits the units in wording the rule missed (DT Swiss wheels, Husqvarna snow blowers, Petzl ice axes). In 6 only Canada's notice gives a limit (Angry Orange, Rinnai boilers, Husqvarna trimmers, Kubota tractors, Recon LT transceivers, Daikin heat pumps). Claude read all 61 beside both texts, not a person.

**Counted again.** After this run the rule for "no match" changed: once a recall is named, only a difference quoted from both texts can clear the item. The same saved answers through today's gate give **148 found and 1 false alarm**, with "pull it" 59 times. The first model alone gives 149 and 4. This project's own search with no model gives 135 and 10. `node bench/recount.ts` does the counting from `bench/results/final-answers.json`.

This set is spent. Its cases were used to check later changes. The newer test is `bench/NEW.md`.

**What this does not show.** A notice from another agency is not a shop listing. It often repeats the US wording, which helps every method here.
