import * as THREE from 'three';
import { fbm2D, ridged2D, noise2D } from '../utils/noise.js';

export const TERRAIN_BOUNDS = {
  minX: -180,
  maxX: 180,
  minZ: -160,
  maxZ: 200,
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstepEdge(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Crescent shoreline Z coordinate for a given X.
 * Near x=0, shoreline is around z=-18; curves forward to +42 at the headlands.
 */
export function getShorelineZ(x) {
  const nx = clamp(x / 72, -1.5, 1.5);
  return -18 + 38 * (nx * nx) + noise2D(x * 0.04, 1.3) * 2.2;
}

/**
 * Analytical + noise heightmap for Kỳ Co Bay.
 * y = 0 is mean sea level.
 */
export function getTerrainHeight(x, z) {
  const shoreZ = getShorelineZ(x);
  // Positive distFromShore = inland, negative = toward sea
  const distInland = shoreZ - z;

  // Base beach & seabed profile
  let h = 0;
  if (distInland >= 0) {
    // Gentle sandy beach slope for first ~22m, then steeper coastal hill
    const beachSlope = Math.min(distInland, 22) * 0.14;
    const hillFactor = smoothstepEdge(18, 95, distInland);
    const hillNoise = fbm2D(x * 0.018 + 4.2, z * 0.018 - 2.1, 4) * 10 + 18;
    const ridge = ridged2D(x * 0.015 - 1.5, z * 0.015 + 3.0, 3) * 16;
    h = beachSlope + hillFactor * (hillNoise + ridge);
  } else {
    // Seabed gently sloping down into the bay
    const seaDist = -distInland;
    const shallowShelf = smoothstepEdge(0, 28, seaDist) * 2.4;
    const deepDrop = smoothstepEdge(22, 130, seaDist) * 12.5;
    const sandRipples = fbm2D(x * 0.06, z * 0.06, 2) * 0.25;
    h = -(shallowShelf + deepDrop) + sandRipples;
  }

  // Left Headland (Eo Gió style dramatic cliffs: x < -50)
  const leftMask = smoothstepEdge(-42, -78, x) * smoothstepEdge(88, 10, z);
  if (leftMask > 0.001) {
    const cliffNoise = ridged2D(x * 0.025 + 7.1, z * 0.025 + 1.4, 4);
    const detail = fbm2D(x * 0.06, z * 0.06, 3) * 3.5;
    const leftHeight = 14 + cliffNoise * 28 + detail;
    h = Math.max(h, leftMask * leftHeight - (1 - leftMask) * 2);
  }

  // Right Headland (Rocky promontory & cove: x > 50)
  const rightMask = smoothstepEdge(42, 76, x) * smoothstepEdge(78, 5, z);
  if (rightMask > 0.001) {
    const cliffNoise = ridged2D(x * 0.028 - 3.3, z * 0.028 + 5.2, 4);
    const detail = fbm2D(x * 0.065, z * 0.065, 3) * 3.0;
    const rightHeight = 11 + cliffNoise * 24 + detail;
    h = Math.max(h, rightMask * rightHeight - (1 - rightMask) * 2);
  }

  // Small submerged/emergent rocky reef on the outer left & right edges
  const rockReefR = Math.exp(-((x - 54) ** 2 / 140 + (z - 32) ** 2 / 140)) * 3.2;
  const rockReefL = Math.exp(-((x + 56) ** 2 / 160 + (z - 38) ** 2 / 160)) * 3.6;
  h += rockReefR + rockReefL;

  // Fine sand micro-undulation on beach
  if (h > -0.5 && h < 4.5 && Math.abs(x) < 62) {
    h += fbm2D(x * 0.12, z * 0.12, 2) * 0.14;
  }

  return h;
}

/**
 * Generates a DataTexture encoding terrain height so the water shader
 * can sample exact water depth at any world (x, z).
 */
export function createHeightmapTexture(size = 256) {
  const data = new Float32Array(size * size * 4);
  const { minX, maxX, minZ, maxZ } = TERRAIN_BOUNDS;

  for (let j = 0; j < size; j++) {
    const denom = size - 1;
    const v = denom !== 0 ? j / denom : 0;
    const z = minZ + v * (maxZ - minZ);
    for (let i = 0; i < size; i++) {
      const u = i / (size - 1);
      const x = minX + u * (maxX - minX);
      const h = getTerrainHeight(x, z);
      const idx = (j * size + i) * 4;
      data[idx] = h;
      data[idx + 1] = h;
      data[idx + 2] = h;
      data[idx + 3] = 1.0;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

// ---------------------------------------------------------------------------
// Seamless procedural texture generators (512x512 DataTextures with mipmaps)
// ---------------------------------------------------------------------------

function tileHash(ix, iy, period, seed = 0) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const h = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

function tileNoise(u, v, period, seed = 0) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const a = tileHash(ix, iy, period, seed);
  const b = tileHash(ix + 1, iy, period, seed);
  const c = tileHash(ix, iy + 1, period, seed);
  const d = tileHash(ix + 1, iy + 1, period, seed);

  const nx0 = a + (b - a) * sx;
  const nx1 = c + (d - c) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u, v, basePeriod, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let period = basePeriod;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, period, seed + o * 17.3);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function tileRidged(u, v, basePeriod, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let period = basePeriod;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1.0 - Math.abs(tileNoise(u, v, period, seed + o * 23.1) * 2.0 - 1.0);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function configureSeamlessTexture(tex, isSRGB = false) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalTextureFromHeight(heights, size, strength) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return configureSeamlessTexture(
    new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType),
    false
  );
}

/**
 * High-res procedural sand ripple & grain albedo + normal + roughness maps.
 */
function createSandMaps(size = 512) {
  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let j = 0; j < size; j++) {
    const v = j / size;
    for (let i = 0; i < size; i++) {
      const u = i / size;

      // Wind/wave-sculpted sand ripples + fine sparkling quartz grain
      const warp = tileFbm(u, v, 4, 3, 1.7) * 0.18;
      const ripplePhase = (v * 10.0 + warp * 4.5 + Math.sin(u * Math.PI * 2.0) * 0.25) * Math.PI * 2.0;
      const ripple = Math.pow(0.5 + 0.5 * Math.sin(ripplePhase), 1.45);
      const microGrain = tileNoise(u, v, 128, 11.3);
      const fineSpeck = tileNoise(u, v, 256, 29.7);

      const h = ripple * 0.58 + microGrain * 0.28 + fineSpeck * 0.14;
      heights[j * size + i] = h;

      // Subtle warm golden-ivory variation around neutral white so vertex color tint stays true
      const shade = 0.91 + ripple * 0.08 + (microGrain - 0.5) * 0.09 + (fineSpeck > 0.86 ? 0.06 : 0.0);
      const idx = (j * size + i) * 4;
      albedoData[idx] = clamp(Math.round(shade * 255), 0, 255);
      albedoData[idx + 1] = clamp(Math.round((shade - 0.015) * 255), 0, 255);
      albedoData[idx + 2] = clamp(Math.round((shade - 0.04) * 255), 0, 255);
      albedoData[idx + 3] = 255;

      // Roughness variation: quartz sparkles slightly smoother, troughs slightly rougher
      const rVal = clamp(0.84 + (0.5 - ripple) * 0.08 - (fineSpeck > 0.88 ? 0.14 : 0.0), 0.55, 0.96);
      const rByte = Math.round(rVal * 255);
      roughData[idx] = rByte;
      roughData[idx + 1] = rByte;
      roughData[idx + 2] = rByte;
      roughData[idx + 3] = 255;
    }
  }

  const albedoMap = configureSeamlessTexture(
    new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat, THREE.UnsignedByteType),
    true
  );
  const roughnessMap = configureSeamlessTexture(
    new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat, THREE.UnsignedByteType),
    false
  );
  const normalMap = buildNormalTextureFromHeight(heights, size, 3.2);

  return { albedoMap, normalMap, roughnessMap };
}

