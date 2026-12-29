import * as THREE from 'three';
import { getTerrainHeight, getShorelineZ } from './terrain.js';
import { getWaterHeight } from './water.js';
import { createWoodTexture, createThatchTexture } from './pier.js';

/**
 * Generates a tileable woven bamboo basketry CanvasTexture + bumpMap.
 */
function createBambooWeaveTexture({ size = 512, repeatX = 6, repeatY = 3 } = {}) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#9b763e';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  const cell = 32;
  const cols = size / cell;
  const pad = 3;

  for (let row = 0; row < cols; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cell;
      const y = row * cell;
      const horizontalOver = (row + col) % 2 === 0;
      const shade = ((row * 7 + col * 13) % 5) * 4 - 8;

      const drawStrip = (horizontal, over) => {
        const x0 = horizontal ? x : x + pad;
        const y0 = horizontal ? y + pad : y;
        const width = horizontal ? cell : cell - pad * 2;
        const height = horizontal ? cell - pad * 2 : cell;
        const grad = horizontal
          ? ctx.createLinearGradient(0, y0, 0, y0 + height)
          : ctx.createLinearGradient(x0, 0, x0 + width, 0);
        const base = horizontal ? 202 : 190;
        grad.addColorStop(0, `rgb(${base - 48 + shade}, ${base - 86 + shade}, ${base - 145 + shade})`);
        grad.addColorStop(0.38, `rgb(${base + shade}, ${base - 34 + shade}, ${base - 102 + shade})`);
        grad.addColorStop(0.72, `rgb(${base - 10 + shade}, ${base - 46 + shade}, ${base - 114 + shade})`);
        grad.addColorStop(1, `rgb(${base - 58 + shade}, ${base - 92 + shade}, ${base - 150 + shade})`);

        const segments = over ? [[0, cell]] : [[0, cell / 2 - pad / 2], [cell / 2 + pad / 2, cell]];
        for (const [start, end] of segments) {
          ctx.fillStyle = grad;
          ctx.fillRect(horizontal ? x + start : x0, horizontal ? y0 : y + start, horizontal ? end - start : width, horizontal ? height : end - start);
          bCtx.fillStyle = over ? '#d0d0d0' : '#999999';
          bCtx.fillRect(horizontal ? x + start : x0, horizontal ? y0 : y + start, horizontal ? end - start : width, horizontal ? height : end - start);
        }
        ctx.fillStyle = 'rgba(44, 27, 13, 0.32)';
        if (horizontal) {
          ctx.fillRect(x0, y0, width, 2);
          ctx.fillRect(x0, y0 + height - 2, width, 2);
        } else {
          ctx.fillRect(x0, y0, 2, height);
          ctx.fillRect(x0 + width - 2, y0, 2, height);
        }
      };

      drawStrip(!horizontalOver, false);
      drawStrip(horizontalOver, true);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

/**
 * Generates a crisp readable "KỲ CO • QUY NHƠN" wooden signboard CanvasTexture.
 */
function createSignTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich dark-stained wood background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#4e311e');
  bg.addColorStop(0.5, '#623f28');
  bg.addColorStop(1, '#442a19');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wood grain
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(25,12,4,0.22)' : 'rgba(140,95,60,0.12)';
    ctx.fillRect(0, (i / 65) * h, w, 2);
  }

  // Carved gold/cream border
  ctx.strokeStyle = '#f4d58d';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(244, 213, 141, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Main readable title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 82px "Georgia", "Times New Roman", serif';
  ctx.fillStyle = 'rgba(20, 10, 4, 0.75)';
  ctx.fillText('KỲ CO • QUY NHƠN', w / 2 + 3, h / 2 + 4);
  ctx.fillStyle = '#fff3d1';
  ctx.fillText('KỲ CO • QUY NHƠN', w / 2, h / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Creates a detailed wooden oar with shaft, T-grip, and sculpted blade.
 */
function createDetailedOar(woodMat, ropeMat) {
  const oar = new THREE.Group();

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.55, 8), woodMat);
  oar.add(shaft);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), woodMat);
  grip.rotation.z = Math.PI / 2;
  grip.position.y = 0.78;
  oar.add(grip);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.045, -0.68);
  bladeShape.quadraticCurveTo(-0.11, -0.78, -0.15, -1.12);
  bladeShape.quadraticCurveTo(0, -1.25, 0.15, -1.12);
  bladeShape.quadraticCurveTo(0.11, -0.78, 0.045, -0.68);
  bladeShape.closePath();
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(bladeShape, { depth: 0.025, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.008, bevelThickness: 0.008 }),
    woodMat
  );
  blade.position.z = -0.0125;
  oar.add(blade);

  const neckWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.07, 8), ropeMat);
  neckWrap.position.y = -0.68;
  oar.add(neckWrap);

  return oar;
}

