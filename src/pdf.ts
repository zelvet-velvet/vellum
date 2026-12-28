// Several SVGs as one PDF, each on a page of its own size: shapes stay shapes and words stay words. Printed by a page of
// Electron's that is never shown and holds only them; it asks nothing of the network. None on a phone

interface Page { loadURL(u: string): Promise<void>; destroy(): void; webContents: { executeJavaScript(code: string): Promise<unknown>; printToPDF(o: object): Promise<Uint8Array> } }
type Maker = new (o: object) => Page;
const maker = (): Maker | null => {
    try { return (window as unknown as { require?: (m: string) => { remote?: { BrowserWindow?: Maker } } }).require?.("electron").remote?.BrowserWindow ?? null; } catch { return null; }
};
export const canPdf = () => !!maker();

export const toPdf = async (title: string, svgs: string[]): Promise<Blob> => {
    const Win = maker(); if (!Win) throw new Error("PDF needs Obsidian on a computer");
    const sizes = svgs.map((s) => /^<svg [^>]*?width="([\d.]+)" height="([\d.]+)"/.exec(s)?.slice(1).map(Number) ?? [100, 100]);
    const css = "html,body{margin:0;padding:0}svg{display:block}section{overflow:hidden;break-inside:avoid;break-after:page}section:last-child{break-after:auto}"
        + sizes.map(([w, h], i) => `@page p${i}{size:${w}px ${h}px;margin:0}#p${i}{page:p${i};width:${w}px;height:${h}px}`).join("");
    const html = svgs.map((s, i) => `<section id="p${i}">${s}</section>`).join("");
    const page = new Win({ show: false, focusable: false, skipTaskbar: true, width: 800, height: 600, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: "vellum-pdf" } });
    try {
        await page.loadURL("about:blank");
        // its fonts and pictures read before it is printed
        await page.webContents.executeJavaScript(`(async () => { document.title = ${JSON.stringify(title)}; const s = document.createElement("style"); s.textContent = ${JSON.stringify(css)}; document.head.append(s); document.body.innerHTML = ${JSON.stringify(html)};
            await Promise.all([...document.fonts].map((f) => f.load().catch(() => 0))); await Promise.all([...document.querySelectorAll("image")].map((e) => { const i = new Image(); i.src = e.getAttribute("href"); return i.decode().catch(() => 0); })); })()`);
        const data = await page.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
        return new Blob([new Uint8Array(data)], { type: "application/pdf" });
    } finally { page.destroy(); }
};