/**
 * High-res procedural stratified granite rock albedo + normal maps.
 */
function createGraniteMaps(size = 512) {
  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);

  for (let j = 0; j < size; j++) {
    const v = j / size;
    for (let i = 0; i < size; i++) {
      const u = i / size;

      // Warped horizontal strata + angular fracture crevices + crystalline mineral flecks
      const strataWarp = tileFbm(u, v, 4, 3, 41.2) * 0.35;
      const strata = 0.5 + 0.5 * Math.sin((v * 8.0 + strataWarp * 3.0) * Math.PI * 2.0);
      const strataStep = Math.pow(strata, 0.75);

      const cracks = tileRidged(u, v, 6, 4, 53.9);
      const crevice = smoothstepEdge(0.55, 0.92, cracks);
      const crystal = tileNoise(u, v, 128, 71.4);
      const mica = tileNoise(u, v, 192, 89.1);

      const h = strataStep * 0.45 + (1.0 - crevice) * 0.4 + crystal * 0.15;
      heights[j * size + i] = h;

      // Rich granite mineral palette (warm feldspar, quartz veins, dark biotite crevices)
      let r = 0.76 + strataStep * 0.16 - crevice * 0.34;
      let g = 0.72 + strataStep * 0.14 - crevice * 0.33;
      let b = 0.67 + strataStep * 0.12 - crevice * 0.31;

      if (crystal > 0.8) {
        r += 0.11;
        g += 0.1;
        b += 0.08;
      } else if (mica < 0.22) {
        r -= 0.12;
        g -= 0.12;
        b -= 0.11;
      }

      const idx = (j * size + i) * 4;
      albedoData[idx] = clamp(Math.round(r * 255), 0, 255);
      albedoData[idx + 1] = clamp(Math.round(g * 255), 0, 255);
      albedoData[idx + 2] = clamp(Math.round(b * 255), 0, 255);
      albedoData[idx + 3] = 255;
    }
  }

  const albedoMap = configureSeamlessTexture(
    new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat, THREE.UnsignedByteType),
    true
  );
  const normalMap = buildNormalTextureFromHeight(heights, size, 5.2);

  return { albedoMap, normalMap };
}

