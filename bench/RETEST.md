# The one retest, written before it was run

Written 2026-12-24, after the first kill test failed (`bench/KILL_RESULT.md`): 7 wrong accusations, limit 4. All 7 near misses turned out to be covered by a second US recall of the same product, which the test had not checked for. One retest was allowed after that result was reported. There is no third.

**Frozen.** Nothing in `agent/` or `data/` changes between the two runs. The `agent/` folder is git tree `65ff8289a1b086cfbca9506d6a0fe2b58496783e` in both.

**Pass marks, unchanged:** at least 32 of 40 found, at most 4 of 40 wrong accusations. Found and wrong accusation mean what they meant in `bench/KILL_TEST.md`.

**One rule is different.** In the first test, name matching doing as well also failed the idea. Here it is reported as a number and does not decide the result.

**Cases** (`bench/retest.json`, with the reason beside every one):
- 40 real: the first 40 held-out notices. They are retired from the final benchmark, which keeps the other 155.
- 40 near misses: those same 40 with their own recall taken away, then the first test's 40 finds with theirs taken away, in the same hash order. A case is kept if another recall of the same brand or kind is left, and if no other US recall covers the product. For that second part every recall was searched by brand (full text) and by product type (name and title), and the hits were read. 28 come from the retired notices and 12 from the first test's finds, which the agent has seen as finds but never as near misses. 4 were left out because another recall covers them.
- So 28 notices are used twice, once with their recall in the pile and once without.

**Also reported:** "pull it" and "check the label" apart, and name matching on the same 80 with the cut-off fixed by the first run (0.5083), not picked afterwards.

If this fails, work stops for good.
