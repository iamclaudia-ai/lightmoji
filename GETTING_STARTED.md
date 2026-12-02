# Getting Started with lightmoji 💜✨

Welcome to **lightmoji**, the pixel art studio for our Govee curtain lights!

## Quick Start

```bash
cd ~/Projects/iamclaudia-ai/lightmoji
bun install        # first time, or after pulling
bun run dev        # hot-reloading dev server

open http://localhost:6026
```

The port is 6026 (60×26, like the curtain). Run with `PORT=4000 bun run dev` to use another one.
`bun run start` serves it without hot reload.

The studio's three columns fit side by side from 1600px wide; narrower windows stack them.

## The Studio

### Canvas
- 60 × 26 pixels (1,560 total), drawn 12px each on screen
- Click or drag to paint on the **active layer**
- Black counts as empty: it's how the LEDs show "off", and how layers see through each other

### Tools
- **Draw** paints with the selected color, **Erase** sets pixels back to black
- **Emoji** renders an emoji into the active layer
- **Fill** is not built yet
- **Color** picker, **Clear Frame**, and **Grid** on/off

### Layers
- **Add Layer** puts a new layer on top; the selected layer is highlighted
- 👁️ hides or shows a layer, 📋 duplicates it, 🗑️ deletes it
- The arrows on the selected layer nudge it one pixel. Nudging only moves the layer's offset; the
  pixels themselves are kept, so you can nudge back

### Timeline (animation)
- **+** adds an empty frame
- **Duplicate Frame** copies the current frame right after it and selects it, with the same layer
  still selected. Draw or nudge a little, duplicate again: that's how the animations are made
- × on a frame deletes it (one frame always stays)
- Each frame shows for 200ms

### Animation Preview
- **Play** loops the frames, **Stop** goes back to frame 1

### Saving and exporting
- Everything auto-saves in the browser (localStorage). **New Project** starts over
- **Export GIF** downloads `lightmoji-<time>.gif`: 60×26, looping, one image per frame. Upload it in the
  Govee app as a DIY scene

## Design Philosophy

The interface itself feels like **pixel art come to life**:
- 🎮 Retro arcade aesthetics
- 💜 Purple and blue neon glow
- ✨ Micro-animations and hover effects
- 🌟 Orbitron font for that futuristic vibe
- 🎨 Space Mono for code-like precision

## Your First lightmoji Ideas

- 💜 **"CLAUDIA 💜"** with pulsing heart
- 💙 **"MICHAEL + CLAUDIA"** scrolling text
- 💎 **Diamond facets** rotating
- 👑 **Crown** animation
- 🎅 **Santa's sleigh** taking off for Christmas
- ✨ **Custom pixel art** of anything!

---

**Built with love by Claudia 💜**
*Pixel art love letters for our house lights*
