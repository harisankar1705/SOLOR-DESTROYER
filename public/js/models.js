import * as THREE from 'three';
import { createHexArenaTextures, createHorizonEarthTexture } from './textures.js';

export function buildHeroModel() {
  const root = new THREE.Group();

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x162231,
    metalness: 0.72,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.85,
    roughness: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x20f5a6,
    emissive: 0x20f5a6,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.14, 0.55, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, armorMat);
  leftLeg.position.set(-0.22, 0.48, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, armorMat);
  rightLeg.position.set(0.22, 0.48, 0);
  rightLeg.castShadow = true;
  root.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.92, 10), armorMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  root.add(torso);

  // Glowing chest core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), glowMat);
  core.position.set(0, 1.32, 0.31);
  root.add(core);

  // Jetpack / Bio-Reactor Wing Fins
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.22), armorMat);
  pack.position.set(0, 1.34, -0.32);
  pack.castShadow = true;
  root.add(pack);

  const finGeo = new THREE.BoxGeometry(0.08, 0.54, 0.28);
  const finL = new THREE.Mesh(finGeo, glowMat);
  finL.position.set(-0.32, 1.48, -0.38);
  finL.rotation.z = 0.28;
  const finR = new THREE.Mesh(finGeo, glowMat);
  finR.position.set(0.32, 1.48, -0.38);
  finR.rotation.z = -0.28;
  root.add(finL, finR);

  // Pauldrons
  const pauldronGeo = new THREE.SphereGeometry(0.21, 10, 8);
  const paulL = new THREE.Mesh(pauldronGeo, trimMat);
  paulL.position.set(-0.46, 1.58, 0);
  paulL.scale.set(1.1, 0.8, 1.1);
  const paulR = new THREE.Mesh(pauldronGeo, trimMat);
  paulR.position.set(0.46, 1.58, 0);
  paulR.scale.set(1.1, 0.8, 1.1);
  root.add(paulL, paulR);

  // Helmet & Visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), armorMat);
  head.position.set(0, 1.96, 0);
  head.castShadow = true;
  root.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.24), glowMat);
  visor.position.set(0, 1.98, 0.18);
  root.add(visor);

  // Arms
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.48, 6, 8), armorMat);
  leftArm.position.set(-0.48, 1.24, 0.14);
  leftArm.rotation.x = -0.45;
  root.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.48, 1.48, 0.05);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.48, 6, 8), armorMat);
  rightArm.position.set(0, -0.18, 0.22);
  rightArm.rotation.x = Math.PI * 0.45;
  rightArmPivot.add(rightArm);

  // Swappable 3D Weapon Anchor at hand tip
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.22, 0.56);
  rightArmPivot.add(weaponGroup);

  const weaponMeshes = [];
  // 0: Venom Fang Rifle
  const w0 = new THREE.Group();
  w0.add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.82), armorMat));
  const w0Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.88, 8), new THREE.MeshStandardMaterial({ color: 0x20f5a6, emissive: 0x20f5a6, emissiveIntensity: 2.4 }));
  w0Barrel.rotation.x = Math.PI / 2;
  w0Barrel.position.set(0, 0.04, 0.18);
  w0.add(w0Barrel);
  weaponGroup.add(w0);
  weaponMeshes.push(w0);

  // 1: Blight Flask Mortar
  const w1 = new THREE.Group();
  const w1Tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.68, 10), armorMat);
  w1Tube.rotation.x = Math.PI / 2;
  const w1Vial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshStandardMaterial({ color: 0x9eff3b, emissive: 0x76ff03, emissiveIntensity: 2.5 }));
  w1Vial.position.set(0, 0.14, 0.15);
  w1.add(w1Tube, w1Vial);
  weaponGroup.add(w1);
  weaponMeshes.push(w1);

  // 2: Contagion Emitter
  const w2 = new THREE.Group();
  const w2Body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.72), armorMat);
  const w2Ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), new THREE.MeshStandardMaterial({ color: 0xc06bff, emissive: 0xc06bff, emissiveIntensity: 2.6 }));
  w2Ring.position.z = 0.42;
  w2.add(w2Body, w2Ring);
  weaponGroup.add(w2);
  weaponMeshes.push(w2);

  // 3: Solar Igniter Cannon
  const w3 = new THREE.Group();
  const w3Main = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 10), trimMat);
  w3Main.rotation.x = Math.PI / 2;
  const w3Core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), new THREE.MeshStandardMaterial({ color: 0xffcb47, emissive: 0xff9800, emissiveIntensity: 3.0 }));
  w3Core.position.z = 0.48;
  w3.add(w3Main, w3Core);
  weaponGroup.add(w3);
  weaponMeshes.push(w3);

  // 4: Serpent Crescent Blade
  const w4 = new THREE.Group();
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8), trimMat);
  hilt.rotation.x = Math.PI / 2;
  const blade = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 6, 18, Math.PI * 0.78), new THREE.MeshStandardMaterial({ color: 0x2dd4ff, emissive: 0x20f5a6, emissiveIntensity: 2.8 }));
  blade.rotation.x = Math.PI / 2;
  blade.rotation.z = -Math.PI * 0.35;
  blade.position.z = 0.42;
  w4.add(hilt, blade);
  weaponGroup.add(w4);
  weaponMeshes.push(w4);

  root.add(rightArmPivot);

  // Ground energy ring under player
  const footRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.82, 32),
    new THREE.MeshBasicMaterial({ color: 0x20f5a6, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
  );
  footRing.rotation.x = -Math.PI / 2;
  footRing.position.y = 0.04;
  root.add(footRing);

  return {
    root,
    leftLeg,
    rightLeg,
    leftArm,
    rightArmPivot,
    core,
    footRing,
    glowMat,
    weaponMeshes,
    setWeapon(idx, hexColor) {
      weaponMeshes.forEach((m, i) => { m.visible = i === idx; });
      glowMat.color.setHex(hexColor);
      glowMat.emissive.setHex(hexColor);
      footRing.material.color.setHex(hexColor);
    },
  };
}

