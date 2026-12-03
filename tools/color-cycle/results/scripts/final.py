# The curtain palette: a core set (every pair >= 12 apart, CIEDE2000 on the house) extended by
# every colour >= 8 from all kept ones. Writes palette.json, palette-swatches.png, palette-table.md.
#   uv run --with numpy --with scikit-image --with pillow python final.py <outdir>
import json
import sys

from PIL import Image, ImageDraw, ImageFont

from pick import ORDER, cands, de, pick

outdir = sys.argv[1]
NAMES = {
    "333": "white", "332": "cream", "322": "blush", "233": "ice", "232": "pale mint", "223": "frost",
    "300": "red", "310": "orange", "210": "tangerine", "320": "gold", "330": "yellow",
    "130": "lime", "030": "green", "031": "spring green", "032": "aqua", "033": "cyan",
    "023": "sky blue", "013": "azure", "003": "blue", "103": "indigo", "213": "lavender",
    "303": "magenta", "301": "hot pink", "311": "salmon", "312": "pink", "321": "peach",
    "113": "periwinkle", "123": "light sky", "131": "mint", "132": "seafoam", "231": "pale lime",
    "120": "chartreuse", "122": "pale cyan", "331": "pale yellow", "323": "pale orchid",
}

core = pick(12)
full = list(core)
for c in ORDER:
    if c not in full and all(de(c, k) >= 8 for k in full):
        full.append(c)


def hue_key(code):
    import colorsys

    r, g, b = (v / 255 for v in cands[code]["onHouse"])
    h, s, _ = colorsys.rgb_to_hsv(r, g, b)
    band = 0 if s > 0.6 else 1 if s > 0.15 else 2  # vivid, tints, tinted whites
    return (band, (h + 0.03) % 1)


full.sort(key=hue_key)
palette = []
for c in full:
    nearest = sorted((de(c, o), o) for o in cands if o != c)[:3]
    palette.append(
        {
            "code": c,
            "name": NAMES.get(c, c),
            "tier": "core" if c in core else "extended",
            "send": cands[c]["sent"],
            "onHouse": cands[c]["onHouse"],
            "nearestKept": round(min(de(c, k) for k in full if k != c), 1),
            "closeTo": [f"{o} ({d:.1f})" for d, o in nearest],
        }
    )
dropped = {
    c: min(full, key=lambda k: de(c, k)) for c in cands if c not in full
}
json.dump(
    {
        "rule": "core: every pair >= 12 CIEDE2000 apart on the house; extended: >= 8 from every kept colour",
        "palette": palette,
        "mergedInto": {c: {"kept": k, "de": round(de(c, k), 1)} for c, k in dropped.items()},
    },
    open(f"{outdir}/palette.json", "w"),
    indent=1,
)

# Swatches: the colour as filmed on the house, name, code, RGB to send.
font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 22)
small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 17)
ACROSS, SW, SH = 6, 260, 200
rows = (len(palette) + ACROSS - 1) // ACROSS
img = Image.new("RGB", (ACROSS * SW + 20, rows * SH + 70), (14, 14, 14))
d = ImageDraw.Draw(img)
d.text((14, 16), "Light Moji curtain palette, as filmed on the house (Dec 3, 2026). CORE = the bold 19; the rest extend it", fill=(230, 230, 230), font=font)
for i, p in enumerate(palette):
    x = 10 + (i % ACROSS) * SW
    y = 60 + (i // ACROSS) * SH
    d.rounded_rectangle((x + 8, y, x + SW - 8, y + 120), 12, fill=tuple(p["onHouse"]))
    d.text((x + 10, y + 126), p["name"], fill=(240, 240, 240), font=font)
    if p["tier"] == "core":
        d.text((x + SW - 70, y + 129), "CORE", fill=(150, 200, 255), font=small)
    d.text((x + 10, y + 154), f"{p['code']}  send {p['send'][0]}, {p['send'][1]}, {p['send'][2]}", fill=(170, 170, 170), font=small)
img.save(f"{outdir}/palette-swatches.png")

lines = ["| | Name | Code | Send (RGB) | On the house | Tier |", "| --- | --- | --- | --- | --- | --- |"]
for p in palette:
    lines.append(
        f"| {'★' if p['tier'] == 'core' else ''} | {p['name']} | `{p['code']}` | {', '.join(map(str, p['send']))} | {', '.join(map(str, p['onHouse']))} | {p['tier']} |"
    )
lines.append("")
lines.append("Merged on the house (dropped → the kept colour it reads as, ΔE):")
lines.append(", ".join(f"`{c}` → {NAMES.get(k, k)} `{k}` ({de(c, k):.0f})" for c, k in dropped.items()))
open(f"{outdir}/palette-table.md", "w").write("\n".join(lines) + "\n")
print(len(core), "core,", len(full), "total")
print("\n".join(lines))
