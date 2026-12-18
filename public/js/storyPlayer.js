import { sound } from './audio.js?v=6';

const STORY_CHAPTERS = [
  {
    id: 0,
    tag: 'DAY 00 // NON-EARTH ARRIVAL',
    pill: '01 · ARRIVAL',
    img: '/assets/story/scene1_invasion.jpg',
    ratioStart: 0.0,
    ratioEnd: 0.14,
    fx: 'invasion',
    zoomStart: 1.02,
    zoomEnd: 1.16,
    panX: -24,
    panY: -10,
    title: 'HUMANITY ERASED',
    subtitle: 'Day Zero — towering Non-Earth monoliths tore open the sky, erasing cities in blinding extermination beams.',
  },
  {
    id: 1,
    tag: 'YEAR 13 // LOCKED BUNKER',
    pill: '02 · 13 YEARS',
    img: '/assets/story/scene2_bunker13.jpg',
    ratioStart: 0.14,
    ratioEnd: 0.36,
    fx: 'bunker',
    zoomStart: 1.14,
    zoomEnd: 1.03,
    panX: 20,
    panY: 8,
    title: 'THIRTEEN YEARS UNDERGROUND',
    subtitle: 'Thirteen years in the dark — scratching tallies onto rusted steel while clinging to one photo of his sister and her son.',
  },
  {
    id: 2,
    tag: 'YEAR 13 // SURFACE SEARCH',
    pill: '03 · THE SEARCH',
    img: '/assets/story/scene3_search.jpg',
    ratioStart: 0.36,
    ratioEnd: 0.50,
    fx: 'ash',
    zoomStart: 1.03,
    zoomEnd: 1.17,
    panX: -18,
    panY: 12,
    title: 'INTO THE ASH',
    subtitle: 'When the blast hatch finally opened, Earth stood in ashes. Armed for war, he stepped out to hunt for survivors.',
  },
  {
    id: 3,
    tag: 'SIGNAL LOCK // CLASSIFIED LAB',
    pill: '04 · DISTRESS',
    img: '/assets/story/scene4_antarctica.jpg',
    ratioStart: 0.50,
    ratioEnd: 0.72,
    fx: 'antarctica',
    zoomStart: 1.04,
    zoomEnd: 1.2,
    panX: 16,
    panY: -14,
    title: 'TRACED TO A HIDDEN CRYO-LAB',
    subtitle: 'An encrypted distress signal locked onto two life signs: Target 01 Sister & Target 02 Nephew.',
  },
  {
    id: 4,
    tag: 'FINAL PROTOCOL // BIO-LAB 13',
    pill: '05 · RESCUE',
    img: '/assets/story/scene4_antarctica.jpg',
    ratioStart: 0.72,
    ratioEnd: 1.0,
    fx: 'antarctica',
    zoomStart: 1.06,
    zoomEnd: 1.22,
    panX: 12,
    panY: -10,
    title: 'HOLD ON, I AM COMING FOR YOU',
    subtitle: 'Clear 100 levels (1:10 tricky reverse clues) to unlock Antarctica Bio-Lab 13 and survive the Suicide Rescue!',
  },
];

const FALLBACK_DURATION = 9.0;

