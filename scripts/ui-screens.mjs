// Vellum's own interface as Vellum screens (skill vl-design): every mode, window, panel and settings tab, measured from
// the running plugin, so a change is designed there first. The ribbon button opens the editor in its own window, as the user
// does, on a made-up design, and the window closes at the end; the user's own designs and settings are not touched
// (What's new starts the plugin again, never with an editor open). Needs Obsidian with --remote-debugging-port=9222 and this build installed.
//   node scripts/ui-screens.mjs <part of the vault window's title> --out <the design's folder> [--only id,id] [--force] [--port 9222]
// Colours are named as the editor themes name them (EDITOR_THEMES, UI_COLORS in render.ts): each screen is measured twice,
// in the Dark theme and in one where every colour is different, so a name is never guessed from two alike.
// A screen with changes not committed is left alone (--force: written over); a mock always is. A screen in the design under the
// same name keeps its id, so what links to it still does.
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import esbuild from "esbuild";

const args = process.argv.slice(2), flag = (n) => { const i = args.indexOf(n); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const only = flag("--only")?.split(","), out = flag("--out"), temp = flag("--temp") ?? "Vellum UI capture", port = flag("--port") ?? "9222", force = args.includes("--force");
const title = args.find((a) => !a.startsWith("--"));
if (!title || !out) { console.error("usage: node scripts/ui-screens.mjs <window title part> --out <the design's folder> [--only id,id] [--temp vault folder for the made-up design] [--force] [--port 9222]"); process.exit(1); }

// the themes and the file writer, from the plugin's own source
const built = await esbuild.build({
    stdin: { contents: `export { EDITOR_THEMES, UI_COLORS, UI_DERIVED } from "./src/render"; export { pageText } from "./src/store"; export { newsSince } from "./src/news";`, resolveDir: ".", loader: "ts" },
    bundle: true, format: "esm", write: false, logLevel: "error",
    plugins: [{ name: "no-obsidian", setup(b) { b.onResolve({ filter: /^obsidian$/ }, () => ({ path: "obsidian", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "module.exports = new Proxy({}, { get: () => class {} })", loader: "js" })); } }],
});
const { EDITOR_THEMES, UI_COLORS, UI_DERIVED, pageText, newsSince } = await import("data:text/javascript;base64," + Buffer.from(built.outputFiles[0].text).toString("base64"));

const W = 1280, H = 800, WINDOW = `custom-${W}x${H}-window`;
// a design made up for the pictures (a tea shop's app): a frame, sub screens, two options, a change of the agent's, an edit
const T = (id, v, o = {}) => ({ id, type: "text", v, color: "#E6E3DC", ...o }), row = (id, name, price, y) => ({ id, name, kind: "list", x: 16, y, w: 370, h: 64, fill: "#26262B", r: 12, items: [{ id: id + "i", type: "icon", name: "leaf", g: "l", dx: 16, size: 22, color: "#8FBF7F" }, T(id + "n", name, { g: "l", dx: 52, size: 16, wt: 600 }), T(id + "p", price, { g: "r", dx: 16, size: 16 })] });
const page = (id, name, o, blocks) => ({ id, name, bg: "#18181B", ...o, blocks: [{ id: "head", name: "Title", kind: "nav", x: 16, y: 70, w: 370, h: 44, items: [T("h1", name, { g: "l", size: 28, wt: 700 })] }, ...blocks] });
const button = (id, v, y) => ({ id, name: v, kind: "action", x: 16, y, w: 370, h: 52, fill: "#8FBF7F", r: 14, items: [T(id + "t", v, { g: "c", size: 17, wt: 700, color: "#18181B" })] });
const DEMO = [
    page("menu", "Menu", { marks: [{ id: "m1", kind: "note", x: 370, y: 160, tx: 60, ty: 0, side: "right", text: "Sort by season?" }] }, [row("a", "Green tea", "$4", 130), row("b", "Oolong", "$5", 206), row("c", "Black tea", "$4", 282), button("go", "Open the basket", 780)]),
    page("tea", "Oolong", { parent: "menu", link: "tap a tea" }, [{ id: "pic", name: "Picture", kind: "hero", x: 16, y: 130, w: 370, h: 220, fill: "#26262B", r: 16, items: [{ id: "cup", type: "icon", name: "cup-soda", g: "c", size: 90, color: "#8FBF7F" }] }, button("add", "Add to the basket", 780)]),
    page("basket", "Basket", { parent: "menu", link: "Open the basket" }, [row("a", "Oolong", "$5", 130), row("b", "Green tea", "$8", 206), button("pay", "Pay $13", 780)]),
    page("pay-a", "Pay · one page", { parent: "basket", mock: true }, [row("a", "Card", "", 130), button("ok", "Pay", 780)]),
    page("pay-b", "Pay · steps", { parent: "basket", mock: true }, [row("a", "1 How", "", 130), row("b", "2 Where", "", 206), button("ok", "Next", 780)]),
];
const before = structuredClone(DEMO[1]); before.blocks[1].h = 180;
const edited = structuredClone(DEMO[2]); edited.blocks[3].y = 740;

// ---- in the page. Each scene puts the editor in a state; `parts` are what becomes a block each
const inPage = async (o) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), v = app.vault, DIR = o.dir, done = [], tools = { blends: {} }, out = [], missed = [];
    const plugin = app.plugins.plugins.vellum; if (!plugin) return { error: "Vellum is not on in that vault" };
    if (v.getAbstractFileByPath(DIR)) return { error: `${DIR} is there already: look at it, then remove it` };
    const top = DIR.split("/")[0], topNew = !v.getAbstractFileByPath(top), kept = {}, folder = plugin.settings.folder, opens = plugin.settings.opens;
    for (const k of ["vellum:settab", "vellum:setgeneral", "vellum:setapp", "vellum:secstate"]) kept[k] = app.loadLocalStorage(k);
    const still = document.head.createEl("style", { text: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
    const onLeaf = app.workspace.activeLeaf; let leaf;
    try {
        if (topNew) await v.createFolder(top);
        for (const d of [DIR, `${DIR}/_before`, `${DIR}/_edited`]) await v.createFolder(d);
        for (const [p, t] of o.files) await v.create(`${DIR}/${p}`, t);
        // ---- the colours: the theme's own variables on an element
        const paint = (el, theme) => { for (const u of o.colors) for (const n of u.vars) el.style.setProperty(n, theme[u.id] ?? u.follow ?? ""); for (const [n, x] of Object.entries(o.derived)) el.style.setProperty(n, x); };
        const unpaint = (el) => { for (const u of o.colors) for (const n of u.vars) el.style.removeProperty(n); for (const n of Object.keys(o.derived)) el.style.removeProperty(n); };
        const rgba = (c) => {
            let m = /^rgba?\(([^)]+)\)/.exec(c); if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
            m = /^color\(srgb ([^)]+)\)/.exec(c); if (m) { const p = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
            const k = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); k.canvas.width = k.canvas.height = 1; k.fillStyle = c; k.fillRect(0, 0, 1, 1); const d = k.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
        };
        const hex = (p) => "#" + p.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase() + (p[3] < 0.999 ? Math.round(p[3] * 255).toString(16).padStart(2, "0").toUpperCase() : "");
        const isSvg = (e) => e.namespaceURI === "http://www.w3.org/2000/svg";
        const r1 = (x) => Math.round(x * 10) / 10;
        // ---- one element and all in it, as items; every colour goes through col(), in the same order both times
        const walk = (root, box, stop, cols) => {
            const items = []; let n = 0; const col = (c) => { cols.push(rgba(c)); return `@${cols.length - 1}`; }, id = (p) => `${p}${++n}`;
            const at = (r) => ({ dx: r1(r.left - box.left), dy: r1(r.top - box.top) });
            const cut = (r, c) => { const l = Math.max(r.left, c.left), t = Math.max(r.top, c.top), x = Math.min(r.right, c.right), y = Math.min(r.bottom, c.bottom); return x - l > 0.5 && y - t > 0.5 ? { left: l, top: t, right: x, bottom: y, width: x - l, height: y - t } : null; };
            const font = (cs) => /mono|courier|consol/i.test(cs.fontFamily.split(",").slice(0, 4).join()) ? { font: "mono" } : {};
            const zoomOf = (e) => { const w = e.offsetWidth; return w ? e.getBoundingClientRect().width / w : 1; };
            const words = (text, r, cs, z, op, clip) => {
                const size = parseFloat(cs.fontSize) * z; if (size < 4 || !text.trim()) return;
                const mid = { x: r.left + Math.min(r.width, 4) / 2, y: (r.top + r.bottom) / 2 }; if (mid.y < clip.top || mid.y > clip.bottom || mid.x < clip.left || mid.x > clip.right) return;
                const lh = (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3) * z, lines = Math.max(1, Math.round(r.height / lh)), over = r.right - clip.right;
                let t = text.replace(/\s+/g, " ").trim(); if (lines === 1 && over > 2 && r.width) t = t.slice(0, Math.max(1, Math.floor(t.length * (1 - over / r.width)) - 1)).trimEnd() + "…";
                const it = { id: id("t"), type: "text", v: t, dx: r1(r.left - box.left), dy: r1((r.top + r.bottom) / 2 - lines * lh / 2 - box.top), size: r1(size), lh: r1(lh / size * 10) / 10, color: col(cs.color), ...font(cs) };
                if (cs.fontWeight !== "400") it.wt = Number(cs.fontWeight); if (cs.textTransform === "uppercase") it.upper = true;
                const ls = parseFloat(cs.letterSpacing); if (ls) it.ls = Math.round(ls / parseFloat(cs.fontSize) * 100) / 100;
                if (lines > 1) { it.w = Math.ceil(r.width) + 2; if (/center/.test(cs.textAlign)) it.align = "center"; }
                if (op < 1) it.op = Math.round(op * 100); items.push(it);
            };
            const look = (cs, z) => {
                const o = {}, bg = rgba(cs.backgroundColor); if (bg[3] > 0.02) o.fill = col(cs.backgroundColor);
                const bw = ["Top", "Right", "Bottom", "Left"].map((s) => cs[`border${s}Style`] === "none" || rgba(cs[`border${s}Color`])[3] < 0.02 ? 0 : parseFloat(cs[`border${s}Width`]) * z);
                if (bw.every((b) => b > 0)) { o.sw = Math.max(1, r1(bw[0])); o.stroke = col(cs.borderTopColor); }
                const r = parseFloat(cs.borderTopLeftRadius) * z; if (r > 0.5) o.r = r1(r);
                return { o, bw };
            };
            const iconOf = (svg) => svg.classList.contains("svg-icon") ? [...svg.classList].find((c) => c !== "svg-icon")?.replace(/^lucide-/, "") : undefined;
            // words cut off by their own box, as the browser shows them
            const cutTo = (t, e) => { const w = e.clientWidth, all = e.scrollWidth; return /hidden|clip/.test(getComputedStyle(e).overflowX) && all > w + 1 ? t.slice(0, Math.max(1, Math.floor(t.length * w / all) - 1)).trimEnd() + "…" : t; };
            const go = (el, clip, op) => {
                if (stop.has(el) && el !== root) return;
                const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return;
                op *= Number(cs.opacity); if (op < 0.03) return;
                const r = el.getBoundingClientRect(), z = isSvg(el) ? 1 : zoomOf(el), seen = cut(r, clip);
                if (isSvg(el)) {
                    if (!seen) return; const name = iconOf(el), dim = op < 1 ? { op: Math.round(op * 100) } : {};
                    if (name) { if (r.width >= 5) items.push({ id: id("i"), type: "icon", name, ...at(r), size: r1(r.width), color: col(cs.color), sw: r1((parseFloat(cs.strokeWidth) || 2) * r.width / 24), ...dim }); return; }
                    // the Map's lines: across and down only
                    for (const p of el.querySelectorAll("path")) {
                        const d = p.getAttribute("d") ?? ""; if (!/^M[\d. -]+( [VH][\d. -]+)+$/.test(d)) continue;
                        const m = p.getScreenCTM(), ps = getComputedStyle(p); let q = null;
                        for (const s of d.matchAll(/([MVH])([\d. -]+)/g)) { const a = s[2].trim().split(/\s+/).map(Number), to = s[1] === "M" ? { x: a[0], y: a[1] } : s[1] === "V" ? { x: q.x, y: a[0] } : { x: a[0], y: q.y };
                            if (q && (q.x !== to.x || q.y !== to.y)) { const P = (k) => [r1(k.x * m.a + m.e - box.left), r1(k.y * m.d + m.f - box.top)]; items.push({ id: id("l"), type: "line", from: P(q), to: P(to), sw: Math.max(1, r1(parseFloat(ps.strokeWidth) * m.a)), fill: col(ps.stroke) }); } q = to; }
                    }
                    return;
                }
                // a button of an icon and a word or two: one row, so it stays centred whatever the words
                const kids = [...el.childNodes].filter((k) => k.nodeType === 3 ? k.textContent.trim() : k.nodeType === 1 && getComputedStyle(k).display !== "none" && k.getBoundingClientRect().width > 0);
                const leaf = (k) => k.nodeType === 3 ? { t: k.textContent, el } : isSvg(k) ? (iconOf(k) ? { i: k } : null) : k.children.length === 0 ? (k.textContent.trim() && rgba(getComputedStyle(k).backgroundColor)[3] < 0.02 ? { t: k.textContent, el: k } : null) : k.children.length === 1 && isSvg(k.firstElementChild) && !k.textContent.trim() && iconOf(k.firstElementChild) ? { i: k.firstElementChild } : null;
                if (el.tagName === "BUTTON" && z > 0.99 && seen && Math.abs(seen.height - r.height) < 1 && Math.abs(seen.width - r.width) < 1 && kids.length && kids.length <= 3 && r.height <= 48 && !/column/.test(cs.flexDirection)) {
                    const parts = kids.map(leaf);
                    if (parts.every(Boolean)) {
                        const rects = parts.map((p) => { if (p.i) return p.i.getBoundingClientRect(); const g = root.ownerDocument.createRange(); g.selectNodeContents(p.el === el ? kids[parts.indexOf(p)] : p.el); return g.getBoundingClientRect(); });
                        const gaps = rects.slice(1).map((q, i) => q.left - rects[i].right), even = !gaps.some((g) => Math.abs(g - gaps[0]) > 2);
                        // words at both ends of it are not one row: each is kept where it is, below
                        if (even) {
                        const { o: lk } = look(cs, 1), left = rects[0].left - r.left, right = r.right - rects.at(-1).right, gap = rects.length > 1 ? Math.max(0, r1(rects[1].left - rects[0].right)) : 0, mid = Math.abs(left - right) < 4;
                        const inner = parts.map((p) => { if (p.i) { const q = getComputedStyle(p.i), w = p.i.getBoundingClientRect().width; return { id: id("i"), type: "icon", name: iconOf(p.i), size: r1(w), color: col(q.color), sw: r1((parseFloat(q.strokeWidth) || 2) * w / 24) }; } const q = getComputedStyle(p.el); return { id: id("t"), type: "text", v: cutTo(p.t.replace(/\s+/g, " ").trim(), p.el), size: r1(parseFloat(q.fontSize)), ...(q.fontWeight !== "400" ? { wt: Number(q.fontWeight) } : {}), color: col(q.color), ...font(q) }; });
                        items.push({ id: id("b"), type: "row", ...at(r), w: r1(r.width), h: r1(r.height), ...lk, gap, cross: "center", main: mid ? "center" : "start", ...(mid ? {} : { pad: 0 }), ...(op < 1 ? { op: Math.round(op * 100) } : {}), items: mid ? inner : [{ id: id("s"), type: "rect", w: Math.max(0.1, r1(left - gap)), h: 1, fill: "none" }, ...inner] });
                        return;
                        }
                    }
                }
                if (seen && el !== root) {
                    const { o: lk, bw } = look(cs, z), dim = op < 1 ? { op: Math.round(op * 100) } : {};
                    if (lk.fill || lk.sw) items.push({ id: id("r"), type: "rect", ...at(seen), w: r1(seen.width), h: r1(seen.height), ...(lk.fill ? {} : { fill: "none" }), ...lk, ...dim });
                    if (!lk.sw) bw.forEach((b, i) => { if (b <= 0) return; const s = ["Top", "Right", "Bottom", "Left"][i], q = i % 2 ? { left: i === 1 ? seen.right - b : seen.left, top: seen.top, width: b, height: seen.height } : { left: seen.left, top: i ? seen.bottom - b : seen.top, width: seen.width, height: b }; items.push({ id: id("l"), type: "rect", ...at(q), w: Math.max(1, r1(q.width)), h: Math.max(1, r1(q.height)), fill: col(cs[`border${s}Color`]), ...dim }); });
                    // a phone's body, a chosen block's frame: drawn by a shadow or ::after, which a screen has no word for
                    if (el.matches(".vl-page .vl-phone")) items.push({ id: id("r"), type: "rect", ...at({ left: r.left - 6, top: r.top - 6 }), w: r1(r.width + 12), h: r1(r.height + 12), r: r1(parseFloat(cs.borderTopLeftRadius) * z + 6), fill: "none", sw: 8, stroke: "#1B1B1D" });
                    if (el.matches(".vl-thumb.is-on > .vl-tphone, .vl-page .vl-block.is-sel")) { const p = document.createElement("span"); p.style.color = "var(--vl-sel, var(--interactive-accent))"; el.append(p); items.push({ id: id("r"), type: "rect", ...at({ left: r.left - 2, top: r.top - 2 }), w: r1(r.width + 4), h: r1(r.height + 4), fill: "none", sw: 2, stroke: col(getComputedStyle(p).color), ...(lk.r ? { r: lk.r } : {}) }); p.remove(); }
                    if (el.matches(".checkbox-container")) { const k = getComputedStyle(el, "::after"), w = Math.min(r.height - 2, parseFloat(k.width) || r.height - 4), on = el.classList.contains("is-enabled"), y = (r.height - w) / 2; items.push({ id: id("o"), type: "ellipse", ...at({ left: on ? r.right - w - y : r.left + y, top: r.top + y }), w: r1(w), h: r1(w), fill: col(k.backgroundColor) }); return; }
                }
                if (el.matches("input, select, textarea")) {
                    const t = el.tagName === "SELECT" ? el.selectedOptions[0]?.text : el.type === "color" || el.type === "range" || el.type === "checkbox" ? "" : el.value || el.placeholder;
                    if (t && seen) { const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3, y = el.tagName === "TEXTAREA" ? r.top + parseFloat(cs.paddingTop) : (r.top + r.bottom - lh) / 2, k = document.createElement("canvas").getContext("2d"); k.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const w = k.measureText(t).width, x = /center/.test(cs.textAlign) ? r.left + (r.width - w) / 2 : /right|end/.test(cs.textAlign) ? r.right - parseFloat(cs.paddingRight) - w : r.left + parseFloat(cs.paddingLeft); words(t, { left: x, right: x + w, top: y, bottom: y + lh, width: w, height: lh }, cs, 1, op, seen); }
                    return;
                }
                const inner = /visible/.test(cs.overflowX) && /visible/.test(cs.overflowY) ? clip : seen; if (!inner) return;
                // what lies over the rest comes last
                const over = (k) => k.nodeType === 1 && getComputedStyle(k).position !== "static" ? Number(getComputedStyle(k).zIndex) || 0 : 0;
                for (const k of [...el.childNodes].sort((a, b) => over(a) - over(b))) {
                    if (k.nodeType === 3) { if (!k.textContent.trim()) continue; const g = root.ownerDocument.createRange(); g.selectNodeContents(k); words(k.textContent, g.getBoundingClientRect(), cs, z, op, inner); }
                    else if (k.nodeType === 1) go(k, inner, op);
                }
            };
            go(root, box, 1); return items;
        };
        // a state as a screen: each part a block, measured in both themes. frame: what is the window
        const shoot = async (s, frame, painted, parts) => {
            const F = frame.getBoundingClientRect(), found = parts.map(([name, kind, q]) => [name, kind, typeof q === "string" ? frame.matches(q) ? frame : frame.querySelector(q) : q]).filter(([, , e]) => e && e.getBoundingClientRect().width > 1);
            const stop = new Set(found.map(([, , e]) => e)), take = (theme) => {
                paint(painted, theme); void painted.offsetWidth; const cols = [];
                const blocks = found.map(([name, kind, e], i) => {
                    const r = e.getBoundingClientRect(), box = { left: Math.max(r.left, F.left), top: Math.max(r.top, F.top), right: Math.min(r.right, F.right), bottom: Math.min(r.bottom, F.bottom) };
                    const cs = getComputedStyle(e), b = { id: `${kind}${i}`, name, kind, x: r1(box.left - F.left), y: r1(box.top - F.top), w: r1(box.right - box.left), h: r1(box.bottom - box.top) };
                    const bg = rgba(cs.backgroundColor); if (bg[3] > 0.02) { cols.push(bg); b.fill = `@${cols.length - 1}`; }
                    const sides = ["Top", "Right", "Bottom", "Left"].filter((x) => cs[`border${x}Style`] !== "none" && parseFloat(cs[`border${x}Width`]) > 0 && rgba(cs[`border${x}Color`])[3] > 0.02);
                    if (sides.length) { cols.push(rgba(cs[`border${sides[0]}Color`])); b.stroke = `@${cols.length - 1}`; b.sw = 1; if (sides.length < 4) b.sides = sides.map((x) => x[0].toLowerCase()).join(""); }
                    const rad = parseFloat(cs.borderTopLeftRadius); if (rad) b.r = rad;
                    b.items = walk(e, box, stop, cols); return b;
                });
                return { blocks, cols };
            };
            const a = take(o.theme), b = take(o.probe); unpaint(painted);
            if (a.cols.length !== b.cols.length) { missed.push(`${s.id}: the two readings differ`); return; }
            const names = o.colors.map((u) => [u.id, rgba(o.probe[u.id])]);
            const name = (i) => { const p = b.cols[i], hit = names.find(([, q]) => q.every((x, j) => Math.abs(x - p[j]) < (j < 3 ? 1.5 : 0.02))); if (hit) return hit[0];
                // a blend: one colour seen through (accent-15), or two mixed (text-7-panels), the same in both readings. Named,
                // so it is worked out again in every theme
                const q = a.cols[i], near = (x, y) => [0, 1, 2].every((j) => Math.abs(x[j] - y[j]) < 2), dark = (id) => rgba(id === "mark" ? o.mark : o.theme[id]);
                if (near(p, q)) return hex(q);
                if (p[3] < 0.99) { const one = names.find(([id, c]) => near(c, p) && near(dark(id), q)); if (one) { const n = Math.round(p[3] * 100), k = `${one[0]}-${n}`; tools.blends[k] = { a: one[0], n }; return k; } return hex(q); }
                for (const [x, cx] of [...names, ["mark", rgba(o.mark)]]) for (const [y, cy] of names) {
                    if (x === y || x === "hover" || y === "hover") continue;
                    const d = [0, 1, 2].map((j) => cx[j] - cy[j]), t = d.reduce((m, e, j) => m + e * (p[j] - cy[j]), 0) / d.reduce((m, e) => m + e * e, 0), n = Math.round(t * 100); if (n < 2 || n > 50) continue;
                    const mix = (f, g) => [0, 1, 2].map((j) => f[j] * n / 100 + g[j] * (1 - n / 100)); if (!near(mix(cx, cy), p) || !near(mix(dark(x), dark(y)), q)) continue;
                    const k = `${x}-${n}-${y}`; tools.blends[k] = { a: x, n, b: y }; return k;
                }
                return hex(q); };
            const text = JSON.stringify(a.blocks).replace(/"@(\d+)"/g, (_, i) => JSON.stringify(name(Number(i))));
            out.push({ id: s.id, name: s.name, ...(s.parent ? { parent: s.parent, link: s.link } : {}), ...(s.note ? { note: s.note } : {}), device: `custom-${Math.max(100, Math.round(F.width))}x${Math.max(100, Math.round(F.height))}-window`, bg: "panels", blocks: JSON.parse(text) }); done.push(s.id);
        };
        // Obsidian's own window follows Obsidian's theme: here the editor's colours stand in for it
        const dress = (m) => { m.style.setProperty("background-color", "var(--background-primary)", "important"); m.style.setProperty("border-color", "var(--background-modifier-border)", "important"); m.querySelector(".modal-title")?.style.setProperty("color", "var(--text-normal)", "important"); };
        Object.assign(tools, { shoot, dress });
        const want = (id) => !o.only || o.only.includes(id);
        // ---- the editor in its own window, by the ribbon button (it opens the design used last: for now the made-up one)
        const ribbon = document.querySelector('.side-dock-ribbon-action[aria-label="Open Vellum"]'); if (!ribbon) return { error: "no ribbon button" };
        Object.assign(plugin.settings, { folder: DIR, opens: "last" }); ribbon.click(); await wait(100);
        const mine = () => app.workspace.getLeavesOfType("vellum-editor").find((l) => l.getViewState().state?.key === `vellum:${DIR}`);
        for (let i = 0; i < 60 && !(leaf = mine())?.view.containerEl.querySelector(".vl-ws"); i++) await wait(100);
        if (!leaf) return { error: "the editor did not open" };
        await wait(900);
        const host = leaf.view.containerEl, Wn = host.ownerDocument.defaultView; host.ownerDocument.head.append(still.cloneNode(true));
        const R = host.querySelector(".vl-ws"); if (!R) return { error: "the editor did not open", html: host.innerHTML.slice(0, 400) };
        const at = R.closest(".workspace-leaf-content"), $ = (q) => R.querySelector(q), $$ = (q) => [...R.querySelectorAll(q)];
        Object.assign(R.style, { position: "fixed", left: "0", top: "0", width: `${o.W}px`, height: `${o.H}px`, right: "auto", bottom: "auto", zIndex: "9999" }); await wait(500);
        const press = async (q, ms = 350) => { const b = typeof q === "string" ? $(q) : q; if (!b) throw new Error(`no ${q}`); b.click(); await wait(ms); };
        for (const b of $$(".vl-devwin .vl-close")) await press(b);   // an editor opened before remembers its windows
        const mode = (t) => press($$(".vl-zbar button").find((b) => b.innerText.trim() === t), 700);
        const poke = async (q) => { const e = $(q); if (!e) throw new Error(`no ${q}`); const r = e.getBoundingClientRect(), p = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1, isPrimary: true }; e.dispatchEvent(new Wn.PointerEvent("pointerdown", { ...p, buttons: 1 })); e.dispatchEvent(new Wn.PointerEvent("pointerup", p)); await wait(450); };
        const key = async (k) => { R.focus(); R.dispatchEvent(new Wn.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); await wait(350); };
        const base = [["Stage", "card", ".vl-stage"], ["Top bar", "nav", ".vl-top"], ["Screens list", "list", ".vl-rail"], ["Settings panel", "action", ".vl-panel"], ["Toolbar", "float", ".vl-zbar"]], win = [["Window", "float", ".vl-devwin"]];
        const railOn = async (on) => { const r = $(".vl-rail"); if (((r?.offsetWidth ?? 0) > 60) !== on) await key("["); }, panelOn = async (on) => { if (!!$(".vl-panel")?.offsetWidth !== on) await key("]"); };
        const scenes = {
            map: async () => { await mode("Map"); return base; },
            edit: async () => { await mode("Edit"); await railOn(true); await panelOn(true); return base; },
            block: async () => { await poke('.vl-page [data-block="a"]'); await key("Escape"); if (!$(".vl-page .vl-block.is-sel")) await poke('.vl-page [data-block="a"]'); return base; },
            item: async () => { await poke('.vl-page [data-id="an"]'); return base; },
            device: async () => { await key("Escape"); await key("Escape"); await press(".vl-devbtn"); return [...base, ...win]; },
            overlays: async () => { await key("Escape"); await press($$(".vl-zbar button").find((b) => /^Overlays/.test(b.getAttribute("aria-label") ?? ""))); return [...base, ["Overlays", "float", ".vl-menu.is-ovl"]]; },
            show: async () => { $(".vl-menu.is-ovl")?.remove(); await mode("Show"); return base; },
            colours: async () => { await mode("Map"); await press(".vl-themebtn"); return [...base, ...win]; },
            export: async () => { await press(".vl-themebtn"); if (!$(".vl-expbtn")) throw new Error("this build has no Export"); await press(".vl-expbtn"); return [...base, ...win]; },
        };
        for (const s of o.scenes.filter((x) => scenes[x.id])) {
            // every scene runs (the next one starts from it); only those asked for are kept
            try { const parts = await scenes[s.id](); if (want(s.id)) await shoot(s, R, at, parts); } catch (e) { missed.push(`${s.id}: ${e.message}`); }
        }
        // ---- Review: a window of its own, drawn at the size it opens with
        const own = async (id, fn) => { if (!want(id)) return; try { await fn(o.scenes.find((x) => x.id === id)); } catch (e) { missed.push(`${id}: ${e.message}`); } };
        await own("review", async (s) => {
            const find = () => app.workspace.getLeavesOfType("vellum-history").map((l) => l.view.containerEl.querySelector(".vl-histwin")).find((x) => x?.offsetWidth);
            if (find()) throw new Error("a Review window is open: close it first");
            for (const b of $$(".vl-devwin .vl-close")) await press(b);
            await press(".vl-histbtn", 700); let w; for (let i = 0; i < 40 && !(w = find()); i++) await wait(100);
            if (!w) throw new Error("did not open");
            const box = w.closest(".vl") ?? w; box.ownerDocument.head.append(still.cloneNode(true));
            try {
                Object.assign(box.style, { position: "fixed", left: "0", top: "0", width: "760px", height: "500px", right: "auto", bottom: "auto", zIndex: "9999" });
                box.ownerDocument.defaultView.dispatchEvent(new Event("resize")); await wait(900);
                await shoot(s, box, box, [["Window", "card", find()]]);
            } finally { $(".vl-histbtn")?.click(); await wait(400); }
        });
        // ---- the list of designs (Obsidian's own menu) and the New Design window
        await own("designs", async (s) => {
            for (const b of $$(".vl-devwin .vl-close")) await press(b);
            await press(".vl-appbtn");
            const m = host.ownerDocument.querySelector(".menu"); if (!m) throw new Error("no menu");
            const r = $(".vl-appbtn").getBoundingClientRect(); R.append(m); Object.assign(m.style, { left: `${r.left}px`, top: `${r.bottom + 4}px` });
            // only the made-up design shows, none of the vault's own names. The menu is Obsidian's and follows its theme: here the
            // editor's own colours stand in for it
            const names = new Set();
            for (const t of m.querySelectorAll(".menu-item")) { const n = t.innerText.trim(); if (!/^(Tea shop|New Design)$/.test(n) || names.has(n)) t.style.display = "none"; names.add(n); }
            m.style.setProperty("background-color", "var(--background-primary)", "important"); m.style.setProperty("border-color", "var(--background-modifier-border)", "important");
            let last = null;   // the last thing shown: no line after a line
            for (const t of m.querySelectorAll(".menu-item, .menu-separator")) { if (t.style.display === "none") continue; if (t.matches(".menu-separator")) { t.style.setProperty("border-color", "var(--background-modifier-border)", "important"); if (last?.matches(".menu-separator")) { t.style.display = "none"; continue; } } last = t; }
            await wait(100); await shoot(s, R, at, [...base, ["Designs", "float", m]]); await press(".vl-appbtn");
        });
        await own("new-design", async (s) => {
            app.commands.executeCommandById("vellum:new-design"); await wait(400);
            // Obsidian opens it in the window used last
            const m = [document, host.ownerDocument].map((d) => d.querySelector(".modal.vl-newd")).find(Boolean); if (!m) throw new Error("did not open");
            dress(m); await shoot(s, m, m, [["Window", "card", m]]); m.querySelector(".modal-close-button")?.click(); await wait(200);
        });
        // ---- the settings, drawn out of sight: the settings window itself is never opened
        const tab = app.setting.pluginTabs.find((t) => t.id === "vellum"), was = tab?.containerEl.parentElement ?? null;
        if (tab && was) missed.push("settings: open now, so left alone");
        else if (tab) {
            const box = document.body.createDiv({ cls: "modal mod-settings" }), c = tab.containerEl;
            Object.assign(box.style, { position: "fixed", left: "-5000px", top: "0", width: "760px", height: "800px", maxWidth: "none", maxHeight: "none", zIndex: "9999", display: "block", transform: "none" });
            box.append(c); Object.assign(c.style, { width: "100%", height: "100%" });
            try {
                tab.display(); await wait(400);
                for (const s of o.scenes.filter((x) => x.tab)) {
                    try {
                        const hit = (q, n) => { const b = [...c.querySelectorAll(q)].find((x) => x.innerText.trim() === n); if (!b) throw new Error(`no tab ${n}`); if (!b.classList.contains("is-on")) b.click(); };
                        hit(".vls-tab", s.tab); await wait(300);
                        box.style.height = "800px"; await wait(50);
                        const long = [...c.querySelectorAll("*")].reduce((m, e) => /auto|scroll/.test(getComputedStyle(e).overflowY) ? Math.max(m, e.scrollHeight - e.clientHeight) : m, c.scrollHeight - c.clientHeight);
                        box.style.height = `${Math.min(2400, 800 + Math.max(0, long))}px`; await wait(150);
                        if (want(s.id)) await shoot(s, box, box, [["Settings", "card", c], ["Tabs", "nav", ".vls-tabs"]]);
                    } catch (e) { missed.push(`${s.id}: ${e.message}`); }
                }
            } finally { tab.hide?.(); c.remove(); c.removeAttribute("style"); c.empty(); box.remove(); }
        }
    } catch (e) { return { error: String(e.stack ?? e), out, missed }; } finally {
        // the user's settings first, each step on its own: one that fails doesn't stop the rest
        const tidy = async (what, fn) => { try { await fn(); } catch (e) { missed.push(`putting back ${what}: ${e.message}`); } };
        await tidy("the settings", async () => { Object.assign(plugin.settings, { folder, opens }); await plugin.save(); for (const [k, x] of Object.entries(kept)) app.saveLocalStorage(k, x); });
        await tidy("the windows", async () => { still.remove(); leaf?.detach(); await wait(500); if (onLeaf?.view?.containerEl.isConnected) app.workspace.setActiveLeaf(onLeaf, { focus: false }); });
        await tidy("the made-up design (remove it by hand)", async () => {
            // its own folder only; Obsidian can time out on a slow disk, so up to three tries
            for (let i = 0, d; i < 3 && (d = v.getAbstractFileByPath(DIR)); i++) try { await v.delete(d, true); } catch (e) { if (i === 2) throw e; await wait(1500); }
            const t = v.getAbstractFileByPath(top); if (topNew && t && !t.children.length) await v.delete(t, true);
        });
        for (const k of Object.keys(localStorage)) if (k.includes(DIR) || /vellum:(ovl|fold)[^ ]*:tea$/.test(k)) localStorage.removeItem(k);
    }
    // What's new shows once after an update: last, the plugin is started again as if from the version before. Never with an
    // editor open in this vault
    if (tools.shoot && (!o.only || o.only.includes("news"))) {
        if (app.workspace.getLeavesOfType("vellum-editor").length) missed.push("news: an editor is open in this vault, so the plugin was not started again");
        else {
            const had = { seen: plugin.settings.seen, news: plugin.settings.news };
            try {
                Object.assign(plugin.settings, { seen: o.seen, news: true }); await plugin.save();
                await app.plugins.disablePlugin("vellum"); await app.plugins.enablePlugin("vellum");
                let m; for (let i = 0; i < 40 && !(m = document.querySelector(".modal.vl-news")); i++) await wait(100);
                if (!m) throw new Error("did not open");
                await wait(200); tools.dress(m); await tools.shoot(o.scenes.find((x) => x.id === "news"), m, m, [["Window", "card", m]]); m.querySelector(".modal-close-button")?.click();
            } catch (e) { missed.push(`news: ${e.message}`); } finally {
                const now = app.plugins.plugins.vellum;
                if (now) { Object.assign(now.settings, had); await now.save(); } else missed.push("news: Vellum is off in this vault now, turn it on again");
            }
        }
    }
    return { out, missed, blends: tools.blends };
};

