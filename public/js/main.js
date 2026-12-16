import { api } from './api.js';
import { sound } from './audio.js';
import { EarthGlobeController, SECTORS } from './earthGlobe.js';
import { PraiseDirector } from './praise.js';
import { EarthArenaGame } from './game3d.js';
import { WEAPONS, upgradeCost } from './weapons.js';

const globe = new EarthGlobeController();
const praise = new PraiseDirector();

let currentUser = null;
let selectedSectorId = 'malabar';
let saveDebounce = null;

// Screen references
const screens = {
  auth: document.getElementById('auth-screen'),
  globe: document.getElementById('globe-screen'),
  arena: document.getElementById('arena-screen'),
};

function setPhase(phase) {
  document.body.className = `phase-${phase}`;
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === phase);
  });
  globe.setActive(phase !== 'arena');
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

async function refreshLeaderboard() {
  const listEl = document.getElementById('auth-leaderboard-list');
  if (!listEl) return;
  const rows = await api.fetchLeaderboard();
  if (!rows.length) {
    listEl.innerHTML = '<div class="lb-empty">No orbital records yet—be the first!</div>';
    return;
  }
  listEl.innerHTML = rows
    .slice(0, 4)
    .map(
      (r, idx) =>
        `<div class="lb-row"><span>#${idx + 1} ${escapeHtml(r.displayName || r.username)}</span><strong>${Number(r.bestScore || 0).toLocaleString()}</strong></div>`
    )
    .join('');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function syncProfileToHub() {
  if (!currentUser) return;
  const st = currentUser.stats;
  document.getElementById('hub-operator-name').textContent = currentUser.displayName || currentUser.username;
  document.getElementById('hub-operator-rank').textContent = `LVL ${st.level} · ${(st.faction || 'venom').toUpperCase()}`;
  document.getElementById('hub-operator-credits').textContent = `◈ ${st.credits}`;
  document.getElementById('hub-best-score').textContent = Number(st.bestScore || 0).toLocaleString();
  document.getElementById('hub-best-wave').textContent = st.highestWave || 1;
  document.getElementById('hub-poison-kills').textContent = st.poisonKills || 0;
}

function renderSectorCards() {
  const container = document.getElementById('sector-list');
  container.innerHTML = SECTORS.map(
    (sec) => `
    <button class="sector-card ${sec.id === selectedSectorId ? 'active' : ''}" data-sector="${sec.id}">
      <div>
        <strong>${sec.name}</strong>
        <small>${sec.code} · ${sec.coordsLabel}</small>
      </div>
      <span class="mono-label emerald">▶</span>
    </button>`
  ).join('');

  container.querySelectorAll('.sector-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      selectSector(btn.dataset.sector, true);
    });
  });
}

function selectSector(id, fly = true) {
  selectedSectorId = id;
  const sec = SECTORS.find((s) => s.id === id) || SECTORS[0];
  document.getElementById('selected-sector-code').textContent = sec.code;
  document.getElementById('selected-sector-coords').textContent = sec.coordsLabel;
  document.getElementById('selected-sector-name').textContent = sec.name;
  document.getElementById('selected-sector-desc').textContent = sec.desc;
  document.getElementById('selected-sector-hazard').textContent = sec.hazard;
  document.getElementById('selected-sector-diff').textContent = sec.threat;

  document.querySelectorAll('.sector-card').forEach((c) => c.classList.toggle('active', c.dataset.sector === id));
  globe.selectSector(id, fly);
}

function enterGlobeHub(user) {
  currentUser = user;
  selectedSectorId = user.stats?.preferredSector || 'malabar';
  syncProfileToHub();
  renderSectorCards();
  selectSector(selectedSectorId, true);
  setPhase('globe');
}

function saveStatsDebounced(extra = {}) {
  if (!currentUser) return;
  Object.assign(currentUser.stats, extra);
  clearTimeout(saveDebounce);
  saveDebounce = setTimeout(() => {
    api.saveProfile(currentUser.stats);
  }, 600);
}

