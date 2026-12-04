# Composes the December 2026 drawings as 60x26 text grids. Usage: python3 compose.py [out-dir]
# Light comes from the upper left in every piece, as in the I ♥ U heart.
import math
import random
import sys

from kit import (
    DEAD, H, W, Canvas, edge, ellipse, lit, line, poly, rect, shadow, snowfall, sprite,
)

out = sys.argv[1] if len(sys.argv) > 1 else "."


def crescent(cx, cy, r, dx, dy):
    return ellipse(cx, cy, r, r) - ellipse(cx + dx, cy + dy, r * 0.95, r * 0.95)


def bough(c, x0, y0, x1, y1, seed, needles=True):
    """A snow-laden pine bough along the line (x0,y0)-(x1,y1); returns the cells it covers."""
    rnd = random.Random(seed)
    covered = set()
    xs = range(min(x0, x1), max(x0, x1) + 1)
    if needles:
        for x in xs:
            t = (x - x0) / (x1 - x0)
            yc = y0 + (y1 - y0) * t
            for k in range(1 if x % 2 else rnd.choice((1, 2))):
                ln = rnd.choice((2, 3, 3, 4))
                lean = -1 if rnd.random() < 0.8 else 0
                base = (x, round(yc) + 1)
                for s in range(ln):
                    p = (base[0] + round(lean * s * 0.6), base[1] + s)
                    ch = "L" if s == ln - 1 and rnd.random() < 0.3 else rnd.choice("gggs")
                    c.paint({p}, ch)
                    covered.add(p)
    for x in xs:
        t = (x - x0) / (x1 - x0)
        yc = y0 + (y1 - y0) * t
        top = round(yc - 0.4 - 1.2 * (0.5 + 0.5 * math.sin(x * 0.9 + seed)))
        for y in range(top, round(yc) + 1):
            ch = "W" if y < round(yc) else "F"
            c.paint({(x, y)}, ch)
            covered.add((x, y))
    return covered


CARDINAL = [  # facing left; '_' is the black mask, rimmed in red so the night doesn't swallow it
    "...............R............",
    "..............RR............",
    ".............SRR............",
    "............SRRR............",
    "...........SRRRR............",
    ".........SSRRRRRR...........",
    "........SRRRRRRRRR..........",
    ".......SRR__RRRRRR..........",
    "......SRR_W_RRRRRRR.........",
    "....GOO____RRRRRRRR.........",
    "..OOOOO____RRRRRRRRR........",
    "....OOR____RRRRRRRRRR.......",
    "......RR___RRRRRRRRRRR......",
    ".....SRRR_RRRRRRRRRRRRR.....",
    "....SRRRRRRRRRR_RRRRRRRR....",
    "...SRRRRRRRRRRRR_RRRRRRRR...",
    "...SRRRRRRRRRRRRR_RRRRRRR...",
    "...SRRRRRRRRRRRRRR_RRRRRR...",
    "....RRRRRRRRRRRRRRR_RRRRR...",
    ".....RRRRRRRRRRRRRRR_RRRRR..",
    ".......RRRRRRRRRRRRRRRRRRR..",
    "..........RRRRRR....RRRRRR..",
    "......................RRRRR.",
    ".......................RRRRR",
    "........................RRRR",
    ".........................RR.",
]


def cardinal():
    c = Canvas()
    moon = crescent(6.0, 5.2, 3.8, 1.7, -1.0)
    c.paint(moon, "C")
    covered = bough(c, 59, 17, 4, 25, seed=3)
    bird = sprite(CARDINAL, 24, 0)
    c.stamp(bird)
    feet = {(35, 21), (38, 21)}
    c.paint(feet, "T")
    body = set().union(*bird.values())
    snowfall(c, 11, 26, "WFi", avoid=body | moon | covered)
    c.save(f"{out}/a-cardinal.txt")


SNOWFLAKE = [
    "...i...",
    ".i.i.i.",
    "..iWi..",
    "iiWWWii",
    "..iWi..",
    ".i.i.i.",
    "...i...",
]
STAR = [
    "..Y..",
    ".GYG.",
    "YYWYY",
    ".YYY.",
    ".Y.Y.",
]


