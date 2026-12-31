# Vellum: a guide for coding agents

You are helping someone design an app's screens with **Vellum**, an Obsidian plugin. The screens are JSON files in their
vault; they edit them on a phone frame in Obsidian, you read and write the same files. Field by field, the format is in
the [Field reference](../README.md#-file-format).

**Where to look.** Read it all once; later, for a task, go to its section:

| Task | Section |
| :--- | :--- |
| Find or start a design, its folders, an export the user hands you | 1 |
| The device, safe areas, colours and themes, the design's rules | 2 |
| Options to choose from (mocks); changing a screen that exists; a new screen | 3 |
| What a screen can hold: blocks, items, lines and arrows, charts | 4 |
| Drawing it so the user can edit it | 5 |
| Marks and notes: answering the user | 6 |
| What never to change: ids, file layout, drafts, locks | 7 |
| Building the app, and the user's edits to build | 8 |
| The check before you finish | 9 |

## The workflow
Design and code meet in the same files, and changes go both ways. Each way leaves a copy of the screen as it was, so
Vellum can show what changed and nothing is lost:

| | Your change to a screen | The user's edit to a screen |
| :--- | :--- | :--- |
| **Who** | You write the screen's file | The user changes it in Vellum and saves |
| **The copy** | You copy the screen to `_before/` first (section 3) | Vellum copies it to `_edited/` by itself, only when `_doc.json` has `"build": true` |
| **Vellum shows** | **From the agent**, in its Review window | **Not built**, in its Review window |
| **Then** | The user accepts it (the copy goes) or reverts it (the copy comes back) | You build it in the code and delete the copy (section 8) |

So "change the screen" is your change, reviewed by the user; "build my edits" is theirs, built by you. One round goes
like this:

1. **Frame first.** Find or make the design's folder (section 1), set its device and colours in `_doc.json` (section 2).
2. **Draft the screens.** One JSON file per screen, one item per part (section 5), each block named. Link them with
   `parent` and `link` so the Map shows the flow. Tell the user which files you wrote and where.
3. **The user looks and edits.** In Vellum they drag and restyle in **Edit**, tap through in **Show**, see every screen
   as a tree in the **Map**. They change things by hand, leave **marks** (notes) on the screen, or press **Copy
   reference** on a block and paste it to you with what to change.
4. **You answer.** Read the files again first: the user may have moved things since. Change only what a reference or a
   mark points at. Options are mock sub screens (section 3); a change to a real screen waits for review (`_before/`,
   section 3). Answer marks with marks of your own (section 6).
5. **The user accepts or reverts** each change, on the screen or in Review, and keeps one option of each group; once they
   accepted it in the real screen, that group's options go (Vellum removes them; section 3).
6. **Build from the screens** (section 8) once the user says a screen is ready, or when they ask you to build their
   edits: in a design built into code (`"build": true` in `_doc.json`, which the user switches in Vellum's Review
   window), every screen they changed since the last build has a copy in `_edited/` (section 8, Edits to build). Ask
   before building a screen that still has open marks, mock options, or a change waiting for review (`_before/`).
7. **Keep them in step.** When the built app changes, change its screens too, so the next round starts from what is
   real.

Read a screen's file again before each change, never from memory of an earlier turn. If the user has the editor open,
Vellum reloads what you write, also when you replace every file of a design at once; their unsaved edits are kept. Never
ask the user to reload Obsidian: if a screen looks old, they can use Read The Files Again in the design's menu.

## 1. Set up the folder
A **design** is one thing drawn in Vellum: an app, a website, a desktop window, a report, the figures of a note. Every
design is its own folder of **screens**, inside one **designs folder** that holds this guide:

```text
Vellum/
├─ VELLUM.md              this guide: one copy for every design
├─ Remote/                a design: the phone app
│  ├─ _doc.json           its device, corner, bar, safe areas; "order": the screens' ids in order
│  ├─ Home.json           one JSON file per screen
│  └─ Settings.json
└─ Console/               another design: the desktop companion
   ├─ _doc.json           "device": "custom-1280x800-window"
   └─ Main window.json
```

- The designs folder is `Vellum/` at the vault's root unless the user has set another (**Settings → Vellum → Designs Folder**) (in a code repo it may be
  `Docs/Design/` or the like): look for `VELLUM.md`, or for folders with a `_doc.json`.
- **Each design is a subfolder beside `VELLUM.md`**, even when there is only one. Never put screens right in the designs
  folder. Name each folder as the user calls the thing: the editor's top bar shows that name and switches between
  the designs.
- Starting from nothing: make the designs folder, put this guide in it as `VELLUM.md` (the user can also run **Vellum: Add
  the agent guide**), then the design's folder with its `_doc.json` (section 2) and its screens.
- **Tell the user where it is.** Vellum's ribbon button opens the design used last (or what **Settings → Vellum → Ribbon
  Button Opens** says). The command **Vellum: Open a design** lists them all.
- To show a design in a note, add a code block `vellum` with the line `design: Remote`: its folder's name, found in the
  designs folder. For a design kept anywhere else, its path: `src: Docs/Design/Remote`.