const S = (id, name, parent, link, more = {}) => ({ id, name, parent, link, ...more });
const SCENES = [
    S("map", "Map"), S("edit", "Edit", "map", "Edit, or a click on a screen"), S("block", "Edit · a block chosen", "edit", "click a block"), S("item", "Edit · an item chosen", "edit", "click an item"),
    S("device", "Device window", "edit", "the device under the list"), S("overlays", "Overlays", "edit", "the grid button"), S("show", "Show", "map", "Show"),
    S("colours", "Colours window", "map", "the palette button"), S("review", "Review", "map", "the Review button, Tab"), S("export", "Export window", "map", "the download button"),
    S("designs", "Designs menu", "map", "the design's name"), S("new-design", "New design", "designs", "New Design"), S("news", "What's new"),
    S("set-general", "Settings · General", undefined, undefined, { tab: "General" }), S("set-snapping", "Settings · Snapping and measure", "set-general", "Snapping & Measure", { tab: "Snapping & Measure" }),
    S("set-keys", "Settings · Keys", "set-general", "Keys", { tab: "Keys" }), S("set-colours", "Settings · Screen colours", "set-general", "Screen Colours", { tab: "Screen Colours" }),
    S("set-theme", "Settings · Editor theme", "set-general", "Editor Theme", { tab: "Editor Theme" }),
];
// the version before the last one that had news
const news = newsSince("0.0.0", "999.0.0").sort((a, b) => b.version.localeCompare(a.version, "en", { numeric: true }));
const MARK = "#F5C84B";   // a note's own yellow, the same in every theme (styles.css)
const probe = Object.fromEntries(UI_COLORS.map((u, i) => [u.id, `#${[20 + i * 11, 235 - i * 9, 60 + ((i * 53) % 180)].map((n) => n.toString(16).padStart(2, "0")).join("")}${u.id === "hover" ? "14" : ""}`]));
const full = (t) => ({ ...t, guide: t.guide ?? "#E93147", measure: t.measure ?? t.accent });
const files = [["_doc.json", JSON.stringify({ id: "tea", device: "iphone-16-pro", build: true, order: DEMO.map((p) => p.id) })], ...DEMO.map((p) => [`${p.name.replace(/[^\w ]/g, "-")}.json`, pageText(p)]), ["_before/Oolong.json", pageText(before)], ["_edited/Basket.json", pageText(edited)]];

