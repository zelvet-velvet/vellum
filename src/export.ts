import { App, normalizePath, TFile, TFolder } from "obsidian";
import { bgOf, Doc, docColours, frameOf, Item, Layer, layersOf, Page, serialiseDoc } from "./model";

// Export: a drawn element as a picture, and a design as one JSON file. The picture is the editor's own drawing: its
// elements are copied with the styles they have on screen into an SVG, which the browser paints on a canvas. Fonts and
// pictures are read from the vault or the app and put into it; nothing is asked of the network, so a picture from the web
// is left as its tile (and counted).

// what a drawn element's look comes from. place: differs on nearly every element, so written on it; look: shared by many,
// so written once as a class
const PLACE = ["left", "top", "right", "bottom", "width", "height", "transform", "transform-origin"];
const LOOK = ["display", "position", "box-sizing", "min-width", "min-height", "max-width", "max-height", "margin-top", "margin-right", "margin-bottom", "margin-left",
    "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
    "border-top-style", "border-right-style", "border-bottom-style", "border-left-style", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
    "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
    "background-color", "background-image", "background-position", "background-size", "background-repeat", "box-shadow", "outline-width", "outline-style", "outline-color", "outline-offset",
    "opacity", "overflow-x", "overflow-y", "visibility", "z-index", "isolation", "clip-path", "filter", "mix-blend-mode",
    "flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis", "align-items", "align-self", "align-content", "justify-content", "row-gap", "column-gap",
    "color", "font-family", "font-size", "font-weight", "font-style", "font-stretch", "font-feature-settings", "font-variation-settings", "font-variant-numeric", "font-variant-caps", "font-variant-ligatures", "font-kerning",
    "line-height", "letter-spacing", "word-spacing", "text-align", "text-transform", "text-indent", "text-shadow", "text-overflow", "text-rendering", "white-space", "overflow-wrap", "word-break", "line-break", "direction", "vertical-align", "tab-size",
    "text-box-trim", "text-box-edge", "object-fit", "object-position"];
const DRAWN = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "color", "opacity", "display", "visibility", "vector-effect"];

const isSvg = (el: Element) => el.namespaceURI === "http://www.w3.org/2000/svg";
// the files the app itself serves (the vault's, a font in the app): never one from the web
export const isLocal = (url: string) => {
    try { const u = new URL(url, window.location.href); return !/^https?:$/.test(u.protocol) || u.origin === window.location.origin; } catch { return false; }
};
const kept = new Map<string, Promise<string>>();   // fonts, as data: read once
// a local file as data: (requestUrl is for the network and can't open the app's own addresses)
export const asData = (url: string): Promise<string> => url.startsWith("data:") ? Promise.resolve(url) : new Promise((ok, no) => {
    const bad = () => no(new Error("not read")); if (!isLocal(url)) { bad(); return; }
    const q = new XMLHttpRequest(); q.open("GET", url); q.responseType = "blob";
    q.onload = () => { if (q.status >= 400 || !q.response) { bad(); return; } const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = bad; r.readAsDataURL(q.response as Blob); };
    q.onerror = bad; q.send();
});
const fontData = (url: string) => { let p = kept.get(url); if (!p) { p = asData(url); kept.set(url, p); p.catch(() => kept.delete(url)); } return p; };