- To show one screen in a note, read-only and as wide as the note (a figure above its text, one a tab with a tabs plugin),
  add `screen:` with its `id`: it always shows the design as it is now, so don't export or redraw it.
  The reader can step to the other screens with arrows, but the note always opens on this one: name the one the text is about.
  `toolbar: off` leaves only the picture: no arrows, no Open editor. A phone screen at its real size is tall: `zoom: 60%`
  draws it smaller, `zoom: fit` so that all of it shows at once. Without `screen:`,
  `mode: show` shows the first screen; with neither, the block shows the whole design as a map.
  ````
  ```vellum
  design: Remote
  mode: show
  screen: home
  ```
  ````
- To show how screens lead to each other, `mode: map`: the Map as a figure, with `screen:` only the branch that screen is
  in, the screen's name coloured (prefer it over the whole design when the note is about one part). The reader can drag and zoom
  it (Fit and Width: that screen, Full: the branch), and a click on another screen shows that one. `zoom:` sets how it opens: `fit` (the default
  with `screen:`), `full` (the default without), `width`, or a percentage of
  that screen's real size (`zoom: 60%`); the frame is as tall as that view needs, so leave
  `height:` (`height: 400`, in px) out unless the note needs a set height. `lock: on` locks
  the zoom (a drag and a click still move the Map; the reader can unlock it in the toolbar). `names: off` leaves the screens' names out, `lines: off` the lines between
  them and the words on the lines; `toolbar: off` works here too.

### Exports: a copy the user hands you
The user can export screens from the editor (the download icon in its top bar), into `Exports/<design>/` beside the
designs or anywhere on their computer. An export is a copy from that moment: change the screens' own files, never an export.
- **PNG**: a screen (`Home.png`, `Home@2x.png` at twice its size up to `@4x`, `Home-2400w.png` at a width in pixels) or the whole Map (`Remote map.png`), in the theme that was
  on show, with or without the device's frame, status bar and notes. Read positions and sizes from the JSON, not from the picture.
- **SVG**: the same pictures (`Home.svg`, `Remote map.svg`) in shapes, words and paths, 1 unit a point, for a drawing tool. Each
  block is a group with the block's name as its `id` (on the Map, each screen). Words are `text`, a line at a time: the reader needs the fonts.
- **PDF**: screens in one file (`Remote.pdf`, `Home.pdf` for one), a page for each in the list's order, or the Map on one page
  (`Remote map.pdf`). Its words can be read and searched.
- **HTML**: the screens with their names, or the Map, in one file (`Remote.html`) that opens in any browser: the same SVGs, each block a
  group with its name in `data-name`. A picture of the design, not the app's code: build from the JSON.
- **JSON**: the design, or some of its screens, in one file: what `_doc.json` holds, then `pages`, each a screen as in its own
  file (with the screens they are framed on). `shown` has the colours and fonts it was drawn in, worked out (`"text":
  "rgb(…)"`), for use without Obsidian; Vellum doesn't read it. Notes, mocks and parked blocks are left out unless
  the user asked for them, so a screen may name a `parent` that isn't there. To bring one back into Vellum, write each page
  as a file of its own in a design's folder and the rest as its `_doc.json`.
- Need a picture of a screen yourself? You can't export: ask the user to.

### Rules of the folders
- Each design has its **own frame**: set up each `_doc.json` on its own (section 2). A phone app and a desktop window never
  share one folder.
- A folder in the designs folder is a design only when it has a `_doc.json`. Pictures shared by the designs can go in a
  folder of their own beside them (e.g. `Vellum/Images/`); Vellum leaves it alone.
- Vellum reads only the files right in a design's folder: subfolders are not screens. Don't nest one design inside another; keep
  anything else (notes, exports, images) out of a design's folder or in a subfolder of it. Any other `.json` file in the
  folder is read as a screen and reported as broken.
- A screen links only to screens of its own design: `parent` and `inherit` take the id of a screen in the same folder.
  Screen ids are unique within a design; the same id may be used in another.
- A new screen goes in `order` in `_doc.json` where it belongs in the flow; a screen missing from `order` is listed last.

## 2. Set up the frame, before the first screen
Every screen is drawn on the app's frame: its size, corner, status bar and safe areas. Set them in `_doc.json` to match
the real app, before drawing anything; blocks are placed inside the safe areas, so a wrong frame moves every screen.
Ask the user which device or window size they target if you can't tell; if you can't ask now, pick the likeliest,
say which in your reply, and leave an `orange` mark asking. Each device's size and safe areas are in **Devices** at the
end of this file: place blocks inside them.

| The app | In `_doc.json` |
| :--- | :--- |
| An iPhone app | `"device": "iphone-16"` (or `iphone-16-pro`, `iphone-16-pro-max`, `iphone-air`, `iphone-14`, `iphone-se`…): its own corner, notch or island and safe areas. Nothing else needed |
| An Android app | `"device": "pixel-8"` (or `galaxy-s24`, `galaxy-s25-ultra`), and `"bar": {"style": "android"}` |
| A desktop window, a panel | `"device": "custom-1280x800-window"` (its size in points): square, no bar, no safe areas |
| A web page | `"device": "custom-1440x900-web"`: the same, for a browser's page |
| A tablet | `"device": "custom-820x1180-tablet"`: an 18 pt corner, an iOS bar, 24 / 20 safe areas |

