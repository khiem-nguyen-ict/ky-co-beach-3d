import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../utils/noise.js';
import { getTerrainHeight, getShorelineZ } from './terrain.js';

/**
 * Normalizes a BufferGeometry to non-indexed with position, normal, and vertex color
 * so heterogeneous parts can be cleanly merged into a single draw call.
 */
function prepareForMerge(geo, colorHex) {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  // Remove uv if inconsistent across parts
  if (nonIndexed.attributes.uv) {
    nonIndexed.deleteAttribute('uv');
  }
  const pos = nonIndexed.attributes.position;
  if (!nonIndexed.attributes.color) {
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < pos.count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return nonIndexed;
}

/**
 * Generates procedural ringed, fibrous coconut palm bark color + bump CanvasTextures.
 */
function createCoconutBarkTextures() {
  const width = 256;
  const height = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  // Base warm gray-brown bark
  ctx.fillStyle = '#735b46';
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  const rng = createRng(409);

  // Fine vertical fibrous striations
  for (let i = 0; i < 650; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const len = 12 + rng() * 48;
    const w = 0.8 + rng() * 1.8;
    const shade = rng();

    ctx.fillStyle =
      shade < 0.35
        ? 'rgba(58, 42, 30, 0.32)'
        : shade < 0.7
          ? 'rgba(138, 114, 88, 0.25)'
          : 'rgba(92, 74, 58, 0.28)';
    ctx.fillRect(x, y, w, len);

    bCtx.fillStyle = shade < 0.5 ? 'rgba(40, 40, 40, 0.35)' : 'rgba(200, 200, 200, 0.28)';
    bCtx.fillRect(x, y, w, len);
  }

  // Annular leaf-scar rings (characteristic of Cocos nucifera)
  const ringCount = 18;
  const ringSpacing = height / ringCount;
  for (let r = 0; r < ringCount; r++) {
    const baseY = r * ringSpacing + ringSpacing * 0.5;
    const waveAmp = 2.5 + rng() * 2.5;
    const wavePhase = rng() * Math.PI * 2;

    // Dark recessed scar groove
    ctx.beginPath();
    bCtx.beginPath();
    for (let x = 0; x <= width; x += 4) {
      const y = baseY + Math.sin((x / width) * Math.PI * 2 + wavePhase) * waveAmp;
      if (x === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = 'rgba(48, 34, 24, 0.75)';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(30, 30, 30, 0.85)';
    bCtx.lineWidth = 3.5;
    bCtx.stroke();

    // Lighter raised ridge just above/below the scar
    ctx.beginPath();
    bCtx.beginPath();
    for (let x = 0; x <= width; x += 4) {
      const y = baseY - 2.8 + Math.sin((x / width) * Math.PI * 2 + wavePhase) * waveAmp;
      if (x === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = 'rgba(154, 130, 104, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(225, 225, 225, 0.7)';
    bCtx.lineWidth = 2.2;
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 1.5);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 1.5);

  return { map, bumpMap };
}

/**
 * Builds a single realistic pinnate palm frond BufferGeometry:
 * curved central rachis + ~40 individual angled, drooping leaflets with vertex color gradients.
 */
function buildCoconutFrondGeometry(length = 3.4, archDroop = 1.15, leafletScale = 1.0, tintShift = 0) {
  const parts = [];

  // 1. Curved central rachis (spine) along +Y, drooping in -Z
  const rachisSegs = 16;
  const rachisCurvePoints = [];
  for (let i = 0; i <= rachisSegs; i++) {
    const t = i / rachisSegs;
    const y = (0.18 * Math.sin(t * Math.PI) - 0.35 * t * t + 0.05 * t) * length;
    const z = -Math.pow(t, 1.5) * archDroop * 1.2;
    rachisCurvePoints.push(new THREE.Vector3(0, y, z));
  }
  const rachisCurve = new THREE.CatmullRomCurve3(rachisCurvePoints);
  const rachisGeo = new THREE.TubeGeometry(rachisCurve, 16, 0.042 * leafletScale, 6, false);

  // Taper rachis toward tip and color yellowish-olive at base -> rich green toward tip
  const rNonIdx = prepareForMerge(rachisGeo, '#4d822b');
  const rPos = rNonIdx.attributes.position;
  const rCol = rNonIdx.attributes.color;
  const baseCol = new THREE.Color('#7ca135');
  const tipCol = new THREE.Color('#2f6e27');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < rPos.count; i++) {
    const py = rPos.getY(i);
    const t = THREE.MathUtils.clamp(py / length, 0, 1);
    const center = rachisCurve.getPoint(t);
    const taper = 1.0 - t * 0.78;
    rPos.setX(i, center.x + (rPos.getX(i) - center.x) * taper);
    rPos.setZ(i, center.z + (rPos.getZ(i) - center.z) * taper);

    tmpCol.copy(baseCol).lerp(tipCol, t);
    if (tintShift !== 0) {
      tmpCol.offsetHSL(tintShift * 0.03, tintShift * 0.04, tintShift * 0.03);
    }
    rCol.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
  }
  rNonIdx.computeVertexNormals();
  parts.push(rNonIdx);

  // 2. Individual angled leaflets (pinnae) along both sides of the rachis
  const pairCount = 24;
  const leafBaseCol = new THREE.Color('#246b29');
  const leafMidCol = new THREE.Color('#398e35');
  const leafTipCol = new THREE.Color('#57ab3e');

  for (let p = 0; p < pairCount; p++) {
    const t = 0.1 + (p / (pairCount - 1)) * 0.87;
    const origin = rachisCurve.getPoint(t);
    const tangent = rachisCurve.getTangent(t);

    // Length envelope: shorter near petiole & tip, longest in the middle
    const env = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const leafLen = (0.42 + 0.62 * env) * leafletScale;
    const leafWidth = (0.062 + 0.03 * env) * leafletScale;

    for (const side of [-1, 1]) {
      // Build a pointed, V-folded, drooping leaflet blade
      const lSegs = 4;
      const positions = [];
      const colors = [];

      // Local axes for leaflet: outward along side*X, swept forward along rachis tangent
      const sweep = 0.52 + t * 0.25; // forward angle toward frond tip
      const lift = 0.24 * (1 - t * 0.65); // slight upward V-angle near base
      const dir = new THREE.Vector3(
        side * 0.86,
        tangent.y * sweep + lift,
        tangent.z * sweep - 0.12 * t
      );
      if (!isFinite(dir.lengthSq()) || dir.lengthSq() === 0) dir.set(side * 0.86, lift, -0.12 * t || 1);
      dir.normalize();

      const sideVec = new THREE.Vector3(0, -tangent.z, tangent.y);
      if (!isFinite(sideVec.lengthSq()) || sideVec.lengthSq() === 0) sideVec.set(0, 1, 0);
      sideVec.normalize();

      for (let s = 0; s < lSegs; s++) {
        const u0 = s / lSegs;
        const u1 = (s + 1) / lSegs;

        const w0 = leafWidth * Math.sin(Math.pow(u0, 0.65) * Math.PI * 0.92 + 0.15) * (1 - u0 * 0.45);
        const w1 = leafWidth * (s === lSegs - 1 ? 0.03 : Math.sin(Math.pow(u1, 0.65) * Math.PI * 0.92 + 0.15) * (1 - u1 * 0.45));

        const droop0 = -u0 * u0 * leafLen * (0.32 + t * 0.22);
        const droop1 = -u1 * u1 * leafLen * (0.32 + t * 0.22);

        const p0 = origin.clone().addScaledVector(dir, u0 * leafLen);
        p0.z += droop0;
        const p1 = origin.clone().addScaledVector(dir, u1 * leafLen);
        p1.z += droop1;

        const p0L = p0.clone().addScaledVector(sideVec, -w0 * 0.5);
        const p0R = p0.clone().addScaledVector(sideVec, w0 * 0.5);
        const p1L = p1.clone().addScaledVector(sideVec, -w1 * 0.5);
        const p1R = p1.clone().addScaledVector(sideVec, w1 * 0.5);

        // Two triangles per quad segment
        positions.push(
          p0L.x, p0L.y, p0L.z,
          p0R.x, p0R.y, p0R.z,
          p1R.x, p1R.y, p1R.z,

          p0L.x, p0L.y, p0L.z,
          p1R.x, p1R.y, p1R.z,
          p1L.x, p1L.y, p1L.z
        );

        const c0 = tmpCol.copy(leafBaseCol).lerp(leafMidCol, u0).clone();
        const c1 = leafMidCol.clone().lerp(leafTipCol, u1);
        if (tintShift !== 0) {
          c0.offsetHSL(tintShift * 0.03, tintShift * 0.04, tintShift * 0.04);
          c1.offsetHSL(tintShift * 0.03, tintShift * 0.04, tintShift * 0.04);
        }

        const segCols = [c0, c0, c1, c0, c1, c1];
        for (const c of segCols) {
          colors.push(c.r, c.g, c.b);
        }
      }

      const leafGeo = new THREE.BufferGeometry();
      leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      leafGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      leafGeo.computeVertexNormals();
      parts.push(leafGeo);
    }
  }

  return mergeGeometries(parts, false);
}
/**
 * Builds a dead/brown coconut palm frond geometry with the same pinnate
 * construction as buildCoconutFrondGeometry but muted brown/tan/ochre vertex
 * colors, steeper droop, and a slight twist along the rachis.
 */
function buildCoconutDeadFrondGeometry(length = 4.0, archDroop = 1.9, leafletScale = 1.0, tintShift = 0) {
  const parts = [];

  // 1. Curved central rachis (spine) along +Y, drooping in -Z
  const rachisSegs = 16;
  const rachisCurvePoints = [];
  for (let i = 0; i <= rachisSegs; i++) {
    const t = i / rachisSegs;
    const y = (0.18 * Math.sin(t * Math.PI) - 0.35 * t * t + 0.05 * t) * length;
    const z = -Math.pow(t, 1.5) * archDroop * 1.2;
    rachisCurvePoints.push(new THREE.Vector3(0, y, z));
  }
  const rachisCurve = new THREE.CatmullRomCurve3(rachisCurvePoints);
  const rachisGeo = new THREE.TubeGeometry(rachisCurve, 16, 0.042 * leafletScale, 6, false);

  // Taper rachis toward tip and color muted brown at base -> darker brown toward tip
  const rNonIdx = prepareForMerge(rachisGeo, '#8a6a3a');
  const rPos = rNonIdx.attributes.position;
  const rCol = rNonIdx.attributes.color;
  const baseCol = new THREE.Color('#8a6a3a');
  const tipCol = new THREE.Color('#6b4f2a');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < rPos.count; i++) {
    const py = rPos.getY(i);
    const t = THREE.MathUtils.clamp(py / length, 0, 1);
    const center = rachisCurve.getPoint(t);
    const taper = 1.0 - t * 0.78;
    rPos.setX(i, center.x + (rPos.getX(i) - center.x) * taper);
    rPos.setZ(i, center.z + (rPos.getZ(i) - center.z) * taper);

    // Slight twist rotation along the rachis length
    const twist = t * 0.18;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    const dx = rPos.getX(i) - center.x;
    const dz = rPos.getZ(i) - center.z;
    rPos.setX(i, center.x + dx * ct - dz * st);
    rPos.setZ(i, center.z + dx * st + dz * ct);

    tmpCol.copy(baseCol).lerp(tipCol, t);
    if (tintShift !== 0) {
      tmpCol.offsetHSL(tintShift * 0.03, tintShift * 0.04, tintShift * 0.03);
    }
    rCol.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
  }
  rNonIdx.computeVertexNormals();
  parts.push(rNonIdx);

  // 2. Individual angled leaflets (pinnae) along both sides of the rachis
  const pairCount = 24;
  const leafBaseCol = new THREE.Color('#7a5a30');
  const leafMidCol = new THREE.Color('#8b6b3f');
  const leafTipCol = new THREE.Color('#9c7a4a');

  for (let p = 0; p < pairCount; p++) {
    const t = 0.1 + (p / (pairCount - 1)) * 0.87;
    const origin = rachisCurve.getPoint(t);
    const tangent = rachisCurve.getTangent(t);

    // Length envelope: shorter near petiole & tip, longest in the middle
    const env = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const leafLen = (0.42 + 0.62 * env) * leafletScale;
    const leafWidth = (0.062 + 0.03 * env) * leafletScale;

    for (const side of [-1, 1]) {
      // Build a pointed, V-folded, drooping leaflet blade
      const lSegs = 4;
      const positions = [];
      const colors = [];

      // Local axes for leaflet: outward along side*X, swept forward along rachis tangent
      const sweep = 0.52 + t * 0.25; // forward angle toward frond tip
      const lift = 0.24 * (1 - t * 0.65); // slight upward V-angle near base
      const dir = new THREE.Vector3(
        side * 0.86,
        tangent.y * sweep + lift,
        tangent.z * sweep - 0.12 * t
      );
      if (!isFinite(dir.lengthSq()) || dir.lengthSq() === 0) dir.set(side * 0.86, lift, -0.12 * t || 1);
      dir.normalize();

      const sideVec = new THREE.Vector3(0, -tangent.z, tangent.y);
      if (!isFinite(sideVec.lengthSq()) || sideVec.lengthSq() === 0) sideVec.set(0, 1, 0);
      sideVec.normalize();

      for (let s = 0; s < lSegs; s++) {
        const u0 = s / lSegs;
        const u1 = (s + 1) / lSegs;

        const w0 = leafWidth * Math.sin(Math.pow(u0, 0.65) * Math.PI * 0.92 + 0.15) * (1 - u0 * 0.45);
        const w1 = leafWidth * (s === lSegs - 1 ? 0.03 : Math.sin(Math.pow(u1, 0.65) * Math.PI * 0.92 + 0.15) * (1 - u1 * 0.45));

        const droop0 = -u0 * u0 * leafLen * (0.32 + t * 0.22);
        const droop1 = -u1 * u1 * leafLen * (0.32 + t * 0.22);

        const p0 = origin.clone().addScaledVector(dir, u0 * leafLen);
        p0.z += droop0;
        const p1 = origin.clone().addScaledVector(dir, u1 * leafLen);
        p1.z += droop1;

        const p0L = p0.clone().addScaledVector(sideVec, -w0 * 0.5);
        const p0R = p0.clone().addScaledVector(sideVec, w0 * 0.5);
        const p1L = p1.clone().addScaledVector(sideVec, -w1 * 0.5);
        const p1R = p1.clone().addScaledVector(sideVec, w1 * 0.5);

        // Two triangles per quad segment
        positions.push(
          p0L.x, p0L.y, p0L.z,
          p0R.x, p0R.y, p0R.z,
          p1R.x, p1R.y, p1R.z,

          p0L.x, p0L.y, p0L.z,
          p1R.x, p1R.y, p1R.z,
          p1L.x, p1L.y, p1L.z
        );

        const c0 = tmpCol.copy(leafBaseCol).lerp(leafMidCol, u0).clone();
        const c1 = leafMidCol.clone().lerp(leafTipCol, u1);
        if (tintShift !== 0) {
          c0.offsetHSL(tintShift * 0.03, tintShift * 0.04, tintShift * 0.04);
          c1.offsetHSL(tintShift * 0.03, tintShift * 0.04, tintShift * 0.04);
        }

        const segCols = [c0, c0, c1, c0, c1, c1];
        for (const c of segCols) {
          colors.push(c.r, c.g, c.b);
        }
      }

      const leafGeo = new THREE.BufferGeometry();
      leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      leafGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      leafGeo.computeVertexNormals();
      parts.push(leafGeo);
    }
  }

  return mergeGeometries(parts, false);
}

/**
 * Builds a single curved coconut palm tree with ringed bark texture,
 * root flare, crownshaft, green & brown coconut clusters on stems,
 * and multi-leaflet pinnate fronds with breeze animation data.
 */
function createCoconutTree(rng, scale, shared) {
  const coconutTree = new THREE.Group();
  const crownGroup = new THREE.Group();
  const frondAnimators = [];

  // Curved segmented trunk with natural coastal lean
  const segments = 14;
  const totalHeight = (6.8 + rng() * 3.2) * scale;
  const segLen = totalHeight / segments;
  const curveAmount = (0.11 + rng() * 0.14) * (rng() > 0.5 ? 1 : -1);

  let curX = 0;
  let curY = 0;
  let curZ = 0;
  let angle = 0;

  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const baseFlare = i === 0 ? 1.28 : i === 1 ? 1.08 : 1.0;
    const rBottom = (0.29 - t * 0.14) * scale * baseFlare;
    const rTop = (0.275 - t * 0.14) * scale;

    const segGeo = new THREE.CylinderGeometry(rTop, rBottom, segLen * 1.12, 10);
    const seg = new THREE.Mesh(segGeo, shared.trunkMat);

    // Gentle S-curve toward the top
    const curveStep = curveAmount * (0.045 + t * 0.065) * (t > 0.72 ? 0.55 : 1.0);
    angle += curveStep;
    const dx = Math.sin(angle) * segLen * 0.5;
    const dy = Math.cos(angle) * segLen * 0.5;

    seg.position.set(curX + dx, curY + dy, curZ);
    seg.rotation.z = -angle;
    seg.castShadow = true;
    seg.receiveShadow = true;
    coconutTree.add(seg);

    curX += Math.sin(angle) * segLen;
    curY += Math.cos(angle) * segLen;
  }

  crownGroup.position.set(curX, curY, curZ);
  coconutTree.add(crownGroup);

  // Fibrous crownshaft / petiole base wrap at apex
  const crownBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * scale, 0.17 * scale, 0.42 * scale, 8),
    shared.crownWrapMat
  );
  crownBase.position.y = -0.08 * scale;
  crownGroup.add(crownBase);

  // Detailed clusters of green & brown coconuts with branching stems
  const stemCount = 3;
  for (let s = 0; s < stemCount; s++) {
    const stemAngle = (s / stemCount) * Math.PI * 2 + rng() * 0.6;
    const stemGroup = new THREE.Group();
    stemGroup.rotation.y = stemAngle;
    stemGroup.position.y = -0.1 * scale;

    const stemMesh = new THREE.Mesh(shared.stemGeo, shared.stemMat);
    stemMesh.scale.setScalar(scale);
    stemMesh.rotation.z = -0.72;
    stemMesh.position.set(0.14 * scale, -0.08 * scale, 0);
    stemGroup.add(stemMesh);

    const cocoCount = 2 + Math.floor(rng() * 2);
    for (let c = 0; c < cocoCount; c++) {
      const isGreen = rng() > 0.38;
      const cocoMat = isGreen ? shared.greenCocoMat : shared.brownCocoMat;
      const coco = new THREE.Mesh(shared.cocoGeo, cocoMat);

      const cScale = (0.85 + rng() * 0.25) * scale;
      coco.scale.set(0.9 * cScale, 1.18 * cScale, 0.9 * cScale);

      const spreadAngle = (c - (cocoCount - 1) * 0.5) * 0.55;
      const dist = (0.21 + (c % 2) * 0.08) * scale;
      coco.position.set(
        dist * Math.cos(spreadAngle),
        (-0.26 - c * 0.06) * scale,
        dist * Math.sin(spreadAngle)
      );
      coco.rotation.set(rng() * 0.3, rng() * Math.PI, rng() * 0.3);
      coco.castShadow = true;
      stemGroup.add(coco);

      // Small calyx cap at coconut top
      const cap = new THREE.Mesh(shared.calyxGeo, shared.calyxMat);
      cap.scale.setScalar(cScale);
      cap.position.set(0, 0.14 * cScale, 0);
      coco.add(cap);
    }

    crownGroup.add(stemGroup);
  }

  // Layered pinnate coconut fronds in 3 natural tiers
  const frondCount = 13 + Math.floor(rng() * 6);
  for (let i = 0; i < frondCount; i++) {
    const tier = i < Math.floor(frondCount * 0.35) ? 0 : i < Math.floor(frondCount * 0.7) ? 1 : 2; // 0: upper, 1: mid, 2: lower drooping
    const frondGeo = shared.frondGeos[tier % shared.frondGeos.length];
    const frond = new THREE.Mesh(frondGeo, shared.frondMat);
    frond.scale.setScalar(scale * (0.92 + rng() * 0.16));
    frond.castShadow = true;

    const yaw = (i / frondCount) * Math.PI * 2 + tier * 0.45 + rng() * 0.28;
    const basePitch =
      tier === 0
        ? 0.22 + rng() * 0.12
        : tier === 1
          ? 0.58 + rng() * 0.16
          : 0.95 + rng() * 0.16;

    const holder = new THREE.Group();
    holder.rotation.y = yaw;
    holder.position.y = tier === 0 ? 0.08 * scale : tier === 1 ? 0.02 * scale : -0.04 * scale;

    frond.rotation.x = basePitch;
    holder.add(frond);
    crownGroup.add(holder);

    // Probability-gated dead frond on the lowest tier
    if (tier === 2 && rng() < 0.4) {
      const deadFrond = new THREE.Mesh(shared.deadFrondGeo, shared.deadFrondMat);
      deadFrond.scale.setScalar(scale * (0.85 + rng() * 0.22));
      deadFrond.castShadow = true;
      const deadHolder = new THREE.Group();
      deadHolder.rotation.y = yaw + (rng() - 0.5) * 0.7;
      deadHolder.position.y = -0.07 * scale;
      deadHolder.position.x = (rng() - 0.5) * 0.15 * scale;
      deadHolder.position.z = (rng() - 0.5) * 0.15 * scale;
      deadFrond.rotation.x = 1.05 + rng() * 0.4;
      deadFrond.rotation.z = (rng() - 0.5) * 0.45;
      deadHolder.add(deadFrond);
      crownGroup.add(deadHolder);
    }

    frondAnimators.push({
      frond,
      basePitch,
      phase: rng() * Math.PI * 2,
      amp: 0.028 + rng() * 0.022,
    });
  }

  return { coconutTree, crownGroup, frondAnimators, phase: rng() * Math.PI * 2 };
}

