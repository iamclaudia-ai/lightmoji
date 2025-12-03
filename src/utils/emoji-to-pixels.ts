import type { RGB } from "@/types/lightmoji";

const CANVAS_WIDTH = 60;
const CANVAS_HEIGHT = 26;

/**
 * Renders an emoji to a pixel grid
 * @param emoji - The emoji character(s) to render
 * @param maxWidth - Maximum width in pixels (default: 60)
 * @param maxHeight - Maximum height in pixels (default: 26)
 * @returns 2D array of RGB values representing the emoji
 */
export function emojiToPixels(
  emoji: string,
  maxWidth = CANVAS_WIDTH,
  maxHeight = CANVAS_HEIGHT,
): RGB[][] {
  // Create offscreen canvas for rendering
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  // Set canvas size to our pixel grid
  canvas.width = maxWidth;
  canvas.height = maxHeight;

  // Clear canvas with transparent background
  ctx.clearRect(0, 0, maxWidth, maxHeight);

  // Use a larger initial font size and scale down to fit
  // This helps emojis render better at low resolution
  let fontSize = Math.min(maxWidth, maxHeight) * 0.9; // Start at 90% of smaller dimension
  ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", Arial`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let metrics = ctx.measureText(emoji);

  // Adjust font size to fit both width and height
  while (
    (metrics.width > maxWidth * 0.95 || fontSize > maxHeight * 0.95) &&
    fontSize > 1
  ) {
    fontSize -= 0.5;
    ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", Arial`;
    metrics = ctx.measureText(emoji);
  }

  // Center the emoji perfectly
  const x = maxWidth / 2;
  const y = maxHeight / 2;

  // Draw emoji
  ctx.fillText(emoji, x, y);

  // Get pixel data
  const imageData = ctx.getImageData(0, 0, maxWidth, maxHeight);
  const pixels: RGB[][] = [];

  // Convert to RGB grid
  for (let row = 0; row < maxHeight; row++) {
    const pixelRow: RGB[] = [];
    for (let col = 0; col < maxWidth; col++) {
      const i = (row * maxWidth + col) * 4;
      const r = imageData.data[i];
      const g = imageData.data[i + 1];
      const b = imageData.data[i + 2];
      const a = imageData.data[i + 3];

      // If alpha is very low, treat as transparent (black)
      if (a < 10) {
        pixelRow.push({ r: 0, g: 0, b: 0 });
      } else {
        pixelRow.push({ r, g, b });
      }
    }
    pixels.push(pixelRow);
  }

  return pixels;
}

/**
 * Renders an emoji with a specific color
 * @param emoji - The emoji to render
 * @param color - RGB color to apply (replaces non-black pixels)
 * @param maxWidth - Maximum width in pixels
 * @param maxHeight - Maximum height in pixels
 * @returns 2D array of RGB values
 */
export function emojiToPixelsWithColor(
  emoji: string,
  color: RGB,
  maxWidth = CANVAS_WIDTH,
  maxHeight = CANVAS_HEIGHT,
): RGB[][] {
  const pixels = emojiToPixels(emoji, maxWidth, maxHeight);

  // Replace non-black pixels with the specified color
  return pixels.map((row) =>
    row.map((pixel) => {
      // If pixel is not black (has some color), replace with target color
      if (pixel.r > 10 || pixel.g > 10 || pixel.b > 10) {
        return { ...color };
      }
      return pixel;
    }),
  );
}

/**
 * Common emojis organized by category
 */
export const EMOJI_CATEGORIES = {
  Hearts: ["❤️", "💜", "💙", "💚", "💛", "🧡", "💖", "💕", "💗", "💓"],
  Faces: ["😀", "😃", "😄", "😁", "😊", "😍", "🥰", "😎", "🤩", "😜"],
  Symbols: ["✨", "⭐", "🌟", "💫", "⚡", "🔥", "💥", "✅", "❌", "❓"],
  Arrows: ["⬆️", "⬇️", "⬅️", "➡️", "↗️", "↘️", "↙️", "↖️", "🔄", "🔃"],
  Shapes: ["🔴", "🟠", "🟡", "🟢", "🔵", "🟣", "⚫", "⚪", "🟤", "⭕"],
  Weather: ["☀️", "🌙", "⭐", "⛅", "⛈️", "🌈", "❄️", "💧", "💨", "🌊"],
  Animals: ["🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯"],
  Music: ["🎵", "🎶", "🎤", "🎧", "🎸", "🎹", "🎺", "🎻", "🥁", "🎼"],
  Sports: ["⚽", "🏀", "🏈", "⚾", "🎾", "🏐", "🏉", "🎱", "🏓", "🏸"],
  Food: ["🍕", "🍔", "🍟", "🌭", "🍿", "🧁", "🍰", "🎂", "🍪", "🍩"],
  Celebrations: ["🎉", "🎊", "🎈", "🎁", "🏆", "🥇", "🎯", "🎪", "🎭", "🎨"],
  Tech: ["💻", "📱", "⌨️", "🖱️", "🖥️", "💾", "💿", "📀", "🎮", "🕹️"],
} as const;
