import { describe, expect, test } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH, type RGB } from "@/types/lightmoji";
import { shiftLayer } from "./layer-transform";
import {
  compositeLayers,
  createEmptyLayer,
  frameIndexAfterDelete,
  isPixelEmpty,
  lineCells,
  paintLayerCells,
  pixelAt,
} from "./lightmoji";

const RED: RGB = { r: 255, g: 0, b: 0 };

function litCells(grid: RGB[][]): string[] {
  const lit: string[] = [];
  for (let y = 0; y < CANVAS_HEIGHT; y++) {
    for (let x = 0; x < CANVAS_WIDTH; x++) {
      if (!isPixelEmpty(pixelAt(grid, x, y))) lit.push(`${x},${y}`);
    }
  }
  return lit;
}

describe("paintLayerCells", () => {
  test("paints where the cursor is on a layer with no offset", () => {
    const layer = paintLayerCells(createEmptyLayer(), [{ x: 30, y: 20 }], RED);
    expect(litCells(compositeLayers([layer]))).toEqual(["30,20"]);
  });

  test("paints where the cursor is on a nudged layer", () => {
    let layer = createEmptyLayer();
    for (let i = 0; i < 4; i++) layer = shiftLayer(layer, "right");
    layer = shiftLayer(layer, "down");

    layer = paintLayerCells(layer, [{ x: 30, y: 20 }], RED);

    // Stored in the layer's own grid, drawn back at the cursor
    expect(pixelAt(layer.pixels, 26, 19)).toEqual(RED);
    expect(litCells(compositeLayers([layer]))).toEqual(["30,20"]);
  });

  test("erases where the cursor is on a nudged layer", () => {
    let layer = paintLayerCells(createEmptyLayer(), [{ x: 10, y: 5 }], RED);
    layer = shiftLayer(shiftLayer(layer, "left"), "left");
    expect(litCells(compositeLayers([layer]))).toEqual(["8,5"]);

    layer = paintLayerCells(layer, [{ x: 8, y: 5 }], { r: 0, g: 0, b: 0 });
    expect(litCells(compositeLayers([layer]))).toEqual([]);
  });

  test("skips cells the nudged layer's grid can't hold", () => {
    let layer = createEmptyLayer();
    for (let i = 0; i < 4; i++) layer = shiftLayer(layer, "right");

    const painted = paintLayerCells(layer, [{ x: 2, y: 0 }], RED);
    expect(painted).toBe(layer);

    const partly = paintLayerCells(
      layer,
      [
        { x: 3, y: 0 },
        { x: 4, y: 0 },
      ],
      RED,
    );
    expect(litCells(compositeLayers([partly]))).toEqual(["4,0"]);
  });

  test("leaves the original layer untouched", () => {
    const layer = createEmptyLayer();
    paintLayerCells(layer, [{ x: 1, y: 1 }], RED);
    expect(litCells(layer.pixels)).toEqual([]);
  });
});

describe("lineCells", () => {
  test("a single cell", () => {
    expect(lineCells({ x: 3, y: 4 }, { x: 3, y: 4 })).toEqual([{ x: 3, y: 4 }]);
  });

  test("a horizontal drag fills every cell", () => {
    const cells = lineCells({ x: 0, y: 10 }, { x: 59, y: 10 });
    expect(cells).toHaveLength(60);
    expect(new Set(cells.map((c) => c.x)).size).toBe(60);
  });

  test("a diagonal in either direction is connected, ends included", () => {
    for (const [from, to] of [
      [
        { x: 50, y: 2 },
        { x: 3, y: 25 },
      ],
      [
        { x: 0, y: 0 },
        { x: 7, y: 19 },
      ],
    ] as const) {
      const cells = lineCells(from, to);
      expect(cells[0]).toEqual(from);
      expect(cells.at(-1)).toEqual(to);
      for (let i = 1; i < cells.length; i++) {
        const a = cells[i - 1];
        const b = cells[i];
        if (!a || !b) throw new Error("missing cell");
        expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
      }
      expect(cells).toHaveLength(
        Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) + 1,
      );
    }
  });
});

describe("frameIndexAfterDelete", () => {
  test("deleting a frame before the current one keeps the same frame", () => {
    // On F4 (index 3) of 5, delete F2 (index 1): F4 is now index 2
    expect(frameIndexAfterDelete(3, 1, 4)).toBe(2);
  });

  test("deleting a frame after the current one keeps the index", () => {
    expect(frameIndexAfterDelete(1, 3, 4)).toBe(1);
  });

  test("deleting the current frame shows the next one", () => {
    expect(frameIndexAfterDelete(2, 2, 4)).toBe(2);
  });

  test("deleting the current last frame shows the new last frame", () => {
    expect(frameIndexAfterDelete(4, 4, 4)).toBe(3);
  });
});
