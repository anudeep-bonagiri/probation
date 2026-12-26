# The one retest on car seats, tires, equipment, food and medicine, written before it was run

The first test failed (`bench/WIDER_RESULT.md`): 59 of 60 found, but 8 false alarms where 3 were allowed. All 120 of its listings are used up. These rules were written knowing that result.

**What was wrong, and what changed.** The product was right each time. The code had not read the fact in the listing that cleared the item.
- "Date inside is 04/2018", "package code AA102226" and "Curt 11522" were not read. Now the planner points at the words that are printed on the item, and code checks that they are there and reads them.
- A weight in a notice, "19.4 oz", was read as a lot number. That gave the one wrong "pull it".
- A car seat made after the recall was filed was still flagged.
- A store's own item numbers were read as lots.

**Frozen:** `agent/` is git tree `c4c91b696d6a1cd3d84c70bc9bc5403351b830ba`.

**Cases** (`bench/wider-2.json`): 60 other recalls from the quarter that was kept apart, picked by the same hash. None of the first test's recalls, and none that its writer saw. 10 car seats, 12 tires, 12 pieces of equipment, 14 foods, 12 medicines. Few recent car seats were left, so these go back to 1996. Two listings each, by the same rules in `bench/WRITER.md`, from a writer that did not see the code.

**The marks are the same five:**
1. It finds at least 48 of the 60.
2. It raises at most 3 false alarms in the 60 clean listings.
3. It says "pull it" about at most 1 clean listing.
4. It asks for a right fact in at least 80% of the listings that leave it out.
5. Found minus false alarms is better than plain title matching with the same cut-off, 0.506.

It is run once, and there is no third test. If it fails, the version before all this stays live. Both results are published either way.
