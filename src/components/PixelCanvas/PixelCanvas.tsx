// PixelCanvas - The star of the show! 💜✨
import { type MouseEvent, useEffect, useRef } from "react";
import type { Frame, RGB, Tool } from "../../types/lightmoji";
import { CANVAS_HEIGHT, CANVAS_WIDTH, PIXEL_SIZE } from "../../types/lightmoji";
import {
  type Cell,
  compositeLayers,
  isPixelEmpty,
  lineCells,
  pixelAt,
  rgbToHex,
} from "../../utils/lightmoji";
import "./PixelCanvas.css";

interface PixelCanvasProps {
  frame: Frame;
  activeLayerId: string;
  // Canvas cells to paint on the layer; the studio maps them into the
  // layer's own grid (see paintLayerCells).
  onPaint: (layerId: string, cells: Cell[], color: RGB) => void;
  selectedColor: RGB;
  selectedTool: Tool;
  showGrid: boolean;
}

export function PixelCanvas({
  frame,
  activeLayerId,
  onPaint,
  selectedColor,
  selectedTool,
  showGrid,
}: PixelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const lastCell = useRef<Cell | null>(null);

  // Render the canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clear canvas
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Composite all visible layers and render
    const composited = compositeLayers(frame.layers);

    // Draw composited pixels
    for (let y = 0; y < CANVAS_HEIGHT; y++) {
      for (let x = 0; x < CANVAS_WIDTH; x++) {
        const pixel = pixelAt(composited, x, y);
        if (!isPixelEmpty(pixel)) {
          ctx.fillStyle = rgbToHex(pixel);
          ctx.fillRect(x * PIXEL_SIZE, y * PIXEL_SIZE, PIXEL_SIZE, PIXEL_SIZE);

          // Add pixel glow effect
          ctx.shadowColor = rgbToHex(pixel);
          ctx.shadowBlur = 4;
          ctx.fillRect(x * PIXEL_SIZE, y * PIXEL_SIZE, PIXEL_SIZE, PIXEL_SIZE);
          ctx.shadowBlur = 0;
        }
      }
    }

    // Draw grid
    if (showGrid) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 1;

      for (let x = 0; x <= CANVAS_WIDTH; x++) {
        ctx.beginPath();
        ctx.moveTo(x * PIXEL_SIZE, 0);
        ctx.lineTo(x * PIXEL_SIZE, canvas.height);
        ctx.stroke();
      }

      for (let y = 0; y <= CANVAS_HEIGHT; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * PIXEL_SIZE);
        ctx.lineTo(canvas.width, y * PIXEL_SIZE);
        ctx.stroke();
      }
    }
  }, [frame, showGrid]);

  // The cell under the mouse. The canvas has a border, so measure from its
  // content box, and scale in case CSS ever sizes it differently.
  const cellAt = (e: MouseEvent<HTMLCanvasElement>): Cell | null => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.clientWidth === 0 || canvas.clientHeight === 0) {
      return null;
    }

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left - canvas.clientLeft;
    const py = e.clientY - rect.top - canvas.clientTop;
    const x = Math.floor((px * CANVAS_WIDTH) / canvas.clientWidth);
    const y = Math.floor((py * CANVAS_HEIGHT) / canvas.clientHeight);

    if (x < 0 || x >= CANVAS_WIDTH || y < 0 || y >= CANVAS_HEIGHT) return null;
    return { x, y };
  };

  const paint = (e: MouseEvent<HTMLCanvasElement>) => {
    const cell = cellAt(e);
    if (!cell) return;

    const color =
      selectedTool === "draw"
        ? selectedColor
        : selectedTool === "erase"
          ? { r: 0, g: 0, b: 0 }
          : null; // TODO: fill tool
    if (!color) return;

    // Fill the gap a fast drag leaves since the last cell
    const last = lastCell.current;
    if (last && last.x === cell.x && last.y === cell.y) return;
    const cells = last ? lineCells(last, cell) : [cell];
    lastCell.current = cell;
    onPaint(activeLayerId, cells, color);
  };

  const stopDrawing = () => {
    isDrawing.current = false;
    lastCell.current = null;
  };

  return (
    <div className="pixel-canvas-container">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH * PIXEL_SIZE}
        height={CANVAS_HEIGHT * PIXEL_SIZE}
        className="pixel-canvas"
        onMouseDown={(e) => {
          isDrawing.current = true;
          lastCell.current = null;
          paint(e);
        }}
        onMouseMove={(e) => {
          if (isDrawing.current) {
            paint(e);
          }
        }}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
      />
    </div>
  );
}
