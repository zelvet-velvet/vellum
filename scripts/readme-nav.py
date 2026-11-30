"""The README's two rows under the banner.

The links to the headings, each with the heading's own pixel icon (assets/icons/h): a one-row table as wide as the
banner, one linked picture per cell. Obsidian's website shows every picture on a line of its own, so a row of linked
pictures stood in a column there; a table keeps its cells side by side. GitHub pads every cell (13 px a side, 1 px
border) and a README can't change that, so the pictures are transparent and the cells are the buttons. Each cell's
width is its picture's plus that padding, as a share of a 1000 px table, so every label comes out the same size at any
page width. The pictures are drawn at four times their size so the table always reaches the banner's width (GitHub
sizes a table to its contents, then shrinks it to fit). Each comes twice: light text for GitHub's dark theme, dark text
(-light.svg) for its light one; Obsidian's website goes by the visitor's system theme.

Under them, one picture of the banner's floor (2 px grain, the floor's joint) as wide as the banner, no links: the
languages on the left (the one shown in orange, underlined) and on the right what the badges said (the release's
version, the Obsidian it needs, the licence), each with a pixel square in its old badge colour. One picture so it is a
row on Obsidian's website too; the language switch is a plain text link under it.

Writes assets/nav/ for English and Traditional Chinese, then the rows between <!-- nav --> and <!-- /nav --> in
README.md and README.zh-TW.md.

    python3 -B scripts/readme-nav.py
"""
import json
import os
import random
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS = os.path.join(ROOT, "assets", "icons", "h")
OUT = os.path.join(ROOT, "assets", "nav")

TEXT, SOFT, DIM, LANG = "#E6E3DC", "#B5B0A6", "#96969B", "#FF5C38"
# the same pictures for GitHub's light theme (<lang>-<name>-light.svg): dark text, a deeper orange
LIGHT = {TEXT: "#2F2D29", SOFT: "#57534C", DIM: "#6E6E73", LANG: "#D9431F"}
FONT = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, 'PingFang TC', 'Microsoft JhengHei', 'Noto Sans TC', sans-serif"
H, SIZE, GAP, ICON = 44, 17, 9, 4 / 3        # the links: height, font size, icon to label, the icons' scale
META_H, META_SIZE, SQ, MPAD = 40, 16, 10, 18   # the lower row
WIDTH = 980                                   # the lower row's picture: the banner's width
SLABS = ["#1B1C24", "#1D1E26", "#1A1B22"]     # the banner's floor (scripts/readme-banner.py, floor())
GRAIN_DARK, GRAIN_LIGHT, JOINT, JOINTL, SEAM = "#191A21", "#20212A", "#15161C", "#22232C", "#3A3C4A"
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
# the lower row: (label, square colour or None for a language); the language switch under it: (label, link or None)
META = {
    "en": [("English", None), ("繁體中文", None), (f"Release {VERSION}", "#E9892B"), ("Obsidian 1.6.6+", "#7C3AED"), ("MIT license", "#A3CF7E")],
    "zh": [("English", None), ("繁體中文", None), (f"版本 {VERSION}", "#E9892B"), ("Obsidian 1.6.6 以上", "#7C3AED"), ("MIT 授權", "#A3CF7E")],
}
SHOWN = {"en": "English", "zh": "繁體中文"}
SWITCH = {"en": [("English", None), ("繁體中文", "README.zh-TW.md")], "zh": [("English", "README.md"), ("繁體中文", None)]}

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


def slab(W: int, h: int, i: int, last: bool, seed: int) -> str:
    """the floor's tone and grain in 2 px pixels, its joint on the right (none on the last)"""
    rnd = random.Random(seed)
    body = f'<rect width="{W}" height="{h}" fill="{SLABS[(i * 7) % 3]}"/>'
    for y in range(0, h, 2):
        for x in range(0, W, 2):
            n = rnd.random()
            if n < 0.06: body += f'<rect x="{x}" y="{y}" width="2" height="2" fill="{GRAIN_DARK}"/>'
            elif n > 0.965: body += f'<rect x="{x}" y="{y}" width="2" height="2" fill="{GRAIN_LIGHT}"/>'
    if not last: body += f'<rect x="{W - 4}" width="2" height="{h}" fill="{JOINT}"/><rect x="{W - 2}" width="2" height="{h}" fill="{JOINTL}"/>'
    return body


