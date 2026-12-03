# Color-cycle results: the curtain palette (Dec 3, 2026)

Michael filmed the color-cycle show (`../README.md`) from the street on a tripod on Dec 3, 2026 at
about 6:33 PM (iPhone, 1920×1080, 30 fps, `IMG_3584.MOV`; the video stays out of git). This folder
holds what came out of it: Light Moji's curtain palette (lightmoji#5), the measurements behind it,
and the scripts that made them.

![palette](palette-swatches.png)

## The palette

**31 colors that read as distinct on the house, 19 of them "core"**. In the core, every pair is
at least ΔE 12 apart (CIEDE2000, measured on the house), so it's safe for bold art. Each extended
color is at least ΔE 8 from every other one, still distinct side by side, but closer.
`palette.json` has them all, with the three nearest candidates of each.

| | Name | Code | Send (RGB) | On the house | Tier |
| --- | --- | --- | --- | --- | --- |
| ★ | red | `300` | 255, 0, 0 | 255, 16, 8 | core |
| ★ | orange | `310` | 255, 85, 0 | 255, 161, 24 | core |
|  | tangerine | `210` | 170, 85, 0 | 255, 191, 24 | extended |
|  | gold | `320` | 255, 170, 0 | 255, 217, 47 | extended |
| ★ | yellow | `330` | 255, 255, 0 | 255, 252, 82 | core |
|  | lime | `130` | 85, 255, 0 | 171, 255, 67 | extended |
| ★ | green | `030` | 0, 255, 0 | 48, 255, 47 | core |
| ★ | spring green | `031` | 0, 255, 85 | 38, 255, 185 | core |
|  | aqua | `032` | 0, 255, 170 | 35, 255, 237 | extended |
| ★ | cyan | `033` | 0, 255, 255 | 35, 245, 255 | core |
| ★ | sky blue | `023` | 0, 170, 255 | 34, 212, 255 | core |
| ★ | azure | `013` | 0, 85, 255 | 18, 161, 255 | core |
| ★ | blue | `003` | 0, 0, 255 | 20, 47, 255 | core |
| ★ | indigo | `103` | 85, 0, 255 | 143, 67, 255 | core |
| ★ | magenta | `303` | 255, 0, 255 | 240, 101, 255 | core |
| ★ | hot pink | `301` | 255, 0, 85 | 255, 76, 178 | core |
| ★ | salmon | `311` | 255, 85, 85 | 255, 180, 185 | core |
| ★ | peach | `321` | 255, 170, 85 | 255, 229, 195 | core |
| ★ | pale lime | `231` | 170, 255, 85 | 229, 255, 201 | core |
|  | mint | `131` | 85, 255, 85 | 182, 255, 196 | extended |
| ★ | seafoam | `132` | 85, 255, 170 | 171, 255, 235 | core |
|  | light sky | `123` | 85, 170, 255 | 154, 219, 255 | extended |
| ★ | periwinkle | `113` | 85, 85, 255 | 156, 173, 255 | core |
| ★ | lavender | `213` | 170, 85, 255 | 216, 190, 255 | core |
|  | pink | `312` | 255, 85, 170 | 255, 197, 232 | extended |
|  | blush | `322` | 255, 170, 170 | 255, 233, 234 | extended |
|  | cream | `332` | 255, 255, 170 | 255, 253, 237 | extended |
|  | pale mint | `232` | 170, 255, 170 | 228, 255, 238 | extended |
|  | ice | `233` | 170, 255, 255 | 220, 251, 255 | extended |
| ★ | white | `333` | 255, 255, 255 | 251, 252, 254 | core |
|  | frost | `223` | 170, 170, 255 | 224, 232, 255 | extended |

"On the house" is the filmed color, white-balanced on the reference white and scaled so its
brightest channel is 255. Plus **off** (0, 0, 0), which stays off.

The last six (pink to frost, plus white) are **tinted whites**: in the video they read as white
with a tint, and from across the street they will lean further toward white. Use them for
highlights and soft fills, not for shapes that have to be told apart from white.

## The big finding: the curtain is linear light, so mixes look much paler than on screen

