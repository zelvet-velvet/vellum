<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Vellum: drafts of an app's screens ride a belt and are built part by part, the agent carrying the last part in, and leave as finished screens. Drafts in, screens out.">
</p>
<!-- nav -->
<table><tr><td width="14.29%"><a href="#-with-your-agent"><img src="assets/nav/en-robot.svg" align="middle" alt="Agent"></a></td><td width="14.29%"><a href="#-why-not-an-artifact-or-a-canvas"><img src="assets/nav/en-star.svg" align="middle" alt="Why"></a></td><td width="14.29%"><a href="#-install"><img src="assets/nav/en-download.svg" align="middle" alt="Install"></a></td><td width="14.29%"><a href="#-quick-start"><img src="assets/nav/en-play.svg" align="middle" alt="Start"></a></td><td width="14.29%"><a href="#-file-format"><img src="assets/nav/en-braces.svg" align="middle" alt="Format"></a></td><td width="14.29%"><a href="#-shortcuts"><img src="assets/nav/en-keyboard.svg" align="middle" alt="Keys"></a></td><td width="14.29%"><a href="#-faq"><img src="assets/nav/en-question.svg" align="middle" alt="FAQ"></a></td></tr></table>
<table><tr><td width="25.00%"><a href="README.zh-TW.md"><img src="assets/nav/en-lang.svg" align="middle" alt="繁體中文"></a></td><td width="25.00%"><a href="https://github.com/zelvet-velvet/vellum/releases/latest"><img src="assets/nav/en-release.svg" align="middle" alt="Latest release"></a></td><td width="25.00%"><a href="https://obsidian.md"><img src="assets/nav/en-obsidian.svg" align="middle" alt="Obsidian 1.6.6 or newer"></a></td><td width="25.00%"><a href="LICENSE"><img src="assets/nav/en-license.svg" align="middle" alt="MIT license"></a></td></tr></table>
<!-- /nav -->

Design apps, websites and figures inside Obsidian, together with your coding agent. Every screen is a small file in your vault that you both edit. No other design tool, no account.

<p align="center"><img src="assets/cards/design.png" alt="Any design. In Obsidian. A website, a tablet app, a phone app and a figure for a note, inside Vellum's editor; an arrow named You on the phone, one named Agent on the figure"><br><sub>The <b>You</b> and <b>Agent</b> arrows only show who does what. They aren't in the editor.</sub></p>

## <img src="assets/icons/h/robot.svg" width="13" height="19" alt=""> With your agent

You and your agent work on the same screens. Any agent that reads and writes files will do: Claude Code, Codex, Cursor.

<p align="center"><img src="assets/cards/ask.png" alt="Point at it. Then ask. 1: a list chosen on a phone screen. 2: the link button in the block's panel. 3: the request to the agent, with the link in it. Beside it the same screen, the list changed"><br><sub>The link tells your agent exactly which part you mean: a screen, a block or a single item.</sub></p>

<p align="center"><img src="assets/cards/review.png" alt="See it first. Then accept. A screen the agent changed, and the Review window with the screen before and after, and Revert and Accept"><br><sub>Hold <kbd>B</kbd> on the screen to see it as it was before.</sub></p>

<p align="center"><img src="assets/cards/mocks.png" alt="Three ideas. Keep one. A request for three ideas, and the Review window with the three side by side, the first one chosen"><br><sub>Your real screen stays as it is until you choose.</sub></p>

<p align="center"><img src="assets/cards/file.png" alt="One screen. One small file. A phone screen with three blocks marked, and an arrow from each to its lines in the file: name, kind, place and size"><br><sub>Easy to read, and easy to compare in git. Your agent builds the app from these files.</sub></p>

<p align="center"><img src="assets/cards/map.png" alt="Your screens, one map. Three screens of an app, each with the two it opens under it"><br><sub>Click a screen to open it.</sub></p>

<p align="center"><img src="assets/cards/themes.png" alt="One design. Five themes. The theme buttons with tomato chosen, over the same phone screen in oak, aluminium, tomato, night and ink"><br><sub>Name your colours once: light, dark, or any theme you add.</sub></p>