/**
 * Scatters individual folded leaves (2 triangles each) around a centre. Normals
 * point mostly outward so the bush shades as one volume; inner leaves are darker.
 */
function addLeafCluster(rng, center, radius, count, hex, parts) {
  const positions = [];
  const normals = [];
  const colors = [];
  const base = new THREE.Color(hex);
  const col = new THREE.Color();
  const [out, axis, side, a, tip, mid, l, r, face, nrm, e] = Array.from({ length: 11 }, () => new THREE.Vector3());

  for (let i = 0; i < count; i++) {
    out.set(rng() * 2 - 1, rng() * 1.7 - 0.6, rng() * 2 - 1).normalize();
    const depth = rng();
    a.copy(out).multiplyScalar(radius * (0.6 + depth * 0.5));
    a.y *= 0.78;
    a.add(center);
    axis.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).addScaledVector(out, 0.6).normalize();
    side.crossVectors(axis, out).normalize();

    const len = 0.075 + rng() * 0.06;
    tip.copy(a).addScaledVector(axis, len);
    mid.copy(a).addScaledVector(axis, len * 0.45).addScaledVector(out, len * 0.12);
    l.copy(mid).addScaledVector(side, len * 0.3);
    r.copy(mid).addScaledVector(side, -len * 0.3);

    face.subVectors(l, a).cross(e.subVectors(tip, a)).normalize();
    const flip = face.dot(out) < 0; // keep the front face outward
    if (flip) face.negate();
    nrm.copy(out).addScaledVector(face, 0.5).normalize();

    const light = THREE.MathUtils.clamp(0.35 + depth * 0.45 + out.y * 0.3, 0.25, 1);
    col.copy(base)
      .offsetHSL((rng() - 0.5) * 0.06, (rng() - 0.5) * 0.15, (rng() - 0.5) * 0.08)
      .multiplyScalar(light);

    const tris = flip ? [a, tip, l, a, r, tip] : [a, l, tip, a, tip, r];
    for (const q of tris) {
      positions.push(q.x, q.y, q.z);
      normals.push(nrm.x, nrm.y, nrm.z);
      colors.push(col.r, col.g, col.b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  parts.push(geo);

  // Small dark core hides see-through gaps
  const core = new THREE.IcosahedronGeometry(radius * 0.45, 0);
  core.translate(center.x, center.y, center.z);
  parts.push(prepareForMerge(core, '#17331a'));
}

/**
 * Coastal shrub variant: woody stems plus clusters of individual leaves.
 */
export function buildShrubGeometryVariant(seed) {
  const rng = createRng(seed);
  const parts = [];
  const leafPalette = ['#2c5e2a', '#3f7a32', '#56903a', '#76a043'];

  const stemCount = 4 + Math.floor(rng() * 3);
  for (let s = 0; s < stemCount; s++) {
    const stem = new THREE.CylinderGeometry(0.018, 0.05, 0.75, 5);
    stem.rotateZ((rng() - 0.5) * 0.9);
    stem.rotateX((rng() - 0.5) * 0.9);
    stem.translate((rng() - 0.5) * 0.25, 0.14, (rng() - 0.5) * 0.25);
    parts.push(prepareForMerge(stem, '#4e3b2b'));
  }

  const clusterCount = 10 + Math.floor(rng() * 4);
  for (let c = 0; c < clusterCount; c++) {
    const layer = c / clusterCount;
    const angle = rng() * Math.PI * 2;
    const dist = (1 - layer * 0.45) * (0.18 + rng() * 0.45);
    const center = new THREE.Vector3(
      Math.cos(angle) * dist,
      0.18 + layer * 0.48 + rng() * 0.14,
      Math.sin(angle) * dist
    );
    const hex = leafPalette[Math.min(3, Math.floor(layer * 2.5 + rng() * 1.5))];
    addLeafCluster(rng, center, 0.22 + rng() * 0.2, 120, hex, parts);
  }

  return mergeGeometries(parts, false);
}

/**
 * Builds a coastal Pandanus (screwpine) with prop roots, forked stems,
 * and spiraled rosettes of long arched sword-like leaves.
 */
function buildPandanusGeometry(seed) {
  const rng = createRng(seed);
  const parts = [];

  // Stilt / prop roots anchored below y = 0
  const rootCount = 5;
  for (let r = 0; r < rootCount; r++) {
    const a = (r / rootCount) * Math.PI * 2 + rng() * 0.3;
    const root = new THREE.CylinderGeometry(0.032, 0.045, 0.85, 5);
    root.rotateZ(0.42);
    root.rotateY(a);
    root.translate(Math.cos(a) * 0.16, 0.18, Math.sin(a) * 0.16);
    parts.push(prepareForMerge(root, '#6b5642'));
  }

  // Short central trunk + 2-3 forked branches
  const headPositions = [
    new THREE.Vector3(0, 0.75, 0),
    new THREE.Vector3(0.28, 0.92, 0.16),
    new THREE.Vector3(-0.24, 0.86, -0.18),
  ];

  for (const hp of headPositions) {
    const branch = new THREE.CylinderGeometry(0.055, 0.075, hp.y - 0.25, 6);
    branch.translate(hp.x * 0.5, 0.25 + (hp.y - 0.25) * 0.5, hp.z * 0.5);
    parts.push(prepareForMerge(branch, '#75604a'));

    // Spiraled rosette of 14 long sword-like strap leaves
    const leafCount = 14;
    for (let l = 0; l < leafCount; l++) {
      const yaw = (l / leafCount) * Math.PI * 2 + l * 0.35;
      const tier = l / leafCount;
      const pitch = 0.35 + tier * 0.75;
      const len = 0.85 + rng() * 0.35;
      const w = 0.075;

      const blade = new THREE.PlaneGeometry(w, len, 1, 5);
      const bPos = blade.attributes.position;
      for (let i = 0; i < bPos.count; i++) {
        const bx = bPos.getX(i);
        const by = bPos.getY(i) + len * 0.5;
        // Clamp: float32 rounding can push u below 0, and Math.pow() then returns NaN
      const u = THREE.MathUtils.clamp(by / len, 0, 1);
        const taper = 1 - Math.pow(u, 1.5) * 0.92;
        const droop = -u * u * len * 0.42;
        bPos.setXYZ(i, bx * taper, by, droop);
      }
      blade.computeVertexNormals();
      blade.rotateX(pitch);
      blade.rotateY(yaw);
      blade.translate(hp.x, hp.y, hp.z);

      const col = tier < 0.4 ? '#58a842' : tier < 0.75 ? '#3d8b35' : '#2c702b';
      parts.push(prepareForMerge(blade, col));
    }
  }

  return mergeGeometries(parts, false);
}

/**
 * Builds a tropical coastal Fan Palm (Licuala / Livistona style)
 * with clumping stems and radiating pleated fan-shaped palmate leaves.
 */
function buildCoconutFoliageGeometry(seed) {
  const rng = createRng(seed);
  const parts = [];

  const stalkCount = 7;
  for (let s = 0; s < stalkCount; s++) {
    const yaw = (s / stalkCount) * Math.PI * 2 + rng() * 0.35;
    const tilt = 0.25 + rng() * 0.48;
    const stalkLen = 0.95 + rng() * 0.55;

    // Slender petiole stalk anchored below y=0
    const petiole = new THREE.CylinderGeometry(0.018, 0.028, stalkLen + 0.25, 5);
    petiole.translate(0, (stalkLen - 0.25) * 0.5, 0);
    petiole.rotateX(tilt);
    petiole.rotateY(yaw);
    parts.push(prepareForMerge(petiole, '#4d7c30'));

    // Fan-shaped pleated leaf at petiole tip
    const tip = new THREE.Vector3(0, stalkLen, 0)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

    const segments = 7;
    const fanParts = [];
    for (let f = 0; f < segments; f++) {
      const fAngle = ((f / (segments - 1)) - 0.5) * 2.1;
      const segGeo = new THREE.ConeGeometry(0.11, 0.58, 3);
      segGeo.scale(1.15, 1.0, 0.14);
      segGeo.translate(0, 0.29, 0);
      segGeo.rotateZ(fAngle);
      segGeo.rotateX(0.35 + Math.abs(fAngle) * 0.15);
      fanParts.push(prepareForMerge(segGeo, f % 2 === 0 ? '#3a8c38' : '#2c752d'));
    }
    const fan = mergeGeometries(fanParts, false);
    fan.rotateX(tilt * 0.7);
    fan.rotateY(yaw);
    fan.translate(tip.x, tip.y, tip.z);
    parts.push(fan);
  }

  return mergeGeometries(parts, false);
}

/**
 * Builds a lush tropical fern rosette with 9 arched pinnate/serrated fronds.
 */
function buildFernGeometry(seed) {
  const rng = createRng(seed);
  const parts = [];
  const frondCount = 9;

  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + rng() * 0.25;
    const pitch = 0.58 + (i % 3) * 0.2 + rng() * 0.12;
    const len = 0.68 + rng() * 0.34;
    const maxW = 0.22 + rng() * 0.06;

    const blade = new THREE.PlaneGeometry(maxW, len, 2, 6);
    const pos = blade.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v) + len * 0.5;
      const u = THREE.MathUtils.clamp(vy / len, 0, 1);
      // Serrated/pinnate silhouette modulation along length
      const serration = 0.78 + 0.22 * Math.sin(u * Math.PI * 10);
      const taper = Math.sin(Math.pow(u, 0.75) * Math.PI) * serration;
      const droop = -u * u * len * 0.38;
      pos.setXYZ(v, vx * taper, vy, droop);
    }
    blade.computeVertexNormals();
    blade.rotateX(pitch);
    blade.rotateY(yaw);
    blade.translate(0, 0.04, 0);

    const col = i % 2 === 0 ? '#469e38' : '#35802e';
    parts.push(prepareForMerge(blade, col));
  }

  return mergeGeometries(parts, false);
}

