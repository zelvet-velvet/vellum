import type { Block, Item, Mark, Page } from "./model";

// What the user changed on a screen since it was built (its copy in _edited/ against the screen now), as lines an agent
// can build from without comparing the files itself: blocks and items by name and id, each field old → new; what was
// added in full (short), what was removed by name
const val = (v: unknown) => { const s = v === undefined ? "none" : JSON.stringify(v); return s.length > 80 ? s.slice(0, 77) + "…" : s; };
const whole = (v: unknown) => { const s = JSON.stringify(v); return s.length > 600 ? s.slice(0, 597) + "… (the rest in the screen's file)" : s; };
const itemName = (it: Item) => `${it.type}${it.type === "text" ? ` "${(it.v ?? "").split("\n")[0].slice(0, 30)}"` : it.type === "icon" ? ` ${it.name ?? ""}` : ""} ${it.id ?? ""}`.trim();
const blockName = (b: Block) => `block "${b.name}" (${b.id})`;
const keyOf = (x: { id?: string }, i: number) => x.id ?? `#${i}`;

// the fields that differ, one "k: old → new" each (a list of items or blocks is compared apart)
const fields = (a: Record<string, unknown>, b: Record<string, unknown>, skip: string[]) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !skip.includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `${k}: ${val(a[k])} → ${val(b[k])}`);

function items(was: Item[] = [], now: Item[] = [], at: string, out: string[]) {
    const old = new Map(was.map((x, i) => [keyOf(x, i), x])), cur = new Map(now.map((x, i) => [keyOf(x, i), x]));
    for (const [k, it] of cur) {
        const o = old.get(k);
        if (!o) { out.push(`- ${at}: ${itemName(it)} added: ${whole(it)}`); continue; }
        const f = fields(o as unknown as Record<string, unknown>, it as unknown as Record<string, unknown>, ["items"]);
        if (f.length) out.push(`- ${at}, ${itemName(it)}: ${f.join(", ")}`);
        if (o.items || it.items) items(o.items, it.items, `${at}, in ${itemName(it)}`, out);
    }
    for (const [k, it] of old) if (!cur.has(k)) out.push(`- ${at}: ${itemName(it)} removed`);
    const ow = was.map((x, i) => keyOf(x, i)).filter((k) => cur.has(k)), nw = now.map((x, i) => keyOf(x, i)).filter((k) => old.has(k));
    if (ow.join() !== nw.join()) out.push(`- ${at}: items in a new order: ${nw.join(", ")}`);
}

function blocks(was: Block[] = [], now: Block[] = [], layout: string, out: string[]) {
    const old = new Map(was.map((b) => [b.id, b])), cur = new Map(now.map((b) => [b.id, b]));
    for (const b of now) {
        const o = old.get(b.id);
        if (!o) { out.push(`- ${layout}${blockName(b)} added: ${whole(b)}`); continue; }
        const f = fields(o as unknown as Record<string, unknown>, b as unknown as Record<string, unknown>, ["items"]);
        if (f.length) out.push(`- ${layout}${blockName(b)}: ${f.join(", ")}`);
        items(o.items, b.items, `${layout}${blockName(b)}`, out);
    }
    for (const b of was) if (!cur.has(b.id)) out.push(`- ${layout}${blockName(b)} removed`);
    const ow = was.map((b) => b.id).filter((k) => cur.has(k)), nw = now.map((b) => b.id).filter((k) => old.has(k));
    if (ow.join() !== nw.join()) out.push(`- ${layout}blocks in a new order (bottom to top): ${nw.join(", ")}`);
}

function marks(was: Mark[] = [], now: Mark[] = [], out: string[]) {
    const old = new Map(was.map((m) => [m.id, m])), cur = new Map(now.map((m) => [m.id, m]));
    const name = (m: Mark) => `${m.kind}${m.text ? ` "${m.text.split("\n")[0].slice(0, 60)}"` : ""} (${m.id})`;
    for (const m of now) { const o = old.get(m.id); if (!o) out.push(`- mark ${name(m)} added`); else if (JSON.stringify(o) !== JSON.stringify(m)) out.push(`- mark ${name(m)} changed`); }
    for (const m of was) if (!cur.has(m.id)) out.push(`- mark ${name(m)} removed`);
}

