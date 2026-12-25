# Retest result: passed

Run once, 2026-12-24, by the rules in `bench/RETEST.md` (commit c582bf6). Every case is in `bench/results/retest.json`. The first test failed and stays on record in `bench/KILL_RESULT.md`.

| | Found, of 40 | Wrong accusations, of 40 | Right calls, of 80 |
|---|---|---|---|
| Agent | 37 | 0 | 77 |
| Name matching, cut-off fixed by the first run | 36 | 2 | 74 |
| Barcode | 2 | 1 | 41 |

Of the 40 real cases the agent said "pull it" to 10 and "check the label" to 28, one of those 28 for the wrong recall. It said neither on any near miss.

**The 3 it missed**
- Frigidaire and Kenmore ranges: the right recall was among its five candidates and it picked none.
- Build-A-Bear Heartwarming Hugs Bear 2: it picked the right recall, and the doubter then argued the "2" was a different model.
- ESR HaloLock power bank: it named the later, expanded recall of the same power bank (26011). That counts as a miss here.

**The lead over name matching is 3 right calls in 80.** That is small. A notice from another agency repeats much of the US wording, which suits name matching, so this test cannot show how either does on a real shop listing.

**A finding about barcodes.** The one wrong barcode accusation comes from the government feed: a children's foam roller's barcode (021196051706) is filed under a leaf blower recall (24222) as well as its own (24221).

**Who checked, and when.** The near misses were read against the other recalls by Claude, not by a person. 12 of them reuse notices from the first test. The rules were committed at 14:46:13, 2.5 minutes after the failed result was at 14:43:45, so they were written knowing it.

Cost of this run: $0.23. Total so far: $0.61.
