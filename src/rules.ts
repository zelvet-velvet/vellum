// The app's design rules (#182), checked on its screens: each finding names the screen, the rule, the block (and item)
// that breaks it, and in words what breaks it. Mocks are options, not the app: they are not checked
import { Block, Check, Doc, Item, Page, Rule } from "./model";

export interface Finding { page: string; rule: number; check: Check; block?: string; item?: string; land?: boolean; what: string }
// a check's name, its icon, its number (if it has one) and what it asks, as the Rules window and the agent guide say them
export const CHECK_INFO: Record<Check, { name: string; icon: string; n?: number; unit?: string; tip: string }> = {
    grid: { name: "Grid", icon: "hash", n: 8, unit: "pt", tip: "Every block's place and size on the grid (a width running evenly between the sides follows the screen)" },
    touch: { name: "Touch Target", icon: "pointer", n: 44, unit: "pt", tip: "Input and action blocks, and the buttons in them, at least this high" },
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

// size: a screen's width and height in points, upright or sideways
export function checkRules(doc: Doc, size: (p: Page, land: boolean) => { W: number; H: number }): Finding[] {
    const out: Finding[] = [], rules = doc.rules ?? [];
    for (const p of doc.pages) {
        if (p.mock) continue;
        for (const land of [false, true]) {
            const list: Block[] = land ? p.land ?? [] : p.blocks; if (!list.length) continue;
            const { W, H } = size(p, land);
            rules.forEach((r, i) => {
                if (!r.check || r.off) return;
                const add = (b: Block | undefined, what: string, item?: string) => out.push({ page: p.id, rule: i, check: r.check!, block: b?.id, item, land: land || undefined, what });
                const k = r.n ?? CHECK_INFO[r.check].n ?? 0;
                if (r.check === "theme" && raw(p.bg)) add(undefined, `${p.bg} as the screen's colour`);
                for (const b of list) {
                    if (b.rules === false) continue;   // left out of the checks on purpose
                    const name = b.name || "A block";
                    if (r.check === "grid" && k > 0) {
                        // a width that runs evenly between the sides (16 pt in on both) follows the screen, not the grid
                        const even = Math.abs(W - b.x - b.w - b.x) < 0.5;
                        const off = (["x", "y", "w", "h"] as const).find((f) => !(f === "w" && even) && Math.abs(b[f] / k - Math.round(b[f] / k)) > 1e-6);
                        if (off) add(b, `${name} at ${off} ${n(b[off])}`);
                    } else if (r.check === "margin" && k > 0 && !b.bleed && b.w < W - 0.5) {
                        // a block against a side (a sidebar, a header) is meant to touch it: only one set in by too little breaks it
                        const r = W - b.x - b.w;
                        if (b.x > 0.5 && b.x < k - 0.01) add(b, `${name} at x ${n(b.x)}`);
                        else if (r > 0.5 && r < k - 0.01) add(b, `${name} ends ${n(r)} from the right`);
                    } else if (r.check === "fit" && b.y + b.h > H + 0.5) add(b, `${name} ends ${n(b.y + b.h - H)} pt below the screen`);
                    // a button: a filled row or column with one text in it (an icon beside it allowed); a tag, chip or
                    // badge, or a label with its value (two texts), shows something and isn't pressed
                    const isBtn = (it: Item) => (it.type === "row" || it.type === "col") && !!it.fill && (it.items ?? []).filter((x) => x.type === "text").length === 1
                        && !/(^|[-_ ])(tag|chip|badge|pill)s?($|[-_ ])/i.test(`${it.id} ${it.name ?? ""}`);
                    if (r.check === "touch" && k > 0) {
                        if (b.kind === "action" && b.h < k - 0.01) add(b, `${name} ${n(b.h)} pt high`);
                        else each(b.items, (it) => { if (isBtn(it) && typeof it.h === "number" && it.h < k - 0.01) add(b, `"${words(it.items ?? [])}" in ${name} ${n(it.h)} pt high`, it.id); });
                    } else if (r.check === "theme") {
                        // every one, so the agent fixes them all in one go
                        const c = [b.fill, b.stroke].find(raw); if (c) add(b, `${c} on ${name}`);
                        each(b.items, (it) => { const v = [it.fill, it.stroke, it.color].find(raw); if (v) add(b, `${v} in ${name}`, it.id); });
                    } else if (r.check === "words") {
                        const deny = (r.words ?? WORDS_DEFAULT).map((w) => w.toLowerCase());
                        const said = (l: Item[]) => words(l).toLowerCase();
                        if (b.kind === "action" && deny.includes(said(b.items))) add(b, `"${words(b.items)}" on ${name}`);
                        else each(b.items, (it) => { if (isBtn(it) && deny.includes(said(it.items ?? []))) add(b, `"${words(it.items ?? [])}" on a button in ${name}`, it.id); });
                    }
                }
            });
        }
    }
    return out;
}
