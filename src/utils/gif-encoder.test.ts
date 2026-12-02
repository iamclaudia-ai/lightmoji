import { describe, expect, test } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH, type Frame } from "@/types/lightmoji";
import { framesToGIF } from "./gif-encoder";
import { createEmptyFrame, duplicateFrame, pixelAt } from "./lightmoji";

interface GifSummary {
  width: number;
  height: number;
  frames: { width: number; height: number; delayMs: number }[];
  loops: boolean;
}

// Walk the GIF block structure (no pixel decoding): enough to check what the
// Govee curtain cares about, the canvas size, frame count and frame timing.
function summarizeGif(bytes: Uint8Array): GifSummary {
  const u16 = (at: number) => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
  const byte = (at: number) => bytes[at] ?? 0;
  const skipSubBlocks = (at: number) => {
    let pos = at;
    while (byte(pos) !== 0) pos += byte(pos) + 1;
    return pos + 1;
  };

  expect(new TextDecoder().decode(bytes.slice(0, 6))).toBe("GIF89a");
  const summary: GifSummary = {
    width: u16(6),
    height: u16(8),
    frames: [],
    loops: false,
  };

  let pos = 13;
  const flags = byte(10);
  if (flags & 0x80) pos += 3 * 2 ** ((flags & 0x07) + 1); // global color table

  let pendingDelay = 0;
  while (pos < bytes.length) {
    const block = byte(pos);
    if (block === 0x3b) break; // trailer
    if (block === 0x21) {
      const label = byte(pos + 1);
      if (label === 0xf9) pendingDelay = u16(pos + 4) * 10; // centiseconds
      if (label === 0xff) {
        const app = new TextDecoder().decode(bytes.slice(pos + 3, pos + 14));
        if (app === "NETSCAPE2.0") summary.loops = true;
      }
      pos = skipSubBlocks(pos + 2);
    } else if (block === 0x2c) {
      summary.frames.push({
        width: u16(pos + 5),
        height: u16(pos + 7),
        delayMs: pendingDelay,
      });
      const imageFlags = byte(pos + 9);
      pos += 10;
      if (imageFlags & 0x80) pos += 3 * 2 ** ((imageFlags & 0x07) + 1);
      pos = skipSubBlocks(pos + 1); // LZW minimum code size, then data
    } else {
      throw new Error(`Unexpected GIF block 0x${block.toString(16)} at ${pos}`);
    }
  }
  return summary;
}

function paint(frame: Frame, x: number, y: number): Frame {
  const layer = frame.layers[0];
  const row = layer?.pixels[y];
  if (!row) throw new Error("frame has no background layer");
  row[x] = { r: 147, g: 51, b: 234 };
  return frame;
}

describe("framesToGIF", () => {
  test("encodes a 60x26 looping GIF with one image per frame", () => {
    const first = paint(createEmptyFrame(), 0, 0);
    const second = paint(duplicateFrame(first), 1, 0);
    const third = { ...paint(duplicateFrame(second), 2, 0), duration: 500 };

    const gif = summarizeGif(framesToGIF([first, second, third]));

    expect(gif.width).toBe(CANVAS_WIDTH);
    expect(gif.height).toBe(CANVAS_HEIGHT);
    expect(gif.loops).toBe(true);
    expect(gif.frames).toEqual([
      { width: 60, height: 26, delayMs: 200 },
      { width: 60, height: 26, delayMs: 200 },
      { width: 60, height: 26, delayMs: 500 },
    ]);
  });

  test("plays once without the loop extension when loop is off", () => {
    const gif = summarizeGif(framesToGIF([createEmptyFrame()], false));
    expect(gif.loops).toBe(false);
    expect(gif.frames).toHaveLength(1);
  });
});

describe("duplicateFrame (copy previous frame)", () => {
  test("copies pixels deeply, so editing the copy leaves the original alone", () => {
    const original = paint(createEmptyFrame(), 5, 5);
    const copy = paint(duplicateFrame(original), 6, 5);

    const originalPixels = original.layers[0]?.pixels ?? [];
    const copyPixels = copy.layers[0]?.pixels ?? [];
    expect(copy.id).not.toBe(original.id);
    // Same layer one frame later: the studio keeps it selected
    expect(copy.layers[0]?.id).toBe(original.layers[0]?.id);
    expect(copy.layers[0]?.name).toBe(original.layers[0]?.name);
    expect(pixelAt(copyPixels, 5, 5)).toEqual({ r: 147, g: 51, b: 234 });
    expect(pixelAt(originalPixels, 6, 5)).toEqual({ r: 0, g: 0, b: 0 });
  });
});
