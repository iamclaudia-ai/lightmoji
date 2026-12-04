# Composes the I ♥ U drawings as 60x26 text grids. Usage: python3 compose.py <out-dir>
import sys
W, H = 60, 26
DEAD = (17, 17)  # dead blue die: keep off

HALF = [  # left half of the heart, 14 wide; mirrored
    "....#####.....",
    "..#########...",
    ".###########..",
    ".############.",
    "##############",
    "##############",
    "##############",
    "##############",
    "##############",
    ".#############",
    ".#############",
    "..############",
    "...###########",
    "....##########",
    ".....#########",
    "......########",
    ".......#######",
    "........######",
    ".........#####",
    "..........####",
    "...........###",
    "............##",
    ".............#",
]
HEART = [h + h[::-1] for h in HALF]

I = [
    "#######",
    "#######",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "#######",
    "#######",
]
U = [
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "####.####",
    ".#######.",
    "..#####..",
    "...###...",
][:0] or [
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "###...###",
    "####.####",
    "#########",
    ".#######.",
]

def blank(ch="."):
    return [[ch] * W for _ in range(H)]

def stamp(g, shape, x0, y0, ch, only=None):
    for j, row in enumerate(shape):
        for i, c in enumerate(row):
            if c == "#":
                g[y0 + j][x0 + i] = ch

def cells(shape, x0, y0):
    return {(x0 + i, y0 + j) for j, row in enumerate(shape) for i, c in enumerate(row) if c == "#"}

def moat(g, pts, ch="."):
    for (x, y) in pts:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                p = (x + dx, y + dy)
                if p not in pts and 0 <= p[0] < W and 0 <= p[1] < H:
                    g[p[1]][p[0]] = ch

HX, HY = 16, 1  # heart cols 16-43, rows 1-22
IX, IY = 2, 5
UX, UY = 50, 5
heart = cells(HEART, HX, HY)

def edge(pts):
    return {p for p in pts if any((p[0] + dx, p[1] + dy) not in pts for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))}

def highlight(g, fill_hi, fill_hi2):
    # a curved shine on the upper-left lobe: an arc following the lobe's curve
    for (x, y) in [(20, 3), (21, 3), (22, 3), (19, 4), (19, 5)]:
        g[y][x] = fill_hi
    for (x, y) in [(23, 3), (20, 4), (18, 6), (18, 5)] :
        g[y][x] = fill_hi2

def out(g, path):
    g[DEAD[1]][DEAD[0]] = "." if g[DEAD[1]][DEAD[0]] not in "R." else g[DEAD[1]][DEAD[0]]
    open(path, "w").write("\n".join("".join(r) for r in g) + "\n")


def shade(g, ch, d=2):
    # light from the upper left: cells whose down-right neighbour d away falls outside are in shadow
    for (x, y) in heart:
        if y < 3 or (x < 30 and y <= 5):
            continue  # the left lobe's cleft side stays lit
        if (x + 1, y + 1) not in heart or (x + d, y) not in heart:
            g[y][x] = ch

SHINE_HI = [(21, 3), (22, 3), (20, 3), (19, 4), (19, 5)]
SHINE_LO = [(23, 3), (20, 4), (19, 6)]
def shine(g, hi, lo):
    for x, y in SHINE_HI: g[y][x] = hi
    for x, y in SHINE_LO: g[y][x] = lo

def sparkle(g, x, y, ch, big=True):
    g[y][x] = "W"
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        g[y + dy][x + dx] = ch
    taken = heart | cells(I, IX, IY) | cells(U, UX, UY)
    assert all((x + dx, y + dy) not in taken for dx in range(-2, 3) for dy in range(-2, 3)), (x, y)
    assert abs(x - 17) + abs(y - 17) > 1

d = sys.argv[1]

# A: black wall, magenta heart shaded indigo, white shine, white letters with an indigo shadow
g = blank()
stamp(g, HEART, HX, HY, "M"); shade(g, "I"); shine(g, "W", "L")
stamp(g, I, IX + 1, IY + 1, "I"); stamp(g, U, UX + 1, UY + 1, "I")
stamp(g, I, IX, IY, "W"); stamp(g, U, UX, UY, "W")
out(g, f"{d}/a-classic.txt")

# B: the first edition's violet wall, a hot-pink heart cut out of it, white letters
g = blank("I")
for shape, x0, y0 in ((HEART, HX, HY), (I, IX, IY), (U, UX, UY)):
    moat(g, cells(shape, x0, y0))
stamp(g, HEART, HX, HY, "P"); shade(g, "M"); shine(g, "W", "K")
stamp(g, I, IX, IY, "W"); stamp(g, U, UX, UY, "W")
out(g, f"{d}/b-homage.txt")

# C: night sky, hot-pink heart shaded magenta, white letters, three twinkles
g = blank()
stamp(g, HEART, HX, HY, "P"); shade(g, "M"); shine(g, "W", "K")
stamp(g, I, IX, IY, "W"); stamp(g, U, UX, UY, "W")
sparkle(g, 11, 2, "L"); sparkle(g, 47, 22, "V"); sparkle(g, 9, 22, "V")
for x, y, c in ((55, 1, "L"), (2, 1, "V"), (57, 23, "L"), (38, 24, "V")):
    g[y][x] = c
out(g, f"{d}/c-starry.txt")
