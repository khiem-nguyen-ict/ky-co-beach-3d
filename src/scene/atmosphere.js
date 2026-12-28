import * as THREE from 'three';
import { createRng, noise3D } from '../utils/noise.js';

const TIME_PRESETS = {
  noon: {
    elevation: 58,
    azimuth: 145,
    zenithColor: '#1675cc',
    horizonColor: '#a6e6ff',
    hazeColor: '#dcf5ff',
    sunGlowColor: '#fffce8',
    cirrusColor: '#f5fbff',
    cirrusOpacity: 0.36,
    sunColor: '#fff9eb',
    sunIntensity: 2.85,
    hemiSky: '#8cd4ff',
    hemiGround: '#d8be92',
    hemiIntensity: 1.05,
    ambientIntensity: 0.28,
    cloudTopColor: '#ffffff',
    cloudBottomColor: '#a8cbe8',
    skyReflect: '#6ed2ff',
    shallowWater: '#3bf2df',
    midWater: '#00a8b8',
    deepWater: '#044b78',
    fogColor: '#aee6ff',
    fogDensity: 0.0016,
    lanternEmissive: 0.15,
    exposure: 1.02,
  },
  afternoon: {
    elevation: 24,
    azimuth: 120,
    zenithColor: '#2160ad',
    horizonColor: '#ffd49b',
    hazeColor: '#ffe7c4',
    sunGlowColor: '#ffe0a3',
    cirrusColor: '#ffeed6',
    cirrusOpacity: 0.42,
    sunColor: '#ffd28e',
    sunIntensity: 2.55,
    hemiSky: '#88c2f2',
    hemiGround: '#c99f6e',
    hemiIntensity: 1.0,
    ambientIntensity: 0.30,
    cloudTopColor: '#fff4de',
    cloudBottomColor: '#9fb4d4',
    skyReflect: '#8cc7eb',
    shallowWater: '#36e0cd',
    midWater: '#0096a8',
    deepWater: '#073f6b',
    fogColor: '#e8d5bd',
    fogDensity: 0.0018,
    lanternEmissive: 0.85,
    exposure: 1.0,
  },
  sunset: {
    elevation: 6.5,
    azimuth: 106,
    zenithColor: '#222a63',
    horizonColor: '#ff8257',
    hazeColor: '#ffb57d',
    sunGlowColor: '#ffd073',
    cirrusColor: '#ffb88c',
    cirrusOpacity: 0.48,
    sunColor: '#ff9654',
    sunIntensity: 2.3,
    hemiSky: '#ff9b78',
    hemiGround: '#6b4d4a',
    hemiIntensity: 1.05,
    ambientIntensity: 0.35,
    cloudTopColor: '#ffc494',
    cloudBottomColor: '#5c547a',
    skyReflect: '#f59e78',
    shallowWater: '#2bb5ad',
    midWater: '#0a6c82',
    deepWater: '#0b294d',
    fogColor: '#f09e7a',
    fogDensity: 0.0020,
    lanternEmissive: 2.6,
    exposure: 1.02,
  },
};

