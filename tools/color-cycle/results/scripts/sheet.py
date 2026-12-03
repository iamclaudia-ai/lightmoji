# Contact sheet of the 44 group stills, cropped to the curtain and labeled by step, with each
# block's code written under it.  uv run --with pillow python sheet.py <layout.json> <out.jpg>
import json
import sys

from PIL import Image, ImageDraw, ImageFont

layout = json.load(open(sys.argv[1]))
out = sys.argv[2]
CROP = (150, 130, 1850, 900)  # the curtain in the 1920x1080 frame
SCALE = 0.3
ACROSS = 4
tw = int((CROP[2] - CROP[0]) * SCALE)
th = int((CROP[3] - CROP[1]) * SCALE)
label_h = 46
font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 17)
small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 14)
steps = [s for s in layout["steps"] if s.get("blocks")]
rows = (len(steps) + ACROSS - 1) // ACROSS
sheet = Image.new("RGB", (ACROSS * (tw + 8) + 8, rows * (th + label_h + 8) + 8), (18, 18, 18))
d = ImageDraw.Draw(sheet)
for i, s in enumerate(steps):
    im = Image.open(f"frames/step{s['step']:02d}.png").crop(CROP).resize((tw, th), Image.LANCZOS)
    x0 = 8 + (i % ACROSS) * (tw + 8)
    y0 = 8 + (i // ACROSS) * (th + label_h + 8)
    sheet.paste(im, (x0, y0))
    d.text((x0, y0 + th + 3), f"{s['step']:02d}  {s['label']}", fill=(235, 235, 235), font=font)
    # each block's code, centred under its columns (grid col -> x across the crop, roughly linear)
    for b in s["blocks"]:
        cx = b["rect"]["x"] + b["rect"]["w"] / 2
        px = x0 + (205 - CROP[0] + cx * (1800 - 205) / 59) * SCALE
        d.text((px - 12, y0 + th + 24), b["color"], fill=(170, 170, 170), font=small)
sheet.save(out, quality=88)
print(out, sheet.size)