function createLoftedHullGeometry(sections, radialSegments = 16) {
  const positions = [];
  const indices = [];

  for (const section of sections) {
    for (let i = 0; i <= radialSegments; i++) {
      const angle = (i / radialSegments) * Math.PI * 2;
      positions.push(
        Math.sin(angle) * section.width,
        section.bottomY + (section.topY - section.bottomY) * (0.5 + Math.cos(angle) * 0.5),
        section.z
      );
    }
  }

  for (let section = 0; section < sections.length - 1; section++) {
    const start = section * (radialSegments + 1);
    const next = start + radialSegments + 1;
    for (let i = 0; i < radialSegments; i++) {
      const a = start + i;
      const b = next + i;
      const c = next + i + 1;
      const d = start + i + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Creates a traditional Vietnamese round bamboo basket boat (Thuyền Thúng)
 * with woven bamboo texture, internal bamboo ribs, rope rim ties, and detailed oar.
 */
function createBasketBoat(rimColor, sharedMats) {
  const boat = new THREE.Group();
  const { bambooMat, bambooInnerMat, seatMat, ropeMat } = sharedMats;

  const rimMat = new THREE.MeshStandardMaterial({ color: '#b8874a', roughness: 0.82 });
  const trimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.72 });

  // Woven shell folds over the reinforced rim and returns to a shallow inner floor.
  const points = [
    new THREE.Vector2(0.0, 0.10),
    new THREE.Vector2(0.48, 0.11),
    new THREE.Vector2(0.78, 0.17),
    new THREE.Vector2(1.00, 0.32),
    new THREE.Vector2(1.12, 0.53),
    new THREE.Vector2(1.16, 0.68),
    new THREE.Vector2(1.09, 0.63),
    new THREE.Vector2(1.01, 0.47),
    new THREE.Vector2(0.83, 0.28),
    new THREE.Vector2(0.52, 0.19),
    new THREE.Vector2(0.0, 0.18),
  ];
  const hullGeo = new THREE.LatheGeometry(points, 64);
  const hull = new THREE.Mesh(hullGeo, bambooMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), bambooInnerMat);
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = 0.185;
  floorDisc.receiveShadow = true;
  boat.add(floorDisc);

  const innerFloorRim = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.018, 6, 40), bambooInnerMat);
  innerFloorRim.rotation.x = Math.PI / 2;
  innerFloorRim.position.y = 0.19;
  boat.add(innerFloorRim);

  // Internal curved bamboo structural ribs
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, 0.18, 0),
    new THREE.Vector3(0.62, 0.2, 0),
    new THREE.Vector3(0.94, 0.35, 0),
    new THREE.Vector3(1.1, 0.55, 0),
    new THREE.Vector3(1.13, 0.66, 0),
  ]);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 18, 0.018, 6, false);
  for (let i = 0; i < 20; i++) {
    const rib = new THREE.Mesh(ribGeo, bambooInnerMat);
    rib.rotation.y = (i / 20) * Math.PI * 2;
    boat.add(rib);
  }

  // Reinforcing bamboo hoops follow the curved wall beneath the weave.
  for (const [radius, y, thickness] of [[0.78, 0.17, 0.016], [0.98, 0.32, 0.018], [1.1, 0.53, 0.02]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 6, 64), bambooInnerMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    hoop.castShadow = true;
    boat.add(hoop);
  }

  const rimGeo = new THREE.TorusGeometry(1.15, 0.055, 10, 64);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = 0.68;
  rim.castShadow = true;
  boat.add(rim);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(1.105, 0.018, 6, 64), trimMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.55;
  boat.add(trim);

  // Short lashings bind the woven wall to the thick circular gunwale.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const radial = (radius, y) => new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius);
    const tieCurve = new THREE.CatmullRomCurve3([
      radial(1.105, 0.61),
      radial(1.18, 0.7),
      radial(1.16, 0.75),
      radial(1.09, 0.7),
      radial(1.105, 0.61),
    ]);
    const tie = new THREE.Mesh(new THREE.TubeGeometry(tieCurve, 8, 0.012, 5, false), ropeMat);
    boat.add(tie);
  }

  // A low cross-seat bridges the center of the circular hull.
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.055, 0.2), seatMat);
  seat.position.y = 0.34;
  seat.castShadow = true;
  boat.add(seat);
  for (const x of [-0.58, 0.58]) {
    const seatSupport = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.12), seatMat);
    seatSupport.position.set(x, 0.25, 0);
    boat.add(seatSupport);
  }

  // Detailed bamboo oar resting across rim
  const oar = createDetailedOar(seatMat, ropeMat);
  oar.rotation.z = Math.PI / 2;
  oar.rotation.y = 0.4;
  oar.position.set(0.05, 0.78, 0.25);
  boat.add(oar);

  return boat;
}

/**
 * Creates a detailed Quy Nhơn wooden excursion boat with planked hull, portholes,
 * lifebuoy ring, bow anchor rope, and shaded deck benches.
 */
