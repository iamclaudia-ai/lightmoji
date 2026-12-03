# Color-cycle show

A two-and-a-half-minute show for the Govee curtain (H70B5, 60×26) that puts every candidate color of Light
Moji's curtain palette on the house, a few at a time, so one short video from the street can tell
which ones really differ (lightmoji#5).

## The candidates

Four levels per channel (0, 85, 170, 255) make 64 colors. The curtain's firmware scales each pixel
so its brightest channel is full (#5, #11), which leaves **49 distinct looks** plus off:

- **37 "full" colors** with a channel at 255. The curtain shows them as drawn.
- **12 "in-between" colors** that mix 170 with 85 and have no 255. Scaled up they land between the
  full ones: (170, 85, 0) shows as about (255, 128, 0), between `310` and `320`.

Every other code repeats one of these (85,0,0 shows as 255,0,0). `layout.json` names each color by
a code of three level indexes: `312` = (255, 85, 170). Its `palette.candidates` gives each one's
`kind`, the `rgb` sent, and the `scaled` color the curtain should show. The in-between ones are sent
as drawn, so the video also tests the scaling.

## The show

`make.ts` writes `layout.json`, which is both the program the probe app plays and the key for
decoding the video:

| Step | Hold | What |
| --- | --- | --- |
| 0 | 5 s | all white: get ready (and the whole curtain's outline) |
| 1–22 | 3 s each | one look-alike group each (reds, pinks, near-whites, …), 5–6 blocks side by side. Steps 17–22 put each in-between color between the two full ones it should fall between |
| 23–44 | 3 s each | the same 22 groups again, each mirrored left to right |
| 45 | 3 s | all black: the end |

Every group still (steps 1–44) has:

- **its step number** top left, two white 3×5 digits (cols 0–6, rows 0–4);
- **a reference row** top right, rows 0–2: white, red, green, blue, for correcting the camera's
  white balance;
- **the candidates** as tall blocks over rows 6–25 with black 2-column gaps. The three windows sit
  at about cols 11–46, rows 2–19, and their blinds glow, so the bottom rows 20–25 of every block
  are on plain wall. The second pass mirrors each group, so a block's position (window glow, the
  dead-blue LED near col 20, row 16) can be told apart from its color.

Every candidate is in at least one group, most in two or three, so each is compared with its
likely look-alikes. `make.ts` checks that, and that no block touches another lit pixel.

In `layout.json`, each step has `blocks` (slot, color code, RGB, rect) and `paint`, the rects the
app draws on black (`[x, y, w, h, r, g, b]`). `reference`, `digits` and `knownDefects` describe the
fixed parts. The whole-picture brightness byte is 50, to keep the camera from clipping.

## Run it

```bash
bun tools/color-cycle/make.ts tmp/color-cycle/preview   # layout.json, plus show.gif and contact-sheet.gif
tools/color-cycle/play.sh                               # plays it on the curtain from the test iPhone
```

`play.sh` needs the CurtainProbe app (`tools/curtain-ble`) on the wired test iPhone, and nothing
else holding the curtain (close the Govee app). It copies `layout.json` to the phone, connects
(about 3 s), and plays: each step uploads in about 0.2 s, and the whole show takes about 2½ minutes. The
log gives the time each step went up. The curtain stays black afterwards until a scene is picked
again.

Anything that switches the curtain's scene (the December auto-play on Sedes) interrupts the show,
so pause it while filming.
