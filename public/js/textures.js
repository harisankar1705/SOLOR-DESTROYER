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

export function createBuildingFacadeTextures(wallHex = '#0d1928', accentHex = '#20f5a6') {
  const w = 256;
  const h = 512;
  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const ctx = diff.getContext('2d');

  const emi = document.createElement('canvas');
  emi.width = w;
  emi.height = h;
  const ectx = emi.getContext('2d');

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Structural horizontal floor slabs & vertical pillars
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  for (let y = 0; y < h; y += 32) {
    ctx.fillRect(0, y, w, 6);
  }
  for (let x = 0; x < w; x += 64) {
    ctx.fillRect(x, 0, 8, h);
  }

  // Lower armored bunker plinth
  ctx.fillStyle = '#09111c';
  ctx.fillRect(0, h - 72, w, 72);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, h - 76, w, 4);
  ectx.fillStyle = accentHex;
  ectx.fillRect(0, h - 76, w, 4);

  // Illuminated window grid
  for (let row = 1; row < 13; row++) {
    const wy = row * 32 + 10;
    for (let col = 0; col < 8; col++) {
      const wx = col * 32 + 10;
      const litRoll = Math.random();
      if (litRoll > 0.32) {
        const winColor = litRoll > 0.85 ? '#ffd670' : litRoll > 0.6 ? '#b8f3ff' : accentHex;
        ctx.fillStyle = winColor;
        ctx.fillRect(wx, wy, 14, 14);
        ectx.fillStyle = winColor;
        ectx.fillRect(wx, wy, 14, 14);
      } else {
        ctx.fillStyle = '#050b14';
        ctx.fillRect(wx, wy, 14, 14);
      }
    }
  }

  // Vertical neon accent strips on building corners
  ectx.fillStyle = accentHex;
  ectx.fillRect(2, 16, 4, h - 96);
  ectx.fillRect(w - 6, 16, 4, h - 96);

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emi);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

