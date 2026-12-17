import * as THREE from 'three';
import { buildHeroModel } from './models.js?v=6';

/**
 * Renders an interactive 360-degree 3D preview turntable for the Character Arc panel.
 */
export class CharacterArcPreview {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.hero = null;
    this.currentId = null;
    this.active = false;
    this.rafId = null;
    this.yaw = 0.38;
    this.dragging = false;
    this.lastX = 0;
  }

  init() {
    if (this.renderer || !this.canvas) return;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    this.camera.position.set(0, 1.38, 4.15);
    this.camera.lookAt(0, 1.05, 0);

    this.scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.45));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 4.2, 3.6);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x14e2c5, 1.25);
    rim.position.set(-3.0, 2.2, -2.8);
    this.scene.add(rim);

    // Subtle circular display plinth (matching reference turnaround feel)
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.02, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.2 })
    );
    plinth.position.y = -0.04;
    this.scene.add(plinth);

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.yaw += dx * 0.012;
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });
  }

  setCharacter(characterId, weaponIdx = 0) {
    this.init();
    if (!this.scene) return;
    if (this.hero && this.currentId === characterId) {
      this.hero.setWeapon(weaponIdx, 0x10e2c4);
      return;
    }
    if (this.hero) {
      this.scene.remove(this.hero.root);
    }
    this.currentId = characterId;
    this.hero = buildHeroModel(characterId);
    this.hero.setWeapon(weaponIdx, 0x10e2c4);
    this.hero.footRing.visible = false;
    this.hero.root.rotation.y = this.yaw;
    this.scene.add(this.hero.root);
  }

  start() {
    this.init();
    if (this.active || !this.renderer) return;
    this.active = true;
    this.resize();
    const tick = (now) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      this.resize();
      const t = now * 0.001;
      if (this.hero) {
        if (!this.dragging) this.yaw += 0.007;
        this.hero.root.rotation.y = this.yaw;
        this.hero.core.rotation.y = t * 2.2;
        this.hero.torsoGroup.position.y = 0.98 + Math.sin(t * 2.4) * 0.012;
        this.hero.updateMotion?.(t, false, 0);
      }
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resize() {
    if (!this.canvas || !this.renderer) return;
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 360;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }
}
