// Color-cycle show for the Govee curtain (lightmoji#5).
//
// The 4-level palette (0, 85, 170, 255 per channel) has 64 colors. The curtain's firmware scales every
// pixel so its brightest channel is full, which leaves 49 distinct looks plus off: the 37 with a
// channel at 255 (shown as drawn), and 12 that mix 170 with 85 and no 255, which land in between
// (170, 85, 0 shows as about 255, 128, 0). The rest repeat one of these. This show puts all 49 on the
// curtain a few at a time, look-alikes side by side, so a video from the street answers "do these
// differ?" for each group.
//
//   bun tools/color-cycle/make.ts [previewDir]
//
// Writes tools/color-cycle/layout.json: the whole show, step by step. It is both the program the probe
// app plays (`paint` rects) and the key for decoding the video (`blocks`, `reference`, `digits`).
// With previewDir it also writes contact-sheet.gif (every step, ×6) and show.gif (the show, ×6).

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GIFEncoder } from "gifenc";

const WIDTH = 60;
const HEIGHT = 26;
const LEVELS = [0, 85, 170, 255];
const BRIGHTNESS = 50; // whole-picture brightness byte (1-100): lower keeps the camera from clipping
const HOLD_MS = 3000;
const READY_MS = 5000;
const END_MS = 3000;

type RGB = [number, number, number];
type Rect = { x: number; y: number; w: number; h: number };

const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];

/** "312" → [255, 85, 170]: one digit per channel, each a level index. */
const rgbOf = (code: string): RGB => {
  const [r, g, b] = [...code].map((d) => {
    const level = LEVELS[Number(d)];
    if (level === undefined) throw new Error(`bad color code ${code}`);
    return level;
  });
  if (r === undefined || g === undefined || b === undefined) {
    throw new Error(`bad color code ${code}`);
  }
  return [r, g, b];
};

const CODES = LEVELS.flatMap((_, r) =>
  LEVELS.flatMap((_, g) => LEVELS.map((_, b) => `${r}${g}${b}`)),
);
// 37 with a channel at level 3: the curtain shows them as drawn.
const FULL = CODES.filter((code) => code.includes("3"));
// 12 whose top channel is 170 mixed with 85: scaled to full, they land between the full ones.
// They're sent as drawn (170, 85, 0), so the video also shows what the scaling does to them.
const IN_BETWEEN = CODES.filter(
  (code) => !code.includes("3") && code.includes("2") && code.includes("1"),
);
const CANDIDATES = [...FULL, ...IN_BETWEEN];

/** What the curtain should show: scaled so the brightest channel is 255. */
const scaledOf = (code: string): RGB => {
  const rgb = rgbOf(code);
  const top = Math.max(...rgb);
  return rgb.map((v) => Math.round((v * 255) / top)) as RGB;
};

