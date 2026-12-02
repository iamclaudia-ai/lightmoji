# lightmoji

A pixel art studio for Govee curtain lights (60×26 RGB LEDs): layers, frames, an animation preview, and GIF
export. Runs at http://localhost:6026 with `bun run dev` (see README.md → Run it).

## Stack

- **Bun** for everything: runtime, package manager (`bun install`, `bun run <script>`), bundler, and server.
  It loads `.env` by itself. No Node, npm, Vite or webpack.
- **Server** (`src/index.ts`): `Bun.serve` on `PORT` (default 6026). HTML imports serve the React app with
  HMR; `/api/*` goes to a small Hono app (`src/api/index.ts`, only `/api/health` today).
- **Frontend**: React 19 + React Router (`src/AppRoutes.tsx`, one route: the studio), plain CSS per component,
  Tailwind 4 through `bun-plugin-tailwind` (`bunfig.toml`).
- **No backend storage**: the studio keeps its state in localStorage (`lightmoji-studio-state`).
- **Logging**: pino via `src/lib/logger.ts` (`LOG_LEVEL`, pretty in development).

## Code map

- `src/pages/LightmojiStudio.tsx`: all studio state and handlers (frames, layers, tools, save/load)
- `src/components/`: `PixelCanvas` (editing), `AnimationPlayer` (preview), `LayersPanel`, `EmojiPicker`
- `src/types/lightmoji.ts`: `RGB`, `Layer`, `Frame`, `Tool`, `CANVAS_WIDTH`/`CANVAS_HEIGHT`
- `src/utils/lightmoji.ts`: grid helpers, `compositeLayers`, `paintLayerCells`, `lineCells` (stroke
  interpolation), `duplicateFrame`, `frameIndexAfterDelete`, `pixelAt`
- `src/utils/gif-encoder.ts`: `framesToGIF` (gifenc), `downloadGIF`
- `src/utils/emoji-to-pixels.ts`, `src/utils/layer-transform.ts`

## Data model

- A `Frame` has `layers` (bottom to top) and a `duration` in ms. A `Layer` has a 26×60 `pixels` grid plus
  `offsetX`/`offsetY`: nudging changes the offset, never the pixels. Painting maps a canvas cell back into
  the layer's grid (`paintLayerCells`: `x - offsetX`), and skips cells the nudged grid can't hold.
- Black (`0,0,0`) means empty: compositing skips it, and it's "off" on the LEDs.
- `duplicateFrame` keeps layer ids (the same layer, one frame later), so the selected layer survives a
  duplicate. Layer ids are unique within a frame, not across frames.
- `tsconfig` has `noUncheckedIndexedAccess`: read grid cells with `pixelAt(grid, x, y)`.

## Checks

```bash
bun run typecheck   # tsgo (TypeScript 7)
bunx biome check    # lint + format (bun run check writes fixes)
bun run test        # vitest, node environment
bun run build       # production bundle into dist/
```

A husky pre-commit hook runs biome on staged files.
