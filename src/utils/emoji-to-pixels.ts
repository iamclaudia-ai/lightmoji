import type { RGB } from "@/types/lightmoji";

const CANVAS_WIDTH = 60;
const CANVAS_HEIGHT = 26;

/**
 * Renders an emoji to a pixel grid
 * Note: Uses a workaround for color emoji support by rendering to a temporary DOM element
 * @param emoji - The emoji character(s) to render
 * @param maxWidth - Maximum width in pixels (default: 60)
 * @param maxHeight - Maximum height in pixels (default: 26)
 * @returns Promise resolving to 2D array of RGB values representing the emoji
 */
export async function emojiToPixels(
  emoji: string,
  maxWidth = CANVAS_WIDTH,
  maxHeight = CANVAS_HEIGHT,
): Promise<RGB[][]> {
  // Render at higher resolution for better quality
  const scale = 4;
  const largeWidth = maxWidth * scale;
  const largeHeight = maxHeight * scale;

  // Create a temporary div to render the emoji
  const tempDiv = document.createElement("div");
  tempDiv.style.position = "absolute";
  tempDiv.style.left = "-9999px";
  tempDiv.style.width = `${largeWidth}px`;
  tempDiv.style.height = `${largeHeight}px`;
  tempDiv.style.display = "flex";
  tempDiv.style.alignItems = "center";
  tempDiv.style.justifyContent = "center";
  tempDiv.style.fontSize = `${Math.min(largeWidth, largeHeight) * 0.8}px`;
  tempDiv.style.fontFamily =
    "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
  tempDiv.style.lineHeight = "1";
  tempDiv.textContent = emoji;
  document.body.appendChild(tempDiv);

  // Use html2canvas-like approach: convert to canvas via foreignObject
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  if (!ctx) {
    document.body.removeChild(tempDiv);
    throw new Error("Failed to get canvas context");
  }

  canvas.width = largeWidth;
  canvas.height = largeHeight;

  // Create SVG with foreignObject containing the emoji
  const data = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${largeWidth}" height="${largeHeight}">
      <foreignObject width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml" style="
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          height: 100%;
          font-size: ${Math.min(largeWidth, largeHeight) * 0.8}px;
          font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
          line-height: 1;
        ">
          ${emoji}
        </div>
      </foreignObject>
    </svg>
  `;

  const img = new Image();
  const svgBlob = new Blob([data], { type: "image/svg+xml;charset=utf-8" });

  return new Promise<RGB[][]>((resolve, reject) => {
    // Create a data URL instead of blob URL to avoid CORS issues
    const reader = new FileReader();
    reader.onload = (e) => {
      if (!e.target?.result) {
        document.body.removeChild(tempDiv);
        reject(new Error("Failed to read SVG data"));
        return;
      }

      img.onload = () => {
        try {
          // Draw the image to canvas
          ctx.drawImage(img, 0, 0);

          // Get pixel data
          const largeImageData = ctx.getImageData(
            0,
            0,
            largeWidth,
            largeHeight,
          );

          // Downsample to target resolution
          const pixels: RGB[][] = [];

          for (let row = 0; row < maxHeight; row++) {
            const pixelRow: RGB[] = [];

            for (let col = 0; col < maxWidth; col++) {
              // Average pixels in the scale x scale block
              let r = 0;
              let g = 0;
              let b = 0;
              let a = 0;
              const samples = scale * scale;

              for (let dy = 0; dy < scale; dy++) {
                for (let dx = 0; dx < scale; dx++) {
                  const srcY = row * scale + dy;
                  const srcX = col * scale + dx;
                  const i = (srcY * largeWidth + srcX) * 4;

                  const data = largeImageData.data;
                  r += data[i] ?? 0;
                  g += data[i + 1] ?? 0;
                  b += data[i + 2] ?? 0;
                  a += data[i + 3] ?? 0;
                }
              }

              // Average the values
              r = Math.round(r / samples);
              g = Math.round(g / samples);
              b = Math.round(b / samples);
              a = Math.round(a / samples);

              // If mostly transparent, use black
              if (a < 10) {
                pixelRow.push({ r: 0, g: 0, b: 0 });
              } else {
                pixelRow.push({ r, g, b });
              }
            }

            pixels.push(pixelRow);
          }

          document.body.removeChild(tempDiv);
          resolve(pixels);
        } catch (error) {
          document.body.removeChild(tempDiv);
          reject(error);
        }
      };

      img.onerror = () => {
        document.body.removeChild(tempDiv);
        reject(new Error("Failed to load emoji image"));
      };

      img.src = e.target.result as string;
    };

    reader.onerror = () => {
      document.body.removeChild(tempDiv);
      reject(new Error("Failed to read SVG blob"));
    };

    reader.readAsDataURL(svgBlob);
  });
}

/**
 * Renders an emoji with a specific color (monochrome mode)
 * @param emoji - The emoji to render
 * @param color - RGB color to apply (replaces non-black pixels)
 * @param maxWidth - Maximum width in pixels
 * @param maxHeight - Maximum height in pixels
 * @returns Promise resolving to 2D array of RGB values
 */
export async function emojiToPixelsWithColor(
  emoji: string,
  color: RGB,
  maxWidth = CANVAS_WIDTH,
  maxHeight = CANVAS_HEIGHT,
): Promise<RGB[][]> {
  const pixels = await emojiToPixels(emoji, maxWidth, maxHeight);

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
