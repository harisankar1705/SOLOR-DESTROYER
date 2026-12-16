import * as THREE from 'three';

export const SECTORS = [
  {
    id: 'malabar',
    code: 'SECTOR 01',
    name: 'Malabar Bio-Nexus',
    coords: [76.3, 10.0], // Original coordinates from earth_zoom (2).html!
    coordsLabel: '10.00° N · 76.30° E',
    hazard: 'TOXIN AMPLIFIED +15%',
    threat: 'THREAT: STANDARD',
    desc: 'Lush emerald satellite nexus from the original Earth Zoom beacon. Spore swarms thrive here—perfect for Venom Fang & Blight Flasks.',
    theme: {
      skyTop: 0x041524,
      skyFog: 0x072132,
      floorPrimary: '#0d2633',
      floorAccent: '#20f5a6',
      crystalColor: 0x20f5a6,
      crystalEmissive: 0x0b7a53,
      sunColor: 0x8ef9ff,
      earthTint: 0x38bdf8,
      toxinBonus: 1.15,
      enemyHpMult: 1.0,
    },
  },
  {
    id: 'tokyo',
    code: 'SECTOR 02',
    name: 'Neo-Tokyo Cyber Grid',
    coords: [139.69, 35.68],
    coordsLabel: '35.68° N · 139.69° E',
    hazard: 'CHAIN ARC SURGE +20%',
    threat: 'THREAT: ELEVATED',
    desc: 'High-voltage neon metropolis grid. Conductive relays boost Contagion Beam chains and speed up Ultimate charge.',
    theme: {
      skyTop: 0x100826,
      skyFog: 0x180e38,
      floorPrimary: '#151232',
      floorAccent: '#c06bff',
      crystalColor: 0xc06bff,
      crystalEmissive: 0x6b21a8,
      sunColor: 0x67e8f9,
      earthTint: 0x818cf8,
      toxinBonus: 1.05,
      enemyHpMult: 1.15,
    },
  },
  {
    id: 'sahara',
    code: 'SECTOR 03',
    name: 'Sahara Obsidian Rift',
    coords: [31.23, 30.04],
    coordsLabel: '30.04° N · 31.23° E',
    hazard: 'SOLAR IGNITION +25%',
    threat: 'THREAT: HIGH',
    desc: 'Scorching obsidian craters above North Africa. Armored Juggernauts patrol here—melt them with Blight Flasks + Solar Ignition!',
    theme: {
      skyTop: 0x1c0d07,
      skyFog: 0x2a140a,
      floorPrimary: '#24150f',
      floorAccent: '#ffcb47',
      crystalColor: 0xff8c2b,
      crystalEmissive: 0x9a3412,
      sunColor: 0xffd180,
      earthTint: 0xf59e0b,
      toxinBonus: 1.1,
      enemyHpMult: 1.28,
    },
  },
  {
    id: 'arctic',
    code: 'SECTOR 04',
    name: 'Arctic Cryo-Vault',
    coords: [-51.72, 64.18],
    coordsLabel: '64.18° N · 51.72° W',
    hazard: 'ELITE SWARM +35% XP',
    threat: 'THREAT: EXTREME',
    desc: 'Frozen aurora containment ring. Apex Bio-Leviathans emerge fast—maximize Venom stacks and Serpent Crescent cleaves!',
    theme: {
      skyTop: 0x051829,
      skyFog: 0x092742,
      floorPrimary: '#0c2338',
      floorAccent: '#38bdf8',
      crystalColor: 0x38bdf8,
      crystalEmissive: 0x0369a1,
      sunColor: 0xdbeafe,
      earthTint: 0x60a5fa,
      toxinBonus: 1.2,
      enemyHpMult: 1.4,
    },
  },
];

function createProceduralEarthTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Deep ocean gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0a2946');
  grad.addColorStop(0.5, '#07355e');
  grad.addColorStop(1, '#08233c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Stylized continents
  ctx.fillStyle = '#135449';
  const blobs = [
    [220, 150, 95, 65], [260, 225, 55, 70], [290, 325, 60, 85], // Americas
    [515, 130, 75, 45], [545, 240, 70, 95], [645, 145, 145, 75], // Europe / Africa / Eurasia
    [715, 225, 55, 52], // India (Malabar region!)
    [805, 345, 65, 48], // Australia
  ];
  for (const [x, y, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(32, 245, 166, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // City night lights & grid lines
  ctx.strokeStyle = 'rgba(45, 212, 255, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
  }
  for (let i = 0; i < 240; i++) {
    const lx = Math.random() * 1024;
    const ly = 70 + Math.random() * 370;
    ctx.fillStyle = Math.random() > 0.35 ? 'rgba(255, 214, 102, 0.7)' : 'rgba(32, 245, 166, 0.8)';
    ctx.fillRect(lx, ly, 2, 2);
  }
  return new THREE.CanvasTexture(c);
}

export class EarthGlobeController {
  constructor() {
    this.map = null;
    this.markers = new Map();
    this.spin = true;
    this.busy = false;
    this.last = 0;
    this.active = true;
    this.selectedSectorId = 'malabar';
    this.onSelectSector = null;

    // Fallback WebGL Earth state
    this.fallbackCanvas = document.getElementById('fallback-earth-canvas');
    this.fbRenderer = null;
    this.fbScene = null;
    this.fbCamera = null;
    this.fbGlobe = null;
    this.fbRing = null;
  }

  init(onSelectSector) {
    this.onSelectSector = onSelectSector;
    this.initFallbackEarth();
    this.initMapLibreEarth();
  }

  initFallbackEarth() {
    if (!this.fallbackCanvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas: this.fallbackCanvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0.25, 4.3);

    const starsGeo = new THREE.BufferGeometry();
    const starCount = 1100;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i++) {
      starPos[i] = (Math.random() - 0.5) * 48;
    }
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xa5f3fc, size: 0.06, transparent: true, opacity: 0.8 }));
    scene.add(stars);

    const tex = createProceduralEarthTexture();
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 56, 42),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.55,
        metalness: 0.15,
        emissive: new THREE.Color(0x062436),
        emissiveIntensity: 0.45,
      })
    );
    scene.add(globe);

    const atmos = new THREE.Mesh(
      new THREE.SphereGeometry(1.42, 48, 36),
      new THREE.MeshBasicMaterial({
        color: 0x20f5a6,
        transparent: true,
        opacity: 0.14,
        side: THREE.BackSide,
      })
    );
    globe.add(atmos);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.82, 0.012, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x2dd4ff, transparent: true, opacity: 0.48 })
    );
    ring.rotation.x = Math.PI * 0.38;
    ring.rotation.y = 0.25;
    scene.add(ring);

    scene.add(new THREE.AmbientLight(0x88ccff, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(5, 3, 4);
    scene.add(sun);

    this.fbRenderer = renderer;
    this.fbScene = scene;
    this.fbCamera = camera;
    this.fbGlobe = globe;
    this.fbRing = ring;

    window.addEventListener('resize', () => {
      if (!this.fbRenderer) return;
      this.fbCamera.aspect = window.innerWidth / window.innerHeight;
      this.fbCamera.updateProjectionMatrix();
      this.fbRenderer.setSize(window.innerWidth, window.innerHeight);
    });

    const tick = () => {
      if (this.active && this.fbRenderer) {
        if (this.spin) this.fbGlobe.rotation.y += 0.0022;
        this.fbRing.rotation.z += 0.003;
        this.fbRenderer.render(this.fbScene, this.fbCamera);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  initMapLibreEarth() {
    if (!window.maplibregl) return;
    const container = document.getElementById('maplibre-earth');
    if (!container) return;

    try {
      // Directly adapted from earth_zoom (2).html in this workspace!
      const map = new window.maplibregl.Map({
        container: 'maplibre-earth',
        center: [76.3, 10],
        zoom: 1.9,
        maxZoom: 20,
        attributionControl: true,
        style: {
          version: 8,
          projection: { type: 'globe' },
          sources: {
            sat: {
              type: 'raster',
              tileSize: 256,
              maxzoom: 18,
              attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
              tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            },
          },
          layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
          sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0] },
        },
      });

      this.map = map;
      let satReady = false;
      let satErrors = 0;

      const hold = () => { this.busy = true; };
      const free = () => { this.busy = false; };
      container.addEventListener('pointerdown', hold);
      window.addEventListener('pointerup', free);
      window.addEventListener('pointercancel', free);

      map.on('sourcedata', (e) => {
        if (e.sourceId === 'sat' && e.isSourceLoaded) {
          satReady = true;
          container.style.opacity = '1';
        }
      });

      // Fallback cleanly to Three.js WebGL Earth if offline/tiles blocked
      map.on('error', () => {
        satErrors++;
        if (!satReady && satErrors >= 2) {
          container.style.opacity = '0';
          container.style.pointerEvents = 'none';
        }
      });

      setTimeout(() => {
        if (!satReady) {
          container.style.opacity = '0';
          container.style.pointerEvents = 'none';
        }
      }, 4500);

      map.on('load', () => {
        // Once MapLibre loads its first frame, add glowing sector beacons
        for (const sector of SECTORS) {
          const el = document.createElement('div');
          el.className = 'earth-marker' + (sector.id === this.selectedSectorId ? ' selected' : '');
          el.title = `${sector.code}: ${sector.name}`;
          el.innerHTML = '<span class="earth-marker-pulse"></span><span class="earth-marker-core"></span>';
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            this.selectSector(sector.id);
            if (this.onSelectSector) this.onSelectSector(sector.id);
          });
          const marker = new window.maplibregl.Marker({ element: el })
            .setLngLat(sector.coords)
            .addTo(map);
          this.markers.set(sector.id, { marker, el });
        }

        const turn = (t) => {
          const s = Math.min(0.05, (t - this.last) / 1000);
          this.last = t;
          if (this.active && this.spin && !this.busy && !map.isZooming() && map.getZoom() < 4) {
            const c = map.getCenter();
            c.lng -= s * 8;
            map.jumpTo({ center: c });
          }
          requestAnimationFrame(turn);
        };
        requestAnimationFrame(turn);
      });
    } catch {
      // Fallback WebGL Earth handles rendering automatically
    }
  }

  toggleSpin() {
    this.spin = !this.spin;
    return this.spin;
  }

  setActive(isActive) {
    this.active = isActive;
    if (isActive && this.map) {
      setTimeout(() => this.map.resize(), 80);
    }
  }

  selectSector(sectorId, fly = true) {
    this.selectedSectorId = sectorId;
    for (const [id, item] of this.markers.entries()) {
      item.el.classList.toggle('selected', id === sectorId);
    }
    const sec = SECTORS.find((s) => s.id === sectorId) || SECTORS[0];
    if (fly && this.map) {
      this.map.flyTo({ center: sec.coords, zoom: 3.3, speed: 1.15, essential: true });
    }
  }

  resetToOrigin() {
    this.selectSector('malabar', false);
    if (this.map) {
      this.map.flyTo({ center: [76.3, 10], zoom: 1.9, speed: 1.2 });
    }
  }

  async playOrbitalDropZoom(sectorId) {
    const sec = SECTORS.find((s) => s.id === sectorId) || SECTORS[0];
    if (this.map) {
      this.map.flyTo({ center: sec.coords, zoom: 9.2, speed: 2.3, curve: 1.35, essential: true });
      await new Promise((r) => setTimeout(r, 750));
    } else {
      await new Promise((r) => setTimeout(r, 320));
    }
  }
}
