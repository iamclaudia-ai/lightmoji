# Draws "2 ♥ 2 7" frame by frame: two champagne flutes clink, the clink bursts into fireworks, the
# sparks fall as hearts, and they leave 2027 with my blue heart for the zero. It writes
# clink.frames.txt, which tools/art/animate.ts turns into the GIF.   python3 compose.py
import math
import sys
from pathlib import Path

here = Path(__file__).parent
sys.path.insert(0, str(here.parent / "december-2026"))
from kit import DEAD, NO_BLUE, H, W, Canvas, sprite  # noqa: E402

frames = []


def add(c, ms, label):
    x, y = DEAD
    if c.g[y][x] not in NO_BLUE:
        c.g[y][x] = "."
    frames.append((ms, label, ["".join(r) for r in c.g]))


def ease(t):
    return t * t * (3 - 2 * t)


# --- the glasses -----------------------------------------------------------------------------


def half_width(v):
    """Half the flute's width, v cells below the rim."""
    if v < 5:
        return 3.7 + 0.12 * v
    return max(0.8, 4.3 * (1 - ((v - 5) / 9.0) ** 2) ** 0.5) if v < 14 else 0.8


def flute(c, rim_x, rim_y, lean, tick, spill=0.0):
    """A flute with the middle of its rim at (rim_x, rim_y), leaning `lean` degrees clockwise."""
    a = math.radians(lean)
    cos, sin = math.cos(a), math.sin(a)
    level = rim_y + 2.4 + spill  # champagne stays level however the glass leans
    for y in range(H):
        for x in range(W):
            dx, dy = x + 0.5 - rim_x, y + 0.5 - rim_y
            u, v = dx * cos + dy * sin, -dx * sin + dy * cos
            if 0 <= v < 14 and abs(u) <= half_width(v):
                if y + 0.5 < level:
                    ch = "W" if abs(u) > half_width(v) - 1.2 else "."
                elif y + 0.5 < level + 1:
                    ch = "C"
                else:
                    ch = "G" if u < 1.2 else "O"
                    # bubbles climb a cell a frame
                    climb = round(v) + tick
                    if climb % 5 == 0 and abs(u - (1.5 if climb % 10 else -1.5)) < 0.6:
                        ch = "C"
                c.g[y][x] = ch
            elif 14 <= v < 19 and abs(u) <= 0.8:
                c.g[y][x] = "W"
            elif 19 <= v < 20.6 and abs(u) <= 3.8:
                c.g[y][x] = "W"


def glasses(c, t, tick, spill=0.0):
    """t = 0 is out past the walls, t = 1 is rim against rim in the middle."""
    e = ease(max(0.0, min(1.0, t)))
    off = (1 - e) * 31
    lean = 3 + 13 * e
    flute(c, 26.2 - off, 4.4, lean, tick, spill)
    flute(c, 33.8 + off, 4.4, -lean, tick + 2, spill)


# --- the fireworks ---------------------------------------------------------------------------


def burst(c, cx, cy, r, tail, colors, rays=16, stretch=1.7, turn=0.0, head="W"):
    for i in range(rays):
        a = 2 * math.pi * (i + turn) / rays
        reach = r * (1 if i % 2 == 0 else 0.72)
        for k in range(tail, -1, -1):
            q = reach - k * 1.15
            if q < 0.4:
                continue
            x, y = cx + math.cos(a) * q * stretch, cy + math.sin(a) * q
            c.paint({(math.floor(x), math.floor(y))}, head if k == 0 else colors[i % len(colors)])


SEED = ["x.x", ".x."]
HEART = [".x.x.", "xxxxx", ".xxx.", "..x.."]
HEART7 = [".xx.xx.", "xxxxxxx", "xxxxxxx", ".xxxxx.", "..xxx..", "...x..."]