/**
 * Builds a cascading Bougainvillea flowering shrub with dark-green leaves
 * and vibrant 3-bract papery blossom clusters.
 */
function buildBougainvilleaGeometry(seed, blossomHex) {
  const rng = createRng(seed);
  const parts = [];

  // Woody stems + dark green leaf mounds
  const moundCount = 6;
  for (let m = 0; m < moundCount; m++) {
    const angle = (m / moundCount) * Math.PI * 2 + rng() * 0.4;
    const dist = 0.22 + rng() * 0.35;
    const py = 0.18 + rng() * 0.42;

    const center = new THREE.Vector3(Math.cos(angle) * dist, py, Math.sin(angle) * dist);
    addLeafCluster(rng, center, 0.26 + rng() * 0.14, 130, m % 2 === 0 ? '#2f6a2c' : '#437f34', parts);

    // 3-bract papery flower clusters on outer surface
    const flowerClusters = 4;
    for (let f = 0; f < flowerClusters; f++) {
      const fa = angle + (rng() - 0.5) * 0.9;
      const fd = dist + 0.14 + rng() * 0.18;
      const fy = py + 0.08 + rng() * 0.22;

      for (let b = 0; b < 3; b++) {
        const bract = new THREE.CircleGeometry(0.065, 5);
        bract.rotateX((rng() - 0.5) * 1.4);
        bract.rotateY((b / 3) * Math.PI * 2 + rng() * 0.5);
        bract.translate(
          Math.cos(fa) * fd + (rng() - 0.5) * 0.08,
          fy + (rng() - 0.5) * 0.06,
          Math.sin(fa) * fd + (rng() - 0.5) * 0.08
        );
        parts.push(prepareForMerge(bract, blossomHex));
      }
    }
  }

  return mergeGeometries(parts, false);
}