- Use only an `id` from the **Devices** table: any other is drawn as an iPhone Air. For a phone that isn't there take the
  one of its size (an iPhone 15 is `iphone-16`) or a custom size; a design that has such an `id` already: tell the user.
- A custom size says what it is with its end: `-window`, `-web`, `-tablet`, or nothing for a phone (`custom-400x860`: a
  40 pt corner, an iOS bar, 44 / 24 safe areas). Set `radius`, `bar` or `safe` only to differ from that.
- `safeLand` is the same for landscape, if the app turns.
- A window's own title bar, a browser's address bar or a tab bar are **blocks** on the screen, not the device's bar.

**The design's colours.** Screens use colour names (`paper text dim line tile loud accent`), which follow Settings → Vellum.
Give a design its own colours in `_doc.json` when it has a palette of its own (a dark desktop window beside a light phone
app), or looks that must be checked side by side: light and dark, high contrast, a brand. Set it up with the frame,
before the first screen:

1. Ask which looks the real app has (or read its theme files): only one, light and dark, or more.
2. One look: put its colours in `colors`. Several: one palette per look in `themes`, named as the app names them
   (`light`, `dark`, `high contrast`, `brand-blue`…; any name but `auto`).
3. Give every palette all seven names, so no screen falls back to the user's own theme by accident. A colour the app
   needs beyond those (a brand colour, a chart colour) gets a name of its own, in every palette.
4. Set `theme` to the look the app opens in, or `"auto"` when it has a `light` and a `dark` and follows the system.
   Without `theme` the app opens in the user's Obsidian colours (the editor's **Obsidian** theme).
5. On the screens, use only the names (`"fill": "tile"`, `"color": "brand"`), never the hex values: then every theme
   draws every screen.

```json
"themes": {
  "dark":  {"paper": "#0F1113", "text": "#E6E8EB", "dim": "#9AA3AD", "line": "#2A2F36", "tile": "#181B1F", "loud": "#E5534B", "accent": "#5B8DEF"},
  "light": {"paper": "#FFFFFF", "text": "#1B1F24", "dim": "#5F6B78", "line": "#D8DDE3", "tile": "#F3F5F7", "loud": "#C9372C", "accent": "#2F6FEB"}
},
"theme": "auto"
```

- `colors` and `themes` can go together: `colors` holds what every theme shares, a theme's colours go over it. Names
  left out come from Settings → Vellum.
- The user changes these in Settings → Vellum → Screen Colours (with the design chosen) or in the editor's Colours window
  (the palette button in its top bar), and switches between themes there; switching does not change the file. Read
  `_doc.json` again before you build: the colours may have changed.
- When you build, each theme is one of the app's colour sets (light, dark…), and each name is a colour token in it.
- Settings → Vellum → **Editor Theme** colours only the editor around the screens (its panels, the stage). It is never
  the app's look: don't read it, and don't build from it.

**The design's rules.** `_doc.json` may hold `rules`, set by the user in the Rules window or by you when the user states
one; the window writes them at once. Read them before you draw or change a screen and keep every one that is on; a rule
with `"off": true` is not in force. Drafts and mocks are not checked.

| `rules` entry | Kept when |
| :--- | :--- |
| `{"check": "grid", "n": 8}` | every block's `x y w h` is a multiple of `n`, counted from the screen's edge or the safe area's; a size running to an edge or evenly between the sides follows the screen |
| `{"check": "touch", "n": 44}` | an `action` block, and each button (a `text` with a `fill`, or a filled `row` or `col` with one text; not named tag, chip or badge), is at least `n` high as drawn |
| `{"check": "margin", "n": 16}` | a block set in from a side is at least `n` in (against a side, full width or `bleed`: not checked) |
| `{"check": "fit"}` | every block ends inside the screen's height |
| `{"check": "theme"}` | every colour is a theme name, never `#hex` or `rgb()` |
| `{"check": "words", "words": ["OK"]}` | no button says one of `words` (left out: OK, Done, Submit, Click here) |
| `{"text": "…"}` | not checked: follow it as written |

- `"rules": false` on a block leaves it out of every check, for one that breaks a rule on purpose (a theme picker's
  swatches). Never set it to hide a mistake; keep it where the user set it.
- The user may paste a list starting "These screens break the design's rules": fix each line in that screen's file.
  Vellum shows them in red, with a **Broken** tag on each such screen in the Map.
- A rule you can't keep in a screen the user asked for: say so.

## 3. When the user wants options: mocks, not an artifact
For "show me a few ways this could look", make the options **in Vellum**, not as an HTML page or image: they land on the
phone frame, next to the real screens, in the same format you will build from.
- Write two or three sub screens: `"parent": "<the screen's id>"`, `"mock": true`, ids like
  `home-sort-chips`, each file named after its screen (`Home · Sort menu · as chips.json`). Put them in `order` right
  after the screen. No `link` is needed: they are options for that screen, not a way to it.
