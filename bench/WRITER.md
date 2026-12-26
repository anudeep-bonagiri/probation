# What the writer of the listings was told

The listings in `bench/wider-build.json` and `bench/wider.json` were written by Claude, from the notices alone. The writer did not see the agent's code, its prompts or its answers.

You write listings for a test. You get recall notices picked by a hash. For each notice you use, write two listings the way a second-hand shop or a small general shop writes them: short, uneven, sometimes with a missing detail. Never copy a sentence from the notice. Never write "recall", "recalled" or the hazard.

**Skip** a notice when no such shop would ever sell the thing (a truck axle, a 50 lb sack for factories, fresh food sold at a counter), or when the notice is too thin to tell what the product is. Say why in one short line. Go down the list in order and stop at the number asked for each kind.

**Listing one, the recalled thing.** The pack says which form.
- `full`: the product, and the fact that puts this very unit inside the recall: a date of manufacture for a car seat or helmet, a DOT code for a tire, a lot number or best-by date for food and medicine, the model or part number and tire size when the notice lists them. Write the fact the way a person copies it from a label.
- `silent`: the same product, clearly named, without that fact.

**Listing two, something that is not recalled.** The pack says which form.
- `outside`: the same product, with a fact that puts it outside: made after the last recalled date, a lot the notice does not list, a tire size it does not name. If the notice names no limit at all, write the `other` form instead and say so.
- `other`: a different real product of the same maker, or the same kind of thing from another maker, that none of the notices in the pack covers.
Check `recalls_like_it` before you settle. If one of those covers your clean item too, change the item. Two agencies sometimes publish the same action, so a CPSC notice can be the twin of an NHTSA one.

For every listing give: `recall` (the notice's id), `form`, `title`, `brand` (empty when a shop would leave it out), `text`, and
- `right`: the ids that count as the right recall. For listing one, the notice and any in `recalls_like_it` that cover the very same unit. For listing two, an empty list.
- `needs`: for `silent` only, the facts any one of which a person would have to read off the item to settle it, out of `made`, `model`, `size`, `lot`, `best`. Empty when the notice names no limit, or only one that is not printed on the item, such as the day it was shipped.
