---
name: vl-ui
description: Vellum's editor UI and its design rules (spacing, sizes, words, buttons, windows). Use when changing panels, controls, colours, number boxes, toasts or anything else the user sees in src/editor.ts or styles.css.
---
# The editor's UI

Every panel uses one system. Reuse these before adding a control:

| Helper | Use |
| :--- | :--- |
| `section(parent, title, fold, {shut, hint})` | A section; a folded one shows its summary in the title |
| `frow(parent, label)` | A row with its label on the left |
| `seg()` | A choice between a few options, in words |
| `menu()` | A dropdown |
| `popMenu(at, build)` / `showMenu()` | Obsidian's menu in the editor's colours; a second click on its button closes it. Never `showAtPosition` alone |
| `num()` + `numberExtras()` | A number box |
| `colors()` / `openPicker()` | A colour bar, named tiles, the picker |
| `hint(text, at)` | A small toast by the button that caused it |

## Design rules
For anything new, and for any part you change. Parts older than these rules are brought in line when they are next worked on.

**Before and after**
- A new panel or window, or a new layout for one, is mocked first, in Vellum's own design (skill `vl-design`), and picked by the user. A small fix goes straight to code.
- Afterwards, look at the real window in Obsidian (skill `vl-test`): at the user's window size, in a dark and a light editor theme.

**Room**
- No empty space without a reason. What a window holds shows without scrolling at its normal size; only a list that grows (screens, changes, colours) scrolls, inside its own frame.
- Short of room: tighten the spacing first, then shorten the words, then use columns. Scrolling comes last.
- Spacing is 2, 4, 6, 8 or 12 px, and one thing sets each gap. A row's `min-height`, its parent's `gap` and its own `margin` add up: three of them made 44 px rows out of 28 px ones.

| Part | Size |
| :--- | :--- |
| A floating window | 320 px wide, 14 px at the sides, 12 px corners |
| A row with a switch or a short value | 28 px high, no gap between rows |
| A row with a box or a choice in it (`frow`) | 32 px high |
| A button | 28 px high, 6 px corners |
| A finger's target on a phone | 44 px |
| A section | 8 px over its title, 6 px under it |

**In line**
- Things of one kind are one size: every key, number box, choice or button in a list is as wide as the widest needs, never as wide as its own words.
- Words and icons sit in the middle of a key, button, tab, number box or choice. Only running text, names in a list and a field to type in start at the left.
- Controls down a page share one column: the same left edge, the same right edge.
- Cards side by side have as many rows, so both end level. A long list is split into even groups by what it is for.
- An icon before every setting and action, the same one everywhere it appears.
- A bar of options has no outline: a quiet track (7% of the text colour over the panel), the chosen option clearly lighter in a dark theme, darker in a light one (26%), its words bold. 4 px between the track's edge and the options, 2 px between options.

**Nothing moves**
- A hint, an error, a count, a unit, an Undo or a ↺ that comes and goes has its room kept from the start (a line with a `min-height`, `visibility` instead of `display`). When it shows, no button, box or row changes its place or size.
- A part that only some choices need (a width and a height for Other Size) stays in view, dimmed, or shows the value in use. It does not push what is under it.
- Words that change on a button or in a line (Copy to Copied) fit in the width it already has. A chosen, bold word has the width of its bold form from the start.
- What appears without room of its own goes over the page (a toast, a menu), not into it. Only a list the user grows, or a page or part the user opens, may move what is below.
- A window with tabs keeps one height in every tab (its body a fixed height, more scrolls inside it), so switching tabs or adding a row never moves it. A window opened from a top-bar button that changes its words (a count) is placed by the button beside it, which doesn't. A list row's icon sits on its first two lines, not centred on the row, so a row that wraps to a third line doesn't move it. In code: the Rules window.
- An empty state (an icon in a circle, a title, a line of help, maybe a control) keeps its icon in one place in every tab: its centre 38 % down the body, the rest hanging under it at fixed gaps (16, 6, then 20 px to a control), one text width (360 px) with balanced lines. Short of room, the whole group moves up. In code: `.vl-hpics.is-none`.
- Mocks show it: draw the hint or the error in at least one state, or keep its room and say so in the note.

**Words**
- `--font-ui-smaller` for controls and labels, `--font-ui-small` for lists, `--font-ui-medium` for a window's title. No sizes of your own, except labels drawn on the stage.
- Titles have a capital on every word (Snap Distance, Hide The Bars): windows, groups, tabs, settings, actions, buttons and choices. Short enough to be a name, not a sentence. Descriptions, tooltips and notes are plain sentences; names the user or a maker gave stay as written (iOS, Weekly plan).
- A button names what it does in one or two words (Save, Copy, Revert), never "OK". The rest goes in its tooltip. No "…" at the end: it looks like words cut off.
- No words cut off or hidden in a button or a choice: shorten them, or give them room.
- A note in a window is one short line. If it needs more, the control is unclear.
- What happened is a small toast by its button (`hint`). An Obsidian notice only when something was left out or failed; it says what, and what to do.

