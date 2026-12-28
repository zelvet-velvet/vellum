import { setIcon } from "obsidian";
import { attached, axes, End, headLen, isArc, isWire, Item, lineDown, lineThick, turnOf } from "./model";

// The look a doc is drawn in: named colours and fonts (an item's colour / font is one of these names, or a CSS value).
export interface Theme { colors: Record<string, string>; fonts: Record<string, string> }
export interface Kind { id: string; name: string; color: string; icon?: string }

export const BASE_THEME: Theme = {
    colors: {
        paper: "var(--background-primary)", text: "var(--text-normal)", dim: "var(--text-muted)", line: "var(--background-modifier-border)",
        tile: "var(--background-secondary)", loud: "var(--color-red)", accent: "var(--interactive-accent)",
    },
    fonts: { ui: "var(--font-interface)", display: "var(--font-interface)", mono: "var(--font-monospace)" },
};
// the editor's own UI colours, by what they colour: each sets these variables on the editor (the Settings' Editor theme card)
export const UI_COLORS: { id: string; name: string; group: string; vars: string[]; follow?: string }[] = [
    { id: "panels", name: "Panels", group: "Surfaces", vars: ["--background-primary"] },
    { id: "side", name: "Side areas", group: "Surfaces", vars: ["--background-secondary"] },
    { id: "hover", name: "Hover", group: "Surfaces", vars: ["--background-modifier-hover"] },
    { id: "device", name: "Device area", group: "Surfaces", vars: ["--vlu-device"], follow: "var(--background-secondary)" },   // under the screens list; side areas until set
    { id: "field", name: "Input boxes", group: "Surfaces", vars: ["--background-modifier-form-field"] },
    { id: "border", name: "Borders", group: "Lines", vars: ["--background-modifier-border"] },
    { id: "borderh", name: "Borders on hover", group: "Lines", vars: ["--background-modifier-border-hover"] },
    { id: "text", name: "Text", group: "Text", vars: ["--text-normal"] },
    { id: "muted", name: "Secondary text", group: "Text", vars: ["--text-muted"] },
    { id: "faint", name: "Faint text", group: "Text", vars: ["--text-faint"] },
    { id: "onaccent", name: "Text on accent", group: "Text", vars: ["--text-on-accent"] },
    { id: "accent", name: "Accent", group: "Accent", vars: ["--interactive-accent"] },
    { id: "accenth", name: "Accent hover", group: "Accent", vars: ["--interactive-accent-hover"] },
    { id: "red", name: "Warnings", group: "Signals", vars: ["--color-red", "--text-error"] },
    { id: "guide", name: "Snap guides", group: "Signals", vars: ["--vlu-guide"], follow: "var(--color-pink, #e93147)" },   // its own variable: block kinds use Obsidian's pink too
    { id: "measure", name: "Measure", group: "Signals", vars: ["--vlu-measure"], follow: "var(--interactive-accent)" },   // M + drag: the area, frames, gaps and sizes
    { id: "mock", name: "Mock screens", group: "Signals", vars: ["--vlu-mock"], follow: "var(--color-orange, #ec7500)" },   // a proposal's frame, tag and name, everywhere it shows
    { id: "changed", name: "Agent", group: "Signals", vars: ["--vlu-changed"], follow: "var(--color-yellow, #e0ac00)" },   // the agent: a screen it changed (waiting for Keep or Undo), its rounds in History
    { id: "edited", name: "Not built", group: "Signals", vars: ["--vlu-edited"], follow: "var(--color-green, #08b94e)" },   // you: a screen you edited since it was built (waiting for the agent), your rounds in History
];

// the editor themes Vellum starts with (Settings → Editor theme), beside Obsidian's own: Light and Dark, Ledgerline's warm
// paper and charcoal with its one loud colour, as in the README's pictures. Colours a theme leaves out follow the Obsidian chip
export const EDITOR_THEMES: Record<string, Record<string, string>> = {
    Light: {
        panels: "#ECE9E1", side: "#E3DFD5", hover: "#1C1B1914", device: "#E3DFD5", field: "#F6F3EC",
        border: "#D5D1C7", borderh: "#6D6A63", text: "#1C1B19", muted: "#6D6A63", faint: "#8C887F", onaccent: "#F6F3EC",
        accent: "#E8461F", accenth: "#D13C17", red: "#C4314B",
        mock: "#4F7FEA", changed: "#D69E00", edited: "#2C9A55",   // apart from the accent; darkened where they are text (styles.css)
    },
    Dark: {
        panels: "#1F1F22", side: "#18181B", hover: "#E6E3DC14", device: "#18181B", field: "#18181B",
        border: "#36363B", borderh: "#96969B", text: "#E6E3DC", muted: "#96969B", faint: "#77777C", onaccent: "#1F1F22",
        accent: "#FF5C38", accenth: "#FF7552", red: "#E5484D",
        mock: "#7FA6FF", changed: "#F2C94C", edited: "#5DD39E",
    },
};
// Obsidian works these out from its own colours once, on the page: with a theme of Vellum's they are worked out again on
// the editor, from the theme's
export const UI_DERIVED: Record<string, string> = {
    "--background-primary-alt": "var(--background-secondary)", "--background-secondary-alt": "var(--background-secondary)",
    "--interactive-normal": "color-mix(in srgb, var(--text-normal) 7%, var(--background-primary))",
    "--interactive-hover": "color-mix(in srgb, var(--text-normal) 12%, var(--background-primary))",
    "--background-modifier-active-hover": "color-mix(in srgb, var(--interactive-accent) 15%, transparent)",
    "--icon-color": "var(--text-muted)", "--icon-color-hover": "var(--text-normal)", "--icon-color-active": "var(--interactive-accent)", "--icon-color-focused": "var(--text-normal)",
    "--text-accent": "var(--interactive-accent)", "--text-accent-hover": "var(--interactive-accent-hover)",
    "--text-selection": "color-mix(in srgb, var(--interactive-accent) 30%, transparent)",
    "--scrollbar-bg": "transparent", "--scrollbar-thumb-bg": "color-mix(in srgb, var(--text-normal) 16%, transparent)",
    "--scrollbar-active-thumb-bg": "color-mix(in srgb, var(--text-normal) 28%, transparent)",
    "--background-modifier-border-focus": "var(--text-muted)", "--caret-color": "var(--text-normal)",
};
// light or dark, by how bright a theme's panels are (a colour not in hex: unknown)
export const modeOf = (ui: Record<string, string>): "light" | "dark" | undefined => {
    const m = /^#([0-9a-f]{6})/i.exec(ui.panels ?? ""); if (!m) return undefined;
    const n = parseInt(m[1], 16), y = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return y < 128 ? "dark" : "light";
};