// the @font-face rules of the families in use (a snippet's or a theme's fonts; the computer's own need none), with their
// files in them. A family cut into ranges (as Chinese ones are): only the ranges with letters that are drawn
const inRange = (range: string, chars: Set<number>) => {
    if (!range) return true;
    const spans = range.split(",").map((r) => { const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(r.trim()); return m ? [parseInt(m[1].replace(/\?/g, "0"), 16), parseInt(m[2] ?? m[1].replace(/\?/g, "F"), 16)] : [0, 0x10ffff]; });
    for (const c of chars) if (spans.some(([a, b]) => c >= a && c <= b)) return true;
    return false;
};
export const fontRules = async (doc: Document, families: Set<string>, chars: Set<number>): Promise<string> => {
    const found = new Map<string, { style: CSSStyleDeclaration; url: string }>();
    const walk = (rules: CSSRuleList, base: string) => {
        for (const r of Array.from(rules)) {
            const x = r as CSSRule & { cssRules?: CSSRuleList; styleSheet?: CSSStyleSheet; style?: CSSStyleDeclaration };
            if (x.styleSheet) { read(x.styleSheet); continue; }
            if (x.cssRules?.length && !r.cssText.startsWith("@font-face")) walk(x.cssRules, base);
            if (!r.cssText.startsWith("@font-face") || !x.style) continue;
            const fam = x.style.getPropertyValue("font-family").replace(/^["']|["']$/g, "").toLowerCase();
            if (!families.has(fam) || !inRange(x.style.getPropertyValue("unicode-range"), chars)) continue;
            const m = /url\((?:"([^"]+)"|'([^']+)'|([^)]+))\)/.exec(x.style.getPropertyValue("src")), raw = m?.[1] ?? m?.[2] ?? m?.[3]; if (!raw) continue;
            let url = ""; try { url = new URL(raw, base).href; } catch { continue; }
            if (isLocal(url)) found.set(r.cssText, { style: x.style, url });
        }
    };
    const read = (s: CSSStyleSheet) => { try { walk(s.cssRules, s.href ?? doc.baseURI); } catch { /* a sheet that may not be read */ } };
    for (const s of Array.from(doc.styleSheets)) read(s);
    const out = await Promise.all([...found.values()].map(async ({ style, url }) => {
        try {
            const data = await fontData(url), more = ["font-family", "font-weight", "font-style", "font-stretch", "unicode-range"].map((k) => [k, style.getPropertyValue(k)]).filter(([, v]) => v);
            return `@font-face{${more.map(([k, v]) => `${k}:${v}`).join(";")};src:url("${data}")}`;
        } catch { return ""; }
    }));
    return out.join("");
};

// a drawn element (in the page, not hidden) as an SVG picture of the area at (x, y), w × h, in its own points
export interface Area { x: number; y: number; w: number; h: number }
const toSvg = async (root: HTMLElement, at: Area, scale: number, back?: string): Promise<string> => {
    const win = root.win, classes = new Map<string, string>(), families = new Set<string>(), chars = new Set<number>(), pics: Promise<void>[] = [];
    const css = (cs: CSSStyleDeclaration, list: string[]) => list.map((k) => { const v = cs.getPropertyValue(k); return v ? `${k}:${v}` : ""; }).filter(Boolean).join(";");
    const letters = (cs: CSSStyleDeclaration, t: string) => {
        for (const f of cs.fontFamily.split(",")) families.add(f.trim().replace(/^["']|["']$/g, "").toLowerCase());
        for (const c of t + t.toUpperCase()) chars.add(c.codePointAt(0)!);
    };
    const dress = (to: Element, cs: CSSStyleDeclaration, list: string[], own: string[]) => {
        const look = css(cs, list); let c = classes.get(look); if (!c) { c = `v${classes.size}`; classes.set(look, c); }
        to.setAttribute("class", c); const s = css(cs, own); if (s) to.setAttribute("style", s);
    };
    const copy = (el: Element): Element | null => {
        const cs = win.getComputedStyle(el); if (cs.display === "none") return null;
        const to = el.cloneNode(false) as Element;
        for (const a of Array.from(to.attributes)) if (!isSvg(el) || /^(on|data-|aria-)/.test(a.name)) to.removeAttribute(a.name);
        const outer = isSvg(el) && el.parentElement && !isSvg(el.parentElement);
        if (isSvg(el)) dress(to, cs, outer ? [...LOOK, ...DRAWN] : DRAWN, outer ? PLACE : []);
        else dress(to, cs, LOOK, PLACE);
        if (el.instanceOf(HTMLImageElement)) {
            const src = el.currentSrc || el.src;
            pics.push(asData(src).then((d) => { to.setAttribute("src", d); }, () => { to.remove(); }));
        }
        const extra = (which: "::before" | "::after") => {
            const ps = win.getComputedStyle(el, which), c = ps.content; if (!c || c === "none" || c === "normal" || ps.display === "none") return;
            const x = to.ownerDocument.createElementNS("http://www.w3.org/1999/xhtml", "span"), t = /^"(.*)"$/.exec(c)?.[1] ?? "";
            dress(x, ps, LOOK, PLACE); if (t) { x.textContent = t; letters(ps, t); }
            to.appendChild(x);
        };
        if (!isSvg(el)) extra("::before");
        for (const n of Array.from(el.childNodes)) {
            if (n.nodeType === 3) { const t = (n.textContent ?? "").replace(/[^\t\n\r\u0020-\uD7FF\uD800-\uDFFF\uE000-\uFFFD]/g, ""); if (t.trim()) letters(cs, t); to.appendChild(to.ownerDocument.createTextNode(t)); }
            else if (n.nodeType === 1) { const k = copy(n as Element); if (k) to.appendChild(k); }
        }
        if (!isSvg(el)) extra("::after");
        return to;
    };
    const body = copy(root); if (!body) throw new Error("Nothing to draw");
    const [fonts] = await Promise.all([fontRules(root.doc, families, chars), ...pics]);
    // where it stands in the page is not part of the picture
    (body as HTMLElement).setAttribute("style", `${body.getAttribute("style") ?? ""};position:absolute;left:0;top:0;right:auto;bottom:auto;margin:0;transform:none`);
    const xml = new XMLSerializer().serializeToString(body), n = (v: number) => String(Math.round(v * 1000) / 1000);
    const rules = `${fonts}${[...classes].map(([look, c]) => `.${c}{${look}}`).join("")}`.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(at.w * scale)}" height="${n(at.h * scale)}" viewBox="0 0 ${n(at.w)} ${n(at.h)}"><style>${rules}</style>`
        + (back ? `<rect width="100%" height="100%" style="fill:${back.replace(/["<&]/g, "")}"/>` : "")
        + `<foreignObject x="${n(-at.x)}" y="${n(-at.y)}" width="${n(at.x + at.w)}" height="${n(at.y + at.h)}" style="overflow:visible">${xml}</foreignObject></svg>`;
};

// the fonts in an SVG are read only once it is drawn, and nothing says when they are ready: the first drawing has no words in
// them. It is drawn small, again and again, until it stops changing; first for as long as those fonts take to read here
const settled = async (im: HTMLImageElement, svg: string, at: Area) => {
    const files = [...svg.matchAll(/@font-face\{[^}]*?src:url\("([^"]+)"\)/g)].map((m) => m[1]); if (!files.length) return;
    const k = Math.min(1, 1024 / Math.max(at.w, at.h)), c = createEl("canvas"); c.width = Math.ceil(at.w * k); c.height = Math.ceil(at.h * k);
    const g = c.getContext("2d", { willReadFrequently: true }); if (!g) return;
    const wait = (ms: number) => new Promise((ok) => window.setTimeout(ok, ms));
    const look = () => { g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
    let was = look(); const t0 = performance.now();
    await Promise.all(files.map((f) => new FontFace("vellum-export", `url("${f}")`).load().catch(() => { /* not a font: the next one in line is drawn */ })));
    await wait(Math.max(60, 2 * (performance.now() - t0)));
    for (let same = 0, i = 0; same < 2 && i < 40; i++) { const now = look(); same = now.every((v, j) => v === was[j]) ? same + 1 : 0; was = now; if (same < 2) await wait(40); }
};

// as large as a canvas can be: a picture past it is drawn at the largest scale that fits
const SIDE = 16384, ALL = 2 ** 28;
export const fitScale = (at: Area, scale: number) => Math.min(scale, SIDE / at.w, SIDE / at.h, Math.sqrt(ALL / (at.w * at.h)));
export const toPng = async (root: HTMLElement, at: Area, want: number, back?: string): Promise<{ blob: Blob; scale: number }> => {
    const scale = fitScale(at, want), svg = await toSvg(root, at, scale, back);
    const im = createEl("img"); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await im.decode(); await settled(im, svg, at);
    const c = createEl("canvas"); c.width = Math.max(1, Math.round(at.w * scale)); c.height = Math.max(1, Math.round(at.h * scale));
    const g = c.getContext("2d"); if (!g) throw new Error("No canvas");
    g.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The picture is too large");
    return { blob, scale };
};

// the screens with the frames they are drawn on (inherit): a file without them would lose those blocks
export const withFrames = (pages: Page[], ids: Set<string>): Set<string> => {
    const out = new Set(ids);
    for (const id of ids) for (let p = pages.find((q) => q.id === id), f = p && frameOf(pages, p); f && !out.has(f.id); f = frameOf(pages, p)) { out.add(f.id); p = f; }
    return out;
};
// a design, or some of its screens, as one JSON file: the form a vellum block holds, so it can be read back. `shown`: the
// colours and fonts it was drawn in, worked out, for a reader that has no Obsidian. Vellum itself doesn't read it
export const toJson = (doc: Doc, ids: Set<string>, o: { notes: boolean; drafts: boolean; theme?: string; colors: Record<string, string>; fonts: Record<string, string>; draft: (p: Page, l: Layer["block"], land: boolean) => boolean }): string => {
    const all = withFrames(doc.pages, ids), d = JSON.parse(serialiseDoc(doc)) as Doc;
    d.pages = d.pages.filter((p) => all.has(p.id));
    delete d.build;
    for (const p of d.pages) {
        if (!o.notes) delete p.marks;
        if (!o.drafts) { p.blocks = p.blocks.filter((b) => !o.draft(p, b, false)); if (p.land) p.land = p.land.filter((b) => !o.draft(p, b, true)); }
    }
    // only the colours and fonts these screens use
    const used = new Set(["paper", "text", ...Object.keys(docColours(doc, o.theme))]), fonts = new Set(["ui"]);
    const see = (list: Item[]) => { for (const it of list) { for (const c of [it.fill, it.stroke, it.color]) if (c) used.add(c); if (it.type === "line") used.add("line"); if (it.sw) used.add("line"); if (it.font) fonts.add(it.font); if (it.items) see(it.items); } };
    for (const p of d.pages) { const bg = bgOf(d.pages, p); if (bg) used.add(bg); for (const land of [false, true]) for (const { block: b } of layersOf(d.pages, p, land)) { for (const c of [b.fill, b.stroke]) if (c) used.add(c); if (b.sw) used.add("line"); see(b.items); } }
    const pick = (from: Record<string, string>, names: Set<string>) => Object.fromEntries(Object.entries(from).filter(([k]) => names.has(k)));
    const shown = JSON.stringify({ ...(o.theme ? { theme: o.theme } : {}), colors: pick(o.colors, used), fonts: pick(o.fonts, fonts) });
    const text = serialiseDoc(d), at = text.indexOf('"pages": [\n');
    return `${text.slice(0, at)}"shown": ${shown}, ${text.slice(at)}\n`;
};

// ---- where it goes
export interface Out { name: string; data: Blob }
// a folder in the vault, made when it isn't there; a file of the same name (the export before) is replaced
export const toVault = async (app: App, dir: string, files: Out[]): Promise<void> => {
    const v = app.vault; let at = "";
    for (const part of normalizePath(dir).split("/")) { at = at ? `${at}/${part}` : part; if (!(v.getAbstractFileByPath(at) instanceof TFolder)) await v.createFolder(at); }
    for (const f of files) {
        const path = normalizePath(`${dir}/${f.name}`), was = v.getAbstractFileByPath(path), data = await f.data.arrayBuffer();
        if (was instanceof TFile) await v.modifyBinary(was, data); else await v.createBinary(path, data);
    }
};
// a place on the computer, asked for with the system's own window (Chromium's file pickers; none on a phone). Asked before
// anything is drawn: the browser only opens it right after a click. null: closed without choosing
type FileH = { createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> };
type DirH = { name: string; getFileHandle(n: string, o: { create: boolean }): Promise<FileH> };
type Pickers = { showDirectoryPicker?: (o: { mode: string; id: string }) => Promise<DirH>; showSaveFilePicker?: (o: { suggestedName: string; id: string }) => Promise<FileH & { name: string }> };
export const canPick = (w: Window) => !!(w as unknown as Pickers).showDirectoryPicker && !!(w as unknown as Pickers).showSaveFilePicker;
export const pickPlace = async (w: Window, one?: string): Promise<{ name: string; put: (files: Out[]) => Promise<void> } | null> => {
    const p = w as unknown as Pickers, write = async (h: FileH, d: Blob) => { const s = await h.createWritable(); await s.write(d); await s.close(); };
    try {
        if (one) { const h = await p.showSaveFilePicker!({ suggestedName: one, id: "vellum" }); return { name: h.name, put: (files) => write(h, files[0].data) }; }
        const dir = await p.showDirectoryPicker!({ mode: "readwrite", id: "vellum" });
        return { name: dir.name, put: async (files) => { for (const f of files) await write(await dir.getFileHandle(f.name, { create: true }), f.data); } };
    } catch (e) { if ((e as Error).name === "AbortError") return null; throw e; }
};