**Buttons**
- One main button (`mod-cta`) a window, first in its row; then the other ways to do it; Cancel last. The phone's writing window keeps Cancel and Done at the two ends of its top bar.
- Buttons in one row are the same width, on one line. If one wraps, shorten its words.
- Words on the accent colour are bold (700), their icon 2.5 px: the accent is the user's, and thin dark words on it are hard to read.
- What can't be undone is `mod-warning` and stands apart from the others.
- A button that can't be used now is dimmed, not hidden, so the row doesn't move. Hidden only where it can never work (no file picker on a phone).

**Windows in the editor**
- They open under (or beside) their button, one at a time. A click outside, Esc or the button again closes them. Review is the exception: a window of its own (see the decisions below).
- A title, a few faint words about what it covers, then ✕. The actions are in a foot under a line, always in view.
- Choices are remembered on the device. They are not a change to the design: no undo step, no unsaved mark.

**Colour**
- Obsidian's variables only. The accent is for what is chosen, what is on and the main button, nothing else.
- Mock, From the agent and Not built keep their own colours everywhere, always with their word or icon beside them.

## Decisions already made (the user tried the alternatives)
- **Number boxes** copy the amount tiles from the ZeLedger app: hold 280 ms and drag up or down; a click types. No arrows, and a plain pointer on hover: the up-down cursor shows only while dragging. During the drag only the value and its bubble update, with one debounced redraw of the phone; the value is saved on release. Labels sit on top and values align right, so nothing is cut off.
- **Colours** are named tiles, not circles, which were hard to read. Recent colours are tiles named by their hex.
- **Two sets of colours in the settings.** Editor theme (`UI_COLORS` in `render.ts`) overrides Obsidian's variables on the editor only. Screen colours are the phones' named colours. A screen colour naming an overridden variable reads a `--vlr--…` copy of Obsidian's value, so the editor theme never changes a screen.
- **Settings colour cards** show their preview above the colours, never pinned while scrolling (it looked like a glitch); long lists are pages with ‹ › arrows, and the cards start folded. Pointing at a colour outlines every part of the preview it paints (`data-use`); hover colours switch their element into that state (`data-state`).
- **Esc never closes the editor.** It lets go one level at a time (item, block, screen) and stops there; closing is the window's or the phone's close button.
- **Review is a real window of its own** (called History until 0.14, and still in the code) on a computer (`HistoryWindow`, a pop-out the editor draws in; a sheet on a phone): 760 × 500 the first time, dragged and resized by its edges as any window, its place and size kept. Its pin makes it a child of the editor's window: in front of the editor, not of other programs. The line between the pictures and the list (232) drags; narrower by default was tried and cut too many names. No counts in the list; a name that is cut shows all of it on hover (`full`).
- **Before and After are the real screens, drawn small** (`histPair`, `picSharp`), as the mocks are, the changed block ringed. Outlines were tried: a block that changed its look but not its size looked the same twice. Distances and sizes show only when they changed.
- **Review folds into a bar** over the stage (`drawHistBar`) with its key, or when Before or After is clicked while its window lies over the screen (`histOver`); beside the screen, the window stays. The bar has its own strip, so a fitted screen fits under it. Mocks close with the key instead: the mock stays on the screen. It opens on the tab used last.
- **No eyedropper.** It was built three ways and removed: Chromium's magnifier ring is red and can't be restyled, it vanishes across monitors, and capturing the screen ourselves meant a snapshot of the user's desktop.
- Choices are words (Real / Mock, Across / Down), not unexplained icons.
- The right panel shouldn't look like a copy of a well-known design tool's inspector. The Gravity panel's phone diagram is the kind of thing that makes it Vellum's own.
- The stage and the screens list keep their scroll position across redraws.
- The editor window opens maximized, and the ribbon button raises an open editor.
- Toasts stay small and next to their button.

## Styling
Use Obsidian's CSS variables so every theme works, in light and dark. Prefix classes with `vl-`. Buttons need `.vl .vl-x` specificity to beat Obsidian's defaults. Don't assume a colour is visible: `paper` and `tile` are nearly the panel's own colour in dark themes.

## Obsidian's review
Its lint runs on every release. Keep new code clear of it: no `el.style.x = …` with a fixed value (a class, `setCssProps` or `setCssStyles`), no `document.createElement` (`createDiv` / `createEl` from an element of the right window), and in CSS no `!important`, `:has`, `columns` / `break-inside` or `text-decoration`. The full list and what is left on purpose: the Vellum note in the vault (`Notes/Vellum.md`, Obsidian's review).
