#!/usr/bin/env python3
"""The README's cards: real screens on the banner's conveyor belt, with a headline in normal text.
The scenery is drawn by readme-banner.py's own functions (a 4x pixel grid); headless Chromium puts it together.

Run from the repo root: python3 scripts/readme-cards.py <folder of captures> [card ...]   (writes assets/cards/<card>.png)
The captures and how to take them: the vl-readme-shots skill. CHROME names the browser; without it, Playwright's
headless shell is used. The text is in Segoe UI (Windows)."""
import glob, html as esc, importlib.util, json, os, pathlib, struct, subprocess, sys, tempfile, zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("banner", ROOT / "scripts/readme-banner.py")
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
S, W, H = 4, 400, 312                       # the pixel size, and a card in those pixels: 1600 x 1248 (LOW: less high)
LOW = {"design": 300, "built": 226}
THEMES = ["tomato", "oak", "aluminium", "night", "ink"]
FONTS = pathlib.Path("/mnt/c/Windows/Fonts") if os.path.isdir("/mnt/c/Windows/Fonts") else pathlib.Path("C:/Windows/Fonts")

# card: the capture (None: a layout of its own), the headline in two parts, the two lines at its right
CARDS = {
    "design": (None, "Design apps.", "In Obsidian.", "Phone or desktop,", "in one editor."),
    "file": (None, "One screen.", "One small file.", "Your agent reads and edits", "the same file you do."),
    "built": (None, "Designed here.", "Then built.", "The same page in Vellum", "and in the real app."),
    "themes": (None, "One design.", "Five themes.", "Pick a theme and every", "screen changes with it."),
    "map": ("map", "Every screen,", "one map.", "See how your whole app", "fits together."),
}


def png(path):
    raw = bytearray()
    for row in b.g:
        line = b"\0" + b"".join(bytes.fromhex(c[1:]) * S for c in row)
        raw += line * S
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W * S, b.H * S, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))


def rule(x, y, w):
    """the banner's line: grey, dithering into orange, a small node at its end"""
    for i in range(w - 5):
        t = 1 - i / (w - 1)
        b.p(x + i, y, b.OR if t < .22 or (t < .55 and ((i * 7) % 10) / 10 >= (t - .22) / .33) else "#3A3C46")
    for dx, dy in ((0, 0), (-1, 0), (1, 0), (0, -1), (0, 1)): b.p(x + w - 2 + dx, y + dy, b.OR)


def frame(x, y, w, h, m):
    """the banner's phone edge, round a screenshot"""
    body = b.box(x - m, y - m, w + 2 * m, h + 2 * m, 4)
    b.dshadow(body, 3); b.fill(body, "#2B2B31")
    for (p, q) in body:
        if (p - 1, q) not in body or (p, q - 1) not in body: b.p(p, q, "#4A4A53")
    b.edge(body, b.OUT)


def draft(x, y, w, h):
    body = b.box(x, y, w, h, 4)
    for (p, q) in body:
        b.p(p, q, b.DGH if (p + q) % 6 < 2 else "#1A221E")
        if (p + q) % 2 == 0 and any((p + i, q + j) not in body for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))): b.p(p, q, b.DG)


def parts(shots, x, y, w, h):
    """the tray's file beside its screen (x, y, w, h: the file's side): each block's own lines at the height it is drawn at"""
    screen = json.loads((shots / "tray.json").read_text(encoding="utf-8")); k = h * S / 402; out = []
    for q in screen["blocks"]:
        line = lambda *ks: ", ".join(f'<i>"{n}"</i>: <u>{esc.escape(json.dumps(q[n]))}</u>' for n in ks)
        rows = [line("name") + ","] + ([line("x", "y") + ",", line("w", "h") + ",", '<i>"items"</i>: [ … ]'] if q["h"] > 60 else [line("y", "h") + ", …"])
        top, high = y * S + q["y"] * k, q["h"] * k
        out.append(f'<div class="part" style="left:{x*S}px;top:{top:.0f}px;width:{w*S}px;height:{high:.0f}px"><pre>{chr(10).join(rows)}</pre></div>')
        for i in range(0, 10, 2): b.r(x - 11 + i, round((top + high / 2) / S), 1, 1, b.OR)   # from the block to its lines
    return out


