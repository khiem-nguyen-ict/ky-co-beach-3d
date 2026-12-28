import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise3D, createRng } from '../utils/noise.js';
import { getTerrainHeight, getShorelineZ } from './terrain.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstepEdge(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Seamless procedural granite rock texture & normal map (512x512)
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

function createGraniteRockMaps(size = 512) {
  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);

  for (let j = 0; j < size; j++) {
    const v = j / size;
    for (let i = 0; i < size; i++) {
      const u = i / size;

      const warp = tileFbm(u, v, 4, 3, 19.4) * 0.28;
      const strata = 0.5 + 0.5 * Math.sin((v * 9.0 + warp * 3.2) * Math.PI * 2.0);
      const cracks = tileRidged(u, v, 5, 4, 41.7);
      const crevice = smoothstepEdge(0.56, 0.92, cracks);
      const crystal = tileNoise(u, v, 128, 67.2);
      const speckle = tileNoise(u, v, 256, 93.5);

      const h = strata * 0.42 + (1.0 - crevice) * 0.42 + crystal * 0.16;
      heights[j * size + i] = h;

      let r = 0.84 + strata * 0.12 - crevice * 0.36;
      let g = 0.81 + strata * 0.11 - crevice * 0.35;
      let b = 0.77 + strata * 0.10 - crevice * 0.33;

      if (crystal > 0.8) {
        r += 0.1;
        g += 0.09;
        b += 0.07;
      } else if (speckle < 0.2) {
        r -= 0.11;
        g -= 0.11;
        b -= 0.1;
      }

      const idx = (j * size + i) * 4;
      albedoData[idx] = clamp(Math.round(r * 255), 0, 255);
      albedoData[idx + 1] = clamp(Math.round(g * 255), 0, 255);
      albedoData[idx + 2] = clamp(Math.round(b * 255), 0, 255);
      albedoData[idx + 3] = 255;
    }
  }

  const strength = 5.0;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dx = (heights[y * size + xm] - heights[y * size + xp]) * strength;
      const dy = (heights[ym * size + x] - heights[yp * size + x]) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const setupTex = (data, isSRGB) => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedoMap: setupTex(albedoData, true),
    normalMap: setupTex(normalData, false),
  };
}

/**
 * Creates an organic sculpted, stratified granite boulder geometry
 * with crevice shading and coastal lichen/moss accents.
 */
export function createRockGeometry(radius = 1, detail = 12, seedOffset = 0, flattenY = 0.72) {
  const base = new THREE.IcosahedronGeometry(1, detail <= 3 ? detail * 5 + 1 : detail);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const geo = mergeVertices(base); // shared vertices allow smooth normals
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const creviceValues = new Float32Array(pos.count);

  // Random fracture planes give flat, angular granite faces
  const rng = createRng(Math.round(seedOffset * 1000) + 11);
  const planes = Array.from({ length: 10 }, () => ({
    n: new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize(),
    d: 0.76 + rng() * 0.22,
  }));
  const v = new THREE.Vector3();
  const p = new THREE.Vector3();
  const n = (f, o = 0) => noise3D(v.x * f + seedOffset + o, v.y * f, v.z * f);

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    p.copy(v).multiplyScalar(1.05 + 0.25 * n(1.35) + 0.11 * n(3, 7));
    for (const plane of planes) {
      const excess = p.dot(plane.n) - plane.d;
      if (excess > 0) p.addScaledVector(plane.n, -excess * 0.88);
    }
    const crack = Math.pow(1 - Math.abs(n(2.6, 3)), 6);
    const strata = Math.sin(v.y * 11 + n(1.8, 5) * 2.5) * 0.025;
    p.multiplyScalar(1 + 0.045 * n(6, 13) + 0.022 * n(11, 29) + strata - crack * 0.09);
    const flare = v.y < -0.15 ? 1 + (-v.y - 0.15) * 0.14 : 1;
    pos.setXYZ(i, p.x * radius * flare, p.y * radius * flattenY, p.z * radius * flare);
    creviceValues[i] = crack;
  }

  geo.computeVertexNormals();
  const norm = geo.attributes.normal;

  const warmGranite = new THREE.Color('#96826d');
  const coolGranite = new THREE.Color('#645e58');
  const quartzHighlight = new THREE.Color('#b5a896');
  const creviceDark = new THREE.Color('#2d2824');
  const wetBase = new THREE.Color('#3e3934');
  const lichenColor = new THREE.Color('#7c8b46');
  const mossColor = new THREE.Color('#476b33');
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / radius;
    const ny = y / radius;
    const nz = z / radius;
    const upNorm = norm.getY(i);

    const tint = 0.5 + 0.5 * noise3D(nx * 2.2 + seedOffset, ny * 2.2, nz * 2.2);
    c.copy(warmGranite).lerp(coolGranite, tint);

    // Subtle pale quartz veins
    const vein = noise3D(nx * 4.5 + seedOffset, ny * 6.0, nz * 4.5);
    if (vein > 0.42) {
      c.lerp(quartzHighlight, smoothstepEdge(0.42, 0.78, vein) * 0.45);
    }

    // Crevice ambient occlusion shading
    const creviceAO = smoothstepEdge(0.35, 0.85, creviceValues[i]);
    c.lerp(creviceDark, creviceAO * 0.62);

    // Coastal lichen & moss accents on upper faces
    if (upNorm > 0.42 && y > -radius * 0.05) {
      const patch = 0.5 + 0.5 * noise3D(nx * 2.8 + seedOffset * 1.3, ny * 2.8, nz * 2.8);
      const upperMask = smoothstepEdge(0.42, 0.82, upNorm) * smoothstepEdge(0.48, 0.82, patch);
      const mossBlend = smoothstepEdge(0.65, 0.9, upNorm);
      const accent = lichenColor.clone().lerp(mossColor, mossBlend * 0.65);
      c.lerp(accent, upperMask * 0.55);
    }

    if (y < -radius * 0.15) {
      c.lerp(wetBase, 0.5);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const rock = toCreasedNormals(geo, THREE.MathUtils.degToRad(35));
  rock.computeBoundingBox();
  return rock;
}