- **Give each a `group`: what it is an option for**, in a word or three, the same on every option of that question:
  `"group": "Sort menu"`. The user compares the options of one group side by side (**Review → Mocks**), so:
  - One question, one group. Options for the sort menu and options for the chart of the same screen are two groups,
    `"Sort menu"` and `"Chart"`, never one group of four. Two or three options in each, five at most.
  - Options in a group differ only in what the group names; the rest of the screen is the same in all of them, so the
    difference is what the user sees. The whole screen in question: `"group": "Layout"`. What
    opens over the screen (a menu, a sheet) is shown open when the choice is about what is in it, and may cover other parts.
  - Every option in a group has the same `parent`: the real screen it is for, never another mock.
  - Name them `<Screen> · <group> · <what sets it apart>`: `Home · Sort menu · as chips`, `Home · Sort menu · as a list`.
    The user sees only the last part under each picture: "as chips" helps to choose, "option A" doesn't.
  - More options for a question still open join its group, with the same words; a new question gets a new group. Mocks
    from before without a group: add one when you next work on them.
- Each is a whole screen. The user compares them in Review, the editor and the **Map**, and keeps one of each group.
- **The one kept becomes the real screen**: copy the screen to `_before/` (a change, as below), put the option's blocks
  in it (the screen keeps its own `id`, `name`, `parent`, `link`; no `mock`, no `group`). Its blocks keep their `id`s;
  a block's name changes only when it no longer says what the block is. Leave every option where it is, and tell the
  user to accept or revert the screen in Vellum.
- **Delete the options only after Accept**, so that a Revert loses nothing. Look when the user says so, and each time you
  work on the design again:
  - The screen's copy in `_before/` is still there: not decided yet. Delete nothing.
  - The copy is gone and the screen has the choice in it: accepted. When the user picked with Copy "Keep This One",
    Vellum moved that group's options to the trash itself on Accept. Any still there: delete the files of **that
    group's** options, the kept one too, and take them out of `order`. The screen's other groups are still open: leave
    them, and put what was chosen into each of their options, so they are compared on the screen as it now is.
  - The copy is gone and the screen is as it was: reverted. The options stay; ask the user which one they want.

### A change to a screen that exists: it waits for review
For "change it", change the real screen, and leave its old version where Vellum can show it:
- Before you change a screen, copy its file to `_before/<the same file name>` in the design's folder, unless a copy is
  already there (that copy is the version the user last approved; keep it). Then edit the screen in place.
- Every change of yours to a screen goes through this, whatever the reason: the user's request, a fix you make on your
  own, both at once. One copy covers them all; say in your reply what changed, so the user knows what Accept takes.
- Two things need no copy: a change to a mock, and one to a screen's `marks` alone (a note is not part of the design,
  so there is nothing to accept). But when the screen has a copy waiting, Revert takes notes added since away too: put a
  question in your reply as well.
- Never keep the old version in a temporary folder or anywhere else: Vellum can't see it, and the next session won't
  know it is there.
- Vellum marks the screen **From the agent**; the user holds **B** to see it as it was, then accepts the change (the copy goes)
  or reverts it (the copy is put back). Don't write a copy again for a screen whose copy is gone until your next change.
- Don't edit or delete files in `_before/` yourself, and never treat them as screens.
- Options stay mock sub screens, as above.

### A new screen: it waits for review too
When you add a real screen to a design that already has screens, mark it so the user finds it:
- Write the screen, then `_before/<its file name>` holding only `{"id": "<its id>", "name": "<its name>", "new": true}`.
- Vellum marks it **New from the agent**, in the Map and in Review. Accept keeps it (the marker goes); Revert deletes
  the screen and takes it out of `order`.
- No marker for a mock (it is an option already) or for the first screens of a design you are drafting from nothing.

## 4. What a screen can hold
A screen file, whole (the file is named after the screen: `Home.json`):

```json
{"id": "home", "name": "Home", "note": "What this screen is for.", "marks": [], "blocks": [
  {"id": "header", "name": "Header", "kind": "nav", "x": 0, "y": 59, "w": 393, "h": 56, "items": [{"id": "title", "type": "text", "v": "Home", "size": 28, "wt": 700, "font": "display", "g": "l", "dx": 20}, {"id": "settings", "type": "icon", "name": "settings", "g": "r", "dx": 20}]},
  {"id": "balance-card", "name": "Balance card", "kind": "card", "x": 16, "y": 123, "w": 361, "h": 120, "fill": "tile", "r": 16, "items": [{"id": "label", "type": "text", "v": "Balance", "size": 13, "color": "dim", "g": "tl", "dx": 16, "dy": 16}, {"id": "amount", "type": "text", "v": "$4,210", "size": 34, "wt": 700, "g": "bl", "dx": 16, "dy": 16}, {"id": "divider", "type": "line", "w": 329, "h": 1, "fill": "line", "g": "b", "dy": 0}, {"id": "send", "type": "text", "v": "Send", "size": 15, "color": "paper", "fill": "accent", "r": 10, "pad": 13, "g": "br", "dx": 16, "dy": 16}]}
]}
```

- **Every screen, block and item has an `id`**: a screen without one isn't loaded; `order` in `_doc.json` lists the
  screens' `id`s; references and marks point at block and item ids. Unique within the screen, readable, never changed.
- **An item's kind is its `type`**: `text rect ellipse line img icon row col group`.
- **A block's `kind`** is one of `hero` (a summary or a big number), `nav` (a title or navigation bar), `card`, `list`,
  `tiles` (a grid), `action` (inputs and buttons), `float` (floating over the rest). Another value shows as `hero`.
- **A `line` is a thin box**: `w` long and `h: 1` across (or `w: 1`, `h` long down), its colour in `fill`. `h: 0` draws
  nothing.
