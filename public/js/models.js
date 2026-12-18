import * as THREE from 'three';
import {
  createHexArenaTextures,
  createHorizonEarthTexture,
  createBuildingFacadeTextures,
  createLandingPadTexture,
  createPlagueLeatherTextures,
  createSaddleLeatherTexture,
  createCheckeredScarfTexture,
  createHexArmorTexture,
  createMalabarRoadTexture,
  createCorrugatedTinTexture,
  createMadhuTeaShopBoardTexture,
  createSkyDomeTexture,
  createConcreteJerseyTexture,
  createTokyoCyberRoadTexture,
  createTokyoNeonSignTexture,
  createTokyoBillboardTexture,
  createTokyoMirrorScreenController,
  createTokyoBuildingFacadeTextures,
  createTokyoSkyDomeTexture,
  createRussiaPrisonYardTexture,
  createRussiaBloodWallTexture,
  createAntarcticaLabFloorTexture,
  createAntarcticaMonitorTexture,
} from './textures.js?v=6';

/**
 * Connects two exact 3D points inside a parent group with a solid limb segment
 * and spherical joint caps so limbs never float or detach.
 */
function addAnchoredLimb(parent, pA, pB, radiusTop, radiusBot, limbMat, jointMat) {
  const start = new THREE.Vector3(pA[0], pA[1], pA[2]);
  const end = new THREE.Vector3(pB[0], pB[1], pB[2]);
  const dir = end.clone().sub(start);
  const len = dir.length();
  const mid = start.clone().add(end).multiplyScalar(0.5);

  const seg = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBot, len, 12),
    limbMat
  );
  seg.position.copy(mid);
  seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  seg.castShadow = true;
  parent.add(seg);

  const jointA = new THREE.Mesh(new THREE.SphereGeometry(radiusTop * 1.08, 10, 8), jointMat);
  jointA.position.copy(start);
  parent.add(jointA);

  const jointB = new THREE.Mesh(new THREE.SphereGeometry(radiusBot * 1.04, 10, 8), jointMat);
  jointB.position.copy(end);
  parent.add(jointB);

  return seg;
}

/**
 * Builds a closed double-walled pleated leather garment shell (trench coat panels
 * or layered shoulder capelets) with a jagged tattered bottom hem and edge thickness.
 * Anchored with top edge at y = 0 hanging down to y = -height.
 */
function createGarmentShellGeometry({
  thetaStart,
  thetaEnd,
  height,
  rTop,
  rBot,
  radialSegs = 20,
  heightSegs = 12,
  pleatCount = 4,
  pleatAmp = 0.02,
  jagAmp = 0.035,
  jagFreq = 10,
  thickness = 0.02,
  squircleX = 1.08,
  flareZ = 0.9,
}) {
  const cols = radialSegs + 1;
  const rows = heightSegs + 1;
  const perShell = cols * rows;
  const positions = [];
  const uvs = [];
  const indices = [];

  function samplePoint(ix, iy, radOffset) {
    const u = ix / radialSegs;
    const v = iy / heightSegs; // 0 = bottom hem, 1 = top edge
    const theta = thetaStart + (thetaEnd - thetaStart) * u;
    const dropFrac = 1 - v;

    // Smooth pleated folds strongest near the lower skirt/capelet
    const edgeFade = Math.sin(u * Math.PI);
    const pleat = Math.sin(u * Math.PI * pleatCount) * pleatAmp * Math.pow(dropFrac, 0.75) * (0.35 + 0.65 * edgeFade);
    const radius = rTop + (rBot - rTop) * Math.pow(dropFrac, 0.92) + pleat + radOffset;

    // Tattered jagged hem at bottom (v = 0) fading smoothly up the garment
    const jagWave =
      Math.abs(Math.sin(u * Math.PI * jagFreq + 0.4)) * 0.65 +
      Math.sin(u * Math.PI * jagFreq * 2.1) * 0.35;
    const jagDrop = jagAmp * jagWave * Math.pow(dropFrac, 2.2) * (0.3 + 0.7 * edgeFade);

    const x = Math.sin(theta) * radius * squircleX;
    const z = Math.cos(theta) * radius * flareZ;
    const y = -height * dropFrac - jagDrop;
    return [x, y, z, u, v];
  }

  // Outer shell vertices (0 .. perShell - 1)
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const [x, y, z, u, v] = samplePoint(ix, iy, 0);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  // Inner shell vertices (perShell .. 2 * perShell - 1)
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const [x, y, z, u, v] = samplePoint(ix, iy, -thickness);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);

      const ia = perShell + a;
      const ib = perShell + b;
      const ic = perShell + c;
      const id = perShell + d;
      indices.push(ia, id, ib, ia, ic, id);
    }
  }

  // Stitch bottom hem edge (iy = 0)
  for (let ix = 0; ix < radialSegs; ix++) {
    const a = ix;
    const b = ix + 1;
    const ia = perShell + a;
    const ib = perShell + b;
    indices.push(a, ia, ib, a, ib, b);
  }

  // Stitch top edge (iy = heightSegs)
  const topBase = heightSegs * cols;
  for (let ix = 0; ix < radialSegs; ix++) {
    const a = topBase + ix;
    const b = a + 1;
    const ia = perShell + a;
    const ib = perShell + b;
    indices.push(a, b, ib, a, ib, ia);
  }

  // Stitch left & right vertical coat borders (ix = 0 and ix = radialSegs)
  for (let iy = 0; iy < heightSegs; iy++) {
    const l0 = iy * cols;
    const l1 = l0 + cols;
    const il0 = perShell + l0;
    const il1 = perShell + l1;
    indices.push(l0, l1, il1, l0, il1, il0);

    const r0 = iy * cols + radialSegs;
    const r1 = r0 + cols;
    const ir0 = perShell + r0;
    const ir1 = perShell + r1;
    indices.push(r0, ir0, ir1, r0, ir1, r1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the tattered pointed waistcoat tails visible through the open trench coat front.
 */
function createTatteredApronGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.145, 0.0);
  shape.lineTo(0.145, 0.0);
  shape.lineTo(0.13, -0.30);
  shape.lineTo(0.085, -0.44);
  shape.lineTo(0.04, -0.33);
  shape.lineTo(0.005, -0.47);
  shape.lineTo(-0.04, -0.34);
  shape.lineTo(-0.095, -0.43);
  shape.lineTo(-0.135, -0.29);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.009);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the curved raven-like Plague Doctor beak mask along a tapered downward spine
 * with a sculpted central bridge ridge and stitched cheek profiles.
 */
function createCurvedBeakGeometry() {
  const rings = [
    { y: -0.01, z: 0.095, rx: 0.118, ryTop: 0.092, ryBot: 0.092, ridge: 0.012 },
    { y: 0.004, z: 0.148, rx: 0.09, ryTop: 0.076, ryBot: 0.072, ridge: 0.015 },
    { y: -0.004, z: 0.205, rx: 0.064, ryTop: 0.056, ryBot: 0.05, ridge: 0.014 },
    { y: -0.025, z: 0.265, rx: 0.044, ryTop: 0.04, ryBot: 0.036, ridge: 0.011 },
    { y: -0.062, z: 0.322, rx: 0.026, ryTop: 0.026, ryBot: 0.022, ridge: 0.007 },
    { y: -0.104, z: 0.358, rx: 0.012, ryTop: 0.013, ryBot: 0.011, ridge: 0.003 },
    { y: -0.128, z: 0.368, rx: 0.002, ryTop: 0.002, ryBot: 0.002, ridge: 0.0 },
  ];

  const radialSegs = 18;
  const cols = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir < rings.length; ir++) {
    const r = rings[ir];
    const v = ir / (rings.length - 1);
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const ang = u * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const ridgeBoost = Math.pow(Math.max(0, cosA), 4) * r.ridge;
      const x = sinA * r.rx;
      const y = r.y + (cosA >= 0 ? cosA * r.ryTop : cosA * r.ryBot) + ridgeBoost;
      const z = r.z + Math.max(0, cosA) * 0.008;
      positions.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }

  for (let ir = 0; ir < rings.length - 1; ir++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = ir * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the wide, softly undulating weathered hat brim with realistic edge thickness.
 */
function createWeatheredHatBrimGeometry() {
  const radialSegs = 36;
  const ringSegs = 4;
  const innerR = 0.165;
  const outerR = 0.435;
  const thickness = 0.017;

  const cols = radialSegs + 1;
  const rows = ringSegs + 1;
  const perFace = cols * rows;
  const positions = [];
  const uvs = [];
  const indices = [];

  function sampleBrim(ix, ir, yOff) {
    const u = ix / radialSegs;
    const v = ir / ringSegs;
    const theta = u * Math.PI * 2;
    const r = innerR + (outerR - innerR) * v;
    const wave =
      Math.cos(theta * 2) * 0.018 * v +
      Math.sin(theta * 3 + 0.7) * 0.007 * v -
      0.014 * Math.cos(theta) * v * v;
    const x = Math.sin(theta) * r * 1.03;
    const z = Math.cos(theta) * r * 1.06;
    const y = wave + yOff;
    return [x, y, z, u, v];
  }

  for (let ir = 0; ir < rows; ir++) {
    for (let ix = 0; ix < cols; ix++) {
      const [x, y, z, u, v] = sampleBrim(ix, ir, thickness * 0.5);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  for (let ir = 0; ir < rows; ir++) {
    for (let ix = 0; ix < cols; ix++) {
      const [x, y, z, u, v] = sampleBrim(ix, ir, -thickness * 0.5);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let ir = 0; ir < ringSegs; ir++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = ir * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, d, a, d, b);

      const ia = perFace + a;
      const ib = perFace + b;
      const ic = perFace + c;
      const id = perFace + d;
      indices.push(ia, id, ic, ia, ib, id);
    }
  }

  const outerRow = ringSegs * cols;
  for (let ix = 0; ix < radialSegs; ix++) {
    const a = outerRow + ix;
    const b = a + 1;
    const ia = perFace + a;
    const ib = perFace + b;
    indices.push(a, ia, ib, a, ib, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the subtly crumpled flat-top leather crown of the Plague Doctor hat.
 */
function createWeatheredHatCrownGeometry() {
  const geo = new THREE.CylinderGeometry(0.172, 0.194, 0.185, 28, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(x, z);
    const topBlend = Math.max(0, (y + 0.0925) / 0.185);
    const pinch = Math.cos(ang * 2) * 0.011 * topBlend;
    const dent = Math.sin(ang * 3 + 0.5) * 0.005 * (1 - Math.abs(topBlend - 0.5) * 2);
    pos.setX(i, x * (1 + pinch + dent));
    pos.setZ(i, z * 1.05 * (1 - pinch * 0.5));
    // Subtle central crown dip at very top
    if (y > 0.088 && Math.hypot(x, z) < 0.13) {
      pos.setY(i, y - 0.011 * (1 - Math.hypot(x, z) / 0.15));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a weathered leather-gloved hand (palm, thumb, contoured fingers, and cuff seam)
 * anchored cleanly around a weapon grip point.
 */
function buildGlovedHand(gloveMat, cuffMat, mirror = 1) {
  const hand = new THREE.Group();

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.115), gloveMat);
  palm.castShadow = true;
  hand.add(palm);

  const knuckleRidge = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.032, 0.088), cuffMat);
  knuckleRidge.position.set(0, 0.038, 0.012);
  hand.add(knuckleRidge);

  const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.072, 0.078), gloveMat);
  fingers.position.set(0, -0.048, 0.025);
  fingers.rotation.x = 0.2;
  hand.add(fingers);

  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.056, 0.075), gloveMat);
  thumb.position.set(-0.055 * mirror, -0.012, 0.022);
  thumb.rotation.z = 0.34 * mirror;
  hand.add(thumb);

  const wristWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.055, 10), cuffMat);
  wristWrap.rotation.x = Math.PI / 2;
  wristWrap.position.set(0, 0, -0.068);
  hand.add(wristWrap);

  return hand;
}

/**
 * Shared ground energy ring under the active hero.
 */
function createFootRing(root) {
  const footRing = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.86, 36),
    new THREE.MeshBasicMaterial({ color: 0x20f5a6, side: THREE.DoubleSide, transparent: true, opacity: 0.58 })
  );
  footRing.rotation.x = -Math.PI / 2;
  footRing.position.y = 0.035;
  root.add(footRing);
  return footRing;
}

/**
 * Shared floating 3D overhead Health & Shield bar anchored above the hero's head.
 */
function createOverheadBar(root, yPos = 2.42) {
  const overheadBar = new THREE.Group();
  overheadBar.position.set(0, yPos, 0);
  overheadBar.visible = false;

  const ohBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.22),
    new THREE.MeshBasicMaterial({ color: 0x050c16, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  overheadBar.add(ohBg);

  const ohHpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x20f5a6, side: THREE.DoubleSide })
  );
  ohHpFill.position.set(0, 0.035, 0.01);
  overheadBar.add(ohHpFill);

  const ohShieldFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 0.055),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  ohShieldFill.position.set(0, -0.05, 0.01);
  overheadBar.add(ohShieldFill);
  root.add(overheadBar);

  return {
    overheadBar,
    ohHpFill,
    ohShieldFill,
    updateOverheadBar(hpFrac, shieldFrac, camera) {
      if (!overheadBar.visible) return;
      const h = Math.max(0.001, Math.min(1, hpFrac));
      const s = Math.max(0.001, Math.min(1, shieldFrac));
      ohHpFill.scale.x = h;
      ohHpFill.position.x = -(1 - h) * 0.66;
      ohHpFill.material.color.setHex(h < 0.3 ? 0xff4d6d : h < 0.6 ? 0xffcb47 : 0x20f5a6);

      ohShieldFill.scale.x = s;
      ohShieldFill.position.x = -(1 - s) * 0.66;
      ohShieldFill.visible = shieldFrac > 0.005;

      if (camera) {
        overheadBar.quaternion.copy(camera.quaternion);
      }
    },
  };
}

/**
 * Attaches all 5 game weapons and modular 3D gun parts to the hero's weapon pivot.
 */
function attachWeaponsAndParts(armsAndWeaponPivot, rightHandPos, leftHandPos, trimMat, glowMat) {
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(rightHandPos[0], rightHandPos[1] + 0.065, rightHandPos[2] + 0.04);
  armsAndWeaponPivot.add(weaponGroup);

  const gunDarkMat = new THREE.MeshStandardMaterial({ color: 0x101824, metalness: 0.85, roughness: 0.24 });
  const gunSteelMat = new THREE.MeshStandardMaterial({ color: 0x334863, metalness: 0.82, roughness: 0.25 });

  const sharedGrip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.17, 0.09), gunDarkMat);
  sharedGrip.position.set(0, -0.065, -0.02);
  sharedGrip.rotation.x = 0.22;
  weaponGroup.add(sharedGrip);

  const sharedForegrip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.08), gunSteelMat);
  sharedForegrip.position.set(leftHandPos[0] - rightHandPos[0], -0.065, leftHandPos[2] - rightHandPos[2] - 0.03);
  sharedForegrip.rotation.z = -0.28;
  weaponGroup.add(sharedForegrip);

  const weaponMeshes = [];

  // 0: Venom Fang Rifle
  const w0 = new THREE.Group();
  const w0Body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.64), gunDarkMat);
  w0Body.position.set(0, 0.03, 0.14);
  const w0Stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.22), gunSteelMat);
  w0Stock.position.set(0, 0.01, -0.24);
  const w0Barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.042, 0.56, 10),
    new THREE.MeshStandardMaterial({ color: 0x20f5a6, emissive: 0x20f5a6, emissiveIntensity: 2.3 })
  );
  w0Barrel.rotation.x = Math.PI / 2;
  w0Barrel.position.set(0, 0.04, 0.52);
  const w0Shroud = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.4), gunSteelMat);
  w0Shroud.position.set(0, 0.04, 0.46);
  w0.add(w0Body, w0Stock, w0Barrel, w0Shroud);
  weaponGroup.add(w0);
  weaponMeshes.push(w0);

  // 1: Blight Flask Mortar
  const w1 = new THREE.Group();
  const w1Body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.52), gunDarkMat);
  w1Body.position.set(0, 0.03, 0.14);
  const w1Tube = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.54, 12), gunSteelMat);
  w1Tube.rotation.x = Math.PI / 2;
  w1Tube.position.set(0, 0.06, 0.38);
  const w1Vial = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x9eff3b, emissive: 0x76ff03, emissiveIntensity: 2.6 })
  );
  w1Vial.position.set(0, 0.15, 0.22);
  w1.add(w1Body, w1Tube, w1Vial);
  weaponGroup.add(w1);
  weaponMeshes.push(w1);

  // 2: Contagion Beam Emitter
  const w2 = new THREE.Group();
  const w2Body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, 0.68), gunDarkMat);
  w2Body.position.set(0, 0.03, 0.2);
  const w2Ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.028, 8, 18),
    new THREE.MeshStandardMaterial({ color: 0xc06bff, emissive: 0xc06bff, emissiveIntensity: 2.7 })
  );
  w2Ring1.position.set(0, 0.04, 0.56);
  const w2Ring2 = w2Ring1.clone();
  w2Ring2.scale.setScalar(0.8);
  w2Ring2.position.z = 0.72;
  w2.add(w2Body, w2Ring1, w2Ring2);
  weaponGroup.add(w2);
  weaponMeshes.push(w2);

  // 3: Solar Igniter Cannon
  const w3 = new THREE.Group();
  const w3Body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.56), gunDarkMat);
  w3Body.position.set(0, 0.03, 0.16);
  const w3Main = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.62, 10), trimMat);
  w3Main.rotation.x = Math.PI / 2;
  w3Main.position.set(0, 0.04, 0.42);
  const w3Core = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffcb47, emissive: 0xff9800, emissiveIntensity: 3.0 })
  );
  w3Core.position.set(0, 0.04, 0.76);
  w3.add(w3Body, w3Main, w3Core);
  weaponGroup.add(w3);
  weaponMeshes.push(w3);

  // 4: Serpent Crescent Blade
  const w4 = new THREE.Group();
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.46, 8), trimMat);
  hilt.rotation.x = Math.PI / 2;
  hilt.position.set(0, 0.01, 0.14);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), gunSteelMat);
  guard.position.set(0, 0.01, 0.36);
  const blade = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.045, 6, 20, Math.PI * 0.82),
    new THREE.MeshStandardMaterial({ color: 0x2dd4ff, emissive: 0x20f5a6, emissiveIntensity: 2.8 })
  );
  blade.rotation.x = Math.PI / 2;
  blade.rotation.z = -Math.PI * 0.36;
  blade.position.set(0, 0.01, 0.54);
  w4.add(hilt, guard, blade);
  weaponGroup.add(w4);
  weaponMeshes.push(w4);

  // 5: Viper Scattergun (Twin-barrel toxic shotgun)
  const w5 = new THREE.Group();
  const w5Body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.56), gunDarkMat);
  w5Body.position.set(0, 0.03, 0.14);
  const w5Barrels = new THREE.Group();
  for (const bx of [-0.042, 0.042]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.56, 10), gunSteelMat);
    b.rotation.x = Math.PI / 2;
    b.position.set(bx, 0.065, 0.54);
    w5Barrels.add(b);
  }
  const w5Pump = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.08, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 2.1 })
  );
  w5Pump.position.set(0, -0.01, 0.5);
  w5.add(w5Body, w5Barrels, w5Pump);
  weaponGroup.add(w5);
  weaponMeshes.push(w5);

  // 6: Cryo Railgun (Twin electromagnetic rails + glowing frost core)
  const w6 = new THREE.Group();
  const w6Body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, 0.58), gunDarkMat);
  w6Body.position.set(0, 0.03, 0.14);
  const w6RailTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.72), gunSteelMat);
  w6RailTop.position.set(0, 0.095, 0.58);
  const w6RailBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.72), gunSteelMat);
  w6RailBot.position.set(0, 0.015, 0.58);
  const w6Beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.9 })
  );
  w6Beam.rotation.x = Math.PI / 2;
  w6Beam.position.set(0, 0.055, 0.58);
  w6.add(w6Body, w6RailTop, w6RailBot, w6Beam);
  weaponGroup.add(w6);
  weaponMeshes.push(w6);

  // Modular 3D Gun Part Attachments
  const gunPartMeshes = { barrel: {}, core: {}, mag: {}, optic: {} };

  const bRifled = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 10), gunSteelMat);
  bRifled.rotation.x = Math.PI / 2;
  bRifled.position.set(0, 0.045, 0.86);
  weaponGroup.add(bRifled);
  gunPartMeshes.barrel.rifled = bRifled;

  const bHeavy = new THREE.Group();
  const bH1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.36), trimMat);
  bH1.position.set(0, 0.045, 0.85);
  const bHRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), glowMat);
  bHRing.position.set(0, 0.045, 1.04);
  bHeavy.add(bH1, bHRing);
  weaponGroup.add(bHeavy);
  gunPartMeshes.barrel.heavy = bHeavy;

  const cIso = new THREE.Group();
  for (const s of [-1, 1]) {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 8), glowMat);
    cell.rotation.x = Math.PI / 2;
    cell.position.set(s * 0.11, 0.05, 0.22);
    cIso.add(cell);
  }
  weaponGroup.add(cIso);
  gunPartMeshes.core.isotope = cIso;

  const cOmega = new THREE.Group();
  for (const s of [-1, 1]) {
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.28), glowMat);
    coil.position.set(s * 0.12, 0.06, 0.24);
    cOmega.add(coil);
  }
  const cTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), trimMat);
  cTop.position.set(0, 0.15, 0.24);
  cOmega.add(cTop);
  weaponGroup.add(cOmega);
  gunPartMeshes.core.omega = cOmega;

  const mRapid = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.11), trimMat);
  mRapid.position.set(0, -0.09, 0.16);
  mRapid.rotation.x = 0.28;
  weaponGroup.add(mRapid);
  gunPartMeshes.mag.rapid = mRapid;

  const mOverload = new THREE.Group();
  const mDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 12), trimMat);
  mDrum.rotation.z = Math.PI / 2;
  mDrum.position.set(0, -0.08, 0.16);
  const mGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.155, 10), glowMat);
  mGlow.rotation.z = Math.PI / 2;
  mGlow.position.set(0, -0.08, 0.16);
  mOverload.add(mDrum, mGlow);
  weaponGroup.add(mOverload);
  gunPartMeshes.mag.overload = mOverload;

  const oReflex = new THREE.Group();
  const oBase = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.14), gunSteelMat);
  oBase.position.set(0, 0.14, 0.06);
  const oLens = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), glowMat);
  oLens.position.set(0, 0.19, 0.06);
  oReflex.add(oBase, oLens);
  weaponGroup.add(oReflex);
  gunPartMeshes.optic.reflex = oReflex;

  const oPred = new THREE.Group();
  const oTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.28, 10), trimMat);
  oTube.rotation.x = Math.PI / 2;
  oTube.position.set(0, 0.17, 0.08);
  const oLaser = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), glowMat);
  oLaser.position.set(0.07, 0.04, 0.56);
  oPred.add(oTube, oLaser);
  weaponGroup.add(oPred);
  gunPartMeshes.optic.predator = oPred;

  function setGunParts(equipped = {}) {
    Object.entries(gunPartMeshes).forEach(([slot, variants]) => {
      const activeId = equipped[slot] || 'std';
      Object.entries(variants).forEach(([id, mesh]) => {
        mesh.visible = id === activeId;
      });
    });
  }
  setGunParts({});

  return { weaponMeshes, setGunParts };
}

