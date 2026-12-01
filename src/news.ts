import { App, Modal, setIcon } from "obsidian";

// What's new: shown once after an update (never on a fresh install), from the notes below. They ship inside the plugin:
// no network request. Each release adds its entry on top (see the cmd-release skill); a version with no entry shows nothing.
export interface News { version: string; items: [string, string, string][] }   // [icon, title, words]
export const NEWS: News[] = [
    {
        version: "0.14.0",
        items: [
            ["history", "History", "Press Tab: each round of the agent's changes on one card, in plain words, and your edits not built into the app yet."],
            ["undo-2", "Undo to any step", "Hold Undo or Redo for the list of steps, each named for what it changed. A run of arrow-key moves is one step."],
            ["keyboard", "Keys for the left hand", "Q E fold the sides, T G switch screens, W A S D move like the arrows, ` hides the bars, Ctrl+Alt+F goes full screen."],
            ["git-fork", "A calmer Map", "Names and labels stay readable at any zoom, tags sit on the screen's ring, and the Map no longer blinks when it redraws."],
        ],
    },
    {
        version: "0.13.0",
        items: [
            ["git-compare", "Review what the agent changed", "A screen the agent changed shows Changed: hold B to see it as it was, then Keep or Undo. Screens you edit show Edited, mocks wait to be chosen."],
            ["app-window", "The editor in its own window", "On a computer it opens in a window of its own, its top bar the window's bar. Keys 1, 2, 3 for Edit, Show and Map; set every key in Settings → Keys."],
            ["palette", "Themes for the app and the editor", "An app's own colours and themes (light, dark, any name) for its screens, and a theme for the editor: Obsidian, Light, Dark or your own."],
            ["ruler", "Measure", "Hold M and drag over an area: every size, gap and padding in it."],
            ["mouse-pointer-click", "Quicker choosing and snapping", "A click chooses an item, Shift+click several; items snap to equal gaps and sizes, and several move as one."],
            ["git-fork", "A Map you can work in", "Zoom in to 1600 %, smoothly; arrows move through the tree and Enter opens a screen. Changed, Edited and Mock tags on the frames."],
            ["sticky-note", "Notes that stay readable", "A note's text sits on any side of its pin; notes that would overlap stack, with a line back to their pin. Marks zoom with the screen."],
            ["list-tree", "Blocks and Items lists", "Every block and item in a list, each with a lock; the mouse's back button goes up a level."],
        ],
    },
    {
        version: "0.12.0",
        items: [
            ["folders", "Switch apps from the top bar", "Several screen folders in a vault? Click the app's name at the top left: each keeps its own device and last screen."],
            ["git-fork", "Opens in the Map", "The editor starts on the whole tree of screens; click one to edit it."],
        ],
    },
    {
        version: "0.11.0",
        items: [
            ["ungroup", "Take rows and columns apart", "Ctrl+Shift+G on a row or column: its items stay exactly where they are, and each one can be dragged."],
            ["layers", "Ungroup all", "For a block, a whole screen, or with a command, every screen in a folder."],
        ],
    },
    {
        version: "0.10.0",
        items: [
            ["smartphone", "Your own corner and status bar", "Under Device: a square or rounded screen, an iOS, Android or no status bar, and the safe areas, for every screen."],
            ["square-dashed-bottom", "Drafts beside the screen", "Push a block off the screen to park it there: it stays beside the phone while you edit, out of Show and previews."],
            ["message-square-text", "Marks you can read", "Set a mark's text size and a note's width, with defaults in Settings → Editing. The Mark button shows or hides them."],
            ["link", "Point the agent at a block", "Copy reference (Ctrl+Shift+C) copies [file › block (id)], ready to paste with what to change."],
            ["folder-search", "Finds your screens", "If the screens folder is empty, the ribbon opens the folder your agent wrote the screens to."],
        ],
    },
    {
        version: "0.9.0",
        items: [
            ["zoom-in", "Zoom and move freely", "Zoom to 1600 %, drag the view with the middle button; handles stay their size at any zoom."],
            ["square-dashed", "Choose several at once", "Drag over empty space to choose blocks or the items inside them; Ctrl+G groups items."],
            ["message-square-plus", "Marks for you and the agent", "Press N: pin a note, name an area, lay a guide line. They are saved with the screen, where the agent reads them."],
            ["layout-grid", "Overlays", "Grids, columns, thirds, the golden ratio and spiral, vanishing points: the grid button under the phone."],
            ["presentation", "Show as a preview", "The way to a screen and the screens it opens, with ← / → to the next one."],
        ],
    },
];

// a.b.c compared as numbers
export const newer = (a: string, b: string) => {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
    return false;
};
// the notes between the version last seen (not included) and this one (included), newest first
export const newsSince = (seen: string, now: string) => NEWS.filter((n) => newer(n.version, seen) && !newer(n.version, now));

export class NewsModal extends Modal {
    constructor(app: App, readonly news: News[], readonly stop: () => void) { super(app); }
    onOpen() {
        const { contentEl: c, modalEl } = this;
        modalEl.addClass("vl-news");
        this.setTitle(`Vellum ${this.news[0].version}: what's new`);
        for (const n of this.news) {
            if (this.news.length > 1) c.createDiv({ cls: "vl-newsver", text: n.version });
            const list = c.createDiv({ cls: "vl-newslist" });
            for (const [icon, title, words] of n.items) {
                const row = list.createDiv({ cls: "vl-newsrow" });
                setIcon(row.createDiv({ cls: "vl-newsicon" }), icon);
                const t = row.createDiv();
                t.createDiv({ cls: "vl-newstitle", text: title });
                t.createDiv({ cls: "vl-newswords", text: words });
            }
        }
        // under the list, not in it: the list scrolls when it is longer than the window, the links and buttons stay in view
        const foot = modalEl.createDiv({ cls: "vl-newsfoot" });
        foot.createEl("a", { text: "All release notes", href: "https://github.com/zelvet-velvet/vellum/releases" });
        const right = foot.createDiv({ cls: "vl-newsbtns" });
        const off = right.createEl("button", { text: "Don't show after updates" });
        off.addEventListener("click", () => { this.stop(); this.close(); });
        const ok = right.createEl("button", { cls: "mod-cta", text: "Got it" });
        ok.addEventListener("click", () => this.close());
    }
    onClose() { this.contentEl.empty(); this.modalEl.querySelector(":scope > .vl-newsfoot")?.remove(); }
}
