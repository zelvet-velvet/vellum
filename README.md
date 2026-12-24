<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Vellum: drafts of an app's screens ride a belt and are built part by part, the agent carrying the last part in, and leave as finished screens. Drafts in, screens out.">
</p>
<!-- nav -->
<table><tr><td width="14.29%"><a href="#-why-not-an-artifact-or-a-canvas"><img src="assets/nav/en-star.svg" align="middle" alt="Why"></a></td><td width="14.29%"><a href="#-install"><img src="assets/nav/en-download.svg" align="middle" alt="Install"></a></td><td width="14.29%"><a href="#-quick-start"><img src="assets/nav/en-play.svg" align="middle" alt="Start"></a></td><td width="14.29%"><a href="#-with-your-agent"><img src="assets/nav/en-robot.svg" align="middle" alt="Agent"></a></td><td width="14.29%"><a href="#-file-format"><img src="assets/nav/en-braces.svg" align="middle" alt="Format"></a></td><td width="14.29%"><a href="#-shortcuts"><img src="assets/nav/en-keyboard.svg" align="middle" alt="Keys"></a></td><td width="14.29%"><a href="#-faq"><img src="assets/nav/en-question.svg" align="middle" alt="FAQ"></a></td></tr></table>
<table><tr><td width="25.00%"><a href="README.zh-TW.md"><img src="assets/nav/en-lang.svg" align="middle" alt="繁體中文"></a></td><td width="25.00%"><a href="https://github.com/zelvet-velvet/vellum/releases/latest"><img src="assets/nav/en-release.svg" align="middle" alt="Latest release"></a></td><td width="25.00%"><a href="https://obsidian.md"><img src="assets/nav/en-obsidian.svg" align="middle" alt="Obsidian 1.6.6 or newer"></a></td><td width="25.00%"><a href="LICENSE"><img src="assets/nav/en-license.svg" align="middle" alt="MIT license"></a></td></tr></table>
<!-- /nav -->

Design apps, websites and figures inside Obsidian, together with your coding agent: no other design tool, no account. Each screen is a small JSON file in your vault, so your agent reads exactly where everything is and edits the same files you do.

- **Any design**: a phone app, a desktop window, a web page, an Obsidian plugin, a report or a note's figures. Several designs share a vault, each in its own folder.
- **Point and ask**: click a block, copy its link, tell your agent what to change, and watch the screen update.
- **You decide**: see the agent's change before and after, or compare a few ideas side by side. Nothing is final until you accept.
- **The whole flow**: the Map shows how the screens connect, so you and the agent work out the app's logic, not just its pixels.

<p align="center"><img src="assets/cards/design.png" alt="Any design. In Obsidian. A website, a tablet app, a phone app and a figure for a note, inside Vellum's editor; an arrow named You on the phone, one named Agent on the figure"><br><sub>A website, a tablet app, a phone app and a note's figure, all in one editor. The <b>You</b> and <b>Agent</b> arrows in these pictures only show who does what; the editor has none.</sub></p>

<table>
  <tr>
    <td width="25%"><img src="assets/screens/debt.png" alt="The Debt screen: what is left to pay, flip-card numbers"></td>
    <td width="25%"><img src="assets/screens/invest.png" alt="The Invest screen: cash waiting to invest, the market"></td>
    <td width="25%"><img src="assets/screens/log.png" alt="The month's spending: left to spend, daily budget"></td>
    <td width="25%"><img src="assets/screens/goals.png" alt="The Goals screen: funds and what is coming up"></td>
  </tr>
</table>

<p align="center"><sub>Screens of Ledgerline, a personal finance app built in Obsidian, designed in Vellum with Claude Code. Every number is made up.</sub></p>

## <img src="assets/icons/h/question.svg" width="13" height="19" alt=""> Why not an artifact or a canvas

**A mockup you can grab, keep and build from.** Claude artifacts and ChatGPT or Gemini canvas draw one too; Vellum is made for what comes after: changing it by hand, keeping it next to your code, and building it with your agent.

