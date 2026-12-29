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

      if (horizontalOver) {
        // Horizontal bamboo strip
        const grad = ctx.createLinearGradient(0, y + pad, 0, y + cell - pad);
        grad.addColorStop(0, '#9d7942');
        grad.addColorStop(0.5, `rgb(${205 + shade}, ${168 + shade}, ${102 + shade})`);
        grad.addColorStop(1, '#8c6935');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y + pad, cell, cell - pad * 2);

        bCtx.fillStyle = '#d4d4d4';
        bCtx.fillRect(x, y + pad, cell, cell - pad * 2);

        // Edge shadow at crossing
        ctx.fillStyle = 'rgba(40, 25, 10, 0.25)';
        ctx.fillRect(x, y + pad, 3, cell - pad * 2);
        ctx.fillRect(x + cell - 3, y + pad, 3, cell - pad * 2);
      } else {
        // Vertical bamboo strip
        const grad = ctx.createLinearGradient(x + pad, 0, x + cell - pad, 0);
        grad.addColorStop(0, '#96723b');
        grad.addColorStop(0.5, `rgb(${194 + shade}, ${156 + shade}, ${92 + shade})`);
        grad.addColorStop(1, '#846230');
        ctx.fillStyle = grad;
        ctx.fillRect(x + pad, y, cell - pad * 2, cell);

        bCtx.fillStyle = '#b8b8b8';
        bCtx.fillRect(x + pad, y, cell - pad * 2, cell);

        ctx.fillStyle = 'rgba(40, 25, 10, 0.25)';
        ctx.fillRect(x + pad, y, cell - pad * 2, 3);
        ctx.fillRect(x + pad, y + cell - 3, cell - pad * 2, 3);
      }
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

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.024), woodMat);
  blade.position.y = -0.98;
  oar.add(blade);

  const neckWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.07, 8), ropeMat);
  neckWrap.position.y = -0.68;
  oar.add(neckWrap);

  return oar;
}

/**
 * Creates a traditional Vietnamese round bamboo basket boat (Thuyền Thúng)
 * with woven bamboo texture, internal bamboo ribs, rope rim ties, and detailed oar.
 */