function buildPlagueDoctorHero() {
  const root = new THREE.Group();

  const coatTex = createPlagueLeatherTextures();
  const saddleTex = createSaddleLeatherTexture('#694f3d', '#3a2b21');
  const bootTex = createSaddleLeatherTexture('#45352b', '#261d17');

  // Weathered dark charcoal leather for trench coat, shoulder capelet & hat
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: coatTex.map,
    bumpMap: coatTex.bumpMap,
    bumpScale: 0.022,
    metalness: 0.18,
    roughness: 0.52,
  });

  // Slightly darker cured leather for waistcoat, trousers, sleeves, cowl & mask
  const darkLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x262220,
    bumpMap: coatTex.bumpMap,
    bumpScale: 0.016,
    metalness: 0.15,
    roughness: 0.58,
  });

  // Inner dark coat lining / shadow seam
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x1a1716,
    metalness: 0.1,
    roughness: 0.72,
  });

  // Warm distressed brown leather for utility belt, pouches, hatband & gloves
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: saddleTex,
    metalness: 0.14,
    roughness: 0.56,
  });

  // Dark weathered brown leather for tall boots & glove cuffs
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bootTex,
    metalness: 0.16,
    roughness: 0.54,
  });

  // Aged tarnished brass & gunmetal hardware (buttons, buckle, goggle frames)
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb9914e,
    metalness: 0.78,
    roughness: 0.34,
  });
  const goggleFrameMat = new THREE.MeshStandardMaterial({
    color: 0x524c46,
    metalness: 0.82,
    roughness: 0.28,
  });
  const goggleLensMat = new THREE.MeshStandardMaterial({
    color: 0xc2d2da,
    emissive: 0x455a66,
    emissiveIntensity: 0.42,
    metalness: 0.45,
    roughness: 0.16,
  });

  // Weapon-synced alchemical bio-reagent glow (used on belt vial, wrist vials & active gun)
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x20f5a6,
    emissive: 0x20f5a6,
    emissiveIntensity: 1.45,
    roughness: 0.22,
  });

  // Ground energy ring under player
  const footRing = createFootRing(root);

  // ==================== PELVIS & TROUSERS WAIST (Anchored at y = 0.92) ====================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.92, 0);
  root.add(pelvisGroup);

  const pelvisCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.2, 12), darkLeatherMat);
  pelvisCore.scale.set(1.15, 1.0, 0.82);
  pelvisCore.castShadow = true;
  pelvisGroup.add(pelvisCore);

  // ==================== GROUNDED ARTICULATED LEGS & TALL LEATHER BOOTS ====================
  function buildLeg(side) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.155, 0.88, 0);

    // Dark weathered trousers (hip 0 -> knee -0.40)
    addAnchoredLimb(legPivot, [0, 0, 0], [0, -0.4, 0.025], 0.105, 0.088, darkLeatherMat, innerMat);

    // Knee pivot
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0.025);
    legPivot.add(kneePivot);

    // Upper knee trouser fold
    const kneeFold = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.086, 0.09, 10), darkLeatherMat);
    kneePivot.add(kneeFold);

    // Shin segment (knee 0 -> ankle -0.38)
    addAnchoredLimb(kneePivot, [0, 0, 0], [0, -0.38, -0.025], 0.088, 0.074, bootMat, innerMat);

    // Tall folded leather boot shaft (mid-shin to ankle)
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.084, 0.31, 12), bootMat);
    bootShaft.position.set(0, -0.21, -0.01);
    bootShaft.castShadow = true;
    kneePivot.add(bootShaft);

    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.105, 0.065, 12), beltMat);
    bootCuff.position.set(0, -0.07, -0.005);
    kneePivot.add(bootCuff);

    // Grounded Leather Boot (sole sits flush at y = 0.00 in root space)
    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.42, -0.01);
    kneePivot.add(bootGroup);

    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.105, 0.28), bootMat);
    bootUpper.position.set(0, 0.02, 0.045);
    bootUpper.castShadow = true;
    bootGroup.add(bootUpper);

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), bootMat);
    bootToe.scale.set(0.98, 0.62, 1.25);
    bootToe.position.set(0, 0.005, 0.185);
    bootToe.castShadow = true;
    bootGroup.add(bootToe);

    const bootHeel = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.042, 0.1), innerMat);
    bootHeel.position.set(0, -0.036, -0.055);
    bootGroup.add(bootHeel);

    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.036, 0.35), innerMat);
    bootSole.position.set(0, -0.04, 0.058);
    bootGroup.add(bootSole);

    return { legPivot, kneePivot };
  }

  const leftLegObj = buildLeg(-1);
  const rightLegObj = buildLeg(1);
  root.add(leftLegObj.legPivot, rightLegObj.legPivot);

  // ==================== UPPER TORSO, COAT BODICE, CAPELET & SKIRT (Anchored at y = 0.98) ====================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.98, 0);
  root.add(torsoGroup);

  // Inner dark vest / tunic core (trimmed cleanly inside coat bodice)
  const innerVest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.19, 0.56, 14), darkLeatherMat);
  innerVest.scale.set(1.12, 1.0, 0.8);
  innerVest.position.set(0, 0.3, 0.01);
  innerVest.castShadow = true;
  torsoGroup.add(innerVest);

  // Sculpted front waistcoat placket visible in the open coat V-neck
  const vestFront = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.07), darkLeatherMat);
  vestFront.position.set(0, 0.33, 0.175);
  vestFront.rotation.x = -0.06;
  torsoGroup.add(vestFront);

  // Open Trench Coat Upper Bodice wrapping sides & back around the vest
  const coatBodiceGeo = createGarmentShellGeometry({
    thetaStart: 0.26,
    thetaEnd: Math.PI * 2 - 0.26,
    height: 0.58,
    rTop: 0.26,
    rBot: 0.235,
    radialSegs: 24,
    heightSegs: 8,
    pleatCount: 4,
    pleatAmp: 0.012,
    jagAmp: 0.0,
    thickness: 0.024,
    squircleX: 1.18,
    flareZ: 0.86,
  });
  const coatBodice = new THREE.Mesh(coatBodiceGeo, coatMat);
  coatBodice.position.set(0, 0.59, 0);
  coatBodice.castShadow = true;
  torsoGroup.add(coatBodice);

  // Sculpted Folded Coat Lapels & Brass Studs
  for (const s of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.036), coatMat);
    lapel.position.set(s * 0.145, 0.42, 0.195);
    lapel.rotation.z = -s * 0.24;
    lapel.rotation.y = s * 0.28;
    lapel.rotation.x = -0.08;
    lapel.castShadow = true;
    torsoGroup.add(lapel);

    const lowerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.015, 8), brassMat);
    lowerBtn.rotation.x = Math.PI / 2;
    lowerBtn.position.set(s * 0.115, 0.26, 0.215);
    torsoGroup.add(lowerBtn);
  }

  // Upturned High Leather Coat Collar
  const coatCollarGeo = createGarmentShellGeometry({
    thetaStart: 0.45,
    thetaEnd: Math.PI * 2 - 0.45,
    height: 0.15,
    rTop: 0.195,
    rBot: 0.165,
    radialSegs: 20,
    heightSegs: 4,
    pleatCount: 2,
    pleatAmp: 0.004,
    jagAmp: 0.0,
    thickness: 0.02,
    squircleX: 1.04,
    flareZ: 0.96,
  });
  const coatCollar = new THREE.Mesh(coatCollarGeo, coatMat);
  coatCollar.position.set(0, 0.72, -0.01);
  coatCollar.castShadow = true;
  torsoGroup.add(coatCollar);

  // ==================== TWO-TIERED SHOULDER CAPELET (MANTLE) ====================
  const capeLowerPivot = new THREE.Group();
  capeLowerPivot.position.set(0, 0.60, 0);
  torsoGroup.add(capeLowerPivot);

  const capeLower = new THREE.Mesh(
    createGarmentShellGeometry({
      thetaStart: 0.42,
      thetaEnd: Math.PI * 2 - 0.42,
      height: 0.26,
      rTop: 0.245,
      rBot: 0.445,
      radialSegs: 28,
      heightSegs: 8,
      pleatCount: 8,
      pleatAmp: 0.015,
      jagAmp: 0.036,
      jagFreq: 14,
      thickness: 0.018,
      squircleX: 1.24,
      flareZ: 0.82,
    }),
    coatMat
  );
  capeLower.castShadow = true;
  capeLowerPivot.add(capeLower);

  const capeUpper = new THREE.Mesh(
    createGarmentShellGeometry({
      thetaStart: 0.48,
      thetaEnd: Math.PI * 2 - 0.48,
      height: 0.16,
      rTop: 0.215,
      rBot: 0.39,
      radialSegs: 24,
      heightSegs: 6,
      pleatCount: 6,
      pleatAmp: 0.011,
      jagAmp: 0.022,
      jagFreq: 10,
      thickness: 0.018,
      squircleX: 1.22,
      flareZ: 0.8,
    }),
    coatMat
  );
  capeUpper.position.y = 0.018;
  capeUpper.castShadow = true;
  capeLowerPivot.add(capeUpper);

  // Shoulder rivets on front capelet tabs
  for (const s of [-1, 1]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), brassMat);
    rivet.position.set(s * 0.18, -0.02, 0.19);
    capeLowerPivot.add(rivet);
  }

  // ==================== WAIST LEATHER UTILITY BELT & POUCHES ====================
  const beltGroup = new THREE.Group();
  beltGroup.position.set(0, 0.055, 0);
  torsoGroup.add(beltGroup);

  const beltBand = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.264, 0.095, 18), beltMat);
  beltBand.scale.set(1.17, 1.0, 0.87);
  beltBand.castShadow = true;
  beltGroup.add(beltBand);

  // Front leather buckle & looped belt tongue
  const buckleWrap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.105, 0.052), beltMat);
  buckleWrap.position.set(0, 0.0, 0.228);
  beltGroup.add(buckleWrap);

  const buckleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.086, 0.058), brassMat);
  buckleFrame.position.set(0, 0.0, 0.232);
  beltGroup.add(buckleFrame);

  const beltTongue = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.145, 0.022), beltMat);
  beltTongue.position.set(-0.022, -0.068, 0.242);
  beltTongue.rotation.z = -0.34;
  beltGroup.add(beltTongue);

  // Front-left double leather pouch (viewer's left, +X)
  const frontPouch = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.115, 0.082), beltMat);
  frontPouch.position.set(0.145, -0.015, 0.215);
  frontPouch.rotation.y = 0.38;
  frontPouch.castShadow = true;
  beltGroup.add(frontPouch);

  const frontPouchFlap = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.048, 0.088), bootMat);
  frontPouchFlap.position.set(0.145, 0.024, 0.218);
  frontPouchFlap.rotation.y = 0.38;
  beltGroup.add(frontPouchFlap);

  // Right-hip (viewer's right, -X) large vertical leather satchel/field pouch
  const sideSatchel = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.195, 0.155), beltMat);
  sideSatchel.position.set(-0.295, -0.045, 0.045);
  sideSatchel.rotation.z = -0.08;
  sideSatchel.castShadow = true;
  beltGroup.add(sideSatchel);

  const satchelStrap = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.072, 0.162), bootMat);
  satchelStrap.position.set(-0.298, 0.025, 0.045);
  satchelStrap.rotation.z = -0.08;
  beltGroup.add(satchelStrap);

  // Rear-left rounded hip canteen pouch (+X, -Z)
  const rearPouch = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.125, 10), beltMat);
  rearPouch.position.set(0.285, -0.025, -0.075);
  rearPouch.castShadow = true;
  beltGroup.add(rearPouch);

  // Active Weapon-Synced Alchemical Belt Vial (`core` rotated in game3d.js!)
  const vialHousing = new THREE.Group();
  vialHousing.position.set(-0.255, 0.055, 0.155);
  beltGroup.add(vialHousing);

  const vialCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.025, 8), brassMat);
  vialCapTop.position.y = 0.058;
  const vialCapBot = vialCapTop.clone();
  vialCapBot.position.y = -0.058;
  vialHousing.add(vialCapTop, vialCapBot);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), glowMat);
  vialHousing.add(core);

  // ==================== LONG OPEN TRENCH COAT SKIRT & TATTERED APRON ====================
  const coatSkirtPivot = new THREE.Group();
  coatSkirtPivot.position.set(0, 0.02, 0);
  torsoGroup.add(coatSkirtPivot);

  const coatLeft = new THREE.Mesh(
    createGarmentShellGeometry({
      thetaStart: 0.24,
      thetaEnd: 1.88,
      height: 0.77,
      rTop: 0.255,
      rBot: 0.41,
      radialSegs: 16,
      heightSegs: 12,
      pleatCount: 4,
      pleatAmp: 0.018,
      jagAmp: 0.042,
      jagFreq: 8,
      thickness: 0.022,
      squircleX: 1.15,
      flareZ: 0.88,
    }),
    coatMat
  );
  coatLeft.castShadow = true;
  coatSkirtPivot.add(coatLeft);

  const coatRight = new THREE.Mesh(
    createGarmentShellGeometry({
      thetaStart: Math.PI * 2 - 1.88,
      thetaEnd: Math.PI * 2 - 0.24,
      height: 0.77,
      rTop: 0.255,
      rBot: 0.41,
      radialSegs: 16,
      heightSegs: 12,
      pleatCount: 4,
      pleatAmp: 0.018,
      jagAmp: 0.042,
      jagFreq: 8,
      thickness: 0.022,
      squircleX: 1.15,
      flareZ: 0.88,
    }),
    coatMat
  );
  coatRight.castShadow = true;
  coatSkirtPivot.add(coatRight);

  const coatBack = new THREE.Mesh(
    createGarmentShellGeometry({
      thetaStart: 1.72,
      thetaEnd: Math.PI * 2 - 1.72,
      height: 0.79,
      rTop: 0.25,
      rBot: 0.445,
      radialSegs: 22,
      heightSegs: 12,
      pleatCount: 5,
      pleatAmp: 0.026,
      jagAmp: 0.04,
      jagFreq: 10,
      thickness: 0.022,
      squircleX: 1.15,
      flareZ: 0.9,
    }),
    coatMat
  );
  coatBack.castShadow = true;
  coatSkirtPivot.add(coatBack);

  // Tattered pointed inner tunic apron hanging behind the belt buckle
  const coatApron = new THREE.Mesh(createTatteredApronGeometry(), darkLeatherMat);
  coatApron.position.set(0, 0.01, 0.165);
  coatApron.rotation.x = -0.06;
  coatApron.castShadow = true;
  coatSkirtPivot.add(coatApron);

  // ==================== HOODED NECK & PLAGUE DOCTOR HEAD + HAT ====================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.2, 12), darkLeatherMat);
  neck.position.set(0, 0.72, 0);
  torsoGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.87, 0.01);
  torsoGroup.add(headGroup);

  // Wrapped dark leather hood / cowl cranium
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 14), darkLeatherMat);
  cranium.scale.set(0.92, 1.06, 1.04);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Hood leather strap wrapping head
  const maskStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.036, 16), beltMat);
  maskStrap.position.set(0, 0.025, -0.01);
  maskStrap.rotation.x = 0.08;
  headGroup.add(maskStrap);

  // Curved Raven Plague Beak Mask
  const beak = new THREE.Mesh(createCurvedBeakGeometry(), darkLeatherMat);
  beak.castShadow = true;
  headGroup.add(beak);

  // Round Gunmetal Goggles with Frosted Glass Lenses
  for (const s of [-1, 1]) {
    const goggleGroup = new THREE.Group();
    goggleGroup.position.set(s * 0.078, 0.034, 0.142);
    goggleGroup.rotation.y = s * 0.28;
    goggleGroup.rotation.x = 0.06;

    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.036, 16), goggleFrameMat);
    bezel.rotation.x = Math.PI / 2;
    goggleGroup.add(bezel);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.008, 8, 18), brassMat);
    rim.position.z = 0.017;
    goggleGroup.add(rim);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), goggleLensMat);
    lens.scale.set(1, 1, 0.48);
    lens.position.z = 0.014;
    goggleGroup.add(lens);

    headGroup.add(goggleGroup);
  }

  // Wide-Brimmed Weathered Plague Doctor Hat
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.132, 0.01);
  hatGroup.rotation.x = 0.055;
  headGroup.add(hatGroup);

  const hatBrim = new THREE.Mesh(createWeatheredHatBrimGeometry(), coatMat);
  hatBrim.castShadow = true;
  hatGroup.add(hatBrim);

  const hatCrown = new THREE.Mesh(createWeatheredHatCrownGeometry(), coatMat);
  hatCrown.position.y = 0.095;
  hatCrown.castShadow = true;
  hatGroup.add(hatCrown);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.191, 0.198, 0.036, 24), beltMat);
  hatBand.scale.set(1.0, 1.0, 1.05);
  hatBand.position.y = 0.025;
  hatGroup.add(hatBand);

  const hatBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.038, 0.044), brassMat);
  hatBuckle.position.set(0.194, 0.026, 0.03);
  hatGroup.add(hatBuckle);

  // ==================== TWO-HANDED ANCHORED ARMS, SLEEVES & WEAPON RIG ====================
  const armsAndWeaponPivot = new THREE.Group();
  armsAndWeaponPivot.position.set(0, 0.54, 0);
  torsoGroup.add(armsAndWeaponPivot);

  const rightHandPos = [0.16, -0.19, 0.44];
  const leftHandPos = [0.08, -0.19, 0.69];

  // Right Arm (Shoulder -> Elbow -> Coaxial Coat Cuff -> Gloved Hand)
  const rShoulder = [0.31, -0.02, 0];
  const rElbow = [0.38, -0.25, 0.15];
  addAnchoredLimb(armsAndWeaponPivot, rShoulder, rElbow, 0.088, 0.076, coatMat, darkLeatherMat);
  addAnchoredLimb(armsAndWeaponPivot, rElbow, rightHandPos, 0.08, 0.07, coatMat, darkLeatherMat);

  const rDir = new THREE.Vector3(...rightHandPos).sub(new THREE.Vector3(...rElbow));
  const rightCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.076, 0.095, 12), coatMat);
  rightCuff.position.copy(new THREE.Vector3(...rElbow).lerp(new THREE.Vector3(...rightHandPos), 0.78));
  rightCuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rDir.clone().normalize());
  armsAndWeaponPivot.add(rightCuff);

  const rightHand = buildGlovedHand(beltMat, bootMat, 1);
  rightHand.position.set(...rightHandPos);
  armsAndWeaponPivot.add(rightHand);

  // Left Arm (Shoulder -> Elbow -> Coaxial Coat Cuff -> Gloved Hand)
  const lShoulder = [-0.31, -0.02, 0];
  const lElbow = [-0.24, -0.25, 0.32];
  addAnchoredLimb(armsAndWeaponPivot, lShoulder, lElbow, 0.088, 0.076, coatMat, darkLeatherMat);
  addAnchoredLimb(armsAndWeaponPivot, lElbow, leftHandPos, 0.08, 0.07, coatMat, darkLeatherMat);

  const lDir = new THREE.Vector3(...leftHandPos).sub(new THREE.Vector3(...lElbow));
  const leftCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.076, 0.095, 12), coatMat);
  leftCuff.position.copy(new THREE.Vector3(...lElbow).lerp(new THREE.Vector3(...leftHandPos), 0.8));
  leftCuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lDir.clone().normalize());
  armsAndWeaponPivot.add(leftCuff);

  // Sleek Leather Wrist-Bracer with Twin Glowing Bio-Reagent Vials
  const bracerGroup = new THREE.Group();
  bracerGroup.position.set(-0.12, -0.22, 0.48);
  bracerGroup.rotation.y = 0.72;
  armsAndWeaponPivot.add(bracerGroup);

  const bracerStrap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.18), bootMat);
  bracerGroup.add(bracerStrap);

  const bracerVial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.15, 8), glowMat);
  bracerVial.rotation.x = Math.PI / 2;
  bracerVial.position.set(-0.026, 0.02, 0);
  bracerGroup.add(bracerVial);

  const leftHand = buildGlovedHand(beltMat, bootMat, -1);
  leftHand.position.set(...leftHandPos);
  armsAndWeaponPivot.add(leftHand);

  // ==================== DETAILED 3D WEAPONS, GUN PARTS & OVERHEAD BAR ====================
  const { weaponMeshes, setGunParts } = attachWeaponsAndParts(
    armsAndWeaponPivot,
    rightHandPos,
    leftHandPos,
    brassMat,
    glowMat
  );
  const overhead = createOverheadBar(root, 2.52);

  return {
    root,
    pelvisGroup,
    torsoGroup,
    headGroup,
    leftLeg: leftLegObj.legPivot,
    leftKnee: leftLegObj.kneePivot,
    rightLeg: rightLegObj.legPivot,
    rightKnee: rightLegObj.kneePivot,
    rightArmPivot: armsAndWeaponPivot,
    core,
    footRing,
    glowMat,
    weaponMeshes,
    overheadBar: overhead.overheadBar,
    ohHpFill: overhead.ohHpFill,
    ohShieldFill: overhead.ohShieldFill,
    setWeapon(idx, hexColor) {
      weaponMeshes.forEach((m, i) => {
        m.visible = i === idx;
      });
      glowMat.color.setHex(hexColor);
      glowMat.emissive.setHex(hexColor);
      footRing.material.color.setHex(hexColor);
    },
    setGunParts,
    /**
     * Animates coat skirt flare, side coat flaps, and shoulder capelet sway during stride or idle.
     */
    updateMotion(tSec, moving, stride) {
      if (moving) {
        coatBack.rotation.x = 0.12 + Math.abs(stride) * 0.08;
        coatLeft.rotation.x = -stride * 0.1 + 0.03;
        coatRight.rotation.x = stride * 0.1 + 0.03;
        coatLeft.rotation.z = 0.06 + Math.abs(stride) * 0.04;
        coatRight.rotation.z = -0.06 - Math.abs(stride) * 0.04;
        coatApron.rotation.x = -0.1 - Math.abs(stride) * 0.07;
        capeLowerPivot.rotation.x = 0.06 + Math.abs(stride) * 0.05;
      } else {
        const idleBreathe = Math.sin(tSec * 2.2) * 0.012;
        coatBack.rotation.x += (0.03 + idleBreathe - coatBack.rotation.x) * 0.14;
        coatLeft.rotation.x *= 0.85;
        coatRight.rotation.x *= 0.85;
        coatLeft.rotation.z += (0.02 - coatLeft.rotation.z) * 0.14;
        coatRight.rotation.z += (-0.02 - coatRight.rotation.z) * 0.14;
        coatApron.rotation.x += (-0.06 - coatApron.rotation.x) * 0.14;
        capeLowerPivot.rotation.x += (0.02 + idleBreathe * 0.8 - capeLowerPivot.rotation.x) * 0.14;
      }
    },
    updateOverheadBar: overhead.updateOverheadBar,
  };
}