| | An artifact or a canvas | Vellum |
| :--- | :--- | :--- |
| <img src="assets/icons/h/copy.svg" width="12" height="13" alt=""> **Change one thing** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> Ask again, or edit its HTML | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Drag it, restyle it, type a number** |
| <img src="assets/icons/h/braces.svg" width="11" height="13" alt=""> **Where it lives** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> In the conversation | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **In your vault or repo: one small file per screen, in git** |
| <img src="assets/icons/h/robot.svg" width="9" height="13" alt=""> **What the agent reads back** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> Its own code, not your hand edits | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **The file as you left it: every block, position and size** |
| <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **A whole app** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> One page at a time | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Every screen, joined in the Map, on a real device frame** |
| <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **Options** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> New versions down the chat | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Mocks beside the real screen; keep one** |
| <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **The agent's next change** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> Replaces the page | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Waits for your review: hold <kbd>B</kbd>, then Accept or Revert** |
| <img src="assets/icons/h/star.svg" width="12" height="13" alt=""> **Which agent** | <img src="assets/icons/h/cross.svg" width="9" height="13" alt=""> The one in that chat | <img src="assets/icons/h/check.svg" width="12" height="13" alt=""> **Any that reads files: Claude Code, Codex, Cursor** |

## <img src="assets/icons/h/star.svg" width="18" height="19" alt=""> How it works

1. **You lay out** a screen on the phone, or ask the agent to draft it.
2. **Vellum keeps it** as one small file per screen, one block per line: easy to read, small diffs.
3. **The agent reads and writes** the same files, and builds the app from them. Its changes wait for your review.

Colours, fonts and icons come from your Obsidian theme, so a plugin's mockup already looks like the plugin.

### Lay out

- <img src="assets/icons/h/devices.svg" width="7" height="13" alt=""> **Real devices**: iPhone 12 – 17, Pixel 8, Galaxy S24 / S25, or any size (a window, a tablet, a panel), with cut-outs, safe areas, your own corner and status bar. Portrait and landscape.
- <img src="assets/icons/h/blocks.svg" width="12" height="13" alt=""> **Blocks and anchors**: items hold on to a point of their block, with an offset and hug / fixed / fill sizes, as native layouts do.
- <img src="assets/icons/h/magnet.svg" width="12" height="13" alt=""> **Snapping**: edges, middles, margins, equal gaps and sizes, with guide lines.
- <img src="assets/icons/h/ruler.svg" width="12" height="13" alt=""> **Measure**: hold <kbd>M</kbd> and drag over an area for every size, gap and padding in it.
- <img src="assets/icons/h/overlays.svg" width="12" height="13" alt=""> **Overlays**: grids, columns, thirds, the golden ratio and spiral, vanishing points.
- <img src="assets/icons/h/picture.svg" width="12" height="13" alt=""> **Pictures and icons**: images by address or vault path; Lucide icons by name.

<p align="center"><img src="assets/measure.gif" width="600" alt="Measure: M held and a drag from beside the screen's bottom left to past its top right shows every block's and item's size, the gaps between them and their padding"><br><sub><b>Measure</b>: hold <kbd>M</kbd> and drag; every size, gap and padding in the area</sub></p>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/overlay.png" alt="Three columns over the Holdings screen; the list's names start on column 1, its prices end on column 2, its values end on the right margin"><br><sub><b>Overlays</b>: the list's names, prices and values on three columns</sub></td>
    <td width="50%" align="center"><img src="assets/show.png" alt="Show: the Holdings screen alone as a preview, arrows to the screens before and after it beside it"><br><sub><b>Show</b>: the screen alone, <kbd>←</kbd> <kbd>→</kbd> to the next; its name in the top bar shows the way here</sub></td>
  </tr>
</table>

### Work with your agent

- <img src="assets/icons/h/copy.svg" width="12" height="13" alt=""> **Copy reference**: one key copies the chosen screen, block or item as `[file › block (id)]`, ready to paste with what to change.
- <img src="assets/icons/h/marks.svg" width="12" height="13" alt=""> **Marks**: pinned notes, named areas and guide lines on the screen, for you and the agent. The agent can answer with marks of its own.
- <img src="assets/icons/h/review.svg" width="13" height="13" alt=""> **Review its changes**: a screen the agent changed shows **From the agent**. Hold <kbd>B</kbd> to see it as it was, then **Accept** or **Revert**; **Undo Last** takes the last step back.
- <img src="assets/icons/h/window.svg" width="12" height="13" alt=""> **The Review window** (<kbd>Tab</kbd>): the agent's changes, the mocks and your own edits, a tab each. On a computer it is a window of its own: move it anywhere, also onto another monitor, and resize it; its pin keeps it in front of the editor. Click **Before** or **After** to see that one on the screen itself.
- <img src="assets/icons/h/select.svg" width="11" height="13" alt=""> **Mocks**: ask for two or three options and keep the one you like. They sit beside the real screen, which stays as it is until you choose.

