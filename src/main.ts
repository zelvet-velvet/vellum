import { AbstractInputSuggest, addIcon, App, FuzzyMatch, FuzzySuggestModal, getIconIds, Menu, Modal, normalizePath, Notice, Plugin, PluginSettingTab, setIcon, TFile, TFolder, ToggleComponent } from "obsidian";
import { EDIT_DEFAULT, EditCfg, FIXED_KEYS, KEY_ACTIONS, comboOf, keyOf, keyText, setKeys, LOOK_WORDS, openVellum, readAgain, refreshAuto, registerVellum, setEdit, setSnap, SnapCfg, SNAP_DEFAULT, setMeasure, MeasureCfg, MEASURE_DEFAULT, STRIPES, hexOf, hsvToRgb, refreshLook, rgbToHsv } from "./editor";
import { getLocal, setLocal, useApp } from "./local";
import { coloursOfDoc, Doc, docColours, hasAuto } from "./model";
import { NewsModal, newsSince } from "./news";
import { BASE_THEME, EDITOR_THEMES, modeOf, pictureUrl, Theme, UI_COLORS } from "./render";
import { ungroupBlock } from "./flatten";
import { FolderStore, pageText, startOn, storeHooks } from "./store";
import { customDevice, deviceOf, DEVICES, SIZES } from "./devices";
import { refreshGuides, writeGuide, writeSkill } from "./guide";

// the mark (ribbon, the editor's tab): a sheet behind a phone with two blocks on its screen; 100 × 100, line icons
const ICON = `<g fill="none" stroke="currentColor" stroke-width="7.3" stroke-linecap="round" stroke-linejoin="round"><rect x="38" y="8" width="48" height="84" rx="11"/><path d="M38 28H20a6 6 0 0 0-6 6v46a6 6 0 0 0 6 6h18"/></g><rect x="50" y="24" width="24" height="10" rx="3" fill="currentColor"/><rect x="50" y="42" width="24" height="33" rx="4" fill="currentColor"/>`;

// Vellum: phone screens drawn and edited in a note (```vellum blocks). The look (named colours and fonts that items use)
// comes from the settings; by default it follows the Obsidian theme.
// home: the designs folder, one folder per design in it (one JSON file per screen); folder: the design used last, made on
// its first save; opens: what the ribbon button opens: "last" that one, "ask" the list, else a design's folder
// snap: how drags and resizes snap (to the grid, edges, middles, margins, other items)
// edit: number boxes (the arrows' step, hold-and-drag)
// ui: the editor's own colours that differ from Obsidian's (the rest follow it), the Obsidian chip of Editor theme;
// uiThemes: the editor's named themes (Ledgerline light and dark to start), uiTheme the one in use ("": Obsidian); colors: the phones' named colours
interface Settings { home: string; opens: string; folder: string; colors: Record<string, string>; ui: Record<string, string>; uiThemes: Record<string, Record<string, string>>; uiTheme: string; fonts: Record<string, string>; snap: SnapCfg; measure: MeasureCfg; edit: EditCfg; keys: Record<string, string>; news: boolean; seen?: string; themeKeys?: string[] }   // news: what's new after an update; seen: the version it was last shown for; themeKeys: the colours of Vellum's own themes the saved copies were offered
const DEFAULTS: Settings = { home: "Vellum", opens: "last", folder: "Vellum/My design", colors: { ...BASE_THEME.colors }, ui: {}, uiThemes: structuredClone(EDITOR_THEMES), uiTheme: "", fonts: { ...BASE_THEME.fonts }, snap: { ...SNAP_DEFAULT }, measure: { ...MEASURE_DEFAULT }, edit: { ...EDIT_DEFAULT }, keys: {}, news: true };

// the folder a path is in; none at the vault's root
const parentOf = (path: string) => { const i = path.lastIndexOf("/"); return i > 0 ? path.slice(0, i) : null; };

// the saved measure settings, only the ones there are now (older versions kept more)
// the editor theme in use: its name ("": Obsidian), its colours (the Obsidian chip's under a theme's own) and whether it
// is light or dark (none for Obsidian's: the editor is as Obsidian is)
const uiColoursOf = (s: Settings, name: string) => (name && s.uiThemes[name] ? { ...s.ui, ...s.uiThemes[name] } : s.ui);
const uiInUse = (s: Settings) => {
    const name = s.uiTheme in s.uiThemes ? s.uiTheme : "";
    const ui = uiColoursOf(s, name);
    return { name, ui, mode: name ? modeOf(ui) : undefined };
};
const measureOf = (m?: Partial<MeasureCfg>): MeasureCfg => {
    const o = { ...MEASURE_DEFAULT };
    for (const key of Object.keys(o) as (keyof MeasureCfg)[]) if (m?.[key] !== undefined) (o as Record<string, unknown>)[key] = m[key];
    return o;
};
export default class VellumPlugin extends Plugin {
    settings: Settings = structuredClone(DEFAULTS);
    async onload() {
        const saved = (await this.loadData()) as Partial<Settings> | null;
        this.settings = { home: saved?.home || (saved?.folder && parentOf(saved.folder)) || DEFAULTS.home, opens: saved?.opens || DEFAULTS.opens, folder: saved?.folder || DEFAULTS.folder, colors: { ...DEFAULTS.colors, ...saved?.colors }, ui: { ...saved?.ui }, uiThemes: saved?.uiThemes ? { ...saved.uiThemes } : structuredClone(EDITOR_THEMES), uiTheme: saved?.uiTheme ?? "", fonts: { ...DEFAULTS.fonts, ...saved?.fonts }, snap: { ...SNAP_DEFAULT, ...saved?.snap }, measure: measureOf(saved?.measure), edit: { ...EDIT_DEFAULT, ...saved?.edit }, keys: { ...saved?.keys }, news: saved?.news ?? true, seen: saved?.seen };
        // colours added to Vellum's own editor themes in an update (Mock, Changed, Edited) go into the saved copies once; one
        // taken out after that stays out
        const offered = new Set(saved?.themeKeys ?? (saved?.uiThemes ? Object.keys(EDITOR_THEMES.Light).filter((k) => !["mock", "changed", "edited"].includes(k)) : Object.keys(EDITOR_THEMES.Light)));
        let added = false;
        for (const [name, def] of Object.entries(EDITOR_THEMES)) {
            const t = this.settings.uiThemes[name]; if (!t) continue;
            for (const [k, v] of Object.entries(def)) if (!offered.has(k) && !(k in t)) { t[k] = v; added = true; }
        }
        this.settings.themeKeys = [...new Set(Object.values(EDITOR_THEMES).flatMap((d) => Object.keys(d)))];
        if (added || !saved?.themeKeys) void this.save();
        useApp(this.app);
        addIcon("vellum", ICON);
        registerVellum(this, () => { const t = uiInUse(this.settings); return { theme: this.theme(), ui: t.ui, mode: t.mode, onFolder: (dir) => { this.settings.folder = dir; void this.save(); }, design: (name) => this.design(name), newDesign: () => this.newDesign() }; });
        // Obsidian's theme changed: the screens' copies of its colours need its new values
        this.registerEvent(this.app.workspace.on("css-change", () => { if (this.settings.uiTheme || Object.keys(this.settings.ui).length) refreshLook(); else refreshAuto(); }));
        setSnap(this.settings.snap, () => { void this.save(); });
        setEdit(this.settings.edit);
        setMeasure(this.settings.measure);
        setKeys(this.settings.keys);
        // the editor straight on a design: no note or block needed
        this.addRibbonIcon("vellum", "Open Vellum", () => this.openScreens());
        this.addCommand({ id: "open", name: "Open the editor", callback: () => this.openScreens() });
        this.addCommand({ id: "new-design", name: "New design", callback: () => this.newDesign() });
        this.addCommand({ id: "open-design", name: "Open a design", callback: () => this.pickDesign() });
        this.addCommand({ id: "read-again", name: "Read the open designs again from their folders", callback: () => { void readAgain().then((n) => new Notice(n ? `Vellum: read ${n === 1 ? "the design" : `${n} designs`} again` : "Vellum: no design is open")); } });
        this.addCommand({ id: "open-folder", name: "Open a design from any folder", callback: () => new FolderPick(this.app, (f) => { this.settings.folder = f.path; void this.save().then(() => openVellum(f.path)); }).open() });
        this.addCommand({ id: "ungroup-folder", name: "Ungroup every row and column in a folder of screens", callback: () => new FolderPick(this.app, (f) => { void this.ungroupFolder(f.path); }).open() });
        // the guide for agents, written into the vault (no network): VELLUM.md beside the designs (by itself when a new
        // design is made in a folder that has none), or as a Claude Code skill
        storeHooks.newApp = async (dir) => { const up = parentOf(dir); if (up) await writeGuide(this.app, up, this.manifest.version); };
        this.addCommand({ id: "agent-guide", name: "Add the agent guide", callback: () => {
            const homes = this.vellumFolders();
            new FolderPick(this.app, (f) => { void this.addGuide(f.path); }, homes.length ? homes : undefined, "The folder that holds your designs (VELLUM.md goes in it)").open();
        } });
        this.addCommand({ id: "agent-skill", name: "Add the agent guide as a Claude Code skill", callback: () => { void writeSkill(this.app, this.manifest.version).then((p) => new Notice(`Vellum: the agent guide is in ${p}`), (e) => new Notice(`Vellum: could not write the skill (${String(e)})`)); } });
        this.addSettingTab(new VellumSettings(this.app, this));
        // after an update: what's new since the version last seen, once. A fresh install shows nothing; settings saved
        // before this existed (no version kept) were made by 0.8.3 or older
        this.app.workspace.onLayoutReady(() => {
            void refreshGuides(this.app, this.manifest.version);
            const now = this.manifest.version, seen = this.settings.seen ?? (saved ? "0.8.3" : now);
            if (seen === now && this.settings.seen === now) return;
            const news = newsSince(seen, now);
            this.settings.seen = now; void this.save();
            if (news.length && this.settings.news) new NewsModal(this.app, news, (on) => { this.settings.news = on; void this.save(); }).open();
        });
    }
    theme(): Theme { return { colors: { ...this.settings.colors }, fonts: { ...this.settings.fonts } }; }
    // a design by its name, for a block: in the designs folder, else the one of that name anywhere in the vault
    design(name: string): { dir?: string; error?: string } {
        const want = normalizePath(name), low = want.toLowerCase(), home = normalizePath(this.settings.home), all = this.appFolders().map((f) => f.path);
        const at = all.find((p) => p === `${home}/${want}`) ?? all.find((p) => p.toLowerCase() === `${home}/${want}`.toLowerCase()); if (at) return { dir: at };
        const same = all.filter((p) => p.split("/").pop()!.toLowerCase() === low);
        if (same.length === 1) return { dir: same[0] };
        if (same.length) return { error: `More than one design is called "${name}". Use one of these lines instead: ${same.map((p) => `src: ${p}`).join(", ")}` };
        const here = all.filter((p) => p.startsWith(`${home}/`)).map((p) => p.slice(home.length + 1));
        return { error: `No design "${name}" in ${home}. ${here.length ? `It has: ${here.sort((a, b) => a.localeCompare(b)).join(", ")}.` : "It has none yet."} For one in another folder: src: path/to/folder` };
    }
    // a new design in the designs folder: its name and device asked, the editor opened on it empty (its folder is made on the first save)
    newDesign() {
        new NewDesign(this.app, this.settings.home, (name, device) => { const dir = normalizePath(`${this.settings.home}/${name}`); startOn(dir, device); this.settings.folder = dir; void this.save().then(() => openVellum(dir)); }).open();
    }
    // the designs in a list: those in the designs folder first
    pickDesign() {
        const home = `${normalizePath(this.settings.home)}/`, all = this.appFolders().sort((a, b) => Number(b.path.startsWith(home)) - Number(a.path.startsWith(home)) || a.path.localeCompare(b.path));
        if (!all.length) { this.newDesign(); return; }
        new FolderPick(this.app, (f) => { this.settings.folder = f.path; void this.save().then(() => openVellum(f.path)); }, all, "Open a design", home).open();
    }
    // the ribbon button: as set (a design gone since: the one used last). When that one has no screens (an agent wrote them
    // somewhere else), the designs there are: one opens, several are offered. None anywhere: the editor, empty
    openScreens() {
        const has = (dir: string) => this.app.vault.getAbstractFileByPath(normalizePath(`${dir}/_doc.json`)) instanceof TFile;
        const use = (dir: string) => { this.settings.folder = dir; void this.save().then(() => openVellum(dir)); };
        const { opens } = this.settings;
        if (opens === "ask") { this.pickDesign(); return; }
        if (opens !== "last" && has(opens)) { void openVellum(opens); return; }
        if (has(this.settings.folder)) { void openVellum(this.settings.folder); return; }
        const found = this.appFolders();
        if (found.length === 1) { use(found[0].path); return; }
        if (found.length > 1) { this.pickDesign(); return; }
        void openVellum(this.settings.folder);
    }
    // the folders with a _doc.json in them: one per design
    appFolders(): TFolder[] { return this.app.vault.getFiles().filter((f) => f.name === "_doc.json").map((f) => f.parent).filter((f): f is TFolder => !!f && f.path !== "/"); }
    // the folders that hold designs (each one's parent; none at the vault's root): where VELLUM.md goes
    vellumFolders(): TFolder[] { return [...new Set(this.appFolders().map((f) => f.parent).filter((f): f is TFolder => !!f && f.path !== "/"))]; }
    async addGuide(dir: string) {
        try {
            const p = await writeGuide(this.app, dir, this.manifest.version);
            new Notice(p ? `Vellum: the agent guide is in ${p}. Point your agent to it once, e.g. in your AGENTS.md.` : `Vellum: ${dir} has a VELLUM.md of its own, left as it is`);
        }
        catch (e) { new Notice(`Vellum: could not write the guide (${String(e)})`); }
    }
    // every row and column on every screen of a folder taken apart, where they are drawn (an agent can call this:
    // app.plugins.plugins.vellum.ungroupFolder("path")). Only the screens that change are written, each in its own file
    async ungroupFolder(dir: string): Promise<{ screens: string[]; count: number }> {
        const store = new FolderStore(this.app, normalizePath(dir)), { doc, error } = await store.load();
        const out = { screens: [] as string[], count: 0 };
        for (const p of doc.pages) {
            let n = 0;
            for (const b of [...p.blocks, ...(p.land ?? [])]) n += ungroupBlock(this.theme(), activeDocument, b);
            const path = store.files.get(p.id), f = path ? this.app.vault.getAbstractFileByPath(path) : null;
            if (!n || !(f instanceof TFile)) continue;
            await this.app.vault.modify(f, pageText(p));
            out.screens.push(p.name); out.count += n;
        }
        new Notice(`Vellum: ${out.count} rows and columns taken apart on ${out.screens.length} screens` + (error ? `. ${error}` : ""));
        return out;
    }
    async save() { await this.saveData(this.settings); }
}