/**
 * Attaches a katana scabbard and wrapped hilt diagonally across the upper back.
 */
function buildBackKatana(parent, offsetX, rotZ, scabbardMat, trimMat) {
  const katana = new THREE.Group();
  katana.position.set(offsetX, 0.36, -0.21);
  katana.rotation.z = rotZ;
  katana.rotation.x = 0.08;

  const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.92, 8), scabbardMat);
  scabbard.castShadow = true;
  katana.add(scabbard);

  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.018, 10), trimMat);
  guard.position.y = 0.46;
  katana.add(guard);

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.28, 8), scabbardMat);
  hilt.position.y = 0.61;
  katana.add(hilt);

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), trimMat);
  pommel.position.y = 0.76;
  katana.add(pommel);

  parent.add(katana);
}

/**
 * Builds a thick draped neck scarf with optional shoulder fold and front chest tails.
 */
function buildDrapedScarf(torsoGroup, scarfMat, withTails = false) {
  const scarf = new THREE.Group();
  scarf.position.set(0, 0.63, 0.01);

  const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.068, 10, 22), scarfMat);
  lowerRing.rotation.x = Math.PI / 2 + 0.1;
  lowerRing.scale.set(1.12, 0.96, 1.0);
  lowerRing.castShadow = true;
  scarf.add(lowerRing);

  const upperFold = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.054, 10, 20), scarfMat);
  upperFold.rotation.x = Math.PI / 2 + 0.06;
  upperFold.position.y = 0.072;
  upperFold.scale.set(1.06, 0.95, 1.0);
  scarf.add(upperFold);

  if (withTails) {
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.28, 0.026), scarfMat);
    tailL.position.set(-0.05, -0.15, 0.195);
    tailL.rotation.z = -0.14;
    tailL.rotation.x = -0.08;
    const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.22, 0.024), scarfMat);
    tailR.position.set(0.06, -0.12, 0.205);
    tailR.rotation.z = 0.18;
    tailR.rotation.x = -0.09;
    scarf.add(tailL, tailR);
  }

  torsoGroup.add(scarf);
  return scarf;
}

/**
 * Builds stylized swept or spiky hero hair anchored onto the upper cranium.
 */
function buildSculptedHair(headGroup, hairMat, style = 'spiky') {
  const hair = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.182, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  crown.scale.set(0.96, 1.0, 1.08);
  crown.position.set(0, 0.03, -0.015);
  hair.add(crown);

  const spikeCount = style === 'spiky' ? 9 : 6;
  for (let i = 0; i < spikeCount; i++) {
    const t = i / (spikeCount - 1);
    const angle = (t - 0.5) * 2.1;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, style === 'spiky' ? 0.15 : 0.12, 6), hairMat);
    spike.position.set(Math.sin(angle) * 0.13, 0.175 + (i % 2) * 0.02, 0.06 - Math.abs(angle) * 0.08);
    spike.rotation.x = style === 'swept' ? -0.95 : -0.35 + (i % 2) * 0.28;
    spike.rotation.z = -angle * 0.55;
    hair.add(spike);
  }
  headGroup.add(hair);
}

/**
 * Builds any of the 5 athletic superhero / tactical character arc models
 * ('saffron', 'shinobi', 'crimson', 'wraith', 'cobalt').
 */
function buildTacticalArcHero(characterId) {
  const root = new THREE.Group();
  const hexTex = createHexArmorTexture('#1d222b', '#394456');

  const palettes = {
    saffron: {
      suit: 0x1b1e24,
      armor: 0xe39624,
      pants: 0x1b1e24,
      trim: 0xf4b642,
      eye: 0x12151a,
      eyeEmissive: 0x3b2f16,
      armorMetal: 0.62,
      armorRough: 0.26,
    },
    shinobi: {
      suit: 0x22262f,
      armor: 0x363d49,
      pants: 0x1b1e24,
      trim: 0x6c7689,
      eye: 0xe2e8f0,
      eyeEmissive: 0x64748b,
      armorMetal: 0.45,
      armorRough: 0.36,
    },
    crimson: {
      suit: 0x1e2533,
      armor: 0x2d3748,
      pants: 0x1c2330,
      trim: 0xd93030,
      eye: 0xffffff,
      eyeEmissive: 0xff3b3b,
      armorMetal: 0.52,
      armorRough: 0.32,
    },
    wraith: {
      suit: 0x17191e,
      armor: 0xe6e4dc,
      pants: 0x181a20,
      trim: 0x8a6448,
      eye: 0xffa94d,
      eyeEmissive: 0xff4500,
      armorMetal: 0.28,
      armorRough: 0.38,
    },
    cobalt: {
      suit: 0x1a7899,
      armor: 0x455163,
      pants: 0x465264,
      trim: 0xf8fafc,
      eye: 0xffffff,
      eyeEmissive: 0xbae6fd,
      armorMetal: 0.42,
      armorRough: 0.34,
    },
  };
  const pal = palettes[characterId] || palettes.saffron;

  const suitMat = new THREE.MeshStandardMaterial({
    color: pal.suit,
    map: characterId === 'cobalt' ? null : hexTex,
    metalness: 0.28,
    roughness: 0.44,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: pal.armor,
    metalness: pal.armorMetal,
    roughness: pal.armorRough,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pal.pants,
    metalness: 0.22,
    roughness: 0.52,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trim,
    metalness: 0.6,
    roughness: 0.32,
  });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x12151b, metalness: 0.4, roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: pal.eye,
    emissive: pal.eyeEmissive,
    emissiveIntensity: characterId === 'saffron' ? 0.35 : 1.75,
    roughness: 0.18,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x20f5a6,
    emissive: 0x20f5a6,
    emissiveIntensity: 1.45,
    roughness: 0.22,
  });

  const footRing = createFootRing(root);

  // ==================== PELVIS & BELT ====================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.92, 0);
  root.add(pelvisGroup);

  const pelvisCore = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.26), pantsMat);
  pelvisCore.castShadow = true;
  pelvisGroup.add(pelvisCore);

  const codTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.27), characterId === 'saffron' ? armorMat : trimMat);
  codTrim.position.set(0, -0.02, 0.01);
  pelvisGroup.add(codTrim);

  // ==================== ATHLETIC ARTICULATED LEGS ====================
  const thighMat = characterId === 'cobalt' || characterId === 'shinobi' || characterId === 'wraith' ? pantsMat : suitMat;
  const shinMat = characterId === 'saffron' || characterId === 'wraith' ? armorMat : characterId === 'cobalt' ? armorMat : pantsMat;

  function buildLeg(side) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.175, 0.88, 0);

    addAnchoredLimb(legPivot, [0, 0, 0], [0, -0.4, 0.025], 0.115, 0.092, thighMat, jointMat);

    if (characterId === 'saffron') {
      const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.29, 0.18), armorMat);
      thighPlate.position.set(side * 0.04, -0.19, 0.01);
      legPivot.add(thighPlate);
    } else if (characterId === 'shinobi' || characterId === 'wraith') {
      const holsterMat = characterId === 'wraith'
        ? new THREE.MeshStandardMaterial({ map: createSaddleLeatherTexture('#865f42', '#4c3423'), roughness: 0.56 })
        : jointMat;
      const holster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.13), holsterMat);
      holster.position.set(side * 0.105, -0.18, 0.01);
      legPivot.add(holster);
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.108, 0.035, 12), jointMat);
      strap.position.set(0, -0.18, 0.01);
      legPivot.add(strap);
    } else if (characterId === 'cobalt') {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.14), armorMat);
      pocket.position.set(side * 0.105, -0.2, 0.01);
      legPivot.add(pocket);
    }

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0.025);
    legPivot.add(kneePivot);

    const kneePadMat = characterId === 'crimson' ? trimMat : armorMat;
    const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.12, 0.1), kneePadMat);
    kneeCap.position.set(0, 0.01, 0.082);
    kneePivot.add(kneeCap);

    addAnchoredLimb(kneePivot, [0, 0, 0], [0, -0.38, -0.025], 0.095, 0.075, shinMat, jointMat);

    if (characterId === 'saffron' || characterId === 'wraith' || characterId === 'cobalt') {
      const greave = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.28, 0.16), armorMat);
      greave.position.set(0, -0.18, 0.015);
      greave.castShadow = true;
      kneePivot.add(greave);
    } else if (characterId === 'crimson') {
      const shinTrim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.04), trimMat);
      shinTrim.position.set(0, -0.18, 0.082);
      kneePivot.add(shinTrim);
    }

    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.42, -0.01);
    kneePivot.add(bootGroup);

    const bootColorMat = characterId === 'saffron' ? armorMat : characterId === 'crimson' ? trimMat : jointMat;
    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.11, 0.29), bootColorMat);
    bootUpper.position.set(0, 0.02, 0.05);
    bootUpper.castShadow = true;
    bootGroup.add(bootUpper);

    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.34), jointMat);
    bootSole.position.set(0, -0.038, 0.055);
    bootGroup.add(bootSole);

    return { legPivot, kneePivot };
  }

  const leftLegObj = buildLeg(-1);
  const rightLegObj = buildLeg(1);
  root.add(leftLegObj.legPivot, rightLegObj.legPivot);

  // ==================== ATHLETIC ARMORED TORSO ====================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.98, 0);
  root.add(torsoGroup);

  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.185, 0.26, 12), suitMat);
  abdomen.scale.set(1.12, 1.0, 0.8);
  abdomen.position.set(0, 0.13, 0);
  torsoGroup.add(abdomen);

  // Sculpted abdominal armor blocks
  const absMat = characterId === 'wraith' || characterId === 'shinobi' ? armorMat : suitMat;
  for (let row = 0; row < 2; row++) {
    for (const s of [-1, 1]) {
      const ab = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.06), absMat);
      ab.position.set(s * 0.068, 0.11 + row * 0.095, 0.145);
      torsoGroup.add(ab);
    }
  }

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.42, 10), suitMat);
  chestCore.position.set(0, 0.4, 0);
  chestCore.scale.set(1.18, 1.0, 0.82);
  chestCore.castShadow = true;
  torsoGroup.add(chestCore);

  // Pectoral chest armor plates
  const chestPlateMat =
    characterId === 'wraith' || characterId === 'shinobi' ? armorMat :
    characterId === 'saffron' ? armorMat : suitMat;
  for (const s of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.24, 0.11), chestPlateMat);
    pec.position.set(s * 0.125, 0.44, 0.165);
    pec.rotation.z = -s * 0.08;
    pec.rotation.y = s * 0.14;
    pec.castShadow = true;
    torsoGroup.add(pec);

    const paul = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), characterId === 'saffron' || characterId === 'wraith' ? armorMat : suitMat);
    paul.scale.set(1.05, 0.9, 1.05);
    paul.position.set(s * 0.36, 0.54, 0);
    paul.castShadow = true;
    torsoGroup.add(paul);
  }

  // Character-specific Chest Emblems & Utility Belts
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), glowMat);
  core.position.set(0, 0.43, 0.22);
  torsoGroup.add(core);

  if (characterId === 'crimson') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.042, 0.04), whiteMat);
      wing.position.set(s * 0.13, 0.47, 0.215);
      wing.rotation.z = s * 0.24;
      torsoGroup.add(wing);
    }
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), trimMat);
    diamond.scale.set(0.85, 1.15, 0.45);
    diamond.position.set(0, 0.44, 0.228);
    torsoGroup.add(diamond);
    core.visible = false;

    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.225, 0.1, 14), trimMat);
    sash.scale.set(1.14, 1.0, 0.85);
    sash.position.set(0, 0.03, 0);
    torsoGroup.add(sash);
  } else if (characterId === 'cobalt') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.03), whiteMat);
    tTop.position.set(0, 0.48, 0.225);
    const tStem = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.03), whiteMat);
    tStem.position.set(0, 0.415, 0.225);
    torsoGroup.add(tTop, tStem);
    core.visible = false;

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 14), armorMat);
    belt.scale.set(1.15, 1.0, 0.85);
    belt.position.set(0, 0.03, 0);
    torsoGroup.add(belt);
  } else if (characterId === 'shinobi' || characterId === 'wraith') {
    const pouchMat = characterId === 'wraith'
      ? new THREE.MeshStandardMaterial({ map: createSaddleLeatherTexture('#865f42', '#4c3423'), roughness: 0.56 })
      : jointMat;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.23, 0.085, 14), pouchMat);
    belt.scale.set(1.15, 1.0, 0.86);
    belt.position.set(0, 0.03, 0);
    torsoGroup.add(belt);
    for (const px of [-0.18, -0.07, 0.07, 0.18]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.11, 0.07), pouchMat);
      pouch.position.set(px, 0.02, 0.205);
      pouch.castShadow = true;
      torsoGroup.add(pouch);
    }
    core.visible = false;
  } else if (characterId === 'saffron') {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.065, 14), armorMat);
    belt.scale.set(1.14, 1.0, 0.85);
    belt.position.set(0, 0.03, 0);
    torsoGroup.add(belt);
    core.scale.setScalar(0.65);
  }

  // Scarves, Capes & Back Katanas
  let capePivot = null;
  let scarfPivot = null;

  if (characterId === 'saffron') {
    const scarfTex = createCheckeredScarfTexture();
    const scarfMat = new THREE.MeshStandardMaterial({ map: scarfTex, roughness: 0.72 });
    scarfPivot = buildDrapedScarf(torsoGroup, scarfMat, true);
  } else if (characterId === 'shinobi') {
    const blackScarfMat = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.68 });
    scarfPivot = buildDrapedScarf(torsoGroup, blackScarfMat, false);
    const scabbardMat = new THREE.MeshStandardMaterial({ color: 0x181b22, metalness: 0.4, roughness: 0.45 });
    buildBackKatana(torsoGroup, 0.08, -0.45, scabbardMat, trimMat);
    buildBackKatana(torsoGroup, -0.08, 0.45, scabbardMat, trimMat);
  } else if (characterId === 'crimson') {
    const crimsonScarfMat = new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.58 });
    scarfPivot = buildDrapedScarf(torsoGroup, crimsonScarfMat, false);

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.61, -0.06);
    torsoGroup.add(capePivot);
    const capeGeo = createGarmentShellGeometry({
      thetaStart: 2.0,
      thetaEnd: Math.PI * 2 - 2.0,
      height: 1.24,
      rTop: 0.24,
      rBot: 0.58,
      radialSegs: 20,
      heightSegs: 12,
      pleatCount: 5,
      pleatAmp: 0.025,
      jagAmp: 0.02,
      jagFreq: 6,
      thickness: 0.016,
      squircleX: 1.18,
      flareZ: 0.85,
    });
    const capeMesh = new THREE.Mesh(capeGeo, crimsonScarfMat);
    capeMesh.castShadow = true;
    capePivot.add(capeMesh);
  } else if (characterId === 'wraith') {
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.62 });
    scarfPivot = buildDrapedScarf(torsoGroup, ivoryMat, false);
    const scabbardMat = new THREE.MeshStandardMaterial({ color: 0x262220, metalness: 0.35, roughness: 0.45 });
    const brassTrim = new THREE.MeshStandardMaterial({ color: 0xc49b50, metalness: 0.72, roughness: 0.32 });
    buildBackKatana(torsoGroup, 0.06, -0.46, scabbardMat, brassTrim);
  }

  // ==================== NECK & CHARACTER HEAD / MASK / HOOD ====================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.18, 12), suitMat);
  neck.position.set(0, 0.71, 0);
  torsoGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.87, 0.01);
  torsoGroup.add(headGroup);

  const headBaseMat =
    characterId === 'saffron' ? armorMat :
    characterId === 'wraith' ? new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.42 }) :
    suitMat;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), headBaseMat);
  cranium.scale.set(0.92, 1.08, 1.04);
  cranium.castShadow = true;
  headGroup.add(cranium);

  if (characterId === 'shinobi') {
    // Exposed upper face skin strip + dark stealth lower face mask + spiky hair
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99679, roughness: 0.52 });
    const eyeWindow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.12), skinMat);
    eyeWindow.position.set(0, 0.03, 0.135);
    headGroup.add(eyeWindow);

    const lowerMask = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.165, 0.18, 14), jointMat);
    lowerMask.position.set(0, -0.065, 0.025);
    headGroup.add(lowerMask);

    buildSculptedHair(headGroup, new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.6 }), 'spiky');
  } else if (characterId === 'crimson') {
    buildSculptedHair(headGroup, new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.5 }), 'swept');
    const bindi = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), trimMat);
    bindi.position.set(0, 0.09, 0.195);
    headGroup.add(bindi);
  } else if (characterId === 'wraith') {
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.58 });
    const hoodCap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.66), ivoryMat);
    hoodCap.scale.set(1.04, 1.12, 1.14);
    hoodCap.position.set(0, 0.035, -0.025);
    hoodCap.castShadow = true;
    headGroup.add(hoodCap);

    const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 6), ivoryMat);
    hoodPeak.position.set(0, 0.22, -0.08);
    hoodPeak.rotation.x = -0.55;
    headGroup.add(hoodPeak);
  } else if (characterId === 'cobalt') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
    const headTTop = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.025), whiteMat);
    headTTop.position.set(0, 0.13, 0.185);
    const headTStem = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.025), whiteMat);
    headTStem.position.set(0, 0.10, 0.185);
    headGroup.add(headTTop, headTStem);
  }

  // Stylized Angled Eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.028, 0.04), eyeMat);
    eye.position.set(s * 0.066, 0.03, 0.185);
    eye.rotation.z = s * 0.26;
    eye.rotation.y = s * 0.22;
    headGroup.add(eye);
  }

  // ==================== TWO-HANDED ANCHORED ARMS & WEAPON RIG ====================
  const armsAndWeaponPivot = new THREE.Group();
  armsAndWeaponPivot.position.set(0, 0.54, 0);
  torsoGroup.add(armsAndWeaponPivot);

  const rightHandPos = [0.16, -0.19, 0.44];
  const leftHandPos = [0.08, -0.19, 0.69];

  const forearmMat = characterId === 'saffron' || characterId === 'wraith' || characterId === 'cobalt' ? armorMat : suitMat;

  addAnchoredLimb(armsAndWeaponPivot, [0.36, -0.02, 0], [0.4, -0.25, 0.16], 0.09, 0.078, suitMat, jointMat);
  addAnchoredLimb(armsAndWeaponPivot, [0.4, -0.25, 0.16], rightHandPos, 0.082, 0.068, forearmMat, jointMat);
  const rightHand = buildGlovedHand(jointMat, trimMat, 1);
  rightHand.position.set(...rightHandPos);
  armsAndWeaponPivot.add(rightHand);

  addAnchoredLimb(armsAndWeaponPivot, [-0.36, -0.02, 0], [-0.24, -0.25, 0.32], 0.09, 0.078, suitMat, jointMat);
  addAnchoredLimb(armsAndWeaponPivot, [-0.24, -0.25, 0.32], leftHandPos, 0.082, 0.068, forearmMat, jointMat);
  const leftHand = buildGlovedHand(jointMat, trimMat, -1);
  leftHand.position.set(...leftHandPos);
  armsAndWeaponPivot.add(leftHand);

  const { weaponMeshes, setGunParts } = attachWeaponsAndParts(
    armsAndWeaponPivot,
    rightHandPos,
    leftHandPos,
    trimMat,
    glowMat
  );
  const overhead = createOverheadBar(root, 2.38);

  return {
    root,
    pelvisGroup,
    torsoGroup,
    headGroup,
    leftLeg: leftLegObj.legPivot,
    leftKnee: leftLegObj.kneePivot,
    rightLeg: rightLegObj.legPivot,
    rightKnee: rightLegObj.kneePivot,
    rightArmPivot: armsAndWeaponPivot,
    core,
    footRing,
    glowMat,
    weaponMeshes,
    overheadBar: overhead.overheadBar,
    ohHpFill: overhead.ohHpFill,
    ohShieldFill: overhead.ohShieldFill,
    setWeapon(idx, hexColor) {
      weaponMeshes.forEach((m, i) => {
        m.visible = i === idx;
      });
      glowMat.color.setHex(hexColor);
      glowMat.emissive.setHex(hexColor);
      footRing.material.color.setHex(hexColor);
    },
    setGunParts,
    updateMotion(tSec, moving, stride) {
      if (capePivot) {
        if (moving) {
          capePivot.rotation.x = 0.22 + Math.abs(stride) * 0.14;
        } else {
          capePivot.rotation.x += (0.06 + Math.sin(tSec * 2.1) * 0.025 - capePivot.rotation.x) * 0.12;
        }
      }
      if (scarfPivot) {
        scarfPivot.rotation.x = moving ? 0.04 + Math.abs(stride) * 0.03 : Math.sin(tSec * 2.1) * 0.01;
      }
    },
    updateOverheadBar: overhead.updateOverheadBar,
  };
}

