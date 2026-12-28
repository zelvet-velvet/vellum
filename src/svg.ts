import { asData, Area, fontRules } from "./export";

// A drawn element as an SVG of real shapes, text and paths, one that a drawing tool can open and change (the SVG a PNG is
// made from wraps the page's own elements: only a browser draws that). Read from the elements as they are laid out, out of
// sight, in a copy made for this: it may be changed on the way

type Box = { x: number; y: number; w: number; h: number };
type Radii = [number, number][];   // rx, ry: top left, top right, bottom right, bottom left
type Ink = { c: string; a: number };

const n = (v: number) => String(Math.round(v * 100) / 100 || 0);
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v: string) => parseFloat(v) || 0;
// a list in CSS, split at its own commas (not those in brackets)
const parts = (v: string, by = ","): string[] => {
    const out: string[] = []; let deep = 0, at = "";
    for (const c of v) { if (c === "(") deep++; if (c === ")") deep--; if (c === by && !deep) { if (at.trim()) out.push(at.trim()); at = ""; } else at += c; }
    if (at.trim()) out.push(at.trim());
    return out;
};

// any CSS colour as #rrggbb and how solid it is
const inks = new Map<string, Ink>();
let dot: CanvasRenderingContext2D | null = null;
const ink = (v: string): Ink => {
    let k = inks.get(v); if (k) return k;
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(v), hex = (c: number[]) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
    if (m) k = { c: hex([+m[1], +m[2], +m[3]]), a: m[4] === undefined ? 1 : +m[4] };
    else {
        if (!dot) { const c = createEl("canvas"); c.width = c.height = 1; dot = c.getContext("2d", { willReadFrequently: true }); }
        if (!dot || !v || v === "none") return { c: "#000000", a: 0 };
        dot.clearRect(0, 0, 1, 1); dot.fillStyle = "transparent"; dot.fillStyle = v; dot.fillRect(0, 0, 1, 1);
        const d = dot.getImageData(0, 0, 1, 1).data; k = { c: hex([d[0], d[1], d[2]]), a: Math.round(d[3] / 2.55) / 100 };
    }
    inks.set(v, k); return k;
};
const paint = (what: "fill" | "stroke", k: Ink) => `${what}="${k.c}"${k.a < 1 ? ` ${what}-opacity="${n(k.a)}"` : ""}`;