const game = new EarthArenaGame({
  onPraise: (cat, opts) => praise.trigger(cat, opts),
  onSaveProgress: (extra) => saveStatsDebounced(extra),
  onOpenArmory: () => openArmory(),
  onGameOver: (res) => {
    document.getElementById('go-score').textContent = res.score.toLocaleString();
    document.getElementById('go-wave').textContent = res.wave;
    document.getElementById('go-poison').textContent = res.poisonKills;
    document.getElementById('go-combo').textContent = `x${res.comboBest}`;
    document.getElementById('gameover-modal').classList.remove('hidden');
    syncProfileToHub();
    api.saveProfile(currentUser.stats);
  },
  onHudUpdate: ({ hero, score, wave, enemiesLeft, combo, boss, stats }) => {
    document.getElementById('hud-player-name').textContent = currentUser?.displayName || 'Ace';
    document.getElementById('hud-level-badge').textContent = `LVL ${stats.level}`;
    const xpPct = Math.min(100, Math.round((stats.xp / (stats.level * 300)) * 100));
    document.getElementById('hud-xp-fill').style.width = `${xpPct}%`;

    document.getElementById('hud-hp-text').textContent = `${Math.ceil(hero.hp)} / ${hero.maxHp}`;
    document.getElementById('hud-hp-fill').style.width = `${Math.max(0, (hero.hp / hero.maxHp) * 100)}%`;
    document.getElementById('hud-shield-text').textContent = `${Math.ceil(hero.shield)} / ${hero.maxShield}`;
    document.getElementById('hud-shield-fill').style.width = `${Math.max(0, (hero.shield / hero.maxShield) * 100)}%`;

    document.getElementById('hud-wave-label').textContent = `WAVE ${wave}`;
    document.getElementById('hud-enemies-left').textContent = `HOSTILES: ${enemiesLeft}`;
    document.getElementById('hud-score').textContent = score.toLocaleString();
    document.getElementById('hud-credits').textContent = stats.credits;

    const comboPill = document.getElementById('combo-pill');
    if (combo >= 2) {
      comboPill.classList.remove('hidden');
      document.getElementById('combo-count').textContent = `x${combo}`;
      document.getElementById('combo-tag').textContent = combo >= 12 ? 'VIRULENT ACE' : combo >= 5 ? 'TOXIC STREAK' : 'CHAIN';
    } else {
      comboPill.classList.add('hidden');
    }

    const bossWrap = document.getElementById('boss-bar-wrap');
    if (boss) {
      bossWrap.classList.remove('hidden');
      document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
      document.getElementById('boss-hp-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      bossWrap.classList.add('hidden');
    }

    document.getElementById('dash-fill').style.width = `${Math.round(hero.dashCharge)}%`;
    const healPct = Math.min(100, Math.round((hero.healCd / 14) * 100));
    document.getElementById('heal-cd-overlay').style.height = `${healPct}%`;
    document.getElementById('ult-pct').textContent = hero.ultCharge >= 100 ? 'READY' : `${Math.floor(hero.ultCharge)}%`;
    document.getElementById('ult-fill-overlay').style.height = `${Math.floor(hero.ultCharge)}%`;
    document.getElementById('skill-ult-btn').classList.toggle('ready', hero.ultCharge >= 100);

    document.querySelectorAll('.weapon-slot').forEach((slot) => {
      const idx = Number(slot.dataset.weapon);
      slot.classList.toggle('active', idx === hero.activeWeapon);
      const tier = stats.weaponLevels?.[WEAPONS[idx].key] || 1;
      document.getElementById(`wk-tier-${idx}`).textContent = `T${tier}`;
    });
  },
});

async function launchArena() {
  const sec = SECTORS.find((s) => s.id === selectedSectorId) || SECTORS[0];
  currentUser.stats.preferredSector = sec.id;
  saveStatsDebounced();

  sound.playAuthSuccess();
  await globe.playOrbitalDropZoom(sec.id);

  document.getElementById('gameover-modal').classList.add('hidden');
  document.getElementById('hud-sector-label').textContent = `${sec.code} · ${sec.name.toUpperCase()}`;
  setPhase('arena');
  game.start(sec, currentUser);
}

// Bio-Armory Modal
function openArmory() {
  if (!currentUser) return;
  if (document.body.classList.contains('phase-arena')) game.setPaused(true);
  renderArmory();
  document.getElementById('armory-modal').classList.remove('hidden');
}

function closeArmory() {
  document.getElementById('armory-modal').classList.add('hidden');
  if (document.body.classList.contains('phase-arena')) game.setPaused(false);
}

function renderArmory() {
  const st = currentUser.stats;
  document.getElementById('armory-credits').textContent = st.credits;
  const grid = document.getElementById('armory-grid');

  grid.innerHTML = WEAPONS.map((w) => {
    const tier = st.weaponLevels?.[w.key] || 1;
    const cost = upgradeCost(tier);
    const maxed = tier >= 5;
    const canBuy = !maxed && st.credits >= cost;
    const pips = [1, 2, 3, 4, 5].map((n) => `<span class="tier-pip ${n <= tier ? 'filled' : ''}"></span>`).join('');
    return `
      <div class="armory-item">
        <div>
          <div class="armory-item-head">
            <h3>${w.icon} ${w.name}</h3>
            <span class="rank-pill">TIER ${tier}/5</span>
          </div>
          <p style="margin:6px 0 8px;">${w.desc}</p>
          <div class="tier-pips">${pips}</div>
        </div>
        <button class="btn-primary-glow upgrade-btn" data-key="${w.key}" ${canBuy ? '' : 'disabled'} style="${!canBuy ? 'opacity:0.45;cursor:not-allowed' : ''}">
          ${maxed ? '★ MAXED OUT' : `UPGRADE (+25% DMG) · ◈ ${cost}`}
        </button>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.upgrade-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.key;
      const tier = st.weaponLevels[key] || 1;
      const cost = upgradeCost(tier);
      if (tier >= 5 || st.credits < cost) return;
      st.credits -= cost;
      st.weaponLevels[key] = tier + 1;
      sound.playAuthSuccess();
      saveStatsDebounced();
      syncProfileToHub();
      renderArmory();
      if (document.body.classList.contains('phase-arena')) {
        praise.trigger('manual', {
          force: true,
          badge: 'ARSENAL UPGRADED!',
          quote: `Tier ${tier + 1} unlocked! That bio-engineering boost is going to shred!`,
        });
      }
    });
  });
}

// ==================== WIRE DOM EVENTS ====================
function setupAuthEvents() {
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');

  const switchTab = (mode) => {
    sound.playClick();
    showAuthError('');
    tabLogin.classList.toggle('active', mode === 'login');
    tabRegister.classList.toggle('active', mode === 'register');
    loginForm.classList.toggle('active', mode === 'login');
    registerForm.classList.toggle('active', mode === 'register');
  };

  tabLogin.addEventListener('click', () => switchTab('login'));
  tabRegister.addEventListener('click', () => switchTab('register'));

  document.querySelectorAll('.toggle-pw').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  });

  document.querySelectorAll('.faction-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.faction-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
    });
  });

  document.getElementById('fill-demo-btn').addEventListener('click', () => {
    sound.playClick();
    document.getElementById('login-username').value = 'ace';
    document.getElementById('login-password').value = 'earth2026';
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    try {
      const username = document.getElementById('login-username').value;
      const password = document.getElementById('login-password').value;
      const user = await api.login(username, password);
      sound.playAuthSuccess();
      enterGlobeHub(user);
    } catch (err) {
      showAuthError(err.message);
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    try {
      const username = document.getElementById('reg-username').value;
      const displayName = document.getElementById('reg-display').value;
      const email = document.getElementById('reg-email').value;
      const password = document.getElementById('reg-password').value;
      const faction = document.querySelector('input[name="faction"]:checked')?.value || 'venom';
      const user = await api.register({ username, displayName, email, password, faction });
      sound.playAuthSuccess();
      enterGlobeHub(user);
    } catch (err) {
      showAuthError(err.message);
    }
  });

  document.getElementById('guest-deploy-btn').addEventListener('click', async () => {
    showAuthError('');
    try {
      const user = await api.guestLogin();
      sound.playAuthSuccess();
      enterGlobeHub(user);
    } catch (err) {
      showAuthError(err.message);
    }
  });
}

function setupHubAndArenaEvents() {
  const syncMuteIcons = () => {
    const icon = sound.muted ? '🔇' : '🔊';
    document.getElementById('hub-mute-btn').textContent = icon;
    document.getElementById('hud-mute-btn').textContent = icon;
  };

  [document.getElementById('auth-mute-btn'), document.getElementById('hub-mute-btn'), document.getElementById('hud-mute-btn')].forEach((b) => {
    b?.addEventListener('click', () => {
      sound.toggleMute();
      syncMuteIcons();
    });
  });

  document.getElementById('globe-spin-btn').addEventListener('click', (e) => {
    sound.playClick();
    const spinning = globe.toggleSpin();
    e.currentTarget.textContent = spinning ? '⏸ Pause Spin' : '▶ Start Spin';
  });

  document.getElementById('globe-reset-btn').addEventListener('click', () => {
    sound.playClick();
    globe.resetToOrigin();
    selectSector('malabar', false);
  });

  document.getElementById('hub-armory-btn').addEventListener('click', () => { sound.playClick(); openArmory(); });
  document.getElementById('hud-armory-btn').addEventListener('click', () => { sound.playClick(); openArmory(); });
  document.getElementById('close-armory-btn').addEventListener('click', closeArmory);

  document.getElementById('deploy-arena-btn').addEventListener('click', launchArena);

  const handleLogout = async () => {
    game.stop();
    await api.logout();
    currentUser = null;
    document.getElementById('gameover-modal').classList.add('hidden');
    document.getElementById('armory-modal').classList.add('hidden');
    setPhase('auth');
    refreshLeaderboard();
  };

  document.getElementById('hub-logout-btn').addEventListener('click', handleLogout);
  document.getElementById('hud-logout-btn').addEventListener('click', handleLogout);

  document.getElementById('hud-globe-btn').addEventListener('click', () => {
    game.stop();
    api.saveProfile(currentUser.stats);
    syncProfileToHub();
    setPhase('globe');
  });

  document.getElementById('retry-arena-btn').addEventListener('click', launchArena);
  document.getElementById('return-globe-btn').addEventListener('click', () => {
    document.getElementById('gameover-modal').classList.add('hidden');
    syncProfileToHub();
    setPhase('globe');
  });

  document.querySelectorAll('.weapon-slot').forEach((slot) => {
    slot.addEventListener('click', () => game.selectWeapon(Number(slot.dataset.weapon)));
  });
  document.getElementById('skill-heal-btn').addEventListener('click', () => game.tryHeal());
  document.getElementById('skill-ult-btn').addEventListener('click', () => game.tryUltimate());
  document.getElementById('lyra-minimized-btn').addEventListener('click', () => praise.trigger('manual', { force: true }));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !document.getElementById('armory-modal').classList.contains('hidden')) {
      closeArmory();
    } else if (e.code === 'KeyM' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      sound.toggleMute();
      syncMuteIcons();
    } else if (e.code === 'KeyG' && document.body.classList.contains('phase-arena')) {
      document.getElementById('hud-globe-btn').click();
    }
  });
}

async function bootstrap() {
  globe.init((sectorId) => selectSector(sectorId, true));
  setupAuthEvents();
  setupHubAndArenaEvents();

  const online = await api.checkServer();
  const pill = document.getElementById('server-status-pill');
  if (pill) {
    pill.innerHTML = online
      ? '<span class="pulse-dot emerald"></span>AUTH NODE ONLINE'
      : '<span class="pulse-dot cyan"></span>LOCAL VAULT MODE';
  }

  refreshLeaderboard();

  const restored = await api.restoreSession();
  if (restored) {
    enterGlobeHub(restored);
  } else {
    setPhase('auth');
  }
}

bootstrap();