/**
 * Samples the minimum terrain height across a boulder's horizontal footprint
 * so even boulders on steep cliff slopes never float on any side.
 */
function getMinTerrainHeightInFootprint(x, z, rx, rz) {
  let minH = getTerrainHeight(x, z);
  const sampleRadiusX = rx * 0.7;
  const sampleRadiusZ = rz * 0.7;
  for (let a = 0; a < 8; a++) {
    const theta = (a / 8) * Math.PI * 2;
    const sx = x + Math.cos(theta) * sampleRadiusX;
    const sz = z + Math.sin(theta) * sampleRadiusZ;
    const h = getTerrainHeight(sx, sz);
    if (h < minH) minH = h;
  }
  return minH;
}

/**
 * Places a rock mesh firmly embedded into the terrain/seabed with zero gap.
 */
function placeGroundedRock(geo, material, x, z, scaleX, scaleY, scaleZ, rotX, rotY, rotZ, embedFraction = 0.38) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.scale.set(scaleX, scaleY, scaleZ);
  mesh.rotation.set(rotX, rotY, rotZ);

  const footprintR = Math.max(scaleX, scaleZ);
  const minGroundY = getMinTerrainHeightInFootprint(x, z, footprintR, footprintR);
  const minLocalY = geo.boundingBox ? geo.boundingBox.min.y : -0.75;
  const lowestOffset = minLocalY * scaleY; // negative number

  // Sink the lowest point below minGroundY so even tilted rocks stay anchored
  const y = minGroundY - lowestOffset * (1.0 - embedFraction);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the iconic natural coastal rock arch on the right headland,
 * with both pillars firmly anchored into the rocky cove floor.
 */