export const BASE_KINDS: Kind[] = [
    { id: "hero", icon: "hash", name: "summary / number", color: "var(--color-blue)" },
    { id: "nav", icon: "heading", name: "title / nav", color: "var(--text-faint)" },
    { id: "card", icon: "square", name: "card", color: "var(--color-purple)" },
    { id: "list", icon: "list", name: "list", color: "var(--color-yellow)" },
    { id: "tiles", icon: "layout-grid", name: "tiles / grid", color: "var(--color-green)" },
    { id: "action", icon: "pointer", name: "input / action", color: "var(--color-pink)" },
    { id: "float", icon: "layers", name: "floating", color: "var(--color-cyan)" },
];

export const colorOf = (t: Theme, c?: string) => (!c || c === "none" ? "transparent" : t.colors[c] ?? c);
const fontOf = (t: Theme, f?: string) => (f ? t.fonts[f] ?? f : t.fonts.ui);
// a picture's address: https:// (and data:, app:) as it is; anything else is a vault path (the plugin sets how it resolves)
let resolve = (src: string) => src;
export const setPictureResolver = (fn: (src: string) => string) => { resolve = fn; };
export const pictureUrl = (src?: string) => { const s = (src ?? "").trim(); return !s ? "" : /^(https?|data|app|blob|file):/i.test(s) ? s : resolve(s.replace(/^\/+/, "")); };
const loaded = new Set<string>();
// a box's own look: its fill, a radius, an outline all round or on some sides only ("t" "r" "b" "l"), drawn inside it
// (nothing in it moves). All round: an inset shadow. Some sides: a stripe along each, under the fill's colour layer; an
// inset shadow with an offset leaves hairlines on the other sides once the phone is scaled
export const applyLook = (t: Theme, s: CSSStyleDeclaration, o: { fill?: string; stroke?: string; sw?: number; r?: number | number[]; sides?: string }) => {
    const fill = o.fill && o.fill !== "none" ? colorOf(t, o.fill) : "";
    if (fill) s.background = fill;
    if (o.r) s.borderRadius = radiusOf(o.r);
    if (o.sw) {
        const c = colorOf(t, o.stroke ?? "line"), w = px(o.sw), sd = o.sides || "trbl";
        if (["t", "r", "b", "l"].every((x) => sd.includes(x))) { s.setProperty("--vl-own", `inset 0 0 0 ${w} ${c}`); return; }   // --vl-own: drawn by the stylesheet, with the editor's hover and chosen frames around it
        const at = { t: `top / 100% ${w}`, b: `bottom / 100% ${w}`, l: `left / ${w} 100%`, r: `right / ${w} 100%` } as const;
        const lines = (["t", "b", "l", "r"] as const).filter((x) => sd.includes(x)).map((x) => `linear-gradient(${c}, ${c}) ${at[x]} no-repeat`);
        s.background = [...lines, fill].filter(Boolean).join(", ");
    }
};   // pictures already shown once: drawn again (a drag, a redraw) without the tile flashing
// a corner radius: one number, or four (top left, top right, bottom right, bottom left)
export const radiusOf = (r?: number | number[]) => (Array.isArray(r) ? [0, 1, 2, 3].map((i) => px(Number(r[i] ?? r[0]) || 0)).join(" ") : px(r ?? 0));
const px = (v: number) => `${Math.round(v * 100) / 100}px`;

// an item placed by gravity with CSS only (no measuring): start = left / top + offset, end = right / bottom + offset,
// middle = 50 % and a translate; fill = both edges at the offset; hug = the content's own size
const place = (el: HTMLElement, it: Item) => {
    const [ax, ay] = axes(it.g);
    const dx = it.dx ?? 0, dy = it.dy ?? 0, s = el.style;
    let tx = "0", ty = "0";
    if (it.w === "fill") { s.left = px(Math.abs(dx)); s.right = px(Math.abs(dx)); }
    else {
        if (ax < 0) s.left = px(dx); else if (ax > 0) s.right = px(dx); else { s.left = "50%"; tx = `calc(-50% + ${px(dx)})`; }
        if (typeof it.w === "number") s.width = px(it.w);
    }
    if (it.h === "fill") { s.top = px(Math.abs(dy)); s.bottom = px(Math.abs(dy)); }
    else {
        if (ay < 0) s.top = px(dy); else if (ay > 0) s.bottom = px(dy); else { s.top = "50%"; ty = `calc(-50% + ${px(dy)})`; }
        if (typeof it.h === "number") s.height = px(it.h);
    }
    if (tx !== "0" || ty !== "0") s.transform = `translate(${tx}, ${ty})`;
};
// inside a row / column: the size rules on the main axis are flex, on the cross axis a stretch
const flow = (el: HTMLElement, it: Item, dir: "row" | "col") => {
    const main = dir === "row" ? it.w : it.h, cross = dir === "row" ? it.h : it.w, s = el.style;
    if (main === "fill") s.flex = "1 1 0"; else if (typeof main === "number") s[dir === "row" ? "width" : "height"] = px(main);
    if (cross === "fill") s.alignSelf = "stretch"; else if (typeof cross === "number") s[dir === "row" ? "height" : "width"] = px(cross);
    s.flexShrink = main === "fill" ? "1" : "0";
};

