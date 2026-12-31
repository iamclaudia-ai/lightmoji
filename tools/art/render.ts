// Renders a Light Moji art piece drawn as text into everything the curtain and the repo need.
//
//   bun tools/art/render.ts <piece-dir> [out-dir]
//
// A piece directory holds `piece.json` (the legend: one character per palette color, by name, plus
// the brightness byte) and one or more `<name>.txt` drawings, each 26 lines of 60 characters, with
// `.` for off. Every color must be in the measured curtain palette
// (tools/color-cycle/results/palette.json), so what's drawn is what the house can show.
//
// For each drawing it writes, into out-dir (default: the piece directory):
//   <name>.gif           the still for the Govee app's DIY library: one full, opaque frame
//   <name>-2frame.gif    the same picture as two identical frames, for when the app won't take one
//   <name>.png           a crisp preview: each LED a 20×20 square, in the color the house shows
//   <name>-curtain.png   how the house shows it: LED dots in the measured look,
//                        255·srgbEncode(c / max(c)) (tools/color-cycle/results/README.md)
//   <name>.show.json     a one-step show for the CurtainProbe app (`-show`, tools/curtain-ble)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { GIFEncoder } from "gifenc";

export const WIDTH = 60;
export const HEIGHT = 26;
export type RGB = [number, number, number];

const here = import.meta.dir;
const paletteFile = join(here, "../color-cycle/results/palette.json");
const palette = JSON.parse(readFileSync(paletteFile, "utf8")).palette as {
  name: string;
  send: RGB;
}[];
export const byName = new Map(palette.map((p) => [p.name, p.send]));

export type Piece = {
  title: string;
  brightness: number;
  legend: Record<string, string>;
};

function readDrawing(file: string, piece: Piece): RGB[][] {
  const lines = readFileSync(file, "utf8").replace(/\n+$/, "").split("\n");
  if (lines.length !== HEIGHT)
    throw new Error(`${file}: ${lines.length} lines, want ${HEIGHT}`);
  return lines.map((line, y) => {
    const chars = [...line];
    if (chars.length !== WIDTH)
      throw new Error(
        `${file}:${y + 1}: ${chars.length} columns, want ${WIDTH}`,
      );
    return chars.map((ch, x): RGB => {
      if (ch === ".") return [0, 0, 0];
      const name = piece.legend[ch];
      const rgb = name === undefined ? undefined : byName.get(name);
      if (!rgb)
        throw new Error(
          `${file}:${y + 1}:${x + 1}: '${ch}' isn't a palette color`,
        );
      return rgb;
    });
  });
}

// The curtain scales each pixel so its brightest channel is full, and its LEDs are linear light.
export function onHouse([r, g, b]: RGB): RGB {
  const max = Math.max(r, g, b);
  if (max === 0) return [0, 0, 0];
  const enc = (c: number) => {
    const v = c / max;
    return Math.round(
      255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055),
    );
  };
  return [enc(r), enc(g), enc(b)];
}

function gif(grid: RGB[][], frames: number): Uint8Array {
  const colors: RGB[] = [];
  const slots = new Map<string, number>();
  const index = new Uint8Array(WIDTH * HEIGHT);
  grid.flat().forEach((rgb, i) => {
    const key = rgb.join(",");
    let slot = slots.get(key);
    if (slot === undefined) {
      slot = colors.length;
      colors.push(rgb);
      slots.set(key, slot);
    }
    index[i] = slot;
  });
  const enc = GIFEncoder();
  for (let f = 0; f < frames; f++) {
    // Full, opaque frames with an explicit palette: Govee shows optimized (partial) frames as black.
    enc.writeFrame(index, WIDTH, HEIGHT, {
      ...(f === 0 && { palette: colors, repeat: 0 }),
      delay: 1000,
    });
  }
  enc.finish();
  return enc.bytes();
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function png(w: number, h: number, rgb: Uint8Array): Uint8Array {
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const head = new Uint8Array(13);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, w);
  hv.setUint32(4, h);
  head.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function crisp(grid: RGB[][], scale: number): Uint8Array {
  const w = WIDTH * scale;
  const h = HEIGHT * scale;
  const px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = onHouse(
        grid[Math.floor(y / scale)]?.[Math.floor(x / scale)] ?? [0, 0, 0],
      );
      px.set(c, (y * w + x) * 3);
    }
  return png(w, h, px);
}

