---
name: vl-model
description: Vellum's screen format. Use when reading or writing Vellum screen JSON, or changing src/model.ts, src/store.ts or scripts/convert-frames.py.
---
# The screen format

`src/model.ts` is the source of truth for fields; the README's File format section is the public description. Keep both in step with any change.

## Shape
- Doc: `{id, device, safe?, safeLand?, radius?, bar?, colors?, themes?, theme?, pages}`. As a folder: one JSON per screen, plus `_doc.json` (`id`, `device`, `safe`, `safeLand`, `radius`, `bar`, `colors`, `themes`, `theme`, `order`). `colors` is the app's own palette over Settings → Vellum; `themes` are named palettes over that, `theme` the one it opens in (`auto`: light / dark as Obsidian is; none: the Obsidian colours, not the first theme). The editor's theme switch is a view choice: it never writes `theme`. `radius` overrides the device's corner (0: square); `bar` is `{style: ios|android|none, fill, ink, time}`.
- Page: `{id, name, parent?, link?, inherit?, mock?, group?, bg?, note?, blocks, land?, marks?}`. `land` is the landscape layout. `marks`: notes on the screen for the people and the agent (`note`, `area`, `line`), never drawn in the design.
- Block: `{id, name, kind, x, y, w, h, bleed?, lock?, fill?, stroke?, sw?, r?, sides?, note?, items}`. `lock` (blocks and items): drawn, but clicks on the screen go through it; it is chosen from the panel lists.
- Item types: `text`, `rect`, `ellipse`, `line`, `img`, `icon`, `row`, `col`, `group` (its `items` each placed in its `w h` box by their own gravity; moved as one).

## Rules
- A block sits at fixed x / y. An item is placed by gravity `g` (`tl`…`br`) with an inward `dx` / `dy`. Sizes are a number, `"hug"` or `"fill"`.
- A text's `align` / `valign` place its words in its own `w h`, apart from `g`; left out, `g` decides as before.
- An `ellipse` with `sweep` is a part of one (`isArc`, `drawArc`): degrees clockwise from `start` (0: the top), its outline along the curve only, its fill a slice; `cap` is `round` or `butt`. No `sweep`: the whole ellipse.
- `rot` turns an item about its middle; `dx dy w h` stay the unturned box's. In the editor `itemBox` measures that box (`flat()` in `render.ts`), `seenBox` the one around it as seen (snapping, lining up). Not on a `line`: `parseDoc` drops it.
- A `line` is a thin box coloured by `fill`, or with `from` and `to` a line between two ends (an id it stays attached to, or a point), `sw` thick, with no `g dx dy w h`: during an edit its move is in `dx dy`, which `settleLine` puts in its points. `arrow`, `head`, `headSize`, `dash` and `v` (words at its middle) work on both. `path` (`elbow`, `curve`) and `bend` only between two ends: `elbow()` and `drawLine` in `render.ts` work out the way, nothing of it is saved.
- `r` is one number or four, `[tl, tr, br, bl]`.
- Don't draw a frame as a `rect` under content: it is hard to select and hard-coded. Use the block's own look (`fill`, `stroke`, `sw`, `r`, `sides`), or a text's own box (`fill`, `stroke`, `sw`, `r`, `pad`; with a set `h` its text is centred).
- A text's box has the same padding on every side, so a text off to one side keeps its rect.
- Colours are theme names (`paper`, `text`, `dim`, `line`, `tile`, `loud`, `accent`) where possible, so they follow the theme. Otherwise use `#hex`.
- Frames: with `inherit`, the parent's blocks are drawn under the page's own. An own block with the same `id` as a frame's block overrides it, so ids must be stable. Item ids should be unique within a page.
- `bleed` lets a block go into the safe areas. Otherwise drags keep it inside, until it is pushed wholly off the screen.
- `rules` in `_doc.json` (#182): checked ones (`check` one of `CHECKS` in `model.ts`, `n`, `words`, `off`) and text ones (`text`). `rulesOf` reads them, keeping only known checks; `src/rules.ts` checks them (real screens only, not mocks) and names each finding in words. A new check needs its entry in `CHECK_INFO`, a case in `checkRules`, and a row in the agent guide's table.
- A block wholly outside the screen (`x >= W`, `y >= H`, `x + w <= 0` or `y + h <= 0`) is a draft: drawn beside the screen in the editor only, never in Show, previews or notes. An agent does not build drafts.
- `mock: true` marks an option to choose from, not a real screen. `group` is what it is an option for ("Sort menu"): mocks with the same real screen above them and the same `group` (case ignored) are compared side by side in Review; none: one group for the whole screen.

- A note's place (#276): `placeNotes` in `editor.ts` puts its text box outside the screen; nothing of that is saved. `about` ties its pin to a block or item. `tx ty` without `hand` from an agent (`by`) is a wish. Marks are written at once (`putMarks`, `saveMarks`), have undo steps of their own, and never make a screen changed: compare designs without them (`design()` in `store.ts`, `bareDoc` in `editor.ts`).

## Writing files
- Keep the one-line-per-block layout from `pageText`: JSON compact, a screen's own fields on the first line. Git diffs depend on it.
- Old files must keep loading: `parseDoc` migrates them. Add to it rather than breaking a field.
- The editor reloads files changed on disk and never overwrites unsaved edits. Check for an unsaved draft before a bulk rewrite.
- `scripts/convert-frames.py` is a dry run without `--write`. Back up the folder before writing, and review the result on screen.
