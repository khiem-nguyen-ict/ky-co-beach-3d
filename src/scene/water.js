import * as THREE from 'three';
import { TERRAIN_BOUNDS, createHeightmapTexture } from './terrain.js';

// Shared Gerstner wave definitions (dirX, dirZ, steepness, wavelength, speedScale)
// Kept gentle for calm summer swells in Kỳ Co Bay.
const GERSTNER_WAVES = [
  { dx: 0.22, dz: 0.975, steepness: 0.22, wavelength: 42.0, amplitude: 0.11, speed: 1.0 },
  { dx: 0.68, dz: 0.733, steepness: 0.18, wavelength: 26.0, amplitude: 0.065, speed: 1.08 },
  { dx: -0.45, dz: 0.893, steepness: 0.15, wavelength: 15.5, amplitude: 0.038, speed: 1.15 },
  { dx: 0.86, dz: -0.51, steepness: 0.12, wavelength: 9.5, amplitude: 0.022, speed: 1.22 },
];

/**
 * Matches the primary Gerstner Y displacement in the vertex shader so
 * floating boats bob in sync with the visible water surface.
 */
export function getWaterHeight(x, z, time) {
  let y = 0;
  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (Math.PI * 2) / w.wavelength;
    const c = k === 0 ? 0 : Math.sqrt(9.8 / k) * w.speed;
    const f = k * (w.dx * x + w.dz * z - c * time);
    y += w.amplitude * Math.sin(f);
  }
  return y;
}

/**
 * Generates a tileable procedural normal map (DataTexture) for crisp
 * dual-layer scrolling surface ripples with mipmap filtering.
 */
