# Measures every block of the color-cycle show in one mid-hold frame per step.
#   uv run --with opencv-python-headless --with numpy python analyze.py <layout.json>
# Needs grid.json (grid.py) and frames/stepNN.png. Writes measure.json.
#
# Per LED: mean colour of a ring around its centre (radius 3-8 px). The cores clip to white on a
# phone camera, the ring keeps the hue. Per block: median over its interior LEDs that aren't in
# front of a window (the blinds glow and mix colours). Per step: white balance from the reference
# white block (gains that make it neutral), applied to everything in that frame.
import json
import sys

import cv2
import numpy as np

layout = json.load(open(sys.argv[1]))
grid = np.array(json.load(open("grid.json")))
W, H = 60, 26

# Window panes in grid coordinates (from step 00), widened by one LED for their glow.
WINDOW_COLS = [range(12, 24), range(24, 36), range(36, 48)]
WINDOW_ROWS = range(1, 21)


def in_window(x, y):
    return y in WINDOW_ROWS and any(x in c for c in WINDOW_COLS)


yy, xx = np.mgrid[-8:9, -8:9]
RING = (np.hypot(yy, xx) >= 3) & (np.hypot(yy, xx) <= 8)
CORE = np.hypot(yy, xx) <= 2.5


def led(img, x, y, mask=RING):
    cx, cy = grid[y, x]
    cx, cy = int(round(cx)), int(round(cy))
    patch = img[cy - 8 : cy + 9, cx - 8 : cx + 9].astype(float)
    return patch[mask].mean(axis=0)[::-1]  # BGR -> RGB


def block_leds(rect, skip_window=True):
    xs = range(rect["x"] + 1, rect["x"] + rect["w"] - 1)  # interior columns
    ys = range(rect["y"] + 1, rect["y"] + rect["h"] - 1)
    return [(x, y) for y in ys for x in xs if not (skip_window and in_window(x, y))]


def digit_read(img, glyphs):
    # Lit = core brightness well above the frame's dark LEDs.
    def lit(x, y):
        return led(img, x, y, CORE).mean()

    vals = np.array([[lit(x, y) for x in range(7)] for y in range(5)])
    on = vals > (vals.min() + vals.max()) / 2
    out = ""
    for d in range(2):
        cells = on[:, d * 4 : d * 4 + 3]
        best = min(
            glyphs,
            key=lambda g: sum(
                (glyphs[g][r][c] == "#") != cells[r, c] for r in range(5) for c in range(3)
            ),
        )
        out += best
    return out


steps = []
for step in layout["steps"]:
    n = step["step"]
    img = cv2.imread(f"frames/step{n:02d}.png")
    rec = {"step": n, "label": step["label"]}
    if not step.get("blocks"):
        steps.append(rec)
        continue
    rec["digits"] = digit_read(img, layout["digits"]["glyphs"])
    refs = {}
    for r in layout["reference"]:
        rect = r["rect"]
        pts = [
            (x, y)
            for y in range(rect["y"], rect["y"] + rect["h"])
            for x in range(rect["x"] + 1, rect["x"] + rect["w"] - 1)
            if not in_window(x, y)
        ]
        refs[r["name"]] = np.median([led(img, x, y) for x, y in pts], axis=0)
    gains = refs["white"].max() / np.maximum(refs["white"], 1)
    rec["reference"] = {k: (v * gains).round(1).tolist() for k, v in refs.items()}
    rec["gains"] = gains.round(3).tolist()
    blocks = []
    for b in step["blocks"]:
        pts = block_leds(b["rect"])
        samples = np.array([led(img, x, y) * gains for x, y in pts])
        med = np.median(samples, axis=0)
        blocks.append(
            {
                "slot": b["slot"],
                "code": b["color"],
                "leds": len(pts),
                "rgb": med.round(1).tolist(),
                "spread": np.median(np.abs(samples - med), axis=0).round(1).tolist(),
            }
        )
    rec["blocks"] = blocks
    steps.append(rec)

json.dump(steps, open("measure.json", "w"), indent=1)
bad = [s["step"] for s in steps if "digits" in s and int(s["digits"]) != s["step"]]
print("digit mismatches:", bad or "none")
