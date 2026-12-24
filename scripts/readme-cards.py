#!/usr/bin/env python3
"""The README's cards (assets/cards/), drawn from the screens they are designed on: the "README card" screens of the
design Ledgerline, in the maintainer's design vault. Edit a card there, in Vellum, then draw it again:

  python3 scripts/readme-cards.py <vault> <lucide icons folder> [card ...]

It runs scripts/shots/draw.mjs for each; what that needs (the icons, a Chromium, the fonts) is in the vl-readme-shots skill."""
import concurrent.futures, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CARDS = {
    "design": "1 Any design",
    "ask": "2 The editor",
    "review": "3 The agent's change",
    "mocks": "4 Mock options",
    "file": "5 One small file",
    "map": "6 The map",
    "themes": "7 Five themes",
}

if len(sys.argv) < 3 or set(sys.argv[3:]) - set(CARDS): sys.exit(__doc__ + "\n\nCards: " + ", ".join(CARDS))
vault, icons, names = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3:] or list(CARDS)


def draw(card):
    out = ROOT / "assets/cards" / f"{card}.png"
    subprocess.run(["node", str(ROOT / "scripts/shots/draw.mjs"), str(vault / "Vellum/Ledgerline"), str(vault), icons, str(out),
                    f"README card · {CARDS[card]}", "tomato", "1"], check=True)


with concurrent.futures.ThreadPoolExecutor(3) as pool: list(pool.map(draw, names))