The house matches one simple model: **what you see ≈ the sRGB encoding of `value / max(value)`**.
The firmware scales each pixel so its brightest channel is full (#5, #11), and the LEDs give off
light in proportion to the value, while a screen treats values as gamma-encoded. So a channel at
85 looks like about **155** on a screen, not 85, and 170 like about **213**. (255, 85, 0) shows
amber, not red-orange, and (255, 85, 85) shows pale pink, not dusty red.

Over all 49 candidates this model is off by a median of ΔE 5.9 (max 9.6), which is within the
measuring noise. Reading the values the way a screen would is off by a median of ΔE 15.7. Pastels
come out a little paler still than the model, because the LED cores glow white.

For Light Moji this means **a curtain preview can be one formula per pixel**:
`preview = 255 · srgbEncode(c / max(c))`, with black staying black.

## Look-alikes that merge (dropped)

Each dropped code and the kept color it reads as on the house, with ΔE:

`302` → magenta (4), `203` → magenta (7), `201` → magenta (7), `230` → yellow (7), `331` → pale lime (8),
`221` → pale lime (7), `313` → lavender (7), `212` → lavender (6), `323` → blush (8), `211` → blush (8),
`133` → seafoam (8), `120` → lime (3), `021` → aqua (6), `102` → indigo (4), `012` → azure (6),
`121` → mint (6), `112` → periwinkle (6), `122` → ice (7).

The closest look-alikes, measured side by side in the same still: rose `302` and magenta `303`
(ΔE 4.4), chartreuse `230` and yellow `330` (7.2), violet `203` and magenta `303` (4.9–10.2),
cream `332` and white `333` (7.3–13.2). `pairs.json` lists every pair.

## The in-between colors

The 12 codes that mix 170 with 85 and no 255 do show at full brightness, as the scaling predicts,
and the model above puts each one where it lands. Whether they sit *between* their two full
neighbors:

| Low | In-between | High | ΔE to low / high |
| --- | --- | --- | --- |
| orange `310` | **`210`** | gold `320` | 10.9 / 8.6: in between, kept as tangerine |
| hot pink `301` | `201` | rose `302` | 7.4 / 3.0: lands on rose |
| salmon `311` | `211` | blush `322` | 8.9 / 7.5: in between, but merges |
| pale yellow `331` | `221` | cream `332` | 5.1 / 7.4: merges |
| lime `130` | `120` | chartreuse `230` | 3.3 / 4.5: merges |
| spring green `031` | `021` | aqua `032` | 7.3 / 5.6: merges |
| indigo `103` | `102` | violet `203` | 3.6 / 9.3: lands on indigo |
| azure `013` | `012` | sky blue `023` | 5.8 / 13.2: lands on azure |
| mint `131` | `121` | pale mint `232` | 6.3 / 7.7: merges |
| periwinkle `113` | `112` | frost `223` | 6.3 / 12.7: lands on periwinkle |
| orchid `313` | `212` | pale orchid `323` | 4.2 / 11.0: lands on orchid |
| pale cyan `133` | `122` | ice `233` | 4.1 / 6.9: merges |

So only **tangerine** (170, 85, 0, the same as 255, 128, 0) adds a color worth having. The rest
fall within the noise of a neighbor.

## How it was measured

1. **Frames.** Step 00 (all white) starts at 4.4 s in the video, 4.2 s ahead of the play log. One
   frame per step at log time + 4.2 s + 1.5 s, the middle of each 3 s hold. The step digits were
   read back off the LEDs in every frame: all 44 match.
2. **Grid** (`scripts/grid.py`): bright blobs in the white frame, a homography from the four
   corner LEDs, each grid point snapped to its blob (1407 of 1560 snapped, the rest interpolated
   from their neighbors' offsets). `grid.json` has the 60×26 pixel positions.
3. **Colors** (`scripts/analyze.py` → `measure.json`): each LED's color is the mean of a ring
   3–8 px around its center (the cores clip to white). Per block: the median over its interior
   LEDs, skipping those in front of the three windows (grid cols 12–47, rows 1–20, which
   also covers the dead-blue LED). Per frame: gains that make the reference white neutral.
4. **Comparisons** (`scripts/palette.py` → `candidates.json`, `pairs.json`): each block scaled
   so its top channel is 255, then CIEDE2000 between every pair. One color's own appearances
   (two passes, different positions) differ by up to ΔE ≈ 10, so that's the noise floor across
   frames; side by side in one frame it's lower.
5. **Palette** (`scripts/pick.py`, `scripts/final.py` → `palette.json`, `palette-swatches.png`):
   greedy in priority order (primaries and secondaries, then vivid mixes, light tints, near-whites,
   and in-betweens last), core at ΔE ≥ 12, extended at ΔE ≥ 8.
6. `contact-sheet.jpg` (`scripts/sheet.py`): all 44 group stills cropped to the curtain, labeled
   by step, with each block's code under it.

The scripts run from a working folder holding `frames/stepNN.png` and `grid.json`, with
`uv run --with opencv-python-headless --with numpy --with scikit-image --with pillow python …`.
To pull the frames again:
`ffmpeg -ss <log time + 5.7> -i IMG_3584.MOV -frames:v 1 frames/stepNN.png`.

**Limits.** It's a phone camera, not an eye: it clips cores and applies its own tone curve, and
the reference row only corrects white balance. The distances are relative, which is what the
palette needs, but Michael's eye from the street is the final judge of the tinted whites.