/**
 * Classic Aegis Exo-Mech character option.
 */
function buildExoMechHero() {
  const root = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x2a3f59, metalness: 0.72, roughness: 0.28 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x4b688a, metalness: 0.68, roughness: 0.26 });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x101926, metalness: 0.85, roughness: 0.38 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe3b94f, metalness: 0.84, roughness: 0.22 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x20f5a6, emissive: 0x20f5a6, emissiveIntensity: 1.45, roughness: 0.22 });

  const footRing = createFootRing(root);
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.92, 0);
  root.add(pelvisGroup);
  const pelvisCore = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.3), armorMat);
  pelvisCore.castShadow = true;
  pelvisGroup.add(pelvisCore);

  function buildLeg(side) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.88, 0);
    addAnchoredLimb(legPivot, [0, 0, 0], [0, -0.4, 0.03], 0.115, 0.095, armorMat, jointMat);
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0.03);
    legPivot.add(kneePivot);
    const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.11), trimMat);
    kneeCap.position.set(0, 0.01, 0.09);
    kneePivot.add(kneeCap);
    addAnchoredLimb(kneePivot, [0, 0, 0], [0, -0.38, -0.03], 0.095, 0.078, armorMat, jointMat);
    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.32), armorMat);
    bootUpper.position.set(0, -0.4, 0.04);
    kneePivot.add(bootUpper);
    return { legPivot, kneePivot };
  }
  const leftLegObj = buildLeg(-1);
  const rightLegObj = buildLeg(1);
  root.add(leftLegObj.legPivot, rightLegObj.legPivot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.98, 0);
  root.add(torsoGroup);
  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.25, 0.44, 8), armorMat);
  chestCore.position.set(0, 0.4, 0);
  chestCore.scale.set(1.18, 1.0, 0.85);
  torsoGroup.add(chestCore);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 1), glowMat);
  core.position.set(0, 0.43, 0.26);
  torsoGroup.add(core);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.22), armorMat);
  pack.position.set(0, 0.42, -0.25);
  torsoGroup.add(pack);
  for (const s of [-1, 1]) {
    const paul = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.32), plateMat);
    paul.position.set(s * 0.43, 0.56, 0);
    paul.rotation.z = -s * 0.22;
    torsoGroup.add(paul);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, 0.01);
  torsoGroup.add(headGroup);
  headGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 14), armorMat));
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.195, 0.1, 16, 1, false, -Math.PI * 0.38, Math.PI * 0.76), glowMat);
  visor.position.set(0, 0.025, 0.045);
  headGroup.add(visor);

  const armsAndWeaponPivot = new THREE.Group();
  armsAndWeaponPivot.position.set(0, 0.54, 0);
  torsoGroup.add(armsAndWeaponPivot);
  const rightHandPos = [0.16, -0.19, 0.44];
  const leftHandPos = [0.08, -0.19, 0.69];
  addAnchoredLimb(armsAndWeaponPivot, [0.42, 0, 0], [0.44, -0.25, 0.16], 0.095, 0.082, armorMat, jointMat);
  addAnchoredLimb(armsAndWeaponPivot, [0.44, -0.25, 0.16], rightHandPos, 0.085, 0.07, plateMat, jointMat);
  addAnchoredLimb(armsAndWeaponPivot, [-0.42, 0, 0], [-0.26, -0.26, 0.34], 0.095, 0.082, armorMat, jointMat);
  addAnchoredLimb(armsAndWeaponPivot, [-0.26, -0.26, 0.34], leftHandPos, 0.085, 0.07, plateMat, jointMat);
  const rHand = buildGlovedHand(armorMat, trimMat, 1);
  rHand.position.set(...rightHandPos);
  const lHand = buildGlovedHand(armorMat, trimMat, -1);
  lHand.position.set(...leftHandPos);
  armsAndWeaponPivot.add(rHand, lHand);

  const { weaponMeshes, setGunParts } = attachWeaponsAndParts(armsAndWeaponPivot, rightHandPos, leftHandPos, trimMat, glowMat);
  const overhead = createOverheadBar(root, 2.38);

  return {
    root,
    pelvisGroup,
    torsoGroup,
    headGroup,
    leftLeg: leftLegObj.legPivot,
    leftKnee: leftLegObj.kneePivot,
    rightLeg: rightLegObj.legPivot,
    rightKnee: rightLegObj.kneePivot,
    rightArmPivot: armsAndWeaponPivot,
    core,
    footRing,
    glowMat,
    weaponMeshes,
    overheadBar: overhead.overheadBar,
    ohHpFill: overhead.ohHpFill,
    ohShieldFill: overhead.ohShieldFill,
    setWeapon(idx, hexColor) {
      weaponMeshes.forEach((m, i) => { m.visible = i === idx; });
      glowMat.color.setHex(hexColor);
      glowMat.emissive.setHex(hexColor);
      footRing.material.color.setHex(hexColor);
    },
    setGunParts,
    updateMotion() {},
    updateOverheadBar: overhead.updateOverheadBar,
  };
}

export function buildHeroModel(characterId = 'plague') {
  if (characterId === 'plague') return buildPlagueDoctorHero();
  if (characterId === 'mech') return buildExoMechHero();
  return buildTacticalArcHero(characterId);
}

export const BOSS_ARCHETYPES = {
  leviathan: {
    id: 'leviathan',
    name: 'KRAKEN-IX BIO-TYRANT',
    title: 'CORROSIVE APEX',
    primaryHex: 0x20f5a6,
    accentHex: 0xc06bff,
    speed: 6.7,
    dmg: 36,
    skillDmg: 48,
    skillCd: 3.4,
    skillLabel: 'ACID METEOR STAMPEDE',
    skillColor: 0x7bff4d,
  },
  vexis: {
    id: 'vexis',
    name: 'VEXIS-ZERO // CYBER SHOGUN',
    title: 'NEON BLINK ASSASSIN',
    primaryHex: 0xff2e93,
    accentHex: 0xa855f7,
    speed: 7.7,
    dmg: 38,
    skillDmg: 50,
    skillCd: 3.1,
    skillLabel: 'PHANTOM BLINK + CROSS-SLASH',
    skillColor: 0xff2e93,
  },
  korvax: {
    id: 'korvax',
    name: 'WARDEN KORVAX // GULAG BUTCHER',
    title: 'BLOOD-CHAIN EXECUTIONER',
    primaryHex: 0xef4444,
    accentHex: 0x991b1b,
    speed: 7.1,
    dmg: 42,
    skillDmg: 54,
    skillLabel: 'BLOOD-CHAIN HOOK & CLEAVER SLAM',
    skillColor: 0xef4444,
  },
  solarus: {
    id: 'solarus',
    name: 'SOLARUS REX // IGNIS PHARAOH',
    title: 'ORBITAL FLARE WARLORD',
    primaryHex: 0xffbe3d,
    accentHex: 0xff5b2e,
    speed: 6.8,
    dmg: 38,
    skillDmg: 52,
    skillLabel: 'SOLAR METEOR RAIN',
    skillColor: 0xff9f1c,
  },
  cryomatriarch: {
    id: 'cryomatriarch',
    name: 'VEYRA // CRYO-MATRIARCH',
    title: 'SUB-ZERO SIREN',
    primaryHex: 0x38bdf8,
    accentHex: 0xa5f3fc,
    speed: 7.3,
    dmg: 36,
    skillDmg: 48,
    skillLabel: 'FROST NOVA PRISON RING',
    skillColor: 0x38bdf8,
  },
  architect: {
    id: 'architect',
    name: 'SUBJECT-ZERO ARCHITECT',
    title: 'NON-EARTH VOID HERALD',
    primaryHex: 0xf43f5e,
    accentHex: 0x22d3ee,
    speed: 7.6,
    dmg: 40,
    skillDmg: 54,
    skillLabel: 'VOID GRAVITY VORTEX + LANCES',
    skillColor: 0x22d3ee,
  },
};

export function pickBossArchetype(sectorId, waveNum = 3) {
  const sectorSig = {
    malabar: 'leviathan',
    tokyo: 'vexis',
    russia: 'korvax',
    sahara: 'solarus',
    arctic: 'cryomatriarch',
    antarctica: 'architect',
  };
  const bossTier = Math.max(0, Math.floor((waveNum - 1) / 5));
  if (bossTier === 0) {
    return BOSS_ARCHETYPES[sectorSig[sectorId] || 'leviathan'];
  }
  const cycle = ['vexis', 'korvax', 'architect', 'solarus', 'cryomatriarch', 'leviathan'];
  const startIdx = Math.max(0, cycle.indexOf(sectorSig[sectorId] || 'leviathan'));
  const pickId = cycle[(startIdx + bossTier) % cycle.length];
  return BOSS_ARCHETYPES[pickId];
}

export function buildEnemyModel(type, bossArchetypeId = 'leviathan') {
  const root = new THREE.Group();
  let bodyMat, eyeMat;
  const parts = {};

  if (type === 'skitter') {
    bodyMat = new THREE.MeshStandardMaterial({ color: 0x2b1630, roughness: 0.35, metalness: 0.5 });
    eyeMat = new THREE.MeshStandardMaterial({ color: 0xff3b6b, emissive: 0xff2a5f, emissiveIntensity: 2.4 });
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), bodyMat);
    thorax.scale.set(1.0, 0.72, 1.35);
    thorax.position.y = 0.55;
    thorax.castShadow = true;
    root.add(thorax);
    parts.body = thorax;

    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), eyeMat);
    sac.position.set(0, 0.62, -0.45);
    root.add(sac);

    parts.legs = [];
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.1), bodyMat);
      const side = i % 2 === 0 ? -1 : 1;
      const zOff = i < 2 ? 0.25 : -0.25;
      leg.position.set(side * 0.52, 0.32, zOff);
      leg.rotation.z = side * 0.45;
      root.add(leg);
      parts.legs.push(leg);
    }
    parts.radius = 0.72;
    parts.height = 1.1;
  } else if (type === 'stalker') {
    bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1e38, roughness: 0.3, metalness: 0.7 });
    eyeMat = new THREE.MeshStandardMaterial({ color: 0xc06bff, emissive: 0xa855f7, emissiveIntensity: 2.5 });
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 7), bodyMat);
    torso.position.y = 0.9;
    torso.castShadow = true;
    root.add(torso);
    parts.body = torso;

    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), bodyMat);
    head.position.y = 1.65;
    root.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.34), eyeMat);
    visor.position.set(0, 1.68, 0.15);
    root.add(visor);

    const clawL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.65, 5), eyeMat);
    clawL.rotation.x = Math.PI / 2;
    clawL.position.set(-0.46, 1.05, 0.38);
    const clawR = clawL.clone();
    clawR.position.x = 0.46;
    root.add(clawL, clawR);
    parts.radius = 0.75;
    parts.height = 1.85;
  } else if (type === 'juggernaut') {
    bodyMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.4, metalness: 0.82 });
    eyeMat = new THREE.MeshStandardMaterial({ color: 0xff8c2b, emissive: 0xff6b00, emissiveIntensity: 2.6 });
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), bodyMat);
    torso.position.y = 1.25;
    torso.scale.set(1.15, 1.25, 0.95);
    torso.castShadow = true;
    root.add(torso);
    parts.body = torso;

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), eyeMat);
    core.position.set(0, 1.32, 0.68);
    root.add(core);

    const shL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.55), bodyMat);
    shL.position.set(-1.02, 1.62, 0);
    const shR = shL.clone();
    shR.position.x = 1.02;
    root.add(shL, shR);
    parts.radius = 1.25;
    parts.height = 2.4;
  } else if (type === 'shrieker') {
    bodyMat = new THREE.MeshStandardMaterial({ color: 0x112b3c, roughness: 0.28, metalness: 0.75 });
    eyeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.5 });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), bodyMat);
    core.position.y = 1.6;
    core.castShadow = true;
    root.add(core);
    parts.body = core;

    const wingGeo = new THREE.BoxGeometry(1.15, 0.08, 0.42);
    const wingL = new THREE.Mesh(wingGeo, eyeMat);
    wingL.position.set(-0.75, 1.65, 0);
    const wingR = new THREE.Mesh(wingGeo, eyeMat);
    wingR.position.set(0.75, 1.65, 0);
    root.add(wingL, wingR);
    parts.wingL = wingL;
    parts.wingR = wingR;
    parts.radius = 0.85;
    parts.height = 2.1;
  } else {
    // UNIQUE SECTOR & LEVEL ANTAGONIST BOSS MODELS
    const bCfg = BOSS_ARCHETYPES[bossArchetypeId] || BOSS_ARCHETYPES.leviathan;
    const isKorvax = bCfg.id === 'korvax';
    const isVexis = bCfg.id === 'vexis';
    const isArchitect = bCfg.id === 'architect';
    const isSolarus = bCfg.id === 'solarus';
    const isCryo = bCfg.id === 'cryomatriarch';

    bodyMat = new THREE.MeshStandardMaterial({
      color: isKorvax ? 0x241013 : isVexis ? 0x0e061a : isArchitect ? 0x081322 : isSolarus ? 0x2a1808 : isCryo ? 0x0a1c2e : 0x1c0d24,
      roughness: 0.28,
      metalness: 0.78,
    });
    eyeMat = new THREE.MeshStandardMaterial({
      color: bCfg.primaryHex,
      emissive: bCfg.primaryHex,
      emissiveIntensity: 3.1,
    });
    const secMat = new THREE.MeshStandardMaterial({
      color: bCfg.accentHex,
      emissive: bCfg.accentHex,
      emissiveIntensity: 2.3,
    });

    const torso = new THREE.Mesh(
      isArchitect ? new THREE.OctahedronGeometry(1.35, 1) : isVexis ? new THREE.CylinderGeometry(0.92, 0.72, 2.3, 8) : new THREE.DodecahedronGeometry(1.48, 1),
      bodyMat
    );
    torso.position.y = isArchitect ? 2.35 : 1.95;
    torso.scale.set(isKorvax ? 1.28 : 1.1, isArchitect ? 1.45 : 1.25, isKorvax ? 1.18 : 1.0);
    torso.castShadow = true;
    root.add(torso);
    parts.body = torso;

    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), eyeMat);
    heart.position.set(0, 2.05, 1.12);
    root.add(heart);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.095, 10, 36), secMat);
    halo.position.y = 2.25;
    halo.rotation.x = Math.PI * 0.42;
    root.add(halo);
    parts.halo = halo;

    if (isVexis) {
      // Cyber Oni Shogun dual neon blades & Samurai crest horns
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.35, 4), s > 0 ? eyeMat : secMat);
        horn.position.set(s * 0.75, 3.45, 0.2);
        horn.rotation.z = -s * 0.45;
        const katana = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.22), s > 0 ? eyeMat : secMat);
        katana.position.set(s * 1.45, 1.85, 0.75);
        katana.rotation.x = 0.75;
        katana.rotation.z = -s * 0.25;
        root.add(horn, katana);
      }
    } else if (isKorvax) {
      // Blood-Chain Butcher shoulder cages, rib plates & giant spiked Cleaver
      const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.88), eyeMat);
      cleaver.position.set(1.55, 2.1, 0.8);
      cleaver.rotation.x = 0.55;
      root.add(cleaver);
      for (let i = 0; i < 6; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.0, 5), i % 2 === 0 ? eyeMat : secMat);
        const a = (i / 6) * Math.PI * 2;
        spike.position.set(Math.cos(a) * 1.45, 3.15, Math.sin(a) * 1.45);
        spike.rotation.z = -Math.cos(a) * 0.5;
        spike.rotation.x = Math.sin(a) * 0.5;
        root.add(spike);
      }
    } else if (isArchitect) {
      // Non-Earth Void Herald orbiting crystal prisms & dual vertical wings
      for (let i = 0; i < 3; i++) {
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), i % 2 === 0 ? eyeMat : secMat);
        const a = (i / 3) * Math.PI * 2;
        prism.position.set(Math.cos(a) * 1.85, 2.55, Math.sin(a) * 1.85);
        prism.scale.set(0.7, 1.9, 0.7);
        halo.add(prism);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.38, 6), i % 2 === 0 ? eyeMat : secMat);
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        horn.position.set(Math.cos(a) * 1.35, 3.15, Math.sin(a) * 1.35);
        horn.rotation.z = -Math.cos(a) * 0.42;
        horn.rotation.x = Math.sin(a) * 0.42;
        root.add(horn);
      }
    }
    parts.radius = 2.05;
    parts.height = 4.0;
  }

  // Poison aura ring under enemy
  const poisonRing = new THREE.Mesh(
    new THREE.RingGeometry(parts.radius * 0.85, parts.radius * 1.12, 24),
    new THREE.MeshBasicMaterial({ color: 0x7bff4d, side: THREE.DoubleSide, transparent: true, opacity: 0 })
  );
  poisonRing.rotation.x = -Math.PI / 2;
  poisonRing.position.y = 0.06;
  root.add(poisonRing);
  parts.poisonRing = poisonRing;
  parts.bodyMat = bodyMat;
  parts.eyeMat = eyeMat;

  return { root, parts };
}

function buildScrapCar({
  paintColor = 0x6b3a2e,
  tiltX = 0,
  tiltZ = 0,
  popHood = false,
  missingRearWheel = false,
} = {}) {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: paintColor, roughness: 0.78, metalness: 0.45 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.88, metalness: 0.35 });
  const glassVoidMat = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.3, metalness: 0.6 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.92, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x52575e, roughness: 0.6, metalness: 0.65 });

  // Main rusted lower chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.68, 4.05), bodyMat);
  hull.position.y = 0.58;
  hull.castShadow = true;
  hull.receiveShadow = true;
  car.add(hull);

  // Dented rusted fender & bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.22), rustMat);
  frontBumper.position.set(0, 0.38, 2.08);
  frontBumper.rotation.z = 0.06;
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.22), rustMat);
  rearBumper.position.set(0, 0.4, -2.08);
  rearBumper.rotation.z = -0.05;
  car.add(frontBumper, rearBumper);

  // Crushed cabin shell
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 1.98), bodyMat);
  cabin.position.set(0, 1.18, -0.18);
  cabin.rotation.z = tiltZ * 0.6;
  cabin.castShadow = true;
  car.add(cabin);

  // Hollowed broken window frame
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 1.72), glassVoidMat);
  winBand.position.set(0, 1.16, -0.18);
  car.add(winBand);

  // Popped/rusty engine hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 1.25), rustMat);
  hood.position.set(0, popHood ? 1.12 : 0.94, 1.32);
  hood.rotation.x = popHood ? -0.45 : 0.04;
  car.add(hood);

  // Exposed engine block when hood is popped
  if (popHood) {
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.32, 0.65), rimMat);
    engine.position.set(0, 0.95, 1.35);
    car.add(engine);
  }

  // Wheels (skip rear-left if propped in scrapyard)
  const wheelOffsets = [
    [-0.96, 0.36, 1.28],
    [0.96, 0.36, 1.28],
    [-0.96, 0.36, -1.25],
    [0.96, 0.36, -1.25],
  ];
  wheelOffsets.forEach(([wx, wy, wz], idx) => {
    if (missingRearWheel && idx === 2) {
      const cinder = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.42), rimMat);
      cinder.position.set(-0.72, 0.14, -1.25);
      car.add(cinder);
      return;
    }
    const wheel = new THREE.Group();
    wheel.position.set(wx, wy, wz);
    wheel.rotation.z = Math.PI / 2;
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14), tireMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10), rimMat);
    wheel.add(tire, hub);
    car.add(wheel);
  });

  car.rotation.x = tiltX;
  car.rotation.z = tiltZ;
  return car;
}

function buildCoconutTree(height = 7.4, leanAngle = 0.22) {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4432, roughness: 0.9, metalness: 0.05 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
  const coconutMat = new THREE.MeshStandardMaterial({ color: 0x3d6e28, roughness: 0.6 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2d6e2b, roughness: 0.68, side: THREE.DoubleSide });

  const segs = 7;
  let curX = 0;
  let curY = 0;
  const segH = height / segs;

  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const rBot = 0.28 - t * 0.11;
    const rTop = 0.26 - t * 0.11;
    const tilt = Math.sin(t * Math.PI * 0.65) * leanAngle;
    const nextX = curX + Math.sin(tilt) * segH;
    const nextY = curY + Math.cos(tilt) * segH;

    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH * 1.05, 9), i % 2 === 0 ? trunkMat : ringMat);
    seg.position.set((curX + nextX) * 0.5, (curY + nextY) * 0.5, 0);
    seg.rotation.z = -tilt;
    seg.castShadow = true;
    tree.add(seg);

    curX = nextX;
    curY = nextY;
  }

  const crownPivot = new THREE.Group();
  crownPivot.position.set(curX, curY, 0);
  tree.add(crownPivot);

  // Cluster of coconuts under the palm fronds
  for (let c = 0; c < 4; c++) {
    const ang = (c / 4) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), coconutMat);
    nut.scale.set(0.9, 1.15, 0.9);
    nut.position.set(Math.cos(ang) * 0.24, -0.18, Math.sin(ang) * 0.24);
    crownPivot.add(nut);
  }

  // Sweeping palm fronds
  const frondCount = 10;
  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.18;
    const frondGroup = new THREE.Group();
    frondGroup.rotation.y = yaw;
    frondGroup.rotation.x = 0.35 + (f % 3) * 0.2;

    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.75), frondMat);
    stem.position.set(0, 0.05, 1.38);
    stem.rotation.x = 0.24;
    stem.castShadow = true;
    frondGroup.add(stem);

    for (let l = 0; l < 6; l++) {
      const zPos = 0.45 + l * 0.4;
      const bladeW = 1.05 - l * 0.1;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(bladeW, 0.025, 0.24), frondMat);
      leaf.position.set(0, 0.06 - l * 0.095, zPos);
      leaf.rotation.x = 0.25 + l * 0.06;
      frondGroup.add(leaf);
    }

    crownPivot.add(frondGroup);
  }

  return { tree, crownPivot };
}