/**
 * Builds a sculptural Frangipani (Plumeria) with forked succulent branches,
 * elongated glossy leaf rosettes, and 5-petaled creamy-white & gold flowers.
 */
function buildFrangipaniGeometry(seed) {
  const rng = createRng(seed);
  const parts = [];

  // Main short trunk anchored below y = 0
  const trunk = new THREE.CylinderGeometry(0.065, 0.09, 0.75, 6);
  trunk.translate(0, 0.25, 0);
  parts.push(prepareForMerge(trunk, '#7d8574'));

  const branchTips = [
    new THREE.Vector3(0.32, 1.05, 0.14),
    new THREE.Vector3(-0.28, 0.98, 0.22),
    new THREE.Vector3(0.04, 1.12, -0.32),
  ];

  for (const tip of branchTips) {
    const start = new THREE.Vector3(0, 0.58, 0);
    const dir = tip.clone().sub(start);
    const len = dir.length();
    const branch = new THREE.CylinderGeometry(0.042, 0.058, len, 6);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    branch.applyQuaternion(quat);
    branch.translate(
      (start.x + tip.x) * 0.5,
      (start.y + tip.y) * 0.5,
      (start.z + tip.z) * 0.5
    );
    parts.push(prepareForMerge(branch, '#828b79'));

    // Terminal rosette of 7 elongated glossy leaves
    for (let l = 0; l < 7; l++) {
      const yaw = (l / 7) * Math.PI * 2 + rng() * 0.2;
      const leaf = new THREE.PlaneGeometry(0.11, 0.38, 1, 3);
      const lPos = leaf.attributes.position;
      for (let i = 0; i < lPos.count; i++) {
        const ly = lPos.getY(i) + 0.19;
        const u = ly / 0.38;
        const taper = Math.sin(u * Math.PI);
        lPos.setXYZ(i, lPos.getX(i) * taper, ly, -u * u * 0.06);
      }
      leaf.computeVertexNormals();
      leaf.rotateX(0.85);
      leaf.rotateY(yaw);
      leaf.translate(tip.x, tip.y, tip.z);
      parts.push(prepareForMerge(leaf, '#2b6f32'));
    }

    // Cluster of 4 five-petaled creamy-white flowers with golden centers
    for (let f = 0; f < 4; f++) {
      const fx = tip.x + (rng() - 0.5) * 0.2;
      const fy = tip.y + 0.08 + rng() * 0.12;
      const fz = tip.z + (rng() - 0.5) * 0.2;

      const center = new THREE.SphereGeometry(0.022, 5, 5);
      center.translate(fx, fy, fz);
      parts.push(prepareForMerge(center, '#f5ba2e'));

      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const petal = new THREE.CircleGeometry(0.042, 5);
        petal.scale(0.65, 1.25, 1.0);
        petal.rotateX(-Math.PI * 0.42);
        petal.rotateY(pa);
        petal.translate(fx + Math.sin(pa) * 0.04, fy, fz + Math.cos(pa) * 0.04);
        parts.push(prepareForMerge(petal, '#fffaf0'));
      }
    }
  }

  return mergeGeometries(parts, false);
}