const skyVertexShader = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const skyFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uHazeColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uCirrusColor;
  uniform float uCirrusOpacity;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, 0.0, 1.0);

    // Rich atmospheric sky gradient
    float grad = pow(up, 0.48);
    vec3 sky = mix(uHorizonColor, uZenithColor, grad);

    // Summer horizon haze & forward Mie scattering
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float horizonHaze = exp(-up * 7.5) * 0.42;
    float mieHaze = pow(sunDot, 5.0) * exp(-up * 3.8) * 0.32;
    sky = mix(sky, uHazeColor, clamp(horizonHaze + mieHaze, 0.0, 0.78));

    // High-altitude wispy cirrus streaks
    if (up > 0.04) {
      vec2 skyUv = dir.xz / (up + 0.16);
      vec2 wind = vec2(uTime * 0.0045, uTime * 0.0018);
      vec2 warp = vec2(
        fbm(skyUv * 0.55 + wind),
        fbm(skyUv * 0.55 - wind * 0.7 + vec2(5.2, 1.3))
      );
      float streak = fbm(skyUv * vec2(0.75, 2.6) + warp * 1.45 + wind);
      float detail = fbm(skyUv * vec2(1.9, 5.2) + warp * 0.8 - wind * 0.5);
      float cirrus = smoothstep(0.46, 0.82, streak * 0.72 + detail * 0.32);
      float altMask = smoothstep(0.05, 0.32, up) * smoothstep(0.98, 0.42, up);
      float sunLit = 0.82 + 0.35 * pow(sunDot, 3.0);
      sky = mix(sky, uCirrusColor * sunLit, cirrus * altMask * uCirrusOpacity);
    }

    // Warm sun aureole & crisp HDR sun disc
    float halo = pow(sunDot, 12.0) * 0.42;
    float innerGlow = pow(sunDot, 72.0) * 0.55;
    float sunDisc = smoothstep(0.9986, 0.9996, sunDot) * 1.65;

    sky += uSunGlowColor * (halo + innerGlow + sunDisc);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const cloudVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const cloudFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 worldN = normalize(vWorldNormal);
    vec3 sunDir = normalize(uSunDir);

    // Top-lit warm cumulus vs cool shadowed underside
    float sunAlign = dot(worldN, sunDir);
    float lightFactor = smoothstep(-0.45, 0.78, worldN.y * 0.68 + sunAlign * 0.48);
    vec3 col = mix(uBottomColor, uTopColor, lightFactor);

    // Subtle forward-scattering silver lining near the sun
    float ndotv = abs(dot(normalize(vViewNormal), normalize((viewMatrix * vec4(viewDir, 0.0)).xyz)));
    float forward = pow(max(dot(-viewDir, sunDir), 0.0), 5.0);
    col += uSunGlowColor * forward * (1.0 - ndotv) * 0.35;

    // Soft volumetric edge feathering
    float edgeFade = smoothstep(0.06, 0.68, ndotv);
    float alpha = edgeFade * uOpacity;

    // Exponential distance fog matching scene.fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

function createOrganicPuffGeometry() {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = noise3D(x * 1.6 + 3.1, y * 1.6 + 1.7, z * 1.6 + 4.9);
    const scale = 1.0 + n * 0.22;
    pos.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createClouds() {
  const cloudGroup = new THREE.Group();
  const rng = createRng(991);

  const cloudUniforms = {
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
    uTopColor: { value: new THREE.Color('#ffffff') },
    uBottomColor: { value: new THREE.Color('#a8cbe8') },
    uSunGlowColor: { value: new THREE.Color('#fffce8') },
    uFogColor: { value: new THREE.Color('#aee6ff') },
    uFogDensity: { value: 0.0016 },
    uOpacity: { value: 0.84 },
  };

  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: cloudVertexShader,
    fragmentShader: cloudFragmentShader,
    uniforms: cloudUniforms,
    transparent: true,
    depthWrite: false,
  });

  const puffGeo = createOrganicPuffGeometry();
  const clusters = [];

  // Layer 1: Low-to-mid tropical trade-wind cumulus
  for (let i = 0; i < 14; i++) {
    const cluster = new THREE.Group();
    const puffCount = 5 + Math.floor(rng() * 4);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const isCrown = p === 0;
      const s = isCrown ? 5.2 + rng() * 3.5 : 3.2 + rng() * 4.2;
      puff.scale.set(s * 1.45, s * (isCrown ? 0.68 : 0.48), s * 1.15);
      puff.position.set(
        (rng() - 0.5) * 16,
        isCrown ? 1.4 + rng() * 1.2 : (rng() - 0.5) * 1.8,
        (rng() - 0.5) * 9
      );
      cluster.add(puff);
    }
    cluster.position.set(-200 + rng() * 400, 48 + rng() * 16, -95 + rng() * 230);
    cloudGroup.add(cluster);
    clusters.push({ mesh: cluster, speed: 1.2 + rng() * 1.1 });
  }

  // Layer 2: Higher, softer scattered cumulus-alto
  for (let i = 0; i < 8; i++) {
    const cluster = new THREE.Group();
    const puffCount = 4 + Math.floor(rng() * 3);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const s = 4.8 + rng() * 5.0;
      puff.scale.set(s * 1.75, s * 0.4, s * 1.25);
      puff.position.set((rng() - 0.5) * 20, (rng() - 0.5) * 1.6, (rng() - 0.5) * 10);
      cluster.add(puff);
    }
    cluster.position.set(-200 + rng() * 400, 74 + rng() * 18, -110 + rng() * 250);
    cloudGroup.add(cluster);
    clusters.push({ mesh: cluster, speed: 0.65 + rng() * 0.55 });
  }

  return { cloudGroup, clusters, cloudUniforms };
}

