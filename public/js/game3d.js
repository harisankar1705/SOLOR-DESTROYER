import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WEAPONS, computePartModifiers, normalizeHudSettings, normalizeKeybinds } from './weapons.js?v=6';
import { buildHeroModel, buildEnemyModel, buildArenaEnvironment, buildFirstPersonViewmodel, pickBossArchetype } from './models.js?v=6';
import { getActiveCampaignStage, getNextStageAfter, getClueForClearedLevel, TOTAL_CAMPAIGN_LEVELS } from './clues.js?v=6';
import { createSoftParticleTexture, createToxicPoolTexture } from './textures.js?v=6';
import { sound } from './audio.js?v=6';

export class EarthArenaGame {
  constructor(callbacks) {
    this.callbacks = callbacks; // { onHudUpdate, onPraise, onGameOver, onSaveProgress, onOpenArmory, onOpenSettings, onCameraModeChange }
    this.canvas = document.getElementById('game-canvas');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas ? this.radarCanvas.getContext('2d') : null;
    this.dmgLayer = document.getElementById('floating-dmg-layer');
    this.vignetteFx = document.getElementById('screen-vignette-fx');
    this.crosshair = document.getElementById('crosshair');
    this.hitMarker = document.getElementById('ch-hit');
    this.killFeed = document.getElementById('kill-feed');
    this.lockHint = document.getElementById('pointer-lock-hint');
    this.adsOverlay = document.getElementById('ads-scope-fx');

    this.renderer = null;
    this.composer = null;
    this.scene = null;
    this.camera = null;

    this.running = false;
    this.paused = false;
    this.animFrameId = null;

    this.keys = new Set();
    this.mouseDown = false;
    this.adsDown = false;
    this.adsAlpha = 0;
    this.pointerLocked = false;
    this.mouseNDC = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
    this.aimPoint = new THREE.Vector3(0, 1, -5);

    this.camDist = 19;
    this.camYaw = 0;
    this.camPitch = -0.06;
    this.camShake = 0;
    this.fpViewmodel = null;
    this.tracers = [];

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
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.12, 280);
    this.camera.rotation.order = 'YXZ';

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
      if (!this.running || this.paused) return;
      const code = e.code;
      this.keys.add(code);
      const kb = this.keybinds || normalizeKeybinds();