function createWoodenBoat(woodTex, ropeMat) {
  const boat = new THREE.Group();

  const hullBlue = new THREE.MeshStandardMaterial({
    color: '#1d6fa5',
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.02,
    roughness: 0.62,
  });
  const trimRed = new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.55 });
  const deckWhite = new THREE.MeshStandardMaterial({ color: '#f1faee', roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a338', metalness: 0.82, roughness: 0.28 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b3a4b', metalness: 0.3, roughness: 0.15 });
  const buoyWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#f4ead7', roughness: 0.78 });

  const hullGeo = createLoftedHullGeometry([
    { z: -3.7, width: 0.04, topY: 0.88, bottomY: 0.68 },
    { z: -3.25, width: 0.34, topY: 0.84, bottomY: 0.42 },
    { z: -2.5, width: 0.78, topY: 0.8, bottomY: 0.08 },
    { z: -1.0, width: 1.08, topY: 0.78, bottomY: -0.2 },
    { z: 1.0, width: 1.08, topY: 0.8, bottomY: -0.2 },
    { z: 2.3, width: 0.88, topY: 0.85, bottomY: -0.08 },
    { z: 3.25, width: 0.48, topY: 0.98, bottomY: 0.34 },
    { z: 3.7, width: 0.04, topY: 1.16, bottomY: 0.72 },
  ]);

  const hull = new THREE.Mesh(hullGeo, hullBlue);
  hull.position.y = 0.28;
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Gunwales and long plank seams follow the sides of the hull.
  for (const sx of [-1.08, 1.08]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 6.3), railMat);
    rail.position.set(sx, 0.82, -0.15);
    rail.castShadow = true;
    boat.add(rail);
  }
  for (const side of [-1, 1]) {
    for (const [x, y] of [[0.96, 0.48], [0.78, 0.27], [0.56, 0.08]]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 6.0), railMat);
      seam.position.set(side * x, y, -0.12);
      boat.add(seam);
    }
  }

  // Teak deck floor
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 6.4), woodMat);
  deck.position.set(0, 0.86, -0.2);
  deck.receiveShadow = true;
  boat.add(deck);

  // Red waterline stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.14, 6.5), trimRed);
  stripe.position.set(0, 0.66, -0.15);
  boat.add(stripe);

  // Cabin + sun canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.25, 2.45), deckWhite);
  cabin.position.set(0, 1.48, -0.85);
  cabin.castShadow = true;
  boat.add(cabin);

  // Brass-rimmed portholes on port & starboard sides of cabin
  const portholeRingGeo = new THREE.TorusGeometry(0.14, 0.025, 8, 16);
  const portholeGlassGeo = new THREE.CircleGeometry(0.13, 14);
  for (const side of [-1, 1]) {
    for (const pz of [-1.65, -0.85, -0.05]) {
      const ring = new THREE.Mesh(portholeRingGeo, brassMat);
      ring.rotation.y = side * (Math.PI / 2);
      ring.position.set(side * 0.9, 1.55, pz);
      boat.add(ring);

      const glass = new THREE.Mesh(portholeGlassGeo, glassMat);
      glass.rotation.y = side * (Math.PI / 2);
      glass.position.set(side * 0.905, 1.55, pz);
      boat.add(glass);
    }
  }

  // Orange-and-white lifebuoy ring mounted on starboard cabin wall
  const buoyGroup = new THREE.Group();
  const buoyBase = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 8, 20), trimRed);
  buoyGroup.add(buoyBase);
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.068, 8, 6, 0.45), buoyWhite);
    band.rotation.z = (i * Math.PI) / 2;
    buoyGroup.add(band);
  }
  buoyGroup.rotation.y = Math.PI / 2;
  buoyGroup.position.set(0.94, 1.25, -2.05);
  boat.add(buoyGroup);

  // Sun canopy + support poles
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 4.6), hullBlue);
  canopy.position.set(0, 2.22, -0.15);
  canopy.castShadow = true;
  boat.add(canopy);

  for (const sx of [-0.92, 0.92]) {
    for (const sz of [-2.25, 1.85]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6), woodMat);
      pole.position.set(sx, 1.54, sz);
      boat.add(pole);
    }
  }

  // Shaded deck benches in open aft/mid deck
  for (const bz of [0.85, 1.55]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.38), woodMat);
    bench.position.set(0, 1.18, bz);
    bench.castShadow = true;
    boat.add(bench);
    for (const lx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.32), woodMat);
      leg.position.set(lx, 1.02, bz);
      boat.add(leg);
    }
  }

  // Bow cleat & coiled anchor rope + anchor line dipping into water
  const bowCleat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), brassMat);
  bowCleat.position.set(0, 0.96, 2.65);
  boat.add(bowCleat);

  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14 + i * 0.04, 0.02, 6, 16), ropeMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.22, 0.93, 2.25);
    boat.add(coil);
  }

  const anchorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.95, 2.68),
    new THREE.Vector3(0.08, 0.65, 3.35),
    new THREE.Vector3(0.12, -0.35, 3.75),
  ]);
  const anchorLine = new THREE.Mesh(new THREE.TubeGeometry(anchorCurve, 10, 0.022, 6, false), ropeMat);
  boat.add(anchorLine);

  return boat;
}

/**
 * Creates a thatched palm beach umbrella (Dù Lá) with layered thatch fringes,
 * two slatted loungers with rolled towels, and a side table with fresh coconuts.
 */