// LED dots on a dark wall: a bright core, the color around it, and a soft glow that adds up.
export function curtain(grid: RGB[][], cell: number): Uint8Array {
  const w = WIDTH * cell;
  const h = HEIGHT * cell;
  const acc = new Float32Array(w * h * 3).fill(0);
  const wall = [10, 10, 16];
  const glow = cell * 1.1;
  const reach = Math.ceil(glow * 2);
  for (let gy = 0; gy < HEIGHT; gy++)
    for (let gx = 0; gx < WIDTH; gx++) {
      const sent = grid[gy]?.[gx] ?? [0, 0, 0];
      const lit = sent.some((c) => c > 0);
      const color = lit ? onHouse(sent) : [34, 34, 42];
      const cx = (gx + 0.5) * cell;
      const cy = (gy + 0.5) * cell;
      for (
        let y = Math.max(0, Math.floor(cy - reach));
        y < Math.min(h, cy + reach);
        y++
      )
        for (
          let x = Math.max(0, Math.floor(cx - reach));
          x < Math.min(w, cx + reach);
          x++
        ) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          const i = (y * w + x) * 3;
          if (!lit) {
            if (d <= cell * 0.12)
              for (let k = 0; k < 3; k++)
                acc[i + k] = Math.max(acc[i + k] ?? 0, color[k] ?? 0);
            continue;
          }
          const dot =
            d <= cell * 0.2
              ? 1
              : d <= cell * 0.28
                ? (cell * 0.28 - d) / (cell * 0.08)
                : 0;
          const halo = 0.32 * Math.exp(-((d / glow) ** 2) * 2.2);
          const core = d <= cell * 0.09 ? 0.55 : 0; // the LED core clips toward white
          for (let k = 0; k < 3; k++) {
            const c = color[k] ?? 0;
            acc[i + k] = (acc[i + k] ?? 0) + c * (dot + halo) + 255 * core;
          }
        }
    }
  const px = new Uint8Array(w * h * 3);
  for (let i = 0; i < px.length; i++)
    px[i] = Math.min(255, (wall[i % 3] ?? 0) + (acc[i] ?? 0));
  return png(w, h, px);
}

function show(grid: RGB[][], piece: Piece, name: string) {
  // One 1×1 rect per lit pixel, merged along each row into runs of the same color.
  const paint: number[][] = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < WIDTH) {
      const c = row[x] ?? [0, 0, 0];
      let end = x + 1;
      while (end < WIDTH && (row[end] ?? []).join() === c.join()) end++;
      if (c.some((v) => v > 0)) paint.push([x, y, end - x, 1, ...c]);
      x = end;
    }
  });
  return {
    about: `${piece.title} (${name}), a still for CurtainProbe -show (tools/curtain-ble)`,
    canvas: { width: WIDTH, height: HEIGHT },
    brightness: piece.brightness,
    steps: [{ step: 0, label: `${piece.title}: ${name}`, holdMs: 3000, paint }],
  };
}

if (import.meta.main) {
  const dir = resolve(process.argv[2] ?? ".");
  const out = resolve(process.argv[3] ?? dir);
  mkdirSync(out, { recursive: true });
  const piece = JSON.parse(
    readFileSync(join(dir, "piece.json"), "utf8"),
  ) as Piece;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".txt"))) {
    const name = basename(file, ".txt");
    const grid = readDrawing(join(dir, file), piece);
    writeFileSync(join(out, `${name}.gif`), gif(grid, 1));
    writeFileSync(join(out, `${name}-2frame.gif`), gif(grid, 2));
    writeFileSync(join(out, `${name}.png`), crisp(grid, 20));
    writeFileSync(join(out, `${name}-curtain.png`), curtain(grid, 24));
    writeFileSync(
      join(out, `${name}.show.json`),
      `${JSON.stringify(show(grid, piece, name))}\n`,
    );
    const lit = grid.flat().filter((c) => c.some((v) => v > 0)).length;
    console.log(`${name}: ${lit} lit pixels → ${out}`);
  }
}