      if (code === kb.weapon1) this.selectWeapon(0);
      else if (code === kb.weapon2) this.selectWeapon(1);
      else if (code === kb.weapon3) this.selectWeapon(2);
      else if (code === kb.weapon4) this.selectWeapon(3);
      else if (code === kb.weapon5) this.selectWeapon(4);
      else if (code === kb.weapon6) this.selectWeapon(5);
      else if (code === kb.weapon7) this.selectWeapon(6);
      else if (code === kb.jump) this.tryJump();
      else if (code === kb.dash) this.tryDash();
      else if (code === kb.heal) this.tryHeal();
      else if (code === kb.ult) this.tryUltimate();
      else if (code === kb.quickFlask) this.fireWeapon(1, true);
      else if (code === kb.cameraToggle) this.cycleCameraMode();
      else if (code === kb.armory) this.callbacks.onOpenArmory?.();
      else if (code === kb.settings) this.callbacks.onOpenSettings?.();
      else if (code === kb.cheer) this.callbacks.onPraise?.('manual', { force: true });
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.syncCameraUi();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.adsDown = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.running || this.paused) return;
      const mode = this.hudCfg?.cameraMode || 'tps';
      if (mode !== 'arcade' && this.pointerLocked) {
        const sens = (this.hudCfg?.mouseSensitivity || 1.0) * (this.adsDown ? 0.62 : 1.0);
        this.camYaw -= (e.movementX || 0) * 0.0023 * sens;
        this.camPitch = Math.max(-0.78, Math.min(0.68, this.camPitch - (e.movementY || 0) * 0.0019 * sens));
        return;
      }
      if (mode === 'arcade') {
        const rect = this.canvas.getBoundingClientRect();
        this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        if (this.crosshair) {
          this.crosshair.style.left = `${e.clientX}px`;
          this.crosshair.style.top = `${e.clientY}px`;
        }
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.running || this.paused) return;
      sound.ensureCtx();
      const mode = this.hudCfg?.cameraMode || 'tps';
      if (mode !== 'arcade' && !this.pointerLocked && this.canvas.requestPointerLock) {
        try {
          const p = this.canvas.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Ignore pointer lock rejection in automated/headless runs
        }
      }
      if (e.button === 0) {
        this.mouseDown = true;
      } else if (e.button === 2) {
        if (mode === 'arcade') {
          this.fireWeapon(1, true);
        } else {
          this.adsDown = true;
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.adsDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.running || this.paused) return;
      if (this.hudCfg?.wheelSwitchesGun && this.hero) {
        const dir = Math.sign(e.deltaY);
        const nextIdx = (this.hero.activeWeapon + dir + WEAPONS.length) % WEAPONS.length;
        this.selectWeapon(nextIdx);
      } else {
        this.camDist = Math.max(12, Math.min(28, this.camDist + Math.sign(e.deltaY) * 1.4));
      }
    }, { passive: true });
  }

  start(sector, userProfile, options = {}) {
    this.initRenderer();
    this.stop();

    this.sector = sector;
    this.user = userProfile;
    this.stats = userProfile.stats;

    // Clear previous scene & GPU mirror targets
    this.env?.dispose?.();
    this.mirrorScreenTimer = 0;
    this.mirrorCubeTimer = 0;
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    if (this.dmgLayer) this.dmgLayer.innerHTML = '';
    if (this.killFeed) this.killFeed.innerHTML = '';

    this.scene.background = new THREE.Color(sector.theme.skyTop);
    this.scene.fog = new THREE.FogExp2(sector.theme.skyFog, 0.011);

    // Rich Tactical Sunlight & Sky Bounce Lighting
    this.scene.add(new THREE.HemisphereLight(sector.theme.sunColor, 0x0b1624, 1.15));
    const sun = new THREE.DirectionalLight(sector.theme.sunColor, 2.35);
    sun.position.set(18, 34, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 95;
    const d = 38;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(sector.theme.crystalColor, 1.15);
    rimLight.position.set(-20, 12, -24);
    this.scene.add(rimLight);
    if (sector.theme.crystalSecondary) {
      const rimLight2 = new THREE.DirectionalLight(sector.theme.crystalSecondary, 1.05);
      rimLight2.position.set(22, 14, 22);
      this.scene.add(rimLight2);
    }

    // Build Arena
    this.env = buildArenaEnvironment(this.scene, sector);

    // Build Hero + First-Person Weapon Viewmodel attached to Camera
    this.activeCharacterId = this.stats.characterId || 'plague';
    this.heroModel = buildHeroModel(this.activeCharacterId);
    this.scene.add(this.heroModel.root);

    this.camera.clear();
    this.fpViewmodel = buildFirstPersonViewmodel();
    this.camera.add(this.fpViewmodel.root);
    this.scene.add(this.camera);

    const mods = computePartModifiers(this.stats);
    const hudCfg = normalizeHudSettings(this.stats?.hudSettings);
    this.partMods = mods;
    this.hudCfg = hudCfg;
    this.keybinds = normalizeKeybinds(this.stats?.keybinds);

    this.camYaw = 0;
    this.camPitch = -0.06;
    this.adsDown = false;
    this.adsAlpha = 0;

    this.hero = {
      x: 0,
      y: 0,
      z: 6,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      crouchAlpha: 0,
      hp: 100 + mods.maxHpBonus,
      maxHp: 100 + mods.maxHpBonus,
      shield: 60 + mods.maxShieldBonus,
      maxShield: 60 + mods.maxShieldBonus,
      shieldDelay: 0,
      speed: 10.6 * mods.speedMult,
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
    this.heroModel.setGunParts(mods.equipped);
    this.heroModel.overheadBar.visible = Boolean(hudCfg.overheadHpBar);
    this.fpViewmodel.setWeapon(0, WEAPONS[0].hex);
    this.fpViewmodel.setGunParts(mods.equipped);
    this.syncCameraUi();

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
    this.tracers = [];
    this.telegraphs = [];
    this.hero.frostSlow = 0;

    // Run session counters
    this.score = 0;
    this.wave = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.runKills = 0;
    this.runHeadshots = 0;
    this.runPoisonKills = 0;
    this.matchStartedAt = performance.now();
    this.firstPoisonPraised = false;
    this.streak5Praised = false;
    this.streak12Praised = false;
    this.wavePending = false;
    this.waveEnemiesToSpawn = 0;
    this.spawnTimer = 0;

    const savedCampaign = Math.min(TOTAL_CAMPAIGN_LEVELS, Math.max(0, Number(this.stats.campaignLevel || 0)));
    this.activeStage = getActiveCampaignStage(savedCampaign);
    this.isSuicideMission = sector.id === 'antarctica';
    this.isCampaignSector = !this.isSuicideMission && !this.activeStage.complete && sector.id === this.activeStage.sectorId;
    this.suicideTimer = this.isSuicideMission ? 180 : 0;
    this.suicideMaxWaves = 3;

    const startLvl = this.isSuicideMission
      ? 1
      : this.isCampaignSector
        ? Math.max(this.activeStage.startWave, savedCampaign + 1)
        : (options.startLevel || 1);
    this.spawnWave(startLvl);

    this.running = true;
    this.paused = false;
    this.syncCameraUi();
    this.lastTime = performance.now();
    if (this.isSuicideMission) {
      this.callbacks.onPraise?.('drop', {
        force: true,
        priority: true,
        badge: 'SUICIDE MISSION · LAB 13',
        quote: '180 seconds until Lab 13 reactor meltdown! Shield regen is failing — destroy Subject-Zero Architect and rescue your sister & her son!',
        duration: 5400,
      });
      this.pushKillFeed('☠ SUICIDE MISSION: 180s TO RESCUE SISTER & SON!', '#ff4d6d');
    } else if (this.isCampaignSector) {
      this.callbacks.onPraise?.('drop', {
        force: true,
        duration: 4200,
        badge: `STAGE ${this.activeStage.stage}/10 · ${this.activeStage.sectorLabel}`,
      });
      this.pushKillFeed(
        `Campaign Stage ${this.activeStage.stage}/10: ${sector.name} (Waves ${this.activeStage.startWave}–${this.activeStage.endWave})`,
        sector.theme.floorAccent || '#20f5a6'
      );
    } else {
      this.callbacks.onPraise?.('drop', { force: true, duration: 4200 });
      this.pushKillFeed(
        `Patrol Drop: ${sector.name} (Campaign target: ${this.activeStage.sectorLabel})`,
        sector.theme.floorAccent || '#20f5a6'
      );
    }
    this.emitHud();
    this.loop(this.lastTime);
  }

  stop() {
    this.running = false;
    this.mouseDown = false;
    this.adsDown = false;
    this.keys.clear();
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
    if (this.lockHint) this.lockHint.classList.add('hidden');
    if (this.adsOverlay) this.adsOverlay.classList.remove('active');
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.telegraphs && this.scene) {
      for (const tg of this.telegraphs) {
        this.scene.remove(tg.outer, tg.inner);
      }
      this.telegraphs = [];
    }
  }

  setPaused(val) {
    this.paused = val;
    if (val) {
      this.mouseDown = false;
      this.adsDown = false;
      this.keys.clear();
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } else {
      this.lastTime = performance.now();
    }
    this.syncCameraUi();
  }

  cycleCameraMode() {
    const order = ['tps', 'fps', 'arcade'];
    const cur = this.hudCfg?.cameraMode || 'tps';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    if (this.stats?.hudSettings) {
      this.stats.hudSettings.cameraMode = next;
    }
    this.hudCfg = normalizeHudSettings({ ...(this.hudCfg || {}), cameraMode: next });
    if (next === 'arcade' && document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
    sound.playClick();
    this.syncCameraUi();
    this.callbacks.onCameraModeChange?.(next);
  }

  syncCameraUi() {
    const mode = this.hudCfg?.cameraMode || 'tps';
    if (this.heroModel) this.heroModel.root.visible = mode !== 'fps';
    if (this.fpViewmodel) this.fpViewmodel.root.visible = mode === 'fps';
    if (this.crosshair) {
      this.crosshair.classList.toggle('shooter-locked', mode !== 'arcade');
      if (mode !== 'arcade') {
        this.crosshair.style.left = '50%';
        this.crosshair.style.top = '50%';
      }
    }
    if (this.lockHint) {
      const showHint = this.running && !this.paused && mode !== 'arcade' && !this.pointerLocked;
      this.lockHint.classList.toggle('hidden', !showHint);
    }
  }

  selectWeapon(index) {
    if (!this.hero || index < 0 || index >= WEAPONS.length) return;
    this.hero.activeWeapon = index;
    const w = WEAPONS[index];
    this.heroModel.setWeapon(index, w.hex);
    this.fpViewmodel?.setWeapon(index, w.hex);
    this.heroLight.color.setHex(w.hex);
    sound.playClick();
    this.emitHud();
  }

  refreshEquipment() {
    if (!this.hero || !this.heroModel || !this.stats) return;
    const desiredChar = this.stats.characterId || 'plague';
    if (desiredChar !== this.activeCharacterId && this.scene) {
      this.scene.remove(this.heroModel.root);
      this.activeCharacterId = desiredChar;
      this.heroModel = buildHeroModel(desiredChar);
      this.heroModel.root.position.set(this.hero.x, this.hero.y || 0, this.hero.z);
      this.heroModel.root.add(this.heroLight);
      this.heroModel.setWeapon(this.hero.activeWeapon, WEAPONS[this.hero.activeWeapon].hex);
      this.scene.add(this.heroModel.root);
    }
    const mods = computePartModifiers(this.stats);
    const hudCfg = normalizeHudSettings(this.stats?.hudSettings);
    const prevMaxHp = this.hero.maxHp;
    const prevMaxShield = this.hero.maxShield;
    this.partMods = mods;
    this.hudCfg = hudCfg;
    this.keybinds = normalizeKeybinds(this.stats?.keybinds);
    this.hero.maxHp = 100 + mods.maxHpBonus;
    this.hero.maxShield = 60 + mods.maxShieldBonus;
    if (this.hero.maxHp > prevMaxHp) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + (this.hero.maxHp - prevMaxHp));
    } else {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp);
    }
    if (this.hero.maxShield > prevMaxShield) {
      this.hero.shield = Math.min(this.hero.maxShield, this.hero.shield + (this.hero.maxShield - prevMaxShield));
    } else {
      this.hero.shield = Math.min(this.hero.maxShield, this.hero.shield);
    }
    this.hero.speed = 10.6 * mods.speedMult;
    this.heroModel.setGunParts(mods.equipped);
    this.fpViewmodel?.setGunParts(mods.equipped);
    this.heroModel.overheadBar.visible = Boolean(hudCfg.overheadHpBar);
    this.syncCameraUi();
    this.emitHud();
  }

  tryJump() {
    if (!this.hero || !this.hero.grounded) return;
    this.hero.vy = 9.4;
    this.hero.grounded = false;
    sound.playJump();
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

    if (this.isSuicideMission) {
      const isBossWave = waveNum >= 2;
      this.waveEnemiesToSpawn = waveNum === 1 ? 8 : waveNum === 2 ? 10 : 12;
      this.spawnTimer = 0.22;

      if (isBossWave) {
        const bCfg = pickBossArchetype(waveNum === 2 ? 'arctic' : 'antarctica', 1);
        this.spawnEnemy('boss', bCfg);
        this.pushKillFeed(`☠ SUICIDE WAVE ${waveNum}/${this.suicideMaxWaves}: ${bCfg.name} ENGAGED!`, '#ff4d6d');
        this.callbacks.onPraise?.('bossSpawn', {
          priority: true,
          badge: waveNum === 3 ? 'FINAL ANTAGONIST · LAB 13' : 'VANGUARD WARDEN',
          quote: waveNum === 3
            ? `${bCfg.name} guards your sister & her son! End him before meltdown!`
            : `${bCfg.name} blocks the inner vault — break through fast!`,
          duration: 4600,
        });
      } else {
        this.pushKillFeed(`☠ SUICIDE WAVE 1/${this.suicideMaxWaves}: BREACH LAB PERIMETER!`, '#ff6b81');
      }
      return;
    }

    const isBossWave = waveNum % 5 === 0 || (waveNum === 3 && this.isCampaignSector && (this.stats.campaignLevel || 0) < 5);
    this.waveEnemiesToSpawn = 5 + Math.min(11, Math.floor(waveNum / 6)) + (waveNum % 10 === 0 ? 2 : 0);
    this.spawnTimer = 0.25;

    if (isBossWave) {
      const bCfg = pickBossArchetype(this.sector?.id || 'malabar', waveNum);
      this.spawnEnemy('boss', bCfg);
      const isClueBoss = this.isCampaignSector && waveNum % 10 === 0 && waveNum <= TOTAL_CAMPAIGN_LEVELS;
      const clueTag = isClueBoss ? ' [CLUE GUARDIAN]' : '';
      this.pushKillFeed(`⚠ WAVE ${waveNum}: ${bCfg.name}${clueTag} ENTERED!`, '#ff4d6d');
      this.callbacks.onPraise?.('bossSpawn', {
        priority: true,
        badge: `${bCfg.title}${clueTag}`,
        quote: `Warning, Ace! ${bCfg.name} incoming on Wave ${waveNum} — watch out for ${bCfg.skillLabel}!`,
        duration: 4500,
      });
    } else if (this.isCampaignSector) {
      this.pushKillFeed(`Stage ${this.activeStage.stage}/10 · Level ${waveNum}/${this.activeStage.endWave} incoming!`, '#2dd4ff');
    } else {
      this.pushKillFeed(`Patrol Wave ${waveNum} incoming!`, '#2dd4ff');
    }
  }

  spawnEnemy(forceType = null, forcedBossCfg = null) {
    const angle = Math.random() * Math.PI * 2;
    const dist = this.env.arenaRadius - 3.5;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    let type = forceType;
    if (!type) {
      const r = Math.random();
      if ((this.wave >= 3 || this.isSuicideMission) && r > 0.78) type = 'juggernaut';
      else if ((this.wave >= 2 || this.isSuicideMission) && r > 0.54) type = 'shrieker';
      else if (r > 0.34) type = 'stalker';
      else type = 'skitter';
    }

    const bossCfg = type === 'boss' ? (forcedBossCfg || pickBossArchetype(this.sector?.id || 'malabar', this.wave)) : null;
    const { root, parts } = buildEnemyModel(type, bossCfg?.id);
    root.position.set(x, 0, z);
    this.scene.add(root);

    const suicideHpBoost = this.isSuicideMission && type !== 'boss' ? 1.15 : 1.0;
    const hpMult = (1 + Math.min(2.6, (this.wave - 1) * 0.045)) * this.sector.theme.enemyHpMult * suicideHpBoost;
    const cfg = {
      skitter: { hp: 52, speed: 5.8, dmg: 10, score: 65, credits: 12 },
      stalker: { hp: 85, speed: 6.4, dmg: 14, score: 95, credits: 18 },
      shrieker: { hp: 72, speed: 4.5, dmg: 12, score: 110, credits: 22 },
      juggernaut: { hp: 220, speed: 3.3, dmg: 22, score: 190, credits: 36 },
      boss: {
        hp: 460 + Math.min(900, this.wave * 24),
        speed: bossCfg?.speed || 7.1,
        dmg: bossCfg?.dmg || 38,
        score: 950,
        credits: 210,
      },
    }[type];

    this.enemies.push({
      type,
      bossCfg,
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
      attackCd: 0.85,
      skillCd: bossCfg ? 2.1 : 999,
      skillAlertTimer: 0,
      activeSkillText: '',
      dashBurstTimer: 0,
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
    const mods = this.partMods || computePartModifiers(this.stats);
    const mult = this.getWeaponMult(w.key) * mods.dmgMult;
    const poisonMult = this.getWeaponMult(w.key) * mods.poisonMult;
    const isCrit = Math.random() < (mods.critChance + (this.sector?.theme?.critBonus || 0));
    const dmgFinalMult = isCrit ? mult * 1.55 : mult;
    const projSpeedMult = mods.equipped.barrel !== 'std' ? 1.18 : 1.0;
    const dmgType = isCrit ? 'crit' : 'poison';
    const dirX = this.aimPoint.x - this.hero.x;
    const muzzleY = (this.hero.y || 0) + (this.hudCfg?.cameraMode === 'fps' ? 1.52 : 1.28) - (this.hero.crouchAlpha || 0) * 0.36;
    const dirY = (this.hudCfg?.cameraMode === 'arcade') ? 0 : (this.aimPoint.y - muzzleY);
    const dirZ = this.aimPoint.z - this.hero.z;
    const len3 = Math.hypot(dirX, dirY, dirZ) || 1;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len3;
    const ny = dirY / len3;
    const nz = dirZ / len3;
    const flatX = dirX / len;
    const flatZ = dirZ / len;

    // Tactical shooter spread (tightened by Crouch & ADS zoom!)
    const spreadBase = (weaponIdx === 6 ? 0.002 : weaponIdx === 5 ? 0.035 : 0.014);
    const spreadScale = (1 - (this.adsAlpha || 0) * 0.58) * (1 - (this.hero.crouchAlpha || 0) * 0.38);
    const spread = (this.hudCfg?.cameraMode === 'arcade') ? 0 : spreadBase * spreadScale;
    const sx = nx + (Math.random() - 0.5) * spread;
    const sy = ny + (Math.random() - 0.5) * spread;
    const sz = nz + (Math.random() - 0.5) * spread;
    const sLen = Math.hypot(sx, sy, sz) || 1;
    const dx = sx / sLen;
    const dy = sy / sLen;
    const dz = sz / sLen;

    if (isQuickFlask) {
      this.hero.flaskQuickCd = 1.6 / mods.fireRateMult;
    } else {
      this.hero.fireCd = w.cooldown / mods.fireRateMult;
    }
    this.hero.recoil = 0.25;
    if (this.fpViewmodel?.muzzleLight) {
      this.fpViewmodel.muzzleLight.intensity = 4.2;
    }
    if (this.crosshair) {
      this.crosshair.classList.add('firing');
      setTimeout(() => this.crosshair?.classList.remove('firing'), 80);
    }

    sound.playWeapon(weaponIdx);

    const muzzleX = this.hero.x + flatX * 0.92;
    const muzzleZ = this.hero.z + flatZ * 0.92;
    if (weaponIdx !== 1 && weaponIdx !== 4) {
      this.spawnBurst(muzzleX, muzzleY, muzzleZ, w.hex, 3, 2.2);
    }

    if (weaponIdx === 0) {
      // Venom Fang Dart
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.78, 6),
        new THREE.MeshStandardMaterial({ color: 0x20f5a6, emissive: 0x20f5a6, emissiveIntensity: 3.0 })
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = -Math.atan2(dx, dz);
      mesh.position.set(muzzleX, muzzleY, muzzleZ);
      this.scene.add(mesh);
      this.spawnTracerLine(
        new THREE.Vector3(muzzleX, muzzleY, muzzleZ),
        new THREE.Vector3(muzzleX + dx * 18, muzzleY + dy * 18, muzzleZ + dz * 18),
        0x20f5a6
      );
      this.projectiles.push({
        kind: 'dart',
        mesh,
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx: dx * 42 * projSpeedMult,
        vy: dy * 42 * projSpeedMult,
        vz: dz * 42 * projSpeedMult,
        life: 1.4,
        dmg: Math.round(w.baseDamage * dmgFinalMult),
        poisonStacks: w.poisonStacks + mods.extraStacks,
        poisonDps: Math.round(w.poisonDps * poisonMult),
        dmgType,
        color: 0x20f5a6,
      });
    } else if (weaponIdx === 1) {
      // Blight Flask Lobbed Vial
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x9eff3b, emissive: 0x76ff03, emissiveIntensity: 2.8 })
      );
      mesh.position.set(muzzleX, muzzleY + 0.12, muzzleZ);
      this.scene.add(mesh);

      const targetDist = Math.min(22, Math.max(5, len));
      const flightTime = 0.48;
      const g = 28;
      this.projectiles.push({
        kind: 'flask',
        mesh,
        x: muzzleX,
        y: muzzleY + 0.12,
        z: muzzleZ,
        vx: (flatX * targetDist) / flightTime,
        vy: (0.5 * g * flightTime) - ((muzzleY + 0.12) / flightTime) + dy * 8,
        vz: (flatZ * targetDist) / flightTime,
        gravity: g,
        life: 1.6,
        dmg: Math.round(w.baseDamage * dmgFinalMult),
        poisonStacks: w.poisonStacks + mods.extraStacks,
        poisonDps: Math.round(w.poisonDps * poisonMult),
        radius: 4.0 + (this.stats.faction === 'plague' ? 0.8 : 0),
        color: 0x9eff3b,
      });
    } else if (weaponIdx === 2) {
      // Contagion Chaining Beam
      this.fireContagionBeam(muzzleX, muzzleY, muzzleZ, dx, dy, dz, Math.round(w.baseDamage * dmgFinalMult), Math.round(w.poisonDps * poisonMult), 1 + mods.extraStacks);
    } else if (weaponIdx === 3) {
      // Solar Igniter Cannonball (triggers TOXIC IGNITION on poisoned enemies!)
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xffcb47, emissive: 0xff9800, emissiveIntensity: 3.4 })
      );
      mesh.position.set(muzzleX, muzzleY, muzzleZ);
      this.scene.add(mesh);
      this.spawnTracerLine(
        new THREE.Vector3(muzzleX, muzzleY, muzzleZ),
        new THREE.Vector3(muzzleX + dx * 16, muzzleY + dy * 16, muzzleZ + dz * 16),
        0xffcb47
      );
      this.projectiles.push({
        kind: 'solar',
        mesh,
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx: dx * 30 * projSpeedMult,
        vy: dy * 30 * projSpeedMult,
        vz: dz * 30 * projSpeedMult,
        life: 1.5,
        dmg: Math.round(w.baseDamage * dmgFinalMult),
        dmgType: isCrit ? 'crit' : 'normal',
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
      mesh.rotation.z = Math.atan2(flatX, flatZ) - Math.PI * 0.92;
      mesh.position.set(muzzleX, Math.max(1.0, muzzleY - 0.1), muzzleZ);
      this.scene.add(mesh);
      this.projectiles.push({
        kind: 'crescent',
        mesh,
        x: muzzleX,
        y: Math.max(1.0, muzzleY - 0.1),
        z: muzzleZ,
        vx: flatX * 24,
        vy: dy * 12,
        vz: flatZ * 24,
        life: 0.65,
        dmg: Math.round(w.baseDamage * dmgFinalMult),
        poisonStacks: w.poisonStacks + mods.extraStacks,
        poisonDps: Math.round(w.poisonDps * poisonMult),
        hitSet: new Set(),
        color: 0x2dd4ff,
      });
    } else if (weaponIdx === 5) {
      // Viper Scattergun: 5-pellet toxic spread burst
      const baseAngle = Math.atan2(flatX, flatZ);
      for (let pIdx = -2; pIdx <= 2; pIdx++) {
        const ang = baseAngle + pIdx * (0.095 - (this.adsAlpha || 0) * 0.035);
        const px = Math.sin(ang);
        const pz = Math.cos(ang);
        const py = dy + (Math.random() - 0.5) * 0.05;
        const pLen = Math.hypot(px, py, pz) || 1;
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 2.8 })
        );
        mesh.position.set(muzzleX, muzzleY, muzzleZ);
        this.scene.add(mesh);
        this.projectiles.push({
          kind: 'dart',
          mesh,
          x: muzzleX,
          y: muzzleY,
          z: muzzleZ,
          vx: (px / pLen) * 35 * projSpeedMult,
          vy: (py / pLen) * 35 * projSpeedMult,
          vz: (pz / pLen) * 35 * projSpeedMult,
          life: 0.45,
          dmg: Math.round(w.baseDamage * dmgFinalMult),
          poisonStacks: w.poisonStacks + mods.extraStacks,
          poisonDps: Math.round(w.poisonDps * poisonMult),
          dmgType,
          color: 0xfb7185,
        });
      }
      this.camShake = Math.max(this.camShake, 0.12);
    } else if (weaponIdx === 6) {
      // Cryo Railgun: high-speed piercing frost bolt
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 1.35, 8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 3.4 })
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = -Math.atan2(dx, dz);
      mesh.position.set(muzzleX, muzzleY, muzzleZ);
      this.scene.add(mesh);
      this.spawnTracerLine(
        new THREE.Vector3(muzzleX, muzzleY, muzzleZ),
        new THREE.Vector3(muzzleX + dx * 34, muzzleY + dy * 34, muzzleZ + dz * 34),
        0x38bdf8
      );
      this.projectiles.push({
        kind: 'rail',
        mesh,
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx: dx * 56 * projSpeedMult,
        vy: dy * 56 * projSpeedMult,
        vz: dz * 56 * projSpeedMult,
        life: 0.9,
        dmg: Math.round(w.baseDamage * dmgFinalMult),
        poisonStacks: w.poisonStacks + mods.extraStacks,
        poisonDps: Math.round(w.poisonDps * poisonMult),
        hitSet: new Set(),
        dmgType: 'crit',
        color: 0x38bdf8,
      });
      this.camShake = Math.max(this.camShake, 0.16);
    }
  }

  spawnTracerLine(a, b, color) {
    const dist = a.distanceTo(b);
    if (dist < 0.2) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, dist, 5),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 })
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.085 });
  }

  fireContagionBeam(mx, my, mz, nx, ny, nz, dmg, poisonDps, stacks = 1) {
    // Find best enemy near 3D aim ray within 24m
    let primary = null;
    let bestScore = Infinity;
    for (const en of this.enemies) {
      const dx = en.x - mx;
      const dy = (en.parts.height * 0.6) - my;
      const dz = en.z - mz;
      const proj = dx * nx + dy * ny + dz * nz;
      if (proj < 0 || proj > 24) continue;
      const px = mx + nx * proj;
      const py = my + ny * proj;
      const pz = mz + nz * proj;
      const perp = Math.hypot(en.x - px, (en.parts.height * 0.6) - py, en.z - pz);
      if (perp < 3.4 && perp + proj * 0.12 < bestScore) {
        bestScore = perp + proj * 0.12;
        primary = en;
      }
    }

    const chainPts = [new THREE.Vector3(mx, my, mz)];
    if (!primary) {
      chainPts.push(new THREE.Vector3(mx + nx * 18, my + ny * 18, mz + nz * 18));
    } else {
      const hitList = [primary];
      chainPts.push(new THREE.Vector3(primary.x, primary.parts.height * 0.65, primary.z));
      this.damageEnemy(primary, dmg, { poisonStacks: stacks, poisonDps, type: 'crit' });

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
        chainPts.push(new THREE.Vector3(nextEn.x, nextEn.parts.height * 0.65, nextEn.z));
        this.damageEnemy(nextEn, Math.round(dmg * 0.85), { poisonStacks: stacks, poisonDps, type: 'poison' });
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
    const hsMult = opts.headshot ? 1.8 : 1.0;
    const finalDmg = Math.round(amount * armorBreakMult * hsMult);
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

    if (opts.headshot) {
      this.runHeadshots += 1;
      this.stats.headshots = (this.stats.headshots || 0) + 1;
      sound.playHeadshot();
      this.spawnFloatingText(en.x, en.parts.height + 0.55, en.z, `☠ HEADSHOT -${finalDmg}`, 'combo');
    } else if (opts.type !== 'poison' || Math.random() < 0.5) {
      this.spawnFloatingText(en.x, en.parts.height + 0.3, en.z, `-${finalDmg}`, opts.type || 'normal');
    }

    // Charge Ultimate slightly on damage
    const ultBonus = (this.partMods?.ultBonus || 1) * (this.sector?.theme?.ultChargeBonus || 1);
    this.hero.ultCharge = Math.min(100, this.hero.ultCharge + (opts.headshot ? 4.5 : opts.type === 'combo' ? 5 : 1.5) * ultBonus);

    if (en.hp <= 0) {
      this.onEnemyKilled(en, en.poisonStacks > 0 || opts.type === 'poison');
    } else if (opts.type !== 'poison' && !opts.headshot) {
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
      const bName = en.bossCfg?.name || 'APEX TITAN';
      this.stats.credits += 150;
      this.pushKillFeed(`☠ ${bName} SLAIN! +150 Credits`, '#ffcb47');
      this.callbacks.onPraise?.('bossKill', {
        priority: true,
        badge: `${bName} DEFEATED!`,
        bonusText: '+150 BONUS CREDITS',
        duration: 4800,
      });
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
    // Rotate horizon Earth & radar dishes on surrounding buildings
    if (this.env?.horizonEarth) {
      this.env.horizonEarth.rotation.y += dt * 0.06;
      this.env.orbitalRing.rotation.z += dt * 0.14;
    }
    if (this.env?.animatedProps) {
      for (const prop of this.env.animatedProps) {
        if (prop.mode === 'swing') {
          prop.mesh.rotation.z = (prop.baseZ ?? -0.14) + Math.sin(tSec * (prop.speed || 1.9)) * 0.085;
          prop.mesh.rotation.x = Math.cos(tSec * 1.4) * 0.025;
        } else if (prop.mode === 'sway') {
          prop.mesh.rotation.z = Math.sin(tSec * 1.4 + (prop.phase || 0)) * 0.045;
          prop.mesh.rotation.x = Math.cos(tSec * 1.1 + (prop.phase || 0)) * 0.03;
        } else if (prop.mode === 'hover') {
          prop.mesh.position.y = (prop.baseY ?? prop.mesh.position.y) + Math.sin(tSec * (prop.speed || 1.1) + (prop.phase || 0)) * (prop.amp || 0.7);
          prop.mesh.rotation.y += dt * (prop.rotSpeed || 0.55);
        } else if (prop.mode === 'shuttle') {
          const offset = Math.sin(tSec * (prop.speed || 0.55) + (prop.phase || 0)) * (prop.range || 12);
          prop.mesh.position[prop.axis || 'z'] = offset;
        } else {
          prop.mesh.rotation.y += dt * (prop.speed || 0.8);
        }
      }
    }

    // Update live Tokyo building window screens & CubeCamera mirror reflections
    if (this.env?.mirrorScreens?.length) {
      this.mirrorScreenTimer -= dt;
      if (this.mirrorScreenTimer <= 0) {
        this.mirrorScreenTimer = 0.06;
        const telemetry = {
          arenaRadius: this.env.arenaRadius,
          heroX: this.hero?.x || 0,
          heroZ: this.hero?.z || 0,
          enemies: this.enemies,
        };
        for (const scr of this.env.mirrorScreens) {
          scr.update(tSec, telemetry);
        }
      }
    }
    if (this.env?.mirrorCubeCam && this.renderer) {
      this.mirrorCubeTimer -= dt;
      if (this.mirrorCubeTimer <= 0) {
        this.mirrorCubeTimer = 0.16;
        const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
        this.renderer.shadowMap.autoUpdate = false;
        this.env.mirrorCubeCam.update(this.renderer, this.scene);
        this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      }
    }

    if (this.isSuicideMission) {
      this.suicideTimer = Math.max(0, this.suicideTimer - dt);
      if (this.suicideTimer <= 0) {
        this.pushKillFeed('☠ REACTOR MELTDOWN — LAB 13 LOST!', '#ff2e63');
        this.finishMatch({ victory: false, reason: 'REACTOR MELTDOWN — BIO-LAB 13 COLLAPSED!' });
        return;
      }
    }

    // Smoothly interpolate ADS zoom and camera FOV
    const mode = this.hudCfg?.cameraMode || 'tps';
    const isShooterCam = mode !== 'arcade';
    this.adsAlpha += ((isShooterCam && this.adsDown ? 1 : 0) - this.adsAlpha) * Math.min(1, dt * 14);
    if (this.adsOverlay) {
      this.adsOverlay.classList.toggle('active', isShooterCam && this.adsAlpha > 0.35);
    }
    const targetFov = mode === 'fps' ? (62 - this.adsAlpha * 22) : mode === 'tps' ? (56 - this.adsAlpha * 16) : 54;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }

    // Hero Movement (camera-relative in TPS/FPS, world-relative in Arcade)
    const h = this.hero;
    const kb = this.keybinds || normalizeKeybinds();
    let fIn = 0, rIn = 0;
    if (this.keys.has(kb.moveUp) || this.keys.has('ArrowUp')) fIn += 1;
    if (this.keys.has(kb.moveDown) || this.keys.has('ArrowDown')) fIn -= 1;
    if (this.keys.has(kb.moveLeft) || this.keys.has('ArrowLeft')) rIn -= 1;
    if (this.keys.has(kb.moveRight) || this.keys.has('ArrowRight')) rIn += 1;

    const crouching = this.keys.has(kb.crouch);
    h.crouchAlpha += ((crouching ? 1 : 0) - h.crouchAlpha) * Math.min(1, dt * 12);

    let mx = 0, mz = 0;
    if (isShooterCam) {
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      mx = fwdX * fIn + rightX * rIn;
      mz = fwdZ * fIn + rightZ * rIn;
    } else {
      mx = rIn;
      mz = -fIn;
    }

    const mLen = Math.hypot(mx, mz);
    if (mLen > 0) { mx /= mLen; mz /= mLen; }

    if (h.frostSlow > 0) h.frostSlow = Math.max(0, h.frostSlow - dt);
    const frostMult = h.frostSlow > 0 ? 0.65 : 1.0;
    const speedMult = (h.dashTimer > 0 ? 2.75 : 1.0) * (1 - h.crouchAlpha * 0.38) * (1 - this.adsAlpha * 0.18) * frostMult;
    h.x += mx * h.speed * speedMult * dt;
    h.z += mz * h.speed * speedMult * dt;

    // Vertical Jump & Gravity Physics
    if (!h.grounded) {
      h.vy -= 24 * dt;
      h.y += h.vy * dt;
      if (h.y <= 0) {
        h.y = 0;
        h.vy = 0;
        h.grounded = true;
      }
    }

    // Dash trail
    if (h.dashTimer > 0) {
      h.dashTimer -= dt;
      if (Math.random() < 0.7) this.spawnBurst(h.x, h.y + 1.0, h.z, 0x2dd4ff, 2, 1.2);
    } else {
      h.dashCharge = Math.min(100, h.dashCharge + dt * 28);
    }

    h.invuln = Math.max(0, h.invuln - dt);
    h.healCd = Math.max(0, h.healCd - dt);
    h.fireCd = Math.max(0, h.fireCd - dt);
    h.flaskQuickCd = Math.max(0, h.flaskQuickCd - dt);
    h.recoil = Math.max(0, h.recoil - dt * 2.2);
    if (this.fpViewmodel?.muzzleLight && this.fpViewmodel.muzzleLight.intensity > 0) {
      this.fpViewmodel.muzzleLight.intensity = Math.max(0, this.fpViewmodel.muzzleLight.intensity - dt * 45);
    }

    if (h.shieldDelay > 0) h.shieldDelay -= dt;
    else h.shield = Math.min(h.maxShield, h.shield + dt * (this.isSuicideMission ? 3.1 : 9));

    // Arena boundary & obstacle collision
    const maxR = this.env.arenaRadius - 1.3;
    const distFromCenter = Math.hypot(h.x, h.z);
    if (distFromCenter > maxR) {
      h.x = (h.x / distFromCenter) * maxR;
      h.z = (h.z / distFromCenter) * maxR;
    }
    for (const ob of this.env.obstacles) {
      if (h.y > (ob.height || 2) - 0.15) continue; // Allow jumping cleanly over low cover!
      const dx = h.x - ob.x;
      const dz = h.z - ob.z;
      const d = Math.hypot(dx, dz);
      const minD = ob.r + 0.75;
      if (d < minD && d > 0.001) {
        h.x = ob.x + (dx / d) * minD;
        h.z = ob.z + (dz / d) * minD;
      }
    }

    // Update Camera BEFORE computing aim ray so shots always hit exact crosshair point!
    this.camShake = Math.max(0, this.camShake - dt * 1.8);
    const sx = (Math.random() - 0.5) * this.camShake;
    const sy = (Math.random() - 0.5) * this.camShake;

    let yaw = 0;
    if (isShooterCam) {
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      const eyeH = h.y + 1.72 - h.crouchAlpha * 0.48;

      if (mode === 'fps') {
        this.camera.position.set(h.x + sx * 0.35, eyeH + sy * 0.35, h.z);
        this.camera.rotation.set(this.camPitch + h.recoil * 0.08, this.camYaw, 0, 'YXZ');

        // Animate FPS Weapon Viewmodel (ADS centering, walk bob & recoil kick)
        if (this.fpViewmodel) {
          const bobX = mLen > 0 && h.grounded ? Math.cos(h.walkPhase) * 0.012 * (1 - this.adsAlpha * 0.7) : 0;
          const bobY = mLen > 0 && h.grounded ? Math.abs(Math.sin(h.walkPhase)) * 0.014 * (1 - this.adsAlpha * 0.7) : Math.sin(tSec * 2.2) * 0.003;
          this.fpViewmodel.gunPivot.position.set(
            0.25 * (1 - this.adsAlpha * 0.96) + bobX,
            -0.23 + this.adsAlpha * 0.055 + bobY,
            -0.43 + this.adsAlpha * 0.06 + h.recoil * 0.14
          );
          this.fpViewmodel.gunPivot.rotation.set(h.recoil * 0.22, 0, 0);
        }
      } else {
        // Free Fire Style Over-the-Shoulder TPS Camera with wall collision clamping
        const camDist = 4.6 - this.adsAlpha * 2.0;
        const shRight = 0.88 - this.adsAlpha * 0.22;
        const cosP = Math.cos(this.camPitch);
        const sinP = Math.sin(this.camPitch);
        let desiredX = h.x + rightX * shRight - fwdX * cosP * camDist;
        let desiredY = Math.max(0.55, eyeH + 0.22 - sinP * camDist);
        let desiredZ = h.z + rightZ * shRight - fwdZ * cosP * camDist;

        // Clamp inside arena rim & outside tall buildings
        const cDist = Math.hypot(desiredX, desiredZ);
        if (cDist > this.env.arenaRadius - 0.8) {
          const s = (this.env.arenaRadius - 0.8) / cDist;
          desiredX *= s;
          desiredZ *= s;
        }
        for (const ob of this.env.obstacles) {
          if (!ob.blockShots) continue;
          const odx = desiredX - ob.x;
          const odz = desiredZ - ob.z;
          const od = Math.hypot(odx, odz);
          if (od < ob.r + 0.5 && od > 0.001) {
            desiredX = ob.x + (odx / od) * (ob.r + 0.5);
            desiredZ = ob.z + (odz / od) * (ob.r + 0.5);
          }
        }

        this.camera.position.set(desiredX + sx * 0.6, desiredY + sy * 0.6, desiredZ);
        const lookDist = 28;
        this.camera.lookAt(
          h.x + rightX * (shRight * 0.35) + fwdX * cosP * lookDist,
          eyeH + sinP * lookDist,
          h.z + rightZ * (shRight * 0.35) + fwdZ * cosP * lookDist
        );
      }

      // Compute exact 3D crosshair target point (checking enemies & tall cover along center ray)
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
      const ray = this.raycaster.ray;
      let bestT = 46;
      for (const en of this.enemies) {
        const dxE = en.x - ray.origin.x;
        const dyE = (en.parts.height * 0.62) - ray.origin.y;
        const dzE = en.z - ray.origin.z;
        const proj = dxE * ray.direction.x + dyE * ray.direction.y + dzE * ray.direction.z;
        if (proj > 1.0 && proj < bestT) {
          const px = ray.origin.x + ray.direction.x * proj;
          const py = ray.origin.y + ray.direction.y * proj;
          const pz = ray.origin.z + ray.direction.z * proj;
          if (Math.hypot(en.x - px, en.z - pz) <= en.parts.radius + 0.45 && py >= -0.2 && py <= en.parts.height + 0.5) {
            bestT = proj;
          }
        }
      }
      if (ray.direction.y < -0.01) {
        const groundT = -ray.origin.y / ray.direction.y;
        if (groundT > 1.5 && groundT < bestT) bestT = groundT;
      }
      this.aimPoint.copy(ray.origin).addScaledVector(ray.direction, bestT);
      yaw = this.camYaw + Math.PI;
    } else {
      // Classic Elevated Cursor-Aim Camera
      this.camera.position.lerp(
        new THREE.Vector3(h.x + 1.45 + sx, this.camDist * 0.42 + sy, h.z + this.camDist * 0.85),
        0.14
      );
      this.camera.lookAt(h.x + 0.35, 1.85, h.z - 5.5);
      this.raycaster.setFromCamera(this.mouseNDC, this.camera);
      this.raycaster.ray.intersectPlane(this.aimPlane, this.aimPoint);
      yaw = Math.atan2(this.aimPoint.x - h.x, this.aimPoint.z - h.z);
    }

    // Animate Character Rig (supports Jump, Crouch, Walk & Aim Pitch!)
    this.heroModel.root.position.set(h.x, h.y, h.z);
    this.heroModel.root.rotation.y = yaw;
    const pitchLift = isShooterCam ? -this.camPitch * 0.55 : 0;
    this.heroModel.rightArmPivot.rotation.x = pitchLift - h.recoil * 0.65;
    this.heroModel.core.rotation.y = tSec * 2.5;

    if (mLen > 0 && h.grounded) {
      h.walkPhase += dt * 13;
      const stride = Math.sin(h.walkPhase);
      this.heroModel.leftLeg.rotation.x = stride * 0.58;
      this.heroModel.rightLeg.rotation.x = -stride * 0.58;
      this.heroModel.leftKnee.rotation.x = Math.max(0, -stride) * 0.55 + h.crouchAlpha * 0.45;
      this.heroModel.rightKnee.rotation.x = Math.max(0, stride) * 0.55 + h.crouchAlpha * 0.45;
      this.heroModel.torsoGroup.position.y = 0.98 - h.crouchAlpha * 0.24 + Math.abs(Math.cos(h.walkPhase)) * 0.04;
      this.heroModel.torsoGroup.rotation.x = 0.06 + h.crouchAlpha * 0.18 + (isShooterCam ? -this.camPitch * 0.25 : 0);
      this.heroModel.updateMotion?.(tSec, true, stride);
    } else {
      h.walkPhase = 0;
      const jumpBend = h.grounded ? 0 : 0.45;
      this.heroModel.leftLeg.rotation.x = this.heroModel.leftLeg.rotation.x * 0.82 - jumpBend * 0.1;
      this.heroModel.rightLeg.rotation.x = this.heroModel.rightLeg.rotation.x * 0.82 + jumpBend * 0.15;
      this.heroModel.leftKnee.rotation.x = h.crouchAlpha * 0.65 + jumpBend * 0.5;
      this.heroModel.rightKnee.rotation.x = h.crouchAlpha * 0.65 + jumpBend * 0.2;
      this.heroModel.torsoGroup.position.y = 0.98 - h.crouchAlpha * 0.24 + Math.sin(tSec * 2.8) * 0.015;
      this.heroModel.torsoGroup.rotation.x = h.crouchAlpha * 0.18 + (isShooterCam ? -this.camPitch * 0.25 : 0);
      this.heroModel.updateMotion?.(tSec, false, 0);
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
        this.spawnTimer = Math.max(0.32, 1.05 - Math.min(0.65, this.wave * 0.012));
      }
    } else if (this.enemies.length === 0 && !this.wavePending) {
      this.wavePending = true;
      const cleared = this.wave;
      this.stats.credits += 75 + Math.min(400, cleared * 12);
      this.stats.freeSpins = (this.stats.freeSpins || 0) + 1;

      if (this.isSuicideMission) {
        if (cleared >= this.suicideMaxWaves) {
          this.stats.credits += 2500;
          this.stats.suicideCleared = true;
          this.finishMatch({
            victory: true,
            reason: 'SISTER & HER SON RESCUED FROM BIO-LAB 13!',
          });
          return;
        }
        this.callbacks.onPraise?.('waveClear', {
          priority: true,
          badge: `SUICIDE WAVE ${cleared}/${this.suicideMaxWaves} CLEARED`,
          bonusText: `${Math.ceil(this.suicideTimer)}s BEFORE MELTDOWN — PUSH DEEPER!`,
          duration: 3200,
        });
        this.callbacks.onSaveProgress?.({
          credits: this.stats.credits,
          freeSpins: this.stats.freeSpins,
        });
        setTimeout(() => {
          if (this.running) this.spawnWave(this.wave + 1);
        }, 1700);
        return;
      }

      if (this.isCampaignSector) {
        if (cleared <= TOTAL_CAMPAIGN_LEVELS && cleared > (this.stats.campaignLevel || 0)) {
          this.stats.campaignLevel = cleared;
        }
        this.stats.highestWave = Math.max(this.stats.highestWave || 1, cleared);

        const clue = getClueForClearedLevel(cleared);
        if (cleared >= this.activeStage.endWave) {
          if (clue) {
            this.stats.credits += 200;
            this.pushKillFeed(`📡 ${clue.code}: ${clue.reverseText}`, '#22d3ee');
            this.callbacks.onClueUnlocked?.(clue, cleared >= TOTAL_CAMPAIGN_LEVELS);
          }
          const nextStage = getNextStageAfter(cleared);
          this.finishMatch({
            stageComplete: {
              stage: this.activeStage.stage,
              clearedLevel: cleared,
              sectorId: this.sector?.id || 'malabar',
              sectorLabel: this.activeStage.sectorLabel,
              clue,
              nextStage,
            },
            reason: clue ? `${clue.code} DECRYPTED` : `STAGE ${this.activeStage.stage} CLEARED`,
          });
          return;
        }

        this.callbacks.onPraise?.('waveClear', {
          priority: true,
          badge: `STAGE ${this.activeStage.stage}/10 · LVL ${cleared}/${this.activeStage.endWave}`,
          bonusText: `+${75 + Math.min(400, cleared * 12)} CR · CLUES ${Math.floor((this.stats.campaignLevel || 0) / 10)}/10`,
          duration: 3400,
        });
        this.callbacks.onSaveProgress?.({
          campaignLevel: this.stats.campaignLevel || 0,
          highestWave: this.stats.highestWave,
          credits: this.stats.credits,
          freeSpins: this.stats.freeSpins,
        });
        setTimeout(() => {
          if (this.running) this.spawnWave(this.wave + 1);
        }, 2100);
        return;
      }

      // Free Patrol mode on non-campaign sector
      this.stats.highestWave = Math.max(this.stats.highestWave || 1, cleared);
      this.callbacks.onPraise?.('waveClear', {
        priority: true,
        badge: `PATROL WAVE ${cleared} CLEARED`,
        bonusText: `+${75 + Math.min(400, cleared * 12)} CR · CAMPAIGN: ${this.activeStage.sectorLabel}`,
        duration: 3400,
      });
      this.callbacks.onSaveProgress?.({
        highestWave: this.stats.highestWave,
        credits: this.stats.credits,
        freeSpins: this.stats.freeSpins,
      });
      setTimeout(() => {
        if (this.running) this.spawnWave(this.wave + 1);
      }, 2100);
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

      let remove = p.life <= 0 || p.y < 0.04 || Math.hypot(p.x, p.z) > this.env.arenaRadius + 2;
      if (!remove && (p.kind === 'dart' || p.kind === 'solar' || p.kind === 'rail')) {
        for (const ob of this.env.obstacles) {
          if (ob.blockShots && p.y <= (ob.height || 3.4) && Math.hypot(p.x - ob.x, p.z - ob.z) <= ob.r + 0.25) {
            this.spawnBurst(p.x, Math.max(0.4, p.y), p.z, p.color, 7, 3.6);
            remove = true;
            break;
          }
        }
      }
      if (!remove && p.kind !== 'flask') {
        for (const en of [...this.enemies]) {
          const hitR = p.kind === 'crescent' ? 2.1 + en.parts.radius : 0.75 + en.parts.radius;
          const withinY = p.y >= -0.25 && p.y <= en.parts.height + 0.55;
          if (withinY && Math.hypot(en.x - p.x, en.z - p.z) <= hitR) {
            const isHeadshot = p.kind !== 'crescent' && p.y >= en.parts.height * 0.65;
            if (p.kind === 'crescent') {
              if (p.hitSet.has(en)) continue;
              p.hitSet.add(en);
              const kDirX = (en.x - h.x) || 1;
              const kDirZ = (en.z - h.z) || 0;
              const kl = Math.hypot(kDirX, kDirZ) || 1;
              en.x += (kDirX / kl) * 2.2;
              en.z += (kDirZ / kl) * 2.2;
              this.damageEnemy(en, p.dmg, { poisonStacks: p.poisonStacks, poisonDps: p.poisonDps, type: 'crit' });
            } else if (p.kind === 'rail') {
              if (p.hitSet.has(en)) continue;
              p.hitSet.add(en);
              this.damageEnemy(en, p.dmg, { poisonStacks: p.poisonStacks, poisonDps: p.poisonDps, type: 'crit', headshot: isHeadshot });
              this.spawnBurst(p.x, p.y, p.z, p.color, 9, 4.5);
            } else if (p.kind === 'solar') {
              // TOXIC IGNITION COMBO!
              this.spawnBurst(p.x, p.y, p.z, 0xffcb47, 20, 8.5);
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
                    this.damageEnemy(splashEn, p.dmg + stacks * 38, { poisonStacks: 2, poisonDps: 14, type: 'combo', headshot: splashEn === en && isHeadshot });
                  }
                }
              } else {
                this.damageEnemy(en, p.dmg, { type: p.dmgType || 'normal', headshot: isHeadshot });
              }
              remove = true;
              break;
            } else {
              this.damageEnemy(en, p.dmg, { poisonStacks: p.poisonStacks, poisonDps: p.poisonDps, type: p.dmgType || 'poison', headshot: isHeadshot });
              this.spawnBurst(p.x, p.y, p.z, p.color, 6, 3.5);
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
      const slowMult = (en.poisonStacks > 0 ? 0.78 : 1.0) * (this.isSuicideMission ? 1.22 : 1.0);
      const bossBoost = en.dashBurstTimer > 0 ? 1.85 : 1.0;

      if (en.type === 'boss' && en.bossCfg) {
        this.updateBossSkills(en, dt, h, dx, dz, dist);
      }

      if (en.type === 'shrieker' && dist < 12) {
        // Hover strafe & shoot
        en.x += (-dz / dist) * en.speed * (this.isSuicideMission ? 0.68 : 0.55) * dt;
        en.z += (dx / dist) * en.speed * (this.isSuicideMission ? 0.68 : 0.55) * dt;
      } else if (en.type === 'boss' && dist < 7.5) {
        // Fast agile boss flanking strafe instead of hugging statically
        const dirSide = Math.sin(en.phase * 0.35) >= 0 ? 1 : -1;
        en.x += (-dz / dist) * dirSide * en.speed * slowMult * 0.85 * dt;
        en.z += (dx / dist) * dirSide * en.speed * slowMult * 0.85 * dt;
      } else if (dist > en.parts.radius + 0.65) {
        en.x += (dx / dist) * en.speed * slowMult * bossBoost * dt;
        en.z += (dz / dist) * en.speed * slowMult * bossBoost * dt;
      }

      // Enemy obstacle collision with arena buildings & silos
      if (en.type !== 'shrieker') {
        for (const ob of this.env.obstacles) {
          const odx = en.x - ob.x;
          const odz = en.z - ob.z;
          const od = Math.hypot(odx, odz);
          const minOd = ob.r + en.parts.radius * 0.7;
          if (od < minOd && od > 0.001) {
            en.x = ob.x + (odx / od) * minOd;
            en.z = ob.z + (odz / od) * minOd;
          }
        }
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
      if ((en.type === 'shrieker' || en.type === 'boss') && dist < 26 && en.attackCd <= 0) {
        en.attackCd = en.type === 'boss' ? 1.25 : 2.1;
        const count = en.type === 'boss' ? 3 : 1;
        const baseAng = Math.atan2(dx, dz);
        const orbSpeed = en.type === 'boss' ? 18.5 : 14;
        const orbColor = en.type === 'boss' ? (en.bossCfg?.primaryHex || 0xff2e63) : 0x38bdf8;
        for (let b = 0; b < count; b++) {
          const ang = baseAng + (b - (count - 1) / 2) * 0.28;
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(en.type === 'boss' ? 0.34 : 0.26, 8, 8),
            new THREE.MeshBasicMaterial({ color: orbColor })
          );
          orb.position.set(en.x, 1.35, en.z);
          this.scene.add(orb);
          this.enemyBullets.push({
            mesh: orb,
            x: en.x,
            z: en.z,
            vx: Math.sin(ang) * orbSpeed,
            vz: Math.cos(ang) * orbSpeed,
            dmg: en.dmg,
            life: 2.5,
          });
        }
      } else if (dist <= en.parts.radius + 1.15 && en.attackCd <= 0) {
        en.attackCd = 0.9;
        this.damageHero(en.dmg);
      }
    }

    // Update Boss Telegraphed Ground Hazards
    this.updateTelegraphs(dt, h);

    // Enemy Bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, 1.25, b.z);
      let bulletHitCover = false;
      for (const ob of this.env.obstacles) {
        if (ob.blockShots && Math.hypot(b.x - ob.x, b.z - ob.z) <= ob.r + 0.25) {
          bulletHitCover = true;
          break;
        }
      }
      if (Math.hypot(b.x - h.x, b.z - h.z) < 0.9 && h.y < 1.35) {
        this.damageHero(b.dmg);
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
      } else if (bulletHitCover || b.life <= 0) {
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

    // Tracers fade
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      tr.mesh.material.opacity = Math.max(0, tr.life * 6.5);
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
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

    this.heroModel.updateOverheadBar(h.hp / h.maxHp, h.shield / h.maxShield, this.camera);
    this.drawRadar(yaw);
    this.emitHud();
  }

  spawnTelegraph(x, z, radius, delay, dmg, colorHex, opts = {}) {
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.88, radius, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(x, 0.08, z);

    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(x, 0.06, z);
    inner.scale.set(0.05, 0.05, 1);

    this.scene.add(outer, inner);
    this.telegraphs.push({
      outer,
      inner,
      x,
      z,
      radius,
      delay,
      elapsed: 0,
      dmg,
      colorHex,
      frost: Boolean(opts.frost),
      pull: Boolean(opts.pull),
    });
  }

  updateTelegraphs(dt, h) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.elapsed += dt;
      const frac = Math.min(1, tg.elapsed / tg.delay);
      tg.inner.scale.set(Math.max(0.06, frac), Math.max(0.06, frac), 1);
      tg.outer.rotation.z += dt * 2.5;

      if (tg.pull) {
        const pdx = tg.x - h.x;
        const pdz = tg.z - h.z;
        const pd = Math.hypot(pdx, pdz) || 1;
        if (pd < tg.radius * 1.45 && pd > 0.6) {
          h.x += (pdx / pd) * 4.4 * dt;
          h.z += (pdz / pd) * 4.4 * dt;
        }
      }

      if (tg.elapsed >= tg.delay) {
        sound.playToxicIgnition();
        this.spawnBurst(tg.x, 1.1, tg.z, tg.colorHex, 20, 8.2);
        const colMat = new THREE.MeshBasicMaterial({
          color: tg.colorHex,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(tg.radius * 0.42, tg.radius * 0.68, 12, 14), colMat);
        pillar.position.set(tg.x, 6, tg.z);
        this.scene.add(pillar);
        this.orbitalBeams.push({ mesh: pillar, life: 0.45 });

        if (Math.hypot(h.x - tg.x, h.z - tg.z) <= tg.radius + 0.4 && h.y < 1.9) {
          if (tg.frost) h.frostSlow = 1.6;
          this.damageHero(tg.dmg);
        }

        this.scene.remove(tg.outer, tg.inner);
        this.telegraphs.splice(i, 1);
      }
    }
  }

  updateBossSkills(en, dt, h, dx, dz, dist) {
    const cfg = en.bossCfg;
    if (!cfg) return;
    if (en.dashBurstTimer > 0) en.dashBurstTimer -= dt;
    if (en.skillAlertTimer > 0) {
      en.skillAlertTimer -= dt;
      if (en.skillAlertTimer <= 0) en.activeSkillText = '';
    }
    en.skillCd -= dt;
    if (en.skillCd > 0) return;

    en.skillCd = cfg.skillCd;
    en.skillAlertTimer = 2.4;
    en.activeSkillText = `⚡ ${cfg.skillLabel}`;
    this.pushKillFeed(`☠ ${cfg.name}: ${cfg.skillLabel}!`, `#${new THREE.Color(cfg.primaryHex).getHexString()}`);

    if (cfg.id === 'vexis') {
      // Cyber Shogun: Phantom Blink dash to flanking position + neon cross-blade wave!
      this.spawnBurst(en.x, 1.5, en.z, 0xff2e93, 18, 7.5);
      const flankAng = Math.atan2(dz, dx) + (Math.random() > 0.5 ? 1.15 : -1.15);
      const maxR = this.env.arenaRadius - 3.5;
      en.x = Math.max(-maxR, Math.min(maxR, h.x + Math.cos(flankAng) * 7.2));
      en.z = Math.max(-maxR, Math.min(maxR, h.z + Math.sin(flankAng) * 7.2));
      this.spawnBurst(en.x, 1.5, en.z, 0xa855f7, 20, 8.0);
      const aimA = Math.atan2(h.x - en.x, h.z - en.z);
      for (const offset of [-0.18, 0.18]) {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.18, 0.45),
          new THREE.MeshBasicMaterial({ color: offset < 0 ? 0xff2e93 : 0xa855f7 })
        );
        blade.position.set(en.x, 1.3, en.z);
        blade.rotation.y = aimA + offset;
        this.scene.add(blade);
        this.enemyBullets.push({
          mesh: blade,
          x: en.x,
          z: en.z,
          vx: Math.sin(aimA + offset) * 21,
          vz: Math.cos(aimA + offset) * 21,
          dmg: cfg.skillDmg,
          life: 1.9,
        });
      }
    } else if (cfg.id === 'korvax') {
      // Russian Prison Warden: Blood-chain tether pull + cleaver slam hazard!
      this.spawnTracerLine(
        new THREE.Vector3(en.x, 1.6, en.z),
        new THREE.Vector3(h.x, 1.2, h.z),
        0xef4444
      );
      if (dist > 3.5 && dist < 24) {
        h.x -= (dx / dist) * 3.8;
        h.z -= (dz / dist) * 3.8;
      }
      en.dashBurstTimer = 1.1;
      this.spawnTelegraph(h.x, h.z, 4.4, 0.72, cfg.skillDmg, 0xef4444);
    } else if (cfg.id === 'architect') {
      // Antarctica Architect: Gravity Vortex anomaly + 4 Void Lances
      this.spawnTelegraph(h.x, h.z, 5.2, 0.82, cfg.skillDmg, 0x22d3ee, { pull: true });
      const baseA = Math.atan2(dx, dz);
      for (let i = 0; i < 4; i++) {
        const a = baseA + (i - 1.5) * 0.24;
        const lance = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 1.1, 6),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf43f5e : 0x22d3ee })
        );
        lance.rotation.x = Math.PI / 2;
        lance.position.set(en.x, 1.4, en.z);
        this.scene.add(lance);
        this.enemyBullets.push({
          mesh: lance,
          x: en.x,
          z: en.z,
          vx: Math.sin(a) * 20,
          vz: Math.cos(a) * 20,
          dmg: cfg.dmg,
          life: 2.1,
        });
      }
    } else if (cfg.id === 'solarus') {
      // Sahara Pharaoh: 3 blazing Solar Meteor target strikes
      for (let k = 0; k < 3; k++) {
        const ox = k === 0 ? 0 : (Math.random() - 0.5) * 9.0;
        const oz = k === 0 ? 0 : (Math.random() - 0.5) * 9.0;
        this.spawnTelegraph(h.x + ox, h.z + oz, 3.2, 0.76 + k * 0.14, cfg.skillDmg, 0xff9f1c);
      }
    } else if (cfg.id === 'cryomatriarch') {
      // Arctic Cryo-Queen: Frost Nova Prison around her + cryo burst
      this.spawnTelegraph(en.x, en.z, 6.2, 0.68, cfg.skillDmg, 0x38bdf8, { frost: true });
      this.spawnTelegraph(h.x, h.z, 3.4, 0.78, cfg.dmg, 0xa5f3fc, { frost: true });
    } else {
      // Kraken-IX Leviathan: High-speed Bio-Rage Surge + Acid Meteor blasts
      en.dashBurstTimer = 1.25;
      this.spawnAcidPool(en.x, en.z, 3.2, 4.5, 16);
      this.spawnTelegraph(h.x, h.z, 3.8, 0.7, cfg.skillDmg, 0x7bff4d);
    }
  }

  finishMatch({ victory = false, stageComplete = null, reason = '' } = {}) {
    if (!this.running) return;
    const durationSec = Math.max(1, Math.round((performance.now() - (this.matchStartedAt || performance.now())) / 1000));
    const mode = this.hudCfg?.cameraMode || 'tps';
    this.stop();
    this.callbacks.onSaveProgress?.({
      campaignLevel: this.stats.campaignLevel || 0,
      credits: this.stats.credits || 0,
      freeSpins: this.stats.freeSpins || 0,
      suicideCleared: Boolean(this.stats.suicideCleared),
      bestScore: Math.max(this.stats.bestScore || 0, this.score),
      highestWave: Math.max(this.stats.highestWave || 1, this.wave),
    });
    this.callbacks.onGameOver?.({
      sectorId: this.sector?.id || 'malabar',
      cameraMode: mode,
      score: this.score,
      wave: this.wave,
      kills: this.runKills,
      headshots: this.runHeadshots,
      poisonKills: this.runPoisonKills,
      comboBest: this.stats.comboBest || 0,
      durationSec,
      victory,
      stageComplete,
      reason,
      isSuicideMission: this.isSuicideMission,
      isCampaignSector: this.isCampaignSector,
      campaignStage: this.activeStage,
    });
  }

  damageHero(amount) {
    const h = this.hero;
    if (h.invuln > 0) return;
    const maxSingleHit = Math.max(28, Math.floor((h.maxHp + h.maxShield) * 0.36));
    const finalHit = Math.min(amount, maxSingleHit);
    h.invuln = finalHit >= 32 ? 0.55 : 0.28;
    h.shieldDelay = 3.2;
    this.camShake = Math.min(0.5, 0.25 + finalHit * 0.005);
    sound.playHurt();
    this.flashVignette('hurt');

    let rem = finalHit;
    if (h.shield > 0) {
      const absorb = Math.min(h.shield, rem);
      h.shield -= absorb;
      rem -= absorb;
    }
    if (rem > 0) h.hp = Math.max(0, h.hp - rem);

    if (h.hp <= 0) {
      this.finishMatch({ victory: false, reason: 'OPERATOR DOWN' });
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

    // Arena Buildings & Tactical Structures on Radar
    for (const ob of this.env.obstacles) {
      if (ob.r < 0.8) continue;
      ctx.fillStyle = ob.blockShots ? 'rgba(45, 212, 255, 0.25)' : 'rgba(140, 175, 210, 0.18)';
      const rad = Math.max(2.5, ob.r * scale);
      ctx.beginPath();
      ctx.rect(cx + ob.x * scale - rad, cy + ob.z * scale - rad, rad * 2, rad * 2);
      ctx.fill();
    }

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
      boss: boss
        ? {
            name: boss.bossCfg?.name || 'APEX BIO-LEVIATHAN',
            hp: boss.hp,
            maxHp: boss.maxHp,
            skillAlert: boss.activeSkillText || '',
            color: `#${new THREE.Color(boss.bossCfg?.primaryHex || 0xff2e63).getHexString()}`,
          }
        : null,
      stats: this.stats,
      suicideTimer: this.isSuicideMission ? this.suicideTimer : null,
      isSuicideMission: this.isSuicideMission,
      isCampaignSector: this.isCampaignSector,
      campaignStage: this.activeStage || null,
    });
  }
}