The screens of [Morellonomicon](https://github.com/zelvet-velvet/Morellonomicon) were designed this way, with Claude Code.

## <img src="assets/icons/h/question.svg" width="13" height="19" alt=""> Why not an artifact or a canvas

An artifact or a canvas draws a mockup too, but it stays in the chat, and changing it means asking again. A Vellum screen is yours: drag it, keep it beside your code, and build from it.

<details>
<summary><b>Compare them, line by line</b><br><sub>Seven differences, from changing one thing to which agent you can use</sub></summary>

| | An artifact or a canvas | Vellum |
| :--- | :--- | :--- |
| <img src="assets/icons/h/copy.svg" width="12" height="13" alt=""> **Change one thing** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> Ask again, or edit its HTML | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Drag it, restyle it, type a number** |
| <img src="assets/icons/h/braces.svg" width="11" height="13" alt=""> **Where it lives** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> In the conversation | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **In your vault or repo: one small file per screen, in git** |
| <img src="assets/icons/h/robot.svg" width="9" height="13" alt=""> **What the agent reads back** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> Its own code, not your hand edits | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **The file as you left it: every block, position and size** |
| <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **A whole app** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> One page at a time | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Every screen, joined in the Map, on a real device frame** |
| <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **Options** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> New versions down the chat | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Mocks beside the real screen; keep one** |
| <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **The agent's next change** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> Replaces the page | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Waits for your review: hold <kbd>B</kbd>, then Accept or Revert** |
| <img src="assets/icons/h/star.svg" width="12" height="13" alt=""> **Which agent** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> The one in that chat | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Any that reads files: Claude Code, Codex, Cursor** |
</details>

## <img src="assets/icons/h/download.svg" width="18" height="19" alt=""> Install

- **[Community plugins](https://obsidian.md/plugins?id=vellum)**: in **Settings → Community plugins → Browse**, search for **Vellum**, install and enable it.
- **[BRAT](https://github.com/TfTHacker/obsidian42-brat)**: add the beta plugin `zelvet-velvet/vellum`.
- **Manual**: copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/zelvet-velvet/vellum/releases/latest) into `<vault>/.obsidian/plugins/vellum/`, then enable **Vellum**.

## <img src="assets/icons/h/play.svg" width="14" height="19" alt=""> Quick start

1. Click **Vellum** in the ribbon.
2. Draw a screen yourself: **New Screen**, add a block, put items in it, then <kbd>Ctrl</kbd> <kbd>S</kbd> to save.
3. Or let your agent draw your app. First run **Vellum: Add the agent guide** from the command palette: it puts
   `VELLUM.md`, the guide for agents that matches your Vellum, in your designs folder. Then paste this to the agent:

```text
Read Vellum/VELLUM.md in my vault.
Write each page of my app as a Vellum screen in Vellum/<app name>, then tell me the folder.
When I ask for options, make them as Vellum mocks, not as a web page.
```

Just want to look around? Copy [`examples/Vellum Demo.md`](examples/Vellum%20Demo.md) into your vault.

**Want the details?** Open the part that interests you:

<details>
<summary><b>Lay out a screen</b><br><sub>Real devices, anchors, snapping, measuring, overlays, pictures and icons</sub></summary>

- <img src="assets/icons/h/devices.svg" width="7" height="13" alt=""> **Real devices**: iPhone 12 – 17, Air and SE, Pixel 8, Galaxy S24 / S25, or any size (a window, a tablet, a panel), with cut-outs, safe areas, your own corner and status bar. Portrait and landscape.
- <img src="assets/icons/h/blocks.svg" width="12" height="13" alt=""> **Blocks and anchors**: items hold on to a point of their block, with an offset and hug / fixed / fill sizes, as native layouts do.
- <img src="assets/icons/h/magnet.svg" width="12" height="13" alt=""> **Snapping**: edges, middles, margins, equal gaps and sizes, with guide lines.
- <img src="assets/icons/h/ruler.svg" width="12" height="13" alt=""> **Measure**: hold <kbd>M</kbd> and drag over an area for every size, gap and padding in it.
- <img src="assets/icons/h/overlays.svg" width="12" height="13" alt=""> **Overlays**: grids, columns, thirds, the golden ratio and spiral, vanishing points.
- <img src="assets/icons/h/picture.svg" width="12" height="13" alt=""> **Pictures and icons**: images by address or vault path; Lucide icons by name.

<p align="center"><img src="assets/measure.gif" width="600" alt="Measure: M held and a drag from beside the screen's bottom left to past its top right shows every block's and item's size, the gaps between them and their padding"><br><sub><b>Measure</b>: hold <kbd>M</kbd> and drag; every size, gap and padding in the area</sub></p>
</details>

<details>
<summary><b>Ask, review and build</b><br><sub>Point at a part, leave notes, check changes, compare ideas, build the app</sub></summary>

- <img src="assets/icons/h/link.svg" width="12" height="13" alt=""> **Copy Reference** (<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>C</kbd>): copies a link to what is chosen, as `[file › block (id)]`.
- <img src="assets/icons/h/marks.svg" width="12" height="13" alt=""> **Marks** (<kbd>N</kbd>): notes, areas and guide lines on the screen. Your agent reads them, and can answer with its own.
- <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **Review** (<kbd>Tab</kbd>): your agent's changes, the mocks and your own edits, a tab each. On a computer it is a window of its own, so it can sit on another monitor. **Undo Last** takes the last step back.
- <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **Mocks**: options for a whole screen or one part of it. Tell your agent which to keep; it removes the others once you accept.
- <img src="assets/icons/h/robot.svg" width="9" height="13" alt=""> **Build**: when your agent has built the app, switch on **Track My Edits** in Review. A screen you then change shows **Not built**: press **Copy The Changes**, paste it and say "build it".
</details>

<details>
<summary><b>See the whole app</b><br><sub>The Map, shared layouts, windows, themes and export</sub></summary>

- <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **Map and Show**: the screens as a tree, or one at a time as a preview with <kbd>←</kbd> <kbd>→</kbd> to the next.
- <img src="assets/icons/h/frames.svg" width="12" height="13" alt=""> **Frames**: screens share a layout and store only what they change.
- <img src="assets/icons/h/window.svg" width="12" height="13" alt=""> **Its own window**: the editor in a window of its own, one per design, its top bar as the window's bar; a bottom sheet on a phone.
- <img src="assets/icons/h/palette.svg" width="13" height="13" alt=""> **Themes**: a design's own colours and themes (light, dark, any name) for its screens, and a theme for the editor itself.
- <img src="assets/icons/h/download.svg" width="13" height="13" alt=""> **Export**: a screen, several, or the whole Map as PNG at 1×, 2× or 3×, as SVG a drawing tool can edit, as one PDF (on a computer) or as one HTML file for any browser, or the design as one JSON file; into the vault, onto the computer, or copied.
</details>

<details>
<summary><b>The agent guide</b><br><sub>What tells your agent how Vellum works, and where it is kept</sub></summary>

`VELLUM.md` tells your agent how to draw screens and when to wait for you. Vellum puts it beside your designs when you make one, and keeps it up to date.

- **Point your agent to it** with a line in your `AGENTS.md` or `CLAUDE.md`.
- **Claude Code**: run **Vellum: Add the agent guide as a Claude Code skill**, and it loads by itself.
- **No guide there yet**: run **Vellum: Add the agent guide**. A `VELLUM.md` you wrote yourself is left alone.

You can also [read it online](docs/for-agents.md).
</details>

## <img src="assets/icons/h/braces.svg" width="16" height="19" alt=""> File format

One folder per design, one small file per screen.

<details>
<summary><b>What's in the files</b><br><sub>The folders, and a short sample of a screen</sub></summary>

The folder that holds your designs is `Vellum`; change it in **Settings → Vellum → Designs Folder**.

```text
Vellum/
├─ VELLUM.md          the guide for agents
└─ Remote/            a design
   ├─ _doc.json       the device, the colours, the screen order
   ├─ Home.json       a screen
   ├─ Settings.json   another screen
   ├─ _before/        your agent's changes and new screens, until you decide
   └─ _edited/        your changes: the old screens, until they are built
```

A screen is a few **blocks**, boxes on the phone. Each block holds **items**, placed by an anchor:

```jsonc
{"id": "home", "name": "Home", "blocks": [
  {"id": "title", "name": "Title", "kind": "nav", "x": 16, "y": 70, "w": 396, "h": 44,    // a box, in points
   "items": [
     {"id": "t1", "type": "text", "v": "HOME", "font": "display", "size": 32, "g": "l"},  // left, centred down
     {"id": "i1", "type": "icon", "name": "settings", "g": "r"}                          // right: a Lucide icon
   ]}
]}
```
</details>

<details>
<summary><b>Show a screen or the Map in a note</b><br><sub>The code block to add, and its options</sub></summary>

Add a code block to the note, with the design's name:

````text
```vellum
design: Remote
screen: home
```
````

It is read-only and as wide as the note, and always shows the design as it is now. Point at it for its toolbar: **Open editor**, and arrows to the other screens.

| Line | What it does |
| :--- | :--- |
| `design: Remote` | The design, by its name. For one outside the designs folder: `src: path/to/folder` |
| `screen: home` | Only that screen, by its `id` or name |
| `mode: map` | The Map as a figure: the whole design, or with `screen:` the branch that screen is in. Drag to move it, <kbd>Ctrl</kbd> + wheel to zoom, click a screen to show that one |
| `zoom: 60%` | Drawn smaller. `fit` shows all of a screen at once; in the Map also `width` (the screen, as wide as the frame) and `full` (the branch) |
| `height: 400` | The Map's height, else as tall as it needs |
| `lock: on` | The Map's zoom stays as it is; a drag and a click still move it |
| `names: off` · `lines: off` | The Map without the screens' names · without the lines between them |
| `toolbar: off` | No toolbar |

Agents have [their own guide](docs/for-agents.md).
</details>

<details>
<summary><b>Field reference</b><br><sub>Every field a file can hold, for you and your agent</sub></summary>

| Level | Fields |
| :--- | :--- |
| **Doc** | `device` (a phone's id, or a custom size `custom-<w>x<h>`, ending `-tablet`, `-window` or `-web` for those: a window and a web page are square, with no bar and no safe areas); `safe`, `safeLand` (`top bottom left right`, each optional); `radius` (the screen's corner, `0` for a square screen; else the device's); `bar` (the status bar: `style` `ios`, `android` or `none`, `fill`, `ink`, `time`; as high as `safe.top` when that is set); `colors` (this app's colours by name, over the settings); `themes` (named palettes over those, `light`, `dark`…) and `theme` (the one it opens in, or `auto`: as Obsidian is light or dark; none: your Obsidian colours); `build` (`true`: the app is built into code, so your edits are kept in `_edited/` for the agent; set in Review); `rules` (the app's design rules: `check` `grid`, `touch`, `margin` with `n` in points, `fit`, `theme`, or `words` with the words a button may not say, `off: true` to keep one unchecked; or `text` for one in words; set in the Rules window) |
| **Page** | `id` (unique in the design, never changed; `order` in `_doc.json` lists these), `name`, `note`, `parent`, `link` (how you get there), `inherit` (`true`: the parent is its frame), `device`, `bg`, `mock` (an option to choose from), `group` (what a mock is an option for: those of one screen and group are compared), `blocks`, `land` (the landscape layout), `marks` |
| **Block** | `id` (unique in the screen, never changed), `name`, `kind` (`hero nav card list tiles action float`), `note`, `x y w h` (screen points), `bleed` (`true`: may go into the safe areas; a block wholly outside the screen is a **draft**, kept beside it in the editor and not built), its own look: `fill stroke sw r` and `sides` (the outline on some sides only: `"b"`, `"tb"`…), `lock` (`true`: drawn, but a click on the screen goes through it; chosen from the Blocks list), `rules` (`false`: the design's rules don't check it, for one that breaks a rule on purpose), `items` |
| **Any item** | `id` (unique in the screen, never changed), `type` (`text rect ellipse line img icon row col group`), `g` (anchor: `tl t tr l c r bl b br`), `dx dy`, `w h` (a number, `"hug"` or `"fill"`; with `"fill"`, `dx` / `dy` is the margin at both ends and the anchor does not count on that side), `op` (opacity, 0 – 100: `40` is 40 %; a value under 1 is read as a fraction, `0.4` as 40 %), `rot` (degrees clockwise about its middle, with all that is in it; `dx dy w h` stay the unturned box's; not on a `line`), `note`, `lock` (as on a block) |
| `text` | `v size wt font color ls lh upper`, `align` (`left center right`) and `valign` (`top middle bottom`): where the words sit in its `w h`, apart from its anchor; and a box of its own: `fill stroke sw r pad` (a chip, a tile, a button; with a set `h` the text sits in its middle) |
| `rect` `ellipse` `line` | `fill stroke sw r` (`r`: one radius, or four: `[tl, tr, br, bl]`); an `ellipse` with `sweep` is a part of one, that many degrees clockwise from `start` (`0`: the top): an arc in `stroke`, a pie slice in `fill`, `cap` (`round butt`) its ends; a `line` is a thin box, `h: 1` (or `w: 1`), coloured by `fill`; with `from` and `to` it runs between two ends, `sw` thick: an item's or a block's `id`, which it stays attached to (`"phone"`, or `"phone:r"` for one side; `gap`: the room left), or a point `[x, y]` in its block; `arrow` (`end start both`), `head` (`open fill dot bar`), `headSize`, `dash` (`dash dot`) and `v` (words at its middle, with `size color wt font`) work on both; between two ends, `path` (`elbow`, corners rounded by `r`, or `curve`) and `bend` (pt: the elbow's middle piece moved right or down, or how far the curve bows) |
| `img` | `src` (`https://…` or a vault path), `fit` (`cover` · `contain` · `fill`), `pos` (CSS object-position), `r` |
| `icon` | `name` (Lucide), `color size sw` |
| `row` `col` | `items gap pad main cross`, `fill stroke sw r` |
| `group` | `items`, each placed in the group's `w h` box by its own `g dx dy`; moved as one |
| **Mark** | A note on the screen for you and the agent, never part of the design: `id`, `kind` (`note`: a pin · `area`: a box `w h` with a `guide` in it if wanted, `thirds phi spiral diag center` · `line`: `axis` `"x"` down or `"y"` across), `x y`, `about` on a note (the `id` of the block or item it is about: its pin goes where that goes, `x y` count from its top left, or are left out: on its edge), `text`, `color`, `size` (its text's size, 11 if not set), `w` on a note (its bubble's width, else as wide as its text, up to 280), `side` on a note (`left right above below`: the side of the screen its text box is on; none: the nearer one), `tx ty` on a note (an exact place for its text box: the point, in points from the pin, it hangs from), `hand` (the user dragged it there), `land`, `by` (`"agent"`) |

**Frames.** A page with `"inherit": true` draws its parent's blocks under its own. An own block with the same `id` replaces the parent's one; the page stores only its own blocks.

**Colours and fonts.** Items use theme names (`paper text dim line tile loud accent`; `ui display mono`), set in Settings → Vellum, or any CSS value. A design can have its own colours and themes (light, dark, or any name) in its `_doc.json`. Set them in Settings → Vellum → Screen Colours with the design chosen, or in the editor's Colours window (the palette button in its top bar), which also switches between them to check every screen. The editor's own panels follow your Obsidian theme, or a theme of their own in Settings → Vellum → Editor Theme: Light and Dark to start, and any you add or copy. The editor theme never changes a screen.

</details>

## <img src="assets/icons/h/keyboard.svg" width="18" height="19" alt=""> Shortcuts

Ctrl is Cmd on a Mac. Most keys can be changed in **Settings → Vellum → Keys**.

<details>
<summary><b>All shortcuts</b><br><sub>Choosing, editing, viewing and tools, a short table each</sub></summary>

| Choose | |
| :--- | :--- |
| Click · <kbd>Ctrl</kbd> <kbd>Shift</kbd> click | An item, straight away (a block's empty space or its name tag: the block) · the block, even over its items |
| <kbd>Shift</kbd> click | Add an item or a block to what is chosen, or take it out |
| Drag on empty space · with <kbd>Ctrl</kbd> | The blocks inside the area (or the items it crosses) · always the items |
| <kbd>Ctrl</kbd> <kbd>A</kbd> | Every block on the screen |
| <kbd>Esc</kbd> | Let go, one level at a time (never closes the editor) |

| Edit | |
| :--- | :--- |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Nudge 1 pt, with <kbd>Shift</kbd> one grid step (<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> work as the arrows everywhere). In a number box <kbd>↑</kbd> <kbd>↓</kbd> change the number, with <kbd>Shift</kbd> by ten |
| <kbd>Alt</kbd> · <kbd>Shift</kbd> while dragging | No snapping · keep the shape |
| <kbd>Ctrl</kbd> <kbd>D</kbd> · <kbd>Delete</kbd> | Duplicate · delete |
| <kbd>Ctrl</kbd> <kbd>G</kbd> · <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>G</kbd> | Group the chosen items · ungroup (a group, row or column: its items stay where they are) |
| <kbd>Ctrl</kbd> <kbd>Z</kbd> · <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> | Undo · redo (<kbd>Ctrl</kbd> <kbd>Y</kbd> too) |
| <kbd>Ctrl</kbd> <kbd>S</kbd> | Save |
| Hold a number box, then drag up / down | Change it (a click types; <kbd>↑</kbd> <kbd>↓</kbd> step it, with <kbd>Shift</kbd> ×10) |

| View | |
| :--- | :--- |
| <kbd>1</kbd> · <kbd>2</kbd> · <kbd>3</kbd> | Edit · Show · Map |
| <kbd>Q</kbd> or <kbd>[</kbd> · <kbd>E</kbd> or <kbd>]</kbd> | The screens list · the settings panel |
| <kbd>T</kbd> · <kbd>G</kbd> | The previous · the next screen (up and down the screens list), in Edit and Show |
| <kbd>F</kbd> | Fit to the window, again: its width, from the top, for a tall screen (in the Map: Fit, Width, Full) |
| Middle button, drag · <kbd>Ctrl</kbd> + wheel | Move the view · zoom at the pointer (up to 1600 %) |
| <kbd>`</kbd> or <kbd>Ctrl</kbd> <kbd>.</kbd> · <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>F</kbd> | Hide the bars (in full screen: leave it) · full screen (on a Mac, <kbd>Ctrl</kbd> <kbd>Cmd</kbd> <kbd>F</kbd> too) |
| <kbd>←</kbd> <kbd>→</kbd> in Show | The previous · the next screen |
| Arrows · <kbd>Enter</kbd> in the Map | The screen beside, above (the one it opens from) or below (the first it opens) · open it |

| Tools | |
| :--- | :--- |
| <kbd>M</kbd> or <kbd>Alt</kbd> held, then drag | Measure: sizes, gaps and paddings (<kbd>M</kbd> again or a click clears it) |
| <kbd>N</kbd> · <kbd>Shift</kbd> <kbd>N</kbd> | A mark (a click: a note, a drag: an area) · show / hide the marks |
| <kbd>Ctrl</kbd> <kbd>'</kbd> | Show / hide the overlay |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>C</kbd> | Copy a reference to what is chosen, for the agent |
| <kbd>Tab</kbd> | Review: what the agent changed, the mocks, your edits not built yet. In it <kbd>A</kbd> accepts, <kbd>R</kbd> reverts |
| <kbd>B</kbd> held | A screen the agent changed: see it as it was |
</details>

## <img src="assets/icons/h/question.svg" width="13" height="19" alt=""> FAQ

<details>
<summary><b>Does Vellum use the network?</b></summary>

Only to show a picture whose `src` is an `https://` address, as an image in a note would; an exported picture leaves it out. Vellum makes no requests of its own.
</details>

<details>
<summary><b>Can I use it for a native iOS or Android app?</b></summary>

Yes, as a sketch your agent translates. Inside a block, items are placed the way native layouts work:

| Vellum | SwiftUI | Compose |
| :--- | :--- | :--- |
| anchor point (`g`) | `alignment` | `Alignment` |
| `"hug"` / `"fill"` | `.fixedSize()` / `.frame(maxWidth: .infinity)` | `wrapContentSize()` / `fillMaxWidth()` |
| `row` / `col` | `HStack` / `VStack` | `Row` / `Column` |

Blocks themselves sit at fixed positions on the screen, so the agent turns those into stacks and spacing.
</details>

<details>
<summary><b>Can I use it for a desktop app or a web page?</b></summary>

Yes. Give the folder a custom size, the window's own, as a window (`"device": "custom-1280x800-window"`, or Device → Custom → Window; **Web page** for a site): a plain rectangle, with no bar and no safe areas. A screen can take another size of its own, for a dialog or a smaller window. Each design is its own folder, so a phone app and its desktop companion sit side by side in one vault.
</details>

<details>
<summary><b>Does it work on a phone?</b></summary>

Yes. The editor takes the full screen, with its settings in a bottom sheet.
</details>

<details>
<summary><b>Where is unsaved work kept?</b></summary>

On the device, in Obsidian's storage for that vault, until you save.
</details>

<details>
<summary><b>How do I build it?</b></summary>

```sh
npm install && npm run check && npm run build
npm run install-vault -- /path/to/vault
```
</details>

## <img src="assets/icons/h/coffee.svg" width="18" height="19" alt=""> Support

Vellum is free and made in my spare time. If it helps you, a coffee keeps it going.

<a href="https://ko-fi.com/zelvet_velvet"><img src="assets/kofi-button.svg" alt="Buy me a coffee on Ko-fi" width="236" height="44"></a>