function buildMadhuTeaShop() {
  const shop = new THREE.Group();
  const tinTex = createCorrugatedTinTexture();
  const tinMat = new THREE.MeshStandardMaterial({
    map: tinTex,
    roughness: 0.62,
    metalness: 0.52,
    side: THREE.DoubleSide,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x523722, roughness: 0.85 });
  const rustPostMat = new THREE.MeshStandardMaterial({ color: 0x3b2d26, roughness: 0.78, metalness: 0.4 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: 0.32, metalness: 0.82 });

  // Raised compacted-mud veranda base
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 3.8), new THREE.MeshStandardMaterial({ color: 0x453224, roughness: 0.92 }));
  plinth.position.y = 0.11;
  plinth.receiveShadow = true;
  shop.add(plinth);

  // Corner timber/rust posts
  for (const [px, pz, h] of [[-2.35, -1.65, 2.7], [2.35, -1.65, 2.7], [-2.35, 1.65, 3.15], [2.35, 1.65, 3.15]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, h, 8), rustPostMat);
    post.position.set(px, 0.2 + h * 0.5, pz);
    post.castShadow = true;
    shop.add(post);
  }

  // Corrugated Tin Back & Side Walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.85, 2.65, 0.07), tinMat);
  backWall.position.set(0, 1.52, -1.65);
  backWall.castShadow = true;
  shop.add(backWall);

  for (const sx of [-2.4, 2.4]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.75, 3.32), tinMat);
    sideWall.position.set(sx, 1.58, 0);
    sideWall.castShadow = true;
    shop.add(sideWall);
  }

  // Lower front tin counter skirt + upper front tin fascia beam
  const frontSkirt = new THREE.Mesh(new THREE.BoxGeometry(4.78, 1.05, 0.07), tinMat);
  frontSkirt.position.set(0, 0.72, 1.62);
  shop.add(frontSkirt);

  const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.62, 0.08), tinMat);
  frontFascia.position.set(0, 2.95, 1.65);
  frontFascia.castShadow = true;
  shop.add(frontFascia);

  // Slanted Corrugated Tin Sheet Roof (overhanging front!)
  const tinRoof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.08, 4.35), tinMat);
  tinRoof.position.set(0, 3.12, 0.14);
  tinRoof.rotation.x = -0.13;
  tinRoof.castShadow = true;
  shop.add(tinRoof);

  // Wooden Tea Counter, Brass Samovar Kettle & Glass Tumblers
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.1, 0.68), woodMat);
  counterTop.position.set(0, 1.24, 1.48);
  shop.add(counterTop);

  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.56, 12), brassMat);
  boiler.position.set(-1.1, 1.56, 1.42);
  shop.add(boiler);
  const boilerLid = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 12), brassMat);
  boilerLid.position.set(-1.1, 1.92, 1.42);
  shop.add(boilerLid);

  const glassMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.72, roughness: 0.12 });
  for (const gx of [-0.35, -0.12, 0.12]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.14, 8), glassMat);
    cup.position.set(gx, 1.36, 1.52);
    shop.add(cup);
  }

  // Rustic wooden tea bench outside front
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.45), woodMat);
  benchTop.position.set(0.65, 0.52, 2.38);
  shop.add(benchTop);
  for (const bx of [-0.45, 1.75]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.4), woodMat);
    leg.position.set(bx, 0.26, 2.38);
    shop.add(leg);
  }

  // Warm Hanging Tea-Shop Bulb
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe4a1, emissive: 0xffb74d, emissiveIntensity: 3.2 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bulbMat);
  bulb.position.set(0.4, 2.55, 1.25);
  shop.add(bulb);

  const shopLight = new THREE.PointLight(0xffbe66, 3.8, 14);
  shopLight.position.set(0.2, 2.45, 2.45);
  shop.add(shopLight);

  // ==================== CRACKED WHITE NAME BOARD SWINGING BY ONE CORNER ONLY ====================
  // Pivot is strictly at the SINGLE top-left nail/hook attached on the front tin wall!
  const boardW = 2.95;
  const boardH = 0.96;
  const hingePivot = new THREE.Group();
  hingePivot.position.set(-1.35, 3.04, 1.74);
  shop.add(hingePivot);

  // Single top-left mounting nail & iron bracket
  const hookPin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), rustPostMat);
  hookPin.rotation.x = Math.PI / 2;
  hookPin.position.set(0, 0, -0.02);
  hingePivot.add(hookPin);

  const boardTex = createMadhuTeaShopBoardTexture();
  const boardFrontMat = new THREE.MeshStandardMaterial({
    map: boardTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const boardSideMat = new THREE.MeshStandardMaterial({ color: 0x292623, roughness: 0.85 });

  // Board geometry offset so (0,0,0) of hingePivot is strictly the top-left attached corner!
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(boardW, boardH, 0.05),
    [boardSideMat, boardSideMat, boardSideMat, boardSideMat, boardFrontMat, boardSideMat]
  );
  signBoard.position.set(boardW * 0.5 - 0.12, -boardH * 0.5 + 0.08, 0.03);
  signBoard.castShadow = true;
  hingePivot.add(signBoard);

  // Initial downward droop from hanging on ONE corner only
  hingePivot.rotation.z = -0.14;

  return { shop, boardSwingPivot: hingePivot };
}

function buildMalabarScrapyardArena(envGroup, arenaRadius, obstacles, animatedProps, theme) {
  // Cracked Kerala asphalt road + laterite scrapyard shoulders
  const roadTex = createMalabarRoadTexture();
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius, arenaRadius + 2, 1.2, 48),
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.12,
    })
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  envGroup.add(floor);

  const outerEarth = new THREE.Mesh(
    new THREE.RingGeometry(arenaRadius + 1.5, 86, 48),
    new THREE.MeshStandardMaterial({ color: 0x16120e, roughness: 0.95 })
  );
  outerEarth.rotation.x = -Math.PI / 2;
  outerEarth.position.y = -1.6;
  envGroup.add(outerEarth);

  const tinMat = new THREE.MeshStandardMaterial({
    map: createCorrugatedTinTexture(),
    roughness: 0.65,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.92 });
  const rustDrumMat = new THREE.MeshStandardMaterial({ color: 0x733a22, roughness: 0.82, metalness: 0.35 });

  // Perimeter rustic tin scrapyard fences & roadside tire piles (keep north/south road entry open)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const fx = Math.cos(a) * (arenaRadius - 0.5);
    const fz = Math.sin(a) * (arenaRadius - 0.5);
    // Keep road corridor clear at north (-Z) and south (+Z)
    if (Math.abs(fx) < 8.5) continue;

    const fence = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.45, 0.14), tinMat);
    fence.position.set(fx, 0.72, fz);
    fence.rotation.y = -a + Math.PI / 2;
    fence.rotation.z = ((i % 3) - 1) * 0.04;
    fence.castShadow = true;
    envGroup.add(fence);
  }

  // ==================== MADHU CHETTAN'S TIN-SHEET TEA SHOP ("മധു ചേട്ടന്റെ ചായക്കട") ====================
  const { shop, boardSwingPivot } = buildMadhuTeaShop();
  shop.position.set(-10.6, 0, -10.8);
  shop.rotation.y = 0.44;
  envGroup.add(shop);
  obstacles.push({ x: -10.6, z: -10.8, r: 2.9, blockShots: true, height: 3.2 });
  animatedProps.push({ mesh: boardSwingPivot, mode: 'swing', baseZ: -0.14, speed: 1.9 });

  // ==================== SCRAPYARD WRECKED CARS ON & BESIDE THE ROAD ====================
  const carSpecs = [
    { x: -7.2, z: -0.8, rotY: 0.35, paint: 0x7c3e2c, tiltZ: 0.08, popHood: true, missingWheel: true },
    { x: 6.8, z: -4.2, rotY: -0.48, paint: 0x435b6b, tiltX: -0.05, popHood: false, missingWheel: false },
    { x: 7.4, z: 9.8, rotY: 2.65, paint: 0x7c6838, tiltZ: -0.1, popHood: true, missingWheel: true },
    { x: -7.6, z: 12.2, rotY: 0.88, paint: 0x4a5743, tiltZ: 0.05, popHood: false, missingWheel: false },
    { x: 13.8, z: -13.2, rotY: -1.1, paint: 0x63483c, tiltZ: -0.07, popHood: true, missingWheel: false },
    { x: -16.8, z: 5.5, rotY: 1.45, paint: 0x5c3636, tiltX: 0.06, popHood: false, missingWheel: true },
    { x: 16.5, z: 2.5, rotY: -0.25, paint: 0x3b4956, tiltZ: 0.04, popHood: false, missingWheel: false, stacked: true },
  ];

  for (const spec of carSpecs) {
    const car = buildScrapCar({
      paintColor: spec.paint,
      tiltX: spec.tiltX || 0,
      tiltZ: spec.tiltZ || 0,
      popHood: spec.popHood,
      missingRearWheel: spec.missingWheel,
    });
    car.position.set(spec.x, 0, spec.z);
    car.rotation.y = spec.rotY;
    envGroup.add(car);

    if (spec.stacked) {
      const topWreck = buildScrapCar({
        paintColor: 0x78432b,
        tiltZ: -0.16,
        tiltX: 0.08,
        popHood: true,
        missingRearWheel: true,
      });
      topWreck.position.set(spec.x + 0.15, 1.42, spec.z - 0.1);
      topWreck.rotation.y = spec.rotY + 0.42;
      envGroup.add(topWreck);
    }

    obstacles.push({ x: spec.x, z: spec.z, r: 2.15, blockShots: true, height: 1.65 });

    // Scrap tire & oil drum piles beside wrecked cars
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.94, 10), rustDrumMat);
    drum.position.set(spec.x + (spec.x > 0 ? 1.8 : -1.8), 0.47, spec.z + 1.2);
    drum.castShadow = true;
    envGroup.add(drum);

    const tireStack = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.14, 8, 14), tireMat);
    tireStack.rotation.x = Math.PI / 2;
    tireStack.position.set(spec.x + (spec.x > 0 ? 1.9 : -1.9), 0.14, spec.z - 1.1);
    envGroup.add(tireStack);
  }

  // ==================== TROPICAL COCONUT TREES ====================
  const treeCoords = [
    [-16.8, -16.2, 8.2, 0.24, 0.4],
    [-21.2, -5.2, 7.6, 0.22, 0.1],
    [-19.5, 14.5, 8.5, 0.25, -0.35],
    [-12.5, 22.8, 7.2, 0.2, -0.7],
    [15.2, -18.8, 8.4, 0.24, 2.5],
    [21.5, -7.2, 7.8, 0.22, 2.9],
    [22.4, 10.5, 8.6, 0.26, -2.7],
    [13.8, 22.4, 7.5, 0.21, -2.2],
    [-8.5, -24.5, 8.8, 0.2, 0.8],
    [9.8, -24.2, 8.1, 0.23, 2.1],
    [27.0, 1.5, 9.0, 0.22, 3.0],
    [-27.0, -13.0, 8.5, 0.24, 0.2],
  ];
  treeCoords.forEach(([tx, tz, th, lean, rotY], idx) => {
    const { tree, crownPivot } = buildCoconutTree(th, lean);
    tree.position.set(tx, 0, tz);
    tree.rotation.y = rotY;
    envGroup.add(tree);
    animatedProps.push({ mesh: crownPivot, mode: 'sway', phase: idx * 0.7 });
    if (Math.hypot(tx, tz) < arenaRadius - 2) {
      obstacles.push({ x: tx, z: tz, r: 0.45, blockShots: false, height: th });
    }
  });

  // ==================== ROADSIDE WARM SODIUM STREETLAMPS ====================
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x363d46, roughness: 0.6, metalness: 0.5 });
  const sodiumMat = new THREE.MeshStandardMaterial({ color: 0xffe0a3, emissive: 0xffa726, emissiveIntensity: 2.6 });
  for (const [lx, lz, yaw] of [[-11.5, -3.5, Math.PI / 2], [11.5, 3.5, -Math.PI / 2], [-11.5, 16.5, Math.PI / 2], [11.5, -17.5, -Math.PI / 2]]) {
    const post = new THREE.Group();
    post.position.set(lx, 0, lz);
    post.rotation.y = yaw;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 4.8, 8), poleMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), poleMat);
    arm.position.set(0, 4.75, 0.45);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.48), sodiumMat);
    lamp.position.set(0, 4.65, 0.88);
    post.add(pole, arm, lamp);
    envGroup.add(post);
    obstacles.push({ x: lx, z: lz, r: 0.35, blockShots: false, height: 4.8 });
  }

  // ==================== DISTANT HORIZON EARTH & STARFIELD ====================
  const starsGeo = new THREE.BufferGeometry();
  const starCount = 1200;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dist = 120 + Math.random() * 80;
    starPos[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.abs(dist * Math.cos(phi)) + 8;
    starPos[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);
  }
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  envGroup.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xdbeafe, size: 0.72, transparent: true, opacity: 0.8, fog: false })));

  const horizonEarth = new THREE.Mesh(
    new THREE.SphereGeometry(22, 42, 32),
    new THREE.MeshStandardMaterial({
      map: createHorizonEarthTexture(theme.floorAccent),
      roughness: 0.45,
      emissive: new THREE.Color(theme.earthTint),
      emissiveIntensity: 0.62,
      fog: false,
    })
  );
  horizonEarth.position.set(14, 16, -96);
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(28.5, 0.42, 10, 80),
    new THREE.MeshBasicMaterial({ color: theme.crystalColor, transparent: true, opacity: 0.55, fog: false })
  );
  orbitalRing.rotation.x = Math.PI * 0.38;
  orbitalRing.rotation.y = 0.25;
  horizonEarth.add(orbitalRing);
  envGroup.add(horizonEarth);

  return { envGroup, arenaRadius, obstacles, animatedProps, horizonEarth, orbitalRing };
}

function buildCyberToriiGate({ pinkMat, purpleMat, steelMat, trimMat, signMat, animatedProps }) {
  const gate = new THREE.Group();
  const halfSpan = 3.45;
  const colH = 5.35;

  // Armored dark-steel pillars with alternating pink & purple neon rings
  [-1, 1].forEach((side, sideIdx) => {
    const px = side * halfSpan;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.65, 8), trimMat);
    ped.position.set(px, 0.325, 0);
    ped.castShadow = true;
    gate.add(ped);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, colH, 10), steelMat);
    col.position.set(px, 0.65 + colH * 0.5, 0);
    col.castShadow = true;
    gate.add(col);

    for (let r = 0; r < 4; r++) {
      const ringMat = (r + sideIdx) % 2 === 0 ? pinkMat : purpleMat;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.41 - r * 0.015, 0.41 - r * 0.015, 0.14, 10), ringMat);
      ring.position.set(px, 1.2 + r * 1.15, 0);
      gate.add(ring);
    }
  });

  // Lower nuki tie-beam with alternating pink/purple neon segmented lightbar
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.36, 0.46), trimMat);
  nuki.position.set(0, 4.45, 0);
  nuki.castShadow = true;
  gate.add(nuki);

  for (let s = 0; s < 8; s++) {
    const sx = -3.5 + s * 1.0;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.52), s % 2 === 0 ? pinkMat : purpleMat);
    seg.position.set(sx, 4.45, 0);
    gate.add(seg);
  }

  // Upper kasagi curved cyber-roof lintel
  const kasagiBase = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.44, 0.66), steelMat);
  kasagiBase.position.set(0, 5.65, 0);
  kasagiBase.castShadow = true;
  gate.add(kasagiBase);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.36, 0.64), trimMat);
    wing.position.set(side * 5.2, 5.84, 0);
    wing.rotation.z = side * 0.24;
    gate.add(wing);

    const wingNeon = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.11, 0.7), side < 0 ? pinkMat : purpleMat);
    wingNeon.position.set(side * 5.2, 6.02, 0);
    wingNeon.rotation.z = side * 0.24;
    gate.add(wingNeon);
  }

  const topPink = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.1, 0.72), pinkMat);
  topPink.position.set(0, 5.9, 0);
  const botPurple = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.1, 0.7), purpleMat);
  botPurple.position.set(0, 5.4, 0);
  gate.add(topPink, botPurple);

  // Central gakuzuka kanji tablet
  const tabletFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.32, 0.42), trimMat);
  tabletFrame.position.set(0, 5.05, 0);
  gate.add(tabletFrame);
  const tabletFace = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.14, 0.48), signMat);
  tabletFace.position.set(0, 5.05, 0);
  gate.add(tabletFace);

  // Twin swinging Cyber-Chochin lanterns (left Pink, right Purple)
  [-1, 1].forEach((side, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 2.25, 4.28, 0);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), trimMat);
    cord.position.y = -0.22;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.52, 12), idx === 0 ? pinkMat : purpleMat);
    lantern.position.y = -0.62;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 12), steelMat);
    capTop.position.y = -0.36;
    const capBot = capTop.clone();
    capBot.position.y = -0.88;
    pivot.add(cord, lantern, capTop, capBot);
    gate.add(pivot);
    animatedProps.push({ mesh: pivot, mode: 'swing', baseZ: 0, speed: 1.7 + idx * 0.4 });
  });

  return gate;
}

function buildCyberSakuraTree(height, primaryIsPink, pinkMat, purpleMat, steelMat) {
  const tree = new THREE.Group();
  const primaryMat = primaryIsPink ? pinkMat : purpleMat;
  const secondaryMat = primaryIsPink ? purpleMat : pinkMat;
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x160d26, roughness: 0.52, metalness: 0.65 });

  // Sculpted cyber-obsidian trunk with glowing alternating neon vein strip
  const segs = 5;
  let curX = 0;
  let curY = 0;
  const segH = (height * 0.58) / segs;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const rBot = 0.29 - t * 0.1;
    const rTop = 0.26 - t * 0.1;
    const tilt = Math.sin(t * Math.PI * 0.8) * 0.2;
    const nextX = curX + Math.sin(tilt) * segH;
    const nextY = curY + Math.cos(tilt) * segH;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH * 1.06, 8), barkMat);
    seg.position.set((curX + nextX) * 0.5, (curY + nextY) * 0.5, 0);
    seg.rotation.z = -tilt;
    seg.castShadow = true;
    tree.add(seg);

    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.06, segH * 0.9, rBot * 2.15), i % 2 === 0 ? primaryMat : secondaryMat);
    vein.position.copy(seg.position);
    vein.rotation.z = seg.rotation.z;
    tree.add(vein);

    curX = nextX;
    curY = nextY;
  }

  const crownPivot = new THREE.Group();
  crownPivot.position.set(curX, curY, 0);
  tree.add(crownPivot);

  // Branch arms & alternating pink / purple Cyber-Sakura neon blossom clusters
  const branchAngles = [0, 1.25, 2.5, 3.8, 5.05];
  branchAngles.forEach((ang, idx) => {
    const bLen = 1.65 + (idx % 2) * 0.45;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, bLen, 6), barkMat);
    arm.position.set(Math.cos(ang) * bLen * 0.42, 0.45, Math.sin(ang) * bLen * 0.42);
    arm.rotation.z = -Math.cos(ang) * 0.85;
    arm.rotation.x = Math.sin(ang) * 0.85;
    crownPivot.add(arm);

    const clusterMat = idx % 2 === 0 ? primaryMat : secondaryMat;
    const accentClusterMat = idx % 2 === 0 ? secondaryMat : primaryMat;
    const bx = Math.cos(ang) * bLen * 0.88;
    const bz = Math.sin(ang) * bLen * 0.88;

    const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 + (idx % 2) * 0.22, 0), clusterMat);
    pad.scale.set(1.25, 0.56, 1.25);
    pad.position.set(bx, 0.95 + (idx % 3) * 0.24, bz);
    crownPivot.add(pad);

    const subPad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), accentClusterMat);
    subPad.scale.set(1.15, 0.5, 1.15);
    subPad.position.set(bx * 0.65, 1.38 + (idx % 2) * 0.22, bz * 0.65);
    crownPivot.add(subPad);
  });

  // Top center sakura crown cap + sleek cyber-halo ring
  const topCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.12, 0), primaryMat);
  topCrown.scale.set(1.3, 0.54, 1.3);
  topCrown.position.set(0, 1.55, 0);
  crownPivot.add(topCrown);

  const trunkBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 20), steelMat);
  trunkBaseRing.rotation.x = Math.PI / 2;
  trunkBaseRing.position.y = 0.05;
  tree.add(trunkBaseRing);

  return { tree, crownPivot };
}