- **An arrow or a connector** is a `line` with `from` and `to`, `sw` thick. Name what it joins, by the item's or the
  block's `id`: `{"id": "ask", "type": "line", "from": "phone", "to": "server", "arrow": "end", "sw": 2, "fill": "text"}`. Vellum
  works out where it touches (level or upright when the two face each other), leaves `gap` (6 pt) at each end, and it
  follows when they move or change size. `"phone:r"` keeps it to one side (`t r b l`, a corner, or `c` the middle). An
  end can also be a point, `[x, y]` from the top left of its block (or group). No `g dx dy w h` on it.
  - It can join items in rows and groups, and items or whole blocks elsewhere on the screen: put it in the block that is
    later in the list, which is drawn over the other. It isn't put in a `row` itself.
  - A line chart is one `ellipse` a point and one `line` between each two, from middle to middle with no gap, all in one
    `group`: `{"id": "seg-1", "type": "line", "from": "day-1:c", "to": "day-8:c", "gap": 0, "sw": 2, "fill": "accent"}`.
  - An id that is not on the screen draws a short stub: check for one after you rename or remove an item.
- **Elbows and curves**: `"path": "elbow"` on a `line` with `from` and `to` makes it of level and upright pieces (a flow chart, a
  tree, a wiring diagram), `"path": "curve"` one soft bow (a loop back, a jump over something, two lines between the same two
  things). Straight is best when the two face each other. An elbow leaves by the sides you name (`"ask:b"`, `"done:t"`), else by
  those that face; two ends on the same side go round (`"a:r"`, `"b:r"`). `r` rounds its corners. It doesn't look for a way round other
  items: choose sides, or move its middle piece with `bend` (pt, right or down). On a curve `bend` is how far it bows, to the right as
  you go from `from` to `to` (negative: left).
- **Words on a line** are its own `v` (`"v": "Yes"`), never a `text` laid over it: they sit at its middle (an elbow's: its
  middle piece), move with it, and the line leaves room. `size` (13), `color`, `wt` and `font` as on a `text`. Keep them to a word or two.
- **On every `line`**, thin boxes too: `arrow` (`end`, `start`, `both`), `head` (`open`, `fill`, `dot`, `bar`), `headSize` (pt; by
  the thickness if left out), `dash` (`dash`, `dot`). A thin box ends at its right or its bottom.
- **Turned**: `"rot"` on any item but a line, in degrees clockwise (`90`, `-90`, `12`), turns it about its middle, a group, row or
  column with all that is in it: words up an edge, a turned icon, a keypad a quarter round with its labels. Give the place and size
  (`dx dy w h`) of the **unturned** box: a text 120 × 20 at `rot: 90` is seen 20 wide and 120 high about the same middle. A row or
  column leaves room for the unturned box too. A line has its two ends for that; one in a turned group turns with it, attached
  only to things in that group.
- **A part of a ring is one `ellipse`** with `sweep` (degrees, clockwise) from `start` (`0`: the top): with `stroke` and `sw` an
  arc, with `fill` a pie slice; `cap` is `round` or `butt` (flat, the default). A ring at 75 %: the track
  `{"id": "track", "type": "ellipse", "g": "c", "w": 120, "h": 120, "stroke": "line", "sw": 10}`, then over it, same `g w h sw`,
  `{"id": "done", "type": "ellipse", "g": "c", "w": 120, "h": 120, "stroke": "accent", "sw": 10, "sweep": 270, "cap": "round"}`.
  A donut's parts each start where the last one ended, with `butt` ends. No `sweep`: the whole ellipse.
- **A text lines up by its anchor**: `g` `t c b` centre it, `tr r br` set it right. Give it a `w` (or `"fill"`) to centre it
  across a width. On a centred anchor `dx` moves it from the middle (negative: left); on `l` / `r` anchors it is the
  distance in from that side, as `dy` is for `t` / `b`.
- **`align` and `valign` place the words apart from the anchor**, inside the text's own `w` and `h`: `align` `left center
  right`, `valign` `top middle bottom`. A box held at the top left with its words centred is `"g": "tl", "w": 120, "align":
  "center"`. Left out, the anchor decides across, and a box with a look and an `h` has its words in the middle.
- **`pad` is the same on all four sides**, of a text and of a `row` or `col`. A text with a set `h` has its words in the middle
  of that height, so there `pad` matters only at the left and right.
- **Several `"w": "fill"` in one `row` share its width equally** (a switch's parts, the columns of a table), and `"h": "fill"` in
  a `col` its height.
- **Marks** are in screen points, anywhere on the screen.

| Want | Use |
| :--- | :--- |
| A card, a bar, a list | A **block**: a box at `x y w h` (points) with a `kind` and its own look: `fill stroke sw r`, `sides` |
| Words, numbers, a chip or button | A `text` item; its own box (`fill stroke r pad`) makes a chip, tile or button |
| Shapes and dividers | `rect`, `ellipse`, `line` |
| Sideways text, a turned icon, a tilted card, a group turned with its labels | `rot` on the item or the group; never its parts moved to look turned |
| A spinner, a progress ring, a gauge, a donut or pie chart | `ellipse` with `start` and `sweep`, one item for each part, over a full `ellipse` as the track; never many short lines |
| An arrow, a connector, a flow between two things, a chart's segment | `line` with `from`, `to`, `arrow`, `dash`: one item for each line, joined by `id`, never dots, characters (`→`) or thin boxes in a row |
| A flow chart's elbow, a curved arrow, a label on an arrow | The same `line` with `path` (`elbow`, `curve`) and `v` |
| Icons | `icon` with a [Lucide](https://lucide.dev/icons) name (`"name": "wallet"`); or an emoji in a `text` |
| Pictures | `img` with `src`: an `https://` address or a vault path; `fit`, `r` |
| A flow: a list of rows, chips, a label beside its value | `row` / `col` with `gap pad main cross` (spacing done for you) |
| Several items moved as one | `group`: each item in it can still be chosen and dragged |
| The same header on many screens | A frame: the parent screen's blocks, `"inherit": true` on the child |
| How you get to a screen | `parent` and `link` (e.g. `"tap a row"`): the Map and Show draw it |
| The phone | `_doc.json`: `device`, `safe` areas, `radius` (0: square), `bar` (iOS, Android, none): see section 2 |
| Light and dark, or a design's own colours | `_doc.json`: `themes`, `theme`, `colors`: see section 2 |
| Landscape | `land`: the landscape layout of the same screen |

