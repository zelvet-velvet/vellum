"""The README's two rows under the banner, each a one-row table as wide as the banner, one picture per cell:
the links to the headings (each with the heading's own pixel icon, assets/icons/h), and under them the language switch
(the one shown in orange, underlined) and what the badges said (the release's version, the Obsidian it needs, the
licence), each with a pixel square in its old badge colour.

Why a table: Obsidian's website shows every picture on a line of its own, so a row of linked pictures stood in a column
there; a table keeps its cells side by side, and each cell's picture can be a link. Why no background: GitHub pads
every cell (13 px a side, 1 px border) and a README can't change that, so the pictures are transparent and the cells
are the buttons. Each cell's width is its picture's plus that padding, as a share of a 1000 px table, so every label in
a row comes out the same size at any page width. The pictures are drawn at four times their size so the table always
reaches the banner's width (GitHub sizes a table to its contents, then shrinks it to fit).

Each picture comes twice: light text for GitHub's dark theme, dark text (-light.svg) for its light one; Obsidian's
website goes by the visitor's system theme, so a light system there gets the dark text on its dark page.

Writes assets/nav/<lang>-<name>.svg and <lang>-<name>-light.svg for English and Traditional Chinese, then the rows between <!-- nav --> and
<!-- /nav --> in README.md and README.zh-TW.md.

    python3 -B scripts/readme-nav.py
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS = os.path.join(ROOT, "assets", "icons", "h")
OUT = os.path.join(ROOT, "assets", "nav")

TEXT, SOFT, DIM, LANG = "#E6E3DC", "#B5B0A6", "#96969B", "#FF5C38"
# the same pictures for GitHub's light theme (<lang>-<name>-light.svg): dark text, a deeper orange
LIGHT = {TEXT: "#2F2D29", SOFT: "#57534C", DIM: "#6E6E73", LANG: "#D9431F"}
FONT = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, 'PingFang TC', 'Microsoft JhengHei', 'Noto Sans TC', sans-serif"
H, SIZE, GAP, ICON = 44, 17, 9, 4 / 3        # the links: height, font size, icon to label, the icons' scale
META_H, META_SIZE, SQ = 40, 16, 10            # the lower row
TABLE, CELL, ZOOM = 1000, 27, 4               # the table's width the shares are of; a cell's padding and border; drawn size

README = {"en": "README.md", "zh": "README.zh-TW.md"}
LINKS = {
    "en": ["Why Vellum", "Install", "Quick start", "With your agent", "File format", "Shortcuts", "FAQ"],
    "zh": ["為何選 Vellum", "安裝", "快速開始", "搭配 agent", "檔案格式", "快捷鍵", "常見問題"],
}
HEADS = {
    "en": ["why-not-an-artifact-or-a-canvas", "install", "quick-start", "with-your-agent", "file-format", "shortcuts", "faq"],
    "zh": ["為何不用-artifact-或-canvas", "安裝", "快速開始", "搭配-agent", "檔案格式", "快捷鍵", "常見問題"],
}
ICON_OF = ["star", "download", "play", "robot", "braces", "keyboard", "question"]
# the version in the release cell: manifest.json's (/cmd-release runs this script in the release commit)
VERSION = json.load(open(os.path.join(ROOT, "manifest.json"), encoding="utf-8"))["version"]
# the lower row: (file name, label, square colour or None for a language, link or None, alt text)
META = {
    "en": [("lang-en", "English", None, None, "English"), ("lang-zh", "繁體中文", None, "README.zh-TW.md", "繁體中文"),
           ("release", f"Release {VERSION}", "#E9892B", "https://github.com/zelvet-velvet/vellum/releases/latest", "Latest release"),
           ("obsidian", "Obsidian 1.6.6+", "#7C3AED", "https://obsidian.md", "Obsidian 1.6.6 or newer"),
           ("license", "MIT license", "#A3CF7E", "LICENSE", "MIT license")],
    "zh": [("lang-en", "English", None, "README.md", "English"), ("lang-zh", "繁體中文", None, None, "繁體中文"),
           ("release", f"版本 {VERSION}", "#E9892B", "https://github.com/zelvet-velvet/vellum/releases/latest", "最新版本"),
           ("obsidian", "Obsidian 1.6.6 以上", "#7C3AED", "https://obsidian.md", "Obsidian 1.6.6 以上"),
           ("license", "MIT 授權", "#A3CF7E", "LICENSE", "MIT 授權")],
}

# advance widths (of 1000) of a semibold sans, enough to size a picture; CJK is one em
NARROW, WIDE = set("fijlrt "), {"m": 833, "w": 722, "W": 944}


def text_width(t: str, size: int = SIZE) -> float:
    w = 0
    for c in t:
        if ord(c) > 0x2E80: w += 1000
        elif c in NARROW: w += 278
        elif c in WIDE: w += WIDE[c]
        elif c.isupper(): w += 667
        else: w += 556
    return w * size / 1000 * 1.07


def icon(name: str, x: float, y: float):
    svg = open(os.path.join(ICONS, name + ".svg"), encoding="utf-8").read()
    vw, vh = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', svg).groups())
    rects = re.findall(r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#\w+)"/>', svg)
    k = ICON
    body = "".join(f'<rect x="{x + int(a) * k:g}" y="{y + int(b) * k:g}" width="{int(w) * k:g}" height="{int(h) * k:g}" fill="{f}"/>' for a, b, w, h, f in rects)
    return body, round(vw * k), round(vh * k)


def text(x: float, h: int, size: int, label: str, colour: str) -> str:
    return f'<text x="{x:g}" y="{h / 2 + size * 0.35:.1f}" font-family="{FONT}" font-size="{size}" font-weight="600" fill="{colour}">{label}</text>'


def link_item(name: str, label: str):
    """(content width, draw(x) -> svg body) for one link: the icon, then its label"""
    _, iw, ih = icon(name, 0, 0)
    def draw(x):
        return icon(name, x, (H - ih) // 2)[0] + text(x + iw + GAP, H, SIZE, label, TEXT)
    return iw + GAP + text_width(label), draw


def meta_item(lang: str, name: str, label: str, sq):
    """(content width, draw(x) -> svg body) for one piece of the lower row"""
    tw = text_width(label, META_SIZE)
    if sq is None:
        def draw(x):
            if name == f"lang-{lang}":
                return text(x, META_H, META_SIZE, label, LANG) + f'<rect x="{x:g}" y="{META_H - 8}" width="{round(tw)}" height="2" fill="{LANG}"/>'
            return text(x, META_H, META_SIZE, label, DIM)
        return tw, draw
    def draw(x):
        return f'<rect x="{x:g}" y="{(META_H - SQ) // 2}" width="{SQ}" height="{SQ}" fill="{sq}"/>' + text(x + SQ + 8, META_H, META_SIZE, label, SOFT)
    return SQ + 8 + tw, draw


def row(items: list, h: int) -> list:
    """(svg, cell share in %) for each item: the table's room shared out evenly over the items' own widths, so the
    pictures in a row are drawn at one scale (their natural size at a 1000 px table) and their contents centred"""
    extra = (TABLE - CELL * len(items) - sum(w for w, _ in items)) / len(items)
    out = []
    for w, draw in items:
        W = round(w + extra)
        body = draw(round((W - w) / 2))
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W * ZOOM}" height="{h * ZOOM}" viewBox="0 0 {W} {h}" shape-rendering="crispEdges">{body}</svg>\n'
        out.append((svg, (W + CELL) / TABLE * 100))
    return out


def light(svg: str) -> str:
    for dark, lit in LIGHT.items(): svg = svg.replace(f'fill="{dark}"', f'fill="{lit}"')
    return svg


def cell(share: float, src: str, alt: str, href) -> str:
    """the picture for the theme: light text on GitHub's dark theme (and Obsidian's website, when the system is dark),
    dark text on its light theme"""
    img = (f'<picture><source media="(prefers-color-scheme: light)" srcset="{src[:-4]}-light.svg">'
           f'<img src="{src}" width="100%" alt="{alt}"></picture>')
    return f'<td width="{share:.2f}%">' + (f'<a href="{href}">{img}</a>' if href else img) + "</td>"


def write(name: str, svg: str):
    open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8").write(svg)
    open(os.path.join(OUT, name + "-light.svg"), "w", encoding="utf-8").write(light(svg))


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".svg"): os.remove(os.path.join(OUT, f))
    for lang in LINKS:
        links = row([link_item(n, l) for n, l in zip(ICON_OF, LINKS[lang])], H)
        meta = row([meta_item(lang, n, l, sq) for n, l, sq, _, _ in META[lang]], META_H)
        cells = [[], []]
        for (svg, share), name, label, head in zip(links, ICON_OF, LINKS[lang], HEADS[lang]):
            write(f"{lang}-{name}", svg)
            cells[0].append(cell(share, f"assets/nav/{lang}-{name}.svg", label, f"#-{head}"))
        for (svg, share), (name, _, _, href, alt) in zip(meta, META[lang]):
            write(f"{lang}-{name}", svg)
            cells[1].append(cell(share, f"assets/nav/{lang}-{name}.svg", alt, href))
        block = "<!-- nav -->\n" + "".join(f"<table><tr>{''.join(c)}</tr></table>\n" for c in cells) + "<!-- /nav -->"
        path = os.path.join(ROOT, README[lang])
        old = open(path, encoding="utf-8").read()
        new = re.sub(r"<!-- nav -->.*?<!-- /nav -->", lambda _: block, old, count=1, flags=re.S)
        if new == old and block not in old: raise SystemExit(f"{path}: no <!-- nav --> … <!-- /nav --> to fill")
        if new != old: open(path, "w", encoding="utf-8").write(new)
        print(path, "rows written")


if __name__ == "__main__":
    main()
