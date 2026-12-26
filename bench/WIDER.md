# The test on car seats, tires, equipment, food and medicine, written before it was run

The agent now reads two more agencies: NHTSA (child seats, tires, vehicle equipment) and the FDA (food, supplements, medicine sold without a prescription). None of the earlier tests touches those, so they get their own.

**Frozen:** `agent/` is git tree `c5ed24a6540386f49fbca189ff5f3bf22b785601`, with 10,142 CPSC, 3,720 NHTSA and 34,948 FDA recalls in `data/`.

**Cases** (`bench/wider.json`): 60 recalls, picked by `bench/pick.ts` from a quarter that was kept apart by a hash of the campaign or event number and not looked at while building. 16 car seats, 10 tires, 10 pieces of equipment, 14 foods, 10 medicines. Each gives two listings, 120 in all:
- one of the recalled thing, either with the fact that puts it inside the recall or without it,
- one that is not recalled: the same product made on another date or from another lot, or another product.

The listings were written by Claude from the notices, by the rules in `bench/WRITER.md`. That writer did not see the code or the prompts. The rules in `agent/` were made on 59 other recalls' listings in `bench/wider-build.json`.

**Counting:** found means the agent names the right recall, with "pull it" or "check the label". A false alarm is naming any recall for an item that is not recalled. When the listing leaves out the date or lot, the agent should ask for a fact that settles it.

**It passes if all of these hold:**
1. It finds at least 48 of the 60.
2. It raises at most 3 false alarms in the 60 clean listings.
3. It says "pull it" about at most 1 clean listing.
4. It asks for a right fact in at least 80% of the listings that leave it out.
5. Found minus false alarms is better than plain title matching over the same recalls, with the cut-off that did best on the building set (0.506).

It is run once. If it fails, the version before it stays live and the README says so.
