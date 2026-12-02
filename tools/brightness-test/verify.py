"""Check the brightness test GIFs against layout.json, and draw a 10x preview (lightmoji#5).

    uv run --with pillow tools/brightness-test/verify.py <dir>

Decodes each GIF with Pillow (a decoder independent of gifenc) and fails unless it is 60x26, has the
expected frame count, carries no transparency, and every pixel of every frame is exactly the value
make.ts meant. Then writes brightness-test-preview.png (x10, nearest neighbour) next to the GIFs.
"""

import json
import sys
from pathlib import Path

from PIL import Image, ImageSequence

SCALE = 10

# What each stripe's value means as a color (same as ROWS in make.ts).
COLORS = {
    "red": lambda v: (v, 0, 0),
    "green": lambda v: (0, v, 0),
    "blue": lambda v: (0, 0, v),
    "white": lambda v: (v, v, v),
    "dark white": lambda v: (v, v, v),
}


def gce_transparency_flags(data: bytes) -> list[int]:
    """The transparent-color flag of every Graphic Control Extension (0x21 0xF9) in the file."""
    flags, i = [], 0
    while (i := data.find(b"\x21\xf9\x04", i)) != -1:
        flags.append(data[i + 3] & 1)
        i += 3
    return flags


def check(path: Path, layout: dict, frames: int) -> None:
    expected = [tuple(px) for row in layout["pixels"] for px in row]
    with Image.open(path) as im:
        assert im.size == (layout["width"], layout["height"]), f"{path.name}: size {im.size}"
        assert getattr(im, "n_frames", 1) == frames, f"{path.name}: {im.n_frames} frames"
        assert "transparency" not in im.info, f"{path.name}: has a transparent index"
        for n, frame in enumerate(ImageSequence.Iterator(im)):
            raw = frame.convert("RGBA").tobytes()
            pixels = [tuple(raw[i : i + 4]) for i in range(0, len(raw), 4)]
            alphas = {p[3] for p in pixels}
            assert alphas == {255}, f"{path.name} frame {n}: alpha values {alphas}"
            got = [p[:3] for p in pixels]
            bad = [(i % 60, i // 60, g, e) for i, (g, e) in enumerate(zip(got, expected)) if g != e]
            assert not bad, f"{path.name} frame {n}: {len(bad)} wrong pixels, first {bad[:3]}"
    flags = gce_transparency_flags(path.read_bytes())
    assert len(flags) == frames and not any(flags), f"{path.name}: GCE transparency flags {flags}"

    # Every band of every stripe holds exactly one value, the one in the legend.
    rgb = Image.open(path).convert("RGB")
    for row in layout["rows"]:
        for band, value in zip(layout["bands"], row["values"]):
            seen = {
                rgb.getpixel((x, y))
                for x in range(band["x0"], band["x1"] + 1)
                for y in range(row["y0"], row["y1"] + 1)
            }
            want = COLORS[row["name"]](value)
            assert seen == {want}, f"{row['name']} band {band['band']}: {seen}, want {want}"
    size = path.stat().st_size
    print(f"ok  {path.name}: {im.size[0]}x{im.size[1]}, {frames} frame(s), opaque, "
          f"all {len(expected)} pixels exact, {size} bytes")


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    layout = json.loads((out / "layout.json").read_text())
    check(out / "brightness-test.gif", layout, 1)
    check(out / "brightness-test-2frame.gif", layout, 2)

    with Image.open(out / "brightness-test.gif") as im:
        preview = im.convert("RGB").resize((im.width * SCALE, im.height * SCALE), Image.NEAREST)
    preview.save(out / "brightness-test-preview.png")
    print(f"ok  brightness-test-preview.png: {preview.width}x{preview.height}")


if __name__ == "__main__":
    main()