<p align="center"><img src="assets/cards/ask.png" alt="Point at it. Then ask. 1: a list chosen on a phone screen. 2: the link button in the block's panel. 3: the request to the agent, with the link in it. Beside it the same screen, the list changed"><br><sub><b>Point and ask</b>: <b>1</b> click a block, <b>2</b> copy its link, <b>3</b> paste it to your agent and say what to change</sub></p>

<p align="center"><img src="assets/cards/review.png" alt="See it first. Then accept. A screen the agent changed, and the Review window with the screen before and after, and Revert and Accept"><br><sub><b>Review</b>: <b>1</b> your agent edits the screen, <b>2</b> compare before and after, <b>3</b> <b>Accept</b> or <b>Revert</b></sub></p>

<p align="center"><img src="assets/cards/mocks.png" alt="Three ideas. Keep one. A request for three ideas, and the Review window with the three side by side, the first one chosen"><br><sub><b>Mocks</b>: <b>1</b> ask for a few ideas, <b>2</b> compare them side by side, <b>3</b> tell your agent which one to keep</sub></p>

<p align="center"><img src="assets/cards/file.png" alt="One screen. One small file. A phone screen with three blocks marked, and an arrow from each to its lines in the file: name, kind, place and size"><br><sub><b>One small file</b>: each block on the screen is a few lines in its file, and you and your agent edit the same one (shortened here)</sub></p>

### See the whole app, and what changed

<p align="center"><img src="assets/cards/map.png" alt="Your screens, one map. Three screens of an app, each with the two it opens under it"><br><sub><b>Map</b>: every screen and how you get to it; click one to open it</sub></p>

<p align="center"><img src="assets/cards/themes.png" alt="One design. Five themes. The theme buttons with tomato chosen, over the same phone screen in oak, aluminium, tomato, night and ink"><br><sub><b>Themes</b>: name your colours once; pick a theme and every screen changes with it</sub></p>

- <img src="assets/icons/h/map.svg" width="11" height="13" alt=""> **Map and Show**: the screens as a tree, or one at a time as a preview with <kbd>←</kbd> <kbd>→</kbd> to the next.
- <img src="assets/icons/h/frames.svg" width="12" height="13" alt=""> **Frames**: screens share a layout and store only what they change.
- <img src="assets/icons/h/window.svg" width="12" height="13" alt=""> **Its own window**: the editor in a window of its own, one per design, its top bar as the window's bar; a bottom sheet on a phone.
- <img src="assets/icons/h/palette.svg" width="13" height="13" alt=""> **Themes**: a design's own colours and themes (light, dark, any name) for its screens, and a theme for the editor itself.
- <img src="assets/icons/h/download.svg" width="13" height="13" alt=""> **Export**: a screen, several, or the whole Map as PNG at 1×, 2× or 3×, or the design as one JSON file; into the vault, onto the computer, or copied.

## <img src="assets/icons/h/download.svg" width="18" height="19" alt=""> Install

