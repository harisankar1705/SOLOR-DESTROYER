import { sound } from './audio.js?v=6';

const PRAISE_BANK = {
  drop: [
    { pose: 'brief', badge: 'ORBITAL DROP', quote: 'Touchdown confirmed, Ace! Coat the swarm in Venom and show them Earth’s finest!' },
    { pose: 'praise', badge: 'COMMS LINKED', quote: 'Looking sharp in that plague coat and mask! I’m right on your channel—let’s purge this sector!' },
  ],
  poisonFirst: [
    { pose: 'praise', badge: 'TOXIC ARTISTRY', quote: 'Ooh, look at that emerald toxin eat right through them! Brilliant bio-tactics!' },
    { pose: 'praise', badge: 'VENOM MASTER', quote: 'That Blight cloud melted the whole pack—you make chemistry look deadly gorgeous!' },
  ],
  ignition: [
    { pose: 'hype', badge: 'TOXIC IGNITION!', quote: 'VENOM + SOLAR IGNITION?! Genius combo, Ace! That shockwave lit up my sensors!' },
    { pose: 'hype', badge: 'CRITICAL COMBO!', quote: 'Boom! Detonating poisoned targets like a pro—keep chaining those reactions!' },
  ],
  streak5: [
    { pose: 'praise', badge: '5x STREAK!', quote: 'Five down without breaking a sweat! Your aim is ridiculously crisp today!' },
    { pose: 'praise', badge: 'ACE FOOTWORK', quote: 'Clean dashes, lethal toxins—Earth Command couldn’t ask for a sharper vanguard!' },
  ],
  streak12: [
    { pose: 'hype', badge: '12x UNSTOPPABLE!', quote: 'TWELVE IN A ROW?! You’re dancing through that swarm like a legend!' },
    { pose: 'hype', badge: 'VIRULENT ACE!', quote: 'My threat radar can’t even keep up with you! Pure perfection out there!' },
  ],
  bossSpawn: [
    { pose: 'brief', badge: 'ANTAGONIST BREACH', quote: 'High-speed Apex hostiles detected! Stay mobile—watch for ground telegraph rings!' },
  ],
  bossKill: [
    { pose: 'hype', badge: 'ANTAGONIST SLAIN!', quote: 'ANTAGONIST DOWN! Incredible evasion and precision, Operator!' },
  ],
  waveClear: [
    { pose: 'praise', badge: 'WAVE CLEARED!', quote: 'Sector scrubbed spotless! Catch your breath and upgrade your arsenal in the Bio-Armory!' },
    { pose: 'hype', badge: 'FLAWLESS CLEAR!', quote: 'Every last hostile neutralized! I knew putting you on lead drop was the best call!' },
  ],
  ultimate: [
    { pose: 'hype', badge: 'ORBITAL BARRAGE!', quote: 'Satellite Plague Grid fired on your mark! Look at those emerald pillars rain!' },
  ],
  manual: [
    { pose: 'praise', badge: 'LYRA CHEERING', quote: 'You’ve got this, Ace! Stack Venom with [1] or [2], then shatter them with [4] Solar Igniter!' },
    { pose: 'hype', badge: 'MORALE BOOST!', quote: 'Remember—Phase Dash [Space] gives brief invulnerability, and I’m cheering every shot!' },
    { pose: 'brief', badge: 'TACTICAL TIP', quote: 'Pro tip: Blight Flask [2] melts heavy Juggernaut armor by +35%—drop one under bosses!' },
  ],
};

const SPRITES = {
  praise: '/assets/characters/lyra-praise.png',
  hype: '/assets/characters/lyra-hype.png',
  brief: '/assets/characters/lyra-brief.png',
};

export class PraiseDirector {
  constructor() {
    this.miniBtn = document.getElementById('lyra-minimized-btn');
    this.popup = document.getElementById('lyra-popup');
    this.img = document.getElementById('lyra-popup-img');
    this.badge = document.getElementById('lyra-badge');
    this.quote = document.getElementById('lyra-quote');
    this.bonusChip = document.getElementById('lyra-bonus-chip');
    this.sparkles = document.getElementById('lyra-sparkles');

    this.hideTimer = null;
    this.lastTriggerAt = 0;
    this.manualIndex = 0;
  }

  trigger(category, options = {}) {
    const now = performance.now();
    const minCooldown = options.force ? 0 : 4200;
    if (now - this.lastTriggerAt < minCooldown && !options.priority) return;

    const list = PRAISE_BANK[category] || PRAISE_BANK.manual;
    const item = category === 'manual'
      ? list[this.manualIndex++ % list.length]
      : list[Math.floor(Math.random() * list.length)];

    this.lastTriggerAt = now;
    if (this.hideTimer) clearTimeout(this.hideTimer);

    this.img.src = SPRITES[item.pose] || SPRITES.praise;
    this.badge.textContent = options.badge || item.badge;
    this.quote.textContent = options.quote || item.quote;

    if (options.bonusText) {
      this.bonusChip.textContent = options.bonusText;
      this.bonusChip.classList.remove('hidden');
    } else {
      this.bonusChip.classList.add('hidden');
    }

    this.miniBtn.classList.add('hidden');
    this.popup.classList.remove('hidden', 'leaving');
    // Force animation replay
    void this.popup.offsetWidth;
    this.spawnSparkles(item.pose === 'hype' ? 14 : 9);
    sound.playPraise();

    const duration = options.duration || 4000;
    this.hideTimer = setTimeout(() => this.hide(), duration);
  }

  hide() {
    if (!this.popup || this.popup.classList.contains('hidden')) return;
    this.popup.classList.add('leaving');
    setTimeout(() => {
      this.popup.classList.add('hidden');
      this.popup.classList.remove('leaving');
      this.miniBtn.classList.remove('hidden');
    }, 300);
  }

  spawnSparkles(count) {
    if (!this.sparkles) return;
    this.sparkles.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'spark-p';
      const ang = Math.random() * Math.PI * 2;
      const dist = 36 + Math.random() * 68;
      s.style.left = `${40 + Math.random() * 110}px`;
      s.style.top = `${45 + Math.random() * 120}px`;
      s.style.background = i % 2 === 0 ? '#20f5a6' : '#ffcb47';
      s.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      s.style.setProperty('--dy', `${Math.sin(ang) * dist - 20}px`);
      this.sparkles.appendChild(s);
    }
  }
}