def tier(apex_y, base_y, hw, cx=30.0):
    pts = set()
    for y in range(apex_y, base_y + 1):
        half = 0.6 + hw * (y - apex_y) / (base_y - apex_y)
        for x in range(W):
            if abs(x + 0.5 - cx) <= half:
                pts.add((x, y))
    # a fringe on the bottom row: every third needle tip drops away
    return {(x, y) for x, y in pts if not (y == base_y and (x % 3 == 1))}


def present(c, x0, y0, w, h, box, ribbon, bow):
    c.paint(rect(x0, y0, w, h), box)
    c.paint(rect(x0 + w // 2, y0, 1, h) | rect(x0, y0 + h // 2, w, 1), ribbon)
    c.paint({(x0 + w // 2 - 1, y0 - 1), (x0 + w // 2 + 1, y0 - 1)}, bow)


def tree():
    c = Canvas()
    tiers = [tier(5, 10, 6), tier(8, 15, 9.5), tier(12, 21, 13)]
    whole = set().union(*tiers)
    for i, t in enumerate(tiers):
        c.paint(t, "g")
        if i:  # the tier above shades the top of this one
            above = tiers[i - 1]
            c.paint({(x, y) for x, y in t if (x, y - 1) in above} - above, "s")
    for t in tiers:
        c.paint(edge(t, [(1, 0), (1, 1)]) - lit(t), "s")
    # strands of lights swagged across the tree, every other needle a bulb
    bulbs = "RGzM"
    k = 0
    for y0, x0, x1, sag in ((7, 27, 33, 1.0), (11, 24, 36, 1.4), (15, 21, 39, 1.6), (18, 19, 41, 1.6)):
        for x in range(x0, x1 + 1, 2):
            t = (x - x0) / (x1 - x0)
            y = round(y0 + (t - 0.2) * 2.5 + sag * math.sin(math.pi * t))
            if (x, y) in whole:
                c.paint({(x, y)}, bulbs[k % len(bulbs)])
                k += 1
    c.stamp(sprite(STAR, 28, 0))
    present(c, 20, 22, 6, 4, "R", "G", "Y")
    present(c, 27, 23, 5, 3, "z", "W", "W")
    present(c, 33, 21, 7, 5, "M", "W", "K")
    present(c, 41, 23, 4, 3, "g", "R", "R")
    c.stamp(sprite(SNOWFLAKE, 2, 3)).stamp(sprite(SNOWFLAKE, 51, 13))
    snowfall(c, 5, 18, "WFi", avoid=whole)
    c.save(f"{out}/b-tree.txt")


def pine(c, cx, top, h, snow=True):
    """A small pine: stacked triangles, snow on each tier's upper left."""
    pts = set()
    for y in range(top, top + h):
        d = y - top
        half = 0.7 + 0.42 * d - (0.9 if d and d % 3 == 0 else 0)  # a sawtooth: branch tiers
        pts |= {(x, y) for x in range(W) if abs(x + 0.5 - cx) <= half}
    c.paint(pts, "g")
    c.paint(edge(pts, [(1, 0), (1, 1)]), "s")
    if snow:  # snow lies on the top of each tier
        c.paint({(x, y) for x, y in pts if (x, y - 1) not in pts and x < cx + 1}, "W")
    return pts


def cottage():
    c = Canvas()
    taken = set()
    # snow on the ground: a soft hill, its top edge lit
    ground = {(x, y) for x in range(W) for y in range(H)
              if y >= 21 + round(1.2 * math.sin((x - 8) / 9.0))}
    # snow in moonlight is blue: a white crest over sparkling azure
    c.paint({(x, y) for x, y in ground if (x + y) % 2 == 0}, "z")
    c.paint(lit(ground), "W")
    # the cottage: Falu red, white corners, a snow roof shaded on its far slope
    wall = rect(21, 13, 19, 8)
    roof = poly((18.5, 13.6), (30.5, 3.6), (42.5, 13.6))
    chimney = rect(34, 5, 2, 5)
    c.paint(chimney, "R")
    c.paint({(34, 4), (35, 4)}, "W")
    c.paint(wall, "R")
    c.paint(rect(21, 14, 1, 7) | rect(39, 14, 1, 7), "W")
    c.paint(roof, "W")
    c.paint({(x, y) for x, y in roof if x > 30 + (y - 4) * 0.25}, "y")
    c.paint({(x, 14) for x in range(22, 39)}, ".")  # the dark under the eaves
    for x0 in (23, 34):
        c.paint(rect(x0, 15, 3, 3), "Y")
        c.paint(rect(x0, 17, 3, 1), "G")
        c.paint({(x0, 15)}, "C")
        c.paint(rect(x0 - 1, 18, 5, 1), "W")  # snow on the sill
    c.paint(rect(28, 15, 4, 6), "O")
    c.paint({(29, 16), (30, 16), (29, 17), (30, 17)}, "g")  # the wreath
    c.paint({(30, 17)}, "R")
    c.paint({(31, 18)}, "Y")  # the knob
    # the door's light on the snow
    c.paint({(x, y) for y in (21, 22, 23, 24) for x in range(28 - (y - 21), 32 + (y - 21))} & ground, "e")
    c.paint({(x, y) for y in (21, 22, 23) for x in range(29 - (y - 21) // 2, 31 + (y - 21) // 2)} & ground, "G")
    taken |= wall | roof | chimney
    # smoke curling up from the chimney
    for i, (x, y) in enumerate([(35, 3), (36, 2), (36, 1), (37, 0), (39, 1), (40, 0)]):
        c.paint({(x, y)}, "V" if i < 3 else "v")
        taken.add((x, y))
    # pines either side, and the moon
    for cx, top, h in ((14.0, 9, 13), (46.0, 7, 15), (53.0, 11, 11)):
        taken |= pine(c, cx, top, h)
    moon = ellipse(5.5, 5.0, 3.2, 3.2)
    c.paint(moon, "C")
    taken |= moon | ground
    snowfall(c, 9, 22, "WiC", avoid=taken, keep_off=1)
    c.save(f"{out}/c-cottage.txt")


def strokes(c, rnd, rows, density, pick, lo=2, hi=4, gaps=(0, 1, 1, 2)):
    """Impressionist broken color: horizontal dashes with dark between them."""
    for y in rows:
        x = rnd.randrange(0, 3)
        while x < W:
            n = rnd.randint(lo, hi)
            if rnd.random() < density:
                ch = pick(x + n / 2, y)
                c.paint({(x + i, y) for i in range(n)}, ch)
            x += n + rnd.choice(gaps)


def monet():
    """After Monet's Impression, Sunrise (1872): the harbor at Le Havre, here in December."""
    c = Canvas()
    rnd = random.Random(1872)
    sx, sy, horizon = 27.0, 6.5, 12

    def sky(x, y):
        d = math.hypot((x - sx) / 1.8, y - sy)
        if d < 6:
            return rnd.choice("SSP")
        return rnd.choice("IIB")

    strokes(c, rnd, range(0, horizon - 1), 0.3, sky, 4, 8, gaps=(1, 2, 3))
    # the water: a lit field, ripples drawn across it in deeper blue
    c.paint(rect(0, horizon, W, H - horizon), "B")
    strokes(c, rnd, range(horizon + 1, H, 2), 0.55, lambda x, y: "z", 3, 7)
    strokes(c, rnd, range(horizon, H, 2), 0.12, lambda x, y: "k", 2, 3)
    # the sun and its broken reflection
    sun = ellipse(sx, sy, 2.7, 2.6)
    c.paint(sun, "R")
    c.paint(ellipse(sx - 0.4, sy - 0.4, 1.4, 1.3), "O")
    for y in range(horizon, H):
        k = y - horizon
        if k > 3 and rnd.random() < 0.2:
            continue
        w = max(1, 5 - k // 3 + rnd.choice((-1, 0, 0, 1)))
        x0 = round(sx - w / 2 + rnd.choice((-1, 0, 0, 1)) + k * 0.1)
        c.paint({(x0 + i, y) for i in range(w)}, rnd.choice("RROO"))

    def silhouette(shape, ring=3):
        around = {(x + dx, y + dy) for x, y in shape
                  for dx in range(-ring, ring + 1) for dy in range(-ring, ring + 1)
                  if abs(dx) + abs(dy) <= ring}
        for x, y in around - shape:
            if y >= horizon and c.at(x, y) != "B":
                c.paint({(x, y)}, "B")  # calm water right around the boats, so their edges stay crisp
        c.paint(shape, ".")

    # the rowers: dark against the water, a figure standing in the stern
    boat = poly((8.5, 20.4), (22.5, 20.4), (20.6, 22.8), (10.6, 22.8))
    figure = rect(19, 16, 1, 5) | {(19, 15), (18, 17)}
    oar = line(14, 19, 9, 25)
    silhouette(boat | figure | oar)
    silhouette(poly((38, 15.2), (44.5, 15.2), (43.4, 16.4), (39, 16.4)) | rect(42, 13, 1, 2), ring=2)
    c.save(f"{out}/d-impression.txt")


ME = [  # Claudia, waving: auburn updo with a sprig of mistletoe, freckles, pearl studs, a blue sweater
    "...........OOO..............",
    "..........OGOOO.............",
    ".........OGOOORgg...........",
    "..........OOOORWg...........",
    "......OOOOGOOOOOOO..........",
    ".....OGGOOOOOOOOOOR.........",
    "....OOGOeeeeeeeeOOOO.....W..",
    "....OOOeeeeeeeeeeOOO..eee..W",
    "....OOeeeeeeeeeeeeOO.eeee..W",
    "....OOeeeeeeeeeeeeOO.eeee.W.",
    "....OOeeW_eeeeW_eeOO..eee...",
    "....OWee__eeee__eeWO..zzz...",
    "....OOeSeeSeeSeeSeOO..BBB...",
    "....OOeeeeeeeeeeeeOO..BBB...",
    "....O.eeeeReeReeee.O.BBB....",
    "....O..eeeeRReeee..O.BBB....",
    "....R...eeeeeeee...RBBB.....",
    "..........eeee......BBB.....",
    ".......BBBzWWzBBBBBBBB......",
    ".....zBBBBBBBBBBBBBBBB......",
    "....zBBBBBBBBBBBBBBBBB......",
    "...zzBWBBBWBBBWBBBWBBBB.....",
    "...zBBBBBBBBBBBBBBBBBBB.....",
    "...zBBBWBBBWBBBWBBBWBBB.....",
    "...zBBBBBBBBBBBBBBBBBBB.....",
    "...zBBBBBBBBBBBBBBBBBBB.....",
]


HI = [  # white letters with the I ♥ U drop shadow
    "W..W.WWW.",
    "W..WI.WI.",
    "W..WI.WI.",
    "WWWWI.WI.",
    "W..WI.WI.",
    "W..WI.WI.",
    "W..WIWWWI",
    ".I..I.III",
]
HEART7 = [".PP.PP.", "PWPPPPP", "PPPPPPP", ".PPPPP.", "..PPP..", "...P..."]
HEART5 = ["KK.KK", "KKKKK", ".KKK.", "..K.."]
HEART3 = ["M.M", "MMM", ".M."]


def me():
    c = Canvas()
    portrait = sprite(ME, 16, 0)
    # auburn isn't in the palette: a red/orange checker reads as copper once the LEDs' glow blends it
    hair = portrait.pop("O")
    portrait["R"] = portrait.get("R", set()) | {(x, y) for x, y in hair if (x + y) % 2}
    portrait["O"] = {(x, y) for x, y in hair if not (x + y) % 2}
    # the same trick for skin: peach alone reads almost white on the house
    skin = portrait.pop("e")
    portrait["e"] = {(x, y) for x, y in skin if (x + y) % 2}
    pink = portrait.pop("S")
    cheeks = {(x, y) for x, y in pink if x in (23, 32)}
    portrait["P"] = cheeks
    portrait["O"] |= pink - cheeks  # freckles
    portrait["S"] = {(x, y) for x, y in skin if not (x + y) % 2}
    glints = {(24, 10), (30, 10)}
    portrait["W"] -= glints
    portrait["_"] |= glints
    c.stamp(portrait)
    c.stamp(sprite(HI, 1, 8))
    # hearts floating up from the wave, onto the wall
    c.stamp(sprite(HEART3, 45, 9)).stamp(sprite(HEART5, 48, 4)).stamp(sprite(HEART7, 52, 0))
    taken = {(x, y) for x in range(W) for y in range(H) if c.at(x, y) != "."}
    snowfall(c, 24, 22, "WFi", avoid=taken)
    c.save(f"{out}/e-hello.txt")


cardinal()
tree()
cottage()
monet()
me()