// Look-alike groups, in show order. Each step shows one group; every candidate is in at least one.
const FAMILIES: { name: string; colors: string[] }[] = [
  { name: "reds", colors: ["300", "310", "301", "311", "302"] },
  { name: "oranges and yellows", colors: ["310", "320", "330", "321", "230"] },
  {
    name: "yellows and creams",
    colors: ["330", "331", "332", "333", "231", "321"],
  },
  { name: "pinks", colors: ["301", "302", "311", "312", "322", "313"] },
  {
    name: "peach and pale warm",
    colors: ["321", "322", "332", "311", "333", "323"],
  },
  { name: "magentas", colors: ["303", "302", "313", "323", "203", "312"] },
  {
    name: "purples and violets",
    colors: ["203", "103", "213", "303", "003", "113"],
  },
  { name: "blues", colors: ["003", "103", "013", "113", "023"] },
  {
    name: "lavenders and light blues",
    colors: ["113", "123", "223", "213", "333", "323"],
  },
  { name: "azures and cyans", colors: ["013", "023", "033", "123", "133"] },
  { name: "pale cyans", colors: ["133", "233", "223", "333", "033", "232"] },
  { name: "teals and aquas", colors: ["033", "032", "031", "132", "133"] },
  { name: "greens", colors: ["030", "130", "031", "131", "230"] },
  { name: "yellow-greens", colors: ["230", "130", "330", "231", "131"] },
  { name: "pale greens", colors: ["131", "231", "132", "232", "333", "331"] },
  { name: "near-whites", colors: ["332", "323", "233", "322", "232", "223"] },
  // Each in-between color sits between the two full ones it should fall between.
  {
    name: "in-between reds and oranges",
    colors: ["310", "210", "320", "301", "201", "302"],
  },
  {
    name: "in-between pale warm",
    colors: ["311", "211", "322", "331", "221", "332"],
  },
  {
    name: "in-between greens",
    colors: ["130", "120", "230", "031", "021", "032"],
  },
  {
    name: "in-between blues",
    colors: ["103", "102", "203", "013", "012", "023"],
  },
  {
    name: "in-between pale greens and blues",
    colors: ["131", "121", "232", "113", "112", "223"],
  },
  {
    name: "in-between pale pinks and cyans",
    colors: ["313", "212", "323", "133", "122", "233"],
  },
];

// Layout (x is the column from the left, y the row from the top, as on the curtain):
// - rows 0-4, cols 0-6: the step number, two 3x5 white digits
// - rows 0-2, cols 10-59: the reference row, white | red | green | blue, 11 wide with 2-column gaps
// - rows 6-25, cols 1-58: the candidates, n blocks with 2-column black gaps
// The three windows sit at about cols 11-46, rows 2-19, so the bottom rows 20-25 of every block, and
// the outer columns, are on plain wall.
const DIGITS_AT = { x: 0, y: 0 };
const REFERENCE: { name: string; rgb: RGB; rect: Rect }[] = [
  { name: "white", rgb: WHITE, rect: { x: 10, y: 0, w: 11, h: 3 } },
  { name: "red", rgb: [255, 0, 0], rect: { x: 23, y: 0, w: 11, h: 3 } },
  { name: "green", rgb: [0, 255, 0], rect: { x: 36, y: 0, w: 11, h: 3 } },
  { name: "blue", rgb: [0, 0, 255], rect: { x: 49, y: 0, w: 11, h: 3 } },
];
const BLOCKS_AREA = { x: 1, y: 6, w: 58, h: 20 };
const BLOCK_GAP = 2;

/** n equal blocks across the candidate area; leftover columns split between the two margins. */
function blockRects(n: number): Rect[] {
  const w = Math.floor((BLOCKS_AREA.w - BLOCK_GAP * (n - 1)) / n);
  const used = n * w + BLOCK_GAP * (n - 1);
  const x0 = BLOCKS_AREA.x + Math.floor((BLOCKS_AREA.w - used) / 2);
  return Array.from({ length: n }, (_, i) => ({
    x: x0 + i * (w + BLOCK_GAP),
    y: BLOCKS_AREA.y,
    w,
    h: BLOCKS_AREA.h,
  }));
}

// 3x5 digits, rows top to bottom, "#" lit.
const FONT: Record<string, string[]> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", "###", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
};

/** The lit pixels of a two-digit step number, as 1x1 rects. */
function digitRects(step: number): Rect[] {
  const text = String(step).padStart(2, "0");
  return [...text].flatMap((digit, i) =>
    (FONT[digit] ?? []).flatMap((row, dy) =>
      [...row].flatMap((cell, dx) =>
        cell === "#"
          ? [{ x: DIGITS_AT.x + i * 4 + dx, y: DIGITS_AT.y + dy, w: 1, h: 1 }]
          : [],
      ),
    ),
  );
}

