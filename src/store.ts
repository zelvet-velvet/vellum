import { App, normalizePath, TFile, TFolder } from "obsidian";
import { deviceOf } from "./devices";
import { getLocal, setLocal } from "./local";
import { coloursOfDoc, Doc, frameOfDoc, insetsOf, Page, parseDoc, rulesOf, uid } from "./model";

// A doc kept as a folder: one JSON file per screen (blocks one per line) and _doc.json (device, screen order). Small
// files: an agent reads only the screen it needs, git diffs come per screen, the phone and the computer meet in a conflict
// only when both change the same screen. A ```vellum block with `src: <folder>` shows it.
export const srcOf = (source: string): string | null => {
    const m = /^\s*src:\s*(.+?)\s*$/m.exec(source);
    return m && !source.trim().startsWith("{") ? normalizePath(m[1].replace(/^["']|["']$/g, "")) : null;
};
// `design: <name>`: the same by its name, found in the designs folder (Settings) or wherever it is (`src:` goes first)
export const designIn = (source: string): string | null => {
    const m = /^\s*design:\s*(.+?)\s*$/m.exec(source);
    return m && !source.trim().startsWith("{") ? m[1].replace(/^["']|["']$/g, "") : null;
};
// the block shows one screen, as Show does: `mode: show`, and which one with `screen: <id or name>` (alone, it means the same;
// none: the first). `mode: map`: the Map to look around in, of the whole app, or of the branch `screen:` is in, that one chosen; `names: off`: without the
// screens' names; `lines: off`: without the tree's lines and the words on them; `zoom:` how it opens: fit (none, with `screen:`), full (none, without it), width, or a percentage of that screen's real size
// (one screen: width (none: the same), fit, or a percentage, never wider than the note); `height:` the Map's frame, in px; `lock: on`: the Map's zoom locked.
// `toolbar: off`: the picture alone, no buttons over it. null: the whole app, as a small map with its title
export const figOf = (source: string): { screen?: string; bare?: boolean; map?: boolean; noNames?: boolean; noLines?: boolean; zoom?: "fit" | "width" | "full" | number; height?: number; lock?: boolean } | null => {
    const line = (k: string) => new RegExp(`^[ \\t]*${k}:[ \\t]*(.+?)[ \\t]*$`, "m").exec(source)?.[1].replace(/^["']|["']$/g, "");
    const off = (k: string) => /^(off|no|false|hide)$/i.test(line(k) ?? ""), screen = line("screen"), mode = line("mode")?.toLowerCase(), z = line("zoom")?.toLowerCase() ?? "", pct = /^(\d+(?:\.\d+)?)\s*%?$/.exec(z);
    const zoom = pct && Number(pct[1]) > 0 ? Number(pct[1]) : z === "fit" || z === "width" || z === "full" ? z : undefined, h = /^(\d+)\s*(?:px)?$/i.exec(line("height") ?? "");
    const height = h && Number(h[1]) > 0 ? Math.min(4000, Math.max(120, Number(h[1]))) : undefined;
    return screen || mode === "show" || mode === "map" ? { screen, map: mode === "map", bare: off("toolbar"), noNames: off("names"), noLines: off("lines"), zoom, height, lock: /^(on|yes|true)$/i.test(line("lock") ?? "") } : null;
};
const DOC = "_doc.json";
// the device a new design was made for, kept on this device until its first save writes it into _doc.json
const startKey = (dir: string) => `start:${dir}`;
export const startOn = (dir: string, device: string) => setLocal(startKey(dir), device);
// made and not saved yet: it has no folder, and is not a deleted one
export const isStarted = (dir: string) => !!getLocal(startKey(dir));
// _before/: an agent's copy of a screen as it was before it changed it (the version the user last approved), waiting for
// the user to keep the change (the copy goes) or undo it (the copy is put back). Never a screen of its own.
// `{"id", "name", "new": true}`: a screen the agent added, waiting the same way (undone: the screen is deleted)
export const BEFORE = "_before";
export type Before = { path: string; page?: Page; text: string; new: boolean };   // page: the copy (none for a new screen)
// _edited/: the user's side of it. A screen as it was last built, copied there by the editor's first save that changes it
// (`{"id", "name", "new": true}` for a screen made since; the old file for one deleted since). The agent compares, builds
// the difference and deletes the copy; "Mark as built" deletes it too. A save that puts a screen back as it was drops it
export const EDITED = "_edited";
export type Edit = { path: string; name: string; text: string; kind: "edited" | "new" | "removed" };
// newApp: called once a folder becomes an app (its _doc.json first written): the plugin adds the agent guide
export const storeHooks: { newApp?: (dir: string) => Promise<unknown> } = {};

// a screen's file: its own fields on the first line, then one block per line
export const pageText = (p: Page) => {
    const { blocks, land, ...meta } = p;
    const list = (l: Page["blocks"]) => l.length ? "[\n" + l.map((b) => "  " + JSON.stringify(b)).join(",\n") + "\n]" : "[]";
    return `${JSON.stringify(meta).slice(0, -1)}, "blocks": ${list(blocks)}` + (land ? `, "land": ${list(land)}` : "") + "}\n";
};
// a screen's file without its marks: they are notes about it, so a change to them alone is no change to the screen
// (as Vellum writes it: an agent's own layout of the same screen is the same screen)
const design = (text: string) => { const p = parseDoc(`{"pages": [${text}]}`).doc.pages[0]; if (!p) return text; delete p.marks; return pageText(p); };
export const fileName = (name: string) => name.replace(/[\\/:*?"<>|#^[\]]/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "Screen";

export class FolderStore {
    files = new Map<string, string>();   // page id → its file, as loaded or last saved
    befores = new Map<string, Before>();   // page id → its copy in _before/, read with the folder
    get docPath() { return normalizePath(`${this.dir}/${DOC}`); }   // _doc.json
    edits = new Map<string, Edit>();     // page id → its copy in _edited/: the user's edits waiting to be built
    ownUntil = 0;                        // our own writes, not outside changes
    constructor(readonly app: App, readonly dir: string) {}
    watches(path: string) { return path === this.dir || path.startsWith(this.dir + "/"); }
    seen = "";                           // the folder on disk as last read (names, times, sizes): see changed()
    // the .json files in a folder, read from the disk itself (not Obsidian's list of files, which may have missed a change)
    private async jsons(dir: string): Promise<string[]> {
        const a = this.app.vault.adapter;
        try { return (await a.exists(dir)) ? (await a.list(dir)).files.filter((p) => p.toLowerCase().endsWith(".json")).map((p) => normalizePath(p)) : []; } catch { return []; }
    }
    // what the folder holds on disk now, as one string: a change of a file's name, time or size changes it
    async sig(): Promise<string> {
        const a = this.app.vault.adapter, out: string[] = [];
        for (const d of [this.dir, `${this.dir}/${BEFORE}`, `${this.dir}/${EDITED}`]) for (const p of await this.jsons(d)) {
            const s = await a.stat(p).catch(() => null);
            out.push(`${p}:${s?.mtime ?? 0}:${s?.size ?? 0}`);
        }
        return out.sort().join("\n");
    }
    // the folder changed on disk since it was last read (an outside change Obsidian did not tell us about)
    async changed() { return (await this.sig()) !== this.seen; }
    // failed: a file could not be read (deleted or replaced while it was read), three times: the doc is not whole, keep
    // the last one
    async load(): Promise<{ doc: Doc; error?: string; failed?: boolean }> {
        for (let n = 0; ; n++) {
            const r = await this.loadOnce();
            if (!r.failed || n >= 2) return r;
            await new Promise((ok) => window.setTimeout(ok, 300));
        }
    }
    private async loadOnce(): Promise<{ doc: Doc; error?: string; failed?: boolean }> {
        const a = this.app.vault.adapter, name = (p: string) => p.split("/").pop() ?? p;
        const id = this.dir.split("/").pop() || uid();
        const sig = await this.sig();   // before reading: a change made while reading shows as a difference next time
        if (!(await a.exists(this.dir).catch(() => false))) { this.files.clear(); this.befores.clear(); this.edits.clear(); this.seen = sig; return { doc: { id, device: deviceOf(getLocal(startKey(this.dir)) ?? "iphone-16-pro").id, pages: [] } }; }
        let failed = false;
        const read = async (p: string) => { try { return await a.read(p); } catch { failed = true; return null; } };
        let meta: { id?: string; device?: string; order?: string[]; safe?: unknown; safeLand?: unknown; radius?: unknown; bar?: unknown; colors?: unknown; themes?: unknown; theme?: unknown; build?: unknown; rules?: unknown } = {};
        const pages: Page[] = [], bad: string[] = [], files = new Map<string, string>();
        for (const path of await this.jsons(this.dir)) {
            const text = await read(path); if (text === null) continue;
            if (name(path) === DOC) { try { meta = JSON.parse(text) as typeof meta; } catch { bad.push(name(path)); } continue; }
            const { doc, error } = parseDoc(`{"pages": [${text}]}`);
            if (error || !doc.pages[0]) { bad.push(name(path)); continue; }
            pages.push(doc.pages[0]); files.set(doc.pages[0].id, path);
        }
        // the copies waiting for review, by the screen they belong to (the id inside: a renamed screen still matches)
        const befores = new Map<string, Before>();
        for (const path of await this.jsons(`${this.dir}/${BEFORE}`)) {
            const text = await read(path); if (text === null) continue;
            let raw: { id?: unknown; new?: unknown } = {};
            try { raw = JSON.parse(text) as typeof raw; } catch { continue; }
            if (raw.new === true) { if (typeof raw.id === "string" && pages.some((q) => q.id === raw.id)) befores.set(raw.id, { path, text, new: true }); continue; }
            const { doc, error } = parseDoc(`{"pages": [${text}]}`), p = doc.pages[0];
            if (!error && p && pages.some((q) => q.id === p.id)) befores.set(p.id, { path, page: p, text, new: false });
        }
        // the user's edits waiting to be built (a copy of a deleted screen: one removed since it was built)
        const edits = new Map<string, Edit>();
        for (const path of await this.jsons(`${this.dir}/${EDITED}`)) {
            const text = await read(path); if (text === null) continue;
            let raw: { id?: unknown; name?: unknown; new?: unknown } = {};
            try { raw = JSON.parse(text) as typeof raw; } catch { continue; }
            if (typeof raw.id !== "string") continue;
            const own = pages.find((q) => q.id === raw.id);
            if (raw.new === true) { if (own) edits.set(raw.id, { path, name: own.name, text, kind: "new" }); continue; }
            edits.set(raw.id, { path, name: own?.name ?? (typeof raw.name === "string" ? raw.name : name(path).replace(/\.json$/i, "")), text, kind: own ? "edited" : "removed" });
        }
        // a failed read changes nothing kept here: the caller keeps its screens and reads again
        if (failed) return { doc: { id, device: "iphone-16-pro", pages }, failed };
        this.files = files; this.befores = befores; this.edits = edits; this.seen = sig;
        const order = meta.order ?? [];
        const at = (p: Page) => { const i = order.indexOf(p.id); return i < 0 ? order.length : i; };
        pages.sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name));
        const doc: Doc = { id: meta.id ?? id, device: meta.device ?? "iphone-16-pro", pages };
        const sf = insetsOf(meta.safe), sl = insetsOf(meta.safeLand);
        if (sf) doc.safe = sf; if (sl) doc.safeLand = sl;
        frameOfDoc(meta, doc); coloursOfDoc(meta, doc); rulesOf(meta, doc);
        if (meta.build === true) doc.build = true;
        return { doc, error: bad.length ? `Not read (fix the JSON): ${bad.join(", ")}` : undefined };
    }
    // the last accept, revert or build, to be undone: the files it touched, as they were and as it left them (null: none)
    last: { text: string; ids: string[]; files: { path: string; was: string; now: string | null }[] } | null = null;
    private async textAt(path: string): Promise<string | null> {
        const f = this.app.vault.getAbstractFileByPath(path);
        try { return f instanceof TFile ? await this.app.vault.read(f) : null; } catch { return null; }
    }
    async recorded(text: string, ids: string[], paths: (string | undefined)[], act: () => Promise<void>): Promise<void> {
        const files: { path: string; was: string; now: string | null }[] = [];
        for (const path of paths) { const was = path ? await this.textAt(path) : null; if (path && was !== null) files.push({ path, was, now: null }); }
        this.last = null; await act();
        for (const f of files) f.now = await this.textAt(f.path);
        if (files.length) this.last = { text, ids, files };
    }
    // false: one of the files changed since, so nothing is written over
    async undoLast(): Promise<boolean> {
        const l = this.last, v = this.app.vault; this.last = null; if (!l) return false;
        for (const f of l.files) if ((await this.textAt(f.path)) !== f.now) return false;
        this.ownUntil = Date.now() + 2000;
        for (const { path, was } of l.files) {
            const f = v.getAbstractFileByPath(path), dir = path.slice(0, path.lastIndexOf("/"));
            if (f instanceof TFile) { await v.modify(f, was); continue; }
            if (dir && !(v.getAbstractFileByPath(dir) instanceof TFolder)) await v.createFolder(dir);
            await v.create(path, was);
        }
        this.ownUntil = Date.now() + 1500;
        return true;
    }
    // options chosen between, gone: their files to the trash and their ids out of `order` (the rest of _doc.json as it is)
    async removePages(ids: string[]): Promise<void> {
        const v = this.app.vault;
        this.ownUntil = Date.now() + 2000;
        for (const id of ids) {
            const path = this.files.get(id), f = path ? v.getAbstractFileByPath(path) : null;
            if (f instanceof TFile) await this.app.fileManager.trashFile(f);
            this.files.delete(id);
        }
        const m = v.getAbstractFileByPath(this.docPath);
        if (m instanceof TFile) try {
            const meta = JSON.parse(await v.read(m)) as { order?: unknown };
            if (Array.isArray(meta.order) && meta.order.some((x) => ids.includes(x as string))) { meta.order = meta.order.filter((x) => !ids.includes(x as string)); await v.modify(m, JSON.stringify(meta, null, 2) + "\n"); }
        } catch { /* a broken _doc.json: left as it is (a screen missing from order is listed last) */ }
        this.ownUntil = Date.now() + 1500;
    }
    // the screens the user saved changes to while the agent's change to them waited for review (kept on this device):
    // Revert would throw those away too, so it asks first
    private get afterKey() { return `vellum-after:${this.dir}`; }
    editedAfter(id: string) { try { return (JSON.parse(getLocal(this.afterKey) ?? "[]") as string[]).includes(id); } catch { return false; } }
    private markAfter(id: string, on: boolean) {
        try {
            const l = new Set(JSON.parse(getLocal(this.afterKey) ?? "[]") as string[]);
            if (on) l.add(id); else l.delete(id);
            setLocal(this.afterKey, l.size ? JSON.stringify([...l]) : null);
        } catch { /* private mode: Revert just doesn't ask */ }
    }
    // the change to a screen kept: its copy goes
    async keep(id: string): Promise<void> {
        this.markAfter(id, false);
        const b = this.befores.get(id); if (!b) return;
        this.ownUntil = Date.now() + 2000;
        const f = this.app.vault.getAbstractFileByPath(b.path);
        if (f instanceof TFile) await this.app.fileManager.trashFile(f);
        this.befores.delete(id);
        this.ownUntil = Date.now() + 1500;
    }
    // the change undone: the copy written back as the screen's file, then the copy goes (to the trash, as a kept one).
    // A new screen undone: its file goes to the trash and its id out of `order`
    async restore(id: string): Promise<void> {
        const b = this.befores.get(id); if (!b) return;
        const v = this.app.vault;
        this.ownUntil = Date.now() + 2000;
        if (!b.page) {
            const path = this.files.get(id), f = path ? v.getAbstractFileByPath(path) : null;
            if (f instanceof TFile) await this.app.fileManager.trashFile(f);
            this.files.delete(id);
            const m = v.getAbstractFileByPath(this.docPath);
            if (m instanceof TFile) try {
                const was = await v.read(m), meta = JSON.parse(was) as { order?: unknown };
                if (Array.isArray(meta.order) && meta.order.includes(id)) { meta.order = meta.order.filter((x) => x !== id); await v.modify(m, JSON.stringify(meta, null, 2) + "\n"); }
            } catch { /* a broken _doc.json: left as it is (a screen missing from order is listed last) */ }
            await this.keep(id);
            return;
        }
        const path = this.files.get(id) ?? normalizePath(`${this.dir}/${fileName(b.page.name)}.json`);
        const f = v.getAbstractFileByPath(path), page: Page = { ...b.page };
        // the notes on it stay as they are now: they are no part of the change
        if (f instanceof TFile) { const now = parseDoc(`{"pages": [${await v.read(f)}]}`).doc.pages[0]; if (now) { if (now.marks) page.marks = now.marks; else delete page.marks; } }
        const text = pageText(page);
        if (f instanceof TFile) await v.modify(f, text); else await v.create(path, text);
        await this.keep(id);
    }
    // edits built (or not to be): their copies go
    async built(ids: string[]): Promise<void> {
        this.ownUntil = Date.now() + 2000;
        for (const id of ids) {
            const e = this.edits.get(id); if (!e) continue;
            const f = this.app.vault.getAbstractFileByPath(e.path);
            if (f instanceof TFile) await this.app.fileManager.trashFile(f);
            this.edits.delete(id);
        }
        this.ownUntil = Date.now() + 1500;
    }
    // a screen's copy in _edited/, named as its file (a name another screen's copy has: a number)
    private async editCopy(id: string, file: string, name: string, text: string, kind: Edit["kind"]) {
        const v = this.app.vault, dir = `${this.dir}/${EDITED}`;
        if (!(v.getAbstractFileByPath(dir) instanceof TFolder)) await v.createFolder(dir);
        const base = file.split("/").pop()!.replace(/\.json$/, "");
        let path = normalizePath(`${dir}/${base}.json`), n = 2;
        while (v.getAbstractFileByPath(path)) path = normalizePath(`${dir}/${base} ${n++}.json`);
        await v.create(path, text);
        this.edits.set(id, { path, name, text, kind });
    }
    // only the colours and themes into _doc.json (the Colours window's Save); the rest of the file as it is. No
    // _doc.json yet (an app never saved): the whole app is saved, as its first save would
    async saveColours(doc: Doc): Promise<void> {
        const v = this.app.vault, m = v.getAbstractFileByPath(`${this.dir}/${DOC}`);
        if (!(m instanceof TFile)) return this.save(doc);
        this.ownUntil = Date.now() + 2000;
        let meta: Record<string, unknown> = {};
        try { meta = JSON.parse(await v.read(m)) as Record<string, unknown>; } catch { /* a broken file: written anew from the doc */ meta = { id: doc.id, device: doc.device, order: doc.pages.map((p) => p.id) }; }
        meta.colors = doc.colors; meta.themes = doc.themes; meta.theme = doc.theme;
        const text = JSON.stringify(meta, null, 2) + "\n";
        if ((await v.read(m)) !== text) await v.modify(m, text);
        this.ownUntil = Date.now() + 1500;
    }
    // the design's rules changed in the Rules window: only that field in _doc.json (the rest as it is), at once, so the
    // agent reads what the window shows
    async saveRules(doc: Doc): Promise<void> {
        const v = this.app.vault, m = v.getAbstractFileByPath(`${this.dir}/${DOC}`);
        if (!(m instanceof TFile)) return this.save(doc);
        this.ownUntil = Date.now() + 2000;
        let meta: Record<string, unknown> = {};
        try { meta = JSON.parse(await v.read(m)) as Record<string, unknown>; } catch { meta = { id: doc.id, device: doc.device, order: doc.pages.map((p) => p.id) }; }
        const keep = (doc.rules ?? []).filter((r) => r.check || r.text?.trim());   // a rule row still empty isn't written
        if (keep.length) meta.rules = keep; else delete meta.rules;
        // in its place: before the screens' order, as a save writes it
        const { order, ...rest } = meta, text = JSON.stringify(order === undefined ? rest : { ...rest, order }, null, 2) + "\n";
        if ((await v.read(m)) !== text) await v.modify(m, text);
        this.ownUntil = Date.now() + 1500;
    }
    // a screen's marks alone, into its file (the rest of it as it is on disk). false: the screen has no file yet (its first
    // save writes them)
    async saveMarks(id: string, marks: Page["marks"]): Promise<boolean> {
        const v = this.app.vault, path = this.files.get(id), f = path ? v.getAbstractFileByPath(path) : null;
        if (!(f instanceof TFile)) return false;
        const was = await v.read(f), p = parseDoc(`{"pages": [${was}]}`).doc.pages[0];
        if (!p || p.id !== id) throw new Error(`${f.name} can't be read`);
        this.ownUntil = Date.now() + 2000;
        if (marks?.length) p.marks = marks; else delete p.marks;
        const text = pageText(p); if (text !== was) await v.modify(f, text);
        this.ownUntil = Date.now() + 1500;
        return true;
    }
    // "Built into code" switched: only that field in _doc.json (the rest as it is). Off: the copies waiting in _edited/ go
    // (to the trash): they are only a record of what to build. On: the record starts from the screens as they are now
    async setBuild(doc: Doc, on: boolean): Promise<void> {
        const v = this.app.vault, m = v.getAbstractFileByPath(`${this.dir}/${DOC}`);
        if (!(m instanceof TFile)) return this.save(doc);
        this.ownUntil = Date.now() + 2000;
        let meta: Record<string, unknown> = {};
        try { meta = JSON.parse(await v.read(m)) as Record<string, unknown>; } catch { meta = { id: doc.id, device: doc.device, order: doc.pages.map((p) => p.id) }; }
        if (on) meta.build = true; else delete meta.build;
        const text = JSON.stringify(meta, null, 2) + "\n";
        if ((await v.read(m)) !== text) await v.modify(m, text);
        await this.built([...this.edits.keys()]);   // either way the record starts again: old copies would count changes made before it was on
        this.ownUntil = Date.now() + 1500;
    }
    // when a copy was made: the agent's change (_before/) or your first edit since the last build (_edited/)
    since(path: string) { const f = this.app.vault.getAbstractFileByPath(path); return f instanceof TFile ? f.stat.ctime : 0; }
    async save(doc: Doc): Promise<void> {
        const v = this.app.vault;
        this.ownUntil = Date.now() + 2000;
        if (!(v.getAbstractFileByPath(this.dir) instanceof TFolder)) await v.createFolder(this.dir);
        // every screen's file follows its name; a name taken by a file that is not this doc's gets a number. All targets
        // first, then written, then the doc's old files that no target kept go to the trash (no renames: swaps stay safe)
        const ours = new Set(this.files.values()), target = new Map<string, string>(), taken = new Set<string>();
        for (const p of doc.pages) {
            const base = fileName(p.name);
            let path = normalizePath(`${this.dir}/${base}.json`), n = 2;
            while (taken.has(path) || (v.getAbstractFileByPath(path) && !ours.has(path))) path = normalizePath(`${this.dir}/${base} ${n++}.json`);
            taken.add(path); target.set(p.id, path);
        }
        // the screens as they are on disk before this save: the first change to one keeps its copy in _edited/
        const was = new Map<string, string>();
        for (const [id, path] of this.files) { const f = v.getAbstractFileByPath(path); if (f instanceof TFile) was.set(id, await v.read(f)); }
        const gone = (id: string) => this.edits.get(id) && this.built([id]), track = !!doc.build;   // copies only for an app built into code
        for (const p of doc.pages) {
            const path = target.get(p.id)!, text = pageText(p), old = was.get(p.id), e = this.edits.get(p.id);
            // a name changed in case only (home → Home): the same file on a disk that ignores case, so renamed, not made anew
            // and the old one trashed (which would be the same file)
            const cur = this.files.get(p.id);
            if (cur && cur !== path && cur.toLowerCase() === path.toLowerCase() && !v.getAbstractFileByPath(path)) {
                const g = v.getAbstractFileByPath(cur); if (g instanceof TFile) await this.app.fileManager.renameFile(g, path);
            }
            const f = v.getAbstractFileByPath(path);
            if (track && (old === undefined || design(old) !== design(text))) {
                if (!e) await this.editCopy(p.id, path, p.name, old ?? JSON.stringify({ id: p.id, name: p.name, new: true }) + "\n", old === undefined ? "new" : "edited");
                else if (e.kind !== "new" && design(e.text) === design(text)) await gone(p.id);   // back as it was built
                else { e.name = p.name; if (e.kind === "removed") e.kind = "edited"; }   // (a deleted screen back, changed)
            }
            if (f instanceof TFile) { if ((await v.read(f)) !== text) await v.modify(f, text); }
            else await v.create(path, text);
            if (this.befores.has(p.id) && old !== undefined && design(old) !== design(text)) this.markAfter(p.id, true);   // your change over the agent's
        }
        const takenLow = new Set([...taken].map((x) => x.toLowerCase()));
        for (const path of ours) {
            if (taken.has(path) || takenLow.has(path.toLowerCase())) continue;   // (renamed in case only: the same file on Windows and macOS)
            const f = v.getAbstractFileByPath(path);
            const id = [...this.files].find(([, q]) => q === path)?.[0];
            if (track && id && !doc.pages.some((p) => p.id === id)) {
                const e = this.edits.get(id), old = was.get(id);
                if (e?.kind === "new") await gone(id);   // made and deleted again, never built
                else if (!e && old !== undefined) await this.editCopy(id, path, parseDoc(`{"pages": [${old}]}`).doc.pages[0]?.name ?? id, old, "removed");
                else if (e) e.kind = "removed";
            }
            if (f instanceof TFile) await this.app.fileManager.trashFile(f);
        }
        this.files = target;
        const meta = JSON.stringify({ id: doc.id, device: doc.device, safe: doc.safe, safeLand: doc.safeLand, radius: doc.radius, bar: doc.bar, colors: doc.colors, themes: doc.themes, theme: doc.theme, build: doc.build || undefined, rules: doc.rules?.length ? doc.rules : undefined, order: doc.pages.map((p) => p.id) }, null, 2) + "\n";
        const m = v.getAbstractFileByPath(`${this.dir}/${DOC}`);
        if (m instanceof TFile) { if ((await v.read(m)) !== meta) await v.modify(m, meta); }
        else { await v.create(`${this.dir}/${DOC}`, meta); setLocal(startKey(this.dir), null); await storeHooks.newApp?.(this.dir).catch(() => { /* no guide: the app is saved all the same */ }); }
        this.ownUntil = Date.now() + 1500;
    }
}
