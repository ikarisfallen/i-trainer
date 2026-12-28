# Draws the app icons: a tuning needle standing in the green. From the repo root: python tools/make-icons.py (needs Pillow)
import math
from PIL import Image, ImageDraw

BG, ARC, GREEN, NEEDLE = (15, 20, 26), (52, 70, 96), (79, 208, 127), (232, 237, 243)

def draw(size):
    S = size * 4
    im = Image.new('RGB', (S, S), BG)
    d = ImageDraw.Draw(im)
    cx, cy, r, w = S * 0.5, S * 0.68, S * 0.36, round(S * 0.075)
    box = [cx - r, cy - r, cx + r, cy + r]
    d.arc(box, 200, 340, fill=ARC, width=w)
    d.arc(box, 254, 286, fill=GREEN, width=w)
    a = math.radians(-86)
    d.line([(cx, cy), (cx + S * 0.27 * math.cos(a), cy + S * 0.27 * math.sin(a))], fill=NEEDLE, width=round(S * 0.032))
    k = S * 0.055
    d.ellipse([cx - k, cy - k, cx + k, cy + k], fill=NEEDLE)
    return im.resize((size, size), Image.LANCZOS)

for name, size in (('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)):
    draw(size).save(name)
