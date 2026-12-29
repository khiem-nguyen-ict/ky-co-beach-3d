import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createTerrain, getTerrainHeight } from './scene/terrain.js';
import { createRocks } from './scene/rocks.js';
import { createWater } from './scene/water.js';
import { createPier } from './scene/pier.js';
import { createVegetation } from './scene/vegetation.js';
import { createProps } from './scene/props.js';
import { createAtmosphere, createOceanAudio } from './scene/atmosphere.js';
import { createFish } from './scene/fish.js';

// Surfaces thinner than one pixel (e.g. the pier rails) can make three.js normalize a zero
// vector in its bump-map shader. The resulting NaN pixel is smeared into a white patch by bloom.
THREE.ShaderChunk.bumpmap_pars_fragment = THREE.ShaderChunk.bumpmap_pars_fragment.replace(
  'return normalize( abs( fDet ) * surf_norm - vGrad );',
  `vec3 bumped = abs( fDet ) * surf_norm - vGrad;
		return dot( bumped, bumped ) > 1e-20 ? normalize( bumped ) : surf_norm;`
);

const CAMERA_PRESETS = {
  panorama: {
    pos: new THREE.Vector3(46, 32, 72),
    target: new THREE.Vector3(-4, 2, 4),
  },
  pier: {
    pos: new THREE.Vector3(-24, 5.5, -14),
    target: new THREE.Vector3(-15, 2.2, 24),
  },
  beach: {
    pos: new THREE.Vector3(27, 7, -15),
    target: new THREE.Vector3(8, 4.5, -32),
  },
  arch: {
    pos: new THREE.Vector3(29.5, 6, 12),
    target: new THREE.Vector3(38, 3.5, 40),
  },
  boats: {
    pos: new THREE.Vector3(-11, 3.4, 2),
    target: new THREE.Vector3(4, 0.8, 16),
  },
};

function init() {
  const canvas = document.getElementById('scene-canvas');

  // Renderer
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // Scene & Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / window.innerHeight,
    0.4,
    1200
  );
  camera.position.copy(CAMERA_PRESETS.panorama.pos);

  // Post-processing pipeline (HDR HalfFloat + MSAA -> Bloom -> ACESFilmic OutputPass)
  const renderTarget = new THREE.WebGLRenderTarget(
    window.innerWidth * pixelRatio,
    window.innerHeight * pixelRatio,
    {
      type: THREE.HalfFloatType,
      samples: renderer.capabilities.isWebGL2 ? 4 : 0,
    }
  );
  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(window.innerWidth, window.innerHeight);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.22,
    0.42,
    0.92
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(CAMERA_PRESETS.panorama.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 6;
  controls.maxDistance = 190;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0.45;
  controls.update();

  // Build Scene Layers
  const terrain = createTerrain();
  scene.add(terrain);

  const rocks = createRocks();
  scene.add(rocks);

  const { uniforms: waterUniforms } = createWater(scene);

  const { group: pierGroup, lanternMat } = createPier();
  scene.add(pierGroup);

  const { group: vegGroup, updateVegetation } = createVegetation();
  scene.add(vegGroup);

  const { group: propsGroup, bulbMat, updateProps } = createProps();
  scene.add(propsGroup);

  const { group: fishGroup, updateFish } = createFish();
  scene.add(fishGroup);

  const { setTimeOfDay, updateAtmosphere } = createAtmosphere(
    scene,
    renderer,
    waterUniforms,
    [lanternMat, bulbMat]
  );

  // Camera Transition State
  let transition = null;
  function flyToPreset(key) {
    const preset = CAMERA_PRESETS[key];
    if (!preset) return;
    transition = {
      startPos: camera.position.clone(),
      endPos: preset.pos.clone(),
      startTarget: controls.target.clone(),
      endTarget: preset.target.clone(),
      progress: 0,
      duration: 1.35,
    };
  }

  // Stop transition if user grabs the camera
  controls.addEventListener('start', () => {
    transition = null;
  });

  // UI Wiring
  const presetBtns = document.querySelectorAll('#camera-presets .pill');
  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      presetBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      flyToPreset(btn.dataset.preset);
    });
  });

  const timeBtns = document.querySelectorAll('#time-presets .pill');
  timeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      timeBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      setTimeOfDay(btn.dataset.time);
    });
  });

  const btnOrbit = document.getElementById('btn-orbit');
  btnOrbit.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    btnOrbit.classList.toggle('active', controls.autoRotate);
  });

  const oceanAudio = createOceanAudio();
  const btnAudio = document.getElementById('btn-audio');
  const iconOff = document.getElementById('icon-audio-off');
  const iconOn = document.getElementById('icon-audio-on');
  btnAudio.addEventListener('click', () => {
    const isPlaying = oceanAudio.toggle();
    btnAudio.classList.toggle('active', isPlaying);
    iconOff.classList.toggle('hidden', isPlaying);
    iconOn.classList.toggle('hidden', !isPlaying);
  });

  const btnHud = document.getElementById('btn-hud');
  btnHud.addEventListener('click', () => {
    document.body.classList.toggle('hud-hidden');
    btnHud.classList.toggle('active', document.body.classList.contains('hud-hidden'));
  });

  // Resize Handler
  window.addEventListener('resize', () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    composer.setSize(width, height);
    bloomPass.resolution.set(width, height);
  });

  // Fade out loading screen once first frame is ready
  const loadingScreen = document.getElementById('loading-screen');
  requestAnimationFrame(() => {
    setTimeout(() => {
      loadingScreen.classList.add('fade-out');
    }, 300);
  });

  // Animation Loop
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    // Update smooth camera preset flight
    if (transition) {
      transition.progress += dt / transition.duration;
      const t = Math.min(transition.progress, 1.0);
      // Cubic ease-in-out
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(transition.startPos, transition.endPos, ease);
      controls.target.lerpVectors(transition.startTarget, transition.endTarget, ease);
      if (t >= 1.0) {
        transition = null;
      }
    }

    controls.update();

    // Prevent camera from clipping below water or terrain
    const groundY = Math.max(0, getTerrainHeight(camera.position.x, camera.position.z));
    if (camera.position.y < groundY + 1.2) {
      camera.position.y = groundY + 1.2;
    }

    // Update animated scene elements
    waterUniforms.uTime.value = elapsed;
    updateVegetation(elapsed);
    updateProps(elapsed);
    updateFish(elapsed);
    updateAtmosphere(elapsed, dt);

    composer.render();
  }

  animate();
}

init();