function createBeachUmbrellaSet(angleY, sharedMats, towelColor = '#f27059') {
  const set = new THREE.Group();
  const { poleMat, thatchMat, loungerWood, cushionMat, towelMat } = sharedMats;
  const specificTowelMat = new THREE.MeshStandardMaterial({ color: towelColor, roughness: 0.85 });

  // Umbrella pole & finial
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.75, 8), poleMat);
  pole.position.y = 1.37;
  pole.castShadow = true;
  set.add(pole);

  // 3-tier layered thatch roof with fringed lower overhang
  const tier1 = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.55, 14, 1, true), thatchMat);
  tier1.position.y = 2.45;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  set.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.52, 14, 1, true), thatchMat);
  tier2.position.y = 2.68;
  tier2.castShadow = true;
  set.add(tier2);

  const tier3 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.48, 14), thatchMat);
  tier3.position.y = 2.92;
  tier3.castShadow = true;
  set.add(tier3);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), poleMat);
  finial.position.y = 3.16;
  set.add(finial);

  // Two sun loungers with cushions, headrests, and rolled towels
  for (const side of [-0.95, 0.95]) {
    const lounger = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 1.92), loungerWood);
    base.position.y = 0.25;
    base.castShadow = true;
    lounger.add(base);

    // Legs
    for (const lz of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.07), poleMat);
      leg.position.set(0, 0.11, lz);
      lounger.add(leg);
    }

    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.35), cushionMat);
    cushion.position.set(0, 0.35, 0.2);
    lounger.add(cushion);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.6), cushionMat);
    backrest.position.set(0, 0.52, -0.68);
    backrest.rotation.x = 0.55;
    lounger.add(backrest);

    // Rolled beach towel on the lounger foot/head
    const towel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.48, 10),
      side < 0 ? specificTowelMat : towelMat
    );
    towel.rotation.z = Math.PI / 2;
    towel.position.set(0, 0.44, 0.65);
    towel.castShadow = true;
    lounger.add(towel);

    lounger.position.set(side, 0, 0.35);
    set.add(lounger);
  }

  // Central round wooden side table with two fresh coconuts & straws
  const table = new THREE.Group();
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), loungerWood);
  tableTop.position.y = 0.42;
  tableTop.castShadow = true;
  table.add(tableTop);
  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.42, 8), poleMat);
  tableLeg.position.y = 0.21;
  table.add(tableLeg);

  const coconutMat = new THREE.MeshStandardMaterial({ color: '#588157', roughness: 0.65 });
  const strawMat = new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.4 });
  for (const [cx, cz] of [[-0.09, -0.04], [0.09, 0.05]]) {
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), coconutMat);
    coco.scale.set(1, 1.15, 1);
    coco.position.set(cx, 0.51, cz);
    table.add(coco);

    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 5), strawMat);
    straw.position.set(cx + 0.02, 0.61, cz);
    straw.rotation.z = -0.25;
    table.add(straw);
  }
  table.position.set(0, 0, 0.35);
  set.add(table);

  set.rotation.y = angleY;
  return set;
}

/**
 * Creates a detailed sit-on-top kayak with cockpit seat and double-bladed paddle.
 */
function createKayak(color, woodMat) {
  const kayak = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color, roughness: 0.42 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: '#222629', roughness: 0.7 });
  const highlightMat = new THREE.MeshStandardMaterial({ color: '#f3e5c8', roughness: 0.42 });

  const hullGeo = createLoftedHullGeometry([
    { z: -1.82, width: 0.015, topY: 0.12, bottomY: 0.06 },
    { z: -1.55, width: 0.12, topY: 0.18, bottomY: -0.02 },
    { z: -1.05, width: 0.23, topY: 0.22, bottomY: -0.12 },
    { z: -0.35, width: 0.33, topY: 0.24, bottomY: -0.17 },
    { z: 0.55, width: 0.33, topY: 0.24, bottomY: -0.17 },
    { z: 1.2, width: 0.25, topY: 0.21, bottomY: -0.12 },
    { z: 1.65, width: 0.13, topY: 0.17, bottomY: -0.02 },
    { z: 1.82, width: 0.015, topY: 0.12, bottomY: 0.06 },
  ]);

  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  kayak.add(hull);

  // Recessed cockpit, raised coaming, and deck seams.
  const cockpitFloor = new THREE.Mesh(new THREE.CircleGeometry(0.24, 32), darkTrim);
  cockpitFloor.rotation.x = -Math.PI / 2;
  cockpitFloor.scale.set(0.68, 1, 1);
  cockpitFloor.position.set(0, 0.238, -0.08);
  kayak.add(cockpitFloor);

  const cockpitRim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 32), darkTrim);
  cockpitRim.rotation.x = Math.PI / 2;
  cockpitRim.scale.set(0.72, 1, 1);
  cockpitRim.position.set(0, 0.25, -0.08);
  kayak.add(cockpitRim);

  for (const side of [-1, 1]) {
    const deckSeamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.08, 0.13, -1.55),
      new THREE.Vector3(side * 0.22, 0.21, -0.85),
      new THREE.Vector3(side * 0.31, 0.24, 0.45),
      new THREE.Vector3(side * 0.2, 0.19, 1.45),
    ]);
    const deckSeam = new THREE.Mesh(new THREE.TubeGeometry(deckSeamCurve, 24, 0.009, 5, false), highlightMat);
    kayak.add(deckSeam);
  }

  for (const sz of [-1.55, 1.55]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 12), darkTrim);
    handle.rotation.y = Math.PI / 2;
    handle.position.set(0, 0.14, sz);
    kayak.add(handle);
  }

  // Molded seat and inclined back support within the cockpit.
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.34), darkTrim);
  seat.position.set(0, 0.25, -0.1);
  kayak.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.04), darkTrim);
  backrest.position.set(0, 0.34, -0.3);
  backrest.rotation.x = -0.25;
  kayak.add(backrest);

  // Flush deck hatches and crossed bow deck lines.
  for (const z of [-1.02, 0.86]) {
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 24), hullMat);
    hatch.scale.set(0.82, 1, 1.12);
    hatch.position.set(0, 0.22, z);
    kayak.add(hatch);
    const hatchRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 24), darkTrim);
    hatchRim.scale.set(0.82, 1, 1.12);
    hatchRim.rotation.x = Math.PI / 2;
    hatchRim.position.set(0, 0.24, z);
    kayak.add(hatchRim);
  }

  for (const z of [0.35, 0.58]) {
    const bungeeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.21, z - 0.12),
      new THREE.Vector3(0, 0.29, z),
      new THREE.Vector3(0.22, 0.21, z + 0.12),
    ]);
    kayak.add(new THREE.Mesh(new THREE.TubeGeometry(bungeeCurve, 10, 0.009, 5, false), darkTrim));
  }

  // Double-bladed paddle resting across the kayak, with broad shaped blades.
  const paddle = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.2, 8), woodMat);
  paddle.add(shaft);
  for (const py of [-0.94, 0.94]) {
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.075, -0.2);
    bladeShape.quadraticCurveTo(-0.14, -0.02, -0.105, 0.2);
    bladeShape.quadraticCurveTo(0, 0.25, 0.105, 0.2);
    bladeShape.quadraticCurveTo(0.14, -0.02, 0.075, -0.2);
    bladeShape.closePath();
    const blade = new THREE.Mesh(
      new THREE.ExtrudeGeometry(bladeShape, { depth: 0.02, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.006, bevelThickness: 0.006 }),
      darkTrim
    );
    blade.position.set(0, py, -0.01);
    if (py < 0) blade.rotation.y = 0.45;
    paddle.add(blade);
  }
  paddle.rotation.z = Math.PI / 2;
  paddle.rotation.y = 0.22;
  paddle.position.set(0.05, 0.21, 0.25);
  kayak.add(paddle);

  return kayak;
}