/**
 * High-res procedural tropical hillside grass & coastal soil albedo + normal maps.
 */
function createGrassSoilMaps(size = 512) {
  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);

  for (let j = 0; j < size; j++) {
    const v = j / size;
    for (let i = 0; i < size; i++) {
      const u = i / size;

      const soilPatch = tileFbm(u, v, 6, 3, 101.5);
      const grassCluster = tileFbm(u, v, 24, 3, 117.2);
      const blades = tileNoise(u, v, 144, 131.8);

      const grassDensity = smoothstepEdge(0.28, 0.62, soilPatch * 0.55 + grassCluster * 0.45);
      const h = grassDensity * (0.45 + blades * 0.55) + (1.0 - grassDensity) * soilPatch * 0.35;
      heights[j * size + i] = h;

      // Blend warm tropical soil humus with lush summer foliage
      const soilR = 0.58 + soilPatch * 0.14;
      const soilG = 0.43 + soilPatch * 0.11;
      const soilB = 0.29 + soilPatch * 0.08;

      const grassR = 0.66 + blades * 0.24;
      const grassG = 0.88 + blades * 0.16;
      const grassB = 0.56 + blades * 0.16;

      const r = soilR + (grassR - soilR) * grassDensity;
      const g = soilG + (grassG - soilG) * grassDensity;
      const b = soilB + (grassB - soilB) * grassDensity;

      const idx = (j * size + i) * 4;
      albedoData[idx] = clamp(Math.round(r * 255), 0, 255);
      albedoData[idx + 1] = clamp(Math.round(g * 255), 0, 255);
      albedoData[idx + 2] = clamp(Math.round(b * 255), 0, 255);
      albedoData[idx + 3] = 255;
    }
  }

  const albedoMap = configureSeamlessTexture(
    new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat, THREE.UnsignedByteType),
    true
  );
  const normalMap = buildNormalTextureFromHeight(heights, size, 4.0);

  return { albedoMap, normalMap };
}