function buildTokyoCyberKiosk({
  idx,
  signMat,
  bladeSignMat,
  menuBoardMat,
  pinkMat,
  purpleMat,
  steelMat,
  trimMat,
  animatedProps,
}) {
  const kiosk = new THREE.Group();
  const isPinkPrimary = idx % 2 === 0;
  const primaryMat = isPinkPrimary ? pinkMat : purpleMat;
  const secondaryMat = isPinkPrimary ? purpleMat : pinkMat;

  // Main reinforced dark obsidian cyber-shop hull
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.95, 3.0), steelMat);
  body.position.y = 0.975;
  body.castShadow = true;
  body.receiveShadow = true;
  kiosk.add(body);

  // Horizontal alternating neon trim bands wrapping the building
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.14, 3.1), primaryMat);
  lowerTrim.position.y = 0.28;
  const midTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.14, 3.1), secondaryMat);
  midTrim.position.y = 1.48;
  kiosk.add(lowerTrim, midTrim);

  // Slanted corrugated cyber-awning & alternating pink/purple noren curtains
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.14, 1.15), trimMat);
  awning.position.set(0, 2.02, 1.72);
  awning.rotation.x = 0.24;
  awning.castShadow = true;
  kiosk.add(awning);

  for (let n = 0; n < 5; n++) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.06), n % 2 === 0 ? pinkMat : purpleMat);
    flap.position.set(-1.38 + n * 0.69, 1.66, 1.92);
    kiosk.add(flap);
  }

  // Front illuminated service counter window
  const counterGlass = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.56, 0.12), primaryMat);
  counterGlass.position.set(0, 1.02, 1.52);
  kiosk.add(counterGlass);

  // Rooftop HVAC block + glowing Japanese neon billboard frame
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.22, 3.22), trimMat);
  roofCap.position.y = 2.06;
  roofCap.castShadow = true;
  kiosk.add(roofCap);

  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.9), trimMat);
  acUnit.position.set(-0.95, 2.44, -0.55);
  kiosk.add(acUnit);

  const signBack = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.38, 0.18), trimMat);
  signBack.position.set(0.24, 2.9, 0.92);
  kiosk.add(signBack);
  const signFace = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.24, 0.22), signMat);
  signFace.position.set(0.24, 2.9, 0.92);
  kiosk.add(signFace);

  // Projecting vertical Japanese neon blade signboard on front corner
  const sideDir = idx % 2 === 0 ? 1 : -1;
  if (bladeSignMat) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.12), trimMat);
    bracket.position.set(-sideDir * 1.9, 2.35, 1.22);
    const bladeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.65, 0.14), trimMat);
    bladeFrame.position.set(-sideDir * 2.18, 2.15, 1.22);
    const bladeFace = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.52, 0.18), bladeSignMat);
    bladeFace.position.set(-sideDir * 2.18, 2.15, 1.22);
    kiosk.add(bracket, bladeFrame, bladeFace);
  }

  // Street-side Japanese A-frame / illuminated menu board out front
  if (menuBoardMat) {
    const stand = new THREE.Group();
    stand.position.set(-sideDir * 1.65, 0, 2.12);
    stand.rotation.y = sideDir * 0.28;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.24, 0.14), trimMat);
    frame.position.y = 0.68;
    frame.rotation.x = -0.14;
    frame.castShadow = true;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.12, 0.18), menuBoardMat);
    face.position.y = 0.68;
    face.rotation.x = -0.14;
    stand.add(frame, face);
    kiosk.add(stand);
  }

  // Side street props: Twin Cyber Vending Machines (even) or Arcade Terminals + Dish (odd)
  if (idx % 2 === 0) {
    // Twin glowing Japanese cyber-vending machines (one pink, one purple!)
    for (let v = 0; v < 2; v++) {
      const vm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.52, 0.62), steelMat);
      vm.position.set(sideDir * 2.15, 0.76, -0.45 + v * 0.88);
      vm.castShadow = true;
      kiosk.add(vm);

      const vmScreen = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.04, 0.44), v === 0 ? pinkMat : purpleMat);
      vmScreen.position.set(sideDir * 2.15, 0.86, -0.45 + v * 0.88);
      kiosk.add(vmScreen);
    }
  } else {
    // Dual Arcade / Relay Terminals + rotating rooftop cyber-dish
    for (let a = 0; a < 2; a++) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.45, 0.68), trimMat);
      cab.position.set(sideDir * 2.12, 0.725, -0.42 + a * 0.86);
      cab.castShadow = true;
      kiosk.add(cab);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.46), a === 0 ? purpleMat : pinkMat);
      visor.position.set(sideDir * 2.12, 1.12, -0.42 + a * 0.86);
      kiosk.add(visor);
    }

    const dishPivot = new THREE.Group();
    dishPivot.position.set(-0.95, 2.96, -0.55);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.2, 0.36, 12), trimMat);
    dish.rotation.x = Math.PI * 0.34;
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), secondaryMat);
    node.position.set(0, 0.3, 0.38);
    dishPivot.add(dish, node);
    kiosk.add(dishPivot);
    animatedProps.push({ mesh: dishPivot, speed: 1.15 });
  }

  return kiosk;
}

function buildNeoTokyoTower(pinkMat, purpleMat, steelMat) {
  const tower = new THREE.Group();
  const baseHalf = 3.8;
  const deck1Y = 16;
  const deck2Y = 30;
  const spireTopY = 48;

  // 4 slanted corner lattice legs converging upward
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [cx, cz] of corners) {
    addAnchoredLimb(
      tower,
      [cx * baseHalf, 0, cz * baseHalf],
      [cx * 0.85, deck2Y, cz * 0.85],
      0.24,
      0.52,
      steelMat,
      steelMat
    );
  }

  // Alternating pink & purple illuminated lattice collar rings up the tower
  const levels = [
    { y: 5, r: 4.1 },
    { y: 11, r: 3.1 },
    { y: deck1Y, r: 2.85, deck: true },
    { y: 23, r: 1.95 },
    { y: deck2Y, r: 1.75, deck: true },
    { y: 37, r: 0.72 },
  ];
  levels.forEach((lv, i) => {
    const ringMat = i % 2 === 0 ? pinkMat : purpleMat;
    if (lv.deck) {
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(lv.r, lv.r * 1.08, 1.35, 8), steelMat);
      deck.position.y = lv.y;
      tower.add(deck);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(lv.r, 0.2, 8, 24), ringMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = lv.y + (lv.deck ? 0.35 : 0);
    tower.add(band);
  });

  // Upper broadcast needle & blinking pink/purple beacon tip
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, spireTopY - deck2Y, 8), steelMat);
  needle.position.y = deck2Y + (spireTopY - deck2Y) * 0.5;
  tower.add(needle);

  const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 10), pinkMat);
  tipBeacon.position.y = spireTopY + 0.5;
  tower.add(tipBeacon);

  return tower;
}

function buildTokyoCyberGridArena(envGroup, arenaRadius, obstacles, animatedProps, theme) {
  const PINK = 0xff2e93;
  const PURPLE = 0xa855f7;

  // Shared Cyberpunk Alternating Pink & Purple Materials
  const pinkMat = new THREE.MeshStandardMaterial({
    color: PINK,
    emissive: PINK,
    emissiveIntensity: 2.15,
    roughness: 0.2,
    metalness: 0.35,
  });
  const purpleMat = new THREE.MeshStandardMaterial({
    color: PURPLE,
    emissive: PURPLE,
    emissiveIntensity: 2.15,
    roughness: 0.2,
    metalness: 0.35,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x100820, metalness: 0.72, roughness: 0.36 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1d1236, metalness: 0.76, roughness: 0.32 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x21163b, metalness: 0.58, roughness: 0.44 });
  const altMat = (idx) => (idx % 2 === 0 ? pinkMat : purpleMat);

  const makeSignMat = (opts) => {
    const tex = createTokyoNeonSignTexture(opts);
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.45,
      roughness: 0.28,
      metalness: 0.2,
    });
  };

  // ==================== SHIBUYA SCRAMBLE CYBER PLAZA FLOOR ====================
  const roadTex = createTokyoCyberRoadTexture('#ff2e93', '#a855f7');
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius, arenaRadius + 2, 1.2, 48),
    new THREE.MeshStandardMaterial({
      map: roadTex.map,
      emissiveMap: roadTex.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.92,
      roughness: 0.32,
      metalness: 0.45,
    })
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  envGroup.add(floor);

  const outerDeck = new THREE.Mesh(
    new THREE.RingGeometry(arenaRadius + 1.5, 86, 48),
    new THREE.MeshStandardMaterial({ color: 0x060210, roughness: 0.85, metalness: 0.45 })
  );
  outerDeck.rotation.x = -Math.PI / 2;
  outerDeck.position.y = -1.6;
  envGroup.add(outerDeck);

  // Radial cyber-grid light spokes under the megacity skyline (alternating pink & purple)
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 46),
      altMat(i)
    );
    const dist = arenaRadius + 24;
    spoke.position.set(Math.cos(ang) * dist, -1.52, Math.sin(ang) * dist);
    spoke.rotation.y = -ang + Math.PI / 2;
    envGroup.add(spoke);
  }

  // ==================== CENTRAL SHIBUYA HOLOGRAM DROP-ZONE PAD ====================
  const padTex = createLandingPadTexture('#ff2e93');
  const landingPad = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 48),
    new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.86, depthWrite: false })
  );
  landingPad.rotation.x = -Math.PI / 2;
  landingPad.position.set(0, 0.028, 0);
  envGroup.add(landingPad);

  // Segmented alternating pink & purple arena perimeter ring & pylons
  const rimSegs = 24;
  for (let i = 0; i < rimSegs; i++) {
    const a0 = (i / rimSegs) * Math.PI * 2;
    const arcMesh = new THREE.Mesh(
      new THREE.TorusGeometry(arenaRadius, 0.24, 10, 8, (Math.PI * 2) / rimSegs - 0.025),
      altMat(i)
    );
    arcMesh.rotation.x = Math.PI / 2;
    arcMesh.rotation.z = a0;
    arcMesh.position.y = 0.12;
    envGroup.add(arcMesh);
  }

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.cos(a) * (arenaRadius - 0.45);
    const pz = Math.sin(a) * (arenaRadius - 0.45);
    const pMat = altMat(i);

    const pylon = new THREE.Group();
    pylon.position.set(px, 0, pz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 1.05, 2.3, 6), steelMat);
    base.position.y = 1.15;
    base.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.18, 6), pMat);
    collar.position.y = 1.85;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), pMat);
    crystal.position.y = 3.25;
    crystal.scale.set(0.68, 1.75, 0.68);
    pylon.add(base, collar, crystal);
    envGroup.add(pylon);
    animatedProps.push({ mesh: crystal, speed: (i % 2 === 0 ? 1 : -1) * 1.15 });

    // Armored cyberpunk parapet walls between diagonal pylons (leaving cardinal Shibuya avenues open!)
    if (i % 3 !== 0) {
      const nextA = ((i + 0.5) / 12) * Math.PI * 2;
      const wx = Math.cos(nextA) * (arenaRadius - 0.25);
      const wz = Math.sin(nextA) * (arenaRadius - 0.25);

      const wall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 1.35, 0.88), trimMat);
      wall.position.set(wx, 0.68, wz);
      wall.rotation.y = -nextA + Math.PI / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      envGroup.add(wall);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.16, 0.26), altMat(i + 1));
      topRail.position.set(wx, 1.44, wz);
      topRail.rotation.y = -nextA + Math.PI / 2;
      envGroup.add(topRail);
    }
  }

  // ==================== TWIN CYBER-TORII NEON GATEWAYS (NORTH & SOUTH SHIBUYA AVENUES) ====================
  const toriiSignMat = makeSignMat({
    kanji: '東京防衛',
    subtext: 'ネオ渋谷',
    primaryHex: '#ff2e93',
    secondaryHex: '#a855f7',
    vertical: true,
  });
  for (const [tz, yaw] of [[-25.5, 0], [25.5, Math.PI]]) {
    const torii = buildCyberToriiGate({
      pinkMat,
      purpleMat,
      steelMat,
      trimMat,
      signMat: toriiSignMat,
      animatedProps,
    });
    torii.position.set(0, 0, tz);
    torii.rotation.y = yaw;
    envGroup.add(torii);

    // Collide only on the two side pillars so hero & enemies walk/shoot freely underneath!
    obstacles.push({ x: -3.45, z: tz, r: 0.72, blockShots: true, height: 5.5 });
    obstacles.push({ x: 3.45, z: tz, r: 0.72, blockShots: true, height: 5.5 });
  }

  // ==================== 4 ALTERNATING PINK & PURPLE TOKYO STREET KIOSKS ====================
  const kioskSpecs = [
    { pos: [-13.5, -11.5], kanji: '電撃ラーメン', sub: '深夜営業', badge: '¥880', blade: '濃厚豚骨', menu: '麺・餃子', p: '#ff2e93', s: '#a855f7' },
    { pos: [13.5, -11.5], kanji: '秋葉原電脳', sub: '最新技術', badge: '24時間', blade: '電子部品', menu: '電脳飲料', p: '#a855f7', s: '#ff2e93' },
    { pos: [-13.5, 11.5], kanji: '渋谷遊技場', sub: 'ネオン祭', badge: '稼働中', blade: '電脳対戦', menu: '新作遊戯', p: '#a855f7', s: '#ff2e93' },
    { pos: [13.5, 11.5], kanji: '神経生体院', sub: '緊急治療', badge: '０２区', blade: '神経接続', menu: '生体回復', p: '#ff2e93', s: '#a855f7' },
  ];
  kioskSpecs.forEach((spec, idx) => {
    const [kx, kz] = spec.pos;
    const signMat = makeSignMat({
      kanji: spec.kanji,
      subtext: spec.sub,
      badge: spec.badge,
      primaryHex: spec.p,
      secondaryHex: spec.s,
      vertical: false,
    });
    const bladeSignMat = makeSignMat({
      kanji: spec.blade,
      subtext: '東京０２',
      primaryHex: spec.s,
      secondaryHex: spec.p,
      vertical: true,
    });
    const menuBoardMat = makeSignMat({
      kanji: spec.menu,
      subtext: '特売中',
      primaryHex: spec.p,
      secondaryHex: spec.s,
      vertical: true,
    });
    const kiosk = buildTokyoCyberKiosk({
      idx,
      signMat,
      bladeSignMat,
      menuBoardMat,
      pinkMat,
      purpleMat,
      steelMat,
      trimMat,
      animatedProps,
    });
    kiosk.position.set(kx, 0, kz);
    kiosk.lookAt(0, 0, 0);
    envGroup.add(kiosk);

    // Floor energy conduit linking each kiosk to the central Shibuya plaza in alternating pink/purple
    const dirToCenter = new THREE.Vector2(-kx, -kz);
    const conduitLen = Math.max(2, dirToCenter.length() - 8.2);
    const angle = Math.atan2(-kx, -kz);
    const conduit = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.04, conduitLen),
      new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? PINK : PURPLE, transparent: true, opacity: 0.52 })
    );
    conduit.position.set(kx + Math.sin(angle) * (conduitLen * 0.5 + 1.9), 0.032, kz + Math.cos(angle) * (conduitLen * 0.5 + 1.9));
    conduit.rotation.y = angle;
    envGroup.add(conduit);

    obstacles.push({ x: kx, z: kz, r: 2.35, blockShots: true, height: 3.4 });
  });

  // ==================== TACTICAL LOW COVER NEON JERSEY BARRIERS ====================
  const pinkJerseyMat = new THREE.MeshStandardMaterial({ map: createConcreteJerseyTexture('#ff2e93'), roughness: 0.65, metalness: 0.35 });
  const purpleJerseyMat = new THREE.MeshStandardMaterial({ map: createConcreteJerseyTexture('#a855f7'), roughness: 0.65, metalness: 0.35 });
  const coverPositions = [
    { x: -7.5, z: -5.5, rot: 0.45 },
    { x: 7.5, z: -5.5, rot: -0.45 },
    { x: 0, z: -17.5, rot: 0 },
    { x: 0, z: 19.0, rot: 0 },
  ];
  coverPositions.forEach((cv, idx) => {
    const barrier = new THREE.Group();
    barrier.position.set(cv.x, 0, cv.z);
    barrier.rotation.y = cv.rot;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.0, 0.7), idx % 2 === 0 ? pinkJerseyMat : purpleJerseyMat);
    wall.position.y = 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    barrier.add(wall);

    // Alternating pink & purple segmented top lightbar
    for (let s = 0; s < 4; s++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.76), altMat(idx + s));
      strip.position.set(-0.9 + s * 0.6, 0.88, 0);
      barrier.add(strip);
    }

    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.75), crateMat);
    crate.position.set(1.55, 0.325, 0.12);
    crate.castShadow = true;
    const crateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.1, 0.79), altMat(idx + 1));
    crateTrim.position.set(1.55, 0.56, 0.12);
    barrier.add(crate, crateTrim);

    envGroup.add(barrier);
    obstacles.push({ x: cv.x, z: cv.z, r: 1.5, blockShots: false, height: 1.0 });
  });

  // ==================== HOLOGRAPHIC KANJI TOTEMS & CYBER RELAY TOWERS ====================
  const totemSpecs = [
    { x: -22.5, z: -5.2, kanji: '電脳網', sub: '渋谷北' },
    { x: 22.5, z: 5.2, kanji: '渋谷区', sub: '渋谷南' },
    { x: -18.0, z: -18.5, kanji: '桜前線', sub: '第一区' },
    { x: 18.0, z: -18.5, kanji: '未来都市', sub: '第二区' },
    { x: -18.0, z: 18.5, kanji: '鬼神網', sub: '第三区' },
    { x: 18.0, z: 18.5, kanji: 'ネオ東京', sub: '第四区' },
  ];
  totemSpecs.forEach((ts, idx) => {
    const totem = new THREE.Group();
    totem.position.set(ts.x, 0, ts.z);
    totem.lookAt(0, 0, 0);

    const pMat = altMat(idx);
    const sMat = altMat(idx + 1);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.75, 8), steelMat);
    base.position.y = 0.375;
    base.castShadow = true;
    totem.add(base);

    const signTexMat = makeSignMat({
      kanji: ts.kanji,
      subtext: ts.sub,
      primaryHex: idx % 2 === 0 ? '#ff2e93' : '#a855f7',
      secondaryHex: idx % 2 === 0 ? '#a855f7' : '#ff2e93',
      vertical: true,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 3.1, 0.36), trimMat);
    frame.position.y = 2.3;
    frame.castShadow = true;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.9, 0.42), signTexMat);
    screen.position.y = 2.3;
    const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 20), sMat);
    capRing.rotation.x = Math.PI / 2;
    capRing.position.y = 4.05;
    const coreDot = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), pMat);
    coreDot.position.y = 4.05;
    totem.add(frame, screen, capRing, coreDot);
    animatedProps.push({ mesh: coreDot, speed: 1.5 });

    envGroup.add(totem);
    obstacles.push({ x: ts.x, z: ts.z, r: 1.3, blockShots: true, height: 3.8 });
  });

  // ==================== CYBER-SAKURA NEON TREES (ALTERNATING PINK & PURPLE) ====================
  const sakuraCoords = [
    [-16.2, -16.0, 7.8, 0.2],
    [-22.2, 6.2, 7.4, -0.35],
    [-13.5, 22.8, 8.1, -0.6],
    [16.2, -16.0, 7.9, 2.4],
    [22.2, -6.2, 7.5, 2.9],
    [13.5, 22.8, 8.0, -2.2],
    [-8.8, -24.8, 8.3, 0.7],
    [8.8, -24.8, 8.2, 2.2],
    [-27.5, -12.5, 8.6, 0.25],
    [27.5, 12.5, 8.5, -2.85],
  ];
  sakuraCoords.forEach(([tx, tz, th, rotY], idx) => {
    const { tree, crownPivot } = buildCyberSakuraTree(th, idx % 2 === 0, pinkMat, purpleMat, steelMat);
    tree.position.set(tx, 0, tz);
    tree.rotation.y = rotY;
    envGroup.add(tree);
    animatedProps.push({ mesh: crownPivot, mode: 'sway', phase: idx * 0.65 });
    if (Math.hypot(tx, tz) < arenaRadius - 2) {
      obstacles.push({ x: tx, z: tz, r: 0.45, blockShots: false, height: th });
    }
  });

  // ==================== ALTERNATING PINK & PURPLE STREETLAMPS WITH KANJI BANNERS ====================
  const bannerKanji = [
    { kanji: 'ネオ東京', sub: '渋谷区' },
    { kanji: '電脳都市', sub: '電撃網' },
    { kanji: '未来防衛', sub: '桜前線' },
    { kanji: '渋谷広場', sub: '深夜街' },
    { kanji: '夜桜街道', sub: '電鉄駅' },
    { kanji: '電撃神経', sub: '０２区' },
    { kanji: '神経接続', sub: '保安網' },
    { kanji: 'サイバー', sub: 'ネオン' },
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lx = Math.cos(a) * 19.8;
    const lz = Math.sin(a) * 19.8;
    const lMat = altMat(i);

    const post = new THREE.Group();
    post.position.set(lx, 0, lz);
    post.rotation.y = -a + Math.PI;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 4.7, 8), trimMat);
    pole.position.y = 2.35;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.15), trimMat);
    arm.position.set(0, 4.65, 0.5);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.62), lMat);
    lamp.position.set(0, 4.54, 0.92);

    const bannerInfo = bannerKanji[i % bannerKanji.length];
    const bannerMat = makeSignMat({
      kanji: bannerInfo.kanji,
      subtext: bannerInfo.sub,
      primaryHex: i % 2 === 0 ? '#ff2e93' : '#a855f7',
      secondaryHex: i % 2 === 0 ? '#a855f7' : '#ff2e93',
      vertical: true,
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.65, 0.08), bannerMat);
    banner.position.set(0, 3.0, 0.26);
    post.add(pole, arm, lamp, banner);
    envGroup.add(post);
    obstacles.push({ x: lx, z: lz, r: 0.42, blockShots: false, height: 4.7 });
  }

  // ==================== SURROUNDING NEO-TOKYO SKYLINE: MIRROR WINDOWS, JAPANESE BILLBOARDS ====================
  // Real-time CubeCamera mirror capture from plaza center so skyscraper window bays reflect the city!
  const mirrorCubeRT = new THREE.WebGLCubeRenderTarget(256, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const mirrorCubeCam = new THREE.CubeCamera(1.2, 240, mirrorCubeRT);
  mirrorCubeCam.position.set(0, 11, 0);
  envGroup.add(mirrorCubeCam);

  // Mirror-glass curtain-wall material reflecting the live 3D arena, Horizon Earth, and neon lights
  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1a0c34,
    metalness: 0.95,
    roughness: 0.05,
    envMap: mirrorCubeRT.texture,
    envMapIntensity: 2.35,
    emissive: new THREE.Color(0x200a38),
    emissiveIntensity: 0.35,
  });

  // Live Animated Building Window-Screen displays mirroring combat radar, waveforms & Japanese ticker
  const pinkMirrorScreen = createTokyoMirrorScreenController('#ff2e93', '#a855f7');
  const purpleMirrorScreen = createTokyoMirrorScreenController('#a855f7', '#ff2e93');
  const mirrorScreens = [pinkMirrorScreen, purpleMirrorScreen];
  const makeMirrorScreenMat = (ctrl) =>
    new THREE.MeshStandardMaterial({
      map: ctrl.map,
      emissiveMap: ctrl.map,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.38,
      roughness: 0.14,
      metalness: 0.72,
      envMap: mirrorCubeRT.texture,
      envMapIntensity: 1.25,
    });
  const pinkScreenMat = makeMirrorScreenMat(pinkMirrorScreen);
  const purpleScreenMat = makeMirrorScreenMat(purpleMirrorScreen);

  const pinkFacadeTex = createTokyoBuildingFacadeTextures('#ff2e93', '#a855f7');
  const purpleFacadeTex = createTokyoBuildingFacadeTextures('#a855f7', '#ff2e93');
  const makeBuildingMat = (texPair) =>
    new THREE.MeshStandardMaterial({
      map: texPair.map,
      emissiveMap: texPair.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.0,
      roughness: 0.25,
      metalness: 0.7,
      envMap: mirrorCubeRT.texture,
      envMapIntensity: 0.85,
    });
  const pinkBuildingMat = makeBuildingMat(pinkFacadeTex);
  const purpleBuildingMat = makeBuildingMat(purpleFacadeTex);

  const skySigns = [
    { kanji: '電脳都市', sub: 'ネオ東京' },
    { kanji: '渋谷広場', sub: '深夜営業' },
    { kanji: '電撃網', sub: '桜回路' },
    { kanji: '夜桜電鉄', sub: '高速線' },
    { kanji: '鬼サイバー', sub: '新宿区' },
    { kanji: '秋葉原街', sub: '電脳店' },
  ];
  const verticalSkySignMats = skySigns.map((s, idx) =>
    makeSignMat({
      kanji: s.kanji,
      subtext: s.sub,
      primaryHex: idx % 2 === 0 ? '#ff2e93' : '#a855f7',
      secondaryHex: idx % 2 === 0 ? '#a855f7' : '#ff2e93',
      vertical: true,
    })
  );

  const megaBillboards = [
    { titleJp: 'サイバー東京', subtitleJp: '電脳都市・渋谷防衛網', stampJp: '２４時間' },
    { titleJp: '電撃ラーメン', subtitleJp: 'ネオ東京名物・深夜営業', stampJp: '特選味' },
    { titleJp: '秋葉原電脳街', subtitleJp: '最新光回路・桜システム', stampJp: '本日特価' },
    { titleJp: '夜桜モノレール', subtitleJp: '新宿・渋谷高速連絡線', stampJp: '直通運行' },
    { titleJp: '渋谷遊技特区', subtitleJp: '電脳対戦・ネオン祭開催', stampJp: '入場無料' },
    { titleJp: '未来防衛本部', subtitleJp: '第０２区・桜プロトコル', stampJp: '警戒中' },
  ];
  const megaBillboardMats = megaBillboards.map((b, idx) => {
    const tex = createTokyoBillboardTexture({
      ...b,
      primaryHex: idx % 2 === 0 ? '#ff2e93' : '#a855f7',
      secondaryHex: idx % 2 === 0 ? '#a855f7' : '#ff2e93',
    });
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.25,
    });
  });

  let seed = 7731;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const totalRingBuildings = 26;
  for (let i = 0; i < totalRingBuildings; i++) {
    const ang = (i / totalRingBuildings) * Math.PI * 2;
    const radiusDist = 43 + (i % 3) * 6.5 + nextRand() * 3.5;
    const bx = Math.cos(ang) * radiusDist;
    const bz = Math.sin(ang) * radiusDist;

    // Keep the northern vista corridor clear so Horizon Earth shines cleanly between towers
    if (bz < -36 && bx > -12 && bx < 24) continue;

    const w = 5.8 + nextRand() * 4.4;
    const d = 5.8 + nextRand() * 4.4;
    const h = 19 + nextRand() * 25;
    const isPink = i % 2 === 0;
    const bMat = isPink ? pinkBuildingMat : purpleBuildingMat;
    const crownMat = altMat(i);
    const spireMat = altMat(i + 1);

    const bldg = new THREE.Group();
    bldg.position.set(bx, -1.6, bz);
    bldg.lookAt(0, -1.6, 0);

    const mainTower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
    mainTower.position.y = h / 2;
    bldg.add(mainTower);

    // Building Windows as Live Mirroring Screens (upper/mid curtain-wall bays facing the plaza!)
    const screenBayW = w * 0.78;
    const screenBayH = Math.min(11.5, h * 0.44);
    const screenBayY = h * 0.54;
    const windowScreenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(screenBayW + 0.36, screenBayH + 0.36, 0.14),
      crownMat
    );
    windowScreenFrame.position.set(0, screenBayY, d * 0.5 + 0.04);
    bldg.add(windowScreenFrame);

    const windowScreenPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(screenBayW, screenBayH),
      isPink ? pinkScreenMat : purpleScreenMat
    );
    windowScreenPanel.position.set(0, screenBayY, d * 0.5 + 0.13);
    bldg.add(windowScreenPanel);

    // Pure Reflective Mirror-Glass Window Curtain Wall Bay on lower/side facade (CubeCamera reflections!)
    const mirrorBayH = Math.max(4.5, h * 0.25);
    const mirrorGlassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.76, mirrorBayH),
      mirrorGlassMat
    );
    mirrorGlassPane.position.set(0, mirrorBayH * 0.5 + 1.8, d * 0.5 + 0.09);
    bldg.add(mirrorGlassPane);

    const tierH = 5 + nextRand() * 7;
    const upperTier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, tierH, d * 0.68), bMat);
    upperTier.position.y = h + tierH / 2;
    bldg.add(upperTier);

    // Upper-tier reflective mirror-glass window band
    const upperMirrorPane = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.54, tierH * 0.72),
      mirrorGlassMat
    );
    upperMirrorPane.position.set(0, h + tierH * 0.5, d * 0.34 + 0.07);
    bldg.add(upperMirrorPane);

    // Alternating neon crown collar & rooftop helipad beacon
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.48, d * 0.74), crownMat);
    crown.position.y = h + tierH + 0.24;
    bldg.add(crown);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.22, 6.2, 6), steelMat);
    spire.position.y = h + tierH + 3.2;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), spireMat);
    beacon.position.y = h + tierH + 6.4;
    bldg.add(spire, beacon);

    // Projecting Vertical Japanese Blade Neon Board jutting off skyscraper corner
    const signH = Math.min(12.5, h * 0.56);
    const signW = 2.4;
    const bladeSide = isPink ? -1 : 1;
    const bladeStrut = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.24), trimMat);
    bladeStrut.position.set(bladeSide * (w * 0.5 + 0.55), h * 0.6, d * 0.28);
    const signMount = new THREE.Mesh(
      new THREE.BoxGeometry(signW, signH, 0.32),
      verticalSkySignMats[i % verticalSkySignMats.length]
    );
    signMount.position.set(bladeSide * (w * 0.5 + 1.35), h * 0.6, d * 0.35);
    signMount.rotation.y = bladeSide * -0.22;
    bldg.add(bladeStrut, signMount);

    // Widescreen Rooftop / Mid-Deck Japanese Mega-Billboard on alternating towers
    if (i % 2 === 0) {
      const bbW = Math.max(7.2, w * 1.08);
      const bbH = bbW * 0.5;
      const bbY = h + 2.2;
      const bbStrutL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), steelMat);
      bbStrutL.position.set(-bbW * 0.3, h + 1.4, d * 0.36);
      const bbStrutR = bbStrutL.clone();
      bbStrutR.position.x = bbW * 0.3;
      const bbFrame = new THREE.Mesh(new THREE.BoxGeometry(bbW + 0.32, bbH + 0.32, 0.26), spireMat);
      bbFrame.position.set(0, bbY, d * 0.42);
      const bbFace = new THREE.Mesh(
        new THREE.BoxGeometry(bbW, bbH, 0.34),
        megaBillboardMats[(i / 2) % megaBillboardMats.length]
      );
      bbFace.position.set(0, bbY, d * 0.42);
      bldg.add(bbStrutL, bbStrutR, bbFrame, bbFace);
    }

    // Floating holographic advertising ring on every 4th skyscraper
    if (i % 4 === 0) {
      const holoRing = new THREE.Mesh(new THREE.TorusGeometry(w * 0.66, 0.22, 8, 28), spireMat);
      holoRing.rotation.x = Math.PI * 0.44;
      holoRing.position.y = h + tierH + 2.4;
      bldg.add(holoRing);
      animatedProps.push({ mesh: holoRing, speed: (isPink ? 1 : -1) * 0.9 });
    }

    envGroup.add(bldg);
  }

  // Iconic Neo-Tokyo Cyber Lattice Tower framing the left skyline vista
  const tokyoTower = buildNeoTokyoTower(pinkMat, purpleMat, steelMat);
  tokyoTower.position.set(-22, -1.6, -54);
  envGroup.add(tokyoTower);

  // ==================== TWIN ELEVATED CYBER-MONORAIL VIADUCTS & ANIMATED TRAINS ====================
  for (const [sideIdx, side] of [-1, 1].entries()) {
    const bridge = new THREE.Group();
    bridge.position.set(side * 42, 13.5, -6);
    bridge.rotation.y = side * 0.38;

    const span = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 34), steelMat);
    bridge.add(span);
    const railPink = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 34), pinkMat);
    railPink.position.set(-1.35, 0.72, 0);
    const railPurple = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 34), purpleMat);
    railPurple.position.set(1.35, 0.72, 0);
    bridge.add(railPink, railPurple);

    // Animated sleek cyberpunk monorail express train gliding along the skybridge
    const train = new THREE.Group();
    train.position.set(0, 1.35, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 7.6), trimMat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 7.7), altMat(sideIdx));
    const headLight = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 7.8), altMat(sideIdx + 1));
    headLight.position.y = -0.25;
    train.add(body, stripe, headLight);
    bridge.add(train);

    animatedProps.push({
      mesh: train,
      mode: 'shuttle',
      axis: 'z',
      range: 12.5,
      speed: 0.55 + sideIdx * 0.12,
      phase: sideIdx * Math.PI,
    });

    envGroup.add(bridge);
  }

  // ==================== FLOATING HOLOGRAPHIC CYBER-RINGS OVER TOKYO ====================
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const hr = new THREE.Group();
    hr.position.set(Math.cos(a) * 32, 11.5 + (i % 2) * 2.5, Math.sin(a) * 32);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 8, 28), altMat(i));
    ring.rotation.x = Math.PI * 0.35;
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), altMat(i + 1));
    hr.add(ring, inner);
    envGroup.add(hr);
    animatedProps.push({
      mesh: hr,
      mode: 'hover',
      baseY: hr.position.y,
      amp: 0.75,
      speed: 1.1,
      phase: i * 1.05,
    });
  }

  // ==================== TOKYO NIGHT SKY DOME, STARFIELD & HORIZON EARTH ====================
  const skyTex = createTokyoSkyDomeTexture();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(185, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  envGroup.add(skyDome);

  const starsGeo = new THREE.BufferGeometry();
  const starCount = 1300;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dist = 120 + Math.random() * 80;
    starPos[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.abs(dist * Math.cos(phi)) + 8;
    starPos[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);
  }
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  envGroup.add(
    new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xf5d0fe, size: 0.76, transparent: true, opacity: 0.85, fog: false }))
  );

  const horizonEarth = new THREE.Mesh(
    new THREE.SphereGeometry(22, 42, 32),
    new THREE.MeshStandardMaterial({
      map: createHorizonEarthTexture('#ff2e93'),
      roughness: 0.45,
      emissive: new THREE.Color(PURPLE),
      emissiveIntensity: 0.68,
      fog: false,
    })
  );
  horizonEarth.position.set(14, 15, -92);
  const earthHalo = new THREE.Mesh(
    new THREE.SphereGeometry(23.6, 36, 28),
    new THREE.MeshBasicMaterial({
      color: PINK,
      transparent: true,
      opacity: 0.22,
      side: THREE.BackSide,
      fog: false,
    })
  );
  horizonEarth.add(earthHalo);

  // Dual alternating Pink & Purple orbital rings around Horizon Earth
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(28.5, 0.42, 10, 80),
    new THREE.MeshBasicMaterial({ color: PINK, transparent: true, opacity: 0.72, fog: false })
  );
  orbitalRing.rotation.x = Math.PI * 0.38;
  orbitalRing.rotation.y = 0.25;
  horizonEarth.add(orbitalRing);

  const secondaryOrbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(31.2, 0.32, 10, 80),
    new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0.64, fog: false })
  );
  secondaryOrbitalRing.rotation.x = -Math.PI * 0.32;
  secondaryOrbitalRing.rotation.y = -0.35;
  horizonEarth.add(secondaryOrbitalRing);
  animatedProps.push({ mesh: secondaryOrbitalRing, speed: -0.22 });

  envGroup.add(horizonEarth);

  return {
    envGroup,
    arenaRadius,
    obstacles,
    animatedProps,
    horizonEarth,
    orbitalRing,
    mirrorCubeCam,
    mirrorCubeRT,
    mirrorScreens,
    dispose() {
      mirrorCubeRT.dispose();
    },
  };
}