// measure something as if it, and what it is in, were not turned: a turned item's box on the screen is not its own
const TURN = / ?rotate\([^)]*\)$/;
export const flat = <T>(el: Element, fn: () => T): T => {
    const was: [HTMLElement, string][] = [];
    for (let e = el.closest<HTMLElement>(".is-turned"); e; e = e.parentElement?.closest<HTMLElement>(".is-turned") ?? null) { was.push([e, e.style.transform]); unturn(e); }
    try { return fn(); } finally { for (const [e, t] of was) e.setCssStyles({ transform: t }); }
};
export const unturn = (e: HTMLElement) => e.setCssStyles({ transform: e.style.transform.replace(TURN, "") });

// ---- a line between two ends, or with an arrow or dashes: drawn from what it measures, once its block is laid out, and
// again when that or what it is attached to changes size
type Pt = { x: number; y: number };
type Rect = { L: number; T: number; W: number; H: number; round?: boolean };
const lines = new WeakMap<Element, () => void>();
const drawnEnds = new WeakMap<Item, [Pt, Pt]>();
// where a drawn line's two ends are, in what holds it
export const endsOf = (it: Item) => drawnEnds.get(it);
// a line's middle handle: where it is drawn, the way it goes (a unit), and the bend it has now
const drawnBends = new WeakMap<Item, { at: Pt; way: Pt; bend: number }>();
export const bendOf = (it: Item) => drawnBends.get(it);
// draw the lines in root now (after a change, before anything measures them)
export const joinLines = (root: HTMLElement) => root.querySelectorAll(".is-drawn, .is-arc").forEach((el) => lines.get(el)?.());

const mid = (r: Rect): Pt => ({ x: r.L + r.W / 2, y: r.T + r.H / 2 });
// how far a box reaches from its middle towards a direction; for an ellipse, its edge
const reachOf = (r: Rect, ux: number, uy: number) => {
    const a = r.W / 2, b = r.H / 2;
    if (!a && !b) return 0;
    if (r.round) return 1 / Math.hypot(ux / (a || 1e-6), uy / (b || 1e-6));
    return Math.min(ux ? a / Math.abs(ux) : Infinity, uy ? b / Math.abs(uy) : Infinity);
};
// the two ends between two boxes (a point is a box of no size): straight across or down where they face each other, else
// from middle to middle, each stopping its gap short of the edge
const between = (a: Rect, b: Rect, ga: number, gb: number): [Pt, Pt] => {
    const run = (ka: number, kb: number): [Pt, Pt] => {
        const top = Math.max(a.T, b.T), low = Math.min(a.T + a.H, b.T + b.H), left = Math.max(a.L, b.L), right = Math.min(a.L + a.W, b.L + b.W);
        const at = (r: Rect, v: number, across: boolean) => { const c = mid(r), h = across ? r.H / 2 : r.W / 2, w = across ? r.W / 2 : r.H / 2; return r.round && h ? w * Math.sqrt(Math.max(0, 1 - ((v - (across ? c.y : c.x)) / h) ** 2)) : w; };
        if (low >= top && right < left) { const y = (top + low) / 2, s = mid(b).x > mid(a).x ? 1 : -1; return [{ x: mid(a).x + s * (at(a, y, true) + ka), y }, { x: mid(b).x - s * (at(b, y, true) + kb), y }]; }
        if (right >= left && low < top) { const x = (left + right) / 2, s = mid(b).y > mid(a).y ? 1 : -1; return [{ x, y: mid(a).y + s * (at(a, x, false) + ka) }, { x, y: mid(b).y - s * (at(b, x, false) + kb) }]; }
        const p = mid(a), q = mid(b), d = Math.hypot(q.x - p.x, q.y - p.y) || 1, ux = (q.x - p.x) / d, uy = (q.y - p.y) / d, ra = reachOf(a, ux, uy) + ka, rb = reachOf(b, ux, uy) + kb;
        return ra + rb < d ? [{ x: p.x + ux * ra, y: p.y + uy * ra }, { x: q.x - ux * rb, y: q.y - uy * rb }] : [p, q];
    };
    const out = run(ga, gb), c = mid(a), d = mid(b);
    // no room for the gaps: edge to edge
    return (out[1].x - out[0].x) * (d.x - c.x) + (out[1].y - out[0].y) * (d.y - c.y) > 16 || (!ga && !gb) ? out : run(0, 0);
};

