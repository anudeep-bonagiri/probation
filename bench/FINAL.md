# The final benchmark, written before it was run

Run once. The agent is frozen at `agent/` git tree `eeaf6c3d482b8055de7696c2b484b081e72fe4a0`. It is not the version from the two kill tests: after those, the gate was improved using only their saved answers (whole-phrase names, limits read from the notice's own words, the brand checked by code).

**Cases** (`bench/final.json`): the 155 held-out notices nobody had looked at before. Each is asked once with its US recall among the 1,625. Then 146 of them are asked again with that recall taken away. The other 9 are left out of the second part because another US recall covers the same product, each with the reason written beside it.

**Counting:** found means the agent names a US recall that links to that notice, with "pull it" or "check the label". A false alarm is naming any recall when the right one was taken away.

**Name matching** uses the cut-off the first kill test fixed (0.5083). **Barcode** uses the barcodes in the feed.
