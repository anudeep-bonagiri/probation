# The second held-out test, written before it was run

The first held-out set (`bench/FINAL.md`) is spent: after it ran, the rule for "no match" changed, recalls back to 1973 were added, and the examiner got tools. Its cases were used to check those changes. So this is a new, smaller set, run once.

**Frozen:** `agent/` is git tree `901fd27ceb5d708ba0a8b456f9e03ecd6ae092c4`, with 10,142 recalls in `data/recalls.json.gz`.

**Cases** (`bench/new.json`): 60 Canadian notices linked from recalls before 2023, picked by a hash of their address. None was used before. 53 of them are asked again with their own recall taken away. The other 7 are left out of that part because another recall covers the same product.

**Counting:** as before. Found means the agent names a US recall that links to that notice, with "pull it" or "check the label". A false alarm is naming any recall when the right one was taken away.

**Rivals,** each with one cut-off picked on the first kill test: title matching, and this project's own search with no model. Both now search all 10,142 recalls.