const grown = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: Math.max(0, b.w + 2 * by), h: Math.max(0, b.h + 2 * by) });
const grownR = (r: Radii, by: number): Radii => r.map(([a, b]) => [a ? Math.max(0, a + by) : 0, b ? Math.max(0, b + by) : 0]);
const same = (r: Radii) => r.every(([a, b]) => Math.abs(a - r[0][0]) < 0.01 && Math.abs(b - r[0][1]) < 0.01);
const outline = (b: Box, r: Radii) => {
    const [[a, A], [c, C], [d, D], [e, E]] = r, R = b.x + b.w, B = b.y + b.h, arc = (x: number, y: number, tx: number, ty: number) => (x && y ? `A${n(x)} ${n(y)} 0 0 1 ${n(tx)} ${n(ty)}` : `L${n(tx)} ${n(ty)}`);
    return `M${n(b.x + a)} ${n(b.y)}H${n(R - c)}${arc(c, C, R, b.y + C)}V${n(B - D)}${arc(d, D, R - d, B)}H${n(b.x + e)}${arc(e, E, b.x, B - E)}V${n(b.y + A)}${arc(a, A, b.x + a, b.y)}Z`;
};
// a box with its corners: a rect when it can be one
const shape = (b: Box, r: Radii, look: string) => {
    if (b.w <= 0 || b.h <= 0) return "";
    if (!same(r)) return `<path d="${outline(b, r)}" ${look}/>`;
    const [rx, ry] = r[0]; if (rx && Math.abs(rx - b.w / 2) < 0.01 && Math.abs(ry - b.h / 2) < 0.01) return `<ellipse cx="${n(b.x + rx)}" cy="${n(b.y + ry)}" rx="${n(rx)}" ry="${n(ry)}" ${look}/>`;
    return `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}"${rx ? ` rx="${n(rx)}"` : ""}${ry && Math.abs(rx - ry) > 0.01 ? ` ry="${n(ry)}"` : ""} ${look}/>`;
};
const SHAPES = new Set(["path", "line", "circle", "ellipse", "rect", "polyline", "polygon"]);
const GEOMETRY = ["d", "x", "y", "width", "height", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2", "points", "transform"];

// pre: before the names its parts call each other by, when several stand in one page
export const toShapes = async (root: HTMLElement, at: Area, back?: string, pre = ""): Promise<{ svg: string; skipped: number }> => {
    const win = root.win, defs: string[] = [], families = new Set<string>(), chars = new Set<number>(), names = new Set<string>(), pics = new Map<HTMLImageElement, string>();
    let ids = 0, skipped = 0;
    await Promise.all(Array.from(root.querySelectorAll("img")).map(async (im) => { try { pics.set(im, await asData(im.currentSrc || im.src)); } catch { /* left out */ } }));
    // measured unturned; the turn is written on the item's group
    const turns = new Map<Element, number>();
    root.querySelectorAll<HTMLElement>(".is-turned").forEach((e) => { const m = / ?rotate\(([-\d.]+)deg\)$/.exec(e.style.transform); if (m) { turns.set(e, +m[1]); e.setCssStyles({ transform: e.style.transform.slice(0, m.index) }); } });
    const o = root.getBoundingClientRect(), boxOf = (r: DOMRect): Box => ({ x: r.left - o.left - at.x, y: r.top - o.top - at.y, w: r.width, h: r.height });
    const pen = createEl("canvas").getContext("2d");
    const layer = (name: string) => { const base = name.trim().replace(/\s+/g, " ") || "Layer"; let x = base, i = 2; while (names.has(x)) x = `${base} ${i++}`; names.add(x); return esc(x); };
    const radii = (cs: CSSStyleDeclaration, b: Box, s: number): Radii => {
        const one = (v: string): [number, number] => { const [a, c = a] = v.split(" "), to = (t: string, side: number) => (t.endsWith("%") ? num(t) / 100 * side : num(t) * s); return [to(a, b.w), to(c, b.h)]; };
        const r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(one);
        const f = Math.min(1, b.w / (r[0][0] + r[1][0] || 1e-9), b.w / (r[3][0] + r[2][0] || 1e-9), b.h / (r[0][1] + r[3][1] || 1e-9), b.h / (r[1][1] + r[2][1] || 1e-9));
        return r.map(([x, y]) => [x * f, y * f]);
    };
    const clip = (b: Box, r: Radii) => { const id = `${pre}clip${ids++}`; defs.push(`<clipPath id="${id}">${shape(b, r, "")}</clipPath>`); return `clip-path="url(#${id})"`; };

    // ---- a box's own look: shadows round it, fill, gradients, shadows in it, borders, outline
    const shadows = (cs: CSSStyleDeclaration, b: Box, r: Radii, s: number, inset: boolean) => parts(cs.boxShadow === "none" ? "" : cs.boxShadow).reverse().map((v) => {
        if (/\binset\b/.test(v) !== inset) return "";
        const m = /^(.*?\)|#\w+|[a-z]+)\s+(-?[\d.e-]+)px\s+(-?[\d.e-]+)px\s+([\d.e-]+)px\s+(-?[\d.e-]+)px/.exec(v); if (!m) return "";
        const k = ink(m[1]), [dx, dy, blur, spread] = m.slice(2, 6).map((t) => +t * s); if (!k.a || (!dx && !dy && !blur && !spread)) return "";
        if (inset) {
            if (!dx && !dy && !blur) return shape(grown(b, -spread / 2), grownR(r, -spread / 2), `fill="none" ${paint("stroke", k)} stroke-width="${n(spread)}"`);
            if (blur) { skipped++; return ""; }
            const hole = grown({ ...b, x: b.x + dx, y: b.y + dy }, -spread); return `<path fill-rule="evenodd" d="${outline(b, r)}${outline(hole, grownR(r, -spread))}" ${paint("fill", k)}/>`;
        }
        const big = grown({ ...b, x: b.x + dx, y: b.y + dy }, spread), R = grownR(r, spread);
        if (blur) { const id = `${pre}blur${ids++}`; defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n(blur / 2)}"/></filter>`); return shape(big, R, `${paint("fill", k)} filter="url(#${id})"`); }
        if (!dx && !dy) return shape(grown(b, spread / 2), grownR(r, spread / 2), `fill="none" ${paint("stroke", k)} stroke-width="${n(spread)}"`);
        return `<path fill-rule="evenodd" d="${outline(big, R)}${outline(b, r)}" ${paint("fill", k)}/>`;
    }).join("");
    const gradients = (cs: CSSStyleDeclaration, b: Box, r: Radii, s: number) => {
        const list = parts(cs.backgroundImage), pos = parts(cs.backgroundPosition), size = parts(cs.backgroundSize);
        return list.map((g, i) => {
            if (g === "none") return "";
            const m = /^linear-gradient\((.*)\)$/.exec(g); if (!m) { skipped++; return ""; }
            const args = parts(m[1]); let deg = 180;
            const dir = /^(-?[\d.]+)deg$/.exec(args[0]), to = /^to (.+)$/.exec(args[0]);
            if (dir) { deg = +dir[1]; args.shift(); }
            else if (to) { const x = (/right/.test(to[1]) ? 1 : 0) - (/left/.test(to[1]) ? 1 : 0), y = (/bottom/.test(to[1]) ? 1 : 0) - (/top/.test(to[1]) ? 1 : 0); deg = Math.atan2(x, -y) * 180 / Math.PI; args.shift(); }
            const [sw = "auto", sh = "auto"] = parts(size[i % size.length] ?? "auto", " "), len = (v: string, side: number) => (v === "auto" ? side : v.endsWith("%") ? num(v) / 100 * side : num(v) * s);
            const w = len(sw, b.w), h = len(sh, b.h), [px = "0%", py = "0%"] = parts(pos[i % pos.length] ?? "0% 0%", " "), off = (v: string, room: number) => (v.endsWith("%") ? num(v) / 100 * room : num(v) * s);
            const q: Box = { x: b.x + off(px, b.w - w), y: b.y + off(py, b.h - h), w, h }, whole = Math.abs(w - b.w) < 0.01 && Math.abs(h - b.h) < 0.01;
            const stops = args.map((a) => { const t = /^(.*?)(?:\s+(-?[\d.]+)(%|px))?$/.exec(a)!; return { k: ink(t[1]), at: t[2] === undefined ? null : t[3] === "%" ? +t[2] / 100 : null }; });
            let look = paint("fill", stops[0].k);
            if (stops.some((t) => t.k.c !== stops[0].k.c || t.k.a !== stops[0].k.a)) {
                const a = deg * Math.PI / 180, l = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2, cx = q.x + w / 2, cy = q.y + h / 2, id = `${pre}fade${ids++}`;
                stops[0].at ??= 0; stops[stops.length - 1].at ??= 1;
                for (let j = 1; j < stops.length; j++) if (stops[j].at === null) { let z = j; while (stops[z].at === null) z++; const from = stops[j - 1].at!; stops[j].at = from + (stops[z].at! - from) / (z - j + 1); }
                defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(cx - Math.sin(a) * l)}" y1="${n(cy + Math.cos(a) * l)}" x2="${n(cx + Math.sin(a) * l)}" y2="${n(cy - Math.cos(a) * l)}">${stops.map((t) => `<stop offset="${n(t.at!)}" stop-color="${t.k.c}"${t.k.a < 1 ? ` stop-opacity="${n(t.k.a)}"` : ""}/>`).join("")}</linearGradient>`);
                look = `fill="url(#${id})"`;
            } else if (!stops[0].k.a) return "";
            if (whole) return shape(q, r, look);
            const bit = shape(q, [[0, 0], [0, 0], [0, 0], [0, 0]], look); return r.some(([x]) => x) ? `<g ${clip(b, r)}>${bit}</g>` : bit;
        }).reverse().join("");
    };
    const dashes = (style: string, w: number) => (style === "dashed" ? ` stroke-dasharray="${n(2 * w)} ${n(2 * w)}"` : style === "dotted" ? ` stroke-dasharray="0 ${n(2 * w)}" stroke-linecap="round"` : "");
    const borders = (cs: CSSStyleDeclaration, b: Box, r: Radii, s: number) => {
        const side = (k: string) => ({ w: cs.getPropertyValue(`border-${k}-style`) === "none" ? 0 : num(cs.getPropertyValue(`border-${k}-width`)) * s, style: cs.getPropertyValue(`border-${k}-style`), k: ink(cs.getPropertyValue(`border-${k}-color`)) });
        const [t, R, B, l] = ["top", "right", "bottom", "left"].map(side), all = [t, R, B, l]; if (all.every((x) => !x.w)) return "";
        if (all.every((x) => x.w === t.w && x.style === t.style && x.k.c === t.k.c && x.k.a === t.k.a)) return t.k.a ? shape(grown(b, -t.w / 2), grownR(r, -t.w / 2), `fill="none" ${paint("stroke", t.k)} stroke-width="${n(t.w)}"${dashes(t.style, t.w)}`) : "";
        // sides of their own: each a piece with its corners cut
        const X = b.x + b.w, Y = b.y + b.h, i = { l: b.x + l.w, t: b.y + t.w, r: X - R.w, b: Y - B.w }, piece = (x: typeof t, p: number[]) => (x.w && x.k.a ? `<path d="M${n(p[0])} ${n(p[1])}L${n(p[2])} ${n(p[3])}L${n(p[4])} ${n(p[5])}L${n(p[6])} ${n(p[7])}Z" ${paint("fill", x.k)}/>` : "");
        const dashed = (x: typeof t, p: number[]) => (x.w && x.k.a ? `<path d="M${n(p[0])} ${n(p[1])}L${n(p[2])} ${n(p[3])}" fill="none" ${paint("stroke", x.k)} stroke-width="${n(x.w)}"${dashes(x.style, x.w)}/>` : "");
        const one = (x: typeof t, solid: number[], line: number[]) => (x.style === "dashed" || x.style === "dotted" ? dashed(x, line) : piece(x, solid));
        const bits = one(t, [b.x, b.y, X, b.y, i.r, i.t, i.l, i.t], [b.x, b.y + t.w / 2, X, b.y + t.w / 2]) + one(R, [X, b.y, X, Y, i.r, i.b, i.r, i.t], [X - R.w / 2, b.y, X - R.w / 2, Y])
            + one(B, [X, Y, b.x, Y, i.l, i.b, i.r, i.b], [b.x, Y - B.w / 2, X, Y - B.w / 2]) + one(l, [b.x, Y, b.x, b.y, i.l, i.t, i.l, i.b], [b.x + l.w / 2, b.y, b.x + l.w / 2, Y]);
        return r.some(([x]) => x) ? `<g ${clip(b, r)}>${bits}</g>` : bits;
    };

    // ---- words: a line at a time, where the browser put it
    const words = (t: Text, cs: CSSStyleDeclaration, s: number): string => {
        const k = ink(cs.color), text = t.data; if (!text.trim() || !k.a || !pen) return "";
        const range = t.ownerDocument.createRange(), lines: { x: number; top: number; h: number; t: string }[] = [];
        let i = 0;
        for (const c of text) {
            range.setStart(t, i); i += c.length; range.setEnd(t, i);
            const q = range.getClientRects(), r = q[q.length - 1], space = /\s/.test(c); let line = lines[lines.length - 1];
            if (c === "\n" || (space && (!r || !r.width))) continue;
            if (r && (!line || Math.abs(r.top - line.top) > r.height / 2)) { if (space) continue; line = { x: r.left, top: r.top, h: r.height, t: "" }; lines.push(line); }
            if (!line) continue;
            if (r?.width) line.x = Math.min(line.x, r.left);
            line.t += c;
        }
        const size = num(cs.fontSize), family = cs.fontFamily.replace(/"\?\?",\s*/g, ""), up = cs.textTransform, set = (v: string) => (up === "uppercase" ? v.toUpperCase() : up === "lowercase" ? v.toLowerCase() : up === "capitalize" ? v.replace(/(^|\s)\S/g, (x) => x.toUpperCase()) : v);
        for (const f of family.split(",")) families.add(f.trim().replace(/^["']|["']$/g, "").toLowerCase());
        pen.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${family}`;
        const rise = Math.round(pen.measureText("x").fontBoundingBoxAscent), ls = num(cs.letterSpacing), more = ["font-feature-settings", "font-variant-numeric", "font-variation-settings"].map((p) => [p, cs.getPropertyValue(p)]).filter(([, v]) => v && v !== "normal").map(([p, v]) => `${p}:${v}`).join(";");
        return lines.map((l) => {
            const v = set(l.t.replace(/\s+$/, "")); for (const c of v) chars.add(c.codePointAt(0)!);
            return `<text x="${n(l.x - o.left - at.x)}" y="${n(l.top - o.top - at.y + rise * s)}" font-family="${esc(family)}" font-size="${n(size * s)}"${cs.fontWeight !== "400" ? ` font-weight="${cs.fontWeight}"` : ""}${cs.fontStyle !== "normal" ? ` font-style="${cs.fontStyle}"` : ""}${ls ? ` letter-spacing="${n(ls * s)}"` : ""} ${paint("fill", k)}${more ? ` style="${esc(more)}"` : ""} xml:space="preserve">${esc(v)}</text>`;
        }).join("");
    };

    // ---- an icon, a line: its paths, with the look the stylesheet gives them
    const drawing = (svg: SVGSVGElement, s: number): string => {
        const b = boxOf(svg.getBoundingClientRect()), v = svg.viewBox.baseVal, has = v && v.width > 0 && v.height > 0, k = has ? Math.min(b.w / v.width, b.h / v.height) : s; if (!k) return "";
        const x = b.x + (has ? (b.w - v.width * k) / 2 - v.x * k : 0), y = b.y + (has ? (b.h - v.height * k) / 2 - v.y * k : 0);
        const each = (e: Element): string => {
            if (e.hasClass("vl-lhit")) return "";
            const cs = win.getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden") return "";
            const op = num(cs.opacity) < 1 ? ` opacity="${n(num(cs.opacity))}"` : "", geo = GEOMETRY.map((a) => [a, e.getAttribute(a)]).filter(([, t]) => t !== null).map(([a, t]) => ` ${a}="${esc(t!)}"`).join("");
            if (e.tagName === "g") { const inner = Array.from(e.children).map(each).join(""); return inner && (op || geo) ? `<g${geo}${op}>${inner}</g>` : inner; }
            if (!SHAPES.has(e.tagName) || (e.tagName === "path" && !e.getAttribute("d"))) return "";
            const f = cs.fill === "none" ? null : ink(cs.fill), st = cs.stroke === "none" ? null : ink(cs.stroke), line = !!st?.a && num(cs.strokeWidth) > 0; if (!f?.a && !line) return "";
            const fo = num(cs.fillOpacity), so = num(cs.strokeOpacity);
            let look = f?.a ? paint("fill", { c: f.c, a: f.a * fo }) + (cs.fillRule === "evenodd" ? ` fill-rule="evenodd"` : "") : `fill="none"`;
            if (line) look += ` ${paint("stroke", { c: st.c, a: st.a * so })} stroke-width="${n(num(cs.strokeWidth))}"${cs.strokeLinecap !== "butt" ? ` stroke-linecap="${cs.strokeLinecap}"` : ""}${cs.strokeLinejoin !== "miter" ? ` stroke-linejoin="${cs.strokeLinejoin}"` : ""}${cs.strokeDasharray !== "none" ? ` stroke-dasharray="${cs.strokeDasharray.replace(/px/g, "")}"` : ""}`;
            return `<${e.tagName}${geo} ${look}${op}/>`;
        };
        const inner = Array.from(svg.children).map(each).join(""), one = Math.abs(k - 1) < 1e-4;
        return inner ? `<g transform="translate(${n(x)} ${n(y)})${one ? "" : ` scale(${Math.round(k * 1e5) / 1e5})`}">${inner}</g>` : "";
    };
    const picture = (im: HTMLImageElement, cs: CSSStyleDeclaration): string => {
        const src = pics.get(im), b = boxOf(im.getBoundingClientRect()), nw = im.naturalWidth, nh = im.naturalHeight; if (!src || !b.w || !b.h) return "";
        const fit = cs.objectFit, k = nw && nh && fit !== "fill" ? (fit === "cover" ? Math.max(b.w / nw, b.h / nh) : Math.min(b.w / nw, b.h / nh)) : 0, w = k ? nw * k : b.w, h = k ? nh * k : b.h;
        const [px = "50%", py = "50%"] = cs.objectPosition.split(" "), off = (v: string, room: number) => (v.endsWith("%") ? num(v) / 100 * room : num(v));
        const out = `<image x="${n(b.x + off(px, b.w - w))}" y="${n(b.y + off(py, b.h - h))}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none" href="${src}"/>`;
        return w > b.w + 0.1 || h > b.h + 0.1 ? `<g ${clip(b, [[0, 0], [0, 0], [0, 0], [0, 0]])}>${out}</g>` : out;
    };

    // a ::before or ::after placed on its own has no box to measure: a real element in its place has
    const stand = (el: HTMLElement) => {
        for (const which of ["::before", "::after"] as const) {
            const ps = win.getComputedStyle(el, which); if (!ps.content || ps.content === "none" || ps.content === "normal" || ps.display === "none" || (ps.position !== "absolute" && ps.position !== "fixed")) continue;
            const x = createSpan();
            for (const k of Array.from(ps)) x.style.setProperty(k, ps.getPropertyValue(k));
            x.textContent = /^"(.*)"$/.exec(ps.content)?.[1] ?? "";
            if (which === "::before") el.prepend(x); else el.append(x);
        }
    };
    // does anything in it go past its box, or into its rounded corners?
    const spills = (el: HTMLElement, b: Box, r: Radii) => Array.from(el.querySelectorAll("*")).some((e) => {
        if (e.hasClass("vl-lhit") || turns.has(e)) return turns.has(e);
        const q = boxOf(e.getBoundingClientRect()); if (!q.w && !q.h) return false;
        const by = e.namespaceURI === "http://www.w3.org/2000/svg" ? 3 : -0.05, L = q.x - b.x - by, T = q.y - b.y - by, R = b.x + b.w - q.x - q.w - by, B = b.y + b.h - q.y - q.h - by;
        if (L < 0 || T < 0 || R < 0 || B < 0) return true;
        const cut = (x: number, y: number, [rx, ry]: [number, number]) => rx > 0 && x < rx * 0.3 && y < ry * 0.3;
        return cut(L, T, r[0]) || cut(R, T, r[1]) || cut(R, B, r[2]) || cut(L, B, r[3]);
    });

    const draw = (el: HTMLElement, s0: number): string => {
        const cs = win.getComputedStyle(el); if (cs.display === "none") return "";
        const m = /^matrix\(([-\d.e]+), ([-\d.e]+), ([-\d.e]+), ([-\d.e]+)/.exec(cs.transform), s = s0 * (m ? Math.hypot(+m[1], +m[2]) : 1) * (num(cs.zoom) || 1);
        const seen = cs.visibility !== "hidden", op = num(cs.opacity); if (!op) return "";
        const b = boxOf(el.getBoundingClientRect()), r = radii(cs, b, s);
        let own = "", inner = "";
        if (seen && b.w > 0 && b.h > 0) {
            const bg = ink(cs.backgroundColor);
            own = shadows(cs, b, r, s, false) + (bg.a ? shape(b, r, paint("fill", bg)) : "") + (cs.backgroundImage !== "none" ? gradients(cs, b, r, s) : "") + shadows(cs, b, r, s, true) + borders(cs, b, r, s);
        }
        if (el.instanceOf(HTMLImageElement)) inner = seen ? picture(el, cs) : "";
        else {
            stand(el);
            // painted as CSS does: what is in the flow, then what is placed, by its z-index
            const kids = Array.from(el.childNodes).map((c, i) => {
                if (c.nodeType !== 1) return { c, i, z: 0, up: 0 };
                const k = win.getComputedStyle(c as Element), up = k.position !== "static" || k.transform !== "none" || num(k.opacity) < 1 ? 1 : 0; return { c, i, z: up || el.ownerDocument.defaultView!.getComputedStyle(el).display.includes("flex") ? parseInt(k.zIndex) || 0 : 0, up };
            }).sort((a, c) => a.z - c.z || a.up - c.up || a.i - c.i);
            for (const { c } of kids) {
                if (c.nodeType === 3) { if (seen) inner += words(c as Text, cs, s); }
                else if (c.nodeType === 1) inner += (c as Element).instanceOf(SVGSVGElement) ? svgIn(c as SVGSVGElement, s) : draw(c as HTMLElement, s);
            }
        }
        if (inner && cs.overflowX !== "visible" && b.w > 0 && b.h > 0 && spills(el, b, r)) {
            const e = Math.min(num(cs.borderTopWidth), num(cs.borderLeftWidth)) * s; inner = `<g ${clip(grown(b, -e), grownR(r, -e))}>${inner}</g>`;
        }
        if (seen && cs.outlineStyle !== "none" && num(cs.outlineWidth)) { const w = num(cs.outlineWidth) * s, k = ink(cs.outlineColor), by = num(cs.outlineOffset) * s + w / 2; if (k.a) inner += shape(grown(b, by), grownR(r, by), `fill="none" ${paint("stroke", k)} stroke-width="${n(w)}"${dashes(cs.outlineStyle, w)}`); }
        const out = own + inner; if (!out) return "";
        const turn = turns.get(el), name = el.dataset.layer, attrs = `${name ? ` id="${layer(name)}"` : ""}${op < 1 ? ` opacity="${n(op)}"` : ""}${turn ? ` transform="rotate(${n(turn)} ${n(b.x + b.w / 2)} ${n(b.y + b.h / 2)})"` : ""}`;
        return attrs ? `<g${attrs}>${out}</g>` : out;
    };
    const svgIn = (e: SVGSVGElement, s: number) => {
        const cs = win.getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || !num(cs.opacity)) return "";
        const d = drawing(e, s * (num(cs.zoom) || 1)); return d && num(cs.opacity) < 1 ? `<g opacity="${n(num(cs.opacity))}">${d}</g>` : d;
    };

    const body = draw(root, 1), fonts = await fontRules(root.doc, families, chars);
    const under = back ? `<rect width="${n(at.w)}" height="${n(at.h)}" ${paint("fill", ink(back))}/>` : "";
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${n(at.w)}" height="${n(at.h)}" viewBox="0 0 ${n(at.w)} ${n(at.h)}">${fonts ? `<style>${esc(fonts).replace(/&quot;/g, '"')}</style>` : ""}${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${under}${body}</svg>\n`, skipped };
};
