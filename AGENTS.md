# AGENTS.md — Kỳ Co Beach 3D

Guidance for AI coding agents working in this repository. Read this before changing scene code.

## Project

An interactive real-time 3D scene of Kỳ Co Beach (Quy Nhơn, Bình Định, Vietnam) built with
**Three.js** and **Vite**. Vanilla JavaScript ES modules, no framework, no bundler plugins, no test
runner. The scene is fully procedural: geometry, materials, textures, and lighting are generated in
code. There are no external 3D models or image assets (only favicons and a Google Font).

- Live demo: https://ky-co-beach-3d.vercel.app/
- Package: `ky-co-beach-3d` (`private`, `"type": "module"`)
- Three.js `^0.172`, Vite `^6`

## Commands

```bash
npm install        # install deps
npm run dev        # Vite dev server (default http://localhost:5173)
npm run build      # production build into dist/
npm run preview    # serve the production build
```

There is **no lint, format, typecheck, or test script**. Verify changes with `npm run build`
(typechecking is unavailable — Vite/esbuild does not type-check). Do not add a framework or test
stack unless asked.

## Repository layout

```
index.html                 DOM/HUD shell, loads /src/main.js and /src/style.css
src/main.js                bootstrap: renderer, camera, composer, UI wiring, animation loop
src/style.css              HUD styling (no CSS preprocessor)
src/scene/terrain.js       analytic heightmap, heightmap DataTexture, terrain mesh
src/scene/water.js         Gerstner ocean shader, normal map, getWaterHeight
src/scene/rocks.js         procedural granite rocks/arch/boulders, triplanar PBR shader
src/scene/pier.js          Cầu Yến pier, wood/thatch/bamboo textures, gazebo + lanterns
src/scene/vegetation.js    palms, shrubs, pandanus, ferns, bougainvillea, frangipani
src/scene/props.js         boats, kayaks, umbrellas, beach hut/bar, point light
src/scene/fish.js          underwater species + shoreline creatures (schools/agents)
src/scene/atmosphere.js    sky dome, clouds, seagulls, lights/fog/time presets, ocean audio
src/utils/noise.js         deterministic value noise, FBM, ridged noise, seeded PRNG
```

## Architecture

`main.js` owns the app lifecycle and wires independent scene modules. Each `create*` module is
self-contained and returns a `THREE.Group` (plus material/update helpers when animated):

```js
const terrain = createTerrain();                    // mesh
const { group: vegGroup, updateVegetation } = createVegetation();
const { group: propsGroup, bulbMat, updateProps } = createProps();
const { group: fishGroup, updateFish } = createFish();
const { setTimeOfDay, updateAtmosphere } = createAtmosphere(scene, renderer, waterUniforms, emissiveMats);
```

Scene graph order in `init()`: terrain → rocks → water → pier → vegetation → props → fish → atmosphere.

- `createProps()` builds all static props plus `floatingBoats` (bobbing/rotation animation).
- `update*()` functions are called once per frame with elapsed time (`elapsed`) and sometimes `dt`.
- Atmosphere receives shared `waterUniforms` so water color/fog update with the time of day.
- `createAtmosphere` also returns `setTimeOfDay(preset)` consumed by the time buttons.

## Rendering / technical constraints

- Renderer: `PCFSoftShadowMap`, `ACESFilmicToneMapping`, exposure `1.05`, pixel ratio capped at 2.
- Post pipeline: `RenderPass → UnrealBloomPass(0.22, 0.42, 0.92) → OutputPass`, HalfFloat render
  target with 4x MSAA on WebGL2. Preserve the pipeline when changing bloom/exposure.
- One directional sun casts shadows (2048×2048, ortho ±115 m, bias `-0.0005`). Large terrain/world
  bounds should stay within that shadow frustum or add lighting accordingly.
- A **critical bumpmap patch** at the top of `main.js` replaces `ShaderChunk.bumpmap_pars_fragment`
  to avoid NaN/white bloom patches from zero-length bump vectors (thin pier rails). Do not remove it;
  if changing shaders, keep equivalent NaN guarding.