function createSeagullGeometries() {
  // 1. Tapered gull body along +Z (tail -> chest -> head -> beak tip)
  const profile = [
    new THREE.Vector2(0.001, -0.24),
    new THREE.Vector2(0.025, -0.18),
    new THREE.Vector2(0.052, -0.08),
    new THREE.Vector2(0.068, 0.03),
    new THREE.Vector2(0.062, 0.12),
    new THREE.Vector2(0.044, 0.19),
    new THREE.Vector2(0.034, 0.24),
    new THREE.Vector2(0.016, 0.27),
    new THREE.Vector2(0.002, 0.34),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 10);
  bodyGeo.rotateX(Math.PI / 2);

  // Vertex-color the body: white underparts, pale gull-grey back, yellow-orange beak
  const bPos = bodyGeo.attributes.position;
  const bColors = new Float32Array(bPos.count * 3);
  const white = new THREE.Color('#f8fafc');
  const gullGrey = new THREE.Color('#cbd5e1');
  const beakGold = new THREE.Color('#f59e0b');
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    let c = white;
    if (z > 0.265) {
      c = beakGold;
    } else if (y > 0.015 && z < 0.18) {
      c = gullGrey;
    }
    bColors[i * 3] = c.r;
    bColors[i * 3 + 1] = c.g;
    bColors[i * 3 + 2] = c.b;
  }
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(bColors, 3));

  // 2. Fanned tail feathers
  const tailGeo = new THREE.BufferGeometry();
  const tailVerts = new Float32Array([
    0.0, 0.008, -0.18,
    -0.09, 0.012, -0.34,
    0.0, 0.016, -0.36,
    0.0, 0.008, -0.18,
    0.0, 0.016, -0.36,
    0.09, 0.012, -0.34,
  ]);
  tailGeo.setAttribute('position', new THREE.BufferAttribute(tailVerts, 3));
  tailGeo.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(18).fill(0.96), 3)
  );
  tailGeo.computeVertexNormals();

  // 3. Articulated inner wing (shoulder x=0 -> wrist x=0.38, swept slightly forward)
  const innerGeo = new THREE.BufferGeometry();
  const innerVerts = new Float32Array([
    0.0, 0.02, 0.11,
    0.0, 0.02, -0.09,
    0.38, 0.03, 0.14,
    0.38, 0.03, -0.04,
  ]);
  innerGeo.setAttribute('position', new THREE.BufferAttribute(innerVerts, 3));
  innerGeo.setIndex([0, 1, 2, 2, 1, 3]);
  const innerCols = new Float32Array([
    0.84, 0.88, 0.92,
    0.84, 0.88, 0.92,
    0.80, 0.85, 0.90,
    0.80, 0.85, 0.90,
  ]);
  innerGeo.setAttribute('color', new THREE.BufferAttribute(innerCols, 3));
  innerGeo.computeVertexNormals();

  // 4. Swept pointed outer wing (wrist x=0 -> tip x=0.50, with dark primary wingtip)
  const outerGeo = new THREE.BufferGeometry();
  const outerVerts = new Float32Array([
    0.0, 0.0, 0.11,
    0.0, 0.0, -0.07,
    0.26, 0.0, 0.02,
    0.26, 0.0, -0.09,
    0.50, 0.0, -0.14,
  ]);
  outerGeo.setAttribute('position', new THREE.BufferAttribute(outerVerts, 3));
  outerGeo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const outerCols = new Float32Array([
    0.80, 0.85, 0.90,
    0.80, 0.85, 0.90,
    0.72, 0.77, 0.84,
    0.72, 0.77, 0.84,
    0.14, 0.16, 0.20, // classic black gull wingtip
  ]);
  outerGeo.setAttribute('color', new THREE.BufferAttribute(outerCols, 3));
  outerGeo.computeVertexNormals();

  return { bodyGeo, tailGeo, innerGeo, outerGeo };
}

