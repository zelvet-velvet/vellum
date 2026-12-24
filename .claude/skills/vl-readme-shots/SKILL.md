---
name: vl-readme-shots
description: Retaking the README's screenshots (editor, overlays, Show, map, the agent demo). Use when the user asks to update, retake or add a README image, or when a UI change makes one out of date.
---
# README screenshots

Every image in the README is taken the same way, so a redo is this list, not a rediscovery. Read `vl-test` first (remote
debugging, `scripts/cdp.mjs`). The user may be working in Obsidian: ask before a reload, and put the editor back as it was.

## Setup
- **Vault**: the Ledgerline vault (path in `AGENTS.local.md`), screens in `Docs/Design/Screens`. Its blocks are named
  from a capture, so most names are messy; **Sort** on Holdings is the clean one for anything that shows a reference.
- **Plugin**: install `main` there first (`npm run install-vault -- <vault>`), then reload Vellum (it closes the editor;
  reopen with the command `vellum:open`). The editor window title is `Vellum · Docs/Design/Screens - ledgerline`.
- **Light screens**: run `scripts/shots/light.js` in the editor window. Phones go light, the editor stays dark, so the
  design stands out. Run it again after any reload. It also lightens the tiles the screen files hard-code to `#121214`.
- **Screens list open** (the left rail) for the editor shot; a page opens by clicking its row.
- Find what to click with an `eval` that reads `getBoundingClientRect()`, never from old coordinates: the window size
  changes. `cdp.mjs` coordinates are CSS pixels; its screenshots are device pixels (×1.25 on this machine).

## The cards
The seven big pictures (`assets/cards/`) are Vellum screens: `README card · 1` to `7` in the design Ledgerline, in the
maintainer's design vault. Change a card there first, then draw the pictures again; never edit a PNG.

`python3 scripts/readme-cards.py <vault> <lucide icons folder> [card ...]` draws them with Vellum's own renderer
(`scripts/shots/draw.mjs`, no Obsidian). It needs the `icons` folder of the `lucide-static` package, a Chromium, and the
fonts Anton, Segoe UI and Consolas where the browser finds them (on Linux through fontconfig). Without Anton the phones'
large words come out thin and wide: look at every card.

- **One idea a card, clear to a reader who has never seen Vellum**: a short headline, and at most three steps with the same numbers on the
  picture and under it.
- **Vellum's interface is always a real screenshot** (the vault's `Screens/Images/readme-cards/real-*.png`), never drawn: a drawn one
  makes the editor look worse than it is. When Vellum's look changes, take these again.
- **Review** (cards 3 and 4): both at 720 × 640, scale 3, the list 168 wide, so the two cards match.
- **You** is orange, **Agent** is yellow with the terminal icon, on every card: one size, the tag always at the lower
  right of its arrow, never over a number. Green is for the steps.
- What a step points at gets **four green corners**, never a full frame; on a light screen they have a dark edge
  (`#17181C`, 4 px; selected lines have 2 px, tags 3 px). The rest of
  that phone screen is dimmed (36%); the marked part keeps its full brightness. The frame or the corners
  stand a little off the part, and the light fills exactly the rectangle inside them: never under or past them. On the map
  card every screen is dimmed but the two being edited. On card 1
  the figure and the phone are dimmed; the website and the tablet are not. Things to
  compare get a bracket under them. The number is at the left, centred on what it marks.
- **Things stand on the belt itself**, dimmed (35%), with no plain panel behind them: `belt-1248.png` and `belt-1440.png`, drawn with
  `readme-banner.py`'s `floor` and `belt8`. Only card 1, the editor, has the editor's black. A screenshot is cut out of its background
  (`…-cut.png`), and a real window keeps a grey edge (`#6A6A73`, 2 px).
- **Card 5's file is drawn as an editor window** (the one window that isn't Vellum's): the file's name in a tab, keys, words and numbers in
  a colour each, and the same green corners round a part as on the phone,
  joined by a two-way arrow. No numbers: they are for steps.
- **Lock what the card stands on** (the belt picture, a screenshot, a dimming layer), each a block of its own, and the small
  shapes a mark is made of: a click then takes the phone, the words or the whole mark.
