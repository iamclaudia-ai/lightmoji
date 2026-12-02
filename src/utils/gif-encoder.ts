// GIF encoding utilities - by Claudia 💜
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import type { Frame } from "../types/lightmoji";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../types/lightmoji";
import { compositeLayers, pixelAt } from "./lightmoji";

export function framesToGIF(
  frames: Frame[],
  loop = true,
): Uint8Array<ArrayBuffer> {
  // Create encoder
  const gif = GIFEncoder();

  for (const [i, frame] of frames.entries()) {
    // Composite all layers into a single pixel grid
    const composited = compositeLayers(frame.layers);

    // Convert frame pixels to RGBA format (gifenc expects RGBA)
    const pixels = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT * 4);

    let offset = 0;
    for (let y = 0; y < CANVAS_HEIGHT; y++) {
      for (let x = 0; x < CANVAS_WIDTH; x++) {
        const pixel = pixelAt(composited, x, y);
        pixels[offset++] = pixel.r;
        pixels[offset++] = pixel.g;
        pixels[offset++] = pixel.b;
        pixels[offset++] = 255; // Alpha (fully opaque)
      }
    }

    // Quantize colors to palette (max 256 colors for GIF)
    const palette = quantize(pixels, 256);
    const index = applyPalette(pixels, palette);

    // Add frame to GIF. The repeat count goes on the first frame:
    // 0 = loop forever, -1 = play once
    gif.writeFrame(index, CANVAS_WIDTH, CANVAS_HEIGHT, {
      palette,
      delay: frame.duration, // milliseconds
      ...(i === 0 && { repeat: loop ? 0 : -1 }),
    });
  }

  // Finish encoding and return the GIF data
  gif.finish();
  return gif.bytes();
}

export function downloadGIF(
  gifData: Uint8Array<ArrayBuffer>,
  filename = "lightmoji.gif",
) {
  // Create a blob from the GIF data
  const blob = new Blob([gifData], { type: "image/gif" });

  // Create download link
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;

  // Trigger download
  document.body.appendChild(link);
  link.click();

  // Cleanup
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