// an end of an elbow: its box, the room left there, and the way the line leaves it when it keeps to a side
type Tie = { r: Rect; gap: number; way?: Pt };
// an elbow between two ends: out of each, level or upright, with one piece between them that bend moves. An end with no side
// of its own takes the one that faces the other. No way is looked for round other things
const elbow = (a: Tie, b: Tie, bend: number): { pts: Pt[]; way?: Pt; at: number } => {
    const p = mid(a.r), q = mid(b.r), sign = (v: number) => (v < 0 ? -1 : 1);
    const apart = (x: boolean) => (x ? Math.max(b.r.L - a.r.L - a.r.W, a.r.L - b.r.L - b.r.W) : Math.max(b.r.T - a.r.T - a.r.H, a.r.T - b.r.T - b.r.H));
    const face = (from: Pt, to: Pt, x: boolean): Pt => (x ? { x: sign(to.x - from.x), y: 0 } : { x: 0, y: sign(to.y - from.y) });
    // the other end keeps to a side: face it when there is room ahead of it, else come in from across
    const answer = (way: Pt, from: Pt, r: Rect, c: Pt): Pt => {
        const ahead = way.x > 0 ? r.L - from.x : way.x < 0 ? from.x - r.L - r.W : way.y > 0 ? r.T - from.y : from.y - r.T - r.H;
        return ahead > 8 ? { x: -way.x, y: -way.y } : face(c, from, !way.x);
    };
    const level = apart(true) >= apart(false), wa = a.way ?? (b.way ? answer(b.way, q, a.r, p) : face(p, q, level)), wb = b.way ?? (a.way ? answer(a.way, p, b.r, q) : face(q, p, level));
    const out = (t: Tie, w: Pt): Pt => { const c = mid(t.r); return { x: c.x + w.x * (t.r.W / 2 + t.gap), y: c.y + w.y * (t.r.H / 2 + t.gap) }; };
    const A = out(a, wa), B = out(b, wb);
    if (!!wa.x !== !!wb.x) return { pts: [A, wa.x ? { x: B.x, y: A.y } : { x: A.x, y: B.y }, B], at: 0 };
    // both leave the same way: the middle piece past the further one
    const x = !!wa.x, u = x ? A.x : A.y, v = x ? B.x : B.y, s = x ? wa.x : wa.y, same = s === (x ? wb.x : wb.y), m = (same ? (s > 0 ? Math.max(u, v) + 20 : Math.min(u, v) - 20) : (u + v) / 2) + bend;
    return { pts: x ? [A, { x: m, y: A.y }, { x: m, y: B.y }, B] : [A, { x: A.x, y: m }, { x: B.x, y: m }, B], way: x ? { x: 1, y: 0 } : { x: 0, y: 1 }, at: 1 };
};
// a line's pieces: straight, or bent towards c (a quadratic curve)
type Piece = { a: Pt; b: Pt; c?: Pt };
const lerp = (p: Pt, q: Pt, t: number): Pt => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
const onPiece = (p: Piece, t: number) => (p.c ? lerp(lerp(p.a, p.c, t), lerp(p.c, p.b, t), t) : lerp(p.a, p.b, t));
const partOf = (p: Piece, t0: number, t1: number): Piece => ({ a: onPiece(p, t0), b: onPiece(p, t1), ...(p.c ? { c: lerp(lerp(p.a, p.c, t0), lerp(p.c, p.b, t0), t1) } : {}) });
const long = (p: Piece) => { if (!p.c) return Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y); let l = 0, was = p.a; for (let i = 1; i <= 24; i++) { const q = onPiece(p, i / 24); l += Math.hypot(q.x - was.x, q.y - was.y); was = q; } return l; };
// through these points, the corners rounded by r (no more than half of the piece at either side)
const rounded = (pts: Pt[], r: number): Piece[] => {
    const p = pts.filter((q, i) => !i || Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) > 0.01), out: Piece[] = []; let from = p[0];
    for (let i = 1; i < p.length - 1; i++) {
        const la = long({ a: p[i - 1], b: p[i] }), lb = long({ a: p[i], b: p[i + 1] }), k = Math.min(r, la / 2, lb / 2);
        if (k <= 0) { out.push({ a: from, b: p[i] }); from = p[i]; continue; }
        const a = lerp(p[i], p[i - 1], k / la), b = lerp(p[i], p[i + 1], k / lb);
        out.push({ a: from, b: a }, { a, b, c: p[i] }); from = b;
    }
    if (p.length > 1) out.push({ a: from, b: p[p.length - 1] });
    return out;
};
// where words sit: a straight line's and a curve's middle; on an elbow the middle of its middle piece, or of its longest when
// they don't fit there (or it has only one corner), never on a corner
const wordsAt = (pts: Pt[], on: Pt | null, bent: boolean, W: number, H: number): Pt => {
    if (pts.length < 3) return bent && on ? on : lerp(pts[0], pts[1], 0.5);
    const runs = pts.slice(1).map((b, i) => ({ a: pts[i], b })), room = (r: Piece) => Math.abs(r.b.x - r.a.x) >= W + 8 || Math.abs(r.b.y - r.a.y) >= H + 8;
    const r = runs.length === 3 && room(runs[1]) ? runs[1] : runs.reduce((m, q) => (long(q) > long(m) ? q : m));
    return lerp(r.a, r.b, 0.5);
};
// what is left of the pieces outside a box (the words' room)
const outside = (ps: Piece[], r: Rect): Piece[] => {
    const inn = (p: Pt) => p.x > r.L && p.x < r.L + r.W && p.y > r.T && p.y < r.T + r.H, out: Piece[] = [];
    for (const p of ps) {
        const n = Math.max(8, Math.ceil(long(p) / 4)); let t0 = 0, was = inn(p.a);
        for (let i = 1; i <= n; i++) {
            const now = inn(onPiece(p, i / n)); if (now === was) continue;
            let lo = (i - 1) / n, hi = i / n; for (let j = 0; j < 12; j++) { const m = (lo + hi) / 2; if (inn(onPiece(p, m)) === was) lo = m; else hi = m; }
            if (now) out.push(partOf(p, t0, lo)); t0 = hi; was = now;
        }
        if (!was) out.push(partOf(p, t0, 1));
    }
    return out;
};

