import * as THREE from 'three';

export function createHexArenaTextures(primaryHex = '#0d2633', accentHex = '#20f5a6') {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d');

  const emiCanvas = document.createElement('canvas');
  emiCanvas.width = size;
  emiCanvas.height = size;
  const ectx = emiCanvas.getContext('2d');

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Subtle metallic micro-grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Hexagonal bio-grid plating
  const r = 36;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);

  const drawHex = (cx, cy, radius, strokeCtx, color, lw) => {
    strokeCtx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i;
      const px = cx + Math.cos(ang) * radius;
      const py = cy + Math.sin(ang) * radius;
      if (i === 0) strokeCtx.moveTo(px, py);
      else strokeCtx.lineTo(px, py);
    }
    strokeCtx.closePath();
    strokeCtx.strokeStyle = color;
    strokeCtx.lineWidth = lw;
    strokeCtx.stroke();
  };

  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      drawHex(cx, cy, r - 2, ctx, 'rgba(255,255,255,0.08)', 2);
      drawHex(cx, cy, r - 5, ctx, 'rgba(0,0,0,0.35)', 1.5);
      if ((row + col) % 5 === 0) {
        drawHex(cx, cy, r - 3, ectx, accentHex, 1.8);
      }
    }
  }

  // Glowing conduit cross-lines
  ectx.strokeStyle = accentHex;
  ectx.lineWidth = 2;
  ectx.globalAlpha = 0.55;
  ectx.strokeRect(2, 2, size - 4, size - 4);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emiCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(9, 9);

  return { map, emissiveMap };
}

export function createSoftParticleTexture(innerColor = 'rgba(255,255,255,1)', midColor = 'rgba(120,255,150,0.5)') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.42, midColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createToxicPoolTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  g.addColorStop(0, 'rgba(165, 255, 65, 0.92)');
  g.addColorStop(0.5, 'rgba(22, 224, 118, 0.65)');
  g.addColorStop(0.82, 'rgba(138, 43, 226, 0.4)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Bubbling rings inside acid pool
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 20 + Math.random() * 82;
    const bx = 128 + Math.cos(a) * rad;
    const by = 128 + Math.sin(a) * rad;
    ctx.beginPath();
    ctx.arc(bx, by, 4 + Math.random() * 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(215, 255, 130, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

export function createHorizonEarthTexture(tintHex = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#092440');
  g.addColorStop(0.5, '#0c3b62');
  g.addColorStop(1, '#071d33');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#186b58';
  const landmasses = [
    [110, 90, 50, 32], [140, 150, 30, 42],
    [255, 78, 48, 25], [272, 135, 36, 45],
    [350, 95, 70, 38], [395, 165, 32, 24],
  ];
  for (const [x, y, rx, ry] of landmasses) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swirl cloud bands
  ctx.strokeStyle = 'rgba(220, 250, 255, 0.26)';
  ctx.lineWidth = 7;
  for (let y = 30; y < 230; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y - 16, 320, y + 18, 512, y - 6);
    ctx.stroke();
  }

  // City clusters glowing in accent
  ctx.fillStyle = tintHex;
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(Math.random() * 512, 35 + Math.random() * 185, 2, 2);
  }
  return new THREE.CanvasTexture(c);
}