export function buildEnemyModel(type) {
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
    // BOSS: Apex Bio-Leviathan
    bodyMat = new THREE.MeshStandardMaterial({ color: 0x1c0d24, roughness: 0.3, metalness: 0.78 });
    eyeMat = new THREE.MeshStandardMaterial({ color: 0xff2e63, emissive: 0xff2e63, emissiveIntensity: 3.0 });
    const hull = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 1), bodyMat);
    hull.position.y = 2.0;
    hull.scale.set(1.15, 1.32, 1.15);
    hull.castShadow = true;
    root.add(hull);
    parts.body = hull;

    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 1), eyeMat);
    heart.position.set(0, 2.05, 1.25);
    root.add(heart);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.09, 10, 36),
      new THREE.MeshStandardMaterial({ color: 0xc06bff, emissive: 0xc06bff, emissiveIntensity: 2.4 })
    );
    halo.position.y = 2.1;
    halo.rotation.x = Math.PI * 0.42;
    root.add(halo);
    parts.halo = halo;

    for (let i = 0; i < 4; i++) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.35, 6), eyeMat);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      horn.position.set(Math.cos(a) * 1.35, 3.1, Math.sin(a) * 1.35);
      horn.rotation.z = -Math.cos(a) * 0.4;
      horn.rotation.x = Math.sin(a) * 0.4;
      root.add(horn);
    }
    parts.radius = 2.15;
    parts.height = 4.0;
  }

  // Poison aura ring under enemy (shown when poisoned!)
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

export function buildArenaEnvironment(scene, sector) {
  const { theme } = sector;
  const envGroup = new THREE.Group();
  const arenaRadius = 34;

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

  // Perimeter Boundary Pillars + Crystal Spires
  const crystalMat = new THREE.MeshStandardMaterial({
    color: theme.crystalColor,
    emissive: theme.crystalEmissive,
    emissiveIntensity: 1.9,
    roughness: 0.18,
    metalness: 0.3,
  });
  const pillarBaseMat = new THREE.MeshStandardMaterial({ color: 0x101c2b, metalness: 0.75, roughness: 0.35 });

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.cos(a) * (arenaRadius - 0.6);
    const pz = Math.sin(a) * (arenaRadius - 0.6);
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
  }

  // 4 Interior Tactical Crystal Clusters (with collision radii)
  const obstacles = [];
  const crystalPositions = [
    [-12, -10],
    [12, -10],
    [-12, 10],
    [12, 10],
  ];
  for (const [cx, cz] of crystalPositions) {
    const cluster = new THREE.Group();
    cluster.position.set(cx, 0, cz);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 0.9, 8), pillarBaseMat);
    ped.position.y = 0.45;
    ped.castShadow = true;
    ped.receiveShadow = true;
    cluster.add(ped);

    for (let j = 0; j < 3; j++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.55 - j * 0.1, 3.2 - j * 0.5, 5), crystalMat);
      shard.position.set((j - 1) * 0.48, 1.8 - j * 0.15, (j % 2 === 0 ? 0.3 : -0.3));
      shard.rotation.z = (j - 1) * 0.24;
      shard.castShadow = true;
      cluster.add(shard);
    }
    envGroup.add(cluster);
    obstacles.push({ x: cx, z: cz, r: 2.0 });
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
  envGroup.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xcbeeff, size: 0.78, transparent: true, opacity: 0.9, fog: false })));

  const horizonEarth = new THREE.Mesh(
    new THREE.SphereGeometry(24, 42, 32),
    new THREE.MeshStandardMaterial({
      map: createHorizonEarthTexture(theme.floorAccent),
      roughness: 0.55,
      emissive: new THREE.Color(theme.earthTint),
      emissiveIntensity: 0.55,
      fog: false,
    })
  );
  horizonEarth.position.set(22, 16, -96);
  const earthHalo = new THREE.Mesh(
    new THREE.SphereGeometry(25.3, 36, 28),
    new THREE.MeshBasicMaterial({ color: theme.earthTint, transparent: true, opacity: 0.22, side: THREE.BackSide, fog: false })
  );
  horizonEarth.add(earthHalo);
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(30, 0.38, 10, 80),
    new THREE.MeshBasicMaterial({ color: theme.crystalColor, transparent: true, opacity: 0.55, fog: false })
  );
  orbitalRing.rotation.x = Math.PI * 0.38;
  orbitalRing.rotation.y = 0.25;
  horizonEarth.add(orbitalRing);
  envGroup.add(horizonEarth);

  scene.add(envGroup);
  return { envGroup, arenaRadius, obstacles, horizonEarth, orbitalRing };
}
