// Renders an animated Light Moji piece into the GIF the curtain plays and previews to look at.
//
//   bun tools/art/animate.ts <piece-dir> <name> [preview-dir]
//
// The piece directory holds `piece.json` (the legend, as for render.ts) and `<name>.frames.txt`:
// frames of 26 lines of 60 characters, each under a `# <n> <delay in ms> <label>` line.
//
// It writes `<name>.gif` beside the frames: full, opaque frames and one global palette, because the
// Govee app shows optimized (partial) frames as black. With a preview-dir it also writes every frame
// there as `NNN.png` (flat) and `NNN-curtain.png` (LED dots, how the house shows it).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GIFEncoder } from "gifenc";
import {
  byName,
  crisp,
  curtain,
  HEIGHT,
  type Piece,
  type RGB,
  WIDTH,
} from "./render";

type Frame = { delay: number; rows: string[] };

// Over Bluetooth the curtain takes a GIF up to about 15 KB (lightmoji#12).
const MAX_BYTES = 15_000;

function readFrames(file: string): Frame[] {
  const frames: Frame[] = [];
  for (const line of readFileSync(file, "utf8").trimEnd().split("\n")) {
    if (line.startsWith("#")) {
      frames.push({ delay: Number(line.split(" ")[2]), rows: [] });
      continue;
    }
    if (line.length !== WIDTH)
      throw new Error(`${file}: a row of ${line.length}, want ${WIDTH}`);
    frames.at(-1)?.rows.push(line);
  }
  frames.forEach((f, i) => {
    if (f.rows.length !== HEIGHT || !(f.delay > 0))
      throw new Error(`${file}: frame ${i} is malformed`);
  });
  return frames;
}

const dir = resolve(process.argv[2] ?? ".");
const name = process.argv[3];
if (!name)
  throw new Error("usage: animate.ts <piece-dir> <name> [preview-dir]");
const piece = JSON.parse(
  readFileSync(join(dir, "piece.json"), "utf8"),
) as Piece;
const frames = readFrames(join(dir, `${name}.frames.txt`));

const chars = [
  ...new Set(["."].concat(...frames.map((f) => [...f.rows.join("")]))),
];
const colors = chars.map((ch): RGB => {
  if (ch === ".") return [0, 0, 0];
  const rgb = byName.get(piece.legend[ch] ?? "");
  if (!rgb) throw new Error(`'${ch}' isn't a palette color`);
  return rgb;
});

const enc = GIFEncoder();
frames.forEach((f, i) => {
  const index = Uint8Array.from([...f.rows.join("")], (ch) =>
    chars.indexOf(ch),
  );
  enc.writeFrame(index, WIDTH, HEIGHT, {
    ...(i === 0 && { palette: colors, repeat: 0 }),
    delay: f.delay,
  });
});
enc.finish();
const bytes = enc.bytes();
writeFileSync(join(dir, `${name}.gif`), bytes);
const total = frames.reduce((n, f) => n + f.delay, 0);
console.log(
  `${name}.gif: ${frames.length} frames, ${total / 1000} s, ${colors.length} colors, ${bytes.length} bytes`,
);
if (bytes.length > MAX_BYTES)
  throw new Error(`over ${MAX_BYTES} bytes: too big to send over Bluetooth`);

const previews = process.argv[4];
if (previews) {
  mkdirSync(previews, { recursive: true });
  frames.forEach((f, i) => {
    const grid = f.rows.map((row) =>
      [...row].map((ch) => colors[chars.indexOf(ch)] ?? [0, 0, 0]),
    ) as RGB[][];
    const id = String(i).padStart(3, "0");
    writeFileSync(join(previews, `${id}.png`), crisp(grid, 12));
    writeFileSync(join(previews, `${id}-curtain.png`), curtain(grid, 16));
  });
}