const list = (await (await fetch(`http://localhost:${port}/json/list`)).json()).filter((x) => x.type === "page"), t = list.find((x) => x.title.includes(title) && !x.title.startsWith("Vellum ·"));
if (!t) { console.error("no window with that title:", list.map((x) => x.title)); process.exit(1); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
const answer = new Promise((ok) => (ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) ok(d); }));
const opts = { dir: `${temp}/Tea shop`, files, W, H, only, scenes: SCENES, mark: MARK, seen: news[1]?.version ?? "0.0.0", colors: UI_COLORS, derived: UI_DERIVED, theme: full(EDITOR_THEMES.Dark), probe };
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(${inPage})(${JSON.stringify(opts)})`, awaitPromise: true, returnByValue: true } }));
const res = await answer, got = res.result?.result?.value; ws.close();
if (!got?.out || got.error) { console.error(got?.error ? got : JSON.stringify(res.result?.exceptionDetails ?? res).slice(0, 1500)); process.exit(1); }

fs.mkdirSync(out, { recursive: true });
let dirty = ""; try { dirty = execFileSync("git", ["-C", out, "-c", "core.quotepath=off", "status", "--porcelain", "-uall", "--", "."], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { /* not in git */ }
const file = (p) => `${p.name.replace(/[\\/:*?"<>|]/g, "-")}.json`;
// the screens that are there already, by file: their ids (a mock that was picked keeps its own), and which are still mocks
const there = new Map(SCENES.flatMap((s) => { try { const q = JSON.parse(fs.readFileSync(path.join(out, file(s)), "utf8")); return [[s.id, { id: q.id ?? s.id, mock: !!q.mock }]]; } catch { return []; } }));
const idOf = (id) => there.get(id)?.id ?? id;
for (const p of got.out) {
    const f = path.join(out, file(p)), mock = there.get(p.id)?.mock; p.id = idOf(p.id); if (p.parent) p.parent = idOf(p.parent);
    if (mock) { console.log("left alone (a mock):", f); continue; }
    if (!force && fs.existsSync(f) && dirty.split("\n").some((l) => l.includes(file(p)))) { console.log("left alone (changes not committed):", f); continue; }
    fs.writeFileSync(f, pageText(p).replaceAll(temp, "Designs")); console.log("wrote", f, `${p.blocks.reduce((n, b) => n + b.items.length, 0)} items`);
}
// the frame: the editor themes are its themes, under the same names; what else is in the file stays (order: new ones last)
const df = path.join(out, "_doc.json"), doc = fs.existsSync(df) ? JSON.parse(fs.readFileSync(df, "utf8")) : { id: "vellum-ui", device: WINDOW, theme: "Dark" };
if (!doc.themes) doc.themes = Object.fromEntries(Object.entries(EDITOR_THEMES).map(([k, v]) => { const c = full(v); return [k, { ...c, paper: c.panels, dim: c.muted, line: c.border, tile: c.side, loud: c.red }]; }));
// the blends, from each theme's colours as they are in the file now (a colour changed there: run this again, or set the blend too)
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), two = (n) => Math.round(n).toString(16).padStart(2, "0").toUpperCase();
for (const c of Object.values(doc.themes)) for (const [k, { a, n, b }] of Object.entries(got.blends)) {
    if (a === "mark") c.mark ??= MARK;
    if (!c[a] || (b && !c[b])) continue;
    c[k] = b ? "#" + rgb(c[a]).map((x, j) => two(x * n / 100 + rgb(c[b])[j] * (1 - n / 100))).join("") : c[a].slice(0, 7) + two(n * 2.55);
}
doc.order = [...new Set([...(doc.order ?? []), ...SCENES.map((s) => idOf(s.id)).filter((id) => got.out.some((p) => p.id === id))])];
fs.writeFileSync(df, JSON.stringify(doc, null, 2) + "\n");
if (got.missed.length) { console.log("missed:"); for (const m of got.missed) console.log(" ", m); process.exitCode = 2; }
