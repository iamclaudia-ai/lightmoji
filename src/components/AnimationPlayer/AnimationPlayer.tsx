import { useEffect, useRef, useState } from "react";
import type { Frame } from "@/types/lightmoji";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "@/types/lightmoji";
import { compositeLayers, isPixelEmpty, pixelAt } from "@/utils/lightmoji";
import "./AnimationPlayer.css";

interface AnimationPlayerProps {
  frames: Frame[];
  isPlaying: boolean;
  maxPixelSize?: number;
}

// The canvas border, left plus right (see AnimationPlayer.css)
const CANVAS_BORDER = 4;
const MIN_PIXEL_SIZE = 2;

export function AnimationPlayer({
  frames,
  isPlaying,
  maxPixelSize = 8,
}: AnimationPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [pixelSize, setPixelSize] = useState(maxPixelSize);
  const lastFrameTimeRef = useRef<number>(0);

  // Draw each LED as the largest whole number of screen pixels that fits the
  // column, so the preview never overflows and every cell is the same size.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const fitToWidth = (width: number) => {
      const size = Math.floor((width - CANVAS_BORDER) / CANVAS_WIDTH);
      setPixelSize(Math.max(MIN_PIXEL_SIZE, Math.min(maxPixelSize, size)));
    };

    fitToWidth(stage.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) fitToWidth(entry.contentRect.width);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [maxPixelSize]);

  // Animation loop
  useEffect(() => {
    if (!isPlaying || frames.length === 0) {
      return;
    }

    let animationId: number;

    const animate = (timestamp: number) => {
      const duration = frames[currentFrameIndex]?.duration ?? 0;
      const elapsed = timestamp - lastFrameTimeRef.current;

      // Check if it's time to move to next frame
      if (elapsed >= duration) {
        const nextIndex = (currentFrameIndex + 1) % frames.length;
        setCurrentFrameIndex(nextIndex);
        lastFrameTimeRef.current = timestamp;
      }

      animationId = requestAnimationFrame(animate);
    };

    lastFrameTimeRef.current = performance.now();
    animationId = requestAnimationFrame(animate);

    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [isPlaying, frames, currentFrameIndex]);

  // Render current frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Get composite pixels for current frame
    const currentFrame = frames[currentFrameIndex];
    if (!currentFrame) return;

    const pixels = compositeLayers(currentFrame.layers);

    // Clear canvas
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw pixels
    for (let y = 0; y < CANVAS_HEIGHT; y++) {
      for (let x = 0; x < CANVAS_WIDTH; x++) {
        const pixel = pixelAt(pixels, x, y);
        if (isPixelEmpty(pixel)) {
          continue; // Skip black pixels (transparent)
        }

        ctx.fillStyle = `rgb(${pixel.r}, ${pixel.g}, ${pixel.b})`;
        ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
      }
    }
  }, [frames, currentFrameIndex, pixelSize]);

  // Reset to frame 0 when stopped
  useEffect(() => {
    if (!isPlaying) {
      setCurrentFrameIndex(0);
    }
  }, [isPlaying]);

  return (
    <div className="animation-player">
      <div ref={stageRef} className="animation-player-stage">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH * pixelSize}
          height={CANVAS_HEIGHT * pixelSize}
          className="animation-player-canvas"
        />
      </div>
      <div className="animation-player-info">
        Frame {currentFrameIndex + 1} / {frames.length}
      </div>
    </div>
  );
}
