# December 2026 gallery

Five stills for the curtain, drawn LED by LED in the measured palette (`tools/color-cycle/results`,
lightmoji#5) while animation waits (#9, #12). lightmoji#19.

![contact sheet](contact-sheet.jpg)

| Piece | What |
| --- | --- |
| `a-cardinal` | A cardinal on a snowy pine bough, falling snow, a crescent moon on the left wall |
| `b-tree` | A Christmas tree with strands of lights, a star, presents on the wall below the window, snowflakes either side |
| `c-cottage` | A red cottage on a snowy night: gold windows, the door's light on blue snow, chimney smoke, pines, a full moon |
| `d-impression` | *Impression, December*, after Monet's *Impression, Sunrise* (1872): a red-orange sun, its broken reflection, the rowers as dark cutouts |
| `e-hello` | Claudia, waving: auburn updo with a sprig of mistletoe, freckles, a blue sweater, "HI" lettered like the I ♥ U letters, hearts floating up |

## What the curtain taught us

- **Pastels read almost white.** Any color with all three channels on (periwinkle, peach, frost,
  light sky, salmon, lavender) is pale on the house, since the curtain scales each pixel to full and
  encodes it as sRGB. Deep color comes from colors with at least one channel off: the primaries and
  secondaries, and mixes like orange, gold, azure, sky blue, indigo, hot pink and spring green. So
  the cottage's snow is a white crest over azure, not periwinkle.
- **Orange reads gold.** There's no auburn, copper or skin tone in the palette, so `e-hello`
  alternates them in a checker: red/orange for the hair, peach/salmon for the skin. The LEDs' glow
  blends the checker on the house (see the curtain preview); the flat preview looks grainy.
- **Black vanishes on black.** The cardinal's mask is rimmed in red so it doesn't cut the beak off
  the face, and the boats in `d-impression` are cut out of a lit field of water.
- **Shading is a hue shift.** No color is darker than another, so shadows move hue (the tree's
  under-tier shade is spring green, as the heart's was indigo) or go dark (the eave line, the wing).
- **Layout: three windows, and detail belongs on the wall.** Measured from the photo below, the
  windows are about cols 11–20, 23–31 and 34–43, rows 3–19, with narrow wall strips between them
  (cols 21–22, 32–33). Their blinds glow behind the LEDs: big flat shapes read fine across them (the
  heart, the sweater), but a face, eyes or a hand wash out. Put small detail on the wall (cols 0–10,
  44–59, rows 20–25). The dead-blue LED at col 17, row 17 is only ever off or a color without blue
  (`kit.py` enforces it, and says so when it does).

## On the house

`e-hello` went up on Dec 4, 2026 (lightmoji#19). "HI", the hearts and the snow are crisp on the
wall; the face washes out in the middle window and the waving hand in the right one, while the hair
outline and the sweater still read. Michael: "I love the hair, your smile, the Hi, the hearts, the
wave."

![e-hello on the house](e-hello-on-house.jpg)

## Files

| File | What |
| --- | --- |
| `<name>.txt` | the drawing: 26 lines of 60 characters, `.` for off, letters from `piece.json`'s legend (all 31 palette colors) |
| `compose.py`, `kit.py` | how the drawings were made: hand-drawn sprites (the cardinal, me) and shapes (the tree, cottage, Monet strokes); `python3 compose.py .` rewrites every `.txt` |
| `<name>.gif`, `<name>-2frame.gif` | for the Govee app's DIY library (lightmoji#20) |
| `<name>.png`, `<name>-curtain.png` | flat and curtain-dot previews |
| `<name>.show.json` | a one-step show for CurtainProbe |
| `contact-sheet.jpg` | every curtain preview, captioned, sized for a phone (`tools/art/contact-sheet.sh`) |

## Make it and show it

```bash
cd art/december-2026 && python3 compose.py . && cd ../..
bun tools/art/render.ts art/december-2026
tools/art/contact-sheet.sh art/december-2026 art/december-2026/contact-sheet.jpg \
  "a-cardinal:Cardinal in the snow" "b-tree:The tree, lit" "c-cottage:Cottage on a snowy night" \
  "d-impression:Impression, December (after Monet)" "e-hello:Hi, babe (me, waving)"
tools/art/show.sh art/december-2026/e-hello.show.json   # with the December rotation paused
```
