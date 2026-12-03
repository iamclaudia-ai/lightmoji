# Greedy palette: walk the candidates in priority order and keep each one that is at least T
# (CIEDE2000, on-house colours) from everything kept so far.
#   uv run --with numpy --with scikit-image python pick.py [T ...]
import json
import sys

import numpy as np
from skimage.color import deltaE_ciede2000, rgb2lab

cands = json.load(open("candidates.json"))


def lab(rgb):
    return rgb2lab(np.array(rgb, float).reshape(1, 1, 3) / 255)[0, 0]


def de(a, b):
    return float(deltaE_ciede2000(lab(cands[a]["onHouse"]), lab(cands[b]["onHouse"])))


def priority(code):
    levels = sorted(int(c) for c in code)
    if cands[code]["kind"] == "in-between":
        tier = 4
    elif set(code) <= {"0", "3"}:
        tier = 0  # primaries, secondaries, white
    elif "0" in code:
        tier = 1  # vivid mixes (one channel off)
    elif levels[0] == 1:
        tier = 2  # light tints
    else:
        tier = 3  # near-whites
    return (tier, code)


ORDER = sorted(cands, key=priority)


def pick(t):
    kept = []
    for c in ORDER:
        if all(de(c, k) >= t for k in kept):
            kept.append(c)
    return kept


if __name__ == "__main__":
    for t in [float(a) for a in sys.argv[1:]] or [8, 10, 12, 14]:
        kept = pick(t)
        dropped = {
            c: min(kept, key=lambda k: de(c, k)) for c in cands if c not in kept
        }
        print(f"T={t}: {len(kept)} kept: {' '.join(kept)}")
        print("   dropped → nearest kept:", " ".join(f"{c}→{k}({de(c, k):.0f})" for c, k in dropped.items()))