- **[Community plugins](https://obsidian.md/plugins?id=vellum)**: in **Settings → Community plugins → Browse**, search for **Vellum**, install and enable it.
- **[BRAT](https://github.com/TfTHacker/obsidian42-brat)**: add the beta plugin `zelvet-velvet/vellum`.
- **Manual**: copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/zelvet-velvet/vellum/releases/latest) into `<vault>/.obsidian/plugins/vellum/`, then enable **Vellum**.

## <img src="assets/icons/h/play.svg" width="14" height="19" alt=""> Quick start

1. Click **Vellum** in the ribbon. The editor opens on a new, empty design (**New Design**, in the list at its top left, starts another and asks what it is for: a phone, a tablet or a window).
2. **New Screen**, add a block, place items in it.
3. **Ctrl+S** to save.

Want sample screens? Copy [`examples/Vellum Demo.md`](examples/Vellum%20Demo.md) into your vault.

## <img src="assets/icons/h/robot.svg" width="13" height="19" alt=""> With your agent

Vellum is built for working with a coding agent: you and the agent edit the same files. Any agent that reads and writes files works (Claude Code, Codex, Cursor); no plugin API, no server.

Changes go both ways, and each way waits for the other side:

```mermaid
flowchart LR
    D["Agent drafts the screens"] --> V["You, in Vellum"]
    V -- "Copy reference or a mark:<br>what to change" --> C["Agent changes a screen"]
    C -- "From the agent: hold B,<br>then Accept or Revert" --> V
    V -- "you edit and save:<br>Not built" --> B["Agent builds the app"]
    B -- "deletes the _edited copy" --> V
```

- **The agent changes, you review.** Choose a block, **Copy reference**, say what to change (or pin a note on the screen). The screen it changes shows **From the agent**: hold <kbd>B</kbd> to see it as it was, then **Accept** or **Revert**, there or in **Review** (<kbd>Tab</kbd>).
- **You edit, the agent builds.** Once the agent builds the app from the screens, switch on **Track My Edits** in **Review**, under **My Edits**. Then the screens you move and restyle by hand show **Not built**: **Copy For Agent** there, paste it to the agent and say "build it".

<p align="center"><img src="assets/agent.png" alt="1: Copy reference on the Dock block, its hint showing. 2: the reference pasted into Claude Code with what to change, a one-line reply, the next request typed. 3: the Dock on the phone, its search button now solid ink"><br><sub><b>1</b> Copy reference on a block, <b>2</b> paste it to the agent with what to change, <b>3</b> the block on the phone changes with its file.</sub></p>

<table>
  <tr>
    <td width="36%" valign="top"><img src="assets/screens/mix.png" alt="The Mix screen"></td>
    <td valign="top">

The card with the mix bars, as its file holds it:

```json
{"name": "Mix vs your target", "kind": "card",
 "x": 16, "y": 323, "w": 396, "h": 183, "items": [
  {"type": "text", "v": "MIX VS YOUR TARGET", "size": 12},
  {"type": "text", "v": "5 WARNINGS", "dx": 286, "color": "dim"},
  {"type": "text", "v": "ETFs", "dy": 29, "size": 15},
  {"type": "rect", "dy": 54, "w": 396, "h": 16, "fill": "dim"}
]}
```

One screen is one small file. The agent reads exactly where each thing is, and changes only what it needs to.

</td>
  </tr>
</table>

Start your agent with this; the [guide for agents](docs/for-agents.md) tells it what Vellum can do:

```text
Read github.com/zelvet-velvet/vellum/blob/main/docs/for-agents.md.
Write each page of my app as a Vellum screen in Vellum/<app name>, then tell me the folder.
When I ask for options, make them as Vellum mocks, not as a web page.
```

<details>
<summary><b>What the agent guide teaches</b> (<code>VELLUM.md</code>, about 450 lines)</summary>

- **Frame first**: the design's folder, its device and safe areas, its colours as theme names, before any screen.
- **One item per part**: each label, value, icon and button its own item, every block named, so you can choose and drag any of it.
- **Read before writing**: the file again before each change, and change only what a reference or a mark points at.
- **Options are mocks**, sub screens you compare in Vellum, not a web page.
- **A change to a real screen waits for you**: its old copy goes in `_before/` until you accept or revert it.
- **Your edits wait for the agent**: in a design built into code, a screen you change keeps its last built copy in `_edited/`, so "build my Vellum edits" is enough.
- **Build from the screens**: anchors are alignment, `dx dy` padding, `hug` / `fill` wrap and fill; colours and fonts are tokens.
- **Keep them in step**: when the built app changes, its screens change too.

It ships with Vellum as `VELLUM.md` in the folder that holds your designs (`Vellum/VELLUM.md`, beside `Vellum/Remote/`, `Vellum/Console/`), written when you make a design in a folder that has none; for designs made before, run **Vellum: Add the agent guide**. Point your agent to it once, e.g. a line in your `AGENTS.md` or `CLAUDE.md`. For Claude Code, **Add the agent guide as a Claude Code skill** (`.claude/skills/vellum/`) loads it by itself. Each copy matches the Vellum you have and is written again when Vellum updates; a `VELLUM.md` you wrote yourself is left alone. Online: [docs/for-agents.md](docs/for-agents.md).
</details>

<details>
<summary><b>The mock workflow</b>: options to compare, one to keep</summary>

1. Ask for two or three options of a screen. The agent writes them as sub screens marked `"mock": true`, with a `group` that says what they are options for ("Sort menu").
2. They show as **Mock** everywhere: a dashed outline and its own colour in the Map, a tag in the list, and **N mocks to choose** in the top bar opens each in turn.
3. Step through them in **Show** (<kbd>←</kbd> <kbd>→</kbd>), or side by side in **Review → Mocks**, one group at a time: a screen can have options for its sort menu and for its chart, each compared on its own.
4. Say which one to keep. The agent copies it over the real screen (the old one waits in `_before/` for your **Accept**) and deletes that group's options once you accepted.
</details>

<sub>The screens of [Morellonomicon](https://github.com/zelvet-velvet/Morellonomicon) and Ledgerline were designed this way, with Claude Code.</sub>

## <img src="assets/icons/h/braces.svg" width="16" height="19" alt=""> File format

One folder per design, one small file per screen, the designs side by side with the agent guide. The folder that holds them is set in **Settings → Vellum → Designs Folder** (`Vellum` at first), with what the ribbon button opens:

```text
Vellum/
├─ VELLUM.md          the guide for agents
└─ Remote/            a design
   ├─ _doc.json       the device: size, safe areas, corner, status bar; the design's colours; the screen order
   ├─ Home.json       a screen
   ├─ Settings.json   another screen
   ├─ _before/        screens as they were before the agent changed them, until you accept or revert the change
   └─ _edited/        built into code only: screens as they were last built, before you edited them, until the agent builds your edits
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

Show the screens in a note with a code block `vellum` holding `design: Remote`, the design's name (`src: path/to/folder` for one outside the designs folder); add the line `screen: home` (an `id` or a name) to show just that screen, read-only and as wide as the note, with a toolbar over it on hover: Open editor and arrows to the other screens (`toolbar: off` leaves it out); `zoom: 60%` draws it smaller, `zoom: fit` all of it at once. With `mode: map` it is the Map as a figure, of the whole design or, with `screen:`, of the branch that screen is in: drag it, <kbd>Ctrl</kbd> + wheel zooms, and its toolbar has **Fit** (the screen), **Width** (the screen, as wide as the frame) and **Full** (the branch). A click on a screen shows that one. It opens in Fit with `screen:`, else in Full, in a frame as tall as that needs; `zoom:` (`fit`, `width`, `full` or `60%`) and `height: 400` change both; `lock: on` (or the padlock in its toolbar) keeps the zoom as it is, while a drag and a click still move it; `names: off` leaves the screens' names out, `lines: off` the lines between them (the eye in the toolbar shows and hides them). Every field is below; agents have [their own guide](docs/for-agents.md).

<details>
<summary><b>Field reference</b></summary>

| Level | Fields |
| :--- | :--- |
| **Doc** | `device` (a phone's id, or a custom size `custom-<w>x<h>`, ending `-tablet`, `-window` or `-web` for those: a window and a web page are square, with no bar and no safe areas); `safe`, `safeLand` (`top bottom left right`, each optional); `radius` (the screen's corner, `0` for a square screen; else the device's); `bar` (the status bar: `style` `ios`, `android` or `none`, `fill`, `ink`, `time`; as high as `safe.top` when that is set); `colors` (this app's colours by name, over the settings); `themes` (named palettes over those, `light`, `dark`…) and `theme` (the one it opens in, or `auto`: as Obsidian is light or dark; none: your Obsidian colours); `build` (`true`: the app is built into code, so your edits are kept in `_edited/` for the agent; set in Review) |
| **Page** | `id` (unique in the design, never changed; `order` in `_doc.json` lists these), `name`, `note`, `parent`, `link` (how you get there), `inherit` (`true`: the parent is its frame), `device`, `bg`, `mock` (an option to choose from), `group` (what a mock is an option for: those of one screen and group are compared), `blocks`, `land` (the landscape layout), `marks` |
| **Block** | `id` (unique in the screen, never changed), `name`, `kind` (`hero nav card list tiles action float`), `note`, `x y w h` (screen points), `bleed` (`true`: may go into the safe areas; a block wholly outside the screen is a **draft**, kept beside it in the editor and not built), its own look: `fill stroke sw r` and `sides` (the outline on some sides only: `"b"`, `"tb"`…), `lock` (`true`: drawn, but a click on the screen goes through it; chosen from the Blocks list), `items` |
| **Any item** | `id` (unique in the screen, never changed), `type` (`text rect ellipse line img icon row col group`), `g` (anchor: `tl t tr l c r bl b br`), `dx dy`, `w h` (a number, `"hug"` or `"fill"`; with `"fill"`, `dx` / `dy` is the margin at both ends and the anchor does not count on that side), `op` (opacity, 0 – 100: `40` is 40 %; a value under 1 is read as a fraction, `0.4` as 40 %), `note`, `lock` (as on a block) |
| `text` | `v size wt font color ls lh upper`, `align` (`left center right`) and `valign` (`top middle bottom`): where the words sit in its `w h`, apart from its anchor; and a box of its own: `fill stroke sw r pad` (a chip, a tile, a button; with a set `h` the text sits in its middle) |
| `rect` `ellipse` `line` | `fill stroke sw r` (`r`: one radius, or four: `[tl, tr, br, bl]`); a `line` is a thin box, `h: 1` (or `w: 1`), coloured by `fill`; with `from` and `to` it runs between two ends, `sw` thick: an item's or a block's `id`, which it stays attached to (`"phone"`, or `"phone:r"` for one side; `gap`: the room left), or a point `[x, y]` in its block; `arrow` (`end start both`), `head` (`open fill dot bar`), `headSize` and `dash` (`dash dot`) work on both |
| `img` | `src` (`https://…` or a vault path), `fit` (`cover` · `contain` · `fill`), `pos` (CSS object-position), `r` |
| `icon` | `name` (Lucide), `color size sw` |
| `row` `col` | `items gap pad main cross`, `fill stroke sw r` |
| `group` | `items`, each placed in the group's `w h` box by its own `g dx dy`; moved as one |
| **Mark** | A note on the screen for you and the agent, never part of the design: `id`, `kind` (`note`: a pin · `area`: a box `w h` with a `guide` in it if wanted, `thirds phi spiral diag center` · `line`: `axis` `"x"` down or `"y"` across), `x y`, `text`, `color`, `size` (its text's size, 11 if not set), `w` on a note (its bubble's width, else as wide as its text), `tx ty side` on a note (its text box apart from the pin: `tx ty` the point, in points from the pin, it hangs from, centred on it, on its `side` `left right above below`: `-12 0 left`, `12 0 right`, `0 -14 above`, `0 14 below`; no side: the larger of `tx ty` says; none of them: on the pin's right, its top at the pin), `land`, `by` (`"agent"`) |

**Frames.** A page with `"inherit": true` draws its parent's blocks under its own. An own block with the same `id` replaces the parent's one; the page stores only its own blocks.

**Colours and fonts.** Items use theme names (`paper text dim line tile loud accent`; `ui display mono`), set in Settings → Vellum, or any CSS value. A design can have its own colours and themes (light, dark, or any name) in its `_doc.json`. Set them in Settings → Vellum → Screen Colours with the design chosen, or in the editor's Colours window (the palette button in its top bar), which also switches between them to check every screen. The editor's own panels follow your Obsidian theme, or a theme of their own in Settings → Vellum → Editor theme: Light and Dark to start (Ledgerline's colours, as in the pictures here), and any you add or copy. The editor theme never changes a screen.

</details>

## <img src="assets/icons/h/keyboard.svg" width="18" height="19" alt=""> Shortcuts

Ctrl is Cmd on a Mac. Most keys can be changed in **Settings → Vellum → Keys**.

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
| <kbd>Tab</kbd> | Review: what the agent changed, your edits not built yet, the mocks |
| <kbd>B</kbd> held | A screen the agent changed: see it as it was |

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

Yes. Give the folder a custom size, the window's own, as a window (`"device": "custom-1280x800-window"`, or Device → Custom → Window): a plain rectangle, with no bar and no safe areas. A screen can take another size of its own, for a dialog or a smaller window. Each design is its own folder, so a phone app and its desktop companion sit side by side in one vault.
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