const drawLine = (t: Theme, el: HTMLElement, it: Item) => {
    const w = lineThick(it), c = colorOf(t, it.fill ?? "line"), wire = isWire(it);
    el.addClass("is-drawn"); if (wire) el.addClass("is-wire");
    const svg = el.createSvg("svg"), hit = svg.createSvg("path", { cls: "vl-lhit", attr: { fill: "none", "stroke-width": Math.max(12, w + 8) } });   // unseen: room to click
    const ln = svg.createSvg("path", { attr: { fill: "none", "stroke-width": w } }); ln.style.stroke = c;
    if (it.dash === "dash") ln.setAttribute("stroke-dasharray", `${4 * w} ${3 * w}`);
    if (it.dash === "dot") { ln.setAttribute("stroke-dasharray", `0 ${2.5 * w}`); ln.setAttribute("stroke-linecap", "round"); }
    const tip = () => { const p = svg.createSvg("path", { attr: { "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" } }), solid = it.head === "fill" || it.head === "dot"; p.style.stroke = solid ? "none" : c; p.style.fill = solid ? c : "none"; return p; };
    const h0 = it.arrow === "start" || it.arrow === "both" ? tip() : null, h1 = it.arrow === "end" || it.arrow === "both" ? tip() : null;
    const word = it.v ? el.createDiv({ cls: "vl-lword", text: it.v }) : null;
    if (word) word.setCssStyles({ fontFamily: fontOf(t, it.font), fontSize: px(it.size ?? 13), fontWeight: it.wt ? String(it.wt) : "", color: colorOf(t, it.color ?? "text") });
    const seen = new Set<Element>(); let eye: ResizeObserver | null = null;
    const watch = (x: Element | null) => { if (x && !seen.has(x)) { seen.add(x); eye?.observe(x); } };
    const n2 = (v: number) => String(Math.round(v * 100) / 100), at = (p: Pt) => `${n2(p.x)} ${n2(p.y)}`;
    const draw = () => flat(el, () => {   // in a turned group: drawn in it as if it were not, and turned with it
        const block = el.closest<HTMLElement>(".vl-block"), box = el.parentElement; if (!block || !box) return;
        const bw = block.getBoundingClientRect().width, k = bw / parseFloat(block.style.width); if (!bw || !k) return;
        const o = box.getBoundingClientRect(), rect = (x: Element): Rect => {
            const r = x.getBoundingClientRect(), w = (x as HTMLElement).offsetWidth;
            // a turned circle is still that circle, not the box around its turned one
            if (x.hasClass("vl-i-ellipse") && x.closest(".is-turned") && w === (x as HTMLElement).offsetHeight) return { L: (r.left + r.width / 2 - o.left) / k - w / 2, T: (r.top + r.height / 2 - o.top) / k - w / 2, W: w, H: w, round: true };
            return { L: (r.left - o.left) / k, T: (r.top - o.top) / k, W: r.width / k, H: r.height / k, round: x.hasClass("vl-i-ellipse") }; };
        let pts: Pt[], C: Pt | null = null, hold: { way: Pt; bend: number; on: Pt } | null = null;
        if (wire) {
            let out = false;
            const end = (e: End): Tie | null => {
                const a = attached(e);
                if (!a) { const p = e as [number, number]; return { r: { L: p[0] + (it.dx ?? 0), T: p[1] + (it.dy ?? 0), W: 0, H: 0 }, gap: 0 }; }
                const find = (id: string) => { const q = CSS.escape(id), own = block.querySelector(`[data-id="${q}"]`); if (own) return own; const x = block.parentElement?.querySelector(`:scope > .vl-block [data-id="${q}"], :scope > .vl-block[data-block="${q}"]`) ?? null; if (x && x !== block) out = true; return x; };
                const whole = find(e as string), x = whole ?? find(a.id); if (!x) return null;
                watch(x); watch(x.parentElement);
                const r = rect(x), gap = it.gap ?? 6; if (whole && whole.getAttribute("data-id") !== a.id && whole.getAttribute("data-block") !== a.id) return { r, gap };
                if (!a.side) return { r, gap };
                const [sx, sy] = axes(a.side), d = Math.hypot(sx, sy) || 1;
                return { r: { L: r.L + r.W * (sx + 1) / 2 + sx / d * gap, T: r.T + r.H * (sy + 1) / 2 + sy / d * gap, W: 0, H: 0 }, gap: 0, ...(!sx !== !sy ? { way: { x: sx, y: sy } } : {}) };
            };
            let a = end(it.from), b = end(it.to);
            el.toggleClass("is-reach", out); block.toggleClass("has-reach", !!block.querySelector(".is-reach"));
            svg.toggleClass("is-off", !a && !b); word?.toggleClass("is-off", !a && !b); if (!a && !b) return;
            // attached to what is not there: a short piece at the end that is
            const stub = (r: Rect, s: number): Rect => ({ L: mid(r).x + s * (r.W / 2 + 40), T: mid(r).y, W: 0, H: 0 });
            a ??= { r: stub(b!.r, -1), gap: 0 }; b ??= { r: stub(a.r, 1), gap: 0 };
            if (it.path === "elbow") { const e = elbow(a, b, it.bend ?? 0); pts = e.pts; if (e.way) hold = { way: e.way, bend: it.bend ?? 0, on: lerp(pts[e.at], pts[e.at + 1], 0.5) }; }
            else pts = between(a.r, b.r, a.gap, b.gap);
            if (it.path === "curve") {
                const [p, q] = pts, d = Math.hypot(q.x - p.x, q.y - p.y) || 1, way = { x: -(q.y - p.y) / d, y: (q.x - p.x) / d }, bend = it.bend ?? Math.round(d / 5), m = lerp(p, q, 0.5);
                C = { x: m.x + way.x * bend * 2, y: m.y + way.y * bend * 2 }; hold = { way, bend, on: { x: m.x + way.x * bend, y: m.y + way.y * bend } };
            }
            // the box: all the line passes through
            const all = C && hold ? [...pts, hold.on] : pts, L = Math.min(...all.map((p) => p.x)), T = Math.min(...all.map((p) => p.y)), to = (p: Pt): Pt => ({ x: p.x - L, y: p.y - T });
            drawnEnds.set(it, [pts[0], pts[pts.length - 1]]);
            el.setCssStyles({ left: px(L), top: px(T), width: px(Math.max(...all.map((p) => p.x)) - L), height: px(Math.max(...all.map((p) => p.y)) - T) });
            pts = pts.map(to); if (C) C = to(C); if (hold) hold.on = to(hold.on);
        } else {
            const r = rect(el); watch(el);
            pts = lineDown(it) ? [{ x: r.W / 2, y: 0 }, { x: r.W / 2, y: r.H }] : [{ x: 0, y: r.H / 2 }, { x: r.W, y: r.H / 2 }];
        }
        const pieces = (p: Pt[]): Piece[] => (C ? [{ a: p[0], b: p[1], c: C }] : rounded(p, it.path === "elbow" && typeof it.r === "number" ? it.r : 0));
        const path = (ps: Piece[]) => ps.map((p, i) => (i && Math.hypot(p.a.x - ps[i - 1].b.x, p.a.y - ps[i - 1].b.y) < 0.01 ? "" : `M${at(p.a)}`) + (p.c ? `Q${at(p.c)} ${at(p.b)}` : `L${at(p.b)}`)).join("");
        const whole = pieces(pts); hit.setAttribute("d", path(whole));
        // the way each end points: along its own piece
        const n = pts.length - 1, toward = (p: Pt, q: Pt) => { const l = Math.hypot(q.x - p.x, q.y - p.y); return { l: l || 1, u: l ? { x: (q.x - p.x) / l, y: (q.y - p.y) / l } : { x: 1, y: 0 } }; };
        const first = toward(C ?? pts.slice(1).find((p) => Math.hypot(p.x - pts[0].x, p.y - pts[0].y) > 0.01) ?? pts[n], pts[0]), last = toward(C ?? pts.slice(0, n).reverse().find((p) => Math.hypot(p.x - pts[n].x, p.y - pts[n].y) > 0.01) ?? pts[0], pts[n]);
        // a head at p, pointing along d, on a piece l long; answers where the line stops for it
        const put = (h: SVGPathElement, p: Pt, { u: d, l }: { u: Pt; l: number }): Pt => {
            const s = Math.min(headLen(it), l), q = (back: number, side: number): Pt => ({ x: p.x - d.x * back - d.y * side, y: p.y - d.y * back + d.x * side });
            if (it.head === "fill") { h.setAttribute("d", `M${at(p)}L${at(q(s, s * 0.45))}L${at(q(s, -s * 0.45))}Z`); return q(s * 0.8, 0); }
            if (it.head === "dot") { const r = n2(s * 0.4); h.setAttribute("d", `M${at(p)}A${r} ${r} 0 1 0 ${at(q(s * 0.8, 0))}A${r} ${r} 0 1 0 ${at(p)}Z`); return q(s * 0.4, 0); }
            if (it.head === "bar") { h.setAttribute("d", `M${at(q(0, s * 0.6))}L${at(q(0, -s * 0.6))}`); return p; }
            h.setAttribute("d", `M${at(q(s, s * 0.75))}L${at(p)}L${at(q(s, -s * 0.75))}`); return p;
        };
        const cut = [...pts]; if (h0) cut[0] = put(h0, pts[0], first); if (h1) cut[n] = put(h1, pts[n], last);
        let ps = pieces(cut), grip = hold?.on;
        if (word) {
            const r = word.getBoundingClientRect(), W = r.width / k + 12, H = r.height / k + 4, m = wordsAt(pts, hold?.on ?? null, !!C, W, H);
            word.setCssStyles({ left: px(m.x), top: px(m.y) }); watch(word);
            ps = outside(ps, { L: m.x - W / 2, T: m.y - H / 2, W, H });
            // the handle off the words: on the piece that bends, just past them
            if (hold && grip && Math.abs(grip.x - m.x) < W / 2 && Math.abs(grip.y - m.y) < H / 2) grip = C ? { x: grip.x + hold.way.x * ((Math.abs(hold.way.x) * W + Math.abs(hold.way.y) * H) / 2 + 6), y: grip.y + hold.way.y * ((Math.abs(hold.way.x) * W + Math.abs(hold.way.y) * H) / 2 + 6) } : hold.way.x ? { x: grip.x, y: m.y + H / 2 + 6 } : { x: m.x + W / 2 + 6, y: grip.y };
        }
        ln.setAttribute("d", path(ps));
        if (hold && grip) drawnBends.set(it, { at: { x: grip.x + parseFloat(el.style.left), y: grip.y + parseFloat(el.style.top) }, way: hold.way, bend: hold.bend }); else drawnBends.delete(it);
    });
    lines.set(el, draw);
    const win = el.ownerDocument.defaultView;
    if (win) { eye = new win.ResizeObserver(draw); watch(el.parentElement); }
};

