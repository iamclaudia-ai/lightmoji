# I ♥ U, second edition (Dec 3, 2026)

Light Moji's first piece, a year ago, was a violet "I ♥ U" on the curtain: the whole curtain glowing
violet, with the letters and heart as outlines drawn with a mouse. This is its second edition, drawn
LED by LED in the measured curtain palette (`tools/color-cycle/results`, lightmoji#5) and shown on
the house over Bluetooth on Dec 3, 2026 (lightmoji#17).

![a-classic](a-classic.png)

**The piece is `a-classic`**: a filled magenta heart lit from the upper left, with an indigo shadow
along its lower right and a white and lavender shine on the left lobe, between bold white "I" and "U"
whose indigo drop shadows fall from the same light. Two other versions were drawn alongside it:
`b-homage` (the first edition's all-violet curtain, with the shapes cut out of it) and `c-starry`
(a hot-pink heart with three small twinkles).

![variations](variations.png)

## Layout on the house

- **Letters on the plain wall**: "I" at cols 2–9, "U" at cols 50–59, rows 5–19. The windows sit at
  about cols 11–46, rows 2–19, and their blinds glow behind the LEDs.
- **The heart across the windows**: 28 wide (cols 16–43), rows 1–23, its tip on the wall below.
- **The dead-blue LED is at col 17, row 17** (0-based, col 0 on the left as seen from the street).
  It was measured from the all-white opening frame of the Dec 3 color-cycle video: on white it glows
  orange. It's off in all three drawings.

## Files

| File | What |
| --- | --- |
| `<name>.txt` | the drawing: 26 lines of 60 characters, `.` for off, letters from `piece.json`'s legend |
| `piece.json` | the legend (character → palette color) and the brightness byte (100) |
| `compose.py` | how the drawings were composed (heart, letters, shading, shine); edit the `.txt` files directly for small changes |
| `<name>.gif`, `<name>-2frame.gif` | for the Govee app's DIY library: full, opaque frames, palette colors exactly |
| `<name>.png` | a crisp preview, 20 px per LED, in the colors the house shows |
| `<name>-curtain.png` | the curtain preview: LED dots, `255 · srgbEncode(c / max(c))` |
| `<name>.show.json` | a one-step show for the CurtainProbe app |

## Make it and show it

```bash
bun tools/art/render.ts art/i-heart-u-2026                 # every output, from the .txt drawings
tools/art/show.sh art/i-heart-u-2026/a-classic.show.json   # on the curtain from the test iPhone
```

`show.sh` needs the CurtainProbe app (`tools/curtain-ble`) on the wired test iPhone, nothing else
connected to the curtain, and the December auto-play paused. The curtain keeps the picture after the
app quits, until a scene is picked again.

The heartbeat animation waits for multi-frame BLE (lightmoji#12).