type Paint = [x: number, y: number, w: number, h: number, ...RGB];
const paint = (rect: Rect, rgb: RGB): Paint => [
  rect.x,
  rect.y,
  rect.w,
  rect.h,
  ...rgb,
];

interface Step {
  step: number;
  label: string;
  holdMs: number;
  family?: string;
  pass?: number;
  blocks?: { slot: number; color: string; rgb: RGB; rect: Rect }[];
  /** Everything the app draws, on black, in order: [x, y, w, h, r, g, b]. */
  paint: Paint[];
}

function buildSteps(): Step[] {
  const steps: Step[] = [
    {
      step: 0,
      label: "get ready: all white",
      holdMs: READY_MS,
      paint: [paint({ x: 0, y: 0, w: WIDTH, h: HEIGHT }, WHITE)],
    },
  ];
  // Two passes; the second mirrors each group left to right, so a block's position (window glow,
  // the dead-blue LED) can be told apart from its color.
  for (const pass of [1, 2]) {
    for (const family of FAMILIES) {
      const step = steps.length;
      const colors = pass === 1 ? family.colors : [...family.colors].reverse();
      const rects = blockRects(colors.length);
      const blocks = colors.map((color, i) => {
        const rect = rects[i];
        if (!rect) throw new Error("block layout is short");
        return { slot: i + 1, color, rgb: rgbOf(color), rect };
      });
      steps.push({
        step,
        label: `${family.name} (pass ${pass})`,
        holdMs: HOLD_MS,
        family: family.name,
        pass,
        blocks,
        paint: [
          ...REFERENCE.map((r) => paint(r.rect, r.rgb)),
          ...digitRects(step).map((r) => paint(r, WHITE)),
          ...blocks.map((b) => paint(b.rect, b.rgb)),
        ],
      });
    }
  }
  steps.push({
    step: steps.length,
    label: "end: all black",
    holdMs: END_MS,
    paint: [],
  });
  return steps;
}

function render(step: Step): RGB[][] {
  const grid: RGB[][] = Array.from({ length: HEIGHT }, () =>
    Array.from({ length: WIDTH }, (): RGB => [...BLACK]),
  );
  for (const [x0, y0, w, h, r, g, b] of step.paint) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const line = grid[y];
        if (!line || x < 0 || x >= WIDTH) throw new Error(`rect off canvas`);
        line[x] = [r, g, b];
      }
    }
  }
  return grid;
}

function check(steps: Step[]) {
  const shown = new Set(
    steps.flatMap((s) => s.blocks?.map((b) => b.color) ?? []),
  );
  const missing = CANDIDATES.filter((c) => !shown.has(c));
  if (FULL.length !== 37 || IN_BETWEEN.length !== 12) {
    throw new Error(
      `expected 37 + 12 candidates, got ${FULL.length} + ${IN_BETWEEN.length}`,
    );
  }
  if (missing.length) throw new Error(`never shown: ${missing.join(", ")}`);
  const stray = [...shown].filter((c) => !CANDIDATES.includes(c));
  if (stray.length) throw new Error(`not a candidate: ${stray.join(", ")}`);
  for (const step of steps) {
    const grid = render(step);
    for (const block of step.blocks ?? []) {
      // No block may touch another lit pixel, so each reads cleanly from the street.
      const { x, y, w, h } = block.rect;
      for (let yy = y - 1; yy <= y + h; yy++) {
        for (let xx = x - 1; xx <= x + w; xx++) {
          const inside = xx >= x && xx < x + w && yy >= y && yy < y + h;
          const cell = grid[yy]?.[xx];
          if (!inside && cell && cell.some((v) => v > 0)) {
            throw new Error(`step ${step.step}: block ${block.slot} touches`);
          }
        }
      }
    }
  }
}

