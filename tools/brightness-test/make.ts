// Brightness test pattern for the Govee curtain (lightmoji#5).
//
// Writes a 60x26 GIF with exact pixel values, so we can count how many brightness levels the curtain
// really shows. Encoded with gifenc (the same encoder the studio's Export GIF uses) but with an explicit
// palette: no quantizing, no dithering, no transparency, every frame full.
//
//   bun tools/brightness-test/make.ts [outDir]
//
// Writes brightness-test.gif (1 frame), brightness-test-2frame.gif (2 identical frames, in case the
// Govee app won't take a 1-frame GIF) and layout.json (the expected value of every pixel, which
// verify.py checks the GIFs against). See README.md for the legend.

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GIFEncoder } from "gifenc";

const WIDTH = 60;
const HEIGHT = 26;
const BANDS = 16;

type RGB = [number, number, number];

// 16 bands over 60 columns: band i starts at floor(i * 60 / 16), so bands 1, 5, 9 and 13 (the first
// of each group of four) are 3 columns wide and the rest 4. Each group of four bands is 15 columns.
const bandStart = (i: number) => Math.floor((i * WIDTH) / BANDS);

const STEP_VALUES = Array.from({ length: BANDS }, (_, i) => i * 17); // 0, 17 ... 255
const DARK_VALUES = Array.from({ length: BANDS }, (_, i) => i * 2); // 0, 2 ... 30

const TICK: RGB = [68, 68, 68]; // dim white
const TICK_BANDS = [3, 7, 11, 15]; // 0-based: under the 4th, 8th, 12th and 16th band

interface Row {
  name: string;
  y0: number; // first image row
  height: number;
  values: number[];
  color: (v: number) => RGB;
}

// Five 4-row stripes with a 1-row black gap after each, then the tick row: 5 * 4 + 5 + 1 = 26.
const STRIPES: Omit<Row, "y0" | "height">[] = [
  { name: "red", values: STEP_VALUES, color: (v) => [v, 0, 0] },
  { name: "green", values: STEP_VALUES, color: (v) => [0, v, 0] },
  { name: "blue", values: STEP_VALUES, color: (v) => [0, 0, v] },
  { name: "white", values: STEP_VALUES, color: (v) => [v, v, v] },
  { name: "dark white", values: DARK_VALUES, color: (v) => [v, v, v] },
];
const ROWS: Row[] = STRIPES.map((row, i) => ({ ...row, y0: i * 5, height: 4 }));
const TICK_ROW = 25;

function buildPixels(): RGB[][] {
  const grid: RGB[][] = Array.from({ length: HEIGHT }, () =>
    Array.from({ length: WIDTH }, (): RGB => [0, 0, 0]),
  );
  for (const row of ROWS) {
    for (let band = 0; band < BANDS; band++) {
      const color = row.color(row.values[band] ?? 0);
      for (let x = bandStart(band); x < bandStart(band + 1); x++) {
        for (let y = row.y0; y < row.y0 + row.height; y++) {
          const line = grid[y];
          if (line) line[x] = color;
        }
      }
    }
  }
  const tickLine = grid[TICK_ROW];
  for (const band of TICK_BANDS) {
    // The column just left of the band's middle (col 12, 27, 42, 57).
    const x =
      bandStart(band) +
      Math.floor((bandStart(band + 1) - bandStart(band) - 1) / 2);
    if (tickLine) tickLine[x] = TICK;
  }
  return grid;
}

function encode(grid: RGB[][], frames: number): Uint8Array {
  const palette: RGB[] = [];
  const indexOf = new Map<string, number>();
  const index = new Uint8Array(WIDTH * HEIGHT);
  grid.flat().forEach((rgb, i) => {
    const key = rgb.join(",");
    let slot = indexOf.get(key);
    if (slot === undefined) {
      slot = palette.length;
      palette.push(rgb);
      indexOf.set(key, slot);
    }
    index[i] = slot;
  });
  if (palette.length > 256)
    throw new Error(`palette has ${palette.length} colors`);

  const gif = GIFEncoder();
  for (let f = 0; f < frames; f++) {
    // Full frame every time, opaque (gifenc's default), no disposal tricks. The palette goes in the
    // global color table on the first frame; later frames reuse it.
    gif.writeFrame(index, WIDTH, HEIGHT, {
      ...(f === 0 && { palette, repeat: 0 }),
      delay: 1000,
    });
  }
  gif.finish();
  return gif.bytes();
}

const outDir = resolve(process.argv[2] ?? ".");
mkdirSync(outDir, { recursive: true });
const grid = buildPixels();
writeFileSync(join(outDir, "brightness-test.gif"), encode(grid, 1));
writeFileSync(join(outDir, "brightness-test-2frame.gif"), encode(grid, 2));
writeFileSync(
  join(outDir, "layout.json"),
  JSON.stringify(
    {
      width: WIDTH,
      height: HEIGHT,
      bands: Array.from({ length: BANDS }, (_, i) => ({
        band: i + 1,
        x0: bandStart(i),
        x1: bandStart(i + 1) - 1,
      })),
      rows: ROWS.map(({ name, y0, height, values }) => ({
        name,
        y0,
        y1: y0 + height - 1,
        values,
      })),
      tickRow: TICK_ROW,
      tick: TICK,
      ticks: TICK_BANDS.map((band) => band + 1),
      pixels: grid,
    },
    null,
    0,
  ),
);
console.log(
  `wrote brightness-test.gif, brightness-test-2frame.gif and layout.json to ${outDir}`,
);