def card(name, shots, tmp):
    src, one, two, l1, l2 = CARDS[name]
    b.W, b.H = W, LOW.get(name, H)
    b.g = [["#1C1D26"] * W for _ in range(b.H)]
    b.floor(); html = []

    def shot(f, x, y, w, h, m, r=4):
        path = shots / f"{f}.png"
        if not path.exists(): sys.exit(f"missing capture: {path}")
        if m: frame(x, y, w, h, m)
        html.append(f'<img src="{path.as_uri()}" style="left:{x*S}px;top:{y*S}px;width:{w*S}px;height:{h*S}px;border-radius:{r}px">')
    if src:
        b.belt8(-20, 392, 74, 302); shot(src, 20, 79, 360, 218, 3)
    elif name == "design":
        b.belt8(-20, 392, 88, 268); shot("window", 20, 94, 247, 168, 3)
        b.dshadow(b.box(283, 76, 97, 205, 12), 3); shot("phone", 283, 76, 97, 205, 0, 62)
    elif name == "file":
        b.belt8(-20, 392, 74, 302); shot("tray", 20, 82, 180, 213, 3)
        frame(216, 82, 164, 213, 3); html += parts(shots, 222, 82, 152, 213)
    elif name == "built":
        b.belt8(-20, 392, 74, 200); shot("window-oak", 20, 79, 171, 116, 3); shot("app", 209, 79, 171, 116, 3)
        for x, t in ((20, "In Vellum"), (209, "The running app")):
            html.append(f'<div class="under" style="left:{x*S}px;top:{204*S}px;width:{171*S}px">{t}</div>')
    else:
        b.belt8(-20, 392, 80, 176); b.belt8(-20, 392, 198, 294)
        shot("colours", 12, 78, 122, 218, 3)
        for (x, y), th in zip([(152, 86), (230, 86), (308, 86), (152, 204), (230, 204)], THEMES): shot("theme-" + th, x, y, 71, 84, 2)
        draft(308, 204, 71, 84)
        html.append(f'<div class="own" style="left:{308*S}px;top:{204*S}px;width:{71*S}px;height:{84*S}px">your own</div>')
    rule(20, 56, 360)
    png(tmp / f"{name}.png")
    page = tmp / f"{name}.html"
    page.write_text(f"""<!doctype html><meta charset="utf-8"><style>
@font-face {{ font-family: T; src: url("{(FONTS / 'segoeui.ttf').as_uri()}"); }}
@font-face {{ font-family: T; font-weight: 700; src: url("{(FONTS / 'segoeuib.ttf').as_uri()}"); }}
@font-face {{ font-family: M; src: url("{(FONTS / 'consola.ttf').as_uri()}"); }}
body {{ margin: 0; width: {W*S}px; height: {b.H*S}px; overflow: hidden; font-family: T; background: url("{name}.png"); }}
img {{ position: absolute; }}
h1 {{ position: absolute; left: 80px; top: 71px; margin: 0; font: 700 84px/110px T; color: {b.TEXT}; white-space: pre; }}
h1 b {{ color: #FF9C78; margin-right: 22px; }}
p {{ position: absolute; right: 80px; top: 80px; margin: 0; font: 31px/44px T; color: #B4B4B8; text-align: right; }}
.own {{ position: absolute; display: grid; place-items: center; font: 700 25px T; color: {b.DG}; }}
.under {{ position: absolute; text-align: center; font: 31px/44px T; color: #B4B4B8; }}
.part {{ position: absolute; box-sizing: border-box; display: grid; align-items: center; padding-left: 26px; border-left: 4px solid {b.OR}; background: #1C1D26; }}
pre {{ margin: 0; font: 32px/40px M; color: #8A8C99; }} i {{ font-style: normal; color: #B4B4B8; }} u {{ text-decoration: none; color: #FF9C78; }}
</style><h1><b>{one}</b>{two}</h1><p>{l1}<br>{l2}</p>{''.join(html)}""", encoding="utf-8")
    out = ROOT / "assets/cards" / f"{name}.png"; out.parent.mkdir(exist_ok=True); out.unlink(missing_ok=True)
    found = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell")))
    chrome = os.environ.get("CHROME") or (found[-1] if found else sys.exit("set CHROME to a Chromium"))
    subprocess.run([chrome, "--headless", "--no-sandbox", "--allow-file-access-from-files", "--hide-scrollbars",
                    f"--window-size={W*S},{b.H*S}", f"--screenshot={out}", page.as_uri()], check=True, capture_output=True, timeout=40)
    print(f"{out.relative_to(ROOT)}: {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    with tempfile.TemporaryDirectory() as t:
        for n in sys.argv[2:] or CARDS: card(n, pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(t))
