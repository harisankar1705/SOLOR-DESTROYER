import { sound } from './audio.js?v=6';

const STORY_CHAPTERS = [
  {
    id: 0,
    tag: 'DAY 00 // NON-EARTH ARRIVAL',
    pill: '01 · ARRIVAL',
    img: '/assets/story/scene1_invasion.jpg',
    start: 0.0,
    end: 8.5,
    fx: 'invasion',
    zoomStart: 1.02,
    zoomEnd: 1.16,
    panX: -24,
    panY: -10,
    title: 'HUMANITY ERASED',
    subtitle: 'Before the collapse, towering Non-Earth monoliths tore open the night sky—erasing entire cities in blinding extermination beams.',
  },
  {
    id: 1,
    tag: 'YEAR 13 // LOCKED BUNKER',
    pill: '02 · 13 YEARS',
    img: '/assets/story/scene2_bunker13.jpg',
    start: 8.5,
    end: 17.5,
    fx: 'bunker',
    zoomStart: 1.14,
    zoomEnd: 1.03,
    panX: 20,
    panY: 8,
    title: 'THIRTEEN YEARS UNDERGROUND',
    subtitle: 'He barely escaped into a sealed concrete bunker. For thirteen lonely years he scratched tallies into rusted steel, holding onto one torn photo of his sister and her son.',
  },
  {
    id: 2,
    tag: 'YEAR 13 // SURFACE SEARCH',
    pill: '03 · THE SEARCH',
    img: '/assets/story/scene3_search.jpg',
    start: 17.5,
    end: 25.5,
    fx: 'ash',
    zoomStart: 1.03,
    zoomEnd: 1.17,
    panX: -18,
    panY: 12,
    title: 'INTO THE ASH',
    subtitle: 'When the blast hatch finally opened, Earth had fallen silent. Armed with salvaged bio-toxin gear, he set out across ruined sectors searching for his sister and her boy.',
  },
  {
    id: 3,
    tag: 'SIGNAL LOCK // CLASSIFIED LAB',
    pill: '04 · ENCRYPTED',
    img: '/assets/story/scene4_antarctica.jpg',
    start: 25.5,
    end: 34.0,
    fx: 'antarctica',
    zoomStart: 1.04,
    zoomEnd: 1.2,
    panX: 16,
    panY: -14,
    title: 'TRACED TO A HIDDEN CRYO-LAB',
    subtitle: 'Through corrupted satellite noise, his scanner caught an encrypted distress pulse from his sister and her son. Clear 100 levels—unlocking 1 reverse clue every 10 levels (1:10)—to unmask its hidden coordinates.',
  },
];

const TOTAL_DURATION = 34.0;

