import { App, normalizePath, TFile } from "obsidian";

// The guide for agents (docs/for-agents.md and the README's field reference, put in at build time: esbuild.config.mjs),
// written into the vault so an agent reads the version that matches this plugin, with no network: as VELLUM.md in the
// Vellum folder, beside the app folders (one copy for every app), or as a Claude Code skill. Its first line says which
// Vellum wrote it; an update writes it again. A VELLUM.md without that line (the user's own) is never touched
declare const VELLUM_GUIDE: string;
const GUIDE = VELLUM_GUIDE;   // once: the build puts the text in wherever the name is used

export const GUIDE_FILE = "VELLUM.md";
export const SKILL_PATH = ".claude/skills/vellum/SKILL.md";
const stamp = (version: string) => `<!-- Written by Vellum ${version}. Vellum writes it again on each update and from the command "Add the agent guide"; edits here are lost. -->\n\n`;
const skill = (version: string) => `---
name: vellum
description: Designing app screens with Vellum, an Obsidian plugin (one JSON file per screen in a folder with _doc.json). Use when reading or writing Vellum screens, setting up a new app's frame, drawing mock options, or answering the user's marks.
---
${stamp(version)}${GUIDE}`;

// the Vellum version a guide file was written by (none: not written by Vellum, left alone)
const writtenBy = (text: string) => /<!-- Written by Vellum (\d+\.\d+\.\d+)/.exec(text)?.[1] ?? null;

// VELLUM.md in the Vellum folder: written, or written again; null when the folder has one Vellum did not write
export async function writeGuide(app: App, dir: string, version: string): Promise<string | null> {
    const path = normalizePath(`${dir}/${GUIDE_FILE}`), text = stamp(version) + GUIDE, f = app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) { if (!writtenBy(await app.vault.read(f))) return null; await app.vault.modify(f, text); }
    else await app.vault.create(path, text);
    return path;
}
// the skill at the vault's root (a hidden folder: through the adapter, which the vault's file list does not cover)
export async function writeSkill(app: App, version: string): Promise<string> {
    const a = app.vault.adapter, dir = SKILL_PATH.slice(0, SKILL_PATH.lastIndexOf("/"));
    if (!(await a.exists(dir))) await a.mkdir(dir);
    await a.write(SKILL_PATH, skill(version));
    return SKILL_PATH;
}
// a guide Vellum wrote that says something else than this version's. Not one the user wrote, nor one a newer Vellum wrote
// (a vault synced with a computer that is updated already); line ends don't count (git may change them)
const isOld = (text: string, now: string, version: string) => {
    const by = writtenBy(text); if (!by) return false;
    const a = by.split(".").map(Number), b = version.split(".").map(Number), i = a.findIndex((n, k) => n !== b[k]);
    return (i < 0 || a[i] < b[i]) && text.replace(/\r\n/g, "\n") !== now.replace(/\r\n/g, "\n");
};
// at every start: the guides Vellum wrote before, written again when they are old. One that can't be written doesn't stop
// the others, and is tried again at the next start
export async function refreshGuides(app: App, version: string) {
    const text = stamp(version) + GUIDE, a = app.vault.adapter;
    for (const f of app.vault.getFiles().filter((x) => x.name === GUIDE_FILE)) {
        try { if (isOld(await app.vault.read(f), text, version)) await app.vault.modify(f, text); } catch { /* the next start */ }
    }
    try { if (await a.exists(SKILL_PATH) && isOld(await a.read(SKILL_PATH), skill(version), version)) await a.write(SKILL_PATH, skill(version)); } catch { /* the next start */ }
}