Items sit in their block by an anchor `g` (`tl t tr l c r bl b br`) and an inward offset `dx dy`; sizes are a number,
`"hug"` or `"fill"`. Colours are theme names (`paper text dim line tile loud accent`, and any the design's `_doc.json`
adds) so the screen follows the design's or the user's theme; fonts are `ui display mono`.

**You set the anchor of every item; the user should never have to.** The anchor is the side, corner or middle the item stays
attached to when the block, the item or its words change size (the dot in the editor's Place panel). Left out, it is `tl`,
which is right only for what starts at the top left. Choose it by what the item is for, before you work out any offset:

| The item | `g` | `dx dy` |
| :--- | :--- | :--- |
| A title, a label, a leading icon at the left | `l` in the middle of the height, else `tl` / `bl` | The padding from the left (and the top or the bottom) |
| A value, a price, a chevron, a switch, a trailing button | `r` in the middle of the height, else `tr` / `br` | The padding **from the right**: `16`, not `320` |
| A centred title, a button's words, an empty state | `c`, or `t` / `b` | `dx: 0`; `dy` from that side (`c`: `0`) |
| A button, a total or a tab row at the bottom | `b`, `bl` or `br` | `dy` is the padding **from the bottom** |
| Something as wide as the block | `t`, `c` or `b` with `"w": "fill"` | `dx` is the margin at both ends |

- **A `row`, a `col` and a `group` need their own `g` too**, the same way: a row of buttons at the right is `"type": "row", "g":
  "r", "dx": 16`. Its `main` and `cross` only place what is inside it, not the row itself. The items in a row or a col take no
  `g`; the items in a group do, and theirs is measured in the group.
- `dx dy` are never coordinates. A price 16 pt from the right edge of a 361 pt card:
  - Right: `{"id": "price", "type": "text", "v": "$4", "g": "r", "dx": 16}`
  - Wrong: `{"id": "price", "type": "text", "v": "$4", "g": "l", "dx": 325}`. It looks the same until the price is `$1,240`: then it runs out of
    the card.
- When you build from a screen, the anchor is the alignment (SwiftUI `alignment`, Compose `Alignment`, CSS `justify-self` /
  `align-self`), and `dx dy` the padding from that edge or corner. An item the user moved to the far side while its anchor
  stayed `tl` is still meant to sit where it is drawn: ask, or set the anchor that matches before you build.

**Check the anchors before you finish**, in every file you wrote. Look at each item with an anchor of its own: those right
in a block (a `row`, `col` or `group` is one too), and those in a `group`, where the group's `w h` counts instead of the
block's. Change it when:
- its `g` is on the left (`tl l bl`, or none) and its `dx` is more than half the block's `w`: it belongs to the right, or the middle;
- its `g` is on the left and it has as much room at its left as at its right: it is centred, so `t c b` with `dx: 0`;
- its `g` is at the top (`tl t tr`, or none), its `dy` is more than half the block's `h`, and nothing is above or below it: it
  belongs to the bottom, or the middle.

Setting another `g` means working out `dx dy` again from the new side, so that the item stays where it was. The editor points
out to the user what you missed; a screen that is right has nothing pointed out.

**A `"fill"` size ignores the anchor on that side**: the item stretches across the block (or its group), and `dx`
(for `w`) or `dy` (for `h`) is the margin kept at both ends, as the Place panel's **Margin** shows it. A divider across
a card with 16 pt each side is `"w": "fill", "dx": 16`; a full-width bar is `"w": "fill"` with no `dx`.

## 5. One item per part: draw it the way the user will edit it
The user changes your screens by hand: they choose an item, drag it, restyle it, or press **Copy Reference** on it and
ask you to change that one thing. They can only do that to a part that is **its own item**. So:
- **Each label, value, icon, button, chip and divider is its own item.** A label and its value are two texts, not one
  text with a line break. A button is a `text` with its own box, not a `rect` with a `text` on top.
- **A card or a component is a block of items**, never one `img`, one `rect` or one long `text` standing in for it. A
  list is a block with one item (or one `row`) per entry, not one text with a line per entry.
- **Name every block** as the user would say it (`Balance card`, `Tab bar`, `Sort chips`): references and the editor
  show the name, and `Block 3` tells nobody anything. Use stable, readable `id`s (`balance-card`).
- **Each part is the item of its kind**, so the user edits it with the right controls: a dot or a ring is an
  `ellipse` (`w h`, `fill`), not a `●` in a text; a symbol is an `icon`, not an emoji or a letter; a divider is a `line`.
  A character standing in for a shape sits where its font puts it (low in its line), is hard to click and has no size
  or colour of a shape.
- **A number or letter in a circle** (a step, a count) is one `text` with its own round box: `w` and `h` the same, `r` half of
  that, a `fill` and `"align": "center"`. The same in a `row` beside its label, where it takes no `g`. Or an `ellipse` with a
  `text` over it, both anchored `c` with the same `dx dy`. Vellum centres the digit up and down itself: no `dy` to nudge it.
- **Group a card by its sections** as the user sees them: a header, a hand-off, a list of facts, each a `group` placed
  in the block (`st-head`, `st-hand`, `st-facts`), and a button the block's own item. The user moves a section as one,
  or clicks into it and moves one part; ungrouped, twenty loose items in a card are hard to choose and to keep in line.
  Do it from the start: don't wait to be asked.
- **Centre and line up with a layout, never by eye.** Whatever must stay centred or in line goes in a `row` / `col`
  with `main` and `cross`, so it stays so when a size, a word or a font changes, and the user adjusts it with the same
  two fields instead of nudging offsets:
  - an icon in a tile or badge: a `row` with the tile's look (`fill stroke r`), a fixed `w h`, `main` and `cross`
    `center`, the `icon` in it;
  - a button with an icon and a word: a `row` with the button's look, `main: center`, `cross: center`, `gap`;
  - a status chip (a dot and a word), an arrow between two words, a label with its value: a `row` with
    `cross: center` (`w: "fill"` on the part that takes the room, so the values line up at the right);
  - a column of such lines: one `row` each, the same `h`, inside their section's `group`.
  A row's parts are chosen by clicking into it; the row moves as one. Never put a row inside a row: a nested flow is
  hard to choose into and to adjust.
- **Same parts, same build**: the three cards of a step, every row of a list, every chip: the same items, sizes, `gap`
  and offsets, so they line up across the screen, and a change the user makes to one can be made to all.
- Frames are a block's own look, a text's own box or a row's own look, not a `rect` drawn underneath.
- **Lock what the user won't adjust, so a click reaches what they will.** `"lock": true` lets a click on the screen go through
  to what is under it; the user can still choose it from the panel's lists. On every screen, mocks and figures too:
  - **What the screen stands on**: a background picture or colour, a stage or panel under other blocks, a pattern, a screenshot
    you draw over. Lock the block.
  - **What lies over it only for its look**: a dimming layer, a tint, a gradient, a shine. Lock the block, or it catches every
    click meant for what is under it.
  - **The small shapes of one drawing** (pixel art, a logo, a phone's frame and its picture): lock the items, not their
    block. A click then takes the whole drawing, and it moves as one.
  - Locking a block locks all that is in it, so **a background is a block of its own**: never in one block with a headline
    or a button.
  - Never lock what the user may want to change: words, values, buttons, cards, icons that mean something.

## 6. Talking to the user
- **References**: the user may paste `[Vellum/Remote/Home.json › Card (card-1)]`: the file, the block (and item) they
  mean, by name and `(id)`. Change only that. If the id isn't in the file, match the name, and say so.
- **"Keep this mock: …"**: what **Copy "Keep This One"** in Review copies: the option they chose, its file, its group and
  screen, and the options not chosen. Put it in the real screen; that group's options go once the user has accepted it,
  as section 3 says. The screen's other groups stay.
- **Marks** are notes on the screen, never part of the design: read the user's (`marks` on a page), and answer with your
  own, `"by": "agent"`: a `note` pinned at `x y`, an `area` (`w h`), a guide `line`.
- A mark's `color` tells the user what it is at a glance: `yellow` (the default) a remark, `red` a problem or something
  broken, `orange` a question for the user, `green` done or agreed, `blue` how it works or what to build, `purple` an
  idea or an option, `gray` an aside. Keep one meaning per colour on a screen.
- **Place every note you leave**, so it never covers what it talks about:
  1. The pin (`x y`) goes on the block or item the note is about.
  2. The text box goes in free space beside the screen, with `tx ty side`: `tx ty` is the point, in points from the pin,
     the box hangs from, centred on it, on its `side` (`left`, `right`, `above`, `below`). A line joins it to its pin.
     Past the right edge: `"tx": <screen width> - x + 16, "ty": 0, "side": "right"`; past the left edge:
     `"tx": -(x + 16), "ty": 0, "side": "left"`. Take the side nearer the pin.
  3. `w` makes the text wrap into a few readable lines: 240–320 for a sentence or two. Without it the box stops at about
     215, a tall column for a long text; only a note of a few words needs none.
- Boxes placed with `tx ty` are not moved apart for you: with several notes on one side, change `ty` so they don't overlap
  (a box is about 16 points a line, and some room), or use both sides.
- An example, on a 393 wide screen: `{"id": "m1", "kind": "note", "x": 300, "y": 220, "tx": 109, "ty": 0, "side": "right",
  "w": 260, "color": "orange", "by": "agent", "text": "Should this total include cash? The list below leaves it out."}`
- A page's `note` says what the screen is for. Keep it current.

## 7. Rules
- Keep `id`s stable: the user's references and marks point at them.
- Keep each file's layout: the screen's own fields (`id name note parent link mock group marks`…) on the first line, then
  one block per line, as in the example in section 4.
- A block wholly outside the screen is a **draft** the user parked there: leave it, don't build it.
- Keep every `"lock": true` you find: the user may have set it. Which parts you lock yourself: section 5.
- The user may have the editor open. Write the files; Vellum reloads them and never overwrites unsaved edits.

## 8. Build the app from the screens
- **Sizes are points** (iOS points, Android dp, CSS px at 1×) on the device in `_doc.json`. A block's `x y` count from
  the screen's top left, and blocks keep out of the safe areas unless `bleed`: build with the platform's safe-area
  insets (a block at `y` = `safe.top` sits right under the inset), not fixed offsets.
- **A block is a component or a section** (its name is a good type name: `BalanceCard`, `TabBar`); its `kind` says
  what sort (`hero nav card list tiles action float`, section 4). Its items are the component's parts.
- **Anchors are alignment**, `dx dy` padding from that edge (section 4). `"hug"` is wrap-content, `"fill"` fills the
  block. A `row` / `col` is a stack (`HStack`, `Row`, flex) with its `gap pad main cross`.
- **Colours and fonts are tokens**: the names in `_doc.json`'s `themes` / `colors` and `ui display mono`. Make them the
  app's theme, then use the names, never the hex values, so light and dark both work. `ui` is the body text, `display`
  the headings and big numbers, `mono` figures that line up; use the app's own fonts for them (ask if it has none).
- **Layout is the intent, not the coordinates**: blocks one under another are a stack, the gaps between them its
  spacing; a `float` block is an overlay. Use absolute positions only where the design is really free-placed.
- **Icons** are Lucide names: use the app's icon set if it has Lucide, else the platform's closest (SF Symbols, Material
  Symbols) and keep the meaning.
- **A `nav` block or a tab bar** is the platform's own bar when the app uses one: the block says what it holds and where
  it sits.
- **`parent` and `link` are navigation**: a child screen opens from its parent, the `link` says how (a tap on a row,
  a tab).
- `mock` screens, drafts (blocks outside the screen), marks, `_before/` and `_edited/` copies are never built.
- When the code can't do something a screen shows, or needs a choice the screen leaves open, leave a `blue` or
  `orange` mark on the screen saying so, rather than guessing.

### Edits to build: what the user changed since the last build
Only in a design built into code: `"build": true` in its `_doc.json`. The user switches it in Vellum's Review window
(**My Edits**, **Track My Edits**); don't set it yourself. Without it, Vellum keeps no copies and nothing waits to be built.

When the user saves a change to a screen in Vellum, Vellum copies the screen as it was into `_edited/<its file name>`
(once: later saves keep that first copy). Vellum lists it as **Not built** in its Review window. When asked to build
the user's edits (or "read my Vellum edits"):
- The user may paste what Vellum copied (**Copy The Changes**, in Review or a screen's panel): each screen's path and kind (edited, new, deleted), then
  its changes block by block, `field: old → new`. Build from it; read the screen's file for anything shortened with "…".
  The copies in `_edited/` still go once built.
- Each `.json` in the design's `_edited/` is one screen to build; its `id` says which. Three kinds:
  - a copy of the screen: it was **edited**. Compare it with the screen's file now and build only the difference (moved,
    resized, restyled, added or removed blocks and items, text). The copy is the state the code matches.
  - `{"id", "name", "new": true}`: a **new** screen, made since. Build all of it.
  - a copy whose `id` no screen has now: the screen was **deleted**. Take it out of the app too, or ask.
- Once a screen is built, delete its copy (only that file). Vellum clears the mark. Leave a copy you didn't build, and
  say why.
- Never edit a copy, and never treat one as a screen. Your own changes to screens still go through `_before/`.

## 9. Before you finish
Check each screen you wrote:
- `_doc.json` has the frame for this design (section 2).
- Every rule in `_doc.json` `rules` that is on is kept (section 2).
- Every block has a name the user would say.
- No text holds two things (a label and its value, a list of entries); no `img` or `rect` stands in for a component.
- No `row` or `col` inside another.
- No shape drawn as a character (`●`, `•`, `→`): an `ellipse`, `line` or `icon` instead.
- A card's parts in `group`s by section; whatever must stay centred or in line (an icon in a tile, a button, a chip,
  a label and its value) in a `row` with `main` / `cross`, not placed by offsets.
- Backgrounds and layers over the content are blocks of their own and locked, and so are the small shapes of a drawing; no
  words, buttons or cards are (section 5).
- Each mock has a `group` that says what it is an option for, the same words on all of that group, the real screen as its
  `parent`, and a name that ends in what sets it apart.
- Your marks have a `color` that says what they are, and `"by": "agent"`; each note's text box is off the design
  (`tx ty side`), with a `w`.