export class StoryVideoPlayer {
  constructor({ onClose, onTargetAntarctica, onOpenClues, getCampaignLevel } = {}) {
    this.onClose = onClose;
    this.onTargetAntarctica = onTargetAntarctica;
    this.onOpenClues = onOpenClues;
    this.getCampaignLevel = getCampaignLevel || (() => 0);

    this.modal = document.getElementById('story-modal');
    this.canvas = document.getElementById('story-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.titleEl = document.getElementById('story-chapter-title');
    this.tagEl = document.getElementById('story-chapter-tag');
    this.subEl = document.getElementById('story-subtitle');
    this.timeEl = document.getElementById('story-timecode');
    this.progressFill = document.getElementById('story-progress-fill');
    this.progressTrack = document.getElementById('story-progress-track');
    this.playPauseBtn = document.getElementById('story-playpause-btn');
    this.chapterBar = document.getElementById('story-chapters-bar');

    this.images = new Map();
    this.particles = [];
    this.playing = false;
    this.paused = false;
    this.elapsed = 0;
    this.lastFrame = 0;
    this.rafId = null;
    this.lastChapIdx = -1;

    this._initParticles();
    this._preloadImages();
    this._wireUi();
  }

  _preloadImages() {
    for (const ch of STORY_CHAPTERS) {
      const img = new Image();
      img.src = ch.img;
      this.images.set(ch.id, img);
    }
  }

  _initParticles() {
    this.particles = [];
    for (let i = 0; i < 65; i++) {
      this.particles.push({
        x: Math.random() * 1280,
        y: Math.random() * 720,
        r: 1.2 + Math.random() * 2.8,
        vx: -25 + Math.random() * 50,
        vy: 18 + Math.random() * 65,
        a: 0.25 + Math.random() * 0.6,
      });
    }
  }

  _wireUi() {
    if (this.chapterBar) {
      this.chapterBar.innerHTML = STORY_CHAPTERS.map(
        (ch, idx) => `<button type="button" class="story-chap-btn" data-chap="${idx}">${ch.pill}</button>`
      ).join('');
      this.chapterBar.querySelectorAll('.story-chap-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.playClick();
          const idx = Number(btn.dataset.chap);
          this.jumpToChapter(idx);
        });
      });
    }

    this.playPauseBtn?.addEventListener('click', () => {
      sound.playClick();
      this.paused = !this.paused;
      if (!this.paused) this.lastFrame = performance.now();
      this._syncButtons();
    });

    this.progressTrack?.addEventListener('click', (e) => {
      const rect = this.progressTrack.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      this.elapsed = frac * TOTAL_DURATION;
      this.lastChapIdx = -1;
      this._syncTextAndAudio();
    });

    document.getElementById('story-skip-btn')?.addEventListener('click', () => {
      sound.playClick();
      this.stop();
      this.onClose?.();
    });

    document.getElementById('story-antarctica-btn')?.addEventListener('click', () => {
      const campLvl = Number(this.getCampaignLevel() || 0);
      this.stop();
      if (campLvl >= 100) {
        sound.playAuthSuccess();
        this.onTargetAntarctica?.();
      } else {
        sound.playClick();
        this.onOpenClues?.();
      }
    });
  }

  _syncButtons() {
    if (this.playPauseBtn) {
      this.playPauseBtn.textContent = this.paused ? '▶ RESUME VIDEO' : '⏸ PAUSE';
    }
    const actionBtn = document.getElementById('story-antarctica-btn');
    if (actionBtn) {
      const campLvl = Number(this.getCampaignLevel() || 0);
      const clues = Math.min(10, Math.floor(campLvl / 10));
      actionBtn.textContent =
        campLvl >= 100
          ? '❄ DEPLOY TO ANTARCTICA LAB'
          : `🔐 VIEW 1:10 REVERSE CLUES (${clues}/10)`;
    }
  }

  jumpToChapter(idx) {
    const ch = STORY_CHAPTERS[idx];
    if (!ch) return;
    this.elapsed = ch.start + 0.02;
    this.paused = false;
    this.lastChapIdx = -1;
    this.lastFrame = performance.now();
    this._syncButtons();
    this._syncTextAndAudio();
  }

  open(startAt = 0) {
    if (!this.modal) return;
    this._preloadImages();
    this.elapsed = startAt;
    this.playing = true;
    this.paused = false;
    this.lastChapIdx = -1;
    this.modal.classList.remove('hidden');
    localStorage.setItem('earth_story_seen_v1', '1');
    this._syncButtons();
    this._syncTextAndAudio();
    this.lastFrame = performance.now();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this._loop(this.lastFrame);
  }

  stop() {
    this.playing = false;
    this.paused = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.modal?.classList.add('hidden');
  }

  _currentChapter() {
    for (let i = STORY_CHAPTERS.length - 1; i >= 0; i--) {
      if (this.elapsed >= STORY_CHAPTERS[i].start) return STORY_CHAPTERS[i];
    }
    return STORY_CHAPTERS[0];
  }

  _syncTextAndAudio() {
    const ch = this._currentChapter();
    if (ch.id !== this.lastChapIdx) {
      this.lastChapIdx = ch.id;
      if (this.tagEl) this.tagEl.textContent = ch.tag;
      if (this.titleEl) this.titleEl.textContent = ch.title;
      if (this.subEl) this.subEl.textContent = ch.subtitle;
      this.chapterBar?.querySelectorAll('.story-chap-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.chap) === ch.id);
      });
      sound.playStoryCue(ch.id);
    }
    if (this.progressFill) {
      this.progressFill.style.width = `${Math.min(100, (this.elapsed / TOTAL_DURATION) * 100)}%`;
    }
    if (this.timeEl) {
      const sCur = Math.floor(this.elapsed);
      const sTot = Math.floor(TOTAL_DURATION);
      this.timeEl.textContent = `00:${String(sCur).padStart(2, '0')} / 00:${String(sTot).padStart(2, '0')}`;
    }
  }

  _loop(now) {
    if (!this.playing) return;
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (!this.paused) {
      this.elapsed += dt;
      if (this.elapsed >= TOTAL_DURATION) {
        this.elapsed = TOTAL_DURATION - 0.05;
        this.paused = true;
        this._syncButtons();
      }
      this._syncTextAndAudio();
    }

    this._renderFrame(dt, now * 0.001);
  }

  _renderFrame(dt, tSec) {
    const ctx = this.ctx;
    if (!ctx) return;
    const W = 1280;
    const H = 720;
    ctx.fillStyle = '#03070e';
    ctx.fillRect(0, 0, W, H);

    const ch = this._currentChapter();
    const localDur = Math.max(0.1, ch.end - ch.start);
    const u = Math.max(0, Math.min(1, (this.elapsed - ch.start) / localDur));

    // Draw current painting with Ken Burns zoom + pan
    const img = this.images.get(ch.id);
    if (img && img.complete && img.naturalWidth > 0) {
      const zoom = ch.zoomStart + (ch.zoomEnd - ch.zoomStart) * u;
      const drawW = W * zoom;
      const drawH = H * zoom;
      const ox = (W - drawW) * 0.5 + ch.panX * u;
      const oy = (H - drawH) * 0.5 + ch.panY * u;
      const fadeIn = Math.min(1, (this.elapsed - ch.start) / 0.65);
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.drawImage(img, ox, oy, drawW, drawH);
      ctx.restore();
    }

    // Chapter atmospheric FX animations
    ctx.save();
    if (ch.fx === 'invasion') {
      // Sweeping Non-Earth extermination beams
      for (let b = 0; b < 3; b++) {
        const bx = ((b * 390 + tSec * 120) % (W + 180)) - 90;
        const beamGrad = ctx.createLinearGradient(bx - 35, 0, bx + 35, 0);
        beamGrad.addColorStop(0, 'rgba(255,46,99,0)');
        beamGrad.addColorStop(0.5, b === 1 ? 'rgba(56,189,248,0.28)' : 'rgba(255,46,99,0.26)');
        beamGrad.addColorStop(1, 'rgba(255,46,99,0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(bx - 35, 0, 70, H);
      }
    } else if (ch.fx === 'bunker') {
      // Flickering emerald CRT bunker glow & scanlines
      const pulse = 0.05 + Math.abs(Math.sin(tSec * 4.5)) * 0.06;
      ctx.fillStyle = `rgba(32, 245, 166, ${pulse})`;
      ctx.fillRect(0, 0, W, H);
    } else if (ch.fx === 'antarctica') {
      // Pulsing Antarctica Lab Radar Target Reticle
      const rx = W * 0.68;
      const ry = H * 0.48;
      const rad = 42 + Math.sin(tSec * 5) * 8;
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx - 65, ry); ctx.lineTo(rx - 18, ry);
      ctx.moveTo(rx + 18, ry); ctx.lineTo(rx + 65, ry);
      ctx.moveTo(rx, ry - 65); ctx.lineTo(rx, ry - 18);
      ctx.moveTo(rx, ry + 18); ctx.lineTo(rx, ry + 65);
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.92)';
      ctx.font = 'bold 16px monospace';
      const unlocked = Number(this.getCampaignLevel() || 0) >= 100;
      const reticleTxt = unlocked
        ? 'UNLOCKED: ANTARCTICA BIO-LAB 13 [SISTER & SON]'
        : `SIGNAL LOCK: [CLASSIFIED LAB] // DECRYPT ${Math.min(10, Math.floor(Number(this.getCampaignLevel() || 0) / 10))}/10 REVERSE CLUES`;
      ctx.fillText(reticleTxt, rx - 245, ry - 62);
    }

    // Moving ash / ember / blizzard snow particles
    for (const pt of this.particles) {
      if (!this.paused) {
        const xMult = ch.fx === 'antarctica' ? 4.2 : 1.0;
        const yMult = ch.fx === 'invasion' ? -0.9 : 1.0;
        pt.x = (pt.x + pt.vx * xMult * dt + W) % W;
        pt.y = (pt.y + pt.vy * yMult * dt + H) % H;
      }
      ctx.fillStyle =
        ch.fx === 'invasion'
          ? `rgba(255, 130, 60, ${pt.a})`
          : ch.fx === 'antarctica'
          ? `rgba(215, 248, 255, ${pt.a})`
          : `rgba(195, 210, 225, ${pt.a * 0.65})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle film letterbox & CRT scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.fillRect(0, 0, W, 38);
    ctx.fillRect(0, H - 38, W, 38);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 38; y < H - 38; y += 6) {
      ctx.fillRect(0, y, W, 2);
    }

    // Top-left live tactical archive watermark
    const recBlink = Math.sin(tSec * 5) > 0;
    ctx.fillStyle = recBlink ? '#ff2e63' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(36, 62, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(230, 246, 255, 0.85)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`EARTH ARCHIVE CAM // ${ch.tag}`, 52, 67);
    ctx.restore();
  }
}
