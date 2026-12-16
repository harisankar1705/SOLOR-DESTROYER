import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WEAPONS } from './weapons.js';
import { buildHeroModel, buildEnemyModel, buildArenaEnvironment } from './models.js';
import { createSoftParticleTexture, createToxicPoolTexture } from './textures.js';
import { sound } from './audio.js';

export class EarthArenaGame {
  constructor(callbacks) {
    this.callbacks = callbacks; // { onHudUpdate, onPraise, onGameOver, onSaveProgress, onOpenArmory }
    this.canvas = document.getElementById('game-canvas');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas ? this.radarCanvas.getContext('2d') : null;
    this.dmgLayer = document.getElementById('floating-dmg-layer');
    this.vignetteFx = document.getElementById('screen-vignette-fx');
    this.crosshair = document.getElementById('crosshair');
    this.hitMarker = document.getElementById('ch-hit');
    this.killFeed = document.getElementById('kill-feed');

    this.renderer = null;
    this.composer = null;
    this.scene = null;
    this.camera = null;

    this.running = false;
    this.paused = false;
    this.animFrameId = null;

    this.keys = new Set();
    this.mouseDown = false;
    this.mouseNDC = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
    this.aimPoint = new THREE.Vector3(0, 1, -5);

    this.camDist = 19;
    this.camShake = 0;

    this.softTex = null;
    this.poolTex = null;
    this.boundEvents = false;
    this.lastTime = 0;
  }

