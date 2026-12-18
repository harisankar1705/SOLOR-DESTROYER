class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastPoisonTick = 0;
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, endFreq, dur, type = 'sine', vol = 0.14, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.18, vol = 0.12, filterFreq = 1200) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  playClick() {
    this.tone(760, 1080, 0.06, 'triangle', 0.08);
  }

  playAuthSuccess() {
    this.tone(440, 440, 0.12, 'triangle', 0.11, 0);
    this.tone(554.37, 554.37, 0.12, 'triangle', 0.11, 0.07);
    this.tone(659.25, 659.25, 0.18, 'triangle', 0.12, 0.14);
    this.tone(880, 880, 0.28, 'sine', 0.12, 0.22);
  }

  playWeapon(id) {
    switch (id) {
      case 0: // Venom Fang dart
        this.tone(920, 320, 0.09, 'sawtooth', 0.075);
        this.tone(1420, 620, 0.06, 'sine', 0.05);
        break;
      case 1: // Blight Flask lob
        this.tone(240, 520, 0.16, 'sine', 0.12);
        this.noise(0.11, 0.08, 1600);
        break;
      case 2: // Contagion Beam tick
        this.tone(310 + Math.random() * 70, 260, 0.07, 'sawtooth', 0.045);
        break;
      case 3: // Solar Igniter blast
        this.tone(220, 55, 0.24, 'square', 0.13);
        this.noise(0.22, 0.14, 700);
        break;
      case 4: // Serpent Crescent slash
        this.tone(620, 180, 0.19, 'triangle', 0.12);
        this.noise(0.16, 0.12, 2200);
        break;
      case 5: // Viper Scatter Shotgun
        this.tone(180, 48, 0.18, 'sawtooth', 0.15);
        this.noise(0.19, 0.16, 1200);
        break;
      case 6: // Cryo Railgun
        this.tone(1320, 160, 0.25, 'sawtooth', 0.14);
        this.tone(880, 220, 0.22, 'sine', 0.1);
        break;
    }
  }

  playSpinTick() {
    this.tone(980, 740, 0.032, 'triangle', 0.055);
  }

  playFlaskShatter() {
    this.noise(0.24, 0.16, 2900);
    this.tone(1280, 460, 0.18, 'sine', 0.09);
  }

  playToxicIgnition() {
    this.tone(160, 42, 0.36, 'sawtooth', 0.18);
    this.tone(520, 1180, 0.22, 'triangle', 0.12, 0.04);
    this.noise(0.32, 0.2, 950);
  }

  playPoisonTick() {
    const now = performance.now();
    if (now - this.lastPoisonTick < 220) return;
    this.lastPoisonTick = now;
    this.noise(0.05, 0.028, 3400);
  }

  playHit() {
    this.tone(540, 220, 0.045, 'triangle', 0.06);
  }

  playHeadshot() {
    this.tone(1320, 1760, 0.075, 'triangle', 0.11, 0);
    this.tone(1980, 2420, 0.09, 'sine', 0.09, 0.03);
  }

  playJump() {
    this.tone(190, 420, 0.11, 'sine', 0.065);
  }

  playKill() {
    this.tone(420, 790, 0.1, 'triangle', 0.1);
  }

  playDash() {
    this.noise(0.14, 0.1, 1800);
    this.tone(340, 880, 0.14, 'sine', 0.09);
  }

  playHeal() {
    this.tone(523.25, 783.99, 0.18, 'sine', 0.11, 0);
    this.tone(659.25, 1046.5, 0.24, 'sine', 0.11, 0.09);
  }

  playUltimate() {
    this.tone(140, 520, 0.35, 'sawtooth', 0.16, 0);
    this.tone(240, 60, 0.5, 'square', 0.16, 0.22);
    this.noise(0.45, 0.22, 1100);
  }

  playPraise() {
    this.tone(659.25, 659.25, 0.09, 'triangle', 0.09, 0);
    this.tone(880, 880, 0.11, 'triangle', 0.09, 0.07);
    this.tone(1174.66, 1174.66, 0.18, 'sine', 0.1, 0.14);
  }

  playHurt() {
    this.tone(150, 75, 0.16, 'sawtooth', 0.13);
  }

  playStoryCue(chapterIdx) {
    if (chapterIdx === 0) {
      this.tone(92, 46, 0.9, 'sawtooth', 0.11, 0);
      this.noise(0.5, 0.12, 620);
    } else if (chapterIdx === 1) {
      this.tone(220, 196, 0.38, 'sine', 0.08, 0);
      this.tone(440, 440, 0.12, 'triangle', 0.06, 0.25);
    } else if (chapterIdx === 2) {
      this.tone(138, 220, 0.65, 'triangle', 0.09, 0);
      this.noise(0.35, 0.07, 1400);
    } else {
      this.tone(523.25, 659.25, 0.24, 'triangle', 0.1, 0);
      this.tone(783.99, 1046.5, 0.45, 'sine', 0.12, 0.16);
    }
  }
}

export const sound = new SoundEngine();