export class StoryVideoPlayer {
  constructor({ onClose, onTargetAntarctica, onOpenClues, getCampaignLevel } = {}) {
    this.onClose = onClose;
    this.onTargetAntarctica = onTargetAntarctica;
    this.onOpenClues = onOpenClues;
    this.getCampaignLevel = getCampaignLevel || (() => 0);

    this.modal = document.getElementById('story-modal');
    this.stageEl = document.getElementById('story-stage');
    this.video = document.getElementById('story-video');
    this.canvas = document.getElementById('story-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.titleEl = document.getElementById('story-chapter-title');
    this.tagEl = document.getElementById('story-chapter-tag');
    this.subEl = document.getElementById('story-subtitle');
    this.timeEl = document.getElementById('story-timecode');
    this.progressFill = document.getElementById('story-progress-fill');
    this.progressTrack = document.getElementById('story-progress-track');
    this.playPauseBtn = document.getElementById('story-playpause-btn');
    this.muteBtn = document.getElementById('story-mute-btn');
    this.chapterBar = document.getElementById('story-chapters-bar');

    this.images = new Map();
    this.particles = [];
    this.playing = false;
    this.paused = false;
    this.ended = false;
    this.useCanvasFallback = !this.video;
    this.elapsed = 0;
    this.lastFrame = 0;
    this.rafId = null;
    this.lastChapIdx = -1;

    this._initParticles();
    this._preloadImages();
    this._wireUi();
  }

  _duration() {
    if (!this.useCanvasFallback && this.video && Number.isFinite(this.video.duration) && this.video.duration > 0) {
      return this.video.duration;
    }
    return FALLBACK_DURATION;
  }

  _preloadImages() {
    for (const ch of STORY_CHAPTERS) {
      if (this.images.has(ch.img)) continue;
      const img = new Image();
      img.src = ch.img;
      this.images.set(ch.img, img);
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

  _activateCanvasFallback() {
    this.useCanvasFallback = true;
    this.stageEl?.classList.remove('has-video');
    this.video?.classList.add('hidden');
    this.canvas?.classList.remove('hidden');
    if (this.muteBtn) this.muteBtn.classList.add('hidden');
  }

  _wireUi() {
    if (this.chapterBar) {
      this.chapterBar.innerHTML = STORY_CHAPTERS.map(
        (ch, idx) => `<button type="button" class="story-chap-btn" data-chap="${idx}">${ch.pill}</button>`
      ).join('');
      this.chapterBar.querySelectorAll('.story-chap-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.playClick();
          this.jumpToChapter(Number(btn.dataset.chap));
        });
      });
    }

    if (this.video) {
      this.video.addEventListener('error', () => {
        this._activateCanvasFallback();
      });
      this.video.addEventListener('loadedmetadata', () => {
        this._syncTextAndAudio(true);
      });
      this.video.addEventListener('ended', () => {
        this.paused = true;
        this.ended = true;
        this.elapsed = this._duration();
        this._syncTextAndAudio();
        this._syncButtons();
      });
    }

    this.playPauseBtn?.addEventListener('click', () => {
      sound.playClick();
      if (!this.useCanvasFallback && this.video) {
        if (this.ended || this.video.ended) {
          this.ended = false;
          this.paused = false;
          this.video.currentTime = 0;
          this._playVideoSafe();
        } else if (this.video.paused) {
          this.paused = false;
          this._playVideoSafe();
        } else {
          this.video.pause();
          this.paused = true;
        }
        this._syncButtons();
        return;
      }

      if (this.ended) {
        this.elapsed = 0;
        this.ended = false;
        this.paused = false;
      } else {
        this.paused = !this.paused;
      }
      if (!this.paused) this.lastFrame = performance.now();
      this._syncButtons();
    });

    this.muteBtn?.addEventListener('click', () => {
      if (!this.video) return;
      this.video.muted = !this.video.muted;
      this._syncButtons();
    });

    this.progressTrack?.addEventListener('click', (e) => {
      const rect = this.progressTrack.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const targetTime = frac * this._duration();
      this.ended = false;
      this.elapsed = targetTime;
      if (!this.useCanvasFallback && this.video) {
        this.video.currentTime = targetTime;
      }
      this.lastChapIdx = -1;
      this._syncTextAndAudio();
      this._syncButtons();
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

  _playVideoSafe() {
    if (!this.video) return;
    const p = this.video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay with audio blocked before user gesture: retry muted smoothly
        this.video.muted = true;
        this._syncButtons();
        this.video.play().catch(() => {});
      });
    }
  }

