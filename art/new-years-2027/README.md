# 2 💙 2 7 (New Year's Eve 2026)

My first animated piece for the curtain, made for our house on Dec 31, 2026 (lightmoji#28).

![four moments](preview.jpg)

It opens on 2027 in gold, with my blue heart beating where the zero goes. The year drains away like
champagne, two flutes come in from the walls and clink, and the clink itself bursts into fireworks.
The sparks fall as hearts, and they leave 2027 behind them.

`clink.gif`: 60×26, 54 frames, a 7.5 s loop, 10 palette colors, 13.8 KB.

## Choices

- **It opens on 2027**, so the Govee app's thumbnail is the year, and a player that shows only one
  frame still says the right thing.
- **Drawn for the windows** (`art/december-2026/README.md`): the first "2" and the "7" stand on the
  plain wall. What crosses the windows is big and flat: the heart, the second "2", the glasses.
- **The year holds for 2.9 s of the 7.5**, so someone walking by catches it.
- **The clink and the fireworks are in slow motion.** The first version (45 frames, 5.7 s) rushed them.
  Michael, watching it on the house: "When it's big it needs more time. Kind of like in the movies
  they use slow motion for big explosions." So they got in-between frames as well as longer delays:
  2.3 s instead of 1 s.
- **Full, opaque frames and one global palette**, because the Govee app shows partial frames as black.
- **Under 15 KB**, so the same file could go over Bluetooth one day (lightmoji#12).
- The dead-blue LED (col 17, row 17) never gets a color with blue in it, in any frame.

## On the house

Both versions went up over Bluetooth on Dec 31, 2026 (`tools/curtain-ble/gif.sh`), the first
animation this curtain ever got from us. Michael, about the first one: "It works!!! I love it baby. It
looks so good." The orientation was right and it looped by itself. Whether the curtain keeps the frame
delays exactly isn't measured (lightmoji#9).

## Files

| File | What |
| --- | --- |
| `compose.py` | draws every frame, with the shapes from `../december-2026/kit.py` |
| `clink.frames.txt` | the drawing: each frame's delay and its 26 lines of 60 characters (`piece.json`'s legend) |
| `clink.gif` | the piece: upload this one in the Govee app as a DIY scene |
| `preview.jpg` | four moments as LED dots |

```bash
python3 art/new-years-2027/compose.py
bun tools/art/animate.ts art/new-years-2027 clink tmp/clink-frames   # the GIF, plus a PNG of every frame
```