// The settings: five tabs, one shown at a time, each a few cards of rows. A row: an icon, its name, a few words, its control;
// every control is as wide (.vls-ctl) and what it holds is centred. Fonts and measure's exact numbers open as a page of
// their own (sub), with a way back
const TABS = [["general", "General", "sliders-horizontal"], ["snapping", "Snapping & Measure", "magnet"], ["keys", "Keys", "keyboard"], ["screens", "Screen Colours", "palette"], ["editor", "Editor Theme", "paintbrush"]] as const;
type Tab = (typeof TABS)[number][0];
const TAB_KEY = "vellum:settab";   // the tab on show
const APP_KEY = "vellum:setapp";   // the app whose colours the Screen Colours tab shows (none: every app)
// Settings → Keys: the cards, by what the keys are for. Two side by side have as many rows, so both end level
const KEY_GROUPS: [string, string[]][] = [
    ["View", ["edit", "show", "map", "fit", "screens", "panel", "bars", "full"]],
    ["Editing", ["save", "undo", "redo", "duplicate", "reference", "all", "group", "ungroup"]],
    ["Screens", ["prev", "next", "history", "before"]],
    ["On The Design", ["note", "notes", "overlay", "measure"]],
];
// what a screen's colours are for, in words, beside the name a screen uses
const COLOUR_WORDS: Record<string, string> = { paper: "Background", tile: "Cards", text: "Text", dim: "Quiet Text", line: "Lines", accent: "Main Button", loud: "Warnings" };
const isPicture = (v: string) => /\.(svg|png|jpe?g|webp|gif)$/i.test(v) && !/^[a-z]+:/i.test(v);
// a Lucide icon by its name, or a picture in the vault by its path
const drawIcon = (el: HTMLElement, v: string) => {
    el.empty();
    if (isPicture(v)) { el.createEl("img", { attr: { src: pictureUrl(v), alt: "" } }); return; }
    setIcon(el, v); if (!el.querySelector("svg")) el.setText("?");
};
class VellumSettings extends PluginSettingTab {
    constructor(app: App, readonly plugin: VellumPlugin) { super(app, plugin); }
    save() { void this.plugin.save(); }
    // a card: its heading above it (none: the card alone), then its rows
    card(c: HTMLElement, title = ""): HTMLElement {
        const sec = c.createDiv({ cls: "vls-sec" });
        if (title) sec.createDiv({ cls: "vls-sech", text: title });
        return sec.createDiv({ cls: "vls-box" });
    }
    tab(): Tab {
        let t: string | null = null;
        try { t = getLocal(TAB_KEY); } catch { /* */ }
        if (t === "colours") t = "screens";   // before the colours had two tabs
        if (t === "fonts") t = "general";
        if (t === "measure") t = "snapping";   // one tab since 0.15
        return TABS.find(([k]) => k === t)?.[0] ?? "general";
    }
    // the row of tabs; arrow keys move between them
    tabBar(c: HTMLElement, on: Tab) {
        // above the tab's own scrolling part (display): the tabs stay in view and the scrollbar starts under them
        const bar = c.createDiv({ cls: "vls-tabs", attr: { role: "tablist" } });
        const pick = (k: Tab) => { this.sub = ""; try { setLocal(TAB_KEY, k); } catch { /* */ } this.display(); this.containerEl.querySelector<HTMLElement>(".vls-tab.is-on")?.focus(); };
        TABS.forEach(([k, name, icon], i) => {
            const b = bar.createEl("button", { cls: "vls-tab" + (k === on ? " is-on" : ""), attr: { role: "tab", "aria-selected": String(k === on), tabindex: k === on ? "0" : "-1" } });
            setIcon(b.createSpan({ cls: "vls-tabi" }), icon); b.createSpan({ cls: "vls-tabt", text: name, attr: { "data-t": name } });
            b.addEventListener("click", () => { if (k !== on || this.sub) pick(k); });
            b.addEventListener("keydown", (e) => {
                const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (d) { e.preventDefault(); pick(TABS[(i + d + TABS.length) % TABS.length][0]); }
            });
        });
    }
    names = 0;
    // a control named by its row (for a screen reader; an aria-label would also pop up as a tip that repeats the name)
    by<E extends HTMLElement>(el: E, ctl: HTMLElement): E { const id = ctl.parentElement?.querySelector(".vls-name > span")?.id; if (id) el.setAttr("aria-labelledby", id); return el; }
    // a row: an icon, its name, a few words (the whole story on hover: tip), its control
    row(parent: HTMLElement, name: string, desc = "", icon = "", tip = ""): HTMLElement {
        const r = parent.createDiv({ cls: "vls-row" + (desc ? "" : " is-bare") });
        const ic = r.createDiv({ cls: "vls-ricon" }); if (icon) setIcon(ic, icon);
        const l = r.createDiv({ cls: "vls-label" });
        const n = l.createDiv({ cls: "vls-name" }).createSpan({ text: name, attr: { id: `vls-n${++this.names}` } });
        if (tip) n.setAttr("aria-label", tip);
        l.createDiv({ cls: "vls-desc", text: desc });
        return r.createDiv({ cls: "vls-ctl" });
    }
    input(parent: HTMLElement, value: string, set: (v: string) => void, o: { cls?: string; placeholder?: string; label?: string } = {}) {
        const i = parent.createEl("input", { cls: "vls-input" + (o.cls ? " " + o.cls : ""), attr: { type: "text", placeholder: o.placeholder ?? "", spellcheck: "false", ...(o.label ? { "aria-label": o.label } : {}) } });
        if (parent.hasClass("vls-ctl")) this.by(i, parent);
        i.value = value;
        i.addEventListener("input", () => set(i.value));
        return i;
    }
    // a number and its unit, in the middle of one box. empty: what it shows with no number ("Auto")
    num(ctl: HTMLElement, value: number | "", unit: string, set: (n: number) => void, o: { min: number; max: number; whole?: boolean; empty?: string }) {
        const box = ctl.createDiv({ cls: "vls-num" }), i = box.createEl("input", { attr: { type: "number", min: String(o.min), max: String(o.max), placeholder: o.empty ?? "" } }), u = box.createSpan({ text: unit });
        i.value = String(value);
        this.by(i, ctl);
        const fit = () => { i.setCssStyles({ width: `${Math.max(2, (i.value || (o.empty ?? "")).length) + 0.5}ch` }); u.toggleVisibility(!!i.value); };
        i.addEventListener("input", () => {
            fit();
            const n = o.whole === false ? Number(i.value) : Math.round(Number(i.value)), ok = i.value === "" ? o.empty !== undefined : n >= o.min && n <= o.max;
            box.toggleClass("is-bad", !ok);
            if (ok) set(i.value === "" ? 0 : n);
        });
        box.addEventListener("pointerdown", (e) => { if (e.target !== i) { e.preventDefault(); i.focus(); } });
        fit();
    }
    // a slider and its value beside it
    range(ctl: HTMLElement, value: number, unit: string, set: (n: number) => void, min: number, max: number, step = 1) {
        const box = ctl.createDiv({ cls: "vls-range" }), i = box.createEl("input", { cls: "slider", attr: { type: "range", min: String(min), max: String(max), step: String(step) } }), v = box.createSpan();
        i.value = String(value);
        this.by(i, ctl);
        const show = () => { v.setText(`${i.value} ${unit}`); i.setCssProps({ "--slider-fill-ratio": String((Number(i.value) - min) / (max - min)) }); }; show();
        i.addEventListener("input", () => { show(); set(Number(i.value)); });
    }
    // a bar of options, one chosen; returns a redraw of which (a change made elsewhere: maybe none)
    options<T extends string>(ctl: HTMLElement, list: [T, string][], get: () => T, set: (v: T) => void) {
        const bar = this.by(ctl.createDiv({ cls: "vl-opts", attr: { role: "group" } }), ctl);
        const lit = () => bs.forEach((b, i) => { const on = list[i][0] === get(); b.toggleClass("is-on", on); b.setAttr("aria-pressed", String(on)); });
        const bs = list.map(([v, text]) => {
            const b = bar.createEl("button", { text, attr: { type: "button" } });
            b.addEventListener("click", () => { set(v); lit(); });
            return b;
        });
        lit();
        return lit;
    }
    toggle(ctl: HTMLElement, on: boolean, set: (v: boolean) => void) {
        this.by(new ToggleComponent(ctl).setValue(on).onChange(set).toggleEl, ctl);
    }
    // a row that opens a page of its own, its value on the button
    opens(ctl: HTMLElement, value: string, sub: "fonts" | "measure") {
        const b = this.by(ctl.createEl("button", { cls: "vls-go" }), ctl);
        b.createSpan({ text: value }); setIcon(b.createSpan({ cls: "vls-goi" }), "chevron-right");
        b.addEventListener("click", () => { this.sub = sub; this.display(); });
    }
    // a picture chosen among a few (one set to something else takes the last place), and ⋯ for every icon and the vault's pictures
    icons(ctl: HTMLElement, few: string[], get: () => string, set: (v: string) => void) {
        const box = this.by(ctl.createDiv({ cls: "vls-icons", attr: { role: "group" } }), ctl);
        const draw = () => {
            box.empty();
            const now = get(), list = few.includes(now) ? few : [...few.slice(0, -1), now];
            for (const v of list) {
                const b = box.createEl("button", { cls: v === now ? "is-on" : "", attr: { "aria-label": v, "aria-pressed": String(v === now) } });
                drawIcon(b, v);
                b.addEventListener("click", () => { set(v); draw(); });
            }
            const more = box.createEl("button", { attr: { "aria-label": "Every icon, and the pictures in this vault" } }); setIcon(more, "ellipsis");
            more.addEventListener("click", () => new IconPick(this.app, (v) => { set(v); draw(); }).open());
        };
        draw();
    }
    // the editor's keys: a click on one, then the new key (Esc: as it was); ↺ back to its default. The keys that can't be
    // changed are listed under them, so every key is in one place. The field finds a row by its name, words or key
    keyFind = "";
    keys(c: HTMLElement) {
        const s = this.plugin.settings;
        const fixed = ["Escape", "Delete", "Backspace", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Shift+ArrowLeft", "Shift+ArrowRight", "Shift+ArrowUp", "Shift+ArrowDown", "Mod+Y"];
        const top = c.createDiv({ cls: "vls-keytop" }), find = top.createDiv({ cls: "vls-find" });
        setIcon(find.createSpan(), "search");
        const q = this.input(find, this.keyFind, (v) => { this.keyFind = v; filter(); }, { placeholder: "Find a key or what it does", label: "Find a key" });
        const tip = top.createDiv({ cls: "vls-keytip" }); setIcon(tip.createSpan(), "mouse-pointer-click"); tip.createSpan({ text: "Click a key, then press the new one" });
        const grid = c.createDiv({ cls: "vls-keygrid" }), rows: { el: HTMLElement; sec: HTMLElement; words: string }[] = [];
        const spaced = (k: string) => keyText(k).replace(/(.)\+(?=.)/g, "$1 + ");
        const add = (box: HTMLElement, name: string, icon: string, desc: string, key: string) => {
            const ctl = this.row(box, name, "", icon, desc.replace(/\bMod\b/g, keyText("Mod")));
            rows.push({ el: ctl.parentElement!, sec: box.parentElement!, words: `${name} ${desc} ${keyText(key)} ${spaced(key)}`.toLowerCase() });
            return ctl;
        };
        for (const [title, ids] of KEY_GROUPS) {
            const box = this.card(grid, title);
            for (const a of ids.map((id) => KEY_ACTIONS.find((k) => k.id === id)).filter((k) => !!k)) {
                const ctl = add(box, a.name, a.icon, a.desc, keyOf(a.id));
                if (s.keys[a.id]) {
                    const r = ctl.createEl("button", { cls: "vls-keyback", attr: { "aria-label": `Back to ${keyText(a.key)}` } }); setIcon(r, "rotate-ccw");
                    r.addEventListener("click", () => { delete s.keys[a.id]; this.save(); this.display(); });
                }
                const b = ctl.createEl("button", { cls: "vls-key", text: spaced(keyOf(a.id)), attr: { "aria-label": `${a.name}: click, then press the new key` } });
                const stop = () => { b.removeClass("is-rec"); b.setText(spaced(keyOf(a.id))); b.removeEventListener("keydown", rec, true); };
                const rec = (e: KeyboardEvent) => {
                    e.preventDefault(); e.stopPropagation();
                    if (e.key === "Escape") { stop(); return; }
                    const k = comboOf(e); if (!k) return;
                    const other = KEY_ACTIONS.find((o) => o.id !== a.id && keyOf(o.id) === k);
                    if (other) { new Notice(`Vellum: ${keyText(k)} is already ${other.name}`); return; }
                    if (fixed.includes(k)) { new Notice(`Vellum: ${keyText(k)} can't be changed`); return; }
                    if (k === a.key) delete s.keys[a.id]; else s.keys[a.id] = k;
                    this.save(); this.display();
                };
                b.addEventListener("click", () => { if (b.hasClass("is-rec")) return; b.addClass("is-rec"); b.setText("Press a key"); b.addEventListener("keydown", rec, true); });
                b.addEventListener("blur", stop);
            }
        }
        const half = Math.ceil(FIXED_KEYS.length / 2);
        for (const part of [FIXED_KEYS.slice(0, half), FIXED_KEYS.slice(half)]) {
            const box = this.card(grid, part[0] === FIXED_KEYS[0] ? "Fixed Keys" : "\u00a0");
            for (const [k, name, icon, desc] of part) add(box, name, icon, desc, k).createSpan({ cls: "vls-key is-fixed", text: spaced(k) });
        }
        const none = c.createDiv({ cls: "vls-none", text: "No key or action like that." });
        const filter = () => {
            const w = q.value.trim().toLowerCase();
            for (const r of rows) r.el.toggle(r.words.includes(w));
            for (const sec of new Set(rows.map((r) => r.sec))) sec.toggle(rows.some((r) => r.sec === sec && r.words.includes(w)));
            none.toggle(!rows.some((r) => r.words.includes(w)));
        };
        filter();
    }
    // saved and shown a moment after the last change (a drag in the colour picker makes many)
    lookT = 0;
    queueLook() { window.clearTimeout(this.lookT); this.lookT = window.setTimeout(() => { this.save(); refreshLook(); }, 120); }
    // closed: the next time it opens on General (a tab chosen lasts while the settings are open)
    hide() { this.pickerOff?.(); this.uiDrafts.clear(); this.sub = ""; this.keyFind = ""; this.lookBack = null; try { setLocal(TAB_KEY, "general"); } catch { /* */ } super.hide(); }
    sub: "" | "fonts" | "measure" = "";   // a page of a tab's own, open instead of the tab
    syncs: (() => void)[] = [];
    // a list of colours: a tile (Vellum's picker), the name, the value ("Obsidian" while it follows), a way back. Follow Obsidian
    // sets the list back, with an undo; rules: pairs [text, background, least contrast, name] that warn on the text's row
    // from: where a colour comes from while it is not set ("Obsidian", or "the settings" for an app's own)
    swatches(body: HTMLElement, blurb: string, pages: [string, [string, Swatch[]][]][], rules: [string, string, number, string][], changed: () => void, demo: HTMLElement, from = "Obsidian", followAll = true) {
        const bar = body.createDiv({ cls: "vls-colbar" }), msg = bar.createSpan({ text: blurb });
        const undo = bar.createEl("button", { text: "Undo" }); undo.hide();
        const follow = bar.createEl("button", { cls: "vls-follow", attr: { "aria-label": `Every colour back to ${from}` } });
        setIcon(follow.createSpan({ cls: "vls-tabi" }), "rotate-ccw"); follow.createSpan({ text: `Follow ${from}` });
        const sum = body.closest(".vls-card")?.querySelector(".vls-sum");
        const rows = new Map<string, { e: Swatch; chip: HTMLElement; paint: () => void; warn: HTMLElement; field: HTMLElement }>();
        // pages of colours, ‹ › between them (one page: no arrows)
        const all = pages.flatMap((p) => p[1].flatMap((g) => g[1]));
        const pager = pages.length > 1 ? body.createDiv({ cls: "vls-pager" }) : null;
        const holder = body.createDiv({ cls: "vls-pages" + (pager ? " is-paged" : "") }), boxes: HTMLElement[] = [];
        for (const [page, groups] of pages) {
        const wrap = holder.createDiv({ cls: "vls-groups" }); boxes.push(wrap);
        for (const [title, list] of groups) {
            const g = wrap.createDiv({ cls: "vls-group" });
            if (title && title !== page) g.createDiv({ cls: "vls-grp", text: title });
            for (const e of list) {
                // the name (and what it colours) on the left; one field on the right: the colour, its value, the way back
                const r = g.createDiv({ cls: "vls-colour" });
                const n = r.createDiv({ cls: "vls-cname" });
                n.createDiv({ cls: "vls-cn", text: e.name });
                if (e.desc) n.createDiv({ cls: "vls-cdesc", text: e.desc });
                const warn = n.createDiv({ cls: "vls-cwarn" });
                const field = r.createDiv({ cls: "vls-cf" });
                const sw = field.createEl("button", { cls: "vls-chip", attr: { "aria-label": `Pick ${e.name}` } }), chip = sw.createSpan();
                const val = field.createEl("input", { cls: "vls-cv", attr: { type: "text", spellcheck: "false", placeholder: from === "Obsidian" ? "Obsidian" : "Settings", "aria-label": `${e.name} value` } });
                const back = field.createEl("button", { cls: "vls-cb", attr: { "aria-label": e.drop ? `Remove ${e.name}` : `Back to ${from}` } });
                setIcon(back, e.drop ? "x" : "rotate-ccw");
                const shown = (v?: string) => (v && v.startsWith("#") ? v.toUpperCase() : v ?? "");
                const paint = () => {
                    const v = e.get();
                    chip.style.background = v ?? e.follow ?? "transparent";
                    if (val.ownerDocument.activeElement !== val) val.value = shown(v);
                    back.toggleVisibility(!!(v || e.drop));
                    field.toggleClass("is-custom", !!v);
                };
                rows.set(e.key, { e, chip, paint, warn, field });
                sw.addEventListener("click", () => this.picker(field, chip, (h) => { e.set(h); changed(); }));
                back.addEventListener("click", () => { if (e.drop) { e.drop(); this.queueLook(); this.display(); } else { e.set(undefined); changed(); } });
                val.addEventListener("keydown", (k) => { if (k.key === "Enter") val.blur(); });
                val.addEventListener("change", () => {
                    const v = val.value.trim();
                    if (v && !CSS.supports("color", v)) { field.addClass("is-bad"); return; }
                    field.removeClass("is-bad");
                    if (v) e.set(v); else e.set(undefined);
                    changed();
                });
                // outline where the colour is used; a hover colour also puts its element in that state (data-state)
                const lit = (on: boolean) => {
                    demo.querySelectorAll(`[data-use~="${e.key}"]`).forEach((d) => d.toggleClass("is-lit", on));
                    demo.querySelectorAll(`[data-state~="${e.key}"]`).forEach((d) => d.toggleClass("is-state", on));
                };
                r.addEventListener("mouseenter", () => lit(true)); r.addEventListener("mouseleave", () => lit(false));
            }
        }
        }
        if (pager) this.pager(pager, pages.map((p) => p[0]), boxes);
        this.syncs.push(() => {
            for (const r of rows.values()) r.paint();
            for (const r of rows.values()) {
                let text = "";
                for (const [fg, bg, least, on] of rules) {
                    const b = rows.get(bg);
                    if (fg !== r.e.key || !b || !(r.e.get() || b.e.get())) continue;
                    const x = solid(r.chip), y = solid(b.chip);
                    if (x && y && contrast(x, y) < least) { text = on; break; }
                }
                r.warn.setText(text ? "Hard to read" : ""); if (text) r.warn.setAttr("aria-label", `Hard to read on ${text}`); r.field.toggleClass("is-warn", !!text);
            }
            const n = all.filter((e) => !e.drop && e.get()).length;
            sum?.setText(n ? `${n} changed` : `Following ${from}`);
            follow.toggle(followAll && n > 0);   // nothing changed: nothing to take back
        });
        let timer = 0;
        const calm = () => { window.clearTimeout(timer); msg.setText(blurb); undo.hide(); };
        follow.addEventListener("click", () => {
            const before = all.filter((e) => !e.drop).map((e) => [e, e.get()] as const);
            for (const [e] of before) e.set(undefined);
            changed();
            msg.setText(`Now following ${from}`); undo.show();
            undo.onclick = () => { for (const [e, v] of before) e.set(v); calm(); changed(); };
            window.clearTimeout(timer); timer = window.setTimeout(calm, 7000);
        });
        this.syncs[this.syncs.length - 1]();
    }
    // ‹ the page's name and a dot for each page ›; the arrow keys too. The page is kept while the settings are open
    colourPages: Record<string, number> = {};   // each card's page, by its pages' names
    pager(el: HTMLElement, titles: string[], boxes: HTMLElement[]) {
        const n = titles.length, key = titles.slice(0, 3).join("|");
        let at = this.colourPages[key] ?? 0;
        const prev = el.createEl("button", { cls: "vls-pgb", attr: { "aria-label": "Previous colours" } }); setIcon(prev, "chevron-left");
        const mid = el.createDiv({ cls: "vls-pgm" }), name = mid.createDiv({ cls: "vls-pgn" }), dots = mid.createDiv({ cls: "vls-pgd" });
        const next = el.createEl("button", { cls: "vls-pgb", attr: { "aria-label": "Next colours" } }); setIcon(next, "chevron-right");
        const go = (i: number) => {
            at = this.colourPages[key] = (i + n) % n;
            boxes.forEach((b, j) => b.toggle(j === at));
            name.setText(titles[at]);
            dots.querySelectorAll(".vls-dot").forEach((d, j) => d.toggleClass("is-on", j === at));
        };
        titles.forEach((t, i) => dots.createEl("button", { cls: "vls-dot", attr: { "aria-label": t } }).addEventListener("click", () => go(i)));
        prev.addEventListener("click", () => go(at - 1));
        next.addEventListener("click", () => go(at + 1));
        el.addEventListener("keydown", (k) => { if (k.key === "ArrowLeft" || k.key === "ArrowRight") { k.preventDefault(); go(at + (k.key === "ArrowLeft" ? -1 : 1)); } });
        go(Math.min(at, n - 1));
    }
    // Vellum's colour picker (the square, hue, opacity, the value), for a tile in the settings
    pickerOff: (() => void) | null = null;
    pickerAt: HTMLElement | null = null;
    picker(anchor: HTMLElement, from: HTMLElement, set: (v: string) => void) {   // from: what shows the colour now
        const again = this.pickerAt === anchor;
        this.pickerOff?.();
        if (again) return;
        const doc = anchor.doc, rgba = (css: string) => { const m = (css.match(/[\d.]+/g) ?? []).map(Number); return { r: m[0] ?? 128, g: m[1] ?? 128, b: m[2] ?? 128, a: m.length > 3 ? m[3] : 1 }; };
        const c = rgba(getComputedStyle(from).backgroundColor), hsv = rgbToHsv(c.r, c.g, c.b);
        const el = doc.body.createDiv({ cls: "vl-cpop vls-pop" });
        const sq = el.createDiv({ cls: "vl-csq" }), sqk = sq.createDiv({ cls: "vl-cknob" });
        const hue = el.createDiv({ cls: "vl-cstrip is-hue" }), huek = hue.createDiv({ cls: "vl-cknob" });
        const al = el.createDiv({ cls: "vl-cstrip is-alpha" }), alk = al.createDiv({ cls: "vl-cknob" });
        const hex = el.createEl("input", { attr: { type: "text", spellcheck: "false", "aria-label": "Hex or any CSS colour" } });
        const show = () => {
            const hueC = `hsl(${hsv.h}, 100%, 50%)`, solidC = `rgb(${c.r}, ${c.g}, ${c.b})`;
            sq.style.setProperty("--hue", hueC);
            sqk.style.left = `${hsv.s}%`; sqk.style.top = `${100 - hsv.v}%`; sqk.style.setProperty("--c", solidC);
            huek.style.left = `${(hsv.h / 360) * 100}%`; huek.style.setProperty("--c", hueC);
            al.style.setProperty("--c", solidC); alk.style.left = `${c.a * 100}%`; alk.style.setProperty("--c", hexOf(c));
            if (doc.activeElement !== hex) hex.value = hexOf(c);
        };
        const put = () => { set(hexOf(c)); show(); };
        const fromHsv = () => { Object.assign(c, hsvToRgb(hsv.h, hsv.s, hsv.v)); };
        const drag = (area: HTMLElement, at: (x: number, y: number) => void) => area.addEventListener("pointerdown", (e) => {
            e.preventDefault(); area.setPointerCapture(e.pointerId);
            const go = (m: PointerEvent) => { const r = area.getBoundingClientRect(); at(Math.min(1, Math.max(0, (m.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (m.clientY - r.top) / r.height))); put(); };
            go(e);
            const up = () => { area.removeEventListener("pointermove", go); area.removeEventListener("pointerup", up); area.removeEventListener("pointercancel", up); };
            area.addEventListener("pointermove", go); area.addEventListener("pointerup", up); area.addEventListener("pointercancel", up);
        });
        drag(sq, (x, y) => { hsv.s = Math.round(x * 100); hsv.v = Math.round((1 - y) * 100); fromHsv(); });
        drag(hue, (x) => { hsv.h = Math.round(x * 360); fromHsv(); });
        drag(al, (x) => { c.a = Math.round(x * 100) / 100; });
        hex.addEventListener("keydown", (k) => { if (k.key === "Enter") hex.blur(); });
        hex.addEventListener("change", () => {
            const v = hex.value.trim();
            if (!v || !CSS.supports("color", v)) { hex.addClass("is-bad"); return; }
            hex.removeClass("is-bad");
            el.setCssStyles({ color: v }); Object.assign(c, rgba(getComputedStyle(el).color)); el.setCssStyles({ color: "" });
            Object.assign(hsv, rgbToHsv(c.r, c.g, c.b));
            set(v); show();
        });
        show();
        const a = anchor.getBoundingClientRect(), win = doc.win;
        el.style.left = `${Math.max(8, Math.min(win.innerWidth - el.offsetWidth - 8, a.left))}px`;
        el.style.top = `${a.bottom + 6 + el.offsetHeight > win.innerHeight - 8 ? Math.max(8, a.top - el.offsetHeight - 6) : a.bottom + 6}px`;
        const outside = (e: Event) => { const t = e.target as Node; if (!el.contains(t) && !anchor.contains(t)) off(); };
        const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); off(); } };
        const off = () => { this.pickerOff = null; this.pickerAt = null; el.remove(); doc.removeEventListener("pointerdown", outside, true); doc.removeEventListener("keydown", esc, true); };
        this.pickerOff = off; this.pickerAt = anchor;
        doc.addEventListener("pointerdown", outside, true); doc.addEventListener("keydown", esc, true);
    }
    // a small phone in the screen colours. data-use: every colour that paints the element (its background, border or text),
    // so pointing at a colour's row outlines exactly what it colours
    demoPhone(parent: HTMLElement): HTMLElement {
        const d = parent.createDiv({ cls: "vlsd-solo" }), ph = div(d, "vlsd-phone is-area", "", "s-paper s-text");
        div(ph, "vlsd-title", "Menu", "s-text"); div(ph, "vlsd-d", "3 teas", "s-dim"); div(ph, "vlsd-line", "", "s-line");
        for (const [tea, price] of [["Green tea", "$4"], ["Oolong", "$5"]]) { const t = div(ph, "vlsd-t", tea, "s-tile s-text"); div(t, "vlsd-d", price, "s-dim"); }
        div(ph, "vlsd-loud", "Sold out today", "s-loud");
        div(ph, "vlsd-a", "Open the basket", "s-accent");
        return d;
    }
    // the previews: a small editor, and a phone. The row under the pointer outlines where its colour is used
    demo(parent: HTMLElement): HTMLElement {
        const d = parent.createDiv({ cls: "vls-demo" });
        const bar = div(d, "vlsd-bar is-area", "", "panels border"); bar.createSpan({ text: "Weekly plan", attr: { "data-use": "muted" } });
        const saves = div(bar, "vlsd-saves");
        div(saves, "vlsd-save", "Save", "accent onaccent accenth").setAttr("data-state", "accenth");
        const body = div(d, "vlsd-body");
        const rail = div(body, "vlsd-rail is-area", "", "panels border");
        div(rail, "vlsd-h", "Screens · 6", "faint");
        div(rail, "vlsd-r", "Home", "text"); div(rail, "vlsd-r is-sub", "Search", "muted"); div(rail, "vlsd-r is-on", "Plans", "accent"); div(rail, "vlsd-r is-sub is-mock", "Plans B · mock", "mock"); div(rail, "vlsd-r", "Detail", "hover text").setAttr("data-state", "hover"); div(rail, "vlsd-r is-sub is-changed", "Log · changed", "changed"); div(rail, "vlsd-r is-edited", "Goals · edited", "edited");
        // the device, at the rail's foot: a side area with a button in the panels' colour
        const foot = div(rail, "vlsd-rfoot is-area", "", "device border");
        div(foot, "vlsd-h", "Device", "faint");
        const dv = div(foot, "vlsd-dev", "", "panels border");
        dv.createSpan({ text: "iPhone 16", attr: { "data-use": "text" } }); dv.createSpan({ text: "Phone", attr: { "data-use": "muted" } });
        const stage = div(body, "vlsd-stage is-area", "", "side");
        // no phone on the stage: a screen's colours are the app's, not the editor's. What the editor draws there instead: the
        // screen's outline, a chosen block and its handle, a snap guide, a measured gap
        const frame = div(stage, "vlsd-frame", "", "border");
        div(frame, "vlsd-fg", "", "guide");
        div(div(frame, "vlsd-blk", "", "accent"), "vlsd-grip", "", "accent");
        div(frame, "vlsd-ms", "", "measure").createSpan({ text: "16" });
        const side = div(body, "vlsd-side is-area", "", "panels border");
        div(side, "vlsd-h", "Block", "faint");
        const label = (t: string) => { const f = div(side, ""); f.createSpan({ text: t, attr: { "data-use": "muted" } }); return f; };
        div(label("Name"), "vlsd-in", "Header", "field border text");
        div(label("Height"), "vlsd-in", "80", "field border borderh text").setAttr("data-state", "borderh");
        const seg = div(label("Status"), "vlsd-seg", "", "border");
        seg.createSpan({ cls: "is-on", text: "Real", attr: { "data-use": "accent onaccent" } }); seg.createSpan({ text: "Mock", attr: { "data-use": "muted" } });
        div(side, "vlsd-del", "Delete block", "red");
        return d;
    }
    paintDemo(d: HTMLElement, over?: Record<string, string>) {
        const s = this.plugin.settings, obsidian = getComputedStyle(d.doc.body), shown = this.uiShown(), draft = this.uiDrafts.get(shown), ui = draft ? (shown ? { ...s.ui, ...draft } : draft) : uiColoursOf(s, shown);
        for (const u of UI_COLORS) for (const name of u.vars) { if (ui[u.id]) d.style.setProperty(name, ui[u.id]); else d.style.removeProperty(name); }
        // the phone is in Obsidian's colours whatever the editor's are
        for (const name of Object.keys(DEFAULTS.colors)) d.style.setProperty(`--vls-${name}`, (over?.[name] ?? s.colors[name]).replace(/var\((--[\w-]+)[^)]*\)/g, (_, v: string) => obsidian.getPropertyValue(v).trim()));
    }
    // ---- Editor theme: Obsidian's colours (and changes to them), or a theme of the editor's own, as chips. A click on a chip
    // uses it and shows its colours under the preview
    uiPart: string | undefined;   // the chip shown (a theme's name; "" Obsidian): the one in use until another is clicked
    uiDrafts = new Map<string, Record<string, string>>();   // a chip's colours changed and not saved yet, by its name ("": Obsidian)
    uiShown() { const s = this.plugin.settings, p = this.uiPart ?? s.uiTheme; return p in s.uiThemes ? p : ""; }
    editorTheme(c: HTMLElement) {
        const s = this.plugin.settings, themes = s.uiThemes, names = Object.keys(themes), part = this.uiShown();
        const card = c.createDiv({ cls: "vls-card vls-studio is-editor" });
        const use = (k: string) => { s.uiTheme = k; this.uiPart = k; this.queueLook(); this.display(); };
        // the preview stays in view (on top, or on the left on a wide pane); the colours, by group, scroll on their own
        c.addClass("is-fill");
        const split = card.createDiv({ cls: "vls-edsplit" });
        const edPrev = split.createDiv({ cls: "vls-prev" }), edList = split.createDiv({ cls: "vls-list" });
        const edDemo = this.demo(edPrev);
        // changes are a draft (the preview shows it) until Save; Reset drops it. Unset colours of a theme: as the Obsidian chip
        const saved = () => (part ? themes[part] ?? {} : s.ui);
        const pal = (): Record<string, string> => { let d = this.uiDrafts.get(part); if (!d) this.uiDrafts.set(part, (d = { ...saved() })); return d; };
        let state = () => {};
        const changed = () => {
            const d = this.uiDrafts.get(part);
            if (d && JSON.stringify(Object.entries(d).sort()) === JSON.stringify(Object.entries(saved()).sort())) this.uiDrafts.delete(part);
            for (const f of this.syncs) f(); this.paintDemo(edDemo); state();
        };
        const groups = [...new Set(UI_COLORS.map((u) => u.group))].map((g): [string, Swatch[]] => [g, UI_COLORS.filter((u) => u.group === g).map((u) => ({
            key: u.id, name: u.name, follow: (part ? s.ui[u.id] : undefined) ?? u.follow ?? `var(${u.vars[0]})`,
            get: () => (this.uiDrafts.get(part) ?? saved())[u.id], set: (v) => { if (v) pal()[u.id] = v; else delete pal()[u.id]; },   // (reading starts no draft)
        }))]);
        const blurb = part ? "Unset ones: as the Obsidian chip." : "Point at one to see it.";
        this.swatches(edList, blurb, [["", groups]],
            [["text", "panels", 4.5, "Panels"], ["text", "field", 4.5, "Input boxes"], ["muted", "panels", 3, "Panels"], ["onaccent", "accent", 3, "Accent"]], changed, edDemo, "Obsidian", !part);
        const cb = edList.querySelector<HTMLElement>(".vls-colbar")!, msg = cb.firstElementChild as HTMLElement;
        // the themes under the preview, at the head of the row that says what the colours do
        cb.prepend(this.themeChips(cb, names, part, {
            tip: "Your Obsidian theme's colours, with any you change here",
            taken: (n) => n in themes,
            pick: use,
            rename: (n, to) => {
                s.uiThemes = Object.fromEntries(Object.entries(themes).map(([k, v]) => [k === n ? to : k, v]));
                if (s.uiTheme === n) s.uiTheme = to;
                const d = this.uiDrafts.get(n); if (d) { this.uiDrafts.delete(n); this.uiDrafts.set(to, d); }
                this.uiPart = to; this.queueLook(); this.display();
            },
            copy: (n, to) => { themes[to] = { ...themes[n] }; use(to); },
            drop: (n) => { delete themes[n]; this.uiDrafts.delete(n); if (s.uiTheme === n) s.uiTheme = ""; this.uiPart = undefined; this.queueLook(); this.display(); },
            // a new theme starts as the colours shown now
            add: (n) => { themes[n] = { ...uiColoursOf(s, part), ...this.uiDrafts.get(part) }; use(n); },
        }));
        const reset = cb.createEl("button", { text: "Reset", attr: { "aria-label": "Back to the colours last saved" } });
        const save = cb.createEl("button", { cls: "mod-cta", text: "Save" });
        state = () => { const on = this.uiDrafts.has(part); reset.toggle(on); save.toggle(on); if (on) msg.setText(part ? "Colours changed" : ""); else if (["", "Colours changed"].includes(msg.getText())) msg.setText(blurb); };   // (Obsidian's chip has Follow Obsidian there: no room for words)
        reset.addEventListener("click", () => { this.uiDrafts.delete(part); this.display(); });
        save.addEventListener("click", () => {
            const d = this.uiDrafts.get(part); if (!d) return;
            if (part) themes[part] = d; else s.ui = d;
            this.uiDrafts.delete(part); this.queueLook(); this.display();
        });
        state();
        this.paintDemo(edDemo);
    }
    // ---- Screen colours: every app's (the settings), or one app's own (its _doc.json: colors, themes, theme), chosen at the top
    appDir = getLocal(APP_KEY) ?? "";   // "": every app
    appData: { dir: string; meta: Record<string, unknown> } | null = null;
    appPart: string | undefined;        // the palette shown: a theme's name, "" the app's colours for every theme
    appT = 0;
    chipHid = 0;   // when a theme chip's menu last closed
    // Screen colours, in one view that fits the window: a bar (the app; its themes, the one it opens in), then its colours.
    // Every app: the settings' colours (what Obsidian's chip shows in every app). An app: its themes, in its _doc.json
    screenColours(c: HTMLElement) {
        const apps = this.plugin.appFolders().map((f) => f.path).sort((x, y) => x.localeCompare(y));
        if (this.appDir && !apps.includes(this.appDir)) this.appDir = "";
        const bar = c.createDiv({ cls: "vls-for" });
        setIcon(bar.createSpan({ cls: "vls-ricon" }), "layers"); bar.createSpan({ cls: "vls-forl", text: "Colours For" });
        const sel = bar.createEl("select", { cls: "dropdown", attr: { "aria-label": "Whose colours: every design's, or one design's themes" } });
        sel.createEl("option", { value: "", text: "Every design" });
        for (const a of apps) sel.createEl("option", { value: a, text: a.split("/").pop() || a, attr: { title: a } });
        sel.value = this.appDir;
        sel.addEventListener("change", () => { this.appDir = sel.value; this.appPart = undefined; try { setLocal(APP_KEY, this.appDir || null); } catch { /* */ } this.display(); });
        if (this.appDir && this.appData?.dir !== this.appDir) { c.createDiv({ cls: "vls-none", text: "Reading the design" }); void this.readApp(this.appDir); return; }
        const themes = c.createDiv({ cls: "vls-for is-themes" }), both = c.createDiv({ cls: "vls-look" }), demo = this.demoPhone(both.createDiv({ cls: "vls-lookp" })), co = both.createDiv({ cls: "vls-box" }), foot = c.createDiv({ cls: "vls-foot" });
        if (this.appDir) this.oneApp(bar, themes, co, demo, foot); else { themes.remove(); this.everyApp(bar, co, demo, foot); }
    }
    // a design's or the settings' colours: a row each (what it is for, the name screens use, its value; a click opens the
    // picker, ↺ takes it back), then one of the user's own
    colourRows(co: HTMLElement, list: Swatch[], changed: () => void, demo: HTMLElement) {
        const rows = new Map<string, { e: Swatch; chip: HTMLElement; paint: () => void; warn: HTMLElement }>();
        for (const e of list) {
            const word = COLOUR_WORDS[e.name], r = co.createDiv({ cls: "vls-crow" });
            const main = r.createEl("button", { cls: "vls-cmain", attr: { "aria-label": `Change ${word ?? e.name}` } });
            const chip = main.createSpan({ cls: "vls-chip" }).createSpan();
            main.createSpan({ cls: "vls-cword", text: word ?? e.name }); main.createSpan({ cls: "vls-cid", text: word ? e.name : "" });
            const warn = main.createSpan({ cls: "vls-cwarn" }), val = main.createSpan({ cls: "vls-cval" });
            const back = r.createEl("button", { cls: "vls-cb", attr: { "aria-label": e.drop ? `Remove ${e.name}` : "Back to Obsidian's" } }); setIcon(back, e.drop ? "x" : "rotate-ccw");
            const chev = r.createSpan({ cls: "vls-cchev" }); setIcon(chev, "chevron-right");
            const paint = () => {
                const v = e.get();
                chip.style.background = v ?? e.follow ?? "transparent";
                val.setText(!v ? "From Obsidian" : v.startsWith("#") ? v.toUpperCase() : v); val.toggleClass("is-own", !!v);
                back.toggle(!!(v || e.drop)); chev.toggle(!(v || e.drop));
            };
            rows.set(e.key, { e, chip, paint, warn });
            main.addEventListener("click", () => this.picker(main, chip, (h) => { e.set(h); changed(); }));
            back.addEventListener("click", () => { if (e.drop) { e.drop(); this.queueLook(); this.display(); } else { e.set(undefined); changed(); } });
            const lit = (on: boolean) => demo.querySelectorAll(`[data-use~="${e.key}"]`).forEach((d) => d.toggleClass("is-lit", on));
            r.addEventListener("mouseenter", () => lit(true)); r.addEventListener("mouseleave", () => lit(false));
        }
        const sync = () => {
            for (const r of rows.values()) { r.paint(); r.warn.setText(""); }
            const paper = rows.get("s-paper");
            for (const [key, least] of [["s-text", 4.5], ["s-dim", 3]] as const) {
                const r = rows.get(key); if (!r || !paper || !(r.e.get() || paper.e.get())) continue;
                const x = solid(r.chip), y = solid(paper.chip);
                if (x && y && contrast(x, y) < least) r.warn.setText("Hard to read");
            }
        };
        this.syncs.push(sync); sync();
    }
    // the last row of the list: a click makes it a field for the new colour's name
    addColour(co: HTMLElement, taken: (n: string) => boolean, add: (n: string) => void) {
        const b = co.createEl("button", { cls: "vls-cadd" }); setIcon(b.createSpan(), "plus"); b.createSpan({ text: "Add A Colour" });
        b.addEventListener("click", () => {
            const row = createDiv({ cls: "vls-cadd is-open" }), i = this.input(row, "", () => i.removeClass("is-bad"), { placeholder: "Its name, such as leaf", label: "The new colour's name" }), ok = row.createEl("button", { text: "Add" });
            b.replaceWith(row); i.focus();
            const go = () => { const n = i.value.trim(); if (!n || taken(n)) { i.addClass("is-bad"); i.focus(); return; } add(n); this.display(); };
            ok.addEventListener("click", go);
            i.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) go(); if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.display(); } });
        });
    }
    // Follow Obsidian: every colour of the list back, with an undo in the foot
    followAll(bar: HTMLElement, list: Swatch[], changed: () => void) {
        const b = bar.createEl("button", { cls: "vls-follow" }); setIcon(b.createSpan({ cls: "vls-tabi" }), "rotate-ccw"); b.createSpan({ text: "Follow Obsidian" });
        const mine = list.filter((e) => !e.drop), sync = () => { b.disabled = !mine.some((e) => e.get()); };
        b.addEventListener("click", () => {
            const was = mine.map((e) => [e, e.get()] as const);
            for (const e of mine) e.set(undefined);
            changed(); this.lookBack = { text: "Now following Obsidian.", undo: () => { for (const [e, v] of was) e.set(v); changed(); } }; this.display();
        });
        this.syncs.push(sync); sync();
    }
    lookBack: { text: string; undo: () => void } | null = null;   // the last thing put back at once, and how to undo it
    // the line under the colours: what to do, or what was just done with its Undo
    lookFoot(foot: HTMLElement, words: string) {
        const b = this.lookBack; this.lookBack = null;
        foot.createSpan({ text: b?.text ?? words });
        if (!b) return;
        const u = foot.createEl("button", { text: "Undo" });
        u.addEventListener("click", () => { b.undo(); this.display(); });
        this.syncs.push(() => u.remove());   // another change since: too late to undo this one
    }
    // colours (screens and editor) and fonts as Obsidian's. The editor's own themes are kept, and so is everything else
    resetLook(foot: HTMLElement) {
        const rb = foot.createEl("button", { cls: "mod-warning vls-follow is-end", attr: { "aria-label": "Screen colours, the editor's colours and fonts back to Obsidian's. Your editor themes are kept" } });
        setIcon(rb.createSpan({ cls: "vls-tabi" }), "rotate-ccw"); rb.createSpan({ text: "Reset Look" });
        rb.addEventListener("click", () => {
            const s = this.plugin.settings, was = structuredClone({ colors: s.colors, ui: s.ui, uiTheme: s.uiTheme, fonts: s.fonts });
            Object.assign(s, structuredClone({ colors: DEFAULTS.colors, ui: {}, uiTheme: "", fonts: DEFAULTS.fonts }));
            this.lookBack = { text: "Colours and fonts are Obsidian's again.", undo: () => { Object.assign(s, was); this.queueLook(); } };
            this.queueLook(); this.display();
        });
    }
    // the settings' screen colours: Obsidian's, unless changed here; every app shows them on its Obsidian chip
    everyApp(bar: HTMLElement, co: HTMLElement, demo: HTMLElement, foot: HTMLElement) {
        const s = this.plugin.settings;
        const changed = () => { for (const f of this.syncs) f(); this.paintDemo(demo); this.queueLook(); };
        const list: Swatch[] = this.screenOrder(Object.keys(s.colors)).map((name) => name in DEFAULTS.colors
            ? { key: `s-${name}`, name, follow: DEFAULTS.colors[name], get: () => (s.colors[name] === DEFAULTS.colors[name] ? undefined : s.colors[name]), set: (v) => { s.colors[name] = v ?? DEFAULTS.colors[name]; } }
            : { key: `s-${name}`, name, get: () => s.colors[name], set: (v) => { if (v) s.colors[name] = v; }, drop: () => { delete s.colors[name]; } });
        this.colourRows(co, list, changed, demo); this.followAll(bar, list, changed);
        this.addColour(co, (n) => n in s.colors, (n) => { s.colors[n] = "#888888"; this.queueLook(); });
        this.lookFoot(foot, "Click a colour to change it. Point at one to see where it is used."); this.resetLook(foot);
        this.paintDemo(demo);
    }
    // the base names in the order they read on a screen, then any others
    screenOrder(names: string[]) { const base = ["paper", "tile", "line", "text", "dim", "accent", "loud"]; return [...base.filter((n) => names.includes(n)), ...names.filter((n) => !base.includes(n))]; }
    async readApp(dir: string) {
        const f = this.app.vault.getAbstractFileByPath(normalizePath(`${dir}/_doc.json`));
        let meta: Record<string, unknown> = {};
        try { if (f instanceof TFile) meta = JSON.parse(await this.app.vault.read(f)) as Record<string, unknown>; }
        catch { new Notice(`Vellum: ${dir}/_doc.json could not be read (fix the JSON)`); this.appDir = ""; }
        if (this.appDir === dir) this.appData = { dir, meta };
        this.display();
    }
    // the app's colours as a doc (only colors, themes, theme), and back into its _doc.json a moment after the last change,
    // its other fields as they were (the screen order last)
    appDoc(): Doc { const d: Doc = { id: "", device: "", pages: [] }; coloursOfDoc(this.appData?.meta ?? {}, d); return d; }
    writeApp(d: Doc) {
        const a = this.appData; if (!a) return;
        if (d.colors && !Object.keys(d.colors).length) delete d.colors;
        const { colors: _c, themes: _t, theme: _n, order, ...rest } = a.meta;
        a.meta = { ...rest, ...(d.colors ? { colors: d.colors } : {}), ...(d.themes ? { themes: d.themes } : {}), ...(d.theme ? { theme: d.theme } : {}), ...(order !== undefined ? { order } : {}) };
        const text = JSON.stringify(a.meta, null, 2) + "\n", path = normalizePath(`${a.dir}/_doc.json`);
        window.clearTimeout(this.appT);
        this.appT = window.setTimeout(() => {
            const f = this.app.vault.getAbstractFileByPath(path);
            if (f instanceof TFile) void this.app.vault.modify(f, text); else new Notice(`Vellum: ${path} is gone; not written`);
        }, 300);
    }
    // a bar's theme chips: Obsidian, then each theme (a click on the one shown opens its menu: rename, copy, delete), + a new
    // one of any name. Shared by Screen colours (an app's themes) and Editor theme
    themeChips(bar: HTMLElement, names: string[], part: string, o: { tip: string; taken: (n: string) => boolean; pick: (key: string) => void; rename: (n: string, to: string) => void; copy: (n: string, to: string) => void; drop: (n: string) => void; add: (n: string) => void }) {
        const taken = (n: string) => !n || n === "Obsidian" || o.taken(n);
        const tg = bar.createDiv({ cls: "vls-sgrp is-themes" });
        tg.createSpan({ cls: "vls-slabel", text: "Theme" });
        const chips = tg.createDiv({ cls: "vls-chips" });
        // a chip turned into a field for a name: Enter or a click elsewhere keeps it, Esc puts it back
        const field = (at: HTMLElement, value: string, done: (v: string) => void) => {
            const i = createEl("input", { cls: "vls-chipin", attr: { type: "text", spellcheck: "false", placeholder: "Theme name" } });
            i.value = value; at.replaceWith(i); i.focus(); i.select();
            let over = false;
            const end = (keep: boolean) => {
                if (over) return; over = true;
                const v = i.value.trim();
                if (!keep || !v || v === value) { this.display(); return; }
                if (taken(v)) { new Notice(`Vellum: ${v} is taken`); this.display(); return; }
                done(v);
            };
            i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); end(true); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); } });
            i.addEventListener("blur", () => end(true));
        };
        const chip = (label: string, key: string) => {
            const b = chips.createEl("button", { cls: "vls-pill" + (part === key ? " is-on" : ""), text: label });
            if (key === "") b.setAttr("aria-label", o.tip);
            b.addEventListener("click", () => { if (part !== key) o.pick(key); });
            return b;
        };
        chip("Obsidian", "");
        for (const n of names) {
            const b = chip(n, n);
            if (part !== n) continue;
            // the theme shown: a click on it again opens its menu
            const chev = b.createSpan({ cls: "vls-pillx" }); setIcon(chev, "chevron-down"); b.setAttr("aria-label", `${n}: rename, copy or delete`);
            b.addEventListener("click", (e) => {
                e.stopPropagation();
                if (Date.now() - this.chipHid < 300) return;   // the press that closed it: a toggle, not open again
                const m = new Menu();
                setIcon(chev, "chevron-up"); b.addClass("is-open");
                m.onHide(() => { this.chipHid = Date.now(); setIcon(chev, "chevron-down"); b.removeClass("is-open"); });
                m.addItem((i) => i.setTitle("Rename").setIcon("pencil").onClick(() => field(b, n, (to) => o.rename(n, to))));
                m.addItem((i) => i.setTitle("Copy").setIcon("copy").onClick(() => { let c = `${n} copy`, k = 2; while (taken(c)) c = `${n} copy ${k++}`; o.copy(n, c); }));
                m.addItem((i) => i.setTitle("Delete").setIcon("trash-2").onClick(() => o.drop(n)));
                const r = b.getBoundingClientRect();
                m.showAtPosition({ x: r.left, y: r.bottom + 4 }, b.doc);
            });
        }
        const plus = chips.createEl("button", { cls: "vls-pill is-add", attr: { "aria-label": LOOK_WORDS.fresh } }); setIcon(plus, "plus");
        plus.addEventListener("click", () => field(plus, "", o.add));
        return tg;
    }
    // one app: its themes as chips in the bar (Obsidian: the colours of every app; ⋯ on the one shown renames, copies or
    // deletes it; + a new one of any name), the one it opens in, then the colours of the theme shown. The same parts as
    // the editor's Colours window
    oneApp(head: HTMLElement, bar: HTMLElement, co: HTMLElement, demo: HTMLElement, foot: HTMLElement) {
        const s = this.plugin.settings, d = this.appDoc(), themes = d.themes ?? {}, names = Object.keys(themes);
        if (this.appPart && !(this.appPart in themes)) this.appPart = undefined;
        const part = this.appPart ?? (d.theme && d.theme in themes ? d.theme : "");
        const save = (redraw = true) => { this.writeApp(d); if (redraw) this.display(); };
        // a new theme starts as the colours shown now, as hex
        const seed = () => {
            const o: Record<string, string> = {}, tmp = activeDocument.body.createDiv({ cls: "vlsd-solo" });
            this.paintDemo(tmp, docColours(d, part || undefined)); const cs = getComputedStyle(tmp);
            for (const n of Object.keys(DEFAULTS.colors)) { tmp.style.color = `var(--vls-${n})`; const m = (cs.color.match(/[\d.]+/g) ?? []).map(Number); o[n] = hexOf({ r: m[0] ?? 0, g: m[1] ?? 0, b: m[2] ?? 0, a: m.length > 3 ? m[3] : 1 }); }
            tmp.remove();
            return o;
        };
        this.themeChips(bar, names, part, {
            tip: LOOK_WORDS.obsidian,
            taken: (n) => n in themes || n === "auto",
            pick: (k) => { this.appPart = k; this.display(); },
            rename: (n, to) => {
                d.themes = Object.fromEntries(Object.entries(themes).map(([k, v]) => [k === n ? to : k, v]));
                if (d.theme === n) d.theme = to;
                this.appPart = to; save();
            },
            copy: (n, to) => { d.themes = { ...themes, [to]: { ...themes[n] } }; this.appPart = to; save(); },
            drop: (n) => {
                const rest = { ...themes }; delete rest[n];
                if (Object.keys(rest).length) d.themes = rest; else delete d.themes;
                if (d.theme === n || (d.theme === "auto" && !hasAuto(d)) || !d.themes) delete d.theme;
                this.appPart = undefined; save();
            },
            add: (n) => { d.themes = { ...themes, [n]: part ? { ...docColours(d, part) } : seed() }; this.appPart = n; save(); },
        });
        if (names.length) {
            const og = bar.createDiv({ cls: "vls-sgrp is-end" });
            og.createSpan({ cls: "vls-slabel", text: "Default" });
            const opens = og.createEl("select", { cls: "dropdown", attr: { "aria-label": "The theme the design opens in (its theme in _doc.json): the editor shows it first, an agent builds it as the default" } });
            opens.createEl("option", { value: "", text: "Obsidian" });
            if (hasAuto(d)) opens.createEl("option", { value: "auto", text: "Auto (light / dark)" });
            for (const n of names) opens.createEl("option", { value: n, text: n });
            opens.value = d.theme && (d.theme === "auto" ? hasAuto(d) : d.theme in themes) ? d.theme : "";
            opens.addEventListener("change", () => { if (opens.value) d.theme = opens.value; else delete d.theme; save(false); });
        }
        this.paintDemo(demo, docColours(d, part || undefined));
        // Obsidian's chip: every app's colours, set under Every design
        if (!part) {
            const look = docColours(d), body = getComputedStyle(activeDocument.body);
            for (const name of this.screenOrder(Object.keys(s.colors))) {
                const r = co.createDiv({ cls: "vls-crow is-fixed" }), main = r.createDiv({ cls: "vls-cmain" }), own = look[name] ?? s.colors[name];
                main.createSpan({ cls: "vls-chip" }).createSpan().style.background = own.replace(/var\((--[\w-]+)[^)]*\)/g, (_, v: string) => body.getPropertyValue(v).trim());
                main.createSpan({ cls: "vls-cword", text: COLOUR_WORDS[name] ?? name }); main.createSpan({ cls: "vls-cid", text: name in COLOUR_WORDS ? name : "" });
                main.createSpan({ cls: "vls-cval", text: own === DEFAULTS.colors[name] ? "From Obsidian" : own });
            }
            this.lookFoot(foot, "These are set for every design. Press + for a theme of this design's own.");
            return;
        }
        // a theme's colours: unset ones come from Obsidian's chip
        const pal = (): Record<string, string> => (d.themes![part] ??= {});
        const changed = () => { for (const f of this.syncs) f(); this.paintDemo(demo, docColours(d, part)); save(false); };
        const own = [...new Set([...Object.keys(d.colors ?? {}), ...names.flatMap((n) => Object.keys(themes[n]))])].filter((n) => !(n in s.colors));
        const list: Swatch[] = this.screenOrder([...Object.keys(s.colors), ...own]).map((name) => ({
            key: `s-${name}`, name, follow: s.colors[name],
            get: () => pal()[name], set: (v) => { if (v) pal()[name] = v; else delete pal()[name]; },
            ...(name in s.colors ? {} : { drop: () => { for (const t of names) delete themes[t][name]; save(false); } }),
        }));
        this.colourRows(co, list, changed, demo); this.followAll(head, list, changed);
        this.addColour(co, (n) => n in s.colors || n in pal(), (n) => { for (const t of names) themes[t][n] = "#888888"; save(false); });
        this.lookFoot(foot, `Only ${this.appDir.split("/").pop()}'s ${part} theme.`);
    }
    // a page's title with the way back to its tab
    subHead(c: HTMLElement, back: string, title: string) {
        const h = c.createDiv({ cls: "vls-subh" }), b = h.createEl("button", { attr: { "aria-label": `Back to ${back}` } });
        setIcon(b.createSpan(), "arrow-left"); b.createSpan({ text: back });
        b.addEventListener("click", () => { this.sub = ""; this.display(); });
        h.createDiv({ cls: "vls-subt", text: title });
    }
    // General → Fonts: a sample in the font, the name screens use, its CSS value
    fonts(c: HTMLElement) {
        const s = this.plugin.settings, fl = this.card(c);
        for (const name of Object.keys(s.fonts)) {
            const t = fl.createDiv({ cls: "vls-token" }), aa = t.createDiv({ cls: "vls-aa", text: "Aa" });
            aa.style.fontFamily = s.fonts[name];
            t.createDiv({ cls: "vls-tname", text: name });
            this.input(t, s.fonts[name], (v) => { s.fonts[name] = v.trim(); aa.style.fontFamily = v; this.queueLook(); }, { cls: "is-mono", label: `The font ${name}` });
        }
        const foot = c.createDiv({ cls: "vls-foot" });
        this.lookFoot(foot, "They follow Obsidian until changed."); this.resetLook(foot);
    }
    general(c: HTMLElement) {
        const s = this.plugin.settings, ed = s.edit;
        const d = this.card(c, "Designs");
        const home = this.input(this.row(d, "Designs Folder", "Each design is a folder in it", "folder-open", "New designs go here, and a block in a note finds one by its name (design: Name). A design in another folder works too: src: path/to/folder in the block. Changing this moves no files."), s.home, (v) => { s.home = v.trim().replace(/^\/+|\/+$/g, "") || DEFAULTS.home; this.save(); }, { placeholder: DEFAULTS.home });
        new FolderHint(this.app, home);
        const oc = this.row(d, "Ribbon Button Opens", "", "mouse-pointer-click"), op = this.by(oc.createEl("select", { cls: "dropdown" }), oc);
        const list = this.plugin.appFolders().map((f) => f.path).sort((a, b) => a.localeCompare(b)), base = `${normalizePath(s.home)}/`;
        op.createEl("option", { value: "last", text: "Last used" }); op.createEl("option", { value: "ask", text: "Ask each time" });
        for (const p of list) op.createEl("option", { value: p, text: p.startsWith(base) ? p.slice(base.length) : p });
        op.value = s.opens === "ask" || list.includes(s.opens) ? s.opens : "last";
        op.addEventListener("change", () => { s.opens = op.value; this.save(); });
        const e = this.card(c, "Editing");
        this.num(this.row(e, "Drag Step", "How far one notch moves. Shift: ×10", "move"), ed.arrow, "pt", (n) => { ed.arrow = n; this.save(); }, { min: 0.01, max: 1000, whole: false });
        this.toggle(this.row(e, "Drag Numbers", "Hold, then drag. A click still types", "hand", "Hold a number box, then drag up or down."), ed.hold, (v) => { ed.hold = v; this.save(); });
        this.num(this.row(e, "Label Size", "Names over blocks, tags in the Map", "tag", "In pixels on the monitor: the name tag over a block and the size label under it at any zoom; the Mock, From the agent and Not built tags in the Map when zoomed in (zoomed out, they shrink with the screens; the screens' names zoom with them)."), ed.labelSize, "px", (n) => { ed.labelSize = n; this.save(); refreshLook(); }, { min: 8, max: 24 });
        const n = this.card(c, "Notes");
        this.num(this.row(n, "Text Size", "Notes and area names", "baseline", "In points on the screen, when a mark sets none: at 100 % zoom a pixel on the monitor. Marks zoom with the screen, as the Map's tags zoom with the Map."), ed.markSize, "pt", (v) => { ed.markSize = v; this.save(); refreshLook(); }, { min: 8, max: 40 });
        this.num(this.row(n, "Width", "Auto: as wide as the words", "move-horizontal", "In points on the screen, when a note sets none. Empty: as wide as its words, up to 200."), ed.noteW || "", "pt", (v) => { ed.noteW = v; this.save(); refreshLook(); }, { min: 60, max: 600, empty: "Auto" });
        this.toggle(this.row(n, "Keep Notes Apart", "Notes on top of each other move aside", "layers", "Notes whose text would overlap are shown one under the other, with a line to their pin. A text box dragged by hand stays where it is. Only how they show: the files keep where the notes were put."), ed.noteStack, (v) => { ed.noteStack = v; this.save(); refreshLook(); });
        // who made a change, in History: the agent's name; an icon each, a Lucide name or a picture in the vault (a logo you
        // keep there: Vellum ships none, and fetches nothing). Their colours: Editor Theme → Agent, Not built
        const h = this.card(c, "Review");
        this.input(this.row(h, "Agent's Name", "", "user", "What Review calls it: Claude, Codex, Gemini, or any name."), ed.agentName, (v) => { ed.agentName = v.trim(); this.save(); refreshLook(); }, { placeholder: "The agent" });
        const look = "Its icon in Review. Its colour: Editor Theme.";
        this.icons(this.row(h, "Agent's Changes", "", "bot", look), ["bot", "sparkles", "wand", "terminal"], () => ed.agentIcon || "bot", (v) => { ed.agentIcon = v; this.save(); refreshLook(); });
        this.icons(this.row(h, "Edits Not Built", "", "hammer", look), ["hammer", "pencil", "user", "construction"], () => ed.youIcon || "hammer", (v) => { ed.youIcon = v; this.save(); refreshLook(); });
        const o = this.card(c, "Vellum"), same = Object.keys(s.fonts).every((k) => s.fonts[k] === DEFAULTS.fonts[k]);
        this.opens(this.row(o, "Fonts", "", "type"), same ? "As Obsidian" : "Changed", "fonts");
        this.toggle(this.row(o, "Show What's New", "Once, after each update", "sparkles"), s.news, (v) => { s.news = v; this.save(); });
    }
    // what the snapping and measure choices do, on two small pictures; returns their redraw, and a settings row that
    // outlines what it changes there while the pointer is on it (its place too when that part is hidden)
    snapPreview(c: HTMLElement) {
        const s = this.plugin.settings, pv = c.createDiv({ cls: "vls-pv", attr: { "aria-hidden": "true" } });
        const half = (icon: string, name: string) => { const h = pv.createDiv({ cls: "vls-pvh" }), t = h.createDiv({ cls: "vls-pvt" }); setIcon(t.createSpan(), icon); t.createSpan({ text: name }); return h.createDiv({ cls: "vls-pvs" }); };
        const a = half("magnet", "Dragging"), dr = a.createDiv({ cls: "vls-pd" });
        div(dr, "vls-pdb"); const drag = div(dr, "vls-pdd"); setIcon(drag.createSpan(), "mouse-pointer-2");
        const lines = [div(dr, "vls-pdg"), div(dr, "vls-pdg is-r"), div(dr, "vls-pdn", "16")];
        const b = half("ruler", "Measuring"), me = b.createDiv({ cls: "vls-pm" });
        const rows = [["Green tea", "$4"], ["Oolong", ""]].map(([x, y]) => { const r = div(me, "vls-pmr"); r.createSpan({ text: x }); r.createSpan({ text: y }); return r; });
        div(me, "vls-pmn is-l", "16"); div(me, "vls-pmn is-g", "12"); const far = div(me, "vls-pmf"); far.createSpan({ text: "98" });
        const ring = (at: HTMLElement, use: string, cls = "") => at.createDiv({ cls: ("vls-ring " + cls).trim(), attr: { "data-use": use } });
        ring(dr, "snap step", "is-drag"); ring(dr, "snap dist line", "is-l"); ring(dr, "snap line", "is-r"); ring(dr, "line", "is-n");
        const edges = ring(dr, "to edges", "is-item");
        ring(me, "area lines"); ring(me, "far", "is-far"); for (const r of rows) { ring(r, "frames lines"); ring(r, "content", "is-text"); }
        const row = (use: string, ...o: Parameters<VellumSettings["row"]>) => {
            const ctl = this.row(...o), r = ctl.parentElement!;
            const lit = (on: boolean) => { pv.querySelectorAll(`[data-use~="${use}"]`).forEach((x) => x.toggleClass("is-lit", on)); edges.toggleClass("is-edges", on && use === "edges"); };
            r.addEventListener("pointerenter", () => lit(true)); r.addEventListener("pointerleave", () => lit(false));
            return ctl;
        };
        const paint = () => {
            const sn = s.snap, ms = s.measure, on = sn.on && (sn.frame || sn.others);
            drag.toggleClass("is-loose", !on); for (const l of lines) l.toggle(on && sn.guides);
            const step = Math.max(4, ms.step || sn.grid), ink = "var(--interactive-accent)", mix = (n: number) => `color-mix(in srgb, ${ink} ${Math.round(n)}%, transparent)`, edge = mix(ms.strength);
            const back = [ms.stripes !== "off" ? `repeating-linear-gradient(90deg, ${mix(ms.hatchS)} 0 ${ms.hatchW * 2}px, transparent ${ms.hatchW * 2}px ${(ms.hatchW + ms.hatch) * 2}px)` : "", ms.grid ? `repeating-linear-gradient(0deg, ${mix(14)} 0 1px, transparent 1px ${step * 2}px)` : "", ms.grid ? `repeating-linear-gradient(90deg, ${mix(14)} 0 1px, transparent 1px ${step * 2}px)` : ""].filter(Boolean);
            me.setCssStyles({ border: `${ms.weight}px solid ${edge}`, backgroundImage: back.join(", ") || "none" });
            for (const r of rows) { r.setCssStyles({ border: `${ms.weight}px ${ms.frames} ${edge}` }); r.querySelectorAll<HTMLElement>("span").forEach((x) => x.setCssStyles({ opacity: ms.content === "hide" ? "0" : ms.content === "dim" ? String(ms.dim / 100) : "1" })); }
            far.toggle(ms.far !== "hide"); far.setCssStyles({ borderTopWidth: `${ms.weight}px`, borderColor: edge, opacity: ms.far === "faint" ? "0.45" : "1" });
            // the edge lines, shown while the pointer is on their row
            edges.empty(); for (const m of sn.margins.filter((n) => n < 110)) { edges.createDiv().setCssStyles({ left: `${m}px` }); edges.createDiv().setCssStyles({ right: `${m}px` }); }
        };
        return { paint, row };
    }
    snapping(c: HTMLElement, top: HTMLElement) {
        const s = this.plugin.settings, sn = s.snap, ms = s.measure, { paint, row } = this.snapPreview(top), done = () => { this.save(); paint(); };
        const sp = this.card(c, "Snapping");
        this.toggle(row("snap", sp, "Snap", "Hold Alt to drag without it", "magnet", "Blocks and items snap to the lines near them. The magnet under the phone switches it too."), sn.on, (v) => { sn.on = v; rest.toggleClass("is-off", !v); done(); });
        const rest = sp.createDiv({ cls: "vls-rest" + (sn.on ? "" : " is-off") });
        const to = row("to", rest, "Snap To", "", "crosshair", "The frame: an item's block, or a block's screen and safe area.").createDiv({ cls: "vls-pair" });
        for (const [k, text, icon] of [["frame", "Frame", "frame"], ["others", "Other Items", "layers"]] as const) {
            const b = to.createEl("button"); setIcon(b.createSpan(), icon); b.createSpan({ text });
            const lit = () => { b.toggleClass("is-on", sn[k]); b.setAttr("aria-pressed", String(sn[k])); }; lit();
            b.addEventListener("click", () => { sn[k] = !sn[k]; lit(); done(); });
        }
        this.range(row("dist", rest, "Snap Distance", "", "ruler", "How near a line pulls, in screen pixels."), sn.dist, "px", (v) => { sn.dist = v; done(); }, 2, 16);
        this.num(row("step", rest, "Free Step", "With no line near. 1: any place", "layout-grid", "Points a drag steps by when no line is near; Shift + arrow keys too."), sn.grid, "pt", (n) => { sn.grid = n; done(); }, { min: 1, max: 64 });
        this.input(row("edges", rest, "Edge Lines", "Inside each edge, such as 16, 24", "square-dashed", "In points, with commas between."), sn.margins.join(", "), (v) => { sn.margins = v.split(/[,\s]+/).map(Number).filter((n) => n > 0 && n < 400); done(); }, { cls: "is-mono", placeholder: "None" });
        this.toggle(row("line", rest, "Show Snap Line", "", "align-center-vertical"), sn.guides, (v) => { sn.guides = v; done(); });
        // measure (M or Alt held, then a drag)
        const mc = this.card(c, "Measure");
        this.options(row("content", mc, "Content Under It", "", "eye", "Faded, the measures read first. Hidden: frames only."), [["show", "As It Is"], ["dim", "Faded"], ["hide", "Hidden"]], () => ms.content, (v) => { ms.content = v; done(); });
        this.options(row("lines", mc, "Lines", "", "minus", "Their width on the monitor. Their colour: Editor Theme → Measure."), [["1", "Thin"], ["1.5", "Normal"], ["2.5", "Bold"]], () => String(ms.weight) as "1" | "1.5" | "2.5", (v) => { ms.weight = Number(v); done(); });
        this.options(row("area", mc, "Stripes", "", "hash", "In the blocks' empty space."), [["off", "None"], ["light", "Light"], ["strong", "Strong"]], () => ms.stripes, (v) => { ms.stripes = v; if (v === "light" || v === "strong") Object.assign(ms, STRIPES[v]); done(); });
        this.options(row("far", mc, "Long Distances", "", "move-horizontal", "More room than spacing, such as a short text's line to the far edge."), [["faint", "Faded"], ["hide", "Hidden"]], () => ms.far, (v) => { ms.far = v; done(); });
        this.toggle(row("area", mc, "Show The Grid", "", "layout-grid", "Its step is Free Step. Hidden when zoomed out too far to read."), ms.grid, (v) => { ms.grid = v; done(); });
        this.opens(row("area", mc, "Advanced", "", "settings-2"), "Exact Numbers", "measure");
        paint();
    }
    // Snapping & Measure → Exact Numbers: the numbers behind measure's choices
    exact(c: HTMLElement, top: HTMLElement) {
        const s = this.plugin.settings, ms = s.measure, { paint, row } = this.snapPreview(top), done = () => { this.save(); paint(); }, box = this.card(c);
        const slide = (use: string, name: string, desc: string, icon: string, unit: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void) => this.range(row(use, box, name, desc, icon), get(), unit, (v) => { set(v); done(); }, min, max, step);
        const stripe = (v: () => void) => { v(); if (ms.stripes !== "off") ms.stripes = "custom"; };
        slide("content", "Faded Content", "How much of it shows", "sun-dim", "%", 10, 90, 5, () => ms.dim, (v) => { ms.dim = v; });
        this.options(row("frames", box, "Frames", "Around blocks and items", "square-dashed", "The area's own edge stays dashed."), [["dashed", "Dashed"], ["solid", "Solid"]], () => ms.frames, (v) => { ms.frames = v; done(); });
        slide("lines", "Line Strength", "How solid the lines are", "contrast", "%", 20, 100, 5, () => ms.strength, (v) => { ms.strength = v; });
        slide("area", "Stripe Gap", "Space between stripes", "hash", "px", 2, 16, 1, () => ms.hatch, (v) => stripe(() => { ms.hatch = v; }));
        slide("area", "Stripe Width", "Each stripe", "minus", "px", 0.5, 4, 0.5, () => ms.hatchW, (v) => stripe(() => { ms.hatchW = v; }));
        slide("area", "Stripe Strength", "How solid the stripes are", "contrast", "%", 5, 80, 5, () => ms.hatchS, (v) => stripe(() => { ms.hatchS = v; }));
        this.num(row("area", box, "Grid Step", "Empty: as Free Step", "layout-grid"), ms.step || "", "pt", (n) => { ms.step = n; done(); }, { min: 1, max: 64, empty: String(s.snap.grid) });
        slide("far", "Long From", "Share of the block", "move-horizontal", "%", 10, 60, 5, () => ms.farAt, (v) => { ms.farAt = v; });
        const foot = c.createDiv({ cls: "vls-foot" }), back = foot.createEl("button", { cls: "vls-follow is-end" });
        setIcon(back.createSpan({ cls: "vls-tabi" }), "rotate-ccw"); back.createSpan({ text: "Back To Defaults" });
        back.addEventListener("click", () => { Object.assign(ms, MEASURE_DEFAULT); this.save(); this.display(); });
        paint();
    }
    display() {
        const root = this.containerEl;
        this.pickerOff?.(); this.syncs = []; this.names = 0;
        root.empty(); root.addClass("vl-settings", "vls-split");
        const tab = this.tab();
        this.tabBar(root, tab);
        // the tab's own part scrolls, under the tabs; it reaches the pane's right and bottom edge through the pane's
        // padding (whatever Obsidian or a theme makes it), so its scrollbar sits where the pane's would
        // (the first time the pane opens it is not on the page yet and has no padding to read: read it again once it is)
        const c = root.createDiv({ cls: "vls-scroll" });
        const pads = () => { const pad = root.win.getComputedStyle(root); root.setCssProps({ "--vls-pr": pad.paddingRight, "--vls-pb": pad.paddingBottom, "--vls-sb": `${c.offsetWidth - c.clientWidth}px` }); };
        pads(); root.win.requestAnimationFrame(pads);
        // what stays in view over the part that scrolls (Snapping & Measure: its preview)
        const still = () => { const e = root.createDiv({ cls: "vls-still" }); root.insertBefore(e, c); return e; };
        if (tab === "general" && this.sub === "fonts") { this.subHead(c, "General", "Fonts"); this.fonts(c); }
        else if (tab === "snapping" && this.sub === "measure") { const top = still(); this.subHead(top, "Snapping & Measure", "Exact Numbers"); this.exact(c, top); }
        else if (tab === "general") this.general(c);
        else if (tab === "snapping") this.snapping(c, still());
        else if (tab === "keys") this.keys(c);
        else if (tab === "screens") this.screenColours(c);
        else this.editorTheme(c);
    }
}
// the vault's folders, offered under the designs folder's field
class FolderHint extends AbstractInputSuggest<TFolder> {
    constructor(app: App, readonly el: HTMLInputElement) { super(app, el); }
    getSuggestions(q: string) { const w = q.toLowerCase(); return this.app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder && f.path !== "/" && f.path.toLowerCase().includes(w)).slice(0, 50); }
    renderSuggestion(f: TFolder, el: HTMLElement) { el.setText(f.path); }
    selectSuggestion(f: TFolder) { this.el.value = f.path; this.el.dispatchEvent(new Event("input")); this.close(); }
}
// every icon Obsidian has, and the vault's pictures (a logo kept there), typed to find
class IconPick extends FuzzySuggestModal<string> {
    constructor(app: App, readonly pick: (v: string) => void) { super(app); this.setPlaceholder("An icon, or a picture in this vault"); this.modalEl.addClass("vls-iconpick"); }
    getItems() { return [...new Set(getIconIds().map((n) => n.replace(/^lucide-/, "")))].sort().concat(this.app.vault.getFiles().map((f) => f.path).filter(isPicture)); }
    getItemText(v: string) { return v; }
    renderSuggestion(m: FuzzyMatch<string>, el: HTMLElement) { drawIcon(el.createSpan({ cls: "vls-iconpv" }), m.item); el.createSpan({ text: m.item }); }
    onChooseItem(v: string) { this.pick(v); }
}
const div = (p: HTMLElement, cls: string, text = "", use = "") => { const e = p.createDiv({ cls }); if (text) e.setText(text); if (use) e.setAttr("data-use", use); return e; };
// a row of a colour list. get: undefined while it follows Obsidian; drop: a colour of the user's, removable
type Swatch = { key: string; name: string; desc?: string; follow?: string; get: () => string | undefined; set: (v?: string) => void; drop?: () => void };
// a tile's colour as [r, g, b], if it is solid
const solid = (e: HTMLElement) => { const css = getComputedStyle(e).backgroundColor; if (!css.startsWith("rgb")) return null; const m = (css.match(/[\d.]+/g) ?? []).map(Number); return m.length === 3 || m[3] === 1 ? m : null; };
const luma = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: number[], b: number[]) => { const x = luma(a), y = luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// a folder of the vault, typed to find
class FolderPick extends FuzzySuggestModal<TFolder> {
    constructor(app: App, readonly pick: (f: TFolder) => void, readonly only?: TFolder[], hint?: string, readonly base = "") { super(app); this.setPlaceholder(hint ?? (only ? "Designs found in these folders: open one" : "A folder of screens")); }
    getItems() { return this.only ?? this.app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder && f.path !== "/"); }
    getItemText(f: TFolder) { return this.base && f.path.startsWith(this.base) ? f.path.slice(this.base.length) : f.path; }
    onChooseItem(f: TFolder) { this.pick(f); }
}
// a new design: its name, and what it is made for (a kind, then a device or a size of that kind; the last one used is offered)
type Made = "phone" | "tablet" | "window";
const OTHER = "other", LAST_DEVICE = "newDevice";
class NewDesign extends Modal {
    constructor(app: App, readonly home: string, readonly make: (name: string, device: string) => void) { super(app); }
    onOpen() {
        const { contentEl: c, modalEl } = this;
        modalEl.addClass("vl-newd"); this.setTitle("New Design");
        const i = c.createEl("input", { type: "text", attr: { placeholder: "Name", "aria-label": "Name of the new design" } }), where = c.createDiv({ cls: "vl-newdwhere" });
        const name = () => i.value.replace(/[\\/:*?"<>|#^[\]]/g, "-").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "");
        const taken = () => !!this.app.vault.getAbstractFileByPath(normalizePath(`${this.home}/${name()}`));
        c.createDiv({ cls: "vl-newdh", text: "Made For" });
        const last = deviceOf(getLocal(LAST_DEVICE) ?? "iphone-16-pro");
        let kind: Made = last.kind === "web" ? "window" : last.kind;
        const bar = c.createDiv({ cls: "vl-opts", attr: { role: "group", "aria-label": "Made for" } });
        const tabs = ([["phone", "Phone", "smartphone"], ["tablet", "Tablet", "tablet"], ["window", "Window", "app-window"]] as [Made, string, string][]).map(([v, word, icon]) => {
            const b = bar.createEl("button", { attr: { type: "button" } });
            setIcon(b.createSpan(), icon); b.createSpan({ text: word });
            b.addEventListener("click", () => { if (v !== kind) { kind = v; list(); show(); } });
            return [v, b] as const;
        });
        const pick = c.createEl("select", { cls: "dropdown", attr: { "aria-label": "Device or size" } });
        const size = c.createDiv({ cls: "vl-newdsize" }), side = (word: string, v: number) => size.createEl("input", { attr: { type: "number", min: "240", max: "2560", "aria-label": word, placeholder: word, value: String(v) } });
        const wi = side("Width", last.w); size.createSpan({ text: "×" }); const hi = side("Height", last.h); size.createSpan({ text: "pt" });
        // the devices or sizes of the kind, in their groups, then any other size
        const list = () => {
            pick.empty();
            const rows: [string, string, string][] = kind === "phone" ? DEVICES.map((d) => [d.brand, d.name, d.id])
                : SIZES.filter(([, , , , k]) => (k === "web" ? "window" : k) === kind).map(([g, n, w, h, k]) => [g, `${n} · ${w} × ${h}`, customDevice(w, h, k).id]);
            const groups = new Map<string, HTMLElement>();
            for (const [g, text, value] of rows) {
                if (!groups.has(g)) groups.set(g, pick.createEl("optgroup", { attr: { label: g } }));
                groups.get(g)!.createEl("option", { value, text });
            }
            pick.createEl("option", { value: OTHER, text: "Other Size" });
            const mine = (last.kind === "web" ? "window" : last.kind) === kind;
            pick.value = mine ? (rows.some(([, , v]) => v === last.id) ? last.id : OTHER) : kind === "phone" ? "iphone-16-pro" : rows[0][2];
            for (const [v, b] of tabs) { b.toggleClass("is-on", v === kind); b.setAttr("aria-pressed", String(v === kind)); }
        };
        const foot = c.createDiv({ cls: "vl-newdfoot" }), ok = foot.createEl("button", { cls: "mod-cta", text: "Create" }), no = foot.createEl("button", { text: "Cancel" });
        const device = () => {
            if (pick.value !== OTHER) return pick.value;
            const w = Math.round(Number(wi.value)), h = Math.round(Number(hi.value)), fits = (n: number) => n >= 240 && n <= 2560;
            return fits(w) && fits(h) ? customDevice(w, h, last.kind === "web" && kind === "window" ? "web" : kind).id : "";
        };
        const show = () => {
            const n = name(), there = !!n && taken(), other = pick.value === OTHER, bad = !device();
            // the size is always in view (the device's own, dimmed), so nothing moves when it can be typed
            for (const x of [wi, hi]) x.disabled = !other;
            if (!other) { const d = deviceOf(pick.value); wi.value = String(d.w); hi.value = String(d.h); }
            ok.disabled = !n || there || bad;
            where.setText(there ? `${this.home}/${n} is there already` : bad ? "A width and a height of 240 to 2560" : `Saved in ${this.home}${n ? `/${n}` : ""}`);
            where.toggleClass("is-bad", there || bad);
        };
        const go = () => { if (ok.disabled) return; const n = name(), d = device(); setLocal(LAST_DEVICE, d); this.close(); this.make(n, d); };
        for (const el of [i, wi, hi]) {
            el.addEventListener("input", show);
            el.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); go(); } });
        }
        pick.addEventListener("change", () => { show(); if (pick.value === OTHER) wi.focus(); });
        ok.addEventListener("click", go); no.addEventListener("click", () => this.close());
        list(); show(); i.focus();
    }
    onClose() { this.contentEl.empty(); }
}