function createSeagulls() {
  const birdGroup = new THREE.Group();
  const rng = createRng(404);
  const gullMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const { bodyGeo, tailGeo, innerGeo, outerGeo } = createSeagullGeometries();
  const birds = [];

  for (let i = 0; i < 11; i++) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, gullMat);
    const tail = new THREE.Mesh(tailGeo, gullMat);

    const leftInner = new THREE.Mesh(innerGeo, gullMat);
    const leftOuter = new THREE.Mesh(outerGeo, gullMat);
    leftOuter.position.set(0.38, 0.03, 0.03);
    leftInner.add(leftOuter);

    const rightPivot = new THREE.Group();
    rightPivot.scale.x = -1;
    const rightInner = new THREE.Mesh(innerGeo, gullMat);
    const rightOuter = new THREE.Mesh(outerGeo, gullMat);
    rightOuter.position.set(0.38, 0.03, 0.03);
    rightInner.add(rightOuter);
    rightPivot.add(rightInner);

    bird.add(body, tail, leftInner, rightPivot);
    const scale = 0.88 + rng() * 0.28;
    bird.scale.setScalar(scale);
    birdGroup.add(bird);

    birds.push({
      mesh: bird,
      leftInner,
      leftOuter,
      rightInner,
      rightOuter,
      centerX: (rng() - 0.5) * 65,
      centerZ: 8 + rng() * 48,
      radiusX: 15 + rng() * 24,
      radiusZ: 11 + rng() * 18,
      altitude: 14 + rng() * 17,
      speed: 0.20 + rng() * 0.15,
      phase: rng() * Math.PI * 2,
      flapSpeed: 6.2 + rng() * 2.6,
    });
  }

  return { birdGroup, birds };
}