/**
 * Creates a cozy beachside wooden refreshment hut with "KỲ CO • QUY NHƠN" sign.
 */
function createBeachHut(woodTex, thatchTex) {
  const hut = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7c5338',
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.88,
  });
  const counterMat = new THREE.MeshStandardMaterial({
    color: '#b5845c',
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.02,
    roughness: 0.8,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: thatchTex.map,
    bumpMap: thatchTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff1b8',
    emissive: '#ffaa33',
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });

  // Floor deck
  const floor = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.3, 4.4), woodMat);
  floor.position.y = 0.15;
  floor.castShadow = true;
  floor.receiveShadow = true;
  hut.add(floor);

  // Corner posts
  for (const px of [-2.9, 2.9]) {
    for (const pz of [-1.9, 1.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.8, 8), woodMat);
      post.position.set(px, 1.55, pz);
      post.castShadow = true;
      hut.add(post);
    }
  }

  // Back wall & bar counter
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.4, 0.15), woodMat);
  backWall.position.set(0, 1.4, -1.9);
  backWall.castShadow = true;
  hut.add(backWall);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.05, 0.65), counterMat);
  counter.position.set(0, 0.8, 1.55);
  counter.castShadow = true;
  hut.add(counter);

  // 3 Wooden bar stools in front of counter
  for (const sx of [-1.6, 0, 1.6]) {
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 10), counterMat);
    stoolTop.position.set(sx, 0.72, 2.25);
    hut.add(stoolTop);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.7, 7), woodMat);
    stoolLeg.position.set(sx, 0.36, 2.25);
    hut.add(stoolLeg);
  }

  // Layered thatched hip roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.9, 4), thatchMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.2, 1.0, 0.95);
  roof.position.set(0, 3.65, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  hut.add(roof);

  // Crisp readable "KỲ CO • QUY NHƠN" wooden sign mounted on front eaves
  const signTex = createSignTexture();
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.85, 0.1),
    [
      woodMat,
      woodMat,
      woodMat,
      woodMat,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }),
      woodMat,
    ]
  );
  signBoard.position.set(0, 2.48, 2.18);
  signBoard.castShadow = true;
  hut.add(signBoard);

  // Warm string bulbs along the front eaves
  const bulbGeo = new THREE.SphereGeometry(0.08, 8, 8);
  for (let i = -4; i <= 4; i++) {
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(i * 0.68, 2.96 - Math.cos(i * 0.35) * 0.1, 2.16);
    hut.add(bulb);
  }

  // ---------- Bar contents ----------
  const barGroup = new THREE.Group();
  hut.add(barGroup);

  // Beer label texture
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 256; labelCanvas.height = 128;
  const lctx = labelCanvas.getContext('2d');
  lctx.fillStyle = '#f5e6c8';
  lctx.fillRect(0,0,256,128);
  lctx.fillStyle = '#d4a017';
  lctx.fillRect(0,0,256,24);
  lctx.fillRect(0,104,256,24);
  lctx.fillStyle = '#1a3a5c';
  lctx.font = 'bold 34px sans-serif';
  lctx.textAlign='center'; lctx.textBaseline='middle';
  lctx.fillText('BIA QUY NHƠN', 128, 64);
  lctx.font = 'bold 16px sans-serif';
  lctx.fillStyle = '#2d6a4f';
  lctx.fillText('KỲ CO', 128, 90);
  // palm/wave
  lctx.strokeStyle = '#2d6a4f'; lctx.lineWidth=3;
  lctx.beginPath(); lctx.moveTo(40,110); lctx.quadraticCurveTo(80,95,120,110); lctx.stroke();
  lctx.beginPath(); lctx.moveTo(136,110); lctx.quadraticCurveTo(176,95,216,110); lctx.stroke();
  const beerLabelTex = new THREE.CanvasTexture(labelCanvas);
  beerLabelTex.colorSpace = THREE.SRGBColorSpace;

  const glassMat = new THREE.MeshPhysicalMaterial({ color:'#cfe8ff', roughness:0.05, transmission:0.9, thickness:0.3, transparent:true });
  const amberMat = new THREE.MeshStandardMaterial({ color:'#d4a017', roughness:0.35 });
  const greenGlassMat = new THREE.MeshStandardMaterial({ color:'#2d6a4f', roughness:0.3, transparent:true, opacity:0.85 });
  const clearGlassMat = new THREE.MeshStandardMaterial({ color:'#e8f4f8', roughness:0.2, transparent:true, opacity:0.7 });
  const coconutMat = new THREE.MeshStandardMaterial({ color:'#588157', roughness:0.65 });
  const strawMat = new THREE.MeshStandardMaterial({ color:'#ff595e', roughness:0.4 });
  const fruitYellow = new THREE.MeshStandardMaterial({ color:'#ffca3a', roughness:0.5 });
  const fruitOrange = new THREE.MeshStandardMaterial({ color:'#ff8c42', roughness:0.5 });
  const fruitPink = new THREE.MeshStandardMaterial({ color:'#ff6b9d', roughness:0.5 });
  const bananaMat = new THREE.MeshStandardMaterial({ color:'#ffe66d', roughness:0.6 });
  const mintMat = new THREE.MeshStandardMaterial({ color:'#2d6a4f', roughness:0.6 });
  const limeMat = new THREE.MeshStandardMaterial({ color:'#95d5b2', roughness:0.5 });
  const umbrellaMat = new THREE.MeshStandardMaterial({ color:'#ff595e', roughness:0.4 });

  // bottle helper
  function makeBottle(variant='amber', h=0.30) {
    const g = new THREE.Group();
    const bodyMat = variant==='amber' ? amberMat : (variant==='green' ? greenGlassMat : clearGlassMat);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.03, h*0.72, 10), bodyMat);
    body.position.y = h*0.36; g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.028, h*0.22, 8), bodyMat);
    neck.position.y = h*0.78; g.add(neck);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016,0.016,0.012,8), new THREE.MeshStandardMaterial({color:'#c0c0c0',metalness:0.8,roughness:0.3}));
    cap.position.y = h*0.9; g.add(cap);
    // label band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.031,0.031,0.06,10), new THREE.MeshStandardMaterial({map:beerLabelTex, roughness:0.4}));
    band.position.y = h*0.4; g.add(band);
    return g;
  }

  // Shelves along back wall
  for (const y of [1.15,1.65,2.15]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.5,0.06,0.26), woodMat);
    shelf.position.set(0, y, -1.70);
    shelf.castShadow = true; shelf.receiveShadow = true;
    barGroup.add(shelf);
    // side supports
    for (const sx of [-2.25,2.25]) {
      const sup = new THREE.Mesh(new THREE.BoxGeometry(0.08,0.06,0.26), woodMat);
      sup.position.set(sx, y-0.06, -1.70);
      barGroup.add(sup);
    }
    // front lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(4.5,0.04,0.03), woodMat);
    lip.position.set(0, y+0.03, -1.575);
    barGroup.add(lip);
  }

  // Beer crate on counter left
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.7,0.12,0.45), woodMat);
  crate.position.set(-1.85, 1.385, 1.62);
  crate.castShadow=true; barGroup.add(crate);
  // 6 bottles 2x3
  for (let ix=0; ix<2; ix++) for (let iz=0; iz<3; iz++) {
    const b = makeBottle(ix%2?'green':'amber', 0.30);
    b.position.set(-2.05+ix*0.35, 1.445, 1.48+iz*0.1);
    barGroup.add(b);
  }
  // bottle opener
  const opener = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.02,0.04), new THREE.MeshStandardMaterial({color:'#c0c0c0',metalness:0.8,roughness:0.3}));
  opener.position.set(-1.85,1.335,1.82); barGroup.add(opener);

  // shelves bottles
  const shelfBottlePositions = [[-1.8,1.185,-1.68],[-0.6,1.185,-1.68],[0.6,1.185,-1.68],[1.8,1.185,-1.68],
    [-1.2,1.685,-1.68],[0.0,1.685,-1.68],[1.2,1.685,-1.68],
    [-1.5,2.185,-1.68],[0.0,2.185,-1.68],[1.5,2.185,-1.68]];
  for (let i=0;i<shelfBottlePositions.length;i++) {
    const p=shelfBottlePositions[i];
    const v = i%3===0?'green':(i%3===1?'amber':'clear');
    const b = makeBottle(v, 0.28);
    b.position.set(p[0], p[1], p[2]);
    barGroup.add(b);
  }

  // Keg + tap on back-left
  const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,0.55,12), new THREE.MeshStandardMaterial({color:'#8a8a8a',metalness:0.7,roughness:0.3}));
  keg.position.set(-2.25,0.575,-1.6); keg.castShadow=true; barGroup.add(keg);
  const tapTower = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.5,0.12), new THREE.MeshStandardMaterial({color:'#c0c0c0',metalness:0.8,roughness:0.3}));
  tapTower.position.set(-2.25,1.10,-1.45); barGroup.add(tapTower);
  for (const tx of [-0.04,0.04]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,0.18,6), new THREE.MeshStandardMaterial({color:'#1a1a1a',roughness:0.6}));
    handle.position.set(-2.25+tx,1.32,-1.45); handle.rotation.z=Math.PI/2; barGroup.add(handle);
  }
  // 2 filled beer glasses on counter near keg
  for (const gx of [-2.0,-1.7]) {
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.035,0.12,8), glassMat);
    glass.position.set(gx,1.385,1.35); barGroup.add(glass);
    const beer = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.03,0.09,8), amberMat);
    beer.position.set(gx,1.37,1.35); barGroup.add(beer);
  }

  // Coconuts on counter (3) + 1 on crate
  for (const [cx,cz] of [[0.5,1.6],[0.85,1.6],[1.15,1.6]]) {
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.075,10,8), coconutMat);
    coco.scale.set(1,1.15,1); coco.position.set(cx,1.411, cz); barGroup.add(coco);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.006,0.16,5), strawMat);
    straw.position.set(cx+0.02,1.50,cz); straw.rotation.z=-0.25; barGroup.add(straw);
  }
  const cocoCrate = new THREE.Mesh(new THREE.SphereGeometry(0.075,10,8), coconutMat);
  cocoCrate.scale.set(1,1.15,1); cocoCrate.position.set(-1.6,1.53,1.62); barGroup.add(cocoCrate);
  const straw2 = new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.006,0.16,5), strawMat);
  straw2.position.set(-1.58,1.63,1.62); straw2.rotation.z=-0.25; barGroup.add(straw2);
  // coconut water glass
  const cwGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.04,0.14,8), glassMat);
  cwGlass.position.set(0.15,1.395,1.35); barGroup.add(cwGlass);
  const cwLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.035,0.10,8), new THREE.MeshStandardMaterial({color:'#cfe8a0',roughness:0.3}));
  cwLiquid.position.set(0.15,1.375,1.35); barGroup.add(cwLiquid);

  // Fruit tray on counter right
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.05,0.4), woodMat);
  tray.position.set(1.35,1.35,1.62); barGroup.add(tray);
  // pineapple
  const pine = new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.07,0.18,8), fruitYellow);
  pine.position.set(1.1,1.465,1.62); barGroup.add(pine);
  // crown in green (no wasted clone)
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.09,0.12,8), new THREE.MeshStandardMaterial({color:'#2d6a4f',roughness:0.6}));
  crown.position.set(1.1,1.58,1.62); barGroup.add(crown);
  // papaya
  const papaya = new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8), fruitPink);
  papaya.scale.set(1,1.3,0.9); papaya.position.set(1.35,1.466,1.55); barGroup.add(papaya);
  // mango
  const mango = new THREE.Mesh(new THREE.SphereGeometry(0.06,10,8), fruitOrange);
  mango.position.set(1.55,1.435,1.68); barGroup.add(mango);
  // banana bunch
  for (let i=0;i<4;i++) {
    const ban = new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.018,0.14,6), bananaMat);
    ban.position.set(1.3+i*0.05,1.445,1.72); ban.rotation.z=0.4; barGroup.add(ban);
  }

  // Cocktails
  function makeCocktail(liquidColor) {
    const g=new THREE.Group();
    const gl=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.03,0.16,8), glassMat);
    gl.position.y=0.08; g.add(gl);
    const liq=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.025,0.10,8), new THREE.MeshStandardMaterial({color:liquidColor,roughness:0.2,transparent:true,opacity:0.85}));
    liq.position.y=0.06; g.add(liq);
    // ice
    for (let i=0;i<3;i++){
      const ice=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.02,0.02), clearGlassMat);
      ice.position.set((i-1)*0.015,0.10,i*0.01); g.add(ice);
    }
    // garnish lime wheel
    const lime=new THREE.Mesh(new THREE.TorusGeometry(0.02,0.006,6,12), limeMat);
    lime.position.set(0.02,0.17,0); lime.rotation.x=Math.PI/2; g.add(lime);
    // umbrella
    const stick=new THREE.Mesh(new THREE.CylinderGeometry(0.003,0.003,0.12,4), new THREE.MeshStandardMaterial({color:'#fff',roughness:0.5}));
    stick.position.set(-0.02,0.20,0); stick.rotation.z=0.3; g.add(stick);
    for (let i=0;i<3;i++){
      const panel=new THREE.Mesh(new THREE.PlaneGeometry(0.04,0.03), umbrellaMat);
      panel.position.set(-0.02,0.25,0); panel.rotation.y=i*2.094; panel.rotation.x=0.6; g.add(panel);
    }
    // mint
    const mint=new THREE.Mesh(new THREE.SphereGeometry(0.015,6,6), mintMat);
    mint.position.set(0,0.17,0.01); g.add(mint);
    return g;
  }
  const c1=makeCocktail('#ff8c42'); c1.position.set(0.15,1.345,1.62); barGroup.add(c1);
  const c2=makeCocktail('#ff6b9d'); c2.position.set(1.6,0.745,2.25); barGroup.add(c2);
  const c3=makeCocktail('#4cc9f0'); c3.position.set(-0.3,1.345,1.62); barGroup.add(c3);

  // Point light
  const light = new THREE.PointLight(0xffb36b, 4, 9, 2);
  light.position.set(0,2.2,0.2);
  hut.add(light);

  return { hut, bulbMat };
}

