# A tiny drawing kit for 60x26 curtain pieces: shapes are sets of (x, y) cells, a Canvas holds
# legend characters (see piece.json), and `save` writes the 26x60 text drawing render.ts reads.
import random

W, H = 60, 26
DEAD = (17, 17)  # this LED's blue die is dead: only colors without blue may sit there
NO_BLUE = set("ROTGYLg.")  # red, orange, tangerine, gold, yellow, lime, green, off


def ellipse(cx, cy, rx, ry):
    return {
        (x, y)
        for y in range(H)
        for x in range(W)
        if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1
    }


def poly(*pts):
    """Cells whose centers fall inside the polygon (even-odd rule)."""
    out = set()
    for y in range(H):
        for x in range(W):
            px, py = x + 0.5, y + 0.5
            inside = False
            for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
                if (y1 > py) != (y2 > py) and px < x1 + (py - y1) * (x2 - x1) / (y2 - y1):
                    inside = not inside
            if inside:
                out.add((x, y))
    return out


def rect(x0, y0, w, h):
    return {(x, y) for x in range(x0, x0 + w) for y in range(y0, y0 + h) if 0 <= x < W and 0 <= y < H}


def line(x0, y0, x1, y1):
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    return {(round(x0 + (x1 - x0) * t / n), round(y0 + (y1 - y0) * t / n)) for t in range(n + 1)}


def sprite(rows, x0, y0):
    """A hand-drawn sprite: {char: cells}, '.' and ' ' are transparent."""
    out = {}
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch not in ". ":
                out.setdefault(ch, set()).add((x0 + i, y0 + j))
    return out


def edge(pts, dirs):
    return {p for p in pts if any((p[0] + dx, p[1] + dy) not in pts for dx, dy in dirs)}


def lit(pts, d=1):
    """The rim facing the light (upper left)."""
    return edge(pts, [(-d, 0), (0, -d), (-d, -d)])


def shadow(pts, d=1):
    """The rim away from the light (lower right)."""
    return edge(pts, [(d, 0), (0, d), (d, d)])


class Canvas:
    def __init__(self, fill="."):
        self.g = [[fill] * W for _ in range(H)]

    def paint(self, pts, ch):
        for x, y in pts:
            if 0 <= x < W and 0 <= y < H:
                self.g[y][x] = ch
        return self

    def at(self, x, y):
        return self.g[y][x] if 0 <= x < W and 0 <= y < H else None

    def stamp(self, spr):
        for ch, pts in spr.items():
            self.paint(pts, "." if ch == "_" else ch)  # '_' paints off (black) inside a sprite
        return self

    def save(self, path):
        x, y = DEAD
        if self.g[y][x] not in NO_BLUE:
            print(f"{path}: '{self.g[y][x]}' at the dead-blue LED ({x},{y}) turned off")
            self.g[y][x] = "."
        with open(path, "w") as f:
            f.write("\n".join("".join(r) for r in self.g) + "\n")


def snowfall(c, seed, n, chars="WFi", avoid=(), keep_off=1):
    """Single-LED flakes on empty cells, none touching another lit cell."""
    rnd = random.Random(seed)
    placed = 0
    tries = 0
    while placed < n and tries < 5000:
        tries += 1
        x, y = rnd.randrange(W), rnd.randrange(H)
        if (x, y) in avoid or (x, y) == DEAD:
            continue
        near = [
            c.at(x + dx, y + dy)
            for dx in range(-keep_off, keep_off + 1)
            for dy in range(-keep_off, keep_off + 1)
        ]
        if all(v in (".", None) for v in near):
            c.g[y][x] = rnd.choice(chars)
            placed += 1
    return c
