// The app's design rules (#182), checked on its screens: each finding names the screen, the rule, the block (and item)
// that breaks it, and in words what breaks it. Mocks are options, not the app: they are not checked
import { Block, Check, Doc, Item, Page, Rule } from "./model";

export interface Finding { page: string; rule: number; check: Check; block?: string; item?: string; land?: boolean; what: string }
// a check's name, its icon, its number (if it has one) and what it asks, as the Rules window and the agent guide say them
export const CHECK_INFO: Record<Check, { name: string; icon: string; n?: number; unit?: string; tip: string }> = {
    grid: { name: "Grid", icon: "hash", n: 8, unit: "pt", tip: "Every block's place and size on the grid, counted from the screen's edges or the safe areas'" },
    touch: { name: "Touch Target", icon: "pointer", n: 44, unit: "pt", tip: "Action blocks, and the buttons in any block, at least this high as drawn" },
    margin: { name: "Margins", icon: "square-dashed", n: 16, unit: "pt", tip: "Blocks at least this far from the sides; a block against a side, running the full width or bleeding is left alone" },
    fit: { name: "Fits Without Scrolling", icon: "arrow-down-to-line", tip: "Every block inside the screen's height" },
    theme: { name: "Theme Colours Only", icon: "palette", tip: "Colours by name from the theme, never a #hex or rgb()" },
    words: { name: "Button Words", icon: "message-square-off", tip: "Buttons never say these words" },
};
export const WORDS_DEFAULT = ["OK", "Done", "Submit", "Click here"];
// a rule as it reads: its check's name and number, or its words
export const ruleText = (r: Rule): string => {
    if (!r.check) return r.text ?? "";
    const c = CHECK_INFO[r.check];
    if (r.check === "words") return `${c.name}: not ${(r.words ?? WORDS_DEFAULT).map((w) => `"${w}"`).join(", ")}`;
    return c.n ? `${c.name} ${r.n ?? c.n} ${c.unit}` : c.name;
};