/**
 * Computes approximate terrain slope at (x, z) to avoid placing plants on sheer cliffs.
 */
function getTerrainSlope(x, z, centerH) {
  const hx = getTerrainHeight(x + 0.8, z);
  const hz = getTerrainHeight(x, z + 0.8);
  const dx = hx - centerH;
  const dz = hz - centerH;
  return Math.sqrt(dx * dx + dz * dz) / 0.8;
}

// Vegetation is excluded from the beach hut/bar footprint (roof overhang + margin)
const BAR_HUT_X = 4;
const BAR_HUT_Z = getShorelineZ(BAR_HUT_X) - 14.5;
const BAR_HUT_HALF_X = 6.35;
const BAR_HUT_HALF_Z = 5.15;

function isInsideBarHut(x, z) {
  return Math.abs(x - BAR_HUT_X) <= BAR_HUT_HALF_X && Math.abs(z - BAR_HUT_Z) <= BAR_HUT_HALF_Z;
}

/**
 * Populates coconut palms along the crescent beach, lush tropical coastal shrubs,
 * pandanus, fan palms, ferns, and bougainvillea/frangipani flowering clusters.
 */
export function createVegetation() {
  const group = new THREE.Group();
  const rng = createRng(777);
  const animatedCoconuts = [];
  const animatedCoconutFoliage = [];

  // Shared materials & geometries for coconut palms
  const barkTextures = createCoconutBarkTextures();
  const sharedCoconut = {
    trunkMat: new THREE.MeshStandardMaterial({
      map: barkTextures.map,
      bumpMap: barkTextures.bumpMap,
      bumpScale: 0.045,
      roughness: 0.9,
      metalness: 0.02,
    }),
    crownWrapMat: new THREE.MeshStandardMaterial({
      color: '#4e3826',
      roughness: 0.95,
    }),
    frondMat: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    greenCocoMat: new THREE.MeshStandardMaterial({
      color: '#4e8f31',
      roughness: 0.42,
      metalness: 0.04,
    }),
    brownCocoMat: new THREE.MeshStandardMaterial({
      color: '#5c3b1e',
      roughness: 0.78,
    }),
    stemMat: new THREE.MeshStandardMaterial({
      color: '#6e7532',
      roughness: 0.75,
    }),
    calyxMat: new THREE.MeshStandardMaterial({
      color: '#3f4f24',
      roughness: 0.8,
    }),
    cocoGeo: new THREE.SphereGeometry(0.165, 10, 8),
    calyxGeo: new THREE.CylinderGeometry(0.055, 0.08, 0.05, 6),
    stemGeo: new THREE.CylinderGeometry(0.018, 0.026, 0.36, 5),
    frondGeos: [
      buildCoconutFrondGeometry(4.2, 0.95, 0.96, 0.35), // upper fresher green
      buildCoconutFrondGeometry(4.7, 1.25, 1.04, 0.0),  // mid vibrant green
      buildCoconutFrondGeometry(4.5, 1.55, 1.0, -0.35), // lower slightly warmer olive
    ],
    deadFrondGeo: buildCoconutDeadFrondGeometry(4.6, 2.1, 1.05, -0.15),
    deadFrondMat: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.66,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  };

  console.info('coconut frond geo lengths increased; dead fronds enabled');

  // 1. Coconut palms along the back of the sandy bay
  const coconutZones = [
    [-38, 1.1], [-34, 0.95], [-31, 1.15], [-26, 1.05], [-22, 0.9],
    [-5, 1.05], [1, 1.2], [5, 0.95], [11, 1.1], [16, 1.0],
    [22, 1.15], [27, 0.92], [32, 1.08], [36, 1.0], [40, 0.88],
  ];

  for (const [px, scale] of coconutZones) {
    const x = px + (rng() - 0.5) * 2.5;
    const shore = getShorelineZ(x);
    const z = shore - 13 - rng() * 7.5;
    const y = getTerrainHeight(x, z);

    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(x, z)) continue;

    const { coconutTree, crownGroup, frondAnimators, phase } = createCoconutTree(rng, scale, sharedCoconut);
    coconutTree.position.set(x, y - 0.22, z);
    coconutTree.rotation.x = (rng() - 0.5) * 0.06;
    coconutTree.rotation.z = (rng() - 0.5) * 0.06;
    coconutTree.rotation.y = rng() * Math.PI * 2;
    group.add(coconutTree);
    animatedCoconuts.push({ crownGroup, frondAnimators, phase });
  }

  // Shared vertex-colored foliage material for coastal flora
  const floraMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // 2. Multi-layered tropical coastal shrubs on hills and headlands
  const shrubVariants = [
    buildShrubGeometryVariant(101),
    buildShrubGeometryVariant(202),
    buildShrubGeometryVariant(303),
    buildShrubGeometryVariant(404),
  ];

  for (let i = 0; i < 120; i++) {
    const x = -110 + rng() * 220;
    const z = -95 + rng() * 145;
    const y = getTerrainHeight(x, z);

    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(x, z)) continue;

    if (y > 3.2 && y < 32 && getTerrainSlope(x, z, y) < 1.35) {
      const geo = shrubVariants[Math.floor(rng() * shrubVariants.length)];
      const shrub = new THREE.Mesh(geo, floraMat);
      const s = 1.1 + rng() * 2.1;
      shrub.scale.set(s * (0.95 + rng() * 0.35), s * (0.85 + rng() * 0.35), s * (0.95 + rng() * 0.35));
      shrub.position.set(x, y - 0.16, z);
      shrub.rotation.set((rng() - 0.5) * 0.12, rng() * Math.PI * 2, (rng() - 0.5) * 0.12);
      shrub.castShadow = true;
      shrub.receiveShadow = true;
      group.add(shrub);
    }
  }

  // 3. Coastal Pandanus (screwpine) & Fan Coconut Trees along beach-to-hill transition & headlands
  const pandanusVariants = [buildPandanusGeometry(501), buildPandanusGeometry(502)];
  const coconutFoliageVariants = [buildCoconutFoliageGeometry(601), buildCoconutFoliageGeometry(602)];

  for (let i = 0; i < 24; i++) {
    const x = -72 + rng() * 144;
    const shore = getShorelineZ(x);
    const z = shore - 14 - rng() * 22;
    const y = getTerrainHeight(x, z);

    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(x, z)) continue;

    if (y > 1.8 && y < 18 && getTerrainSlope(x, z, y) < 1.1) {
      const geo = pandanusVariants[i % pandanusVariants.length];
      const pandanus = new THREE.Mesh(geo, floraMat);
      const s = 1.05 + rng() * 0.65;
      pandanus.scale.setScalar(s);
      pandanus.position.set(x, y - 0.14, z);
      pandanus.rotation.y = rng() * Math.PI * 2;
      pandanus.castShadow = true;
      pandanus.receiveShadow = true;
      group.add(pandanus);
    }
  }

  for (let i = 0; i < 18; i++) {
    const x = -60 + rng() * 120;
    const shore = getShorelineZ(x);
    const z = shore - 15 - rng() * 16;
    const y = getTerrainHeight(x, z);

    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(x, z)) continue;

    if (y > 2.0 && y < 14 && getTerrainSlope(x, z, y) < 1.0) {
      const geo = coconutFoliageVariants[i % coconutFoliageVariants.length];
      const fan = new THREE.Mesh(geo, floraMat);
      const s = 1.0 + rng() * 0.55;
      fan.scale.setScalar(s);
      fan.position.set(x, y - 0.12, z);
      fan.rotation.y = rng() * Math.PI * 2;
      fan.castShadow = true;
      fan.receiveShadow = true;
      group.add(fan);
      animatedCoconutFoliage.push({ mesh: fan, phase: rng() * Math.PI * 2 });
    }
  }

  // 4. Tropical Ferns around palm bases, rocks, and shaded hillside edges
  const fernVariants = [buildFernGeometry(701), buildFernGeometry(702)];
  for (let i = 0; i < 48; i++) {
    const x = -65 + rng() * 130;
    const shore = getShorelineZ(x);
    const z = shore - 12 - rng() * 24;
    const y = getTerrainHeight(x, z);

    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(x, z)) continue;

    if (y > 1.7 && y < 16 && getTerrainSlope(x, z, y) < 1.15) {
      const geo = fernVariants[i % fernVariants.length];
      const fern = new THREE.Mesh(geo, floraMat);
      const s = 0.85 + rng() * 0.65;
      fern.scale.setScalar(s);
      fern.position.set(x, y - 0.08, z);
      fern.rotation.y = rng() * Math.PI * 2;
      fern.castShadow = true;
      fern.receiveShadow = true;
      group.add(fern);
    }
  }

  // 5. Bougainvillea & Frangipani flowering clusters near the beach hut, palms & coastal path
  const bougPinkGeo = buildBougainvilleaGeometry(801, '#eb2f7a');
  const bougCoralGeo = buildBougainvilleaGeometry(802, '#ff5c8a');
  const frangipaniGeo = buildFrangipaniGeometry(901);

  const bougSpots = [
    [-6, -28], [-3, -29], [14, -29], [17, -28], [28, -24],
    [-28, -22], [35, -20], [2, -32],
  ];
  for (let i = 0; i < bougSpots.length; i++) {
    const [bx, bz] = bougSpots[i];
    const x = bx + (rng() - 0.5) * 1.2;
    const z = bz + (rng() - 0.5) * 1.2;

    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(x, z)) continue;

    const y = getTerrainHeight(x, z);
    const geo = i % 2 === 0 ? bougPinkGeo : bougCoralGeo;
    const boug = new THREE.Mesh(geo, floraMat);
    const s = 1.05 + rng() * 0.45;
    boug.scale.setScalar(s);
    boug.position.set(x, y - 0.14, z);
    boug.rotation.y = rng() * Math.PI * 2;
    boug.castShadow = true;
    boug.receiveShadow = true;
    group.add(boug);
  }

  const frangipaniSpots = [
    [-9, -30], [12, -30.5], [25, -25.5], [-24, -24], [38, -22],
  ];
  for (const [fx, fz] of frangipaniSpots) {
    // Skip vegetation inside bar hut/roof overhang
    if (isInsideBarHut(fx, fz)) continue;

    const y = getTerrainHeight(fx, fz);
    const frang = new THREE.Mesh(frangipaniGeo, floraMat);
    const s = 1.25 + rng() * 0.35;
    frang.scale.setScalar(s);
    frang.position.set(fx, y - 0.16, fz);
    frang.rotation.y = rng() * Math.PI * 2;
    frang.castShadow = true;
    frang.receiveShadow = true;
    group.add(frang);
  }

  function updateVegetation(time) {
    for (const item of animatedCoconuts) {
      item.crownGroup.rotation.z = Math.sin(time * 1.1 + item.phase) * 0.04;
      item.crownGroup.rotation.x = Math.cos(time * 0.85 + item.phase) * 0.03;

      for (const f of item.frondAnimators) {
        f.frond.rotation.x = f.basePitch + Math.sin(time * 1.75 + f.phase) * f.amp;
        f.frond.rotation.z = Math.cos(time * 1.35 + f.phase) * (f.amp * 0.65);
      }
    }

    for (const fan of animatedCoconutFoliage) {
      fan.mesh.rotation.z = Math.sin(time * 1.4 + fan.phase) * 0.03;
    }
  }

  return { group, updateVegetation };
}
