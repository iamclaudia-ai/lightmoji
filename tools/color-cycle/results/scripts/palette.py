# Per-candidate colour on the house, and which look-alikes merge.
#   uv run --with numpy --with scikit-image python palette.py <layout.json>
# Reads measure.json. Each block's white-balanced colour is scaled so its brightest channel is 255
# (exposure and the firmware's per-pixel brightness both drop out), then compared in CIELAB with
# CIEDE2000. Writes candidates.json and pairs.json.
import itertools
import json
import sys

import numpy as np
from skimage.color import deltaE_ciede2000, rgb2lab

layout = json.load(open(sys.argv[1]))
measure = json.load(open("measure.json"))
cands = {c["code"]: c for c in layout["palette"]["candidates"]}


def norm(rgb):
    rgb = np.clip(np.array(rgb, float), 0, None)
    return rgb * 255 / rgb.max()


def lab(rgb):
    return rgb2lab(np.array(rgb, float).reshape(1, 1, 3) / 255)[0, 0]


def de(a, b):
    return float(deltaE_ciede2000(lab(a), lab(b)))


seen = {}
same_step = {}
for s in measure:
    for b in s.get("blocks", []):
        seen.setdefault(b["code"], []).append((s["step"], norm(b["rgb"])))
    blocks = s.get("blocks", [])
    for a, b in itertools.combinations(blocks, 2):
        key = tuple(sorted([a["code"], b["code"]]))
        same_step.setdefault(key, []).append(round(de(norm(a["rgb"]), norm(b["rgb"])), 1))

out = {}
for code, obs in seen.items():
    arr = np.array([o for _, o in obs])
    mean = arr.mean(axis=0)
    out[code] = {
        "code": code,
        "kind": cands[code]["kind"],
        "sent": cands[code]["rgb"],
        "onHouse": mean.round().astype(int).tolist(),
        "steps": [st for st, _ in obs],
        # how much the same colour varies between its own appearances
        "selfDE": round(max(de(a, b) for a, b in itertools.combinations(arr, 2)), 1)
        if len(arr) > 1
        else 0,
    }
json.dump(out, open("candidates.json", "w"), indent=1)

pairs = []
for a, b in itertools.combinations(sorted(out), 2):
    pairs.append(
        {
            "a": a,
            "b": b,
            "de": round(de(out[a]["onHouse"], out[b]["onHouse"]), 1),
            "sameStep": same_step.get((a, b), []),
        }
    )
pairs.sort(key=lambda p: p["de"])
json.dump(pairs, open("pairs.json", "w"), indent=1)

print("self-consistency (max ΔE between a colour's own appearances):")
print(" ", sorted(((v["selfDE"], k) for k, v in out.items()), reverse=True)[:8])
print("closest pairs:")
for p in pairs[:40]:
    print(f"  {p['a']} {out[p['a']]['onHouse']} ~ {p['b']} {out[p['b']]['onHouse']}  ΔE {p['de']}  same-step {p['sameStep']}")
print("in-between check (should sit between its neighbours):")
for f in layout["steps"]:
    if f.get("family", "").startswith("in-between") and f.get("pass") == 1:
        c = [b["color"] for b in f["blocks"]]
        for lo, mid, hi in (c[0:3], c[3:6]):
            print(
                f"  {lo}{out[lo]['onHouse']} | {mid}{out[mid]['onHouse']} | {hi}{out[hi]['onHouse']}"
                f"  ΔE {de(out[lo]['onHouse'], out[mid]['onHouse']):.1f} / {de(out[mid]['onHouse'], out[hi]['onHouse']):.1f}"
                f"  (ends {de(out[lo]['onHouse'], out[hi]['onHouse']):.1f})"
            )