// a point on an ellipse W × H, in by inset, at a degrees clockwise from the top
export const onArc = (W: number, H: number, a: number, inset = 0): Pt => { const r = a * Math.PI / 180; return { x: W / 2 + Math.max(0, W / 2 - inset) * Math.sin(r), y: H / 2 - Math.max(0, H / 2 - inset) * Math.cos(r) }; };
// a part of an ellipse: its slice in the fill, its outline along the curve only, inside the box as a whole ellipse's is
const drawArc = (t: Theme, el: HTMLElement, it: Item & { sweep: number }) => {
    el.addClass("is-arc");
    const svg = el.createSvg("svg"), sw = it.sw ?? 0, turn = Math.max(-360, Math.min(360, it.sweep)), a0 = it.start ?? 0;
    const pie = it.fill && it.fill !== "none" ? svg.createSvg("path", { attr: { stroke: "none" } }) : null, arc = sw ? svg.createSvg("path", { attr: { fill: "none", "stroke-width": sw, "stroke-linecap": it.cap === "round" ? "round" : "butt" } }) : null;
    if (pie) pie.style.fill = colorOf(t, it.fill);
    if (arc) arc.style.stroke = colorOf(t, it.stroke ?? "line");
    const n2 = (v: number) => String(Math.round(v * 100) / 100);
    const draw = () => {
        let W = typeof it.w === "number" ? it.w : 40, H = typeof it.h === "number" ? it.h : 40;
        if (it.w === "fill" || it.h === "fill") {   // as wide or as high as it is laid out
            const block = el.closest<HTMLElement>(".vl-block"), k = block ? block.getBoundingClientRect().width / parseFloat(block.style.width) : 0, r = flat(el, () => el.getBoundingClientRect()); if (!k) return;
            if (it.w === "fill") W = r.width / k; if (it.h === "fill") H = r.height / k;
        }
        // in halves, so a whole turn is drawn too
        const run = (inset: number, move: string) => {
            const rx = n2(Math.max(0, W / 2 - inset)), ry = n2(Math.max(0, H / 2 - inset)), at = (a: number) => { const p = onArc(W, H, a, inset); return `${n2(p.x)} ${n2(p.y)}`; }, to = (a: number) => `A${rx} ${ry} 0 0 ${turn < 0 ? 0 : 1} ${at(a)}`;
            return `${move}${at(a0)}${to(a0 + turn / 2)}${to(a0 + turn)}`;
        };
        const whole = Math.abs(turn) === 360;
        pie?.setAttribute("d", !turn ? "" : whole ? `${run(0, "M")}Z` : `M${n2(W / 2)} ${n2(H / 2)}${run(0, "L")}Z`);
        arc?.setAttribute("d", !turn ? "" : run(sw / 2, "M") + (whole ? "Z" : ""));
    };
    draw();
    if (it.w !== "fill" && it.h !== "fill") return;
    lines.set(el, draw);
    const win = el.ownerDocument.defaultView; if (win) new win.ResizeObserver(draw).observe(el);
};

