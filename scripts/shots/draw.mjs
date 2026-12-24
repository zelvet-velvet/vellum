// Draws screens with Vellum's own renderer (src/render.ts), without Obsidian: a design's screen as a PNG, as Show has it.
//   node scripts/shots/draw.mjs <design folder> <vault root> <lucide icons folder> <out.png> <screen name> [theme] [scale]
// The icons: the "icons" folder of the lucide-static package. CHROME names the browser; without it, Playwright's
// headless shell is used. Only for a design with a set size (a window) and colours of its own: there is no phone round it.
import { build } from "esbuild";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";

const [, , design, vault, icons, out, name, theme, scale = "2"] = process.argv;
if (!name) { console.error("usage: node scripts/shots/draw.mjs <design folder> <vault root> <lucide icons folder> <out.png> <screen name> [theme] [scale]"); process.exit(1); }
const root = path.resolve(import.meta.dirname, "../..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(design, f), "utf8"));
const pages = fs.readdirSync(design).filter((f) => f.endsWith(".json") && !f.startsWith("_")).map(read);
const doc = { ...read("_doc.json"), pages }, page = pages.find((p) => p.name === name);
if (!page) { console.error("no screen with that name:", pages.map((p) => p.name)); process.exit(1); }
const size = /^custom-(\d+)x(\d+)/.exec(page.device ?? doc.device);
if (!size) { console.error("only a screen with a set size (custom-<w>x<h>)"); process.exit(1); }
const [w, h] = [Number(size[1]), Number(size[2])];

const used = {}, seek = (v) => { if (Array.isArray(v)) v.forEach(seek); else if (v && typeof v === "object") { if (v.type === "icon" && /^[a-z0-9-]+$/.test(v.name ?? "")) { const f = path.join(icons, `${v.name}.svg`); if (fs.existsSync(f)) used[v.name] = fs.readFileSync(f, "utf8").replace(/<!--.*?-->/gs, ""); } Object.values(v).forEach(seek); } };
seek(pages);

// what the renderer takes from Obsidian: the icons, and its short ways to make elements
const shim = `export const setIcon = (el, n) => { const s = window.ICONS[n]; if (s) { el.innerHTML = s; } };`;
const helpers = `
const make = (ns) => function (tag, o = {}) { if (typeof o === "string") o = { cls: o }; const e = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
  if (o.cls) e.setAttribute("class", [].concat(o.cls).join(" ")); if (o.text) e.textContent = o.text; for (const k in o.attr ?? {}) e.setAttribute(k, o.attr[k]); this.append(e); return e; };
const P = Element.prototype; P.createEl = make(""); P.createSvg = make("http://www.w3.org/2000/svg");
P.createDiv = function (o) { return this.createEl("div", o); }; P.createSpan = function (o) { return this.createEl("span", o); };
P.addClass = function (...c) { this.classList.add(...c); }; P.removeClass = function (...c) { this.classList.remove(...c); }; P.toggleClass = function (c, v) { this.classList.toggle(c, v); };
P.setAttr = function (k, v) { this.setAttribute(k, v); }; P.getAttr = function (k) { return this.getAttribute(k); };
P.empty = function () { this.replaceChildren(); }; P.setText = function (t) { this.textContent = t; }; P.setCssStyles = function (s) { Object.assign(this.style, s); };
Object.defineProperty(Node.prototype, "win", { get: () => window }); Object.defineProperty(Node.prototype, "doc", { get: () => document });`;
const entry = `
import { bgOf, docColours, drawnBlocks, parseDoc } from "./src/model";
import { applyLook, BASE_THEME, colorOf, drawItem, joinLines, setPictureResolver } from "./src/render";
const { doc, error } = parseDoc(JSON.stringify(window.DOC)); if (error) throw new Error(error);
setPictureResolver((s) => window.VAULT + "/" + encodeURI(s));
const t = { colors: { ...BASE_THEME.colors, ...docColours(doc, window.THEME || doc.theme) }, fonts: BASE_THEME.fonts };
const p = doc.pages.find((x) => x.name === window.NAME), scr = document.body.createDiv({ cls: "vl-screen is-show" });
scr.setCssStyles({ width: window.SIZE[0] + "px", height: window.SIZE[1] + "px", background: colorOf(t, bgOf(doc.pages, p) ?? "paper"), color: colorOf(t, "text") });
for (const b of drawnBlocks(doc.pages, p, false)) {
  const el = scr.createDiv({ cls: "vl-block", attr: { "data-block": b.id } });
  el.setCssStyles({ left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" }); applyLook(t, el.style, b);
  for (const it of b.items) drawItem(t, el, it);
}
joinLines(scr);
// a large picture is read before the page counts as loaded, so it is in the shot
for (const im of document.images) { im.loading = "eager"; im.decoding = "sync"; }`;
const js = (await build({ stdin: { contents: entry, resolveDir: root, loader: "ts" }, bundle: true, write: false, format: "iife", plugins: [{ name: "obsidian", setup(b) {
    b.onResolve({ filter: /^obsidian$/ }, () => ({ path: "obsidian", namespace: "shim" })); b.onLoad({ filter: /.*/, namespace: "shim" }, () => ({ contents: shim })); } }] })).outputFiles[0].text;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vl-draw-")), html = path.join(tmp, "page.html"), safe = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const win = "/mnt/c/Windows/Fonts", fonts = fs.existsSync(win) ? win : "C:/Windows/Fonts";
const face = (f, wt, file) => `@font-face{font-family:"${f}";font-weight:${wt};src:url("${pathToFileURL(path.join(fonts, file)).href}")}`;
fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>${face("UI", 400, "segoeui.ttf")}${face("UI", 600, "seguisb.ttf")}${face("UI", 700, "segoeuib.ttf")}${face("Mono", 400, "consola.ttf")}
*{box-sizing:border-box;transition:none!important}body{margin:0;overflow:hidden;font-family:UI;--font-interface:UI;--font-monospace:Mono}${fs.readFileSync(path.join(root, "styles.css"), "utf8")}</style><body><script>
window.onerror=(m)=>{document.title=m;document.body.textContent="Not drawn: "+m;};window.DOC=${safe(doc)};window.NAME=${safe(name)};window.THEME=${safe(theme ?? "")};window.SIZE=[${w},${h}];window.ICONS=${safe(used)};window.VAULT=${safe(pathToFileURL(path.resolve(vault)).href)};${helpers}</script><script>${js.replace(/<\/script/g, "<\\/script")}</script>`);
const cache = path.join(os.homedir(), ".cache/ms-playwright"), shell = !process.env.CHROME && fs.existsSync(cache) && fs.readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().pop();
const chrome = process.env.CHROME ?? (shell && path.join(cache, shell, fs.readdirSync(path.join(cache, shell)).find((d) => d.startsWith("chrome-")), "chrome-headless-shell"));
if (!chrome) { console.error("set CHROME to a Chromium"); process.exit(1); }
try {
    execFileSync(chrome, ["--headless", "--no-sandbox", "--allow-file-access-from-files", "--hide-scrollbars", "--virtual-time-budget=3000", `--force-device-scale-factor=${scale}`, `--window-size=${w},${h}`, `--screenshot=${path.resolve(out)}`, pathToFileURL(html).href], { stdio: "pipe", timeout: 40000 });
    console.log("saved", out);
} finally { fs.rmSync(tmp, { recursive: true }); }