def meta_row(lang: str) -> str:
    """the lower row as one picture, 980 px: the languages, bare floor, then the facts, each piece a slab of the floor"""
    langs, facts = [m for m in META[lang] if m[1] is None], [m for m in META[lang] if m[1]]
    pieces = []   # (width, body drawn at 0, 0)
    for k, (label, _) in enumerate(langs):
        W = round(MPAD + text_width(label, META_SIZE) + MPAD / 2) // 2 * 2 + (8 if k == 0 else 0)
        body = slab(W, META_H, 1, True, 41 + k)
        x = MPAD if k == 0 else MPAD / 2
        if label == SHOWN[lang]:
            body += text(x, META_H, META_SIZE, label, LANG) + f'<rect x="{x:g}" y="{META_H - 8}" width="{round(text_width(label, META_SIZE))}" height="2" fill="{LANG}"/>'
        else: body += text(x, META_H, META_SIZE, label, DIM)
        if k == 0: body += f'<rect x="{W - 6}" y="12" width="2" height="{META_H - 24}" fill="{SEAM}"/>'
        pieces.append((W, body))
    fw = [round(MPAD + SQ + 8 + text_width(label, META_SIZE) + MPAD) // 2 * 2 for label, _ in facts]
    gap = WIDTH - sum(w for w, _ in pieces) - sum(fw)
    pieces.append((gap, slab(gap, META_H, 1, False, 47)))
    for k, ((label, sq), W) in enumerate(zip(facts, fw)):
        body = slab(W, META_H, 2, True, 51 + k)
        body += f'<rect x="{MPAD}" y="{(META_H - SQ) // 2}" width="{SQ}" height="{SQ}" fill="{sq}"/>' + text(MPAD + SQ + 8, META_H, META_SIZE, label, SOFT)
        if k < len(facts) - 1: body += f'<rect x="{W - 2}" y="12" width="2" height="{META_H - 24}" fill="{SEAM}"/>'
        pieces.append((W, body))
    x, parts = 0, ""
    for W, body in pieces:
        parts += f'<g transform="translate({x} 0)">{body}</g>'
        x += W
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{META_H}" viewBox="0 0 {WIDTH} {META_H}" shape-rendering="crispEdges">{parts}</svg>\n'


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
        cells = []
        for (svg, share), name, label, head in zip(links, ICON_OF, LINKS[lang], HEADS[lang]):
            write(f"{lang}-{name}", svg)
            cells.append(cell(share, f"assets/nav/{lang}-{name}.svg", label, f"#-{head}"))
        open(os.path.join(OUT, f"{lang}-meta.svg"), "w", encoding="utf-8").write(meta_row(lang))
        alt = " · ".join(label for label, _ in META[lang])
        switch = " · ".join(f'<a href="{href}">{label}</a>' if href else label for label, href in SWITCH[lang])
        block = ("<!-- nav -->\n" + f"<table><tr>{''.join(cells)}</tr></table>\n"
                 + f'<p align="center">\n  <img src="assets/nav/{lang}-meta.svg" width="100%" alt="{alt}"><br>\n  {switch}\n</p>\n<!-- /nav -->')
        path = os.path.join(ROOT, README[lang])
        old = open(path, encoding="utf-8").read()
        new = re.sub(r"<!-- nav -->.*?<!-- /nav -->", lambda _: block, old, count=1, flags=re.S)
        if new == old and block not in old: raise SystemExit(f"{path}: no <!-- nav --> … <!-- /nav --> to fill")
        if new != old: open(path, "w", encoding="utf-8").write(new)
        print(path, "rows written")


if __name__ == "__main__":
    main()