// draw an item into its parent (a block, a row / column, a group); every element gets data-id, the top-level one data-top
// (an item in a group is placed as in a block, in the group's box, but is not top-level: data-in-group)
export const drawItem = (t: Theme, parent: HTMLElement, it: Item, inFlow?: "row" | "col", lineUp: "left" | "center" | "right" = "left", inGroup = false, mid = false): HTMLElement => {
    const el = parent.createDiv({ cls: `vl-it vl-i-${it.type}` + (it.lock ? " is-lock" : ""), attr: { "data-id": it.id } });
    if (isWire(it)) el.addClass("is-abs"); else if (inFlow) flow(el, it, inFlow); else { el.addClass("is-abs"); place(el, it); }
    const s = el.style;
    if (it.op !== undefined && it.op < 100) s.opacity = String(it.op / 100);
    if (turnOf(it)) { el.addClass("is-turned"); s.transform = `${s.transform} rotate(${turnOf(it)}deg)`.trim(); }   // last: about its middle, where it is
    switch (it.type) {
        case "text": {
            el.setText(it.v ?? "");
            s.fontFamily = fontOf(t, it.font);
            s.fontSize = px(it.size ?? 15);
            if (it.wt) s.fontWeight = String(it.wt);
            s.color = colorOf(t, it.color ?? "text");
            // the words line up by align, else with the item's gravity (in a row or column: centred when its anchor is, else with the column's alignment)
            const ax = axes(it.g)[0];
            s.textAlign = it.align ?? (inFlow ? (ax ? lineUp : "center") : ax < 0 ? "left" : ax > 0 ? "right" : "center");
            if (it.ls) s.letterSpacing = `${it.ls}em`;
            s.lineHeight = String(it.lh ?? 1.2);
            if (it.upper) s.textTransform = "uppercase";
            s.whiteSpace = typeof it.w === "number" || it.w === "fill" ? "pre-wrap" : "pre";
            // its own box: fill, outline, radius, padding; with a set height the text sits in the middle of it
            if (it.fill || it.sw || it.pad) {
                applyLook(t, s, it);
                if (it.pad) s.padding = px(it.pad);
                if ((typeof it.h === "number" || it.h === "fill") && !it.valign) { el.addClass("is-capbox"); s.justifyContent = s.textAlign === "center" ? "center" : s.textAlign === "right" ? "flex-end" : "flex-start"; }
            }
            if (it.valign && (typeof it.h === "number" || it.h === "fill")) {
                el.addClass("is-capbox"); s.setProperty("--vl-va", { top: "start", middle: "center", bottom: "end" }[it.valign]);
                s.justifyContent = s.textAlign === "center" ? "center" : s.textAlign === "right" ? "flex-end" : "flex-start";
            }
            // in the middle of a row, or anchored to the middle (a number on a circle): centred by its capitals, as an icon is
            // by its drawing (a font's line box has more room over the letters than under them, or the other way round).
            // Its box keeps its size
            if ((mid || (!inFlow && axes(it.g)[1] === 0)) && typeof it.h !== "number" && it.h !== "fill") {
                el.addClass("is-capmid");
                s.setProperty("--vl-tl", String(it.lh ?? 1.2));
                if (it.pad) { s.padding = ""; s.paddingInline = px(it.pad); s.setProperty("--vl-tp", px(it.pad)); }   // above and below: the stylesheet's
            }
            break;
        }
        case "rect": case "ellipse": {
            if (isArc(it)) drawArc(t, el, it); else s.background = colorOf(t, it.fill);
            if (it.sw && !isArc(it)) s.border = `${px(it.sw)} solid ${colorOf(t, it.stroke ?? "line")}`;
            s.borderRadius = it.type === "ellipse" ? "50%" : radiusOf(it.r);
            if (it.w === "hug" || it.w === undefined) s.width = "40px";
            if (it.h === "hug" || it.h === undefined) s.height = "40px";
            break;
        }
        case "line": {
            if (isWire(it) || it.arrow || it.dash || it.v) drawLine(t, el, it); else s.background = colorOf(t, it.fill ?? "line");
            if (it.h === "hug" || it.h === undefined) s.height = "1px";
            if (it.w === "hug" || it.w === undefined) s.width = "40px";
            break;
        }
        case "img": {
            // a soft tile with an image icon while the picture loads, or when it can not be loaded; never a broken glyph
            s.borderRadius = radiusOf(it.r);
            if (it.w === "hug" || it.w === undefined) s.width = "80px";
            if (it.h === "hug" || it.h === undefined) s.height = "80px";
            setIcon(el.createDiv({ cls: "vl-imgph" }), "image");
            const url = pictureUrl(it.src);
            if (!url) break;
            const im = el.createEl("img", { attr: { alt: "", draggable: "false", decoding: "async" } });
            im.style.objectFit = it.fit ?? "cover";
            im.style.objectPosition = it.pos?.trim() || "center";
            const ok = () => { loaded.add(url); el.addClass("is-loaded"); };
            const bad = () => { loaded.delete(url); im.remove(); el.removeClass("is-loaded"); el.addClass("is-broken"); const ph = el.querySelector<HTMLElement>(".vl-imgph"); if (ph) { ph.empty(); setIcon(ph, "image-off"); } };
            im.addEventListener("load", ok, { once: true });
            im.addEventListener("error", bad, { once: true });
            if (loaded.has(url)) el.addClass("is-loaded");
            im.src = url;
            if (im.complete && im.naturalWidth) ok();
            break;
        }
        case "icon": {
            // a Lucide icon by name (Obsidian's set); an unknown name is a small "?" box, not nothing
            const sz = px(it.size ?? 20);
            s.width = sz; s.height = sz;
            s.color = colorOf(t, it.color ?? "text");
            s.setProperty("--icon-size", sz);
            if (it.sw) s.setProperty("--icon-stroke", px(it.sw));
            const name = (it.name ?? "").trim();
            if (name) setIcon(el, name);
            if (!el.querySelector("svg")) { el.empty(); el.addClass("is-unknown"); el.setText("?"); }
            break;
        }
        case "row": case "col": {
            s.display = "flex";
            s.flexDirection = it.type === "row" ? "row" : "column";
            s.gap = px(it.gap ?? 0);
            if (it.pad) s.padding = px(it.pad);
            s.alignItems = { start: "flex-start", center: "center", end: "flex-end" }[it.cross ?? "start"];
            s.justifyContent = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" }[it.main ?? "start"];
            if (it.fill) s.background = colorOf(t, it.fill);
            if (it.sw) s.border = `${px(it.sw)} solid ${colorOf(t, it.stroke ?? "line")}`;
            if (it.r) s.borderRadius = radiusOf(it.r);
            const up = it.type === "col" ? ({ start: "left", center: "center", end: "right" } as const)[it.cross ?? "start"] : "left";
            for (const c of it.items ?? []) drawItem(t, el, c, it.type, up, false, it.type === "row" && it.cross === "center");
            break;
        }
        case "group": {
            // its box is the room its items are placed in (by gravity, as in a block); nothing of its own is drawn
            if (typeof it.w !== "number" && it.w !== "fill") s.width = "40px";
            if (typeof it.h !== "number" && it.h !== "fill") s.height = "40px";
            for (const c of it.items ?? []) drawItem(t, el, c, undefined, "left", true);
            break;
        }
    }
    if (inGroup) el.setAttr("data-in-group", "1");
    else if (!inFlow) el.setAttr("data-top", "1");
    return el;
};
