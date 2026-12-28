# Kỳ Co Beach — 3D Summer Scene

An interactive, real-time 3D rendering of **Kỳ Co Beach** (Quy Nhơn, Bình Định, Vietnam) built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/). Explore a turquoise bay, sandy shore, rock arches, pier, coconut palms, and traditional round boats (thuyền thúng) under a summer sky.

## Live Demo

Try it in your browser: **https://ky-co-beach-3d.vercel.app/**
## Features

- Procedural terrain with heightmap and shoreline
- Gerstner-wave ocean surface with reflections
- Rock formations and a natural rock arch
- Wooden pier (Cầu Yến) with lanterns
- Vegetation: coconut palms, shrubs, grass
- Props: thuyền thúng boats, umbrellas, beach items
- Daytime lighting presets (Bright Noon, Golden 4 PM, Sunset Glow)
- Camera viewpoints: panoramic bay, pier, palms & sand, rock arch, boats
- Toggleable ocean-wave audio, auto-orbit, and HUD visibility
- Post-processing: ACES tone mapping, bloom, MSAA

## Tech Stack

- Three.js ^0.172
- Vite ^6
- Vanilla JavaScript (ES modules)

## Getting Started

```bash
npm install
npm run dev
```

Then open the local dev URL printed by Vite (default `http://localhost:5173`).

Build for production:

```bash
npm run build
npm run preview
```

## Controls

- Drag — orbit camera
- Scroll — zoom
- Right-drag — pan
- Use the dock to switch viewpoints and lighting
- Toggle buttons: Waves (audio), Auto-Orbit, Hide/Show UI

## Coordinates

Kỳ Co Beach — 13°46′N, 109°17′E, Quy Nhơn City, Vietnam.

## License

MIT