export function describeEdit(was: Page, now: Page): string[] {
    const out: string[] = [];
    const f = fields(was as unknown as Record<string, unknown>, now as unknown as Record<string, unknown>, ["blocks", "land", "marks"]);
    if (f.length) out.push(`- the screen: ${f.join(", ")}`);
    blocks(was.blocks, now.blocks, "", out);
    if (was.land || now.land) blocks(was.land, now.land, "landscape, ", out);
    marks(was.marks, now.marks, out);
    return out;
}

// the same change for people, as History shows it: part by part (the screen itself, each block, the notes), each a few
// labelled lines in one order (Place, Size, Text, Look, Items), with the numbers before and after. Items are counted in
// their block. state: a block that is new or gone
export type Tone = "add" | "rem" | "";
// a line is a pair of numbers before and after (each in a column of its own), words before and after, or plain bits
export interface Line { label: string; nums?: { was: [string, string]; now: [string, string]; sep: string }; words?: [string, string]; bits?: { text: string; tone?: Tone }[] }
export interface Change { name: string; state?: "New" | "Removed"; rows: Line[] }
const LOOK: Record<string, string> = { fill: "colour", stroke: "colour", color: "colour", bg: "background", sw: "outline", sides: "outline", dash: "outline", r: "corners", size: "font", wt: "font", font: "font", ls: "font", lh: "font", upper: "font", align: "alignment", valign: "alignment", src: "picture", fit: "picture", pos: "picture", op: "opacity" };
const LOOKS = ["colour", "background", "outline", "corners", "font", "alignment", "picture", "opacity"];
const PLACED = ["x", "y", "dx", "dy", "g", "w", "h", "rot"];
const round = (v: unknown) => (typeof v === "number" ? String(Math.round(v)) : typeof v === "string" ? v : "auto");
// two pairs as they read: whole numbers, with one decimal when whole ones would look the same; null: too small to show
const pairs = (label: string, sep: string, was: [unknown, unknown], now: [unknown, unknown]): Line => {
    const of = (f: (v: unknown) => string) => ({ was: was.map(f) as [string, string], now: now.map(f) as [string, string], sep });
    const same = (n: { was: string[]; now: string[] }) => n.was.join() === n.now.join();
    let nums = of(round); if (same(nums)) nums = of((v) => (typeof v === "number" ? v.toFixed(1) : round(v)));
    return same(nums) ? { label, bits: [{ text: "By less than 0.1" }] } : { label, nums };
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const short = (s: string) => { const t = s.split("\n")[0]; return t.length > 28 ? `${t.slice(0, 27)}…` : t; };
type Obj = Record<string, unknown>;
const differ = (a: Obj, b: Obj, skip: string[]) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !skip.includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
interface Tally { look: Set<string>; texts: [string, string][]; add: number; rem: number; moved: number; other: number }
function tally(was: Item[] = [], now: Item[] = [], t: Tally) {
    const old = new Map(was.map((x, i) => [keyOf(x, i), x])), cur = new Map(now.map((x, i) => [keyOf(x, i), x]));
    for (const [k, it] of cur) {
        const o = old.get(k); if (!o) { t.add++; continue; }
        const f = differ(o as unknown as Obj, it as unknown as Obj, ["items", "id"]);
        if (f.includes("v")) t.texts.push([o.v ?? "", it.v ?? ""]);
        for (const x of f) if (LOOK[x]) t.look.add(LOOK[x]);
        if (f.some((x) => PLACED.includes(x))) t.moved++; else if (f.some((x) => x !== "v" && !LOOK[x])) t.other++;
        if (o.items || it.items) tally(o.items, it.items, t);
    }
    for (const k of old.keys()) if (!cur.has(k)) t.rem++;
}
const lookBits = (l: Set<string>) => [{ text: cap(LOOKS.filter((x) => l.has(x)).join(", ")) }];
const countBits = (add: number, rem: number, more: [number, string][] = []) => {
    const bits: { text: string; tone?: Tone }[] = [];
    if (add) bits.push({ text: `${add} added`, tone: "add" });
    if (rem) bits.push({ text: `${rem} removed`, tone: "rem" });
    for (const [n, w] of more) if (n) bits.push({ text: `${n} ${w}` });
    return bits;
};
function blockChange(o: Block, b: Block, name: string): Change | null {
    const a = o as unknown as Obj, c = b as unknown as Obj, f = differ(a, c, ["items", "id"]), rows: Change["rows"] = [];
    const t: Tally = { look: new Set(f.map((k) => LOOK[k]).filter(Boolean)), texts: [], add: 0, rem: 0, moved: 0, other: 0 }; tally(o.items, b.items, t);
    if (f.includes("name")) rows.push({ label: "Name", words: [short(o.name), short(b.name)] });
    if (f.includes("x") || f.includes("y")) rows.push(pairs("Place", ",", [o.x, o.y], [b.x, b.y]));
    if (f.includes("w") || f.includes("h")) rows.push(pairs("Size", "×", [o.w, o.h], [b.w, b.h]));
    if (t.texts.length === 1) rows.push({ label: "Text", words: [short(t.texts[0][0]) || "Empty", short(t.texts[0][1]) || "Empty"] });
    else if (t.texts.length) rows.push({ label: "Text", bits: [{ text: `${t.texts.length} reworded` }] });
    if (t.look.size) rows.push({ label: "Look", bits: lookBits(t.look) });
    const n = countBits(t.add, t.rem, [[t.moved, "moved"], [t.other, "changed"]]); if (n.length) rows.push({ label: "Items", bits: n });
    if (f.some((k) => !LOOK[k] && !["x", "y", "w", "h", "name"].includes(k))) rows.push({ label: "Other", bits: [{ text: "Settings" }] });
    return rows.length ? { name, rows } : null;
}
// size: a screen's device
export function changesOf(was: Page, now: Page, size: (p: Page) => { name: string; w: number; h: number }): Change[] {
    const out: Change[] = [], rows: Change["rows"] = [], a = was as unknown as Obj, b = now as unknown as Obj;
    const f = differ(a, b, ["blocks", "land", "marks", "id"]), row = (label: string, text: string) => rows.push({ label, bits: [{ text }] });
    if (f.includes("name")) rows.push({ label: "Name", words: [short(was.name), short(now.name)] });
    if (f.includes("device")) { const x = size(was), y = size(now); rows.push(x.w === y.w && x.h === y.h ? { label: "Device", words: [short(x.name), short(y.name)] } : pairs("Size", "×", [x.w, x.h], [y.w, y.h])); }
    if (f.includes("bg")) row("Look", "Background");
    if (f.includes("note")) row("Note", now.note ? (was.note ? "Reworded" : "Added") : "Removed");
    if (f.includes("parent") || f.includes("link")) row("Opens", "From another place");
    if (f.includes("mock")) row("Status", now.mock ? "Mock" : "Real");
    if (f.some((k) => !["name", "device", "bg", "note", "parent", "link", "mock"].includes(k))) row("Other", "Settings");
    const order = (x: Block[] | undefined, y: Block[] | undefined) => { const has = new Set((y ?? []).map((q) => q.id)); return (x ?? []).map((q) => q.id).filter((q) => has.has(q)).join(); };
    if (order(was.blocks, now.blocks) !== order(now.blocks, was.blocks) || order(was.land, now.land) !== order(now.land, was.land)) row("Order", "Blocks in a new order");
    if (rows.length) out.push({ name: "Screen", rows });
    for (const [layout, x, y] of [["", was.blocks, now.blocks], ["Landscape, ", was.land, now.land]] as const) {
        const old = new Map((x ?? []).map((q) => [q.id, q])), cur = new Set((y ?? []).map((q) => q.id));
        for (const bl of y ?? []) {
            const o = old.get(bl.id), name = cap(layout + bl.name);
            if (!o) { out.push({ name, state: "New", rows: [] }); continue; }
            const c = blockChange(o, bl, name); if (c) out.push(c);
        }
        for (const o of x ?? []) if (!cur.has(o.id)) out.push({ name: cap(layout + o.name), state: "Removed", rows: [] });
    }
    const mo = new Map((was.marks ?? []).map((m) => [m.id, JSON.stringify(m)])), mn = new Map((now.marks ?? []).map((m) => [m.id, JSON.stringify(m)]));
    const bits = countBits([...mn.keys()].filter((k) => !mo.has(k)).length, [...mo.keys()].filter((k) => !mn.has(k)).length, [[[...mn].filter(([k, v]) => mo.has(k) && mo.get(k) !== v).length, "changed"]]);
    if (bits.length) out.push({ name: "Notes and areas", rows: [{ label: "Marks", bits }] });
    return out;
}