function createRockArch(material) {
  const archGroup = new THREE.Group();
  // Stands in shallow water off the headland, so the sea shows through the opening
  const archX = 38;
  const archZ = 40;
  const archRotY = 0.31;
  const cosR = Math.cos(archRotY);
  const sinR = Math.sin(archRotY);

  const toWorldXZ = (lx, lz) => [
    archX + lx * cosR + lz * sinR,
    archZ - lx * sinR + lz * cosR,
  ];

  // Sample ground height under both pillar footprints
  const [lwx, lwz] = toWorldXZ(-5.8, 0);
  const [rwx, rwz] = toWorldXZ(6.0, 0.6);
  const leftGroundY = getMinTerrainHeightInFootprint(lwx, lwz, 5.2, 5.2);
  const rightGroundY = getMinTerrainHeightInFootprint(rwx, rwz, 5.6, 5.6);

  const archBaseY = -1.2;

  const leftGeo = createRockGeometry(4.8, 3, 11.4, 1.45);
  const leftPillar = new THREE.Mesh(leftGeo, material);
  // Narrow pillars leave a clear opening between them
  leftPillar.scale.set(0.65, 0.86, 1.28);
  // Ensure pillar bottom extends at least 2.0m below local terrain
  const leftMinNeededCenterY = (leftGroundY - archBaseY) - leftGeo.boundingBox.min.y * 0.86 - 2.0;
  leftPillar.position.set(-5.8, Math.min(2.8, leftMinNeededCenterY), 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;

  const rightGeo = createRockGeometry(5.4, 3, 23.7, 1.45);
  const rightPillar = new THREE.Mesh(rightGeo, material);
  rightPillar.scale.set(0.56, 0.86, 1.28);
  const rightMinNeededCenterY = (rightGroundY - archBaseY) - rightGeo.boundingBox.min.y * 0.86 - 2.0;
  rightPillar.position.set(6.0, Math.min(2.6, rightMinNeededCenterY), 0.6);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;

  // Grounded buttress boulders at the base of each pillar
  const leftButtress = new THREE.Mesh(createRockGeometry(3.2, 2, 15.8, 0.8), material);
  leftButtress.position.set(-7.6, leftGroundY - archBaseY + 0.4, -1.2);
  leftButtress.scale.set(1.2, 0.9, 1.1);
  leftButtress.castShadow = true;
  leftButtress.receiveShadow = true;

  const rightButtress = new THREE.Mesh(createRockGeometry(3.5, 2, 27.3, 0.8), material);
  rightButtress.position.set(7.8, rightGroundY - archBaseY + 0.4, 1.6);
  rightButtress.scale.set(1.25, 0.9, 1.15);
  rightButtress.castShadow = true;
  rightButtress.receiveShadow = true;

  // Overlapping arch bridge blocks forming a solid natural stratified span
  const spanConfigs = [
    { x: -4.6, y: 6.1, z: 0.1, r: 3.6, s: [1.32, 0.88, 1.18], rotZ: 0.45, seed: 31 },
    { x: -2.0, y: 8.0, z: 0.2, r: 3.5, s: [1.48, 0.78, 1.12], rotZ: 0.18, seed: 37 },
    { x: 0.5, y: 8.4, z: 0.3, r: 3.7, s: [1.58, 0.74, 1.12], rotZ: -0.04, seed: 42 },
    { x: 3.2, y: 7.6, z: 0.45, r: 3.5, s: [1.44, 0.8, 1.14], rotZ: -0.28, seed: 48 },
    { x: 5.0, y: 5.8, z: 0.55, r: 3.6, s: [1.34, 0.9, 1.18], rotZ: -0.5, seed: 53 },
  ];

  for (const cfg of spanConfigs) {
    const block = new THREE.Mesh(createRockGeometry(cfg.r, 3, cfg.seed, 0.85), material);
    block.position.set(cfg.x, cfg.y, cfg.z);
    block.scale.set(...cfg.s);
    block.rotation.z = cfg.rotZ;
    block.castShadow = true;
    block.receiveShadow = true;
    archGroup.add(block);
  }

  archGroup.add(leftPillar, rightPillar, leftButtress, rightButtress);
  archGroup.position.set(archX, archBaseY, archZ);
  archGroup.rotation.y = archRotY;
  return archGroup;
}

/**
 * Populates coastal boulders, headland cliff rocks, underwater reef rocks,
 * and the natural rock arch.
 */
export function createRocks() {
  const group = new THREE.Group();
  const rng = createRng(2026);
  const graniteMaps = createGraniteRockMaps(512);

  const rockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
  });

  // World-space triplanar granite micro-detail, upward lichen/moss, and wet tide-line
  rockMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRockAlbedo = { value: graniteMaps.albedoMap };
    shader.uniforms.uRockNormal = { value: graniteMaps.normalMap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRockWorldPos;
        varying vec3 vRockWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vRockWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRockWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uRockAlbedo;
        uniform sampler2D uRockNormal;
        varying vec3 vRockWorldPos;
        varying vec3 vRockWorldNormal;

        vec4 sampleRockTriplanar(sampler2D tex, vec3 pos, vec3 blend, float scale) {
          vec4 cx = texture2D(tex, pos.zy * scale);
          vec4 cy = texture2D(tex, pos.xz * scale);
          vec4 cz = texture2D(tex, pos.xy * scale);
          return cx * blend.x + cy * blend.y + cz * blend.z;
        }

        // Each projection tilts the normal along its own world axes
        vec3 rockBump(vec3 p, vec3 b, float s) {
          vec2 a = texture2D(uRockNormal, p.zy * s).xy * 2.0 - 1.0;
          vec2 c = texture2D(uRockNormal, p.xz * s).xy * 2.0 - 1.0;
          vec2 d = texture2D(uRockNormal, p.xy * s).xy * 2.0 - 1.0;
          return vec3(0.0, a.y, a.x) * b.x + vec3(c.x, 0.0, c.y) * b.y + vec3(d, 0.0) * b.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 rwPos = vRockWorldPos;
        vec3 rwNorm = normalize(vRockWorldNormal);
        vec3 rTri = pow(abs(rwNorm), vec3(4.0));
        rTri /= max(dot(rTri, vec3(1.0)), 0.0001);

        vec3 rockTex = sampleRockTriplanar(uRockAlbedo, rwPos, rTri, 0.22).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), rockTex * 1.12, 0.72);
        vec3 rockFine = sampleRockTriplanar(uRockAlbedo, rwPos, rTri, 1.1).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), rockFine * 1.35, 0.4);

        // World-space coastal lichen/moss on upward-facing surfaces above splash zone
        float upFace = smoothstep(0.42, 0.85, rwNorm.y);
        float aboveSplash = smoothstep(0.8, 2.5, rwPos.y);
        float lichenNoise = smoothstep(0.48, 0.78, rockTex.r);
        vec3 coastalLichen = mix(vec3(0.44, 0.48, 0.24), vec3(0.26, 0.40, 0.18), upFace);
        diffuseColor.rgb = mix(diffuseColor.rgb, coastalLichen, upFace * aboveSplash * lichenNoise * 0.45);

        // Wet tide-line darkening near sea level
        float rockWet = 1.0 - smoothstep(-0.1, 0.88, rwPos.y);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.56, 0.53), rockWet * 0.75);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetZone = 1.0 - smoothstep(-0.1, 0.88, vRockWorldPos.y);
        roughnessFactor = mix(0.86, 0.18, wetZone);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 rBump = rockBump(vRockWorldPos, rTri, 0.22) * 0.5 + rockBump(vRockWorldPos, rTri, 1.1) * 0.35;
        normal = normalize(normal + (viewMatrix * vec4(rBump, 0.0)).xyz);`
      );
  };

  rockMat.customProgramCacheKey = () => 'kyco-rock-pbr-v3';

  // Pre-build varied stratified rock geometries
  const rockVariants = [
    [1.2, 0.68], [5.7, 0.82], [13.4, 0.58], [27.9, 0.92], [36.1, 0.74], [44.8, 0.64],
  ].map(([seed, flat]) => createRockGeometry(1.0, 12, seed, flat));

  // 1. Natural Rock Arch
  group.add(createRockArch(rockMat));

  // 2. Left Headland coastal boulders (Eo Gió side)
  for (let i = 0; i < 48; i++) {
    const x = -46 - rng() * 52;
    const z = -10 + rng() * 82;
    const y = getTerrainHeight(x, z);
    if (y > -2.5 && y < 26) {
      const geo = rockVariants[Math.floor(rng() * rockVariants.length)];
      const scale = 1.4 + rng() * 4.2;
      const sx = scale * (0.8 + rng() * 0.5);
      const sy = scale * (0.6 + rng() * 0.6);
      const sz = scale * (0.8 + rng() * 0.5);
      group.add(
        placeGroundedRock(geo, rockMat, x, z, sx, sy, sz, (rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25, 0.42)
      );
    }
  }

  // 3. Right Headland coastal boulders
  for (let i = 0; i < 44; i++) {
    const x = 44 + rng() * 50;
    const z = -12 + rng() * 76;
    const y = getTerrainHeight(x, z);
    if (y > -2.5 && y < 24) {
      const geo = rockVariants[Math.floor(rng() * rockVariants.length)];
      const scale = 1.3 + rng() * 3.8;
      const sx = scale * (0.8 + rng() * 0.5);
      const sy = scale * (0.6 + rng() * 0.6);
      const sz = scale * (0.8 + rng() * 0.5);
      group.add(
        placeGroundedRock(geo, rockMat, x, z, sx, sy, sz, (rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25, 0.42)
      );
    }
  }

  // 4. Emergent tide-pool boulders near the left & right corners of the sandy bay
  const cornerSpots = [
    [-44, 10, 2.4],
    [-47, 15, 3.1],
    [-42, 18, 1.7],
    [-51, 24, 3.8],
    [43, 8, 2.2],
    [46, 13, 2.9],
    [41, 16, 1.6],
    [49, 21, 3.2],
  ];
  for (const [cx, cz, s] of cornerSpots) {
    const geo = rockVariants[Math.floor(rng() * rockVariants.length)];
    group.add(
      placeGroundedRock(geo, rockMat, cx, cz, s * 1.2, s * 0.85, s, 0, rng() * Math.PI * 2, 0, 0.35)
    );
  }

  // 5. Submerged shallow reef stones visible through clear turquoise water
  for (let i = 0; i < 32; i++) {
    const x = -38 + rng() * 76;
    const shore = getShorelineZ(x);
    const z = shore + 4 + rng() * 22;
    const y = getTerrainHeight(x, z);
    if (y < -0.35 && y > -3.0) {
      const geo = rockVariants[Math.floor(rng() * rockVariants.length)];
      const s = 0.5 + rng() * 1.1;
      group.add(
        placeGroundedRock(geo, rockMat, x, z, s * 1.3, s * 0.45, s * 1.1, 0, rng() * Math.PI * 2, 0, 0.38)
      );
    }
  }

  return group;
}