  _syncButtons() {
    if (this.playPauseBtn) {
      if (this.ended) this.playPauseBtn.textContent = '↻ REPLAY VIDEO';
      else this.playPauseBtn.textContent = this.paused ? '▶ RESUME VIDEO' : '⏸ PAUSE';
    }
    if (this.muteBtn && this.video) {
      this.muteBtn.textContent = this.video.muted ? '🔇 UNMUTE STORY' : '🔊 AUDIO ON';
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
    const t = ch.ratioStart * this._duration() + 0.02;
    this.elapsed = t;
    this.ended = false;
    this.paused = false;
    this.lastChapIdx = -1;
    this.lastFrame = performance.now();
    if (!this.useCanvasFallback && this.video) {
      this.video.currentTime = t;
      this._playVideoSafe();
    }
    this._syncButtons();
    this._syncTextAndAudio();
  }

  open(startAt = 0) {
    if (!this.modal) return;
    this.playing = true;
    this.paused = false;
    this.ended = false;
    this.elapsed = startAt;
    this.lastChapIdx = -1;
    this.modal.classList.remove('hidden');
    localStorage.setItem('earth_story_seen_v1', '1');

    if (!this.useCanvasFallback && this.video) {
      this.stageEl?.classList.add('has-video');
      this.video.classList.remove('hidden');
      this.canvas?.classList.add('hidden');
      this.muteBtn?.classList.remove('hidden');
      this.video.muted = Boolean(sound.muted);
      try {
        this.video.currentTime = startAt;
      } catch {
        // Seek deferred until metadata resolves
      }
      this._playVideoSafe();
    } else {
      this._preloadImages();
      this._activateCanvasFallback();
    }

    this._syncButtons();
    this._syncTextAndAudio();
    this.lastFrame = performance.now();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this._loop(this.lastFrame);
  }

  stop() {
    this.playing = false;
    this.paused = false;
    if (this.video) {
      this.video.pause();
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.modal?.classList.add('hidden');
  }

  _currentChapter() {
    const dur = Math.max(0.1, this._duration());
    const frac = Math.max(0, Math.min(0.9999, this.elapsed / dur));
    for (let i = STORY_CHAPTERS.length - 1; i >= 0; i--) {
      if (frac >= STORY_CHAPTERS[i].ratioStart) return STORY_CHAPTERS[i];
    }
    return STORY_CHAPTERS[0];
  }

  _syncTextAndAudio(silentCue = false) {
    const ch = this._currentChapter();
    if (ch.id !== this.lastChapIdx) {
      this.lastChapIdx = ch.id;
      if (this.tagEl) this.tagEl.textContent = ch.tag;
      if (this.titleEl) this.titleEl.textContent = ch.title;
      if (this.subEl) this.subEl.textContent = ch.subtitle;
      this.chapterBar?.querySelectorAll('.story-chap-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.chap) === ch.id);
      });
      if (this.useCanvasFallback && !silentCue) {
        sound.playStoryCue(ch.id);
      }
    }

    const dur = Math.max(0.1, this._duration());
    if (this.progressFill) {
      this.progressFill.style.width = `${Math.min(100, (this.elapsed / dur) * 100)}%`;
    }
    if (this.timeEl) {
      const fmt = (sec) => {
        const s = Math.max(0, Math.floor(sec));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      };
      this.timeEl.textContent = `${fmt(this.elapsed)} / ${fmt(dur)}`;
    }
  }

  _loop(now) {
    if (!this.playing) return;
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (!this.useCanvasFallback && this.video) {
      this.elapsed = this.video.currentTime || 0;
      this._syncTextAndAudio();
      return;
    }

    if (!this.paused) {
      this.elapsed += dt;
      if (this.elapsed >= FALLBACK_DURATION) {
        this.elapsed = FALLBACK_DURATION;
        this.paused = true;
        this.ended = true;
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
    const cStart = ch.ratioStart * FALLBACK_DURATION;
    const cEnd = ch.ratioEnd * FALLBACK_DURATION;
    const localDur = Math.max(0.1, cEnd - cStart);
    const u = Math.max(0, Math.min(1, (this.elapsed - cStart) / localDur));

    const img = this.images.get(ch.img);
    if (img && img.complete && img.naturalWidth > 0) {
      const zoom = ch.zoomStart + (ch.zoomEnd - ch.zoomStart) * u;
      const drawW = W * zoom;
      const drawH = H * zoom;
      const ox = (W - drawW) * 0.5 + ch.panX * u;
      const oy = (H - drawH) * 0.5 + ch.panY * u;
      const fadeIn = Math.min(1, (this.elapsed - cStart) / 0.65);
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.drawImage(img, ox, oy, drawW, drawH);
      ctx.restore();
    }

    ctx.save();
    for (const pt of this.particles) {
      if (!this.paused) {
        pt.x = (pt.x + pt.vx * dt + W) % W;
        pt.y = (pt.y + pt.vy * dt + H) % H;
      }
      ctx.fillStyle = `rgba(195, 210, 225, ${pt.a * 0.65})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