function createBasketBoat(rimColor, sharedMats) {
  const boat = new THREE.Group();
  const { bambooMat, bambooInnerMat, seatMat, ropeMat } = sharedMats;

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.55,
  });

  // Solid bowl profile via LatheGeometry (y=0 at bottom, y=0.68 at rim)
  const points = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.55, 0.02),
    new THREE.Vector2(0.88, 0.14),
    new THREE.Vector2(1.08, 0.38),
    new THREE.Vector2(1.16, 0.68),
  ];
  const hullGeo = new THREE.LatheGeometry(points, 48);
  const hull = new THREE.Mesh(hullGeo, bambooMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Watertight raised bamboo floor: it covers the sea surface inside the basket.
  const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 36), bambooInnerMat);
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = 0.38;
  floorDisc.receiveShadow = true;
  boat.add(floorDisc);

  // Fine inner edge and lower dry bilge panel make the floor read as a solid basket.
  const innerFloorRim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.018, 6, 36), bambooInnerMat);
  innerFloorRim.rotation.x = Math.PI / 2;
  innerFloorRim.position.y = 0.39;
  boat.add(innerFloorRim);

  const bilgeDisc = new THREE.Mesh(new THREE.CircleGeometry(0.58, 28), bambooInnerMat);
  bilgeDisc.rotation.x = -Math.PI / 2;
  bilgeDisc.position.y = 0.395;
  bilgeDisc.receiveShadow = true;
  boat.add(bilgeDisc);

  // Internal curved bamboo structural ribs
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.34, 0.38, 0),
    new THREE.Vector3(0.78, 0.4, 0),
    new THREE.Vector3(1.02, 0.48, 0),
    new THREE.Vector3(1.12, 0.64, 0),
  ]);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 14, 0.022, 6, false);
  for (let i = 0; i < 16; i++) {
    const rib = new THREE.Mesh(ribGeo, seatMat);
    rib.rotation.y = (i / 16) * Math.PI * 2;
    boat.add(rib);
  }

  // Concentric woven hoop bands around the basket wall.
  for (const [radius, y, thickness] of [[0.96, 0.28, 0.018], [1.08, 0.48, 0.022], [1.14, 0.62, 0.024]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 6, 48), seatMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    hoop.castShadow = true;
    boat.add(hoop);
  }

  // Colored gunwale rim + 16 rope lashing ties
  const rimGeo = new THREE.TorusGeometry(1.15, 0.075, 10, 28);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = 0.68;
  rim.castShadow = true;
  boat.add(rim);

  const tieGeo = new THREE.TorusGeometry(0.084, 0.016, 6, 10);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tie = new THREE.Mesh(tieGeo, ropeMat);
    tie.position.set(Math.cos(a) * 1.15, 0.68, Math.sin(a) * 1.15);
    tie.rotation.y = -a;
    boat.add(tie);
  }

  // Wooden bench plank
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.06, 0.28), seatMat);
  seat.position.y = 0.52;
  seat.castShadow = true;
  boat.add(seat);

  // Detailed bamboo oar resting across rim
  const oar = createDetailedOar(seatMat, ropeMat);
  oar.rotation.z = Math.PI / 2;
  oar.rotation.y = 0.4;
  oar.position.set(0.05, 0.74, 0.25);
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

  // Curved planked hull
  const hullGeo = new THREE.BoxGeometry(2.4, 1.15, 7.4, 4, 4, 14);
  const pos = hullGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const x = pos.getX(i);
    const taper = z > 1.0 ? Math.max(0.14, 1.0 - Math.pow((z - 1.0) / 2.8, 1.15)) : z < -2.0 ? 0.76 : 1.0;
    const keelTaper = y < 0 ? 0.65 : 1.0;
    const sheerLift = z > 1.5 ? (z - 1.5) * 0.08 : 0;
    pos.setX(i, x * taper * keelTaper);
    pos.setY(i, y + sheerLift);
  }
  hullGeo.computeVertexNormals();

  const hull = new THREE.Mesh(hullGeo, hullBlue);
  hull.position.y = 0.28;
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Plank seams and rubbing strips give the hull readable panel detail.
  for (const sx of [-1.08, 1.08]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 6.3), railMat);
    rail.position.set(sx, 0.82, -0.15);
    rail.castShadow = true;
    boat.add(rail);
  }
  for (let i = -2; i <= 2; i++) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.018, 0.026), deckWhite);
    seam.position.set(0, 0.42 + i * 0.16, -0.15);
    boat.add(seam);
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
  const highlightMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.38, transparent: true, opacity: 0.78 });

  // Sculpted tapered kayak hull
  const hullGeo = new THREE.SphereGeometry(0.36, 14, 16);
  const pos = hullGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const zScaled = z * 5.2;
    const taper = Math.max(0.12, 1.0 - Math.pow(Math.abs(z) / 0.36, 1.8) * 0.85);
    const yFlat = y > 0.08 ? 0.14 : y * 0.65;
    pos.setXYZ(i, x * taper, yFlat, zScaled);
  }
  hullGeo.computeVertexNormals();

  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  kayak.add(hull);

  // Raised cockpit rim, deck seam, and bow/stern grab handles.
  const cockpitRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), darkTrim);
  cockpitRim.rotation.x = Math.PI / 2;
  cockpitRim.scale.set(0.78, 1, 0.65);
  cockpitRim.position.set(0, 0.19, -0.1);
  kayak.add(cockpitRim);

  const deckSeamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.12, 1.3),
    new THREE.Vector3(-0.26, 0.19, 0),
    new THREE.Vector3(-0.22, 0.12, -1.3),
  ]);
  const deckSeam = new THREE.Mesh(new THREE.TubeGeometry(deckSeamCurve, 24, 0.012, 5, false), highlightMat);
  kayak.add(deckSeam);

  for (const sz of [-1.55, 1.55]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 12), darkTrim);
    handle.rotation.y = Math.PI / 2;
    handle.position.set(0, 0.16, sz);
    kayak.add(handle);
  }

  // Molded cockpit seat & backrest
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), darkTrim);
  seat.position.set(0, 0.15, -0.1);
  kayak.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.06), darkTrim);
  backrest.position.set(0, 0.26, -0.3);
  backrest.rotation.x = -0.25;
  kayak.add(backrest);

  // Double-bladed paddle resting across the kayak
  const paddle = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.15, 6), woodMat);
  paddle.add(shaft);
  for (const py of [-1.05, 1.05]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.018), darkTrim);
    blade.position.y = py;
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