def small_heart(c, cx, y, ch, rows):
    c.stamp(sprite([r.replace("x", ch) for r in rows], round(cx) - len(rows[0]) // 2, round(y)))


# --- 2 ♥ 2 7 ---------------------------------------------------------------------------------

TWO = [
    "..#######..",
    ".#########.",
    "###########",
    "####...####",
    "###.....###",
    "........###",
    ".......####",
    "......####.",
    ".....####..",
    "....####...",
    "...####....",
    "..####.....",
    ".####......",
    "####.......",
    "###########",
    "###########",
    "###########",
]
SEVEN = [
    "###########",
    "###########",
    "###########",
    "........###",
    ".......####",
    ".......###.",
    "......####.",
    "......###..",
    ".....####..",
    ".....###...",
    "....####...",
    "....###....",
    "...####....",
    "...###.....",
    "...###.....",
    "...###.....",
    "...###.....",
]
TOP = 4
DIGITS = [(TWO, 2), (TWO, 33), (SEVEN, 47)]
CELLS = {
    (x0 + i, TOP + j)
    for rows, x0 in DIGITS
    for j, r in enumerate(rows)
    for i, ch in enumerate(r)
    if ch == "#"
}


def digits(c, upto=H, shine=None):
    """Gold, amber on the side away from the light; `shine` is a white glint's x + y."""
    for x, y in CELLS:
        if y < upto:
            shade = (x + 1, y) not in CELLS or (x, y + 1) not in CELLS
            glint = shine is not None and 0 <= x + y - shine < 3
            c.g[y][x] = "W" if glint else "O" if shade else "Y"


def big_heart(c, w):
    """My blue heart, w wide (odd) and w - 1 tall, lit from the upper left like the I ♥ U one."""
    lobe = (w - 7) // 2
    rows = [f"..{'#' * lobe}...{'#' * lobe}..", f".{'#' * (lobe + 2)}.{'#' * (lobe + 2)}."]
    rows += ["#" * w] * ((w - 5) // 2)
    rows += [("#" * n).center(w, ".") for n in range(w - 2, 0, -2)]
    x0, y0 = 23 - w // 2, 13 - len(rows) // 2
    pts = {(x0 + i, y0 + j) for j, r in enumerate(rows) for i, ch in enumerate(r) if ch == "#"}
    for x, y in pts:
        edge = any(p not in pts for p in ((x + 1, y), (x, y + 1), (x + 1, y + 1)))
        c.g[y][x] = "I" if edge else "B"
    if w > 11:
        shine = {(3, 2), (4, 2), (2, 3), (3, 3), (2, 4)}
        c.paint({(x0 + i, y0 + j) for i, j in shine}, "W")


# --- the story -------------------------------------------------------------------------------

# The loop opens on 2027: that's the app's thumbnail, and what shows if only one frame does.
BEAT = [15, 15, 17, 15, 17, 15, 15, 15, 15] * 2
for i, w in enumerate(BEAT):  # the heart beats twice, and a glint runs over the gold
    c = Canvas()
    digits(c, shine=2 + (i - 1) * 4)
    big_heart(c, w)
    add(c, 160, "2027")

for i in range(3):  # the year drains away like champagne while the glasses come in
    c = Canvas()
    digits(c)
    big_heart(c, 15)
    for y in range(min(H, 9 + 6 * i)):
        c.g[y] = ["."] * W
    if i == 2:
        glasses(c, 0.42, i)
    add(c, 110, "drain")

for i in range(6):  # they lean in
    c = Canvas()
    glasses(c, 0.5 + 0.1 * i, 3 + i)
    add(c, 110, "lean in")

# From here it's slow motion (Michael, after seeing the first version on the house: "When it's big it
# needs more time"): more steps in between, held longer.
CX, CY = 30, 6
for i, r in enumerate((1.6, 2.8, 4)):  # clink!
    c = Canvas()
    glasses(c, 1 - 0.02 * i, 9 + i, spill=-0.3 * i)
    burst(c, CX, CY, r, 3, "WY", rays=8, stretch=1.2)
    c.paint({(CX, CY), (CX - 1, CY), (CX, CY - 1), (CX - 1, CY - 1)}, "W")
    add(c, (260, 160, 160)[i], "clink")

REACH = (6, 9, 11.5, 13.5, 15, 16, 16.6)
STEPS = 13
for i in range(STEPS):  # the clink is the firework
    t = i * (len(REACH) - 1) / (STEPS - 1)
    k = min(int(t), len(REACH) - 2)
    r = REACH[k] + (REACH[k + 1] - REACH[k]) * (t - k)
    c = Canvas()
    if t < 4:
        glasses(c, 0.8 - 0.24 * t, 12 + i)
    y = CY + 0.55 * t
    burst(c, CX, y, r, 5 if t < 4 else round(8 - t), "PBPB", rays=20, head="W" if t < 5 else "Y")
    burst(c, CX, y, r * 0.5, 3 if t < 5 else 1, "GY", rays=10, turn=0.5, head="Y")
    if t >= 2.5:
        burst(c, 8, 8, (t - 2) * 2.1, 3, "MM", rays=10, stretch=1.2)
    if t >= 3.5:
        burst(c, 51, 7, (t - 3) * 2.2, 3, "GG", rays=10, stretch=1.2)
    add(c, 130, "firework")

# Where a spark turns into a heart (its middle column, its top row), its color, its full size, and
# how many cells it falls a step. They end up where the year isn't lit yet.
RAIN = [
    (4, 2, "P", HEART7, 2.9),
    (13, 0, "B", HEART, 3.2),
    (20, 4, "M", HEART, 2.8),
    (28, 1, "P", HEART7, 3.0),
    (36, 5, "B", HEART, 2.7),
    (42, 0, "P", HEART, 3.2),
    (49, 3, "B", HEART7, 2.9),
    (57, 0, "M", HEART, 3.1),
    (11, 10, "P", HEART, 2.6),
    (53, 11, "P", HEART, 2.6),
    (30, 12, "M", HEART, 2.6),
]
FALL = 11
for i in range(FALL):  # the sparks become hearts, fall, and leave 2027 behind them
    t = i * 8 / (FALL - 1)
    c = Canvas()
    if i < 2:
        burst(c, CX, 10 + t, 17 + t * 0.6, 0, "Y", rays=20, head="Y")
        burst(c, 8, 9 + t, 9 + t, 0, "M", rays=10, stretch=1.2, head="M")
        burst(c, 51, 8 + t, 8 + t, 0, "G", rays=10, stretch=1.2, head="G")
    digits(c, upto=round(-6 + 3.4 * t))
    if i >= FALL - 3:
        big_heart(c, (9, 13, 17)[i - FALL + 3])
    for x, y, ch, full, v in RAIN:
        small_heart(c, x, y + v * t, ch, SEED if i == 0 else HEART if i == 1 else full)
    add(c, 120, "hearts")

with open(here / "clink.frames.txt", "w") as f:
    for n, (ms, label, rows) in enumerate(frames):
        f.write(f"# {n} {ms} {label}\n" + "\n".join(rows) + "\n")
