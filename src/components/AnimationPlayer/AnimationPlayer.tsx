import { useEffect, useRef, useState } from "react";
import type { Frame, RGB } from "@/types/lightmoji";
import { compositeLayers } from "@/utils/lightmoji";
import "./AnimationPlayer.css";

interface AnimationPlayerProps {
  frames: Frame[];
  isPlaying: boolean;
  onFrameChange?: (frameIndex: number) => void;
  pixelSize?: number;
}

const CANVAS_WIDTH = 60;
const CANVAS_HEIGHT = 26;

export function AnimationPlayer({
  frames,
  isPlaying,
  onFrameChange,
  pixelSize = 8,
}: AnimationPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const animationFrameRef = useRef<number>();
  const lastFrameTimeRef = useRef<number>(0);

  // Animation loop
  useEffect(() => {
    if (!isPlaying || frames.length === 0) {
      return;
    }

    let animationId: number;

    const animate = (timestamp: number) => {
      const currentFrame = frames[currentFrameIndex];
      const elapsed = timestamp - lastFrameTimeRef.current;

      // Check if it's time to move to next frame
      if (elapsed >= currentFrame.duration) {
        const nextIndex = (currentFrameIndex + 1) % frames.length;
        setCurrentFrameIndex(nextIndex);
        onFrameChange?.(nextIndex);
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
  }, [isPlaying, frames, currentFrameIndex, onFrameChange]);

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
        const pixel = pixels[y][x];
        if (pixel.r === 0 && pixel.g === 0 && pixel.b === 0) {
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
      onFrameChange?.(0);
    }
  }, [isPlaying, onFrameChange]);

  return (
    <div className="animation-player">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH * pixelSize}
        height={CANVAS_HEIGHT * pixelSize}
        className="animation-player-canvas"
      />
      <div className="animation-player-info">
        Frame {currentFrameIndex + 1} / {frames.length}
      </div>
    </div>
  );
}