function createWaterNormalTexture(size = 256) {
  const height = new Float32Array(size * size);
  const twoPi = Math.PI * 2;

  // Periodic multi-frequency capillary wave field so the texture tiles seamlessly
  const waves = [
    { fx: 2, fz: 3, amp: 0.36, phase: 0.4 },
    { fx: -3, fz: 2, amp: 0.30, phase: 1.7 },
    { fx: 5, fz: -4, amp: 0.22, phase: 2.9 },
    { fx: -6, fz: -5, amp: 0.17, phase: 0.8 },
    { fx: 9, fz: 7, amp: 0.12, phase: 4.1 },
    { fx: -11, fz: 8, amp: 0.09, phase: 2.3 },
    { fx: 14, fz: -13, amp: 0.06, phase: 5.2 },
    { fx: -17, fz: -15, amp: 0.045, phase: 1.1 },
  ];

  for (let j = 0; j < size; j++) {
    const v = j / size;
    for (let i = 0; i < size; i++) {
      const u = i / size;
      let h = 0;
      for (let w = 0; w < waves.length; w++) {
        const wave = waves[w];
        h += Math.sin(twoPi * (wave.fx * u + wave.fz * v) + wave.phase) * wave.amp;
      }
      height[j * size + i] = h;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let j = 0; j < size; j++) {
    const jm = (j - 1 + size) % size;
    const jp = (j + 1) % size;
    for (let i = 0; i < size; i++) {
      const im = (i - 1 + size) % size;
      const ip = (i + 1) % size;

      const dX = (height[j * size + ip] - height[j * size + im]) * strength;
      const dZ = (height[jp * size + i] - height[jm * size + i]) * strength;

      let nx = -dX;
      let ny = -dZ;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (j * size + i) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vOrigXZ;
  varying vec2 vUv;
  varying float vWaveHeight;

  vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float amplitude, float speed, float t) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, pos) - c * t);
    float qa = steepness * amplitude;
    return vec3(
      d.x * qa * cos(f),
      amplitude * sin(f),
      d.y * qa * cos(f)
    );
  }

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec2 origXZ = worldPos.xz;
    vOrigXZ = origXZ;

    vec3 disp = vec3(0.0);
    disp += gerstnerWave(origXZ, vec2(0.22, 0.975), 0.22, 42.0, 0.11, 1.0, uTime);
    disp += gerstnerWave(origXZ, vec2(0.68, 0.733), 0.18, 26.0, 0.065, 1.08, uTime);
    disp += gerstnerWave(origXZ, vec2(-0.45, 0.893), 0.15, 15.5, 0.038, 1.15, uTime);
    disp += gerstnerWave(origXZ, vec2(0.86, -0.51), 0.12, 9.5, 0.022, 1.22, uTime);

    worldPos.xyz += disp;
    vWaveHeight = disp.y;
    vWorldPos = worldPos.xyz;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform sampler2D uHeightMap;
  uniform sampler2D uNormalMap;
  uniform vec4 uTerrainBounds; // minX, maxX, minZ, maxZ

  varying vec3 vWorldPos;
  varying vec2 vOrigXZ;
  varying vec2 vUv;
  varying float vWaveHeight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  // Animated cellular Voronoi caustics returning bright web filaments
  float voronoiCaustic(vec2 p, float t) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.42 * sin(t * 1.45 + 6.2831853 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    float edge = clamp(1.0 - (sqrt(d2) - sqrt(d1)) * 2.4, 0.0, 1.0);
    return pow(edge, 2.4);
  }

  // Analytical Gerstner wave normal contribution
  void addGerstnerNormal(
    vec2 pos, vec2 dir, float steepness, float wavelength, float amplitude, float speed, float t,
    inout vec3 tangent, inout vec3 binormal
  ) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, pos) - c * t);
    float wa = k * amplitude;
    float s = sin(f);
    float co = cos(f);

    tangent += vec3(
      -d.x * d.x * steepness * wa * s,
      d.x * wa * co,
      -d.x * d.y * steepness * wa * s
    );
    binormal += vec3(
      -d.x * d.y * steepness * wa * s,
      d.y * wa * co,
      -d.y * d.y * steepness * wa * s
    );
  }

  vec3 getWaterNormal(vec2 origXZ, vec2 worldXZ, float t, float depthFade) {
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);

    addGerstnerNormal(origXZ, vec2(0.22, 0.975), 0.22, 42.0, 0.11, 1.0, t, tangent, binormal);
    addGerstnerNormal(origXZ, vec2(0.68, 0.733), 0.18, 26.0, 0.065, 1.08, t, tangent, binormal);
    addGerstnerNormal(origXZ, vec2(-0.45, 0.893), 0.15, 15.5, 0.038, 1.15, t, tangent, binormal);
    addGerstnerNormal(origXZ, vec2(0.86, -0.51), 0.12, 9.5, 0.022, 1.22, t, tangent, binormal);

    vec3 waveNormal = normalize(cross(binormal, tangent));

    // Dual-layer scrolling normal-map ripples
    vec2 uv1 = worldXZ * 0.055 + vec2(t * 0.024, -t * 0.031);
    vec2 uv2 = worldXZ * 0.115 + vec2(-t * 0.032, t * 0.019);
    vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;

    // Fine capillary detail normal
    vec2 uv3 = worldXZ * 0.26 + vec2(t * 0.045, t * 0.038);
    vec3 n3 = texture2D(uNormalMap, uv3).xyz * 2.0 - 1.0;

    vec2 rippleXZ = (n1.xy * 0.55 + n2.xy * 0.45 + n3.xy * 0.28) * (0.28 + 0.14 * depthFade);
    return normalize(vec3(waveNormal.x + rippleXZ.x, waveNormal.y, waveNormal.z + rippleXZ.y));
  }

  void main() {
    vec2 hmUv = vec2(
      (vWorldPos.x - uTerrainBounds.x) / (uTerrainBounds.y - uTerrainBounds.x),
      (vWorldPos.z - uTerrainBounds.z) / (uTerrainBounds.w - uTerrainBounds.z)
    );
    float terrainY = -12.0;
    float terrainSlope = 0.0;
    if (hmUv.x >= 0.0 && hmUv.x <= 1.0 && hmUv.y >= 0.0 && hmUv.y <= 1.0) {
      terrainY = texture2D(uHeightMap, hmUv).r;
      float texel = 1.0 / 256.0;
      float hL = texture2D(uHeightMap, hmUv - vec2(texel, 0.0)).r;
      float hR = texture2D(uHeightMap, hmUv + vec2(texel, 0.0)).r;
      float hD = texture2D(uHeightMap, hmUv - vec2(0.0, texel)).r;
      float hU = texture2D(uHeightMap, hmUv + vec2(0.0, texel)).r;
      terrainSlope = length(vec2(hR - hL, hU - hD));
    }

    float waterDepth = vWorldPos.y - terrainY;
    if (waterDepth < -0.05) {
      discard;
    }

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float depthFade = smoothstep(0.0, 2.5, waterDepth);
    vec3 normal = getWaterNormal(vOrigXZ, vWorldPos.xz, uTime, depthFade);

    // Beer-Lambert depth-based color absorption:
    // Crystal-clear pale aqua shallows -> vibrant emerald-turquoise mid-water -> deep tropical sapphire
    float safeDepth = max(waterDepth, 0.0);
    vec3 sigma = vec3(1.12, 0.34, 0.19);
    vec3 transmittance = exp(-sigma * safeDepth);

    // Warm sunlit sandy seabed visible through the shallows
    float sunLit = 0.45 + 0.55 * clamp(uSunDir.y * 1.3, 0.0, 1.0);
    vec3 seabedColor = vec3(0.88, 0.82, 0.68) * sunLit;

    // Animated dual-layer Voronoi + wave caustics in shallow clear water
    float causticMask = (1.0 - smoothstep(0.25, 4.4, safeDepth)) * smoothstep(0.02, 0.28, safeDepth);
    vec2 causticUv = vWorldPos.xz * 0.42 + normal.xz * 0.35;
    float cA = voronoiCaustic(causticUv + vec2(uTime * 0.08, -uTime * 0.06), uTime);
    float cB = voronoiCaustic(causticUv * 1.48 - vec2(uTime * 0.07, uTime * 0.09), uTime * 1.12);
    float dualWave = sin(vWorldPos.x * 1.6 + vWorldPos.z * 1.1 - uTime * 1.7) * 0.5 + 0.5;
    float caustic = clamp((cA * 0.62 + cB * 0.58) * (0.7 + 0.45 * dualWave), 0.0, 1.4);
    seabedColor += uSunColor * caustic * causticMask * 0.72;

    // Volume scattering color transitioning from shallow aqua -> mid turquoise -> deep sapphire
    float midT = 1.0 - exp(-0.42 * safeDepth);
    float deepT = 1.0 - exp(-0.14 * max(safeDepth - 1.6, 0.0));
    vec3 volumeColor = mix(uShallowColor, uMidColor, midT);
    volumeColor = mix(volumeColor, uDeepColor, deepT);

    // Combine absorbed seabed light with scattered water volume
    vec3 waterCol = mix(volumeColor, seabedColor * mix(vec3(1.0), uShallowColor * 1.15, 0.35), transmittance * 0.72);
    waterCol += uSunColor * caustic * causticMask * 0.14;

    // Physical Schlick Fresnel sky reflection (F0 = 0.02 for water)
    float NdotV = max(dot(viewDir, normal), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
    fresnel = clamp(fresnel * 0.92, 0.02, 0.94);

    vec3 reflDir = reflect(-viewDir, normal);
    float horizonFactor = pow(1.0 - clamp(abs(reflDir.y), 0.0, 1.0), 2.5);
    vec3 reflectedSky = mix(uSkyColor, mix(uSkyColor, uFogColor, 0.55), horizonFactor);
    vec3 color = mix(waterCol, reflectedSky, fresnel);

    // Crisp summer sun specular highlights & micro-sparkle glints
    vec3 halfVec = normalize(uSunDir + viewDir);
    float NdotH = max(dot(normal, halfVec), 0.0);
    float specSharp = pow(NdotH, 360.0);
    float specSparkle = pow(NdotH, 720.0);
    float specBroad = pow(NdotH, 32.0);
    color += uSunColor * (specSharp * 2.4 + specSparkle * 3.2 + specBroad * 0.16);

    // Multi-octave lacy shoreline surf, receding foam trails & shallow rock/piling rings
    vec2 foamCoord = vWorldPos.xz;
    float fbmCoarse = fbm(foamCoord * 0.38 + vec2(0.0, -uTime * 0.18));
    float fbmFine = fbm(foamCoord * 1.45 + vec2(uTime * 0.12, -uTime * 0.28));
    float lacyPattern = smoothstep(0.28, 0.68, fbmCoarse * 0.55 + fbmFine * 0.55);

    // Surging wave crest onto wet sand + receding foam trail
    float shoreZone = 1.0 - smoothstep(0.0, 1.75, safeDepth);
    float surgePhase = safeDepth * 5.2 - uTime * 2.1 + fbmCoarse * 3.2;
    float surgeCrest = pow(clamp(sin(surgePhase) * 0.5 + 0.5, 0.0, 1.0), 2.2);
    float recedingTrail = pow(clamp(sin(surgePhase - 1.1) * 0.5 + 0.5, 0.0, 1.0), 1.4) * 0.55;
    float shoreSurf = max(surgeCrest, recedingTrail) * shoreZone * lacyPattern;

    // Crisp thin leading edge on wet sand
    float edgeFoam = (1.0 - smoothstep(0.0, 0.24, safeDepth)) * smoothstep(0.18, 0.55, fbmFine + 0.25);

    // Subtle foam rings around shallow submerged rocks / pilings / reefs (waterDepth < 0.7)
    float shallowObstacleZone = smoothstep(0.04, 0.16, safeDepth) * (1.0 - smoothstep(0.32, 0.70, safeDepth));
    float slopeBoost = smoothstep(0.08, 0.55, terrainSlope);
    float ringWave = sin(safeDepth * 16.0 - uTime * 2.4 + fbmFine * 3.6) * 0.5 + 0.5;
    float rockRingFoam = shallowObstacleZone * pow(ringWave, 1.8) * lacyPattern * (0.35 + 0.65 * slopeBoost);

    float totalFoam = clamp(edgeFoam * 0.9 + shoreSurf * 0.85 + rockRingFoam * 0.65, 0.0, 1.0);
    vec3 foamColor = mix(vec3(0.94, 0.98, 1.0), uSunColor, 0.14);
    color = mix(color, foamColor, totalFoam);

    // Crystal-clear alpha in the shallows revealing the 3D seabed, opaque offshore & in foam
    float alpha = mix(0.28, 0.97, smoothstep(0.04, 3.6, safeDepth));
    alpha = max(alpha, totalFoam * 0.96);
    alpha = max(alpha, fresnel * 0.85);
    alpha *= smoothstep(-0.02, 0.07, waterDepth);

    // Exponential squared fog matching scene fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  }
`;

export function createWater(scene) {
  const heightMap = createHeightmapTexture(256);
  const normalMap = createWaterNormalTexture(256);

  const width = 460;
  const depth = 460;
  const geometry = new THREE.PlaneGeometry(width, depth, 240, 240);
  geometry.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },
    uSunColor: { value: new THREE.Color('#fff5dd') },
    uSkyColor: { value: new THREE.Color('#6fd2ff') },
    uShallowColor: { value: new THREE.Color('#3cf2e0') },
    uMidColor: { value: new THREE.Color('#00a8b8') },
    uDeepColor: { value: new THREE.Color('#044a75') },
    uFogColor: { value: new THREE.Color('#b8e6f8') },
    uFogDensity: { value: 0.0022 },
    uHeightMap: { value: heightMap },
    uNormalMap: { value: normalMap },
    uTerrainBounds: {
      value: new THREE.Vector4(
        TERRAIN_BOUNDS.minX,
        TERRAIN_BOUNDS.maxX,
        TERRAIN_BOUNDS.minZ,
        TERRAIN_BOUNDS.maxZ
      ),
    },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0, 45);
  mesh.renderOrder = 2;
  scene.add(mesh);

  return { mesh, uniforms };
}