function buildHumanBonePile(boneMat, darkMat, bloodMat, scale = 1.0) {
  const g = new THREE.Group();
  // Cracked Human Skull (cranium + jaw + sunken dark sockets)
  const skull = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.19 * scale, 10, 8), boneMat);
  cranium.scale.set(0.92, 1.05, 1.08);
  cranium.position.y = 0.16 * scale;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.19 * scale, 0.1 * scale, 0.18 * scale), boneMat);
  jaw.position.set(0, 0.06 * scale, 0.09 * scale);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045 * scale, 6, 6), darkMat);
    eye.position.set(s * 0.065 * scale, 0.16 * scale, 0.17 * scale);
    skull.add(eye);
  }
  skull.add(cranium, jaw);
  skull.position.set(0.14 * scale, 0, 0.08 * scale);
  skull.rotation.set(-0.18, 0.45, 0.22);
  g.add(skull);

  // Ribcage fragments & femur/tibia long bones with joint condyles
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * scale, 0.045 * scale, 0.56 * scale, 7), boneMat);
  spine.rotation.z = Math.PI * 0.48;
  spine.rotation.y = 0.35;
  spine.position.set(-0.16 * scale, 0.05 * scale, -0.08 * scale);
  g.add(spine);

  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.17 * scale, 0.018 * scale, 5, 10, Math.PI * 1.15), boneMat);
    rib.position.set(-0.15 * scale + r * 0.09 * scale, 0.08 * scale, -0.08 * scale);
    rib.rotation.y = Math.PI * 0.5;
    rib.rotation.x = 0.45;
    g.add(rib);
  }

  for (let b = 0; b < 4; b++) {
    const femur = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * scale, 0.026 * scale, 0.52 * scale, 6), boneMat);
    shaft.rotation.z = Math.PI / 2;
    const endA = new THREE.Mesh(new THREE.SphereGeometry(0.048 * scale, 6, 6), boneMat);
    endA.position.x = -0.25 * scale;
    const endB = endA.clone();
    endB.position.x = 0.25 * scale;
    femur.add(shaft, endA, endB);
    const a = b * 1.35 + 0.4;
    femur.position.set(Math.cos(a) * 0.38 * scale, 0.04 * scale, Math.sin(a) * 0.34 * scale);
    femur.rotation.y = a * 1.4;
    g.add(femur);
  }

  const bloodSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.72 * scale, 12),
    bloodMat
  );
  bloodSpot.rotation.x = -Math.PI / 2;
  bloodSpot.position.y = 0.018;
  g.add(bloodSpot);
  return g;
}

function buildRussiaPrisonArena(envGroup, arenaRadius, obstacles, animatedProps, theme) {
  const yardTex = createRussiaPrisonYardTexture();
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius, arenaRadius + 2, 1.2, 48),
    new THREE.MeshStandardMaterial({ map: yardTex, roughness: 0.78, metalness: 0.22 })
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  envGroup.add(floor);

  const outerGround = new THREE.Mesh(
    new THREE.RingGeometry(arenaRadius + 1.5, 92, 48),
    new THREE.MeshStandardMaterial({ color: 0x0e0a0b, roughness: 0.95 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -1.2;
  envGroup.add(outerGround);

  const padTex = createLandingPadTexture('#e11d48');
  const landingPad = new THREE.Mesh(
    new THREE.CircleGeometry(6.0, 40),
    new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.8, depthWrite: false })
  );
  landingPad.rotation.x = -Math.PI / 2;
  landingPad.position.set(0, 0.025, 0);
  envGroup.add(landingPad);

  const bloodWallMat = new THREE.MeshStandardMaterial({
    map: createRussiaBloodWallTexture(),
    roughness: 0.86,
    metalness: 0.12,
  });
  const ironBarMat = new THREE.MeshStandardMaterial({ color: 0x261f21, metalness: 0.82, roughness: 0.42 });
  const rustCrateMat = new THREE.MeshStandardMaterial({ color: 0x3b2626, metalness: 0.6, roughness: 0.58 });
  const searchBeamMat = new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    emissive: 0xe11d48,
    emissiveIntensity: 2.6,
  });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.76, metalness: 0.06 });
  const boneDarkMat = new THREE.MeshBasicMaterial({ color: 0x160c0e });
  const bloodPoolMat = new THREE.MeshBasicMaterial({
    color: 0x7f0d19,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  // High Blood-Stained Concrete Perimeter Prison Walls + Barbed Wire + Watchtowers
  const wallSegs = 16;
  for (let i = 0; i < wallSegs; i++) {
    const a = (i / wallSegs) * Math.PI * 2;
    const nextA = ((i + 0.5) / wallSegs) * Math.PI * 2;
    const wx = Math.cos(nextA) * (arenaRadius + 0.2);
    const wz = Math.sin(nextA) * (arenaRadius + 0.2);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(13.6, 8.2, 1.3), bloodWallMat);
    wall.position.set(wx, 4.1, wz);
    wall.rotation.y = -nextA + Math.PI / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    envGroup.add(wall);

    // Coiled razor/barbed wire rail atop wall
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 13.4, 8), ironBarMat);
    wire.rotation.z = Math.PI / 2;
    wire.position.set(wx, 8.45, wz);
    wire.rotation.y = -nextA + Math.PI / 2;
    envGroup.add(wire);

    // Prison Watchtowers at 4 corners
    if (i % 4 === 0) {
      const tx = Math.cos(a) * (arenaRadius + 1.8);
      const tz = Math.sin(a) * (arenaRadius + 1.8);
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(3.2, 14.5, 3.2), bloodWallMat);
      leg.position.y = 7.25;
      const booth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 4.4), ironBarMat);
      booth.position.y = 15.2;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), searchBeamMat);
      beacon.position.y = 17.2;
      tower.add(leg, booth, beacon);
      envGroup.add(tower);
      animatedProps.push({ mesh: beacon, speed: 2.2 });
    }
  }

  // Open-Air Iron Prison Cages & Bloodied Cell Bars inside the courtyard + Human Bone Piles!
  const cagePositions = [
    { x: -16, z: -13, rot: 0.4 },
    { x: 16, z: -14, rot: -0.5 },
    { x: -15, z: 15, rot: -0.35 },
    { x: 16, z: 14, rot: 0.55 },
  ];
  for (const cp of cagePositions) {
    const cage = new THREE.Group();
    cage.position.set(cp.x, 0, cp.z);
    cage.rotation.y = cp.rot;
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 4.6), rustCrateMat);
    base.position.y = 0.14;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 4.6), ironBarMat);
    roof.position.y = 3.25;
    cage.add(base, roof);
    for (let bx = -2.0; bx <= 2.0; bx += 0.65) {
      for (const bz of [-2.1, 2.1]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 6), ironBarMat);
        bar.position.set(bx, 1.65, bz);
        cage.add(bar);
      }
    }
    // Bones & blood inside each prison cage
    const innerBones = buildHumanBonePile(boneMat, boneDarkMat, bloodPoolMat, 1.15);
    innerBones.position.set(0, 0.28, 0);
    cage.add(innerBones);
    envGroup.add(cage);
    obstacles.push({ x: cp.x, z: cp.z, r: 2.9, blockShots: false, height: 3.3 });
  }

  // Tactical blood-splattered walls/bunkers + scattered bone piles across the yard
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.22;
    const rDist = i % 2 === 0 ? 11.2 : 24.5;
    const bx = Math.cos(ang) * rDist;
    const bz = Math.sin(ang) * rDist;

    if (i % 2 === 0) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 0.9), bloodWallMat);
      slab.position.set(bx, 1.05, bz);
      slab.rotation.y = -ang + Math.PI / 2;
      slab.castShadow = true;
      slab.receiveShadow = true;
      envGroup.add(slab);
      obstacles.push({ x: bx, z: bz, r: 1.65, blockShots: true, height: 2.1 });
    }
    const pile = buildHumanBonePile(boneMat, boneDarkMat, bloodPoolMat, 0.95 + (i % 3) * 0.22);
    pile.position.set(bx * 0.9, 0.01, bz * 0.9);
    pile.rotation.y = i * 1.1;
    envGroup.add(pile);
  }

  const horizonEarth = new THREE.Mesh(
    new THREE.SphereGeometry(22, 40, 30),
    new THREE.MeshStandardMaterial({
      map: createHorizonEarthTexture('#e11d48'),
      emissive: new THREE.Color(0x991b1b),
      emissiveIntensity: 0.7,
      fog: false,
    })
  );
  horizonEarth.position.set(16, 17, -94);
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(28.5, 0.4, 10, 72),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.6, fog: false })
  );
  orbitalRing.rotation.x = Math.PI * 0.38;
  horizonEarth.add(orbitalRing);
  envGroup.add(horizonEarth);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(185, 32, 20),
    new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture('#120508', '#2a0b12', '#4a121c'),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  envGroup.add(skyDome);

  return { envGroup, arenaRadius, obstacles, animatedProps, horizonEarth, orbitalRing };
}