export function createLandingPadTexture(accentHex = '#20f5a6') {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = 256;
  const cy = 256;

  ctx.clearRect(0, 0, size, size);

  // Outer caution dashed ring
  ctx.save();
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 8;
  ctx.setLineDash([22, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inner circle
  ctx.strokeStyle = 'rgba(255, 203, 71, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 178, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle dark steel pad fill
  ctx.fillStyle = 'rgba(6, 15, 26, 0.42)';
  ctx.beginPath();
  ctx.arc(cx, cy, 172, 0, Math.PI * 2);
  ctx.fill();

  // Drop-Zone "H" tactical insignia
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.36;
  ctx.fillRect(cx - 56, cy - 64, 24, 128);
  ctx.fillRect(cx + 32, cy - 64, 24, 128);
  ctx.fillRect(cx - 56, cy - 12, 112, 24);

  // 4 directional chevron pointers
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((Math.PI / 2) * i);
    ctx.beginPath();
    ctx.moveTo(-18, -206);
    ctx.lineTo(0, -224);
    ctx.lineTo(18, -206);
    ctx.strokeStyle = '#ffcb47';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates weathered charcoal leather diffuse and bump maps (with muddy hem patina)
 * for the Plague Doctor trench coat, capelet, and hat.
 */
export function createPlagueLeatherTextures() {
  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const ctx = diff.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d');

  // Vertical coat gradient: rich weathered charcoal-slate on top -> warm umber dust near bottom hem
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.0, '#322e2b');
  baseGrad.addColorStop(0.55, '#2b2826');
  baseGrad.addColorStop(0.78, '#383029');
  baseGrad.addColorStop(1.0, '#5a4533');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle vertical leather folds & specular crease streaks
  for (let i = 0; i < 18; i++) {
    const x = (i / 18) * size + (Math.sin(i * 3.1) * 8);
    const w = 14 + (i % 4) * 5;
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,245,232,0.085)' : 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - w, 0, w * 2, size);

    const bg = bctx.createLinearGradient(x - w, 0, x + w, 0);
    bg.addColorStop(0, 'rgba(128,128,128,0)');
    bg.addColorStop(0.5, i % 2 === 0 ? 'rgba(210,210,210,0.35)' : 'rgba(55,55,55,0.35)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bg;
    bctx.fillRect(x - w, 0, w * 2, size);
  }

  // Diagonal leather wear creases & sleeve wrinkles
  for (let i = 0; i < 48; i++) {
    const y = (i * 37) % size;
    const x = (i * 73) % size;
    const len = 36 + (i % 5) * 20;
    const tilt = ((i % 3) - 1) * 10;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(235,220,200,0.05)' : 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + tilt, x + len, y + tilt * 0.3);
    ctx.stroke();

    bctx.strokeStyle = i % 2 === 0 ? 'rgba(185,185,185,0.35)' : 'rgba(70,70,70,0.35)';
    bctx.lineWidth = 2.5;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.quadraticCurveTo(x + len * 0.5, y + tilt, x + len, y + tilt * 0.3);
    bctx.stroke();
  }

  // Fine pebbled leather grain + muddy bottom hem splatters
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197 + (i % 13) * 29) % size;
    const y = (i * 313 + (i % 17) * 41) % size;
    const isLight = i % 3 === 0;
    ctx.fillStyle = isLight ? 'rgba(255,245,230,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = isLight ? 'rgba(165,165,165,0.22)' : 'rgba(90,90,90,0.22)';
    bctx.fillRect(x, y, 2, 2);
  }

  for (let i = 0; i < 160; i++) {
    const x = (i * 109) % size;
    const y = size * 0.72 + ((i * 53) % (size * 0.28));
    const r = 3 + (i % 9);
    ctx.fillStyle = 'rgba(116, 86, 58, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap };
}

/**
 * Generates worn warm-brown saddle leather texture for belt, pouches, gloves, and boots.
 */
export function createSaddleLeatherTexture(baseHex = '#664d3b', edgeHex = '#3c2c21') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, baseHex);
  g.addColorStop(0.55, '#584132');
  g.addColorStop(1, edgeHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = (i * 131) % size;
    const y = (i * 211) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,210,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle stitched border lines
  ctx.strokeStyle = 'rgba(218, 192, 160, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.strokeRect(8, 8, size - 16, size - 16);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a woven white-and-charcoal checkered keffiyeh scarf texture.
 */
export function createCheckeredScarfTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e8e4dc';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const ix = (x / cell) | 0;
      const iy = (y / cell) | 0;
      if ((ix + iy) % 2 === 0) {
        ctx.fillStyle = '#2d3138';
        ctx.fillRect(x, y, cell, cell);
      } else {
        ctx.fillStyle = 'rgba(70, 74, 82, 0.28)';
        ctx.fillRect(x + 2, y + 2, cell - 4, 2);
      }
    }
  }

  // Subtle diagonal fabric weave grain
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < size; i += 4) {
    ctx.fillRect(i, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates subtle micro-hex tactical bodysuit texture for armored hero rigs.
 */
export function createHexArmorTexture(baseHex = '#1d222b', lineHex = '#384252') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.45;
  const r = 14;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const px = cx + Math.cos(ang) * (r - 1.5);
        const py = cy + Math.sin(ang) * (r - 1.5);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates weathered asphalt road + reddish-brown Kerala scrapyard shoulders for Malabar.
 */
export function createMalabarRoadTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Earthy Kerala laterite scrapyard soil base
  ctx.fillStyle = '#4c3424';
  ctx.fillRect(0, 0, size, size);

  // Subtle patchy moss & dusty earth variations
  for (let i = 0; i < 650; i++) {
    const x = (i * 257) % size;
    const y = (i * 419) % size;
    const r = 8 + (i % 24);
    ctx.fillStyle = i % 5 === 0
      ? 'rgba(46, 74, 38, 0.28)'
      : i % 2 === 0
        ? 'rgba(92, 62, 42, 0.25)'
        : 'rgba(32, 22, 16, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main wide asphalt highway running down the middle (u: 0.31 .. 0.69)
  const roadX = size * 0.31;
  const roadW = size * 0.38;

  // Gravel shoulder transition
  const shL = ctx.createLinearGradient(roadX - 38, 0, roadX + 12, 0);
  shL.addColorStop(0, 'rgba(76, 52, 36, 0)');
  shL.addColorStop(1, 'rgba(42, 44, 48, 0.92)');
  ctx.fillStyle = shL;
  ctx.fillRect(roadX - 38, 0, 50, size);

  const shR = ctx.createLinearGradient(roadX + roadW - 12, 0, roadX + roadW + 38, 0);
  shR.addColorStop(0, 'rgba(42, 44, 48, 0.92)');
  shR.addColorStop(1, 'rgba(76, 52, 36, 0)');
  ctx.fillStyle = shR;
  ctx.fillRect(roadX + roadW - 12, 0, 50, size);

  // Asphalt surface
  ctx.fillStyle = '#25282e';
  ctx.fillRect(roadX, 0, roadW, size);

  // Side lane leading off to Madhu Chettan's Tea Shop (left-upper bank)
  ctx.fillStyle = '#332d28';
  ctx.fillRect(size * 0.14, size * 0.24, size * 0.2, size * 0.18);

  // Asphalt grit, cracks & dark oil stains
  for (let i = 0; i < 4200; i++) {
    const x = roadX + ((i * 173) % roadW);
    const y = (i * 317) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 24; i++) {
    const cx = roadX + 30 + ((i * 97) % (roadW - 60));
    const cy = (i * 149) % size;
    ctx.strokeStyle = 'rgba(10, 12, 14, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ((i % 3) - 1) * 28, cy + 32);
    ctx.lineTo(cx + ((i % 2) === 0 ? 18 : -16), cy + 62);
    ctx.stroke();
  }

  // Faded broken yellow/white highway center lane dashes & side edge lines
  ctx.fillStyle = 'rgba(228, 218, 190, 0.48)';
  ctx.fillRect(roadX + 10, 0, 5, size);
  ctx.fillRect(roadX + roadW - 15, 0, 5, size);

  ctx.fillStyle = 'rgba(242, 198, 84, 0.68)';
  for (let y = 18; y < size; y += 64) {
    ctx.fillRect(size * 0.5 - 4, y, 8, 36);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates weathered galvanized corrugated tin sheet texture with rust patches.
 */
export function createCorrugatedTinTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  for (let x = 0; x < size; x += 12) {
    const g = ctx.createLinearGradient(x, 0, x + 12, 0);
    g.addColorStop(0, '#444b52');
    g.addColorStop(0.5, '#8c969e');
    g.addColorStop(1, '#3e444a');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 12, size);
  }

  // Rust streaks & grime spots
  for (let i = 0; i < 42; i++) {
    const x = (i * 61) % size;
    const y = (i * 89) % size;
    const rw = 8 + (i % 18);
    const rh = 14 + (i % 34);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 58, 28, 0.38)' : 'rgba(65, 36, 20, 0.25)';
    ctx.fillRect(x, y, rw, rh);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates the white cracked tea shop signboard with bold black Malayalam text
 * ("മധു ചേട്ടന്റെ ചായക്കട") and dotted black fog speckles.
 */
export function createMadhuTeaShopBoardTexture() {
  const w = 768;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  function drawBoard() {
    // Off-white painted wooden/metal board
    ctx.fillStyle = '#f3f1eb';
    ctx.fillRect(0, 0, w, h);

    // Subtle weathered edge frame
    ctx.strokeStyle = '#1e1e1e';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Bold black Malayalam lettering: "മധു ചേട്ടന്റെ ചായക്കട"
    ctx.fillStyle = '#0e0e0e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = 'മധു ചേട്ടന്റെ ചായക്കട';
    let fontSize = 54;
    ctx.font = `800 ${fontSize}px "Noto Sans Malayalam", "Nirmala UI", "Kartika", sans-serif`;
    while (ctx.measureText(label).width > w - 70 && fontSize > 26) {
      fontSize -= 2;
      ctx.font = `800 ${fontSize}px "Noto Sans Malayalam", "Nirmala UI", "Kartika", sans-serif`;
    }
    ctx.fillText(label, w / 2, h / 2 + 4);

    // Realistic board cracks & split fractures
    const cracks = [
      [[28, 8], [72, 68], [58, 128], [105, 196]],
      [[640, 10], [608, 76], [634, 134], [590, 212], [612, 248]],
      [[290, 248], [312, 194], [296, 152]],
      [[472, 8], [456, 52], [478, 86]],
      [[756, 168], [696, 198], [662, 248]],
    ];
    for (const pts of cracks) {
      ctx.strokeStyle = '#1b1b1b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0,0,0,0.32)';
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    // Chipped corner crack mark at bottom-right
    ctx.fillStyle = '#242220';
    ctx.beginPath();
    ctx.moveTo(w - 44, h);
    ctx.lineTo(w, h - 38);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Dotted black soot/fog speckles across the board ("BLACK FOG ON IT LIKE DOTS")
    for (let i = 0; i < 1900; i++) {
      const seedA = (i * 199 + 31) % 997;
      const seedB = (i * 353 + 17) % 991;
      let dx = (seedA / 997) * w;
      let dy = (seedB / 991) * h;
      // Concentrate dark dot-fog clusters around edges and diagonally across corners
      const edgeWeight = Math.abs(dx - w * 0.5) / (w * 0.5) + Math.abs(dy - h * 0.5) / (h * 0.5);
      if (i % 3 !== 0 && edgeWeight < 0.72) {
        dx = dx < w * 0.5 ? dx * 0.48 : w - (w - dx) * 0.48;
      }
      const r = 0.8 + ((i * 7) % 26) * 0.11;
      const alpha = 0.18 + ((i * 13) % 55) * 0.012;
      ctx.fillStyle = `rgba(10, 10, 12, ${Math.min(0.88, alpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBoard();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      drawBoard();
      tex.needsUpdate = true;
    }).catch(() => {});
  }

  return tex;
}

/**
 * Generates an atmospheric gradient sky-dome texture with horizon haze and cloud wisps
 * for realistic 360-degree look-around in TPS/FPS modes.
 */
export function createSkyDomeTexture(topHex = '#041224', midHex = '#0c2d4a', horizonHex = '#19455e') {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, topHex);
  g.addColorStop(0.42, midHex);
  g.addColorStop(0.62, horizonHex);
  g.addColorStop(1.0, '#040910');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft wispy atmospheric cloud bands
  for (let i = 0; i < 42; i++) {
    const cx = ((i * 193) % w);
    const cy = 120 + ((i * 67) % 180);
    const rx = 70 + (i % 5) * 32;
    const ry = 10 + (i % 4) * 6;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(180, 225, 255, 0.11)');
    cg.addColorStop(1, 'rgba(180, 225, 255, 0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates weathered reinforced concrete texture with hazard stripe for tactical barriers.
 */
export function createConcreteJerseyTexture(stripeHex = '#eab308') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#474f59';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2600; i++) {
    const x = (i * 131) % size;
    const y = (i * 227) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Caution stripe near bottom base
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, size - 44, size, 30);
  ctx.fillStyle = stripeHex;
  for (let x = -32; x < size + 32; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, size - 44);
    ctx.lineTo(x + 16, size - 44);
    ctx.lineTo(x + 4, size - 14);
    ctx.lineTo(x - 12, size - 14);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates rain-slicked Neo-Tokyo Shibuya Scramble road & cyber-grid plaza textures
 * with alternating pink (#ff2e93) and purple (#a855f7) neon lane markers and circuits.
 */
export function createTokyoCyberRoadTexture(pinkHex = '#ff2e93', purpleHex = '#a855f7') {
  const size = 1024;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const ctx = diff.getContext('2d');

  const emi = document.createElement('canvas');
  emi.width = size;
  emi.height = size;
  const ectx = emi.getContext('2d');

  // Dark cyberpunk obsidian sidewalk & asphalt base
  ctx.fillStyle = '#0d0718';
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Subtle dark tile pavement grid in outer quadrants
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.14)';
  ctx.lineWidth = 2;
  for (let p = 0; p < size; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  // Main dark wet asphalt cross-avenues (N-S & E-W) + diagonal scramble plaza
  const roadW = size * 0.34;
  const roadStart = (size - roadW) * 0.5;
  ctx.fillStyle = '#120d22';
  ctx.fillRect(roadStart, 0, roadW, size);
  ctx.fillRect(0, roadStart, size, roadW);

  // Central octagonal Shibuya Scramble junction surface
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.255, 0, Math.PI * 2);
  ctx.fillStyle = '#140e27';
  ctx.fill();

  // Rain-slicked wet puddle reflections tinted alternating pink & purple
  for (let i = 0; i < 65; i++) {
    const px = ((i * 211 + 43) % (size - 80)) + 40;
    const py = ((i * 337 + 71) % (size - 80)) + 40;
    const pr = 18 + (i % 28);
    const tone = i % 2 === 0 ? 'rgba(255, 46, 147, 0.08)' : 'rgba(168, 85, 247, 0.09)';
    const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Asphalt micro-grain
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197) % size;
    const y = (i * 313) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Helper to paint glowing lines on both diffuse and emissive canvases
  const paintNeonRect = (x, y, w, h, color, emiAlpha = 0.92) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ectx.save();
    ectx.globalAlpha = emiAlpha;
    ectx.fillStyle = color;
    ectx.fillRect(x, y, w, h);
    ectx.restore();
  };

  // Alternating pink & purple neon curb strips bordering avenues
  const segLen = 48;
  const segGap = 14;
  for (let pos = 16, idx = 0; pos < size - 16; pos += segLen + segGap, idx++) {
    const inCenter = pos > roadStart - 20 && pos < roadStart + roadW + 20;
    if (inCenter) continue;
    const colA = idx % 2 === 0 ? pinkHex : purpleHex;
    const colB = idx % 2 === 0 ? purpleHex : pinkHex;
    // Vertical road curbs
    paintNeonRect(roadStart - 6, pos, 6, segLen, colA);
    paintNeonRect(roadStart + roadW, pos, 6, segLen, colB);
    // Horizontal road curbs
    paintNeonRect(pos, roadStart - 6, segLen, 6, colB);
    paintNeonRect(pos, roadStart + roadW, segLen, 6, colA);
  }

  // Alternating pink & purple center dashed lane dividers
  for (let pos = 22, idx = 0; pos < size - 22; pos += 56, idx++) {
    if (pos > size * 0.28 && pos < size * 0.72) continue;
    const col = idx % 2 === 0 ? pinkHex : purpleHex;
    paintNeonRect(size * 0.5 - 3, pos, 6, 32, col, 0.85);
    paintNeonRect(pos, size * 0.5 - 3, 32, 6, col, 0.85);
  }

  // Shibuya Scramble Zebra Crosswalks (4 cardinal crossings + crisp neon borders)
  const drawCrosswalk = (cx, cy, angle, spanW, stripeCount) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ectx.save();
    ectx.translate(cx, cy);
    ectx.rotate(angle);

    const step = spanW / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const sx = -spanW * 0.5 + i * step + 4;
      const col = i % 2 === 0 ? 'rgba(255, 224, 245, 0.72)' : 'rgba(232, 212, 255, 0.68)';
      ctx.fillStyle = col;
      ctx.fillRect(sx, -24, step - 10, 48);

      const trimCol = i % 2 === 0 ? pinkHex : purpleHex;
      ctx.fillStyle = trimCol;
      ctx.fillRect(sx, -28, step - 10, 4);
      ctx.fillRect(sx, 24, step - 10, 4);

      ectx.globalAlpha = 0.75;
      ectx.fillStyle = trimCol;
      ectx.fillRect(sx, -28, step - 10, 4);
      ectx.fillRect(sx, 24, step - 10, 4);
    }
    ctx.restore();
    ectx.restore();
  };

  drawCrosswalk(size * 0.5, size * 0.27, 0, roadW * 0.84, 10);
  drawCrosswalk(size * 0.5, size * 0.73, 0, roadW * 0.84, 10);
  drawCrosswalk(size * 0.27, size * 0.5, Math.PI / 2, roadW * 0.84, 10);
  drawCrosswalk(size * 0.73, size * 0.5, Math.PI / 2, roadW * 0.84, 10);

  // Diagonal scramble crosswalk accents in the heart of Shibuya plaza
  drawCrosswalk(size * 0.5, size * 0.5, Math.PI / 4, size * 0.34, 9);
  drawCrosswalk(size * 0.5, size * 0.5, -Math.PI / 4, size * 0.34, 9);

  // Concentric alternating pink & purple cyber-roundabout arcs
  const ringSegs = 24;
  for (let i = 0; i < ringSegs; i++) {
    const a0 = (i / ringSegs) * Math.PI * 2 + 0.03;
    const a1 = ((i + 1) / ringSegs) * Math.PI * 2 - 0.03;
    const col = i % 2 === 0 ? pinkHex : purpleHex;
    for (const cTarget of [ctx, ectx]) {
      cTarget.save();
      cTarget.strokeStyle = col;
      cTarget.lineWidth = 6;
      cTarget.beginPath();
      cTarget.arc(size * 0.5, size * 0.5, size * 0.215, a0, a1);
      cTarget.stroke();
      cTarget.restore();
    }
  }

  // Glowing cyber-circuit traces in the 4 outer corner city blocks (alternating pink & purple)
  const blockCenters = [
    [size * 0.16, size * 0.16],
    [size * 0.84, size * 0.16],
    [size * 0.16, size * 0.84],
    [size * 0.84, size * 0.84],
  ];
  blockCenters.forEach(([bx, by], bIdx) => {
    const col = bIdx % 2 === 0 ? pinkHex : purpleHex;
    const altCol = bIdx % 2 === 0 ? purpleHex : pinkHex;
    for (const target of [ctx, ectx]) {
      target.save();
      target.strokeStyle = col;
      target.lineWidth = 3;
      target.strokeRect(bx - 108, by - 108, 216, 216);
      target.strokeStyle = altCol;
      target.lineWidth = 2.5;
      target.strokeRect(bx - 76, by - 76, 152, 152);
      target.restore();
    }
  });

  // Japanese painted road stencils ("止まれ" / "東京" / "02")
  const drawRoadMark = (text, x, y, rot, color) => {
    for (const target of [ctx, ectx]) {
      target.save();
      target.translate(x, y);
      target.rotate(rot);
      target.fillStyle = color;
      target.font = '900 32px "Noto Sans JP", "Yu Gothic UI", "Meiryo", sans-serif';
      target.textAlign = 'center';
      target.textBaseline = 'middle';
      target.globalAlpha = target === ectx ? 0.55 : 0.8;
      target.fillText(text, 0, 0);
      target.restore();
    }
  };
  drawRoadMark('止まれ', size * 0.5 - 70, size * 0.17, 0, pinkHex);
  drawRoadMark('東京 02', size * 0.5 + 70, size * 0.83, Math.PI, purpleHex);
  drawRoadMark('電脳街', size * 0.17, size * 0.5 + 70, Math.PI / 2, purpleHex);
  drawRoadMark('渋谷', size * 0.83, size * 0.5 - 70, -Math.PI / 2, pinkHex);

  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emi);
  return { map, emissiveMap };
}

/**
 * Generates glowing Japanese cyberpunk neon signboard textures (vertical or horizontal)
 * with alternating pink & purple neon borders, scanlines, and kanji typography.
 */
export function createTokyoNeonSignTexture({
  kanji = '電脳都市',
  subtext = 'ネオ東京',
  badge = '24時間',
  primaryHex = '#ff2e93',
  secondaryHex = '#a855f7',
  bgHex = '#090314',
  vertical = false,
} = {}) {
  const w = vertical ? 256 : 512;
  const h = vertical ? 512 : 256;
  const jpFont = '"Noto Sans JP", "Yu Gothic UI", "Meiryo", "MS Gothic", sans-serif';

  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const ctx = diff.getContext('2d');

  const emi = document.createElement('canvas');
  emi.width = w;
  emi.height = h;
  const ectx = emi.getContext('2d');

  function drawSign() {
    for (const [cTarget, isEmi] of [[ctx, false], [ectx, true]]) {
      cTarget.fillStyle = isEmi ? '#040108' : bgHex;
      cTarget.fillRect(0, 0, w, h);

      // Subtle cyberpunk horizontal scanlines
      cTarget.fillStyle = isEmi ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.035)';
      for (let y = 0; y < h; y += 6) {
        cTarget.fillRect(0, y, w, 2);
      }

      // Outer primary neon border + inner alternating secondary border
      cTarget.strokeStyle = primaryHex;
      cTarget.lineWidth = 8;
      cTarget.strokeRect(10, 10, w - 20, h - 20);

      cTarget.strokeStyle = secondaryHex;
      cTarget.lineWidth = 4;
      cTarget.strokeRect(22, 22, w - 44, h - 44);

      // Alternating pink/purple neon header & footer bars
      const segs = 6;
      const barW = (w - 56) / segs;
      for (let i = 0; i < segs; i++) {
        cTarget.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
        cTarget.fillRect(28 + i * barW, 28, barW - 4, 8);
        cTarget.fillRect(28 + i * barW, h - 36, barW - 4, 8);
      }

      // Glowing Japanese typography
      cTarget.save();
      cTarget.textAlign = 'center';
      cTarget.textBaseline = 'middle';
      cTarget.shadowBlur = isEmi ? 16 : 10;

      if (vertical) {
        const chars = Array.from(kanji);
        const stepY = (h - 160) / Math.max(1, chars.length);
        const fontPx = chars.length > 4 ? 46 : 56;
        cTarget.font = `900 ${fontPx}px ${jpFont}`;
        chars.forEach((ch, idx) => {
          const chColor = idx % 2 === 0 ? primaryHex : secondaryHex;
          cTarget.fillStyle = chColor;
          cTarget.shadowColor = chColor;
          cTarget.fillText(ch, w * 0.5, 92 + idx * stepY);
        });
        cTarget.fillStyle = secondaryHex;
        cTarget.shadowColor = secondaryHex;
        cTarget.font = `900 24px ${jpFont}`;
        cTarget.fillText(subtext, w * 0.5, h - 62);
      } else {
        cTarget.fillStyle = primaryHex;
        cTarget.shadowColor = primaryHex;
        cTarget.font = `900 58px ${jpFont}`;
        cTarget.fillText(kanji, w * 0.5, h * 0.42);

        // Japanese promo pill badge + subtitle
        cTarget.fillStyle = secondaryHex;
        cTarget.shadowColor = secondaryHex;
        cTarget.font = `800 26px ${jpFont}`;
        cTarget.fillText(`${subtext} ・ ${badge}`, w * 0.5, h * 0.74);
      }
      cTarget.restore();
    }
  }

  drawSign();
  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emi);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      drawSign();
      map.needsUpdate = true;
      emissiveMap.needsUpdate = true;
    }).catch(() => {});
  }

  return { map, emissiveMap };
}

/**
 * Generates widescreen Japanese cyberpunk mega-billboards for Tokyo skyscrapers and avenues.
 */
export function createTokyoBillboardTexture({
  titleJp = '渋谷電脳都市',
  subtitleJp = 'ネオ東京・桜防衛網',
  stampJp = '深夜営業',
  primaryHex = '#ff2e93',
  secondaryHex = '#a855f7',
} = {}) {
  const w = 640;
  const h = 320;
  const jpFont = '"Noto Sans JP", "Yu Gothic UI", "Meiryo", "MS Gothic", sans-serif';

  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const ctx = diff.getContext('2d');

  const emi = document.createElement('canvas');
  emi.width = w;
  emi.height = h;
  const ectx = emi.getContext('2d');

  function drawBillboard() {
    for (const [cTarget, isEmi] of [[ctx, false], [ectx, true]]) {
      cTarget.fillStyle = isEmi ? '#04010a' : '#0b0318';
      cTarget.fillRect(0, 0, w, h);

      // Diagonal cyberpunk neon accent stripes on left side
      for (let i = 0; i < 6; i++) {
        cTarget.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
        cTarget.globalAlpha = isEmi ? 0.35 : 0.25;
        cTarget.beginPath();
        cTarget.moveTo(20 + i * 24, h);
        cTarget.lineTo(50 + i * 24, h);
        cTarget.lineTo(130 + i * 24, 0);
        cTarget.lineTo(100 + i * 24, 0);
        cTarget.closePath();
        cTarget.fill();
      }
      cTarget.globalAlpha = 1;

      // Scanline overlay
      cTarget.fillStyle = 'rgba(0,0,0,0.28)';
      for (let y = 0; y < h; y += 5) cTarget.fillRect(0, y, w, 2);

      // Alternating pink & purple segmented frame border
      const segW = (w - 32) / 10;
      for (let i = 0; i < 10; i++) {
        cTarget.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
        cTarget.fillRect(16 + i * segW, 12, segW - 4, 8);
        cTarget.fillRect(16 + i * segW, h - 20, segW - 4, 8);
      }
      cTarget.strokeStyle = secondaryHex;
      cTarget.lineWidth = 6;
      cTarget.strokeRect(12, 12, w - 24, h - 24);

      // Right-hand holographic emblem circle
      cTarget.save();
      cTarget.strokeStyle = primaryHex;
      cTarget.lineWidth = 4;
      cTarget.beginPath();
      cTarget.arc(w - 92, h * 0.48, 52, 0, Math.PI * 2);
      cTarget.stroke();
      cTarget.strokeStyle = secondaryHex;
      cTarget.lineWidth = 3;
      cTarget.beginPath();
      cTarget.arc(w - 92, h * 0.48, 36, 0, Math.PI * 2);
      cTarget.stroke();
      cTarget.fillStyle = primaryHex;
      cTarget.font = `900 32px ${jpFont}`;
      cTarget.textAlign = 'center';
      cTarget.textBaseline = 'middle';
      cTarget.fillText('東京', w - 92, h * 0.48);
      cTarget.restore();

      // Main Japanese billboard headline + subtitle + vertical stamp seal
      cTarget.save();
      cTarget.textAlign = 'left';
      cTarget.textBaseline = 'middle';
      cTarget.shadowBlur = isEmi ? 18 : 10;

      cTarget.fillStyle = primaryHex;
      cTarget.shadowColor = primaryHex;
      cTarget.font = `900 66px ${jpFont}`;
      cTarget.fillText(titleJp, 40, h * 0.4);

      cTarget.fillStyle = secondaryHex;
      cTarget.shadowColor = secondaryHex;
      cTarget.font = `800 30px ${jpFont}`;
      cTarget.fillText(subtitleJp, 42, h * 0.7);

      // Stamp box on bottom-right
      cTarget.fillStyle = primaryHex;
      cTarget.fillRect(w - 166, h - 76, 134, 38);
      cTarget.fillStyle = '#090212';
      cTarget.shadowBlur = 0;
      cTarget.textAlign = 'center';
      cTarget.font = `900 22px ${jpFont}`;
      cTarget.fillText(stampJp, w - 99, h - 57);
      cTarget.restore();
    }
  }

  drawBillboard();
  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emi);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      drawBillboard();
      map.needsUpdate = true;
      emissiveMap.needsUpdate = true;
    }).catch(() => {});
  }

  return { map, emissiveMap };
}

/**
 * Generates an animated skyscraper "Window Screen" texture that mirrors live combat telemetry
 * (player & enemy positions, pulse waveforms, holographic Tokyo scan, and scrolling Japanese ticker)
 * behind physical skyscraper window mullions.
 */
export function createTokyoMirrorScreenController(primaryHex = '#ff2e93', secondaryHex = '#a855f7') {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const jpFont = '"Noto Sans JP", "Yu Gothic UI", "Meiryo", "MS Gothic", sans-serif';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  function update(tSec = 0, telemetry = null) {
    ctx.fillStyle = '#070212';
    ctx.fillRect(0, 0, size, size);

    // Subtle alternating pink/purple glowing background wash
    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, 'rgba(255, 46, 147, 0.16)');
    bgGrad.addColorStop(0.5, 'rgba(18, 6, 36, 0.85)');
    bgGrad.addColorStop(1, 'rgba(168, 85, 247, 0.18)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Top scrolling Japanese broadcast header across top window strip
    ctx.fillStyle = 'rgba(255, 46, 147, 0.22)';
    ctx.fillRect(0, 14, size, 52);
    ctx.save();
    ctx.fillStyle = primaryHex;
    ctx.font = `900 26px ${jpFont}`;
    ctx.textBaseline = 'middle';
    const ticker = '渋谷電脳監視網 // ライブ投影ミラー // ネオ東京02区 // 桜防衛プロトコル // ';
    const scrollX = -((tSec * 68) % 680);
    ctx.fillText(ticker + ticker, scrollX, 40);
    ctx.restore();

    // Central Mirror Feed: Live Arena Tactical Echo mirroring Hero, Enemies & Cyber-Rings!
    const cx = size * 0.5;
    const cy = size * 0.48;
    const rad = 132;

    // Rotating radar sweep cone
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tSec * 1.4);
    const sweep = ctx.createLinearGradient(0, 0, rad, 0);
    sweep.addColorStop(0, 'rgba(255, 46, 147, 0.45)');
    sweep.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = sweep;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rad, -0.35, 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Concentric alternating pink & purple mirror rings
    for (let r = 0; r < 3; r++) {
      ctx.strokeStyle = r % 2 === 0 ? primaryHex : secondaryHex;
      ctx.lineWidth = r === 0 ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rad - r * 38, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs & Japanese cardinal markers inside mirror screen
    ctx.strokeStyle = 'rgba(245, 208, 254, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad);
    ctx.stroke();

    // Mirror Hero & Enemy positions from live arena state
    const arenaR = telemetry?.arenaRadius || 34;
    const scale = (rad - 10) / arenaR;
    const enemies = telemetry?.enemies || [];
    for (const en of enemies) {
      const ex = cx + (en.x || 0) * scale;
      const ez = cy + (en.z || 0) * scale;
      ctx.fillStyle = en.type === 'boss' ? '#ff2e93' : '#c084fc';
      ctx.beginPath();
      ctx.arc(ex, ez, en.type === 'boss' ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();
    }

    const hx = cx + (telemetry?.heroX || 0) * scale;
    const hz = cy + (telemetry?.heroZ || 0) * scale;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = primaryHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hz, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pulsing Japanese "ミラー投影" (LIVE MIRROR) badge & animated audio spectrum bars at bottom windows
    ctx.fillStyle = secondaryHex;
    ctx.font = `900 22px ${jpFont}`;
    ctx.textAlign = 'center';
    ctx.fillText('ミラー投影中 // 東京０２', cx, size - 118);

    const barCount = 16;
    const barSlot = (size - 64) / barCount;
    for (let i = 0; i < barCount; i++) {
      const amp = 0.28 + 0.72 * Math.abs(Math.sin(tSec * 4.2 + i * 0.65));
      const bh = 14 + amp * 52;
      ctx.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
      ctx.fillRect(32 + i * barSlot + 3, size - 24 - bh, barSlot - 6, bh);
    }

    // Physical skyscraper window mullion grid over the entire screen so building windows act as the screen!
    ctx.fillStyle = 'rgba(7, 2, 16, 0.78)';
    for (let x = 0; x <= size; x += 64) {
      ctx.fillRect(x - 3, 0, 6, size);
    }
    for (let y = 0; y <= size; y += 64) {
      ctx.fillRect(0, y - 4, size, 8);
    }

    // Subtle scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1.5);

    tex.needsUpdate = true;
  }

  update(0, null);
  return { map: tex, update };
}

/**
 * Generates dark obsidian-glass Tokyo skyscraper facade textures with alternating
 * pink and purple floor light bands, window grids, and corner LED rails.
 */
export function createTokyoBuildingFacadeTextures(primaryHex = '#ff2e93', secondaryHex = '#a855f7') {
  const w = 256;
  const h = 512;
  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const ctx = diff.getContext('2d');

  const emi = document.createElement('canvas');
  emi.width = w;
  emi.height = h;
  const ectx = emi.getContext('2d');

  ctx.fillStyle = '#0b0618';
  ctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Dark glass steel curtain-wall mullions
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let x = 0; x < w; x += 32) {
    ctx.fillRect(x, 0, 4, h);
  }

  // Alternating horizontal pink & purple neon floor bands
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    ctx.fillStyle = '#05020d';
    ctx.fillRect(0, y, w, 6);
    if (row % 2 === 0) {
      const bandColor = (row / 2) % 2 === 0 ? primaryHex : secondaryHex;
      ctx.fillStyle = bandColor;
      ctx.fillRect(0, y + 1, w, 3);
      ectx.fillStyle = bandColor;
      ectx.fillRect(0, y + 1, w, 3);
    }
  }

  // Illuminated skyscraper windows alternating pink, purple & soft ice highlights
  for (let row = 1; row < 14; row++) {
    const wy = row * 32 + 10;
    const rowPrimary = row % 2 === 0 ? primaryHex : secondaryHex;
    for (let col = 0; col < 8; col++) {
      const wx = col * 32 + 8;
      const hash = ((row * 37 + col * 53) % 17);
      if (hash > 4) {
        const winCol = hash > 14 ? '#f5d0fe' : hash % 2 === 0 ? rowPrimary : (row % 2 === 0 ? secondaryHex : primaryHex);
        ctx.fillStyle = winCol;
        ctx.fillRect(wx, wy, 16, 13);
        ectx.fillStyle = winCol;
        ectx.fillRect(wx, wy, 16, 13);
      } else {
        ctx.fillStyle = '#06030e';
        ctx.fillRect(wx, wy, 16, 13);
      }
    }
  }

  // Vertical corner LED neon edges (left primary, right secondary)
  ctx.fillStyle = primaryHex;
  ctx.fillRect(2, 8, 5, h - 16);
  ectx.fillStyle = primaryHex;
  ectx.fillRect(2, 8, 5, h - 16);

  ctx.fillStyle = secondaryHex;
  ctx.fillRect(w - 7, 8, 5, h - 16);
  ectx.fillStyle = secondaryHex;
  ectx.fillRect(w - 7, 8, 5, h - 16);

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emi);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

/**
 * Generates an atmospheric cyberpunk sky dome gradient with pink & purple neon smog glow.
 */
export function createTokyoSkyDomeTexture() {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#090214');
  g.addColorStop(0.36, '#1a0733');
  g.addColorStop(0.56, '#380b4f');
  g.addColorStop(0.68, '#4e0f4c');
  g.addColorStop(1.0, '#080210');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Alternating pink & purple neon cloud haze wisps across the night sky
  for (let i = 0; i < 48; i++) {
    const cx = (i * 193) % w;
    const cy = 150 + ((i * 67) % 165);
    const rx = 80 + (i % 5) * 34;
    const ry = 12 + (i % 4) * 7;
    const glow = i % 2 === 0 ? 'rgba(255, 46, 147, 0.14)' : 'rgba(168, 85, 247, 0.15)';
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, glow);
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates grim weathered concrete prison yard flagstones with dried crimson blood stains & rust drains.
 */
export function createRussiaPrisonYardTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#201c1d';
  ctx.fillRect(0, 0, size, size);

  // Grimy stone prison yard slab grid & cracks
  for (let gx = 0; gx < size; gx += 64) {
    for (let gy = 0; gy < size; gy += 64) {
      const tone = 28 + ((gx * 7 + gy * 13) % 12);
      ctx.fillStyle = `rgb(${tone + 4}, ${tone}, ${tone})`;
      ctx.fillRect(gx + 1, gy + 1, 62, 62);
    }
  }

  // Paint splatter noise + dark crimson blood pools & drag marks
  for (let i = 0; i < 42; i++) {
    const bx = (i * 119 + 41) % size;
    const by = (i * 173 + 27) % size;
    const r = 10 + (i % 5) * 9;
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, r);
    g.addColorStop(0, 'rgba(138, 12, 24, 0.85)');
    g.addColorStop(0.55, 'rgba(85, 6, 14, 0.55)');
    g.addColorStop(1, 'rgba(40, 4, 8, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();

    if (i % 3 === 0) {
      ctx.strokeStyle = 'rgba(155, 16, 30, 0.52)';
      ctx.lineWidth = 3 + (i % 4);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 26 - (i % 19), by + 18);
      ctx.stroke();
    }
  }

  // Faded prison yard perimeter warning line
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.4)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates weathered prison concrete wall texture coated with dark crimson blood smears, handprints, and claw drags.
 */
export function createRussiaBloodWallTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Damp scarred concrete
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#363335');
  bg.addColorStop(0.65, '#2b2729');
  bg.addColorStop(1, '#1a1416');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Concrete seams and rust drip lines
  ctx.strokeStyle = 'rgba(15, 12, 14, 0.55)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Large smeared bloodstains, splatters, and vertical blood drips down wall
  for (let i = 0; i < 24; i++) {
    const sx = 24 + ((i * 89) % (w - 48));
    const sy = 50 + ((i * 53) % (h - 90));
    const sr = 14 + (i % 4) * 11;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, 'rgba(165, 12, 26, 0.92)');
    g.addColorStop(0.6, 'rgba(105, 8, 18, 0.72)');
    g.addColorStop(1, 'rgba(60, 4, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();

    // Vertical blood drips & claw smear streaks
    for (let d = 0; d < 4; d++) {
      const dx = sx + (d - 1.5) * 6;
      const len = 24 + ((i * 19 + d * 23) % 85);
      ctx.strokeStyle = 'rgba(130, 10, 22, 0.85)';
      ctx.lineWidth = 2 + (d % 2);
      ctx.beginPath();
      ctx.moveTo(dx, sy);
      ctx.lineTo(dx + (d % 2 === 0 ? 1 : -1), Math.min(h, sy + len));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates frozen steel floor textures for the hidden Antarctica Bio-Lab 13.
 */
export function createAntarcticaLabFloorTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0c1a2a';
  ctx.fillRect(0, 0, size, size);

  // Cryo steel deck panel seams
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }

  // Frost patches & subtle alarm streaks
  for (let i = 0; i < 36; i++) {
    const fx = (i * 137) % size;
    const fy = (i * 97) % size;
    const r = 20 + (i % 5) * 14;
    const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, r);
    g.addColorStop(0, i % 6 === 0 ? 'rgba(244, 63, 94, 0.22)' : 'rgba(186, 230, 253, 0.24)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const emi = document.createElement('canvas');
  emi.width = size;
  emi.height = size;
  const ectx = emi.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, size, size);
  ectx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
  ectx.lineWidth = 2;
  ectx.strokeRect(24, 24, size - 48, size - 48);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emi);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(4, 4);

  return { map, emissiveMap };
}

export function createAntarcticaMonitorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#061220';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#f43f5e';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('ANTARCTICA // BIO-LAB 13', 28, 52);

  ctx.fillStyle = '#22d3ee';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('SOS SIGNAL MATCH: SISTER & SON', 28, 102);
  ctx.fillStyle = '#fde047';
  ctx.font = '18px monospace';
  ctx.fillText('STASIS WING BREACHED - 13 YRS AGO', 28, 146);
  ctx.fillStyle = '#34f5c5';
  ctx.fillText('STATUS: ELIMINATE SUBJECT-ZERO ARCHITECT', 28, 198);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
