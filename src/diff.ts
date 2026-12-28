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

// the same change for people, as History shows it: part by part (the screen itself, each block, the notes). Place and size
// are drawn (History has both screens); a tag says what a picture cannot: a look, words, items counted in their block
export type Tone = "add" | "rem" | "";
export interface Tag { text: string; tone?: Tone; dots?: [string, string]; words?: [string, string] }   // dots: a colour before and after
export interface Change { name: string; id?: string; land?: boolean; state?: "New" | "Removed"; tags: Tag[] }   // id: the block
const LOOK: Record<string, string> = { fill: "Colour", stroke: "Colour", color: "Colour", bg: "Background", sw: "Outline", sides: "Outline", dash: "Outline", r: "Corners", size: "Font", wt: "Font", font: "Font", ls: "Font", lh: "Font", upper: "Font", align: "Alignment", valign: "Alignment", src: "Picture", fit: "Picture", pos: "Picture", op: "Opacity", start: "Arc", sweep: "Arc", cap: "Arc", path: "Path", bend: "Path", rot: "Turn" };
const LOOKS = ["Colour", "Background", "Outline", "Corners", "Font", "Alignment", "Picture", "Opacity", "Arc", "Path", "Turn"];
const PLACED = ["x", "y", "dx", "dy", "g", "w", "h"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const short = (s: string) => { const t = s.split("\n")[0]; return !t ? "Empty" : t.length > 24 ? `${t.slice(0, 23)}…` : t; };
type Obj = Record<string, unknown>;
const differ = (a: Obj, b: Obj, skip: string[]) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !skip.includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
interface Tally { look: Set<string>; colours: Map<string, [string, string]>; texts: [string, string][]; add: number; rem: number; moved: number; other: number }
// the colours that changed on one thing, each pair once
const colours = (a: Obj, b: Obj, f: string[], into: Map<string, [string, string]>) => {
    for (const k of f) if (LOOK[k] === "Colour") { const c: [string, string] = [a[k], b[k]].map((v) => (typeof v === "string" ? v : "")) as [string, string]; into.set(c.join(">"), c); }
};
function tally(was: Item[] = [], now: Item[] = [], t: Tally) {
    const old = new Map(was.map((x, i) => [keyOf(x, i), x])), cur = new Map(now.map((x, i) => [keyOf(x, i), x]));
    for (const [k, it] of cur) {
        const o = old.get(k); if (!o) { t.add++; continue; }
        const f = differ(o as unknown as Obj, it as unknown as Obj, ["items", "id"]);
        colours(o as unknown as Obj, it as unknown as Obj, f, t.colours);
        if (f.includes("v")) t.texts.push([o.v ?? "", it.v ?? ""]);
        for (const x of f) if (LOOK[x]) t.look.add(LOOK[x]);
        if (f.some((x) => PLACED.includes(x))) t.moved++; else if (f.some((x) => x !== "v" && !LOOK[x])) t.other++;
        if (o.items || it.items) tally(o.items, it.items, t);
    }
    for (const k of old.keys()) if (!cur.has(k)) t.rem++;
}
const counted = (add: number, rem: number, more: [number, string][] = []): Tag[] => [
    ...(add ? [{ text: `${add} added`, tone: "add" as Tone }] : []), ...(rem ? [{ text: `${rem} removed`, tone: "rem" as Tone }] : []),
    ...more.filter(([n]) => n).map(([n, w]) => ({ text: `${n} ${w}` })),
];
function blockTags(o: Block, b: Block): Tag[] | null {
    const a = o as unknown as Obj, c = b as unknown as Obj, f = differ(a, c, ["items", "id"]);
    const t: Tally = { look: new Set(f.map((k) => LOOK[k]).filter(Boolean)), colours: new Map(), texts: [], add: 0, rem: 0, moved: 0, other: 0 };
    colours(a, c, f, t.colours); const own = [...t.colours.values()]; tally(o.items, b.items, t);
    const all = [...t.colours.values()], dots = own.length === 1 ? own[0] : all.length === 1 ? all[0] : undefined, tags: Tag[] = [];
    if (f.includes("name")) tags.push({ text: "Name", words: [short(o.name), short(b.name)] });
    if (t.texts.length === 1) tags.push({ text: "Text", words: [short(t.texts[0][0]), short(t.texts[0][1])] });
    else if (t.texts.length) tags.push({ text: `${t.texts.length} texts reworded` });
    for (const l of LOOKS) if (t.look.has(l)) tags.push(l === "Colour" && dots ? { text: l, dots } : { text: l });
    tags.push(...counted(t.add, t.rem, [[t.moved, "moved"], [t.other, "changed"]]));
    if (f.some((k) => !LOOK[k] && !["x", "y", "w", "h", "name"].includes(k))) tags.push({ text: "Other settings" });
    return f.length || tags.length ? tags : null;
}
export function changesOf(was: Page, now: Page): Change[] {
    const out: Change[] = [], tags: Tag[] = [], f = differ(was as unknown as Obj, now as unknown as Obj, ["blocks", "land", "marks", "id"]);
    if (f.includes("name")) tags.push({ text: "Name", words: [short(was.name), short(now.name)] });
    if (f.includes("bg")) tags.push({ text: "Background", dots: [was.bg ?? "", now.bg ?? ""] });
    if (f.includes("note")) tags.push({ text: now.note ? (was.note ? "Note reworded" : "Note added") : "Note removed" });
    if (f.includes("parent") || f.includes("link")) tags.push({ text: "Opens from another place" });
    if (f.includes("mock")) tags.push({ text: now.mock ? "Now a mock" : "Now a real screen" });
    else if (f.includes("group")) tags.push({ text: "In another group of options" });
    if (f.some((k) => !["name", "device", "bg", "note", "parent", "link", "mock", "group"].includes(k))) tags.push({ text: "Other settings" });
    const order = (x: Block[] | undefined, y: Block[] | undefined) => { const has = new Set((y ?? []).map((q) => q.id)); return (x ?? []).map((q) => q.id).filter((q) => has.has(q)).join(); };
    if (order(was.blocks, now.blocks) !== order(now.blocks, was.blocks) || order(was.land, now.land) !== order(now.land, was.land)) tags.push({ text: "Blocks in a new order" });
    for (const [land, x, y] of [[false, was.blocks, now.blocks], [true, was.land, now.land]] as const) {
        const old = new Map((x ?? []).map((q) => [q.id, q])), cur = new Set((y ?? []).map((q) => q.id)), at = (b: Block) => ({ name: cap(b.name) + (land ? " (landscape)" : ""), id: b.id, land });
        for (const bl of y ?? []) {
            const o = old.get(bl.id); if (!o) { out.push({ ...at(bl), state: "New", tags: [] }); continue; }
            const t = blockTags(o, bl); if (t) out.push({ ...at(bl), tags: t });
        }
        for (const o of x ?? []) if (!cur.has(o.id)) out.push({ ...at(o), state: "Removed", tags: [] });
    }
    if (tags.length || f.includes("device")) out.push({ name: "The screen itself", tags });
    const mo = new Map((was.marks ?? []).map((m) => [m.id, JSON.stringify(m)])), mn = new Map((now.marks ?? []).map((m) => [m.id, JSON.stringify(m)]));
    const n = counted([...mn.keys()].filter((k) => !mo.has(k)).length, [...mo.keys()].filter((k) => !mn.has(k)).length, [[[...mn].filter(([k, v]) => mo.has(k) && mo.get(k) !== v).length, "changed"]]);
    if (n.length) out.push({ name: "Notes and areas", tags: n });
    return out;
}