/**
 * Populates boats, beach umbrellas, kayaks, and the beachside hut.
 */
export function createProps() {
  const group = new THREE.Group();
  const floatingBoats = [];

  const woodTex = createWoodTexture({ baseColor: '#9b734e', grainColor: '#634328', plankCount: 6, repeatX: 2, repeatY: 2 });
  const thatchTex = createThatchTexture({ repeatX: 4, repeatY: 2 });
  const bambooTex = createBambooWeaveTexture({ repeatX: 6, repeatY: 3 });

  const sharedBasketMats = {
    bambooMat: new THREE.MeshStandardMaterial({
      map: bambooTex.map,
      bumpMap: bambooTex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.86,
      side: THREE.DoubleSide,
    }),
    bambooInnerMat: new THREE.MeshStandardMaterial({
      color: '#d8ba82',
      map: bambooTex.map,
      bumpMap: bambooTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.84,
    }),
    seatMat: new THREE.MeshStandardMaterial({
      color: '#7f5539',
      map: woodTex.map,
      roughness: 0.85,
    }),
    ropeMat: new THREE.MeshStandardMaterial({
      color: '#c6aa74',
      roughness: 0.95,
    }),
  };

  // 1. Floating Thuyền Thúng (Basket Boats) in the calm turquoise bay
  const basketConfigs = [
    { x: -6, z: 7, rim: '#00b4d8', yaw: 0.4 },
    { x: -2.5, z: 10.5, rim: '#f77f00', yaw: 1.8 },
    { x: 18, z: 9, rim: '#2ec4b6', yaw: -0.7 },
    { x: 22.5, z: 6.5, rim: '#e63946', yaw: 2.3 },
  ];
  for (const cfg of basketConfigs) {
    const b = createBasketBoat(cfg.rim, sharedBasketMats);
    b.position.set(cfg.x, 0.05, cfg.z);
    b.rotation.y = cfg.yaw;
    group.add(b);
    floatingBoats.push({ mesh: b, baseX: cfg.x, baseZ: cfg.z, baseYaw: cfg.yaw, phase: cfg.x * 0.3, yOffset: -0.14 });
  }

  // Two basket boats pulled up onto the dry sand
  for (const [bx, rot] of [[25, 0.5], [28.2, -0.3]]) {
    const bz = getShorelineZ(bx) - 3.2;
    const by = getTerrainHeight(bx, bz);
    const b = createBasketBoat('#2a9d8f', sharedBasketMats);
    b.position.set(bx, by + 0.02, bz);
    b.rotation.set(0.12, rot, 0.08);
    group.add(b);
  }

  // 2. Wooden Excursion Boat moored near the pier
  const woodenBoat = createWoodenBoat(woodTex, sharedBasketMats.ropeMat);
  const wbX = -3.5;
  const wbZ = 25;
  woodenBoat.position.set(wbX, 0.0, wbZ);
  woodenBoat.rotation.y = -0.35;
  group.add(woodenBoat);
  floatingBoats.push({ mesh: woodenBoat, baseX: wbX, baseZ: wbZ, baseYaw: -0.35, phase: 1.4, yOffset: 0.06 });

  // 3. Thatched Beach Umbrellas & Loungers curving along the sand
  const sharedUmbrellaMats = {
    poleMat: new THREE.MeshStandardMaterial({ color: '#7f5539', roughness: 0.85 }),
    thatchMat: new THREE.MeshStandardMaterial({
      map: thatchTex.map,
      bumpMap: thatchTex.bumpMap,
      bumpScale: 0.05,
      roughness: 0.94,
      side: THREE.DoubleSide,
    }),
    loungerWood: new THREE.MeshStandardMaterial({
      color: '#a47148',
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.8,
    }),
    cushionMat: new THREE.MeshStandardMaterial({ color: '#f8f9fa', roughness: 0.72 }),
    towelMat: new THREE.MeshStandardMaterial({ color: '#38d3c4', roughness: 0.85 }),
  };

  const umbrellaXs = [-28, -21, -7, 1, 9, 17, 34];
  const towelPalette = ['#f27059', '#ffbe0b', '#3a86ff', '#fb5607', '#2ec4b6', '#e63946', '#ff9f1c'];
  umbrellaXs.forEach((ux, idx) => {
    const uz = getShorelineZ(ux) - 6.8;
    const uy = getTerrainHeight(ux, uz);
    const facingAngle = -ux * 0.012;
    const set = createBeachUmbrellaSet(facingAngle, sharedUmbrellaMats, towelPalette[idx % towelPalette.length]);
    set.position.set(ux, uy - 0.05, uz);
    group.add(set);
  });

  // 4. Detailed Colorful Kayaks with Paddles resting on the sand near the hut
  const kayakColors = ['#ff595e', '#ffca3a', '#1982c4'];
  kayakColors.forEach((col, idx) => {
    const kx = 12 + idx * 1.45;
    const kz = getShorelineZ(kx) - 4.0;
    const ky = getTerrainHeight(kx, kz);
    const kayak = createKayak(col, sharedBasketMats.seatMat);
    kayak.rotation.x = -0.06;
    kayak.position.set(kx, ky + 0.22, kz);
    group.add(kayak);
  });

  // 5. Beachside Refreshment Hut
  const { hut, bulbMat } = createBeachHut(woodTex, thatchTex);
  const hutX = 4;
  const hutZ = getShorelineZ(hutX) - 14.5;
  const hutY = getTerrainHeight(hutX, hutZ);
  hut.position.set(hutX, hutY - 0.05, hutZ);
  group.add(hut);

  function updateProps(time) {
    for (const item of floatingBoats) {
      const wy = getWaterHeight(item.baseX, item.baseZ, time);
      item.mesh.position.y = wy + item.yOffset;
      item.mesh.rotation.z = Math.sin(time * 1.4 + item.phase) * 0.055;
      item.mesh.rotation.x = Math.cos(time * 1.1 + item.phase) * 0.045;
      item.mesh.rotation.y = item.baseYaw + Math.sin(time * 0.4 + item.phase) * 0.04;
    }
  }

  return { group, bulbMat, updateProps };
}