const raw = (c?: string) => !!c && /^(#|rgb|hsl)/i.test(c.trim());
const each = (l: Item[], f: (it: Item) => void) => { for (const it of l) { f(it); if (it.items) each(it.items, f); } };
const words = (l: Item[]) => { const out: string[] = []; each(l, (it) => { if (it.type === "text" && typeof it.v === "string") out.push(it.v); }); return out.join(" ").trim(); };
const n = (x: number) => String(Math.round(x * 10) / 10);
const on = (x: number, k: number) => Math.abs(x / k - Math.round(x / k)) < 1e-6;
// a block parked wholly off the screen: a draft, not built (as the editor has it)
const isDraft = (b: Block, W: number, H: number) => b.x >= W || b.y >= H || b.x + b.w <= 0 || b.y + b.h <= 0;
// a tag, chip or badge shows something and isn't pressed
const shown = (it: Item) => /(^|[-_ ])(tag|chip|badge|pill)s?($|[-_ ])/i.test(`${it.id} ${it.name ?? ""}`);
// a button, in either way the guide draws one: a text with its own fill, or a filled row or column with one text in it
// (an icon beside it allowed). A label with its value (two texts) is not one
const isBtn = (it: Item) => !!it.fill && !shown(it) && (it.type === "text" ? !!String(it.v ?? "").trim()
    : (it.type === "row" || it.type === "col") && (it.items ?? []).filter((x) => x.type === "text").length === 1);
// its height as drawn: a set one, or what it hugs (a text's lines and padding, a row's tallest part); none for "fill"
const tall = (it: Item): number | undefined => {
    if (typeof it.h === "number") return it.h;
    if (it.h === "fill") return undefined;
    const pad = 2 * (it.pad ?? 0);
    if (it.type === "text") return (it.size ?? 15) * (it.lh ?? 1.2) * String(it.v ?? "").split("\n").length + pad;
    if (it.type === "icon") return it.size ?? 20;
    const hs = (it.items ?? []).map(tall).filter((x): x is number => x !== undefined);
    if (!hs.length) return undefined;
    return (it.type === "col" ? hs.reduce((a, x) => a + x, 0) + (it.gap ?? 0) * (hs.length - 1) : Math.max(...hs)) + pad;
};
// the buttons in a list of items: not looked into (a button's own text is no button of its own)
const buttons = (l: Item[], f: (it: Item) => void) => { for (const it of l) { if (isBtn(it)) f(it); else if (it.items) buttons(it.items, f); } };

// size: a screen's width and height in points, upright or sideways, and its safe areas
export function checkRules(doc: Doc, size: (p: Page, land: boolean) => { W: number; H: number; safe?: { top: number; bottom: number; left: number; right: number } }): Finding[] {
    const out: Finding[] = [], rules = doc.rules ?? [];
    for (const p of doc.pages) {
        if (p.mock) continue;
        for (const land of [false, true]) {
            const list: Block[] = land ? p.land ?? [] : p.blocks; if (!list.length) continue;
            const { W, H, safe } = size(p, land), sf = safe ?? { top: 0, bottom: 0, left: 0, right: 0 };
            rules.forEach((r, i) => {
                if (!r.check || r.off) return;
                const add = (b: Block | undefined, what: string, item?: string) => out.push({ page: p.id, rule: i, check: r.check!, block: b?.id, item, land: land || undefined, what });
                const k = r.n ?? CHECK_INFO[r.check].n ?? 0;
                if (r.check === "theme" && raw(p.bg)) add(undefined, `${p.bg} as the screen's colour`);
                for (const b of list) {
                    if (b.rules === false || isDraft(b, W, H)) continue;   // left out on purpose, or a draft (not built)
                    const name = b.name || "A block";
                    if (r.check === "grid" && k > 0) {
                        // a place counts from the screen's edge or from the safe area's (a header at y 59 under the status
                        // bar is on the grid); a size that runs to an edge, or evenly between the sides, follows the screen
                        const r = W - b.x - b.w, bt = H - b.y - b.h;
                        const ok = {
                            x: on(b.x, k) || on(b.x - sf.left, k),
                            y: on(b.y, k) || on(b.y - sf.top, k),
                            w: on(b.w, k) || Math.abs(r - b.x) < 0.5 || on(r, k) || on(r - sf.right, k),
                            h: on(b.h, k) || on(bt, k) || on(bt - sf.bottom, k),
                        };
                        const off = (["x", "y", "w", "h"] as const).find((f) => !ok[f]);
                        if (off) add(b, `${name} at ${off} ${n(b[off])}`);
                    } else if (r.check === "margin" && k > 0 && !b.bleed && b.w < W - 0.5) {
                        // a block against a side (a sidebar, a header) is meant to touch it: only one set in by too little breaks it
                        const r = W - b.x - b.w;
                        if (b.x > 0.5 && b.x < k - 0.01) add(b, `${name} at x ${n(b.x)}`);
                        else if (r > 0.5 && r < k - 0.01) add(b, `${name} ends ${n(r)} from the right`);
                    } else if (r.check === "fit" && b.y + b.h > H + 0.5) add(b, `${name} ends ${n(b.y + b.h - H)} pt below the screen`);
                    const said = (it: Item) => it.type === "text" ? String(it.v ?? "").trim() : words(it.items ?? []);
                    if (r.check === "touch" && k > 0) {
                        if (b.kind === "action" && b.h < k - 0.01) add(b, `${name} ${n(b.h)} pt high`);
                        else buttons(b.items, (it) => { const h = tall(it); if (h !== undefined && h < k - 0.01) add(b, `"${said(it)}" in ${name} ${n(h)} pt high`, it.id); });
                    } else if (r.check === "theme") {
                        // every one, so the agent fixes them all in one go
                        const c = [b.fill, b.stroke].find(raw); if (c) add(b, `${c} on ${name}`);
                        each(b.items, (it) => { const v = [it.fill, it.stroke, it.color].find(raw); if (v) add(b, `${v} in ${name}`, it.id); });
                    } else if (r.check === "words") {
                        const deny = (r.words ?? WORDS_DEFAULT).map((w) => w.toLowerCase());
                        if (b.kind === "action" && deny.includes(words(b.items).toLowerCase())) add(b, `"${words(b.items)}" on ${name}`);
                        else buttons(b.items, (it) => { if (deny.includes(said(it).toLowerCase())) add(b, `"${said(it)}" on a button in ${name}`, it.id); });
                    }
                }
            });
        }
    }
    return out;
}
