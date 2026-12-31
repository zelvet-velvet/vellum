import { addIcon, App, FuzzySuggestModal, getIconIds, ItemView, Menu, MarkdownPostProcessorContext, MarkdownRenderChild, normalizePath, Notice, Platform, Plugin, Scope, setIcon, setTooltip, TFile, TFolder, ViewStateResult, WorkspaceLeaf , ToggleComponent } from "obsidian";
import { barOf, customDevice, deviceOf, DEVICES, framed, KINDS, screenOf, type Device, type DeviceKind } from "./devices";
import { anchorFor, axes, Bar, bgOf, Block, CHECKS, Guide, Mark, childrenOf, cloneItem, cloneItems, attached, End, isArc, isWire, settleLine, spin, turnOf, parentOf, Doc, docColours, drawnBlocks, findItem, hasAuto, themeOn, frameOf, GRAVITIES, subtreeOf, Item, ItemType, Layer, layersOf, headLen, lineDown, lineThick, newArrow, newItem, Page, parseDoc, serialiseDoc, uid } from "./model";
import { applyLook, BASE_KINDS, BASE_THEME, bendOf, colorOf, drawItem, endsOf, flat, joinLines, Kind, onArc, pictureUrl, setPictureResolver, Theme, UI_COLORS, UI_DERIVED } from "./render";
import { getLocal, setLocal } from "./local";
import { isStarted, figOf, fileName, FolderStore, designIn, srcOf } from "./store";
import { toHtml } from "./html";
import { canPdf, toPdf } from "./pdf";
import { toShapes } from "./svg";
import { Area, canPick, fitScale, isLocal, Out, pickPlace, toJson, toPng, toVault } from "./export";
import { Change, changesOf, describeEdit } from "./diff";
import { CHECK_INFO, checkRules, Finding, ruleText, WORDS_DEFAULT } from "./rules";
import { GUIDE_FILE, writeGuide } from "./guide";
import { canUngroup, ungroupBlock } from "./flatten";
import { Box, Edges, gapStops, GapStop, nearStop, sameGaps, sameSize } from "./snapgap";
import { anyOn, compOn, drawOverlay, OvlCfg, overlayLines, ovlOf, OVL_COLORS, ratioText } from "./overlay";

// The Vellum editor in a ```vellum block. Desktop first (the phone checks): the pages as phones side by side; a tap on the
// screen chooses the page, on a block the block, on an item the item; drag moves it (blocks by x / y, items by their offset
// from their gravity point), a block's corner resizes it; the panel shows only what is chosen, as controls (no syntax).
// Keys: arrows nudge 1 px (shift 4), Delete, Ctrl+Z / Ctrl+Shift+Z, Ctrl+D duplicate, Ctrl+S save, Esc goes up a level (never out of the editor).
// Unsaved work is kept on the device (Obsidian's local storage, per vault) until saved into the note.
// ui: the editor's own colours that differ from Obsidian's; onFolder: the editor switched to another design's folder; design: a
// design's folder by its name; newDesign: asks for a name and opens it
export interface VellumHost { theme?: Partial<Theme>; kinds?: Kind[]; ui?: Record<string, string>; mode?: "light" | "dark"; onFolder?: (dir: string) => void; design?: (name: string) => { dir?: string; error?: string }; newDesign?: () => void }

// snapping while dragging / resizing: to the grid, and (on) to the edges and middles of the frame (an item's block, a
// block's screen and safe area), margin lines inside it and the other items / blocks; Alt: none (1 px). Set in the plugin's
// settings; the magnet in the pill turns it on and off
export interface SnapCfg { on: boolean; dist: number; grid: number; margins: number[]; frame: boolean; others: boolean; guides: boolean }
export const SNAP_DEFAULT: SnapCfg = { on: true, dist: 6, grid: 4, margins: [16], frame: true, others: true, guides: true };
let snap: SnapCfg = { ...SNAP_DEFAULT }, keepSnap = () => {};
export const setSnap = (c: SnapCfg, save: () => void) => { snap = c; keepSnap = save; };
// measure (Settings → Snapping & Measure): the content under the area (as is, dimmed, hidden), the lines' width (monitor px; their
// colour: Editor theme → Measure), the stripes in the blocks' empty space, a grid on the snapping grid, the far distances
// Advanced: dim (how much of the content shows, %), frames, strength (the lines, %), the stripes' gap and width (monitor
// px) and strength (%) (Light and Strong set them; a change of one: custom), step (the grid's, 0: the snapping grid's),
// farAt (a distance past this share of its block, %, is far)
export interface MeasureCfg {
    content: "show" | "dim" | "hide"; weight: number; stripes: "off" | "light" | "strong" | "custom"; grid: boolean; far: "faint" | "hide";
    dim: number; frames: "dashed" | "solid"; strength: number; hatch: number; hatchW: number; hatchS: number; step: number; farAt: number;
}
export const STRIPES = { light: { hatch: 6, hatchW: 1.5, hatchS: 30 }, strong: { hatch: 4, hatchW: 2, hatchS: 50 } } as const;
export const MEASURE_DEFAULT: MeasureCfg = { content: "dim", weight: 1.5, stripes: "light", grid: true, far: "faint", dim: 40, frames: "dashed", strength: 100, ...STRIPES.light, step: 0, farAt: 25 };
let measureCfg: MeasureCfg = { ...MEASURE_DEFAULT };
export const setMeasure = (c: MeasureCfg) => { measureCfg = c; };
// an even grid overlay shown (snapping to overlays on) takes the place of the snap grid
let ovlGrid = 0;
const grid = () => Math.max(1, ovlGrid || snap.grid || 1);
// the overlays of each note (kept on the device)
const ovls = new Map<string, OvlCfg>();
// number boxes: how much one press of an arrow changes the value (in the box's own steps), and hold-and-drag on or off
// markSize / noteW: a mark's text size and a note's width when the mark sets none (noteW 0: as wide as its text), in
// screen points (marks zoom with the screen);
// labelSize: a block's name tag and size label, in px on the monitor
// noteStack: notes whose text boxes would overlap are moved apart on screen (a box dragged by hand never moves)
// agentName: what History calls the agent ("Claude"); agentIcon, youIcon (Not built's): a Lucide name or a picture in the vault
export interface EditCfg { arrow: number; hold: boolean; markSize: number; labelSize: number; noteW: number; noteStack: boolean; agentName: string; agentIcon: string; youIcon: string }
export const EDIT_DEFAULT: EditCfg = { arrow: 1, hold: true, markSize: 11, labelSize: 11, noteW: 0, noteStack: true, agentName: "", agentIcon: "bot", youIcon: "hammer" };
let editCfg: EditCfg = { ...EDIT_DEFAULT };
type HistTab = "agent" | "you" | "mock";
interface MockGroup { of: string; screen: string; name: string; pages: Page[] }   // of, screen: the id and name of the one they are for (empty: none); name: what they are options for (empty: the whole screen)
const HIST_TABS: HistTab[] = ["agent", "mock", "you"];
let winNo = 0;
export const setEdit = (c: EditCfg) => { editCfg = c; };
// the editor's keys: each action and its key, set in Settings → Keys. The editor handles them itself: it runs in its own
// window, where Obsidian's Hotkeys don't reach. A key is written as "Mod+Shift+Z" (Mod: Ctrl, or Cmd on a Mac)
export const KEY_ACTIONS: { id: string; name: string; desc: string; icon: string; key: string }[] = [
    { id: "edit", name: "Edit", desc: "Frames and safe areas", icon: "pencil", key: "1" },
    { id: "show", name: "Show", desc: "The screen alone", icon: "play", key: "2" },
    { id: "map", name: "Map", desc: "Every screen as a tree", icon: "network", key: "3" },
    { id: "prev", name: "Previous Screen", desc: "In Edit and Show, as the screens list goes", icon: "chevron-up", key: "T" },
    { id: "next", name: "Next Screen", desc: "In Edit and Show, as the screens list goes", icon: "chevron-down", key: "G" },
    { id: "screens", name: "Screens List", desc: "Open or close the list on the left; [ too", icon: "sidebar-left", key: "Q" },
    { id: "panel", name: "Settings Panel", desc: "Open or close the panel on the right, in Edit; ] too", icon: "sidebar-right", key: "E" },
    { id: "save", name: "Save", desc: "Write the screens to their files", icon: "save", key: "Mod+S" },
    { id: "undo", name: "Undo", desc: "", icon: "undo-2", key: "Mod+Z" },
    { id: "redo", name: "Redo", desc: "Mod+Y too", icon: "redo-2", key: "Mod+Shift+Z" },
    { id: "duplicate", name: "Duplicate", desc: "What is chosen", icon: "copy", key: "Mod+D" },
    { id: "reference", name: "Copy Reference", desc: "A line that points at what is chosen", icon: "link", key: "Mod+Shift+C" },
    { id: "all", name: "Choose Every Block", desc: "On the screen", icon: "box-select", key: "Mod+A" },
    { id: "group", name: "Group", desc: "The chosen items, in one block", icon: "group", key: "Mod+G" },
    { id: "ungroup", name: "Ungroup", desc: "A group's items back in the block", icon: "ungroup", key: "Mod+Shift+G" },
    { id: "measure", name: "Measure", desc: "Hold and drag an area: sizes and gaps; press again to clear", icon: "ruler", key: "M" },
    { id: "history", name: "Review", desc: "The agent's changes, your edits, mocks. In it: A accepts, R reverts", icon: "list-checks", key: "Tab" },
    { id: "before", name: "Before The Change", desc: "Hold: a screen the agent changed, as it was", icon: "rewind", key: "B" },
    { id: "fit", name: "Fit", desc: "Fit to the window, then its width; in the Map: Fit, Width, Full", icon: "scan", key: "F" },
    { id: "note", name: "Note Or Area", desc: "Click: a note; drag: an area", icon: "message-square-plus", key: "N" },
    { id: "notes", name: "Notes", desc: "Show or hide them", icon: "message-square", key: "Shift+N" },
    { id: "overlay", name: "Overlays", desc: "Show or hide them", icon: "layout-grid", key: "Mod+'" },
    { id: "bars", name: "Hide The Bars", desc: "Or show them; in full screen, leaves it. Mod+. too", icon: "panel-top", key: "`" },
    { id: "full", name: "Full Screen", desc: "The editor alone on the monitor; again to leave (on a Mac, Ctrl+Cmd+F too)", icon: "maximize", key: "Mod+Alt+F" },
];
// the keys that can't be changed, listed so every key is in one place
export const FIXED_KEYS: [string, string, string, string][] = [   // [key, name, icon, words]
    ["Esc", "Let Go", "corner-up-left", "One level at a time; never closes the editor"],
    ["Delete", "Delete", "trash-2", "What is chosen"],
    ["Arrows", "Move", "move", "What is chosen by 1; Shift: by the grid"],
    ["W A S D", "Move, Left Hand", "gamepad-2", "As the arrows, everywhere they work (unless one is set as a key above)"],
    ["Alt+Drag", "Measure, Drag Freely", "ruler", "Measure, as the Measure key; Alt during a drag: no snapping"],
    ["← →", "Next Screen, In Show", "arrow-left-right", "In Show: the previous or next screen"],
    ["Arrows, Enter", "Walk The Map", "network", "The screen beside, above or below (its row, the one it opens from, the first it opens); Enter opens it"],
    ["Mod+Y", "Redo", "redo-2", "As the Redo key"],
];
let keyMap: Record<string, string> = {};
export const setKeys = (m: Record<string, string>) => { keyMap = m; };
export const keyOf = (id: string) => keyMap[id] || KEY_ACTIONS.find((a) => a.id === id)?.key || "";
// a key press as it is written ("Mod+Shift+Z"); a modifier alone: ""
export const comboOf = (e: KeyboardEvent): string => {
    if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return "";
    const k = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    return [e.ctrlKey || e.metaKey ? "Mod" : "", e.altKey ? "Alt" : "", e.shiftKey ? "Shift" : "", k].filter(Boolean).join("+");
};
// a key as the user reads it: Ctrl or Cmd
export const keyText = (k: string) => k.split("+").map((p) => (p === "Mod" ? (Platform.isMacOS ? "Cmd" : "Ctrl") : p)).join("+");
// the Export window's choices. mocks: with JSON, blocks parked past the screen too
// scale: 1× to 4×, or 0: every picture `width` pixels wide (its height follows)
interface ExpCfg { kind: "png" | "svg" | "pdf" | "html" | "json"; what: "one" | "some" | "all" | "map"; scale: number; width: number; frame: boolean; bars: boolean; notes: boolean; mocks: boolean }
const EXP_DEFAULT: ExpCfg = { kind: "png", what: "one", scale: 2, width: 2400, frame: true, bars: true, notes: false, mocks: false };
const EXP_WIDTH = [16, 16384];   // a picture's width in pixels: the least, the most a canvas takes
// the scale a picture of this area is drawn at: as asked, or to the width asked for
const expScale = (x: ExpCfg, a: Area) => (x.scale > 0 ? x.scale : x.width / a.w);
type Lines = { x: number[]; y: number[] };
// measure: a screen's blocks as boxes (screen points), each with its items (every: all of them; all: the outer ones)
// kids: a group's, row's or column's parts
type MeasureModel = { groups: { box: Box; every: Box[]; all: Box[]; kids: Map<Box, { boxes: Box[] }> }[]; name: Map<Box, string>; W: number; H: number; bg: string };
// only the outer boxes: what sits inside another (a card's text) measures against its own neighbours, not the card
const insideBox = (b: Box, a: Box) => a !== b && a.L <= b.L && b.L + b.W <= a.L + a.W && a.T <= b.T && b.T + b.H <= a.T + a.H && (a.W > b.W || a.H > b.H);
// where a colour name is used: items, blocks, screens' backgrounds, notes and the status bar; with `to`, renamed there
// (only where it is written: a default, text's "text" or a border's "line", follows the name anyway). kinds: the uses by
// what they colour; at: each use, for the outline on the screens. A default counts as a use: it draws in that colour
const COLOUR_KINDS = ["Text", "Blocks", "Shapes", "Lines", "Screens", "Notes"] as const;
// an undo step: "design" when the design changed; "back", a delete of a mark, colour or theme; "none", never a step
type Step = "design" | "back" | "none";
const BACK = "\u0001";   // a kept step marked as a delete's (see step())
const MARK = "\u0002";   // a kept step about marks alone: MARK, their ids (JSON), a line end, then the doc before it
const cutStep = (s: string): [string, string] => (s.startsWith(BACK) ? [BACK, s.slice(BACK.length)] : s.startsWith(MARK) ? [s.slice(0, s.indexOf("\n") + 1), s.slice(s.indexOf("\n") + 1)] : ["", s]);
const marksIn = (pre: string): string[] => (pre.startsWith(MARK) ? (JSON.parse(pre.slice(MARK.length)) as string[]) : []);
// an app's colours and themes: saved apart from the screens (the Colours window's own Save), so the screens' Save
// writes them as they were last saved there
const colsOf = (d: Doc) => JSON.stringify({ colors: d.colors, themes: d.themes, theme: d.theme });
const putCols = (d: Doc, cols: string) => {
    const o = JSON.parse(cols) as Pick<Doc, "colors" | "themes" | "theme">;
    if (o.colors) d.colors = o.colors; else delete d.colors;
    if (o.themes) d.themes = o.themes; else delete d.themes;
    if (o.theme) d.theme = o.theme; else delete d.theme;
    return d;
};
// a doc's design alone: what an undo step is about (no marks, no app colours or themes)
const designOf = (s: string) => {
    const d = JSON.parse(s) as Doc;
    delete d.colors; delete d.themes; delete d.theme;
    for (const p of d.pages) delete p.marks;
    return JSON.stringify(d);
};
// the marks (by id) that differ between two versions of a doc, on the screens both have; order aside
const marksChanged = (a: Doc, b: Doc): string[] => {
    const out: string[] = [], pa = new Map(a.pages.map((p) => [p.id, p]));
    for (const p of b.pages) {
        const q = pa.get(p.id); if (!q || (!p.marks && !q.marks)) continue;
        const x = new Map((q.marks ?? []).map((m) => [m.id, canon(m)])), y = new Map((p.marks ?? []).map((m) => [m.id, canon(m)]));
        for (const id of new Set([...x.keys(), ...y.keys()])) if (x.get(id) !== y.get(id)) out.push(id);
    }
    return out;
};
// a screen, a doc without its marks
const bare = (p: Page): Page => { if (!p.marks) return p; const q = { ...p }; delete q.marks; return q; };
const bareDoc = (d: Doc): Doc => ({ ...d, pages: d.pages.map(bare) });
type Rect = { x: number; y: number; width: number; height: number };
type Win = { on(ev: string, fn: () => void): void; isDestroyed(): boolean; isMaximized(): boolean; getNormalBounds(): Rect };
type Remote = { getCurrentWindow(): Win };
const remoteOf = (w: Window): Remote | null => {
    try { return (w as unknown as { require?: (m: string) => { remote?: Remote } }).require?.("electron").remote ?? null; } catch { return null; }
};
// the editor's window at the size you left it (or maximized), kept on this device as it changes; the next window opens
// at that size, in the middle of the screen
type Place = Rect & { max: boolean };
const PLACE = "vellum:winAt";
const keepPlace = (pop: Window) => {
    if (pop === window || Platform.isMobile) return;
    let own: Win | null = null;
    try { own = remoteOf(pop)?.getCurrentWindow() ?? null; } catch { /* */ }
    if (!own) return;
    const w = own;
    let t = 0;
    const save = () => { window.clearTimeout(t); t = window.setTimeout(() => { try { if (!w.isDestroyed()) setLocal(PLACE, JSON.stringify({ ...w.getNormalBounds(), max: w.isMaximized() })); } catch { /* */ } }, 400); };
    for (const ev of ["resize", "move", "maximize", "unmaximize"]) try { w.on(ev, save); } catch { /* */ }
};
const placeOf = (): Place | null => {
    let p: Place | null = null;
    try { p = JSON.parse(getLocal(PLACE) ?? "null") as Place | null; } catch { return null; }
    if (!p || !(p.width > 200 && p.height > 150)) return null;
    return p;
};
// a screen (and the layers over it) drawn k times its size. CSS zoom where the browser has the standard one (Chromium 128
// and later): it lays the screen out at that size, so every edge lands on whole pixels and a 1 pt line is as sharp as the
// next. A transform scales a picture of the screen instead, which drew equal thin lines 4 and 8 pixels tall at 385 %.
// Elsewhere (older Obsidian, some phones' web views), the transform. Either way the editor's sums hold: a rect on the
// monitor is scaled, offsetWidth and the like are in screen points
let zoomOk: boolean | undefined;
const zoomWorks = (doc: Document) => {
    if (zoomOk === undefined) {
        const o = doc.body.createDiv({ cls: "vl-zoomtest" });
        zoomOk = Math.round(o.getBoundingClientRect().width) === 200 && o.offsetWidth === 100;
        o.remove();
    }
    return zoomOk;
};
const scaleTo = (el: HTMLElement, k: number) => {
    if (zoomWorks(el.doc)) el.setCssStyles({ zoom: String(k), transform: "" });
    else el.setCssStyles({ transform: `scale(${k})`, zoom: "" });
};
// a time as a short "how long ago": minutes, hours, then the day
function ago(t: number): string {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
    return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const colourUses = (d: Doc, name: string, to?: string, at?: (page: string, el: { block?: string; item?: string }, fill: boolean) => void) => {
    let n = 0; const screens = new Set<string>(), kinds: Record<string, number> = {};
    // [field, kind, default when unset]; at hears whether the use is a fill (not a text's colour, a border or a line)
    const hit = (o: object, keys: [string, string, string?][], page?: string, el?: { block?: string; item?: string }) => {
        const r = o as Record<string, unknown>;
        for (const [k, kind, def] of keys) {
            if ((r[k] ?? def) !== name) continue;
            n++; kinds[kind] = (kinds[kind] ?? 0) + 1; if (page) { screens.add(page); if (el) at?.(page, el, k === "fill" && kind !== "Lines"); }
            if (to !== undefined && r[k] === name) r[k] = to;
        }
    };
    const items = (its: Item[], page: string, block: string) => {
        for (const it of its) {
            const line = it.sw ? "line" : undefined, el = { block, item: it.id };
            if (it.type === "text" || it.type === "icon") hit(it, [["color", "Text", "text"]], page, el);
            else if (it.type === "line") hit(it, [["fill", "Lines", "line"], ...(it.v ? [["color", "Text", "text"] as ["color", string, string]] : [])], page, el);
            else hit(it, [["fill", "Shapes"], ["stroke", "Lines", line]], page, el);
            if (it.items) items(it.items, page, block);
        }
    };
    if (d.bar) hit(d.bar, [["fill", "Screens"], ["ink", "Screens"]]);
    for (const p of d.pages) {
        if ((bgOf(d.pages, p) ?? "paper") === name) { n++; kinds.Screens = (kinds.Screens ?? 0) + 1; screens.add(p.id); at?.(p.id, {}, true); }
        if (to !== undefined && p.bg === name) p.bg = to;
        for (const b of [...p.blocks, ...(p.land ?? [])]) { hit(b, [["fill", "Blocks"], ["stroke", "Blocks", b.sw ? "line" : undefined]], p.id, { block: b.id }); items(b.items, p.id, b.id); }
        for (const m of p.marks ?? []) hit(m, [["color", "Notes"]], p.id);
    }
    return { n, screens: screens.size, kinds: COLOUR_KINDS.filter((k) => kinds[k]).map((k) => `${k} ${kinds[k]}`).join(" · ") };
};
const outerBoxes = (bs: Box[]) => bs.filter((b) => !bs.some((a) => insideBox(b, a)));
// the nearest line within reach of any of the points: how far to shift, and the line
type GapMark = { axis: "x" | "y"; from: number; to: number; at: number; text: string; a?: number; b?: number };   // an equal gap (a band from a to b across) or size (a bar at `at`), with its number
// marks from a block's points to the screen's: along the axis by one offset, across it (at, a band's a and b) by the other
const shiftMarks = (gm: GapMark[], ox: number, oy: number): GapMark[] => gm.map((g) => {
    const along = g.axis === "x" ? ox : oy, across = g.axis === "x" ? oy : ox;
    return { ...g, from: g.from + along, to: g.to + along, at: g.at + across, a: g.a === undefined ? undefined : g.a + across, b: g.b === undefined ? undefined : g.b + across };
});
const near = (pts: number[], lines: number[], reach: number) => {
    let best: { d: number; at: number } | null = null;
    for (const q of pts) for (const l of lines) { const d = l - q; if (Math.abs(d) <= reach && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: l }; }
    return best;
};
// an item's offset from its gravity point, from its box's left (or top) edge in its block
const toD = (a: number, L: number, W: number, bw: number) => Math.round(a < 0 ? L : a > 0 ? bw - L - W : L + W / 2 - bw / 2);
type View = { look?: string; zoom: number; fit: boolean; fitW?: boolean; mapHow?: "fit" | "width"; show: boolean; page?: string; rail: boolean; land?: boolean; panel?: boolean; map?: boolean; mapTW?: number; mapFit?: boolean; bars?: boolean; railShow?: boolean; sides?: { rail: boolean; panel?: boolean; fit: boolean; zoom: number } };   // bars: false = the top bar and the pill hidden; railShow: the screens list as it was before Show   // map: the whole tree in the stage; mapTW: a screen's width in the Map, px (its zoom is that over the chosen screen's own width); mapFit: every screen fitted in the window (Full)   // panel: false = folded (computer)
const view = new Map<string, View>();   // per doc (its folder, or its note and id), kept across redraws   // look: the app theme the switch chose (none: the doc's own)
type Sel = { page: string; block?: string; item?: string; mark?: string } | null;
// a thumbnail in the Map; key: what its screen looked like when it was drawn (none: not drawn yet)
type Thumb = { id: string; t: HTMLElement; ph: HTMLElement; scr: HTMLElement; key?: string };
// the colours a mark can take (or any CSS colour)
const MARK_COLORS: Record<string, string> = { yellow: "#f5c84b", orange: "#ff8a3d", red: "#ff4d6d", green: "#2fbf71", blue: "#3d8bff", purple: "#9b6dff", gray: "#8a8f98" };
// a mark's colour as a meaning, the agent guide's words (docs/for-agents.md, section 6), with an icon for each
// (a|b: the newer Lucide name, else the older one)
const MARK_MEANINGS: [string, string, string][] = [["yellow", "Remark", "message-circle"], ["red", "Problem", "triangle-alert|alert-triangle"], ["orange", "Question", "circle-help|help-circle"], ["green", "Done", "circle-check|check-circle"], ["blue", "How it works", "info"], ["purple", "Idea", "lightbulb"], ["gray", "Aside", "circle-minus|minus-circle"]];
// a note's text box: outside the screen, on the side nearer its pin, unless its side says which, or tx ty (from the pin) an
// exact place. Older files wrote a side as one of these tx ty: read as that side
const NOTE_SIDES: Record<string, [number, number]> = { left: [-12, 0], right: [12, 0], above: [0, -14], below: [0, 14] };
const SIDE_KEY = { left: "l", right: "r", above: "t", below: "b" } as const;
type SideKey = "l" | "r" | "t" | "b";
type Spot = { x: number; y: number; w: number; h: number };   // a place on the screen, in its points
const sideOf = (m: Mark): SideKey => { if (m.side) return SIDE_KEY[m.side]; const tx = m.tx ?? 0, ty = m.ty ?? 0; return Math.abs(tx) >= Math.abs(ty) ? (tx >= 0 ? "r" : "l") : ty >= 0 ? "b" : "t"; };
// auto: Vellum picks the side; left right above below: that side; hand: where a drag left it; asked: where the agent put it
// (kept, unless it covers the screen or another note)
const noteSide = (m: Mark): "auto" | "left" | "right" | "above" | "below" | "hand" | "asked" => {
    if (m.tx === undefined && m.ty === undefined) return m.side ?? "auto";
    const hit = Object.entries(NOTE_SIDES).find(([k, o]) => o[0] === m.tx && o[1] === m.ty && (m.side ?? k) === k);
    return hit ? (hit[0] as "left") : m.by && !m.hand ? "asked" : "hand";
};
const NOTE_OUT = 20;   // a note's box from the screen's edge, in points (past the phone's frame)
const NOTE_GAP = 6;    // between two of them
// boxes in a column, each as near its own place as the others let it, in the order given; h ≥ all of them: kept within 0..h
const column = (want: number[], hs: number[], tall: number): number[] => {
    const runs: { y: number; h: number; ids: number[] }[] = [];
    want.forEach((y, i) => {
        runs.push({ y, h: hs[i], ids: [i] });
        for (let k = runs.length - 1; k > 0 && runs[k].y < runs[k - 1].y + runs[k - 1].h + NOTE_GAP; k--) {   // two that meet become one, at the middle of what they want
            const a = runs[k - 1], b = runs[k], n = a.ids.length, m = b.ids.length;
            runs.splice(k - 1, 2, { y: (a.y * n + (b.y - a.h - NOTE_GAP) * m) / (n + m), h: a.h + NOTE_GAP + b.h, ids: [...a.ids, ...b.ids] });
        }
    });
    const out: number[] = []; let end = -Infinity;
    for (const r of runs) {
        let y = Math.max(r.h <= tall ? Math.max(0, Math.min(tall - r.h, r.y)) : r.y, end);
        for (const i of r.ids) { out[i] = y; y += hs[i] + NOTE_GAP; }
        end = y;
    }
    return out;
};
const markColor = (c?: string) => MARK_COLORS[c ?? "yellow"] ?? c ?? MARK_COLORS.yellow;
// the workspace was open when the note re-drew its block (a save rewrites the note): the new editor opens it again as it was
const reopen = new Map<string, { at: number; sel: Sel; past: string[]; future: string[] }>();
// on a computer the editor lives in its own window (an Obsidian pop-out): the open windows and the editors, by note + doc
const VIEW = "vellum-editor";
const editors = new Map<string, Editor>();   // the newest editor of each doc (the one its window shows)
const live = new Set<Editor>();              // every card on screen (one note open in two panes = two), told about outside changes
const windows = new Map<string, VellumWindow>();
// a window of Vellum's own (the editor's, History's)
abstract class OwnWindow extends ItemView {
    key = "";
    // its window keeps to the editor: a note or anything else opened there (a link, the quick switcher, a tab dragged in)
    // goes to Obsidian's main window, as it was (scrolled where it was), and shows there; an empty new tab just closes
    moving = false;
    async alone() {
        const w = this.containerEl.win, ws = this.app.workspace;
        if (w === window || Platform.isMobile || this.moving) return;
        const others: WorkspaceLeaf[] = [];
        ws.iterateAllLeaves((l) => { if (l !== this.leaf && l.view.containerEl.win === w) others.push(l); });
        if (!others.length) return;
        this.moving = true;
        try {
            let last: WorkspaceLeaf | null = null;
            for (const l of others) {
                const st = l.getViewState(), es: unknown = l.getEphemeralState();
                if (st.type === "empty") { l.detach(); continue; }
                const into = ws.getMostRecentLeaf(ws.rootSplit);
                if (into) ws.setActiveLeaf(into, { focus: false });
                const nl = into ? ws.getLeaf("tab") : ws.createLeafInParent(ws.rootSplit, 0);
                if (nl.view.containerEl.win !== window) continue;   // nowhere in the main window to put it: left as it is
                await nl.setViewState({ ...st, active: true }, es);
                l.detach();
                last = nl;
            }
            if (last) await ws.revealLeaf(last);
        } finally { this.moving = false; }
    }
    // Vellum alone in its window: Obsidian's tab bar and the view's back / forward row are hidden and the editor's top bar
    // is the window's bar (it drags the window, with its own window buttons when Obsidian draws the frame). Another tab
    // put in the window brings them back. True when that changed
    frame(): boolean {
        const w = this.containerEl.win, body = w.document.body;
        if (w === window || Platform.isMobile) return false;
        const alone = w.document.querySelectorAll(".workspace-leaf").length === 1, was = body.hasClass("vl-own-window");
        body.toggleClass("vl-own-window", alone);
        return was !== alone;
    }
}
class VellumWindow extends OwnWindow {
    getViewType() { return VIEW; }
    getDisplayText() { return "Vellum" + (this.key ? " · " + (this.key.split(":")[1] ?? "").replace(/\.md$/, "") : ""); }
    getIcon() { return "vellum"; }
    getState() { return { key: this.key }; }
    async setState(state: unknown, result: ViewStateResult) {
        const k = (state as { key?: string })?.key ?? "";
        if (k && k !== this.key) {
            this.key = k; windows.set(k, this);
            // a window put back by Obsidian (a reload, the vault opened again) on an app folder that is gone: a note, no
            // editor (building one for a deleted folder froze the window)
            const dir = k.includes(".md:") ? "" : k.replace(/^vellum:/, "");
            const gone = !editors.has(k) && dir !== "" && !isStarted(dir) && !(await folderThere(this.app, dir));
            const ed = gone ? undefined : editors.get(k) ?? (dir ? await folderEditor(dir) : undefined);
            if (ed) { this.frame(); ed.mount(this.contentEl); this.raiseAfterReload(); }
            else { this.contentEl.empty(); this.contentEl.createDiv({ cls: "vl-err", text: gone ? `The folder ${dir} is gone: it was moved or deleted. Close this window and open the design again.` : "Open the note with this Vellum block, then Open editor." }); }
            this.retitle();
        }
        return super.setState(state, result);
    }
    // another design in the same window: Obsidian writes a window's title and a tab's name only when the tab changes, so
    // both kept the old design's name. Its own ways to write them (not in its public API: skipped where they are missing)
    retitle() {
        (this.leaf as WorkspaceLeaf & { updateHeader?: () => void }).updateHeader?.();
        (this.leaf.getContainer() as unknown as { updateTitle?: () => void }).updateTitle?.();
    }
    async onClose() { if (windows.get(this.key) === this) windows.delete(this.key); editors.get(this.key)?.unmount(); }
    async onOpen() { this.registerEvent(this.app.workspace.on("layout-change", () => { void this.alone(); if (this.frame()) editors.get(this.key)?.drawBar(); })); }
    // a reload (Ctrl+R) with the editor's window in front: Obsidian opens the main window on top of it again. As the main
    // window unloads (noteFocus) the editor's notes on the device that it had the focus; once Obsidian has put it back,
    // its window is raised (#98). Only when the main window really took the focus, and once: raising it on a timer (twice)
    // swapped the two windows back and forth, and they blinked
    raiseAfterReload() {
        this.app.workspace.onLayoutReady(() => {
            const w = this.containerEl.win;
            if (w === window) return;
            const r = ((): { key?: string; at?: number } | null => { try { return JSON.parse(getLocal(RAISE_KEY) ?? "null") as { key?: string; at?: number } | null; } catch { return null; } })();
            if (!r || r.key !== this.key || Date.now() - (r.at ?? 0) > 60000) return;
            setLocal(RAISE_KEY, null);
            // watched for 3 s: the main window taking the focus → the editor's to the front, once (focused, not shown again)
            const t0 = Date.now();
            const tick = () => {
                if (!this.containerEl.isConnected) return;
                if (window.document.hasFocus() && !w.document.hasFocus()) {
                    const ew = (w as Window & { electronWindow?: ElectronWin }).electronWindow;
                    try { ew?.moveTop?.(); ew?.focus?.(); } catch { /* not Electron */ }
                    w.focus();
                    return;
                }
                if (Date.now() - t0 < 3000) window.setTimeout(tick, 100);
            };
            tick();
        });
    }
}
// History (the user sees it as Review; the code, its ids and what is kept on the device keep the old name).
// Its window: a pop-out beside the editor's, which draws in it (box). Opened by its editor only: one Obsidian puts back
// by itself (a restart) closes again
const HIST = "vellum-history";
class HistoryWindow extends OwnWindow {
    box: HTMLElement | null = null;
    getViewType() { return HIST; }
    getDisplayText() { return "Vellum review"; }
    getIcon() { return "list-checks"; }
    getState() { return { key: this.key }; }
    async setState(state: unknown, result: ViewStateResult) {
        this.key = (state as { key?: string })?.key ?? "";
        if (editors.get(this.key)?.histLeaf !== this.leaf) { window.setTimeout(() => this.leaf.detach()); return; }
        this.contentEl.empty(); this.box = this.contentEl.createDiv({ cls: "vl vl-histroot" });
        this.frame();
        return super.setState(state, result);
    }
    async onOpen() { this.registerEvent(this.app.workspace.on("layout-change", () => { void this.alone(); this.frame(); })); }
    async onClose() { const ed = editors.get(this.key); this.box = null; if (ed?.histLeaf === this.leaf) ed.histClosed(); }
}
// Electron's side of a window (a pop-out in Obsidian on a computer)
type OwnWin = ElectronWin & { id?: number; getBounds?(): Rect; getNormalBounds?(): Rect; setBounds?(b: Rect): void; setOpacity?(o: number): void; hide?(): void; setMinimumSize?(w: number, h: number): void };
const electronOf = (win: Window) => (win === window ? undefined : (win as Window & { electronWindow?: OwnWin }).electronWindow);
const HIST_W = 760, HIST_H = 500, HIST_SIDE = 232;   // its size the first time, and its list's width
const RAISE_KEY = "vellum:raise-after-reload";
// the main window unloading (a reload or quit): an editor window that has the focus is noted, to be raised again
const noteFocus = () => {
    for (const [key, v] of windows) { const w = v.containerEl.win; if (w !== window && w.document.hasFocus()) { setLocal(RAISE_KEY, JSON.stringify({ key, at: Date.now() })); return; } }
};

// a window to the front, focused (Electron: shown, raised; restored when minimised)
type ElectronWin = { isMinimized?(): boolean; restore?(): void; show?(): void; moveTop?(): void; focus?(): void };
const raise = (win: Window) => {
    const ew = (win as Window & { electronWindow?: ElectronWin }).electronWindow;
    try { if (ew?.isMinimized?.()) ew.restore?.(); ew?.show?.(); ew?.moveTop?.(); ew?.focus?.(); } catch { /* not Electron */ }
    win.focus();
};
// a window onto the screen another is on (when it is on a different one): centred over that other window, inside its screen
const toScreenOf = (win: Window, on: Window) => {
    const a = win.screen as Screen & { availLeft?: number; availTop?: number }, b = on.screen as Screen & { availLeft?: number; availTop?: number };
    if (a.availLeft === b.availLeft && a.availTop === b.availTop) return;
    const ew = (win as Window & { electronWindow?: { getBounds?(): { width: number; height: number }; setPosition?(x: number, y: number): void } }).electronWindow;
    const sz = ew?.getBounds?.() ?? { width: win.outerWidth, height: win.outerHeight };
    const sl = b.availLeft ?? 0, st = b.availTop ?? 0;
    const x = Math.round(Math.min(Math.max(on.screenX + (on.outerWidth - sz.width) / 2, sl), sl + b.availWidth - sz.width));
    const y = Math.round(Math.min(Math.max(on.screenY + (on.outerHeight - sz.height) / 2, st), st + b.availHeight - sz.height));
    try { if (ew?.setPosition) ew.setPosition(x, y); else win.moveTo(x, y); } catch { /* not Electron */ }
};
// two versions of an app that grew apart from one (base): your unsaved edits (mine) and the files as they are now
// (theirs, the agent or a sync wrote them). Screen by screen: one only you changed keeps your version, one only the files
// changed takes theirs, one both changed differently is a clash (the files' version is used; the clash is named). The
// app's own settings (device, colours, themes...) the same way, setting by setting; the screens' order likewise
const canon = (v: unknown): string => v === undefined ? "" : JSON.stringify(v, (_k, x: unknown) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : x);
const merge3 = (base: Doc, mine: Doc, theirs: Doc): { doc: Doc; clash: string[]; clashKeys: string[] } => {
    const clash: string[] = [], clashKeys: string[] = [];
    const pick = <T,>(b: T, m: T, t: T, onClash: () => void): T => {
        const cb = canon(b), cm = canon(m), ct = canon(t);
        if (cm === cb || cm === ct) return t;
        if (ct === cb) return m;
        onClash(); return t;
    };
    const doc = { ...theirs } as Doc & Record<string, unknown>;
    const B = base as Doc & Record<string, unknown>, M = mine as Doc & Record<string, unknown>, T = theirs as Doc & Record<string, unknown>;
    for (const k of new Set([...Object.keys(B), ...Object.keys(M), ...Object.keys(T)])) {
        if (k === "pages") continue;
        const v = pick(B[k], M[k], T[k], () => clashKeys.push(k));
        if (v === undefined) delete doc[k]; else doc[k] = v;
    }
    const by = (d: Doc) => new Map(d.pages.map((p) => [p.id, p]));
    const bp = by(base), mp = by(mine), tp = by(theirs);
    const ids = new Set([...bp.keys(), ...mp.keys(), ...tp.keys()]), out = new Map<string, Page>();
    // a screen's marks apart from its design, one by one: one you changed keeps yours, the rest are the files'
    const marksOf = (b: Mark[] = [], m: Mark[] = [], t: Mark[] = []) => {
        const get = (l: Mark[], id: string) => l.find((x) => x.id === id), l: Mark[] = [];
        for (const id of new Set([...t, ...m].map((x) => x.id))) { const y = get(m, id), v = canon(y) === canon(get(b, id)) ? get(t, id) : y; if (v) l.push(v); }
        return l;
    };
    for (const id of ids) {
        const b = bp.get(id), m = mp.get(id), t = tp.get(id), v = pick(b && bare(b), m && bare(m), t && bare(t), () => clash.push(id)); if (!v) continue;
        const l = marksOf(b?.marks, m?.marks, t?.marks), own = t && canon(bare(t)) === canon(v) ? t : m, q: Page = { ...(own ?? v) };
        if (l.length) q.marks = l; else delete q.marks;
        out.set(id, q);
    }
    // the order: whichever side moved screens (the files' when both did), then any screen only you added, after the one
    // before it in your order
    const ord = (d: Doc) => d.pages.map((p) => p.id), bo = canon(ord(base)), mo = ord(mine);
    const list = (canon(mo) !== bo && canon(ord(theirs)) === bo ? mo : ord(theirs)).filter((id) => out.has(id));
    mo.forEach((id, i) => { if (out.has(id) && !list.includes(id)) { const prev = mo.slice(0, i).reverse().find((x) => list.includes(x)); list.splice(prev ? list.indexOf(prev) + 1 : 0, 0, id); } });
    for (const id of out.keys()) if (!list.includes(id)) list.push(id);
    doc.pages = list.map((id) => out.get(id)!);
    return { doc, clash, clashKeys };
};
// a block in a note, before it is drawn: its files take a moment to read, and Obsidian makes a block again each time it
// scrolls back into view. Empty until then, the note got shorter and jumped. So its room is kept from the start, as tall as
// it was last time (on this device, the last 200 blocks), and a screen or a Map is drawn at once from the app as last read
// (figDocs; read again right after, and drawn again only if it changed)
const figDocs = new Map<string, Doc>(), roomOf = new WeakMap<HTMLElement, () => void>(), ROOM = "vellum:room";
let rooms: Map<string, number> | null = null, roomT = 0, figLast = 0;
const roomFor = (el: HTMLElement, key: string, first: number) => {
    if (!rooms) try { rooms = new Map(JSON.parse(getLocal(ROOM) ?? "[]") as [string, number][]); } catch { rooms = new Map(); }
    const all = rooms, h = all.get(key) ?? first; if (h) el.style.minHeight = `${h}px`;
    const note = () => {
        const n = Math.round(el.offsetHeight); if (!n || all.get(key) === n) return;
        all.delete(key); all.set(key, n); for (const k of all.keys()) { if (all.size <= 200) break; all.delete(k); }
        window.clearTimeout(roomT); roomT = window.setTimeout(() => setLocal(ROOM, JSON.stringify([...all])), 1000);
    };
    roomOf.set(el, () => { el.setCssStyles({ minHeight: "" }); if (el.offsetHeight) note(); else window.setTimeout(note, 500); });   // once it is drawn: its own height again, remembered
};
// what a block breaks, on its tag: two at most, then how many more (a block can break one rule many times)
const tagText = (l: string[]) => l.length > 2 ? `${l[0]} · and ${l.length - 1} more` : l.join(" · ");

class Editor {
    doc: Doc; saved: string; past: string[] = []; future: string[] = []; sel: Sel = null; pending: string | null = null;
    wall!: HTMLElement; panel: HTMLElement | null = null; theme!: Theme; kinds: Kind[];
    tab: "style" | "place" | "note" = "style";
    // store: the folder the doc is kept in (src: in the block), with the doc as read; none = the JSON in the block itself
    // el / ctx: the ```vellum block it is drawn in; none = opened straight on a folder (the ribbon, a command)
    // fig: the block shows one screen, read-only (mode: show): never the app's editor, no draft, no state shared with it
    constructor(readonly plugin: Plugin, host: VellumHost, source: string, readonly el: HTMLElement | undefined, readonly ctx: MarkdownPostProcessorContext | undefined, readonly store?: FolderStore, loaded?: { doc: Doc; error?: string }, readonly fig?: { screen?: string; bare?: boolean; map?: boolean; noNames?: boolean; noLines?: boolean; zoom?: "fit" | "width" | "full" | number; height?: number; lock?: boolean }) {
        this.kinds = host.kinds ?? BASE_KINDS;
        const { doc, error } = loaded ?? parseDoc(source);
        this.doc = doc;
        this.lookFrom(host);
        this.saved = serialiseDoc(doc); this.colSaved = colsOf(doc);
        this.card = el ? el.createDiv({ cls: "vl vl-card" }) : createDiv({ cls: "vl vl-card" });
        if (error && !store) { this.card.createDiv({ cls: "vl-err", text: error + " Fix it in the source view." }); return; }
        if (fig && ctx && el) {
            this.paint(this.card); live.add(this);
            const life = new MarkdownRenderChild(el), stop = this.figWatch();
            life.onunload = () => { live.delete(this); stop(); };
            ctx.addChild(life);
            this.drawCard();
            return;
        }
        if (error) new Notice(`Vellum (${store!.dir}): ${error}`);
        // unsaved work kept on the device: used when it started from the note as it is now; if the note changed since (the
        // agent, a sync), the two are merged screen by screen and only a screen both changed is offered back (never
        // silently over the note)
        const draft = this.draftGet();
        if (draft) {
            try {
                const d = JSON.parse(draft) as { base?: string; doc?: Doc; pages?: unknown };
                if (d.doc && d.base === this.saved) this.doc = d.doc;
                else if (d.doc && d.base) this.takeOutside(parseDoc(d.base).doc, d.doc, this.doc);
                else if (d.doc) this.stale = d.doc;
                else if (d.pages) this.stale = d as unknown as Doc;   // an older draft without its base: offered back too
            } catch { /* a broken draft is dropped */ }
        }
        this.lookFrom(host);   // a draft may carry other app colours
        this.paint(this.card);
        const onResize = () => { if (this.root?.isConnected && this.v.fit) this.drawPages(); };
        window.addEventListener("resize", onResize);
        const key = this.draftKey();
        editors.set(key, this); live.add(this);
        if (!el || !ctx) { plugin.register(() => window.removeEventListener("resize", onResize)); return; }   // opened on a folder: lives as long as the plugin
        const life = new MarkdownRenderChild(el);
        life.onunload = () => {
            window.removeEventListener("resize", onResize);
            if (editors.get(key) === this) editors.delete(key);
            live.delete(this);
            if (!this.root?.isConnected) return;
            // a save re-draws the block: the new editor takes the window over within a moment; else the window closes
            reopen.set(key, { at: Date.now(), sel: this.sel, past: this.past, future: this.future });
            this.histOpen = false; this.histShut();
            this.root.remove(); this.root = null;
            if (!Platform.isMobile) window.setTimeout(() => { if (!editors.has(key)) windows.get(key)?.leaf.detach(); }, 3000);
        };
        ctx.addChild(life);
        this.drawCard();
        const back = reopen.get(key);
        if (back && Date.now() - back.at < 3000) {
            reopen.delete(key); this.past = back.past; this.future = back.future; this.sel = back.sel; this.fixSel();
            const w = windows.get(key);
            if (w) this.mount(w.contentEl); else if (Platform.isMobile) this.openWs();
        }
    }
    card: HTMLElement; root: HTMLElement | null = null;
    // the theme's colours as --vl-* on an element (the card in the note, the workspace on the body)
    // the look from the host. The editor's own colours are set as Obsidian's variables on the editor, which the screens inside
    // it would inherit: a screen colour that names a changed variable reads a copy of Obsidian's value instead (--vlr--…)
    // The app's own colours (_doc.json: colors, then the theme on show) go over the settings' screen colours
    ui: Record<string, string> = {}; host: VellumHost = {}; lookKey = "";
    lookFrom(host: VellumHost) {
        this.host = host; this.ui = { ...host.ui };
        const changed = new Set(UI_COLORS.filter((u) => this.ui[u.id]).flatMap((u) => u.vars));
        const own = docColours(this.doc, this.themeName());
        this.lookKey = JSON.stringify(own);
        const colors: Record<string, string> = { ...BASE_THEME.colors, ...host.theme?.colors, ...own };
        for (const k of Object.keys(colors)) colors[k] = colors[k].replace(/var\((--[\w-]+)/g, (m, v: string) => (changed.has(v) ? `var(--vlr${v}` : m));
        this.theme = { colors, fonts: { ...BASE_THEME.fonts, ...host.theme?.fonts } };
    }
    paintLook(e: HTMLElement) {
        for (const c of Object.keys(this.theme.colors)) e.style.setProperty(`--vl-${c}`, this.theme.colors[c]);
        const obsidian = getComputedStyle(e.doc.body), own = e === this.root || e === this.histView()?.box;   // (only the editor takes the colours; a note's preview just the copies)
        // the editor's colours go on its tab (the view's header with them: the back and forward row), or on the editor alone
        // when it lies over the app (a phone)
        const at = own ? e.closest<HTMLElement>(".workspace-leaf-content") ?? e : null;
        // a theme of the other kind than Obsidian's (Dark in a light Obsidian): the editor takes Obsidian's own light or
        // dark variables too, so the controls the theme doesn't name (buttons, menus, scrollbars) match it
        // light or dark as the editor is drawn (its theme's, else Obsidian's): text in a state's colour is darker on light
        if (own) e.toggleClass("is-light", (this.host.mode ?? (this.dark() ? "dark" : "light")) === "light");
        if (at) {
            this.paintMode(at);
        }
        for (const u of UI_COLORS) for (const name of u.vars) {
            if (this.ui[u.id]) { e.style.setProperty(`--vlr${name}`, obsidian.getPropertyValue(name).trim()); at?.style.setProperty(name, this.ui[u.id]); }
            else { e.style.removeProperty(`--vlr${name}`); at?.style.removeProperty(name); }
        }
    }
    paintMode(at: HTMLElement) {
        at.toggleClass("theme-dark", this.host.mode === "dark"); at.toggleClass("theme-light", this.host.mode === "light");
        for (const [name, v] of Object.entries(UI_DERIVED)) { if (this.host.mode) at.style.setProperty(name, v); else at.style.removeProperty(name); }
    }
    // a menu of the editor's, in the editor's colours: Obsidian puts it on the window itself, outside the coloured part
    showMenu(m: Menu, x: number, y: number, doc: Document) {
        m.setUseNativeMenu(false); m.showAtPosition({ x, y }, doc);
        const el = Array.from(doc.body.querySelectorAll<HTMLElement>(":scope > .menu")).pop(); if (!el || Platform.isMobile) return;
        el.addClass("vl-omenu"); this.paintMode(el);
        for (const u of UI_COLORS) if (this.ui[u.id]) for (const name of u.vars) el.style.setProperty(name, this.ui[u.id]);
    }
    // the app theme on show: the switch's, else the doc's ("auto": as Obsidian is light or dark)
    dark() { return (this.root?.doc ?? activeDocument).body.hasClass("theme-dark"); }   // (every window of Obsidian has the same)
    themeName() { return themeOn(this.doc, this.dark(), this.v.look); }
    // the app's colours changed (the switch, the file, an undo, Obsidian light / dark under "auto"): the look again
    lookCheck(): boolean {
        if (JSON.stringify(docColours(this.doc, this.themeName())) === this.lookKey) return false;
        this.lookFrom(this.host); this.paintLook(this.card); if (this.root) this.paintLook(this.root); this.thumbs.clear();
        return true;
    }
    // Obsidian's light or dark changed: only the editors whose app follows it draw again
    lookAgain() { if (this.lookCheck()) { if (this.root) this.draw(); else this.drawCard(); } }
    // the settings changed (or Obsidian's theme): the open editor takes them at once
    relook(host: VellumHost) {
        this.lookFrom(host); this.paintLook(this.card);
        if (!this.root) { this.drawCard(); return; }
        this.paintLook(this.root); this.thumbs.clear(); this.drawPanel(); this.drawPages();
        if (this.histOpen) this.drawHistory();   // the agent's name and the icons are settings
    }
    // a window named by its own title: an aria-label would show as Obsidian's hover hint all over it
    namedBy(w: HTMLElement, title: HTMLElement) { title.id = `vl-win-${++winNo}`; w.setAttr("aria-labelledby", title.id); }
    paint(e: HTMLElement) { this.paintLook(e); for (const ev of ["pointerdown", "mousedown", "click", "touchstart", "dblclick"]) e.addEventListener(ev, (x) => x.stopPropagation()); }

    // ---- state, undo, drafts, save
    // the editor opens in the Map (when there are screens); an app's folder remembers its last screen on the device, so
    // switching back (or reopening Obsidian) has it chosen
    get v(): View { const map = this.doc.pages.length > 0; return view.get(this.draftKey()) ?? { zoom: 0.75, fit: true, show: false, rail: false, railShow: map ? false : undefined, panel: Platform.isMobile ? undefined : false, map, page: this.store ? getLocal(`vellum:page:${this.store.dir}`) ?? undefined : undefined }; }
    setView(p: Partial<View>) {
        view.set(this.draftKey(), { ...this.v, ...p });
        if (p.page && this.store) try { setLocal(`vellum:page:${this.store.dir}`, p.page); } catch { /* */ }
    }
    snap() { return JSON.stringify(this.doc); }
    // the screens unsaved (an app in a folder: its colours aside, they have their own Save in the Colours window)
    // (its marks too: they are written at once, see putMarks)
    get dirty() { return this.unsaved(this.doc); }
    private unsaved(d: Doc) {
        if (!this.store) return serialiseDoc(d) !== this.saved;
        if (this.savedBare?.of !== this.saved) this.savedBare = { of: this.saved, text: serialiseDoc(bareDoc(JSON.parse(this.saved) as Doc)) };
        return serialiseDoc(bareDoc(putCols({ ...d }, this.colSaved))) !== this.savedBare.text;
    }
    private savedBare: { of: string; text: string } | null = null;
    // marks are notes about the design, not the design: in a folder, a change to them is written at once (the agent reads
    // it, no Save), into the screen's file as it is on disk. Unsaved edits to the design stay unsaved
    private marksT = 0;
    private marksWait() { return this.store ? marksChanged(JSON.parse(this.saved) as Doc, this.doc) : []; }
    private marksSoon() { window.clearTimeout(this.marksT); this.marksT = window.setTimeout(() => { void this.putMarks(); }, 250); }
    private marksPut: Promise<void> = Promise.resolve();
    putMarks(): Promise<void> { window.clearTimeout(this.marksT); return (this.marksPut = this.marksPut.then(() => this.putMarksNow())); }
    private async putMarksNow() {
        const st = this.store; if (!st || this.fig || !this.marksWait().length) return;
        try {
            // what changed in the folder is taken in first (the marks merged one by one), so nothing is written over
            if (this.reading) await this.reading;
            if (await st.changed().catch(() => false)) await this.outside();
            const was = JSON.parse(this.saved) as Doc;
            for (const q of was.pages) {
                const p = this.doc.pages.find((x) => x.id === q.id);
                if (!p || !marksChanged({ ...was, pages: [q] }, { ...was, pages: [p] }).length || !(await st.saveMarks(p.id, p.marks))) continue;
                if (p.marks) q.marks = JSON.parse(JSON.stringify(p.marks)) as Mark[]; else delete q.marks;
            }
            this.saved = serialiseDoc(was); this.draftPut();
        } catch (e) { new Notice(`Vellum: the note was not saved (${(e as Error).message}). It is kept here; change it again to try once more.`); }
    }
    colSaved = "";   // the app's colours and themes as in its _doc.json
    colRenames: [string, string][] = [];   // colours renamed since then (their items too): Reset names them back
    get colDirty() { return !!this.store && colsOf(this.doc) !== this.colSaved; }
    // the Colours window's Save: only the colours and themes, into _doc.json; the screens' unsaved work stays unsaved
    async saveColours() {
        if (!this.store) return;
        await this.store.saveColours(this.doc);
        this.colSaved = colsOf(this.doc); this.colRenames = [];
        this.saved = serialiseDoc(putCols(JSON.parse(this.saved) as Doc, this.colSaved));
        this.draftPut(); this.drawBar(); this.lookBar(); this.drawCard(); this.hint("Colours saved", this.lookWin?.querySelector<HTMLElement>(".vl-lookbar") ?? undefined);
    }
    // Reset: every colour and theme back as last saved; a rename since then put back on its items too
    resetColours() {
        for (const [from, to] of [...this.colRenames].reverse()) {
            colourUses(this.doc, to, from);
            const ren = (l: string[]) => l.map((x) => { const [pre, s] = cutStep(x), o = JSON.parse(s) as Doc; colourUses(o, to, from); return pre + JSON.stringify(o); });
            this.past = ren(this.past); this.future = ren(this.future);
        }
        this.colRenames = [];
        putCols(this.doc, this.colSaved);
        if (this.v.look && !(this.v.look in (this.doc.themes ?? {}))) this.setView({ look: undefined });
        this.draftPut(); this.draw(); if (this.lookOpen) this.drawLooks(true);
    }
    // the Colours window's bar: shown once a colour or theme differs from the saved file
    lookBar() {
        const b = this.lookWin?.querySelector<HTMLElement>(".vl-lookbar"); if (!b) return;
        b.empty(); b.toggleClass("is-on", this.colDirty);
        if (!this.colDirty) return;
        b.createSpan({ cls: "vl-lookbart", text: "Colours changed" });
        const rs = b.createEl("button", { cls: "vl-lookrs", attr: { "aria-label": "Every colour and theme back as last saved" } }); setIcon(rs.createSpan(), "rotate-ccw"); rs.appendText("Reset");
        rs.addEventListener("click", () => this.resetColours());
        const sv = b.createEl("button", { cls: "vl-looksv mod-cta", attr: { "aria-label": "Write the colours and themes to the design's _doc.json (the screens are saved apart)" } }); setIcon(sv.createSpan(), "save"); sv.appendText("Save colours");
        sv.addEventListener("click", () => { void this.saveColours().catch((e: Error) => new Notice(`Vellum: colours not saved (${e.message})`)); });
    }
    draftKey() { return this.fig ? `vellum-fig:${this.figId}` : this.store ? `vellum:${this.store.dir}` : `vellum:${this.ctx!.sourcePath}:${this.doc.id}`; }
    draftGet() { try { return getLocal(this.draftKey()); } catch { return null; } }
    draftPut() { if (this.fig) return; try { if (this.dirty || this.colDirty || this.marksWait().length) setLocal(this.draftKey(), JSON.stringify({ base: this.saved, doc: this.doc })); else if (!this.stale) setLocal(this.draftKey(), null); } catch { /* private mode */ } }
    stale: Doc | null = null;
    staleIds: string[] | null = null; staleKeys: string[] = [];   // the screens (and app settings) both sides changed; null: all of it
    // the files changed under unsaved edits: merged screen by screen; what both changed shows the files' version, and
    // your version of it waits in the banner
    takeOutside(base: Doc, mine: Doc, theirs: Doc) {
        const { doc, clash, clashKeys } = merge3(base, mine, theirs);
        this.doc = doc;
        if (clash.length || clashKeys.length) { this.stale = mine; this.staleIds = clash; this.staleKeys = clashKeys; }
        else { this.stale = null; this.staleIds = null; this.staleKeys = []; }
    }
    // a discrete change: one undo step. A step of the design carries the marks (notes for the people and the agent) and
    // the app's colours and themes through undo as they are now; a change to marks alone is a step about those marks and
    // nothing else; one to the colours alone is no step.
    // step "back": a delete of a colour or a theme is a step, and its undo brings back only what was deleted; "none": no step at all (a colour renamed: the steps kept are renamed with it)
    edit(fn: () => void, panel = true, step: Step = "design") { const s = this.snap(); fn(); this.commit(s, panel, step); }
    // a continuous change (typing, dragging, scrubbing): begin once, apply many, end once
    begin() { if (this.pending === null) this.pending = this.snap(); }
    end() { if (this.pending !== null) { const s = this.pending; this.pending = null; this.commit(s, false); } }
    // lines after an edit: moved points take their move; an end attached to what this edit deleted stays where it was, a point
    settleLines(before: string) {
        const each = (items: Item[], fn: (it: Item) => void) => { for (const it of items) { fn(it); if (it.items) each(it.items, fn); } };
        for (const p of this.doc.pages) for (const land of [false, true]) {
            const own = land ? p.land : p.blocks; if (!own) continue;
            let ids: Set<string> | null = null;
            for (const b of own) each(b.items, (it) => {
                if (!isWire(it)) return;
                settleLine(it);
                if (!ids) { ids = new Set(); for (const o of drawnBlocks(this.doc.pages, p, land)) { ids.add(o.id); each(o.items, (x) => ids!.add(x.id)); } }
                const was = endsOf(it), keep = (e: End, i: 0 | 1): End => { const a = attached(e); return !a || !was || ids!.has(a.id) || ids!.has(e as string) || !before.includes(`"id":"${a.id}"`) ? e : [tidy(was[i].x), tidy(was[i].y)]; };
                it.from = keep(it.from, 0); it.to = keep(it.to, 1);
            });
        }
    }
    commit(before: string, panel: boolean, step: Step = "design") {
        this.settleLines(before);
        const then = JSON.parse(before) as Doc, was = this.unsaved(then), now = this.snap();
        if (before !== now && step !== "none") {
            const ids = step === "back" || designOf(before) !== designOf(now) ? [] : marksChanged(then, this.doc);
            if (step === "back" || ids.length || designOf(before) !== designOf(now)) { this.past.push((step === "back" ? BACK : ids.length ? `${MARK}${JSON.stringify(ids)}\n` : "") + before); this.future = []; }
            if (this.store && marksChanged(then, this.doc).length) this.marksSoon();
        }
        this.draftPut(); this.drawPages(); if (panel) this.drawPanel(); else this.drawBar();
        this.lookBar();
        if (!was && this.dirty) this.hint("Unsaved: kept on this device until you save", undefined, false);
    }
    // a short note under the Save button for a few seconds (floats: nothing moves)
    // a short note by the button it is about (else under Save): a mark and a few words, gone after a moment
    hint(text: string, at?: HTMLElement, ok = true) {
        const box = this.histView()?.box, R = at?.isConnected && box?.contains(at) ? box : this.root; if (!R?.isConnected) return;
        R.querySelector(".vl-hint")?.remove();
        const a = at?.isConnected ? at : this.bar?.querySelector<HTMLElement>(".is-savebtn");
        const h = R.createDiv({ cls: "vl-hint" + (ok ? " is-ok" : "") });
        setIcon(h.createSpan({ cls: "vl-hinti" }), ok ? "check" : "info");
        h.createSpan({ text });
        if (a) {
            const rr = R.getBoundingClientRect(), ar = a.getBoundingClientRect();
            const up = ar.bottom - rr.top + 8 + h.offsetHeight > rr.height;   // no room under it: over it
            h.toggleClass("is-up", up); h.style.top = `${up ? ar.top - rr.top - h.offsetHeight - 8 : ar.bottom - rr.top + 8}px`;
            const left = Math.min(rr.width - h.offsetWidth - 8, Math.max(8, ar.left - rr.left + ar.width / 2 - h.offsetWidth / 2));
            h.style.left = `${left}px`;
            h.style.setProperty("--arrow", `${ar.left - rr.left + ar.width / 2 - left}px`);
        }
        window.setTimeout(() => h.addClass("is-out"), 1800);
        window.setTimeout(() => h.remove(), 2200);
    }
    undo(n = 1) { for (let i = 0; i < n; i++) this.step(this.past, this.future, true, i === n - 1); }
    redo(n = 1) { for (let i = 0; i < n; i++) this.step(this.future, this.past, false, i === n - 1); }
    // Undo or Redo: a click takes one step; held (or a right-click), the list of its steps, newest first, each named for
    // what it changed: a pick goes back (or forward) to it
    histBtn(parent: HTMLElement, redo: boolean) {
        const list = redo ? this.future : this.past, name = redo ? "Redo" : "Undo";
        let held = false, t = 0;
        const x = this.btn(parent, redo ? "redo-2" : "undo-2", `${name} (${keyText(keyOf(redo ? "redo" : "undo"))}); hold for the list`, () => { if (held) held = false; else if (redo) this.redo(); else this.undo(); }, !list.length);
        const open = () => {
            window.clearTimeout(t); if (!list.length) return;
            held = true;
            const m = new Menu().setNoIcon(), MAX = 30;
            const at = (i: number) => (i === list.length ? this.snap() : list[i]);
            for (let k = 0; k < Math.min(MAX, list.length); k++) {
                // the step and the state next to it: after it (Undo's list), before it (Redo's)
                const i = list.length - 1 - k, s = list[i], other = at(i + 1), [a, b] = redo ? [other, s] : [s, other];
                const label = stepName(parseSnap(a), parseSnap(b), s.startsWith(BACK), redo, marksIn(cutStep(s)[0]));
                m.addItem((it) => it.setTitle(label).onClick(() => { if (redo) this.redo(k + 1); else this.undo(k + 1); }));
            }
            if (list.length > MAX) m.addItem((it) => it.setTitle(`${list.length - MAX} older`).setDisabled(true));
            // the editor keeps its clicks to itself: a press anywhere but the list closes it
            const out = (ev: PointerEvent) => { if (!(ev.target as HTMLElement | null)?.closest(".menu")) m.hide(); };
            x.doc.addEventListener("pointerdown", out, true);
            m.onHide(() => x.doc.removeEventListener("pointerdown", out, true));
            const r = x.getBoundingClientRect();
            this.showMenu(m, r.left, r.bottom + 4, x.doc);
            // a row is lit only while the pointer is on it (Obsidian keeps the last one lit)
            const dom = (m as unknown as { dom?: HTMLElement }).dom;
            const unlit = () => dom?.querySelectorAll(".menu-item.selected").forEach((e) => e.removeClass("selected"));
            unlit(); dom?.addEventListener("mouseleave", unlit);
        };
        x.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; held = false; window.clearTimeout(t); t = window.setTimeout(open, 450); });
        for (const ev of ["pointerup", "pointerleave", "pointercancel"] as const) x.addEventListener(ev, () => window.clearTimeout(t));
        x.addEventListener("contextmenu", (e) => { e.preventDefault(); if (!held) open(); });
        return x;
    }
    // one step from `from` (pushed onto `to`): the design as it was; the marks and colours as they are now, except a
    // delete's step: undone, what it deleted comes back; redone, it is deleted again
    step(from: string[], to: string[], undo: boolean, show = true) {
        const s = from.pop(); if (!s) return;
        const [pre, text] = cutStep(s), back = pre === BACK, cur = this.doc, ids = marksIn(pre);
        let d = JSON.parse(text) as Doc;
        to.push(pre + this.snap());
        if (ids.length) {   // about marks alone: those as they were, everything else as it is now
            const then = new Map(d.pages.map((p) => [p.id, p.marks ?? []]));
            d = JSON.parse(this.snap()) as Doc;
            for (const p of d.pages) {
                const old = then.get(p.id); if (!old) continue;
                const l = (p.marks ?? []).filter((m) => !ids.includes(m.id));
                old.forEach((m, i) => { if (ids.includes(m.id)) l.splice(Math.min(i, l.length), 0, m); });
                if (l.length) p.marks = l; else delete p.marks;
            }
        } else if (!back || undo) {
            for (const p of d.pages) {
                const c = cur.pages.find((q) => q.id === p.id); if (!c) continue;   // a page brought back keeps its own marks
                const was = back ? (p.marks ?? []).filter((m) => !(c.marks ?? []).some((n) => n.id === m.id)) : [];
                const ms = [...(c.marks ?? []), ...was].map((m) => ({ ...m }));
                if (ms.length) p.marks = ms; else delete p.marks;
            }
            const merge = (now?: Record<string, string>, then?: Record<string, string>) => (back ? { ...then, ...now } : now);
            const colors = merge(cur.colors, d.colors), themes: Record<string, Record<string, string>> = {};
            for (const n of new Set([...Object.keys(cur.themes ?? {}), ...(back ? Object.keys(d.themes ?? {}) : [])])) themes[n] = { ...merge(cur.themes?.[n], d.themes?.[n]) };
            if (colors && Object.keys(colors).length) d.colors = { ...colors }; else delete d.colors;
            if (Object.keys(themes).length) d.themes = themes; else delete d.themes;
            if (cur.build) d.build = true; else delete d.build;   // the switch is no design: undo leaves it
            if (cur.rules) d.rules = cur.rules; else delete d.rules;   // nor are the rules (written at once)
            const theme = cur.theme ?? (back ? d.theme : undefined);
            if (theme) d.theme = theme; else delete d.theme;
        }
        this.doc = d;
        if (this.store && ids.length) this.marksSoon();
        if (show) { this.fixSel(); this.draftPut(); this.draw(); }
    }
    // Save: what changed in the folder since it was last read (the agent's write Obsidian hasn't told about yet) is taken in
    // first, merged with your edits, so a save never puts an old screen back over it. Both changed the same screen: no
    // save; the banner offers the choice
    save() { void this.saveSafe(); }
    // true: saved (or nothing to save)
    private async saveSafe(quiet = false): Promise<boolean> {
        if (this.store) {
            if (this.reading) await this.reading;
            if (await this.store.changed().catch(() => false)) await this.outside();
            if (this.stale) { this.hint("The files changed under your edits: choose Keep The Files or Use My Edits first", undefined, false); return false; }
        }
        return this.saveNow(quiet);
    }
    async saveNow(quiet = false): Promise<boolean> {
        if (this.store) {
            // the colours as last saved in the Colours window: unsaved ones there wait for its own Save
            const out = putCols({ ...this.doc }, this.colSaved), text = serialiseDoc(out), st = this.store, ek = this.beforeKey();
            return st.save(out).then(() => {
                this.saved = text;
                if (this.beforeKey() !== ek) { this.dropMap(); this.draw(); }   // an edit to build marked, or one put back
                this.draftPut();   // gone, unless the Colours window has unsaved colours
                this.drawBar(); this.drawCard(); if (!quiet) this.hint(`Saved to ${st.dir}`);
                return true;
            }, (e: Error) => { new Notice(`Vellum: not saved (${e.message}). Your work is kept.`); return false; });
        }
        if (!this.ctx || !this.el) return false;
        const file = this.plugin.app.vault.getAbstractFileByPath(this.ctx.sourcePath);
        const info = this.ctx.getSectionInfo(this.el);
        if (!(file instanceof TFile) || !info) { new Notice("Vellum: could not find this block in the note"); return false; }
        const text = serialiseDoc(this.doc);
        await this.plugin.app.vault.process(file, (data) => {
            const lines = data.split("\n");
            // the block must still be where it was drawn from (the note may have changed since): else nothing is written
            if (lines[info.lineStart]?.trim() !== "```vellum" || !lines[info.lineEnd]?.trim().startsWith("```")) { new Notice("Vellum: the note changed, not saved. Your work is kept; reopen the note."); return data; }
            lines.splice(info.lineStart + 1, info.lineEnd - info.lineStart - 1, ...text.split("\n"));
            this.saved = text;
            try { setLocal(this.draftKey(), null); } catch { /* */ }
            window.setTimeout(() => { this.drawBar(); this.drawCard(); this.hint("Saved into the note"); });
            return lines.join("\n");
        });
        return !this.dirty;
    }
    // before a copy for the agent: the agent reads the files, so unsaved edits are saved first (what it reads is what
    // the copy says). Not saved (a clash with the files, an error): nothing is copied
    async forAgent(go: () => void) {
        await this.putMarks();
        if (this.dirty && !(await this.saveSafe(true))) { this.hint("Not copied: save first, so the agent reads what you see", undefined, false); return; }
        go();
    }

    // the folder changed outside (the agent, a sync): taken as it is; unsaved work here is offered back, never lost
    // One read at a time: a change made while reading is read again after it. A read that fails (a file replaced while
    // it was read) or finds broken JSON (a file half written) keeps the screens as they are and reads again soon
    private reading: Promise<void> | null = null; private readAgain = false; private retry = 0; private tries = 0;
    async outside(): Promise<void> {
        if (!this.store) return;
        if (this.reading) { this.readAgain = true; return this.reading; }
        this.reading = (async () => {
            do { this.readAgain = false; await this.readOutside(); } while (this.readAgain);
        })().finally(() => { this.reading = null; });
        return this.reading;
    }
    private async readOutside() {
        if (!this.store) return;
        const was = this.beforeKey(), { doc, error, failed } = await this.store.load(), text = serialiseDoc(doc);
        window.clearTimeout(this.retry);
        // a few more tries only: a file that stays broken is the user's to fix (its name is in the notice)
        this.tries = failed || error ? this.tries + 1 : 0;
        if ((failed || error) && this.tries <= 3) this.retry = window.setTimeout(() => { void this.outside(); }, 1500);
        else if (error && this.tries === 4 && !this.fig) new Notice(`Vellum (${this.store.dir}): ${error}`);
        if (failed) return;
        if (this.fig) figDocs.set(this.store.dir, doc);
        if (text === this.saved) { if (!this.fig && this.beforeKey() !== was) { this.dropMap(); this.drawCard(); if (this.root?.isConnected) this.draw(); } return; }
        // the same screens, their fields in another order (our own write read back): nothing to draw again
        if (canon(doc) === canon(parseDoc(this.saved).doc) && this.beforeKey() === was) return;
        const mine = this.dirty || this.colDirty || this.marksWait().length ? this.doc : null, base = mine ? parseDoc(this.saved).doc : null;
        this.doc = doc; this.saved = text; this.colSaved = colsOf(doc); this.colRenames = [];
        if (mine && base) this.takeOutside(base, mine, doc);
        this.fixSel(); this.draftPut();
        this.drawCard(); if (this.root?.isConnected) this.draw();
        if (this.rulesOpen && !this.rulesWin?.contains(this.rulesWin.doc.activeElement)) this.drawRules();   // the rules or the screens changed outside
    }

    // the folder on disk compared with what was last read: read again if it differs (a change Obsidian missed)
    async recheck() { if (this.store && !this.reading && (await this.store.changed())) await this.outside(); }
    // the vault pictures on the screens (their paths as the vault has them), redrawn when one of them changes
    uses(path: string) {
        const has = (l: Item[]): boolean => l.some((it) => (it.type === "img" && !!it.src && normalizePath(it.src.trim().replace(/^\/+/, "")) === path) || (!!it.items && has(it.items)));
        return this.doc.pages.some((p) => [...p.blocks, ...(p.land ?? [])].some((b) => has(b.items)));
    }
    redraw() { this.dropMap(); this.drawCard(); if (this.root?.isConnected) this.draw(); }
    // ---- changes waiting for review: a screen the agent changed has its copy in _before/ (the store reads them)
    beforeKey() { return [...(this.store?.befores.keys() ?? [])].sort().join(",") + "|" + [...(this.store?.edits ?? [])].map(([id, e]) => id + e.kind).sort().join(","); }
    changed(p: Page) { return !!this.store?.befores.has(p.id); }
    changes() { return this.doc.pages.filter((p) => this.changed(p)); }
    added(id: string) { return !!this.store?.befores.get(id)?.new; }   // a screen the agent added (Revert deletes it)
    // ---- the user's edits waiting to be built: a screen edited since it was built has its copy in _edited/ (the store reads them)
    edited(p: Page) { return !!this.doc.build && !!this.store?.edits.has(p.id); }
    edits() { return this.doc.build ? [...(this.store?.edits.entries() ?? [])].map(([id, e]) => ({ id, ...e })) : []; }
    // what changed: each screen edited since it was built (its copy against the screen now), facts only: what to do with
    // them is the user's to say, and the agent guide's
    copyEdits(at?: HTMLElement, only?: string[]) {
        if (this.dirty) { void this.forAgent(() => this.copyEdits(at, only)); return; }
        const st = this.store, l = this.edits().filter((e) => !only || only.includes(e.id)); if (!st || !l.length) return;
        const file = (path?: string) => path ?? "";
        const parts = l.map((e) => {
            const p = this.doc.pages.find((q) => q.id === e.id);
            if (e.kind === "removed") return `${e.name} (${e.path}): deleted`;
            if (!p) return "";
            if (e.kind === "new") return `${p.name} (${file(st.files.get(p.id))}): new`;
            const was = parseDoc(`{"pages": [${e.text}]}`).doc.pages[0];
            const lines = was ? describeEdit(was, p) : [];
            return `${p.name} (${file(st.files.get(p.id))}): edited\n${lines.length ? lines.join("\n") : "- no change to the design"}`;
        }).filter(Boolean);
        const text = parts.join("\n\n") + "\n";
        (at?.win ?? this.root?.win ?? window).navigator.clipboard.writeText(text).then(() => this.hint("Changes copied", at), () => this.writer("Copy the changes", text, () => { /* */ }));
    }
    async markBuilt(ids: string[]) {
        if (!this.store) return;
        const st = this.store;
        await st.recorded(this.histDone(ids, "built"), ids, ids.map((id) => st.edits.get(id)?.path), () => st.built(ids));
        this.dropMap(); this.draw();
        this.hint(ids.length > 1 ? `${ids.length} screens marked as built` : "Marked as built");
    }
    holdBefore = false;   // the Before key is held: the changed screen drawn as it was
    // the screen as drawn: its copy from before the change while the Before key is held (a copy: nothing edits it)
    shown(p: Page): Page { const b = this.oldOf(p); return b ? (JSON.parse(JSON.stringify(b)) as Page) : p; }
    // also while Before is chosen in History (histOld)
    oldOf(p: Page): Page | undefined { return this.holdBefore ? this.store?.befores.get(p.id)?.page : this.histOld === p.id ? this.histWas(this.histTab, p.id) : undefined; }
    // the option picked for a screen with Copy "Keep This One" (kept on this device): when the agent's change to that
    // screen is accepted, the pick is in it, so that group's options go (to the trash; Undo Last brings them back)
    private get pickKey() { return `vellum-pick:${this.store?.dir ?? ""}`; }
    private picks(): Record<string, string> { try { return JSON.parse(getLocal(this.pickKey) ?? "{}") as Record<string, string>; } catch { return {}; } }
    private setPick(screen: string, group: string | null) { const l = this.picks(); if (group === null) delete l[screen]; else l[screen] = group; try { setLocal(this.pickKey, Object.keys(l).length ? JSON.stringify(l) : null); } catch { /* */ } }
    async keepChange(ids: string[]) {
        if (!this.store) return;
        const st = this.store, picks = this.picks(), groups = this.histMocks().filter((g) => ids.includes(g.of) && g.of in picks && g.name.toLowerCase() === picks[g.of].toLowerCase());
        const gone = groups.flatMap((g) => g.pages.map((p) => p.id));
        await st.recorded(this.histDone(ids, "accepted"), ids, [...ids.map((id) => st.befores.get(id)?.path), ...gone.map((id) => st.files.get(id)), gone.length ? st.docPath : undefined], async () => {
            for (const id of ids) await st.keep(id);
            if (gone.length) await st.removePages(gone);
        });
        for (const g of groups) this.setPick(g.of, null);
        if (gone.length) await this.outside();
        this.dropMap(); this.draw();
        const what = groups.map((g) => g.name || "its options").join(", ");
        this.hint((ids.length > 1 ? `Accepted ${ids.length} changes` : "Accepted") + (gone.length ? ` · the options for ${what} are in the trash` : ""));
    }
    // undone: the copy goes back as the screen's file and the folder is read again. Not over unsaved work here: that
    // would be offered back with the agent's version in it
    // Revert over changes you saved since the agent's: the first press says so, a second one (within 6 s) goes ahead
    private revertAsk = ""; private revertAt = 0;
    revertOk(ids: string[]) {
        const st = this.store, mine = ids.filter((id) => st?.editedAfter(id));
        if (!mine.length) return true;
        const k = ids.join(","); if (this.revertAsk === k && Date.now() - this.revertAt < 6000) { this.revertAsk = ""; return true; }
        this.revertAsk = k; this.revertAt = Date.now();
        this.hint(`You saved changes to ${mine.length > 1 ? `${mine.length} of these screens` : this.histName(mine[0])} since the agent's: Revert throws them away too. Revert again to go ahead`, undefined, false);
        return false;
    }
    async undoChange(p: Page) {
        if (!this.store) return;
        if (this.dirty) { this.hint("Save or undo your own edits first", undefined, false); return; }
        if (!this.revertOk([p.id])) return;
        const st = this.store;
        const add = this.added(p.id);
        await st.recorded(this.histDone([p.id], add ? "deleted" : "reverted"), [p.id], [st.befores.get(p.id)?.path, st.files.get(p.id), add ? st.docPath : undefined], () => st.restore(p.id));
        this.dropMap();
        await this.outside(); this.draw();
        this.hint(`${p.name}: ${add ? "deleted" : "reverted"}`);
    }
    // the review button: the next changed screen after the one open, opened in Edit
    nextChange() { this.nextOf(this.changes()); }
    // the next of these screens after the one open, opened in Edit with its panel
    nextOf(l: Page[]) {
        if (!l.length) return;
        const at = l.findIndex((p) => p.id === this.current()?.id), to = l[(at + 1) % l.length];
        if (this.v.map || this.v.show) this.setMode("edit");
        if (!Platform.isMobile) this.setView({ panel: true });   // Accept and Revert are in its panel
        this.openPage(to);
    }
    // ---- what is chosen
    page(id = this.sel?.page) { return this.doc.pages.find((p) => p.id === id); }
    block() { const p = this.page(); return p ? this.blocks(p).find((b) => b.id === this.sel?.block) : undefined; }
    // the layout on show: portrait, or landscape (a screen may have none yet: make = start an empty one)
    get land() { return !!this.v.land; }
    blocks(p: Page, make = false): Block[] { if (!this.land) return p.blocks; if (!p.land && make) p.land = []; return p.land ?? []; }
    // landscape from portrait: full-width blocks stretch to the new width, the rest keep their place under the status bar;
    // each keeps its id (a block of a frame and its overrides are the same block in both layouts)
    makeLand(p: Page) { this.edit(() => {
        const up = this.screen(p, false), sd = this.screen(p, true);
        const roomUp = up.W - up.safe.left - up.safe.right, roomSd = sd.W - sd.safe.left - sd.safe.right;
        p.land = p.blocks.map((b) => {
            const c = JSON.parse(JSON.stringify(b)) as Block;
            const m = b.x - up.safe.left, wide = b.w >= roomUp - 2 * m - 4;
            c.x = sd.safe.left + m; c.w = wide ? Math.max(8, roomSd - 2 * m) : b.w;
            c.y = Math.max(sd.safe.top, b.y - up.safe.top);
            return c;
        });
    }); }
    // a page's screen as drawn: the device's, with the safe areas set for this doc (upright / sideways)
    screen(p: Page, land = this.land) {
        const sc = screenOf(deviceOf(p.device ?? this.doc.device), land), o = land ? this.doc.safeLand : this.doc.safe;
        return { ...sc, safe: { ...sc.safe, ...o } };
    }
    // the room a block keeps to: inside the safe areas, or the whole screen when it may go under the bars (bleed)
    room(p: Page, b?: Block) {
        const { W, H, safe } = this.screen(p);
        return b?.bleed ? { l: 0, t: 0, r: W, b: H } : { l: safe.left, t: safe.top, r: W - safe.right, b: H - safe.bottom };
    }
    // the blocks drawn on a page (its frame's under its own) in the layout on show; layer(): the chosen one among them
    layers(p: Page): Layer[] { return layersOf(this.doc.pages, p, this.land); }
    layer() { const p = this.page(); return p && this.sel?.block ? this.layers(p).find((l) => l.block.id === this.sel?.block) : undefined; }
    item() { const b = this.block(); return b && this.sel?.item ? findItem(b.items, this.sel.item) : null; }
    choose(s: Sel) { this.sel = s; this.devOpen = false; this.drawPanel(); this.drawPages(); }
    // the overlays (grids, composition guides, perspective) of this note, kept on the device
    get ov(): OvlCfg {
        let c = ovls.get(this.doc.id);
        if (!c) { let raw: unknown = null; try { raw = JSON.parse(getLocal(`vellum:ovl:${this.doc.id}`) ?? "null"); } catch { /* */ } c = ovlOf(raw); ovls.set(this.doc.id, c); }
        return c;
    }
    keepOv() { try { setLocal(`vellum:ovl:${this.doc.id}`, JSON.stringify(this.ov)); } catch { /* */ } }
    // ---- marks: notes, areas and guide lines on a screen (in the note, for the people and the agent), in the layout on show
    measuring = false;   // the Measure key is held: a drag measures its area
    // a measure shown (until a click or the Measure key again): its screen and area, kept across redraws (a zoom, Fit),
    // and its numbers, for Copy reference
    measured: { page: string; area: Box; model: MeasureModel; text: string } | null = null;
    marking = false;   // the mark tool: a click leaves a note, a drag an area
    // the mark tool on or off; on, hidden marks show again (the new one would be invisible)
    markTool() { this.marking = !this.marking; if (this.marking && !this.ov.notes) { this.ov.notes = true; this.keepOv(); } this.drawPages(); this.drawZoom(); }
    toggleMarks() { this.ov.notes = !this.ov.notes; if (!this.ov.notes) { this.marking = false; if (this.sel?.mark) this.sel = { page: this.sel.page }; } this.keepOv(); this.drawPages(); this.drawPanel(); this.drawZoom(); }
    marksOf(p: Page) { return (p.marks ?? []).filter((m) => !!m.land === this.land); }
    mark() { const p = this.page(), id = this.sel?.mark; return p && id ? (p.marks ?? []).find((m) => m.id === id) : undefined; }
    markLines(p: Page): Lines {
        const x: number[] = [], y: number[] = [];
        if (!this.ov.notes) return { x, y };
        for (const m of this.marksOf(p)) {
            const mx = m.x ?? 0, my = m.y ?? 0;
            if (m.kind === "line") (m.axis === "x" ? x : y).push(m.axis === "x" ? mx : my);
            else if (m.kind === "area" && m.w && m.h) { x.push(mx, mx + m.w / 2, mx + m.w); y.push(my, my + m.h / 2, my + m.h); }
        }
        return { x, y };
    }
    addMark(p: Page, m: Omit<Mark, "id">) {
        const mk: Mark = { id: uid(), ...m, ...(this.land ? { land: true } : {}) };
        if (!this.ov.notes) { this.ov.notes = true; this.keepOv(); this.drawZoom(); }
        this.focusMark = true;
        this.edit(() => { (p.marks ??= []).push(mk); this.sel = { page: p.id, mark: mk.id }; });
        this.drawPages();
    }
    focusMark = false;
    drawMarks(scr: HTMLElement, p: Page, z: number) {
        // over the screen, beside it rather than in it: a note or a tag past the edge still shows
        const phone = scr.parentElement!;
        phone.querySelector(":scope > .vl-marks")?.remove();
        const layer = phone.createDiv({ cls: "vl-marks" });
        Object.assign(layer.style, { width: scr.style.width, height: scr.style.height, transform: scr.style.transform, zoom: scr.style.zoom });   // scaled as the screen is
        for (const m of this.marksOf(p)) {
            const on = this.sel?.mark === m.id;
            const el = layer.createDiv({ cls: `vl-mark is-${m.kind}` + (on ? " is-on" : ""), attr: { "data-mark": m.id } });
            el.style.setProperty("--mc", markColor(m.color));
            el.style.setProperty("--ms", String(m.size ?? editCfg.markSize));
            const mw = m.w ?? (editCfg.noteW || undefined);
            const by = m.by ? `${m.by}: ` : "";
            if (m.kind === "note") {
                const part = this.partOf(p, m, scr, z);
                if (on && part) Object.assign(layer.createDiv({ cls: "vl-mabout" }).style, { left: `${part.x}px`, top: `${part.y}px`, width: `${part.w}px`, height: `${part.h}px`, "--mc": markColor(m.color) });
                const pin = el.createDiv({ cls: "vl-mpin" });
                if (m.about && !part) { el.addClass("is-lost"); pin.setAttr("aria-label", "What this note was about is no longer on the screen"); }
                if (m.text || on) {
                    const bub = el.createDiv({ cls: "vl-mbub" + (mw ? " is-wide" : ""), text: by + (m.text || "Write the note in the panel") });
                    if (mw) bub.style.setProperty("--mw", String(mw));
                    if (on) bub.createDiv({ cls: "vl-mbw", attr: { "data-mbw": "1", "aria-label": "Drag to make the note wider or narrower" } });
                }
            } else if (m.kind === "area") {
                const w = m.w ?? 100, h = m.h ?? 100;
                Object.assign(el.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${w}px`, height: `${h}px` });
                if (m.guide) {
                    const c = ovlOf({ labels: on, [m.guide]: { on: true, ...(m.guide === "spiral" ? { flipY: (m.corner ?? "br")[0] === "t", flipX: (m.corner ?? "br")[1] === "l" } : {}) } });
                    drawOverlay(el, c, w, h, { l: 0, t: 0, r: w, b: h }, z, { tint: markColor(m.color), foot: false }).addClass("is-inmark");
                }
                for (const side of ["t", "r", "b", "l"]) el.createDiv({ cls: `vl-medge is-${side}` });
                el.createDiv({ cls: "vl-mtag", text: by + (m.text || "Area") + (on ? `  ·  ${ratioText(w, h)}` : "") });
                if (on) el.createDiv({ cls: "vl-mgrip", attr: { "data-mgrip": "1", "aria-label": "Resize (Shift: keep the shape)" } });
            } else {
                const across = m.axis !== "x";
                el.addClass(across ? "is-y" : "is-x");
                if (across) el.style.top = `${m.y}px`; else el.style.left = `${m.x}px`;
                el.createDiv({ cls: "vl-mtag", text: by + (m.text ? `${m.text} · ` : "") + `${across ? "y" : "x"} ${Math.round((across ? m.y : m.x) ?? 0)}` });
            }
            el.addEventListener("pointerdown", (e) => this.markDown(e, p, scr, m, z));
        }
        // marks are part of the screen's picture: drawn in screen points (their text size, pin, lines: at 100 % zoom one
        // point a pixel), they zoom with the screen, as the Map's tags zoom with the Map
        layer.setCssProps({ "--vl-iz": "1" });
        this.placeNotes(layer, p, scr, z);
    }
    // the block or item a note is about, in screen points (none, or gone from the screen: null)
    private partOf(p: Page, m: Mark, scr: HTMLElement, z: number): Spot | null {
        if (!m.about) return null;
        const b = this.layers(p).find((l) => l.block.id === m.about)?.block; if (b) return { x: b.x, y: b.y, w: b.w, h: b.h };
        const el = scr.querySelector<HTMLElement>(`[data-id="${CSS.escape(m.about)}"]`); if (!el) return null;
        const o = scr.getBoundingClientRect(), r = el.getBoundingClientRect();
        return { x: (r.left - o.left) / z, y: (r.top - o.top) / z, w: r.width / z, h: r.height / z };
    }
    private partSize(p: Page, m: Mark): { w: number; h: number } {
        const scr = this.wall?.querySelector<HTMLElement>(".vl-screen[data-page]");
        return (scr && this.partOf(p, m, scr, this.v.zoom)) ?? { w: 0, h: 0 };
    }
    // a note's pin: x y on the screen; about something: x y from its top left, or (none given) on its edge toward the text box
    private pinOf(p: Page, m: Mark, part: Spot | null, side?: SideKey): { x: number; y: number } {
        const { W } = this.screen(p);
        if (!m.about) return { x: m.x ?? 0, y: m.y ?? 0 };
        if (!part) return { x: side === "l" ? 0 : W, y: 24 };
        if (m.x !== undefined && m.y !== undefined) return { x: part.x + m.x, y: part.y + m.y };
        const s = side ?? (part.x + part.w / 2 < W / 2 ? "l" : "r");
        return { x: s === "l" ? part.x : s === "r" ? part.x + part.w : part.x + part.w / 2, y: s === "t" ? part.y : s === "b" ? part.y + part.h : part.y + part.h / 2 };
    }
    // the pin put at x y on the screen: tied to the block under it (or the item it was about, still under it), so it goes
    // where that goes
    private pinTo(p: Page, m: Mark, x: number, y: number, part?: Spot | null) {
        const holds = (b: Spot) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
        const b = part && holds(part) ? null : [...this.layers(p)].reverse().find((l) => holds(l.block))?.block, box = b ?? (part && holds(part) ? part : null);
        if (b) m.about = b.id; else if (!box) delete m.about;
        m.x = Math.round(x - (box?.x ?? 0)); m.y = Math.round(y - (box?.y ?? 0));
    }
    // every note's text box, placed: outside the screen, beside its pin, on the side nearer it, clear of the other notes, in
    // the order of their pins (so their lines don't cross). One dragged by hand stays where it was put, and the others go
    // round it. On display only: the file keeps what was written (an agent can't tell how tall a text wraps)
    private noteOver = { w: 0, h: 0 };   // how far the notes Vellum placed reach past the screen, to a side and up or down, in points
    placeNotes(layer: HTMLElement, p: Page, scr: HTMLElement, z: number) {
        type N = { m: Mark; el: HTMLElement; bub: HTMLElement | null; part: Spot | null; w: number; h: number; x: number; y: number; px: number; py: number; side: SideKey; free: boolean };
        const { W, H } = this.screen(p), apart = editCfg.noteStack, all: N[] = [], set: N[] = [], auto: N[] = [];
        const meet = (a: Spot, b: Spot, g = 0) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
        const byId = new Map(this.marksOf(p).map((m) => [m.id, m]));
        layer.querySelectorAll<HTMLElement>(":scope > .vl-mark.is-note").forEach((el) => {
            const m = byId.get(el.dataset.mark ?? ""); if (!m) return;
            const bub = el.querySelector<HTMLElement>(":scope > .vl-mbub"), r = bub?.getBoundingClientRect(), part = this.partOf(p, m, scr, z), how = noteSide(m);
            // as wide as its words and a little more: an exported picture draws them a hair wider, and the last would wrap out of sight
            const w = r ? (m.w ? r.width / z : Math.ceil(r.width / z) + 2) : 0; if (bub && !m.w) Object.assign(bub.style, { width: `${w}px`, maxWidth: "none" });
            const n: N = { m, el, bub, part, w, h: (r?.height ?? 0) / z, x: 0, y: 0, px: 0, py: 0, side: "r", free: how === "auto" };
            all.push(n);
            const at = (s?: SideKey) => { const q = this.pinOf(p, m, part, s); n.px = q.x; n.py = q.y; };
            if (how === "hand" || how === "asked") {
                n.side = sideOf(m); at(n.side);
                const tx = n.px + (m.tx ?? 0), ty = n.py + (m.ty ?? 0);
                n.x = n.side === "r" ? tx : n.side === "l" ? tx - n.w : tx - n.w / 2; n.y = n.side === "b" ? ty : n.side === "t" ? ty - n.h : ty - n.h / 2;
                if (how === "hand" || (!meet(n, { x: 0, y: 0, w: W, h: H }) && !(apart && set.some((o) => meet(n, o, NOTE_GAP))))) { set.push(n); return; }
            } else if (how === "auto") { at(); n.side = n.px < W / 2 ? "l" : "r"; at(n.side); }
            else { n.side = SIDE_KEY[how]; at(n.side); }
            auto.push(n);
        });
        // a side with more than fits beside the screen gives the ones nearest the middle to the other, while that has room
        const tall = (s: SideKey) => [...auto, ...set].filter((n) => n.side === s).reduce((t, n) => t + n.h + NOTE_GAP, 0);
        for (const [a, b] of [["l", "r"], ["r", "l"]] as const) while (apart && tall(a) > H) {
            const n = auto.filter((q) => q.side === a && q.free).sort((q, w) => Math.abs(q.px - W / 2) - Math.abs(w.px - W / 2))[0];
            if (!n || tall(b) + n.h > H) break;
            n.side = b; const q = this.pinOf(p, n.m, n.part, b); n.px = q.x; n.py = q.y;
        }
        // several on the same edge of the same part: their pins beside each other along it, not on top of each other
        const same = new Map<string, N[]>();
        for (const n of all) if (n.part && n.m.x === undefined) { const k = `${n.m.about} ${n.side}`; same.set(k, [...(same.get(k) ?? []), n]); }
        for (const l of same.values()) {
            const down = l[0].side === "l" || l[0].side === "r", part = l[0].part!, step = Math.min(20, (down ? part.h : part.w) / l.length);
            l.forEach((n, i) => { const d = (i - (l.length - 1) / 2) * step; if (down) n.py += d; else n.px += d; });
        }
        for (const s of ["l", "r", "t", "b"] as const) {
            const l = auto.filter((n) => n.side === s).sort((a, b) => a.py - b.py || a.px - b.px), across = s === "l" || s === "r";
            for (const n of l) { n.x = s === "l" ? -NOTE_OUT - n.w : s === "r" ? W + NOTE_OUT : n.px - n.w / 2; n.y = s === "t" ? -NOTE_OUT - n.h : s === "b" ? H + NOTE_OUT : n.py - n.h / 2; }
            if (across && apart) column(l.map((n) => n.y), l.map((n) => n.h), H).forEach((y, i) => { l[i].y = y; });
            const done = [...set];
            for (const n of l) {   // round the ones that stay: down, or (over the screen) up
                let hit = apart ? done.find((o) => o.bub && meet(n, o, NOTE_GAP)) : undefined;
                for (let i = 0; hit && i < 200; i++) { n.y = s === "t" ? hit.y - NOTE_GAP - n.h : hit.y + hit.h + NOTE_GAP; hit = done.find((o) => o.bub && meet(n, o, NOTE_GAP - 0.01)); }
                done.push(n);
            }
        }
        const most = (f: (n: N) => number) => Math.max(0, ...auto.filter((n) => n.bub).map(f));
        this.noteOver = { w: most((n) => Math.max(-n.x, n.x + n.w - W)), h: most((n) => Math.max(-n.y, n.y + n.h - H)) };
        // drawn there, with a line from the pin to the box's nearest point
        let svg: SVGSVGElement | null = null;
        for (const n of all) {
            Object.assign(n.el.style, { left: `${n.px}px`, top: `${n.py}px` });
            if (!n.bub) continue;
            Object.assign(n.bub.style, { left: `${n.x - n.px}px`, top: `${n.y - n.py}px` }); n.bub.addClass(`is-${n.side}`);
            const qx = Math.max(n.x, Math.min(n.px, n.x + n.w)), qy = Math.max(n.y, Math.min(n.py, n.y + n.h));
            if (n.el.hasClass("is-lost") || Math.hypot(qx - n.px, qy - n.py) <= 8) continue;
            if (!svg) { svg = layer.createSvg("svg", { cls: "vl-mleads" }); layer.prepend(svg); }   // under the pins and bubbles
            svg.createSvg("line", { attr: { x1: n.px, y1: n.py, x2: qx, y2: qy, stroke: n.el.style.getPropertyValue("--mc"), "stroke-width": 1 } });
        }
    }
    // a mark: a press chooses it, a drag moves it (an area's corner resizes it); grid steps, Alt 1 px; lines and areas snap
    markDown(e: PointerEvent, p: Page, scr: HTMLElement, m: Mark, z: number) {
        if (e.button !== 0) return;
        e.stopPropagation(); e.preventDefault();
        const bw = (e.target as HTMLElement).closest<HTMLElement>("[data-mbw]");
        if (bw) { this.noteWidth(e, p, scr, m, z, bw.parentElement!); return; }
        const bub = m.kind === "note" ? (e.target as HTMLElement).closest<HTMLElement>(".vl-mbub") : null;
        if (bub) { this.noteText(e, p, scr, m, z, bub); return; }
        const grip = !!(e.target as HTMLElement).closest("[data-mgrip]"), x0 = e.clientX, y0 = e.clientY, st = { ...m, x: m.x ?? 0, y: m.y ?? 0 };
        const part = m.kind === "note" ? this.partOf(p, m, scr, z) : null, drawn = (e.currentTarget as HTMLElement).closest<HTMLElement>(".vl-mark"), pin = m.kind === "note" && drawn ? { x: parseFloat(drawn.style.left) || 0, y: parseFloat(drawn.style.top) || 0 } : st;   // where it is drawn
        const was = this.sel?.mark === m.id;
        if (!was) { this.sel = { page: p.id, mark: m.id }; this.drawPanel(); this.drawMarks(scr, p, z); }
        const others = (() => { const keep = this.marksOf(p).filter((o) => o !== m), sv = p.marks; p.marks = keep; const l = this.markLines(p); p.marks = sv; const b = this.layers(p).map((x) => x.block); return { x: [...l.x, ...b.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])], y: [...l.y, ...b.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])] }; })();
        const { W, H } = this.screen(p); others.x.push(0, W / 2, W); others.y.push(0, H / 2, H);
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => {
            const dx = (ev.clientX - x0) / z, dy = (ev.clientY - y0) / z;
            if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
            if (!moved) { moved = true; this.begin(); }
            const on = snap.on && !ev.altKey, reach = snap.dist / z, sn = (v: number) => (ev.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const fit = (v: number, pts: number[], ls: number[]) => { const g = on ? near(pts.map((q) => q + v), ls, reach) : null; return g ? Math.round(v + g.d) : sn(v); };
            if (grip && m.kind === "area") {
                m.w = Math.max(8, fit(st.w! + dx, [st.x], others.x) );
                m.h = ev.shiftKey && st.w && st.h ? Math.max(8, Math.round((m.w * st.h) / st.w)) : Math.max(8, fit(st.h! + dy, [st.y], others.y));
            } else if (m.kind === "line") {
                if (m.axis === "x") m.x = fit(st.x + dx, [0], others.x); else m.y = fit(st.y + dy, [0], others.y);
            } else if (m.kind === "area") {
                m.x = fit(st.x + dx, [0, st.w! / 2, st.w!], others.x); m.y = fit(st.y + dy, [0, st.h! / 2, st.h!], others.y);
            } else {   // the pin alone: a text box put somewhere by hand stays there
                const x = sn(pin.x + dx), y = sn(pin.y + dy);
                this.pinTo(p, m, x, y, part);
                if (noteSide(st) === "hand") { m.tx = Math.round((st.tx ?? 0) - (x - pin.x)); m.ty = Math.round((st.ty ?? 0) - (y - pin.y)); }
            }
            this.drawMarks(scr, p, z);
            this.livePanel();
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            if (moved) this.end(); else if (!was) this.drawPages();
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // the mark tool on the screen: a click leaves a note there, a drag draws an area; then the tool is put away
    markDraw(e: PointerEvent, p: Page, scr: HTMLElement) {
        const z = this.v.zoom, r = scr.getBoundingClientRect(), at = (x: number, y: number) => [Math.round((x - r.left) / z), Math.round((y - r.top) / z)];
        const [x0, y0] = at(e.clientX, e.clientY);
        let box: HTMLElement | null = null, end = [x0, y0];
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            end = at(m.clientX, m.clientY);
            if (!box && Math.abs(end[0] - x0) * z + Math.abs(end[1] - y0) * z < 6) return;
            box ??= scr.createDiv({ cls: "vl-marq is-mark" });
            Object.assign(box.style, { left: `${Math.min(x0, end[0])}px`, top: `${Math.min(y0, end[1])}px`, width: `${Math.abs(end[0] - x0)}px`, height: `${Math.abs(end[1] - y0)}px` });
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            box?.remove(); this.marking = false;
            if (box) this.addMark(p, { kind: "area", x: Math.min(x0, end[0]), y: Math.min(y0, end[1]), w: Math.max(8, Math.abs(end[0] - x0)), h: Math.max(8, Math.abs(end[1] - y0)), text: "" });
            else { const m: Omit<Mark, "id"> = { kind: "note", text: "" }; this.pinTo(p, m as Mark, x0, y0); this.addMark(p, m); }
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // a note's text box dragged apart from its pin (the pin stays on what the note is about): kept as tx ty from the pin,
    // to the box's left or right edge (top or bottom) by which side of the pin it is on; Alt: whole points, else the grid
    noteText(e: PointerEvent, p: Page, scr: HTMLElement, m: Mark, z: number, bub: HTMLElement) {
        const was = this.sel?.mark === m.id, x0 = e.clientX, y0 = e.clientY;
        const pin = bub.parentElement!.getBoundingClientRect(), r = bub.getBoundingClientRect();
        const bx = (r.left - pin.left) / z, by = (r.top - pin.top) / z, bw = r.width / z, bh = r.height / z;
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => {
            if (!moved && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 3) return;
            if (!moved) { moved = true; this.begin(); if (m.by) m.hand = true; if (!was) this.sel = { page: p.id, mark: m.id }; }
            const sn = (v: number) => (ev.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const nx = bx + (ev.clientX - x0) / z, ny = by + (ev.clientY - y0) / z;
            // anywhere: the side it is furthest out on, and the point it hangs from the middle of its edge toward the pin
            // (so it stays under the pointer), pulled onto the pin's line when near it (centred)
            const cx = nx + bw / 2, cy = ny + bh / 2, near = 8 / z;
            if (Math.abs(cx) - bw / 2 >= Math.abs(cy) - bh / 2) { m.side = cx >= 0 ? "right" : "left"; m.tx = sn(cx >= 0 ? nx : nx + bw); m.ty = Math.abs(cy) < near ? 0 : sn(cy); }
            else { m.side = cy >= 0 ? "below" : "above"; m.ty = sn(cy >= 0 ? ny : ny + bh); m.tx = Math.abs(cx) < near ? 0 : sn(cx); }
            this.drawMarks(scr, p, z); this.livePanel();
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            if (moved) { this.end(); this.drawPanel(); }
            else if (!was) { this.sel = { page: p.id, mark: m.id }; this.drawPanel(); this.drawPages(); }
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // a note's bubble: its right edge drags it wider or narrower (in screen points, as the bubble zooms with the screen)
    noteWidth(e: PointerEvent, p: Page, scr: HTMLElement, m: Mark, z: number, bub: HTMLElement) {
        const x0 = e.clientX, w0 = m.w ?? Math.round(bub.getBoundingClientRect().width / z), sg = bub.hasClass("is-l") ? -1 : bub.hasClass("is-t") || bub.hasClass("is-b") ? 2 : 1;
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => {
            if (!moved && Math.abs(ev.clientX - x0) < 3) return;
            if (!moved) { moved = true; this.begin(); }
            m.w = Math.max(60, Math.min(600, Math.round(w0 + sg * (ev.clientX - x0) / z)));
            this.drawMarks(scr, p, z); this.livePanel();
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            if (moved) this.end();
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // an item's name in words: its own words, else what it is
    private partName(p: Page, id: string): string | undefined {
        for (const l of this.layers(p)) { const f = findItem(l.block.items, id); if (f) return `${f.item.v ? `“${f.item.v.slice(0, 30)}”` : f.item.type} in ${l.block.name}`; }
        return undefined;
    }
    markPanel(body: HTMLElement, p: Page, m: Mark) {
        const names = { note: "Note", area: "Area", line: "Guide line" } as const;
        const s = this.section(body, names[m.kind]);
        if (m.by) { const w = s.createDiv({ cls: "vl-mby" }); setIcon(w.createSpan(), m.by === "agent" ? "bot" : "user"); w.createSpan({ text: `Written by ${m.by}` }); }
        this.text(s, () => m.text ?? "", (v) => { if (v.trim()) m.text = v; else delete m.text; }, { area: true, placeholder: m.kind === "note" ? "What to look at, what to change…" : m.kind === "area" ? "A name: thumb zone, hero, the eye goes here…" : "A name: content edge, baseline…", title: names[m.kind] });
        // what it is, as its colour says it (the meanings the agent guide gives each colour)
        const ms = this.section(body, "Meaning");
        const mg = ms.createDiv({ cls: "vl-mmean" }), now = m.color ?? "yellow";
        for (const [c, word, icon] of MARK_MEANINGS) {
            const b = mg.createEl("button", { cls: "vl-mmeant" + (c === now ? " is-on" : ""), attr: { "aria-label": `${word} (${c})` } });
            b.style.setProperty("--mc", MARK_COLORS[c]);
            const ic = b.createSpan({ cls: "vl-mmeani" });
            for (const n of icon.split("|")) { setIcon(ic, n); if (ic.querySelector("svg")) break; }   // the newer Lucide name, else the older one b.createSpan({ text: word });
            b.addEventListener("click", () => this.edit(() => { if (c === "yellow") delete m.color; else m.color = c; }));
        }
        if (m.kind === "note") {
            // where its text box sits: outside the screen, on the side Vellum picks or the one chosen, or where a drag left it
            const t = this.section(body, "Text box"), how = noteSide(m);
            this.seg(t, [["auto", "Auto", "sparkles"], ["left", "Left", "arrow-left"], ["right", "Right", "arrow-right"], ["above", "Above", "arrow-up"], ["below", "Below", "arrow-down"]], how, (v) => { delete m.tx; delete m.ty; delete m.hand; if (v === "auto") delete m.side; else m.side = v as NonNullable<Mark["side"]>; }).addClass("is-stack");
            const part = m.about ? this.layers(p).find((l) => l.block.id === m.about)?.block.name ?? this.partName(p, m.about) : undefined;
            t.createDiv({ cls: "vl-frameinfo", text: (how === "hand" ? "Placed by hand. Pick a side to put it back beside the screen." : "Beside the screen, clear of the other notes. Drag it to put it anywhere.") });
            t.createDiv({ cls: "vl-frameinfo", text: !m.about ? "Its pin is on no block. Drag it onto one and it follows that block." : part ? `About ${part}: the pin follows it. Drag the pin to point at something else.` : "What it was about is no longer on the screen. Drag its pin onto something else." });
            const wr = this.frow(t, "Width");
            this.seg(wr, [["auto", editCfg.noteW ? "Default" : "Fit the text"], ["set", "Set"]], m.w ? "set" : "auto", (v) => { if (v === "auto") delete m.w; else m.w = m.w ?? (editCfg.noteW || 280); });
            if (m.w) this.num(t.createDiv({ cls: "vl-nums" }), "Width", () => m.w ?? 280, (v) => { m.w = v; }, { min: 60, max: 600, unit: "px" });
        }
        if (m.kind === "line") this.seg(this.section(body, "Direction"), [["y", "Across", "move-horizontal"], ["x", "Down", "move-vertical"]], m.axis === "x" ? "x" : "y", (v) => { m.axis = v as "x" | "y"; }).addClass("is-stack");
        if (m.kind === "area") {
            const g = this.section(body, "Guide in it");
            this.seg(g, [["none", "None", "square"], ["thirds", "Thirds", "grid-3x3"], ["phi", "Golden", "layout-grid"], ["spiral", "Spiral", "shell"], ["diag", "Triangles", "triangle"], ["center", "Centre", "crosshair"]], m.guide ?? "none", (v) => { if (v === "none") delete m.guide; else m.guide = v as Guide; }).addClass("is-stack", "is-grid3");
            if (m.guide === "spiral") this.seg(this.frow(g, "Turns into"), [["tl", "Top left", "arrow-up-left"], ["tr", "Top right", "arrow-up-right"], ["bl", "Bottom left", "arrow-down-left"], ["br", "Bottom right", "arrow-down-right"]], m.corner ?? "br", (v) => { if (v === "br") delete m.corner; else m.corner = v as "tl" | "tr" | "bl" | "br"; }, true);
            const { W, H } = this.screen(p), PHI = (1 + Math.sqrt(5)) / 2;
            this.actions(g, [
                ["ratio", "Golden shape", () => this.edit(() => { const w = m.w ?? 100, h = m.h ?? 100; if (w >= h) m.h = Math.round(w / PHI); else m.w = Math.round(h / PHI); })],
                ["square", "Square", () => this.edit(() => { m.h = m.w ?? 100; })],
                ["maximize", "The whole screen", () => this.edit(() => { m.x = 0; m.y = 0; m.w = W; m.h = H; })],
            ]);
        }
        // numbers, rarely typed (a drag on the screen sets them): folded
        const pl = this.section(body, "Size and place", true, { shut: true, hint: m.kind === "line" ? `${m.axis === "x" ? "x" : "y"} ${Math.round(m.axis === "x" ? m.x ?? 0 : m.y ?? 0)}` : m.x === undefined ? "On its edge" : `${Math.round(m.x)}, ${Math.round(m.y ?? 0)}` });
        const r = pl.createDiv({ cls: "vl-nums" });
        if (m.kind === "line") { if (m.axis === "x") this.num(r, "X", () => m.x ?? 0, (v) => { m.x = v; }); else this.num(r, "Y", () => m.y ?? 0, (v) => { m.y = v; }); }
        else { this.num(r, "X", () => m.x ?? 0, (v) => { m.x = v; m.y ??= 0; }); this.num(r, "Y", () => m.y ?? 0, (v) => { m.y = v; m.x ??= 0; }); }
        if (m.kind === "area") { const r2 = pl.createDiv({ cls: "vl-nums" }); this.num(r2, "W", () => m.w ?? 100, (v) => { m.w = v; }, { min: 8 }); this.num(r2, "H", () => m.h ?? 100, (v) => { m.h = v; }, { min: 8 }); }
        this.num(pl.createDiv({ cls: "vl-nums" }), "Text size", () => m.size ?? editCfg.markSize, (v) => { if (v === editCfg.markSize) delete m.size; else m.size = v; }, { min: 8, max: 40, unit: "px" });
        this.actions(body, [["trash-2", `Delete the ${names[m.kind].toLowerCase()}`, () => this.remove()]]);
        if (this.focusMark) { this.focusMark = false; window.setTimeout(() => body.querySelector<HTMLElement>("textarea.vl-text")?.focus()); }
    }
    // several blocks chosen at once (an area dragged out, Shift+click, Ctrl+A): kept for the page selection it was made
    // with, so any other choice lets it go by itself
    group: { sel: Sel; ids: string[]; items?: { block: string; item: string }[] } | null = null;
    get many(): Block[] {
        const g = this.group, p = this.page();
        if (!g || g.sel !== this.sel || !p || g.items) return [];
        const own = this.blocks(p);
        return g.ids.map((id) => own.find((b) => b.id === id)).filter((b): b is Block => !!b);
    }
    // several items, in one block or more, at any depth: list is the one that holds it; flow: it sits in a row or a
    // column, which places it (a move leaves it where it is)
    get manyItems(): { b: Block; it: Item; list: Item[]; flow: boolean }[] {
        const g = this.group, p = this.page();
        if (!g?.items || g.sel !== this.sel || !p) return [];
        const own = this.blocks(p), out: { b: Block; it: Item; list: Item[]; flow: boolean }[] = [];
        for (const x of g.items) {
            const b = own.find((o) => o.id === x.block), f = b ? findItem(b.items, x.item) : null; if (!b || !f) continue;
            const up = parentOf(b.items, x.item);
            out.push({ b, it: f.item, list: f.list, flow: up?.type === "row" || up?.type === "col" });
        }
        return out;
    }
    chooseItems(p: Page, list: { block: string; item: string }[]) {
        if (list.length === 1) { this.choose({ page: p.id, block: list[0].block, item: list[0].item }); return; }
        const s: Sel = { page: p.id };
        this.group = list.length ? { sel: s, ids: [], items: list } : null;
        this.choose(s);
    }
    chooseMany(p: Page, ids: string[]) {
        if (ids.length === 1) { this.choose({ page: p.id, block: ids[0] }); return; }
        const s: Sel = { page: p.id };
        this.group = ids.length ? { sel: s, ids } : null;
        this.choose(s);
    }
    fixSel() { if (!this.page()) this.sel = null; else if (this.sel?.mark && !this.mark()) this.sel = { page: this.sel.page }; else if (this.sel?.block && !this.layer()) this.sel = { page: this.sel.page }; else if (this.sel?.item && !this.item()) this.sel = { page: this.sel.page, block: this.sel.block }; }

    // ---- the card in the note: the screens as a small map, Open
    drawCard() {
        if (this.fig) { this.drawFig(); return; }
        this.lookCheck();
        const c = this.card; c.empty();
        const head = c.createDiv({ cls: "vl-chead" });
        const t = head.createDiv({ cls: "vl-ctitle" });
        t.createSpan({ cls: "vl-cname", text: "Vellum" });
        t.createSpan({ cls: "vl-cinfo", text: `${this.doc.pages.length} screen${this.doc.pages.length === 1 ? "" : "s"} · ${deviceOf(this.doc.device).name}` + (this.store ? ` · ${this.store.dir}` : "") + (this.dirty ? " · unsaved edits on this device" : "") });
        const o = head.createEl("button", { cls: "vl-open mod-cta" }); setIcon(o.createSpan(), "pencil-ruler"); o.appendText("Open editor");
        o.addEventListener("click", () => this.openWs());
        const m = c.createDiv({ cls: "vl-map" });
        this.drawMap(m);
    }
    // ---- the block with mode: show: one screen as Show draws it, as wide as the note lets it (never past its real size)
    // The arrows look at the others (Show's order); where they went is not kept: the note opens on its own screen each time,
    // the one its text is about
    private figId = uid(); private figW = -1; private figAt = "";
    figPage(): Page | undefined {
        const at = this.figAt && this.page(this.figAt); if (at) return at;
        return this.figOwn();
    }
    // the screen the block names, else the first
    figOwn(): Page | undefined {
        const l = this.doc.pages, s = this.fig?.screen; if (!s) return l[0];
        const low = s.toLowerCase();
        return l.find((p) => p.id === s) ?? l.find((p) => p.name === s) ?? l.find((p) => p.name.toLowerCase() === low);
    }
    drawFig() {
        // drawn again with its height kept: emptied for a moment, the note got shorter and its scroll jumped
        const c = this.card, h = c.offsetHeight; if (h) c.style.minHeight = `${h}px`;
        try { this.drawFigNow(); } finally { c.setCssStyles({ minHeight: "" }); }
        if (this.figW > 0) roomOf.get(this.el!)?.();
    }
    private drawFigNow() {
        this.lookCheck();
        const c = this.card, p = this.figPage(); const lit = c.querySelector(".vl-figbar"); this.figLit = !!lit && Number(lit.win.getComputedStyle(lit).opacity) > 0.5;
        c.addClass("vl-fig"); c.empty(); this.figFit = null;
        this.figW = c.clientWidth;
        if (this.fig?.map && p) { if (this.figW > 0) { this.figWide(); this.drawFigMap(this.fig.screen ? this.figOwn() : undefined); } return; }
        if (!p) {
            const dir = this.store?.dir ?? "", s = this.fig?.screen;
            c.createDiv({ cls: "vl-figno", text: !this.doc.pages.length ? `No screens in ${dir}` : `No screen "${s}" in ${dir}. It has: ${this.doc.pages.map((q) => q.id).join(", ")}` });
            return;
        }
        if (this.figW <= 0) { this.figGuess(); return; }   // not on show yet (a tab not opened): drawn once it has a width
        this.figWide();
        const { kind } = deviceOf(p.device ?? this.doc.device), held = kind === "phone" || kind === "tablet", EDGE = held ? 8 : 1;   // the phone's body round the screen; a window or a web page: a thin line
        c.toggleClass("is-flat", !held);
        // its zoom: as wide as the note, never past real size; `zoom: fit`: all of it in 70 % of the window's height too;
        // `zoom: 60%`: that, but never wider than the note
        const { W, H } = this.screen(p), wide = (this.figW - 2 * EDGE) / W, z = this.fig?.zoom;
        const zoom = typeof z === "number" ? Math.min(z / 100, wide) : Math.min(1, wide, z === "fit" ? Math.max(320, c.win.innerHeight * 0.7) / H : 1);
        view.set(this.draftKey(), { zoom, fit: false, show: true, rail: false, map: false, page: p.id });
        this.wall = c;
        this.drawPage(p);
        // the toolbar: a row of its own over the screen, never on it (over, not under: it stays put when the next screen is
        // taller), its room always kept, seen on hover: Open editor, the arrows, back to the note's own screen
        if (this.fig?.bare) return;
        const bar = this.figBar(() => p), order = this.order(), i = order.findIndex((q) => q.id === p.id), own = this.figOwn();
        if (order.length > 1) {
            const go = (q: Page, which: string) => { this.figAt = q.id === own?.id ? "" : q.id; this.drawFig(); (c.querySelector<HTMLElement>(`.vl-figbar button.${which}:enabled`) ?? c.querySelector<HTMLElement>(".vl-figbar button.is-step:enabled"))?.focus({ preventScroll: true }); };
            const step = (d: number, icon: string, which: string) => {
                const q = order[i + d], b = bar.createEl("button", { cls: `is-step ${which}`, attr: { "aria-label": q ? `${d < 0 ? "Previous" : "Next"}: ${q.name}` : d < 0 ? "The first screen" : "The last screen" } });
                setIcon(b, icon); b.disabled = !q; if (q) b.addEventListener("click", () => go(q, which));
            };
            step(-1, "chevron-left", "is-prev");
            bar.createSpan({ cls: "vl-figname", text: `${p.name} · ${i + 1} of ${order.length}` });
            step(1, "chevron-right", "is-next");
            if (own && own.id !== p.id) { const b = bar.createEl("button", { cls: "is-own", attr: { "aria-label": `Back to ${own.name}` } }); setIcon(b, "rotate-ccw"); b.addEventListener("click", () => go(own, "is-next")); }
            // the arrow keys, once one of its buttons has the focus
            bar.addEventListener("keydown", (e) => {
                const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0, q = d ? order[i + d] : undefined; if (!d) return;
                e.preventDefault(); e.stopPropagation(); if (q) go(q, d < 0 ? "is-prev" : "is-next");
            });
        }
    }
    // a screen not on show yet and never drawn on this device: the room it will need, by the width of the last one drawn, so
    // opening its tab doesn't make the note shorter for a moment. The ones waiting take a new width as it comes
    private figRoom = false;
    private figGuess() {
        const p = this.figPage(), el = this.el; if (!p || !el || !figLast || this.fig?.map || (el.style.minHeight && !this.figRoom)) return;
        const { W, H } = this.screen(p), k = deviceOf(p.device ?? this.doc.device).kind, edge = k === "phone" || k === "tablet" ? 8 : 1, z = this.fig?.zoom, w = (figLast - 2 * edge) / W;
        const zoom = typeof z === "number" ? Math.min(z / 100, w) : Math.min(1, w, z === "fit" ? Math.max(320, this.card.win.innerHeight * 0.7) / H : 1);
        this.figRoom = true; el.style.minHeight = `${Math.round(H * zoom + 2 * edge + (this.fig?.bare ? 0 : 36))}px`;
    }
    private figWide() {
        if (figLast === this.figW) return; figLast = this.figW;
        for (const e of live) if (e.fig && e.figW <= 0) e.figGuess();
    }
    private figBar(of: () => Page | undefined) {
        // drawn again under the pointer: on show from the start (a new one faded in: a blink), until the hover holds it
        const bar = createDiv({ cls: "vl-figbar" + (this.figLit ? " is-held" : "") }); this.card.prepend(bar);
        if (this.figLit) this.card.win.setTimeout(() => bar.removeClass("is-held"), 200);
        const p = of(), o = bar.createEl("button", { cls: "is-open", attr: { "aria-label": p ? `Open ${p.name} in the editor` : "Open the editor" } }); setIcon(o.createSpan(), "pencil-ruler"); o.appendText("Open editor");
        o.addEventListener("click", () => { void openVellum(this.store!.dir, of()?.id); });
        return bar;
    }
    // ---- the block with mode: map: the editor's Map to look around in, of the whole app, or of the branch `screen:` is in,
    // that screen chosen. A drag moves it, Ctrl (Cmd) + wheel zooms at the pointer (the wheel alone scrolls the note), a click
    // on a screen chooses it and shows it (figAt: not kept, the note opens on its own). A finger scrolls the note, two move and zoom the Map. Full, Fit and Width as in the editor; it
    // opens as `zoom:` says (set: at that percentage), else in Fit with `screen:`, in Full without, and where it was moved is not kept
    private figLook: { how: "fit" | "width" | "full" | "set" | "free"; tw: number; l: number; t: number; lock: boolean; hold?: { w: number; h: number } } | null = null;
    private figFit: (() => void) | null = null;   // fitted again to the note's width, without drawing its screens again
    private figLit = false; private figMenu: Menu | null = null;   // the toolbar was on show when the block is drawn again; its open menu
    drawFigMap(own?: Page) {
        const c = this.card, z0 = this.fig?.zoom, first = typeof z0 === "number" ? "set" as const : z0 ?? (own ? "fit" as const : "full" as const), look = (this.figLook ??= { how: first, tw: 0, l: 0, t: 0, lock: !!this.fig?.lock }), all = this.doc.pages;
        let pages = all;
        if (own) {   // its branch: from the main screen it is under, all the way down
            let top = own; const up = new Set([own]);
            for (;;) { const q = all.find((x) => x.id === top.parent); if (!q || up.has(q)) break; up.add(q); top = q; }
            const seen = new Set<Page>(), walk = (p: Page) => { if (seen.has(p)) return; seen.add(p); for (const k of childrenOf(all, p.id)) walk(k); };
            walk(top); pages = [...seen];
        }
        const home = own ?? all[0]; let cur = pages.find((p) => p.id === this.figAt) ?? home;
        const bar = this.fig?.bare ? null : this.figBar(() => own || this.figAt ? cur : undefined), st = c.createDiv({ cls: "vl-figmap" }), room = st.createDiv({ cls: "vl-figroom" });
        const { lay, size, thumbs } = this.drawMap(room, 76, (p) => choose(p), false, pages);
        const sizer = room.querySelector<HTMLElement>(".vl-mapsizer")!, EDGE = 12;
        let real = this.screen(cur).W, now = thumbs.find((t) => t.id === cur.id)!;
        let pct: HTMLElement | null = null;
        const pctNow = () => { pct?.setText(`${Math.round(look.tw / real * 100)}%`); }, put = (tw: number) => { look.tw = Math.min(MAPMAX * real, Math.max(2, tw)); lay(look.tw); pctNow(); };
        const btns: Partial<Record<typeof look.how, HTMLElement>> = {}, mark = () => { for (const k of ["fit", "width", "full"] as const) btns[k]?.toggleClass("is-on", look.how === k); };
        // the chosen screen as it shows: its own box, and its row (the link label over it, its name under it)
        const row = (th = now) => {
            const b = th.ph.getBoundingClientRect(), nm = th.t.querySelector(".vl-tname")?.getBoundingClientRect(), lk = room.querySelector(`.vl-maplink[data-page="${th.id}"]`)?.getBoundingClientRect();
            const top = lk?.height ? Math.min(b.top, lk.top) : b.top, bottom = nm?.height ? Math.max(b.bottom, nm.bottom) : b.bottom;
            return { x: b.left + b.width / 2, w: b.width, top, h: bottom - top };
        };
        // the frame, inside its line (the scroll's own box)
        const frame = () => { const f = st.getBoundingClientRect(); return { x: f.left + st.clientLeft + st.clientWidth / 2, y: f.top + st.clientTop + st.clientHeight / 2, top: f.top + st.clientTop }; };
        const centre = () => { const f = frame(), q = row(); st.scrollLeft += q.x - f.x; st.scrollTop += q.h > st.clientHeight ? q.top - f.top - EDGE : q.top + q.h / 2 - f.y; };   // taller than the frame: from its top
        const fit = () => {
            this.figW = c.clientWidth;
            // the frame: `height:`, else as tall as the view the block opens in needs at the note's width (Full: all of it; else
            // the block's own screen, its name with it), up to 70 % of the window. The same whatever is chosen or zoomed after:
            // the text under it stays where it is
            const z = size(100), fw = this.figW - 2 - 2 * EDGE, need = () => {
                if (first === "full") return z.h * Math.min(fw / z.w, real / 100);
                const w = this.screen(home).W; lay(first === "set" ? w * Number(z0) / 100 : first === "width" ? fw : Math.min(fw, w));
                return row(thumbs.find((t) => t.id === home.id)).h;
            };
            const l0 = st.scrollLeft, t0 = st.scrollTop;
            st.style.height = `${this.fig?.height ?? (look.hold?.w === this.figW ? look.hold.h : undefined) ?? Math.round(Math.min(Math.max(320, c.win.innerHeight * 0.7), Math.max(240, need() + 2 + 2 * EDGE)))}px`;
            const fh = st.clientHeight - 2 * EDGE;
            room.style.padding = `${Math.round(st.clientHeight / 2)}px ${Math.round(st.clientWidth / 2)}px`;   // so any screen can come to the middle
            if (look.how === "free") { put(look.tw); st.scrollLeft = l0; st.scrollTop = t0; }
            else if (look.how === "full") {
                put(Math.min(fw / z.w, fh / z.h, real / 100) * 100);
                const f = frame(), b = sizer.getBoundingClientRect(); st.scrollLeft += b.left + b.width / 2 - f.x; st.scrollTop += b.top + b.height / 2 - f.y;
            } else {
                if (look.how === "set") put(real * Number(z0) / 100);
                // a few rounds: names stop growing past a size, so the row doesn't grow in step with the screen
                else for (let i = 0; i < 4; i++) { const q = row(); put(look.tw * Math.min(fw / q.w, look.how === "fit" ? fh / q.h : Infinity)); }
                centre();
            }
            mark();
        };
        const keep = () => { look.l = st.scrollLeft; look.t = st.scrollTop; };
        const zoom = (f: number, x: number, y: number) => {   // the point at x, y stays under it
            if (look.lock && f !== 1) return;
            const a = sizer.getBoundingClientRect(); if (!a.width || !a.height) return;
            const u = (x - a.left) / a.width, v = (y - a.top) / a.height;
            put(look.tw * f); look.how = "free"; mark();
            const b = sizer.getBoundingClientRect(); st.scrollLeft += b.left + u * b.width - x; st.scrollTop += b.top + v * b.height - y; keep();
        };
        let back: HTMLElement | null = null;
        // the chosen screen: its name coloured (no ring: a picture to show, not a selection to edit), and what the toolbar is about
        const sign = () => {
            now = thumbs.find((t) => t.id === cur.id)!; real = this.screen(cur).W;
            for (const t of thumbs) t.t.toggleClass("is-on", t === now && (!!own || !!this.figAt));
            bar?.querySelector(".is-open")?.setAttr("aria-label", own || this.figAt ? `Open ${cur.name} in the editor` : "Open the editor");
            btns.fit?.setAttr("aria-label", `${cur.name}, all of it`); btns.width?.setAttr("aria-label", `${cur.name}, as wide as the frame`);
            back?.toggle(!!this.figAt);
        };
        // the zoom locked: the chosen screen comes to the middle at the size it has; in Full, all of it is on show already
        const middle = () => { pctNow(); if (look.how === "full") return; centre(); look.how = "free"; keep(); mark(); };
        const choose = (p: Page) => { cur = p; this.figAt = own && p.id === home.id ? "" : p.id; sign(); if (look.lock) { middle(); return; } if (look.how !== "width" && look.how !== "set") look.how = "fit"; fit(); };
        const go = (how: typeof look.how) => { look.how = how; fit(); }, step = (f: number) => { const r = st.getBoundingClientRect(); zoom(f, r.left + r.width / 2, r.top + r.height / 2); };
        if (bar) {
            const b = (text: string, label: string, act: () => void) => { const x = bar.createEl("button", { text, attr: { "aria-label": label } }); x.addEventListener("click", act); return x; };
            const z = (icon: string, label: string, f: number) => setIcon(b("", `${label} (${keyText("Mod")}+wheel)`, () => step(f)), icon);
            z("minus", "Zoom out", 1 / 1.25); pct = b("", "Real size (100%)", () => step(real / look.tw)); pct.addClass("vl-zoom"); z("plus", "Zoom in", 1.25);
            btns.fit = b("Fit", `${cur.name}, all of it`, () => go("fit")); btns.width = b("Width", `${cur.name}, as wide as the frame`, () => go("width"));
            btns.full = b("Full", own ? "The whole branch it is in" : "The whole design", () => go("full"));
            back = b("", own ? `Back to ${own.name}` : "Back to the whole design", () => { cur = home; this.figAt = ""; sign(); if (look.lock) middle(); else go(first); (look.lock ? lock : btns.full as HTMLElement).focus({ preventScroll: true }); }); setIcon(back, "rotate-ccw");
            // the lock: the zoom stays as it is; a drag and a click on a screen still move the Map. Not kept: the note opens as `lock:` says
            const sized = Array.from(bar.querySelectorAll<HTMLButtonElement>("button:not(.is-open)")).filter((x) => x !== back);
            const lock = b("", "", () => { look.lock = !look.lock; held(); }), held = () => {
                lock.empty(); setIcon(lock, look.lock ? "lock" : "lock-open"); lock.toggleClass("is-on", look.lock);
                lock.setAttr("aria-label", look.lock ? "Zoom locked: unlock it" : "Lock the zoom"); lock.setAttr("aria-pressed", String(look.lock));
                for (const x of sized) x.disabled = look.lock;
            };
            back.before(lock); held();
            // names and lines, on or off: not kept, the note opens as `names:` and `lines:` say
            const eye = b("", "Names and lines", () => {
                if (this.figMenu) { this.figMenu.hide(); return; }
                const menu = (this.figMenu = new Menu()), doc = eye.doc, f = this.fig!, r = eye.getBoundingClientRect();
                const it = (title: string, k: "noNames" | "noLines") => menu.addItem((m) => m.setTitle(title).setChecked(!f[k]).onClick(() => {
                    // the Map drawn again without them; moved, zoomed by hand or locked: the chosen screen stays where it is
                    const at = (e: HTMLElement | null) => { const q = e?.querySelector(".vl-figmap")?.getBoundingClientRect(), h = e?.querySelector(`.vl-screen[data-page="${cur.id}"]`)?.getBoundingClientRect(); return q && h ? { x: h.left - q.left, y: h.top - q.top } : { x: 0, y: 0 }; };
                    const was = at(c); f[k] = !f[k]; look.hold = { w: this.figW, h: st.offsetHeight }; if (look.lock) look.how = "free"; this.drawFig();
                    const m2 = c.querySelector<HTMLElement>(".vl-figmap"), now2 = at(c);
                    if (m2 && look.how === "free") { m2.scrollLeft += now2.x - was.x; m2.scrollTop += now2.y - was.y; look.l = m2.scrollLeft; look.t = m2.scrollTop; }
                    c.querySelector<HTMLElement>(".vl-figbar .is-eye")?.focus({ preventScroll: true });
                }));
                it("Names", "noNames"); it("Lines", "noLines");
                // the block keeps its clicks to itself, so the menu never hears one there: a press anywhere but on it closes it
                const out = (e: PointerEvent) => { const t = e.target as HTMLElement | null; if (!t?.closest(".menu") && !(t && eye.contains(t))) menu.hide(); };
                doc.addEventListener("pointerdown", out, true); bar.addClass("is-held");
                menu.onHide(() => { doc.removeEventListener("pointerdown", out, true); if (this.figMenu === menu) this.figMenu = null; bar.removeClass("is-held"); });
                menu.showAtPosition({ x: r.left, y: r.bottom + 4 }, doc);
            });
            eye.addClass("is-eye"); setIcon(eye, "eye"); back.before(eye);
        }
        let wf = 1, wx = 0, wy = 0, raf = 0;   // a frame's wheel steps as one zoom
        st.addEventListener("wheel", (e) => {
            if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); e.stopPropagation();
            wf *= e.deltaY < 0 ? 1.1 : 1 / 1.1; wx = e.clientX; wy = e.clientY;
            if (!raf) raf = st.win.requestAnimationFrame(() => { raf = 0; const f = wf; wf = 1; zoom(f, wx, wy); });
        }, { passive: false });
        let dragged = false;   // the click that ends a drag opens nothing
        st.addEventListener("click", (e) => { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); } }, true);
        st.addEventListener("pointerdown", (e) => {
            dragged = false; if (e.pointerType === "touch" || e.button > 1) return;
            if (e.button === 1) e.preventDefault();   // the middle button too, as in the editor
            const x0 = e.clientX, y0 = e.clientY, l0 = st.scrollLeft, t0 = st.scrollTop;
            const move = (m: PointerEvent) => {
                if (m.pointerId !== e.pointerId) return;
                if (!dragged) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return; dragged = true; st.setPointerCapture(e.pointerId); st.addClass("is-dragging"); }
                st.scrollLeft = l0 - (m.clientX - x0); st.scrollTop = t0 - (m.clientY - y0);
                look.how = "free"; keep(); mark();
            };
            const win = st.win, up = () => { win.removeEventListener("pointermove", move); win.removeEventListener("pointerup", up); win.removeEventListener("pointercancel", up); st.removeClass("is-dragging"); };
            win.addEventListener("pointermove", move); win.addEventListener("pointerup", up); win.addEventListener("pointercancel", up);
        });
        st.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
        let two: { x: number; y: number; d: number } | null = null;
        const touches = (e: TouchEvent) => { const a = e.touches[0], b = e.touches[1]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }; };
        st.addEventListener("touchstart", (e) => { two = e.touches.length === 2 ? touches(e) : null; if (two) e.preventDefault(); }, { passive: false });
        st.addEventListener("touchmove", (e) => {
            if (!two || e.touches.length !== 2) return; e.preventDefault(); e.stopPropagation();
            const n = touches(e); st.scrollLeft -= n.x - two.x; st.scrollTop -= n.y - two.y; zoom(look.lock ? 1 : n.d / two.d, n.x, n.y); two = n;
        }, { passive: false });
        for (const t of ["touchend", "touchcancel"] as const) st.addEventListener(t, (e) => { if (e.touches.length < 2) two = null; });
        this.figFit = fit; sign(); fit();
        if (look.how === "free") { st.scrollLeft = look.l; st.scrollTop = look.t; }
    }
    // drawn again when its width changes: the pane resized, a tab holding it opened (hidden, it stays as drawn). The observer is the block's own window's
    // (one from the main window never hears an element in a pop-out), so it is made again when the block moves to another
    private figWatch(): () => void {
        const c = this.card; let ro: ResizeObserver | null = null, raf = 0;
        const watch = () => {
            ro?.disconnect();
            const win = c.win as typeof window;
            // the first time it has a width: drawn at once, before the note is painted (a frame later, it showed empty)
            ro = new win.ResizeObserver(() => { win.cancelAnimationFrame(raf); if (this.figW <= 0 && c.clientWidth > 0) { this.drawFig(); return; } raf = win.requestAnimationFrame(() => { if (c.clientWidth > 0 && Math.abs(c.clientWidth - this.figW) >= 1) { if (this.figFit) { this.figFit(); roomOf.get(this.el!)?.(); } else this.drawFig(); } }); });
            ro.observe(c);
        };
        const offs = [c.onNodeInserted(watch), c.onWindowMigrated(watch)];
        watch();
        return () => { ro?.disconnect(); for (const f of offs) f(); view.delete(this.draftKey()); };
    }
    // ---- the workspace: over the whole window; top bar, screens rail, the stage with the phone in its middle, the panel
    // computer: its own window (a pop-out, focused if already open); phone: over the whole screen
    openWs(page?: string) {
        if (page) this.setView({ page, fit: true, map: false });
        if (Platform.isMobile) { if (!this.root?.isConnected) this.mount(activeDocument.body); else this.draw(); return; }
        const key = this.draftKey();
        const w = windows.get(key) ?? this.plugin.app.workspace.getLeavesOfType(VIEW).map((l) => l.view).find((v): v is VellumWindow => v instanceof VellumWindow && v.key === key);
        if (w) { if (page) this.draw(); void this.plugin.app.workspace.revealLeaf(w.leaf); raise(w.contentEl.win); return; }
        // a new window opens in the middle of the screen, at the size you left the last one (or maximized); the first
        // time 80 % of the screen.
        // It is made at that size (no jump from a small window), kept see-through while it takes its place and the
        // editor draws and fits, then fades in. Only the new window is touched (its own, not the main one); it always
        // shows within two seconds
        // the first time: 80 % of the screen Obsidian is on, in its middle (not maximized)
        const sc = window.screen as Screen & { availLeft?: number; availTop?: number }, SW = sc.availWidth || 1280, SH = sc.availHeight || 880;
        const first: Place = { x: Math.round((sc.availLeft ?? 0) + SW * 0.1), y: Math.round((sc.availTop ?? 0) + SH * 0.1), width: Math.round(SW * 0.8), height: Math.round(SH * 0.8), max: false };
        // always in the middle of that screen, at the size you left it (no bigger than the screen)
        const kept = placeOf() ?? first, w0 = Math.min(kept.width, SW), h0 = Math.min(kept.height, SH);
        const at: Place = { x: Math.round((sc.availLeft ?? 0) + (SW - w0) / 2), y: Math.round((sc.availTop ?? 0) + (SH - h0) / 2), width: w0, height: h0, max: kept.max }, max = at.max;
        const leaf = this.plugin.app.workspace.openPopoutLeaf({ size: max ? { width: SW, height: SH } : { width: at.width, height: at.height } });
        const win = leaf.getContainer().win;
        type EW = { setOpacity?(o: number): void; maximize?(): void; isMaximized?(): boolean; setBounds?(b: Rect): void };
        const ew = win !== window ? (win as Window & { electronWindow?: EW }).electronWindow : undefined;
        const op = (o: number) => { try { ew?.setOpacity?.(o); } catch { /* not Electron */ } };
        op(0);
        try { if (max) ew?.maximize?.(); else ew?.setBounds?.({ x: at.x, y: at.y, width: at.width, height: at.height }); } catch { /* */ }
        let shown = false;
        const show = () => {
            if (shown) return; shown = true; window.clearTimeout(late);
            let k = 0; const step = () => { k++; op(Math.min(1, k / 8)); if (k < 8) window.setTimeout(step, 20); };   // a fade of about 0.16 s
            step();
        };
        const late = window.setTimeout(show, 2000);
        // ready: the view drawn, the window maximized and its size the same for three frames (the editor has fitted to it)
        const settle = () => {
            let w0 = -1, h0 = -1, same = 0, n = 0;
            const tick = () => {
                if (shown) return;
                const ok = !max || !ew?.isMaximized || ew.isMaximized();
                if (ok && win.innerWidth === w0 && win.innerHeight === h0) same++; else same = 0;
                w0 = win.innerWidth; h0 = win.innerHeight;
                if (same >= 3 || ++n > 90) win.requestAnimationFrame(() => win.requestAnimationFrame(show)); else win.requestAnimationFrame(tick);
            };
            win.requestAnimationFrame(tick);
        };
        void leaf.setViewState({ type: VIEW, active: true, state: { key } }).then(settle, show);
    }
    mount(container: HTMLElement) {
        this.escOff?.(); this.escOff = null;
        this.root?.remove();
        const pop = container !== container.doc.body;
        if (pop) container.empty();   // a phone: the editor lies over Obsidian on the body, which must keep the app (emptied, a close left a blank screen)
        const R = (this.root = container.createDiv({ cls: "vl vl-ws" + (Platform.isMobile ? " is-phone" : "") + (pop ? " is-pop" : ""), attr: { tabindex: "-1" } }));
        this.paint(R);
        if (pop) keepPlace(R.win);
        // keys: on the editor itself (it may be in another window); capture so Obsidian's own keys do not take them first
        // (the window's own capture phase: Obsidian takes Ctrl+S there before it reaches the editor)
        // a click in a side panel redraws it: the button it focused is gone and the focus falls to the page, so the last
        // click is remembered too (inside the editor: its keys keep working until a click lands elsewhere)
        let inside = true;
        const onDown = (e: PointerEvent) => { if (!R.isConnected) return R.win.removeEventListener("pointerdown", onDown, true); inside = R.contains(e.target as Node); };
        R.win.addEventListener("pointerdown", onDown, true);
        const seen = new WeakSet<KeyboardEvent>();   // each key once: the window's listener and the scope below may both get it
        const run = (e: KeyboardEvent) => {
            if (seen.has(e)) return; seen.add(e);
            const a = R.doc.activeElement, lost = !a || a === R.doc.body;
            if (lost && inside) R.focus({ preventScroll: true });
            if (this.full() || (lost && inside) || (a && (R === a || R.contains(a)))) this.key(e);
        };
        const onKey = (e: KeyboardEvent) => {
            if (!R.isConnected) return R.win.removeEventListener("keydown", onKey, true);
            run(e);
        };
        R.win.addEventListener("keydown", onKey, true);
        // Esc in a pop-out window: Obsidian's keymap takes it before any listener (and brings the main window to the front).
        // A scope of the editor's, on top while its window has the focus, takes Esc first and gives it to the editor
        this.escOff = this.escScope(R, run);
        // the Measure key is held until any key goes up or the window loses focus
        // while it is held, a small "M + drag" tag follows the pointer
        const unhold = () => { if (!R.isConnected) { R.win.removeEventListener("keyup", unhold, true); R.win.removeEventListener("blur", unhold); return; } if (this.measuring) { this.measuring = false; R.removeClass("is-measuring"); R.querySelectorAll(".vl-meas-hint").forEach((h) => h.remove()); } if (this.holdBefore) { this.holdBefore = false; this.drawPages(); if (this.histBar) this.drawHistory(); } };
        R.win.addEventListener("keyup", unhold, true); R.win.addEventListener("blur", unhold); this.unhold = unhold;
        // a button held (a drag running): Alt then turns snapping off, it doesn't start a measure
        R.win.addEventListener("pointerdown", (e) => {
            this.ptrDown = true;
            // Before on show is a copy, not to be edited: a press on the screen or its panel brings the real one back first
            const t = e.target as Node; if (!this.histOld || e.button !== 0 || !(this.wall?.contains(t) || this.panel?.contains(t))) return;
            e.preventDefault(); e.stopPropagation(); this.histSee(false);
        }, true);
        R.win.addEventListener("pointerup", () => { this.ptrDown = false; }, true);
        R.addEventListener("pointermove", (e) => {
            this.ptr = { x: e.clientX, y: e.clientY };
            const h = R.querySelector<HTMLElement>(".vl-meas-hint"); if (h) this.hintAt(h);
        });
        // the mouse's back button: one level up, as Esc (Obsidian never hears it, so it does not go back in its history)
        const back = (e: MouseEvent) => { if (e.button !== 3) return; e.preventDefault(); e.stopPropagation(); if (e.type === "mouseup") this.up(); };
        for (const t of ["mousedown", "mouseup", "auxclick"] as const) R.addEventListener(t, back, true);
        {   // the editor resized (its window, full screen, a side folded): Fit fits again, and the Map's Full (a new window
            // is drawn before it has its size)
            let raf = 0;
            // the editor's own window's observer: one from Obsidian's main window never hears an element in a pop-out
            new (R.win as typeof window).ResizeObserver(() => {
                if (!R.isConnected) return;
                window.cancelAnimationFrame(raf);
                raf = window.requestAnimationFrame(() => {
                    if (this.pending === null && this.mapStill()) this.mapRefit();
                    else if ((this.v.fit || (this.v.map && this.v.mapFit !== false)) && this.pending === null) { this.drawPages(); if (this.v.fit) this.centreSoon(); }
                    else this.drawZoom();   // (as wide as there is room for)
                });
            }).observe(R);
        }
        this.draw();
        R.focus({ preventScroll: true });
    }
    escOff: (() => void) | null = null;
    escScope(R: HTMLElement, run: (e: KeyboardEvent) => void): (() => void) | null {
        if (R.win === window || Platform.isMobile) return null;
        const app = this.plugin.app, win = R.win, scope = new Scope(app.scope);
        // (a field being typed in hears it itself: Esc puts its old value back)
        scope.register([], "Escape", (e) => { const t = R.doc.activeElement; if (t && R.contains(t) && t.matches("input, textarea, select, [contenteditable]")) return true; if (R.isConnected) run(e); return false; });
        let on = false;
        const push = () => { if (!on && R.isConnected) { app.keymap.pushScope(scope); on = true; } };
        const pop = () => { if (on) { app.keymap.popScope(scope); on = false; } };
        win.addEventListener("focus", push); win.addEventListener("blur", pop);
        if (R.doc.hasFocus()) push();
        return () => { pop(); win.removeEventListener("focus", push); win.removeEventListener("blur", pop); };
    }
    unhold: (() => void) | null = null;   // the keys held (Measure, Before) let go
    unmount() { this.escOff?.(); this.escOff = null; this.histOpen = false; this.histShut(); this.end(); this.root?.remove(); this.root = null; this.panel = null; this.drawCard(); }
    // its own tab or window closes with it (an empty one would be left on a phone too); over the app, it only goes
    // its window: gone at once (see-through first, so it isn't seen emptying)
    closeWs() {
        const w = windows.get(this.draftKey());
        if (!w || !this.root || !w.contentEl.contains(this.root)) { this.unmount(); return; }
        const win = w.contentEl.win;
        if (win !== window) try { (win as Window & { electronWindow?: { setOpacity?(o: number): void } }).electronWindow?.setOpacity?.(0); } catch { /* not Electron */ }
        w.leaf.detach();
    }
    draw() {
        const R = this.root; if (!R) return;
        // the camera: a rebuild (undo, redo, a change from outside, a side folded) keeps the stage scrolled where it was,
        // as long as it still shows the same thing (the same screen and layout, or the map)
        // (the Map: by its screens, not its scroll: mapView)
        const was = this.wall?.isConnected ? { key: this.camKey(), l: this.wall.scrollLeft, t: this.wall.scrollTop, z: this.v.zoom } : null, held = this.mapView();
        // Full, but moved away by hand since: the view stays there, no longer Full
        if (held?.moved && this.v.map && this.v.mapFit !== false) this.setView({ mapFit: false, mapHow: undefined });
        this.keepW();
        this.lookCheck();
        this.unInfo(); R.empty(); this.panel = null;
        this.bar = R.createDiv({ cls: "vl-top" });
        this.drawStale();
        const body = R.createDiv({ cls: "vl-body" });
        this.rail = body.createDiv({ cls: "vl-rail" });
        this.rail.addEventListener("click", (e) => { if (e.target === this.rail) { this.setView({ rail: false }); this.draw(); } });   // phone: a tap on the dim closes the list
        const mid = body.createDiv({ cls: "vl-mid" });
        this.wall = mid.createDiv({ cls: "vl-stage" });
        {   // a scroll can move the screen by part of a device pixel: its thin lines and outlines are lined up again
            let sraf = 0;
            this.wall.addEventListener("scroll", () => {
                if (!sraf) sraf = this.wall.win.requestAnimationFrame(() => { sraf = 0; const sc = this.wall.querySelector<HTMLElement>(".vl-page .vl-screen"); if (sc && !this.v.map && !zoomWorks(sc.doc)) crisp(sc, this.v.zoom); });
            }, { passive: true });
        }
        // Ctrl+wheel: the steps of one frame as one zoom (a wheel or a touchpad sends several a frame), drawn once a frame
        let wf = 1, wat = { x: 0, y: 0 }, wraf = 0;
        this.wall.addEventListener("wheel", (e) => {
            if (!e.ctrlKey && !e.metaKey) return; e.preventDefault();
            wf *= e.deltaY < 0 ? 1.1 : 1 / 1.1; wat = { x: e.clientX, y: e.clientY };
            if (!wraf) wraf = this.wall.win.requestAnimationFrame(() => { wraf = 0; const f = wf; wf = 1; this.zoomBy(f, wat); });
        }, { passive: false });
        // a click anywhere lets a measure go; the Measure key held (or Alt: beside the screen, or anywhere in Show and the
        // Map) and a drag measures, in every mode (before anything else hears the press: no choosing, panning or opening).
        // Begun beside the screen in Edit or Show, it measures the screen shown
        this.wall.addEventListener("pointerdown", (e) => {
            // a click (not a drag: a pan, a zoom) lets a measure go
            if (this.measured) {
                const x0 = e.clientX, y0 = e.clientY, w = this.wall;
                const up = (u: PointerEvent) => { w.removeEventListener("pointerup", up, true); if (u.button === 0 && Math.abs(u.clientX - x0) + Math.abs(u.clientY - y0) < 4 && !this.measuring) this.unmeasure(); };
                w.addEventListener("pointerup", up, true);
            }
            if (e.button !== 0 || this.marking) return;
            // (a Map thumbnail's screen takes no pointer: the press lands on its phone, which holds it)
            const t = e.target as HTMLElement, on = t.closest<HTMLElement>(".vl-screen[data-page]") ?? t.closest(".vl-tphone")?.querySelector<HTMLElement>(":scope > .vl-screen[data-page]") ?? null;
            if (!(this.measuring || (e.altKey && !t.closest("button")))) return;
            const scr = on ?? (this.v.map ? this.nearestThumb(e.clientX, e.clientY) : this.wall.querySelector<HTMLElement>(".vl-screen[data-page]")), p = scr && this.doc.pages.find((x) => x.id === scr.dataset.page);
            if (scr && p) this.measure(e, p, scr);
        }, true);
        // the middle button drags the view around (Edit, Show and Map); no browser autoscroll
        this.wall.addEventListener("pointerdown", (e) => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); this.pan(e); } }, true);
        this.wall.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
        this.wall.addEventListener("auxclick", (e) => { if (e.button === 1) e.preventDefault(); });
        // Edit: a drag beside the phone chooses the blocks it covers (a tap lets go)
        this.wall.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 || this.v.show || this.v.map || this.marking || (e.target as HTMLElement).closest(".vl-screen, button, .vl-empty")) return;
            const p = this.current(), scr = this.wall.querySelector<HTMLElement>(".vl-screen");
            if (p && scr) this.marquee(e, p, scr, true);
        });
        this.wall.addEventListener("click", (e) => { if ((this.v.show || this.v.map) && e.target === this.wall && this.sel) this.choose(null); });   // a tap beside the phone lets go
        this.zbar = mid.createDiv({ cls: "vl-zbar" });
        const bare = this.bare();
        R.toggleClass("is-bare", bare);
        if (this.full() && bare) this.btn(mid, "minimize", `Leave full screen (${keyText(keyOf("bars"))} or Esc)`, () => { void R.doc.exitFullscreen(); }).addClass("vl-unbare");
        else if (bare) this.btn(mid, "minimize-2", `Show the bars (${keyText(keyOf("bars"))})`, () => this.setBars(true)).addClass("vl-unbare");
        if (bare && !Platform.isMobile) {
            // the top bar's side toggles, in the stage's top corners while it is hidden
            this.btn(mid, this.v.rail ? "sidebar-left" : "vellum-side-left", `${this.v.rail ? "Collapse" : "Expand"} the screens (${keyText(keyOf("screens"))})`, () => this.flipRail()).addClass("vl-bareside");
            this.panelBtn(mid).addClass("vl-bareside", "is-r");
        }
        this.side = Platform.isMobile ? R : body;
        this.drawPanel(); this.drawPages(held); if (this.histOpen) this.drawHistory(); if (this.expOpen) this.drawExport(); if (this.rulesOpen) this.drawRules();   // windows over the stage, put back after a redraw
        if (was && !this.v.map && was.key === this.camKey() && !(this.wide() && was.z !== this.v.zoom)) { this.wall.scrollLeft = was.l; this.wall.scrollTop = was.t; }
        const a = R.doc.activeElement; if (!a || a === R.doc.body) R.focus({ preventScroll: true });
    }
    // Edit, Show or Map. Show and Map fold the screens list away (a computer: Show is the screen alone, the Map is every
    // screen already); back in Edit it comes back as it was
    setMode(m: "edit" | "show" | "map") {
        const wasEdit = !this.v.show && !this.v.map;
        const was = this.v.map ? "map" : this.v.show ? "show" : "edit";
        if (m !== "edit" && wasEdit && !Platform.isMobile) this.setView({ railShow: this.v.rail, rail: false });
        if (m === "edit" && !wasEdit && this.v.railShow !== undefined) this.setView({ rail: this.v.railShow, railShow: undefined });
        const toMap = m === "map" && !this.v.map;
        this.setView({ show: m === "show", map: m === "map" });
        if (m !== "edit") this.sel = null;
        if (toMap) this.setView({ mapFit: true, mapHow: undefined });   // the Map opens in Full: the chosen screen's whole tree; Fit then shows its row
        const fitted = m !== "map" && m !== was;
        if (fitted) this.setView({ fit: true });   // Edit and Show open fitted: the whole screen in the window, in its middle
        this.draw();
        if (fitted) this.centreSoon();
    }
    // Fit in the Map: the chosen screen's row as tall as the window allows, its
    // link above and its name under it, some room round it, then centred where the tree lets it (its edges stop the scroll)
    // Fit (the whole screen in the window; in the Map its row), Width, and in the Map Full (the chosen screen's whole tree):
    // which one is on. None after a zoom by hand
    fitNow(): "fit" | "width" | "full" | "" {
        if (!this.v.map) return !this.v.fit ? "" : this.v.fitW ? "width" : "fit";
        return this.v.mapFit !== false ? "full" : this.v.mapHow ?? "";
    }
    // the key: the next one; after a zoom by hand Fit, in the Map Full. A phone's window is narrow, Fit about as wide: no Width
    fitNext(): "fit" | "width" | "full" {
        const now = this.fitNow(), phone = Platform.isMobile;
        if (!this.v.map) return now === "fit" && !phone ? "width" : "fit";
        return now === "full" ? "fit" : now === "fit" && !phone ? "width" : "full";
    }
    fitKey() { this.fitTo(this.fitNext()); }
    fitTo(how: "fit" | "width" | "full") {
        if (this.v.map) {
            if (how === "full") { this.setView({ mapFit: true, mapHow: undefined }); this.drawPages(); }
            else if (!this.current()) return;
            else if (how === "fit") this.mapToCurrent(); else this.mapToWidth();
            return;
        }
        if (how === "full") return;
        this.setView({ fit: true, fitW: how === "width" }); this.drawPages(); this.wAt = null; this.centrePhone();
    }
    // the Map at Fit or Width, not moved since: fitted again when its window changes
    private mapHowAt: { l: number; t: number } | null = null;
    private mapStill() { const w = this.wall, a = this.mapHowAt; return !!this.v.map && this.v.mapFit === false && !!this.v.mapHow && !!a && !!w?.isConnected && Math.hypot(w.scrollLeft - a.l, w.scrollTop - a.t) <= 2; }
    private mapRefit() { if (this.v.mapHow === "width") this.mapToWidth(); else this.mapToCurrent(); }
    // Fit width: the screen as wide as the stage, from its top, scrolled up and down. In Edit and Show it stays on (a side
    // folded, the window resized, Edit to Show: fitted again, the same part of the screen at the top) until Fit or a zoom by
    // hand; in the Map, once, for the chosen screen, as Fit there
    wide() { return !!this.v.fit && !!this.v.fitW && !this.v.map; }
    private wAt: { page: string; u: number } | null = null;   // the part of the screen at the stage's top, as a share of its height
    private keepW() {
        const w = this.wall, ph = w?.isConnected && w.hasClass("is-fitw") ? w.querySelector<HTMLElement>(".vl-phone") : null; if (!ph) return;
        const r = ph.getBoundingClientRect(), page = ph.querySelector<HTMLElement>(":scope > .vl-screen")?.dataset.page;
        if (page && r.height) this.wAt = { page, u: (w.getBoundingClientRect().top - r.top) / r.height };
    }
    mapToWidth() {
        const w = this.wall, ph = () => w.querySelector<HTMLElement>(".vl-thumb.is-on .vl-tphone"); if (!w || !ph()) return;
        this.setView({ mapFit: false, mapHow: "width" }); this.mapCentre();
        for (let i = 0; i < 2; i++) {
            const pw = ph()?.getBoundingClientRect().width ?? 0, want = w.clientWidth - 2 * WIDE; if (!pw || want <= 40) break;
            this.setView({ mapTW: this.mapClamp(Math.min(2 * this.mapRef(), Math.floor(this.mapW() * (want / pw) * 10) / 10)) });   // up to 200 %, as Fit in Edit
            if (this.mapLay) this.mapLay(this.mapW()); else this.drawPages();
        }
        this.drawZoom(); this.mapCentre();
        const sp = this.mapSpan(); if (sp && sp.h > w.clientHeight - 64 - 48) w.scrollTop += sp.top - w.getBoundingClientRect().top - 24;
        this.mapHowAt = { l: w.scrollLeft, t: w.scrollTop };
    }
    // Edit and Show: the stage scrolled so the screen is in its middle (as far as the stage's edges let it)
    centrePhone() {
        const w = this.wall, ph = w?.querySelector<HTMLElement>(".vl-phone"); if (!w || !ph) return;
        const s = w.getBoundingClientRect(), r = ph.getBoundingClientRect();
        w.scrollLeft += r.left + r.width / 2 - (s.left + w.clientWidth / 2);
        if (this.wide() && r.height > s.height - 64 - 48) {   // taller than the window: where it was read, else from its top
            const at = this.wAt?.page === this.current()?.id ? this.wAt : null;
            w.scrollTop += at ? r.top + at.u * r.height - s.top : r.top - s.top - 24;
            return;
        }
        w.scrollTop += r.top + r.height / 2 - (s.top + (s.height - 64) / 2);   // clear of the pill
    }
    // the Map's zoom counts from real size, as Edit and Show do: 100 % is the chosen screen (or the app's device) at one
    // pixel a point. Kept as a screen's width in px, so choosing a screen of another size doesn't resize the Map;
    // the pill shows what that width is for the chosen screen
    mapRef() {
        const p = this.current(), d = framed(deviceOf(p?.device ?? this.doc.device), this.doc.radius), sc = screenOf(d, this.land);
        return Math.max(sc.W, d.w);
    }
    mapW() { return this.v.mapTW ?? 110; }
    // up to 1600 % of the chosen screen; down to a 2 px screen, as small as Full needs for a big tree
    mapClamp(tw: number) { return Math.min(MAPMAX * this.mapRef(), Math.max(2, tw)); }
    mapToCurrent() {
        const w = this.wall; if (!w || !this.mapSpan()) return;
        const PILL = 64, ROOM = 24, want = w.clientHeight - PILL - 2 * ROOM;
        this.setView({ mapFit: false, mapHow: "fit" });
        // the row as it shows (its link label, the screen, its name), fitted: names stop growing past a size, so the
        // row doesn't grow in step with the screen; a few rounds come to it
        for (let i = 0; i < 3; i++) {
            const sp = this.mapSpan(), pw = w.querySelector<HTMLElement>(".vl-thumb.is-on .vl-tphone")?.getBoundingClientRect().width ?? 0; if (!sp || sp.h <= 0 || want <= 40) break;
            const f = Math.min(want / sp.h, pw ? (w.clientWidth - 2 * ROOM) / pw : Infinity); if (Math.abs(f - 1) * sp.h <= 1) break;   // a wide screen: inside the window's sides too
            this.setView({ mapTW: this.mapClamp(Math.floor(this.mapW() * f * 10) / 10) });
            // the thumbnails just drawn, laid out at the new zoom (not built again)
            if (this.mapLay) this.mapLay(this.mapW()); else this.drawPages();
        }
        this.drawZoom();
        this.mapCentre(); this.mapHowAt = { l: w.scrollLeft, t: w.scrollTop };
    }
    // the chosen screen's row on the monitor: from its link label (the way to it, over it) to its name under it
    mapSpan(): { top: number; bottom: number; h: number } | null {
        const w = this.wall, t = w?.querySelector<HTMLElement>(".vl-thumb.is-on"), ph = t?.querySelector<HTMLElement>(".vl-tphone"); if (!w || !t || !ph) return null;
        const r = ph.getBoundingClientRect(), nm = t.querySelector<HTMLElement>(".vl-tname")?.getBoundingClientRect();
        const id = this.current()?.id, lk = id ? w.querySelector<HTMLElement>(`.vl-maplink[data-page="${id}"]`)?.getBoundingClientRect() : undefined;
        const top = Math.min(r.top, lk && lk.height ? lk.top : r.top), bottom = Math.max(r.bottom, nm && nm.height ? nm.bottom : r.bottom);
        return { top, bottom, h: bottom - top };
    }
    // the chosen screen in the middle of the window, clear of the pill; the map gets half a window of room on every side,
    // so a screen in the top row or at an edge comes to the middle too (Full takes it away)
    mapCentre() {
        const w = this.wall, t = w?.querySelector<HTMLElement>(".vl-thumb.is-on .vl-tphone"); if (!t) return;
        const m = w.querySelector<HTMLElement>(":scope > .vl-stagemap");
        if (m) m.style.padding = `${Math.round(w.clientHeight / 2)}px ${Math.round(w.clientWidth / 2)}px`;
        const PILL = 64, r = t.getBoundingClientRect(), s = w.getBoundingClientRect(), sp = this.mapSpan() ?? { top: r.top, h: r.height };
        w.scrollLeft += r.left + r.width / 2 - (s.left + w.clientWidth / 2);
        w.scrollTop += sp.top + sp.h / 2 - (s.top + (s.height - PILL) / 2);   // the whole row in the middle, not the screen alone
    }
    // full screen: the editor alone on the monitor; Esc (with nothing chosen) or the button leaves, and the sides come back
    // as they were
    full() { return !!this.root && this.root.doc.fullscreenElement === this.root; }
    fullOn() {
        const R = this.root; if (!R || this.full()) return;
        const { rail, panel } = this.v, d = R.doc;
        const off = () => { if (this.full()) return; d.removeEventListener("fullscreenchange", off); this.setView({ rail, panel, ...(this.v.map ? {} : { fit: true }) }); if (this.root === R) { this.draw(); this.centreSoon(); } };
        // the sides fold and Fit is on: the screen grows to the monitor (fitted again once the window has its size)
        R.requestFullscreen().then(() => { d.addEventListener("fullscreenchange", off); this.setView({ rail: false, panel: false, fit: true }); this.draw(); this.centreSoon(); }, () => new Notice("Vellum: full screen is not available here"));
    }
    // the bars hidden: by the button, or in full screen in Show (the screen alone); Edit and Map keep their tools
    bare() { return this.v.bars === false || (this.full() && this.v.show && !this.v.map);
    }
    // the bars (the top one and the pill) hidden: the stage takes their room; a small button in the corner brings them back
    // hiding them folds the sides too (a computer) and fits the screen to the room; showing them brings the sides and the
    // zoom back as they were
    setBars(on: boolean) {
        if (on === (this.v.bars !== false)) return;
        const { rail, panel, fit, zoom } = this.v;
        if (!on) this.setView({ bars: false, sides: { rail, panel, fit, zoom }, fit: true, ...(Platform.isMobile ? {} : { rail: false, panel: false }) });
        else { const sd = this.v.sides; this.setView({ bars: true, sides: undefined, ...(sd ?? {}), fit: true }); }
        this.draw(); this.centreSoon();
    }
    camKey() { const v = this.v; return v.map ? "map" : `${this.current()?.id}|${v.land ? 1 : 0}|${v.show ? 1 : 0}`; }
    zbar!: HTMLElement; rail!: HTMLElement; side!: HTMLElement; railTop = 0;
    // unsaved work from before the note changed: offered back, never applied by itself
    // unsaved edits kept on this device that the files changed under (the agent, a sync): the files are shown and the
    // edits wait. The banner names the screens the edits touch and says what each choice does
    drawStale() {
        if (!this.stale || !this.root) return;
        const mine = this.stale, now = this.doc, text = (p?: Page) => (p ? JSON.stringify(p) : ""), part = this.staleIds;
        const ids = part ?? [...new Set([...mine.pages, ...now.pages].map((p) => p.id))].filter((id) => text(mine.pages.find((p) => p.id === id)) !== text(now.pages.find((p) => p.id === id)));
        const names = ids.map((id) => (mine.pages.find((p) => p.id === id) ?? now.pages.find((p) => p.id === id))?.name ?? id);
        if (part && this.staleKeys.length) names.push("the design's settings");
        const what = names.length ? (names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ")) : "the design's settings";
        const s = this.root.createDiv({ cls: "vl-stale" });
        setIcon(s.createSpan({ cls: "vl-stalei" }), "alert-triangle");
        const t = s.createSpan({ cls: "vl-stalet" });
        if (part) {
            t.createEl("b", { text: `${what}: changed by you and in the files.` });
            t.appendText(this.dirty ? " The files' version is shown; your other edits are kept, unsaved." : " The files' version is shown.");
        } else {
            t.createEl("b", { text: "Your unsaved edits are set aside." });
            t.appendText(` The files changed since you made them (the agent, a sync), so the files are shown. Your edits touch: ${what}.`);
        }
        const done = () => { this.stale = null; this.staleIds = null; this.staleKeys = []; };
        const drop = s.createEl("button", { text: "Keep The Files", attr: { "aria-label": part ? `Keep the files' version of ${what}; your edits to it are thrown away` : "Throw your unsaved edits away and keep the files as they are now" } });
        drop.addEventListener("click", () => { done(); this.draftPut(); this.draw(); });
        const keep = s.createEl("button", { text: "Use My Edits", attr: { "aria-label": `Put your version of ${what} back over the files' (Undo brings theirs back)` } });
        keep.addEventListener("click", () => {
            const keys = this.staleKeys;
            done();
            this.edit(() => {
                if (!part) { this.doc = mine; return; }
                const d = this.doc as Doc & Record<string, unknown>, m = mine as Doc & Record<string, unknown>;
                for (const k of keys) { if (m[k] === undefined) delete d[k]; else d[k] = m[k]; }
                for (const id of part) {
                    const mp = mine.pages.find((p) => p.id === id), i = d.pages.findIndex((p) => p.id === id);
                    if (mp && i >= 0) d.pages[i] = mp; else if (mp) d.pages.push(mp); else if (i >= 0) d.pages.splice(i, 1);
                }
            });
            this.draw();
        });
    }
    // the page in the editor: the one opened (or chosen), else the first
    current(): Page | undefined { return this.doc.pages.find((p) => p.id === (this.v.page ?? this.sel?.page)) ?? this.doc.pages[0]; }
    // another screen: drawn, then scrolled to the stage's middle (a new stage starts at its top left, past the room
    // round the screen)
    openPage(p: Page) { this.setView({ page: p.id }); this.histFollow(p.id); this.sel = null; this.devOpen = false; if (Platform.isMobile) this.setView({ rail: false }); this.draw(); this.centreSoon(); }
    centreSoon() { if (!this.v.map) (this.root?.win ?? window).requestAnimationFrame(() => this.centrePhone()); }
    bar!: HTMLElement;
    // the top bar: close and where you are on the left, undo / redo / save on the right; nothing else
    drawBar() {
        const b = this.bar; if (!b?.isConnected) return;
        b.empty();
        const l = b.createDiv({ cls: "vl-tl" });
        if (Platform.isMobile) this.btn(l, "x", "Close the editor", () => this.closeWs()).addClass("vl-x");
        const cur = this.current();
        if (Platform.isMobile) {
            const rt = l.createEl("button", { cls: "vl-railbtn" + (this.v.rail ? " is-on" : ""), attr: { "aria-label": "Screens" } });
            setIcon(rt.createSpan(), "layers");
            rt.createSpan({ cls: "vl-pg", text: cur?.name ?? "No screens" });
            setIcon(rt.createSpan({ cls: "vl-chev" }), "chevron-down");
            rt.addEventListener("click", () => this.flipRail());
        } else {
            // where you are: the app (a folder; a click switches), then the screen (none in the Map)
            if (this.store) this.drawAppBtn(l);
            if (!this.store || (cur && !this.v.map)) {
                if (this.store) l.createSpan({ cls: "vl-pgsep", text: "·" });
                const nm = l.createSpan({ cls: "vl-pg vl-pgname", text: cur?.name ?? "No screens" });
                if (cur && this.v.show) this.infoOn(nm, cur);
            }
        }
        const r = b.createDiv({ cls: "vl-tr" });
        // History: what waits on someone. The agent's changes (yours to accept or revert) first, then your edits not built yet
        // (the agent's to build); none: the button alone
        {
            const nch = this.changes().length, ned = this.edits().length;
            const hb = r.createEl("button", { cls: "vl-review vl-histbtn" + (nch ? "" : ned ? " is-edited" : " is-quiet") + (this.histOpen ? " is-on" : ""), attr: { "aria-label": `Review: what the agent changed, your edits not built yet, mocks (${keyText(keyOf("history"))})` } });
            setIcon(hb.createSpan(), "list-checks");
            if (nch || ned) hb.createSpan({ cls: "vl-rvt", text: nch ? `${nch} from the agent` : `${ned} not built` });
            hb.addEventListener("click", () => this.openHistory(!this.histOpen));
        }
        // mock screens: options waiting for a choice; a click opens the next one (keep one: tell the agent)
        const mocks = this.histMocks().flatMap((g) => g.pages);   // group by group
        if (mocks.length) {
            const mb = r.createEl("button", { cls: "vl-review is-mock", attr: { "aria-label": "Mock screens: options to compare. Open the next one; tell the agent which to keep" } });
            setIcon(mb.createSpan(), "git-fork"); mb.createSpan({ cls: "vl-rvt", text: `${mocks.length} ${mocks.length === 1 ? "mock" : "mocks"} to choose` });
            mb.addEventListener("click", () => this.nextOf(mocks));
        }
        // the design's rules: what breaks one, in red with how many; none broken (or no rules): a plain button
        if (this.store) {
            // screens, not problems: one hex-built screen can have dozens
            const n = new Set(this.found().map((f) => f.page)).size;
            if (n) { const rb = r.createEl("button", { cls: "vl-review is-rule vl-rulebtn" + (this.rulesOpen ? " is-on" : ""), attr: { "aria-label": `${n} ${n === 1 ? "screen breaks" : "screens break"} the design's rules: show what` } }); setIcon(rb.createSpan(), "triangle-alert"); rb.createSpan({ cls: "vl-rvt", text: `${n} Broken ${n === 1 ? "Screen" : "Screens"}` }); rb.addEventListener("click", () => this.openRules(!this.rulesOpen, true)); }
            else { const rb = this.btn(r, "scale", "This design's rules", () => this.openRules(!this.rulesOpen)); rb.addClass("vl-rulebtn"); rb.toggleClass("is-on", this.rulesOpen); }
        }
        this.btn(r, "settings", "Vellum settings (colours, fonts, snapping)", () => this.openSettings());
        const cb = this.btn(r, "palette", this.themeName() ? `This design's colours and themes (${this.pickedTheme() === "auto" ? "Auto · " : ""}${this.themeName()})` : "This design's colours and themes", () => this.openLooks(!this.lookOpen));
        cb.addClass("vl-themebtn"); cb.toggleClass("is-on", this.lookOpen);
        const xb = this.btn(r, "download", "Export screens as pictures or JSON", () => this.openExport(!this.expOpen));
        xb.addClass("vl-expbtn"); xb.toggleClass("is-on", this.expOpen);
        this.histBtn(r, false); this.histBtn(r, true);
        const sv = r.createEl("button", { cls: "vl-save is-savebtn" + (this.dirty ? " is-dirty" : ""), attr: { "aria-label": `Save into the note (${keyText(keyOf("save"))})` } });
        setIcon(sv.createSpan(), this.dirty ? "save" : "check"); sv.appendText(this.dirty ? "Save" : "Saved");
        sv.addEventListener("click", () => { if (this.dirty) this.save(); });
        // the two sides' toggles as a pair at the right end, just before the window's own buttons: one place for both
        // in every window and on every system; both always there (Show and the Map have no settings panel: its toggle dimmed)
        if (!Platform.isMobile) {
            r.createSpan({ cls: "vl-zsep" });
            this.btn(r, this.v.rail ? "sidebar-left" : "vellum-side-left", `${this.v.rail ? "Collapse" : "Expand"} the screens (${keyText(keyOf("screens"))})`, () => this.flipRail()).addClass("vl-side-toggle");
        }
        if (!Platform.isMobile) this.panelBtn(r).addClass("vl-side-toggle");
        this.winButtons(b, r);
        this.drawZoom();
    }
    // in Vellum's own window (Obsidian's bars hidden): the top bar drags the window (a double click maximises it, as any
    // title bar does) and, when Obsidian draws the window's frame, holds minimise, maximise and close. A Mac keeps its own
    // buttons at the left: room is left for them
    winButtons(b: HTMLElement, r: HTMLElement) {
        const body = b.doc.body, own = !Platform.isMobile && body.hasClass("vl-own-window"), framed = own && body.hasClass("is-frameless");
        b.toggleClass("is-titlebar", framed);
        if (!framed || Platform.isMacOS) return;
        const ew = (b.win as Window & { electronWindow?: { minimize?(): void; maximize?(): void; unmaximize?(): void; isMaximized?(): boolean } }).electronWindow;
        if (!ew) return;
        const g = r.createDiv({ cls: "vl-winbtns" }), max = !!ew.isMaximized?.();
        const wb = (icon: string, label: string, act: () => void) => { const x = g.createEl("button", { cls: "vl-winbtn", attr: { "aria-label": label } }); setIcon(x, icon); x.addEventListener("click", act); return x; };
        wb("minus", "Minimise", () => { try { ew.minimize?.(); } catch { /* */ } });
        wb(max ? "copy" : "square", max ? "Restore" : "Maximise", () => { try { if (ew.isMaximized?.()) ew.unmaximize?.(); else ew.maximize?.(); } catch { /* */ } window.setTimeout(() => this.drawBar(), 250); });
        wb("x", "Close the editor", () => this.closeWs()).addClass("is-close");
    }
    // the pill at the foot of the stage: Edit / Show, zoom, fit
    drawZoom() {
        const z = this.zbar; if (!z?.isConnected) return;
        z.empty(); if (!this.doc.pages.length) return;
        const pill = z.createDiv({ cls: "vl-zpill" });
        const seg = pill.createDiv({ cls: "vl-seg" });
        const mode = this.v.map ? "map" : this.v.show ? "show" : "edit";
        for (const [label, m] of [["Edit", "edit"], ["Show", "show"], ["Map", "map"]] as const) {
            const x = seg.createEl("button", { text: label, cls: mode === m ? "is-on" : "", attr: { "aria-label": `${m === "map" ? "Every screen as a tree" : m === "show" ? "The screen alone" : "Frames and safe areas"} (${keyText(keyOf(m))})` } });
            x.addEventListener("click", () => { if (mode !== m) this.setMode(m); });
        }
        pill.createSpan({ cls: "vl-zsep" });
        const ori = pill.createDiv({ cls: "vl-seg is-ori" });
        for (const [land, icon, label] of [[false, "rectangle-vertical", "Portrait"], [true, "rectangle-horizontal", "Landscape"]] as const) {
            const x = ori.createEl("button", { cls: this.land === land ? "is-on" : "", attr: { "aria-label": label } });
            setIcon(x, icon); if (!x.querySelector("svg")) x.setText(label);
            x.addEventListener("click", () => { if (this.land === land) return; this.setView({ land, ...(this.v.map ? {} : { fit: true }) }); this.sel = null; this.thumbs.clear(); this.draw(); this.centreSoon(); });   // fitted and in the middle (the stage's scroll starts again at its corner)
        }
        // every button is in the pill in every mode, so Edit / Show / Map never move: one that does nothing here is faded,
        // its tooltip says where it works
        const editing = !this.v.map && !this.v.show;
        this.tip(this.btn(pill, "magnet", "", () => { snap.on = !snap.on; keepSnap(); this.drawZoom(); }, !editing), !editing ? "Snapping\nin Edit" : snap.on ? "Snapping on\nAlt while dragging: off" : "Snapping off\nthe grid only").toggleClass("is-on", editing && snap.on);
        {
            // Mark: a menu to add a mark or show / hide them (they are never in Show); with the tool on, a press puts it away
            const mt = this.btn(pill, this.ov.notes ? "message-square-plus" : "message-square-off", "", () => { /* the menu below */ }, !editing);
            mt.dataset.markbtn = "1";
            mt.addEventListener("click", () => {
                if (!editing) return;
                if (this.marking) { this.markTool(); return; }
                const R = this.root!, open = R.querySelector(".vl-markmenu");
                if (open) { open.remove(); return; }
                // Add closes the menu; Show / Hide keeps it open, its line updated in place
                const m = R.createDiv({ cls: "vl-menu vl-markmenu" });
                const rr = R.getBoundingClientRect(), br = mt.getBoundingClientRect();
                m.style.left = `${br.left - rr.left}px`; m.style.bottom = `${rr.bottom - br.top + 6}px`;
                const line = (icon: string, text: string, act: (b: HTMLElement) => void) => {
                    const b = m.createEl("button", { cls: "vl-menui" });
                    setIcon(b.createSpan({ cls: "vl-menuic" }), icon); b.createSpan({ text });
                    b.addEventListener("click", () => act(b));
                };
                const close = () => { m.remove(); R.doc.removeEventListener("pointerdown", off, true); };
                const off = (e: Event) => { if (!m.isConnected) { close(); return; } const t = e.target as HTMLElement; if (!m.contains(t) && !t.closest?.("[data-markbtn]")) close(); };
                window.setTimeout(() => R.doc.addEventListener("pointerdown", off, true));
                line("plus", `Add a mark (${keyText(keyOf("note"))})`, () => { close(); this.markTool(); });
                const vis = (b: HTMLElement) => { b.empty(); setIcon(b.createSpan({ cls: "vl-menuic" }), this.ov.notes ? "eye-off" : "eye"); b.createSpan({ text: `${this.ov.notes ? "Hide" : "Show"} marks (${keyText(keyOf("notes"))})` }); };
                line("eye", "", (b) => { this.toggleMarks(); vis(b); });
                vis(m.lastElementChild as HTMLElement);
            });
            this.tip(mt, !editing ? "Mark\nin Edit" : this.marking ? "Mark: on\nclick: a note · drag: an area · press to stop" : `Mark\n${this.ov.notes ? "marks shown" : "marks hidden"}`).toggleClass("is-on", this.marking);
        }
        {
            const ob = this.tip(this.btn(pill, "layout-grid", "", () => this.ovMenu(ob), !!this.v.map), this.v.map ? "Overlays\nin Edit and Show" : `Overlays\n${keyText(keyOf("overlay"))} shows / hides`);
            if (!ob.querySelector("svg")) ob.setText("#");   // an icon set without it: still a button you can see
            ob.addClass("vl-ovbtn"); ob.toggleClass("is-on", !this.v.map && this.ov.show && anyOn(this.ov));
        }
        pill.createSpan({ cls: "vl-zsep" });
        this.btn(pill, "minus", "Zoom out (Ctrl+wheel)", () => this.zoomBy(1 / 1.25));
        const at = this.v.map ? this.mapW() / this.mapRef() : this.v.zoom;
        pill.createEl("button", { cls: "vl-zoom", text: `${Math.round(at * 100)}%`, attr: { "aria-label": "Real size (100%)" } }).addEventListener("click", () => this.zoomBy(1 / at));
        this.btn(pill, "plus", "Zoom in (Ctrl+wheel)", () => this.zoomBy(1.25));
        // Fit, Width, Full: the one that is on lit, the key steps through them; little room (a phone, a narrow window): one
        // button, named for the next
        const key = keyText(keyOf("fit")), map = !!this.v.map, now = this.fitNow(), one = Platform.isMobile || z.clientWidth < 800;
        const NAMES = { fit: ["Fit", map ? "The chosen screen, all of it" : "The whole screen in the window"], width: ["Width", map ? "The chosen screen, as wide as the window" : "The screen, as wide as the window"], full: ["Full", map ? "The chosen screen's whole tree" : "The whole tree: in the Map"] } as const;
        const fits = one ? pill : pill.createDiv({ cls: "vl-seg is-fits" });
        for (const how of one ? [this.fitNext()] : ["fit", "width", "full"] as const) {
            const off = how === "full" ? !map : map && !this.current(), next = how === this.fitNext();
            const b = fits.createEl("button", { cls: (one ? "vl-zfit" : now === how ? "is-on" : "") + (off ? " is-off" : ""), text: NAMES[how][0], attr: { "aria-label": NAMES[how][1] + (next && !off ? ` (${key})` : "") } });
            b.addEventListener("click", () => { if (!off) this.fitTo(how); });
        }
        pill.createSpan({ cls: "vl-zsep" });
        this.btn(pill, "maximize-2", `Hide the bars (${keyText(keyOf("bars"))})`, () => this.setBars(false));
        if (!Platform.isMobile && this.root?.requestFullscreen) {
            if (this.full()) this.btn(pill, "minimize", `Leave full screen (${keyText(keyOf("bars"))} or Esc)`, () => { void this.root?.doc.exitFullscreen(); }).addClass("is-on");
            else this.btn(pill, "maximize", `Full screen: the editor alone on the monitor (${keyText(keyOf("full"))}; ${keyText(keyOf("full"))} or ${keyText(keyOf("bars"))} leaves)`, () => this.fullOn());
        }
        // the pill is at the foot: its tooltips open above it, never over its own buttons
        z.querySelectorAll<HTMLElement>("[aria-label]").forEach((e) => e.setAttr("data-tooltip-position", "top"));
    }
    // the overlays window (over the pill): each guide a chip, on or off, the options of those that are on under them; kept
    // on the device, drawn at once
    ovMenu(anchor: HTMLElement) {
        const R = this.root!, open = R.querySelector(".vl-menu.is-ovl");
        R.querySelectorAll(".vl-menu:not(.is-ovl)").forEach((x) => x.remove());
        if (open) { open.remove(); return; }
        const m = R.createDiv({ cls: "vl-menu is-ovl", attr: { role: "dialog", "aria-labelledby": "vl-ovtitle" } });
        const place = () => { const rr = R.getBoundingClientRect(), ar = anchor.getBoundingClientRect(); m.style.left = `${Math.max(8, Math.min(rr.width - m.offsetWidth - 8, ar.left - rr.left - 140))}px`; m.style.bottom = `${rr.bottom - ar.top + 10}px`; };
        const ov = this.ov;
        const apply = () => { this.keepOv(); this.drawPages(); };
        const draw = () => {
            const top = m.querySelector(".vl-ovbody")?.scrollTop ?? 0;
            m.empty();
            const head = m.createDiv({ cls: "vl-ovhead" });
            head.createSpan({ cls: "vl-ovtitle", text: "Overlays", attr: { id: "vl-ovtitle" } }); head.createSpan({ cls: "vl-ovsub", text: "over every screen" });
            const toggle = (at: HTMLElement, label: string, on: boolean, set: (v: boolean) => void) => { const t = new ToggleComponent(at).setValue(on).onChange((v) => { set(v); apply(); }); t.toggleEl.setAttr("aria-label", label); return t; };
            toggle(head, `Show / hide them all (${keyText(keyOf("overlay"))})`, ov.show, (v) => { ov.show = v; });
            this.btn(head, "x", "Close", () => m.remove()).addClass("vl-close");
            const body = m.createDiv({ cls: "vl-ovbody" });
            const num = (row: HTMLElement, label: string, get: () => number, set: (v: number) => void, o: { min?: number; max?: number; step?: number } = {}) => {
                const w = row.createEl("label", { cls: "vl-ovnum" }); w.createSpan({ text: label });
                const i = w.createEl("input", { attr: { type: "number", step: String(o.step ?? 1), ...(o.min !== undefined ? { min: o.min } : {}), ...(o.max !== undefined ? { max: o.max } : {}) } });
                i.value = String(get());
                i.addEventListener("input", () => { const v = Number(i.value); if (i.value !== "" && !Number.isNaN(v)) { set(Math.min(o.max ?? Infinity, Math.max(o.min ?? -Infinity, v))); apply(); } });
                i.addEventListener("keydown", (k) => k.stopPropagation());
            };
            const pick = <T extends string | boolean>(row: HTMLElement, opts: [T, string, string?][], get: () => T, set: (v: T) => void) => {
                const g = row.createDiv({ cls: "vl-seg2" });
                for (const [v, t, tip] of opts) { const b = g.createEl("button", { text: t, cls: get() === v ? "is-on" : "", attr: { "aria-label": tip ?? t } }); b.addEventListener("click", () => { set(v); apply(); draw(); }); }
            };
            type K = keyof typeof OVL_COLORS;
            type Guide = { k: K; name: string; icon: string; hint: string; opts?: (row: HTMLElement) => void };
            // a set of guides as chips, then a line of options for each one that is on (named when there are several)
            const guides = (title: string, across: number, list: Guide[]) => {
                body.createDiv({ cls: "vl-ovlabel", text: title });
                const g = body.createDiv({ cls: `vl-ovchips is-${across}` });
                for (const x of list) {
                    const c = ov[x.k], b = g.createEl("button", { cls: "vl-ovchip" + (c.on ? " is-on" : ""), attr: { "aria-label": x.hint, "aria-pressed": String(c.on) } });
                    const ic = b.createSpan({ cls: "vl-ovchipi" }); ic.style.setProperty("--k", OVL_COLORS[x.k]); setIcon(ic, x.icon);
                    b.createSpan({ text: x.name });
                    b.addEventListener("click", () => { c.on = !c.on; if (c.on) ov.show = true; apply(); draw(); });
                }
                const on = list.filter((x) => ov[x.k].on && x.opts);
                for (const x of on) {
                    if (on.length > 1) body.createDiv({ cls: "vl-ovof", text: x.name });
                    x.opts?.(body.createDiv({ cls: "vl-ovopts" }));
                }
            };
            const spans = (k: "cols" | "rows", max: number) => (r: HTMLElement) => {
                num(r, "Count", () => ov[k].count, (v) => { ov[k].count = v; }, { min: 1, max }); num(r, "Margin", () => ov[k].margin, (v) => { ov[k].margin = v; }, { min: 0 }); num(r, "Gutter", () => ov[k].gutter, (v) => { ov[k].gutter = v; }, { min: 0 });
            };
            guides("Layout", 3, [
                { k: "grid", name: "Grid", icon: "layout-grid", hint: "An even grid, as lines or dots", opts: (r) => { num(r, "Size", () => ov.grid.size, (v) => { ov.grid.size = v; }, { min: 2, max: 200 }); pick(r, [[false, "Lines"], [true, "Dots"]], () => ov.grid.dots, (v) => { ov.grid.dots = v; }); } },
                { k: "cols", name: "Columns", icon: "columns-3", hint: "Columns across the safe area: count, margin, gutter", opts: spans("cols", 24) },
                { k: "rows", name: "Rows", icon: "rows-3", hint: "Rows down the safe area: count, margin, gutter", opts: spans("rows", 48) },
            ]);
            guides("Composition", 2, [
                { k: "thirds", name: "Thirds", icon: "hash", hint: "Thirds across and down, and the four points where they cross" },
                { k: "phi", name: "Golden Grid", icon: "layout-panel-left", hint: "Lines at 0.382 and 0.618 (φ)" },
                { k: "spiral", name: "Golden Spiral", icon: "shell", hint: "The golden rectangle cut into squares, a spiral through them", opts: (r) => pick(r, [["tl", "↖", "Ends at the top left"], ["tr", "↗", "Ends at the top right"], ["bl", "↙", "Ends at the bottom left"], ["br", "↘", "Ends at the bottom right"]] as [string, string, string][], () => `${ov.spiral.flipY ? "t" : "b"}${ov.spiral.flipX ? "l" : "r"}`, (v) => { ov.spiral.flipY = v[0] === "t"; ov.spiral.flipX = v[1] === "l"; }) },
                { k: "diag", name: "Diagonals", icon: "x", hint: "The X, golden triangles, or the harmonic armature (dynamic symmetry)", opts: (r) => pick(r, [["x", "X"], ["tri", "Triangles"], ["arm", "Armature"]] as ["x" | "tri" | "arm", string][], () => ov.diag.style, (v) => { ov.diag.style = v; }) },
                { k: "center", name: "Centre", icon: "plus", hint: "The middle across and down" },
                { k: "persp", name: "Vanishing Points", icon: "waypoints", hint: "Rays from one or two vanishing points on a horizon; drag a point on the screen", opts: (r) => {
                    pick(r, [[false, "1", "One point"], [true, "2", "Two points"]], () => ov.persp.two, (v) => { ov.persp.two = v; if (v && ov.persp.x2 === ov.persp.x) ov.persp.x2 = ov.persp.x + 1; });
                    num(r, "Rays", () => ov.persp.rays, (v) => { ov.persp.rays = v; }, { min: 4, max: 72 });
                    num(r, "Horizon", () => Math.round(ov.persp.y * 100), (v) => { ov.persp.y = v / 100; }, { min: 0, max: 100 });
                } },
            ]);
            if (compOn(ov)) {   // where the composition guides are drawn
                body.createDiv({ cls: "vl-ovhint", text: "Drag the Composition tag on the screen to move them, its corner to resize." });
                const r = body.createDiv({ cls: "vl-ovopts" });
                const p = this.current(), sc = p ? this.screen(p) : null, PHI = (1 + Math.sqrt(5)) / 2;
                const act = (label: string, hint: string, fn: () => void) => { const b = r.createEl("button", { cls: "vl-ovflag", text: label, attr: { "aria-label": hint } }); b.addEventListener("click", () => { fn(); apply(); draw(); }); };
                act("Whole Screen", "Back over the whole screen", () => { ov.area = null; });
                if (sc) act("Golden Shape", "Its shape 1 : 1.618, as wide as now", () => { const a = ov.area ?? { x: 0, y: 0, w: sc.W, h: sc.H }; ov.area = { ...a, h: Math.round(a.w >= a.h ? a.w / PHI : a.w * PHI) }; });
                if (sc) act("Square", "Its shape 1 : 1, as wide as now", () => { const a = ov.area ?? { x: 0, y: 0, w: sc.W, h: sc.H }; ov.area = { ...a, h: a.w }; });
            }
            const foot = m.createDiv({ cls: "vl-ovfoot" });
            foot.createDiv({ cls: "vl-ovlabel", text: "Also Show" });
            const o = foot.createDiv({ cls: "vl-ovopts" });
            const flag = (label: string, hint: string, get: () => boolean, set: (v: boolean) => void) => { const b = o.createEl("button", { cls: "vl-ovflag" + (get() ? " is-on" : ""), text: label, attr: { "aria-label": hint, "aria-pressed": String(get()) } }); b.addEventListener("click", () => { set(!get()); apply(); draw(); }); };
            flag("Notes", "Notes, areas and guide lines on the screens (N: the mark tool)", () => ov.notes, (v) => { ov.notes = v; });
            flag("Labels", "Where each line falls, its ratio; the screen's size and ratio", () => ov.labels, (v) => { ov.labels = v; });
            flag("Size", "The chosen block's or item's size and ratio under it", () => ov.ratio, (v) => { ov.ratio = v; });
            flag("In Show", "Also over the screen in Show", () => ov.inShow, (v) => { ov.inShow = v; });
            const last = foot.createDiv({ cls: "vl-ovlast" });
            last.createSpan({ text: "Snap To The Lines" });
            toggle(last, "Dragging snaps to the overlay lines (the grid's size takes the snap grid's place)", ov.snap, (v) => { ov.snap = v; });
            num(last, "Opacity", () => Math.round(ov.opacity * 100), (v) => { ov.opacity = v / 100; }, { min: 10, max: 100, step: 5 });
            body.scrollTop = top;
        };
        draw(); place();   // placed once: the pill is drawn again as the overlays change
        for (const ev of ["pointerdown", "mousedown", "click", "wheel"]) m.addEventListener(ev, (x) => x.stopPropagation());
        const off = (e: Event) => { if (!m.isConnected) return R.doc.removeEventListener("pointerdown", off, true); if (!m.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(".vl-ovbtn")) { m.remove(); R.doc.removeEventListener("pointerdown", off, true); } };
        window.setTimeout(() => R.doc.addEventListener("pointerdown", off, true));
    }
    // at: the pointer (Ctrl+wheel): the spot under it stays under it. Its place in the map or the phone, as a fraction,
    // before the zoom; after the redraw the stage scrolls that place back under the pointer (content that fits stays centred)
    zoomBy(f: number, at?: { x: number; y: number }) {
        // the Map only scales (it is laid out once): the spot under the pointer, as a fraction of the map, stays under it
        const sz = this.v.map && this.mapLay ? this.wall?.querySelector<HTMLElement>(".vl-mapsizer") : null;
        if (sz && this.mapLay) {
            const r0 = sz.getBoundingClientRect(), w = this.wall.getBoundingClientRect(), o = at ?? { x: w.left + w.width / 2, y: w.top + w.height / 2 };
            const u = (o.x - r0.left) / (r0.width || 1), v = (o.y - r0.top) / (r0.height || 1);
            this.setView({ mapFit: false, mapHow: undefined, mapTW: this.mapClamp(this.mapW() * f) });
            this.mapLay(this.mapW()); this.drawZoom();
            const r1 = sz.getBoundingClientRect();
            this.wall.scrollLeft += r1.left + u * r1.width - o.x;
            this.wall.scrollTop += r1.top + v * r1.height - o.y;
            this.remeasureSoon();
            return;
        }
        // no pointer (the buttons): round the middle of the window, as in the Map
        const s = this.wall?.getBoundingClientRect(); if (!at && s) at = { x: s.left + this.wall.clientWidth / 2, y: s.top + this.wall.clientHeight / 2 };
        const r0 = this.wall?.querySelector<HTMLElement>(".vl-phone")?.getBoundingClientRect();
        this.setView({ fit: false, fitW: false, zoom: Math.min(ZOOMMAX, Math.max(0.1, Math.round(this.v.zoom * f * 100) / 100)) });
        this.drawPages();
        const r1 = r0 ? this.wall?.querySelector<HTMLElement>(".vl-phone")?.getBoundingClientRect() : undefined;
        if (!at || !r0 || !r1 || !r0.width || !r0.height) return;
        const u = (at.x - r0.left) / r0.width, v = (at.y - r0.top) / r0.height;
        this.wall.scrollLeft += r1.left + u * r1.width - at.x;
        this.wall.scrollTop += r1.top + v * r1.height - at.y;
    }
    mapLay: ((zoom: number) => void) | null = null;   // lays the Map's drawn thumbnails out at another zoom
    // what is measured follows the zoom once the steps stop
    private remeasureT = 0;
    private remeasureSoon() { const win = this.wall.win; win.clearTimeout(this.remeasureT); this.remeasureT = win.setTimeout(() => this.remeasure(false), 150); }
    // the middle button held: the stage scrolls with the pointer
    pan(e: PointerEvent) {
        const w = this.wall, x0 = e.clientX, y0 = e.clientY, l0 = w.scrollLeft, t0 = w.scrollTop;
        w.setPointerCapture(e.pointerId); w.addClass("is-panning");
        let raf = 0, mx = x0, my = y0;
        const move = (m: PointerEvent) => { mx = m.clientX; my = m.clientY; if (!raf) raf = w.win.requestAnimationFrame(() => { raf = 0; w.scrollLeft = l0 - (mx - x0); w.scrollTop = t0 - (my - y0); }); };
        const up = () => { w.removeEventListener("pointermove", move); w.removeEventListener("pointerup", up); w.removeEventListener("pointercancel", up); w.removeClass("is-panning"); };
        w.addEventListener("pointermove", move); w.addEventListener("pointerup", up); w.addEventListener("pointercancel", up);
    }
    // a new main page, or one opened from a page
    addPage(parent?: Page) { this.edit(() => {
        const n: Page = { id: uid(), name: "New page", blocks: [{ id: uid(), name: "Title", kind: "nav", x: 16, y: 64, w: 370, h: 48, items: [{ id: uid(), type: "text", v: "Title", size: 30, wt: 800, font: "display", g: "l", dx: 0 }] }] };
        const pages = this.doc.pages;
        if (parent) { n.parent = parent.id; pages.splice(pages.indexOf(parent) + 1, 0, n); } else pages.push(n);
        this.sel = { page: n.id }; this.setView({ page: n.id });
    }); this.draw(); this.centreSoon(); }
    // a short tooltip, a line or two, centred; over the pill it opens above
    tip(el: HTMLElement, text: string) { setTooltip(el, text, { placement: "top", classes: ["vl-tip"] }); return el; }
    // a side opened again comes back at its default width (a width dragged by hand lasts until the side is folded)
    // a side folded or opened: Edit and Show fit the screen to the room it leaves
    flipRail() { const open = !this.v.rail; if (open) { try { setLocal("vellum:railW", null); } catch { /* */ } } this.setView({ rail: open }); this.refitSides(); }
    flipPanel() { const open = this.v.panel === false; if (open) { try { setLocal("vellum:panelW", null); } catch { /* */ } } this.setView({ panel: open }); this.refitSides(); }
    refitSides() { const fitted = !this.v.map; if (fitted) this.setView({ fit: true }); const still = this.mapStill(); this.draw(); if (fitted) this.centreSoon(); else if (still) this.mapRefit(); }
    // the settings panel's toggle: dimmed and not clickable in Show and the Map, which have no settings panel
    panelBtn(parent: HTMLElement) {
        const none = this.v.show || this.v.map, shut = none || this.v.panel === false;
        return this.btn(parent, shut ? "vellum-side-right" : "sidebar-right", none ? "The settings: in Edit only" : `${this.v.panel === false ? "Expand" : "Collapse"} the settings (${keyText(keyOf("panel"))})`, () => this.flipPanel(), none);
    }
    btn(parent: HTMLElement, icon: string, label: string, act: () => void, off = false) {
        const x = parent.createEl("button", { cls: "vl-btn" + (off ? " is-off" : ""), attr: { "aria-label": label } });
        setIcon(x, icon);
        x.addEventListener("click", () => { if (!off) act(); });
        return x;
    }
    // where the Map is looking: its screens, the ones in the window first, then the nearest to its middle, each with its
    // place in the window; the room round the map; and whether it was moved since Full put it in its place. Null: no Map shown
    mapFullAt: { l: number; t: number } | null = null;
    mapView(): { at: { id: string; x: number; y: number; seen: boolean }[]; pad: string; moved: boolean } | null {
        const w = this.wall, m = w?.isConnected ? w.querySelector<HTMLElement>(":scope > .vl-stagemap") : null; if (!m) return null;
        const s = w.getBoundingClientRect(), f = this.mapFullAt; if (!s.width || !s.height) return null;
        const at = Array.from(m.querySelectorAll<HTMLElement>(".vl-tphone")).map((ph) => {
            const r = ph.getBoundingClientRect(), x = r.left - s.left, y = r.top - s.top;
            return { id: ph.querySelector<HTMLElement>(":scope > .vl-screen")?.dataset.page ?? "", x, y, seen: r.right > s.left && r.left < s.right && r.bottom > s.top && r.top < s.bottom, d: Math.hypot(x + r.width / 2 - s.width / 2, y + r.height / 2 - s.height / 2) };
        }).sort((a, b) => Number(b.seen) - Number(a.seen) || a.d - b.d);
        return { at, pad: m.style.padding, moved: !!f && Math.hypot(w.scrollLeft - f.l, w.scrollTop - f.t) > 2 };
    }
    // the Map put back where it was looking after its tree may have changed (an agent added, moved or removed screens):
    // the screen nearest the middle that is still there stays where it was in the window. All that was in view gone: the
    // chosen screen in the middle, else the whole Map
    holdMap(v: NonNullable<ReturnType<Editor["mapView"]>>) {
        const w = this.wall, s = w.getBoundingClientRect();
        const now = new Map((this.mapCache?.thumbs ?? []).map((th) => [th.id, th.ph])), a = v.at.find((x) => now.has(x.id));
        if (a) { const r = now.get(a.id)!.getBoundingClientRect(); w.scrollLeft += r.left - s.left - a.x; w.scrollTop += r.top - s.top - a.y; }
        if (!v.at.some((x) => x.seen) || this.mapView()?.at.some((x) => x.seen)) return;
        if (this.current()) this.mapCentre(); else { this.setView({ mapFit: true }); this.drawPages(null); }
    }
    // held: where the Map was looking, when the stage itself was built again (draw)
    drawPages(held = this.mapView()) {
        if (!this.wall?.isConnected) return;
        this.lookCheck();   // the app's colours changed (the picker in the Colours window): the screens take them
        // a redraw keeps where the stage was scrolled (choosing a block or an item does not jump to the top)
        const sx = this.wall.scrollLeft, sy = this.wall.scrollTop, keep = () => { this.wall.scrollLeft = sx; this.wall.scrollTop = sy; };
        this.keepW();
        const wasW = this.wall.hasClass("is-fitw") ? `${this.wAt?.page} ${this.v.zoom}` : "";
        this.wall.empty(); this.mapLay = null;
        if (this.measured) this.wall.win.requestAnimationFrame(() => this.remeasure());   // drawn again on the new screen
        this.wall.toggleClass("is-show", !!this.v.show && !this.v.map); this.wall.toggleClass("is-fitw", this.wide());
        if (!this.doc.pages.length) this.drawFirst(this.wall);
        this.drawRail();   // first: its width is part of the room the phone fits in
        if (this.v.map && this.doc.pages.length) {
            // Map: every screen in the stage as a tree; a click opens it for editing. Fit: the tree as wide as the stage
            // the Map kept from before (built ahead in Edit or Show): shown, laid out for the zoom, then brought up to date,
            // the current screen at once. Drawing every thumbnail's blocks is the slow part, so it is never done here
            const c = this.getMap(), cur = this.current();
            this.wall.append(c.el);
            for (const th of c.thumbs) th.t.toggleClass("is-on", th.id === cur?.id);
            const now = c.thumbs.find((th) => th.id === cur?.id); if (now) this.fillThumb(now);
            const { lay, size } = c;
            const full = this.v.mapFit !== false;
            if (full) c.el.setCssStyles({ padding: "" });   // Full: the tree in the window, no room round it (Fit adds it: mapCentre)
            else if (held) c.el.setCssStyles({ padding: held.pad });   // a Map built again keeps the room it had
            if (full) {
                // Full: the chosen screen's whole tree (every screen with no screen chosen) in the window, inside the
                // map's padding and clear of the pill, up to 200 px a screen
                const rw = this.wall.clientWidth - 66, rh = this.wall.clientHeight - 130, fits = (t: number) => { const z = size(t, cur?.id); return z.w <= rw && z.h <= rh; };
                // a window with no size yet (just opened): the zoom as it was; Full fits once the window has its size
                if (rw > 40 && rh > 40) {
                    let lo = 2, hi = 200;
                    if (fits(hi)) lo = hi;
                    else for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
                    this.setView({ mapTW: this.mapClamp(Math.floor(lo * 10) / 10) });
                }
            }
            lay(this.mapW());
            this.mapLay = lay;
            this.drawZoom(); keep();
            if (!full && held) this.holdMap(held);
            if (full && cur) {
                // the tree centred (as far as the map's edges let it)
                const b = c.el.querySelector<HTMLElement>(".vl-mapbox")?.getBoundingClientRect(), s = this.wall.getBoundingClientRect(), z = size(this.mapW(), cur.id);
                if (b) { this.wall.scrollLeft += b.left + z.x + z.w / 2 - (s.left + s.width / 2); this.wall.scrollTop += b.top + z.h / 2 - (s.top + (s.height - 64) / 2); }
            }
            this.mapFullAt = this.v.mapFit !== false ? { l: this.wall.scrollLeft, t: this.wall.scrollTop } : null;
            this.fillMap(c, false);
            return;
        }
        if (this.doc.pages.length) this.mapLater();
        const cur = this.current();
        if (cur) {
            // fit: the whole phone in the stage, the pill and a margin kept clear
            if (this.v.fit) {
                const dev = deviceOf(cur.device ?? this.doc.device), { W, H } = screenOf(dev, this.land);
                // room for Show's arrows beside it in Edit too: the screen keeps its size and place when the mode changes
                const ph = Platform.isMobile, bare = this.bare();
                const sw = this.wall.clientWidth - (ph ? 44 : 64) - (ph ? 72 : 112), sh = this.wall.clientHeight - (bare ? 48 : ph ? 100 : 120);
                if (this.v.fitW) {   // the same room in Edit and Show: its arrows fit in it
                    const ww = this.wall.clientWidth - 2 * WIDE;
                    if (ww > 0) view.set(this.draftKey(), { ...this.v, zoom: Math.max(0.1, Math.min(2, Math.floor(ww / W * 1000) / 1000)) });
                } else if (sw > 0 && sh > 0) view.set(this.draftKey(), { ...this.v, zoom: Math.max(0.2, Math.min(2, Math.floor(Math.min(sw / W, sh / H) * 100) / 100)) });
            }
            const room = this.roomWas; this.noteOver = { w: 0, h: 0 };
            this.drawPage(this.shown(cur));
            // Fit in Edit: notes past the stage's edge, or under the toolbar: the screen is made smaller for them
            // (to 60 % of its fit at most; one dragged away by hand doesn't count)
            const { W, H } = this.screen(cur), z = this.v.zoom, over = this.noteOver;
            if (this.v.fit && !this.v.fitW && !this.v.show && !this.fig && (over.w || over.h)) {
                const to = Math.max(0.2, z * 0.6, Math.floor(Math.min((this.wall.clientWidth - 40) / (W + 2 * over.w), over.h ? (this.wall.clientHeight - 110) / (H + 2 * over.h) : Infinity) * 100) / 100);
                if (to < z) { view.set(this.draftKey(), { ...this.v, zoom: to }); this.wall.querySelectorAll(":scope > .vl-page").forEach((el) => el.remove()); this.roomWas = room; this.drawPage(this.shown(cur)); }
            }
        }
        this.drawZoom(); keep();
        if (this.roomShift) { this.wall.scrollLeft += this.roomShift.x; this.wall.scrollTop += this.roomShift.y; this.roomShift = null; }
        if (this.wide() && wasW !== `${cur?.id} ${this.v.zoom}`) this.centrePhone();   // fitted anew: in its place at once
        this.ringChanged();
    }
    // the app switcher at the top of the screens list: every folder in the vault with a _doc.json (one folder per design),
    // shown when there are two or more. Each keeps its own device, last screen and unsaved edits
    apps(): string[] {
        const dir = this.store?.dir; if (dir === undefined) return [];
        const apps = this.plugin.app.vault.getFiles().filter((f) => f.name === "_doc.json" && f.parent && f.parent.path !== "/").map((f) => f.parent!.path);
        if (!apps.includes(dir)) apps.push(dir);
        return apps.sort((a, b) => a.localeCompare(b));
    }
    appMenu: Menu | null = null;   // the app list, while open
    // the top bar (computer): the design's name, which opens the list of the others and New design
    drawAppBtn(l: HTMLElement) {
        const dir = this.store!.dir, many = this.apps().length > 1;
        const b = l.createEl("button", { cls: "vl-appbtn" });
        b.createSpan({ cls: "vl-pg", text: dir.split("/").pop() || dir });
        setIcon(b.createSpan({ cls: "vl-chev" }), "chevron-down");
        setTooltip(b, many ? `${dir}: switch to another design (Ctrl+click one: in a new window)` : dir, { placement: "bottom" });
        // one list at a time: a click on the name again closes it. The editor keeps its clicks to itself (so Obsidian's menu
        // never hears a click elsewhere): a press anywhere but the list closes it, caught first on the window
        b.addEventListener("click", (e) => {
            e.stopPropagation();
            if (this.appMenu) { this.appMenu.hide(); return; }
            const m = (this.appMenu = new Menu()), doc = b.doc, apps = this.apps();   // as they are now: an agent may have made one since the bar was drawn
            // an app open in another window is raised (never opened twice); Ctrl (Cmd) + click, or the list under the line:
            // in a new window, this one staying as it is
            const name = (a: string) => a.split("/").pop() || a, open = (a: string) => windows.has(`vellum:${a}`);
            for (const a of apps) m.addItem((i) => {
                i.setTitle(name(a)).setChecked(a === dir).onClick((ev) => { if (a !== dir && (ev.ctrlKey || ev.metaKey)) void this.appWindow(a); else void this.switchApp(a); });
                if (a !== dir && open(a)) i.setIcon("app-window");
            });
            const others = apps.filter((a) => a !== dir && !open(a));
            if (!Platform.isMobile && others.length) {
                m.addSeparator();
                for (const a of others) m.addItem((i) => i.setTitle(`Open ${name(a)} in a new window`).setIcon("external-link").onClick(() => { void this.appWindow(a); }));
            }
            m.addSeparator();
            m.addItem((i) => i.setTitle("Read The Files Again").setIcon("refresh-cw").onClick(() => { void this.outside().then(() => this.hint("Read again from the folder")); }));
            m.addItem((i) => i.setTitle("New Design").setIcon("plus").onClick(() => ref?.host().newDesign?.()));
            const out = (ev: PointerEvent) => { const t = ev.target as HTMLElement | null; if (!t?.closest(".menu, .vl-appbtn")) m.hide(); };
            doc.addEventListener("pointerdown", out, true);
            m.onHide(() => { doc.removeEventListener("pointerdown", out, true); if (this.appMenu === m) this.appMenu = null; b.removeClass("is-on"); });
            b.addClass("is-on");
            const r = b.getBoundingClientRect();
            this.showMenu(m, r.left, r.bottom + 4, doc);
        });
    }
    // the theme asked for: the switch's, else the file's, else the first ("auto" as it is)
    pickedTheme() { return this.v.look ?? this.doc.theme ?? ""; }   // "": the Obsidian colours
    // ---- the app's colours window (from the button in the top bar): its themes, which one it opens in, and each colour
    // name's value in the theme on show (or in the app's one palette). Edits are the doc's (undo, Save); choosing a theme
    // to look at is not. Esc, the ✕ or a click outside closes it
    // ---- History: one window for what waits on someone. From the agent: screens it changed (their copies in _before/),
    // each kept or undone by you. Not built yet (an app built into code only): screens you changed since the agent last
    // built the app (their copies in _edited/), copied for the agent, then marked built. Mocks: options to choose from.
    // Each says when, and what changed (as the agent reads it)
    // ---- History: what waits on someone, in three tabs: the screens the agent changed (yours to accept or revert), the
    // screens you changed since the app was last built (an app built into code: the agent's to build), and the mocks (yours
    // to choose from). Every tab is one layout: pictures at the left (a change: before and after; a mock: the options side
    // by side), the list at the right, and at the foot what the buttons act on, and the buttons. A click on a picture
    // shows it on the screen. The chosen screen is always the one on show: a tab opens its screen, and a screen that is
    // not in the list chooses none.
    // A real window of its own on a computer: dragged anywhere, also off the editor, and kept where it was put; its pin keeps
    // it in front of the editor. Tab or Esc closes it. On a phone: a sheet over the editor
    histOpen = false; histWin: HTMLElement | null = null; histOff: (() => void) | null = null;
    histTab: HistTab = "agent";
    histLast: Partial<Record<HistTab, string>> = {};   // each tab's screen shown last
    histPart: { id: string; at: string } | null = null;   // the changed block chosen in a screen
    histOld = "";    // the screen shown as it was (Before chosen); empty: as it is
    histGone = "";   // a deleted screen chosen in My Edits: nothing to show
    histBar = false;   // folded into a bar over the stage, so the screen can be seen
    openHistory(on: boolean) {
        this.histOpen = on; this.histBar = false; const old = this.histOld; this.histOld = "";
        if (on) {
            this.openDevice(false); if (this.lookOpen) this.openLooks(false);
            const last = getLocal("vellum:histTab");   // the tab used last (kept on this device); none yet: the first with something in it
            this.histLast = {}; this.histPick(HIST_TABS.find((t) => t === last) ?? HIST_TABS.find((t) => this.histList(t).length) ?? "agent");
        } else { this.histShut(true); this.drawHistory(); if (old) this.drawPages(); }
        this.drawBar(); this.ringChanged();
    }
    histLeaf: WorkspaceLeaf | null = null; histKeysOff: (() => void) | null = null; histHid = false; histMenuAt = 0;   // its menu shut last
    histView(): HistoryWindow | null { const v = this.histLeaf?.view; return v instanceof HistoryWindow && v.box?.isConnected ? v : null; }
    // where History is drawn: the phone's editor, or its own window; none yet: it is opened, and drawn once it is there
    histHost(R: HTMLElement): HTMLElement | null {
        if (Platform.isMobile) return R;
        const v = this.histView(); if (v?.box) { this.paintLook(v.box); return v.box; }
        if (this.histLeaf) return null;
        const at = this.histPlace(R.win), leaf = (this.histLeaf = this.plugin.app.workspace.openPopoutLeaf({ x: at.x, y: at.y, size: { width: at.width, height: at.height } }));
        const win = leaf.getContainer().win, ew = electronOf(win);
        // see-through until it is drawn, in its place and size
        try { ew?.setOpacity?.(0); ew?.setMinimumSize?.(360, 360); ew?.setBounds?.(at); } catch { /* not Electron */ }
        this.histHid = false;
        const show = () => { try { ew?.setOpacity?.(1); } catch { /* */ } };
        void leaf.setViewState({ type: HIST, active: true, state: { key: this.draftKey() } }).then(() => {
            const box = this.histView()?.box; if (this.histLeaf !== leaf || !box) { if (this.histLeaf === leaf) this.histLeaf = null; leaf.detach(); return; }
            this.paint(box); this.histFront(); this.histKeysOn(box);
            this.drawHistory(true); show();
        }, () => { if (this.histLeaf === leaf) this.histLeaf = null; leaf.detach(); });
        return null;
    }
    // its place: where it was left, on a monitor that is there; else at the right in the editor's window, under its top bar
    histPlace(by: Window): Rect {
        const z = Math.max(0.5, by.outerWidth / by.innerWidth || 1), k = Math.abs(z - 1) < 0.04 ? 1 : z;   // Obsidian's own zoom
        const w = Math.round(HIST_W * k), h = Math.round(HIST_H * k);
        let r: Rect = { x: Math.round(by.screenX + by.outerWidth - w - 16), y: Math.round(by.screenY + 60 * k), width: w, height: h };
        try { const q = JSON.parse(getLocal("vellum:histBox") ?? "null") as Rect | null; if (q && [q.x, q.y, q.width, q.height].every(Number.isFinite)) r = q; } catch { /* */ }
        let a: Rect | undefined;
        try { a = (remoteOf(window) as { screen?: { getDisplayMatching(r: Rect): { workArea: Rect } } } | null)?.screen?.getDisplayMatching(r).workArea; } catch { /* not Electron */ }
        if (!a) { const sc = by.screen as Screen & { availLeft?: number; availTop?: number }; a = { x: sc.availLeft ?? 0, y: sc.availTop ?? 0, width: sc.availWidth, height: sc.availHeight }; }
        const width = Math.min(r.width, a.width), height = Math.min(r.height, a.height);
        return { x: Math.max(a.x, Math.min(a.x + a.width - width, r.x)), y: Math.max(a.y, Math.min(a.y + a.height - height, r.y)), width, height };
    }
    // pinned: it stays in front of the editor (not of other programs), and goes with it when that is minimised
    get histPin() { return getLocal("vellum:histPin") !== "off"; }
    histFront() {
        const win = this.histView()?.containerEl.win, by = this.root?.win; if (!win || !by) return;
        // (both by their ids, from one place: a window as another window knows it is refused as a parent)
        const a = electronOf(win)?.id, b = electronOf(by)?.id, all = (remoteOf(window) as { BrowserWindow?: { fromId(id: number): { setParentWindow(w: unknown): void } | null } } | null)?.BrowserWindow;
        if (all && a !== undefined && b !== undefined) try { all.fromId(a)?.setParentWindow(this.histPin ? all.fromId(b) : null); } catch { /* not Electron */ }
    }
    // its keys: the editor's, as when it was a part of it; Esc and its own key are History's
    histKeysOn(box: HTMLElement) {
        this.histKeysOff?.();
        const win = box.win, seen = new WeakSet<KeyboardEvent>();
        const run = (e: KeyboardEvent) => {
            if (seen.has(e) || (e.key === "Escape" && Date.now() - this.histMenuAt < 150)) return; seen.add(e);   // (that Esc shut its menu)
            if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.openHistory(false); return; }
            this.key(e);
        };
        const up = () => this.unhold?.(), esc = this.escScope(box, run), bye = () => this.histYield();   // (closed by the system: before Obsidian hears it)
        win.addEventListener("beforeunload", bye, true);
        win.addEventListener("keydown", run, true); win.addEventListener("keyup", up, true); win.addEventListener("blur", up);
        this.histKeysOff = () => { esc?.(); win.removeEventListener("beforeunload", bye, true); win.removeEventListener("keydown", run, true); win.removeEventListener("keyup", up, true); win.removeEventListener("blur", up); };
    }
    histKeep() {
        const win = this.histView()?.containerEl.win; if (!win) return;
        try { const ew = electronOf(win), b = ew?.getNormalBounds?.() ?? ew?.getBounds?.(); if (b) setLocal("vellum:histBox", JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height })); } catch { /* */ }
    }
    // about to close: the editor's tab the active one first. Else Obsidian picks the main window's last tab, and that
    // window comes to the front
    histYield() {
        const ws = this.plugin.app.workspace, l = windows.get(this.draftKey())?.leaf;
        if (l && this.histLeaf && ws.getMostRecentLeaf(this.histLeaf.getContainer()) === this.histLeaf) ws.setActiveLeaf(l, { focus: true });
    }
    // its window closed by the editor; back: the editor has the keys again
    histShut(back = false) {
        const l = this.histLeaf; if (!l) return;
        const had = l.view.containerEl.doc.hasFocus();
        if (back) this.histYield();
        this.histKeep(); this.histKeysOff?.(); this.histKeysOff = null; this.histWin?.remove(); this.histLeaf = null; l.detach();
        if (back && had && this.root) { raise(this.root.win); this.root.focus({ preventScroll: true }); }
    }
    // closed by its window (Alt+F4, the system's button)
    histClosed() { this.histKeep(); this.histKeysOff?.(); this.histKeysOff = null; this.histLeaf = null; if (this.histOpen) this.openHistory(false); }
    // folded into the bar, its window waits out of sight (made anew, it would blink)
    histHide(on: boolean) {
        const win = this.histView()?.containerEl.win; if (!win || this.histHid === on) return;
        this.histHid = on; const ew = electronOf(win);
        try { if (on) { this.histKeep(); ew?.hide?.(); if (this.root) raise(this.root.win); } else { ew?.show?.(); ew?.focus?.(); } } catch { /* not Electron */ }
    }
    // it lies over the screen on show, so a click on Before or After has to fold it for them to be seen
    // (a moment later: the screen has taken its place)
    histAside() { if (Platform.isMobile) this.histFold(true); else window.setTimeout(() => { if (this.histOpen && !this.histBar && this.histOver()) this.histFold(true); }, 60); }
    histOver(): boolean {
        const win = this.histView()?.containerEl.win, by = this.root?.win, s = this.wall?.querySelector<HTMLElement>(".vl-screen"); if (!win || !by || !s) return true;
        const k = by.outerWidth / by.innerWidth || 1, r = s.getBoundingClientRect(), l = by.screenX + r.left * k, t = by.screenY + r.top * k;
        return win.screenX < l + r.width * k && win.screenX + win.outerWidth > l && win.screenY < t + r.height * k && win.screenY + win.outerHeight > t;
    }
    // the History key: opens it; then, on a changed screen, between the window and the bar (Mocks: closed, the mock stays on show)
    histToggle() {
        if (!this.histOpen) this.openHistory(true);
        else if (this.histBar) this.histFold(false);
        else if (this.histTab !== "mock" && this.page(this.histId() ?? "")) this.histFold(true);
        else this.openHistory(false);
    }
    histFold(on: boolean) { this.histBar = on; this.drawHistory(true); this.ringChanged(); }
    // a tab, with its screen on show: the one there already when the tab lists it, else the last one, else the first
    histPick(t: HistTab) {
        this.histSee(false); this.histTab = t; this.histGone = ""; try { setLocal("vellum:histTab", t); } catch { /* */ }
        const l = this.histList(t), last = this.histLast[t] ?? "";
        if (l.length && !this.histId(t, l)) this.histShow(l.includes(last) ? last : l[0]);
        this.drawHistory(true); this.ringChanged();
    }
    histList(t: HistTab): string[] {
        return t === "mock" ? this.histMocks().flatMap((g) => g.pages.map((p) => p.id)) : this.histRounds().filter((r) => r.who === t).flatMap((r) => r.ids);
    }
    // the mocks in the groups they are compared in: by the screen they are for (the nearest one above that is not a mock
    // itself), then by what they are options for (their group; none: the screen as a whole). A screen's groups are together
    histMocks(): MockGroup[] {
        const by = new Map<string, MockGroup[]>();
        for (const p of this.doc.pages.filter((q) => q.mock)) {
            let up = p.parent ? this.page(p.parent) : undefined; for (let n = 0; up?.mock && n < 50; n++) up = up.parent ? this.page(up.parent) : undefined;
            const real = up && !up.mock ? up : undefined, key = real?.id ?? "", name = p.group ?? "";
            const l = by.get(key) ?? []; by.set(key, l);
            const g = l.find((x) => x.name.toLowerCase() === name.toLowerCase());
            if (g) g.pages.push(p); else l.push({ of: key, screen: real?.name ?? "", name, pages: [p] });
        }
        return [...by.values()].flat();
    }
    mockGroup(id: string) { return this.histMocks().find((g) => g.pages.some((p) => p.id === id)); }
    // the tab's chosen screen: the one on show, when the tab lists it
    histId(t = this.histTab, l = this.histList(t)): string | undefined {
        if (this.histGone && l.includes(this.histGone)) return this.histGone;
        const cur = this.current()?.id; return cur && l.includes(cur) ? cur : undefined;
    }
    histFollow(id: string) { this.histGone = ""; if (this.histOld !== id) this.histOld = ""; if (this.histOpen) for (const t of HIST_TABS) if (this.histList(t).includes(id)) this.histLast[t] = id; }
    // on show: in Edit and Show the screen itself, in the Map its place there
    histShow(id: string) {
        const p = this.page(id), had = this.histHas();
        if (!p) { this.histGone = id; this.drawHistory(); }
        else if (this.v.map) { this.histFollow(id); this.mapSee(p); }
        else this.openPage(p);
        if (had) this.histWin?.focus({ preventScroll: true });   // drawn anew: the next key still goes to it
    }
    // a click on its row: from the Map, opened
    histGo(id: string) { if (this.v.map && this.page(id)) { this.setView({ page: id }); this.setMode("edit"); } this.histShow(id); }
    histHas() { return !!this.histWin?.contains(this.histWin.doc.activeElement); }
    // the arrows: the next changed block, then the next screen; the next mock
    histStep(n: number) {
        const l = this.histList(this.histTab), id = this.histId(), i = l.indexOf(id ?? "");
        if (id && this.histTab !== "mock") {
            const parts = this.histChanges(this.histTab, id), k = parts.indexOf(this.histChosen(id, parts)!) + n;
            if (parts[k]) { this.histPart = { id, at: this.partKey(parts[k]) }; this.drawHistory(); return; }
        }
        const to = i < 0 ? l[0] : l[i + n]; if (!to) return;
        this.histShow(to);
        if (n < 0 && this.histTab !== "mock") { const z = this.histChanges(this.histTab, to).pop(); if (z) { this.histPart = { id: to, at: this.partKey(z) }; this.drawHistory(); } }
    }
    partKey(c: Change) { return `${c.id ?? c.name}${c.land ? " land" : ""}`; }
    histChosen(id: string, parts: Change[]): Change | undefined { return parts.find((c) => this.histPart?.id === id && this.partKey(c) === this.histPart.at) ?? parts[0]; }
    // Accept, Revert or Built on the chosen screen, then the next one: open in its place 
    async histAct(what: "keep" | "undo" | "built") {
        const t = this.histTab, l = this.histList(t), id = this.histId(t, l); if (!id) return;
        this.histOld = "";
        const p = this.page(id), next = l[l.indexOf(id) + 1] ?? l[l.indexOf(id) - 1];
        if (what === "undo" && (this.dirty || !p)) { if (p) await this.undoChange(p); return; }   // unsaved work: it says so
        const had = this.histHas();
        if (what === "keep") await this.keepChange([id]); else if (what === "built") await this.markBuilt([id]); else if (p) await this.undoChange(p);
        if (next && this.histOpen) this.histShow(next);
        if (had) this.histWin?.focus({ preventScroll: true });
    }
    // a click on Before: the screen on show as it was, until After, another screen or a press on it (the Before key: held)
    histSee(old: boolean) {
        const id = this.histId() ?? ""; if (old ? !id || !this.page(id) : !this.histOld) return;
        if (old && this.v.map) this.histGo(id);
        this.histOld = old ? id : "";
        if (this.sel) { this.sel = null; this.draw(); } else { this.drawPages(); this.drawHistory(); }
    }
    // A and R while History is open: from the window itself, or from the stage in Edit and Show with nothing chosen on the
    // screen (A also moves what is chosen, and walks the Map); the up and down arrows only in the window
    histKey(e: KeyboardEvent, c: string): boolean {
        if (!this.histOpen) return false;
        const inside = !!this.histWin?.contains(e.target as Node);
        if (inside && (c === "ArrowUp" || c === "ArrowDown")) { this.histStep(c === "ArrowUp" ? -1 : 1); return true; }
        if (this.histTab !== "agent" || (c !== "A" && c !== "R") || KEY_ACTIONS.some((a) => keyOf(a.id) === c)) return false;
        if (!inside && (this.v.map || this.sel?.block || this.sel?.mark || this.many.length || this.manyItems.length)) return false;
        if (!e.repeat) void this.histAct(c === "A" ? "keep" : "undo");
        return true;
    }
    // the rounds: changes made within 10 minutes of each other, newest first
    histRounds(): { who: "agent" | "you"; at: number; ids: string[] }[] {
        const st = this.store; if (!st) return [];
        const group = (who: "agent" | "you", l: { id: string; at: number }[]) => {
            const out: { who: "agent" | "you"; at: number; ids: string[] }[] = [];
            for (const x of l.sort((a, b) => a.at - b.at)) {
                const last = out[out.length - 1];
                if (last && x.at - last.at < 10 * 60000) { last.ids.push(x.id); last.at = x.at; } else out.push({ who, at: x.at, ids: [x.id] });
            }
            return out;
        };
        const ag = group("agent", this.changes().map((p) => ({ id: p.id, at: st.since(st.befores.get(p.id)!.path) })));
        const yo = group("you", this.edits().map((e) => ({ id: e.id, at: st.since(e.path) })));
        return [...ag, ...yo].sort((a, b) => b.at - a.at);
    }
    // a screen as it was: the agent's change, its copy from before; yours, its copy from the last build (new since: none)
    histWas(who: HistTab, id: string): Page | undefined {
        if (who === "agent") return this.store?.befores.get(id)?.page;
        const e = who === "you" ? this.store?.edits.get(id) : undefined;
        return e && e.kind !== "new" ? parseDoc(`{"pages": [${e.text}]}`).doc.pages[0] : undefined;
    }
    histChanges(who: HistTab, id: string): Change[] { const was = this.histWas(who, id), p = this.page(id); return was && p ? changesOf(was, p) : []; }
    histName(id: string) { return this.doc.pages.find((q) => q.id === id)?.name ?? this.store?.edits.get(id)?.name ?? id; }
    // the blocks a screen's change touched, ringed in the stage while History has it chosen
    ringChanged() {
        this.ringRules();
        this.wall?.querySelectorAll(".vl-block.is-chg").forEach((e) => e.removeClass("is-chg", "is-you", "is-dim"));
        const st = this.store, who = this.histTab; if (!st || !this.histOpen || this.v.map || who === "mock") return;
        const id = this.histId(), p = this.page(id ?? ""); if (!id || !p || this.current()?.id !== id) return;
        const was = this.histWas(who, id);
        if (!was) return;
        // in the bar: the change it names stands out from the screen's others
        const part = this.histBar ? this.histChosen(id, this.histChanges(who, id))?.id : undefined;
        const old = new Map([...was.blocks, ...(was.land ?? [])].map((b) => [b.id, JSON.stringify(b)]));
        const has = new Set([...p.blocks, ...(p.land ?? [])].map((b) => b.id)), gone = [...was.blocks, ...(was.land ?? [])].filter((b) => !has.has(b.id));   // (seen in Before)
        for (const b of [...p.blocks, ...(p.land ?? []), ...gone]) if (!has.has(b.id) || old.get(b.id) !== JSON.stringify(b)) this.wall?.querySelectorAll(`.vl-screen .vl-block[data-block="${b.id}"]`).forEach((e) => e.addClass("is-chg", ...(who === "you" ? ["is-you"] : []), ...(part && part !== b.id ? ["is-dim"] : [])));
    }
    // who: the agent's icon, or Not built's; a Lucide name or a picture in the vault (never an address on the web: Vellum makes no requests)
    whoIcon(el: HTMLElement, k: "agent" | "you") {
        const v = (k === "agent" ? editCfg.agentIcon : editCfg.youIcon).trim(), def = k === "agent" ? "bot" : "hammer";
        if (/\.(svg|png|jpe?g|webp|gif)$/i.test(v) && !/^[a-z]+:/i.test(v)) { el.addClass("is-pic"); el.createEl("img", { attr: { src: pictureUrl(v), alt: "" } }); return; }
        setIcon(el, v || def); if (!el.querySelector("svg")) setIcon(el, def);
    }
    drawHistory(focus = false) {
        const R = this.root, had = this.histHas();
        const keep = this.histWin?.dataset.tab === this.histTab ? this.histWin.querySelector(".vl-histb")?.scrollTop ?? 0 : 0;
        this.histWin?.remove(); this.histWin = null; this.histOff?.(); this.histOff = null;
        // the bar takes its own strip over the stage: a fitted screen fits the room under it
        const folded = this.histOpen && this.histBar && !!this.store;
        if (R?.isConnected && R.hasClass("has-histbar") !== folded) { R.toggleClass("has-histbar", folded); if (this.v.fit || this.v.map) this.drawPages(); }
        if (!R?.isConnected || !this.histOpen || !this.store) return;
        this.histHide(folded);
        if (folded) { this.drawHistBar(focus || had); return; }
        const H = this.histHost(R); if (!H) return;
        const st = this.store, tab = this.histTab, list = this.histList(tab), id = this.histId(tab, list);
        const w = (this.histWin = H.createDiv({ cls: "vl-devwin vl-histwin" + (Platform.isMobile ? " is-sheet" : ""), attr: { tabindex: "-1", role: "dialog", "data-tab": tab } }));
        // the window's own row: its name and the way out; dragged to move the window
        const head = w.createDiv({ cls: "vl-histh" });
        this.namedBy(w, head.createSpan({ text: "Review" }));
        if (!Platform.isMobile) {
            const on = this.histPin, pin = this.btn(head, "pin", on ? "Stays in front of the editor" : "Keep in front of the editor", () => { try { setLocal("vellum:histPin", on ? "off" : "on"); } catch { /* */ } this.histFront(); this.drawHistory(true); });
            pin.addClass("vl-hpin"); pin.toggleClass("is-on", on); pin.setAttr("aria-pressed", String(on));
        }
        this.btn(head, "x", this.histTab === "mock" ? `Close (${keyText(keyOf("history"))} or Esc)` : "Close (Esc)", () => this.openHistory(false)).addClass("vl-close");
        // the tabs, as in the settings: an icon (who: as set there), a word, how many
        const bar = w.createDiv({ cls: "vl-htabs", attr: { role: "tablist" } }), names: [HTMLElement, HTMLElement][] = [];
        for (const t of HIST_TABS) {
            const n = this.histList(t).length, on = t === tab;
            const b = bar.createEl("button", { cls: "vl-htab" + (on ? " is-on" : ""), attr: { role: "tab", "aria-selected": String(on) } });
            const ic = b.createSpan({ cls: "vl-htabi" }); if (t === "mock") setIcon(ic, "git-fork"); else this.whoIcon(ic, t);
            const tt = b.createSpan({ cls: "vl-htabt", text: t === "agent" ? editCfg.agentName.trim() || "Agent" : t === "you" ? "My Edits" : "Mocks" });
            if (n) b.createSpan({ cls: "vl-htabn is-" + t, text: String(n) });
            names.push([tt, b]); b.addEventListener("click", () => this.histPick(t));
        }
        const main = w.createDiv({ cls: "vl-hmain" }), pics = main.createDiv({ cls: "vl-hpics" });
        const again: (() => void)[] = [];   // what is drawn to the window's size: drawn again as it changes
        // words that may be cut: all of them on hover, only while they are (by: what the pointer rests on)
        const full = (el: HTMLElement, by = el, tip = "") => again.push(() => {
            const cut = el.scrollWidth > el.clientWidth, t = cut ? [el.textContent, tip].filter(Boolean).join(" · ") : tip;
            if (t) setTooltip(by, t, { placement: "top" }); else by.removeAttribute("aria-label");
        });
        const track = (el: HTMLElement) => {   // track my edits (an app built into code)
            const ft = el.createDiv({ cls: "vl-hfoot" }), lb = ft.createSpan({ text: "Track My Edits" });
            setTooltip(lb, "On once the agent builds the app from these screens: from then on, every screen that changes waits here until the agent builds it. Switching it on or off starts the record again.", { placement: "top" });
            new ToggleComponent(ft).setValue(!!this.doc.build).onChange((on) => { void this.setBuild(on); });
        };
        for (const [el, by] of names) full(el, by);
        const f = w.createDiv({ cls: "vl-histf" }), on = this.page(id ?? "");
        const foot = (name: string, sub: string) => { const d = f.createDiv({ cls: "vl-hwho" }); full(d.createDiv({ cls: "vl-hwhon", text: name })); if (sub) full(d.createDiv({ cls: "vl-hwhos", text: sub })); };
        const act = (icon: string, text: string, tip: string, cta: boolean, go: (b: HTMLElement) => void) => {
            const b = f.createEl("button", { cls: cta ? "mod-cta" : "" }); setIcon(b.createSpan(), icon); b.createSpan({ text });
            setTooltip(b, tip, { placement: "top" }); b.addEventListener("click", () => go(b));
        };
        // a letter that works here, said only in the button's hint
        const keyed = (k: string, text: string) => (Platform.isMobile || KEY_ACTIONS.some((a) => keyOf(a.id) === k) ? text : `${text} (${k})`);
        const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
        let list0: HTMLElement | null = null;
        if (list.length) {
            const side = main.createDiv({ cls: "vl-hside" }), sh = side.createDiv({ cls: "vl-hsh" }), groups = tab === "mock" ? this.histMocks() : [];
            full(sh.createSpan({ text: tab === "agent" ? `${plural(list.length, "screen")} to review` : tab === "you" ? `${plural(list.length, "screen")} not built` : plural(list.length, "option") }));
            if (!Platform.isMobile) {   // the line between the pictures and the list drags (kept on this device); a double click puts it back
                const width = (n: number | null) => { const v = n ?? (Number(getLocal("vellum:histSide")) || HIST_SIDE); side.style.setProperty("--vl-hsidew", `${v}px`); };
                width(null);
                const g = side.createDiv({ cls: "vl-hgrip" });
                g.addEventListener("pointerdown", (e) => {
                    if (e.button !== 0) return;
                    e.preventDefault(); g.setPointerCapture(e.pointerId); g.addClass("is-on");
                    const x0 = e.clientX, w0 = side.offsetWidth;
                    const mv = (m: PointerEvent) => { width(Math.round(Math.max(120, Math.min(main.clientWidth - 280, w0 + x0 - m.clientX)))); for (const go of again) go(); };
                    const up = () => { for (const t of ["pointerup", "pointercancel"] as const) g.removeEventListener(t, up); g.removeEventListener("pointermove", mv); g.removeClass("is-on"); if (side.offsetWidth !== w0) try { setLocal("vellum:histSide", String(side.offsetWidth)); } catch { /* */ } };
                    g.addEventListener("pointermove", mv); for (const t of ["pointerup", "pointercancel"] as const) g.addEventListener(t, up);
                });
                g.addEventListener("dblclick", () => { try { setLocal("vellum:histSide", null); } catch { /* */ } width(HIST_SIDE); for (const go of again) go(); });
            }
            if (tab !== "mock") {
                const more = this.btn(sh, "ellipsis", "For all of them", () => { /* its menu, below */ });
                this.popMenu(more, (m) => {
                    const add = (t: string, i: string, go: () => void) => m.addItem((x) => x.setTitle(t).setIcon(i).onClick(go));
                    if (tab === "agent") { add("Accept All", "check-check", () => { void this.keepChange(list); }); add("Revert All", "undo-2", () => { void this.undoChanges(list); }); }
                    else { add("Copy All The Changes", "clipboard-copy", () => this.copyEdits(more)); add("Mark All Built", "check-check", () => { void this.markBuilt(list); }); }
                    if (st.last) { m.addSeparator(); add(`Undo: ${st.last.text}`, "rotate-ccw", () => { void this.undoLast(); }); }
                });
            }
            const body = (list0 = side.createDiv({ cls: "vl-histb" }));
            const row = (el: HTMLElement, cls: string, name: string, right: string, tone: string, go: () => void) => {
                const b = el.createEl("button", { cls }); full(b.createSpan({ cls: "vl-hrn", text: name }), b); if (right) b.createSpan({ cls: "vl-hrw" + tone, text: right });
                b.addEventListener("click", () => { go(); this.histWin?.focus({ preventScroll: true }); });
                return b;
            };
            if (tab === "mock") for (const [i, g] of groups.entries()) {
                // named groups in the design: every screen's name over its own; none: one row a screen, its name
                const alone = "On Their Own", first = !i || groups[i - 1].of !== g.of, titled = groups.some((x) => x.name);
                if (titled && first) body.createDiv({ cls: "vl-hgrp", text: g.screen || alone });
                const has = g.pages.some((p) => p.id === id), last = this.histLast.mock ?? "";
                const b = row(body.createDiv({ cls: "vl-hset is-mock" + (has ? " is-on" : "") }), "vl-hrow", g.name || (titled ? "Whole Screen" : g.screen || alone), "", "", () => { if (!has) this.histShow(g.pages.find((p) => p.id === last)?.id ?? g.pages[0].id); });
                if (has) b.setAttr("aria-current", "true");
            }
            else for (const pid of list) {
                const parts = this.histChanges(tab, pid), kind = tab === "you" ? st.edits.get(pid)?.kind : tab === "agent" && this.added(pid) ? "new" : undefined, mine = pid === id;
                const set = body.createDiv({ cls: `vl-hset is-${tab}` + (mine ? " is-on" : "") });
                const b = row(set, "vl-hrow", this.histName(pid), kind === "removed" ? "Deleted" : kind === "new" ? "New" : "", kind === "removed" ? " is-rem" : kind === "new" ? " is-add" : "", () => this.histGo(pid));
                if (!mine) continue;
                b.setAttr("aria-current", "true"); const cur = this.histChosen(pid, parts);
                for (const c of parts) row(set, "vl-hpart" + (c === cur ? " is-on" : ""), c.name, c.state ?? "", c.state === "New" ? " is-add" : " is-rem", () => { this.histPart = { id: pid, at: this.partKey(c) }; this.drawHistory(); });
            }
            if (tab === "you") track(side);
            const to = list.includes(this.histLast[tab] ?? "") ? this.histLast[tab]! : list[0], name = this.histName(id ?? to).replace(/\s*·\s*mock$/i, "");
            if (tab === "mock") {
                const g = groups.find((x) => x.pages.some((p) => p.id === (id ?? to)))!;
                this.histOptions(pics, g.pages, id, again);
                const of = [g.screen, g.name].filter(Boolean).join(" · ");
                foot(id ? name : of || "On Their Own", id ? `Option ${g.pages.findIndex((p) => p.id === id) + 1} of ${g.pages.length}${of ? ` for ${of}` : ""}` : "Choose an option to see it on the screen");
            } else if (!id) {
                const n = pics.createDiv({ cls: "vl-histnone" }); n.createDiv({ cls: "vl-hnt", text: "The screen on show is not in this list" }); n.createDiv({ text: "Choose one at the right." });
                foot(name, "Not on show");
            } else {
                const parts = this.histChanges(tab, id), kind = tab === "you" ? st.edits.get(id)?.kind : tab === "agent" && this.added(id) ? "new" : undefined, n = parts.filter((c) => c.id).length;
                this.histPair(pics, tab, id, this.histChosen(id, parts), again);
                const at = ago(st.since((tab === "agent" ? st.befores.get(id)?.path : st.edits.get(id)?.path) ?? ""));
                foot(name, `${kind === "removed" ? "Deleted" : kind === "new" ? "A new screen" : n ? `The whole screen, ${plural(n, "block")} changed` : parts.length ? "The whole screen" : "No change to the design"} · ${at}`);
            }
            if (!id) act("arrow-right", "Open", `Open ${name}`, true, () => this.histGo(to));
            else if (tab === "agent") {
                act("undo-2", "Revert", keyed("R", this.added(id) ? "Revert: delete this new screen" : "Revert"), false, () => { void this.histAct("undo"); });
                act("check", "Accept", keyed("A", "Accept"), true, () => { void this.histAct("keep"); });
            } else if (tab === "you") {
                act("check", "Mark Built", "The agent has built it: stop tracking these edits", false, () => { void this.histAct("built"); });
                act("clipboard-copy", "Copy The Changes", "Copy what changed, to paste to the agent with \"build it\"", true, (b) => this.copyEdits(b, [id]));
            } else {
                if (this.v.map) act("pencil", "Open", `${name} in Edit`, false, () => this.histGo(id));
                else act("network", "Show In Map", `${name} among the other screens`, false, () => this.setMode("map"));
                act("clipboard-copy", "Copy \u201cKeep This One\u201d", `Copy a message for the agent: keep ${name}`, true, (c) => {
                    // only its own group is decided: the agent leaves the screen's other options
                    const g = this.mockGroup(id), rest = g?.pages.filter((p) => p.id !== id).map((p) => p.name) ?? [];
                    if (g?.of) this.setPick(g.of, g.name);   // its options go when the agent's change to the screen is accepted
                    const text = `Keep this mock: ${on?.name ?? name} (${st.files.get(id) ?? st.dir})${g?.name ? `, for "${g.name}"${g.screen ? ` on ${g.screen}` : ""}` : ""}${rest.length ? `. Not chosen: ${rest.join(", ")}` : ""}\n`;
                    void this.forAgent(() => { c.win.navigator.clipboard.writeText(text).then(() => this.hint("Copied: paste it to the agent", c), () => this.writer("Keep this mock", text, () => { /* */ })); });
                });
            }
        } else {
            // nothing waiting: what it is for, the last step to undo, and where something does wait
            const [icon, title, text] = tab === "agent" ? [st.last ? "check" : "sparkles", st.last ? "All reviewed" : "Nothing to review", "The next screens the agent changes show up here."]
                : tab === "mock" ? ["git-fork", "No mocks", "Ask the agent for two or three options of a screen: they show here, side by side."]
                : this.doc.build ? ["check", "Nothing to build", "A screen you change waits here until the agent builds it."] : ["user", "Your edits are not tracked", "Switch it on once the agent builds the app from these screens."];
            // the icon stays in one place in every tab: what is under it only grows down (styles: .vl-hpics.is-none)
            pics.addClass("is-none");
            const n = pics.createDiv({ cls: "vl-histnone" }); setIcon(n.createDiv({ cls: "vl-hni" + (icon === "check" ? " is-done" : "") }), icon); n.createDiv({ cls: "vl-hnt", text: title }); n.createDiv({ cls: "vl-hnx", text });
            if (tab === "you") {
                track(n); const old = st.edits.size;
                if (!this.doc.build && old) n.createDiv({ text: `${old} earlier ${old === 1 ? "edit is" : "edits are"} no longer tracked.` }).createEl("button", { cls: "vl-hlink", text: "Clear" }).addEventListener("click", () => { void st.built([...st.edits.keys()]).then(() => { this.drawHistory(); this.hint("Cleared"); }); });
            }
            const next = HIST_TABS.find((t) => this.histList(t).length), k = next ? this.histList(next).length : 0;
            foot(st.last ? st.last.text.charAt(0).toUpperCase() + st.last.text.slice(1) : "", "");
            if (st.last) act("undo-2", "Undo Last", `Undo: ${st.last.text}`, false, () => { void this.undoLast(); });
            if (next) act(next === "mock" ? "git-fork" : next === "you" ? "user" : "sparkles", `See ${plural(k, next === "mock" ? "Mock" : next === "you" ? "Edit" : "Change")}`, "Open that tab", true, () => this.histPick(next));
            if (!f.childElementCount || (!st.last && !next)) f.remove();
        }
        if (list0) list0.scrollTop = keep;
        const chosen = list0?.querySelector<HTMLElement>(".vl-hpart.is-on") ?? list0?.querySelector<HTMLElement>(".vl-hset.is-on");
        if (!Platform.isMobile) {
            // its window made larger or smaller (its own observer: one from Obsidian's main window never hears a pop-out)
            let was = `${w.offsetWidth} ${w.offsetHeight}`;
            const ro = new (w.win as typeof window).ResizeObserver(() => {
                const now = `${w.offsetWidth} ${w.offsetHeight}`; if (!w.isConnected || now === was) return;
                was = now; w.toggleClass("is-narrow", w.offsetWidth < 560); for (const go of again) go();
            });
            ro.observe(w); this.histOff = () => ro.disconnect();
        }
        w.toggleClass("is-narrow", w.offsetWidth < 560);
        for (const go of again) go();
        // the chosen row in sight, once the window has its size
        if (chosen && list0) { const a = list0.getBoundingClientRect(), b = chosen.getBoundingClientRect(); if (b.top < a.top) list0.scrollTop += b.top - a.top - 6; else if (b.bottom > a.bottom) list0.scrollTop += b.bottom - a.bottom + 6; }
        if (Platform.isMobile) this.histKeys(w);   // (its own window: histKeysOn)
        if (focus || had) w.focus({ preventScroll: true });
    }
    // its own keys, wherever in it the focus is
    histKeys(w: HTMLElement) {
        w.addEventListener("keydown", (e) => {
            const tab = e.key === "Tab" && !e.shiftKey && keyOf("history") === "Tab"; if (e.key !== "Escape" && !tab) return;
            e.preventDefault(); e.stopPropagation(); if (tab) this.histToggle(); else this.openHistory(false);
        });
    }
    // History folded into a bar over the stage: the change on show, Before and After on the screen itself, the next change,
    // and the buttons (they act on the whole screen, so its name comes first)
    drawHistBar(focus: boolean) {
        const mid = this.wall?.parentElement, st = this.store; if (!mid || !st) return;
        const tab = this.histTab, list = this.histList(tab), id = this.histId(tab, list), page = this.page(id ?? ""), agent = tab === "agent";
        const w = (this.histWin = mid.createDiv({ cls: "vl-histbar", attr: { tabindex: "-1", role: "toolbar", "aria-label": "Review", "data-tab": tab } }));
        const keyed = (k: string, text: string) => (Platform.isMobile || KEY_ACTIONS.some((a) => keyOf(a.id) === k) ? text : `${text} (${k})`);
        const act = (icon: string, text: string, tip: string, cta: boolean, go: (b: HTMLElement) => void) => {
            const b = w.createEl("button", { cls: "vl-hbact" + (cta ? " mod-cta" : ""), attr: { "aria-label": tip } }); setIcon(b.createSpan(), icon); b.createSpan({ cls: "vl-hbt", text });
            b.addEventListener("click", () => go(b));
        };
        const who = (name: string, sub: string) => { const d = w.createDiv({ cls: "vl-hwho" }); d.createDiv({ cls: "vl-hwhon", text: name }); if (sub) d.createDiv({ cls: "vl-hwhos", text: sub }); };
        if (id) {
            const parts = this.histChanges(tab, id), cur = this.histChosen(id, parts), k = cur ? parts.indexOf(cur) : 0, i = list.indexOf(id);
            const step = (icon: string, tip: string, n: number, off: boolean) => this.btn(w, icon, tip, () => { this.histStep(n); this.histWin?.focus({ preventScroll: true }); }, off);
            step("chevron-left", "The change before", -1, i <= 0 && k <= 0);
            step("chevron-right", "The next change", 1, i >= list.length - 1 && k >= parts.length - 1);
            who(this.histName(id), [cur ? `${cur.name}${parts.length > 1 ? ` (${k + 1} of ${parts.length})` : ""}` : page ? ((agent ? this.added(id) : st.edits.get(id)?.kind === "new") ? "A new screen" : "") : "Deleted: nothing to see", list.length > 1 ? `screen ${i + 1} of ${list.length}` : ""].filter(Boolean).join(" · "));
            if (page) {
                const live = !this.v.map && this.current()?.id === id, old = this.histOld === id || (agent && this.holdBefore), was = !!this.histWas(tab, id);
                const names: [string, string][] = [["old", agent ? "Before" : "Last built"], ["now", agent ? "After" : "Now"]];
                const seg = w.createDiv({ cls: "vl-seg vl-hbseg" });
                for (const [v, name] of was ? names : names.slice(1)) {
                    const on = live && (v === "old") === old, b = seg.createEl("button", { cls: on ? "is-on" : "", text: name, attr: { "aria-pressed": String(on) } });
                    if (v === "old" && agent && !Platform.isMobile) b.setAttr("aria-label", `Before (or hold ${keyText(keyOf("before"))})`);
                    b.addEventListener("click", () => { if (v === "old") this.histSee(true); else if (this.histOld) this.histSee(false); else this.histGo(id); this.histWin?.focus({ preventScroll: true }); });
                }
            }
            if (agent) {
                act("undo-2", "Revert", keyed("R", "Revert the whole screen"), false, () => { void this.histAct("undo"); });
                act("check", "Accept", keyed("A", "Accept the whole screen"), true, () => { void this.histAct("keep"); });
            } else {
                act("check", "Mark Built", "The agent has built it: stop tracking these edits", false, () => { void this.histAct("built"); });
                act("clipboard-copy", "Copy The Changes", "Copy what changed, to paste to the agent with \"build it\"", true, (b) => this.copyEdits(b, [id]));
            }
        } else if (list.length) {
            const to = list.includes(this.histLast[tab] ?? "") ? this.histLast[tab]! : list[0];
            who("Nothing to review on this screen", `${list.length} ${list.length === 1 ? "screen" : "screens"} waiting`);
            act("arrow-right", "Open", `Open ${this.histName(to)}`, true, () => this.histGo(to));
        } else {
            who(agent ? "All reviewed" : "Nothing to build", st.last ? st.last.text.charAt(0).toUpperCase() + st.last.text.slice(1) : "");
            if (st.last) act("undo-2", "Undo Last", `Undo: ${st.last.text}`, false, () => { void this.undoLast(); });
        }
        const more = Platform.isMobile ? "" : ` (${keyText(keyOf("history"))})`;
        this.btn(w, "maximize-2", `The whole window${more}`, () => this.histFold(false)).addClass("vl-hbmore");
        this.btn(w, "x", "Close (Esc)", () => this.openHistory(false));
        const fit = () => { w.toggleClass("is-tight", w.offsetWidth < 700); w.toggleClass("is-slim", w.offsetWidth < 460); };
        const ro = new (w.win as typeof window).ResizeObserver(fit); ro.observe(w); this.histOff = () => ro.disconnect(); fit();
        this.histKeys(w); this.ringChanged(); this.histInSight();
        if (focus) w.focus({ preventScroll: true });
    }
    // zoomed in: the change the bar names, scrolled to when it is out of sight
    histInSight() {
        const id = this.histId(), part = id ? this.histChosen(id, this.histChanges(this.histTab, id)) : undefined; if (!part?.id || this.v.map || this.v.fit) return;
        const el = this.wall.querySelector<HTMLElement>(`.vl-screen .vl-block[data-block="${part.id}"]`); if (!el) return;
        const a = this.wall.getBoundingClientRect(), b = el.getBoundingClientRect();
        if (b.bottom < a.top + 40 || b.top > a.bottom - 100 || b.right < a.left + 40 || b.left > a.right - 40) { this.wall.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2; this.wall.scrollTop += b.top + b.height / 2 - a.top - a.height / 2; }
    }
    // a picture in History, a button: a name, and an eye on the one the screen shows
    histCard(el: HTMLElement, name: string, on: boolean, tip: string, go: () => void) {
        const c = el.createEl("button", { cls: "vl-hcard" + (on ? " is-on" : ""), attr: { "aria-pressed": String(on) } }), h = c.createSpan({ cls: "vl-hcardh" });
        h.createSpan({ cls: "vl-hcardn", text: name });
        if (on) { const e = h.createSpan({ cls: "vl-heye" }); setIcon(e.createSpan(), "eye"); e.createSpan({ cls: "vl-heyet", text: "On screen" }); }
        setTooltip(c, tip, { placement: "top" }); c.addEventListener("click", () => { go(); this.histWin?.focus({ preventScroll: true }); });
        return c.createSpan({ cls: "vl-hfig" });
    }
    // sharp: on whole pixels of the display (a middle can fall between two)
    crisp(v: number) { const k = this.root?.win.devicePixelRatio || 1; return Math.round(v * k) / k; }
    crispAt(el: HTMLElement) { el.style.removeProperty("left"); el.style.removeProperty("top"); const b = el.getBoundingClientRect(); el.setCssStyles({ left: `${this.crisp(b.left) - b.left}px`, top: `${this.crisp(b.top) - b.top}px` }); }
    // the options for one screen as they look, in the grid that shows them largest: phones stand in a row, wide screens
    // stack; a last row that is not full is centred. More than six: rows as for six, and it scrolls
    histOptions(el: HTMLElement, pages: Page[], id: string | undefined, again: (() => void)[]) {
        const row = el.createDiv({ cls: "vl-hcards is-mock" }), GAP = 12, n = pages.length;
        // names without what they all begin with ("Pay · sort · as chips", "Pay · sort · as a list": As chips, As a list)
        const names = pages.map((p) => p.name.replace(/\s*·\s*mock$/i, "")); let head = "";
        for (const part of names[0].split(" · ")) { const h = `${head}${part} · `; if (!names.every((x) => x.startsWith(h) && x.length > h.length)) break; head = h; }
        const bare = n > 1 && !!head;
        const cards = pages.map((p, i) => {
            const name = bare ? names[i].charAt(head.length).toUpperCase() + names[i].slice(head.length + 1) : names[i];
            const fig = this.histCard(row, name, p.id === id, names[i], () => this.histShow(p.id));
            return { p, fig, card: fig.parentElement!, tw: 0 };
        });
        again.push(() => {
            row.toggleClass("is-more", n > 6);
            const w = row.clientWidth, h = row.clientHeight, m = Math.min(n, 6); if (w < 40 || h < 40) return;
            const cell = (c: number) => { const r = Math.ceil(m / c), cw = (w - (c - 1) * GAP) / c, ch = (h - (r - 1) * GAP) / r, small = cw < 150 || ch < 230, slim = cw < 120; return { c, cw, ch, small, slim, pw: cw - (small ? 16 : 24), ph: ch - (slim ? 52 : small ? 40 : 54) }; };
            const area = (g: ReturnType<typeof cell>) => (g.pw < 24 || g.ph < 24 ? 0 : pages.reduce((t, p) => { const { W, H } = this.screen(p), k = Math.min(g.pw / W, g.ph / H); return t + W * k * H * k; }, 0));
            let best = cell(1); for (let c = 2; c <= m; c++) { const g = cell(c); if (area(g) > area(best) * 1.02) best = g; }
            const last = n % best.c, from = n - last;
            row.toggleClass("is-small", best.small); row.toggleClass("is-slim", best.slim);
            row.setCssStyles({ gridTemplateColumns: `repeat(${best.c * 2}, minmax(0, 1fr))`, gridAutoRows: `${Math.floor(best.ch)}px` });
            for (const [i, x] of cards.entries()) {
                x.card.setCssStyles({ gridColumn: `${last && i === from ? `${best.c - last + 1} / ` : ""}span 2` });
                const { W, H } = this.screen(x.p), tw = Math.floor(W * Math.min(x.fig.clientWidth / W, x.fig.clientHeight / H));
                if (tw < 8 || tw === x.tw) continue;
                x.tw = tw; x.fig.empty();
                const el = this.picSharp(x.p, tw);
                x.fig.appendChild(el); this.crispAt(el);
            }
            joinLines(row);   // drawn before they were in the window: attached lines find their ends now
            const on = cards.find((x) => x.p.id === id)?.card; if (on && on.offsetTop + on.offsetHeight > row.offsetTop + row.scrollTop + h) row.scrollTop = on.offsetTop - row.offsetTop;
        });
    }
    // a change as two pictures at one scale: the screen as it was and as it is, drawn as it looks, the changed block ringed.
    // Moved or resized: its new size and distances too, only those that changed. Under them, what a picture cannot say
    histPair(el: HTMLElement, who: HistTab, id: string, part: Change | undefined, again: (() => void)[]) {
        const now = this.page(id), was = this.histWas(who, id), live = !this.v.map && this.current()?.id === id, old = this.histOld === id;
        const row = el.createDiv({ cls: `vl-hcards is-${who}` }), key = Platform.isMobile || who !== "agent" ? "" : ` (hold ${keyText(keyOf("before"))})`;
        const a = this.histCard(row, who === "agent" ? "Before" : "Last built", live && old, was && now ? `See it on the screen${key}` : "", () => { if (was && now) { this.histSee(true); this.histAside(); } });
        const b = this.histCard(row, who === "agent" ? "After" : "Now", live && !old, now ? "See it on the screen" : "", () => { if (!now) return; if (old) this.histSee(false); else this.histGo(id); this.histAside(); });
        const size = (p: Page | undefined) => { const d = deviceOf(p?.device ?? this.doc.device); return part?.land ? { W: d.h, H: d.w } : { W: d.w, H: d.h }; };
        const blocks = (p: Page | undefined) => (part?.land ? p?.land : p?.blocks) ?? [], me = (p: Page | undefined) => blocks(p).find((q) => q.id === part?.id);
        const edges = (p: Page | undefined) => { const q = me(p), s = size(p); return q ? [q.x, q.y, s.W - q.x - q.w, s.H - q.y - q.h] : null; };
        const ea = edges(was), eb = edges(now), sa = size(was), sb = size(now);
        const num = (v: number, o?: number) => (o !== undefined && v !== o && Math.round(v) === Math.round(o) ? v.toFixed(1) : String(Math.round(v)));
        const moved = ea && eb ? ea.map((v, i) => v !== eb[i]) : [], side = moved[0] || moved[2] ? 76 : 8, end = moved[1] || moved[3] ? 24 : 8;   // room round both for the numbers that stick out
        const pics = new Map<HTMLElement, number>();   // drawn at this width
        const paint = (fig: HTMLElement, p: Page | undefined, text: string, mine: number[] | null, other: number[] | null, hot: boolean) => {
            if (!p) { if (!fig.childElementCount) fig.createSpan({ cls: "vl-hempty", text }); return; }
            const s = size(p), k = Math.min((fig.clientWidth - side) / Math.max(was ? sa.W : 0, now ? sb.W : 0), (fig.clientHeight - end) / Math.max(was ? sa.H : 0, now ? sb.H : 0)), tw = Math.floor(s.W * k);
            if (tw < 8 || pics.get(fig) === tw) return;
            pics.set(fig, tw); fig.empty();
            const z = tw / s.W, fr = fig.createSpan({ cls: "vl-hframe" + (hot ? " is-now" : "") }), q = me(p);
            fr.appendChild(this.picSharp(p, tw, !!part?.land)); this.crispAt(fr);
            const mid = (e: HTMLElement, x: number, y: number) => e.setCssStyles({ left: `${this.crisp(x - e.offsetWidth / 2)}px`, top: `${this.crisp(y - e.offsetHeight / 2)}px` });
            if (!q) {
                const label = part?.id ? (hot ? "Removed" : "Not there yet") : was && now && (sa.W !== sb.W || sa.H !== sb.H) ? `${s.W} × ${s.H}` : "";
                if (label) mid(fr.createSpan({ cls: "vl-hsize", text: label }), s.W * z / 2, s.H * z / 2);
                return;
            }
            // the ring just outside the block, cut at the screen's edge
            const l = Math.max(0, this.crisp(q.x * z) - 3), t = Math.max(0, this.crisp(q.y * z) - 3), r = Math.min(tw, this.crisp((q.x + q.w) * z) + 3), b = Math.min(Math.round(s.H * z), this.crisp((q.y + q.h) * z) + 3);
            fr.createSpan({ cls: "vl-hring" }).setCssStyles({ left: `${l}px`, top: `${t}px`, width: `${Math.max(6, r - l)}px`, height: `${Math.max(6, b - t)}px` });
            if (!mine || !other) return;
            const cx = Math.max(0, Math.min(s.W, q.x + q.w / 2)) * z, cy = Math.max(0, Math.min(s.H, q.y + q.h / 2)) * z;
            for (const [i, sd] of ["l", "t", "r", "b"].entries()) {
                if (!moved[i]) continue;
                const c = fr.createSpan({ cls: "vl-hnum", text: num(mine[i], other[i]) });
                if (sd === "l") mid(c, 5 - c.offsetWidth / 2, cy); else if (sd === "r") mid(c, s.W * z - 5 + c.offsetWidth / 2, cy); else mid(c, cx, sd === "t" ? 0 : s.H * z);
            }
            const o = me(p === was ? now : was); if (!o || (o.w === q.w && o.h === q.h)) return;
            const n = fr.createSpan({ cls: "vl-hsize", text: `${num(q.w, o.w)} × ${num(q.h, o.h)}` }), under = (q.y + q.h) * z + 16;
            mid(n, Math.max(n.offsetWidth / 2 + 2, Math.min(s.W * z - n.offsetWidth / 2 - 2, cx)), under < s.H * z - 20 ? under : Math.max(20, q.y * z - 16));   // under the block, or over it at the foot
        };
        again.push(() => { paint(a, was, "Not there yet", ea, eb, false); paint(b, now, "Deleted", eb, ea, true); joinLines(row); });
        if (!part?.tags.length) return;
        const tags = el.createDiv({ cls: "vl-htags" });
        for (const t of part.tags) {
            const g = tags.createSpan({ cls: "vl-htag" + (t.tone ? " is-" + t.tone : "") }); g.createSpan({ text: t.text });
            const arrow = () => setIcon(g.createSpan({ cls: "vl-htagi" }), "arrow-right");
            const dot = (v: string) => { const d = g.createSpan({ cls: "vl-hdot" + (v ? "" : " is-none"), attr: { "aria-label": v || "none" } }); if (v) d.style.background = colorOf(this.theme, v); };
            if (t.dots) { dot(t.dots[0]); arrow(); dot(t.dots[1]); }
            if (t.words) { g.createSpan({ cls: "is-was", text: t.words[0] }); arrow(); g.createSpan({ text: t.words[1] }); }
        }
    }
    histDone(ids: string[], what: string) { return `${ids.length > 1 ? `${ids.length} screens` : this.histName(ids[0])} ${what}`; }
    // the last accept, revert or build undone: its files written back, unless they changed since
    async undoLast() {
        const st = this.store, l = st?.last; if (!st || !l) return;
        if (this.dirty) { this.hint("Save or undo your own edits first", undefined, false); return; }
        const ok = await st.undoLast();
        this.dropMap(); await this.outside(); this.draw();
        this.hint(ok ? `Undone: ${l.text}` : "Changed since: not undone", undefined, ok);
        if (ok && this.histOpen) { const t = HIST_TABS.find((x) => this.histList(x).includes(l.ids[0])); if (t) { this.histTab = t; this.histShow(l.ids[0]); } }
    }
    // Revert All: each screen back as it was, then the folder read once. Not over unsaved work (as one Undo)
    async undoChanges(ids: string[]) {
        if (!this.store) return;
        if (this.dirty) { this.hint("Save or undo your own edits first", undefined, false); return; }
        if (!this.revertOk(ids)) return;
        const st = this.store;
        await st.recorded(this.histDone(ids, "reverted"), ids, [...ids.flatMap((id) => [st.befores.get(id)?.path, st.files.get(id)]), ids.some((id) => this.added(id)) ? st.docPath : undefined], async () => { for (const id of ids) await st.restore(id); });
        this.dropMap();
        await this.outside(); this.draw();
        this.hint(ids.length > 1 ? `${ids.length} screens reverted` : "Reverted");
    }
    // the switch in History: written to _doc.json at once (no Save), as the Colours window's Save does
    async setBuild(on: boolean) {
        if (!this.store) return;
        await this.store.setBuild(this.doc, on);
        const sv = JSON.parse(this.saved) as Doc;
        for (const d of [this.doc, sv]) { if (on) d.build = true; else delete d.build; }
        this.saved = serialiseDoc(sv);
        this.draftPut(); this.dropMap(); this.draw(); this.drawHistory();
        this.hint(on ? "Built into code: your edits are tracked from now" : "Not built into code: edits are no longer tracked");
    }
    lookOpen = false; lookWin: HTMLElement | null = null; lookOff: (() => void) | null = null;
    openLooks(on: boolean) { if (!on) this.colourSpot(null); this.lookOpen = on; if (on) this.openDevice(false); this.drawLooks(on); this.drawBar(); }
    // Obsidian's settings on Vellum's tab (or on one of its own tabs), above the editor: its own window (newer Obsidian) or
    // the main one, brought to the front once it is open (and again a moment later: a new window may take the focus back as
    // it appears). Its own window on another screen than the editor's is moved to the middle of the editor's window.
    openSettings(tab?: string) {
        const set = (this.plugin.app as unknown as { setting?: { open(): void; openTabById(id: string): void; activeTab?: { display(): void } | null; win?: Window } }).setting;
        if (!set || !this.root) return;
        set.open(); set.openTabById(this.plugin.manifest.id);
        if (tab) { setLocal("vellum:settab", tab); set.activeTab?.display(); }
        const mine = this.root.win;
        const up = () => { if (set.win && set.win !== window && set.win !== mine) toScreenOf(set.win, mine); raise(set.win ?? window); };
        up(); for (const ms of [120, 400]) window.setTimeout(up, ms);
    }
    drawLooks(focus = false) {
        const R = this.root, keep = this.lookWin?.querySelector(".vl-devwinb")?.scrollTop ?? 0;
        const had = !!this.lookWin && this.lookWin.contains(R?.doc.activeElement ?? null);
        this.lookWin?.remove(); this.lookWin = null; this.lookOff?.(); this.lookOff = null;
        if (!R?.isConnected || !this.lookOpen) return;
        const w = (this.lookWin = R.createDiv({ cls: "vl-devwin vl-lookwin" + (Platform.isMobile ? " is-sheet" : ""), attr: { tabindex: "-1", role: "dialog" } }));
        const head = w.createDiv({ cls: "vl-devwinh" });
        this.namedBy(w, head.createSpan({ text: "Colours" }));
        head.createSpan({ cls: "vl-devwinsub" });
        this.btn(head, "x", "Close (Esc)", () => this.openLooks(false)).addClass("vl-close");
        w.createDiv({ cls: "vl-lookbar" });
        const body = w.createDiv({ cls: "vl-devwinb" });
        this.looksPanel(body);
        this.lookBar();
        body.scrollTop = keep;
        // under its button in the top bar
        const btn = this.bar?.querySelector<HTMLElement>(".vl-themebtn");
        if (!Platform.isMobile && btn) {
            const rr = R.getBoundingClientRect(), br = btn.getBoundingClientRect();
            w.style.left = `${Math.max(8, Math.min(br.left - rr.left, rr.width - 330))}px`;
            w.style.top = `${br.bottom - rr.top + 6}px`;
            w.style.maxHeight = `${Math.max(240, rr.bottom - br.bottom - 20)}px`;
        }
        const doc = R.doc;
        const outside = (e: PointerEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t || w.contains(t) || t.closest(".vl-themebtn, .vl-menu, .menu") || this.picker?.el.contains(t)) return;
            this.lookOpen = false; this.drawLooks();
            this.bar?.querySelector(".vl-themebtn")?.removeClass("is-on");
        };
        doc.addEventListener("pointerdown", outside, true);
        this.lookOff = () => doc.removeEventListener("pointerdown", outside, true);
        w.addEventListener("keydown", (e) => { if (e.key === "Escape" && !this.picker) { e.preventDefault(); e.stopPropagation(); this.openLooks(false); } });
        if (focus || had) w.focus({ preventScroll: true });
    }
    // ---- Export: screens as pictures (PNG, or SVG in real shapes), the Map as one, or the design as one JSON file. Drawn in the theme on show
    expOpen = false; expWin: HTMLElement | null = null; expOff: (() => void) | null = null; expBusy = false;
    expIds = new Set<string>();   // Several: the screens ticked
    expCfg: ExpCfg | null = null;
    // the choices, kept on the device
    get exp(): ExpCfg {
        if (!this.expCfg) { let raw: Partial<ExpCfg> = {}; try { raw = JSON.parse(getLocal("vellum:export") ?? "{}") as Partial<ExpCfg>; } catch { /* */ } this.expCfg = { ...EXP_DEFAULT, ...raw }; }
        return this.expCfg;
    }
    // no screens yet (#269): the empty state, the agent's way first (a prompt that names the guide and this folder), then
    // drawing one yourself
    drawFirst(wall: HTMLElement) {
        const n = wall.createDiv({ cls: "vl-firstrun" }).createDiv({ cls: "vl-histnone" });
        setIcon(n.createDiv({ cls: "vl-hni" }), "smartphone");
        n.createDiv({ cls: "vl-hnt", text: "No Screens Yet" });
        n.createDiv({ cls: "vl-hnx", text: this.store ? "Let your agent write them from VELLUM.md, or draw one yourself." : "Draw the first one." });
        const acts = n.createDiv({ cls: "vl-firstacts" });
        if (this.store) {
            const ag = acts.createEl("button", { cls: "vl-act", attr: { "aria-label": "Copy a prompt that sends your agent to VELLUM.md and this design's folder" } });
            setIcon(ag.createSpan(), "clipboard-copy"); ag.appendText("Copy A Prompt For Your Agent");
            ag.addEventListener("click", () => { void this.copyPrompt(ag); });
        }
        const nw = acts.createEl("button", { cls: "vl-act mod-cta" }); setIcon(nw.createSpan(), "plus"); nw.appendText("New Screen");
        nw.addEventListener("click", () => this.addPage());
    }
    // the guide (VELLUM.md beside the design's folder, written now if it isn't there) and where the screens go
    async copyPrompt(at: HTMLElement) {
        const st = this.store; if (!st) return;
        const up = st.dir.includes("/") ? st.dir.slice(0, st.dir.lastIndexOf("/")) : "";
        let guide = up ? `${up}/${GUIDE_FILE}` : "";
        if (up) await writeGuide(this.plugin.app, up, this.plugin.manifest.version).catch(() => null).then((p) => { if (p === null && !this.plugin.app.vault.getAbstractFileByPath(guide)) guide = ""; });
        const text = `Read ${guide || "Vellum's agent guide (VELLUM.md; the command Vellum: Add the agent guide writes it)"} in my vault.\nWrite each page of my app as a Vellum screen in ${st.dir}, then tell me the folder.\nWhen I ask for options, make them as Vellum mocks, not as a web page.\n`;
        at.win.navigator.clipboard.writeText(text).then(() => this.hint("Copied: paste it to your agent", at), () => this.writer("A prompt for your agent", text, () => { /* */ }));
    }
    // ---- the design's rules (#182): kept in _doc.json, checked on every real screen, given to agents by the guide
    rulesOpen = false; rulesWin: HTMLElement | null = null; rulesOff: (() => void) | null = null; rulesTab: "rules" | "broken" = "rules"; rulesAt = -1;
    private foundKey = ""; private foundList: Finding[] = [];
    // what breaks a rule, worked out again only when the design changed
    found(): Finding[] {
        const k = this.doc.rules?.length ? JSON.stringify(this.doc) : "";
        if (k !== this.foundKey) { this.foundKey = k; this.foundList = k ? checkRules(this.doc, (p, land) => this.screen(p, land)) : []; }
        return this.foundList;
    }
    openRules(on: boolean, broken = false) {
        this.rulesOpen = on;
        if (on) { this.openDevice(false); if (this.lookOpen) this.openLooks(false); if (this.expOpen) this.openExport(false); if (broken) this.rulesTab = "broken"; }
        this.drawRules(on); this.drawBar(); this.ringRules();
    }
    // a change to the rules is written into _doc.json at once (as the Built Into Code switch is): the agent reads what the
    // window shows, with no Save. Not an undo step: undo leaves the rules as they are
    setRules(fn: (l: NonNullable<Doc["rules"]>) => void) {
        const put = (d: Doc) => { const l = (d.rules ?? []).map((r) => ({ ...r })); fn(l); const keep = l.filter((r) => r.check || r.text !== undefined); if (keep.length) d.rules = keep; else delete d.rules; };
        put(this.doc);
        const sv = JSON.parse(this.saved) as Doc; if (this.doc.rules) sv.rules = this.doc.rules.map((r) => ({ ...r })); else delete sv.rules;
        this.saved = serialiseDoc(sv);
        if (this.store) void this.store.saveRules(this.doc).catch(() => new Notice("Vellum: the rules couldn't be written to _doc.json"));
        this.drawBar(); this.drawRules(true); this.ringRules(); if (this.v.map) this.draw();
    }
    // a finding: its screen opened in Edit, the part ringed
    ruleGo(i: number) {
        const f = this.found()[i]; if (!f) return;
        this.rulesAt = i;
        const p = this.page(f.page);
        if (p) { if (this.v.map || this.v.show) this.setMode("edit"); if (this.current()?.id !== p.id || this.land !== !!f.land) { this.setView({ page: p.id, ...(this.land !== !!f.land ? { land: !!f.land } : {}) }); this.draw(); } }
        this.drawRules(true); this.ringRules();
    }
    // the parts of the screen on show that break a rule: ringed in red, what breaks it beside them (while the window is open)
    ringRules() {
        this.wall?.querySelectorAll(".vl-block.is-rule").forEach((e) => e.removeClass("is-rule", "is-at"));
        this.wall?.querySelectorAll(".vl-ruletag").forEach((e) => e.remove());
        const cur = this.current(); if (!this.rulesOpen || this.v.map || !cur) return;
        const all = this.found(), at = all[this.rulesAt], done = new Set<string>();
        for (const f of all) {
            if (f.page !== cur.id || !!f.land !== this.land || !f.block) continue;
            this.wall?.querySelectorAll<HTMLElement>(`.vl-screen .vl-block[data-block="${f.block}"]`).forEach((e) => {
                e.addClass("is-rule"); if (f === at) e.addClass("is-at");
                if (!done.has(f.block!) && e.parentElement) {   // over the block's top left, beside it: a block clips what is inside it
                    done.add(f.block!);
                    const tg = e.parentElement.createDiv({ cls: "vl-ruletag", text: tagText(all.filter((g) => g.page === f.page && g.block === f.block && !!g.land === !!f.land).map((g) => g.what)) });
                    tg.setCssStyles({ left: `${e.offsetLeft}px`, top: `${e.offsetTop}px` });
                }
            });
        }
    }
    drawRules(focus = false) {
        const R = this.root;
        this.rulesWin?.remove(); this.rulesWin = null; this.rulesOff?.(); this.rulesOff = null;
        if (!R?.isConnected || !this.rulesOpen) return;
        const all = this.found(), rules = this.doc.rules ?? [];
        const w = (this.rulesWin = R.createDiv({ cls: "vl-devwin vl-rulewin" + (Platform.isMobile ? " is-sheet" : ""), attr: { tabindex: "-1", role: "dialog" } }));
        const head = w.createDiv({ cls: "vl-devwinh" });
        this.namedBy(w, head.createSpan({ text: "Rules" }));
        head.createSpan({ cls: "vl-devwinsub", text: `for ${(this.store?.dir ?? "").split("/").pop() || "this design"}` });
        this.btn(head, "x", "Close (Esc)", () => this.openRules(false)).addClass("vl-close");
        const tabs = w.createDiv({ cls: "vl-ruletabs", attr: { role: "tablist" } });
        const tab = (t: "rules" | "broken", icon: string, name: string, n: number) => {
            const on = this.rulesTab === t, b = tabs.createEl("button", { cls: "vl-ruletab" + (on ? " is-on" : "") + (t === "broken" && n ? " is-bad" : ""), attr: { role: "tab", "aria-selected": String(on) } });
            setIcon(b.createSpan({ cls: "vl-ruletabi" }), icon); b.createSpan({ text: name }); b.createSpan({ cls: "vl-ruletabn", text: String(n) });
            b.addEventListener("click", () => { this.rulesTab = t; this.drawRules(true); });
        };
        tab("rules", "list", "Rules", rules.filter((r) => (r.check && !r.off) || r.text).length); tab("broken", "triangle-alert", "Broken", all.length);
        const body = w.createDiv({ cls: "vl-devwinb vl-ruleb" }), foot = w.createDiv({ cls: "vl-expfoot vl-rulefoot" }), acts = createDiv({ cls: "vl-acts" });
        if (this.rulesTab === "rules") {
            body.createDiv({ cls: "vl-ruleh", text: "Checked On Every Screen" });
            for (const c of CHECKS) {
                const info = CHECK_INFO[c], i = rules.findIndex((r) => r.check === c), r = rules[i], on = !!r && !r.off, n = all.filter((f) => f.check === c).length;
                const row = body.createDiv({ cls: "vl-rulerow" + (on ? "" : " is-off") });
                setIcon(row.createSpan({ cls: "vl-rulei" }), info.icon);
                const nm = row.createSpan({ cls: "vl-rulen", text: info.name }); setTooltip(nm, info.tip, { placement: "top" });
                const val = info.n || c === "words" ? row.createDiv({ cls: "vl-rulev" }) : null;
                if (!val) row.addClass("no-val");   // the name takes the value's room
                if (info.n && val) {
                    const box = val.createDiv({ cls: "vl-custom vl-rulenum" }), inp = box.createEl("input", { attr: { type: "number", min: "1", max: "400", step: "1", "aria-label": `${info.name} in points` } });
                    inp.value = String(r?.n ?? info.n); box.createSpan({ text: info.unit ?? "" });
                    const take = () => { const v = Number(inp.value); if (v > 0 && v <= 400) this.setRules((l) => { const q = l.find((x) => x.check === c); if (q) q.n = v; else l.push({ check: c, n: v }); }); else inp.value = String(r?.n ?? info.n); };
                    inp.addEventListener("change", take); inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); take(); } });
                } else if (c === "words" && val) {
                    const inp = val.createEl("input", { cls: "vl-rulewords", attr: { type: "text", "aria-label": "Words a button may not say, with commas between", placeholder: WORDS_DEFAULT.join(", ") } });
                    inp.value = (r?.words ?? WORDS_DEFAULT).join(", ");
                    const take = () => { const l2 = inp.value.split(",").map((x) => x.trim()).filter(Boolean); this.setRules((l) => { const q = l.find((x) => x.check === c); if (q) { if (l2.length) q.words = l2; else delete q.words; } else l.push({ check: c, ...(l2.length ? { words: l2 } : {}) }); }); };
                    inp.addEventListener("change", take); inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); take(); } });
                }
                const st = row.createSpan({ cls: "vl-rulest" });
                if (on && n) { st.addClass("is-bad"); st.setText(String(n)); setTooltip(st, `${n} ${n === 1 ? "part breaks" : "parts break"} it: see Broken`, { placement: "top" }); st.addEventListener("click", () => { this.rulesTab = "broken"; this.drawRules(true); }); }
                else if (on) { setIcon(st, "check"); setTooltip(st, "Kept on every screen", { placement: "top" }); }
                new ToggleComponent(row.createDiv({ cls: "vl-ruletg" })).setValue(on).setTooltip(on ? "Checked: click to stop checking it" : "Not checked: click to check it").onChange((v) => this.setRules((l) => {
                    const q = l.find((x) => x.check === c);
                    if (q) { if (v) delete q.off; else q.off = true; } else if (v) l.push({ check: c, ...(info.n ? { n: info.n } : {}) });
                }));
            }
            body.createDiv({ cls: "vl-ruleh", text: "For People And Agents" });
            rules.forEach((r, i) => {
                if (r.check) return;
                const row = body.createDiv({ cls: "vl-rulerow is-text" }); setIcon(row.createSpan({ cls: "vl-rulei" }), "quote");
                const inp = row.createEl("input", { cls: "vl-ruletext", attr: { type: "text", "aria-label": "A rule in words", placeholder: "A rule in words, for people and agents" } }); inp.value = r.text ?? "";
                const take = () => this.setRules((l) => { const t = inp.value.trim(); if (t) l[i].text = t; else l.splice(i, 1); });
                inp.addEventListener("change", take); inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
                if (!r.text) window.setTimeout(() => inp.focus());
                this.btn(row, "x", "Delete this rule", () => this.setRules((l) => { l.splice(i, 1); })).addClass("vl-ruledel");
            });
            const add = body.createEl("button", { cls: "vl-ruleadd" }); setIcon(add.createSpan(), "plus"); add.appendText("Add A Rule");
            setTooltip(add, "A rule in words that can't be checked: how things are said, what goes where", { placement: "top" });
            add.addEventListener("click", () => this.setRules((l) => { l.push({ text: "" }); }));
            const out = this.doc.pages.filter((p) => !p.mock).reduce((n, p) => n + [...p.blocks, ...(p.land ?? [])].filter((b) => b.rules === false).length, 0);
            foot.createDiv({ cls: "vl-frameinfo", text: (all.length ? `${new Set(all.map((f) => f.page)).size} ${new Set(all.map((f) => f.page)).size === 1 ? "screen breaks" : "screens break"} a rule` : rules.some((r) => r.check && !r.off) ? "Every screen keeps the rules" : "No rules checked yet") + (out ? ` · ${out} ${out === 1 ? "block" : "blocks"} left out` : "") });
        } else {
            // the empty state as Review's: its icon in one place whatever it says
            if (!all.length) {
                const on = rules.some((r) => r.check && !r.off); body.addClass("is-none");
                const n = body.createDiv({ cls: "vl-histnone" });
                setIcon(n.createDiv({ cls: "vl-hni" + (on ? " is-done" : "") }), on ? "check" : "scale");
                n.createDiv({ cls: "vl-hnt", text: on ? "Nothing Broken" : "No Rules On" });
                n.createDiv({ cls: "vl-hnx", text: on ? "Every screen keeps the design's rules." : "Turn some on in Rules: they are checked on every screen." });
            }
            const order = this.order().filter((p) => all.some((f) => f.page === p.id));
            for (const p of order) {
                const h = body.createDiv({ cls: "vl-rulescr" }); setIcon(h.createSpan({ cls: "vl-rulei" }), "smartphone"); h.createSpan({ text: p.name });
                all.forEach((f, i) => {
                    if (f.page !== p.id) return;
                    const b = body.createEl("button", { cls: "vl-rulehit" + (i === this.rulesAt ? " is-on" : "") }), r = rules[f.rule];
                    setIcon(b.createSpan({ cls: "vl-rulei" }), CHECK_INFO[f.check].icon);
                    const t = b.createDiv({ cls: "vl-rulehitt" }); t.createDiv({ text: r ? ruleText(r) : CHECK_INFO[f.check].name }); t.createDiv({ cls: "vl-rulehitw", text: f.what });
                    b.addEventListener("click", () => this.ruleGo(i));
                });
            }
            const at = all[this.rulesAt];
            foot.createDiv({ cls: "vl-frameinfo", text: all.length ? (at ? `${this.page(at.page)?.name ?? ""} · ${this.rulesAt + 1} of ${all.length}` : `${all.length} ${all.length === 1 ? "part breaks" : "parts break"} a rule`) : "Nothing broken" });
        }
        foot.appendChild(acts);
        const act = (icon: string, text: string, tip: string, cta: boolean, off: boolean, go: () => void) => { const b = acts.createEl("button", { cls: "vl-act" + (cta ? " mod-cta" : ""), attr: { "aria-label": tip } }); setIcon(b.createSpan(), icon); b.appendText(text); b.disabled = off; b.addEventListener("click", go); };
        act(this.rulesTab === "broken" ? "arrow-down" : "scan-eye", this.rulesTab === "broken" ? "Next" : "Show Them", this.rulesTab === "broken" ? "The next part that breaks a rule, on its screen" : "Open the first screen that breaks a rule", true, !all.length, () => { if (this.rulesTab !== "broken") this.rulesTab = "broken"; this.ruleGo((this.rulesAt + 1) % all.length); });
        act("copy", "Copy For The Agent", "What breaks a rule, screen by screen, with the files: paste it to the agent to fix", false, !all.length, () => this.copyBroken(acts));
        body.scrollTop = 0;
        const btn = this.bar?.querySelector<HTMLElement>(".vl-rulebtn");
        if (!Platform.isMobile && btn) {
            const rr = R.getBoundingClientRect(), br = btn.getBoundingClientRect();
            // by the edge of the button right of it: this one grows and shrinks (N Broken Screens or none), that one doesn't
            const edge = (btn.nextElementSibling as HTMLElement | null)?.getBoundingClientRect().left ?? br.right;   // the next button: still whatever this one says
            w.style.left = `${Math.max(8, Math.min(edge - rr.left - 326, rr.width - 330))}px`;
            w.style.top = `${br.bottom - rr.top + 6}px`;
            w.style.maxHeight = `${Math.max(240, rr.bottom - br.bottom - 20)}px`;
        }
        const doc = R.doc, outside = (e: PointerEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t || w.contains(t) || t.closest(".vl-rulebtn, .menu, .tooltip")) return;
            this.openRules(false);
        };
        doc.addEventListener("pointerdown", outside, true);
        this.rulesOff = () => doc.removeEventListener("pointerdown", outside, true);
        w.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.openRules(false); } });
        if (focus) w.focus({ preventScroll: true });
    }
    // what breaks a rule, as lines for the agent: the screen, its file, the rule, what breaks it
    copyBroken(at?: HTMLElement) {
        if (this.dirty) { void this.forAgent(() => this.copyBroken(at)); return; }
        const all = this.found(), rules = this.doc.rules ?? []; if (!all.length) return;
        const parts = this.order().filter((p) => all.some((f) => f.page === p.id)).map((p) => `${p.name} (${this.store?.files.get(p.id) ?? ""}):\n` + all.filter((f) => f.page === p.id).map((f) => `- ${rules[f.rule] ? ruleText(rules[f.rule]) : f.check}: ${f.what}${f.block ? ` (block ${f.block}${f.item ? `, item ${f.item}` : ""})` : ""}`).join("\n"));
        const text = `These screens break the design's rules (in _doc.json). Fix them:\n\n${parts.join("\n\n")}\n`;
        (at?.win ?? this.root?.win ?? window).navigator.clipboard.writeText(text).then(() => this.hint("Copied: paste it to the agent", at), () => this.writer("What breaks a rule", text, () => { /* */ }));
    }
    openExport(on: boolean) {
        this.expOpen = on;
        if (on) { this.openDevice(false); if (this.lookOpen) this.openLooks(false); if (this.histOpen) this.openHistory(false); }
        this.drawExport(on); this.drawBar();
    }
    // the screens an export takes, in the list's order
    expPages(): Page[] {
        const x = this.exp, all = this.order(), cur = this.current();
        if (x.what === "one") return cur ? [cur] : [];
        if (x.what === "some") return all.filter((p) => this.expIds.has(p.id));
        return all.filter((p) => x.mocks || !p.mock);
    }
    drawExport(focus = false) {
        const R = this.root, keep = this.expWin?.querySelector(".vl-devwinb")?.scrollTop ?? 0;
        this.expWin?.remove(); this.expWin = null; this.expOff?.(); this.expOff = null;
        if (!R?.isConnected || !this.expOpen) return;
        const x = this.exp, json = x.kind === "json", set = (v: Partial<ExpCfg>) => { Object.assign(x, v); try { setLocal("vellum:export", JSON.stringify(x)); } catch { /* */ } this.drawExport(true); };
        const w = (this.expWin = R.createDiv({ cls: "vl-devwin vl-expwin" + (Platform.isMobile ? " is-sheet" : ""), attr: { tabindex: "-1", role: "dialog" } }));
        const head = w.createDiv({ cls: "vl-devwinh" });
        this.namedBy(w, head.createSpan({ text: "Export" }));
        head.createSpan({ cls: "vl-devwinsub", text: json ? "the design as data" : `in ${this.themeName() ?? "the Obsidian"} colours` });
        this.btn(head, "x", "Close (Esc)", () => this.openExport(false)).addClass("vl-close");
        const body = w.createDiv({ cls: "vl-devwinb" });
        // a choice that is not a change to the design: no undo step
        const pick = (at: HTMLElement, opts: [string, string, string?][], on: string, to: (v: string) => void) => {
            const g = at.createDiv({ cls: "vl-seg2" });
            for (const [v, text, tip] of opts) { const b = g.createEl("button", { cls: v === on ? "is-on" : "", attr: { "aria-label": tip ?? text, "aria-pressed": String(v === on) } }); b.createSpan({ text }); b.addEventListener("click", () => to(v)); }
        };
        // a choice on one line: its icon, its name, the options
        const row = (icon: string, label: string) => { const c = this.frow(body, label); setIcon(c.parentElement!.createSpan({ cls: "vl-expi" }), icon); return c; };
        pick(row("file", "File"), [["png", "PNG", "Pictures"], ["svg", "SVG", "Pictures that scale, in shapes and words a drawing tool can change"], ...(canPdf() ? [["pdf", "PDF", "One file, a page for each screen"] as [string, string, string]] : []), ["html", "HTML", "One file that opens in any browser"], ["json", "JSON", "The design as data, in one file"]], x.kind, (v) => set({ kind: v as ExpCfg["kind"], ...(v === "json" && x.what === "map" ? { what: "all" as const } : {}) }));
        pick(row("smartphone", "Screens"), [["one", "One", `The one on show: ${this.current()?.name ?? "none"}`], ["some", "Several", "The ones you tick"], ["all", "Every", "Every screen"], ...(json ? [] : [["map", "Map", "The Map as one picture"] as [string, string, string]])], x.what, (v) => {
            if (v === "some" && !this.expIds.size) { const c = this.current(); if (c) this.expIds.add(c.id); }
            set({ what: v as ExpCfg["what"] });
        });
        if (x.what === "some") {
            const l = body.createDiv({ cls: "vl-explist" });
            for (const p of this.order()) {
                const on = this.expIds.has(p.id), b = l.createEl("button", { cls: "vl-exprow" + (on ? " is-on" : ""), attr: { role: "checkbox", "aria-checked": String(on) } });
                setIcon(b.createSpan({ cls: "vl-expck" }), on ? "square-check" : "square"); b.createSpan({ text: p.name + (p.mock ? " · mock" : "") });
                b.addEventListener("click", () => { if (on) this.expIds.delete(p.id); else this.expIds.add(p.id); const at = l.scrollTop; this.drawExport(true); this.expWin?.querySelector(".vl-explist")?.scrollTo(0, at); });
            }
        }
        if (x.kind === "png") {
            pick(row("scaling", "Size"), [["1", "1×"], ["2", "2×"], ["3", "3×"], ["4", "4×"], ["0", "Width", "A width in pixels, the height follows"]], String(x.scale), (v) => set({ scale: Number(v) }));
            // always in view (nothing moves): with 1× to 4× it shows the width that comes out, dimmed; typing one picks Width
            const c = row("move-horizontal", "Width"), box = c.createDiv({ cls: "vl-custom vl-expw" + (x.scale ? " is-off" : "") }), sz = this.expSize(x);
            const i = box.createEl("input", { attr: { type: "number", min: String(EXP_WIDTH[0]), max: String(EXP_WIDTH[1]), step: "1", "aria-label": "Width in pixels" } });
            i.value = x.scale ? (sz?.w ? String(sz.w) : "") : String(x.width);
            box.createSpan({ text: "px" });
            const take = () => { const v = Math.round(Number(i.value)); if (v >= EXP_WIDTH[0] && v <= EXP_WIDTH[1] && (v !== x.width || x.scale)) set({ width: v, scale: 0 }); else i.value = x.scale ? (sz?.w ? String(sz.w) : "") : String(x.width); };
            i.addEventListener("change", take);
            i.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); take(); } if (e.key === "Escape") { e.preventDefault(); i.value = x.scale ? (sz?.w ? String(sz.w) : "") : String(x.width); i.blur(); } });
            body.createDiv({ cls: "vl-frameinfo vl-expsz", text: sz?.text ?? "" });   // its line kept, empty or not
        }
        // what goes in, each on or off
        const withs = body.createDiv({ cls: "vl-expwith" });
        const sw = (icon: string, label: string, tip: string, on: boolean, to: (v: boolean) => void) => {
            const b = withs.createEl("button", { cls: on ? "is-on" : "", attr: { "aria-label": tip, "aria-pressed": String(on) } });
            setIcon(b.createSpan(), icon); b.createSpan({ text: label }); b.addEventListener("click", () => to(!on));
        };
        if (!json && x.what !== "map") { sw("frame", "Frame", "The device's frame round each screen", x.frame, (v) => set({ frame: v })); sw("signal", "Status Bar", "The clock and the status icons", x.bars, (v) => set({ bars: v })); }
        if (x.what !== "map") sw("message-square", "Notes", "The notes and marks on the screens", x.notes, (v) => set({ notes: v }));
        if (x.what === "all" || x.what === "map") sw("git-fork", "Mocks", json ? "Mock screens and drafts too" : "Mock screens too", x.mocks, (v) => set({ mocks: v }));
        else if (json) sw("git-fork", "Drafts", "Drafts too", x.mocks, (v) => set({ mocks: v }));
        // what comes out, and where to
        const pages = this.expPages(), n = json || x.kind === "pdf" || x.kind === "html" || x.what === "map" ? Math.min(1, pages.length) : pages.length, foot = w.createDiv({ cls: "vl-expfoot" });
        foot.createDiv({ cls: "vl-frameinfo", text: !n ? "No screens to export." : `${n} ${n === 1 ? "file" : "files"} into ${this.expDir()}` });
        const acts = foot.createDiv({ cls: "vl-acts" });
        const act = (icon: string, text: string, to: "vault" | "disk" | "copy", tip: string) => { const b = acts.createEl("button", { cls: "vl-act" + (to === "vault" ? " mod-cta" : ""), attr: { "aria-label": tip } }); setIcon(b.createSpan(), icon); b.appendText(text); b.disabled = !n || this.expBusy; b.addEventListener("click", () => { void this.runExport(to); }); };
        act("folder-down", "Save", "vault", `Save in the vault, in ${this.expDir()}. A file of the same name there is replaced`);
        if (canPick(R.win)) act("hard-drive-download", "Save As", "disk", "Save on the computer: choose where");
        if (n === 1 && x.kind !== "pdf" && x.kind !== "html") act("copy", "Copy", "copy", json ? "Copy the JSON" : x.kind === "svg" ? "Copy the SVG: paste it in a drawing tool" : "Copy the picture");
        body.scrollTop = keep;
        const btn = this.bar?.querySelector<HTMLElement>(".vl-expbtn");
        if (!Platform.isMobile && btn) {
            const rr = R.getBoundingClientRect(), br = btn.getBoundingClientRect();
            w.style.left = `${Math.max(8, Math.min(br.left - rr.left, rr.width - 330))}px`;
            w.style.top = `${br.bottom - rr.top + 6}px`;
            w.style.maxHeight = `${Math.max(240, rr.bottom - br.bottom - 20)}px`;
        }
        const doc = R.doc, outside = (e: PointerEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t || w.contains(t) || t.closest(".vl-expbtn")) return;
            this.expOpen = false; this.drawExport(); this.bar?.querySelector(".vl-expbtn")?.removeClass("is-on");
        };
        doc.addEventListener("pointerdown", outside, true);
        this.expOff = () => doc.removeEventListener("pointerdown", outside, true);
        w.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.openExport(false); } });
        if (focus) w.focus({ preventScroll: true });
    }
    // beside the designs, not in one: a design's own folder holds its screens only
    expName() { return fileName((this.store?.dir ?? "").split("/").pop() || "Design"); }
    expDir() { const up = (this.store?.dir ?? "").split("/").slice(0, -1).join("/"); return `${up ? `${up}/` : ""}Exports/${this.expName()}`; }
    async runExport(to: "vault" | "disk" | "copy") {
        const R = this.root; if (!R || this.expBusy) return;
        const x = { ...this.exp }, pages = this.expPages(), at = () => this.expWin?.querySelector<HTMLElement>(".vl-expfoot .vl-act") ?? undefined; if (!pages.length) return;
        this.expBusy = true; this.expWin?.querySelectorAll<HTMLButtonElement>(".vl-expfoot .vl-act").forEach((b) => { b.disabled = true; });
        try {
            const names = this.expFiles(x, pages);
            // asked first: the system's window opens only right after the click
            const place = to === "disk" ? await pickPlace(R.win, names.length === 1 ? names[0] : undefined) : null;
            if (to === "disk" && !place) return;
            const left = { web: 0, small: 0, fills: 0 }, scale = x.kind === "png" ? (a: Area) => expScale(x, a) : 0;   // 0: as an SVG
            const make = async (): Promise<Out[]> => {
                if (x.kind === "json") return [{ name: names[0], data: new Blob([this.expJson(pages, x)], { type: "application/json" }) }];
                if (x.kind === "pdf" || x.kind === "html") {
                    const svgs: string[] = [], draw = x.what === "map" ? [(h: HTMLElement) => this.expMap(h, pages)] : pages.map((p) => (h: HTMLElement) => this.expScreen(h, p, x));
                    for (const [i, d] of draw.entries()) svgs.push(await (await this.shoot(d, 0, left, `s${i}-`)).text());
                    const title = names[0].replace(/\.\w+$/, ""); if (x.kind === "pdf") return [{ name: names[0], data: await toPdf(title, svgs) }];
                    return [{ name: names[0], data: new Blob([toHtml(title, svgs, x.what === "map" ? [] : pages.map((p) => p.name), { back: this.stageColour(), text: R.win.getComputedStyle(R).color })], { type: "text/html" }) }];
                }
                if (x.what === "map") return [{ name: names[0], data: await this.shoot((h) => this.expMap(h, pages), scale, left) }];
                const out: Out[] = [];
                for (let i = 0; i < pages.length; i++) out.push({ name: names[i], data: await this.shoot((h) => this.expScreen(h, pages[i], x), scale, left) });
                return out;
            };
            if (to === "copy") {
                const clip = R.win.navigator.clipboard;
                if (x.kind === "json") await clip.writeText(this.expJson(pages, x));
                else if (x.kind === "svg") await clip.writeText(await (await make())[0].data.text());
                else { const [f] = await make(); await clip.write([new (R.win as typeof window).ClipboardItem({ "image/png": f.data })]); }
            } else if (place) await place.put(await make());
            else await toVault(this.plugin.app, this.expDir(), await make());
            const extra = [left.web ? `${left.web} ${left.web === 1 ? "picture" : "pictures"} from the web left out` : "", left.small ? "drawn smaller: the size asked for is too large for one picture" : "", left.fills ? `${left.fills} ${left.fills === 1 ? "effect" : "effects"} ${x.kind === "pdf" ? "a PDF" : x.kind === "html" ? "the file" : "an SVG"} can't hold left out` : ""].filter(Boolean).join("; ");
            const n = names.length, said = to === "copy" ? "Copied" : n === 1 ? `Saved as ${place?.name ?? names[0]}` : `${n} files saved${place ? ` in ${place.name}` : ""}`;
            if (extra) new Notice(`${said}. ${extra[0].toUpperCase()}${extra.slice(1)}.`, 8000);
            this.hint(said, at());
        } catch (e) {
            console.error("Vellum export", e);
            new Notice(`Not exported: ${(e as Error).message || "something went wrong"}`, 8000);
        } finally { this.expBusy = false; this.expWin?.querySelectorAll<HTMLButtonElement>(".vl-expfoot .vl-act").forEach((b) => { b.disabled = false; }); }
    }
    // the files' names: a screen's own (two of one name: a number), @2x as pictures of twice the size are named
    expFiles(x: ExpCfg, pages: Page[]): string[] {
        const end = x.kind === "svg" ? ".svg" : x.kind === "pdf" ? ".pdf" : x.kind === "html" ? ".html" : !x.scale ? `-${x.width}w.png` : x.scale > 1 ? `@${x.scale}x.png` : ".png";
        if (x.kind === "json") return [`${x.what === "one" ? fileName(pages[0].name) : this.expName()}.json`];
        if (x.what === "map") return [`${this.expName()} map${end}`];
        if (x.kind === "pdf" || x.kind === "html") return [`${x.what === "one" ? fileName(pages[0].name) : this.expName()}${end}`];
        const had = new Set<string>();
        return pages.map((p) => { const b = fileName(p.name); let nm = b, n = 2; while (had.has(nm.toLowerCase())) nm = `${b} ${n++}`; had.add(nm.toLowerCase()); return nm + end; });
    }
    expJson(pages: Page[], x: ExpCfg): string {
        // the colours worked out (a name may stand for one of Obsidian's variables)
        const probe = this.root!.createDiv(), colors: Record<string, string> = {};
        for (const [k, v] of Object.entries(this.theme.colors)) { probe.setCssStyles({ color: "" }); probe.setCssStyles({ color: v }); colors[k] = probe.style.color ? probe.win.getComputedStyle(probe).color : v; }
        const fonts: Record<string, string> = {};
        for (const [k, v] of Object.entries(this.theme.fonts)) { probe.setCssStyles({ fontFamily: "" }); probe.setCssStyles({ fontFamily: v }); fonts[k] = probe.win.getComputedStyle(probe).fontFamily.replace(/"\?\?",\s*/g, ""); }   // "??": Obsidian's stand-in for a font not set
        probe.remove();
        return toJson(this.doc, new Set(pages.map((p) => p.id)), { notes: x.notes, drafts: x.mocks, theme: this.themeName(), colors, fonts, draft: (p, b, land) => { const { W, H } = this.screen(p, land); return isDraft(b, W, H); } });
    }
    // drawn out of sight at its real size, beside the editor (its colours reach it), then made a picture
    // scale: the picture's scale for its area (0: an SVG)
    async shoot(draw: (h: HTMLElement) => { el: HTMLElement; area: () => Area; back?: string }, scale: number | ((a: Area) => number), left: { web: number; small: number; fills: number }, pre = ""): Promise<Blob> {
        const R = this.root!, h = (R.parentElement ?? R).createDiv({ cls: "vl vl-exporting" + (R.hasClass("is-light") ? " is-light" : ""), attr: { "aria-hidden": "true" } });
        try {
            this.paintLook(h);
            const { el, area, back } = draw(h);
            // a picture from the web can't be read without asking the network for it: its tile stays
            h.querySelectorAll<HTMLImageElement>(".vl-i-img > img").forEach((im) => { if (!isLocal(im.src)) { left.web++; im.parentElement!.removeClass("is-loaded"); im.remove(); } });
            await h.doc.fonts.ready;
            for (let i = 0; i < 200 && h.querySelector(".vl-i-img:not(.is-loaded, .is-broken) > img"); i++) await new Promise((ok) => window.setTimeout(ok, 50));
            joinLines(h);
            const a = area();
            if (!scale) { const { svg, skipped } = await toShapes(el, a, back, pre); left.fills += skipped; return new Blob([svg], { type: "image/svg+xml" }); }
            const k = typeof scale === "number" ? scale : scale(a);
            if (fitScale(a, k) < k) left.small++;
            return (await toPng(el, a, k, back)).blob;
        } finally { h.remove(); }
    }
    // the pictures' size in pixels, as they will come out (one picture: its width and height; several: one width or none)
    expSize(x: ExpCfg): { text: string; w?: number } | null {
        const pages = this.expPages(), R = this.root; if (!pages.length || !R) return null;
        const one = x.what === "map" || pages.length === 1;
        if (!one) return { text: x.scale ? `Each ${x.scale}× its size` : `Each ${x.width} px wide, the height as the screen goes` };
        const h = (R.parentElement ?? R).createDiv({ cls: "vl vl-exporting", attr: { "aria-hidden": "true" } });
        try {
            this.paintLook(h);
            const a = (x.what === "map" ? this.expMap(h, pages) : this.expScreen(h, pages[0], x)).area(), want = expScale(x, a), k = fitScale(a, want);
            const w = Math.max(1, Math.round(a.w * k)), px = `${w} × ${Math.max(1, Math.round(a.h * k))} px`;
            return { w, text: k < want ? `${px}: smaller than asked, the most one picture can be` : px };
        } finally { h.remove(); }
    }
    expScreen(h: HTMLElement, p: Page, x: ExpCfg): { el: HTMLElement; area: () => Area } {
        const dev = framed(deviceOf(p.device ?? this.doc.device), this.doc.radius), { W, H } = this.screen(p), held = dev.kind === "phone" || dev.kind === "tablet";
        const el = h.createDiv({ cls: "vl-expshot" }), phone = el.createDiv({ cls: "vl-phone" + (!x.frame ? " is-bare" : held ? "" : " is-flat") }), scr = phone.createDiv({ cls: "vl-screen is-show" });
        phone.setCssStyles({ width: `${W}px`, height: `${H}px`, borderRadius: x.frame ? `${dev.radius}px` : "0" });
        scr.setCssStyles({ width: `${W}px`, height: `${H}px`, borderRadius: x.frame ? `${dev.radius}px` : "0" });
        const bg = bgOf(this.doc.pages, p); if (bg) { scr.style.background = colorOf(this.theme, bg); phone.style.background = scr.style.background; }
        this.drawDeviceOn(scr, p, { bars: x.bars, cut: x.frame });
        const keep = this.sel; this.sel = null;
        try {
            for (const b of this.onScreen(p, drawnBlocks(this.doc.pages, p, this.land))) this.drawBlock(scr, p, b, true).dataset.layer = b.name;   // an SVG's layers
            if (x.notes) this.drawMarks(scr, p, 1);
        } finally { this.sel = keep; }
        // the screen, its frame, and what of its notes sits past them
        return { el, area: () => {
            const o = el.getBoundingClientRect(), e = x.frame ? (held ? 8 : 1) : 0; let l = -e, t = -e, r = W + e, b = H + e;
            phone.querySelectorAll(":scope > .vl-marks .vl-mpin, :scope > .vl-marks .vl-mbub, :scope > .vl-marks .vl-mtag, :scope > .vl-marks .is-area").forEach((m) => {
                const q = m.getBoundingClientRect(); if (!q.width) return;
                l = Math.min(l, q.left - o.left - 8); t = Math.min(t, q.top - o.top - 8); r = Math.max(r, q.right - o.left + 8); b = Math.max(b, q.bottom - o.top + 8);
            });
            l = Math.floor(l); t = Math.floor(t); return { x: l, y: t, w: Math.ceil(r) - l, h: Math.ceil(b) - t };
        } };
    }
    // the colour behind the screens
    stageColour() { for (let e: HTMLElement | null = this.wall; e; e = e.parentElement) { const c = e.win.getComputedStyle(e).backgroundColor; if (c && c !== "transparent" && !/(,|\/)\s*0\)$/.test(c)) return c; } return "white"; }
    // the Map as one picture, on the stage's colour: every screen 200 points wide at 1×
    expMap(h: HTMLElement, pages: Page[]): { el: HTMLElement; area: () => Area; back: string } {
        const el = h.createDiv({ cls: "vl-expshot vl-stagemap" }), { size } = this.drawMap(el, 200, () => { /* a picture */ }, false, pages, true), { w, h: tall } = size(200), PAD = 32;
        el.querySelectorAll<HTMLElement>(".vl-screen[data-page]").forEach((q) => { q.dataset.layer = pages.find((p) => p.id === q.dataset.page)?.name ?? ""; });
        // the bottom row's names hang under the map's own box
        return { el, back: this.stageColour(), area: () => {
            const o = el.getBoundingClientRect(), b = Math.max(tall, ...Array.from(el.querySelectorAll(".vl-tname"), (n) => n.getBoundingClientRect().bottom - o.top));
            return { x: -PAD, y: -PAD, w: Math.ceil(w) + 2 * PAD, h: Math.ceil(b) + 2 * PAD };
        } };
    }
    // the items, blocks and screens using a colour name, outlined on every screen in the stage (null: none). Read from
    // the file (not the drawn colours): a name, not whatever else happens to look the same
    colourSpot(name: string | null) {
        const w = this.wall; if (!w) return;
        w.querySelectorAll(".is-cuse, .is-cfill, .is-cin").forEach((el) => el.removeClass("is-cuse", "is-cfill", "is-cin"));
        w.querySelectorAll(".vl-cfocus").forEach((el) => el.removeClass("vl-cfocus"));
        if (!name) return;
        const shown = new Map<string, HTMLElement>();
        w.querySelectorAll<HTMLElement>(".vl-screen[data-page]").forEach((scr) => shown.set(scr.dataset.page ?? "", scr));
        // a fill (a block's, the screen's, a shape's, a row's) striped where it shows; a text's colour, a border or a
        // line outlined
        colourUses(this.doc, name, undefined, (page, el, fill) => {
            const scr = shown.get(page); if (!scr) return;
            const bEl = el.block ? scr.querySelector(`[data-block="${el.block}"]`) : null;
            const t = el.item ? bEl?.querySelector(`[data-id="${el.item}"]`) : el.block ? bEl : scr;
            if (!t) return;
            t.addClass(fill ? "is-cfill" : "is-cuse"); scr.addClass("vl-cfocus");
            // the items it sits in stay clear too (a class, not :has, for Obsidian's review)
            for (let a = t.parentElement?.closest("[data-id]"); a && scr.contains(a); a = a.parentElement?.closest("[data-id]")) a.addClass("is-cin");
        });
    }
    // a colour's value as a hex, as it is drawn now (a theme name, var(--…) or any CSS colour)
    hexNow(v: string) { return hexOf(this.rgbaOf(v)); }
    // the themes as chips (Obsidian: the colours of your Obsidian theme and Settings → Vellum, then each of the app's; ⋯ on
    // the one shown renames, copies or deletes it; + a new one of any name), the one the app opens in, then the colours
    // of the theme shown. The same parts as Settings → Screen colours with this app chosen
    themeChips: Menu | null = null;
    // a menu under its button, one at a time: the editor keeps its clicks to itself, so Obsidian's menu never hears a
    // press elsewhere; it closes on one here. A click on its button again closes it
    popped: { m: Menu; at: HTMLElement } | null = null;
    popMenu(at: HTMLElement, build: (m: Menu) => void) {
        at.addEventListener("click", (e) => {
            e.stopPropagation();
            const was = this.popped; if (was) { was.m.hide(); if (was.at === at) return; }
            const m = new Menu(), doc = at.doc;
            build(m);
            const out = (ev: PointerEvent) => { const t = ev.target as HTMLElement | null; if (!t?.closest(".menu") && !at.contains(t)) m.hide(); };
            doc.addEventListener("pointerdown", out, true);
            m.onHide(() => { doc.removeEventListener("pointerdown", out, true); at.removeClass("is-open"); this.histMenuAt = Date.now(); if (this.popped?.m === m) this.popped = null; });
            this.popped = { m, at }; at.addClass("is-open");
            const r = at.getBoundingClientRect();
            this.showMenu(m, r.left, r.bottom + 4, doc);
        });
    }
    looksPanel(body: HTMLElement) {
        const d = this.doc, themes = d.themes ?? {}, names = Object.keys(themes);
        const part = this.themeName() ?? "";
        const base = ["paper", "text", "dim", "line", "tile", "loud", "accent"];
        // a new theme starts as the colours shown now, as hex
        const seed = () => { const o: Record<string, string> = {}; for (const n of base) o[n] = this.hexNow(n); return o; };
        const show = (n: string) => { this.setView({ look: n === (d.theme ?? "") ? undefined : n }); this.draw(); };
        const taken = (n: string) => !n || n in themes || n === "auto" || n === "Obsidian";
        const ts = this.section(body, "Theme");
        const chips = ts.createDiv({ cls: "vl-chips" });
        // a chip turned into a field for a name: Enter keeps it, Esc puts it back
        const field = (at: HTMLElement, value: string, done: (v: string) => void) => {
            const i = createEl("input", { cls: "vl-chipin", attr: { type: "text", spellcheck: "false", placeholder: "Theme name" } });
            i.value = value; at.replaceWith(i); i.focus(); i.select();
            let over = false;
            const end = (keep: boolean) => {
                if (over) return; over = true;
                const v = i.value.trim();
                if (!keep || !v || v === value) { this.drawLooks(true); return; }
                if (taken(v)) { this.hint(`${v} is taken`, i, false); this.drawLooks(true); return; }
                done(v);
            };
            i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); end(true); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); } });
            i.addEventListener("blur", () => end(true));
        };
        const chip = (label: string, key: string) => {
            const b = chips.createEl("button", { cls: "vl-chip" + (part === key ? " is-on" : ""), text: label });
            if (key === "") setTooltip(b, LOOK_WORDS.obsidian);
            b.addEventListener("click", () => { if (part !== key) show(key); });
            return b;
        };
        chip("Obsidian", "");
        for (const n of names) {
            const b = chip(n, n);
            if (part !== n) continue;
            // the theme shown: a click on it again opens its menu
            const chev = b.createSpan({ cls: "vl-chipx" }); setIcon(chev, "chevron-down"); b.setAttr("aria-label", `${n}: rename, copy or delete`);
            b.addEventListener("click", (e) => {
                e.stopPropagation();
                if (this.themeChips) { this.themeChips.hide(); return; }   // open: a click on it again closes it
                const m = (this.themeChips = new Menu()), doc = b.doc;
                setIcon(chev, "chevron-up"); b.addClass("is-open");
                m.addItem((i) => i.setTitle("Rename").setIcon("pencil").onClick(() => field(b, n, (to) => {
                    this.edit(() => { d.themes = Object.fromEntries(Object.entries(themes).map(([k, v]) => [k === n ? to : k, v])); if (d.theme === n) d.theme = to; });
                    if (this.v.look === n) this.setView({ look: to });
                    this.draw();
                })));
                m.addItem((i) => i.setTitle("Copy").setIcon("copy").onClick(() => {
                    let c = `${n} copy`, k = 2; while (c in themes) c = `${n} copy ${k++}`;
                    this.edit(() => { d.themes = { ...themes, [c]: { ...themes[n] } }; });
                    show(c);
                }));
                m.addItem((i) => i.setTitle("Delete").setIcon("trash-2").onClick(() => {
                    this.edit(() => {
                        const rest = { ...themes }; delete rest[n];
                        if (Object.keys(rest).length) d.themes = rest; else delete d.themes;
                        if (d.theme === n || (d.theme === "auto" && !hasAuto(d)) || !d.themes) delete d.theme;
                    }, true, this.store ? "none" : "back");   // a folder app: Reset in the Colours window brings it back
                    this.setView({ look: undefined }); this.draw();
                }));
                // the editor keeps its clicks to itself: a press anywhere but the menu closes it
                const out = (ev: PointerEvent) => { const t = ev.target as HTMLElement | null; if (!t?.closest(".menu") && !b.contains(t)) m.hide(); };
                doc.addEventListener("pointerdown", out, true);
                m.onHide(() => { doc.removeEventListener("pointerdown", out, true); if (this.themeChips === m) this.themeChips = null; if (chev.isConnected) { setIcon(chev, "chevron-down"); b.removeClass("is-open"); } });
                const r = b.getBoundingClientRect();
                this.showMenu(m, r.left, r.bottom + 4, doc);
            });
        }
        const plus = chips.createEl("button", { cls: "vl-chip is-add", attr: { "aria-label": LOOK_WORDS.fresh } }); setIcon(plus, "plus");
        plus.addEventListener("click", () => field(plus, "", (n) => { this.edit(() => { d.themes = { ...themes, [n]: part ? { ...docColours(d, part) } : seed() }; }); show(n); }));
        if (names.length) {
            const opts: [string, string][] = [["", "Obsidian"], ...(hasAuto(d) ? [["auto", "Auto (light / dark)"] as [string, string]] : []), ...names.map((n) => [n, n] as [string, string])];
            this.menu(this.frow(ts, "Default"), opts, d.theme && (d.theme === "auto" ? hasAuto(d) : d.theme in themes) ? d.theme : "", (v) => { if (v) d.theme = v; else delete d.theme; }, "Default theme: the one the design opens in (its theme in _doc.json)");
        }

        // the colours of the theme shown: a tile that opens the picker. A theme sets every colour itself (none falls back
        // to Obsidian's: a missing one says "not set"); a colour of the app's own has a menu: rename or delete it, in every
        // theme and on every screen. Obsidian's own are shown, not set here (Settings → Vellum → Screen colours)
        const cs = this.section(body, "Colours");
        const setNames = Object.keys({ ...BASE_THEME.colors, ...this.host.theme?.colors });
        const all = [...new Set([...setNames, ...Object.keys(d.colors ?? {}), ...names.flatMap((n) => Object.keys(themes[n]))])];
        const list = cs.createDiv({ cls: "vl-looklist" + (part ? "" : " is-fixed") });
        for (const n of all) {
            const own = part ? themes[part]?.[n] : undefined, row = list.createDiv({ cls: "vl-lookrow" });
            // on hover: where it is used, by kind (no screen uses it: said too)
            const use = colourUses(this.doc, n).kinds || "not used yet";
            const b = row.createEl("button", { cls: "vl-lookc", attr: { "aria-label": part ? `${n}: ${use}. Click to change it` : `${n}: ${use}` } });
            const sw = b.createSpan({ cls: "vl-cbar-sw" });
            sw.style.setProperty("--c", colorOf(this.theme, n));
            b.createSpan({ cls: "vl-lookn" }).createSpan({ text: n });
            // the pointer on a colour: what uses it lights up on the screens shown
            row.addEventListener("pointerenter", () => this.colourSpot(n));
            row.addEventListener("pointerleave", () => this.colourSpot(null));
            const shared = d.colors?.[n], missing = !!part && !own && !shared;
            const val = b.createSpan({ cls: "vl-lookv" + (own ? "" : missing ? " is-missing" : " is-faint"), text: own ?? (!part ? "" : shared ? `${shared} · every theme` : "not set") });
            if (!part) { b.setAttr("aria-disabled", "true"); continue; }   // (disabled for real, it would show no hint)
            const put = (v: string) => { const c = v in this.theme.colors ? this.hexNow(v) : v; (d.themes![part] ??= {})[n] = c; };   // a name picked: its value now
            b.addEventListener("click", () => {
                if (this.picker?.anchor === b) { this.closePicker(); return; }
                this.openPicker(b, colorOf(this.theme, n), put, (v) => { if (!v) return; sw.style.setProperty("--c", v in this.theme.colors ? colorOf(this.theme, v) : v); val.setText(v); val.removeClass("is-faint"); }, false);
            });
            if (setNames.includes(n)) continue;
            row.addClass("is-own");   // the app's own colour: rename or delete it everywhere (Add Colour put it in every theme)
            const more = this.btn(row, "more-horizontal", `${n}: rename or delete`, () => {}); more.addClass("vl-lookx");
            this.popMenu(more, (m) => {
                const used = colourUses(d, n);
                m.addItem((i) => i.setTitle("Rename").setIcon("pencil").onClick(() => {
                    const nm = b.querySelector<HTMLElement>(".vl-lookn"); if (!nm) return;
                    const inp = createEl("input", { cls: "vl-lookname", attr: { type: "text", spellcheck: "false", placeholder: "Colour name" } });
                    inp.value = n; nm.replaceWith(inp); inp.focus(); inp.select();
                    let over = false;
                    const end = (keep: boolean) => {
                        if (over) return; over = true;
                        const to = inp.value.trim();
                        if (!keep || !to || to === n) { this.drawLooks(true); return; }
                        if (to in this.theme.colors || all.includes(to) || to === "none") { this.hint(`${to} is a colour already`, inp, false); this.drawLooks(true); return; }
                        this.edit(() => {
                            const re = (o?: Record<string, string>) => { if (o && n in o) { o[to] = o[n]; delete o[n]; } };
                            for (const t of names) re(themes[t]);
                            re(d.colors);
                            colourUses(d, n, to);
                        }, true, "none");
                        // the steps kept use the new name, so an undo never brings back a colour that is gone
                        const ren = (l: string[]) => l.map((x) => { const [pre, s] = cutStep(x), o = JSON.parse(s) as Doc; colourUses(o, n, to); return pre + JSON.stringify(o); });
                        this.past = ren(this.past); this.future = ren(this.future);
                        this.colRenames.push([n, to]);
                        this.hint(used.n ? `Renamed on ${used.n} ${used.n === 1 ? "item" : "items"}, ${used.screens} ${used.screens === 1 ? "screen" : "screens"}` : `Renamed to ${to}`);
                    };
                    inp.addEventListener("click", (e) => e.stopPropagation());
                    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); end(true); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); } });
                    inp.addEventListener("blur", () => end(true));
                }));
                m.addItem((i) => i.setTitle(used.n ? `Delete (used by ${used.n} on ${used.screens} ${used.screens === 1 ? "screen" : "screens"})` : "Delete").setIcon("trash-2").onClick(() => {
                    this.edit(() => {
                        for (const t of names) delete themes[t][n];
                        if (d.colors) { delete d.colors[n]; if (!Object.keys(d.colors).length) delete d.colors; }
                    }, true, this.store ? "none" : "back");
                    if (used.n) this.hint(`${n} deleted: ${used.n} ${used.n === 1 ? "item uses" : "items use"} it still (${this.store ? "Reset" : "Ctrl+Z"} brings it back)`);
                }));
            });
        }
        if (!part) {
            const h = cs.createDiv({ cls: "vl-lookfoot" }); h.createSpan({ text: "From your Obsidian theme" });
            const go = h.createEl("button", { cls: "vl-linkbtn", text: "Change In Settings", attr: { "aria-label": "For every design: Settings → Vellum → Screen Colours. For this design alone, add a theme (+)" } });
            go.addEventListener("click", () => { this.openLooks(false); this.openSettings("screens"); });
            return;
        }
        // a colour name of the app's own (a brand colour…), in every theme
        const add = cs.createDiv({ cls: "vl-lookadd" });
        const ai = add.createEl("input", { cls: "vl-lookname", attr: { type: "text", spellcheck: "false", placeholder: "A new colour name" } });
        const ab = add.createEl("button", { text: "Add Colour" });
        const doAdd = () => {
            const n = ai.value.trim();
            if (!n || n in this.theme.colors) { ai.focus(); if (n) this.hint(`${n} is a colour already`, ai, false); return; }
            this.edit(() => { for (const t of names) themes[t][n] = "#888888"; });
        };
        ab.addEventListener("click", doAdd);
        ai.addEventListener("keydown", (e) => { if (e.key === "Enter") doAdd(); });
    }
    drawApps(box: HTMLElement) {
        const dir = this.store?.dir, apps = this.apps();
        if (dir === undefined || apps.length < 2) return;
        const r = box.createDiv({ cls: "vl-apps" });
        r.createSpan({ cls: "vl-sech", text: "Design" });
        const m = r.createEl("select", { cls: "dropdown vl-menu2", attr: { "aria-label": "Switch to another design's screens" } });
        for (const a of apps) m.createEl("option", { value: a, text: a.split("/").pop() || a, attr: { title: a } });
        m.value = dir;
        m.addEventListener("change", () => { void this.switchApp(m.value); });
    }
    // another app in its own window (a computer), beside this one; already open: its window is raised
    async appWindow(dir: string) {
        if (Platform.isMobile) { await this.switchApp(dir); return; }
        ref?.host().onFolder?.(dir);
        (await folderEditor(dir))?.openWs();
    }
    // the editor in this window (or over the phone's screen) moves to another app's folder; this one keeps its state in
    // memory (and its unsaved edits on the device) for when it comes back. Already open in another window: that one is raised
    async switchApp(dir: string) {
        if (!this.store || dir === this.store.dir) return;
        ref?.host().onFolder?.(dir);
        const to = await folderEditor(dir); if (!to) return;
        const key = this.draftKey(), w = windows.get(key), nk = to.draftKey();
        if (Platform.isMobile || !w || !this.root || !w.contentEl.contains(this.root) || windows.has(nk)) {
            if (Platform.isMobile) this.unmount();
            to.openWs(); return;
        }
        this.histOpen = false; this.histShut();
        windows.delete(key); this.end(); this.root.remove(); this.root = null; this.panel = null; this.drawCard();
        await w.leaf.setViewState({ type: VIEW, active: true, state: { key: nk } });
    }
    // the screens rail: every page as a row, sub pages indented under the page they open from (with how you get there);
    // a tap opens it, + beside a row adds a page opened from it; the device for the whole note at the foot
    // a number in the rail's foot held or dragged: the rail is not drawn again until it is let go (drawn again, the box
    // would move and lose the pointer, leaving its bubble behind)
    devOpen = false;   // the device's own window is open (over the stage, beside its button)
    drawRail() {
        const r = this.rail; if (!r?.isConnected) return;
        this.unpeek();   // its row is about to go: a peek left from it would never hear the pointer leave
        r.empty(); r.toggleClass("is-on", this.v.rail);
        if (!this.v.rail) return;
        // its width: the right border drags it (computer), kept on the device
        if (!Platform.isMobile) {
            r.style.width = `${Number(getLocal("vellum:railW")) || 248}px`;
            const g = r.createDiv({ cls: "vl-rgrip" });
            g.addEventListener("pointerdown", (e) => {
                e.preventDefault(); g.setPointerCapture(e.pointerId); g.addClass("is-on");
                const x0 = e.clientX, w0 = r.offsetWidth;
                const tw0 = this.picW(w0);
                // the pictures grow with the width while dragging (scaled), drawn again at their new size on release
                const mv = (m: PointerEvent) => { const w = Math.min(560, Math.max(180, w0 + m.clientX - x0)); r.style.width = `${w}px`; r.style.setProperty("--vl-pz", String(this.picW(w) / tw0)); };
                const up = () => { g.removeEventListener("pointermove", mv); g.removeEventListener("pointerup", up); g.removeClass("is-on"); try { setLocal("vellum:railW", String(r.offsetWidth)); } catch { /* */ } r.style.removeProperty("--vl-pz"); this.drawPages(); };
                g.addEventListener("pointermove", mv); g.addEventListener("pointerup", up);
            });
        }
        const box = r.createDiv({ cls: "vl-railbox" });
        box.addEventListener("scroll", () => { this.railTop = box.scrollTop; this.unpeek(); }, { passive: true });
        box.addEventListener("mouseleave", () => this.unpeek());
        const pics = getLocal("vellum:pics") === "1";
        if (Platform.isMobile) this.drawApps(box);   // a computer: in the top bar
        const hd = box.createDiv({ cls: "vl-railhead" });
        hd.createDiv({ cls: "vl-sech", text: `Screens · ${this.doc.pages.length}` });
        // the preview that opens when the pointer rests on a screen's name: on unless turned off here (kept on the device)
        const peeks = getLocal("vellum:peek") !== "0";
        const hb = this.btn(hd, peeks ? "monitor" : "monitor-off", peeks ? "Preview on hover: on (turn off)" : "Preview on hover: off (turn on)", () => { try { setLocal("vellum:peek", peeks ? "0" : "1"); } catch { /* */ } this.unpeek(); this.drawRail(); });
        hb.toggleClass("is-on", peeks); hb.setAttr("data-tooltip-position", "bottom");
        const pb = this.btn(hd, "image", pics ? "Hide the pictures" : "Show a picture of each screen", () => { try { setLocal("vellum:pics", pics ? "0" : "1"); } catch { /* */ } this.drawRail(); });
        pb.toggleClass("is-on", pics); pb.setAttr("data-tooltip-position", "bottom");
        // the tree: main screens at the left, each screen's sub screens under it on guide lines; a chevron folds a branch;
        // each row has a small picture of its screen
        const list = box.createDiv({ cls: "vl-plist" });
        const pages = this.doc.pages, cur = this.current(), seen = new Set<string>(), fold = this.folds();
        const row = (p: Page, depth: number) => {
            if (seen.has(p.id)) return; seen.add(p.id);
            const kids = childrenOf(pages, p.id).filter((c) => !seen.has(c.id));
            // the flow: how you get here, on the connector into this screen ("↳ tap a row")
            if (p.link && depth) {
                const ed = list.createDiv({ cls: "vl-pedge" });
                const gi = ed.createDiv({ cls: "vl-pind" });
                for (let i = 0; i < depth; i++) gi.createSpan({ cls: "vl-pguide" });
                setIcon(ed.createSpan({ cls: "vl-pedgei" }), "corner-down-right");
                ed.createSpan({ cls: "vl-pedget", text: p.link });
            }
            const w = list.createDiv({ cls: "vl-prow" + (p.id === cur?.id ? " is-on" : "") + (p.mock ? " is-mock" : "") + (this.changed(p) ? " is-changed" : "") });
            const ind = w.createDiv({ cls: "vl-pind" });
            for (let i = 0; i < depth; i++) ind.createSpan({ cls: "vl-pguide" });
            if (kids.length) {
                const ch = w.createEl("button", { cls: "vl-pchev", attr: { "aria-label": fold.has(p.id) ? "Unfold" : "Fold" } });
                setIcon(ch, fold.has(p.id) ? "chevron-right" : "chevron-down");
                ch.addEventListener("click", (e) => { e.stopPropagation(); if (fold.has(p.id)) fold.delete(p.id); else fold.add(p.id); this.keepFolds(fold); this.drawRail(); });
            } else w.createSpan({ cls: "vl-pchev is-leaf" });
            if (pics) w.appendChild(this.thumb(p));
            if (peeks) this.peekOn(w, p);
            const t = w.createDiv({ cls: "vl-ptext" });
            const pn = t.createDiv({ cls: "vl-pn", text: p.name + (p.mock ? " · mock" : "") });
            if (this.changed(p)) pn.createSpan({ cls: "vl-chtag", text: "changed" });
            if (this.edited(p)) pn.createSpan({ cls: "vl-chtag is-edited", text: "not built" });
            if (p.link && !depth) t.createDiv({ cls: "vl-pl", text: p.link });
            w.addEventListener("click", () => this.openPage(p));
            const add = this.btn(w, "plus", `Add a screen opened from ${p.name}`, () => this.addPage(p));
            add.addClass("vl-padd"); add.addEventListener("click", (e) => e.stopPropagation());
            if (!fold.has(p.id)) for (const c of kids) row(c, depth + 1);
            else for (const c of subtreeOf(pages, p.id)) if (c !== p.id) seen.add(c);
        };
        for (const p of childrenOf(pages)) row(p, 0);
        for (const p of pages) row(p, 0);   // anything left (a loop) as a main page
        joinLines(box);   // the pictures' attached lines, once they are in the window
        const na = box.createEl("button", { cls: "vl-act vl-newp" }); setIcon(na.createSpan(), "plus"); na.appendText("New Screen");
        na.addEventListener("click", () => this.addPage());
        // the device: one button at the list's foot, its settings in the right panel (set once per app)
        // not in the map or Show: there is no right panel for it there
        if (this.v.map || this.v.show) { box.scrollTop = this.railTop; return; }
        const devc = deviceOf(this.doc.device);
        // on a computer under the list, outside its scroll (a phone: at the end of the sheet)
        const foot = (Platform.isMobile ? box : r).createDiv({ cls: "vl-rfoot" });
        foot.createDiv({ cls: "vl-sech", text: "Device" });
        const db = foot.createEl("button", { cls: "vl-devbtn" + (this.devOpen ? " is-on" : ""), attr: { "aria-label": this.devOpen ? "Close the device (Esc)" : "Device: its size, corner, safe areas and status bar" } });
        setIcon(db.createSpan({ cls: "vl-devi" }), devc.kind === "window" || devc.kind === "web" ? "monitor" : devc.kind === "tablet" ? "tablet" : "smartphone");
        const dt = db.createSpan({ cls: "vl-devt" });
        dt.createSpan({ cls: "vl-devn", text: devc.name });
        dt.createSpan({ cls: "vl-devk", text: KINDS.find((x) => x[0] === devc.kind)?.[1] ?? "" });
        setIcon(db.createSpan({ cls: "vl-chev" }), "chevron-right");
        db.addEventListener("click", () => this.openDevice(!this.devOpen));
        box.scrollTop = this.railTop;   // the list stays where it was scrolled (a tap opens a screen, the rail is drawn again)
    }
    // the device's own window (from the button under the screens list): which device, what a custom size is, and the
    // frame every screen shares. The right panel stays the screen's; Esc, the ✕ or a screen or block chosen closes it
    devWin: HTMLElement | null = null;
    devAt: { x: number; y: number } | null = null;   // where its top bar dragged it (till the editor closes)
    devOff: (() => void) | null = null;
    openDevice(on: boolean) {
        this.devOpen = on;
        if (on && this.lookOpen) { this.lookOpen = false; this.drawLooks(); }
        this.drawDevice(on); this.drawRail();
    }
    drawDevice(focus = false) {
        const R = this.root, keep = this.devWin?.querySelector(".vl-devwinb")?.scrollTop ?? 0;
        const had = !!this.devWin && this.devWin.contains(R?.doc.activeElement ?? null);
        this.devWin?.remove(); this.devWin = null; this.devOff?.(); this.devOff = null;
        const p = this.current();
        if (this.v.map || this.v.show) this.devOpen = false;   // no device to set there: it stays closed on the way back
        if (!R?.isConnected || !this.devOpen || !p) return;
        const w = (this.devWin = R.createDiv({ cls: "vl-devwin" + (Platform.isMobile ? " is-sheet" : ""), attr: { tabindex: "-1", role: "dialog" } }));
        const head = w.createDiv({ cls: "vl-devwinh" });
        this.namedBy(w, head.createSpan({ text: "Device" }));
        head.createSpan({ cls: "vl-devwinsub", text: "every screen of this design" });
        this.btn(head, "x", "Close (Esc)", () => this.openDevice(false)).addClass("vl-close");
        const body = w.createDiv({ cls: "vl-devwinb" });
        w.addClass("is-device"); this.devicePanel(body, p);
        body.scrollTop = keep;
        // beside the rail, its foot level with the button that opened it
        // (after an undo the rail is new and still empty: drawn first, or the window has no place)
        if (!this.rail?.querySelector(".vl-devbtn")) { this.drawRail(); this.drawZoom(); }
        const btn = this.rail?.querySelector<HTMLElement>(".vl-devbtn");
        if (!Platform.isMobile && btn) {
            const rr = R.getBoundingClientRect(), br = btn.getBoundingClientRect(), rl = this.rail.getBoundingClientRect();
            w.style.left = `${rl.right - rr.left + 8}px`;
            // level with the button, or over the toolbar when it reaches as far as that
            const tb = R.querySelector<HTMLElement>(".vl-zpill")?.getBoundingClientRect(), under = tb && tb.width && tb.left < rl.right + 8 + w.offsetWidth ? rr.bottom - tb.top + 8 : 0;
            const foot = Math.max(8, rr.bottom - br.bottom, under);
            w.style.bottom = `${foot}px`;
            w.style.maxHeight = `${Math.max(240, rr.height - foot - 56)}px`;
            // dragged by its top bar: kept where it was put, inside the editor
            const at = this.devAt;
            if (at) { Object.assign(w.style, { left: `${at.x}px`, top: `${at.y}px`, bottom: "auto", maxHeight: `${Math.max(240, rr.height - at.y - 8)}px` }); }
            head.addClass("is-grab");
            head.addEventListener("pointerdown", (e) => {
                if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
                e.preventDefault(); head.setPointerCapture(e.pointerId);
                const r0 = w.getBoundingClientRect(), x0 = e.clientX - r0.left, y0 = e.clientY - r0.top;
                const mv = (m: PointerEvent) => {
                    const x = Math.min(rr.width - 60, Math.max(-r0.width + 60, m.clientX - rr.left - x0)), y = Math.min(rr.height - 40, Math.max(0, m.clientY - rr.top - y0));
                    this.devAt = { x, y };
                    Object.assign(w.style, { left: `${x}px`, top: `${y}px`, bottom: "auto", maxHeight: `${Math.max(240, rr.height - y - 8)}px` });
                };
                const up = () => { head.removeEventListener("pointermove", mv); head.removeEventListener("pointerup", up); head.removeEventListener("pointercancel", up); };
                head.addEventListener("pointermove", mv); head.addEventListener("pointerup", up); head.addEventListener("pointercancel", up);
            });
        }
        // a click outside closes it (not on its button, its device menu or a colour picker it opened)
        const doc = R.doc;
        const outside = (e: PointerEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t || w.contains(t) || t.closest(".vl-devbtn, .vl-menu") || this.picker?.el.contains(t)) return;
            // only the window goes and the button is lit off: the rail drawn again now would lose the click on its row
            this.devOpen = false; this.drawDevice();
            this.rail?.querySelector(".vl-devbtn")?.removeClass("is-on");
        };
        doc.addEventListener("pointerdown", outside, true);
        this.devOff = () => doc.removeEventListener("pointerdown", outside, true);
        // its own keys: Esc closes it, wherever the focus is inside it (a control redrawn would drop the focus to the page)
        w.addEventListener("keydown", (e) => { if (e.key === "Escape" && !R.querySelector(".vl-menu")) { e.preventDefault(); e.stopPropagation(); this.openDevice(false); } });
        if (focus || had || !R.contains(R.doc.activeElement) || R.doc.activeElement === R.doc.body) w.focus({ preventScroll: true });
    }
    devicePanel(body: HTMLElement, p: Page) {
        const devc = deviceOf(this.doc.device);
        const sec = body.createDiv({ cls: "vl-fosize" });
        const dev = sec.createEl("button", { cls: "vl-dev", attr: { "aria-label": "The size of every screen: a phone, a tablet, or one of your own" } });
        dev.createSpan({ text: devc.name }); setIcon(dev.createSpan({ cls: "vl-chev" }), "chevron-down");
        dev.addEventListener("click", () => {
            const R = this.root!; const open = R.querySelector(".vl-menu");
            if (open) { open.remove(); return; }
            const m = R.createDiv({ cls: "vl-menu vl-devmenu" });
            const rr = R.getBoundingClientRect(), dr = dev.getBoundingClientRect();
            m.style.left = `${Math.max(8, Math.min(dr.left, rr.right - 280) - rr.left)}px`; m.style.top = `${dr.bottom - rr.top + 4}px`;
            m.style.maxHeight = `${Math.max(200, rr.bottom - dr.bottom - 16)}px`;
            let brand = "";
            for (const d of DEVICES) {
                if (d.brand !== brand) { brand = d.brand; m.createDiv({ cls: "vl-menuh", text: brand }); }
                const it = m.createEl("button", { cls: "vl-menui" + (d.id === devc.id ? " is-on" : "") });
                it.createSpan({ text: d.name }); it.createSpan({ cls: "vl-devsz", text: `${d.w}×${d.h} · ${d.cut === "none" ? "home button" : d.cut}` });
                it.addEventListener("click", () => { m.remove(); if (d.id !== this.doc.device) this.edit(() => { this.doc.device = d.id; }); });
            }
            // any other size: width × height in points
            m.createDiv({ cls: "vl-menuh", text: "Custom" });
            const cu = m.createDiv({ cls: "vl-custom" });
            const wi = cu.createEl("input", { attr: { type: "number", min: "240", max: "2560", placeholder: "W", value: devc.brand === "Custom" ? String(devc.w) : "" } });
            cu.createSpan({ text: "×" });
            const hi = cu.createEl("input", { attr: { type: "number", min: "240", max: "2560", placeholder: "H", value: devc.brand === "Custom" ? String(devc.h) : "" } });
            // what the size is: a window or a web page starts square, with no bar and no safe areas
            const ki = cu.createEl("select", { cls: "dropdown vl-kindsel", attr: { "aria-label": "What it is" } });
            for (const [v, name] of KINDS) ki.createEl("option", { value: v, text: name });
            ki.value = devc.brand === "Custom" ? devc.kind : "phone";
            const ok = cu.createEl("button", { cls: "vl-act", text: "Use" });
            ok.addEventListener("click", () => {
                const w = Math.round(Number(wi.value)), h = Math.round(Number(hi.value));
                if (!(w >= 240 && w <= 2560 && h >= 240 && h <= 2560)) { new Notice("Vellum: a width and a height of 240–2560 points"); return; }
                m.remove(); this.edit(() => { this.toDevice(customDevice(w, h, ki.value as DeviceKind)); });
            });
            const off = (e: Event) => { if (!m.isConnected) return R.doc.removeEventListener("pointerdown", off, true); if (!m.contains(e.target as Node) && !dev.contains(e.target as Node)) { m.remove(); R.doc.removeEventListener("pointerdown", off, true); } };
            window.setTimeout(() => R.doc.addEventListener("pointerdown", off, true));
        });
        // a custom size says what it is; a change keeps the size and drops what is now the device's own anyway
        // as tiles, an icon over its word: in a row with a label beside them, the words were cut off
        if (devc.brand === "Custom") {
            sec.createDiv({ cls: "vl-frameinfo", text: "What it is" });
            const ic: Record<string, string> = { phone: "smartphone", tablet: "tablet", window: "app-window", web: "globe" };
            this.seg(sec, KINDS.map(([v, n]) => [v, n, ic[v]]), devc.kind, (v) => this.toDevice(customDevice(devc.w, devc.h, v as DeviceKind))).addClass("is-stack");
        }
        this.deviceFrame(body, p);
    }
    // the doc on another device: a corner, safe areas or a bar set to what the new device has anyway are let go
    toDevice(d: Device) {
        this.doc.device = d.id;
        if (this.doc.radius === d.radius) delete this.doc.radius;
        for (const [key, side] of [["safe", false], ["safeLand", true]] as const) {
            const o = this.doc[key]; if (!o) continue;
            const own = screenOf(d, side).safe;
            for (const k of ["top", "bottom", "left", "right"] as const) if (o[k] === own[k]) delete o[k];
            if (!Object.keys(o).length) delete this.doc[key];
        }
        // a window or a web page has no status bar (its title bar is a block); a phone or a tablet keeps the one set
        if (this.doc.bar?.style === barOf(d) || (this.doc.bar?.style && d.kind !== "phone" && d.kind !== "tablet")) { const b = { ...this.doc.bar }; delete b.style; if (Object.keys(b).length) this.doc.bar = b; else delete this.doc.bar; }
    }
    // the device's frame for every screen, in the device's panel: the corner and the safe areas on one small outline of the
    // screen (a number on each side, one at the corner), and the status bar for a phone or a tablet. A value set away from
    // the device's own turns accent with a ↺ beside it; the ↺ keeps its room, so nothing moves when a value changes
    deviceFrame(foot: HTMLElement, p: Page) {
        const dv = deviceOf(p.device ?? this.doc.device), ownR = dv.radius, bar = this.doc.bar ?? {}, defBar = barOf(dv), bs = bar.style ?? defBar;
        const phoneish = dv.kind === "phone" || dv.kind === "tablet";
        const own = screenOf(dv, this.land).safe, key = this.land ? "safeLand" : "safe";
        const fb = foot.createDiv({ cls: "vl-fo" });
        fb.createDiv({ cls: "vl-folabel", text: `Corner And Safe Areas${phoneish && this.land ? ", Landscape" : ""}` });
        // a picture of the screen: its corner and its safe areas shaded; pointing at a number lights its side here and on
        // the phone
        const { W, H } = screenOf(dv, this.land), side = H > W, k = side ? Math.min(60 / W, 96 / H) : Math.min(200 / W, 96 / H);
        const at = side ? fb.createDiv({ cls: "vl-foside" }) : fb;   // an upright one beside its numbers
        const pic = at.createDiv({ cls: "vl-fopic" });
        const scr = pic.createDiv({ cls: "vl-fos" });
        Object.assign(scr.style, { width: `${Math.round(W * k)}px`, height: `${Math.round(H * k)}px` });
        const shade: Record<string, HTMLElement> = {};
        for (const s of ["top", "bottom", "left", "right"]) shade[s] = scr.createDiv({ cls: `vl-fosafe is-${s}` });
        const paint = () => {
            const c = this.screen(p).safe;
            scr.style.borderRadius = `${Math.round((this.doc.radius ?? ownR) * k)}px`;
            for (const s of ["top", "bottom"] as const) shade[s].style.height = `${Math.round(c[s] * k)}px`;
            for (const s of ["left", "right"] as const) shade[s].style.width = `${Math.round(c[s] * k)}px`;
        };
        paint();
        const lit = (side?: string) => {
            for (const [s, el] of Object.entries(shade)) el.toggleClass("is-lit", side === "all" || side === s);
            scr.toggleClass("is-lit", side === "corner");
            const w = this.wall; if (!w || side === "corner") return;
            if (side === undefined) delete w.dataset.safe; else w.dataset.safe = side;
        };
        scr.addEventListener("mouseenter", () => lit("all")); scr.addEventListener("mouseleave", () => lit());
        // the numbers, as Place's tiles
        const nums = at.createDiv({ cls: "vl-nums vl-fonums" });
        const tile = (name: string, get: () => number, set: (v: number) => void, ownV: number, max: number, side: string) => {
            let n: HTMLElement | null = null;
            const mark = () => n?.toggleClass("is-changed", get() !== ownV);
            n = this.num(nums, name, get, (v) => { set(v); mark(); paint(); }, { min: 0, max });
            const back = n.createEl("button", { cls: "vl-foback", attr: { "aria-label": `Back to the device's own: ${ownV} pt` } });
            setIcon(back, "rotate-ccw");
            back.addEventListener("pointerdown", (e) => e.stopPropagation());
            back.addEventListener("click", (e) => { e.stopPropagation(); this.edit(() => set(ownV)); });
            mark();
            n.addEventListener("mouseenter", () => lit(side)); n.addEventListener("mouseleave", () => lit());
        };
        // the safe areas: the device's, or set for this doc (every screen, this orientation)
        for (const [s, name] of [["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]] as const) {
            tile(name, () => this.screen(p).safe[s], (v) => {
                const o = { ...this.doc[key] };
                if (v === own[s]) delete o[s]; else o[s] = v;
                if (Object.keys(o).length) this.doc[key] = o; else delete this.doc[key];
            }, own[s], 400, s);
        }
        tile("Corner", () => this.doc.radius ?? ownR, (v) => { if (v === ownR) delete this.doc.radius; else this.doc.radius = v; }, ownR, 200, "corner");
        // the status bar: a phone's or a tablet's only (a window or a web page draws its title bar as a block)
        if (!phoneish) return;
        const setBar = (k: keyof Bar, v?: string) => { const o: Bar = { ...this.doc.bar }; if (v && v !== "none") o[k] = v as never; else delete o[k]; if (Object.keys(o).length) this.doc.bar = o; else delete this.doc.bar; };
        this.seg(this.frow(fb, "Status Bar"), [["ios", "iOS", "apple"], ["android", "Android", "bot"], ["none", "None", "ban"]], bs, (v) => {
            const o: Bar = { ...this.doc.bar };
            if (v === defBar) delete o.style; else o.style = v as Bar["style"];
            if (Object.keys(o).length) this.doc.bar = o; else delete this.doc.bar;
        });
        if (bs === "android") {
            this.text(this.frow(fb, "Clock"), () => bar.time ?? "12:00", (v) => setBar("time", v.trim() && v.trim() !== "12:00" ? v.trim() : undefined), { title: "The time on the bar" });
            fb.createDiv({ cls: "vl-frameinfo", text: "Bar colour" });
            this.colors(fb, bar.fill, (v) => setBar("fill", v), true);
            fb.createDiv({ cls: "vl-frameinfo", text: "Clock and icons" });
            this.colors(fb, bar.ink, (v) => setBar("ink", v), true);
        }
    }
    // a large look at a screen without opening it: the pointer resting on its row (computer), a long press (phone)
    peekOn(row: HTMLElement, p: Page) {
        let t = 0;
        if (!Platform.isMobile) {
            row.addEventListener("mouseenter", () => this.peek(p, row));
            row.addEventListener("mouseleave", () => this.unpeek());
            row.addEventListener("pointerdown", () => this.unpeek());
            return;
        }
        let shown = false;
        row.addEventListener("pointerdown", () => { shown = false; t = window.setTimeout(() => { shown = true; this.peek(p, row); }, 450); });
        const off = () => { window.clearTimeout(t); if (shown) window.setTimeout(() => this.unpeek(), 0); };
        row.addEventListener("pointerup", off); row.addEventListener("pointercancel", off); row.addEventListener("pointerleave", off);
        row.addEventListener("click", (e) => { if (shown) { e.stopImmediatePropagation(); e.preventDefault(); shown = false; } }, true);
        row.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    peek(p: Page, row: HTMLElement, beside?: HTMLElement) {   // beside: to the left of that (else right of the rail)
        const R = this.root; if (!R?.isConnected) return;
        this.unpeek();
        const W = Platform.isMobile ? Math.min(300, R.clientWidth * 0.72) : 240;
        const box = R.createDiv({ cls: "vl-peek" });
        box.createDiv({ cls: "vl-peekname", text: p.name });
        box.appendChild(this.pic(p, W));
        const rr = R.getBoundingClientRect(), wr = row.getBoundingClientRect(), br = this.rail.getBoundingClientRect();
        if (Platform.isMobile) { box.style.left = `${(rr.width - W) / 2 - 8}px`; box.style.top = `${Math.max(56, (rr.height - box.offsetHeight) / 2)}px`; }
        else { box.style.left = `${beside ? Math.max(8, beside.getBoundingClientRect().left - rr.left - box.offsetWidth - 10) : br.right - rr.left + 10}px`; box.style.top = `${Math.max(8, Math.min(rr.height - box.offsetHeight - 8, wr.top - rr.top - 40))}px`; }
        joinLines(box);
    }
    // laid out at its small size (zoom), not drawn large and shrunk (a transform): its words and lines stay sharp.
    // land: the layout to draw, whichever is on show
    picSharp(p: Page, tw: number, land = this.land): HTMLElement {
        const keep = this.v.land; this.v.land = land;
        try {
            const el = this.pic(p, tw), scr = el.querySelector<HTMLElement>(".vl-screen");
            scr?.style.removeProperty("transform"); scr?.style.setProperty("zoom", String(tw / this.screen(p).W));
            return el;
        } finally { this.v.land = keep; }
    }
    unpeek() { this.root?.querySelectorAll(".vl-peek").forEach((e) => e.remove()); }
    // a screen drawn small, as it looks (no frames)
    pic(p: Page, TW: number): HTMLElement {
        const d = framed(deviceOf(p.device ?? this.doc.device), this.doc.radius), sc = screenOf(d, this.land), k = TW / sc.W;
        const el = createDiv({ cls: "vl-pthumb" });
        el.style.width = `${TW}px`; el.style.height = `${Math.round(sc.H * k)}px`; el.style.borderRadius = `${Math.max(3, d.radius * k)}px`;
        const scr = el.createDiv({ cls: "vl-screen is-show" });
        Object.assign(scr.style, { width: `${sc.W}px`, height: `${sc.H}px`, transform: `scale(${k})` });
        const bg = bgOf(this.doc.pages, p);
        if (bg) scr.style.background = colorOf(this.theme, bg);
        const keep = this.sel; this.sel = null;
        for (const b of this.onScreen(p, drawnBlocks(this.doc.pages, p, this.land))) this.drawBlock(scr, p, b, true);
        this.sel = keep;
        return el;
    }
    // the tree's pictures are as big as its width allows: 22 px at the narrowest, up to 180 px
    picW(railW: number) { return Math.round(Math.min(180, Math.max(22, (railW - 190) * 0.9))); }
    // folded branches of the tree, kept on the device per doc
    folds(): Set<string> { try { return new Set(JSON.parse(getLocal(`vellum:fold:${this.draftKey()}`) ?? "[]") as string[]); } catch { return new Set(); } }
    keepFolds(f: Set<string>) { try { setLocal(`vellum:fold:${this.draftKey()}`, JSON.stringify([...f])); } catch { /* */ } }
    // a screen as a small picture (the rail's rows): drawn again only when the screen changed
    thumbs = new Map<string, { sig: string; el: HTMLElement }>();
    thumb(p: Page): HTMLElement {
        const tw = this.picW(this.rail?.offsetWidth || Number(getLocal("vellum:railW")) || 248);
        const sig = JSON.stringify(p) + JSON.stringify(drawnBlocks(this.doc.pages, p, this.land)) + bgOf(this.doc.pages, p) + this.doc.device + tw + this.land, hit = this.thumbs.get(p.id);
        if (hit && hit.sig === sig) return hit.el;
        const el = this.pic(p, tw);
        this.thumbs.set(p.id, { sig, el });
        return el;
    }
    // the map in the note's card: every page as a small screen; main pages along the top, each page's sub pages under it,
    // joined by lines (with how you get there); a click opens the editor on that page
    // TW: a screen's width in the map; pick: what a click does (the card: open the editor there); returns the slots across
    // the tree is built once; lay(TW) sizes and places it for a thumbnail width (the wheel zoom calls it again)
    // lazy: the thumbnails are left empty, for fillMap to draw a few at a time (the stage's Map); otherwise all at once
    drawMap(m: HTMLElement, TW = 76, pick: (p: Page) => void = (p) => this.openWs(p.id), lazy = false, pages = this.doc.pages, plain = !!this.fig): { slots: number; rows: number; lay: (TW: number) => void; size: (TW: number, id?: string) => { x: number; w: number; h: number; row: number }; thumbs: Thumb[] } {
        m.empty();
        if (!this.doc.pages.length) { m.createDiv({ cls: "vl-empty", text: "No screens yet: open the editor to add one." }); return { slots: 0, rows: 0, lay: () => {}, size: () => ({ x: 0, w: 0, h: 0, row: 0 }), thumbs: [] }; }
        const found = plain ? [] : this.found();   // what breaks the design's rules: a red tag on those screens (#263)
        const stateOf = (p: Page) => plain ? { ch: false, ed: false, mock: false, bad: 0 } : { ch: this.changed(p), ed: this.edited(p), mock: !!p.mock, bad: new Set(found.filter((f) => f.page === p.id).map((f) => `${f.land ? "L" : ""}${f.block ?? ""}`)).size };   // parts: a block once, however many it breaks   // in a note: the screens alone, without their state
        const cur = !plain && this.root?.isConnected ? this.current() : undefined;
        const named = !this.fig?.noNames, GAP = 80, LABEL = named ? 46 : 0;   // at REF (below): a gap as wide as half a screen
        const devs = new Map(pages.map((p) => { const d = framed(deviceOf(p.device ?? this.doc.device), this.doc.radius); return [p.id, { d, sc: screenOf(d, this.land) }]; }));
        const dims = (p: Page, TW: number) => { const { d, sc } = devs.get(p.id)!, k = TW / Math.max(sc.W, d.w); return { k, w: sc.W * k, h: sc.H * k, d, sc }; };
        // laid out on whole pixels of the monitor: the browser draws a box on them before the Map's scale, and its ring, dashes
        // and name must agree on where it ends
        const dpr = m.win.devicePixelRatio || 1, px = (v: number) => Math.round(v * dpr) / dpr, whole = (p: Page) => { const q = dims(p, REF); return { ...q, w: px(q.w), h: px(q.h) }; };
        // a tidy tree: each leaf a slot, a parent centred over its children
        const pos = new Map<string, { x: number; y: number }>();
        let depthMax = 0;
        const place = (p: Page, depth: number, x0: number, seen: Set<string>): number => {
            if (seen.has(p.id)) return 0;
            seen.add(p.id); depthMax = Math.max(depthMax, depth);
            const kids = childrenOf(pages, p.id);
            let x = x0;
            for (const c of kids) x += place(c, depth + 1, x, seen);
            const w = Math.max(1, x - x0);
            pos.set(p.id, { x: x0 + (w - 1) / 2, y: depth });
            return w;
        };
        // each main screen's tree: its slots across and its rows down, and the screens in it
        const trees: { x0: number; n: number; rows: number; ids: Set<string> }[] = [];
        let x = 0; const seen = new Set<string>();
        const tree = (r: Page) => {
            const before = new Set(seen), d0 = depthMax; depthMax = 0;
            const n = place(r, 0, x, seen);
            if (n) trees.push({ x0: x, n, rows: depthMax + 1, ids: new Set([...seen].filter((id) => !before.has(id))) });
            depthMax = Math.max(d0, depthMax); x += n;
        };
        for (const r of childrenOf(pages)) tree(r);
        for (const p of pages) if (!pos.has(p.id)) tree(p);   // anything left (a loop) as a main page
        // the map is laid out once, at REF px a screen, and any zoom is that scaled (a transform: no layout, at any number of
        // screens); the sizer round it takes the scaled size, so the stage scrolls over all of it
        const sizer = m.createDiv({ cls: "vl-mapsizer" }), box = sizer.createDiv({ cls: "vl-mapbox" });
        const NS = "http://www.w3.org/2000/svg";
        const svg = m.doc.createElementNS(NS, "svg"); svg.setAttribute("class", "vl-maplines");
        box.appendChild(svg);
        const links: { par: Page; p: Page; path: SVGPathElement; label?: HTMLElement }[] = [];
        for (const p of this.fig?.noLines ? [] : pages) {
            const par = pages.find((q) => q.id === p.parent);
            if (!par || !pos.has(par.id)) continue;
            const s = stateOf(p);
            const path = m.doc.createElementNS(NS, "path");
            svg.appendChild(path);
            links.push({ par, p, path, label: p.link ? box.createDiv({ cls: "vl-maplink" + (s.ch || s.ed || s.mock || s.bad ? " is-tagged" : ""), text: p.link, attr: { "data-page": p.id } }) : undefined });
        }
        const thumbs: Thumb[] = [];
        for (const p of pages) {
            const { sc } = devs.get(p.id)!, s = stateOf(p);
            const t = box.createDiv({ cls: "vl-thumb" + (s.mock ? " is-mock" : "") + (s.ch ? " is-changed" : "") + (s.ed ? " is-edited" : "") + (p.parent && pages.some((q) => q.id === p.parent) ? "" : " is-main") });
            const ph = t.createDiv({ cls: "vl-tphone" });
            const scr = ph.createDiv({ cls: "vl-screen is-show", attr: { "data-page": p.id } });
            Object.assign(scr.style, { width: `${sc.W}px`, height: `${sc.H}px` });
            if (s.mock) t.createDiv({ cls: "vl-tdash" });
            if (named) t.createDiv({ cls: "vl-tname", text: p.name });
            // words on its top right corner, side by side (a state never relies on colour alone): the agent's change, the
            // user's edit, a mock
            if (s.ch || s.ed || s.mock || s.bad) {
                const tg = t.createDiv({ cls: "vl-ttags" });
                if (s.bad) {   // a click opens the Rules window on this screen's first one (the screen itself: a click elsewhere)
                    const b = tg.createDiv({ cls: "vl-ttag is-rule", text: `${s.bad} Broken`, attr: { role: "button", "aria-label": `${s.bad} ${s.bad === 1 ? "part breaks" : "parts break"} the design's rules: show them` } });
                    b.addEventListener("click", (e) => { e.stopPropagation(); this.openRules(true, true); this.ruleGo(found.findIndex((f) => f.page === p.id)); });
                }
                if (s.ch) tg.createDiv({ cls: "vl-ttag is-changed", text: this.added(p.id) ? "New from the agent" : "From the agent" });
                if (s.ed) tg.createDiv({ cls: "vl-ttag is-edited", text: "Not built" });
                if (s.mock) tg.createDiv({ cls: "vl-ttag", text: "Mock" });
            }
            t.addEventListener("click", () => pick(p));
            if (p.id === cur?.id) t.addClass("is-on");
            const th: Thumb = { id: p.id, t, ph, scr };
            if (!lazy) this.fillThumb(th);
            thumbs.push(th);
        }
        // REF: the screen width the map is laid out at; any zoom is that scaled, names and link labels with their screens
        // (a name is 12 px at 100 %), but never past 1.6 times that on the monitor (--vl-nk): zoomed in, a name 96 px
        // tall ran out of the window. The Mock, Changed and Edited tags shrink with them too but never grow past their
        // size: zoomed in, they keep it on the monitor (scaled by --vl-mk, not drawn in a smaller font: text under a pixel
        // is laid out wrong), so a top row's tags stay in the window. Too small to read, all of them hide
        const REF = 144, TINY = 6.5, NAMEMAX = 1.6;
        const natural = (TW: number) => {
            const slotW = px(TW + GAP), rowH = px(Math.max(...pages.map((p) => dims(p, TW).h)) + LABEL + GAP);
            return { slotW, rowH, W: x * slotW, H: (depthMax + 1) * rowH - GAP + 4 };
        };
        // the map's size at a screen width; with an id, that screen's tree only (x: where it starts in the map)
        const size = (TW0: number, id?: string) => {
            const k = TW0 / REF, n = natural(REF), t = id ? trees.find((r) => r.ids.has(id)) : undefined;
            const row = (n.rowH - GAP + 4) * k;   // one row of screens
            if (!t) return { x: 0, w: n.W * k, h: n.H * k, row };
            return { x: t.x0 * n.slotW * k, w: t.n * n.slotW * k, h: (t.rows * n.rowH - GAP + 4) * k, row };
        };
        const { slotW, rowH, W, H } = natural(REF);
        box.style.width = `${W}px`; box.style.height = `${H}px`;
        svg.setAttribute("width", String(W)); svg.setAttribute("height", String(H));
        const at = (p: Page) => { const q = pos.get(p.id)!; return { cx: q.x * slotW + slotW / 2, top: q.y * rowH, h: whole(p).h }; };
        for (const { p, label } of links) {
            // the line itself: drawn by lay (below), as it starts under the parent's name, which stops growing
            const b = at(p);
            if (label) { label.style.left = `${b.cx}px`; label.style.maxWidth = `${slotW}px`; label.style.top = `${b.top}px`; }   // its foot just over the sub page (the gap: CSS, so it stops growing with the names)
        }
        thumbs.forEach(({ t, ph, scr }, i) => {
            const p = pages[i], q = pos.get(p.id)!, d = whole(p);
            t.style.left = `${px(q.x * slotW + (slotW - d.w) / 2)}px`; t.style.top = `${q.y * rowH}px`; t.style.width = `${d.w}px`;
            ph.style.height = `${d.h}px`; ph.style.borderRadius = `${d.d.radius * d.k}px`;
            // the tags start where the rounded corner ends: set on the tags themselves (a variable on the thumbnail would
            // pass down to every element of its screen)
            const rc = `${d.d.radius * d.k}px`;
            for (const g of Array.from(t.children) as HTMLElement[]) if (g.hasClass("vl-ttags")) g.style.right = rc; else if (g.hasClass("vl-tdash")) g.setCssProps({ "--vl-dh": `${d.h}px`, "--vl-dr": rc });
            scr.style.transform = `scale(${d.k})`; scr.style.setProperty("--vl-iz", String(1 / d.k));   // outlines keep their size
        });
        box.style.setProperty("--vl-ls", String(editCfg.labelSize));   // the tags: Label Size (Settings → General)
        let zoomT = 0;
        const names = new Map(thumbs.map((th) => [th.id, th.t.querySelector<HTMLElement>(".vl-tname")]));
        const lay = (TW0: number) => {
            const k = TW0 / REF;
            // no ring fade while zooming: the map scales at once, a ring easing to its new width would flare for a moment
            box.addClass("is-zooming"); box.win.clearTimeout(zoomT); zoomT = box.win.setTimeout(() => box.removeClass("is-zooming"), 200);
            box.style.transform = `scale(${k})`;
            box.style.setProperty("--vl-mk", String(1 / Math.max(1, k)));
            box.style.setProperty("--vl-nk", String(Math.min(1, NAMEMAX / k)));
            sizer.style.width = `${W * k}px`; sizer.style.height = `${H * k}px`;
            // room over the top row for its tags: they sit past the state's rings (up to 4 px, growing with the names), at Label size
            sizer.style.marginTop = `${Math.max(0, editCfg.labelSize * 1.5 + 4 * Math.min(k, NAMEMAX) + 6 - 32)}px`;
            box.toggleClass("is-tiny", 11 * k < TINY);
            // each line from just under its parent's name (as tall as it is, its gap scaled as the CSS does), down, across,
            // down to the sub page (its link label sits just above it): zoomed in, a line from where a full-size name
            // ended left a long gap under the name
            const nk = Math.min(1, NAMEMAX / k);
            for (const { par, p, path } of links) {
                const a = at(par), b = at(p), nm = names.get(par.id);
                const y0 = a.top + a.h + (named ? 9 + (nm?.offsetHeight || 30) + 6 : 6) * nk, midY = y0 + 8 * nk;
                path.setAttribute("d", `M${a.cx} ${y0} V${midY} H${b.cx} V${b.top - 2}`);
            }
        };
        lay(TW);
        return { slots: x, rows: depthMax + 1, lay, size, thumbs };
    }
    // a thumbnail drawn as its screen is now (no frames, no choice); skipped when it already shows that. True if drawn
    fillThumb(th: Thumb): boolean {
        const pages = this.doc.pages, p = pages.find((q) => q.id === th.id); if (!p) return false;
        const bg = bgOf(pages, p), list = this.onScreen(p, drawnBlocks(pages, p, this.land)), key = JSON.stringify([bg, list]);
        if (th.key === key) return false;
        th.scr.empty(); th.key = key;
        th.scr.style.background = bg ? colorOf(this.theme, bg) : ""; th.ph.style.background = th.scr.style.background;
        const keep = this.sel; this.sel = null;
        for (const b of list) this.drawBlock(th.scr, p, b, true);
        this.sel = keep;
        return true;
    }
    // the stage's Map, kept while the screens' tree, the device, the orientation and the colours stay the same: built
    // ahead in Edit and Show, so pressing Map only shows it. A thumbnail whose screen changed is drawn again (fillMap)
    mapCache: { el: HTMLElement; skey: string; theme: Theme; slots: number; rows: number; lay: (TW: number) => void; size: (TW: number, id?: string) => { x: number; w: number; h: number }; thumbs: Thumb[] } | null = null;
    mapRun = 0; mapAhead = 0;
    // the Map built again on next show; its drawn screens are kept for the new one (getMap)
    mapPrev: Editor["mapCache"] = null;
    dropMap() { if (this.mapCache) this.mapPrev = this.mapCache; this.mapCache = null; }
    mapPick = (p: Page) => { this.setView({ page: p.id }); this.histFollow(p.id); this.setMode("edit"); };
    // an arrow in the Map: ← / → the screen beside it in its row (across branches), ↑ the one it opens from, ↓ the first
    // it opens. Chosen, not opened; the view follows it: in the middle, as the Fit button puts it (Full: fitted to its
    // tree first)
    mapStep(cur: Page, key: string) {
        const pages = this.doc.pages, depth = new Map<string, number>(), order: Page[] = [];
        const walk = (p: Page, d: number) => { if (depth.has(p.id)) return; depth.set(p.id, d); order.push(p); for (const c of childrenOf(pages, p.id)) walk(c, d + 1); };
        for (const r of childrenOf(pages)) walk(r, 0);
        for (const p of pages) walk(p, 0);   // anything left (a loop), as the Map draws it
        let to: Page | undefined;
        if (key === "ArrowUp") to = pages.find((q) => q.id === cur.parent);
        else if (key === "ArrowDown") to = childrenOf(pages, cur.id)[0];
        else if (key === "ArrowLeft" || key === "ArrowRight") {
            const row = order.filter((q) => depth.get(q.id) === depth.get(cur.id)), i = row.indexOf(cur);
            to = row[i + (key === "ArrowLeft" ? -1 : 1)];
        }
        if (to) this.mapSee(to);
    }
    // a screen chosen in the Map, brought into sight
    mapSee(to: Page) {
        this.setView({ page: to.id });
        this.mapFullAt = null;   // (moved by hand or not)
        this.draw();   // Full: fitted to its tree again
        if (this.v.mapHow === "width" && this.v.mapFit === false) this.mapToWidth(); else this.mapCentre();
    }
    getMap() {
        const skey = JSON.stringify([this.wall.win.devicePixelRatio, this.land, this.doc.device ?? "", this.doc.radius ?? "", this.doc.pages.map((p) => [p.id, p.parent ?? "", p.name, p.link ?? "", !!p.mock, p.device ?? "", this.changed(p), this.edited(p)])]);
        const c = this.mapCache;
        if (c && c.skey === skey && c.theme === this.theme) return c;
        const el = this.wall.createDiv({ cls: "vl-stagemap" }); el.detach();   // made in this window's document, kept apart until shown
        const made = { el, skey, theme: this.theme, ...this.drawMap(el, this.mapW(), this.mapPick, true) };
        // a screen already drawn in the Map before (same colours) keeps its picture, moved into the new Map: a new Map's
        // thumbnails start empty, and a Map built again (a tag, a name, a new screen) blinked every screen while it was
        // drawn again. fillThumb redraws only one whose screen changed
        const prev = c ?? this.mapPrev; this.mapPrev = null;
        if (prev && prev.theme === this.theme) {
            const old = new Map(prev.thumbs.map((th) => [th.id, th]));
            for (const th of made.thumbs) {
                const o = old.get(th.id); if (!o?.key) continue;
                th.scr.append(...Array.from(o.scr.childNodes)); th.key = o.key;
                th.scr.style.background = o.scr.style.background; th.ph.style.background = o.ph.style.background;
            }
        }
        return (this.mapCache = made);
    }
    // brings the Map's thumbnails up to date, nearest to the current screen first: on show, ~8 ms a frame; ahead (idle),
    // only while the editor has nothing else to do. A newer call, or a new Map, stops it
    fillMap(c: NonNullable<Editor["mapCache"]>, idle: boolean) {
        const run = ++this.mapRun, win = this.wall.win, cur = this.current();
        const at = (th: Thumb) => ({ x: parseFloat(th.t.style.left) || 0, y: parseFloat(th.t.style.top) || 0 });
        const o = c.thumbs.find((th) => th.id === cur?.id), p0 = o ? at(o) : { x: 0, y: 0 };
        const list = [...c.thumbs].sort((a, b) => { const pa = at(a), pb = at(b); return Math.hypot(pa.x - p0.x, pa.y - p0.y) - Math.hypot(pb.x - p0.x, pb.y - p0.y); });
        let i = 0;
        const step = (dl?: IdleDeadline, ms = 8) => {
            if (run !== this.mapRun || this.mapCache !== c || !this.wall?.isConnected) return;   // replaced, or the editor closed
            const t0 = win.performance.now();
            while (i < list.length && (dl ? dl.timeRemaining() > 2 : win.performance.now() - t0 < ms)) this.fillThumb(list[i++]);
            if (i < list.length) next();
        };
        const next = () => { if (idle) win.requestIdleCallback(step, { timeout: 3000 }); else win.requestAnimationFrame(() => step()); };
        // on show, the first ones drawn before the Map is first painted (up to 60 ms: a usual tree, all of it), so it
        // doesn't show with empty screens for a frame and then fill in; a big one goes on a few per frame
        if (idle) next(); else step(undefined, 60);
    }
    // after a redraw in Edit or Show, once things are quiet: the Map built (or brought up to date) out of sight
    mapLater() {
        window.clearTimeout(this.mapAhead);
        this.mapAhead = window.setTimeout(() => { if (this.wall?.isConnected && !this.v.map && this.doc.pages.length) this.fillMap(this.getMap(), true); }, 600);
    }
    drawPage(p: Page) {
        const dev = framed(deviceOf(p.device ?? this.doc.device), this.doc.radius), { W, H, safe } = this.screen(p), z = this.v.zoom, show = this.v.show;
        const plain = !!this.fig;   // in a note: the screen alone, without its state (mock, changed) or arrows
        const fig = this.wall.createDiv({ cls: "vl-page" + (p.mock && !plain ? " is-mock" : "") + (this.sel?.page === p.id ? " is-sel" : "") });
        if (!plain) fig.createDiv({ cls: "vl-pname", text: p.name + (p.mock ? "  · mock" : "") + (this.oldOf(p) ? "  · before the change" : this.changed(p) ? "  · from the agent" : "") + (this.edited(p) ? "  · not built" : "") });
        if (this.changed(p) && !plain) fig.addClass("is-changed");
        if (this.edited(p) && !plain) fig.addClass("is-edited");
        if (this.oldOf(p)) fig.addClass("is-before");
        // Show: the screen alone, the previous / next screen beside it; its name, the way to it and what it opens are on
        // the screen's name in the top bar (showInfo)
        if (show) fig.addClass("is-showing");
        const row = show ? fig.createDiv({ cls: "vl-showrow" }) : fig;
        const phone = row.createDiv({ cls: "vl-phone" });
        if (show && !plain) this.showAround(row, phone, p);
        phone.style.width = `${W * z}px`; phone.style.height = `${H * z}px`; phone.style.borderRadius = `${dev.radius * z}px`;
        const scr = phone.createDiv({ cls: "vl-screen" + (show ? " is-show" : ""), attr: { "data-page": p.id } });
        const bg = bgOf(this.doc.pages, p);
        if (bg) { scr.style.background = colorOf(this.theme, bg); phone.style.background = scr.style.background; }
        Object.assign(scr.style, { width: `${W}px`, height: `${H}px`, borderRadius: `${dev.radius}px` });
        scaleTo(scr, z);
        scr.style.setProperty("--vl-iz", String(1 / z)); scr.style.setProperty("--vl-ls", String(editCfg.labelSize));   // handles, outlines and labels keep their size on the monitor at any zoom
        {   // the blocks' frames: whole device pixels (see .vl-block::after)
            const dpr = phone.win.devicePixelRatio || 1, dp = (v: number) => `${Math.max(1, Math.round(v * dpr)) / dpr}px`;
            phone.setCssProps({ "--vl-z": String(z), "--vl-f1": dp(1), "--vl-f2": dp(2), "--vl-fdp": dp(4), "--vl-fdl": dp(7) });
        }
        scr.win.requestAnimationFrame(() => crisp(scr, z, !zoomWorks(scr.doc)));   // CSS zoom: sizes only, the browser places every edge itself
        this.drawDeviceOn(scr, p);
        if (!show) for (const [k, v] of Object.entries(safe)) if (v) { const s = scr.createDiv({ cls: `vl-safe is-${k}` }); s.style[k === "top" || k === "bottom" ? "height" : "width"] = `${v}px`; }
        // the frame's blocks (inherit) faded and locked under the page's own while editing; as they are in Show
        const layers = this.layers(p);
        const ov = this.ov, ovOn = !plain && ov.show && anyOn(ov) && (!show || ov.inShow);
        ovlGrid = ovOn && ov.snap && ov.grid.on ? ov.grid.size : 0;
        for (const l of layers) if (!show || !isDraft(l.block, W, H)) this.drawBlock(scr, p, l.block, show, show ? undefined : l);
        if (ovOn) this.drawOv(scr, p, z);
        if (!show) this.spill(scr, p);
        if (!show && this.ov.notes) this.drawMarks(scr, p, z);
        if (!show) this.roomAround(fig, phone);
        scr.toggleClass("is-marking", this.marking && !show);
        // pointer: choose and drag
        // no landscape layout yet (nor a frame's): one button to start it from the portrait one
        if (this.land && !p.land && !layers.length) {
            const mk = scr.createDiv({ cls: "vl-mkland" });
            mk.createDiv({ text: "No landscape layout yet" });
            const go = mk.createEl("button", { cls: "mod-cta", text: "Make landscape from portrait" });
            go.addEventListener("click", (e) => { e.stopPropagation(); this.makeLand(p); });
            go.addEventListener("pointerdown", (e) => e.stopPropagation());
            return;
        }
        if (!show) scr.addEventListener("pointerdown", (e) => this.down(e, p, scr));
        if (!show) scr.addEventListener("dblclick", (e) => this.typeInPlace(e, p));
    }
    // the device on a screen: status bar, cut-out, home indicator (an export may leave them out)
    drawDeviceOn(scr: HTMLElement, p: Page, o: { bars?: boolean; cut?: boolean } = {}) {
        const dev = framed(deviceOf(p.device ?? this.doc.device), this.doc.radius), { W, safe } = this.screen(p);
        // the bar is as high as the doc's top safe area when that is set, else the device's
        const bar = this.doc.bar ?? {}, style = bar.style ?? barOf(dev), barH = this.doc.safe?.top ?? dev.top;
        if (o.bars !== false && !this.land && style === "android" && barH) {
            // Android: the clock on the left, signal and battery on the right, on the bar's own colours
            const sb = scr.createDiv({ cls: "vl-status is-android" }); sb.style.height = `${barH}px`;
            if (bar.fill) sb.style.background = colorOf(this.theme, bar.fill);
            if (bar.ink) sb.style.color = colorOf(this.theme, bar.ink);
            sb.createSpan({ cls: "vl-atime", text: bar.time ?? "12:00" });
            const r = sb.createDiv({ cls: "vl-aicons" });
            r.createSvg("svg", { attr: { viewBox: "0 0 12 12", width: 12, height: 12 } }).createSvg("path", { attr: { d: "M12 0v12H0z" } });
            const batt = r.createSvg("svg", { attr: { viewBox: "0 0 8 13", width: 8, height: 13 } });
            batt.createSvg("rect", { attr: { x: 2.5, y: 0, width: 3, height: 1.5 } });
            batt.createSvg("rect", { attr: { x: 0, y: 1.5, width: 8, height: 11.5, rx: 1 } });
        } else if (o.bars !== false && !this.land && style === "ios" && barH) {
            const sb = scr.createDiv({ cls: "vl-status" }); sb.style.height = `${barH}px`;
            const cutW = dev.cut === "island" ? 125 : dev.cut === "notch" ? 209 : 0;
            sb.style.setProperty("--ear", `${(W - cutW) / 2}px`);
            sb.createDiv({ cls: "vl-ear" }).createSpan({ cls: "vl-time", text: "9:41" });
            const r = sb.createDiv({ cls: "vl-ear" });
            // signal bars, 5G, the battery (built as SVG elements: no HTML strings)
            const bars = r.createSvg("svg", { cls: "vl-bars", attr: { viewBox: "0 0 18 12", width: 18, height: 12 } });
            for (const [x, y, h] of [[0, 7.5, 4.5], [5, 5, 7], [10, 2.5, 9.5], [15, 0, 12]]) bars.createSvg("rect", { attr: { x, y, width: 3, height: h, rx: 1 } });
            r.createSpan({ cls: "vl-net", text: "5G" });
            const batt = r.createSvg("svg", { cls: "vl-batt", attr: { viewBox: "0 0 28 13", width: 28, height: 13 } });
            batt.createSvg("rect", { attr: { x: 0.5, y: 0.5, width: 24, height: 12, rx: 3.8, fill: "none", stroke: "currentColor", opacity: 0.4 } });
            batt.createSvg("rect", { attr: { x: 2, y: 2, width: 16, height: 9, rx: 2.4 } });
            batt.createSvg("path", { attr: { d: "M26 4.5v4a2.2 2.2 0 0 0 0-4z", opacity: 0.45 } });
        }
        if (o.cut !== false && dev.cut !== "none") scr.createDiv({ cls: `vl-cut is-${dev.cut}` + (this.land ? " is-side" : "") });
        if (o.bars !== false && safe.bottom) scr.createDiv({ cls: "vl-home" });
    }
    // Edit: the stage scrolls as far as what sits past the screen (notes, areas, drafts, items out of their block): the
    // page's padding grows by as much, the same on both sides, so the screen stays in the middle of what scrolls
    roomAround(fig: HTMLElement, phone: HTMLElement) {
        const pr = phone.getBoundingClientRect();
        let x = 0, y = 0;
        phone.querySelectorAll<HTMLElement>(":scope > .vl-marks > .vl-mark > *, :scope > .vl-marks > .vl-mark.is-area, :scope > .vl-spill > .vl-block, :scope > .vl-spill > .vl-block > .vl-it[data-top]").forEach((el) => {
            const q = el.getBoundingClientRect(); if (!q.width && !q.height) return;
            x = Math.max(x, pr.left - q.left, q.right - pr.right); y = Math.max(y, pr.top - q.top, q.bottom - pr.bottom);
        });
        const base = parseFloat(getComputedStyle(fig).paddingLeft) || 24, baseTop = parseFloat(getComputedStyle(fig).paddingTop) || 24;
        const px = x || y ? Math.max(24, Math.ceil(x) + 24) : base, pt = x || y ? Math.max(24, Math.ceil(y) + 24) : baseTop;
        if (x || y) { const py = Math.ceil(y) + 24; fig.style.padding = `${pt}px ${px}px ${Math.max(80, py)}px`; }
        // the room before it on the left and top grew or shrank since the last drawing of this screen: the stage scrolls by
        // as much (after it is scrolled back), so the screen stays where it was on the monitor (a note dragged wider, an item
        // dragged out of its block)
        const key = this.camKey(), was = this.roomWas;
        this.roomShift = was && was.key === key ? { x: px - was.x, y: pt - was.y } : null;
        this.roomWas = { key, x: px, y: pt };
    }
    roomWas: { key: string; x: number; y: number } | null = null; roomShift: { x: number; y: number } | null = null;
    // the overlays over the screen; the vanishing points drag (the horizon goes with them)
    drawOv(scr: HTMLElement, p: Page, z: number) {
        scr.querySelectorAll(":scope > .vl-ovl, :scope > .vl-ovframe").forEach((e) => e.remove());
        const { W, H } = this.screen(p), ov = this.ov, off = <T extends { on: boolean }>(x: T): T => ({ ...x, on: false });
        // the layout grids and perspective over the whole screen; the composition guides in their own frame, which moves
        const svg = drawOverlay(scr, { ...ov, thirds: off(ov.thirds), phi: off(ov.phi), spiral: off(ov.spiral), diag: off(ov.diag), center: off(ov.center) }, W, H, this.room(p), z);
        if (compOn(ov)) {
            const A = ov.area ?? { x: 0, y: 0, w: W, h: H };
            const f = scr.createDiv({ cls: "vl-ovframe vl-mark is-area" + (ov.area ? " is-moved" : "") });
            Object.assign(f.style, { left: `${A.x}px`, top: `${A.y}px`, width: `${A.w}px`, height: `${A.h}px` });
            f.style.setProperty("--mc", OVL_COLORS.phi);
            drawOverlay(f, { ...ov, grid: off(ov.grid), cols: off(ov.cols), rows: off(ov.rows), persp: off(ov.persp) }, A.w, A.h, { l: 0, t: 0, r: A.w, b: A.h }, z, { foot: false }).addClass("is-inmark");
            for (const side of ["t", "r", "b", "l"]) f.createDiv({ cls: `vl-medge is-${side}` });
            f.createDiv({ cls: "vl-mtag", text: `Composition  ·  ${ratioText(A.w, A.h)}`, attr: { "aria-label": "Drag: move the composition guides; the corner: resize (Shift: keep the shape). Double-click: the whole screen again", "data-tooltip-position": "top" } });
            f.createDiv({ cls: "vl-mgrip", attr: { "data-ovgrip": "1" } });
            f.addEventListener("pointerdown", (e) => this.ovFrameDown(e, p, scr, z, A));
            f.addEventListener("dblclick", (e) => { e.stopPropagation(); ov.area = null; this.keepOv(); this.drawPages(); });
        }
        // the vanishing points: dragged with the screen holding the pointer (the overlay is drawn again as they move)
        svg.querySelectorAll<SVGCircleElement>(".vl-vp").forEach((h) => h.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.stopPropagation(); e.preventDefault();
            const r = scr.getBoundingClientRect(), two = h.dataset.vp === "2";
            scr.setPointerCapture(e.pointerId);
            const mv = (m: PointerEvent) => {
                const fx = Math.round(((m.clientX - r.left) / z / W) * 1000) / 1000, fy = Math.round(((m.clientY - r.top) / z / H) * 1000) / 1000;
                if (two) ov.persp.x2 = fx; else ov.persp.x = fx;
                ov.persp.y = Math.min(1, Math.max(0, fy));
                this.drawOv(scr, p, z);
            };
            const up = () => { scr.removeEventListener("pointermove", mv); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up); this.keepOv(); this.drawPages(); };
            scr.addEventListener("pointermove", mv); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
        }));
    }
    // the composition frame: its tag or edge moves it, its corner resizes it; snaps to the screen's edges and middle,
    // the blocks and the grid; kept on the device with the other overlay settings
    ovFrameDown(e: PointerEvent, p: Page, scr: HTMLElement, z: number, A: { x: number; y: number; w: number; h: number }) {
        if (e.button !== 0 || e.detail > 1) return;
        e.stopPropagation(); e.preventDefault();
        const grip = !!(e.target as HTMLElement).closest("[data-ovgrip]"), x0 = e.clientX, y0 = e.clientY, st = { ...A }, ov = this.ov;
        const { W, H } = this.screen(p), bl = this.layers(p).map((l) => l.block);
        const lx = [0, W / 2, W, ...bl.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])], ly = [0, H / 2, H, ...bl.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const mv = (m: PointerEvent) => {
            const dx = (m.clientX - x0) / z, dy = (m.clientY - y0) / z;
            if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
            moved = true;
            const on = snap.on && !m.altKey, reach = snap.dist / z, sn = (v: number) => (m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const fit = (v: number, pts: number[], ls: number[]) => { const g = on ? near(pts.map((q) => q + v), ls, reach) : null; return g ? Math.round(v + g.d) : sn(v); };
            const a = { ...st };
            if (grip) { a.w = Math.max(16, fit(st.w + dx, [st.x], lx)); a.h = m.shiftKey ? Math.max(16, Math.round((a.w * st.h) / st.w)) : Math.max(16, fit(st.h + dy, [st.y], ly)); }
            else { a.x = fit(st.x + dx, [0, st.w / 2, st.w], lx); a.y = fit(st.y + dy, [0, st.h / 2, st.h], ly); }
            ov.area = a;
            this.drawOv(scr, p, z);
        };
        const up = () => { scr.removeEventListener("pointermove", mv); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up); if (moved) { this.keepOv(); this.drawPages(); } };
        scr.addEventListener("pointermove", mv); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // the screens in the rail's order (each main screen, then the screens opened from it)
    order(): Page[] {
        const out: Page[] = [], seen = new Set<string>(), pages = this.doc.pages;
        const walk = (p: Page) => { if (seen.has(p.id)) return; seen.add(p.id); out.push(p); for (const c of childrenOf(pages, p.id)) walk(c); };
        for (const p of childrenOf(pages)) walk(p);
        for (const p of pages) walk(p);
        return out;
    }
    showGo(step: number) { const o = this.order(), i = o.findIndex((x) => x.id === this.current()?.id), n = o[i + step]; if (n) { this.setView({ fit: true }); this.openPage(n); } }   // fitted: screens can differ in size
    // the screen's name, the way to it, its note and the screens it opens: in a card under the screen's name in the top bar
    showInfo(box: HTMLElement, p: Page) {
        const o = this.order(), i = o.findIndex((x) => x.id === p.id);
        // one line: where it opens from (and how), mock, its place in the order; the name is in the top bar right above
        const par = p.parent ? this.page(p.parent) : undefined;
        const c = box.createDiv({ cls: "vl-showfrom" });
        if (par) {
            const back = c.createEl("button", { cls: "vl-showlink", attr: { "aria-label": `Back to ${par.name}` } });
            setIcon(back.createSpan(), "corner-left-up"); back.appendText(par.name);
            back.addEventListener("click", () => { this.unInfo(); this.openPage(par); });
            if (p.link) c.createSpan({ cls: "vl-showhow", text: p.link });
        }
        if (p.mock) c.createSpan({ cls: "vl-mocktag", text: "mock" });
        c.createSpan({ cls: "vl-showcount", text: `${i + 1} / ${o.length}` });
        if (p.note) box.createDiv({ cls: "vl-shownote", text: p.note });
        const kids = childrenOf(this.doc.pages, p.id);
        if (kids.length) {
            const g = box.createDiv({ cls: "vl-showkids" });
            g.createSpan({ cls: "vl-showlabel", text: "Opens" });
            for (const k of kids) {
                const c = g.createEl("button", { cls: "vl-showkid" });
                c.createSpan({ cls: "vl-showkn", text: k.name });
                if (k.link) c.createSpan({ cls: "vl-showhow", text: k.link });
                setIcon(c.createSpan({ cls: "vl-showki" }), "arrow-right");
                c.addEventListener("click", () => { this.unInfo(); this.openPage(k); });
            }
        }
    }
    info: HTMLElement | null = null; infoT = 0;
    unInfo() { window.clearTimeout(this.infoT); this.info?.remove(); this.info = null; }
    // Show: the pointer resting on the screen's name opens its card (a tap, on a phone); it stays while the pointer is on
    // either, so its buttons can be pressed
    infoOn(name: HTMLElement, p: Page) {
        name.addClass("has-info");
        const open = () => {
            window.clearTimeout(this.infoT);
            if (this.info?.isConnected) return;
            const R = this.root; if (!R) return;
            const card = (this.info = R.createDiv({ cls: "vl-showinfo" }));
            this.showInfo(card, p);
            const r = name.getBoundingClientRect(), rr = R.getBoundingClientRect();
            card.style.left = `${Math.max(8, Math.min(r.left - rr.left, rr.width - card.offsetWidth - 8))}px`;
            card.style.top = `${r.bottom - rr.top + 6}px`;
            card.addEventListener("mouseenter", () => window.clearTimeout(this.infoT));
            card.addEventListener("mouseleave", later);
        };
        const later = () => { window.clearTimeout(this.infoT); this.infoT = window.setTimeout(() => this.unInfo(), 220); };
        name.addEventListener("mouseenter", () => { window.clearTimeout(this.infoT); this.infoT = window.setTimeout(open, 120); });
        name.addEventListener("mouseleave", later);
        name.addEventListener("click", () => { if (this.info?.isConnected) this.unInfo(); else open(); });
    }
    showAround(row: HTMLElement, phone: HTMLElement, p: Page) {
        const o = this.order(), i = o.findIndex((x) => x.id === p.id);
        const arrow = (step: number, icon: string) => {
            const n = o[i + step], b = createEl("button", { cls: "vl-shownav" + (n ? "" : " is-off"), attr: { "aria-label": n ? `${step < 0 ? "Previous" : "Next"}: ${n.name} (${step < 0 ? "←" : "→"})` : "" } });
            setIcon(b, icon);
            if (n) b.addEventListener("click", () => this.openPage(n)); else b.disabled = true;
            return b;
        };
        row.insertBefore(arrow(-1, "chevron-left"), phone);
        row.appendChild(arrow(1, "chevron-right"));
    }
    // one block again, in its place (a drag keeps its screen element, which holds the pointer)
    redrawBlock(scr: HTMLElement, p: Page, b: Block) {
        const old = scr.querySelector(`[data-block="${b.id}"]`);
        const el = this.drawBlock(scr, p, b, false, this.layers(p).find((l) => l.block === b));
        if (old) old.replaceWith(el);
        this.spill(scr, p);
    }
    // the blocks drawn as the screen is: drafts (wholly outside it) only beside it in the editor
    onScreen(p: Page, list: Block[]) { const { W, H } = this.screen(p); return list.filter((b) => !isDraft(b, W, H)); }
    // while editing, the parts of blocks past the screen's edge, faded: a copy behind the screen, which stays clipped
    // with its round corners, so only what is outside it shows. The copy takes the pointer as the block would (choose,
    // drag back in); a block wholly outside is a draft
    spill(scr: HTMLElement, p: Page) {
        joinLines(scr); this.lineGrips(scr, p);   // every block is drawn: what lines are attached to is there
        const phone = scr.parentElement;
        if (!phone?.hasClass("vl-phone")) return;
        phone.querySelector(":scope > .vl-spill")?.remove();
        const W = parseFloat(scr.style.width), H = parseFloat(scr.style.height), px = (el: HTMLElement, k: "left" | "top" | "width" | "height") => parseFloat(el.style[k]) || 0;
        // items past their own block's edge, the block not showing them (not chosen): a faded copy of the block over it with
        // its inside cut away, so they show, dashed in the block's colour, and a press there takes the block as on it
        scr.querySelectorAll(":scope > .vl-past").forEach((e) => e.remove());
        const outOf = (r: DOMRect, q: DOMRect) => q.width > 0 && (q.left < r.left - 0.5 || q.top < r.top - 0.5 || q.right > r.right + 0.5 || q.bottom > r.bottom + 0.5);
        const blocks = Array.from(scr.querySelectorAll<HTMLElement>(":scope > .vl-block"));
        for (const el of blocks) {
            if (el.hasClass("is-inh") || getComputedStyle(el).overflow !== "hidden") continue;
            const br = el.getBoundingClientRect();
            if (!Array.from(el.querySelectorAll<HTMLElement>(".vl-it[data-top]")).some((i) => outOf(br, i.getBoundingClientRect()))) continue;
            const c = scr.appendChild(el.cloneNode(true) as HTMLElement);
            c.removeClasses(["is-sel", "is-many", "is-hit", "is-hl"]); c.addClass("vl-past");
        }
        // every block shows its items past the screen's edge there, faded
        const sr = scr.getBoundingClientRect();
        const itemsOut = (el: HTMLElement) => !el.hasClass("is-inh") && Array.from(el.querySelectorAll<HTMLElement>(".vl-it[data-top]")).some((i) => outOf(sr, i.getBoundingClientRect()));
        const out = blocks.filter((el) => px(el, "left") < 0 || px(el, "top") < 0 || px(el, "left") + px(el, "width") > W || px(el, "top") + px(el, "height") > H || itemsOut(el));
        if (!out.length) return;
        const g = createDiv({ cls: "vl-spill" });
        Object.assign(g.style, { width: scr.style.width, height: scr.style.height, transform: scr.style.transform, zoom: scr.style.zoom });   // scaled as the screen is
        g.style.setProperty("--vl-iz", scr.style.getPropertyValue("--vl-iz"));
        for (const el of out) {
            const c = g.appendChild(el.cloneNode(true) as HTMLElement), L = px(el, "left"), T = px(el, "top");
            if (L >= W || T >= H || L + px(el, "width") <= 0 || T + px(el, "height") <= 0) c.addClass("is-draft");
        }
        g.addEventListener("pointerdown", (e) => this.down(e, p, scr));
        phone.prepend(g);
    }
    // l (editing): where the block comes from: a frame's (inherited: faded, locked) or an override of one (a small mark)
    drawBlock(scr: HTMLElement, p: Page, b: Block, show: boolean, l?: Layer): HTMLElement {
        const kind = this.kinds.find((k) => k.id === b.kind) ?? this.kinds[0];
        const sel = this.sel?.page === p.id && this.sel.block === b.id;
        const inh = !!l?.from && !l.over;
        const inGroup = !show && this.sel?.page === p.id && this.many.includes(b);
        // holds some of several chosen items: they show past its edge while they move, as one chosen item does
        const holds = !show && this.sel?.page === p.id && this.manyItems.some((x) => x.b === b);
        const el = scr.createDiv({ cls: "vl-block" + (sel || inGroup ? " is-sel" : "") + (sel && this.sel?.item ? " is-host" : "") + (inGroup ? " is-many" : "") + (holds ? " is-holds" : "") + (inh ? " is-inh" : "") + (l?.over ? " is-over" : "") + (b.lock ? " is-lock" : ""), attr: { "data-block": b.id } });
        Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
        applyLook(this.theme, el.style, b);
        if (!show) {
            // the name tag starts where the top edge is straight: past a rounded corner, not floating off its curve
            const rtl = Array.isArray(b.r) ? Number(b.r[0]) || 0 : b.r ?? 0;
            if (rtl > 0) el.style.setProperty("--vl-rtl", `${Math.min(rtl, b.w / 2, b.h / 2)}px`);
            const tag = el.createDiv({ cls: "vl-tag" });
            // the kind as an icon (the frame is the selection colour for every kind); a frame's block, the lock
            setIcon(tag.createSpan({ cls: "vl-tagi" }), inh ? "lock" : kind.icon ?? "square");
            tag.createSpan({ cls: "vl-tagt", text: b.name + (inh ? ` · ${this.page(l.from)?.name ?? "frame"}` : "") });
        }
        for (const it of b.items) drawItem(this.theme, el, it);
        if (!show && this.sel?.page === p.id) for (const x of this.manyItems) if (x.b === b) el.querySelector(`[data-id="${x.it.id}"]`)?.addClass("is-sel");
        if (l?.over && !show) setIcon(el.createDiv({ cls: "vl-overmark", attr: { "aria-label": `Overrides ${this.page(l.over)?.name ?? "the frame"}'s ${b.name}` } }), "layers-2");
        if (sel && inh) { /* locked: no grip, no items to choose */ }
        else if (sel) {
            const id = this.sel?.item;
            if (id) {
                const selEl = el.querySelector<HTMLElement>(`[data-id="${id}"]`);
                selEl?.addClass("is-sel");
                const it = findItem(b.items, id)?.item;
                // the gravity point the item keeps, on the block
                if (it && b.items.includes(it)) { const [ax, ay] = axes(it.g); const d = el.createDiv({ cls: "vl-anchor" }); d.style.left = `${(ax + 1) * 50}%`; d.style.top = `${(ay + 1) * 50}%`; }
                if (it && b.items.includes(it) && RESIZE.includes(it.type)) this.itemGrips(el, b, it);
                if (it && isArc(it)) this.arcGrips(el, b, it);
                if (it && it.type !== "line" && this.ov.ratio && this.ov.show) { const bx = this.itemBox(el, b, it), sb = this.seenBox(el, b, it); if (bx && sb) { const r = el.createDiv({ cls: "vl-ratio is-item", text: ratioText(bx.W, bx.H) }); r.setCssStyles({ left: `${sb.L + sb.W / 2}px`, top: `${sb.T + sb.H}px` }); } }   // right under the item, centred on it
            } else {
                el.createDiv({ cls: "vl-grip", attr: { "data-grip": "1" } });
                if (this.ov.ratio && this.ov.show) { const r = el.createDiv({ cls: "vl-ratio", text: ratioText(b.w, b.h) }); r.addClass("is-under"); }
            }
        }
        return el;
    }

    // a chosen picture / shape (placed in its block, not in a row): a handle at both bottom corners to resize it
    itemGrips(bEl: HTMLElement, b: Block, it: Item) {
        const box = this.itemBox(bEl, b, it); if (!box) return;
        for (const c of ["bl", "br"] as const) {
            const g = bEl.createDiv({ cls: `vl-igrip is-${c}`, attr: { "data-igrip": c, "aria-label": "Resize (Shift: keep the shape, Alt: 1 px)" } });
            const q = this.seenAt(bEl, b, it, { x: c === "bl" ? box.L : box.L + box.W, y: box.T + box.H }); g.setCssStyles({ left: `${q.x}px`, top: `${q.y}px` });
        }
    }
    // a chosen arc: a ring at each end to drag round, wherever it is (its box stays)
    arcGrips(bEl: HTMLElement, b: Block, it: Item & { sweep: number }) {
        const box = this.itemBox(bEl, b, it); if (!box) return;
        for (const [k, a, name] of [["arc0", it.start ?? 0, "start"], ["arc1", (it.start ?? 0) + it.sweep, "end"]] as const) {
            const q = onArc(box.W, box.H, a, (it.sw ?? 0) / 2), g = bEl.createDiv({ cls: "vl-igrip is-turn", attr: { "data-igrip": k, "aria-label": `Drag the arc's ${name} round (Shift: by 15°, Alt: 1°)` } });
            const s = this.seenAt(bEl, b, it, { x: box.L + q.x, y: box.T + q.y }); g.setCssStyles({ left: `${s.x}px`, top: `${s.y}px` });
        }
    }
    // a chosen line (not one in a row): a ring at each end to drag
    lineGrips(scr: HTMLElement, p: Page) {
        scr.querySelectorAll(".vl-igrip:is(.is-end, .is-bend)").forEach((g) => g.remove());
        const it = this.sel?.page === p.id ? this.item()?.item : undefined, b = this.block(), bEl = b && scr.querySelector<HTMLElement>(`:scope > [data-block="${b.id}"]`);
        if (!it || !b || !bEl || it.type !== "line" || bEl.hasClass("is-inh")) return;
        const e = this.lineAt(bEl, b, it); if (!e) return;
        e.ends.forEach((q, i) => {
            const at = isWire(it) && attached(i ? it.to : it.from);
            const g = bEl.createDiv({ cls: "vl-igrip is-end" + (at ? " is-at" : ""), attr: { "data-igrip": i ? "end" : "start", "aria-label": at ? "Attached: drag it off, or onto something else" : "Move this end, or drop it on something to attach it (Shift: level, upright or 45°, Alt: free)" } });
            const s = this.seenAt(bEl, b, it, { x: q.x + e.ox, y: q.y + e.oy }); g.setCssStyles({ left: `${s.x}px`, top: `${s.y}px` });
        });
        const m = isWire(it) && it.path ? bendOf(it) : undefined; if (!m) return;
        const g = bEl.createDiv({ cls: "vl-igrip is-bend", attr: { "data-igrip": "bend", "aria-label": "Bend it (Alt: 1 px)" } });
        const s = this.seenAt(bEl, b, it, { x: m.at.x + e.ox, y: m.at.y + e.oy }), way = spin(m.way.x, m.way.y, this.turnIn(b, it));
        g.setCssStyles({ left: `${s.x}px`, top: `${s.y}px`, cursor: Math.abs(way.x) > Math.abs(way.y) ? "ew-resize" : "ns-resize" });
    }
    // a line's ends in what holds it (the block, or a group), where that starts in the block, and its size; none in a row
    lineAt(bEl: HTMLElement, b: Block, it: Item) {
        const h = parentOf(b.items, it.id), el = bEl.querySelector<HTMLElement>(`[data-id="${it.id}"]`); if (!el || (h && h.type !== "group")) return null;
        const o = h ? this.itemBox(bEl, b, h) : { L: 0, T: 0, W: b.w, H: b.h }, r = this.itemBox(bEl, b, it); if (!o || !r) return null;
        const ends = isWire(it) ? endsOf(it) : lineEnds(it, { ...r, L: r.L - o.L, T: r.T - o.T });
        return ends ? { ends, ox: o.L, oy: o.T, W: o.W, H: o.H } : null;
    }
    // give a line its ends: points or what they are attached to. A plain line that is level or upright between two points is
    // a divider (a thin box, kept to its anchor)
    setEnds(it: Item, a: End, c: End, room: { W: number; H: number }, g = it.g) {
        const thick = lineThick(it);
        if (typeof a !== "string" && typeof c !== "string" && !it.arrow && !it.path) {
            const level = a[1] === c[1], W = Math.abs(a[0] - c[0]), H = Math.abs(a[1] - c[1]);
            if ((level || a[0] === c[0]) && Math.max(W, H) > thick) {
                const w = level ? W : thick, h = level ? thick : H, [ax, ay] = axes(g), L = Math.min(a[0], c[0]) - (level ? 0 : thick / 2), T = Math.min(a[1], c[1]) - (level ? thick / 2 : 0);
                delete it.from; delete it.to; delete it.sw;
                if (g) it.g = g;
                it.w = w; it.h = h; it.dx = tidy(ax < 0 ? L : ax > 0 ? room.W - L - w : L + w / 2 - room.W / 2); it.dy = tidy(ay < 0 ? T : ay > 0 ? room.H - T - h : T + h / 2 - room.H / 2);
                return;
            }
        }
        it.from = a; it.to = c; it.sw = thick;
        delete it.g; delete it.dx; delete it.dy; delete it.w; delete it.h;
    }
    // what a line's end would attach to under the pointer: an item (not a line, nor what holds this one), else another block
    aimAt(e: PointerEvent, scr: HTMLElement, own: HTMLElement, z: number): { el: HTMLElement; id: string } | null {
        const reach = 10 / z;
        for (const x of scr.doc.elementsFromPoint(e.clientX, e.clientY)) {
            if (!scr.contains(x) || x.closest(".vl-igrip")) continue;
            const i = x.closest<HTMLElement>(".vl-it"), b = x.closest<HTMLElement>(".vl-block"); if (!b) continue;
            if (i && (i.hasClass("vl-i-line") || i.contains(own))) continue;
            if (!i && b.contains(own)) return null;   // its own block's empty space: a point
            const el = i ?? b, id = el.dataset.id ?? el.dataset.block, r = el.getBoundingClientRect(); if (!id) continue;
            // close to the middle of a side: that side
            const k = b.getBoundingClientRect().width / parseFloat(b.style.width) || 1;
            const side = ([["t", 0.5, 0], ["r", 1, 0.5], ["b", 0.5, 1], ["l", 0, 0.5]] as const).find(([, fx, fy]) => Math.hypot(e.clientX - r.left - r.width * fx, e.clientY - r.top - r.height * fy) / k < Math.min(reach, r.width / k / 4, r.height / k / 4))?.[0];
            return { el, id: side ? `${id}:${side}` : id };
        }
        return null;
    }
    // an item's box in its block's points, as drawn (hug and fill too), as if nothing were turned: what its place and size are in
    itemBox(bEl: HTMLElement, b: Block, it: Item) { const el = bEl.querySelector(`[data-id="${it.id}"]`); return el ? flat(el, () => this.seenBox(bEl, b, it)) : null; }
    // the box around it as it is seen, turned: what others snap to and line up with
    seenBox(bEl: HTMLElement, b: Block, it: Item) {
        const iEl = bEl.querySelector<HTMLElement>(`[data-id="${it.id}"]`), br = bEl.getBoundingClientRect();
        if (!iEl || !br.width) return null;
        const ir = iEl.getBoundingClientRect(), k = br.width / b.w;
        return { L: (ir.left - br.left) / k, T: (ir.top - br.top) / k, W: ir.width / k, H: ir.height / k };
    }
    // the turned items a point of it is drawn in: itself, then what holds it
    turned(b: Block, it: Item) { const out: Item[] = []; for (let x: Item | null | undefined = it; x; x = parentOf(b.items, x.id)) if (turnOf(x)) out.push(x); return out; }
    turnIn(b: Block, it: Item) { return this.turned(b, it).reduce((n, x) => n + turnOf(x), 0); }
    // where a point of an unturned box (itemBox) is seen; back: the other way
    seenAt(bEl: HTMLElement, b: Block, it: Item, q: { x: number; y: number }, back = false) {
        const all = this.turned(b, it); if (back) all.reverse();
        for (const x of all) { const o = this.itemBox(bEl, b, x); if (!o) continue; const cx = o.L + o.W / 2, cy = o.T + o.H / 2, r = spin(q.x - cx, q.y - cy, back ? -turnOf(x) : turnOf(x)); q = { x: cx + r.x, y: cy + r.y }; }
        return q;
    }
    // a turned box became another one: how far to move that, so what is in it is seen where it was (it turns about its middle)
    holdTurn(was: Box, now: Box, deg: number) {
        const x = was.L + was.W / 2 - now.L - now.W / 2, y = was.T + was.H / 2 - now.T - now.H / 2, r = spin(x, y, deg);
        return { x: x - r.x, y: y - r.y };
    }
    // the lines a box snaps to: an item's in its block (block points), a block's on the screen
    itemLines(bEl: HTMLElement, b: Block, it: Item, skip?: Set<string>): Lines {
        const x: number[] = [], y: number[] = [], p = this.page();
        // the overlay lines, in the block's points
        if (p) { const { W, H } = this.screen(p), o = overlayLines(this.ov, W, H, this.room(p)), ml = this.markLines(p); x.push(...[...o.x, ...ml.x].map((v) => v - b.x)); y.push(...[...o.y, ...ml.y].map((v) => v - b.y)); }
        if (snap.frame) {
            x.push(0, b.w / 2, b.w); y.push(0, b.h / 2, b.h);
            for (const m of snap.margins) { x.push(m, b.w - m); y.push(m, b.h - m); }
        }
        if (snap.others) for (const o of b.items) {
            if (o === it || skip?.has(o.id)) continue;
            const r = this.seenBox(bEl, b, o); if (!r) continue;
            x.push(r.L, r.L + r.W / 2, r.L + r.W); y.push(r.T, r.T + r.H / 2, r.T + r.H);
        }
        return { x, y };
    }
    blockLines(p: Page, b: Block, skip?: Set<string>): Lines {
        const { W, H, safe } = this.screen(p), o = overlayLines(this.ov, W, H, this.room(p)), ml = this.markLines(p), x: number[] = [...o.x, ...ml.x], y: number[] = [...o.y, ...ml.y];
        if (snap.frame) {
            const l = safe.left, r = W - safe.right, t = safe.top, bo = H - safe.bottom;
            x.push(0, W / 2, W, l, r); y.push(0, H / 2, H, t, bo);
            for (const m of snap.margins) { x.push(l + m, r - m); y.push(t + m, bo - m); }
        }
        if (snap.others) for (const { block: o } of this.layers(p)) {
            if (o.id === b.id || skip?.has(o.id)) continue;
            x.push(o.x, o.x + o.w / 2, o.x + o.w); y.push(o.y, o.y + o.h / 2, o.y + o.h);
        }
        return { x, y };
    }
    // the lines a drag snapped to, across the screen (screen points); none = cleared
    // the boxes of a block's top-level items (skip: those moving), in the block's points
    itemBoxes(bEl: HTMLElement, b: Block, skip: Set<string>): Box[] {
        const out: Box[] = [];
        for (const o of b.items) { if (skip.has(o.id)) continue; const r = this.seenBox(bEl, b, o); if (r) out.push(r); }
        return out;
    }
    // the other blocks drawn on a screen, in screen points
    blockBoxes(p: Page, b: Block, skip?: Set<string>): Box[] {
        return this.layers(p).map((l) => l.block).filter((o) => o !== b && !skip?.has(o.id)).map((o) => ({ L: o.x, T: o.y, W: o.w, H: o.h }));
    }
    // equal sizes: a bar along the box being resized and along each neighbour of that size, with the size
    sizeMarks(gm: GapMark[], others: Box[], me: Box, axis: "x" | "y") {
        const k = 6 / this.v.zoom, S = axis === "x" ? me.W : me.H, t = String(Math.round(S));
        const bar = (o: Box) => gm.push(axis === "x" ? { axis, from: o.L, to: o.L + o.W, at: o.T + o.H + k, text: t } : { axis, from: o.T, to: o.T + o.H, at: o.L + o.W + k, text: t });
        bar(me);
        for (const o of others) if (Math.round(axis === "x" ? o.W : o.H) === Math.round(S)) bar(o);
    }
    // marks: equal gaps or sizes, each a short bar with its number; axis x: from..to across, at its height (screen points)
    // while a drag runs (xs given) every item's frame shows, the edges there are to snap to; guides(scr) alone ends it
    guides(scr: HTMLElement, xs?: number[], ys: number[] = [], marks: GapMark[] = []) {
        scr.querySelectorAll(".vl-guide, .vl-gapm").forEach((g) => g.remove());
        scr.toggleClass("has-gapm", !!snap.guides && !!xs && marks.length > 0);   // hides the size label under their numbers
        scr.toggleClass("is-dragging", xs !== undefined);
        if (!snap.guides || !xs) return;
        for (const v of xs) { const g = scr.createDiv({ cls: "vl-guide is-v" }); g.style.left = `${v}px`; }
        for (const v of ys) { const g = scr.createDiv({ cls: "vl-guide is-h" }); g.style.top = `${v}px`; }
        for (const m of marks) {
            // a gap: a band filling it, its number past the row's edge; a size: a bar with end ticks, its number past it
            const band = m.a !== undefined && m.b !== undefined;
            const g = scr.createDiv({ cls: `vl-gapm is-${m.axis}${band ? " is-band" : ""}` });
            const len = `${Math.max(0, m.to - m.from)}px`, w = band ? `${Math.max(0, m.b! - m.a!)}px` : "";
            if (m.axis === "x") g.setCssStyles({ left: `${m.from}px`, width: len, top: `${band ? m.a : m.at}px`, ...(band ? { height: w } : {}) });
            else g.setCssStyles({ top: `${m.from}px`, height: len, left: `${band ? m.a : m.at}px`, ...(band ? { width: w } : {}) });
            g.createSpan({ text: m.text });
        }
    }
    // drag a corner: w / h change live (snapped like blocks, Alt 1 px, Shift keeps the shape); the opposite edge stays put,
    // whatever the item's gravity (its offset follows); a "fill" size becomes a number
    resizeItem(e: PointerEvent, p: Page, b: Block, scr: HTMLElement, corner: "bl" | "br") {
        const it = this.item()?.item, bEl = scr.querySelector<HTMLElement>(`[data-block="${b.id}"]`);
        const box0 = it && bEl ? this.itemBox(bEl, b, it) : null;
        if (!it || !box0) return;
        const L0 = Math.round(box0.L), T0 = Math.round(box0.T), W0 = Math.round(box0.W), H0 = Math.round(box0.H);
        const [ax, ay] = axes(it.g), x0 = e.clientX, y0 = e.clientY, z = this.v.zoom, deg = turnOf(it);   // turned: sized along its own sides, to the grid only
        let moved = false;
        const lines = this.itemLines(bEl!, b, it), near0 = this.itemBoxes(bEl!, b, new Set([it.id]));
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            const { x: dx, y: dy } = spin((m.clientX - x0) / z, (m.clientY - y0) / z, -deg);
            if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
            if (!moved) { moved = true; this.begin(); }
            const sn = (v: number) => Math.max(4, m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const on = snap.on && !m.altKey && !deg, reach = snap.dist / z, gx: number[] = [], gy: number[] = [];
            // the moving edges snap to a line in reach, else the size to the grid
            const gX = on ? near([corner === "br" ? L0 + W0 + dx : L0 + dx], lines.x, reach) : null;
            if (gX) gx.push(gX.at);
            // no line in reach: the same width or height as another item, else the grid
            const sw = on && !gX && snap.others ? sameSize(corner === "br" ? W0 + dx : W0 - dx, near0.map((o) => o.W), reach) : null;
            const W = gX ? Math.max(4, Math.round(corner === "br" ? gX.at - L0 : L0 + W0 - gX.at)) : sw !== null ? Math.round(sw) : sn(corner === "br" ? W0 + dx : W0 - dx);
            const gY = on && !m.shiftKey ? near([T0 + H0 + dy], lines.y, reach) : null;
            if (gY) gy.push(gY.at);
            const sh = on && !gY && !m.shiftKey && snap.others ? sameSize(H0 + dy, near0.map((o) => o.H), reach) : null;
            const H = m.shiftKey && W0 && H0 ? Math.max(4, Math.round((W * H0) / W0)) : gY ? Math.max(4, Math.round(gY.at - T0)) : sh !== null ? Math.round(sh) : sn(H0 + dy);
            const gm: GapMark[] = [], me: Box = { L: corner === "br" ? L0 : L0 + W0 - W, T: T0, W, H };
            if (sw !== null) this.sizeMarks(gm, near0, me, "x");
            if (sh !== null) this.sizeMarks(gm, near0, me, "y");
            const t = deg ? this.holdTurn({ L: L0, T: T0, W: W0, H: H0 }, me, deg) : { x: 0, y: 0 }, L = tidy(me.L + t.x), T = tidy(T0 + t.y);
            it.w = W; it.h = H;
            it.dx = ax < 0 ? L : ax > 0 ? b.w - L - W : Math.round(L + W / 2 - b.w / 2);
            it.dy = ay < 0 ? T : ay > 0 ? b.h - T - H : Math.round(T + H / 2 - b.h / 2);
            this.redrawBlock(scr, p, b);
            this.guides(scr, gx.map((v) => v + b.x), gy.map((v) => v + b.y), shiftMarks(gm, b.x, b.y));
            this.livePanel();
        };
        const up = () => { scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up); this.guides(scr); if (moved) { this.end(); this.drawPanel(); } };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }

    // drag a line's middle: an elbow's middle piece, a curve's bow; only the way it can go
    dragBend(e: PointerEvent, p: Page, b: Block, scr: HTMLElement) {
        const it = this.item()?.item, m0 = it && bendOf(it); if (!it || !m0) return;
        const x0 = e.clientX, y0 = e.clientY, z = this.v.zoom, deg = this.turnIn(b, it); let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            const { x: dx, y: dy } = spin((m.clientX - x0) / z, (m.clientY - y0) / z, -deg);
            if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
            if (!moved) { moved = true; this.begin(); }
            const v = m0.bend + dx * m0.way.x + dy * m0.way.y, bend = m.altKey ? Math.round(v) : Math.round(v / grid()) * grid();
            if (bend || it.path === "curve") it.bend = bend || 0; else delete it.bend;
            this.redrawBlock(scr, p, b); this.livePanel();
        };
        const up = () => { scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up); if (moved) { this.end(); this.drawPanel(); } };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // drag an end of an arc round its middle, by 5° (Shift 15°, Alt 1°): the other end stays. It stops at nothing and at a whole turn
    dragArc(e: PointerEvent, p: Page, b: Block, scr: HTMLElement, first: boolean) {
        const it = this.item()?.item, bEl = scr.querySelector<HTMLElement>(`:scope > [data-block="${b.id}"]`), box = it && bEl ? this.itemBox(bEl, b, it) : null;
        if (!it || !isArc(it) || !bEl || !box || !box.W || !box.H) return;
        const angle = (m: PointerEvent) => {   // the pointer's place on the ellipse, as onArc counts it
            const r = bEl0.getBoundingClientRect(), k = r.width / b.w;
            const q = this.seenAt(bEl0, b, it, { x: (m.clientX - r.left) / k, y: (m.clientY - r.top) / k }, true);
            return Math.atan2((q.x - box.L - box.W / 2) / box.W, (box.T + box.H / 2 - q.y) / box.H) * 180 / Math.PI;
        };
        let bEl0 = bEl, was = angle(e), turned = 0, moved = false;
        const s0 = it.start ?? 0, w0 = it.sweep, x0 = e.clientX, y0 = e.clientY;
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            if (!moved && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 2) return;
            if (!moved) { moved = true; this.begin(); }
            const now = angle(m), d = now - was; was = now;
            turned += d > 180 ? d - 360 : d < -180 ? d + 360 : d;   // over the bottom: on, not back round
            const by = m.altKey ? 1 : m.shiftKey ? 15 : 5, end = s0 + w0, to = Math.round(((first ? s0 : end) + turned) / by) * by;
            const sweep = Math.max(w0 < 0 ? -360 : 0, Math.min(w0 < 0 ? 0 : 360, first ? end - to : to - s0));
            it.sweep = sweep;
            if (first) it.start = (((end - sweep) % 360) + 360) % 360 || undefined;
            this.redrawBlock(scr, p, b);
            bEl0 = scr.querySelector<HTMLElement>(`:scope > [data-block="${b.id}"]`) ?? bEl0;
            this.livePanel();
        };
        const up = () => { scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up); if (moved) { this.end(); this.drawPanel(); } };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // drag an end of a line: the other end stays. Over an item or another block it attaches to it (Alt: it does not); else it
    // snaps to the lines items snap to and to the other end's level, else to the grid
    dragEnd(e: PointerEvent, p: Page, b: Block, scr: HTMLElement, which: "start" | "end") {
        const it = this.item()?.item, bEl = scr.querySelector<HTMLElement>(`:scope > [data-block="${b.id}"]`), at = it && bEl ? this.lineAt(bEl, b, it) : null;
        if (!it || !at) return;
        const i = which === "start" ? 0 : 1, from = at.ends[i], still = at.ends[1 - i], held: End = isWire(it) ? (i ? it.from : it.to) : [tidy(still.x), tidy(still.y)], g0 = it.g, holder = parentOf(b.items, it.id);
        const x0 = e.clientX, y0 = e.clientY, z = this.v.zoom, deg = this.turnIn(b, it), bl = deg ? { x: [], y: [] } : this.itemLines(bEl!, b, it), lines = { x: [...bl.x.map((v) => v - at.ox), still.x], y: [...bl.y.map((v) => v - at.oy), still.y] };
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            const { x: dx, y: dy } = spin((m.clientX - x0) / z, (m.clientY - y0) / z, -deg);
            if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
            if (!moved) { moved = true; this.begin(); }
            const on = snap.on && !m.altKey, reach = snap.dist / z, gx: number[] = [], gy: number[] = [], raw = { x: from.x + dx, y: from.y + dy };
            const sn = (v: number) => (m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const own = scr.querySelector<HTMLElement>(`:scope > [data-block="${b.id}"] [data-id="${it.id}"]`), aim = own && !m.altKey && !m.shiftKey ? this.aimAt(m, scr, own, z) : null;
            const q = { x: sn(raw.x), y: sn(raw.y) };
            let end: End;
            if (aim && attached(aim.id)?.id !== attached(held)?.id) end = aim.id;
            else {
                if (m.shiftKey) {
                    const vx = raw.x - still.x, vy = raw.y - still.y, turn = Math.round(Math.atan2(vy, vx) / (Math.PI / 4)), len = sn(Math.max(Math.abs(vx), Math.abs(vy)));
                    q.x = still.x + Math.round(Math.cos(turn * Math.PI / 4)) * len; q.y = still.y + Math.round(Math.sin(turn * Math.PI / 4)) * len;
                } else if (on) {
                    const nx = near([raw.x], lines.x, reach), ny = near([raw.y], lines.y, reach);
                    if (nx) { q.x = nx.at; gx.push(nx.at); }
                    if (ny) { q.y = ny.at; gy.push(ny.at); }
                }
                if (Math.abs(q.x - still.x) < 1) q.x = still.x;   // a thin line's middle can be on a half point
                if (Math.abs(q.y - still.y) < 1) q.y = still.y;
                if (Math.hypot(q.x - still.x, q.y - still.y) < 4) return;   // the ends never meet
                end = [tidy(q.x), tidy(q.y)];
            }
            this.setEnds(it, i ? held : end, i ? end : held, at, g0);
            this.redrawBlock(scr, p, b);
            scr.querySelectorAll(".is-aim").forEach((x) => x.removeClass("is-aim"));
            if (typeof end === "string" && aim) { const id = aim.el.dataset.id ?? ""; (id ? scr.querySelector(`[data-id="${id}"]`) : aim.el)?.addClass("is-aim"); }
            if (!deg) this.guides(scr, gx.map((v) => v + b.x + at.ox), gy.map((v) => v + b.y + at.oy));
            this.livePanel();
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            this.guides(scr); scr.querySelectorAll(".is-aim").forEach((x) => x.removeClass("is-aim"));
            if (moved) { if (holder?.type === "group" && b.items.includes(holder)) this.refit(scr, b, holder); this.end(); this.drawPanel(); }
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }

    // ---- pointer: a tap chooses, a drag moves (snaps to 4 px, Alt for 1 px)
    down(e: PointerEvent, p: Page, scr: HTMLElement) {
        if (e.button !== 0) return;
        if (this.marking) { this.markDraw(e, p, scr); return; }
        const t = e.target as HTMLElement;
        const bEl = t.closest<HTMLElement>("[data-block]"), b = bEl ? this.blocks(p).find((x) => x.id === bEl.dataset.block) : undefined;
        const grip = !!t.closest("[data-grip]");
        const itEl = t.closest<HTMLElement>(".vl-it");
        // an item inside a row moves with its row: the drag takes the top-level item, the tap chooses the inner one
        const topEl = t.closest<HTMLElement>("[data-top]");
        let pickId = itEl?.dataset.id, dragId = topEl?.dataset.id;
        // groups: a tap chooses the group until it (or something in it) is chosen, then what is in it; a drag moves the
        // item at the level that is open (in an open group: its item, alone)
        if (b && itEl) { const r = this.pickLevel(b, itEl); pickId = r.pick; dragId = r.drag ?? dragId; }
        const before = this.sel;
        // Ctrl (Cmd) + Shift on a block: the block itself, never an item in it (a drag moves it), as a press on its name tag
        const wholeBlock = (!!b && (e.ctrlKey || e.metaKey) && e.shiftKey) || !!t.closest(".vl-tag");
        // empty space on the screen: a drag chooses the blocks in its area, a tap the page; Ctrl (Cmd): the items, anywhere
        if (!bEl || ((e.ctrlKey || e.metaKey) && !wholeBlock && !t.closest("[data-grip], [data-igrip]"))) { this.marquee(e, p, scr, false); return; }
        // an item of the item group: they move together; Shift+click on an item: in or out of the items chosen, in any
        // block (with an item chosen, it starts them with that one)
        const mi = this.manyItems;
        // (an item in a row or a column is chosen as itself, as a click chooses it, not its row: #173)
        const hitId = pickId ?? dragId;
        if (b && dragId && hitId && mi.some((x) => x.it.id === dragId || x.it.id === hitId) && !e.shiftKey && !wholeBlock) { this.dragItems(e, p, scr, b, hitId); return; }
        if (b && hitId && e.shiftKey && !wholeBlock && !b.lock && findItem(b.items, hitId)) {
            const list = mi.map((x) => ({ block: x.b.id, item: x.it.id }));
            if (!list.length && this.sel?.item && this.block()) list.push({ block: this.block()!.id, item: this.sel.item });
            const i = list.findIndex((x) => x.item === hitId);
            if (i >= 0) list.splice(i, 1);
            else {
                // an item and what holds it are never both chosen: the one clicked takes the place of the other
                const hit = findItem(b.items, hitId)!.item;
                for (let k = list.length - 1; k >= 0; k--) { const x = list[k]; if (x.block !== b.id) continue; const o = findItem(b.items, x.item)?.item; if (o && (findItem(o.items ?? [], hitId) || findItem(hit.items ?? [], o.id))) list.splice(k, 1); }
                list.push({ block: b.id, item: hitId });
            }
            this.chooseItems(p, list);
            this.holdWatch(e, p, b, true);
            return;
        }
        if (!b) {
            // a frame's block (locked here): chosen, to override it or go and edit it in its page
            const l = this.layers(p).find((x) => x.block.id === bEl.dataset.block);
            this.choose(l ? { page: p.id, block: l.block.id } : { page: p.id });
            return;
        }
        // Shift+click: a block in or out of the group (the block chosen alone starts it)
        if (e.shiftKey && !wholeBlock && !this.sel?.item) {
            const ids = this.many.map((x) => x.id);
            if (!ids.length && this.sel?.page === p.id && this.sel.block && this.sel.block !== b.id && this.blocks(p).some((x) => x.id === this.sel!.block)) ids.push(this.sel.block);
            const i = ids.indexOf(b.id);
            if (i >= 0) ids.splice(i, 1); else ids.push(b.id);
            this.chooseMany(p, ids);
            return;
        }
        if (this.many.includes(b)) { this.dragMany(e, p, scr, b); return; }
        const ig = t.closest<HTMLElement>("[data-igrip]");
        if (ig && this.sel?.item && this.sel.block === b.id) { const c = ig.dataset.igrip; if (c === "start" || c === "end") this.dragEnd(e, p, b, scr, c); else if (c === "bend") this.dragBend(e, p, b, scr); else if (c === "arc0" || c === "arc1") this.dragArc(e, p, b, scr, c === "arc0"); else this.resizeItem(e, p, b, scr, c as "bl" | "br"); return; }
        // a click on an item chooses it straight away (a drag moves it); on the block's own space, the block
        const blockChosen = before?.page === p.id && before.block === b.id;
        const target: Sel = pickId && !wholeBlock ? { page: p.id, block: b.id, item: pickId } : { page: p.id, block: b.id };
        const dragItem = target?.item ? findItem(b.items, dragId!)?.item : undefined;
        const holder = dragItem ? parentOf(b.items, dragItem.id) : null, inGroup = holder?.type === "group", deg = holder ? this.turnIn(b, holder) : 0;   // in a group: grid steps, then the group fits its items again
        const x0 = e.clientX, y0 = e.clientY, z = this.v.zoom, start = { ...b }, istart = dragItem ? { dx: dragItem.dx ?? 0, dy: dragItem.dy ?? 0 } : null;
        let moved = false;
        // what the drag snaps to, measured once as it starts (the rest stays put): the item's box and its block's lines,
        // or the block's lines on the screen
        let ib: Box | null = null, sb: Box | null = null, lines: Lines = { x: [], y: [] };
        let near0: Box[] = [];   // the neighbours, for equal gaps and sizes: the block's other items, or the screen's other blocks
        let ex: Edges | undefined, ey: Edges | undefined;   // the frame's edges, neighbours for equal gaps: the block's sides, or the screen's room
        const R = this.room(p, b), keep = !b.bleed && inRoom(b, R);
        scr.setPointerCapture(e.pointerId);
        // held still a moment (not on a handle or the name tag): a drag then draws an area that picks this block's items
        const hold = grip || wholeBlock || t.closest("[data-igrip]") ? 0 : window.setTimeout(() => {
            if (moved) return;
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            this.areaIn(e, p, b, e.shiftKey, () => { this.choose(target); });
        }, HOLD);
        const move = (m: PointerEvent) => {
            const { x: dx, y: dy } = spin((m.clientX - x0) / z, (m.clientY - y0) / z, -deg);
            if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
            if (!moved) {
                moved = true; this.begin(); window.clearTimeout(hold);
                const be = scr.querySelector<HTMLElement>(`[data-block="${b.id}"]`);
                if (dragItem && be && !inGroup) { ib = this.itemBox(be, b, dragItem); sb = this.seenBox(be, b, dragItem); lines = this.itemLines(be, b, dragItem); near0 = this.itemBoxes(be, b, new Set([dragItem.id])); ex = [0, b.w]; ey = [0, b.h]; }
                else if (!dragItem) { lines = this.blockLines(p, b); near0 = this.blockBoxes(p, b); ex = [R.l, R.r]; ey = [R.t, R.b]; }
                if (!blockChosen || target?.item !== this.sel?.item) { this.sel = target; this.drawPanel(); }
            }
            const sn = (v: number) => (m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const on = snap.on && !m.altKey, reach = snap.dist / z, gx: number[] = [], gy: number[] = [];
            const pick = (pts: number[], ls: number[], out: number[]) => { const g = on ? near(pts, ls, reach) : null; if (g) out.push(g.at); return g; };
            const gm: GapMark[] = [];
            // equal gaps, after the lines: a line in reach (an edge or a middle) always wins, and its gaps are marked when it
            // happens to make equal ones; with no line in reach the box snaps to the nearest equal gap
            const gap = (me: Box, axis: "x" | "y", lineD: number | null): GapStop | null => {
                if (!on || !snap.others) return null;
                const edges = axis === "x" ? ex : ey, at = axis === "x" ? me.L : me.T, stops = gapStops(me, near0, axis, edges);
                const s = lineD !== null ? stops.find((o) => Math.abs(o.at - (at + lineD)) < 0.5) ?? null : nearStop(stops, at, reach);
                if (!s) return null;
                const a = axis === "x" ? me.T : me.L, z2 = axis === "x" ? me.T + me.H : me.L + me.W;
                // every gap of that width in the row, with the box in its new place
                const placed: Box = axis === "x" ? { ...me, L: s.at } : { ...me, T: s.at };
                for (const [f, t] of sameGaps(placed, near0, axis, s.gap, edges)) gm.push({ axis, from: f, to: t, at: z2, a, b: z2, text: String(s.gap) });
                return lineD !== null ? null : s;
            };
            let ox = 0, oy = 0;   // guides in screen points: an item's are in its block
            if (dragItem && istart) {
                const [ax, ay] = axes(dragItem.g), wire = isWire(dragItem) && !!ib, bx = wire ? ib!.L - istart.dx : 0, by = wire ? ib!.T - istart.dy : 0;   // a line between two ends: dx dy is how far it moved
                ox = b.x; oy = b.y;
                const me: Box | null = sb ? { L: sb.L + dx, T: sb.T + dy, W: sb.W, H: sb.H } : null, tx = ib && sb ? sb.L - ib.L : 0, ty = ib && sb ? sb.T - ib.T : 0;   // turned: it snaps as it is seen
                if (dragItem.w !== "fill") {
                    const L = (ib?.L ?? 0) + dx, W = ib?.W ?? 0, g = me ? pick([me.L, me.L + me.W / 2, me.L + me.W], lines.x, gx) : null;
                    const s = me ? gap(me, "x", g ? g.d : null) : null;
                    dragItem.dx = s ? toD(ax, s.at - tx, W, b.w) - bx : g ? toD(ax, L + g.d, W, b.w) - bx : sn(istart.dx + (ax > 0 ? -dx : dx));
                }
                if (dragItem.h !== "fill") {
                    const T = (ib?.T ?? 0) + dy, H = ib?.H ?? 0, g = me ? pick([me.T, me.T + me.H / 2, me.T + me.H], lines.y, gy) : null;
                    const s = me ? gap(me, "y", g ? g.d : null) : null;
                    dragItem.dy = s ? toD(ay, s.at - ty, H, b.h) - by : g ? toD(ay, T + g.d, H, b.h) - by : sn(istart.dy + (ay > 0 ? -dy : dy));
                }
            } else if (grip) {
                const gR = pick([start.x + start.w + dx], lines.x, gx), gB = pick([start.y + start.h + dy], lines.y, gy);
                b.w = Math.max(8, gR ? Math.round(gR.at - start.x) : sn(start.w + dx));
                b.h = Math.max(8, gB ? Math.round(gB.at - start.y) : sn(start.h + dy));
                // the same width or height as another block (when no line is snapped on that side)
                if (on && snap.others) {
                    const sw = gR ? null : sameSize(start.w + dx, near0.map((o) => o.W), reach), sh = gB ? null : sameSize(start.h + dy, near0.map((o) => o.H), reach);
                    if (sw !== null) b.w = Math.round(sw);
                    if (sh !== null) b.h = Math.round(sh);
                    const me: Box = { L: b.x, T: b.y, W: b.w, H: b.h };
                    if (sw !== null) this.sizeMarks(gm, near0, me, "x");
                    if (sh !== null) this.sizeMarks(gm, near0, me, "y");
                }
            } else {
                const L = start.x + dx, T = start.y + dy, me: Box = { L, T, W: b.w, H: b.h };
                const g1 = pick([L, L + b.w / 2, L + b.w], lines.x, gx), g2 = pick([T, T + b.h / 2, T + b.h], lines.y, gy);
                const s1 = gap(me, "x", g1 ? g1.d : null), s2 = gap(me, "y", g2 ? g2.d : null);
                b.x = s1 ? Math.round(s1.at) : g1 ? Math.round(L + g1.d) : sn(L); b.y = s2 ? Math.round(s2.at) : g2 ? Math.round(T + g2.d) : sn(T);
            }
            // pushed wholly off the screen, a block leaves it (a draft); short of that it keeps to its room
            if (!dragItem && keep && (grip || !isDraft(b, this.screen(p).W, this.screen(p).H))) clampTo(b, R, grip);
            this.redrawBlock(scr, p, b);
            this.guides(scr, gx.map((v) => v + ox), gy.map((v) => v + oy), shiftMarks(gm, ox, oy));
            this.livePanel();
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            window.clearTimeout(hold);
            this.guides(scr);
            if (moved) { if (inGroup && holder && b.items.includes(holder)) this.refit(scr, b, holder); this.end(); return; }
            const again = target?.item && before?.item === target.item;
            this.choose(target);
            if (again && Platform.isMobile) this.writeItem(b, target.item!);
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }

    // after a Shift+click on an item: held still a moment, a drag then adds the items of an area in that block
    holdWatch(e: PointerEvent, p: Page, b: Block, add: boolean) {
        const d = this.root?.doc; if (!d) return;
        const x0 = e.clientX, y0 = e.clientY;
        const stop = () => { window.clearTimeout(tm); d.removeEventListener("pointermove", mv, true); d.removeEventListener("pointerup", stop, true); d.removeEventListener("pointercancel", stop, true); };
        const mv = (m: PointerEvent) => { if (Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) >= 3) stop(); };
        const tm = window.setTimeout(() => { stop(); this.areaIn(e, p, b, add); }, HOLD);
        d.addEventListener("pointermove", mv, true); d.addEventListener("pointerup", stop, true); d.addEventListener("pointercancel", stop, true);
    }
    // an area inside one block (held, then dragged): it stays in the block and picks the items it touches, as Ctrl + drag
    // does. add: to the items already chosen. tap: let go without dragging
    areaIn(e: PointerEvent, p: Page, b: Block, add: boolean, tap?: () => void) {
        const d = this.root?.doc, R0 = this.root; if (!d || !R0) return;
        const x0 = e.clientX, y0 = e.clientY, z = this.v.zoom, keep = add ? this.manyItems.map((x) => ({ block: x.b.id, item: x.it.id })) : [];
        if (add && !keep.length && this.sel?.item && this.sel.block === b.id) { const top = b.items.find((i) => i.id === this.sel!.item || !!findItem([i], this.sel!.item!)); if (top) keep.push({ block: b.id, item: top.id }); }
        R0.addClass("is-holding");
        let box: HTMLElement | null = null, hits: { block: string; item: string }[] = [];
        const move = (m: PointerEvent) => {
            if (!box && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 4) return;
            const bEl = this.wall.querySelector<HTMLElement>(`.vl-screen [data-block="${b.id}"]`), scr = bEl?.closest<HTMLElement>(".vl-screen");
            if (!bEl || !scr) return;
            if (box?.parentElement !== scr) { box?.remove(); box = scr.createDiv({ cls: "vl-marq is-deep" }); }
            const r = scr.getBoundingClientRect(), br = bEl.getBoundingClientRect();
            const cl = (v: number, a: number, c: number) => Math.max(a, Math.min(c, v));
            const L = cl(Math.min(x0, m.clientX), br.left, br.right), T = cl(Math.min(y0, m.clientY), br.top, br.bottom), Rr = cl(Math.max(x0, m.clientX), br.left, br.right), B = cl(Math.max(y0, m.clientY), br.top, br.bottom);
            Object.assign(box.style, { left: `${(L - r.left) / z}px`, top: `${(T - r.top) / z}px`, width: `${(Rr - L) / z}px`, height: `${(B - T) / z}px` });
            hits = [];
            bEl.querySelectorAll<HTMLElement>(".vl-it[data-top]:not(.is-lock)").forEach((iEl) => {
                const q = iEl.getBoundingClientRect(), hit = q.left < Rr && q.right > L && q.top < B && q.bottom > T;
                iEl.toggleClass("is-hit", hit);
                if (hit) hits.push({ block: b.id, item: iEl.dataset.id! });
            });
        };
        const up = () => {
            d.removeEventListener("pointermove", move, true); d.removeEventListener("pointerup", up, true); d.removeEventListener("pointercancel", up, true);
            R0.removeClass("is-holding");
            if (!box) { tap?.(); return; }
            box.remove();
            const all = [...keep]; for (const h of hits) if (!all.some((x) => x.item === h.item)) all.push(h);
            this.chooseItems(p, all);
        };
        d.addEventListener("pointermove", move, true); d.addEventListener("pointerup", up, true); d.addEventListener("pointercancel", up, true);
    }
    // a drag over empty space draws an area, as in Figma / Sketch: the blocks wholly inside it are chosen together; when
    // none is, the items it touches in the blocks it crosses (a block it touches with no item under the area: the block).
    // Shift: added to what is chosen. A tap: the page (on the screen) or nothing (beside it)
    marquee(e: PointerEvent, p: Page, scr: HTMLElement, outside: boolean) {
        const z = this.v.zoom, r = scr.getBoundingClientRect();
        const at = (x: number, y: number) => [(x - r.left) / z, (y - r.top) / z];
        const deep = e.ctrlKey || e.metaKey;
        if (deep) { this.marqueeItems(e, p, scr, outside); return; }
        const [x0, y0] = at(e.clientX, e.clientY), add = e.shiftKey ? this.many.map((b) => b.id) : [];
        if (add.length === 0 && e.shiftKey && this.sel?.page === p.id && this.sel.block && !this.sel.item) add.push(this.sel.block);
        const addItems = e.shiftKey ? this.manyItems.map((x) => ({ block: x.b.id, item: x.it.id })) : [];
        let box: HTMLElement | null = null, hits: string[] = [], itemHits: { block: string; item: string }[] = [];
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            const [x1, y1] = at(m.clientX, m.clientY);
            if (!box && Math.abs(x1 - x0) * z + Math.abs(y1 - y0) * z < 4) return;
            box ??= scr.createDiv({ cls: "vl-marq" });
            const L = Math.min(x0, x1), T = Math.min(y0, y1), W = Math.abs(x1 - x0), H = Math.abs(y1 - y0);
            Object.assign(box.style, { left: `${L}px`, top: `${T}px`, width: `${W}px`, height: `${H}px` });
            const own = this.blocks(p).filter((b) => !b.lock);   // locked: an area goes through them
            const whole = own.filter((b) => b.x >= L && b.x + b.w <= L + W && b.y >= T && b.y + b.h <= T + H);
            const touched = own.filter((b) => b.x < L + W && b.x + b.w > L && b.y < T + H && b.y + b.h > T);
            hits = []; itemHits = [];
            scr.querySelectorAll<HTMLElement>(".vl-it.is-hit").forEach((el) => el.removeClass("is-hit"));
            if (whole.length) hits = whole.map((b) => b.id);
            else {
                // the items under the area, in the blocks it crosses (measured as drawn, in client pixels)
                const cL = r.left + L * z, cT = r.top + T * z, cR = cL + W * z, cB = cT + H * z;
                for (const b of touched) {
                    const bEl = scr.querySelector<HTMLElement>(`[data-block="${b.id}"]`); if (!bEl) continue;
                    let any = false;
                    bEl.querySelectorAll<HTMLElement>(".vl-it[data-top]:not(.is-lock)").forEach((iEl) => {
                        const q = iEl.getBoundingClientRect();
                        if (q.left < cR && q.right > cL && q.top < cB && q.bottom > cT) { iEl.addClass("is-hit"); itemHits.push({ block: b.id, item: iEl.dataset.id! }); any = true; }
                    });
                    if (!any) hits.push(b.id);
                }
                if (itemHits.length) hits = [];
            }
            scr.querySelectorAll<HTMLElement>("[data-block]").forEach((el) => el.toggleClass("is-hit", hits.includes(el.dataset.block!)));
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            if (!box) { if (!outside) this.choose({ page: p.id }); else if (this.sel) this.choose(null); return; }
            box.remove();
            if (itemHits.length) { const all = [...addItems]; for (const h of itemHits) if (!all.some((x) => x.item === h.item)) all.push(h); this.chooseItems(p, all); }
            else this.chooseMany(p, [...new Set([...add, ...hits])]);
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // Ctrl (Cmd) + drag: the area chooses the items it touches (each placed in its block; a row is one item), in the
    // page's own blocks (not a frame's). Shift: added to the items chosen. A tap: as a plain tap
    marqueeItems(e: PointerEvent, p: Page, scr: HTMLElement, outside: boolean) {
        const x0 = e.clientX, y0 = e.clientY, z = this.v.zoom, r = scr.getBoundingClientRect();
        const add = e.shiftKey ? this.manyItems.map((x) => ({ block: x.b.id, item: x.it.id })) : [];
        const own = new Set(this.blocks(p).map((b) => b.id));
        let box: HTMLElement | null = null, hits: { block: string; item: string }[] = [];
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            if (!box && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 4) return;
            box ??= scr.createDiv({ cls: "vl-marq is-deep" });
            const L = Math.min(x0, m.clientX), T = Math.min(y0, m.clientY), R = Math.max(x0, m.clientX), B = Math.max(y0, m.clientY);
            Object.assign(box.style, { left: `${(L - r.left) / z}px`, top: `${(T - r.top) / z}px`, width: `${(R - L) / z}px`, height: `${(B - T) / z}px` });
            hits = [];
            scr.querySelectorAll<HTMLElement>("[data-block]").forEach((bEl) => {
                if (!own.has(bEl.dataset.block!) || bEl.hasClass("is-lock")) return;
                bEl.querySelectorAll<HTMLElement>(".vl-it[data-top]:not(.is-lock)").forEach((iEl) => {
                    const q = iEl.getBoundingClientRect(), hit = q.left < R && q.right > L && q.top < B && q.bottom > T;
                    iEl.toggleClass("is-hit", hit);
                    if (hit) hits.push({ block: bEl.dataset.block!, item: iEl.dataset.id! });
                });
            });
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            if (!box) {
                // a Ctrl+click: the item under the pointer straight away (its block need not be chosen first)
                const t = e.target as HTMLElement, bEl = t.closest<HTMLElement>("[data-block]"), id = t.closest<HTMLElement>(".vl-it")?.dataset.id;
                if (bEl && id && own.has(bEl.dataset.block!)) this.choose({ page: p.id, block: bEl.dataset.block!, item: id });
                else if (!outside) this.choose({ page: p.id }); else if (this.sel) this.choose(null);
                return;
            }
            box.remove();
            const all = [...add]; for (const h of hits) if (!all.some((x) => x.item === h.item)) all.push(h);
            this.chooseItems(p, all);
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // ---- measure (#75): the Measure key held (or Alt: beside the blocks in Edit, anywhere in Show and the Map) and a drag
    // over an area frames every block and item it touches with its size, and shows the gaps between neighbours and each
    // item's padding to its block's edges, in screen points. Nothing is chosen or moved; it stays until a click or the
    // Measure key again (not Esc: it doesn't reach a pop-out window), and Copy reference copies its numbers meanwhile
    measure(e: PointerEvent, p: Page, scr: HTMLElement) {
        e.preventDefault(); e.stopPropagation();
        this.unmeasure();
        // the screen's scale as drawn: the zoom in Edit and Show, the thumbnail's in the Map
        const r = scr.getBoundingClientRect(), k = r.width / (scr.offsetWidth || 1);
        const at = (x: number, y: number) => [(x - r.left) / k, (y - r.top) / k];
        const [x0, y0] = at(e.clientX, e.clientY);
        // every block's and item's box, read once from the page; the drag only does arithmetic and draws, once a frame
        const model = this.measureModel(p, scr);
        let area: Box | null = null, raf = 0;
        // the drag is followed on the whole window: it may start, run and end past the screen's edge (a capture on the
        // screen alone didn't always hold, and the moves outside it were lost)
        const cap = scr.closest<HTMLElement>(".vl-tphone") ?? scr, win = scr.win;
        try { cap.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
        const move = (m: PointerEvent) => {
            const [x1, y1] = at(m.clientX, m.clientY);
            if (!area && (Math.abs(x1 - x0) + Math.abs(y1 - y0)) * k < 4) return;
            area = { L: Math.min(x0, x1), T: Math.min(y0, y1), W: Math.abs(x1 - x0), H: Math.abs(y1 - y0) };
            if (!raf) raf = scr.win.requestAnimationFrame(() => { raf = 0; if (area) this.drawMeasure(p, scr, area, k, model); });
        };
        const up = () => {
            win.removeEventListener("pointermove", move, true); win.removeEventListener("pointerup", up, true); win.removeEventListener("pointercancel", up, true);
            if (raf) { scr.win.cancelAnimationFrame(raf); raf = 0; }
            if (!area) { this.unmeasure(); return; }
            this.drawMeasure(p, scr, area, k, model);
            // the click that ends the drag must not open or choose what is under it (a Map thumbnail, a link in Show)
            const eat = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
            scr.win.addEventListener("click", eat, true);
            scr.win.setTimeout(() => scr.win.removeEventListener("click", eat, true), 0);
        };
        win.addEventListener("pointermove", move, true); win.addEventListener("pointerup", up, true); win.addEventListener("pointercancel", up, true);
    }
    // the Map: the screen of the thumbnail nearest a point (a measure begun in the space between them)
    nearestThumb(x: number, y: number): HTMLElement | null {
        let best: HTMLElement | null = null, bd = Infinity;
        this.wall?.querySelectorAll<HTMLElement>(".vl-tphone").forEach((ph) => {
            const r = ph.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
            if (d < bd) { bd = d; best = ph; }
        });
        return (best as HTMLElement | null)?.querySelector<HTMLElement>(":scope > .vl-screen[data-page]") ?? null;
    }
    ptr: { x: number; y: number } | null = null;   // the pointer, last seen over the editor
    ptrDown = false;
    hintAt(h: HTMLElement) {
        const r = this.root?.getBoundingClientRect(); if (!r || !this.ptr) { h.addClass("is-hidden"); return; }
        h.removeClass("is-hidden"); h.setCssStyles({ left: `${this.ptr.x - r.left + 14}px`, top: `${this.ptr.y - r.top + 16}px` });
    }
    // the measure shown, drawn again for the screen as it is now: another zoom (its boxes kept: they are in screen
    // points), or a redraw (read again: the screen may have changed)
    remeasure(fresh = true) {
        const m = this.measured, scr = m && this.wall?.querySelector<HTMLElement>(`.vl-screen[data-page="${m.page}"]`), p = m && this.doc.pages.find((x) => x.id === m.page);
        if (!m || !scr || !p) return;
        this.drawMeasure(p, scr, m.area, scr.getBoundingClientRect().width / (scr.offsetWidth || 1), fresh ? undefined : m.model);
    }
    unmeasure() {
        this.measured = null;
        this.wall?.querySelectorAll(".vl-meas").forEach((el) => el.remove());
        this.wall?.querySelectorAll(".has-meas").forEach((el) => el.removeClass("has-meas"));
    }
    // the screen's blocks and their items as boxes in screen points (items read as drawn), with names for the copied text
    measureModel(p: Page, scr: HTMLElement): MeasureModel {
        const name = new Map<Box, string>(), groups: MeasureModel["groups"] = [];
        for (const { block: b } of this.layers(p)) {
            const box: Box = { L: b.x, T: b.y, W: b.w, H: b.h };
            name.set(box, `block "${b.name}" (${b.id})`);
            const bEl = scr.querySelector<HTMLElement>(`[data-block="${b.id}"]`), kids: MeasureModel["groups"][number]["kids"] = new Map();
            // an item's box, and its parts' (a group, a row, a column), all the way down
            const add = (it: Item): Box | null => {
                const q = bEl && this.seenBox(bEl, b, it); if (!q || q.W <= 0 || q.H <= 0) return null;
                const ib: Box = { L: q.L + b.x, T: q.T + b.y, W: q.W, H: q.H };
                name.set(ib, `${this.itemRef(it, 30)} in "${b.name}"`);
                if (it.items?.length) kids.set(ib, { boxes: it.items.map(add).filter((x): x is Box => !!x) });
                return ib;
            };
            const every = b.items.map(add).filter((x): x is Box => !!x);
            groups.push({ box, every, all: outerBoxes(every), kids });
        }
        // the screen's colour, to cover its content in the area (dim or hide); a clear screen: the phone's, else the panel's
        const clear = (c: string) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
        let bg = scr.win.getComputedStyle(scr).backgroundColor;
        if (clear(bg) && scr.parentElement) bg = scr.win.getComputedStyle(scr.parentElement).backgroundColor;
        if (clear(bg)) bg = "var(--background-primary)";
        return { groups, name, W: scr.offsetWidth, H: scr.offsetHeight, bg };
    }
    drawMeasure(p: Page, scr: HTMLElement, A: Box, k: number, model = this.measureModel(p, scr)) {
        scr.querySelectorAll(".vl-meas").forEach((el) => el.remove()); scr.removeClass("has-meas");
        const hit = (a: Box, b: Box) => a.L < b.L + b.W && b.L < a.L + a.W && a.T < b.T + b.H && b.T < a.T + a.H;
        const n = (v: number) => Math.round(v), name = model.name;
        // an area over one group, row or column only (or inside it), the deepest such: its parts are measured, to each
        // other and to its edges; else the block's own items, a group as one. An item with others inside it (a switch's
        // track and knob, a button's background and label) is the same: its insides only when the area is on it
        const groups = model.groups.filter((g) => hit(g.box, A)).map((g) => {
            const both = (x: Box) => Math.max(0, Math.min(x.L + x.W, A.L + A.W) - Math.max(x.L, A.L)) * Math.max(0, Math.min(x.T + x.H, A.T + A.H) - Math.max(x.T, A.T));
            const cover = (x: Box) => both(x) / (x.W * x.H || 1), on = (x: Box) => both(x) / (A.W * A.H || 1);
            const parts = (x: Box, l: Box[]) => g.kids.get(x)?.boxes ?? l.filter((b) => insideBox(b, x));
            // the block's items as a tree: each box with the one it sits in and its own parts
            const nodes: { b: Box; up: Box | null; depth: number; kids: Box[] }[] = [], upOf = new Map<Box, Box | null>();
            const walk = (l: Box[], up: Box | null, depth: number) => {
                for (const x of outerBoxes(l)) { const kids = parts(x, l); nodes.push({ b: x, up, depth, kids }); upOf.set(x, up); if (kids.length) walk(kids, x, depth + 1); }
            };
            walk(g.every, null, 0);
            const under = (x: Box, c: Box) => { for (let u = upOf.get(x) ?? null; u; u = upOf.get(u) ?? null) if (u === c) return true; return false; };
            // the deepest container the area covers nearly all of (90 %) or lies mostly on (75 % of the area), with
            // nothing beside it, at any level, covered by half or more (an edge clipped by the area doesn't count).
            // Found anywhere in the tree, not a level at a time: a switch at its group's corner, taken in with a drag
            // past it (and past the group's edge), is still found
            const fits = nodes.filter((nd) => nd.kids.length > 0 && (on(nd.b) >= 0.75 || cover(nd.b) >= 0.9)
                && nodes.every((m) => m === nd || under(m.b, nd.b) || under(nd.b, m.b) || cover(m.b) < 0.5));
            const pick = fits.sort((a, b) => b.depth - a.depth)[0], C = pick?.b ?? null, list = pick ? pick.kids : g.every;
            const all = outerBoxes(list);
            return { box: g.box, top: g.all, inner: C, edge: C ?? g.box, all, items: all.filter((x) => hit(x, A)) };
        });
        type M = { axis: "x" | "y"; from: number; to: number; at: number; v: number; far: boolean; what: string };
        const ms: M[] = [];
        const across = (a: Box, b: Box) => Math.min(a.T + a.H, b.T + b.H) - Math.max(a.T, b.T);
        const down = (a: Box, b: Box) => Math.min(a.L + a.W, b.L + b.W) - Math.max(a.L, b.L);
        // boxes that touch or overlap by under a point (texts stacked 14 apart, each 14.4 high) are neighbours, not one
        // row: the next one along is the one touching it (a gap of 0, not shown), never one past it
        const E = 1, row = (a: Box, b: Box) => across(a, b) > E, col = (a: Box, b: Box) => down(a, b) > E;
        // inside a block, a distance past a quarter of it (at least 48) is room more than spacing (a short text's line to
        // the far edge): drawn faint and dashed, and the first left out where labels crowd
        const far = (v: number, B: Box | null, axis: "x" | "y") => !!B && v > Math.max(48, ((axis === "x" ? B.W : B.H) * (measureCfg.farAt || 25)) / 100);
        // gaps: each box to its nearest neighbour on every side (sharing some of a row or a column), each pair once; one
        // of the two in the area. Every side, not only right and below: a wide box over a row has one nearest box under
        // it, and the others' gaps up to it were lost
        const gaps = (bs: Box[], B: Box | null) => {
            const seen = new Set<string>(), ix = new Map(bs.map((b, i) => [b, i]));
            const x = (a: Box, R: Box) => {
                const key = `x${ix.get(a)}:${ix.get(R)}`; if (seen.has(key) || !(hit(a, A) || hit(R, A))) return; seen.add(key);
                const v = n(R.L - a.L - a.W); if (v > 0) ms.push({ axis: "x", from: a.L + a.W, to: R.L, at: Math.max(a.T, R.T) + across(a, R) / 2, v, far: far(v, B, "x"), what: `gap across ${name.get(a)} → ${name.get(R)}` });
            };
            const y = (a: Box, D: Box) => {
                const key = `y${ix.get(a)}:${ix.get(D)}`; if (seen.has(key) || !(hit(a, A) || hit(D, A))) return; seen.add(key);
                const v = n(D.T - a.T - a.H); if (v > 0) ms.push({ axis: "y", from: a.T + a.H, to: D.T, at: Math.max(a.L, D.L) + down(a, D) / 2, v, far: far(v, B, "y"), what: `gap down ${name.get(a)} → ${name.get(D)}` });
            };
            for (const a of bs) {
                let R: Box | null = null, D: Box | null = null, Lt: Box | null = null, U: Box | null = null;
                for (const b of bs) {
                    if (b === a) continue;
                    if (row(a, b) && b.L >= a.L + a.W - E && (!R || b.L < R.L)) R = b;
                    if (row(a, b) && b.L + b.W <= a.L + E && (!Lt || b.L + b.W > Lt.L + Lt.W)) Lt = b;
                    if (col(a, b) && b.T >= a.T + a.H - E && (!D || b.T < D.T)) D = b;
                    if (col(a, b) && b.T + b.H <= a.T + E && (!U || b.T + b.H > U.T + U.H)) U = b;
                }
                if (R) x(a, R);
                if (Lt) x(Lt, a);
                if (D) y(a, D);
                if (U) y(U, a);
            }
        };
        gaps(outerBoxes(groups.map((g) => g.box)), null);
        for (const g of groups) {
            gaps(g.all, g.inner ?? g.box);
            // padding: an item's distance to its block's edge (or its group's, row's or column's), where no other item sits between
            const B = g.edge;
            for (const x of g.items) {
                const others = g.all.filter((o) => o !== x), mid = (a: number, l: number) => a + l / 2;
                const pad = (axis: "x" | "y", from: number, to: number, side: string, clear: boolean) => {
                    const v = n(to - from);
                    if (clear && v > 0) ms.push({ axis, from, to, at: axis === "x" ? mid(x.T, x.H) : mid(x.L, x.W), v, far: far(v, B, axis), what: `padding ${side} ${name.get(x)}` });
                };
                pad("x", B.L, x.L, "left", !others.some((o) => row(o, x) && o.L + o.W <= x.L + E));
                pad("x", x.L + x.W, B.L + B.W, "right", !others.some((o) => row(o, x) && o.L >= x.L + x.W - E));
                pad("y", B.T, x.T, "top", !others.some((o) => col(o, x) && o.T + o.H <= x.T + E));
                pad("y", x.T + x.H, B.T + B.H, "bottom", !others.some((o) => col(o, x) && o.T >= x.T + x.H - E));
            }
        }
        // drawn in one layer over the screen, in screen points; --mu keeps lines and labels one screen pixel at any zoom
        // the layer is laid out at monitor size and scaled down to the screen: drawn in screen points (inside the zoomed
        // screen) its lines were a fraction of a pixel, rounded up to one and zoomed with it (blocks at 1200 %)
        const cfg = measureCfg, lay = createDiv({ cls: "vl-meas" + (cfg.frames === "solid" ? " is-solid" : "") });
        // positions and lengths on whole device pixels (a 9 px dash is 11.25 of them at 125 %: rounded one way across
        // and another down, the two sides' dashes differed)
        const dpr = scr.win.devicePixelRatio || 1, dev = (v: number) => Math.round(v * dpr) / dpr, line = (v: number) => Math.max(1, Math.round(v * dpr)) / dpr;
        const st = cfg.stripes !== "off", px = (v: number) => `${dev(v * k)}px`;
        const lw = line(cfg.weight || 1.5);
        // the screen may sit at a fraction of a pixel (a zoom, a scroll): the layer is moved back onto whole ones, or
        // every line got a faint extra row and the dashes' ends blurred, unlike across and down
        const sr = scr.getBoundingClientRect(), frac = (v: number) => (v * dpr - Math.round(v * dpr)) / dpr;
        lay.setCssProps({ "--mx": `${-frac(sr.left) / k}px`, "--my": `${-frac(sr.top) / k}px`, "--mW": px(model.W), "--mH": px(model.H), "--mk": String(1 / k), "--mu": "1", "--mw": String(lw), "--mta": `${line(lw + 1)}px`, "--mdl": `${line(9)}px`, "--mdp": `${line(6)}px`, "--ms": `${Math.max(20, Math.min(100, cfg.strength || 100))}%`, "--hs": String(cfg.hatch), "--hw": String(cfg.hatchW), "--ha": `${Math.max(5, Math.min(100, cfg.hatchS))}%` });
        const place = (el: HTMLElement, b: Box) => el.setCssStyles({ left: px(b.L), top: px(b.T), width: px(b.W), height: px(b.H) });
        // the content under the area: covered in the screen's own colour, partly (dim) or wholly (hide), so the frames
        // and numbers read first
        if (cfg.content !== "show") {
            const cover = lay.createDiv({ cls: "vl-meas-cover" }); place(cover, A);
            cover.setCssStyles({ background: model.bg, opacity: String(cfg.content === "hide" ? 1 : 1 - Math.max(0, Math.min(100, cfg.dim)) / 100) });
        }
        const areaEl = lay.createDiv({ cls: "vl-meas-area" }); place(areaEl, A);
        // a grid in the area, on the screen's own grid lines; left out where its cells would be under 6 px on the monitor
        const step = cfg.step > 0 ? cfg.step : snap.grid;
        if (cfg.grid && step * k >= 6) {
            areaEl.addClass("has-grid");
            areaEl.setCssProps({ "--gs": px(step) });
            areaEl.setCssStyles({ backgroundPosition: `${px(-A.L)} ${px(-A.T)}` });
        }
        // frames and bars only inside the area: what is past its edge (the rest of a block it crosses) is cut off
        const clip = lay.createDiv({ cls: "vl-meas-clip" }); place(clip, A);
        const inner = clip.createDiv({ cls: "vl-meas-in" }); inner.setCssStyles({ left: px(-A.L), top: px(-A.T), width: px(model.W), height: px(model.H) });
        for (const g of groups) {
            // the stripes fill the block's empty space only: each of its items is a hole in them
            if (st) {
                const B = g.box, h = inner.createDiv({ cls: "vl-meas-hatch" }); place(h, B);
                const holes = g.top.map((x) => `M${(x.L - B.L) * k} ${(x.T - B.T) * k}h${x.W * k}v${x.H * k}h${-x.W * k}Z`).join("");
                h.setCssStyles({ clipPath: `path(evenodd, "M0 0H${B.W * k}V${B.H * k}H0Z${holes}")` });
            }
            place(inner.createDiv({ cls: "vl-meas-frame is-block" }), g.box);
            if (g.inner) place(inner.createDiv({ cls: "vl-meas-frame is-group" }), g.inner);
            for (const x of g.items) place(inner.createDiv({ cls: "vl-meas-frame" }), x);
        }
        // labels, laid out by arithmetic (no reading the page back): a tag is LW px per character plus its padding, in a
        // monospace font, so its size is known before it is drawn. Kept inside the screen (its edge cuts what is past
        // it). A size is always shown, at the first spot around its frame on no other label; a gap where it would sit on
        // one is left out with its bar
        const LW = 6, LH = 15, g1 = 2 / k, taken: Box[] = [];
        const dims = (t: string) => ({ w: (t.length * LW + 8) / k, h: LH / k });
        const clamp = (x: number, y: number, w: number, h: number): Box => ({ L: Math.max(g1, Math.min(model.W - w - g1, x)), T: Math.max(g1, Math.min(model.H - h - g1, y)), W: w, H: h });
        const free = (q: Box) => !taken.some((t) => q.L < t.L + t.W + g1 && t.L < q.L + q.W + g1 && q.T < t.T + t.H + g1 / 2 && t.T < q.T + q.H + g1 / 2);
        const draw = (t: string, q: Box, cls: string) => {
            const s = lay.createSpan({ cls: `vl-meas-tag ${cls}`, text: t });
            s.setCssStyles({ left: px(q.L), top: px(q.T), width: px(q.W) });
            taken.push(q);
            return s;
        };
        type Spot = "below" | "above" | "in" | "right" | "left" | "corner";
        const spot = (b: Box, s: Spot, w: number, h: number): Box => {
            const cx = b.L + b.W / 2 - w / 2, cy = b.T + b.H / 2 - h / 2;
            const [x, y] = s === "below" ? [cx, b.T + b.H + g1] : s === "above" ? [cx, b.T - g1 - h] : s === "in" ? [cx, cy] : s === "right" ? [b.L + b.W + g1, cy] : s === "left" ? [b.L - g1 - w, cy] : [b.L + g1, b.T + g1];
            return clamp(x, y, w, h);
        };
        const size = (b: Box, spots: Spot[], cls: string) => {
            const t = `${n(b.W)} × ${n(b.H)}`, { w, h } = dims(t);
            draw(t, spots.map((s) => spot(b, s, w, h)).find(free) ?? spot(b, spots[0], w, h), `is-size ${cls}`);
        };
        const sz = (b: Box) => `${n(b.W)} × ${n(b.H)}`;
        size(A, ["below", "above"], "is-area");
        // the near ones first: where they crowd, a far one gives way
        // a gap or padding whose middle is outside the area is not measured (its bar would be cut off)
        const shown = ms.filter((m) => { const c = (m.from + m.to) / 2, [x, y] = m.axis === "x" ? [c, m.at] : [m.at, c]; return x >= A.L && x <= A.L + A.W && y >= A.T && y <= A.T + A.H; });
        for (const m of [...shown.filter((x) => !x.far), ...shown.filter((x) => x.far && cfg.far !== "hide")]) {
            const t = String(m.v), { w, h } = dims(t), c = (m.from + m.to) / 2;
            const q = m.axis === "x" ? clamp(c - w / 2, m.at - h / 2, w, h) : clamp(m.at - w / 2, c - h / 2, w, h);
            if (!free(q)) continue;
            const bar = inner.createDiv({ cls: `vl-meas-bar is-${m.axis}${m.far ? " is-far" : ""}` }), len = px(Math.max(0, m.to - m.from));
            if (m.axis === "x") bar.setCssStyles({ left: px(m.from), width: len, top: px(m.at) });
            else bar.setCssStyles({ top: px(m.from), height: len, left: px(m.at) });
            draw(t, q, `is-gap${m.far ? " is-far" : ""}`);
        }
        // the sizes after the gaps: a size finds another spot around its frame, a gap's number has only its own (a size
        // label under each of a column's rows took the gaps between them)
        for (const g of groups) for (const x of g.items) size(x, ["below", "above", "in", "right", "left"], "");
        for (const g of groups) size(g.box, ["corner"], "is-block");
        for (const g of groups) if (g.inner) size(g.inner, ["above", "below", "left", "right"], "is-block");
        scr.appendChild(lay); scr.addClass("has-meas");   // one write to the page; has-meas hides the size label
        // the same numbers as text, for Copy reference
        const lines = [`Measured on screen "${p.name}" (${p.id}): area x ${n(A.L)} y ${n(A.T)}, ${sz(A)}`];
        for (const g of groups) {
            lines.push(`- ${name.get(g.box)}: ${sz(g.box)}`);
            if (g.inner) lines.push(`  - inside ${name.get(g.inner)}: ${sz(g.inner)}`);
            for (const x of g.items) lines.push(`  - ${name.get(x)}: ${sz(x)}`);
        }
        for (const m of shown) lines.push(`- ${m.what}: ${m.v}`);
        this.measured = { page: p.id, area: A, model, text: lines.join("\n") };
    }
    copyMeasure() {
        const t = this.measured?.text; if (!t) return;
        (this.root?.win ?? window).navigator.clipboard.writeText(t).then(() => this.hint("Measures copied"), () => this.writer("Copy the measures", t, () => { /* */ }));
    }
    // the chosen items move together, each from its own gravity point (snapped to the grid; Alt 1 px); a tap chooses
    // the one under the pointer alone
    dragItems(e: PointerEvent, p: Page, scr: HTMLElement, hitB: Block, hitId: string) {
        const list = this.manyItems.filter((x) => !x.flow), z = this.v.zoom, x0 = e.clientX, y0 = e.clientY;   // a row places its own
        const start = list.map((x) => ({ ...x, dx: x.it.dx ?? 0, dy: x.it.dy ?? 0 }));
        // all in one block: the outline around them snaps as one box, to that block's lines and its other items
        const one = list.every((x) => x.b === hitB) ? hitB : null, bEl = one ? scr.querySelector<HTMLElement>(`[data-block="${one.id}"]`) : null;
        const ids = new Set(list.map((x) => x.it.id)), boxes = one && bEl ? list.map((x) => this.seenBox(bEl, one, x.it)).filter((r): r is Box => !!r) : [];
        const U: Box | null = boxes.length ? (() => { const L = Math.min(...boxes.map((r) => r.L)), T = Math.min(...boxes.map((r) => r.T)); return { L, T, W: Math.max(...boxes.map((r) => r.L + r.W)) - L, H: Math.max(...boxes.map((r) => r.T + r.H)) - T }; })() : null;
        const lines: Lines = one && bEl && U ? this.itemLines(bEl, one, list[0].it, ids) : { x: [], y: [] };
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            const dx = (m.clientX - x0) / z, dy = (m.clientY - y0) / z;
            if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
            if (!moved) { moved = true; this.begin(); }
            const sn = (v: number) => (m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const on = snap.on && !m.altKey && !!U, reach = snap.dist / z;
            const g1 = on && U ? near([U.L + dx, U.L + U.W / 2 + dx, U.L + U.W + dx], lines.x, reach) : null, g2 = on && U ? near([U.T + dy, U.T + U.H / 2 + dy, U.T + U.H + dy], lines.y, reach) : null;
            const mx = g1 ? Math.round(dx + g1.d) : sn(dx), my = g2 ? Math.round(dy + g2.d) : sn(dy), blocks = new Set<Block>();
            for (const s of start) {
                const [ax, ay] = axes(s.it.g);
                if (s.it.w !== "fill") s.it.dx = s.dx + (ax > 0 ? -mx : mx);
                if (s.it.h !== "fill") s.it.dy = s.dy + (ay > 0 ? -my : my);
                blocks.add(s.b);
            }
            for (const b of blocks) this.redrawBlock(scr, p, b);
            this.guides(scr, g1 && one ? [g1.at + one.x] : [], g2 && one ? [g2.at + one.y] : []);
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            this.guides(scr);
            if (moved) this.end(); else this.choose({ page: p.id, block: hitB.id, item: hitId });
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }
    // the chosen blocks move together: their outline snaps (to the frame and the blocks not moving), those inside their
    // room stay in it; a tap (no drag) chooses the one under the pointer alone
    dragMany(e: PointerEvent, p: Page, scr: HTMLElement, hit: Block) {
        const group = this.many, z = this.v.zoom, x0 = e.clientX, y0 = e.clientY;
        const start = group.map((b) => ({ b, x: b.x, y: b.y, R: this.room(p, b), keep: !b.bleed && inRoom(b, this.room(p, b)) }));
        const L0 = Math.min(...group.map((b) => b.x)), T0 = Math.min(...group.map((b) => b.y));
        const W = Math.max(...group.map((b) => b.x + b.w)) - L0, H = Math.max(...group.map((b) => b.y + b.h)) - T0;
        // how far the group may go before a block that is inside its room would leave it
        let minX = -Infinity, maxX = Infinity, minY = -Infinity, maxY = Infinity;
        for (const s of start) if (s.keep) { minX = Math.max(minX, s.R.l - s.x); maxX = Math.min(maxX, s.R.r - s.x - s.b.w); minY = Math.max(minY, s.R.t - s.y); maxY = Math.min(maxY, s.R.b - s.y - s.b.h); }
        const lines = this.blockLines(p, hit, new Set(group.map((b) => b.id)));
        let moved = false;
        scr.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
            const dx = (m.clientX - x0) / z, dy = (m.clientY - y0) / z;
            if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
            if (!moved) { moved = true; this.begin(); }
            const sn = (v: number) => (m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
            const on = snap.on && !m.altKey, reach = snap.dist / z, gx: number[] = [], gy: number[] = [];
            const L = L0 + dx, T = T0 + dy;
            const g1 = on ? near([L, L + W / 2, L + W], lines.x, reach) : null, g2 = on ? near([T, T + H / 2, T + H], lines.y, reach) : null;
            if (g1) gx.push(g1.at); if (g2) gy.push(g2.at);
            const mx = Math.min(maxX, Math.max(minX, (g1 ? Math.round(L + g1.d) : sn(L)) - L0));
            const my = Math.min(maxY, Math.max(minY, (g2 ? Math.round(T + g2.d) : sn(T)) - T0));
            for (const s of start) { s.b.x = s.x + mx; s.b.y = s.y + my; this.redrawBlock(scr, p, s.b); }
            this.guides(scr, gx, gy);
        };
        const up = () => {
            scr.removeEventListener("pointermove", move); scr.removeEventListener("pointerup", up); scr.removeEventListener("pointercancel", up);
            this.guides(scr);
            if (moved) this.end(); else this.choose({ page: p.id, block: hit.id });
        };
        scr.addEventListener("pointermove", move); scr.addEventListener("pointerup", up); scr.addEventListener("pointercancel", up);
    }

    // what a tap picks and a drag takes, in the chain of items under the pointer (top first): a group not open stops it
    // (open: it, or something in it, is chosen); a drag takes the item right inside the deepest open group, else the top one
    pickLevel(b: Block, itEl: HTMLElement): { pick?: string; drag?: string } {
        const chain: HTMLElement[] = [];
        for (let e: HTMLElement | null = itEl; e && !e.dataset.block; e = e.parentElement) if (e.hasClass("vl-it")) chain.unshift(e);
        const selId = this.sel?.block === b.id ? this.sel.item : undefined;
        let pick = chain[chain.length - 1], drag: HTMLElement | undefined, open = -1;
        for (let i = 0; i < chain.length; i++) {
            const it = findItem(b.items, chain[i].dataset.id!)?.item;
            if (it?.type !== "group") continue;
            if (selId && (selId === it.id || findItem(it.items ?? [], selId))) { open = i; continue; }
            pick = chain[i]; break;
        }
        if (open >= 0 && chain[open + 1]) drag = chain[open + 1];
        return { pick: pick?.dataset.id, drag: drag?.dataset.id };
    }
    // a group's box fitted to its items again (after one moved in it): the items keep their place on the screen, each
    // placed from the group's top left; the group keeps its gravity
    refit(scr: HTMLElement, b: Block, g: Item) {
        const bEl = scr.querySelector<HTMLElement>(`[data-block="${b.id}"]`), gEl = bEl?.querySelector<HTMLElement>(`.vl-it[data-id="${g.id}"]`);
        const box = bEl ? this.itemBox(bEl, b, g) : null;
        if (!bEl || !gEl || !box || !g.items?.length) return;
        const kids = g.items.map((c) => { const r = this.itemBox(bEl, b, c), s = flat(gEl, () => this.seenBox(bEl, b, c)); return r && s ? { c, L: r.L - box.L, T: r.T - box.T, W: r.W, H: r.H, s: { ...s, L: s.L - box.L, T: s.T - box.T } } : null; }).filter((x): x is NonNullable<typeof x> => !!x);   // s: as seen in the group
        if (!kids.length) return;
        const L = Math.min(...kids.map((x) => x.s.L)), T = Math.min(...kids.map((x) => x.s.T));
        const W = Math.max(...kids.map((x) => x.s.L + x.s.W)) - L, H = Math.max(...kids.map((x) => x.s.T + x.s.H)) - T;
        for (const x of kids) { if (isWire(x.c)) { x.c.dx = (x.c.dx ?? 0) - Math.round(L); x.c.dy = (x.c.dy ?? 0) - Math.round(T); continue; } x.c.g = "tl"; x.c.dx = Math.round(x.L - L); x.c.dy = Math.round(x.T - T); if (x.c.w === "fill") x.c.w = Math.round(x.W); if (x.c.h === "fill") x.c.h = Math.round(x.H); }
        const [ax, ay] = axes(g.g), nW = Math.max(1, Math.round(W)), nH = Math.max(1, Math.round(H));
        const t = this.holdTurn(box, { L: box.L + L, T: box.T + T, W: nW, H: nH }, turnOf(g));
        g.w = nW; g.h = nH; g.dx = toD(ax, box.L + L + t.x, nW, b.w); g.dy = toD(ay, box.T + T + t.y, nH, b.h);
    }
    // Ctrl+G: the chosen items (of one block) become one group, where they are; Ctrl+Shift+G: a group's items back in the block
    groupSel() {
        const p = this.page(); if (!p) return;
        let list = this.manyItems;
        if (!list.length) { const f = this.item(), b = this.block(); if (f && b && b.items.includes(f.item)) list = [{ b, it: f.item, list: b.items, flow: false }]; }
        if (!list.length) return;
        const b = list[0].b;
        if (list.some((x) => x.b !== b)) { new Notice("Vellum: a group holds items of one block; choose items in one block"); return; }
        if (list.some((x) => !b.items.includes(x.it))) { new Notice("Vellum: a group holds items placed in the block; choose items that are not in a row, a column or a group"); return; }
        const bEl = this.wall.querySelector<HTMLElement>(`.vl-screen [data-block="${b.id}"]`); if (!bEl) return;
        const boxes = list.map((x) => ({ it: x.it, r: this.itemBox(bEl, b, x.it), s: this.seenBox(bEl, b, x.it) })).filter((x): x is { it: Item; r: Box; s: Box } => !!x.r && !!x.s).sort((a, c) => b.items.indexOf(a.it) - b.items.indexOf(c.it));
        if (!boxes.length) return;
        const L = Math.min(...boxes.map((x) => x.s.L)), T = Math.min(...boxes.map((x) => x.s.T));
        const W = Math.max(...boxes.map((x) => x.s.L + x.s.W)) - L, H = Math.max(...boxes.map((x) => x.s.T + x.s.H)) - T;
        const g: Item = { id: uid(), type: "group", g: "tl", dx: Math.round(L), dy: Math.round(T), w: Math.max(1, Math.round(W)), h: Math.max(1, Math.round(H)), items: [] };
        this.edit(() => {
            b.items.splice(b.items.indexOf(boxes[boxes.length - 1].it) + 1, 0, g);   // where the topmost of them was
            for (const x of boxes) {
                const c = x.it;
                if (isWire(c)) { c.dx = (c.dx ?? 0) - Math.round(L); c.dy = (c.dy ?? 0) - Math.round(T); b.items.splice(b.items.indexOf(c), 1); g.items!.push(c); continue; }
                c.g = "tl"; c.dx = Math.round(x.r.L - L); c.dy = Math.round(x.r.T - T);
                if (c.w === "fill") c.w = Math.round(x.r.W); if (c.h === "fill") c.h = Math.round(x.r.H);
                b.items.splice(b.items.indexOf(c), 1); g.items!.push(c);
            }
            this.sel = { page: p.id, block: b.id, item: g.id };
        });
    }
    // Ctrl+Shift+G: a group's, a row's or a column's items become items of what holds it, where they are drawn (a row's
    // look stays behind them as a shape); they are chosen
    ungroup() {
        const f = this.item(), b = this.block(), p = this.page(), g = f?.item;
        if (!g || !b || !p || !canUngroup(g, parentOf(b.items, g.id))) return;
        const kids = (g.items ?? []).map((c) => ({ block: b.id, item: c.id }));
        this.edit(() => { ungroupBlock(this.theme, this.root?.doc ?? activeDocument, b, new Set([g.id])); }, false);
        this.chooseItems(p, kids);
    }
    // every row and column in these blocks taken apart, rows in rows too (groups stay)
    ungroupAll(p: Page, blocks: Block[]) {
        let n = 0;
        this.edit(() => { for (const b of blocks) n += ungroupBlock(this.theme, this.root?.doc ?? activeDocument, b); });
        new Notice(n ? `Vellum: ${n} rows and columns taken apart` : "Vellum: no rows or columns to take apart");
    }

    typeInPlace(e: MouseEvent, p: Page) {
        const at = (this.root?.doc ?? activeDocument).elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const itEl = at?.closest<HTMLElement>(".vl-it"), bEl = at?.closest<HTMLElement>("[data-block]");
        const b = bEl ? this.blocks(p).find((x) => x.id === bEl.dataset.block) : undefined;
        const f = b && itEl?.dataset.id ? findItem(b.items, itEl.dataset.id) : null;
        if (!b || !f) return;
        this.choose({ page: p.id, block: b.id, item: f.item.id });
        if (f.item.type !== "text") return;
        if (Platform.isMobile) { this.writeItem(b, f.item.id); return; }
        const el = (this.wall ?? activeDocument).querySelector<HTMLElement>(`.vl-it[data-id="${f.item.id}"]`);
        if (!el) return;
        el.contentEditable = "true";
        el.addClass("is-typing");
        el.focus({ preventScroll: true });   // typing in place does not move the view
        el.doc.getSelection()?.selectAllChildren(el);
        el.addEventListener("keydown", (k) => { if (k.key === "Escape" || (k.key === "Enter" && !k.shiftKey)) { k.preventDefault(); el.blur(); } });
        el.addEventListener("blur", () => this.edit(() => { f.item.v = el.innerText.replace(/\n$/, ""); }), { once: true });
    }

    writeItem(b: Block, id: string) {
        const it = findItem(b.items, id)?.item;
        if (it?.type === "text") this.writer("Text", it.v ?? "", (v) => this.edit(() => { it.v = v; }));
    }

    // one level up (Esc, the mouse's back button): several chosen or a mark → the page; an item in a group → the group;
    // any other item, or a block → the page; the page → nothing
    up() {
        const s = this.sel; if (!s) return;
        if (s.mark || this.many.length || this.manyItems.length) { this.choose({ page: s.page }); return; }
        // a click chooses an item straight away, so one level up from it is where that click started: nothing chosen on
        // the screen (an item in a group: the group first, as a click in a group goes)
        const b = this.block(), par = s.item && b ? parentOf(b.items, s.item) : null;
        this.choose(par?.type === "group" ? { page: s.page, block: s.block, item: par.id } : s.block ? { page: s.page } : null);
    }
    // ---- keys (only when not typing in a field)
    key(e: KeyboardEvent) {
        if (this.handle(e)) { e.preventDefault(); if (e.key === "Escape") e.stopImmediatePropagation(); else e.stopPropagation(); }
    }
    handle(e: KeyboardEvent): boolean {
        const typing = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
        const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), c = comboOf(e), is = (id: string) => c !== "" && c === keyOf(id);
        // a number box with the focus: the arrows and Enter are its own (up and down step it), never a nudge of the block
        if (!mod && !e.altKey && (e.key.startsWith("Arrow") || e.key === "Enter") && (e.target as HTMLElement).matches(".vl-num")) return false;
        const editing = !this.v.show && !this.v.map;
        if (!typing && this.histKey(e, c)) return true;
        if (this.histOld && !this.histWin?.contains(e.target as Node) && !["Shift", "Control", "Alt", "Meta"].includes(e.key) && !is("before") && !is("history")) this.histSee(false);   // (a copy: no key edits it)
        // W A S D: the arrows, for the left hand (a letter set as some action's key stays that action's)
        const wasd = ({ w: "ArrowUp", a: "ArrowLeft", s: "ArrowDown", d: "ArrowRight" } as Record<string, string>)[k];
        const key = wasd && !mod && !e.altKey && !KEY_ACTIONS.some((a) => keyOf(a.id) === c) ? wasd : e.key;
        if (is("save")) { this.save(); return true; }
        if (is("reference") && !typing && this.measured) { this.copyMeasure(); return true; }
        if (is("reference") && !typing) { this.copyReference(); return true; }
        if (typing) return false;
        if (is("undo")) { this.undo(); return true; }
        if (is("redo") || (mod && !e.shiftKey && !e.altKey && k === "y")) { this.redo(); return true; }
        if (is("duplicate")) { this.duplicate(); return true; }
        for (const m of ["edit", "show", "map"] as const) if (is(m)) { if ((m === "map") !== !!this.v.map || (m === "show") !== (!!this.v.show && !this.v.map)) this.setMode(m); return true; }
        if ((is("prev") || is("next")) && !this.v.map) { this.showGo(is("prev") ? -1 : 1); return true; }
        const free = (k: string) => c === k && !KEY_ACTIONS.some((a) => keyOf(a.id) === c);   // [ and ] too, unless set as another key
        if (is("screens") || free("[")) { this.flipRail(); return true; }
        if ((is("panel") || free("]")) && editing && !Platform.isMobile) { this.flipPanel(); return true; }
        if (is("notes") && editing) { this.toggleMarks(); return true; }
        if (is("note") && editing) { this.markTool(); return true; }
        // Measure: its key or Alt, held before the press, then a drag (the same: a crosshair, a measure wherever it starts);
        // Alt pressed during a drag only turns snapping off. A press of the Measure key while a measure shows clears it
        // (Esc too, where it reaches the editor)
        const alt = e.key === "Alt" && !mod && !e.shiftKey;
        if (is("measure") || (alt && !this.ptrDown)) {
            if (!alt && !e.repeat && this.measured) this.unmeasure();
            if (!this.measuring && this.root) {
                this.measuring = true; this.root.addClass("is-measuring");
                const h = this.root.createDiv({ cls: "vl-meas-hint" }); h.createEl("kbd", { text: alt ? "Alt" : keyText(keyOf("measure")) }); h.createSpan({ text: "+ drag to measure" }); this.hintAt(h);
            }
            return true;
        }
        if (e.key === "Escape" && this.measured) { this.unmeasure(); return true; }
        if (is("before") && !this.v.map) {
            const cur = this.current();
            if (!this.holdBefore && cur && this.changed(cur)) { this.holdBefore = true; this.drawPages(); if (this.histBar) this.drawHistory(); }
            return true;
        }
        if (is("fit")) { this.fitKey(); return true; }
        if (is("history") && this.store) { this.histToggle(); return true; }
        if (e.key === "Escape" && this.marking) { this.marking = false; this.drawPages(); return true; }
        if (e.key === "Escape" && this.sel?.mark) { this.choose({ page: this.sel.page }); return true; }
        if (e.key === "Escape" && this.devOpen) { this.openDevice(false); return true; }
        if (e.key === "Escape" && this.lookOpen) { this.openLooks(false); return true; }
        if (e.key === "Escape" && this.expOpen) { this.openExport(false); return true; }
        if (e.key === "Escape" && this.histOpen) { this.openHistory(false); return true; }
        if (is("ungroup") && editing) { this.ungroup(); return true; }
        if (is("group") && editing) { this.groupSel(); return true; }
        // the Map: arrows move the chosen screen through the tree, Enter opens it; nothing else hears them there (a block
        // chosen in Edit is out of sight in the Map: an arrow must not nudge it)
        if (this.v.map && !mod && (key.startsWith("Arrow") || key === "Enter")) {
            const cur = this.current();
            if (key === "Enter") { if (cur) this.mapPick(cur); }
            else if (!e.shiftKey && cur) this.mapStep(cur, key);
            return true;
        }
        if (this.v.show && !this.v.map && !mod && (key === "ArrowLeft" || key === "ArrowRight" || key === "PageUp" || key === "PageDown")) { this.showGo(key === "ArrowLeft" || key === "PageUp" ? -1 : 1); return true; }
        if (is("full") || (Platform.isMacOS && e.ctrlKey && e.metaKey && !e.altKey && !e.shiftKey && k === "f")) { if (this.full()) void this.root?.doc.exitFullscreen(); else this.fullOn(); return true; }
        const bars = is("bars") || (c === "Mod+." && !KEY_ACTIONS.some((a) => keyOf(a.id) === c));   // Mod+. too
        if (bars && this.full()) { void this.root?.doc.exitFullscreen(); return true; }   // Esc may not reach a pop-out window
        if (bars) { this.setBars(this.v.bars === false); return true; }
        if (e.key === "Escape" && !this.sel && this.full()) { void this.root?.doc.exitFullscreen(); return true; }
        if (e.key === "Escape" && !this.sel && this.v.bars === false) { this.setBars(true); return true; }
        if (is("overlay")) { this.ov.show = !this.ov.show; this.keepOv(); this.drawPages(); return true; }
        if (is("all") && editing) { const p = this.current(); if (p) this.chooseMany(p, this.blocks(p).filter((b) => !b.lock).map((b) => b.id)); return true; }
        if (e.key === "Escape" && !this.sel) return true;   // never closes the editor: a stray Esc would lose your place
        if (e.key === "Escape" && (this.many.length || this.manyItems.length)) { this.choose({ page: this.sel!.page }); return true; }
        if (e.key === "Escape") { this.up(); return true; }
        if (e.key === "Delete" || e.key === "Backspace") { this.remove(); return true; }
        const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[key];
        if (d && this.mark()) { const m = this.mark()!, st = e.shiftKey ? grid() : 1; this.edit(() => { if (m.x === undefined) { const q = this.partSize(this.page()!, m); m.x = q.w; m.y = q.h / 2; } m.x += d[0] * st; m.y = (m.y ?? 0) + d[1] * st; }, false); return true; }
        if (d && (this.many.length || this.manyItems.length)) { this.nudge(d[0] * (e.shiftKey ? grid() : 1), d[1] * (e.shiftKey ? grid() : 1)); return true; }
        if (d && this.sel?.block) { this.nudge(d[0] * (e.shiftKey ? grid() : 1), d[1] * (e.shiftKey ? grid() : 1)); return true; }
        return false;
    }
    // the arrow keys: a run of moves is one undo step. A press joins the run when the same thing is chosen, the last press
    // was under a second ago and nothing else made a step since (a held key: one run). A run starts only from a press
    // that made a step, so nothing is left out of undo
    nudgeRun: { key: string; at: number; past: number } | null = null;
    nudge(dx: number, dy: number) {
        const f = this.item(), b = this.block(), many = this.many, mi = this.manyItems;
        const key = JSON.stringify([this.sel, many.map((g) => g.id), mi.map((x) => x.it.id)]), now = Date.now(), run = this.nudgeRun;
        const join = !!run && run.key === key && now - run.at < 1000 && this.past.length === run.past;
        const step: Step = join ? "none" : "design", before = this.past.length;
        const after = () => { this.nudgeRun = join && run ? { ...run, at: now } : this.past.length > before ? { key, at: now, past: this.past.length } : null; };
        if (mi.length) { this.edit(() => { for (const { it } of mi.filter((x) => !x.flow)) { const [ax, ay] = axes(it.g); if (it.w !== "fill") it.dx = (it.dx ?? 0) + (ax > 0 ? -dx : dx); if (it.h !== "fill") it.dy = (it.dy ?? 0) + (ay > 0 ? -dy : dy); } }, false, step); after(); return; }
        if (many.length) { const p = this.page()!; this.edit(() => { for (const g of many) { const R = this.room(p, g), keep = !g.bleed && inRoom(g, R); g.x += dx; g.y += dy; if (keep) clampTo(g, R, false); } }, false, step); after(); return; }
        this.edit(() => {
            if (f) { const [ax, ay] = axes(f.item.g); if (f.item.w !== "fill") f.item.dx = (f.item.dx ?? 0) + (ax > 0 ? -dx : dx); if (f.item.h !== "fill") f.item.dy = (f.item.dy ?? 0) + (ay > 0 ? -dy : dy); }
            else if (b) { const p = this.page()!, R = this.room(p, b), keep = !b.bleed && inRoom(b, R); b.x += dx; b.y += dy; if (keep) clampTo(b, R, false); }
        }, true, step);
        after();
    }
    duplicate() {
        const f = this.item(), b = this.block(), p = this.page(), many = this.many, mi = this.manyItems, mk = this.mark();
        if (mk && p) { const c: Mark = { ...(JSON.parse(JSON.stringify(mk)) as Mark), id: uid(), x: (mk.x ?? 0) + 16, y: (mk.y ?? 0) + 16 }; delete c.by; delete c.hand; this.edit(() => { p.marks!.push(c); this.sel = { page: p.id, mark: c.id }; }); return; }
        if (mi.length && p) {
            // each item again, next to itself in its block; the copies are chosen
            const out: { block: string; item: string }[] = [];
            this.edit(() => { for (const { b: ib, it, list } of mi) { const c = cloneItem(it); list.splice(list.indexOf(it) + 1, 0, c); out.push({ block: ib.id, item: c.id }); } }, false);
            this.chooseItems(p, out); return;
        }
        if (many.length && p) {
            // the group again, just under itself; the copies are chosen
            const down = Math.max(...many.map((g) => g.y + g.h)) - Math.min(...many.map((g) => g.y)) + 8, ids: string[] = [];
            this.edit(() => { for (const g of many) { const c: Block = { ...(JSON.parse(JSON.stringify(g)) as Block), id: uid(), y: g.y + down }; c.items = cloneItems(g.items); this.blocks(p).push(c); ids.push(c.id); } }, false);
            this.chooseMany(p, ids); return;
        }
        if (this.sel?.block && !b) return;   // a frame's block: locked here
        if (f) this.edit(() => { const c = cloneItem(f.item); f.list.splice(f.list.indexOf(f.item) + 1, 0, c); this.sel = { ...this.sel!, item: c.id }; });
        else if (b && p) this.edit(() => { const c: Block = { ...(JSON.parse(JSON.stringify(b)) as Block), id: uid(), y: b.y + b.h + 8 }; c.items = cloneItems(b.items); this.blocks(p).push(c); this.sel = { page: p.id, block: c.id }; });
        else if (p) this.edit(() => { const c: Page = { ...(JSON.parse(JSON.stringify(p)) as Page), id: uid(), name: p.name + " copy" }; this.doc.pages.splice(this.doc.pages.indexOf(p) + 1, 0, c); this.sel = { page: c.id }; });
    }
    remove() {
        const f = this.item(), b = this.block(), p = this.page(), many = this.many, mi = this.manyItems, mk = this.mark();
        if (mk && p) { this.edit(() => { p.marks = p.marks!.filter((m) => m !== mk); if (!p.marks.length) delete p.marks; this.sel = { page: p.id }; }); return; }
        if (mi.length && p) { this.edit(() => { for (const { it, list } of mi) { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); } this.sel = { page: p.id }; }); return; }
        if (many.length && p) { this.edit(() => { const l = this.blocks(p); for (const g of many) l.splice(l.indexOf(g), 1); this.sel = { page: p.id }; }); return; }
        if (f) this.edit(() => { f.list.splice(f.list.indexOf(f.item), 1); this.sel = { page: p!.id, block: b!.id }; });
        else if (b && p) this.edit(() => { const l = this.blocks(p); l.splice(l.indexOf(b), 1); this.sel = { page: p.id }; });
    }

    // ---- the panel: only what is chosen, as controls
    drawPanel() {
        this.closePicker();
        this.parentClose?.();
        this.keepTop = this.panel?.querySelector(".vl-pbody")?.scrollTop ?? 0;
        this.panel?.remove(); this.panel = null; this.getters.clear();
        this.drawBar();
        this.panelBody();
        this.drawDevice(); this.drawLooks();
        if (Platform.isMobile && this.v.fit && this.pending === null) this.drawPages();   // (not mid-drag) the sheet's height changed the stage: the phone fits what is left
    }
    panelBody() {
        if (!this.side?.isConnected || this.v.show || (!this.sel && Platform.isMobile) || (!Platform.isMobile && this.v.panel === false) || this.v.map) return;
        const p = this.page() ?? this.current(); if (!p) return;
        const P = (this.panel = this.side.createDiv({ cls: "vl-panel" + (Platform.isMobile ? " is-sheet" : "") }));
        if (!Platform.isMobile) {
            const pw = Number(getLocal("vellum:panelW")) || 300;
            P.style.width = `${pw}px`;
            const g = P.createDiv({ cls: "vl-pgrip" });
            g.addEventListener("pointerdown", (e) => {
                e.preventDefault(); g.setPointerCapture(e.pointerId); g.addClass("is-on");
                const x0 = e.clientX, w0 = P.offsetWidth;
                const mv = (m: PointerEvent) => { P.style.width = `${Math.min(600, Math.max(240, w0 - (m.clientX - x0)))}px`; };
                const up = () => { g.removeEventListener("pointermove", mv); g.removeEventListener("pointerup", up); g.removeClass("is-on"); try { setLocal("vellum:panelW", String(P.offsetWidth)); } catch { /* */ } if (this.v.fit) this.drawPages(); };
                g.addEventListener("pointermove", mv); g.addEventListener("pointerup", up);
            });
        }
        const b = this.block(), f = this.item(), inh = !b ? this.layer() : undefined;
        // breadcrumb: page › block › item, each a way back up
        const many = this.many, mi = this.manyItems, solo = b && !f && !many.length && !mi.length && !this.sel?.mark ? b : undefined;
        const head = P.createDiv({ cls: "vl-crumb" + (solo ? " is-solo" : "") }), path = solo ? head.createDiv({ cls: "vl-cline" }) : head;
        const crumb = (text: string, s: Sel, on: boolean) => { const c = path.createEl("button", { text, cls: on ? "is-on" : "" }); c.addEventListener("click", () => this.choose(s)); return c; };
        crumb(p.name, { page: p.id }, !b && !many.length && !mi.length && !this.sel?.mark);
        if (many.length) { path.createSpan({ text: "›" }); crumb(`${many.length} blocks`, this.sel, true); }
        if (mi.length) { path.createSpan({ text: "›" }); crumb(`${mi.length} items`, this.sel, true); }
        const mk0 = this.mark();
        if (mk0) { path.createSpan({ text: "›" }); crumb(mk0.text?.split("\n")[0].slice(0, 20) || ({ note: "Note", area: "Area", line: "Guide line" } as const)[mk0.kind], this.sel, true); }
        if (b) { path.createSpan({ text: "›" }); const c = crumb(b.name || "(no name)", { page: p.id, block: b.id }, !f); if (solo) this.renames(c, b.name, (v) => { b.name = v; }); }
        else if (inh) { path.createSpan({ text: "›" }); crumb(inh.block.name, { page: p.id, block: inh.block.id }, true); }
        if (f) { path.createSpan({ text: "›" }); crumb(label(f.item), this.sel, true); }
        // the header's actions (always in reach): copy for the agent, duplicate, delete, let go
        // one block: its name (a click renames it) and the way out on one line, its kind and the actions on the next
        if (solo) this.btn(path, "x", "Let go (Esc)", () => this.choose(null)).addClass("vl-close");
        const line = solo ? head.createDiv({ cls: "vl-cline" }) : head; if (solo) this.kindMenu(line, solo);
        const acts = line.createDiv({ cls: "vl-hacts" });
        const refB: HTMLElement = this.btn(acts, "link", `Copy reference: one line that points at it, or at everything chosen (${keyText(keyOf("reference"))})`, () => this.copyReference(refB));
        const agB: HTMLElement = this.btn(acts, "clipboard-copy", "Copy for the agent: the reference, its JSON now, and a line for what to change", () => this.copyForAgent(agB));
        const one = !many.length && !mi.length && !this.sel?.mark ? (f?.item ?? b) : undefined;
        if (one) {   // one block or item: its lock (a click on the screen then goes through it)
            const x = one;
            this.btn(acts, x.lock ? "lock" : "lock-open", x.lock ? "Locked: a click on the screen goes through it. Click to unlock" : "Lock it: a click on the screen goes through it", () => this.edit(() => { if (x.lock) delete x.lock; else x.lock = true; })).toggleClass("is-on", !!x.lock);
        }
        if (f || b || many.length || mi.length || this.sel?.mark) {   // what is chosen (several too), never the screen by mistake
            this.btn(acts, "copy", `Duplicate (${keyText(keyOf("duplicate"))})`, () => this.duplicate());
            this.btn(acts, "trash-2", "Delete (Delete)", () => this.remove());
        } else if (!inh) {
            this.btn(acts, "copy", "Duplicate the screen", () => this.duplicate());
            this.btn(acts, "trash-2", "Delete the screen", () => this.edit(() => { this.doc.pages.splice(this.doc.pages.indexOf(p), 1); this.sel = null; }));
        }
        if (this.sel && !solo) this.btn(acts, "x", "Let go (Esc)", () => this.choose(null)).addClass("vl-close");
        const body = P.createDiv({ cls: "vl-pbody" });
        const mk = this.mark();
        if (mk) this.markPanel(body, p, mk);
        else if (many.length) this.groupPanel(body, many);
        else if (mi.length) this.itemsPanel(body, mi);
        else if (f && b) this.itemPanel(body, b, f.item, b.items.includes(f.item));
        else if (b) this.blockPanel(body, p, b);
        else if (inh) this.framePanel(body, p, inh);
        else this.pagePanel(body, p);
        body.scrollTop = this.keepTop; this.keepTop = 0;
    }
    keepTop = 0;
    // what is chosen, written for a coding agent: where it lives (the folder, the file, the screen, the block, the item),
    // what it is now (its JSON), and a line for what to change. Pasted to the agent, no need to describe which thing it is
    // one line per block: the file, the block, the item (ids to search for); several chosen give several lines
    // (several blocks: one line naming them all; items from several blocks: one line per block)
    references(): string[] {
        const p = this.page() ?? this.current(); if (!p) return [];
        const file = (this.store ? (this.store.files.get(p.id) ?? `${this.store.dir}/${p.name}.json`) : `${this.ctx?.sourcePath ?? "the note"} › ${p.name}`) + (this.land ? " (landscape)" : "");
        const many = this.many, mi = this.manyItems;
        if (many.length) return [`${file} › ${many.map((b) => `${b.name} (${b.id})`).join(", ")}`];
        if (mi.length) {
            const by = new Map<Block, Item[]>();
            for (const x of mi) { const l = by.get(x.b); if (l) l.push(x.it); else by.set(x.b, [x.it]); }
            return [...by].map(([b, its]) => `${file} › ${b.name} (${b.id}) › ${its.map((it) => this.itemRef(it, 30)).join(", ")}`);
        }
        const b = this.block() ?? this.layer()?.block, f = this.item();
        const parts = [file];
        if (b) parts.push(`${b.name} (${b.id})`);
        if (f) parts.push(this.itemRef(f.item, 30));
        return [parts.join(" › ")];
    }
    // an item in a reference: its type, its words or icon, its id
    itemRef(it: Item, n: number): string {
        return `${it.type}${it.type === "text" ? ` "${(it.v ?? "").split("\n")[0].slice(0, n)}"` : it.type === "icon" ? ` ${it.name ?? ""}` : ""} ${it.id}`;
    }
    copyReference(at?: HTMLElement) {
        if (this.dirty) { void this.forAgent(() => this.copyReference(at)); return; }
        // in square brackets: pasted into a message, it reads apart from the words around it
        const r = this.references(); if (!r.length) return;
        const t = r.map((x) => `[${x}]`).join("\n");
        (this.root?.win ?? window).navigator.clipboard.writeText(t).then(() => this.hint(r.length > 1 || this.many.length || this.manyItems.length ? "References copied" : "Reference copied", at), () => this.writer("Copy this reference", t, () => { /* */ }));
    }
    copyForAgent(at?: HTMLElement) {
        if (this.dirty) { void this.forAgent(() => this.copyForAgent(at)); return; }
        const p = this.page() ?? this.current(); if (!p) return;
        const b = this.block() ?? this.layer()?.block, f = this.item(), many = this.many, mi = this.manyItems;
        const file = this.store ? `${this.store.files.get(p.id) ?? `${this.store.dir}/${p.name}.json`}` : `${this.ctx?.sourcePath ?? "the note"} (a vellum block)`;
        const where = [`Vellum screen "${p.name}" (id ${p.id}) in ${file}`];
        if (this.land) where.push("its landscape layout (land)");
        const blockAt = (x: Block) => `block "${x.name}" (id ${x.id}, kind ${x.kind}, x ${x.x} y ${x.y} w ${x.w} h ${x.h})`;
        let now: unknown;
        if (many.length) { where.push(`${many.length} blocks:\n${many.map((x) => `- ${blockAt(x)}`).join("\n")}`); now = many; }
        else if (mi.length) { where.push(`${mi.length} items:\n${mi.map((x) => `- ${this.itemRef(x.it, 40)} in block "${x.b.name}" (${x.b.id})`).join("\n")}`); now = mi.map((x) => x.it); }
        else {
            if (b) where.push(blockAt(b));
            if (f) where.push(`item ${this.itemRef(f.item, 40).replace(/ (\S+)$/, " (id $1)")}`);
            now = f ? f.item : b ?? { id: p.id, name: p.name, parent: p.parent, link: p.link, bg: p.bg, blocks: this.blocks(p).map((x) => `${x.name} (${x.id})`) };
        }
        const text = `${where.join(" · ")}\n\nNow:\n${JSON.stringify(now, null, 1)}\n\nWhat I want changed:\n`;
        const done = () => this.hint("Copied for the agent", at);
        const nav = (this.root?.win ?? window).navigator;
        nav.clipboard.writeText(text).then(done, () => this.writer("Copy this for the agent", text, () => { /* */ }));
    }
    // while dragging: only the numbers change (the panel stays as it is)
    liveText = new Map<HTMLElement, () => string>();   // numbers shown as text (the gaps) kept live while dragging too
    livePanel() { for (const [el, g] of this.liveText) if (el.isConnected) el.setText(g()); else this.liveText.delete(el); this.panel?.querySelectorAll<HTMLInputElement>("input[data-live]").forEach((i) => { const g = this.getters.get(i); if (g && i.doc.activeElement !== i) i.value = String(g()); }); }
    getters = new Map<HTMLInputElement, () => number | string>();

    // controls
    // a section: its title and its body; fold: a click on the title folds it (kept on the device, by title)
    // a section: its title and its body. fold: a click on the title folds it (kept on the device, by title); shut: it
    // starts folded; hint: a summary in the title, shown while it is folded (what is in it)
    section(parent: HTMLElement, title: string, fold = false, o: { shut?: boolean; hint?: string } = {}) {
        const sc = parent.createDiv({ cls: "vl-sec" }), h = sc.createDiv({ cls: "vl-sech" });
        h.createSpan({ text: title });
        if (o.hint) h.createSpan({ cls: "vl-sechint", text: o.hint });
        const body = sc.createDiv({ cls: "vl-secb" });
        if (!fold) return body;
        const KEY = "vellum:secstate";
        let st: Record<string, boolean> = {};
        try { st = JSON.parse(getLocal(KEY) ?? "{}") as Record<string, boolean>; } catch { /* */ }
        if (!(title in st)) { try { if ((JSON.parse(getLocal("vellum:secfold") ?? "[]") as string[]).includes(title)) st[title] = true; } catch { /* */ } }
        h.addClass("is-fold"); setIcon(h.createSpan({ cls: "vl-secchev" }), "chevron-down");
        sc.toggleClass("is-folded", st[title] ?? !!o.shut);
        h.addEventListener("click", () => { const now = !sc.hasClass("is-folded"); sc.toggleClass("is-folded", now); st[title] = now; setLocal(KEY, JSON.stringify(st)); });
        return body;
    }
    // a choice as a segmented control: words (an icon too, or an icon alone with its words in the tooltip)
    seg(parent: HTMLElement, opts: [string, string, string?][], on: string | undefined, pick: (v: string) => void, iconsOnly = false) {
        const g = parent.createDiv({ cls: "vl-seg2" + (iconsOnly ? " is-icons" : "") });
        for (const [v, text, icon] of opts) {
            const c = g.createEl("button", { cls: v === on ? "is-on" : "", attr: { "aria-label": text } });
            if (icon) setIcon(c.createSpan({ cls: "vl-seg2i" }), icon);
            if (!iconsOnly) c.createSpan({ text });
            c.addEventListener("click", () => this.edit(() => pick(v)));
        }
        return g;
    }
    // a row: its label at the left, the control at the right
    frow(parent: HTMLElement, label: string) { const r = parent.createDiv({ cls: "vl-frow" }); r.createSpan({ cls: "vl-frowl", text: label }); return r.createDiv({ cls: "vl-frowc" }); }
    // a menu of choices (Obsidian's own dropdown)
    menu(parent: HTMLElement, opts: [string, string][], on: string, pick: (v: string) => void, label = "") {
        const m = parent.createEl("select", { cls: "dropdown vl-menu2", attr: { "aria-label": label } });
        for (const [v, t] of opts) m.createEl("option", { value: v, text: t });
        m.value = on;
        m.addEventListener("change", () => this.edit(() => pick(m.value)));
        return m;
    }
    // a number: type it, or drag its label sideways to scrub; live while it changes, one undo step for the whole change
    // a number box, as ZeLedger's amount tiles: the value is text. Hold the box (a mouse or a finger), then drag up or down
    // to change it, a bubble showing the value; a quick click or tap turns it into a field to type in (Enter keeps it, Esc
    // puts it back); with the box focused, ↑ ↓ step and Enter types
    num(parent: HTMLElement, name: string, get: () => number, set: (v: number) => void, o: { step?: number; min?: number; max?: number; unit?: string } = {}) {
        const w = parent.createDiv({ cls: "vl-num", attr: { tabindex: "0", role: "spinbutton", "aria-label": name } });
        w.createSpan({ cls: "vl-numl", text: name });
        const vr = w.createDiv({ cls: "vl-numv" });
        const vt = vr.createSpan({ cls: "vl-numt" });
        if (o.unit) vr.createSpan({ cls: "vl-numu", text: o.unit });
        const st = o.step ?? 1, fmt = (v: number) => String(+v.toFixed(4));
        const clamp = (v: number) => Math.min(o.max ?? Infinity, Math.max(o.min ?? -Infinity, v));
        const show = () => { vt.setText(fmt(get())); w.setAttr("aria-valuenow", String(get())); };
        show();
        this.liveText.set(vt, () => fmt(get()));   // a drag elsewhere (the phone, the diagram) updates it
        const apply = (v: number) => { set(+clamp(Math.round(v / st) * st).toFixed(6)); this.draftPut(); this.drawPages(); this.drawBar(); show(); this.livePanel(); };
        // ↑ ↓: a step, with Shift ten; a run of presses under a second apart is one undo step (as a nudge)
        const arrow = (k: KeyboardEvent) => {
            if ((k.key !== "ArrowUp" && k.key !== "ArrowDown") || k.ctrlKey || k.metaKey || k.altKey) return false;
            k.preventDefault(); k.stopPropagation(); apply(get() + (k.key === "ArrowUp" ? 1 : -1) * st * editCfg.arrow * (k.shiftKey ? 10 : 1));
            return true;
        };
        let run: { at: number; past: number } | null = null;
        // typing: the value becomes a field
        const type = () => {
            if (w.querySelector("input")) return;
            const i = createEl("input", { cls: "vl-numin", attr: { type: "text", inputmode: "decimal", "aria-label": name } });
            i.value = fmt(get()); vt.replaceWith(i); w.addClass("is-typing");
            const v0 = get(); this.begin();
            i.focus(); i.select();
            let done = false;
            const fin = (keep: boolean) => {
                if (done) return; done = true;
                if (!keep) apply(v0);
                i.replaceWith(vt); w.removeClass("is-typing"); show(); this.end();
                this.liveText.set(vt, () => fmt(get()));
            };
            i.addEventListener("input", () => { const n = Number(i.value.replace(",", ".")); if (i.value.trim() !== "" && !Number.isNaN(n)) apply(n); });
            i.addEventListener("keydown", (k) => { k.stopPropagation(); if (arrow(k)) { i.value = fmt(get()); i.select(); return; } if (k.key === "Enter") { k.preventDefault(); fin(true); w.focus(); } if (k.key === "Escape") { k.preventDefault(); fin(false); w.focus(); } });
            i.addEventListener("blur", () => fin(true));
        };
        w.addEventListener("click", (e) => { if (!(e.target as HTMLElement).closest(".vl-arrows")) type(); });
        w.addEventListener("keydown", (k) => {
            if (k.target !== w) return;
            if (k.key === "Enter") { k.preventDefault(); type(); }
            else {
                const before = this.snap(), n = this.past.length, now = Date.now(), join = !!run && now - run.at < 1000 && n === run.past;
                if (!arrow(k)) return;
                this.commit(before, false, join ? "none" : "design");
                run = join ? { past: n, at: now } : this.past.length > n ? { past: this.past.length, at: now } : null;
            }
        });
        this.numberExtras(w, null, name, get, set, { ...o, refresh: show, anyPointer: true, arrows: false });
        return w;
    }
    // a number box's extras: ▲▼ arrows (a press moves one arrow step, Shift ten of them, holding repeats) and hold-and-drag:
    // hold the box still, then drag up or down; a bubble shows the value and the change; letting go keeps it, a cancel
    // puts it back. host: the box; arrows: where the arrows go (false: none); set is live (one undo step per change)
    numberExtras(host: HTMLElement, input: HTMLInputElement | null, label: string, get: () => number, set: (v: number) => void, o: { step?: number; min?: number; max?: number; arrows?: HTMLElement | false; handle?: HTMLElement; refresh?: () => void; anyPointer?: boolean } = {}) {
        const st = o.step ?? 1, clamp = (v: number) => Math.min(o.max ?? Infinity, Math.max(o.min ?? -Infinity, v));
        const put = (v: number) => { set(+clamp(Math.round(v / st) * st).toFixed(6)); if (input) input.value = String(get()); o.refresh?.(); this.draftPut(); this.drawPages(); this.drawBar(); this.livePanel(); };
        if (o.arrows !== false) {
            const box = (o.arrows ?? host).createDiv({ cls: "vl-arrows" });
            for (const [dir, icon, name] of [[1, "chevron-up", "More"], [-1, "chevron-down", "Less"]] as const) {
                const b = box.createEl("button", { cls: "vl-arrow", attr: { "aria-label": `${name} (Shift: ×10)`, tabindex: "-1" } });
                setIcon(b, icon);
                let wait = 0, rep = 0;
                const stop = () => { window.clearTimeout(wait); window.clearInterval(rep); wait = rep = 0; this.end(); };
                b.addEventListener("pointerdown", (e) => {
                    e.preventDefault(); e.stopPropagation(); this.begin();
                    const once = () => put(get() + dir * st * editCfg.arrow * (e.shiftKey ? 10 : 1));
                    once();
                    wait = window.setTimeout(() => { rep = window.setInterval(once, 70); }, 380);
                    try { b.setPointerCapture(e.pointerId); } catch { /* */ }
                });
                b.addEventListener("pointerup", stop); b.addEventListener("pointercancel", stop);
                b.addEventListener("click", (e) => e.preventDefault());
            }
        }
        // dragging a value. A computer: the label is a handle (no hold): drag up or right for more, Shift ten times as fast,
        // Alt finer. A finger: hold the box still (280 ms, as ZeLedger does it), then drag up or down. A step every 9 px,
        // faster after ten; a bubble shows the value and the change; letting go keeps it, a cancel puts it back
        let timer = 0, active = false, x0 = 0, y0 = 0, v0 = 0, id = -1, bub: HTMLElement | null = null, both = false, fine = 1;
        const notches = (dy: number) => { const u = Math.abs(dy) / 9; return Math.sign(dy) * Math.floor(u < 10 ? u : 10 + Math.pow(u - 10, 1.35)); };
        const fmt = (v: number) => String(+v.toFixed(4));
        // while dragging (as ZeLedger does): the value, its box and the bubble change at once; the phone follows a moment
        // later (one redraw for many steps, so the drag never lags); letting go saves and redraws for good
        let preview = 0;
        const light = (v: number) => {
            const n = +clamp(Math.round(v / st) * st).toFixed(6);
            if (n === get()) return false;
            set(n); if (input) input.value = String(n); o.refresh?.();
            if (!preview) preview = window.setTimeout(() => { preview = 0; this.drawPages(); }, 90);
            return true;
        };
        const paint = (tick = false) => {
            if (!bub) return;
            const v = get(), d = +(v - v0).toFixed(4), ve = bub.querySelector<HTMLElement>(".vl-bubble-v");
            ve?.setText(fmt(v));
            if (tick && ve) { ve.removeClass("is-tick"); void ve.offsetWidth; ve.addClass("is-tick"); }
            bub.querySelector(".vl-bubble-d")?.setText(d ? `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}` : "↕");
            bub.toggleClass("is-up", d > 0); bub.toggleClass("is-down", d < 0);
        };
        host.addEventListener("touchmove", (e) => { if (active) e.preventDefault(); }, { passive: false });
        host.addEventListener("contextmenu", (e) => { if (active || timer) e.preventDefault(); });
        const start = () => {
                timer = 0; active = true; input?.blur(); v0 = get(); this.begin();
                try { host.setPointerCapture(id); } catch { /* */ }
                host.addClass("is-scrub");
                const R = this.root; if (!R) return;
                bub = R.createDiv({ cls: "vl-bubble" });
                bub.createDiv({ cls: "vl-bubble-k", text: label });
                bub.createDiv({ cls: "vl-bubble-v" }); bub.createDiv({ cls: "vl-bubble-d" });
                const rr = R.getBoundingClientRect(), hr = host.getBoundingClientRect();
                bub.style.left = `${Math.min(rr.width - 80, Math.max(80, hr.left - rr.left + hr.width / 2))}px`;
                bub.style.top = `${Math.max(96, hr.top - rr.top - 10)}px`;
                paint();
        };
        if (o.handle) {
            const hd = o.handle;
            hd.addClass("vl-drag");
            hd.addEventListener("pointerdown", (e) => {
                if (e.button !== 0 || active) return;
                e.preventDefault(); e.stopPropagation();
                x0 = e.clientX; y0 = e.clientY; id = e.pointerId; both = true;
                try { hd.setPointerCapture(id); } catch { /* */ }
                start();
            });
            hd.addEventListener("pointermove", (e) => { if (e.pointerId === id && active) move(e); });
            hd.addEventListener("pointerup", (e) => { if (e.pointerId === id) finish(true); });
            hd.addEventListener("pointercancel", (e) => { if (e.pointerId === id) finish(false); });
        }
        host.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 || active || !editCfg.hold || (e.pointerType === "mouse" && !o.anyPointer) || (e.target as HTMLElement).closest(".vl-arrows, .vl-drag, input")) return;
            x0 = e.clientX; y0 = e.clientY; id = e.pointerId; both = false;
            window.clearTimeout(timer);
            timer = window.setTimeout(start, 280);
        });
        const move = (e: PointerEvent) => {
            e.preventDefault();
            // up (or right, with a mouse); Shift: ten times the step; Alt: four times the distance for each step
            fine = e.shiftKey ? 10 : 1;
            const d = (both ? (y0 - e.clientY) + (e.clientX - x0) : y0 - e.clientY) / (e.altKey ? 4 : 1);
            if (light(v0 + notches(d) * st * editCfg.arrow * fine)) {
                paint(true);
                if (e.pointerType !== "mouse") try { navigator.vibrate?.(8); } catch { /* no haptics */ }
            }
        };
        host.addEventListener("pointermove", (e) => {
            if (e.pointerId !== id || both) return;
            if (!active) { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) { window.clearTimeout(timer); timer = 0; } return; }
            move(e);
        });
        const finish = (keep: boolean) => {
            window.clearTimeout(timer); timer = 0;
            if (!active) return;
            active = false; host.removeClass("is-scrub"); bub?.remove(); bub = null;
            window.clearTimeout(preview); preview = 0;
            put(keep ? get() : v0);   // saved and drawn for good (or put back)
            this.end();
            // the click that ends a drag does not also put the caret in the box
            const eat = (c: Event) => { c.preventDefault(); c.stopPropagation(); };
            host.addEventListener("click", eat, { capture: true, once: true });
            window.setTimeout(() => host.removeEventListener("click", eat, { capture: true }), 400);
        };
        host.addEventListener("pointerup", (e) => { if (e.pointerId === id && !both) finish(true); });
        host.addEventListener("pointercancel", (e) => { if (e.pointerId === id && !both) finish(false); });
    }
    // a choice of words or swatches: a tap is the answer
    // a choice: words, an icon (its words in the tooltip: [value, words, icon]), or a colour swatch alone (bare)
    chips<T extends string | number>(parent: HTMLElement, opts: [T, string, string?][], on: T | undefined, pick: (v: T) => void, swatch?: (v: T) => string, bare = false) {
        const g = parent.createDiv({ cls: "vl-chips" + (opts.some((o) => o[2]) ? " is-icons" : "") + (bare ? " is-swatches" : "") });
        for (const [v, text, icon] of opts) {
            const c = g.createEl("button", { cls: "vl-chip" + (v === on ? " is-on" : "") + (icon ? " is-icon" : "") + (bare ? " is-swatch" : ""), attr: { "aria-label": text } });
            if (swatch) { const s = c.createSpan({ cls: "vl-sw" }); s.style.background = swatch(v); }
            if (icon) { setIcon(c, icon); if (!c.querySelector("svg")) { c.setText(text); c.removeClass("is-icon"); } }
            else if (!bare) c.appendText(text);
            c.addEventListener("click", () => this.edit(() => pick(v)));
        }
        return g;
    }
    text(parent: HTMLElement, get: () => string, set: (v: string) => void, o: { area?: boolean; placeholder?: string; title?: string } = {}) {
        // on a phone: a tap opens the writing window in the middle of the screen (the keyboard does not cover it)
        if (Platform.isMobile) {
            const t = parent.createDiv({ cls: "vl-text vl-tap" + (get() ? "" : " is-empty"), text: get() || o.placeholder || "" });
            t.addEventListener("click", () => this.writer(o.title ?? o.placeholder ?? "Text", get(), (v) => this.edit(() => set(v)), !!o.area));
            return t;
        }
        const i = o.area ? parent.createEl("textarea", { cls: "vl-text", attr: { rows: "2", placeholder: o.placeholder ?? "" } }) : parent.createEl("input", { cls: "vl-text", attr: { type: "text", placeholder: o.placeholder ?? "" } });
        i.value = get();
        i.addEventListener("focus", () => this.begin());
        i.addEventListener("input", () => { set(i.value); this.draftPut(); this.drawPages(); this.drawBar(); });
        i.addEventListener("blur", () => this.end());
        return i;
    }
    // the writing window: centred in the part of the screen the keyboard leaves (visualViewport), Cancel / Done
    writer(title: string, value: string, done: (v: string) => void, multi = true) {
        activeDocument.querySelector(".vl-writer")?.remove();
        const dim = activeDocument.body.createDiv({ cls: "vl-writer" });
        const w = dim.createDiv({ cls: "vl-wbox" });
        const head = w.createDiv({ cls: "vl-whead" });
        const cancel = head.createEl("button", { text: "Cancel" });
        head.createSpan({ text: title });
        const ok = head.createEl("button", { text: "Done", cls: "mod-cta" });
        const box = w.createEl("textarea", { attr: { rows: multi ? "4" : "1", spellcheck: "false" } });
        box.value = value;
        const vv = window.visualViewport;
        const place = () => { const top = vv ? vv.offsetTop + vv.height / 2 : window.innerHeight / 2; w.style.top = `${top}px`; };
        place();
        vv?.addEventListener("resize", place); vv?.addEventListener("scroll", place);
        const close = () => { vv?.removeEventListener("resize", place); vv?.removeEventListener("scroll", place); dim.remove(); };
        for (const ev of ["pointerdown", "mousedown", "click", "touchstart"]) dim.addEventListener(ev, (e) => e.stopPropagation());
        dim.addEventListener("click", (e) => { if (e.target === dim) close(); });
        cancel.addEventListener("click", close);
        ok.addEventListener("click", () => { const v = multi ? box.value : box.value.replace(/\n/g, " "); close(); if (v !== value) done(v); });
        box.addEventListener("keydown", (k) => { if (k.key === "Enter" && (!multi || k.metaKey || k.ctrlKey)) { k.preventDefault(); ok.click(); } if (k.key === "Escape") close(); });
        box.focus();
        box.setSelectionRange(box.value.length, box.value.length);
    }
    // a colour: a bar showing it (its swatch, its name or value; a tap opens the picker) and a palette row under it (the
    // theme's colours, then the recent ones): one tap picks
    colors(parent: HTMLElement, on: string | undefined, pick: (v: string) => void, none = false, bar1 = false) {
        const names = Object.keys(this.theme.colors);
        const bar = parent.createEl("button", { cls: "vl-cbar", attr: { "aria-label": "Colour: open the picker" } });
        const sw = bar.createSpan({ cls: "vl-cbar-sw" }), tx = bar.createSpan({ cls: "vl-cbar-tx" });
        setIcon(bar.createSpan({ cls: "vl-cbar-ch" }), "chevron-down");
        const tiles: HTMLElement[] = [];
        const show = (v?: string) => {
            const empty = !v || v === "none";
            tiles.forEach((x) => x.toggleClass("is-on", x.getAttr("data-v") === (empty ? "none" : v)));
            sw.style.setProperty("--c", empty ? "transparent" : colorOf(this.theme, v));
            sw.toggleClass("is-none", empty); tx.setText(empty ? "None" : v);
            tx.toggleClass("is-name", !empty && names.includes(v));
        };
        show(on);
        bar.addEventListener("click", () => { if (this.picker?.anchor === bar) this.closePicker(); else this.openPicker(bar, on, pick, show, none); });
        if (bar1) return;   // one row: the named tiles and recent colours are in the picker it opens
        // the palette: the theme's colours as named tiles, then the last few custom ones as tiles named by their hex
        const opts: string[] = [...(none ? ["none"] : []), ...names];
        const g = parent.createDiv({ cls: "vl-tiles2" });
        const cur = on ?? (none ? "none" : undefined);
        for (const v of opts) {
            const t = g.createEl("button", { cls: "vl-ctile" + (v === cur ? " is-on" : ""), attr: { "aria-label": v === "none" ? "No colour" : `${v}: ${this.theme.colors[v]}`, "data-v": v } });
            tiles.push(t);
            const sw = t.createSpan({ cls: "vl-ctsw" + (v === "none" ? " is-none" : "") });
            if (v !== "none") sw.style.background = colorOf(this.theme, v);
            t.createSpan({ cls: "vl-ctn", text: v });
            t.addEventListener("click", () => this.edit(() => pick(v)));
        }
        const recent = this.recentColors().filter((c) => !names.includes(c)).slice(0, 4);
        if (recent.length) {
            parent.createDiv({ cls: "vl-recentl", text: "Recent" });
            const rr = parent.createDiv({ cls: "vl-tiles2 is-recent" });
            for (const c of recent) {
                const t = rr.createEl("button", { cls: "vl-ctile" + (c === on ? " is-on" : ""), attr: { "aria-label": c, "data-v": c } });
                tiles.push(t);
                t.createSpan({ cls: "vl-ctsw is-check" }).style.setProperty("--c", c);
                t.createSpan({ cls: "vl-ctn is-hex", text: /^#[0-9a-f]{6,8}$/i.test(c) ? c.slice(1).toUpperCase() : c });
                t.addEventListener("click", () => { this.edit(() => pick(c)); this.keepColor(c); });
            }
        }
    }
    // recent custom colours, newest first (kept on the device for this vault)
    recentColors(): string[] { try { return JSON.parse(getLocal("vellum:recentColors") ?? "[]") as string[]; } catch { return []; } }
    keepColor(c: string) { if (!c || c === "none" || c in this.theme.colors) return; setLocal("vellum:recentColors", JSON.stringify([c, ...this.recentColors().filter((x) => x !== c)].slice(0, 8))); }
    colorMode: "hex" | "rgb" | "hsl" = (getLocal("vellum:colorMode") as "hex" | "rgb" | "hsl") || "hex";
    // the picker: a panel floating by its bar. The colour square (saturation across, brightness down), the hue and opacity
    // bars, then the exact value (hex or any CSS colour, or RGB / HSL numbers), then recent colours.
    // Each drag or typed change is one undo step; a tap anywhere else, or Esc, closes it
    picker: { el: HTMLElement; anchor: HTMLElement; off: () => void } | null = null;
    closePicker() { const p = this.picker; if (!p) return; this.picker = null; p.off(); p.el.remove(); }
    openPicker(anchor: HTMLElement, on: string | undefined, pick: (v: string) => void, show: (v?: string) => void, none: boolean) {
        this.closePicker();
        const R = this.root; if (!R) return;
        const c = this.rgbaOf(on), hsv = rgbToHsv(c.r, c.g, c.b);
        const el = R.createDiv({ cls: "vl-cpop" });
        // the colour square, the hue bar, the opacity bar
        const sq = el.createDiv({ cls: "vl-csq" }), sqk = sq.createDiv({ cls: "vl-cknob" });
        const hue = el.createDiv({ cls: "vl-cstrip is-hue" }), huek = hue.createDiv({ cls: "vl-cknob" });
        const al = el.createDiv({ cls: "vl-cstrip is-alpha" }), alk = al.createDiv({ cls: "vl-cknob" });
        // the exact value
        const vals = el.createDiv({ cls: "vl-cvals" });
        const fields = vals.createDiv({ cls: "vl-cfields" });
        const modes = el.createDiv({ cls: "vl-cmodes" });
        // recent colours, and none where it is allowed
        const foot = el.createDiv({ cls: "vl-cfoot" });
        const paint = () => {
            const hueC = `hsl(${hsv.h}, 100%, 50%)`, solid = `rgb(${c.r}, ${c.g}, ${c.b})`;
            sq.style.setProperty("--hue", hueC);
            sqk.style.left = `${hsv.s}%`; sqk.style.top = `${100 - hsv.v}%`; sqk.style.setProperty("--c", solid);
            huek.style.left = `${(hsv.h / 360) * 100}%`; huek.style.setProperty("--c", hueC);
            al.style.setProperty("--c", solid); alk.style.left = `${c.a * 100}%`; alk.style.setProperty("--c", hexOf(c));
            for (const f of refresh) f();
        };
        const refresh: (() => void)[] = [];
        // a change from the square, the bars or the numbers: the item takes the hex, live
        const set = () => { const h = hexOf(c); pick(h); show(h); this.draftPut(); this.drawPages(); this.drawBar(); paint(); };
        const fromHsv = () => { const r = hsvToRgb(hsv.h, hsv.s, hsv.v); c.r = r.r; c.g = r.g; c.b = r.b; };
        const drag = (area: HTMLElement, at: (x: number, y: number) => void) => {
            area.addEventListener("pointerdown", (e) => {
                e.preventDefault(); this.begin(); area.setPointerCapture(e.pointerId);
                const go = (m: PointerEvent) => { const r = area.getBoundingClientRect(); at(Math.min(1, Math.max(0, (m.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (m.clientY - r.top) / r.height))); set(); };
                go(e);
                const up = () => { area.removeEventListener("pointermove", go); area.removeEventListener("pointerup", up); area.removeEventListener("pointercancel", up); this.end(); this.keepColor(hexOf(c)); };
                area.addEventListener("pointermove", go); area.addEventListener("pointerup", up); area.addEventListener("pointercancel", up);
            });
        };
        drag(sq, (x, y) => { hsv.s = Math.round(x * 100); hsv.v = Math.round((1 - y) * 100); fromHsv(); });
        drag(hue, (x) => { hsv.h = Math.round(x * 360); fromHsv(); });
        drag(al, (x) => { c.a = Math.round(x * 100) / 100; });
        // the exact value: hex (any CSS colour typed is taken as it is: a name, var(--…), rgb()), or numbers
        const drawFields = () => {
            fields.empty(); refresh.length = 0;
            if (this.colorMode === "hex") {
                const t = fields.createEl("input", { cls: "vl-chex", attr: { type: "text", spellcheck: "false", "aria-label": "Hex or any CSS colour" } });
                t.value = on && !(on in this.theme.colors) && on !== "none" && !/^#/.test(on) ? on : hexOf(c);
                refresh.push(() => { if (t.ownerDocument.activeElement !== t) t.value = hexOf(c); });
                t.addEventListener("keydown", (k) => { if (k.key === "Enter") t.blur(); });
                t.addEventListener("change", () => {
                    const v = t.value.trim(); if (!v) return;
                    if (!CSS.supports("color", v)) { t.addClass("is-bad"); return; }
                    t.removeClass("is-bad");
                    Object.assign(c, this.rgbaOf(v)); Object.assign(hsv, rgbToHsv(c.r, c.g, c.b));
                    this.begin(); pick(v); show(v); this.draftPut(); this.drawPages(); this.end(); this.keepColor(v); paint(); t.value = v;
                });
                return;
            }
            const box = (name: string, max: number, get: () => number, put: (v: number) => void) => {
                const w = fields.createDiv({ cls: "vl-num vl-cnum" });
                w.createSpan({ cls: "vl-numl", text: name });
                const i = w.createEl("input", { attr: { type: "number", min: "0", max: String(max), step: "1", "aria-label": name } });
                const val = (v: number) => { put(Math.min(max, Math.max(0, Math.round(v)))); set(); };
                i.addEventListener("focus", () => this.begin());
                i.addEventListener("input", () => { if (i.value !== "" && !Number.isNaN(Number(i.value))) val(Number(i.value)); });
                i.addEventListener("blur", () => { this.end(); this.keepColor(hexOf(c)); });
                i.addEventListener("keydown", (k) => { if (k.key === "Enter") i.blur(); });
                this.numberExtras(w, i, name, get, val, { min: 0, max, arrows: false, handle: w.querySelector<HTMLElement>(".vl-numl") ?? undefined });
                refresh.push(() => { if (i.ownerDocument.activeElement !== i) i.value = String(Math.round(get())); });
            };
            if (this.colorMode === "rgb") {
                box("Red", 255, () => c.r, (v) => { c.r = v; Object.assign(hsv, rgbToHsv(c.r, c.g, c.b)); });
                box("Green", 255, () => c.g, (v) => { c.g = v; Object.assign(hsv, rgbToHsv(c.r, c.g, c.b)); });
                box("Blue", 255, () => c.b, (v) => { c.b = v; Object.assign(hsv, rgbToHsv(c.r, c.g, c.b)); });
            } else {
                const hl = () => rgbToHsl(c.r, c.g, c.b);
                const fromHsl = (h: number, s: number, l: number) => { Object.assign(c, hslToRgb(h, s, l)); Object.assign(hsv, rgbToHsv(c.r, c.g, c.b)); hsv.h = h; };
                box("Hue", 360, () => hsv.h, (v) => { const x = hl(); fromHsl(v, x.s, x.l); });
                box("Sat", 100, () => hl().s, (v) => { fromHsl(hsv.h, v, hl().l); });
                box("Light", 100, () => hl().l, (v) => { fromHsl(hsv.h, hl().s, v); });
            }
            box("Opacity", 100, () => Math.round(c.a * 100), (v) => { c.a = v / 100; });
        };
        for (const [m, label] of [["hex", "HEX"], ["rgb", "RGB"], ["hsl", "HSL"]] as const) {
            const b = modes.createEl("button", { cls: "vl-cmode" + (this.colorMode === m ? " is-on" : ""), text: label });
            b.addEventListener("click", () => { this.colorMode = m; setLocal("vellum:colorMode", m); modes.querySelectorAll(".vl-cmode").forEach((x) => x.toggleClass("is-on", x === b)); drawFields(); paint(); });
        }
        drawFields();
        // the theme's colours by name (a tap keeps the name, so the colour follows the theme)
        const names2 = Object.keys(this.theme.colors), tl = el.createDiv({ cls: "vl-tiles2 is-pop" });
        el.insertBefore(tl, foot);
        for (const v of names2) {
            const t = tl.createEl("button", { cls: "vl-ctile" + (v === on ? " is-on" : ""), attr: { "aria-label": v } });
            t.createSpan({ cls: "vl-ctsw" }).style.background = colorOf(this.theme, v);
            t.createSpan({ cls: "vl-ctn", text: v });
            t.addEventListener("click", () => { this.edit(() => pick(v)); this.closePicker(); });
        }
        const recent = this.recentColors();
        if (none) { const n = foot.createEl("button", { cls: "vl-cdot is-none", attr: { "aria-label": "None" } }); n.addEventListener("click", () => { this.edit(() => pick("none")); this.closePicker(); }); }
        for (const h of recent) {
            const d = foot.createEl("button", { cls: "vl-cdot", attr: { "aria-label": h } }); d.style.setProperty("--c", h);
            d.addEventListener("click", () => { Object.assign(c, this.rgbaOf(h)); Object.assign(hsv, rgbToHsv(c.r, c.g, c.b)); this.begin(); set(); this.end(); this.keepColor(h); });
        }
        if (!recent.length && !none) foot.remove();
        paint();
        // by the bar: under it, or above when there is no room; inside the editor
        const rr = R.getBoundingClientRect(), ar = anchor.getBoundingClientRect(), pw = el.offsetWidth, ph = el.offsetHeight;
        el.style.left = `${Math.max(8, Math.min(rr.width - pw - 8, ar.left - rr.left))}px`;
        el.style.top = `${ar.bottom - rr.top + 6 + ph > rr.height - 8 ? Math.max(8, ar.top - rr.top - 6 - ph) : ar.bottom - rr.top + 6}px`;
        // a tap anywhere else, or Esc, closes it
        const doc = R.doc;
        const outside = (e: Event) => { const t = e.target as Node; if (!el.contains(t) && !anchor.contains(t)) this.closePicker(); };
        const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); this.closePicker(); } };
        window.setTimeout(() => doc.addEventListener("pointerdown", outside, true));
        doc.addEventListener("keydown", esc, true);
        this.picker = { el, anchor, off: () => { doc.removeEventListener("pointerdown", outside, true); doc.removeEventListener("keydown", esc, true); } };
    }
    // any colour (a theme name, CSS) as red, green, blue (0–255) and opacity (0–1), as the browser draws it
    rgbaOf(v?: string): { r: number; g: number; b: number; a: number } {
        const host = this.panel ?? this.root ?? activeDocument.body, el = host.createDiv();
        el.style.color = !v || v === "none" ? "rgb(128, 128, 128)" : colorOf(this.theme, v);
        const m = (getComputedStyle(el).color.match(/[\d.]+/g) ?? []).map(Number);
        el.remove();
        return { r: m[0] ?? 128, g: m[1] ?? 128, b: m[2] ?? 128, a: m.length > 3 ? m[3] : 1 };
    }
    actions(parent: HTMLElement, list: [string, string, () => void][]) {
        const g = parent.createDiv({ cls: "vl-acts" });
        for (const [icon, text, act] of list) { const x = g.createEl("button", { cls: "vl-act" }); setIcon(x.createSpan(), icon); x.appendText(text); x.addEventListener("click", act); }
    }

    // "Opened from": the field shows where the screen sits; its list is the screens rail's tree, with a search. Screens that
    // can't be chosen (this one, those under it: a loop) stay in the list and say why
    parentClose: (() => void) | null = null;
    howKept = new Map<string, string>();   // a main screen has no How: the text comes back if it gets a parent again (this session, not saved)
    chainOf(id?: string) {
        const out: Page[] = [], seen = new Set<string>();
        for (let c = this.doc.pages.find((q) => q.id === id); c && !seen.has(c.id); c = this.doc.pages.find((q) => q.id === c?.parent)) { seen.add(c.id); out.unshift(c); }
        return out;
    }
    parentField(parent: HTMLElement, p: Page) {
        const chain = this.chainOf(p.parent), names = chain.map((c) => c.name);
        const f = parent.createEl("button", { cls: "vl-ppf", attr: { "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": `Opened from: ${names.join(" › ") || "Main screen"}` } });
        f.createSpan({ cls: "vl-ppft", text: names.length ? (names.length > 2 ? "… › " : "") + names.slice(-2).join(" › ") : "Main screen" });
        setIcon(f.createSpan({ cls: "vl-chev" }), "chevron-down");
        f.addEventListener("click", () => { if (this.parentClose) this.parentClose(); else this.parentOpen(f, p); });
    }
    parentPick(p: Page, v: string) {
        let reset = false;
        this.edit(() => {
            if (v) {
                const kept = !p.parent ? this.howKept.get(p.id) : undefined;
                if (kept && !p.link) p.link = kept;
                this.howKept.delete(p.id);
                // the frame was the old parent's: a new parent's would change the screen without saying so
                if (p.inherit) { delete p.inherit; reset = true; }
                p.parent = v;
            } else {
                if (p.link) this.howKept.set(p.id, p.link);
                delete p.parent; delete p.link; delete p.inherit;
            }
        });
        const f = this.panel?.querySelector<HTMLElement>(".vl-ppf");
        f?.focus();
        if (reset) this.hint("Layout set back to Its own", f ?? undefined, false);
    }
    parentOpen(field: HTMLElement, p: Page) {
        const R = this.root; if (!R?.isConnected) return;
        const pages = this.doc.pages, under = subtreeOf(pages, p.id), now = this.chainOf(p.parent).pop()?.id ?? "";
        // the rail's order: main screens, each followed by the screens under it (anything left, a loop, as a main screen)
        const tree: { q: Page; depth: number }[] = [], seen = new Set<string>();
        const walk = (q: Page, depth: number) => { if (seen.has(q.id)) return; seen.add(q.id); tree.push({ q, depth }); for (const c of childrenOf(pages, q.id)) walk(c, depth + 1); };
        for (const q of childrenOf(pages)) walk(q, 0);
        for (const q of pages) walk(q, 0);

        const pop = R.createDiv({ cls: "vl-pp" + (Platform.isMobile ? " is-phone" : "") });
        const find = pop.createDiv({ cls: "vl-ppfind" });
        setIcon(find.createSpan({ cls: "vl-ppfi" }), "search");
        const input = find.createEl("input", { attr: { type: "text", placeholder: "Find a screen", "aria-label": "Find a screen", autocomplete: "off", spellcheck: "false" } });
        const opts = pop.createDiv({ attr: { role: "listbox", "aria-label": "Opened from" } });
        const top = opts.createDiv(), sep = opts.createDiv({ cls: "vl-ppsep" }), list = opts.createDiv({ cls: "vl-pplist" });

        // the place: under the field, or over it if there's more room there; the right edges line up
        const rr = R.getBoundingClientRect(), fr = field.getBoundingClientRect(), W = Math.min(290, rr.width - 16);
        pop.style.width = `${W}px`;
        pop.style.left = `${Math.max(8, Math.min(rr.width - W - 8, fr.right - rr.left - W))}px`;
        const below = rr.bottom - fr.bottom - 12, above = fr.top - rr.top - 12, down = below >= 300 || below >= above;
        if (down) pop.style.top = `${fr.bottom - rr.top + 4}px`; else pop.style.bottom = `${rr.bottom - fr.top + 4}px`;
        list.style.maxHeight = `${Math.max(120, Math.min(340, (down ? below : above) - 90))}px`;

        type Opt = { id: string; el: HTMLElement; page?: Page };
        let live: Opt[] = [], at = -1, shown: Page | undefined;
        const look = (q: Page | undefined, el: HTMLElement) => { if (Platform.isMobile || q === shown) return; shown = q; if (q) this.peek(q, el, pop); else this.unpeek(); };
        const unlook = () => { shown = undefined; this.unpeek(); };
        const show = (i: number, scroll: boolean, peek: boolean) => {
            live[at]?.el.removeClass("is-active");
            at = i;
            const o = live[i]; if (!o) return;
            o.el.addClass("is-active");
            if (scroll && list.contains(o.el)) {
                const y = o.el.offsetTop, h = o.el.offsetHeight;
                if (y < list.scrollTop || y + h > list.scrollTop + list.clientHeight) list.scrollTop = y - (list.clientHeight - h) / 2;
            }
            if (peek) look(o.page, o.el);
        };
        const addRow = (to: HTMLElement, id: string, name: string, o: { depth?: number; page?: Page; why?: string; text?: string } = {}) => {
            const el = to.createDiv({ cls: "vl-ppr" + (id === now ? " is-on" : "") + (o.page?.mock ? " is-mock" : "") + (o.why ? " is-off" : ""), attr: { role: "option", "aria-selected": String(id === now) } });
            if (o.why) el.setAttr("aria-disabled", "true");
            if (o.depth) { const ind = el.createDiv({ cls: "vl-pind" }); for (let i = 0; i < o.depth; i++) ind.createSpan({ cls: "vl-pguide" }); }
            const n = el.createSpan({ cls: "vl-ppn" }), m = o.text ? name.toLowerCase().indexOf(o.text) : -1;
            if (m >= 0) { n.appendText(name.slice(0, m)); n.createSpan({ cls: "vl-ppm", text: name.slice(m, m + o.text!.length) }); n.appendText(name.slice(m + o.text!.length)); }
            else n.setText(name);
            if (o.page?.mock) n.appendText(" · mock");
            if (o.text && m < 0) el.addClass("is-ctx");
            if (o.why) el.createSpan({ cls: "vl-pptag", text: o.why });
            else if (id === now) setIcon(el.createSpan({ cls: "vl-ppc" }), "check");
            const opt: Opt = { id, el, page: o.page };
            if (!o.why) { live.push(opt); el.addEventListener("click", () => { close(); if (id !== now) this.parentPick(p, id); else field.focus(); }); }
            if (o.page && Platform.isMobile) this.peekOn(el, o.page);
            // on the move, not on enter: a list scrolled by the arrow keys must not take the row from under them
            if (!Platform.isMobile) el.addEventListener("mousemove", () => {
                const i = live.indexOf(opt);
                if (i >= 0 && i !== at) show(i, false, false);
                look(o.page, el);
            });
        };
        const fill = () => {
            const text = input.value.trim().toLowerCase();
            top.empty(); list.empty(); live = []; at = -1;
            unlook();
            sep.toggle(!text);
            if (!text) addRow(top, "", "Main screen");
            const keep = new Set<string>();
            if (text) for (const { q } of tree) if (q.name.toLowerCase().includes(text)) for (const c of this.chainOf(q.id)) keep.add(c.id);
            for (const { q, depth } of tree) {
                if (text && !keep.has(q.id)) continue;
                addRow(list, q.id, q.name, { depth, page: q, text, why: q.id === p.id ? "this screen" : under.has(q.id) ? "under this screen" : "" });
            }
            if (text && !keep.size) list.createDiv({ cls: "vl-ppnone", text: `No screen has "${input.value.trim()}" in its name` });
            show(text ? Math.max(0, live.findIndex((o) => o.page?.name.toLowerCase().includes(text))) : live.findIndex((o) => o.id === now), true, false);
        };
        input.addEventListener("input", fill);
        input.addEventListener("keydown", (k) => {
            if (k.isComposing) return;   // the Enter that ends typing in Chinese or Japanese isn't a choice
            k.stopPropagation();
            if (k.key === "ArrowDown" || k.key === "ArrowUp") { k.preventDefault(); if (live.length) show((at + (k.key === "ArrowDown" ? 1 : -1) + live.length) % live.length, true, true); }
            else if (k.key === "Enter") { k.preventDefault(); live[at]?.el.click(); }
            else if (k.key === "Escape") { k.preventDefault(); close(); field.focus(); }
        });
        pop.addEventListener("mouseleave", unlook);

        const scroller = field.closest(".vl-pbody"), off = (e: Event) => { if (!pop.isConnected) close(); else if (!pop.contains(e.target as Node) && !field.contains(e.target as Node)) close(); };
        const close = () => {
            if (this.parentClose === close) this.parentClose = null;
            pop.remove(); this.unpeek(); field.setAttr("aria-expanded", "false");
            R.doc.removeEventListener("pointerdown", off, true); R.win.removeEventListener("resize", close); scroller?.removeEventListener("scroll", close);
        };
        this.parentClose = close;
        field.setAttr("aria-expanded", "true");
        R.doc.addEventListener("pointerdown", off, true); R.win.addEventListener("resize", close); scroller?.addEventListener("scroll", close, { passive: true });
        fill();
        if (!Platform.isMobile) input.focus();   // (a phone: the keyboard only if asked for, the list needs the room)
    }

    // the screen (nothing chosen): what it is (name, real or mock, its note), where it opens from, its colour, then its
    // blocks (the main part, with the way to add one); its marks fold at the foot
    pagePanel(body: HTMLElement, p: Page) {
        // the agent changed it: accept the change or revert it (its copy from before is in _before/)
        if (this.changed(p)) {
            const c = this.section(body, "From the agent");
            c.createDiv({ cls: "vl-frameinfo", text: this.added(p.id) ? "The agent added this screen: accept it, or revert it to delete it." : `The agent changed this screen: accept the change or revert it. Hold ${keyText(keyOf("before"))} to see the old version.` });
            const n = this.changes().length;
            this.actions(c, [
                ["check", "Accept", () => { void this.keepChange([p.id]); }],
                ["undo-2", "Revert", () => { void this.undoChange(p); }],
                ...(n > 1 ? [["check-check", `Accept all ${n}`, () => { void this.keepChange(this.changes().map((q) => q.id)); }] as [string, string, () => void]] : []),
            ]);
        }
        // a mock: an option to choose; the agent makes the one kept the real screen and deletes the rest
        if (p.mock) {
            const c = this.section(body, "Mock"), info = c.createDiv({ cls: "vl-frameinfo" });
            const say = () => {
                const g = this.mockGroup(p.id), n = g?.pages.length ?? 1, of = [g?.screen, g?.name].filter(Boolean).join(" · ");
                info.setText(`${n > 1 ? `One of ${n} options` : "An option"}${of ? ` for ${of}` : ""}. Tell the agent which one to keep: it goes into the real screen, the others of its group go.`);
            };
            say();
            const gr = this.text(this.frow(c, "Group"), () => p.group ?? "", (v) => { if (v.trim()) p.group = v.trim(); else delete p.group; say(); }, { placeholder: "Sort menu, chart…", title: "What it is an option for: mocks of one screen with the same group are compared side by side in Review" });
            gr.addEventListener("change", () => { if (this.histOpen) this.drawHistory(); });   // typed: History's groups follow
        }
        // edited since it was last built (its copy from then is in _edited/): ask the agent to build it, or mark it built
        if (this.edited(p)) {
            const c = this.section(body, "Not built yet");
            const k = this.store?.edits.get(p.id)?.kind;
            c.createDiv({ cls: "vl-frameinfo", text: k === "new" ? "New since the app was last built. Copy The Changes for the agent; once it is built, Mark Built." : "You changed it since the app was last built. Copy the changes for the agent; once it is built, mark it built." });
            const n = this.edits().length;
            const cp: HTMLElement[] = [];
            this.actions(c, [
                ["clipboard-copy", n > 1 ? `Copy The Changes (${n} Screens)` : "Copy The Changes", () => this.copyEdits(cp[0])],
                ["check", "Mark Built", () => { void this.markBuilt([p.id]); }],
                ...(n > 1 ? [["check-check", `Mark all ${n} as built`, () => { void this.markBuilt(this.edits().map((e) => e.id)); }] as [string, string, () => void]] : []),
            ]);
            const b0 = c.querySelector<HTMLElement>("button"); if (b0) cp.push(b0);
        }
        const s = this.section(body, "Screen");
        this.anchorNote(s, p);
        const nr = s.createDiv({ cls: "vl-namerow" });
        this.text(nr, () => p.name, (v) => { p.name = v; }, { title: "Screen name" });
        this.seg(nr, [["real", "Real"], ["mock", "Mock"]], p.mock ? "mock" : "real", (v) => { if (v === "mock") p.mock = true; else { delete p.mock; delete p.group; } });
        this.text(s, () => p.note ?? "", (v) => { if (v.trim()) p.note = v; else delete p.note; }, { area: true, placeholder: "What this screen is for (for you and the agent)" });
        this.parentField(this.frow(s, "From"), p);
        if (p.parent) this.text(this.frow(s, "How"), () => p.link ?? "", (v) => { if (v.trim()) p.link = v; else delete p.link; }, { placeholder: "tap a row, + button…", title: "How you get there" });
        // a frame: the parent's blocks drawn under this screen's own (a layout template)
        const par = p.parent ? this.page(p.parent) : undefined;   // (no parent: page() would answer with the chosen page)
        if (par) this.seg(this.frow(s, "Layout"), [["own", "Its own"], ["frame", `On ${par.name}'s frame`]], p.inherit ? "frame" : "own", (v) => { if (v === "frame") p.inherit = true; else delete p.inherit; });
        // its colour (with a frame: the frame's unless the screen sets its own): one row, the tiles fold open from it
        const fr = frameOf(this.doc.pages, p), was = (fr && bgOf(this.doc.pages, fr)) || "paper";
        this.colors(this.section(body, "Background", true, { shut: true, hint: p.bg ?? was }), p.bg ?? was, (v) => { if (v === was) delete p.bg; else p.bg = v; });
        this.blockList(body, p);
        // the marks on this screen: notes, areas, guide lines (for you and the agent; never part of the design)
        const list = this.marksOf(p), ms = this.section(body, "Marks", true, { shut: true, hint: list.length ? String(list.length) : "none" });
        for (const m of list) {
            const row = ms.createEl("button", { cls: "vl-markrow" });
            row.createSpan({ cls: "vl-ovsw" }).style.background = markColor(m.color);
            row.createSpan({ text: (m.by ? `${m.by}: ` : "") + (m.text?.split("\n")[0] || ({ note: "Note", area: "Area", line: "Guide line" } as const)[m.kind]) });
            row.addEventListener("click", () => this.choose({ page: p.id, mark: m.id }));
        }
        const { W, H } = this.screen(p);
        this.actions(ms, [
            ["message-square-plus", "Note", () => { const m: Omit<Mark, "id"> = { kind: "note", text: "" }; this.pinTo(p, m as Mark, Math.round(W / 2), Math.round(H / 3)); this.addMark(p, m); }],
            ["square-dashed", "Area", () => this.addMark(p, { kind: "area", x: Math.round(W / 4), y: Math.round(H / 4), w: Math.round(W / 2), h: Math.round(W / 2), text: "" })],
            ["move-horizontal", "Line across", () => this.addMark(p, { kind: "line", axis: "y", x: 0, y: Math.round(H / 2), text: "" })],
            ["move-vertical", "Line down", () => this.addMark(p, { kind: "line", axis: "x", x: Math.round(W / 2), y: 0, text: "" })],
        ]);
    }
    // a new block of a kind, under the lowest one on the screen
    addBlock(p: Page, k: Kind) { this.edit(() => {
        const { W, safe } = this.screen(p);
        const low = this.onScreen(p, drawnBlocks(this.doc.pages, p, this.land)).reduce((m, x) => Math.max(m, x.y + x.h), safe.top);
        const nb: Block = { id: uid(), name: k.name.split(" / ")[0], kind: k.id, x: 16 + safe.left, y: low + 8, w: W - 32 - safe.left - safe.right, h: 80, items: [] };
        this.blocks(p, true).push(nb); this.sel = { page: p.id, block: nb.id };
    }); }
    kindMenu(h: HTMLElement, b: Block) {
        const kind = this.kinds.find((k) => k.id === b.kind) ?? this.kinds[0];
        const c = h.createEl("button", { cls: "vl-kchip", attr: { "aria-label": "Kind: what this part of the screen is" } });
        const ki = c.createSpan({ cls: "vl-kindi" }); ki.style.setProperty("--k", kind.color); setIcon(ki, kind.icon ?? "square");
        c.createSpan({ text: kind.name });
        this.popMenu(c, (m) => { for (const k of this.kinds) m.addItem((mi) => mi.setTitle(k.name).setIcon(k.icon ?? "square").setChecked(k.id === b.kind).onClick(() => this.edit(() => { b.kind = k.id; }))); });
    }
    blockPanel(body: HTMLElement, p: Page, b: Block) {
        // an override: the frame's block it takes the place of, and the way back to it
        const l = this.layers(p).find((x) => x.block === b);
        if (l?.over) {
            const o = this.section(body, "Override");
            o.createDiv({ cls: "vl-frameinfo", text: `Takes the place of ${this.page(l.over)?.name ?? "the frame"}'s ${b.name} on this screen.` });
            this.actions(o, [["undo-2", "Back to the frame", () => this.edit(() => { const own = this.blocks(p); own.splice(own.indexOf(b), 1); this.sel = { page: p.id, block: b.id }; })]]);
        }
        const pl = this.section(body, "Place");
        this.placeTool(pl, p, b);
        const bars = this.seg(this.frow(pl, "Bars"), [["in", "Stay Clear"], ["bleed", "Go Under"]], b.bleed ? "bleed" : "in", (v) => { if (v === "bleed") b.bleed = true; else { delete b.bleed; const R = this.room(p, b); if (!inRoom(b, R)) clampTo(b, R, false); } });
        ["Inside the safe area: clear of the status bar and the home bar", "Up to the screen's edge, under the status bar and the home bar"].forEach((t, i) => bars.children[i].setAttribute("aria-label", t));
        // the design's rules: checked, or left out on purpose (#262); dimmed while the design has no rule on
        const rr = this.frow(pl, "Rules"), on = !!this.doc.rules?.some((r) => r.check && !r.off);
        const rs = this.seg(rr, [["on", "Checked"], ["off", "Left Out"]], b.rules === false ? "off" : "on", (v) => { if (v === "off") b.rules = false; else delete b.rules; });
        ["The design's rules check this block", "The design's rules leave this block alone: it breaks one on purpose"].forEach((t, i) => rs.children[i].setAttribute("aria-label", t));
        if (!on) rr.addClass("is-off");
        const it = this.section(body, "Items", true, { hint: String(b.items.length) });
        this.itemList(it, b, b.items);
        this.addButtons(it, b, b.items, ["text", "rect", "img", "icon", "line", "row", "col"]);   // (a circle: a shape, then Circle)
        if (b.items.some((x) => x.type === "row" || x.type === "col" || x.type === "group")) this.actions(it, [["ungroup", "Ungroup all rows and columns", () => this.ungroupAll(p, [b])]]);
        this.lookControls(this.section(body, "Look", true, { shut: true, hint: lookHint(b) }), b, { sides: true });
        const n = this.section(body, "Note", true, { shut: true, hint: b.note ? b.note.split("\n")[0].slice(0, 26) : "empty" });
        this.text(n, () => b.note ?? "", (v) => { if (v.trim()) b.note = v; else delete b.note; }, { area: true, placeholder: "What goes here, what is wrong (for the agent)" });
    }
    // several blocks: lined up with each other (to the outline around them all), spaced out evenly, copied, deleted
    groupPanel(body: HTMLElement, many: Block[]) {
        const s = this.section(body, "Blocks");
        s.createDiv({ cls: "vl-frameinfo", text: `${many.length} blocks chosen. Drag one to move them all; Shift+click adds or takes one out.` });
        const L = () => Math.min(...many.map((b) => b.x)), T = () => Math.min(...many.map((b) => b.y));
        const Rr = () => Math.max(...many.map((b) => b.x + b.w)), B = () => Math.max(...many.map((b) => b.y + b.h));
        const spread = (axis: "x" | "y") => {
            const len = axis === "x" ? "w" : "h", list = [...many].sort((a, b) => a[axis] - b[axis]);
            const a = list[0][axis], z = Math.max(...list.map((b) => b[axis] + b[len])), used = list.reduce((n, b) => n + b[len], 0);
            const gap = (z - a - used) / Math.max(1, list.length - 1);
            let at = a; for (const b of list) { b[axis] = Math.round(at); at += b[len] + gap; }
        };
        const al = s.createDiv({ cls: "vl-align" });
        const A: [string, string, () => void][] = [
            ["align-start-vertical", "Line up the left edges", () => { const v = L(); for (const b of many) b.x = v; }],
            ["align-center-vertical", "Line up the middles across", () => { const v = (L() + Rr()) / 2; for (const b of many) b.x = Math.round(v - b.w / 2); }],
            ["align-end-vertical", "Line up the right edges", () => { const v = Rr(); for (const b of many) b.x = v - b.w; }],
            ["|", "", () => {}],
            ["align-start-horizontal", "Line up the tops", () => { const v = T(); for (const b of many) b.y = v; }],
            ["align-center-horizontal", "Line up the middles down", () => { const v = (T() + B()) / 2; for (const b of many) b.y = Math.round(v - b.h / 2); }],
            ["align-end-horizontal", "Line up the bottoms", () => { const v = B(); for (const b of many) b.y = v - b.h; }],
            ["|", "", () => {}],
            ["align-horizontal-distribute-center", "Space out evenly across", () => spread("x")],
            ["align-vertical-distribute-center", "Space out evenly down", () => spread("y")],
        ];
        for (const [icon, label, act] of A) {
            if (icon === "|") { al.createSpan({ cls: "vl-alsep" }); continue; }
            this.icon(this.btn(al, icon, label, () => this.edit(act)), icon, label);
        }
        this.actions(body, [["copy", "Duplicate", () => this.duplicate()], ["trash-2", "Delete", () => this.remove()]]);
    }
    // several items: lined up (to the outline around them all, as drawn), spaced out, copied, deleted
    itemsPanel(body: HTMLElement, mi: { b: Block; it: Item; flow?: boolean }[]) {
        const s = this.section(body, "Items");
        const nb = new Set(mi.map((x) => x.b)).size;
        // items in a row or a column are placed by it: no moving, lining up or grouping them here
        const free = mi.filter((x) => !x.flow).length, all = free === mi.length;
        const how = free === 0 ? "A row places them, so they stay put; Shift+click adds or takes one out." : all ? "Drag one to move them all; Shift+click adds or takes one out." : "Drag one to move them all (those in a row stay put); Shift+click adds or takes one out.";
        s.createDiv({ cls: "vl-frameinfo", text: `${mi.length} items chosen${nb > 1 ? ` in ${nb} blocks` : ""}. ${how}` });
        // each item's box on the screen (its block's place added), and a move by (mx, my) screen points
        const scr = () => this.wall.querySelector<HTMLElement>(".vl-screen");
        const boxes = () => mi.filter((x) => !x.flow).map((x) => { const bEl = scr()?.querySelector<HTMLElement>(`[data-block="${x.b.id}"]`), r = bEl ? this.seenBox(bEl, x.b, x.it) : null; return r ? { ...x, L: r.L + x.b.x, T: r.T + x.b.y, W: r.W, H: r.H } : null; }).filter((x): x is NonNullable<typeof x> => !!x);
        const shift = (it: Item, mx: number, my: number) => { const [ax, ay] = axes(it.g); if (it.w !== "fill") it.dx = Math.round((it.dx ?? 0) + (ax > 0 ? -mx : mx)); if (it.h !== "fill") it.dy = Math.round((it.dy ?? 0) + (ay > 0 ? -my : my)); };
        type Bx = ReturnType<typeof boxes>[number];
        const line = (f: (all: Bx[]) => (x: Bx) => [number, number]) => () => { const all = boxes(); if (!all.length) return; const g = f(all); for (const x of all) { const [mx, my] = g(x); shift(x.it, mx, my); } };
        const spread = (axis: "x" | "y") => () => {
            const all = boxes().sort((a, b) => (axis === "x" ? a.L - b.L : a.T - b.T)); if (all.length < 3) return;
            const p0 = (x: Bx) => (axis === "x" ? x.L : x.T), len = (x: Bx) => (axis === "x" ? x.W : x.H);
            const a = p0(all[0]), z = Math.max(...all.map((x) => p0(x) + len(x))), gap = (z - a - all.reduce((n, x) => n + len(x), 0)) / (all.length - 1);
            let at = a; for (const x of all) { const d = at - p0(x); shift(x.it, axis === "x" ? d : 0, axis === "y" ? d : 0); at += len(x) + gap; }
        };
        const L = (a: Bx[]) => Math.min(...a.map((x) => x.L)), T = (a: Bx[]) => Math.min(...a.map((x) => x.T));
        const Rr = (a: Bx[]) => Math.max(...a.map((x) => x.L + x.W)), B = (a: Bx[]) => Math.max(...a.map((x) => x.T + x.H));
        if (free >= 2) {
            const al = s.createDiv({ cls: "vl-align" });
            const A: [string, string, () => void][] = [
                ["align-start-vertical", "Line up the left edges", line((a) => { const v = L(a); return (x) => [v - x.L, 0]; })],
                ["align-center-vertical", "Line up the middles across", line((a) => { const v = (L(a) + Rr(a)) / 2; return (x) => [v - x.L - x.W / 2, 0]; })],
                ["align-end-vertical", "Line up the right edges", line((a) => { const v = Rr(a); return (x) => [v - x.L - x.W, 0]; })],
                ["|", "", () => {}],
                ["align-start-horizontal", "Line up the tops", line((a) => { const v = T(a); return (x) => [0, v - x.T]; })],
                ["align-center-horizontal", "Line up the middles down", line((a) => { const v = (T(a) + B(a)) / 2; return (x) => [0, v - x.T - x.H / 2]; })],
                ["align-end-horizontal", "Line up the bottoms", line((a) => { const v = B(a); return (x) => [0, v - x.T - x.H]; })],
                ["|", "", () => {}],
                ["align-horizontal-distribute-center", "Space out evenly across", spread("x")],
                ["align-vertical-distribute-center", "Space out evenly down", spread("y")],
            ];
            for (const [icon, label, act] of A) {
                if (icon === "|") { al.createSpan({ cls: "vl-alsep" }); continue; }
                this.icon(this.btn(al, icon, label, () => this.edit(act)), icon, label);
            }
        }
        this.actions(body, [...(all ? [["group", `Group (${keyText(keyOf("group"))})`, () => this.groupSel()] as [string, string, () => void]] : []), ["copy", "Duplicate", () => this.duplicate()], ["trash-2", "Delete", () => this.remove()]]);
    }
    // a frame's block on a page that inherits it: locked here; copy it in to change it here, or edit it where it belongs
    framePanel(body: HTMLElement, p: Page, l: Layer) {
        const owner = this.page(l.from), s = this.section(body, "From the frame");
        const lk = s.createDiv({ cls: "vl-lock" });
        setIcon(lk.createSpan({ cls: "vl-locki" }), "lock");
        lk.createSpan({ text: `${l.block.name} belongs to ${owner?.name ?? "the frame"}. It is drawn under this screen's own blocks and locked here.` });
        const acts: [string, string, () => void][] = [["copy-plus", "Change it on this screen only", () => this.edit(() => {
            const c = JSON.parse(JSON.stringify(l.block)) as Block;   // the same id (and items): it takes the frame block's place
            this.blocks(p, true).push(c); this.sel = { page: p.id, block: c.id };
        })]];
        if (owner) acts.push(["arrow-up-right", `Edit it in ${owner.name}`, () => { this.setView({ page: owner.id }); this.sel = { page: owner.id, block: l.block.id }; if (Platform.isMobile) this.setView({ rail: false }); this.draw(); }]);
        this.actions(s, acts);
    }
    // where a block sits, on a small phone: the safe areas, every block, the chosen one with its corner to resize; drag it
    // to move, click another to choose it; its distance to each edge of the room on the diagram (a click types it). Under
    // it the numbers (x, y, w, h: their labels drag), the align bar, and whether it may go under the bars
    placeTool(pl: HTMLElement, p: Page, b: Block) {
        const room = this.room(p, b), { W, H, safe } = this.screen(p);
        const gap = { l: () => b.x - room.l, r: () => room.r - b.x - b.w, t: () => b.y - room.t, b: () => room.b - b.y - b.h };
        const setGap = (side: "l" | "t" | "r" | "b", d: number) => {
            if (side === "l") b.x = room.l + d; else if (side === "r") b.x = room.r - b.w - d;
            else if (side === "t") b.y = room.t + d; else b.y = room.b - b.h - d;
        };
        // an upright screen stands beside its numbers, a wide one lies over them
        const side = H > W, box = side ? pl.createDiv({ cls: "vl-pside" }) : pl;
        const dia = box.createDiv({ cls: "vl-gdia" }), col = side ? box.createDiv({ cls: "vl-psidec" }) : pl;
        const k = side ? Math.min(122 / H, 62 / W) : Math.min(200 / H, 180 / W), ph = dia.createDiv({ cls: "vl-gphone" });
        Object.assign(ph.style, { width: `${W * k}px`, height: `${H * k}px` });
        for (const [side, v] of Object.entries(safe)) if (v) {
            const sa = ph.createDiv({ cls: `vl-gsafe is-${side}` });
            sa.style[side === "top" || side === "bottom" ? "height" : "width"] = `${v * k}px`;
        }
        const others = this.layers(p).map((l) => l.block).filter((x) => x.id !== b.id);
        for (const o of others) {
            const r = ph.createDiv({ cls: "vl-gblk", attr: { "aria-label": `Choose ${o.name}` } });
            Object.assign(r.style, { left: `${o.x * k}px`, top: `${o.y * k}px`, width: `${o.w * k}px`, height: `${o.h * k}px` });
            r.addEventListener("click", () => this.choose({ page: p.id, block: o.id }));
        }
        const me = ph.createDiv({ cls: "vl-gblk is-me" }), grip = me.createDiv({ cls: "vl-ggrip", attr: { "aria-label": "Resize" } });
        const tags: Record<string, HTMLElement> = {};
        for (const [side, name] of [["l", "Left"], ["r", "Right"], ["t", "Top"], ["b", "Bottom"]] as const) {
            const t = dia.createEl("button", { cls: `vl-gdist is-${side}`, attr: { "aria-label": `${name} distance: click to type` } });
            tags[side] = t;
            t.addEventListener("click", () => {
                // typed in place: Enter or leaving it sets the distance, Esc keeps it as it was
                const i = createEl("input", { cls: "vl-gdin", attr: { type: "number" } }); i.value = String(gap[side]());
                i.style.left = t.style.left; i.style.top = t.style.top;
                t.replaceWith(i); i.focus(); i.select();
                let done = false;
                const fin = (keep: boolean) => { if (done) return; done = true; const n = Number(i.value); if (keep && i.value !== "" && !Number.isNaN(n)) this.edit(() => setGap(side, Math.round(n))); else this.drawPanel(); };
                i.addEventListener("keydown", (e) => { if (e.key === "Enter") fin(true); if (e.key === "Escape") { e.stopPropagation(); fin(false); } });
                i.addEventListener("blur", () => fin(true));
            });
        }
        const paint = () => {
            Object.assign(me.style, { left: `${b.x * k}px`, top: `${b.y * k}px`, width: `${b.w * k}px`, height: `${b.h * k}px` });
            const pr = ph.offsetLeft, pt = ph.offsetTop;
            tags.l.setText(String(gap.l())); tags.r.setText(String(gap.r())); tags.t.setText(String(gap.t())); tags.b.setText(String(gap.b()));
            // the distances: halfway across each gap; on the small one, at the screen's edges, off the block's corner
            const cx = pr + (b.x + b.w / 2) * k, cy = pt + (b.y + b.h / 2) * k, at = (t: HTMLElement, x: number, y: number) => t.setCssStyles({ left: `${x}px`, top: `${y}px` });
            at(tags.l, side ? pr - 7 : pr + (room.l + gap.l() / 2) * k, cy); at(tags.r, side ? pr + W * k + 7 : pr + (b.x + b.w + gap.r() / 2) * k, cy);
            at(tags.t, cx, side ? pt - 3 : pt + (room.t + gap.t() / 2) * k); at(tags.b, cx, side ? pt + H * k + 3 : pt + (b.y + b.h + gap.b() / 2) * k);
        };
        // drag the block (or its corner) on the diagram: the same snapping and safe room as on the phone
        const drag = (el: HTMLElement, resize: boolean) => el.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); this.begin();
            const x0 = e.clientX, y0 = e.clientY, s0 = { ...b }, R = this.room(p, b), keep = !b.bleed && inRoom(b, R);
            const mv = (m: PointerEvent) => {
                const dx = (m.clientX - x0) / k, dy = (m.clientY - y0) / k, sn = (v: number) => (m.altKey ? Math.round(v) : Math.round(v / grid()) * grid());
                if (resize) { b.w = Math.max(8, sn(s0.w + dx)); b.h = Math.max(8, sn(s0.h + dy)); } else { b.x = sn(s0.x + dx); b.y = sn(s0.y + dy); }
                if (keep) clampTo(b, R, resize);
                paint(); this.draftPut(); this.drawPages(); this.livePanel();
            };
            const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); this.end(); this.drawPanel(); };
            el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
        });
        drag(me, false); drag(grip, true);
        window.setTimeout(paint);
        // the numbers
        const nums = col.createDiv({ cls: "vl-nums is-four" });
        this.num(nums, "X", () => b.x, (v) => { b.x = Math.round(v); });
        this.num(nums, "Y", () => b.y, (v) => { b.y = Math.round(v); });
        this.num(nums, "W", () => b.w, (v) => { b.w = Math.max(8, Math.round(v)); }, { min: 8 });
        this.num(nums, "H", () => b.h, (v) => { b.h = Math.max(8, Math.round(v)); }, { min: 8 });
        // align: to an edge of the room, its middle; or fill its width, or all of it
        const al = col.createDiv({ cls: "vl-align" });
        const A: [string, string, () => void][] = [
            ["align-horizontal-justify-start", "Align left", () => { b.x = room.l; }],
            ["align-horizontal-justify-center", "Centre across", () => { b.x = Math.round((room.l + room.r - b.w) / 2); }],
            ["align-horizontal-justify-end", "Align right", () => { b.x = room.r - b.w; }],
            ["|", "", () => {}],
            ["align-vertical-justify-start", "Align top", () => { b.y = room.t; }],
            ["align-vertical-justify-center", "Centre down", () => { b.y = Math.round((room.t + room.b - b.h) / 2); }],
            ["align-vertical-justify-end", "Align bottom", () => { b.y = room.b - b.h; }],
        ];
        for (const [icon, label, act] of A) {
            if (icon === "|") { al.createSpan({ cls: "vl-alsep" }); continue; }
            this.icon(this.btn(al, icon, label, () => this.edit(act)), icon, label);
        }
        const fill = col.createDiv({ cls: "vl-pfill" });
        for (const [text, tip, act] of [
            ["Full Width", "As wide as the screen's safe area", () => { b.x = room.l; b.w = room.r - room.l; }],
            ["Fill", "Fill the screen's safe area", () => { b.x = room.l; b.y = room.t; b.w = room.r - room.l; b.h = room.b - room.t; }],
        ] as [string, string, () => void][]) fill.createEl("button", { text, attr: { "aria-label": tip } }).addEventListener("click", () => this.edit(act));
        // the dragged numbers update the diagram too
        const live = dia.createSpan({ cls: "vl-gdlive" });
        this.liveText.set(live, () => { paint(); return ""; });
    }
    // a block kind: its icon in its colour, its name in the tooltip
    kindChip(g: HTMLElement, k: Kind, on: boolean) {
        const c = g.createEl("button", { cls: "vl-chip is-icon is-kind" + (on ? " is-on" : ""), attr: { "aria-label": k.name } });
        c.style.setProperty("--k", k.color);
        setIcon(c, k.icon ?? "square"); if (!c.querySelector("svg")) c.setText(k.name);
        return c;
    }
    // an icon by name, else its words (an icon set may not have every name)
    icon(el: HTMLElement, name: string, words: string) { if (!el.querySelector("svg")) { el.empty(); el.setText(words); el.addClass("is-words"); } return el; }
    itemList(parent: HTMLElement, b: Block, list: Item[]) {
        const l = parent.createDiv({ cls: "vl-list" });
        list.forEach((it, i) => {
            const r = l.createDiv({ cls: "vl-row" });
            const grip = r.createSpan({ cls: "vl-igrip2", attr: { "aria-label": "Drag up or down to reorder" } }); setIcon(grip, "grip-vertical");
            const pick = r.createEl("button", { cls: "vl-rowmain" });
            setIcon(pick.createSpan({ cls: "vl-rowty" }), TYPE_ICON[it.type]);
            pick.createSpan({ cls: "vl-rowtx", text: label(it) });
            const d = detail(it); if (d) pick.createSpan({ cls: "vl-rowsub", text: d });
            pick.addEventListener("click", () => this.choose({ page: this.sel!.page, block: b.id, item: it.id }));
            this.lockBtn(r, it);
            // the pointer on a row lights its item on the phone
            const lit = (on: boolean) => this.wall?.querySelectorAll(`.vl-block[data-block="${b.id}"] .vl-it[data-id="${it.id}"]`).forEach((x) => x.toggleClass("is-hl", on));
            r.addEventListener("mouseenter", () => lit(true)); r.addEventListener("mouseleave", () => lit(false));
            // reorder: drag the grip; a line shows where it goes
            grip.addEventListener("pointerdown", (e) => {
                e.preventDefault(); grip.setPointerCapture(e.pointerId);
                const rows = [...l.querySelectorAll<HTMLElement>(":scope > .vl-row")];
                let to = i;
                const mv = (m: PointerEvent) => {
                    to = rows.findIndex((x) => m.clientY < x.getBoundingClientRect().top + x.offsetHeight / 2); if (to < 0) to = rows.length;
                    rows.forEach((x, n) => { x.toggleClass("is-drop", n === to); }); l.toggleClass("is-drop-end", to === rows.length);
                    r.addClass("is-moving");
                };
                const up = () => {
                    grip.removeEventListener("pointermove", mv); grip.removeEventListener("pointerup", up); grip.removeEventListener("pointercancel", up);
                    rows.forEach((x) => x.removeClass("is-drop")); l.removeClass("is-drop-end"); r.removeClass("is-moving");
                    const dest = to > i ? to - 1 : to;
                    if (dest !== i) this.edit(() => { const [x] = list.splice(i, 1); list.splice(dest, 0, x); });
                };
                grip.addEventListener("pointermove", mv); grip.addEventListener("pointerup", up); grip.addEventListener("pointercancel", up);
            });
        });
    }
    // lock: drawn, but the screen does not hear a click on it (it goes through to what is under); chosen from the lists
    lockBtn(r: HTMLElement, x: Block | Item) {
        const on = !!x.lock;
        r.toggleClass("is-locked", on);
        const lb = this.btn(r, on ? "lock" : "lock-open", on ? "Locked: a click on the screen goes through it. Unlock" : "Lock: a click on the screen goes through it", () => this.edit(() => { if (x.lock) delete x.lock; else x.lock = true; }));
        lb.addClass("vl-rowlock"); lb.toggleClass("is-on", on);
    }
    // the screen's blocks, top first: its own (a drag on the grip changes the order, Shift+click chooses several), then
    // its frame's under a label. A click chooses one (a locked one too); the pointer on a row lights it on the phone
    blockList(body: HTMLElement, p: Page) {
        const layers = this.layers(p), mine = layers.filter((l) => !l.from && !l.over).reverse(), framed = layers.filter((l) => l.from || l.over).reverse();
        const s = this.section(body, "Blocks", true, { hint: String(layers.length) });
        const add = s.createEl("button", { cls: "vl-act vl-addblock", attr: { "aria-label": "Add a block: choose its kind" } });
        setIcon(add.createSpan(), "plus"); add.appendText("Block");
        this.popMenu(add, (m) => { for (const k of this.kinds) m.addItem((i) => i.setTitle(k.name.split(" / ")[0]).setIcon(k.icon ?? "square").onClick(() => this.addBlock(p, k))); });
        const own = this.blocks(p);
        const acts: [string, string, () => void][] = [];
        if (this.land && p.land) acts.push(["trash", "Remove the landscape layout", () => this.edit(() => { delete p.land; this.sel = { page: p.id }; })]);
        else if (this.land && p.blocks.length) acts.push(["rectangle-horizontal", "Make landscape from portrait", () => this.makeLand(p)]);
        if (own.some((b) => b.items.some((x) => x.type === "row" || x.type === "col" || x.type === "group"))) acts.push(["ungroup", "Ungroup all rows and columns on this screen", () => this.ungroupAll(p, own)]);
        if (!layers.length) { s.createDiv({ cls: "vl-frameinfo", text: "No blocks yet." }); if (acts.length) this.actions(s, acts); return; }
        const { W, H } = this.screen(p);
        const row = (parent: HTMLElement, l: Layer, grip: boolean) => {
            const b = l.block, kind = this.kinds.find((k) => k.id === b.kind) ?? this.kinds[0];
            const on = this.sel?.page === p.id && (this.sel.block === b.id || this.many.includes(b));
            const r = parent.createDiv({ cls: "vl-row" + (on ? " is-on" : "") });
            const g = r.createSpan({ cls: "vl-igrip2" + (grip ? "" : " is-off") }); if (grip) { setIcon(g, "grip-vertical"); g.setAttr("aria-label", "Drag up or down: above or below the others"); }
            const pick = r.createEl("button", { cls: "vl-rowmain" });
            const ty = pick.createSpan({ cls: "vl-rowty" }); setIcon(ty, kind?.icon ?? "square"); ty.style.color = kind?.color ?? "";
            pick.createSpan({ cls: "vl-rowtx", text: b.name || "(no name)" });
            pick.createSpan({ cls: "vl-rowsub", text: isDraft(b, W, H) ? "draft" : l.over ? "changed here" : `${Math.round(b.w)} × ${Math.round(b.h)}` });
            pick.addEventListener("click", (e) => {
                if (e.shiftKey && grip) { const ids = new Set([...this.many.map((x) => x.id), ...(this.sel?.block ? [this.sel.block] : [])]); if (ids.has(b.id)) ids.delete(b.id); else ids.add(b.id); if (ids.size) this.chooseMany(p, [...ids]); else this.choose({ page: p.id }); }
                else this.choose({ page: p.id, block: b.id });
            });
            const lit = (v: boolean) => this.wall?.querySelectorAll(`.vl-block[data-block="${b.id}"]`).forEach((x) => x.toggleClass("is-hl", v));
            r.addEventListener("mouseenter", () => lit(true)); r.addEventListener("mouseleave", () => lit(false));
            if (grip || l.over) this.lockBtn(r, b);
            return { r, g };
        };
        const list = s.createDiv({ cls: "vl-list" });
        const rows = mine.map((l) => row(list, l, true));
        // reorder: the list is top first, the file bottom first
        rows.forEach(({ r, g }, i) => g.addEventListener("pointerdown", (e) => {
            e.preventDefault(); g.setPointerCapture(e.pointerId);
            const els = rows.map((x) => x.r); let to = i;
            const mv = (m: PointerEvent) => {
                to = els.findIndex((x) => m.clientY < x.getBoundingClientRect().top + x.offsetHeight / 2); if (to < 0) to = els.length;
                els.forEach((x, n) => x.toggleClass("is-drop", n === to)); list.toggleClass("is-drop-end", to === els.length); r.addClass("is-moving");
            };
            const up = () => {
                g.removeEventListener("pointermove", mv); g.removeEventListener("pointerup", up); g.removeEventListener("pointercancel", up);
                els.forEach((x) => x.removeClass("is-drop")); list.removeClass("is-drop-end"); r.removeClass("is-moving");
                const dest = to > i ? to - 1 : to;
                if (dest === i) return;
                this.edit(() => {
                    const order = mine.map((l) => l.block); const [x] = order.splice(i, 1); order.splice(dest, 0, x);
                    // the own blocks in their new order (top first → bottom first), the frame's overrides kept where they were
                    const rest = own.filter((b) => !order.includes(b)); own.splice(0, own.length, ...rest, ...order.reverse());
                });
            };
            g.addEventListener("pointermove", mv); g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
        }));
        if (framed.length) {
            const fr = frameOf(this.doc.pages, p);
            s.createDiv({ cls: "vl-listh", text: `From ${fr?.name ?? "the frame"}` });
            const fl = s.createDiv({ cls: "vl-list" });
            for (const l of framed) row(fl, l, false);
        }
        if (acts.length) this.actions(s, acts);
    }
    addButtons(parent: HTMLElement, b: Block, list: Item[], types: ItemType[]) {
        const names: Record<ItemType, string> = { text: "Text", rect: "Shape", ellipse: "Circle", line: "Line", img: "Picture", icon: "Icon", group: "Group", row: "Row", col: "Column" };
        const g = parent.createDiv({ cls: "vl-addgrid is-items" });
        for (const t of types.flatMap((x) => (x === "line" ? ["line", "arrow"] as const : [x]))) {
            const c = g.createEl("button", { cls: "vl-addt", attr: { "aria-label": t === "arrow" ? "Add an arrow" : `Add a ${names[t].toLowerCase()}` } });
            setIcon(c.createSpan({ cls: "vl-addi" }), t === "icon" ? "smile-plus" : t === "arrow" ? "move-up-right" : TYPE_ICON[t]); c.createSpan({ text: t === "arrow" ? "Arrow" : names[t] });
            c.addEventListener("click", () => this.edit(() => { const it = t === "arrow" ? newArrow() : newItem(t); const holder = list === b.items ? null : (function find(xs: Item[]): Item | undefined { for (const x of xs) { if (x.items === list) return x; const f = x.items && find(x.items); if (f) return f; } })(b.items); if (holder && holder.type !== "group") { delete it.g; delete it.dx; delete it.dy; } list.push(it); this.sel = { page: this.sel!.page, block: b.id, item: it.id }; }));
        }
    }
    itemPanel(body: HTMLElement, b: Block, it: Item, top: boolean) {
        // the same order as a block: where it sits, then what it holds or looks like, then its note (the lock is in the header)
        this.titleHead(body, label(it), (h) => { h.createSpan({ cls: "vl-kchip is-static", text: isArc(it) ? "Arc" : TYPE_NAME[it.type] }); });
        this.placePanel(body, b, it, top);
        this.turnPanel(body, it);
        this.stylePanel(body, b, it);
        this.text(this.section(body, "Note", true, { shut: true, hint: it.note ? it.note.split("\n")[0].slice(0, 26) : "empty" }), () => it.note ?? "", (v) => { if (v.trim()) it.note = v; else delete it.note; }, { area: true, placeholder: "Why it is here, what to change (for the agent)" });
    }
    // a panel's title: the name (a click renames it, when it has one of its own), a chip beside it (its kind)
    titleHead(body: HTMLElement, name: string, chip: (h: HTMLElement) => void) {
        const h = body.createDiv({ cls: "vl-phead" });
        h.createSpan({ cls: "vl-ptitle", text: name || "(no name)" });
        chip(h);
    }
    // a name that a click turns into a field: Enter or a click elsewhere keeps it, Esc puts it back
    renames(t: HTMLElement, name: string, rename: (v: string) => void) {
        t.addClass("vl-rename"); t.setAttr("aria-label", "Rename");
        t.addEventListener("click", (e) => {
            e.stopImmediatePropagation();
            const i = createEl("input", { cls: "vl-ptitlein", attr: { type: "text", spellcheck: "false", "aria-label": "Name" } });
            i.value = name; t.replaceWith(i); i.focus(); i.select();
            let done = false;
            const fin = (keep: boolean) => { if (done) return; done = true; const v = i.value.trim(); if (keep && v && v !== name) this.edit(() => rename(v)); else this.drawPanel(); };
            i.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") { k.preventDefault(); fin(true); } if (k.key === "Escape") { k.preventDefault(); fin(false); } });
            i.addEventListener("blur", () => fin(true));
        }, { capture: true });
    }
    stylePanel(body: HTMLElement, b: Block, it: Item) {
        if (it.type === "text") {
            const s = this.section(body, "Text");
            this.text(s, () => it.v ?? "", (v) => { it.v = v; }, { area: true });
            const fc = this.frow(s, "Font");
            this.menu(fc, Object.keys(this.theme.fonts).map((k) => [k, k] as [string, string]), it.font ?? "ui", (v) => { it.font = v === "ui" ? undefined : v; }, "Font");
            this.menu(fc, [["100", "Thin"], ["300", "Light"], ["400", "Regular"], ["500", "Medium"], ["600", "Semibold"], ["700", "Bold"], ["900", "Black"]], String(it.wt ?? 400), (v) => { it.wt = v === "400" ? undefined : Number(v); }, "Weight");
            const r = s.createDiv({ cls: "vl-nums is-row4" });
            this.num(r, "Size", () => it.size ?? 15, (v) => { it.size = v; }, { min: 4, max: 400 });
            this.num(r, "Spacing", () => it.ls ?? 0, (v) => { it.ls = v || undefined; }, { step: 0.01 });
            this.num(r, "Line", () => it.lh ?? 1.2, (v) => { it.lh = v; }, { step: 0.05, min: 0.5 });
            this.alignSegs(s, b, it);
            // the case as a tile beside them: a click switches As typed / CAPITALS
            const cs = r.createDiv({ cls: "vl-num is-tog" + (it.upper ? " is-on" : ""), attr: { tabindex: "0", role: "button", "aria-label": it.upper ? "Case: CAPITALS (click: as typed)" : "Case: as typed (click: CAPITALS)" } });
            cs.createSpan({ cls: "vl-numl", text: "Case" });
            cs.createDiv({ cls: "vl-numv" }).createSpan({ cls: "vl-numt", text: it.upper ? "AA" : "Aa" });
            const flip = () => this.edit(() => { it.upper = !it.upper || undefined; });
            cs.addEventListener("click", flip);
            cs.addEventListener("keydown", (k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); flip(); } });
            this.colors(this.section(body, "Colour"), it.color ?? "text", (v) => { it.color = v === "text" ? undefined : v; }, false, true);
            this.lookControls(this.section(body, "Box", true, { shut: !lookOn(it), hint: lookHint(it) }), it, { pad: true });
        } else if (it.type === "line") {
            const s = this.section(body, "Line");
            const r = s.createDiv({ cls: "vl-nums" });
            this.num(r, "Thickness", () => lineThick(it), (v) => { if (isWire(it)) it.sw = v; else if (lineDown(it)) it.w = v; else it.h = v; }, { min: 1, unit: "pt" });
            this.num(r, "Opacity", () => it.op ?? 100, (v) => { it.op = v >= 100 ? undefined : v; }, { min: 0, max: 100, unit: "%" });
            this.turnNums(s, b, it);
            if (isWire(it)) {
                const ps = this.section(body, "Path"), m = it.path ? bendOf(it) : undefined;
                this.seg(ps, [["", "Straight"], ["elbow", "Elbow"], ["curve", "Curve"]], it.path ?? "", (v) => { it.path = (v || undefined) as Item["path"]; delete it.bend; if (v !== "elbow") delete it.r; });
                if (it.path) {
                    const ns = ps.createDiv({ cls: "vl-nums" });
                    if (m) this.num(ns, "Bend", () => it.bend ?? bendOf(it)?.bend ?? 0, (v) => { it.bend = v; }, { unit: "pt" });
                    if (it.path === "elbow") this.num(ns, "Corners", () => (typeof it.r === "number" ? it.r : 0), (v) => { it.r = v || undefined; }, { min: 0, max: 80, unit: "pt" });
                }
            }
            this.seg(this.section(body, "Style"), [["", "Solid"], ["dash", "Dashed"], ["dot", "Dotted"]], it.dash ?? "", (v) => { it.dash = (v || undefined) as Item["dash"]; });
            this.seg(this.section(body, "Arrow"), [["", "None"], ["start", "Start"], ["end", "End"], ["both", "Both"]], it.arrow ?? "", (v) => { it.arrow = (v || undefined) as Item["arrow"]; });
            if (it.arrow) {
                const hs = this.section(body, "Head");
                this.seg(hs, [["open", "Open"], ["fill", "Filled"], ["dot", "Dot"], ["bar", "Bar"]], it.head ?? "open", (v) => { it.head = v === "open" ? undefined : v as Item["head"]; });
                this.num(hs.createDiv({ cls: "vl-nums" }), "Size", () => headLen(it), (v) => { it.headSize = v; }, { min: 2, max: 80, unit: "pt" });
            }
            this.colors(this.section(body, "Colour"), it.fill ?? "line", (v) => { it.fill = v; });
            const ws = this.section(body, "Words", true, { shut: !it.v, hint: it.v ? it.v.split("\n")[0].slice(0, 24) : "none" });
            const wi = this.text(this.frow(ws, "Text"), () => it.v ?? "", (v) => { it.v = v || undefined; }, { placeholder: "Yes, 2 s, tap…", title: "Words at the line's middle: the line leaves room for them" });
            wi.addEventListener("change", () => this.drawPanel());
            if (it.v) {
                this.num(ws.createDiv({ cls: "vl-nums" }), "Size", () => it.size ?? 13, (v) => { it.size = v; }, { min: 4, max: 80, unit: "pt" });
                this.colors(ws, it.color ?? "text", (v) => { it.color = v === "text" ? undefined : v; }, false, true);
            }
        } else if (it.type === "img") {
            this.picturePanel(body, b, it);
        } else if (it.type === "icon") {
            // the name, and the icons it matches (Obsidian's set) to pick from
            const s = this.section(body, "Icon");
            const sug = createDiv({ cls: "vl-chips is-icons vl-iconpick" });
            const fill = () => {
                sug.empty();
                const q = (it.name ?? "").trim().toLowerCase(), all = iconNames();
                const hits = q ? all.filter((n) => n.includes(q)).sort((a, z) => Number(!a.startsWith(q)) - Number(!z.startsWith(q)) || a.length - z.length) : all;
                for (const n of hits.slice(0, 48)) {
                    const c = sug.createEl("button", { cls: "vl-chip is-icon" + (n === it.name ? " is-on" : ""), attr: { "aria-label": n } });
                    setIcon(c, n);
                    c.addEventListener("click", () => this.edit(() => { it.name = n; }));
                }
                if (!hits.length) sug.createDiv({ cls: "vl-frameinfo", text: "No icon by that name: it shows as a ?" });
            };
            this.text(s, () => it.name ?? "", (v) => { it.name = v.trim(); fill(); }, { placeholder: "A Lucide name: sparkles, house…", title: "Icon name" });
            s.appendChild(sug); fill();
            const r = s.createDiv({ cls: "vl-nums is-three" });
            this.num(r, "Size", () => it.size ?? 20, (v) => { it.size = v; }, { min: 4, max: 400 });
            this.num(r, "Stroke", () => it.sw ?? 0, (v) => { it.sw = v || undefined; }, { step: 0.25, min: 0, max: 4 });
            this.num(r, "Opacity", () => it.op ?? 100, (v) => { it.op = v >= 100 ? undefined : v; }, { min: 0, max: 100, unit: "%" });
            this.colors(this.section(body, "Colour"), it.color ?? "text", (v) => { it.color = v === "text" ? undefined : v; });
        } else if (it.type === "group") {
            const s = this.section(body, "Group");
            s.createDiv({ cls: "vl-frameinfo", text: `${itemCount(it.items?.length ?? 0)}, moved as one. Click in it again (or double-click) to choose one of them; Esc goes back up.` });
            const acts: [string, string, () => void][] = [["scan", "Fit to its items", () => { const scr = this.wall.querySelector<HTMLElement>(".vl-screen"); if (scr) this.edit(() => this.refit(scr, b, it)); }]];
            if (canUngroup(it, parentOf(b.items, it.id))) acts.unshift(["ungroup", `Ungroup (${keyText(keyOf("ungroup"))})`, () => this.ungroup()]);
            this.actions(s, acts);
            this.num(s.createDiv({ cls: "vl-nums" }), "Opacity", () => it.op ?? 100, (v) => { it.op = v >= 100 ? undefined : v; }, { min: 0, max: 100 });
            const c = this.section(body, "Items in it");
            this.itemList(c, b, it.items ?? (it.items = []));
            this.addButtons(c, b, it.items, ["text", "rect", "ellipse", "line", "img", "icon", "row", "col"]);
        } else if (it.type === "row" || it.type === "col") {
            const s = this.section(body, "Layout"), across = it.type === "row";
            this.seg(this.frow(s, "Direction"), [["row", "Across", "arrow-right"], ["col", "Down", "arrow-down"]], it.type, (v) => { it.type = v as ItemType; });
            this.seg(this.frow(s, "Line up"), across ? [["start", "Top"], ["center", "Middle"], ["end", "Bottom"]] : [["start", "Left"], ["center", "Middle"], ["end", "Right"]], it.cross ?? "start", (v) => { it.cross = v as Item["cross"]; });
            this.seg(this.frow(s, "Spread"), [["start", "Start"], ["center", "Middle"], ["end", "End"], ["between", "Apart"]], it.main ?? "start", (v) => { it.main = v as Item["main"]; });
            const r = s.createDiv({ cls: "vl-nums" });
            this.num(r, "Gap", () => it.gap ?? 0, (v) => { it.gap = v; }, { min: 0, unit: "pt" });
            this.num(r, "Padding", () => it.pad ?? 0, (v) => { it.pad = v || undefined; }, { min: 0, unit: "pt" });
            if (canUngroup(it, parentOf(b.items, it.id))) this.actions(s, [["ungroup", `Ungroup (${keyText(keyOf("ungroup"))})`, () => this.ungroup()]]);
            const c = this.section(body, "Items in it", true, { hint: String(it.items?.length ?? 0) });
            this.itemList(c, b, it.items ?? (it.items = []));
            this.addButtons(c, b, it.items, ["text", "rect", "img", "icon", "row", "col", "ellipse"]);
            this.lookControls(this.section(body, "Look", true, { shut: !lookOn(it), hint: lookHint(it) }), it, {});
        } else { this.shapeStyle(body, it, false); this.sizeNums(body, it, b.items.includes(it)); this.rectToLook(body, b, it); }
    }
    // a picture's settings: the whole picture with the part the box shows framed (click or drag it to choose that part),
    // its address (or a picture of the vault), how it fits, the focus as a 3 × 3 grid, its size
    picturePanel(body: HTMLElement, b: Block, it: Item) {
        const s = this.section(body, "Picture");
        const prev = s.createDiv({ cls: "vl-imgprev" }), info = s.createDiv({ cls: "vl-frameinfo" });
        const fit = () => it.fit ?? "cover";
        const box = () => { const el = (this.wall ?? activeDocument).querySelector<HTMLElement>(`.vl-it[data-id="${it.id}"]`); return { W: el?.offsetWidth || (typeof it.w === "number" ? it.w : 80), H: el?.offsetHeight || (typeof it.h === "number" ? it.h : 80) }; };
        let im: HTMLImageElement | null = null, crop: HTMLElement | null = null;
        // the frame over the picture: the part a cover fit shows, from the focus (object-position as percentages)
        const layout = () => {
            if (!im || !crop || !im.naturalWidth) return;
            const nw = im.naturalWidth, nh = im.naturalHeight, PW = prev.clientWidth || 240;
            const ph = Math.min(180, (PW * nh) / nw), pw = (ph * nw) / nh, k = pw / nw;
            Object.assign(im.style, { width: `${pw}px`, height: `${ph}px` }); prev.style.height = `${ph}px`;
            const { W, H } = box();
            info.setText(`Picture ${nw} × ${nh} px · box ${W} × ${H}`);
            if (fit() !== "cover") { crop.hide(); return; }
            const sc = Math.max(W / nw, H / nh), vw = W / sc, vh = H / sc, [fx, fy] = focusOf(it.pos);
            crop.show();
            Object.assign(crop.style, { left: `${(PW - pw) / 2 + (nw - vw) * fx * k}px`, top: `${(nh - vh) * fy * k}px`, width: `${vw * k}px`, height: `${vh * k}px` });
        };
        const draw = () => {
            prev.empty(); prev.removeClass("is-empty", "is-broken"); prev.setCssStyles({ height: "" }); im = crop = null;
            const url = pictureUrl(it.src);
            if (!url) { prev.addClass("is-empty"); setIcon(prev.createDiv(), "image"); info.setText("No picture yet: an https address or a vault path."); return; }
            info.setText("Loading…");
            im = prev.createEl("img", { attr: { alt: "", draggable: "false" } });
            crop = prev.createDiv({ cls: "vl-imgcrop" }); crop.hide();
            im.addEventListener("load", layout, { once: true });
            im.addEventListener("error", () => { prev.empty(); prev.addClass("is-broken"); setIcon(prev.createDiv(), "image-off"); info.setText("This address can not be loaded."); }, { once: true });
            im.src = url;
            if (im.complete && im.naturalWidth) layout();
        };
        draw();
        // click or drag on the picture: the part under the pointer is the middle of what the box shows
        prev.addEventListener("pointerdown", (e) => {
            if (!im?.naturalWidth || fit() === "fill") return;
            e.preventDefault(); prev.setPointerCapture(e.pointerId); this.begin();
            const at = (m: PointerEvent) => {
                const r = im!.getBoundingClientRect(), nw = im!.naturalWidth, nh = im!.naturalHeight, { W, H } = box();
                const cx = Math.min(1, Math.max(0, (m.clientX - r.left) / r.width)), cy = Math.min(1, Math.max(0, (m.clientY - r.top) / r.height));
                let fx = cx, fy = cy;
                if (fit() === "cover") {
                    const sc = Math.max(W / nw, H / nh), vw = W / sc, vh = H / sc;
                    fx = nw - vw > 1 ? Math.min(1, Math.max(0, (cx * nw - vw / 2) / (nw - vw))) : 0.5;
                    fy = nh - vh > 1 ? Math.min(1, Math.max(0, (cy * nh - vh / 2) / (nh - vh))) : 0.5;
                }
                const pc = (v: number) => Math.round(v * 100);
                if (pc(fx) === 50 && pc(fy) === 50) delete it.pos; else it.pos = `${pc(fx)}% ${pc(fy)}%`;
                this.draftPut(); this.drawPages(); layout();
            };
            at(e);
            const up = () => { prev.removeEventListener("pointermove", at); prev.removeEventListener("pointerup", up); this.end(); this.drawPanel(); };
            prev.addEventListener("pointermove", at); prev.addEventListener("pointerup", up);
        });
        // the address: typed (the preview follows a moment after), or a picture of the vault
        const row = s.createDiv({ cls: "vl-srcrow" });
        let t = 0;
        this.text(row, () => it.src ?? "", (v) => { it.src = v; window.clearTimeout(t); t = window.setTimeout(draw, 400); }, { placeholder: "https://… or a vault path", title: "Picture address" });
        this.btn(row, "folder-open", "A picture of the vault", () => new ImagePick(this.plugin.app, (f) => this.edit(() => { it.src = f.path; })).open());
        const fs = this.section(body, "Fit");
        this.chips(fs, [["cover", "Cover"], ["contain", "Contain"], ["fill", "Stretch"]], fit(), (v) => { it.fit = v; });
        fs.createDiv({ cls: "vl-frameinfo", text: { cover: "Fills the box; the edges are cut off.", contain: "All of the picture, inside the box.", fill: "Pulled to the box's shape." }[fit()] });
        if (fit() !== "fill") {
            const ps = this.section(body, "Focus");
            const wrap = ps.createDiv({ cls: "vl-gwrap" });
            const grid = wrap.createDiv({ cls: "vl-grav" });
            const [fx, fy] = focusOf(it.pos);
            for (const y of [0, 0.5, 1]) for (const x of [0, 0.5, 1]) {
                const name = `${["left", "center", "right"][x * 2]} ${["top", "center", "bottom"][y * 2]}`;
                const d = grid.createEl("button", { cls: fx === x && fy === y ? "is-on" : "", attr: { "aria-label": name === "center center" ? "Middle" : name } });
                d.createSpan();
                d.addEventListener("click", () => this.edit(() => { if (x === 0.5 && y === 0.5) delete it.pos; else it.pos = name; }));
            }
            const side = wrap.createDiv({ cls: "vl-secb" });
            side.createDiv({ cls: "vl-frameinfo", text: "Or click the picture above. Exact (CSS object-position):" });
            this.text(side, () => it.pos ?? "", (v) => { if (v.trim()) it.pos = v; else delete it.pos; }, { placeholder: "center · 50% 30%", title: "Focus" });
        }
        this.sizeNums(body, it, b.items.includes(it));
        this.actions(body.lastElementChild?.querySelector<HTMLElement>(".vl-secb") ?? body, [["ratio", "Height from the picture's shape", () => {
            if (!im?.naturalWidth) { new Notice("Vellum: the picture is not loaded yet"); return; }
            const W = typeof it.w === "number" ? it.w : box().W, H = Math.round((W * im.naturalHeight) / im.naturalWidth);
            this.edit(() => { it.w = W; it.h = H; });
        }]]);
        const r = this.section(body, "Corners and opacity").createDiv({ cls: "vl-nums" });
        this.num(r, "Radius", () => (Array.isArray(it.r) ? it.r[0] ?? 0 : it.r ?? 0), (v) => { it.r = v || undefined; }, { min: 0 });
        this.num(r, "Opacity", () => it.op ?? 100, (v) => { it.op = v >= 100 ? undefined : v; }, { min: 0, max: 100 });
    }
    // exact size and offset as numbers (a hug / fill size shows as drawn; typing a number fixes it); the corner handles change them too
    sizeNums(body: HTMLElement, it: Item, top: boolean) {
        const r = this.section(body, "Size and place").createDiv({ cls: "vl-nums" });
        const drawn = (axis: "w" | "h") => { const el = (this.wall ?? activeDocument).querySelector<HTMLElement>(`.vl-it[data-id="${it.id}"]`); return el ? (axis === "w" ? el.offsetWidth : el.offsetHeight) : 40; };
        this.num(r, "W", () => (typeof it.w === "number" ? it.w : drawn("w")), (v) => { it.w = v; }, { min: 1 });
        this.num(r, "H", () => (typeof it.h === "number" ? it.h : drawn("h")), (v) => { it.h = v; }, { min: 1 });
        if (top) { this.num(r, "X", () => it.dx ?? 0, (v) => { it.dx = v; }); this.num(r, "Y", () => it.dy ?? 0, (v) => { it.dy = v; }); }
    }
    // a box's own look (a block, a text): its fill, an outline (all round, or on some sides), a radius, a padding
    lookControls(sec: HTMLElement, o: { fill?: string; stroke?: string; sw?: number; r?: number | number[]; sides?: string; pad?: number }, opt: { sides?: boolean; pad?: boolean } = {}) {
        this.colors(sec, o.fill ?? "none", (v) => { if (v === "none") delete o.fill; else o.fill = v; }, true);
        const r = sec.createDiv({ cls: "vl-nums is-three" });
        this.num(r, "Outline", () => o.sw ?? 0, (v) => { o.sw = v || undefined; }, { min: 0, step: 0.5, unit: "pt" });
        this.num(r, "Radius", () => (Array.isArray(o.r) ? o.r[0] ?? 0 : o.r ?? 0), (v) => { o.r = v || undefined; }, { min: 0, unit: "pt" });
        if (opt.pad) this.num(r, "Padding", () => o.pad ?? 0, (v) => { o.pad = v || undefined; }, { min: 0, unit: "pt" });
        if (opt.sides && o.sw) {
            // the outline's sides: all of them, or only some (a separator: the bottom alone)
            const g = sec.createDiv({ cls: "vl-chips is-icons" }), cur = o.sides || "trbl";
            for (const [k, icon, name] of [["t", "panel-top", "Top"], ["r", "panel-right", "Right"], ["b", "panel-bottom", "Bottom"], ["l", "panel-left", "Left"]] as const) {
                const c = g.createEl("button", { cls: "vl-chip is-icon" + (cur.includes(k) ? " is-on" : ""), attr: { "aria-label": `${name} side` } });
                setIcon(c, icon);
                c.addEventListener("click", () => this.edit(() => {
                    const now = (o.sides || "trbl").includes(k) ? (o.sides || "trbl").replace(k, "") : (o.sides || "") + k;
                    const sorted = "trbl".split("").filter((x) => now.includes(x)).join("");
                    if (!sorted || sorted === "trbl") delete o.sides; else o.sides = sorted;
                }));
            }
        }
        if (o.sw) this.colors(sec, o.stroke ?? "line", (v) => { o.stroke = v; });
    }
    // a rectangle drawn as a frame: one that covers its block becomes the block's look; one under a single text becomes
    // that text's box (a chip, a tile, a button). Agents draw frames with rectangles; this turns them into what they are
    rectToLook(body: HTMLElement, b: Block, it: Item) {
        if (it.type !== "rect" || turnOf(it) || !b.items.includes(it)) return;
        const bEl = this.wall?.querySelector<HTMLElement>(`.vl-block[data-block="${b.id}"]`); if (!bEl) return;
        const box = this.itemBox(bEl, b, it); if (!box) return;
        const look = (to: { fill?: string; stroke?: string; sw?: number; r?: number | number[] }) => { if (it.fill) to.fill = it.fill; if (it.sw) { to.sw = it.sw; to.stroke = it.stroke; } if (it.r) to.r = it.r; };
        const drop = () => b.items.splice(b.items.indexOf(it), 1);
        if (box.L < 1 && box.T < 1 && Math.abs(box.W - b.w) < 1 && Math.abs(box.H - b.h) < 1) {
            this.actions(body, [["square-dashed-bottom", "Make it the block's look", () => this.edit(() => { look(b); drop(); this.sel = { page: this.sel!.page, block: b.id }; })]]);
            return;
        }
        // the items lying on it: exactly one text, and nothing else
        const on = b.items.filter((x) => x !== it).map((x) => ({ x, r: this.itemBox(bEl, b, x) })).filter((o) => o.r && o.r.L + o.r.W / 2 > box.L && o.r.L + o.r.W / 2 < box.L + box.W && o.r.T + o.r.H / 2 > box.T && o.r.T + o.r.H / 2 < box.T + box.H);
        if (on.length !== 1 || on[0].x.type !== "text" || turnOf(on[0].x)) return;
        const t = on[0].x, tr = on[0].r!;
        this.actions(body, [["text-select", "Make it the text's box", () => this.edit(() => {
            look(t);
            const centred = Math.abs(tr.L + tr.W / 2 - (box.L + box.W / 2)) < 3;
            t.w = Math.round(box.W); t.h = Math.round(box.H); t.dy = Math.round(box.T);
            if (centred) { t.g = "t"; t.dx = toD(0, box.L, box.W, b.w); }
            else { t.g = "tl"; t.dx = Math.round(box.L); t.pad = Math.max(0, Math.round(tr.L - box.L)) || undefined; }
            drop(); this.sel = { page: this.sel!.page, block: b.id, item: t.id };
        })]]);
    }
    // where a text's words sit in its box, apart from its anchor: across, and down when it has a height
    alignSegs(s: HTMLElement, b: Block, it: Item) {
        const sized = (v: Item["w"]) => typeof v === "number" || v === "fill";
        if (!sized(it.w) && !sized(it.h) && !(it.v ?? "").includes("\n")) return;   // as big as its words: nowhere to move them
        const h = parentOf(b.items, it.id), ax = axes(it.g)[0], flow = h && h.type !== "group";
        const across = flow && ax ? (h.type === "col" ? ({ start: "left", center: "center", end: "right" } as const)[h.cross ?? "start"] : "left") : ax < 0 ? "left" : ax > 0 ? "right" : "center", down = it.fill || it.sw || it.pad ? "middle" : "top";
        this.seg(s, [["left", "Left", "align-left"], ["center", "Centre", "align-center"], ["right", "Right", "align-right"]], it.align ?? across, (v) => { it.align = v === across ? undefined : v as Item["align"]; });
        if (sized(it.h)) this.seg(s, [["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]], it.valign ?? down, (v) => { it.valign = v === down ? undefined : v as Item["valign"]; });
    }
    // the items of a block that may move when their words change, with the anchor that keeps them where they sit
    anchorsOff(b: Block): AnchorOff[] {
        const bEl = this.wall?.querySelector<HTMLElement>(`.vl-screen > .vl-block[data-block="${b.id}"]`); if (!bEl) return [];
        return b.items.flatMap((it) => { const r = this.itemBox(bEl, b, it), g = r && r.W > 0 && !turnOf(it) ? anchorFor(it, r, b.w) : null; return r && g ? [{ b, it, g, r }] : []; });
    }
    // how many there are, in the Screen title's own row (nothing moves when it comes or goes); Show chooses the first, whose
    // Place panel has a ring on the anchor it should have
    anchorNote(body: HTMLElement, p: Page) {
        const head = body.parentElement?.querySelector<HTMLElement>(".vl-sech"); if (!head) return;
        this.onceDrawn(head, (at) => {
            const list = this.blocks(p).flatMap((b) => this.anchorsOff(b)); if (!list.length) return;
            at.addClass("vl-shift");
            setIcon(at.createSpan({ cls: "vl-shifti" }), "anchor");
            at.createSpan({ text: list.length === 1 ? "1 item may shift" : `${list.length} items may shift` });
            const go = at.createEl("button", { text: "Show", attr: { "aria-label": "Choose it: the anchor it should have has a ring" } });
            go.addEventListener("click", () => this.choose({ page: p.id, block: list[0].b.id, item: list[0].it.id }));
        });
    }
    // a part of the panel that measures the screen: the panel is drawn just before it, so this waits for that (not for a frame)
    onceDrawn(at: HTMLElement, fill: (at: HTMLElement) => void) { const d = at.createDiv({ cls: "vl-late" }); queueMicrotask(() => { if (d.isConnected) fill(d); }); }
    // set them: nothing moves, and a text's lines keep the side they are on
    matchAnchors(list: AnchorOff[]) {
        this.edit(() => {
            for (const { b, it, g, r } of list) {
                const [ax, ay] = axes(g), was = axes(it.g)[0];
                if (it.type === "text" && !it.align && was !== ax && (typeof it.w === "number" || (it.v ?? "").includes("\n"))) it.align = was < 0 ? "left" : was > 0 ? "right" : "center";
                it.g = g;
                if (it.w !== "fill") it.dx = tidy(ax < 0 ? r.L : ax > 0 ? b.w - r.L - r.W : r.L + r.W / 2 - b.w / 2);
                if (it.h !== "fill") it.dy = tidy(ay < 0 ? r.T : ay > 0 ? b.h - r.T - r.H : r.T + r.H / 2 - b.h / 2);
            }
        });
    }
    // a line's length and angle as numbers (0: to the right, 90: up): its end moves, or its start when the end is attached
    turnNums(s: HTMLElement, b: Block, it: Item) {
        const now = () => { const el = this.wall?.querySelector<HTMLElement>(`.vl-screen .vl-block[data-block="${b.id}"]`); return el ? this.lineAt(el, b, it) : null; };
        const first = now(); if (!first || (isWire(it) && typeof it.from === "string" && typeof it.to === "string")) return;
        const i = isWire(it) && typeof it.to === "string" ? 0 : 1, g0 = it.g;
        // from the ends as they were when the panel was drawn: a drag of the number adds up no rounding
        const still = first.ends[1 - i], v0 = { x: first.ends[1].x - first.ends[0].x, y: first.ends[1].y - first.ends[0].y };
        let len = Math.hypot(v0.x, v0.y), ang = Math.atan2(-v0.y, v0.x) * 180 / Math.PI;
        const put = () => {
            const a = ang * Math.PI / 180, s2 = i ? 1 : -1, r2 = (v: number) => Math.round(v * 100) / 100, q: End = [r2(still.x + s2 * Math.cos(a) * len), r2(still.y - s2 * Math.sin(a) * len)];
            const held: End = isWire(it) ? (i ? it.from : it.to) : [tidy(still.x), tidy(still.y)];
            this.setEnds(it, i ? held : q, i ? q : held, first, g0);
        };
        const r = s.createDiv({ cls: "vl-nums" });
        this.num(r, "Length", () => Math.round(len * 10) / 10, (v) => { len = Math.max(4, v); put(); }, { min: 4, unit: "pt" });
        this.num(r, "Angle", () => Math.round(ang * 10) / 10, (v) => { ang = v; put(); }, { min: -180, max: 180, unit: "°" });
    }
    // where a line's two ends are: a point, or what it is attached to and on which side
    endsPanel(body: HTMLElement, b: Block, it: Item) {
        const p = this.page(); if (!isWire(it) || !p) return;
        const wire = it, named = (id: string) => { for (const l of this.layers(p)) { if (l.block.id === id) return l.block.name; const f = findItem(l.block.items, id); if (f) return label(f.item); } return `${id} (not on this screen)`; };
        for (const [k, title] of [["from", "Start"], ["to", "End"]] as const) {
            const s = this.section(body, title), e = wire[k], a = attached(e);
            if (!a) {
                const r = s.createDiv({ cls: "vl-nums" }), pt = (i: 0 | 1, v: number) => { const c = wire[k] as [number, number]; wire[k] = i ? [c[0], v] : [v, c[1]]; };
                this.num(r, "X", () => (wire[k] as [number, number])[0], (v) => pt(0, v)); this.num(r, "Y", () => (wire[k] as [number, number])[1], (v) => pt(1, v));
                continue;
            }
            const row = this.frow(s, named(a.id));
            this.menu(row, [["", "Nearest side"], ["t", "Top"], ["r", "Right"], ["b", "Bottom"], ["l", "Left"], ["c", "Middle"]], a.side ?? "", (v) => { wire[k] = v ? `${a.id}:${v}` : a.id; }, "Side");
            const i = k === "from" ? 0 : 1;
            this.actions(s, [["unlink", "Detach", () => this.edit(() => { const q = endsOf(it); if (q) wire[k] = [tidy(q[i].x), tidy(q[i].y)]; })]]);
        }
        if (typeof it.from === "string" || typeof it.to === "string") this.num(this.section(body, "Gap").createDiv({ cls: "vl-nums" }), "Room left", () => it.gap ?? 6, (v) => { it.gap = v; }, { min: 0, max: 80, unit: "pt" });
        else this.section(body, "Join").createDiv({ cls: "vl-frameinfo", text: "Drop an end on an item or another block to attach it: it follows when that moves." });
    }
    shapeStyle(body: HTMLElement, it: Item, box: boolean) {
        if (!box) this.seg(this.section(body, "Shape"), [["rect", "Rectangle", "square"], ["ellipse", "Circle", "circle"], ["arc", "Arc", "loader-circle"]], isArc(it) ? "arc" : it.type, (v) => {
            if (v !== "arc") { it.type = v as ItemType; delete it.start; delete it.sweep; delete it.cap; return; }
            it.type = "ellipse"; it.sweep ??= 270; delete it.r;
            if (!it.sw) { it.sw = 6; it.stroke = it.fill ?? "text"; delete it.fill; }   // a line round, not a slice (a fill makes it one)
        });
        if (isArc(it)) {
            const a = this.section(body, "Arc"), n = a.createDiv({ cls: "vl-nums" });
            this.num(n, "Start", () => it.start ?? 0, (v) => { it.start = v % 360 || undefined; }, { min: 0, max: 360, unit: "°" });
            this.num(n, "Sweep", () => it.sweep ?? 0, (v) => { it.sweep = v; }, { min: it.sweep < 0 ? -360 : 0, max: 360, unit: "°" });
            this.seg(this.frow(a, "Ends"), [["butt", "Flat"], ["round", "Round"]], it.cap ?? "butt", (v) => { if (v === "round") it.cap = v; else delete it.cap; });
        }
        this.colors(this.section(body, box ? "Background" : "Fill"), it.fill, (v) => { if (v === "none") delete it.fill; else it.fill = v; }, true);
        const o = this.section(body, "Outline", true, { shut: !it.sw, hint: it.sw ? `${it.sw} pt` : "none" });
        const r = o.createDiv({ cls: "vl-nums is-three" });
        this.num(r, "Width", () => it.sw ?? 0, (v) => { it.sw = v || undefined; }, { min: 0, step: 0.5, unit: "pt" });
        if (it.type !== "ellipse") this.num(r, "Radius", () => (Array.isArray(it.r) ? it.r[0] ?? 0 : it.r ?? 0), (v) => { it.r = v || undefined; }, { min: 0 });
        this.num(r, "Opacity", () => it.op ?? 100, (v) => { it.op = v >= 100 ? undefined : v; }, { min: 0, max: 100, unit: "%" });
        if (it.sw) this.colors(o, it.stroke ?? "line", (v) => { it.stroke = v; });
    }
    // turned about its middle, by the number or a quarter turn at a time
    turnPanel(body: HTMLElement, it: Item) {
        if (it.type === "line") return;
        const set = (v: number) => { const r = ((v % 360) + 540) % 360 - 180; it.rot = (r === -180 ? 180 : Math.round(r * 10) / 10) || undefined; };
        const s = this.section(body, "Turn", true, { shut: !turnOf(it), hint: turnOf(it) ? `${turnOf(it)}°` : "none" });
        this.num(s.createDiv({ cls: "vl-nums" }), "Angle", () => it.rot ?? 0, set, { min: -180, max: 180, unit: "°" });
        this.actions(s, [["rotate-ccw", "90° left", () => this.edit(() => set(turnOf(it) - 90))], ["rotate-cw", "90° right", () => this.edit(() => set(turnOf(it) + 90))]]);
    }
    placePanel(body: HTMLElement, b: Block, it: Item, top: boolean) {
        if (isWire(it)) { this.endsPanel(body, b, it); return; }
        const s = this.section(body, "Place", true);
        // an item in a group is placed as in a block, in the group's box: the same picture, with the group as the frame
        const holder = top ? null : parentOf(b.items, it.id), grp = holder?.type === "group" ? holder : null;
        if (top || grp) {
            const bEl = this.wall?.querySelector<HTMLElement>(`.vl-block[data-block="${b.id}"]`);
            const gb = grp && bEl ? this.itemBox(bEl, b, grp) : null, ib0 = bEl ? this.itemBox(bEl, b, it) : null;
            const fw = grp ? Math.max(1, Math.round(gb?.W ?? (typeof grp.w === "number" ? grp.w : 40))) : b.w, fh = grp ? Math.max(1, Math.round(gb?.H ?? (typeof grp.h === "number" ? grp.h : 40))) : b.h;
            const ib = ib0 && grp ? (gb ? { ...ib0, L: ib0.L - gb.L, T: ib0.T - gb.T } : null) : ib0;
            const k = Math.min(250 / fw, 110 / fh), pv = s.createDiv({ cls: "vl-apv" });
            Object.assign(pv.style, { width: `${fw * k}px`, height: `${fh * k}px` });
            if (ib) { const r = pv.createDiv({ cls: "vl-abox" }); Object.assign(r.style, { left: `${ib.L * k}px`, top: `${ib.T * k}px`, width: `${Math.max(2, ib.W * k)}px`, height: `${Math.max(2, ib.H * k)}px`, transform: turnOf(it) ? `rotate(${turnOf(it)}deg)` : "" }); }
            const [cx, cy] = axes(it.g);
            // the anchor it should have, when its own lets it move: a ring on that dot (once the screen is drawn)
            let next: AnchorOff | undefined;
            const dots = new Map<string, HTMLElement>();
            for (const g of GRAVITIES) {
                const [ax, ay] = axes(g);
                const d = pv.createEl("button", { cls: "vl-adot" + (g === (it.g ?? "tl") ? " is-on" : ""), attr: { "aria-label": `Anchor to the ${GNAME[g]}${grp ? " of the group" : ""}` } });
                Object.assign(d.style, { left: `${(ax + 1) * 50}%`, top: `${(ay + 1) * 50}%` });
                dots.set(g, d);
                d.addEventListener("click", () => next?.g === g ? this.matchAnchors([next]) : this.edit(() => {
                    // the item stays where it is: its offset is worked out from the new point
                    if (ib) { if (it.w !== "fill") it.dx = toD(ax, ib.L, ib.W, fw); if (it.h !== "fill") it.dy = toD(ay, ib.T, ib.H, fh); }
                    it.g = g;
                }));
            }
            // the line from its anchor to the same point of the item
            if (ib) {
                const px = (cx + 1) / 2, py = (cy + 1) / 2;
                const svg = pv.createSvg("svg", { cls: "vl-aline", attr: { width: fw * k, height: fh * k } });
                svg.createSvg("line", { attr: { x1: px * fw * k, y1: py * fh * k, x2: (ib.L + px * ib.W) * k, y2: (ib.T + py * ib.H) * k } });
            }
            if (top) this.onceDrawn(s, () => {
                next = this.anchorsOff(b).find((o) => o.it === it); const d = next && dots.get(next.g); if (!d || !next) return;
                d.addClass("is-next"); d.setAttr("aria-label", `Hold it ${axes(next.g)[0] ? "at the right" : "in the middle"}, so it stays there when its words change`);
            });
            // what the frame is: the diagram is the block (or group), not the item, which is the box in it
            if (!grp) s.createDiv({ cls: "vl-apvcap", text: `In ${b.name || "the block"}, ${fw} × ${fh}` });
            const nums = s.createDiv({ cls: "vl-nums is-four" });
            if (it.w !== "fill") this.num(nums, cx < 0 ? "← X" : cx > 0 ? "X →" : "X ↔", () => it.dx ?? 0, (v) => { it.dx = v; });
            if (it.h !== "fill") this.num(nums, cy < 0 ? "↑ Y" : cy > 0 ? "Y ↓" : "Y ↕", () => it.dy ?? 0, (v) => { it.dy = v; });
            // where the group itself sits, and a way to it
            if (grp) {
                const p = this.page();
                s.createDiv({ cls: "vl-frameinfo", text: `In a group of ${itemCount(grp.items?.length ?? 0)}, ${fw} × ${fh}` + (gb ? `, at x ${Math.round(gb.L)} y ${Math.round(gb.T)} in the block.` : ".") + " Moved by dragging, the group fits its items again." });
                if (p) this.actions(s, [["group", "Choose the group", () => this.choose({ page: p.id, block: b.id, item: grp.id })]]);
            }
        }
        if (it.type === "icon") { s.createDiv({ cls: "vl-frameinfo", text: "An icon is as big as its Size." }); return; }
        for (const [axis, name] of [["w", "Width"], ["h", "Height"]] as const) {
            const row = s.createDiv({ cls: "vl-frow" });
            row.createSpan({ cls: "vl-frowl", text: name });
            const ctl = row.createDiv({ cls: "vl-frowc" });
            const cur = it[axis];
            const rule = cur === "fill" ? "fill" : typeof cur === "number" ? "fixed" : "hug";
            this.chips(ctl, [["hug", "Hug: as big as its content", axis === "w" ? "fold-horizontal" : "fold-vertical"], ["fixed", "Fixed: a set size", "lock"], ["fill", grp ? "Fill: the group's box" : "Fill: the block's room", axis === "w" ? "unfold-horizontal" : "unfold-vertical"]], rule, (v) => {
                if (v === "fixed") { const el = (this.wall ?? activeDocument).querySelector<HTMLElement>(`.vl-it[data-id="${it.id}"]`); it[axis] = Math.round(el ? (axis === "w" ? el.offsetWidth : el.offsetHeight) : 40); }
                else it[axis] = v;
            });
            if (rule === "fixed") this.num(ctl, "pt", () => it[axis] as number, (v) => { it[axis] = v; }, { min: 1 });
            if (rule === "fill" && (top || grp)) this.num(ctl, "Margin", () => Math.abs((axis === "w" ? it.dx : it.dy) ?? 0), (v) => { if (axis === "w") it.dx = v; else it.dy = v; }, { min: 0 });
        }
    }
}

// object-position as two fractions (0 left / top … 1 right / bottom); keywords and percentages, anything else the middle
const focusOf = (pos?: string): [number, number] => {
    const w = (pos ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    const kw: Record<string, [number, "x" | "y" | ""]> = { left: [0, "x"], right: [1, "x"], top: [0, "y"], bottom: [1, "y"], center: [0.5, ""] };
    let x = 0.5, y = 0.5, i = 0;
    for (const t of w.slice(0, 2)) {
        const k = kw[t], n = /^(-?\d+(?:\.\d+)?)%$/.exec(t);
        if (k) { if (k[1] === "y") y = k[0]; else if (k[1] === "x") x = k[0]; }
        else if (n) { if (i === 0 && w.length > 1) x = Number(n[1]) / 100; else if (i === 0) x = Number(n[1]) / 100; else y = Number(n[1]) / 100; }
        i++;
    }
    return [x, y];
};
// a picture of the vault, typed to find
class ImagePick extends FuzzySuggestModal<TFile> {
    constructor(app: App, readonly pick: (f: TFile) => void) { super(app); this.setPlaceholder("A picture of the vault"); }
    getItems() { return this.app.vault.getFiles().filter((f) => /^(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(f.extension)); }
    getItemText(f: TFile) { return f.path; }
    onChooseItem(f: TFile) { this.pick(f); }
}
// a block inside a room; kept in it: moved back in (resize: its size cut to the room instead)
const inRoom = (b: Block, R: { l: number; t: number; r: number; b: number }) => b.x >= R.l && b.y >= R.t && b.x + b.w <= R.r && b.y + b.h <= R.b;
// a block wholly outside the screen: a draft, kept beside it while editing, never drawn in Show, previews or notes
const isDraft = (b: Block, W: number, H: number) => b.x >= W || b.y >= H || b.x + b.w <= 0 || b.y + b.h <= 0;
const clampTo = (b: Block, R: { l: number; t: number; r: number; b: number }, resize: boolean) => {
    if (resize) { b.w = Math.max(8, Math.min(b.w, R.r - b.x)); b.h = Math.max(8, Math.min(b.h, R.b - b.y)); return; }
    b.x = Math.max(R.l, Math.min(b.x, R.r - b.w)); b.y = Math.max(R.t, Math.min(b.y, R.b - b.h));
};
// colour conversions: red, green, blue 0–255; hue 0–360, saturation and lightness 0–100; a hex with opacity when below 1
export const hexOf = (c: { r: number; g: number; b: number; a: number }) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("") + (c.a < 1 ? Math.round(c.a * 255).toString(16).padStart(2, "0") : "");
const rgbToHsl = (r: number, g: number, b: number) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) {
        s = d / (1 - Math.abs(2 * l - 1));
        h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
};
const hslToRgb = (h: number, s: number, l: number) => {
    s /= 100; l /= 100;
    const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
};
export const rgbToHsv = (r: number, g: number, b: number) => {
    const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, d = mx - mn, h = rgbToHsl(r, g, b).h;
    return { h, s: Math.round(mx ? (d / mx) * 100 : 0), v: Math.round(mx * 100) };
};
export const hsvToRgb = (h: number, s: number, v: number) => {
    s /= 100; v /= 100;
    const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return { r: Math.round(f(5) * 255), g: Math.round(f(3) * 255), b: Math.round(f(1) * 255) };
};
// an item's type as an icon (the item list, the add buttons)
const TYPE_ICON: Record<ItemType, string> = { text: "type", rect: "square", ellipse: "circle", line: "minus", img: "image", icon: "smile", group: "group", row: "columns-3", col: "rows-3" };
// a short detail beside an item's name in the list
const detail = (it: Item): string => it.type === "text" ? `${it.font ?? "ui"} ${it.size ?? 15}` : it.type === "icon" ? `${it.size ?? 20}` : it.type === "img" ? it.fit ?? "cover"
    : it.type === "row" || it.type === "col" ? `${it.items?.length ?? 0} in it` : it.fill && typeof it.fill === "string" && !it.fill.includes("(") ? it.fill : "";
// a box's look, in short (a folded section's summary)
const lookOn = (o: { fill?: string; sw?: number }) => !!(o.fill && o.fill !== "none") || !!o.sw;
const lookHint = (o: { fill?: string; sw?: number; sides?: string; r?: number | number[] }) => {
    const f = o.fill && o.fill !== "none" ? (o.fill.includes("(") ? "custom fill" : o.fill) : "", line = o.sw ? `outline ${o.sw}${o.sides ? ` ${o.sides}` : ""}` : "";
    return [f, line].filter(Boolean).join(" · ") || "none";
};
const RESIZE: ItemType[] = ["img", "rect", "ellipse"];   // items with corner handles
interface AnchorOff { b: Block; it: Item; g: NonNullable<Item["g"]>; r: Box }
const GNAME: Record<string, string> = { tl: "top left", t: "top", tr: "top right", l: "left", c: "middle", r: "right", bl: "bottom left", b: "bottom", br: "bottom right" };
const tidy = (v: number) => Math.round(v * 2) / 2;   // half points: a 1 pt line's middle is on one
// a thin line's start and end, from its box as drawn
const lineEnds = (it: Item, r: { L: number; T: number; W: number; H: number }) => {
    const R = r.L + r.W, B = r.T + r.H;
    return lineDown(it) ? [{ x: r.L + r.W / 2, y: r.T }, { x: r.L + r.W / 2, y: B }] : [{ x: r.L, y: r.T + r.H / 2 }, { x: R, y: r.T + r.H / 2 }];
};
const HOLD = 300;   // ms held still inside a block before a drag draws an area of its items
const WIDE = 44;   // Fit width: the room at each side of the screen
const ZOOMMAX = 16, MAPMAX = 16;   // 1600 %, for a screen and for the map
// "1 item", "2 items"; a row, a column and a group named in words, so the three read apart in the Items list
const itemCount = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;
const KIND_NAME: Record<string, string> = { row: "Row", col: "Column", group: "Group" };
const TYPE_NAME: Record<ItemType, string> = { text: "Text", rect: "Rectangle", ellipse: "Circle", line: "Line", row: "Row", col: "Column", group: "Group", img: "Picture", icon: "Icon" };
const label = (it: Item) => (it.type === "text" ? (it.v ?? "").split("\n")[0].slice(0, 24) || "(empty text)" : it.type === "row" || it.type === "col" || it.type === "group" ? `${KIND_NAME[it.type]} · ${itemCount(it.items?.length ?? 0)}`
    : it.type === "img" ? (it.src ?? "").split(/[/?#]/).filter(Boolean).pop()?.slice(0, 24) || "picture" : it.type === "icon" ? it.name || "icon" : it.type === "ellipse" ? (isArc(it) ? "arc" : "circle") : it.type);
// the words the app's colours use in both places (the editor's Colours window, Settings → Screen colours)
export const LOOK_WORDS = {
    obsidian: "Your Obsidian theme's colours (and Settings → Vellum)",
    fresh: "New theme: any name, a copy of the colours shown",
};
// Obsidian's icon names (Lucide without its prefix, and any an app added), for the icon item's suggestions
let icons: string[] | null = null;
const iconNames = () => (icons ??= [...new Set(getIconIds().map((n) => n.replace(/^lucide-/, "")))].sort());

// the folder is in the vault (the adapter asked too: the vault's list may not be read yet while Obsidian puts windows back)
const folderThere = async (app: App, dir: string) => app.vault.getAbstractFileByPath(dir) instanceof TFolder || (await app.vault.adapter.exists(dir).catch(() => false));
// a folder doc's editor: the one already open, else read from the folder
let ref: { plugin: Plugin; host: () => VellumHost } | null = null;
async function folderEditor(dir: string): Promise<Editor | undefined> {
    if (!ref) return undefined;
    const ex = editors.get(`vellum:${dir}`); if (ex) return ex;
    const store = new FolderStore(ref.plugin.app, dir);
    return new Editor(ref.plugin, ref.host(), "", undefined, undefined, store, await store.load());
}
// open the editor on a folder of screens (its own window on a computer, the full screen on a phone); the folder is made on
// the first save
export function refreshLook() { if (ref) for (const ed of new Set([...editors.values(), ...live])) ed.relook(ref.host()); }
// Obsidian went light or dark: apps on "auto" switch theme
export function refreshAuto() { for (const ed of new Set([...editors.values(), ...live])) ed.lookAgain(); }
export async function openVellum(dir: string, page?: string): Promise<void> { (await folderEditor(dir))?.openWs(page); }

// host: the look (colours, fonts, block kinds); a function is read each time a block is drawn (settings may change)
export function registerVellum(plugin: Plugin, host: VellumHost | (() => VellumHost) = {}): void {
    ref = { plugin, host: () => (typeof host === "function" ? host() : host) };
    // a picture's vault path: the file's own address (it changes when the file does), else the path as the adapter has it
    const vault = plugin.app.vault;
    setPictureResolver((src) => { const path = normalizePath(src), f = vault.getAbstractFileByPath(path); return f instanceof TFile ? vault.getResourcePath(f) : vault.adapter.getResourcePath(path); });
    // collapse icons: Obsidian's own sidebar frame and divider, without its little lines (so both states are the same width)
    const frame = (x: number) => `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3H3C1.89543 3 1 3.89543 1 5V19C1 20.1046 1.89543 21 3 21H21C22.1046 21 23 20.1046 23 19V5C23 3.89543 22.1046 3 21 3Z"/><path d="M${x} 4V20"/></g>`;
    addIcon("vellum-side-left", frame(7));    // the line near the edge: the sidebar is folded in (a click opens it)
    addIcon("vellum-side-right", frame(17));
    plugin.registerView(VIEW, (leaf: WorkspaceLeaf) => new VellumWindow(leaf));
    plugin.registerView(HIST, (leaf: WorkspaceLeaf) => new HistoryWindow(leaf));
    // straight on the window, not registerDomEvent: Obsidian may let go of a plugin's listeners before the window unloads
    window.addEventListener("beforeunload", noteFocus);
    plugin.register(() => window.removeEventListener("beforeunload", noteFocus));
    plugin.registerMarkdownCodeBlockProcessor("vellum", async (source, el, ctx) => {
        const h = typeof host === "function" ? host() : host, name = srcOf(source) ? null : designIn(source), found = name ? h.design?.(name) : undefined, dir = srcOf(source) ?? found?.dir;
        if (name && !dir) { el.createDiv({ cls: "vl vl-card" }).createDiv({ cls: "vl-err", text: found?.error ?? `No design "${name}"` }); return; }
        if (!dir) { new Editor(plugin, h, source, el, ctx); return; }
        const store = new FolderStore(plugin.app, dir), fig = figOf(source) ?? undefined, known = fig && figDocs.get(dir);
        roomFor(el, source.trim(), fig?.map ? (fig.height ?? Math.round(Math.max(320, window.innerHeight * 0.7))) + (fig.bare ? 0 : 36) : 0);
        if (known) { void new Editor(plugin, h, source, el, ctx, store, { doc: known }, fig).outside(); return; }
        const read = await store.load(); if (fig) figDocs.set(dir, read.doc);
        new Editor(plugin, h, source, el, ctx, store, read, fig); if (!fig) roomOf.get(el)?.();
    });
    // a doc kept in a folder: changes made outside (the agent, a sync) are read again, a moment after the last one
    // A change that comes while our own save is being written is put off until that ends, then read (it is skipped
    // only if the folder is then as we wrote it). A picture used on a screen, anywhere in the vault: redrawn
    const due = new Map<Editor, number>(), pics = new Map<Editor, number>();
    const touched = (path: string) => {
        for (const ed of live) {
            const st = ed.store;
            if (st?.watches(path)) {
                window.clearTimeout(due.get(ed));
                due.set(ed, window.setTimeout(() => { due.delete(ed); void ed.outside(); }, Math.max(0, st.ownUntil - Date.now()) + 400));
            } else if (ed.uses(path)) {
                window.clearTimeout(pics.get(ed));
                pics.set(ed, window.setTimeout(() => { pics.delete(ed); ed.redraw(); }, 400));
            }
        }
    };
    const v = plugin.app.vault;
    for (const ev of ["create", "modify", "delete"] as const) plugin.registerEvent(v.on(ev as "modify", (f) => touched(f.path)));
    plugin.registerEvent(v.on("rename", (f, old) => { touched(f.path); touched(old); }));
    // Obsidian may miss a change (files written from elsewhere, many at once): each time a window of Obsidian gets the
    // focus or is shown again, every open design is compared with its folder on disk, and read again if they differ
    let last = 0;
    const check = () => { if (Date.now() - last < 1000) return; last = Date.now(); for (const ed of live) void ed.recheck(); };
    const watch = (win: Window) => {
        const shown = () => { if (win.document.visibilityState === "visible") check(); };
        win.addEventListener("focus", check); win.document.addEventListener("visibilitychange", shown);
        return () => { win.removeEventListener("focus", check); win.document.removeEventListener("visibilitychange", shown); };
    };
    plugin.register(watch(window));
    plugin.registerEvent(plugin.app.workspace.on("window-open", (w) => { const stop = watch(w.win); w.win.addEventListener("unload", stop, { once: true }); }));
}
// the last resort: every open design read again from its folder (where it is, what is chosen and unsaved work stay)
export async function readAgain(): Promise<number> {
    const l = [...live].filter((ed) => ed.store);
    for (const ed of l) await ed.outside();
    return new Set(l.map((ed) => ed.store!.dir)).size;
}

// an undo step's name in the history list: what changed between the design before it (a) and after it (b)
const parseSnap = (s: string) => JSON.parse(cutStep(s)[1]) as Doc;
function stepName(a: Doc, b: Doc, back: boolean, redo: boolean, marks: string[] = []): string {
    if (marks.length) {   // a mark alone: added, deleted, moved or changed
        const at = (d: Doc) => { for (const p of d.pages) { const m = p.marks?.find((x) => marks.includes(x.id)); if (m) return m; } return undefined; };
        const x = at(a), y = at(b), name = ({ note: "a note", area: "an area", line: "a guide line" } as const)[(y ?? x)?.kind ?? "note"];
        return `${!x ? "Add" : !y ? "Delete" : x.text === y.text && x.color === y.color ? "Move" : "Edit"} ${name}`;
    }
    if (back) {   // a delete of a colour or a theme: undone, it comes back
        const what = Object.keys(b.themes ?? {}).length < Object.keys(a.themes ?? {}).length ? "a theme" : "a colour";
        return `${redo ? "Delete" : "Bring back"} ${what}`;
    }
    const pa = new Map(a.pages.map((p) => [p.id, p])), pb = new Map(b.pages.map((p) => [p.id, p]));
    const added = b.pages.filter((p) => !pa.has(p.id)), gone = a.pages.filter((p) => !pb.has(p.id));
    if (added.length) return added.length === 1 ? `New screen ${added[0].name}` : `${added.length} new screens`;
    if (gone.length) return gone.length === 1 ? `Delete screen ${gone[0].name}` : `Delete ${gone.length} screens`;
    const changed = b.pages.filter((p) => JSON.stringify(p) !== JSON.stringify(pa.get(p.id)));
    if (!changed.length) return a.pages.map((p) => p.id).join() !== b.pages.map((p) => p.id).join() ? "Screens reordered" : "Design settings";
    if (changed.length > 1) return `${changed.length} screens changed`;
    const q = changed[0], p = pa.get(q.id)!;
    if (p.name !== q.name) return `Rename ${p.name} to ${q.name}`;
    const all = (pg: Page) => new Map([...pg.blocks, ...(pg.land ?? [])].map((x) => [x.id, x]));
    const ba = all(p), bb = all(q), on = (t: string) => `${q.name}: ${t}`;
    const bAdd = [...bb.values()].filter((x) => !ba.has(x.id)), bGone = [...ba.values()].filter((x) => !bb.has(x.id));
    const bCh = [...bb.values()].filter((x) => ba.has(x.id) && JSON.stringify(x) !== JSON.stringify(ba.get(x.id)));
    if (bAdd.length) return on(bAdd.length === 1 ? `new ${bAdd[0].name}` : `${bAdd.length} new blocks`);
    if (bGone.length) return on(bGone.length === 1 ? `delete ${bGone[0].name}` : `delete ${bGone.length} blocks`);
    if (bCh.length > 1) return on(`${bCh.length} blocks changed`);
    if (bCh.length === 1) {
        const y = bCh[0], x = ba.get(y.id)!, rest = (k: Block) => JSON.stringify({ ...k, x: 0, y: 0, w: 0, h: 0 });
        if (rest(x) === rest(y)) return on(`${x.w !== y.w || x.h !== y.h ? "resize" : "move"} ${y.name}`);
        if (x.name !== y.name) return on(`rename ${x.name} to ${y.name}`);
        return on(`edit ${y.name}`);
    }
    return on("screen settings");
}
// thin lines and outlines on whole device pixels, where the screen is scaled with a transform (no standard CSS zoom: see
// scaleTo; with it the browser snaps every edge itself, and a translate here would stop that). The screen is drawn at its own size and scaled (zoom × the monitor's
// pixel ratio), so a 1 pt line can start part way into a device pixel and be smudged over two: equal lines then look
// unequal. Every block (its frame sits on its edges), and each item that is thin (1.5 pt or less across) or has its own
// outline, is moved (by under half a device pixel) so its edges sit on whole device pixels; its size (a thin item's thin
// side) and its outline are rounded the same way, never under one device pixel. Blocks first: their items are measured
// where the blocks ended up
// With CSS zoom (move false) the browser already puts each edge on a whole pixel, rounding top and bottom apart, so a
// line 2.5 device pixels thick drew 2 or 3 rows by where it sat: then only the thin items' size (and outlines) are
// rounded, nothing is moved (a translate would stop the browser's own snapping)
function crisp(scr: HTMLElement, z: number, move = true) {
    if (!scr.isConnected || z <= 0) return;
    const dpr = scr.win.devicePixelRatio || 1, u = z * dpr;   // device pixels per screen point
    const dev = (v: number) => Math.max(1, Math.round(v * u)) / u;   // a size in points, rounded to whole device pixels
    const own = (el: HTMLElement) => /inset 0 0 0 [\d.]+px/.test(el.style.getPropertyValue("--vl-own")) || !!el.style.borderWidth;
    for (const sel of move ? [".vl-block", ".vl-it"] : [".vl-it"]) {
        const els = [...scr.querySelectorAll<HTMLElement>(sel)].filter((el) => !el.closest(".vl-past, .is-turned"));   // a turned item's edges have no whole pixels to keep to
        for (const el of els) el.setCssStyles({ translate: "" });
        const plan = els.map((el) => {
            const r = el.getBoundingClientRect(), w = r.width / z, h = r.height / z, thinW = w <= 1.5, thinH = h <= 1.5;
            return { el, r, w, h, thinW, thinH, out: (move && sel === ".vl-block") || own(el) };
        }).filter((x) => x.r.width > 0 && x.r.height > 0 && (x.thinW || x.thinH || x.out));
        // sizes first (one held by its bottom or right edge moves with its size), then measured again for its place
        for (const { el, w, h, thinW, thinH, out } of plan) {
            // its size: only one set in points (not a fill or a hug), else its neighbours would move
            if ((thinW || out) && el.style.width.endsWith("px")) el.setCssStyles({ width: `${dev(w)}px` });
            if ((thinH || out) && el.style.height.endsWith("px")) el.setCssStyles({ height: `${dev(h)}px` });
        }
        const at = plan.map((x) => x.el.getBoundingClientRect());   // all read, then all written: one layout
        for (const [i, { el, out }] of plan.entries()) {
            const r = at[i];
            const dx = (Math.round(r.left * dpr) - r.left * dpr) / u, dy = (Math.round(r.top * dpr) - r.top * dpr) / u;
            if (move) el.setCssStyles({ translate: `${dx}px ${dy}px` });
            if (!out) continue;
            const o = el.style.getPropertyValue("--vl-own"), m = /inset 0 0 0 ([\d.]+)px/.exec(o);
            if (m) el.style.setProperty("--vl-own", o.replace(m[0], `inset 0 0 0 ${dev(parseFloat(m[1]))}px`));
            const bw = parseFloat(el.style.borderWidth);
            if (bw > 0) el.setCssStyles({ borderWidth: `${dev(bw)}px` });
        }
    }
}
