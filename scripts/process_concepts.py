"""Extract front full-body and portrait crops from the concept turnaround sheets.

Every sheet uses the same layout: 4 views across the top (y 0..647) and
4 close-up portraits across the bottom (y 651..end).
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "character_concepts"
OUT = ROOT / "public" / "characters"
OUT.mkdir(parents=True, exist_ok=True)

FILES = {
    "guava": "GuavaGuy.png",
    "opthomas": "Opthomas Prime.png",
    "bojack": "Bojack Horseman.png",
    "drallio": "Drallio.png",
    "penguz": "Penguz.png",
    "cri": "10000xCri.png",
    "citizen": "The Citizen.png",
    "pumpman": "Pumpman.png",
    "jewysol": "jewysol.png",
    "woozy": "Woozy.png",
}

SPLIT_TOP = 648
SPLIT_BOTTOM = 652
# These two sheets use a slightly shorter top row and a taller portrait row.
SPLITS = {"drallio": (596, 620), "penguz": (532, 552)}

for old in OUT.glob("*"):
    old.unlink()

for cid, fname in FILES.items():
    src = Image.open(SRC / fname).convert("RGB")
    W, H = src.size
    col = W // 4
    top_y, bottom_y = SPLITS.get(cid, (SPLIT_TOP, SPLIT_BOTTOM))
    body = src.crop((0, 0, col, top_y))
    face = src.crop((0, bottom_y, col, H))
    # Upscale small crops slightly for crisp UI cards, keep aspect.
    body = body.resize((int(body.width * 1.25), int(body.height * 1.25)), Image.LANCZOS)
    face = face.resize((int(face.width * 1.25), int(face.height * 1.25)), Image.LANCZOS)
    body.save(OUT / f"{cid}_body.jpg", quality=92, optimize=True)
    face.save(OUT / f"{cid}_face.jpg", quality=92, optimize=True)
    print(cid, "body", body.size, "face", face.size)
