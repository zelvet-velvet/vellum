// Screens as one HTML file that opens in any browser: the SVGs of the export with their names, in rows that wrap to the
// window. No script, and nothing asked of the network (its own rule says so)

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface Look { back: string; text: string }

// names: under each screen; none for the Map, which has them in it
export const toHtml = (title: string, svgs: string[], names: string[], look: Look): string => {
    // a font used on several screens is in the file once
    const fonts = new Set<string>();
    const figures = svgs.map((s, i) => {
        const svg = s.trim().replace(/^(<svg [^>]*>)<style>(.*?)<\/style>/s, (_, open: string, css: string) => { for (const f of css.match(/@font-face\{[^}]*\}/g) ?? []) fonts.add(f); return open; })
            .replace(/<g id="/g, '<g data-name="');   // two screens can have a block of the same name
        return `<figure>${svg}${names[i] ? `<figcaption>${esc(names[i])}</figcaption>` : ""}</figure>`;
    });
    const css = `body{margin:0;padding:32px;background:${look.back};color:${look.text};font:14px/1.4 system-ui,sans-serif}h1{margin:0 0 24px;font-size:20px;font-weight:600}`
        + "main{display:flex;flex-wrap:wrap;gap:40px 32px;align-items:flex-start}figure{margin:0;max-width:100%}figure>svg{display:block;max-width:100%;height:auto}figcaption{margin-top:10px;text-align:center}"
        + "main.is-map{display:block}main.is-map>figure{max-width:none;overflow-x:auto}main.is-map>figure>svg{max-width:none}@media print{figure{break-inside:avoid}}";
    return `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">\n`
        + `<title>${esc(title)}</title>\n<style>${[...fonts].join("")}${css}</style>\n</head>\n<body>\n<h1>${esc(title)}</h1>\n<main${names.length ? "" : ' class="is-map"'}>\n${figures.join("\n")}\n</main>\n</body>\n</html>\n`;
};