/**
 * Builds the terrain mesh with multi-biome procedural detail maps,
 * triplanar granite cliff projection, and a glossy wet-sand shoreline band.
 */
export function createTerrain() {
  const width = TERRAIN_BOUNDS.maxX - TERRAIN_BOUNDS.minX;
  const depth = TERRAIN_BOUNDS.maxZ - TERRAIN_BOUNDS.minZ;
  const segX = 220;
  const segZ = 220;

  const geometry = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const offsetX = (TERRAIN_BOUNDS.minX + TERRAIN_BOUNDS.maxX) * 0.5;
  const offsetZ = (TERRAIN_BOUNDS.minZ + TERRAIN_BOUNDS.maxZ) * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offsetX;
    const z = pos.getZ(i) + offsetZ;
    const y = getTerrainHeight(x, z);
    pos.setXYZ(i, x, y, z);
  }

  geometry.computeVertexNormals();

  // Compute slope- and height-based vertex colors as macro biome base
  const normals = geometry.attributes.normal;
  const colors = new Float32Array(pos.count * 3);

  const cDeepSand = new THREE.Color('#d8c79c');
  const cWetSand = new THREE.Color('#cbb183');
  const cDrySand = new THREE.Color('#f7e8c6');
  const cGrass = new THREE.Color('#3b7a3e');
  const cLushHill = new THREE.Color('#25592f');
  const cGranite = new THREE.Color('#7a7066');
  const cDarkRock = new THREE.Color('#4b443e');
  const temp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = normals.getY(i); // 1.0 = flat, 0.0 = vertical cliff
    const n = fbm2D(x * 0.08, z * 0.08, 2) * 0.5 + 0.5;

    if (y < -0.25) {
      // Seabed sand with subtle darker reef patches
      temp.copy(cDeepSand).lerp(cWetSand, n * 0.55);
    } else if (y < 0.85) {
      // Wet shoreline sand
      const t = smoothstepEdge(-0.25, 0.85, y);
      temp.copy(cWetSand).lerp(cDrySand, t);
    } else {
      // Smoothly blend dry sand -> lush coastal grass -> granite cliffs
      const grassMix = cGrass.clone().lerp(cLushHill, n);
      const rockColor = cGranite.clone().lerp(cDarkRock, n * 0.75);
      const rockiness = smoothstepEdge(0.86, 0.50, ny);
      const hillColor = grassMix.lerp(rockColor, rockiness);

      // Smooth sand-to-hill transition between y=2.6 and y=7.2 inside the bay
      const bayMask = 1.0 - smoothstepEdge(46, 68, Math.abs(x));
      const sandWeight = (1.0 - smoothstepEdge(2.4, 7.0, y)) * (1.0 - smoothstepEdge(0.82, 0.65, ny)) * bayMask;
      const drySandVar = cDrySand.clone().offsetHSL(0, 0, (n - 0.5) * 0.035);
      temp.copy(hillColor).lerp(drySandVar, sandWeight);
    }

    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const sandMaps = createSandMaps(512);
  const graniteMaps = createGraniteMaps(512);
  const grassMaps = createGrassSoilMaps(512);

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.03,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSandMap = { value: sandMaps.albedoMap };
    shader.uniforms.uSandNormal = { value: sandMaps.normalMap };
    shader.uniforms.uSandRough = { value: sandMaps.roughnessMap };
    shader.uniforms.uRockMap = { value: graniteMaps.albedoMap };
    shader.uniforms.uRockNormal = { value: graniteMaps.normalMap };
    shader.uniforms.uGrassMap = { value: grassMaps.albedoMap };
    shader.uniforms.uGrassNormal = { value: grassMaps.normalMap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uSandMap;
        uniform sampler2D uSandNormal;
        uniform sampler2D uSandRough;
        uniform sampler2D uRockMap;
        uniform sampler2D uRockNormal;
        uniform sampler2D uGrassMap;
        uniform sampler2D uGrassNormal;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;

        vec4 sampleTriplanar(sampler2D tex, vec3 pos, vec3 blend, float scale) {
          vec4 cx = texture2D(tex, pos.zy * scale);
          vec4 cy = texture2D(tex, pos.xz * scale);
          vec4 cz = texture2D(tex, pos.xy * scale);
          return cx * blend.x + cy * blend.y + cz * blend.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wPos = vTerrainWorldPos;
        vec3 wNorm = normalize(vTerrainWorldNormal);
        vec3 triBlend = pow(abs(wNorm), vec3(4.0));
        triBlend /= max(dot(triBlend, vec3(1.0)), 0.0001);

        // Biome weights per-fragment for crisp shoreline & cliff transitions
        float bayMask = 1.0 - smoothstep(46.0, 68.0, abs(wPos.x));
        float rockWeight = smoothstep(0.84, 0.50, wNorm.y);
        float sandBase = (1.0 - smoothstep(2.2, 7.0, wPos.y)) * bayMask;
        float lowShoreSand = 1.0 - smoothstep(0.5, 1.6, wPos.y);
        float sandWeight = clamp(max(sandBase, lowShoreSand) * (1.0 - rockWeight * 0.9), 0.0, 1.0);
        float grassWeight = clamp((1.0 - sandWeight) * (1.0 - rockWeight), 0.0, 1.0);

        // Sample multi-scale procedural detail maps
        vec3 sandDetail = mix(
          texture2D(uSandMap, wPos.xz * 0.19).rgb,
          texture2D(uSandMap, wPos.xz * 0.62).rgb,
          0.42
        );
        vec3 grassDetail = mix(
          texture2D(uGrassMap, wPos.xz * 0.14).rgb,
          texture2D(uGrassMap, wPos.xz * 0.45).rgb,
          0.4
        );
        vec3 rockDetail = sampleTriplanar(uRockMap, wPos, triBlend, 0.085).rgb;

        vec3 detailTint = sandDetail * sandWeight + grassDetail * grassWeight + rockDetail * rockWeight;
        diffuseColor.rgb *= mix(vec3(1.0), detailTint * 1.08, 0.72);

        // Wet-sand shoreline band (y = 0..0.8m) with organic ripple edge
        float shoreNoise = (sandDetail.r - 0.9) * 1.2;
        float wetBand = (1.0 - smoothstep(-0.05, 0.85, wPos.y + shoreNoise * 0.18)) * sandWeight;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.68, 0.62, 0.55), wetBand * 0.82);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float sandGrainRough = texture2D(uSandRough, vTerrainWorldPos.xz * 0.32).g;
        float drySandR = mix(0.76, 0.94, sandGrainRough);
        float wetSandR = 0.11;
        float sandR = mix(drySandR, wetSandR, wetBand);
        float grassR = 0.91;
        float rockR = 0.84;
        roughnessFactor = sandR * sandWeight + grassR * grassWeight + rockR * rockWeight;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 sandN = texture2D(uSandNormal, vTerrainWorldPos.xz * 0.24).xyz * 2.0 - 1.0;
        vec3 grassN = texture2D(uGrassNormal, vTerrainWorldPos.xz * 0.18).xyz * 2.0 - 1.0;
        vec3 rockN = sampleTriplanar(uRockNormal, vTerrainWorldPos, triBlend, 0.09).xyz * 2.0 - 1.0;

        // Dampen sand ripples slightly in the wettest swash zone
        sandN.xy *= mix(0.65, 0.25, wetBand);
        grassN.xy *= 0.6;
        rockN.xy *= 0.95;

        vec3 localPerturb = sandN * sandWeight + grassN * grassWeight + rockN * rockWeight;
        vec3 worldPerturb = vec3(localPerturb.x, 0.0, localPerturb.y);
        vec3 viewPerturb = (viewMatrix * vec4(worldPerturb, 0.0)).xyz;
        normal = normalize(normal + viewPerturb * 0.42);`
      );
  };

  material.customProgramCacheKey = () => 'kyco-terrain-pbr-v2';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