function writeGif(
  path: string,
  grids: RGB[][][],
  scale: number,
  delays: number[],
) {
  // One global palette (every color of every frame), carried by the first frame.
  const palette: RGB[] = [];
  const indexOf = new Map<string, number>();
  for (const rgb of [BLACK, ...grids.flat(2)]) {
    const key = rgb.join(",");
    if (!indexOf.has(key)) {
      indexOf.set(key, palette.length);
      palette.push(rgb);
    }
  }
  const gif = GIFEncoder();
  grids.forEach((grid, i) => {
    const w = (grid[0]?.length ?? 0) * scale;
    const h = grid.length * scale;
    const index = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // A dark gap around each scaled LED, so the preview looks like the curtain.
        const lit = x % scale !== scale - 1 && y % scale !== scale - 1;
        const rgb = lit
          ? (grid[Math.floor(y / scale)]?.[Math.floor(x / scale)] ?? BLACK)
          : BLACK;
        index[y * w + x] = indexOf.get(rgb.join(",")) ?? 0;
      }
    }
    gif.writeFrame(index, w, h, {
      palette: i === 0 ? palette : undefined,
      delay: delays[i] ?? 1000,
    });
  });
  gif.finish();
  writeFileSync(path, gif.bytes());
}

const steps = buildSteps();
check(steps);

const here = resolve(import.meta.dir);
const layout = {
  about:
    "Color-cycle show for the Govee curtain (lightmoji#5). Made by make.ts; see README.md. x is the column from the left, y the row from the top.",
  canvas: { width: WIDTH, height: HEIGHT },
  brightness: BRIGHTNESS,
  palette: {
    levels: LEVELS,
    code: "three digits r g b, each an index into levels: 312 = [255, 85, 170]",
    candidates: CANDIDATES.map((code) => ({
      code,
      kind: FULL.includes(code) ? "full" : "in-between",
      rgb: rgbOf(code),
      scaled: scaledOf(code),
    })),
  },
  reference: REFERENCE,
  digits: {
    at: DIGITS_AT,
    font: "3x5, white, two digits 4 columns apart (cols 0-2 and 4-6, rows 0-4)",
    glyphs: FONT,
  },
  knownDefects: [
    {
      what: "dead blue die: white shows orange-yellow, blue shows off",
      where:
        "about col 20-21, rows 15-18 (right edge of the left window); not pinned down yet",
    },
  ],
  totalMs: steps.reduce((sum, s) => sum + s.holdMs, 0),
  steps,
};
// One paint rect per line keeps the file readable and diffable.
const json = JSON.stringify(layout, null, 2).replace(
  /\[\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+)\n\s+\]/g,
  "[$1, $2, $3, $4, $5, $6, $7]",
);
writeFileSync(join(here, "layout.json"), `${json}\n`);
console.log(
  `layout.json: ${steps.length} steps, ${CANDIDATES.length} candidates, ${layout.totalMs / 1000}s of holds`,
);

const previewDir = process.argv[2];
if (previewDir) {
  const dir = resolve(previewDir);
  mkdirSync(dir, { recursive: true });
  const grids = steps.map(render);
  writeGif(
    join(dir, "show.gif"),
    grids,
    6,
    steps.map((s) => s.holdMs),
  );
  // Contact sheet: all steps in a grid, 4 across, with a black gap between them.
  const across = 4;
  const down = Math.ceil(grids.length / across);
  const sheet: RGB[][] = Array.from({ length: down * (HEIGHT + 2) }, () =>
    Array.from({ length: across * (WIDTH + 2) }, (): RGB => [...BLACK]),
  );
  grids.forEach((grid, i) => {
    const ox = (i % across) * (WIDTH + 2);
    const oy = Math.floor(i / across) * (HEIGHT + 2);
    grid.forEach((line, y) => {
      line.forEach((rgb, x) => {
        const row = sheet[oy + y];
        if (row) row[ox + x] = rgb;
      });
    });
  });
  writeGif(join(dir, "contact-sheet.gif"), [sheet], 4, [1000]);
  console.log(`previews in ${dir}`);
}