  initRenderer() {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.2, 260);

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.52,
      0.42,
      0.78
    );
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    this.softTex = createSoftParticleTexture();
    this.poolTex = createToxicPoolTexture();

    this.bindInput();
  }

  bindInput() {
    if (this.boundEvents) return;
    this.boundEvents = true;

    window.addEventListener('resize', () => {
      if (!this.renderer) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.running) return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'Digit1') this.selectWeapon(0);
      else if (code === 'Digit2') this.selectWeapon(1);
      else if (code === 'Digit3') this.selectWeapon(2);
      else if (code === 'Digit4') this.selectWeapon(3);
      else if (code === 'Digit5') this.selectWeapon(4);
      else if (code === 'Space' || code === 'ShiftLeft') {
        if (!this.paused) this.tryDash();
      } else if (code === 'KeyQ') {
        if (!this.paused) this.tryHeal();
      } else if (code === 'KeyR') {
        if (!this.paused) this.tryUltimate();
      } else if (code === 'KeyB') {
        this.callbacks.onOpenArmory?.();
      } else if (code === 'KeyC') {
        this.callbacks.onPraise?.('manual', { force: true });
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (this.crosshair) {
        this.crosshair.style.left = `${e.clientX}px`;
        this.crosshair.style.top = `${e.clientY}px`;
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.running || this.paused) return;
      sound.ensureCtx();
      if (e.button === 0) this.mouseDown = true;
      else if (e.button === 2) this.fireWeapon(1, true); // Quick Blight Flask on Right Click
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.running) return;
      this.camDist = Math.max(12, Math.min(28, this.camDist + Math.sign(e.deltaY) * 1.4));
    }, { passive: true });
  }

  start(sector, userProfile) {
    this.initRenderer();
    this.stop();

    this.sector = sector;
    this.user = userProfile;
    this.stats = userProfile.stats;

    // Clear previous scene
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    if (this.dmgLayer) this.dmgLayer.innerHTML = '';
    if (this.killFeed) this.killFeed.innerHTML = '';

    this.scene.background = new THREE.Color(sector.theme.skyTop);
    this.scene.fog = new THREE.FogExp2(sector.theme.skyFog, 0.011);

    // Rich Lighting
    this.scene.add(new THREE.HemisphereLight(sector.theme.sunColor, 0x0b1624, 1.05));
    const sun = new THREE.DirectionalLight(sector.theme.sunColor, 2.15);
    sun.position.set(18, 32, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    const d = 38;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(sector.theme.crystalColor, 1.1);
    rimLight.position.set(-20, 12, -24);
    this.scene.add(rimLight);

    // Build Arena
    this.env = buildArenaEnvironment(this.scene, sector);

    // Build Hero
    this.heroModel = buildHeroModel();
    this.scene.add(this.heroModel.root);

    this.hero = {
      x: 0,
      z: 6,
      vx: 0,
      vz: 0,
      hp: 100,
      maxHp: 100,
      shield: 60,
      maxShield: 60,
      shieldDelay: 0,
      speed: 10.6,
      dashCharge: 100,
      dashTimer: 0,
      invuln: 0,
      healCd: 0,
      ultCharge: 25,
      activeWeapon: 0,
      fireCd: 0,
      flaskQuickCd: 0,
      walkPhase: 0,
      recoil: 0,
    };
    this.heroModel.setWeapon(0, WEAPONS[0].hex);

    // Hero local light
    this.heroLight = new THREE.PointLight(0x20f5a6, 2.0, 11);
    this.heroLight.position.set(0, 2.4, 0);
    this.heroModel.root.add(this.heroLight);

    // Contagion Beam Group
    this.beamGroup = new THREE.Group();
    this.scene.add(this.beamGroup);

    // Game collections
    this.enemies = [];
    this.projectiles = [];
    this.enemyBullets = [];
    this.acidPools = [];
    this.particles = [];
    this.pickups = [];
    this.orbitalBeams = [];

    // Run session counters
    this.score = 0;
    this.wave = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.runKills = 0;
    this.runPoisonKills = 0;
    this.firstPoisonPraised = false;
    this.streak5Praised = false;
    this.streak12Praised = false;
    this.wavePending = false;
    this.waveEnemiesToSpawn = 0;
    this.spawnTimer = 0;

    this.spawnWave(1);

    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.callbacks.onPraise?.('drop', { force: true, duration: 4200 });
    this.pushKillFeed(`Deployed to ${sector.name}`, '#20f5a6');
    this.emitHud();
    this.loop(this.lastTime);
  }

  stop() {
    this.running = false;
    this.mouseDown = false;
    this.keys.clear();
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  setPaused(val) {
    this.paused = val;
    if (!val) this.lastTime = performance.now();
  }

  selectWeapon(index) {
    if (!this.hero || index < 0 || index >= WEAPONS.length) return;
    this.hero.activeWeapon = index;
    const w = WEAPONS[index];
    this.heroModel.setWeapon(index, w.hex);
    this.heroLight.color.setHex(w.hex);
    sound.playClick();
    this.emitHud();
  }

  getWeaponMult(key) {
    const tier = this.stats.weaponLevels?.[key] || 1;
    const factionBonus =
      (this.stats.faction === 'venom' && (key === 'venom' || key === 'serpent')) ? 1.2 :
      (this.stats.faction === 'plague' && (key === 'blight' || key === 'contagion')) ? 1.2 :
      (this.stats.faction === 'solar' && key === 'solar') ? 1.2 : 1.0;
    return (1 + (tier - 1) * 0.25) * factionBonus;
  }

  spawnWave(waveNum) {
    this.wave = waveNum;
    this.wavePending = false;
    const isBossWave = waveNum % 3 === 0;
    this.waveEnemiesToSpawn = 7 + waveNum * 3;
    this.spawnTimer = 0.25;

    if (isBossWave) {
      this.spawnEnemy('boss');
      this.pushKillFeed(`⚠ APEX BIO-LEVIATHAN DETECTED!`, '#ff4d6d');
    } else {
      this.pushKillFeed(`Wave ${waveNum} incoming!`, '#2dd4ff');
    }
  }

  spawnEnemy(forceType = null) {
    const angle = Math.random() * Math.PI * 2;
    const dist = this.env.arenaRadius - 3.5;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    let type = forceType;
    if (!type) {
      const r = Math.random();
      if (this.wave >= 3 && r > 0.78) type = 'juggernaut';
      else if (this.wave >= 2 && r > 0.56) type = 'shrieker';
      else if (r > 0.34) type = 'stalker';
      else type = 'skitter';
    }

    const { root, parts } = buildEnemyModel(type);
    root.position.set(x, 0, z);
    this.scene.add(root);

    const hpMult = (1 + (this.wave - 1) * 0.16) * this.sector.theme.enemyHpMult;
    const cfg = {
      skitter: { hp: 52, speed: 5.8, dmg: 10, score: 65, credits: 12 },
      stalker: { hp: 85, speed: 6.4, dmg: 14, score: 95, credits: 18 },
      shrieker: { hp: 72, speed: 4.5, dmg: 12, score: 110, credits: 22 },
      juggernaut: { hp: 220, speed: 3.3, dmg: 22, score: 190, credits: 36 },
      boss: { hp: 920 + this.wave * 180, speed: 3.4, dmg: 28, score: 850, credits: 180 },
    }[type];

    this.enemies.push({
      type,
      root,
      parts,
      x,
      z,
      vx: 0,
      vz: 0,
      hp: Math.round(cfg.hp * hpMult),
      maxHp: Math.round(cfg.hp * hpMult),
      speed: cfg.speed,
      dmg: cfg.dmg,
      score: cfg.score,
      credits: cfg.credits,
      poisonStacks: 0,
      poisonDps: 0,
      poisonTimer: 0,
      poisonTickAcc: 0,
      acidArmorBreak: 0,
      attackCd: 0.9,
      hitFlash: 0,
      phase: Math.random() * 6.28,
    });
  }

  tryDash() {
    if (this.hero.dashCharge < 40 || this.hero.dashTimer > 0) return;
    this.hero.dashCharge -= 40;
    this.hero.dashTimer = 0.22;
    this.hero.invuln = 0.34;
    sound.playDash();
    this.spawnBurst(this.hero.x, 1.0, this.hero.z, 0x2dd4ff, 12, 4.5);
  }

  tryHeal() {
    if (this.hero.healCd > 0) return;
    this.hero.healCd = 14;
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 42);
    this.hero.shield = Math.min(this.hero.maxShield, this.hero.shield + 28);
    sound.playHeal();
    this.spawnFloatingText(this.hero.x, 2.2, this.hero.z, '+42 NANO-HEAL', 'heal');
    this.spawnBurst(this.hero.x, 1.1, this.hero.z, 0x34f5c5, 16, 4);
  }

  tryUltimate() {
    if (this.hero.ultCharge < 100) return;
    this.hero.ultCharge = 0;
    sound.playUltimate();
    this.camShake = 0.55;
    this.flashVignette('surge');
    this.callbacks.onPraise?.('ultimate', { priority: true, duration: 3800 });

    const targets = this.enemies.slice(0, 7);
    const strikes = [];
    for (let i = 0; i < 7; i++) {
      const t = targets[i];
      const sx = t ? t.x : this.aimPoint.x + (Math.random() - 0.5) * 14;
      const sz = t ? t.z : this.aimPoint.z + (Math.random() - 0.5) * 14;
      strikes.push({ x: sx, z: sz });
    }

    for (const st of strikes) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.1, 28, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x9eff3b, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      col.position.set(st.x, 14, st.z);
      this.scene.add(col);
      this.orbitalBeams.push({ mesh: col, life: 0.7 });

      this.createAcidPool(st.x, st.z, 3.6, 5.0, 26);
      for (const en of this.enemies) {
        const d = Math.hypot(en.x - st.x, en.z - st.z);
        if (d < 5.5) {
          this.damageEnemy(en, 155, { poisonStacks: 4, poisonDps: 22, type: 'combo' });
        }
      }
    }
  }

  fireWeapon(weaponIdx, isQuickFlask = false) {
    if (isQuickFlask && this.hero.flaskQuickCd > 0) return;
    if (!isQuickFlask && this.hero.fireCd > 0) return;

    const w = WEAPONS[weaponIdx];
    const mult = this.getWeaponMult(w.key);
    const dirX = this.aimPoint.x - this.hero.x;
    const dirZ = this.aimPoint.z - this.hero.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;

    if (isQuickFlask) {
      this.hero.flaskQuickCd = 1.6;
    } else {
      this.hero.fireCd = w.cooldown;
    }
    this.hero.recoil = 0.25;
    if (this.crosshair) {
      this.crosshair.classList.add('firing');
      setTimeout(() => this.crosshair?.classList.remove('firing'), 80);
    }

    sound.playWeapon(weaponIdx);

    const muzzleX = this.hero.x + nx * 0.9;
    const muzzleZ = this.hero.z + nz * 0.9;

    if (weaponIdx === 0) {
      // Venom Fang Dart
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.78, 6),
        new THREE.MeshStandardMaterial({ color: 0x20f5a6, emissive: 0x20f5a6, emissiveIntensity: 3.0 })
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = -Math.atan2(nx, nz);
      mesh.position.set(muzzleX, 1.25, muzzleZ);
      this.scene.add(mesh);
      this.projectiles.push({
        kind: 'dart',
        mesh,
        x: muzzleX,
        y: 1.25,
        z: muzzleZ,
        vx: nx * 36,
        vy: 0,
        vz: nz * 36,
        life: 1.4,
        dmg: Math.round(w.baseDamage * mult),
        poisonStacks: w.poisonStacks,
        poisonDps: Math.round(w.poisonDps * mult),
        color: 0x20f5a6,
      });
    } else if (weaponIdx === 1) {
      // Blight Flask Lobbed Vial
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x9eff3b, emissive: 0x76ff03, emissiveIntensity: 2.8 })
      );
      mesh.position.set(muzzleX, 1.4, muzzleZ);
      this.scene.add(mesh);

      const targetDist = Math.min(20, Math.max(4, len));
      const flightTime = 0.48;
      const g = 28;
      this.projectiles.push({
        kind: 'flask',
        mesh,
        x: muzzleX,
        y: 1.4,
        z: muzzleZ,
        vx: (nx * targetDist) / flightTime,
        vy: (0.5 * g * flightTime) - (1.4 / flightTime),
        vz: (nz * targetDist) / flightTime,
        gravity: g,
        life: 1.6,
        dmg: Math.round(w.baseDamage * mult),
        poisonStacks: w.poisonStacks,
        poisonDps: Math.round(w.poisonDps * mult),
        radius: 4.0 + (this.stats.faction === 'plague' ? 0.8 : 0),
        color: 0x9eff3b,
      });
    } else if (weaponIdx === 2) {
      // Contagion Chaining Beam
      this.fireContagionBeam(muzzleX, muzzleZ, nx, nz, Math.round(w.baseDamage * mult), Math.round(w.poisonDps * mult));
    } else if (weaponIdx === 3) {
      // Solar Igniter Cannonball (triggers TOXIC IGNITION on poisoned enemies!)
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xffcb47, emissive: 0xff9800, emissiveIntensity: 3.4 })
      );
      mesh.position.set(muzzleX, 1.25, muzzleZ);
      this.scene.add(mesh);
      this.projectiles.push({
        kind: 'solar',
        mesh,
        x: muzzleX,
        y: 1.25,
        z: muzzleZ,
        vx: nx * 27,
        vy: 0,
        vz: nz * 27,
        life: 1.5,
        dmg: Math.round(w.baseDamage * mult),
        color: 0xffcb47,
      });
      this.camShake = Math.max(this.camShake, 0.14);
    } else if (weaponIdx === 4) {
      // Serpent Crescent Blade Wave
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(1.65, 0.16, 6, 18, Math.PI * 0.85),
        new THREE.MeshStandardMaterial({ color: 0x2dd4ff, emissive: 0x20f5a6, emissiveIntensity: 2.8 })
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = Math.atan2(nx, nz) - Math.PI * 0.92;
      mesh.position.set(muzzleX, 1.15, muzzleZ);
      this.scene.add(mesh);
      this.projectiles.push({
        kind: 'crescent',
        mesh,
        x: muzzleX,
        y: 1.15,
        z: muzzleZ,
        vx: nx * 24,
        vy: 0,
        vz: nz * 24,
        life: 0.65,
        dmg: Math.round(w.baseDamage * mult),
        poisonStacks: w.poisonStacks,
        poisonDps: Math.round(w.poisonDps * mult),
        hitSet: new Set(),
        color: 0x2dd4ff,
      });
    }
  }

  fireContagionBeam(mx, mz, nx, nz, dmg, poisonDps) {
    // Find best enemy near aim ray within 22m
    let primary = null;
    let bestScore = Infinity;
    for (const en of this.enemies) {
      const dx = en.x - mx;
      const dz = en.z - mz;
      const proj = dx * nx + dz * nz;
      if (proj < 0 || proj > 22) continue;
      const perp = Math.abs(dx * -nz + dz * nx);
      if (perp < 3.4 && perp + proj * 0.12 < bestScore) {
        bestScore = perp + proj * 0.12;
        primary = en;
      }
    }

    const chainPts = [new THREE.Vector3(mx, 1.28, mz)];
    if (!primary) {
      chainPts.push(new THREE.Vector3(mx + nx * 16, 1.15, mz + nz * 16));
    } else {
      const hitList = [primary];
      chainPts.push(new THREE.Vector3(primary.x, 1.2, primary.z));
      this.damageEnemy(primary, dmg, { poisonStacks: 1, poisonDps, type: 'crit' });

      // Chain to up to 2 nearby enemies
      let prev = primary;
      for (let c = 0; c < 2; c++) {
        let nextEn = null;
        let minD = 9.5;
        for (const cand of this.enemies) {
          if (hitList.includes(cand) || cand.hp <= 0) continue;
          const d = Math.hypot(cand.x - prev.x, cand.z - prev.z);
          if (d < minD) { minD = d; nextEn = cand; }
        }
        if (!nextEn) break;
        hitList.push(nextEn);
        chainPts.push(new THREE.Vector3(nextEn.x, 1.2, nextEn.z));
        this.damageEnemy(nextEn, Math.round(dmg * 0.85), { poisonStacks: 1, poisonDps, type: 'poison' });
        prev = nextEn;
      }
    }

    for (let i = 0; i < chainPts.length - 1; i++) {
      this.spawnBeamSegment(chainPts[i], chainPts[i + 1], i === 0 ? 0xc06bff : 0x7bff4d);
    }
  }

  spawnBeamSegment(a, b, color) {
    const dist = a.distanceTo(b);
    if (dist < 0.1) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, dist, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const grp = this.beamGroup;
    grp.add(mesh);
    setTimeout(() => grp.remove(mesh), 85);
  }

  createAcidPool(x, z, radius = 3.8, duration = 5.5, dps = 20) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 28),
      new THREE.MeshBasicMaterial({
        map: this.poolTex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.05, z);
    this.scene.add(mesh);

    this.acidPools.push({
      mesh,
      x,
      z,
      radius,
      life: duration,
      maxLife: duration,
      dps: Math.round(dps * this.sector.theme.toxinBonus),
      tickAcc: 0,
      gasAcc: 0,
    });
  }

  damageEnemy(en, amount, opts = {}) {
    if (!en || en.hp <= 0) return;

    const armorBreakMult = en.acidArmorBreak > 0 ? 1.35 : 1.0;
    const finalDmg = Math.round(amount * armorBreakMult);
    en.hp -= finalDmg;
    en.hitFlash = 0.12;

    if (opts.poisonStacks) {
      en.poisonStacks = Math.min(6, en.poisonStacks + opts.poisonStacks);
      en.poisonDps = Math.max(en.poisonDps, (opts.poisonDps || 12) * this.sector.theme.toxinBonus);
      en.poisonTimer = 4.5;
    }

    if (this.hitMarker) {
      this.hitMarker.classList.add('flash');
      setTimeout(() => this.hitMarker?.classList.remove('flash'), 95);
    }

    if (opts.type !== 'poison' || Math.random() < 0.5) {
      this.spawnFloatingText(en.x, en.parts.height + 0.3, en.z, `-${finalDmg}`, opts.type || 'normal');
    }

    // Charge Ultimate slightly on damage
    this.hero.ultCharge = Math.min(100, this.hero.ultCharge + (opts.type === 'combo' ? 5 : 1.5));

    if (en.hp <= 0) {
      this.onEnemyKilled(en, en.poisonStacks > 0 || opts.type === 'poison');
    } else if (opts.type !== 'poison') {
      sound.playHit();
    }
  }

  onEnemyKilled(en, wasPoisoned) {
    this.scene.remove(en.root);
    const idx = this.enemies.indexOf(en);
    if (idx !== -1) this.enemies.splice(idx, 1);

    sound.playKill();
    this.spawnBurst(en.x, 1.0, en.z, wasPoisoned ? 0x7bff4d : 0x2dd4ff, 16, 6.5);

    this.combo += 1;
    this.comboTimer = 4.2;
    this.runKills += 1;
    if (wasPoisoned) this.runPoisonKills += 1;

    const comboMult = 1 + Math.min(2.0, this.combo * 0.08);
    const pts = Math.round(en.score * comboMult);
    this.score += pts;
    this.stats.credits = (this.stats.credits || 0) + en.credits;
    this.stats.totalKills = (this.stats.totalKills || 0) + 1;
    if (wasPoisoned) this.stats.poisonKills = (this.stats.poisonKills || 0) + 1;
    this.stats.comboBest = Math.max(this.stats.comboBest || 0, this.combo);
    this.stats.xp = (this.stats.xp || 0) + Math.round(en.score * 0.35);

    while (this.stats.xp >= this.stats.level * 300) {
      this.stats.xp -= this.stats.level * 300;
      this.stats.level += 1;
      this.pushKillFeed(`★ LEVEL UP! Operator Rank ${this.stats.level}`, '#ffcb47');
    }

    this.hero.ultCharge = Math.min(100, this.hero.ultCharge + 7);

    // Drop pickup orb occasionally
    if (Math.random() < 0.36 || en.type === 'boss') {
      const kind = Math.random() < 0.45 ? 'heal' : 'credit';
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
          color: kind === 'heal' ? 0x34f5c5 : 0xffcb47,
          emissive: kind === 'heal' ? 0x10b981 : 0xf59e0b,
          emissiveIntensity: 2.5,
        })
      );
      orb.position.set(en.x, 0.8, en.z);
      this.scene.add(orb);
      this.pickups.push({ mesh: orb, x: en.x, z: en.z, kind, life: 12 });
    }

    // Commander Lyra Praise Triggers!
    if (en.type === 'boss') {
      this.stats.credits += 120;
      this.pushKillFeed(`☠ APEX LEVIATHAN SLAIN! +120 Credits`, '#ffcb47');
      this.callbacks.onPraise?.('bossKill', { priority: true, bonusText: '+120 BONUS CREDITS', duration: 4800 });
    } else if (wasPoisoned && !this.firstPoisonPraised) {
      this.firstPoisonPraised = true;
      this.callbacks.onPraise?.('poisonFirst', { priority: true, bonusText: 'POISON MASTERY +25', duration: 4000 });
      this.stats.credits += 25;
    } else if (this.combo >= 12 && !this.streak12Praised) {
      this.streak12Praised = true;
      this.stats.credits += 60;
      this.callbacks.onPraise?.('streak12', { priority: true, bonusText: '+60 STREAK BONUS', duration: 4400 });
    } else if (this.combo >= 5 && !this.streak5Praised) {
      this.streak5Praised = true;
      this.stats.credits += 30;
      this.callbacks.onPraise?.('streak5', { bonusText: '+30 STREAK BONUS', duration: 3800 });
    }

    this.callbacks.onSaveProgress?.({
      bestScore: Math.max(this.stats.bestScore || 0, this.score),
      highestWave: Math.max(this.stats.highestWave || 1, this.wave),
    });
  }

  spawnBurst(x, y, z, hexColor, count = 12, speed = 5) {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.softTex,
          color: hexColor,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const scale = 0.45 + Math.random() * 0.55;
      sprite.scale.set(scale, scale, 1);
      sprite.position.set(x, y, z);
      this.scene.add(sprite);

      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        sprite,
        vx: Math.cos(a) * spd,
        vy: 1.5 + Math.random() * 3.8,
        vz: Math.sin(a) * spd,
        life: 0.42 + Math.random() * 0.35,
        maxLife: 0.75,
        grow: 1.6,
      });
    }
  }

  spawnGasCloud(x, z, color = 0x7bff4d) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.softTex,
        color,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    sprite.scale.set(1.6, 1.6, 1);
    sprite.position.set(x + (Math.random() - 0.5) * 2.2, 0.55, z + (Math.random() - 0.5) * 2.2);
    this.scene.add(sprite);
    this.particles.push({
      sprite,
      vx: (Math.random() - 0.5) * 0.8,
      vy: 1.1 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 0.8,
      life: 0.95,
      maxLife: 0.95,
      grow: 2.2,
    });
  }

  spawnFloatingText(x, y, z, text, kind = 'normal') {
    if (!this.dmgLayer || !this.camera) return;
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return;
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = `dmg-float ${kind}`;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.textContent = text;
    this.dmgLayer.appendChild(el);
    setTimeout(() => el.remove(), 860);
  }

  pushKillFeed(msg, color = '#cfe9ff') {
    if (!this.killFeed) return;
    const el = document.createElement('div');
    el.className = 'kf-item';
    el.style.color = color;
    el.textContent = msg;
    this.killFeed.prepend(el);
    while (this.killFeed.children.length > 3) this.killFeed.lastChild.remove();
  }

  flashVignette(cls) {
    if (!this.vignetteFx) return;
    this.vignetteFx.classList.add(cls);
    setTimeout(() => this.vignetteFx?.classList.remove(cls), 260);
  }

  loop(now) {
    if (!this.running) return;
    this.animFrameId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!this.paused) this.update(dt, now * 0.001);
    this.composer.render();
  }

  update(dt, tSec) {
    // Rotate horizon Earth
    if (this.env?.horizonEarth) {
      this.env.horizonEarth.rotation.y += dt * 0.06;
      this.env.orbitalRing.rotation.z += dt * 0.14;
    }

    // Raycast mouse aim onto ground plane
    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    this.raycaster.ray.intersectPlane(this.aimPlane, this.aimPoint);

    // Hero Movement
    const h = this.hero;
    let mx = 0, mz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    const mLen = Math.hypot(mx, mz);
    if (mLen > 0) { mx /= mLen; mz /= mLen; }

    const speedMult = h.dashTimer > 0 ? 2.85 : 1.0;
    h.x += mx * h.speed * speedMult * dt;
    h.z += mz * h.speed * speedMult * dt;

    // Dash trail
    if (h.dashTimer > 0) {
      h.dashTimer -= dt;
      if (Math.random() < 0.7) this.spawnBurst(h.x, 1.0, h.z, 0x2dd4ff, 2, 1.2);
    } else {
      h.dashCharge = Math.min(100, h.dashCharge + dt * 28);
    }

    h.invuln = Math.max(0, h.invuln - dt);
    h.healCd = Math.max(0, h.healCd - dt);
    h.fireCd = Math.max(0, h.fireCd - dt);
    h.flaskQuickCd = Math.max(0, h.flaskQuickCd - dt);
    h.recoil = Math.max(0, h.recoil - dt * 2.2);

    if (h.shieldDelay > 0) h.shieldDelay -= dt;
    else h.shield = Math.min(h.maxShield, h.shield + dt * 9);

    // Arena boundary & crystal obstacle collision
    const maxR = this.env.arenaRadius - 1.3;
    const distFromCenter = Math.hypot(h.x, h.z);
    if (distFromCenter > maxR) {
      h.x = (h.x / distFromCenter) * maxR;
      h.z = (h.z / distFromCenter) * maxR;
    }
    for (const ob of this.env.obstacles) {
      const dx = h.x - ob.x;
      const dz = h.z - ob.z;
      const d = Math.hypot(dx, dz);
      const minD = ob.r + 0.75;
      if (d < minD && d > 0.001) {
        h.x = ob.x + (dx / d) * minD;
        h.z = ob.z + (dz / d) * minD;
      }
    }

    // Face cursor & animate hero mesh
    const yaw = Math.atan2(this.aimPoint.x - h.x, this.aimPoint.z - h.z);
    this.heroModel.root.position.set(h.x, 0, h.z);
    this.heroModel.root.rotation.y = yaw;
    this.heroModel.rightArmPivot.rotation.x = -h.recoil;
    this.heroModel.core.rotation.y = tSec * 2.5;

    if (mLen > 0) {
      h.walkPhase += dt * 13;
      this.heroModel.leftLeg.rotation.x = Math.sin(h.walkPhase) * 0.55;
      this.heroModel.rightLeg.rotation.x = -Math.sin(h.walkPhase) * 0.55;
    } else {
      this.heroModel.leftLeg.rotation.x *= 0.85;
      this.heroModel.rightLeg.rotation.x *= 0.85;
    }

    // Continuous firing
    if (this.mouseDown) this.fireWeapon(h.activeWeapon, false);

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.streak5Praised = false;
        this.streak12Praised = false;
      }
    }

    // Wave spawning
    if (this.waveEnemiesToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy();
        this.waveEnemiesToSpawn--;
        this.spawnTimer = Math.max(0.45, 1.35 - this.wave * 0.08);
      }
    } else if (this.enemies.length === 0 && !this.wavePending) {
      this.wavePending = true;
      this.stats.credits += 75 + this.wave * 20;
      this.callbacks.onPraise?.('waveClear', {
        priority: true,
        bonusText: `+${75 + this.wave * 20} WAVE CLEAR CREDITS`,
        duration: 4200,
      });
      setTimeout(() => {
        if (this.running) this.spawnWave(this.wave + 1);
      }, 2400);
    }

    // Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.kind === 'flask') {
        p.vy -= p.gravity * dt;
        p.y += p.vy * dt;
        p.mesh.rotation.x += dt * 12;
        p.mesh.rotation.z += dt * 9;
        if (p.y <= 0.2) {
          sound.playFlaskShatter();
          this.createAcidPool(p.x, p.z, p.radius, 5.5, p.poisonDps);
          this.spawnBurst(p.x, 0.6, p.z, 0x9eff3b, 18, 7.2);
          for (const en of this.enemies) {
            if (Math.hypot(en.x - p.x, en.z - p.z) <= p.radius + en.parts.radius) {
              en.acidArmorBreak = 4.0;
              this.damageEnemy(en, p.dmg, { poisonStacks: p.poisonStacks, poisonDps: p.poisonDps, type: 'poison' });
            }
          }
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      } else {
        p.y += p.vy * dt;
      }

      p.mesh.position.set(p.x, p.y, p.z);

      let remove = p.life <= 0 || Math.hypot(p.x, p.z) > this.env.arenaRadius + 2;
      if (!remove && p.kind !== 'flask') {
        for (const en of [...this.enemies]) {
          const hitR = p.kind === 'crescent' ? 2.1 + en.parts.radius : 0.75 + en.parts.radius;
          if (Math.hypot(en.x - p.x, en.z - p.z) <= hitR) {
            if (p.kind === 'crescent') {
              if (p.hitSet.has(en)) continue;
              p.hitSet.add(en);
              const kDirX = (en.x - h.x) || 1;
              const kDirZ = (en.z - h.z) || 0;
              const kl = Math.hypot(kDirX, kDirZ) || 1;
              en.x += (kDirX / kl) * 2.2;
              en.z += (kDirZ / kl) * 2.2;
              this.damageEnemy(en, p.dmg, { poisonStacks: p.poisonStacks, poisonDps: p.poisonDps, type: 'crit' });
            } else if (p.kind === 'solar') {
              // TOXIC IGNITION COMBO!
              this.spawnBurst(p.x, 1.0, p.z, 0xffcb47, 20, 8.5);
              if (en.poisonStacks > 0) {
                const stacks = en.poisonStacks;
                en.poisonStacks = 0;
                sound.playToxicIgnition();
                this.camShake = Math.max(this.camShake, 0.35);
                this.spawnFloatingText(en.x, en.parts.height + 1.1, en.z, `☠ TOXIC IGNITION!`, 'combo');
                this.spawnBurst(en.x, 1.2, en.z, 0x9eff3b, 26, 10.5);
                this.pushKillFeed(`✦ TOXIC IGNITION COMBO (${stacks} stacks)!`, '#ffcb47');
                this.callbacks.onPraise?.('ignition', { priority: true, bonusText: 'TOXIC IGNITION!', duration: 4000 });
                for (const splashEn of [...this.enemies]) {
                  if (Math.hypot(splashEn.x - en.x, splashEn.z - en.z) <= 5.5) {
                    this.damageEnemy(splashEn, p.dmg + stacks * 38, { poisonStacks: 2, poisonDps: 14, type: 'combo' });
                  }
                }
              } else {
                this.damageEnemy(en, p.dmg, { type: 'normal' });
              }
              remove = true;
              break;
            } else {
              this.damageEnemy(en, p.dmg, { poisonStacks: p.poisonStacks, poisonDps: p.poisonDps, type: 'poison' });
              this.spawnBurst(p.x, 1.0, p.z, p.color, 6, 3.5);
              remove = true;
              break;
            }
          }
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Acid Pools & Volumetric Gas
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const pool = this.acidPools[i];
      pool.life -= dt;
      pool.tickAcc += dt;
      pool.gasAcc += dt;
      pool.mesh.rotation.z += dt * 0.45;
      pool.mesh.material.opacity = Math.min(0.84, (pool.life / pool.maxLife) * 1.15);

      if (pool.gasAcc >= 0.14) {
        pool.gasAcc = 0;
        this.spawnGasCloud(pool.x, pool.z, Math.random() > 0.3 ? 0x7bff4d : 0xc06bff);
      }

      if (pool.tickAcc >= 0.45) {
        pool.tickAcc = 0;
        for (const en of [...this.enemies]) {
          if (Math.hypot(en.x - pool.x, en.z - pool.z) <= pool.radius + en.parts.radius * 0.6) {
            en.acidArmorBreak = 2.0;
            this.damageEnemy(en, Math.round(pool.dps * 0.45), { poisonStacks: 1, poisonDps: pool.dps, type: 'poison' });
          }
        }
      }

      if (pool.life <= 0) {
        this.scene.remove(pool.mesh);
        this.acidPools.splice(i, 1);
      }
    }

    // Update Enemies & Poison DoT
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.phase += dt * 5;
      en.acidArmorBreak = Math.max(0, en.acidArmorBreak - dt);

      // Poison DoT ticks
      if (en.poisonStacks > 0 && en.poisonTimer > 0) {
        en.poisonTimer -= dt;
        en.poisonTickAcc += dt;
        en.parts.poisonRing.material.opacity = 0.55 + Math.sin(tSec * 8) * 0.25;
        if (Math.random() < 0.15) this.spawnGasCloud(en.x, en.z, 0x39ff6d);
        if (en.poisonTickAcc >= 0.5) {
          en.poisonTickAcc = 0;
          sound.playPoisonTick();
          const tickDmg = Math.round(en.poisonDps * (0.65 + en.poisonStacks * 0.28));
          this.damageEnemy(en, tickDmg, { type: 'poison' });
          if (en.hp <= 0) continue;
        }
      } else {
        en.poisonStacks = 0;
        en.parts.poisonRing.material.opacity = 0;
      }

      // Hit flash feedback
      if (en.hitFlash > 0) {
        en.hitFlash -= dt;
        en.parts.bodyMat.emissive.setHex(0xffffff);
        en.parts.bodyMat.emissiveIntensity = 0.65;
      } else if (en.poisonStacks > 0) {
        en.parts.bodyMat.emissive.setHex(0x20f566);
        en.parts.bodyMat.emissiveIntensity = 0.28;
      } else {
        en.parts.bodyMat.emissive.setHex(0x000000);
        en.parts.bodyMat.emissiveIntensity = 0;
      }

      // Move toward hero
      const dx = h.x - en.x;
      const dz = h.z - en.z;
      const dist = Math.hypot(dx, dz) || 1;
      const slowMult = en.poisonStacks > 0 ? 0.72 : 1.0;

      if (en.type === 'shrieker' && dist < 12) {
        // Hover strafe & shoot
        en.x += (-dz / dist) * en.speed * 0.55 * dt;
        en.z += (dx / dist) * en.speed * 0.55 * dt;
      } else if (dist > en.parts.radius + 0.65) {
        en.x += (dx / dist) * en.speed * slowMult * dt;
        en.z += (dz / dist) * en.speed * slowMult * dt;
      }

      en.root.position.set(en.x, 0, en.z);
      en.root.rotation.y = Math.atan2(dx, dz);

      if (en.parts.legs) {
        en.parts.legs.forEach((leg, idx) => {
          leg.rotation.x = Math.sin(en.phase + idx * 1.5) * 0.45;
        });
      }
      if (en.parts.wingL) {
        en.parts.wingL.rotation.z = Math.sin(en.phase * 1.6) * 0.35;
        en.parts.wingR.rotation.z = -Math.sin(en.phase * 1.6) * 0.35;
      }
      if (en.parts.halo) {
        en.parts.halo.rotation.z += dt * 1.8;
      }

      // Enemy Attacks
      en.attackCd -= dt;
      if ((en.type === 'shrieker' || en.type === 'boss') && dist < 24 && en.attackCd <= 0) {
        en.attackCd = en.type === 'boss' ? 1.45 : 2.1;
        const count = en.type === 'boss' ? 5 : 1;
        const baseAng = Math.atan2(dx, dz);
        for (let b = 0; b < count; b++) {
          const ang = baseAng + (b - (count - 1) / 2) * 0.24;
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.26, 8, 8),
            new THREE.MeshBasicMaterial({ color: en.type === 'boss' ? 0xff2e63 : 0x38bdf8 })
          );
          orb.position.set(en.x, 1.35, en.z);
          this.scene.add(orb);
          this.enemyBullets.push({
            mesh: orb,
            x: en.x,
            z: en.z,
            vx: Math.sin(ang) * 14,
            vz: Math.cos(ang) * 14,
            dmg: en.dmg,
            life: 2.6,
          });
        }
      } else if (dist <= en.parts.radius + 1.05 && en.attackCd <= 0) {
        en.attackCd = 0.95;
        this.damageHero(en.dmg);
      }
    }

    // Enemy Bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, 1.25, b.z);
      if (Math.hypot(b.x - h.x, b.z - h.z) < 0.9) {
        this.damageHero(b.dmg);
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
      } else if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
      }
    }

    // Pickups magnet & collect
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.mesh.rotation.y += dt * 3;
      pk.mesh.position.y = 0.7 + Math.sin(tSec * 4 + i) * 0.2;
      const d = Math.hypot(h.x - pk.x, h.z - pk.z);
      if (d < 6.5) {
        pk.x += ((h.x - pk.x) / (d || 1)) * 12 * dt;
        pk.z += ((h.z - pk.z) / (d || 1)) * 12 * dt;
        pk.mesh.position.x = pk.x;
        pk.mesh.position.z = pk.z;
      }
      if (d < 1.35) {
        if (pk.kind === 'heal') {
          h.hp = Math.min(h.maxHp, h.hp + 20);
          sound.playHeal();
          this.spawnFloatingText(h.x, 2.0, h.z, '+20 HP', 'heal');
        } else {
          this.stats.credits += 35;
          h.ultCharge = Math.min(100, h.ultCharge + 12);
          sound.playClick();
          this.spawnFloatingText(h.x, 2.0, h.z, '+35 CREDITS', 'combo');
        }
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // Orbital Beams fade
    for (let i = this.orbitalBeams.length - 1; i >= 0; i--) {
      const ob = this.orbitalBeams[i];
      ob.life -= dt;
      ob.mesh.material.opacity = Math.max(0, ob.life * 1.1);
      ob.mesh.scale.x = 1 + (0.7 - ob.life) * 0.9;
      ob.mesh.scale.z = ob.mesh.scale.x;
      if (ob.life <= 0) {
        this.scene.remove(ob.mesh);
        this.orbitalBeams.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.sprite.position.x += pt.vx * dt;
      pt.sprite.position.y += pt.vy * dt;
      pt.sprite.position.z += pt.vz * dt;
      pt.sprite.scale.multiplyScalar(1 + pt.grow * dt);
      pt.sprite.material.opacity = Math.max(0, (pt.life / pt.maxLife) * 0.85);
      if (pt.life <= 0) {
        this.scene.remove(pt.sprite);
        this.particles.splice(i, 1);
      }
    }

    // Smooth Elevated 3rd-Person Camera Follow + Micro-Shake
    this.camShake = Math.max(0, this.camShake - dt * 1.8);
    const sx = (Math.random() - 0.5) * this.camShake;
    const sy = (Math.random() - 0.5) * this.camShake;
    const desiredCamPos = new THREE.Vector3(h.x + sx, this.camDist * 0.72 + sy, h.z + this.camDist * 0.78);
    this.camera.position.lerp(desiredCamPos, 0.14);
    this.camera.lookAt(h.x, 1.0, h.z - 2.2);

    this.drawRadar(yaw);
    this.emitHud();
  }

  damageHero(amount) {
    const h = this.hero;
    if (h.invuln > 0) return;
    h.invuln = 0.25;
    h.shieldDelay = 3.2;
    this.camShake = 0.35;
    sound.playHurt();
    this.flashVignette('hurt');

    let rem = amount;
    if (h.shield > 0) {
      const absorb = Math.min(h.shield, rem);
      h.shield -= absorb;
      rem -= absorb;
    }
    if (rem > 0) h.hp = Math.max(0, h.hp - rem);

    if (h.hp <= 0) {
      this.stop();
      this.callbacks.onSaveProgress?.({
        bestScore: Math.max(this.stats.bestScore || 0, this.score),
        highestWave: Math.max(this.stats.highestWave || 1, this.wave),
      });
      this.callbacks.onGameOver?.({
        score: this.score,
        wave: this.wave,
        poisonKills: this.runPoisonKills,
        comboBest: this.stats.comboBest || 0,
      });
    }
  }

  drawRadar(yaw) {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const w = 118, r = 54, cx = 59, cy = 59;
    ctx.clearRect(0, 0, w, w);

    // Grid rings
    ctx.strokeStyle = 'rgba(32, 245, 166, 0.25)';
    ctx.lineWidth = 1;
    [18, 36, 52].forEach((rad) => {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    });

    const scale = r / this.env.arenaRadius;

    // Acid pools
    for (const pool of this.acidPools) {
      ctx.fillStyle = 'rgba(158, 255, 59, 0.45)';
      ctx.beginPath();
      ctx.arc(cx + pool.x * scale, cy + pool.z * scale, Math.max(3, pool.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const en of this.enemies) {
      ctx.fillStyle = en.type === 'boss' ? '#ff2e63' : en.poisonStacks > 0 ? '#7bff4d' : '#ff6b81';
      ctx.beginPath();
      ctx.arc(cx + en.x * scale, cy + en.z * scale, en.type === 'boss' ? 4.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hero dot & aim cone
    const hx = cx + this.hero.x * scale;
    const hz = cy + this.hero.z * scale;
    ctx.fillStyle = '#2dd4ff';
    ctx.beginPath();
    ctx.arc(hx, hz, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(45, 212, 255, 0.7)';
    ctx.beginPath();
    ctx.moveTo(hx, hz);
    ctx.lineTo(hx + Math.sin(yaw) * 14, hz + Math.cos(yaw) * 14);
    ctx.stroke();
  }

  emitHud() {
    const boss = this.enemies.find((e) => e.type === 'boss');
    this.callbacks.onHudUpdate?.({
      hero: this.hero,
      score: this.score,
      wave: this.wave,
      enemiesLeft: this.enemies.length + this.waveEnemiesToSpawn,
      combo: this.combo,
      boss: boss ? { hp: boss.hp, maxHp: boss.maxHp } : null,
      stats: this.stats,
    });
  }
}