export function createAtmosphere(scene, renderer, waterUniforms, emissiveMats = []) {
  // 1. Custom Atmospheric Sky Dome with Cirrus & Summer Haze
  const skyUniforms = {
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
    uZenithColor: { value: new THREE.Color('#1675cc') },
    uHorizonColor: { value: new THREE.Color('#a6e6ff') },
    uHazeColor: { value: new THREE.Color('#dcf5ff') },
    uSunGlowColor: { value: new THREE.Color('#fffce8') },
    uCirrusColor: { value: new THREE.Color('#f5fbff') },
    uCirrusOpacity: { value: 0.36 },
    uTime: { value: 0 },
  };
  const skyGeo = new THREE.SphereGeometry(550, 36, 24);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // 2. Lights
  const sunLight = new THREE.DirectionalLight('#fff9eb', 2.85);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 360;
  const d = 115;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#8cd4ff', '#d8be92', 1.05);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight('#ffffff', 0.28);
  scene.add(ambientLight);

  const fog = new THREE.FogExp2('#aee6ff', 0.0016);
  scene.fog = fog;

  // 3. Clouds & Seagulls
  const { cloudGroup, clusters, cloudUniforms } = createClouds();
  scene.add(cloudGroup);

  const { birdGroup, birds } = createSeagulls();
  scene.add(birdGroup);

  const sunVec = new THREE.Vector3();

  function setTimeOfDay(presetKey) {
    const cfg = TIME_PRESETS[presetKey] || TIME_PRESETS.noon;
    const phi = THREE.MathUtils.degToRad(90 - cfg.elevation);
    const theta = THREE.MathUtils.degToRad(cfg.azimuth);
    sunVec.setFromSphericalCoords(1, phi, theta);

    skyUniforms.uSunDir.value.copy(sunVec);
    skyUniforms.uZenithColor.value.set(cfg.zenithColor);
    skyUniforms.uHorizonColor.value.set(cfg.horizonColor);
    skyUniforms.uHazeColor.value.set(cfg.hazeColor);
    skyUniforms.uSunGlowColor.value.set(cfg.sunGlowColor);
    skyUniforms.uCirrusColor.value.set(cfg.cirrusColor);
    skyUniforms.uCirrusOpacity.value = cfg.cirrusOpacity;

    cloudUniforms.uSunDir.value.copy(sunVec).normalize();
    cloudUniforms.uTopColor.value.set(cfg.cloudTopColor);
    cloudUniforms.uBottomColor.value.set(cfg.cloudBottomColor);
    cloudUniforms.uSunGlowColor.value.set(cfg.sunGlowColor);
    cloudUniforms.uFogColor.value.set(cfg.fogColor);
    cloudUniforms.uFogDensity.value = cfg.fogDensity;

    sunLight.position.copy(sunVec).multiplyScalar(160);
    sunLight.color.set(cfg.sunColor);
    sunLight.intensity = cfg.sunIntensity;

    hemiLight.color.set(cfg.hemiSky);
    hemiLight.groundColor.set(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;
    ambientLight.intensity = cfg.ambientIntensity;

    fog.color.set(cfg.fogColor);
    fog.density = cfg.fogDensity;

    renderer.toneMappingExposure = cfg.exposure;

    if (waterUniforms) {
      waterUniforms.uSunDir.value.copy(sunVec).normalize();
      waterUniforms.uSunColor.value.set(cfg.sunColor);
      waterUniforms.uSkyColor.value.set(cfg.skyReflect);
      waterUniforms.uShallowColor.value.set(cfg.shallowWater);
      waterUniforms.uMidColor.value.set(cfg.midWater);
      waterUniforms.uDeepColor.value.set(cfg.deepWater);
      waterUniforms.uFogColor.value.set(cfg.fogColor);
      waterUniforms.uFogDensity.value = cfg.fogDensity;
    }

    for (const mat of emissiveMats) {
      if (mat) mat.emissiveIntensity = cfg.lanternEmissive;
    }
  }

  setTimeOfDay('noon');

  function updateAtmosphere(time, dt) {
    skyUniforms.uTime.value = time;

    for (const c of clusters) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 215) {
        c.mesh.position.x = -215;
      }
    }

    for (const b of birds) {
      const a = time * b.speed + b.phase;
      const x = b.centerX + Math.cos(a) * b.radiusX;
      const z = b.centerZ + Math.sin(a) * b.radiusZ;
      const y = b.altitude + Math.sin(time * 0.75 + b.phase) * 1.4;

      const dx = -Math.sin(a) * b.radiusX * b.speed;
      const dz = Math.cos(a) * b.radiusZ * b.speed;
      const dy = Math.cos(time * 0.75 + b.phase) * 1.05;

      b.mesh.position.set(x, y, z);
      b.mesh.rotation.order = 'YXZ';
      b.mesh.rotation.y = Math.atan2(dx, dz);
      // Smooth pitch along climb/descent and natural inward bank during turns
      b.mesh.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.7;
      b.mesh.rotation.z = -0.22 - 0.08 * Math.sin(a * 2.0 + b.phase);

      // Alternate between thermal gliding and active wingbeats
      const glideMix = THREE.MathUtils.smoothstep(
        Math.sin(time * 0.45 + b.phase * 2.0),
        -0.25,
        0.45
      );
      const flapPhase = time * b.flapSpeed + b.phase;
      const innerFlap = Math.sin(flapPhase) * 0.42;
      const outerFlap = Math.sin(flapPhase - 0.65) * 0.52 - 0.12;

      const innerAngle = THREE.MathUtils.lerp(0.14, innerFlap, glideMix);
      const outerAngle = THREE.MathUtils.lerp(-0.22, outerFlap, glideMix);

      b.leftInner.rotation.z = innerAngle;
      b.leftOuter.rotation.z = outerAngle;
      b.rightInner.rotation.z = innerAngle;
      b.rightOuter.rotation.z = outerAngle;
    }
  }

  return { setTimeOfDay, updateAtmosphere };
}

/**
 * Synthesizes gentle ocean wave surf audio using Web Audio API.
 */
export function createOceanAudio() {
  let ctx = null;
  let masterGain = null;
  let playing = false;

  function start() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const bufferSize = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0;

      noise.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      noise.start();
      lfo.start();
    }

    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    masterGain.gain.setTargetAtTime(0.28, ctx.currentTime, 0.5);
    playing = true;
  }

  function stop() {
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.4);
    }
    playing = false;
  }

  function toggle() {
    if (playing) {
      stop();
    } else {
      start();
    }
    return playing;
  }

  return { toggle };
}
