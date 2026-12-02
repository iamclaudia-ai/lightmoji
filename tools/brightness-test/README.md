# Brightness test pattern

How many brightness levels does the curtain really show, per channel, after the Govee app and the LEDs?
(lightmoji#5.) This draws a 60×26 test GIF with exact values, so Michael can count the distinct bands on the
house after dark.

```bash
OUT=~/Pictures/claudia/lightmoji
bun tools/brightness-test/make.ts $OUT                         # GIFs + layout.json
uv run --with pillow tools/brightness-test/verify.py $OUT      # check every pixel, write the preview
```

- `brightness-test.gif`: one frame. `brightness-test-2frame.gif`: the same picture twice, in case the app
  won't take a one-frame GIF.
- Encoded with gifenc (the studio's encoder) using an explicit palette: no quantizing, no dithering, no
  transparency, full frames, 1 s delay, loops forever.
- `verify.py` decodes with Pillow (not gifenc) and fails unless the size is 60×26, there's no transparent
  index or alpha below 255, and every pixel of every frame equals `layout.json`.
- `brightness-test-preview.png`: ×10, nearest neighbour.

## Legend

Five stripes, 4 rows each, with a 1-row black gap under each one; ticks on the bottom row.

| Image rows | Stripe | Band 1 → 16 values |
| --- | --- | --- |
| 0–3 (top) | red (v, 0, 0) | 0, 17, 34 … 255 (band n = 17·(n−1)) |
| 5–8 | green (0, v, 0) | 0, 17, 34 … 255 |
| 10–13 | blue (0, 0, v) | 0, 17, 34 … 255 |
| 15–18 | white (v, v, v) | 0, 17, 34 … 255 |
| 20–23 | dark white (v, v, v) | 0, 2, 4 … 30 (band n = 2·(n−1)) |
| 25 (bottom) | ticks, dim white (68, 68, 68) | one pixel under bands 4, 8, 12, 16 |

Rows 4, 9, 14, 19 and 24 are black gaps.

**Bands:** 16 across 60 columns; band n starts at column ⌊(n−1)·60/16⌋. The first band of each group of
four is 3 columns wide and the others 4, so every group of four is exactly 15 columns:

| Band | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Columns | 0–2 | 3–6 | 7–10 | 11–14 | 15–17 | 18–21 | 22–25 | 26–29 | 30–32 | 33–36 | 37–40 | 41–44 | 45–47 | 48–51 | 52–55 | 56–59 |
| Step value | 0 | 17 | 34 | 51 | 68 | 85 | 102 | 119 | 136 | 153 | 170 | 187 | 204 | 221 | 238 | 255 |
| Dark value | 0 | 2 | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20 | 22 | 24 | 26 | 28 | 30 |

Ticks sit at columns 12, 27, 42 and 57, under bands 4, 8, 12 and 16 (the last band of each group). Band 1
is black in every stripe, so the stripes start one band in from the left edge; the brightest band is on
the right, above the last tick.

## Running the test

Curtain brightness at 100%, after dark, uploaded as a DIY scene. For each stripe, count the distinct bands
(neighbours that look the same count once), and note where a stripe first lights up. In the dark stripe,
note the first band that isn't off: if band 2 (value 2) already glows, the app lifts dark values.