- Water uses a custom Gerstner shader. `getWaterHeight(x, z, time)` in `water.js` mirrors the
  vertex displacement so boats float in sync. Keep those wave definitions in sync if you edit waves.
- Terrain `y = 0` is mean sea level. `getTerrainHeight(x, z)` and `getShorelineZ(x)` are shared by
  terrain, rocks, vegetation, props, and fish; changing them changes placement everywhere.
- The camera is clamped above terrain (`groundY + 1.2`) each frame. Keep this when touching the loop.
- Camera presets live in `CAMERA_PRESETS` in `main.js` (pos/target pairs). Preset flights take
  1.35 s with cubic ease-in-out and are cancelled on any `controls` `start` event. The dock buttons
  drive these by `data-preset`.
- Lighting/time presets: `noon`, `afternoon`, `sunset` (`TIME_PRESETS` in atmosphere.js). UI button
  `data-time` values must match.

## Coding conventions

- ES modules, named exports, 2-space indent, single quotes, semicolons, ~100-col style. No type
  annotations. No new dependencies without asking; prefer Three.js built-ins + procedural Canvas/DataTextures.
- Placement must be deterministic where visual consistency matters: use `createRng(seed)` from
  `utils/noise.js` (default seed `1346`) instead of `Math.random` for scene placement. Note `fish.js`
  intentionally uses `Math.random` for per-load variety.
- Scene modules create geometry/materials at call time (no global mutable caches) and return plain
  objects; keep exports named (`createTerrain`, `createRocks`, `createWater`, `createPier`,
  `createVegetation`, `createProps`, `createFish`, `createAtmosphere`, `createOceanAudio`).
- Custom shader edits via `material.onBeforeCompile` must set a stable `customProgramCacheKey`.
  Inject varyings/uniforms carefully and keep shader chunks compatible with Three.js 0.172.
- Textures are generated with `THREE.CanvasTexture` (color space `SRGBColorSpace` for albedo) or
  `THREE.DataTexture` (water normal/heightmap). Set `needsUpdate`, wrap/filters, and color space
  explicitly. Procedural textures are tileable by design — preserve periodicity when editing.
- Performance: ~130+ rock meshes plus vegetation/props are individual draw calls; there is no
  instancing or LOD. Avoid adding many high-segment procedural meshes per frame; generate them once.
  Cap frame delta (`dt` is clamped to 0.05 s) and keep per-frame work proportional to visible objects.
- Do not add external image/model files or CDN dependencies at runtime unless requested.

## Areas and gotchas

- **Bar hut / vegetation exclusion:** `props.js` places the beach hut at `hutX = 4`,
  `hutZ = getShorelineZ(4) - 14.5`. `vegetation.js` defines matching constants
  (`BAR_HUT_X`, `BAR_HUT_Z`, `BAR_HUT_HALF_X = 6.35`, `BAR_HUT_HALF_Z = 5.15`) and skips palms,
  shrubs, pandanus, ferns, bougainvillea, and frangipani inside that footprint (roof overhang margin).
  If you move/rescale the hut, update both sides or vegetation will poke through the roof.
- `terrain.js` exports `TERRAIN_BOUNDS` (x −180..180, z −160..200) used by the water shader and
  heightmap texture; keep water plane coverage consistent with terrain.
- Rocks are placed by sampling minimum terrain height in a footprint so they are grounded; new rock
  placements should use `placeGroundedRock`/`getMinTerrainHeightInFootprint` rather than guessing y.
- The loading screen fades after the first frame via `requestAnimationFrame` + 300 ms timeout; don't
  block init with synchronous work if you can avoid it.
- `dist/` and `node_modules/` are ignored; build output is not committed.

## Verifying changes

```bash
npm run build          # must succeed
npm run preview        # optional: smoke-test the built scene in a browser
```

No automated tests exist. For visual/scene changes, build first, then run `npm run dev` or
`npm run preview` and inspect the affected view (use the dock viewpoints and all three time presets).
Check that: vegetation no longer intersects moved structures, boats sit on `getWaterHeight`, the
camera presets still frame the scene, and there are no console/shader errors (especially NaN bloom).