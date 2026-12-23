"""Turn the green-screen operator lineup render into a transparent PNG.

Usage: python scripts/make_lineup_png.py <source.jpg> <out.png> [preview.jpg]
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

src_path, out_path = sys.argv[1], sys.argv[2]
preview_path = sys.argv[3] if len(sys.argv) > 3 else None

im = Image.open(src_path).convert("RGB")
rgb = np.asarray(im).astype(np.float32)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
h, w = g.shape

# Candidate chroma-green pixels: green clearly dominates both other channels.
dom = g - np.maximum(r, b)
cand = (g > 90) & (dom > 55)

# Flood fill from the image border so green inside characters (eyes, gems) stays.
bg = np.zeros((h, w), dtype=bool)
q = deque()
for x in range(w):
    for y in (0, h - 1):
        if cand[y, x] and not bg[y, x]:
            bg[y, x] = True
            q.append((y, x))
for y in range(h):
    for x in (0, w - 1):
        if cand[y, x] and not bg[y, x]:
            bg[y, x] = True
            q.append((y, x))
while q:
    y, x = q.popleft()
    for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
        if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and cand[ny, nx]:
            bg[ny, nx] = True
            q.append((ny, nx))

# Also treat small green pockets touching the background as background.
for _ in range(2):
    grown = bg.copy()
    grown[1:] |= bg[:-1]
    grown[:-1] |= bg[1:]
    grown[:, 1:] |= bg[:, :-1]
    grown[:, :-1] |= bg[:, 1:]
    bg = grown & ((dom > 22) | bg)

# Green pockets enclosed between limbs are not border-connected but are still
# chroma background. Remove every strongly green pixel too.
bg |= (dom > 62) & (g > 105)

# One-pixel green fringe: grow into neighbouring slightly-green pixels.
for _ in range(2):
    grown = bg.copy()
    grown[1:] |= bg[:-1]
    grown[:-1] |= bg[1:]
    grown[:, 1:] |= bg[:, :-1]
    grown[:, :-1] |= bg[:, 1:]
    bg = grown & ((dom > 20) | bg)

alpha = np.where(bg, 0.0, 255.0).astype(np.uint8)
# Feather the cut edge by a fraction of a pixel.
alpha_img = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.8))
alpha = np.asarray(alpha_img).astype(np.float32)
# Tighten the edge to remove any green fringe, then feather again.
alpha = np.where(alpha < 96, 0.0, alpha)
alpha_img = Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.5))
alpha = np.asarray(alpha_img).astype(np.float32)

# Despill: near the cut edge, clamp green to the stronger of red/blue.
near = np.zeros((h, w), dtype=bool)
near[1:] |= bg[:-1]
near[:-1] |= bg[1:]
near[:, 1:] |= bg[:, :-1]
near[:, :-1] |= bg[:, 1:]
edge = (alpha > 0) & (alpha < 250) | near
g2 = np.where(edge, np.minimum(g, np.maximum(r, b) + 6), g)
out = np.stack([r, g2, b], axis=-1)

# Crop to the visible art with a small transparent margin.
ys, xs = np.where(alpha > 8)
pad = 6
x0, x1 = max(0, xs.min() - pad), min(w, xs.max() + 1 + pad)
y0, y1 = max(0, ys.min() - pad), min(h, ys.max() + 1 + pad)
out = out[y0:y1, x0:x1]
alpha = alpha[y0:y1, x0:x1]

rgba = np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)
res = Image.fromarray(rgba, "RGBA")
Path(out_path).parent.mkdir(parents=True, exist_ok=True)
res.save(out_path, optimize=True)
print("saved", out_path, res.size, "opaque px", int((alpha > 128).sum()))

if preview_path:
    bgc = Image.new("RGBA", res.size, (12, 14, 16, 255))
    bgc.alpha_composite(res)
    bgc.convert("RGB").save(preview_path, quality=85)
    print("preview", preview_path)