function buildAntarcticaLabArena(envGroup, arenaRadius, obstacles, animatedProps, theme) {
  const labFloor = createAntarcticaLabFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius, arenaRadius + 2, 1.2, 48),
    new THREE.MeshStandardMaterial({
      map: labFloor.map,
      emissiveMap: labFloor.emissiveMap,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 0.75,
      roughness: 0.28,
      metalness: 0.65,
    })
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  envGroup.add(floor);

  const iceShelf = new THREE.Mesh(
    new THREE.RingGeometry(arenaRadius + 1.5, 92, 48),
    new THREE.MeshStandardMaterial({ color: 0x091929, roughness: 0.45, metalness: 0.2 })
  );
  iceShelf.rotation.x = -Math.PI / 2;
  iceShelf.position.y = -1.3;
  envGroup.add(iceShelf);

  const padTex = createLandingPadTexture('#22d3ee');
  const landingPad = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 48),
    new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.88, depthWrite: false })
  );
  landingPad.rotation.x = -Math.PI / 2;
  landingPad.position.set(0, 0.025, 0);
  envGroup.add(landingPad);

  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x0e7490,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.22,
  });
  const podGlassMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.48,
    roughness: 0.1,
  });
  const labSteelMat = new THREE.MeshStandardMaterial({ color: 0x162436, metalness: 0.82, roughness: 0.3 });
  const alarmMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 3.0 });

  // Outer Glacial Ice Cliffs & Research Bulkhead Towers
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const d = arenaRadius + 2.5 + (i % 2) * 3.0;
    const cliffH = 12 + (i % 4) * 5;
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(4.6, cliffH, 5), i % 3 === 0 ? labSteelMat : iceMat);
    cliff.position.set(Math.cos(a) * d, cliffH * 0.4, Math.sin(a) * d);
    cliff.rotation.y = a;
    envGroup.add(cliff);

    if (i % 4 === 0) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), alarmMat);
      beacon.position.set(Math.cos(a) * (arenaRadius - 0.6), 4.2, Math.sin(a) * (arenaRadius - 0.6));
      envGroup.add(beacon);
      animatedProps.push({ mesh: beacon, speed: 3.2 });
    }
  }

  // Sister & Son Tracking Lab Monitor Billboard inside Lab-13
  const monTex = createAntarcticaMonitorTexture();
  const monitor = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 3.6, 0.35),
    [labSteelMat, labSteelMat, labSteelMat, labSteelMat, new THREE.MeshBasicMaterial({ map: monTex }), labSteelMat]
  );
  monitor.position.set(0, 3.2, -24.5);
  envGroup.add(monitor);
  const monPole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 3.2, 8), labSteelMat);
  monPole.position.set(0, 1.5, -24.5);
  envGroup.add(monPole);
  obstacles.push({ x: 0, z: -24.5, r: 1.4, blockShots: true, height: 4.8 });

  // Broken Cryo Bio-Stasis Pods (cover around the lab courtyard)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.95;
    const rad = i % 2 === 0 ? 12.0 : 20.5;
    const px = Math.cos(a) * rad;
    const pz = Math.sin(a) * rad;
    const pod = new THREE.Group();
    pod.position.set(px, 0, pz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.65, 12), labSteelMat);
    base.position.y = 0.32;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 2.7, 14), podGlassMat);
    tube.position.y = 1.85;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.05, 0.5, 12), i % 2 === 0 ? alarmMat : labSteelMat);
    cap.position.y = 3.35;
    pod.add(base, tube, cap);
    envGroup.add(pod);
    obstacles.push({ x: px, z: pz, r: 1.4, blockShots: true, height: 3.6 });
  }

  const horizonEarth = new THREE.Mesh(
    new THREE.SphereGeometry(22, 42, 32),
    new THREE.MeshStandardMaterial({
      map: createHorizonEarthTexture('#22d3ee'),
      emissive: new THREE.Color(0x0e7490),
      emissiveIntensity: 0.72,
      fog: false,
    })
  );
  horizonEarth.position.set(-14, 16, -92);
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(28.5, 0.42, 10, 80),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65, fog: false })
  );
  orbitalRing.rotation.x = Math.PI * 0.38;
  horizonEarth.add(orbitalRing);
  envGroup.add(horizonEarth);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(185, 32, 20),
    new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture('#030d19', '#09243b', '#124a6e'),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  envGroup.add(skyDome);

  return { envGroup, arenaRadius, obstacles, animatedProps, horizonEarth, orbitalRing };
}

export function buildArenaEnvironment(scene, sector) {
  const { theme } = sector;
  const envGroup = new THREE.Group();
  const arenaRadius = 34;
  const obstacles = [];
  const animatedProps = [];

  if (sector.id === 'malabar') {
    const malabarEnv = buildMalabarScrapyardArena(envGroup, arenaRadius, obstacles, animatedProps, theme);
    scene.add(envGroup);
    return malabarEnv;
  }

  if (sector.id === 'tokyo') {
    const tokyoEnv = buildTokyoCyberGridArena(envGroup, arenaRadius, obstacles, animatedProps, theme);
    scene.add(envGroup);
    return tokyoEnv;
  }

  if (sector.id === 'russia') {
    const russiaEnv = buildRussiaPrisonArena(envGroup, arenaRadius, obstacles, animatedProps, theme);
    scene.add(envGroup);
    return russiaEnv;
  }

  if (sector.id === 'antarctica') {
    const antEnv = buildAntarcticaLabArena(envGroup, arenaRadius, obstacles, animatedProps, theme);
    scene.add(envGroup);
    return antEnv;
  }

  // Textured hexagonal bio-metal arena disc
  const { map, emissiveMap } = createHexArenaTextures(theme.floorPrimary, theme.floorAccent);
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius, arenaRadius + 2, 1.2, 48),
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(theme.floorAccent),
      emissiveIntensity: 0.72,
      roughness: 0.42,
      metalness: 0.55,
    })
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  envGroup.add(floor);

  // Outer industrial substructure deck supporting the surrounding city skyline
  const outerDeck = new THREE.Mesh(
    new THREE.RingGeometry(arenaRadius + 1.5, 84, 48),
    new THREE.MeshStandardMaterial({
      color: 0x050c16,
      roughness: 0.85,
      metalness: 0.45,
    })
  );
  outerDeck.rotation.x = -Math.PI / 2;
  outerDeck.position.y = -1.6;
  envGroup.add(outerDeck);

  // Central Drop-Zone Helipad / Landing Pad Marking
  const padTex = createLandingPadTexture(theme.floorAccent);
  const landingPad = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 48),
    new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.88, depthWrite: false })
  );
  landingPad.rotation.x = -Math.PI / 2;
  landingPad.position.set(0, 0.025, 0);
  envGroup.add(landingPad);

  // Outer glowing perimeter ring
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(arenaRadius, 0.24, 12, 64),
    new THREE.MeshStandardMaterial({
      color: theme.crystalColor,
      emissive: theme.crystalColor,
      emissiveIntensity: 2.2,
    })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.1;
  envGroup.add(rim);

  // Inner concentric tactical ring
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(11.6, 12.0, 48),
    new THREE.MeshBasicMaterial({ color: theme.crystalColor, side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.03;
  envGroup.add(innerRing);

  // Shared Architectural Materials
  const crystalMat = new THREE.MeshStandardMaterial({
    color: theme.crystalColor,
    emissive: theme.crystalEmissive,
    emissiveIntensity: 1.9,
    roughness: 0.18,
    metalness: 0.3,
  });
  const pillarBaseMat = new THREE.MeshStandardMaterial({ color: 0x101c2b, metalness: 0.75, roughness: 0.35 });
  const bunkerMat = new THREE.MeshStandardMaterial({ color: 0x182638, metalness: 0.65, roughness: 0.42 });
  const bunkerTrimMat = new THREE.MeshStandardMaterial({ color: 0x2c3f56, metalness: 0.78, roughness: 0.3 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x273549, metalness: 0.55, roughness: 0.48 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: theme.crystalColor,
    emissiveIntensity: 2.5,
  });

  // Perimeter Boundary Pylons + Armored Parapet Wall Segments
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.cos(a) * (arenaRadius - 0.5);
    const pz = Math.sin(a) * (arenaRadius - 0.5);
    const pylon = new THREE.Group();
    pylon.position.set(px, 0, pz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 2.2, 6), pillarBaseMat);
    base.position.y = 1.1;
    base.castShadow = true;
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), crystalMat);
    tip.position.y = 3.1;
    tip.scale.set(0.7, 1.7, 0.7);
    pylon.add(base, tip);
    envGroup.add(pylon);

    // Armored parapet wall segment connecting perimeter pylons (skipping 4 cardinal gate openings)
    if (i % 3 !== 0) {
      const nextA = ((i + 0.5) / 12) * Math.PI * 2;
      const wx = Math.cos(nextA) * (arenaRadius - 0.25);
      const wz = Math.sin(nextA) * (arenaRadius - 0.25);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.35, 0.9), bunkerMat);
      wall.position.set(wx, 0.68, wz);
      wall.rotation.y = -nextA + Math.PI / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      envGroup.add(wall);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.14, 0.22), crystalMat);
      rail.position.set(wx, 1.44, wz);
      rail.rotation.y = -nextA + Math.PI / 2;
      envGroup.add(rail);
    }
  }

  // ==================== 4 INTERIOR BIO-DEFENSE OUTPOST BUILDINGS & CRATES ====================
  const outpostPositions = [
    [-13.5, -11.5],
    [13.5, -11.5],
    [-13.5, 11.5],
    [13.5, 11.5],
  ];
  for (const [ox, oz] of outpostPositions) {
    const outpost = new THREE.Group();
    outpost.position.set(ox, 0, oz);

    // Main reinforced bunker structure
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.65, 3.0), bunkerMat);
    body.position.y = 0.825;
    body.castShadow = true;
    body.receiveShadow = true;
    outpost.add(body);

    // Roof overhang & trim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.24, 3.35), bunkerTrimMat);
    roof.position.y = 1.75;
    roof.castShadow = true;
    outpost.add(roof);

    // Glowing doorway / vent slit facing arena center
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 3.08), crystalMat);
    slit.position.y = 1.1;
    outpost.add(slit);

    // Rooftop power crystal turret spire
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.45, 8), pillarBaseMat);
    ped.position.y = 2.08;
    outpost.add(ped);

    for (let j = 0; j < 3; j++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.42 - j * 0.08, 1.9 - j * 0.3, 5), crystalMat);
      shard.position.set((j - 1) * 0.34, 2.95 - j * 0.1, j % 2 === 0 ? 0.18 : -0.18);
      shard.rotation.z = (j - 1) * 0.22;
      shard.castShadow = true;
      outpost.add(shard);
    }

    // Supply crates & bio-drum beside bunker
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), crateMat);
    crate.position.set(ox > 0 ? -2.05 : 2.05, 0.425, 0.65);
    crate.castShadow = true;
    outpost.add(crate);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 10), crystalMat);
    drum.position.set(ox > 0 ? -1.95 : 1.95, 0.44, -0.55);
    outpost.add(drum);

    // Glowing floor energy conduit toward center landing pad
    const dirToCenter = new THREE.Vector2(-ox, -oz);
    const conduitLen = Math.max(2, dirToCenter.length() - 8.2);
    const conduit = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, conduitLen),
      new THREE.MeshBasicMaterial({ color: theme.crystalColor, transparent: true, opacity: 0.45 })
    );
    const angle = Math.atan2(-ox, -oz);
    conduit.position.set(Math.sin(angle) * (conduitLen * 0.5 + 1.8), 0.03, Math.cos(angle) * (conduitLen * 0.5 + 1.8));
    conduit.rotation.y = angle;
    outpost.add(conduit);

    envGroup.add(outpost);
    obstacles.push({ x: ox, z: oz, r: 2.3, blockShots: true, height: 3.4 });
  }

  // ==================== TACTICAL LOW COVER BARRIERS & CRATE CLUSTERS ====================
  const coverPositions = [
    { x: -7.5, z: -5.5, rot: 0.45 },
    { x: 7.5, z: -5.5, rot: -0.45 },
    { x: 0, z: -17.5, rot: 0 },
    { x: 0, z: 19.0, rot: 0 },
  ];
  for (const cv of coverPositions) {
    const barrier = new THREE.Group();
    barrier.position.set(cv.x, 0, cv.z);
    barrier.rotation.y = cv.rot;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 0.72), bunkerTrimMat);
    wall.position.y = 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    barrier.add(wall);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.76), crystalMat);
    stripe.position.y = 0.85;
    barrier.add(stripe);

    const sideBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.75), crateMat);
    sideBox.position.set(1.55, 0.325, 0.15);
    sideBox.castShadow = true;
    barrier.add(sideBox);

    envGroup.add(barrier);
    obstacles.push({ x: cv.x, z: cv.z, r: 1.5, blockShots: false, height: 1.0 });
  }

  // ==================== BIO-CONTAINMENT SILO TOWERS (MID-OUTER ARENA) ====================
  const siloPositions = [
    [-22.5, 0],
    [22.5, 0],
    [-18.0, -18.5],
    [18.0, -18.5],
    [-18.0, 18.5],
    [18.0, 18.5],
  ];
  for (const [sx, sz] of siloPositions) {
    const silo = new THREE.Group();
    silo.position.set(sx, 0, sz);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.8, 10), bunkerMat);
    base.position.y = 0.4;
    base.castShadow = true;
    silo.add(base);

    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.78, 2.0, 12),
      new THREE.MeshStandardMaterial({
        color: theme.crystalColor,
        emissive: theme.crystalEmissive,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.78,
        roughness: 0.15,
      })
    );
    tank.position.y = 1.8;
    silo.add(tank);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.5, 10), bunkerTrimMat);
    cap.position.y = 2.95;
    cap.castShadow = true;
    silo.add(cap);

    envGroup.add(silo);
    obstacles.push({ x: sx, z: sz, r: 1.35, blockShots: true, height: 3.2 });
  }

  // ==================== ILLUMINATED CYBER-STREETLAMP POSTS ====================
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lx = Math.cos(a) * 19.5;
    const lz = Math.sin(a) * 19.5;
    const post = new THREE.Group();
    post.position.set(lx, 0, lz);
    post.rotation.y = -a + Math.PI;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 4.4, 8), bunkerTrimMat);
    pole.position.y = 2.2;
    pole.castShadow = true;
    post.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.05), bunkerTrimMat);
    arm.position.set(0, 4.35, 0.45);
    post.add(arm);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.55), lampHeadMat);
    lamp.position.set(0, 4.25, 0.85);
    post.add(lamp);

    envGroup.add(post);
    obstacles.push({ x: lx, z: lz, r: 0.45, blockShots: false, height: 4.4 });
  }

  // ==================== SURROUNDING CITY SKYLINE & MEGA-STRUCTURES ====================
  const facadeTex = createBuildingFacadeTextures('#0e1b2c', theme.floorAccent);
  const buildingMat = new THREE.MeshStandardMaterial({
    map: facadeTex.map,
    emissiveMap: facadeTex.emissiveMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.92,
    roughness: 0.42,
    metalness: 0.55,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0d1726, metalness: 0.7, roughness: 0.4 });

  // Deterministic pseudo-random helper so each sector layout is crisp and balanced
  let seed = sector.id.charCodeAt(0) * 137 + 42;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const totalRingBuildings = 24;
  for (let i = 0; i < totalRingBuildings; i++) {
    const ang = (i / totalRingBuildings) * Math.PI * 2;
    const radiusDist = 42 + (i % 3) * 6.5 + nextRand() * 3;
    const bx = Math.cos(ang) * radiusDist;
    const bz = Math.sin(ang) * radiusDist;

    // Keep the northern vista corridor clear so Horizon Earth towers cleanly between flanking skyscrapers!
    if (bz < -36 && bx > -12 && bx < 24) continue;

    const w = 5.5 + nextRand() * 4.5;
    const d = 5.5 + nextRand() * 4.5;
    const h = 15 + nextRand() * 24;

    const bldg = new THREE.Group();
    bldg.position.set(bx, -1.6, bz);
    bldg.lookAt(0, -1.6, 0);

    if (i % 5 === 0) {
      // Bio-Dome / Cryo-Conservatory Building
      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.62, w * 0.72, 6, 12), roofMat);
      base.position.y = 3;
      bldg.add(base);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(w * 0.56, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({
          color: theme.crystalColor,
          emissive: theme.crystalEmissive,
          emissiveIntensity: 1.25,
          transparent: true,
          opacity: 0.72,
          roughness: 0.15,
        })
      );
      dome.position.y = 5.8;
      bldg.add(dome);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.58, 0.25, 8, 24), crystalMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 6.0;
      bldg.add(ring);
    } else if (i % 7 === 0) {
      // Communications / Orbital Radar Bastion
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.75, d * 0.85), buildingMat);
      tower.position.y = h * 0.375;
      bldg.add(tower);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.45, 7, 8), roofMat);
      mast.position.y = h * 0.75 + 3.5;
      bldg.add(mast);

      const dishPivot = new THREE.Group();
      dishPivot.position.y = h * 0.75 + 6.2;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 0.4, 0.9, 14), bunkerTrimMat);
      dish.rotation.x = Math.PI * 0.35;
      dishPivot.add(dish);
      const dishNode = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), crystalMat);
      dishNode.position.set(0, 0.6, 0.9);
      dishPivot.add(dishNode);
      bldg.add(dishPivot);
      animatedProps.push({ mesh: dishPivot, speed: 0.85 });
    } else {
      // Multi-Tier Futuristic Skyscraper
      const mainTower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMat);
      mainTower.position.y = h / 2;
      bldg.add(mainTower);

      // Upper setback tier
      const tierH = 4 + nextRand() * 6;
      const upperTier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, tierH, d * 0.68), buildingMat);
      upperTier.position.y = h + tierH / 2;
      bldg.add(upperTier);

      // Glowing crown band
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.38, d * 0.72), crystalMat);
      crown.position.y = h + tierH + 0.19;
      bldg.add(crown);

      // Spire antenna & beacon
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 5.5, 6), roofMat);
      spire.position.y = h + tierH + 2.9;
      bldg.add(spire);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), crystalMat);
      beacon.position.y = h + tierH + 5.7;
      bldg.add(beacon);
    }

    envGroup.add(bldg);
  }

  // Twin Elevated Sky-Bridges framing the outer perimeter left & right
  for (const side of [-1, 1]) {
    const bridge = new THREE.Group();
    bridge.position.set(side * 42, 13.5, -14);
    bridge.rotation.y = side * 0.45;
    const span = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 22), roofMat);
    bridge.add(span);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 22), crystalMat);
    rail.position.y = 0.7;
    bridge.add(rail);
    envGroup.add(bridge);
  }

  // Cosmic Starfield + Towering Rotating 3D Earth in Horizon Skybox!
  const starsGeo = new THREE.BufferGeometry();
  const starCount = 1600;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dist = 120 + Math.random() * 80;
    starPos[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.abs(dist * Math.cos(phi)) + 6;
    starPos[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);
  }
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  envGroup.add(
    new THREE.Points(
      starsGeo,
      new THREE.PointsMaterial({ color: 0xcbeeff, size: 0.78, transparent: true, opacity: 0.9, fog: false })
    )
  );

  const horizonEarth = new THREE.Mesh(
    new THREE.SphereGeometry(22, 42, 32),
    new THREE.MeshStandardMaterial({
      map: createHorizonEarthTexture(theme.floorAccent),
      roughness: 0.45,
      emissive: new THREE.Color(theme.earthTint),
      emissiveIntensity: 0.78,
      fog: false,
    })
  );
  horizonEarth.position.set(14, 15, -92);
  const earthHalo = new THREE.Mesh(
    new THREE.SphereGeometry(23.6, 36, 28),
    new THREE.MeshBasicMaterial({
      color: theme.earthTint,
      transparent: true,
      opacity: 0.26,
      side: THREE.BackSide,
      fog: false,
    })
  );
  horizonEarth.add(earthHalo);
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(28.5, 0.42, 10, 80),
    new THREE.MeshBasicMaterial({ color: theme.crystalColor, transparent: true, opacity: 0.65, fog: false })
  );
  orbitalRing.rotation.x = Math.PI * 0.38;
  orbitalRing.rotation.y = 0.25;
  horizonEarth.add(orbitalRing);
  envGroup.add(horizonEarth);

  // Atmospheric Sky Dome for realistic 360° TPS/FPS camera look-around
  const skyTex = createSkyDomeTexture(
    '#' + new THREE.Color(theme.skyTop).getHexString(),
    '#' + new THREE.Color(theme.skyFog).getHexString(),
    '#' + new THREE.Color(theme.earthTint).multiplyScalar(0.45).getHexString()
  );
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(185, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  envGroup.add(skyDome);

  // Concrete Jersey Tactical Barriers for peek-and-shoot shooter cover
  const jerseyTex = createConcreteJerseyTexture(sector.id === 'malabar' ? '#f59e0b' : '#20f5a6');
  const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.82, metalness: 0.14 });
  if (sector.id === 'malabar') {
    for (const jb of [{ x: -4.2, z: 3.8, rot: 0.28 }, { x: 4.4, z: -9.8, rot: -0.32 }]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.92, 0.56), jerseyMat);
      bar.position.set(jb.x, 0.46, jb.z);
      bar.rotation.y = jb.rot;
      bar.castShadow = true;
      bar.receiveShadow = true;
      envGroup.add(bar);
      obstacles.push({ x: jb.x, z: jb.z, r: 1.25, blockShots: false, height: 0.95 });
    }
  }

  scene.add(envGroup);
  return { envGroup, arenaRadius, obstacles, animatedProps, horizonEarth, orbitalRing };
}

/**
 * First-Person Tactical Weapon Viewmodel (attached directly to the FPS camera).
 */
export function buildFirstPersonViewmodel() {
  const root = new THREE.Group();
  const gunPivot = new THREE.Group();
  // Weapon points along -Z in camera space (camera looks toward -Z)
  gunPivot.position.set(0.26, -0.24, -0.44);
  root.add(gunPivot);

  const rigHolder = new THREE.Group();
  // Rotate attachWeaponsAndParts (+Z forward) by PI around Y so weapon points -Z forward!
  rigHolder.rotation.y = Math.PI;
  gunPivot.add(rigHolder);

  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1b2636, roughness: 0.58, metalness: 0.25 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111824, roughness: 0.52, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe3b94f, metalness: 0.84, roughness: 0.22 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x20f5a6, emissive: 0x20f5a6, emissiveIntensity: 1.6, roughness: 0.22 });

  const rightHandPos = [0.0, -0.05, 0.0];
  const leftHandPos = [-0.07, -0.04, 0.28];

  // Articulated FPS Forearms & Gloves gripping the weapon
  addAnchoredLimb(rigHolder, [0.22, -0.22, -0.34], [0.0, -0.09, -0.04], 0.055, 0.046, sleeveMat, gloveMat);
  addAnchoredLimb(rigHolder, [-0.28, -0.24, -0.18], [-0.08, -0.07, 0.26], 0.055, 0.046, sleeveMat, gloveMat);

  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.11), gloveMat);
  rGlove.position.set(0, -0.06, -0.02);
  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.11), gloveMat);
  lGlove.position.set(-0.07, -0.05, 0.27);
  rigHolder.add(rGlove, lGlove);

  // Align attachWeaponsAndParts so weapon base starts at rightHandPos
  const weaponInner = new THREE.Group();
  weaponInner.position.set(0, 0, -0.04);
  rigHolder.add(weaponInner);

  const { weaponMeshes, setGunParts } = attachWeaponsAndParts(
    weaponInner,
    [0, -0.04, 0],
    [-0.07, -0.04, 0.28],
    trimMat,
    glowMat
  );

  const muzzleLight = new THREE.PointLight(0x20f5a6, 0, 7);
  muzzleLight.position.set(0, 0.06, -0.95);
  gunPivot.add(muzzleLight);

  return {
    root,
    gunPivot,
    muzzleLight,
    weaponMeshes,
    setWeapon(idx, hexColor) {
      weaponMeshes.forEach((m, i) => { m.visible = i === idx; });
      glowMat.color.setHex(hexColor);
      glowMat.emissive.setHex(hexColor);
      muzzleLight.color.setHex(hexColor);
    },
    setGunParts,
  };
}
