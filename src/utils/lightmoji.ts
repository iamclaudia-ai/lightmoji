// lightmoji utilities - by Claudia 💜

import { typeid } from "typeid-js";
import type { Frame, Layer, RGB } from "../types/lightmoji";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../types/lightmoji";

export function createEmptyPixel(): RGB {
  return { r: 0, g: 0, b: 0 };
}

export function createEmptyPixelGrid(): RGB[][] {
  const pixels: RGB[][] = [];
  for (let y = 0; y < CANVAS_HEIGHT; y++) {
    const row: RGB[] = [];
    for (let x = 0; x < CANVAS_WIDTH; x++) {
      row.push(createEmptyPixel());
    }
    pixels.push(row);
  }
  return pixels;
}

export function createEmptyLayer(name = "Layer"): Layer {
  return {
    id: typeid("layer").toString(),
    name,
    visible: true,
    pixels: createEmptyPixelGrid(),
    offsetX: 0,
    offsetY: 0,
    opacity: 1.0,
  };
}

export function createEmptyFrame(): Frame {
  return {
    id: typeid("frame").toString(),
    layers: [createEmptyLayer("Background")],
    duration: 200, // 200ms default
  };
}

export function rgbToHex(rgb: RGB): string {
  const r = Math.max(0, Math.min(255, rgb.r));
  const g = Math.max(0, Math.min(255, rgb.g));
  const b = Math.max(0, Math.min(255, rgb.b));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function hexToRgb(hex: string): RGB {
  const [, r, g, b] =
    /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex) ?? [];
  if (!r || !g || !b) return createEmptyPixel();
  return {
    r: Number.parseInt(r, 16),
    g: Number.parseInt(g, 16),
    b: Number.parseInt(b, 16),
  };
}

// Read one pixel from a grid. Grids are always CANVAS_HEIGHT x CANVAS_WIDTH,
// but data restored from localStorage isn't checked, so a hole reads as black.
export function pixelAt(grid: RGB[][], x: number, y: number): RGB {
  return grid[y]?.[x] ?? createEmptyPixel();
}

export function duplicateLayer(layer: Layer): Layer {
  return {
    id: typeid("layer").toString(),
    name: `${layer.name} Copy`,
    visible: layer.visible,
    pixels: layer.pixels.map((row) => row.map((pixel) => ({ ...pixel }))),
    offsetX: layer.offsetX,
    offsetY: layer.offsetY,
    opacity: layer.opacity,
  };
}

// Copy a layer into the next frame. It is the same layer one frame later, so it
// keeps its id and name, and the studio keeps it selected after a duplicate.
function copyLayerToNewFrame(layer: Layer): Layer {
  return {
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    pixels: layer.pixels.map((row) => row.map((pixel) => ({ ...pixel }))),
    offsetX: layer.offsetX,
    offsetY: layer.offsetY,
    opacity: layer.opacity,
  };
}

export function duplicateFrame(frame: Frame): Frame {
  return {
    id: typeid("frame").toString(),
    layers: frame.layers.map((layer) => copyLayerToNewFrame(layer)),
    duration: frame.duration,
  };
}

export interface Cell {
  x: number;
  y: number;
}

// The cells of a straight line from one cell to another, both ends included
// (Bresenham). A fast drag skips cells between mouse events, so a stroke
// paints the line from the last cell to the new one.
export function lineCells(from: Cell, to: Cell): Cell[] {
  const cells: Cell[] = [];
  const dx = Math.abs(to.x - from.x);
  const dy = -Math.abs(to.y - from.y);
  const stepX = from.x < to.x ? 1 : -1;
  const stepY = from.y < to.y ? 1 : -1;
  let error = dx + dy;
  let { x, y } = from;

  while (true) {
    cells.push({ x, y });
    if (x === to.x && y === to.y) return cells;
    const doubled = 2 * error;
    if (doubled >= dy) {
      error += dy;
      x += stepX;
    }
    if (doubled <= dx) {
      error += dx;
      y += stepY;
    }
  }
}

// Paint canvas cells onto a layer. A nudged layer draws its pixels at
// (x + offsetX, y + offsetY), so a canvas cell maps back to
// (x - offsetX, y - offsetY) in the layer's own grid. Cells that fall outside
// that grid can't be held by this layer until it's nudged back, so they're
// skipped. Returns the same layer when nothing changed.
export function paintLayerCells(
  layer: Layer,
  cells: Cell[],
  color: RGB,
): Layer {
  let pixels: RGB[][] | null = null;

  for (const cell of cells) {
    const x = cell.x - layer.offsetX;
    const y = cell.y - layer.offsetY;
    if (x < 0 || x >= CANVAS_WIDTH || y < 0 || y >= CANVAS_HEIGHT) continue;

    pixels ??= layer.pixels.map((row) => [...row]);
    const row = pixels[y];
    if (row) row[x] = { ...color };
  }

  return pixels ? { ...layer, pixels } : layer;
}

// Which frame to show after deleting frame `deleted`, so the frame that was
// selected stays selected. Deleting the selected frame shows the one after it
// (or the new last frame).
export function frameIndexAfterDelete(
  current: number,
  deleted: number,
  remaining: number,
): number {
  const index = deleted < current ? current - 1 : current;
  return Math.min(index, remaining - 1);
}

export function isPixelEmpty(pixel: RGB): boolean {
  return pixel.r === 0 && pixel.g === 0 && pixel.b === 0;
}

export function clearLayer(layer: Layer): Layer {
  return {
    ...layer,
    pixels: createEmptyPixelGrid(),
  };
}

export function clearFrame(frame: Frame): Frame {
  return {
    ...frame,
    layers: frame.layers.map((layer) => clearLayer(layer)),
  };
}

// Composite layers into a single pixel grid (for rendering/export)
export function compositeLayers(layers: Layer[]): RGB[][] {
  const result = createEmptyPixelGrid();

  // Render layers bottom-to-top (like Photoshop!)
  for (const layer of layers) {
    if (!layer.visible) continue;

    for (let y = 0; y < CANVAS_HEIGHT; y++) {
      for (let x = 0; x < CANVAS_WIDTH; x++) {
        const pixel = pixelAt(layer.pixels, x, y);

        // If pixel is not transparent (black), draw it at offset position
        if (!isPixelEmpty(pixel)) {
          const targetX = x + layer.offsetX;
          const targetY = y + layer.offsetY;

          // Only draw if target position is in bounds
          const targetRow = result[targetY];
          if (targetRow && targetX >= 0 && targetX < CANVAS_WIDTH) {
            targetRow[targetX] = { ...pixel };
          }
        }
      }
    }
  }

  return result;
}
