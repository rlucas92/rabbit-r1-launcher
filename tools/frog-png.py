#!/usr/bin/env python3
"""Makes apps/pfrog/frog.png, the character on the Penguin Frog page, from the purchased picture.

The picture is a licensed stock file, so neither it nor frog.png is in this repository.
Usage: tools/frog-png.py path/to/penguin_frog_base.eps   (needs Ghostscript and Pillow)
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

CELLS = 50  # the picture is pixel art on a 50 x 50 grid, with a white background
OUT = Path(__file__).resolve().parent.parent / "apps/pfrog/frog.png"

with tempfile.TemporaryDirectory() as tmp:
    big = f"{tmp}/big.png"
    subprocess.run(["gs", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-dQUIET", "-dEPSCrop", "-sDEVICE=png16m",
                    "-r36", f"-sOutputFile={big}", sys.argv[1]], check=True)
    src = Image.open(big).convert("RGBA")

# one pixel per grid cell, read at the cell's centre
cell = src.width / CELLS
art = Image.new("RGBA", (CELLS, CELLS))
for y in range(CELLS):
    for x in range(CELLS):
        art.putpixel((x, y), src.getpixel((int((x + .5) * cell), int((y + .5) * cell))))

# the white around him becomes transparent; the white inside his outline stays
ImageDraw.floodfill(art, (0, 0), (0, 0, 0, 0))
art = art.crop(art.getbbox())
# the page redraws his eyes and beak at fixed places in a 36 x 36 picture
assert art.size == (36, 36), f"expected 36 x 36, got {art.size}: the page's eye and beak positions will not fit"
art.save(OUT)
print(f"✓ {OUT}")
