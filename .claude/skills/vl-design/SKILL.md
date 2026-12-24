---
name: vl-design
description: Vellum's own interface as Vellum screens. Use before changing how the editor, a window, a panel or the settings look, when proposing a new one, when trying editor colours, and after such a change is merged into the build.
---
# Design first

The design is in the maintainer's vault, not in this repo: `AGENTS.local.md` names its folder (**Vellum's own design**). It holds Vellum's own windows as Vellum screens: Map, Edit (a screen, a block, an item chosen), Show, the Device, Colours, Review and Export windows, the menus, New Design, and every settings tab. They are measured from the running plugin by `scripts/ui-screens.mjs`, on a made-up tea shop design.

## The steps
1. Read the screen of the part you change, and the design rules in `vl-ui`.
2. A new window or panel, or a new layout for one: add it as a screen with `"mock": true` and `parent` set to the screen it is reached from. Two or three options when there is a real choice. The format is in `vl-model`.
3. The user looks at the mocks in Vellum and picks one, or changes it there. Build nothing before that. A small fix (a word, a spacing, a bug) goes straight to code.
4. Build it. Look at the real window (`vl-test`).
5. Capture the changed screens again, delete the mocks that were settled, and name the changed screens in the PR.

## Capture
```
node scripts/ui-screens.mjs <part of the vault window's title> --out <the design's folder>                 # every screen
node scripts/ui-screens.mjs <part of the title> --out <the design's folder> --only export,review           # some, by id
```
- Close the editor and Review in that vault first. Obsidian runs with `--remote-debugging-port=9222`, and the build you want is installed in that vault. Use a test vault. The editor opens by the ribbon button in its own window, on a design made for this, and closes again. Another port: `--port`.
- What's new (`news`) needs the plugin started again, so it is skipped while an editor is open in that vault.
- A screen with changes not committed is left alone; `--force` writes over it. A mock (`"mock": true`) is never touched. A screen of the same name keeps its id, so a mock that was picked and built is captured over.
- It must hold nothing of the user's: pictures of it end up in public places. Read the words of a changed screen.
- Not in it: the phone's sheets, pop-up lists inside a window, a design in a note. Dashed lines, hatching and italics are left out, as a screen has no word for them.

## The editor's colours
The design's themes, Light and Dark, are the editor's own (`EDITOR_THEMES` in `src/render.ts`) under the same names: `panels`, `side`, `border`, `text`, `muted`, `accent`… To try a colour, change it in the design's Colours window and look at every screen in both themes. Once picked, copy the value to `EDITOR_THEMES` under that name.

Names such as `accent-15` and `text-7-panels` are blends the code makes by itself (accent at 15 %, 7 % text in panels). They don't follow a colour you change until the screens are captured again. Never copy one to the code.