- A speech bubble's tail points at who is speaking.

**The README shows the cards; the detail is folded** (`<details>`) under them. A new feature gets a line in a fold, not a new picture.
A card's caption is one line that adds something: never the steps already on the picture. Each fold has a title and one line saying what is in it.

The pictures from before the cards are no longer in the README, only in `assets/`: `editor.png`, `map.png`, `agent.png`, `overlay.png`, `show.png`
and `screens/`. `measure.gif` is still used, in a fold. What follows is how they were taken, for when one is wanted again.

## The shots
All dark Obsidian theme, light screens. Images in `assets/`, the same file names, both READMEs' captions updated.

| File | What it shows | How |
| :--- | :--- | :--- |
| `screens/debt.png` `invest.png` `log.png` `goals.png`, `mix.png` | The top row (Debt, Invest, Log, Goals) and the Mix screen beside its JSON in "With your agent" | `node scripts/shots/phones.mjs "Vellum ·" scripts/shots/light.js <outdir> Debt Invest Log Goals Mix`: each in Show, Fit, phone only, at double resolution, all the same size |
| `overlay.png` | An overlay **in use**, on the big list in the middle (what readers see first) | Holdings; Overlays → Columns: 3, margin 16, gutter 12. The list's prices don't quite sit on column 2, so for the shot: copy `Holdings.json` to the scratchpad, set the list block's price and % texts (`g` `tl`, `dx` 150–290, no `fill`) to `"g": "tr", "dx": 136`, take the shot, copy the backup back and check its `md5sum`. Choose the names, prices and values (click VOO twice, Shift+click the rest, **one click per `cdp.mjs` run**). Clip round phone and toolbar |
| `show.png` | Show: the way here above, arrows beside | Holdings in Show; **the same clip size as `overlay.png`** |
| `agent.png` | A terminal conversation above the editor | Below |

Shift+click: `{"drag":[x,y,x,y,8]}` (modifier 8 = Shift). A long step list can hang mid-drag and leave the mouse held:
send `{"release":[x,y]}` and check the file. Hash the screen file first (`md5sum`) and check it after: a
click that lands on a chosen item can nudge it. If the editor shows **Save**, press undo until it shows **Saved**.

## The agent demo
Short and easy to read beats real-and-messy: a real session prints whole JSON files and pushes the request off screen.

1. A Windows Terminal (WSL) with `claude` running in the Ledgerline vault, font about 20 pt. Find its handle with
   `scripts/shots/windows.ps1` (run with `powershell.exe -File`; scripts must sit on a Windows path, e.g. `%TEMP%`).
2. `/clear`, then one setup message telling it to answer the next message with exactly the reply you wrote, no tools.
3. In Vellum choose **Sort**, press **Copy reference**: `[Docs/Design/Screens/Holdings.json › Sort (sort-298)]`.
4. Paste it into the terminal, add the request, send. Then type the next request and **don't send it**.
5. Shrink the window (`scripts/shots/terminal.ps1`, about 1400 × 440) until only the demo shows: Ctrl+L doesn't clear
   Claude Code's screen; the setup scrolls off instead. Capture it with `scripts/shots/capture-window.ps1`.
6. The screen file must already show the result the reply describes (make the change by hand if needed).
7. Capture the stage and panel with Sort chosen **and the Copy reference hint showing**: `node scripts/shots/hover.mjs
   "Vellum ·" <button x> <y> <out.png> <clip x y w h>` (a hint shows only in a focused window; this emulates focus).
   Stack the two with `scripts/shots/stack.ps1`.
8. Mark the flow with `scripts/shots/arrow.ps1`, numbered: **1** a box round the Copy reference button and its hint (its label above the box with a small gap, right-aligned),
   **2** a box round the pasted reference ("paste it, say what to change"), **3** an arrow from it to the block ("the
   block you copied"), routed through empty space (the gaps between lines, the stage beside the phone). Never across text.

The caption says what the reader does (Copy reference, then what to change), not that the session was unscripted.

## After
- Leave no change behind: the screen files as they were (`git -C <vault> status`), the editor on its page, overlays off.
- Check every image by eye, then both READMEs: captions and alt text describe what is in the new image.
