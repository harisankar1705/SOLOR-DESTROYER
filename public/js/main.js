import { api } from './api.js?v=6';
import { sound } from './audio.js?v=6';
import { EarthGlobeController, SECTORS, getVisibleSectors, isAntarcticaUnlocked } from './earthGlobe.js?v=6';
import { LAB_CLUES, getActiveCampaignStage, getUnlockedClues, TOTAL_CAMPAIGN_LEVELS } from './clues.js?v=6';
import { PraiseDirector } from './praise.js?v=6';
import { EarthArenaGame } from './game3d.js?v=6';
import { CHARACTERS, DEFAULT_CHARACTER_ID, getCharacterById } from './characters.js?v=6';
import { CharacterArcPreview } from './characterPreview.js?v=6';
import { StoryVideoPlayer } from './storyPlayer.js?v=6';
import {
  WEAPONS,
  GUN_PART_SLOTS,
  KEYBIND_ACTIONS,
  DEFAULT_KEYBINDS,
  upgradeCost,
  normalizeGunParts,
  normalizeHudSettings,
  normalizeKeybinds,
  formatKeyCode,
  buildWeaponSchematicSvg,
} from './weapons.js?v=6';

const globe = new EarthGlobeController();
const praise = new PraiseDirector();
const charPreview = new CharacterArcPreview('char-preview-canvas');
const storyPlayer = new StoryVideoPlayer({
  getCampaignLevel: () => currentUser?.stats?.campaignLevel || 0,
  onTargetAntarctica: () => {
    if (currentUser && isAntarcticaUnlocked(currentUser.stats)) {
      setPhase('globe');
      setHubHotspotsOpen(true);
      selectSector('antarctica', true);
    }
  },
  onOpenClues: () => {
    if (currentUser) {
      setPhase('globe');
      openCluesModal();
    }
  },
});

let currentUser = null;
let selectedSectorId = 'malabar';
let saveDebounce = null;
let listeningKeyAction = null;
let arcCategoryFilter = 'all';
let previewCharacterId = DEFAULT_CHARACTER_ID;
let wheelDeg = 0;
let spinningNow = false;

const SPIN_PRIZES = [
  { label: '◈ 100', credits: 100, spins: 0, color: '#0f2940', text: '#20f5a6' },
  { label: '◈ 250', credits: 250, spins: 0, color: '#143b52', text: '#67e8f9' },
  { label: '◈ 500', credits: 500, spins: 0, color: '#0f2940', text: '#ffcb47' },
  { label: '◈ 150', credits: 150, spins: 0, color: '#143b52', text: '#9eff3b' },
  { label: '★ 1200', credits: 1200, spins: 0, color: '#422006', text: '#fde047' },
  { label: '◈ 300', credits: 300, spins: 0, color: '#143b52', text: '#2dd4ff' },
  { label: '+2 SPINS', credits: 50, spins: 2, color: '#2e1065', text: '#e9d5ff' },
  { label: '◈ 750', credits: 750, spins: 0, color: '#0f2940', text: '#34d399' },
];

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

function metricIconSvg(icon) {
  const icons = {
    shield: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7 3v5c0 5-3.2 8.7-7 10-3.8-1.3-7-5-7-10V6l7-3z"/></svg>',
    pulse: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h4l2.5-5 4 10 2.5-5H21"/></svg>',
    speed: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 17a7 7 0 1 1 14 0"/><path d="M12 12l4-4"/><circle cx="12" cy="14" r="1.4"/></svg>',
    crit: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    power: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
    alloy: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="9" y="14" width="6" height="6" rx="1.5"/><path d="M10 7h4M9 10l2 4M15 10l-2 4"/></svg>',
  };
  return icons[icon] || icons.shield;
}

function renderMetricCardHtml(m, compact = false) {
  const toneCls = m.tone === 'warn' ? 'warn' : '';
  return `
    <div class="arc-metric-card ${compact ? 'compact' : ''}">
      <div class="arc-metric-head">
        <span class="arc-metric-icon">${metricIconSvg(m.icon)}</span>
        <span class="arc-metric-label">${escapeHtml(m.label)}</span>
      </div>
      <div class="arc-metric-bar ${toneCls}"></div>
      <div class="arc-metric-val-row">
        <strong class="arc-metric-val">${escapeHtml(m.value)}</strong>
        <span class="arc-metric-unit">${escapeHtml(m.unit)}</span>
      </div>
      <div class="arc-metric-status ${toneCls}">${escapeHtml(m.status)}</div>
    </div>`;
}

function formatDurationSec(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function syncDbStatusPill() {
  const pill = document.getElementById('hub-db-pill');
  const isCloud = Boolean(api.dbInfo?.cloudOnline || /supabase/i.test(api.dbInfo?.engine || ''));
  const dbLabel = isCloud ? 'SUPABASE CLOUD' : 'SQLITE DB';
  if (pill) {
    if (api.serverOnline && api.dbInfo) {
      pill.className = 'db-pill';
      pill.textContent = `${dbLabel} · ${api.dbInfo.usersCount ?? 0} OPS · ${api.dbInfo.matchesCount ?? 0} RUNS`;
    } else {
      pill.className = 'db-pill offline';
      pill.textContent = 'LOCAL VAULT MODE';
    }
  }
  const authPill = document.getElementById('server-status-pill');
  if (authPill) {
    authPill.innerHTML = api.serverOnline
      ? `<span class="pulse-dot emerald"></span>${dbLabel} ONLINE (${api.dbInfo?.usersCount ?? 0} OPS)`
      : '<span class="pulse-dot cyan"></span>LOCAL VAULT MODE';
  }
}

function renderMatchHistory(targetId, matches) {
  const box = document.getElementById(targetId);
  if (!box) return;
  if (!matches || matches.length === 0) {
    box.innerHTML = '<div class="mh-empty">No combat sorties logged yet.</div>';
    return;
  }
  box.innerHTML = matches.slice(0, 6).map((m) => {
    const sec = SECTORS.find((s) => s.id === m.sectorId);
    const secTag = sec ? sec.code : String(m.sectorId || 'SECTOR').toUpperCase();
    const camTag = (m.cameraMode || 'tps').toUpperCase();
    return `
      <div class="mh-row">
        <div>
          <strong>${escapeHtml(secTag)} · W${m.waveReached || 1}</strong>
          <div class="mh-meta">${escapeHtml(camTag)} · ${m.kills || 0} KILLS · ${m.headshots || 0} HS · ${formatDurationSec(m.durationSec)}</div>
        </div>
        <strong>${Number(m.score || 0).toLocaleString()}</strong>
      </div>
    `;
  }).join('');
}

let matchFetchInFlight = false;
async function refreshRecentMatches() {
  if (!currentUser || matchFetchInFlight) return;
  matchFetchInFlight = true;
  try {
    const matches = await api.fetchRecentMatches();
    renderMatchHistory('hub-recent-matches', matches);
    syncDbStatusPill();
  } finally {
    matchFetchInFlight = false;
  }
}

function syncProfileToHub() {
  if (!currentUser) return;
  const st = currentUser.stats;
  if (st.freeSpins === undefined) st.freeSpins = 3;
  const charCfg = getCharacterById(st.characterId);
  st.characterId = charCfg.id;
  document.getElementById('hub-operator-name').textContent = currentUser.displayName || currentUser.username;
  document.getElementById('hub-operator-rank').textContent = `LVL ${st.level} · ${(st.faction || 'venom').toUpperCase()} · ${charCfg.code}`;
  document.getElementById('hub-operator-credits').textContent = `◈ ${st.credits}`;
  document.getElementById('hub-best-score').textContent = Number(st.bestScore || 0).toLocaleString();
  document.getElementById('hub-best-wave').textContent = st.highestWave || 1;
  document.getElementById('hub-poison-kills').textContent = st.poisonKills || 0;

  const spinBadge = document.getElementById('hub-spin-badge');
  if (spinBadge) {
    spinBadge.textContent = st.freeSpins > 0 ? String(st.freeSpins) : '◈';
  }
  const campLvl = Math.min(TOTAL_CAMPAIGN_LEVELS, Number(st.campaignLevel || 0));
  const clueCount = Math.min(10, Math.floor(campLvl / 10));
  const unlocked = isAntarcticaUnlocked(st);

  globe.setAntarcticaUnlocked(unlocked);
  const cluesBadge = document.getElementById('hub-clues-badge');
  if (cluesBadge) cluesBadge.textContent = `${clueCount}/10`;
  const stage = getActiveCampaignStage(campLvl);
  const lockBanner = document.getElementById('sector-lock-banner');
  if (lockBanner) {
    lockBanner.classList.toggle('unlocked', unlocked);
    lockBanner.innerHTML = unlocked
      ? `🔓 SEAL BROKEN · ANTARCTICA SUICIDE LAB-13 UNLOCKED (10/10 CLUES)`
      : `🔒 LAB LOCKED · STAGE ${stage.stage}/10 (${stage.sectorLabel}) · CLUES <span id="lock-clue-cnt">${clueCount}</span>/10`;
  }
  updateDeployButtonLabel();
  syncDbStatusPill();
  refreshRecentMatches();
}

function updateDeployButtonLabel() {
  const deployTxt = document.getElementById('deploy-btn-text');
  if (!deployTxt) return;
  const campLvl = Math.min(TOTAL_CAMPAIGN_LEVELS, Number(currentUser?.stats?.campaignLevel || 0));
  const stage = getActiveCampaignStage(campLvl);
  if (selectedSectorId === 'antarctica') {
    deployTxt.textContent = '☠ LAUNCH SUICIDE MISSION (BIO-LAB 13 · 180s)';
  } else if (!stage.complete && selectedSectorId === stage.sectorId) {
    const curWave = Math.max(stage.startWave, campLvl + 1);
    deployTxt.textContent = `PLAY STAGE ${stage.stage}/10 · ${stage.sectorLabel} (LVL ${curWave}–${stage.endWave})`;
  } else {
    const sec = SECTORS.find((s) => s.id === selectedSectorId);
    const label = sec ? sec.name.toUpperCase() : 'SECTOR';
    deployTxt.textContent = `FREE PATROL · ${label} (STAGE ${stage.stage}: ${stage.sectorLabel})`;
  }
}

function setHubHotspotsOpen(open) {
  document.getElementById('hub-play-stage')?.classList.toggle('hidden', open);
  document.getElementById('hub-sector-panel')?.classList.toggle('hidden', !open);
  document.getElementById('hub-deploy-panel')?.classList.toggle('hidden', !open);
  globe.setMarkersVisible(open);
}

function renderSectorCards() {
  const container = document.getElementById('sector-list');
  const hotspotSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M12 2C7.8 2 4.5 5.3 4.5 9.4C4.5 14.8 12 22 12 22C12 22 19.5 14.8 19.5 9.4C19.5 5.3 16.2 2 12 2Z" fill="currentColor" opacity="0.24" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="9.4" r="2.8" fill="currentColor"/></svg>';
  const campLvl = Math.min(TOTAL_CAMPAIGN_LEVELS, Number(currentUser?.stats?.campaignLevel || 0));
  const stage = getActiveCampaignStage(campLvl);
  const visible = getVisibleSectors(currentUser?.stats);
  if (!visible.some((s) => s.id === selectedSectorId)) {
    selectedSectorId = !stage.complete ? stage.sectorId : visible[0].id;
  }
  container.innerHTML = visible.map((sec) => {
    const isTarget = !stage.complete && sec.id === stage.sectorId;
    const isSuicide = sec.id === 'antarctica';
    const tagHtml = isSuicide
      ? `<span class="sector-stage-tag">☠ SUICIDE MISSION · BIO-LAB 13</span>`
      : isTarget
        ? `<span class="sector-stage-tag">★ CAMPAIGN STAGE ${stage.stage} · WAVES ${stage.startWave}–${stage.endWave}</span>`
        : '';
    return `
    <button class="sector-card ${sec.id === selectedSectorId ? 'active' : ''} ${isTarget ? 'campaign-target' : ''} ${isSuicide ? 'suicide-sector' : ''}" data-sector="${sec.id}">
      <div>
        <strong>${sec.name}</strong>
        <small>${sec.code} · ${sec.coordsLabel}</small>
        ${tagHtml}
      </div>
      <span class="hotspot-pin-icon">${hotspotSvg}</span>
    </button>`;
  }).join('');

  container.querySelectorAll('.sector-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      selectSector(btn.dataset.sector, true);
    });
  });
}

function selectSector(id, fly = true) {
  const visible = getVisibleSectors(currentUser?.stats);
  const sec = visible.find((s) => s.id === id) || visible[0];
  selectedSectorId = sec.id;
  document.getElementById('selected-sector-code').textContent = sec.code;
  document.getElementById('selected-sector-coords').textContent = sec.coordsLabel;
  document.getElementById('selected-sector-name').textContent = sec.name;
  document.getElementById('selected-sector-desc').textContent = sec.desc;
  document.getElementById('selected-sector-hazard').textContent = sec.hazard;
  document.getElementById('selected-sector-diff').textContent = sec.threat;

  document.querySelectorAll('.sector-card').forEach((c) => c.classList.toggle('active', c.dataset.sector === sec.id));
  updateDeployButtonLabel();
  globe.selectSector(sec.id, fly);
}

const flippedClues = new Set();
let pendingNextSectorId = null;

function renderCluesModal() {
  const campLvl = Math.min(TOTAL_CAMPAIGN_LEVELS, Number(currentUser?.stats?.campaignLevel || 0));
  const unlockedList = getUnlockedClues(campLvl);
  const titleEl = document.getElementById('clues-progress-title');
  if (titleEl) titleEl.textContent = `${unlockedList.length}/10 CLUES · LEVEL ${campLvl}/100`;

  const banner = document.getElementById('clues-sub-banner');
  if (banner) {
    banner.textContent = isAntarcticaUnlocked(currentUser?.stats)
      ? 'SEAL BROKEN! All 10 Reverse Cipher Clues decrypted — Sector 06 [ANTARCTICA: SECRET BIO-LAB 13] is now revealed on your Earth Globe Hotspots!'
      : 'Complete every 10 levels (1:10) to intercept a backwards cipher pointing toward where his sister and her son are held. Reach Level 100 to break the lock and reveal the hidden lab sector.';
  }

  const grid = document.getElementById('clues-grid');
  if (!grid) return;
  grid.innerHTML = LAB_CLUES.map((c) => {
    const isUnlocked = campLvl >= c.requiredLevel;
    const isFlipped = flippedClues.has(c.clueNumber);
    if (!isUnlocked) {
      return `
        <div class="clue-card locked">
          <div class="clue-card-head">
            <strong>🔒 ${c.code}</strong>
            <span class="rank-pill">CLEAR LVL ${c.requiredLevel}</span>
          </div>
          <div class="clue-sector-tag">📍 ${c.sectorTag || ''}</div>
          <div class="clue-reverse-line">[ENCRYPTED BACKWARDS TRANSMISSION LOCKED]</div>
          <div class="clue-riddle">Clear Stage (${c.sectorTag || `LVL ${c.requiredLevel}`}) Boss Guardian to intercept this tricky reverse clue.</div>
        </div>
      `;
    }
    return `
      <div class="clue-card">
        <div class="clue-card-head">
          <strong>🔓 ${c.code}</strong>
          <button type="button" class="hud-chip-btn flip-clue-btn" data-clue="${c.clueNumber}">${isFlipped ? '↺ SHOW REVERSE' : '↻ FLIP REVERSE'}</button>
        </div>
        <div class="clue-sector-tag">📍 ${c.sectorTag || ''}</div>
        <div class="clue-reverse-line ${isFlipped ? 'flipped' : ''}">${isFlipped ? c.decodedText : c.reverseText}</div>
        <div class="clue-riddle">${c.riddle}</div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.flip-clue-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      const num = Number(btn.dataset.clue);
      if (flippedClues.has(num)) flippedClues.delete(num);
      else flippedClues.add(num);
      renderCluesModal();
    });
  });
}

function openCluesModal() {
  document.getElementById('clues-modal')?.classList.remove('hidden');
  renderCluesModal();
}

function closeCluesModal() {
  document.getElementById('clues-modal')?.classList.add('hidden');
}

function enterGlobeHub(user) {
  currentUser = user;
  currentUser.stats.characterId = getCharacterById(currentUser.stats.characterId).id;
  currentUser.stats.gunParts = normalizeGunParts(currentUser.stats.gunParts);
  currentUser.stats.hudSettings = normalizeHudSettings(currentUser.stats.hudSettings);
  currentUser.stats.keybinds = normalizeKeybinds(currentUser.stats.keybinds);
  const activeStage = getActiveCampaignStage(user.stats?.campaignLevel || 0);
  selectedSectorId = !activeStage.complete ? activeStage.sectorId : (isAntarcticaUnlocked(user.stats) ? 'antarctica' : (user.stats?.preferredSector || 'malabar'));
  syncProfileToHub();
  renderSectorCards();
  selectSector(selectedSectorId, true);
  applyHudSettings();
  syncKeybindLabels();
  refreshWeaponDockSvgs();
  setHubHotspotsOpen(false);
  setPhase('globe');
  if (!localStorage.getItem('earth_story_seen_v1')) {
    storyPlayer.open(0);
  }
}

function refreshWeaponDockSvgs() {
  const gp = normalizeGunParts(currentUser?.stats?.gunParts);
  WEAPONS.forEach((w, idx) => {
    const el = document.getElementById(`wk-svg-${idx}`);
    if (el) el.innerHTML = buildWeaponSchematicSvg(idx, w.color, gp.equipped);
  });
}

function syncKeybindLabels() {
  const kb = normalizeKeybinds(currentUser?.stats?.keybinds);
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('kb-badge-weapon1', formatKeyCode(kb.weapon1));
  setTxt('kb-badge-weapon2', formatKeyCode(kb.weapon2));
  setTxt('kb-badge-weapon3', formatKeyCode(kb.weapon3));
  setTxt('kb-badge-weapon4', formatKeyCode(kb.weapon4));
  setTxt('kb-badge-weapon5', formatKeyCode(kb.weapon5));
  setTxt('kb-badge-weapon6', formatKeyCode(kb.weapon6));
  setTxt('kb-badge-weapon7', formatKeyCode(kb.weapon7));
  setTxt('kb-badge-heal', formatKeyCode(kb.heal));
  setTxt('kb-badge-ult', formatKeyCode(kb.ult));
  setTxt('kb-badge-dash', `[${formatKeyCode(kb.dash)}]`);
  setTxt('kb-badge-flask', `[${formatKeyCode(kb.quickFlask)}]`);
  setTxt('kb-badge-camera', `[${formatKeyCode(kb.cameraToggle)}]`);
  setTxt('kb-badge-cam-hint', `[${formatKeyCode(kb.cameraToggle)}]`);
  setTxt('kb-badge-armory', `[${formatKeyCode(kb.armory)}]`);
  setTxt('kb-badge-settings', `[${formatKeyCode(kb.settings)}]`);
  setTxt('kb-badge-cheer', `[${formatKeyCode(kb.cheer)}]`);

  const moveStr = `${formatKeyCode(kb.moveUp)}${formatKeyCode(kb.moveLeft)}${formatKeyCode(kb.moveDown)}${formatKeyCode(kb.moveRight)}`;
  const gunStr = `${formatKeyCode(kb.weapon1)}-${formatKeyCode(kb.weapon7)}`;
  setTxt(
    'controls-strip',
    `${moveStr} Move · ${formatKeyCode(kb.jump)} Jump · ${formatKeyCode(kb.crouch)} Crouch · ${formatKeyCode(kb.dash)} Dash · RMB ADS · ${formatKeyCode(kb.cameraToggle)} View · ${gunStr} Guns`
  );

  // Sync dynamic keys inside the User Guide tab
  setTxt('guide-cam-key', formatKeyCode(kb.cameraToggle));
  setTxt('guide-move-keys', `${formatKeyCode(kb.moveUp)} ${formatKeyCode(kb.moveLeft)} ${formatKeyCode(kb.moveDown)} ${formatKeyCode(kb.moveRight)}`);
  setTxt('guide-jump-key', formatKeyCode(kb.jump));
  setTxt('guide-crouch-key', formatKeyCode(kb.crouch));
  setTxt('guide-dash-key', formatKeyCode(kb.dash));
  setTxt('guide-flask-key', formatKeyCode(kb.quickFlask));
  setTxt('guide-gun-keys', `${formatKeyCode(kb.weapon1)} – ${formatKeyCode(kb.weapon7)}`);
  setTxt('guide-armory-key', formatKeyCode(kb.armory));
  setTxt('guide-heal-key', formatKeyCode(kb.heal));
  setTxt('guide-ult-key', formatKeyCode(kb.ult));
}

function updateCameraButtonBadge(mode) {
  const label = mode === 'fps' ? 'FPS' : mode === 'arcade' ? 'ARC' : 'TPS';
  const el = document.getElementById('hud-cam-label');
  if (el) el.textContent = label;
}

function applyHudSettings() {
  const cfg = normalizeHudSettings(currentUser?.stats?.hudSettings);
  if (currentUser?.stats) currentUser.stats.hudSettings = cfg;

  const botBar = document.getElementById('bottom-vitals-bar');
  const topMirror = document.getElementById('top-vitals-mirror');
  const sideDock = document.getElementById('side-gun-dock');

  if (botBar) {
    botBar.classList.toggle('hidden', cfg.hpPosition === 'top');
    botBar.dataset.style = cfg.hpStyle;
    botBar.dataset.size = cfg.hpSize;
  }
  if (topMirror) {
    topMirror.classList.toggle('hidden', cfg.hpPosition === 'bottom');
  }
  if (sideDock) {
    sideDock.dataset.side = cfg.gunSide;
  }
  updateCameraButtonBadge(cfg.cameraMode);
  if (document.body.classList.contains('phase-arena')) {
    game.refreshEquipment();
  }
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
  onClueUnlocked: (clue, unlockedAntarctica) => {
    sound.playAuthSuccess();
    syncProfileToHub();
    renderSectorCards();
    praise.trigger('bossKill', {
      priority: true,
      badge: unlockedAntarctica ? 'ALL 10 CLUES DECODED!' : `${clue.code} DECRYPTED`,
      quote: unlockedAntarctica
        ? `SEAL BROKEN! ${clue.reverseText} -> ANTARCTICA BIO-LAB 13 REVEALED ON EARTH GLOBE!`
        : `Reverse Cipher Intercepted: "${clue.reverseText}" — ${clue.riddle}`,
      bonusText: unlockedAntarctica ? 'SECTOR 06 ANTARCTICA UNLOCKED!' : '+200 CLUE BONUS CREDITS',
      duration: 6200,
    });
  },
  onSaveProgress: (extra) => saveStatsDebounced(extra),
  onOpenArmory: () => openArmory(),
  onOpenSettings: () => openSettings(),
  onCameraModeChange: (mode) => {
    updateCameraButtonBadge(mode);
    if (currentUser?.stats) {
      currentUser.stats.hudSettings = normalizeHudSettings({
        ...(currentUser.stats.hudSettings || {}),
        cameraMode: mode,
      });
      saveStatsDebounced();
    }
    const settingsModal = document.getElementById('settings-modal');
    if (settingsModal && !settingsModal.classList.contains('hidden')) {
      renderSettingsModal();
    }
  },
  onGameOver: async (res) => {
    document.getElementById('go-score').textContent = res.score.toLocaleString();
    document.getElementById('go-wave').textContent = res.wave;
    const hsEl = document.getElementById('go-headshots');
    if (hsEl) hsEl.textContent = res.headshots || 0;
    document.getElementById('go-poison').textContent = res.poisonKills;
    document.getElementById('go-combo').textContent = `x${res.comboBest}`;
    const durEl = document.getElementById('go-duration');
    if (durEl) durEl.textContent = formatDurationSec(res.durationSec || 0);

    const kickerEl = document.getElementById('gameover-kicker');
    const titleEl = document.getElementById('gameover-title');
    const quoteEl = document.getElementById('gameover-quote');
    const clueCardEl = document.getElementById('stage-clue-card');
    const retryBtn = document.getElementById('retry-arena-btn');
    pendingNextSectorId = null;

    if (res.stageComplete) {
      const sc = res.stageComplete;
      const nxt = sc.nextStage;
      if (kickerEl) kickerEl.textContent = `STAGE ${sc.stage}/10 CLEARED · CLUE INTERCEPTED`;
      if (titleEl) {
        titleEl.textContent = nxt?.isSuicideFinal
          ? 'ALL 10 CLUES DECODED — ANTARCTICA UNLOCKED!'
          : `${sc.sectorLabel} CLEARED!`;
      }
      if (quoteEl) {
        quoteEl.textContent = nxt?.isSuicideFinal
          ? '“All 10 reverse ciphers align at Bio-Lab 13! Deploy to Antarctica for the Suicide Rescue!”'
          : `“10 waves cleared in ${sc.sectorLabel}! Advance to ${nxt.sectorLabel} (Waves ${nxt.startWave}–${nxt.endWave}) for the next cipher.”`;
      }
      if (clueCardEl && sc.clue) {
        clueCardEl.classList.remove('hidden');
        document.getElementById('stage-clue-code').textContent = `📡 ${sc.clue.code}`;
        document.getElementById('stage-clue-sector').textContent = sc.clue.sectorTag || sc.sectorLabel;
        document.getElementById('stage-clue-reverse').textContent = sc.clue.reverseText;
        document.getElementById('stage-clue-riddle').textContent = sc.clue.riddle;
      } else {
        clueCardEl?.classList.add('hidden');
      }
      if (nxt?.sectorId) {
        pendingNextSectorId = nxt.sectorId;
        if (retryBtn) {
          retryBtn.textContent = nxt.isSuicideFinal
            ? '☠ LAUNCH SUICIDE MISSION → ANTARCTICA'
            : `➤ NEXT STAGE: ${nxt.sectorLabel} (${nxt.startWave}–${nxt.endWave})`;
        }
      }
    } else if (res.isSuicideMission && res.victory) {
      clueCardEl?.classList.add('hidden');
      if (kickerEl) kickerEl.textContent = 'SUICIDE MISSION VICTORY · +2,500 CR BONUS';
      if (titleEl) titleEl.textContent = 'SISTER & HER SON RESCUED!';
      if (quoteEl) quoteEl.textContent = '“Subject-Zero Architect is neutralized! You shattered Cryo-Vault 13 with seconds left and extracted your family alive!”';
      if (retryBtn) retryBtn.textContent = '☠ REPLAY SUICIDE MISSION';
    } else if (res.isSuicideMission) {
      clueCardEl?.classList.add('hidden');
      if (kickerEl) kickerEl.textContent = 'SUICIDE MISSION FAILED';
      if (titleEl) titleEl.textContent = res.reason || 'BIO-LAB 13 LOST';
      if (quoteEl) quoteEl.textContent = '“The reactor breached inside Antarctica Lab 13 before rescue. Upgrade in Armory and strike faster!”';
      if (retryBtn) retryBtn.textContent = '☠ RETRY SUICIDE MISSION';
    } else {
      clueCardEl?.classList.add('hidden');
      if (kickerEl) kickerEl.textContent = 'EXTRACTION COMPLETE';
      if (titleEl) titleEl.textContent = 'VALIANT DEFENSE, ACE!';
      if (quoteEl) quoteEl.textContent = '“Your tactical data is uploaded to Earth Command—ready for another drop?”';
      if (retryBtn) retryBtn.textContent = '↻ REDEPLOY SECTOR';
    }

    document.getElementById('gameover-modal').classList.remove('hidden');

    syncProfileToHub();
    renderSectorCards();
    await api.saveProfile(currentUser.stats);
    const matches = await api.recordMatch({
      sectorId: res.sectorId,
      cameraMode: res.cameraMode,
      score: res.score,
      waveReached: res.wave,
      kills: res.kills || 0,
      headshots: res.headshots || 0,
      poisonKills: res.poisonKills || 0,
      comboBest: res.comboBest || 0,
      durationSec: res.durationSec || 0,
    });
    renderMatchHistory('go-recent-matches', matches);
    renderMatchHistory('hub-recent-matches', matches);
    await api.checkServer();
    syncDbStatusPill();
    refreshLeaderboard();
  },
  onHudUpdate: ({ hero, score, wave, enemiesLeft, combo, boss, stats, suicideTimer, isSuicideMission, isCampaignSector, campaignStage }) => {
    document.getElementById('hud-player-name').textContent = currentUser?.displayName || 'Ace';
    document.getElementById('hud-level-badge').textContent = `LVL ${stats.level}`;
    const xpPct = Math.min(100, Math.round((stats.xp / (stats.level * 300)) * 100));
    document.getElementById('hud-xp-fill').style.width = `${xpPct}%`;

    const hpPct = Math.max(0, (hero.hp / hero.maxHp) * 100);
    const shdPct = Math.max(0, (hero.shield / hero.maxShield) * 100);
    const hpText = `${Math.ceil(hero.hp)} / ${hero.maxHp}`;
    const shdText = `${Math.ceil(hero.shield)} / ${hero.maxShield}`;

    // Top mirror bars (shown when configured in Settings)
    document.getElementById('hud-hp-text').textContent = hpText;
    document.getElementById('hud-hp-fill').style.width = `${hpPct}%`;
    document.getElementById('hud-shield-text').textContent = shdText;
    document.getElementById('hud-shield-fill').style.width = `${shdPct}%`;

    // Bottom primary health & shield bars
    const botHpEl = document.getElementById('hud-bot-hp-fill');
    const botHpTxt = document.getElementById('hud-bot-hp-text');
    const botShdEl = document.getElementById('hud-bot-shield-fill');
    const botShdTxt = document.getElementById('hud-bot-shield-text');
    if (botHpEl && botHpTxt) {
      botHpTxt.textContent = hpText;
      botHpEl.style.width = `${hpPct}%`;
      botHpEl.classList.toggle('hp-crit', hpPct <= 28);
      botHpEl.classList.toggle('hp-warn', hpPct > 28 && hpPct <= 55);
    }
    if (botShdEl && botShdTxt) {
      botShdTxt.textContent = shdText;
      botShdEl.style.width = `${shdPct}%`;
    }

    const waveLabelEl = document.getElementById('hud-wave-label');
    if (waveLabelEl) {
      if (isSuicideMission) {
        waveLabelEl.textContent = `SUICIDE ${wave}/3`;
      } else if (isCampaignSector && campaignStage) {
        waveLabelEl.textContent = `STAGE ${campaignStage.stage} · ${wave}/${campaignStage.endWave}`;
      } else {
        waveLabelEl.textContent = `PATROL W${wave}`;
      }
    }
    const timerPill = document.getElementById('suicide-timer-pill');
    const timerText = document.getElementById('suicide-timer-text');
    if (timerPill && timerText) {
      if (isSuicideMission && suicideTimer !== null && suicideTimer !== undefined) {
        timerPill.classList.remove('hidden');
        timerText.textContent = formatDurationSec(Math.ceil(suicideTimer));
      } else {
        timerPill.classList.add('hidden');
      }
    }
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
      const nameEl = document.getElementById('boss-name');
      if (nameEl) nameEl.textContent = `☠ ${boss.name || 'APEX BIO-LEVIATHAN'}`;
      const skEl = document.getElementById('boss-skill-alert');
      if (skEl) {
        if (boss.skillAlert) {
          skEl.textContent = boss.skillAlert;
          skEl.classList.remove('hidden');
        } else {
          skEl.classList.add('hidden');
        }
      }
      document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
      const fillEl = document.getElementById('boss-hp-fill');
      fillEl.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      if (boss.color) {
        fillEl.style.background = `linear-gradient(90deg, ${boss.color}, #ff9a3c)`;
      }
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
  const visible = getVisibleSectors(currentUser?.stats);
  const sec = visible.find((s) => s.id === selectedSectorId) || visible[0];
  selectedSectorId = sec.id;
  currentUser.stats.preferredSector = sec.id;
  saveStatsDebounced();

  sound.playAuthSuccess();
  await globe.playOrbitalDropZoom(sec.id);

  document.getElementById('gameover-modal').classList.add('hidden');
  document.getElementById('hud-sector-label').textContent = `${sec.code} · ${sec.name.toUpperCase()}`;
  applyHudSettings();
  syncKeybindLabels();
  refreshWeaponDockSvgs();
  setPhase('arena');
  game.start(sec, currentUser);
}

// Character Arc Modal (Reference Metric Theme + Live 3D Preview)
function renderCharacterArcModal() {
  if (!currentUser) return;
  const equippedId = getCharacterById(currentUser.stats.characterId).id;
  const previewChar = getCharacterById(previewCharacterId);
  previewCharacterId = previewChar.id;

  const isEq = previewChar.id === equippedId;
  document.getElementById('char-arc-sync-pill').textContent =
    `${previewChar.code} · ${previewChar.suitMaterial.toUpperCase()} · ${isEq ? 'EQUIPPED' : 'READY FOR DEPLOY'}`;
  document.getElementById('char-preview-role').textContent = `${previewChar.role} · ${previewChar.badgeText}`;
  document.getElementById('char-preview-name').textContent = previewChar.name;
  document.getElementById('char-preview-desc').textContent = previewChar.summary;

  const badgeEl = document.getElementById('char-preview-badge');
  badgeEl.textContent = isEq ? 'EQUIPPED' : 'PREVIEW';
  badgeEl.classList.toggle('is-equipped', isEq);

  const equipBtn = document.getElementById('equip-character-btn');
  equipBtn.classList.toggle('equipped', isEq);
  equipBtn.innerHTML = isEq
    ? '<span>✓ CHARACTER EQUIPPED</span><span>★</span>'
    : `<span>SELECT ${previewChar.name.toUpperCase()}</span><span>➤</span>`;

  document.querySelectorAll('.arc-seg-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.cat === arcCategoryFilter);
  });

  const filtered = arcCategoryFilter === 'all'
    ? CHARACTERS
    : CHARACTERS.filter((c) => c.category === arcCategoryFilter);

  const rosterGrid = document.getElementById('char-roster-grid');
  rosterGrid.innerHTML = filtered.map((c) => `
    <button type="button" class="arc-roster-btn ${c.id === previewChar.id ? 'selected' : ''}" data-char="${c.id}">
      <div class="arc-roster-left">
        <span class="arc-roster-swatch" style="background:${c.accent}"></span>
        <div style="min-width:0;">
          <div class="arc-roster-name">${escapeHtml(c.name)}</div>
          <div class="arc-roster-sub">${escapeHtml(c.code)} · ${escapeHtml(c.gearLabel)}</div>
        </div>
      </div>
      ${c.id === equippedId ? '<span class="arc-roster-eq">ACTIVE</span>' : ''}
    </button>
  `).join('');

  rosterGrid.querySelectorAll('.arc-roster-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      previewCharacterId = btn.dataset.char;
      renderCharacterArcModal();
    });
  });

  document.getElementById('char-metrics-grid').innerHTML = previewChar.metrics
    .map((m) => renderMetricCardHtml(m, false))
    .join('');

  charPreview.setCharacter(previewChar.id, game.hero?.activeWeapon || 0);
}

function openCharacterArc() {
  if (!currentUser) return;
  closeSpinModal();
  closeArmory();
  closeSettings();
  if (document.body.classList.contains('phase-arena')) game.setPaused(true);
  previewCharacterId = getCharacterById(currentUser.stats.characterId).id;
  document.getElementById('character-arc-modal').classList.remove('hidden');
  renderCharacterArcModal();
  charPreview.start();
}

// ==================== SPIN FOR MONEY WHEEL SYSTEM ====================
function buildSpinWheelSvg() {
  const svg = document.getElementById('spin-wheel-svg');
  if (!svg || svg.childElementCount > 0) return;
  const cx = 160, cy = 160, r = 154;
  const sliceDeg = 360 / SPIN_PRIZES.length;
  let markup = '';

  SPIN_PRIZES.forEach((seg, idx) => {
    const startDeg = idx * sliceDeg - sliceDeg / 2 - 90;
    const endDeg = startDeg + sliceDeg;
    const a1 = (startDeg * Math.PI) / 180;
    const a2 = (endDeg * Math.PI) / 180;
    const x1 = cx + Math.cos(a1) * r;
    const y1 = cy + Math.sin(a1) * r;
    const x2 = cx + Math.cos(a2) * r;
    const y2 = cy + Math.sin(a2) * r;
    const midDeg = idx * sliceDeg;
    markup += `
      <path d="M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} Z"
        fill="${seg.color}" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
      <g transform="translate(${cx},${cy}) rotate(${midDeg})">
        <text x="0" y="-102" fill="${seg.text}" font-size="14" font-weight="800" text-anchor="middle"
          font-family="Orbitron, system-ui, sans-serif">${seg.label}</text>
      </g>`;
  });
  svg.innerHTML = markup;
}

function renderSpinModal() {
  if (!currentUser) return;
  const st = currentUser.stats;
  if (st.freeSpins === undefined) st.freeSpins = 3;
  buildSpinWheelSvg();

  document.getElementById('spin-credits').textContent = st.credits;
  document.getElementById('spin-free-pill').textContent = `FREE SPINS: ${st.freeSpins}`;

  const btn = document.getElementById('spin-action-btn');
  const label = document.getElementById('spin-btn-label');
  const canPaid = st.credits >= 100;
  btn.disabled = spinningNow || (st.freeSpins <= 0 && !canPaid);
  label.textContent = spinningNow
    ? 'SPINNING ORBITAL WHEEL...'
    : st.freeSpins > 0
      ? `🎰 USE FREE SPIN (${st.freeSpins} LEFT)`
      : canPaid
        ? '🎰 SPIN FOR ◈ 100 CREDITS'
        : 'NEED ◈ 100 CREDITS (OR CLEAR A WAVE)';
}

function openSpinModal() {
  if (!currentUser) return;
  closeCharacterArc();
  closeArmory();
  closeSettings();
  document.getElementById('spin-modal').classList.remove('hidden');
  renderSpinModal();
}

function closeSpinModal() {
  const modal = document.getElementById('spin-modal');
  if (modal) modal.classList.add('hidden');
}

function executeSpin() {
  if (!currentUser || spinningNow) return;
  const st = currentUser.stats;
  if (st.freeSpins === undefined) st.freeSpins = 3;

  if (st.freeSpins > 0) {
    st.freeSpins -= 1;
  } else if (st.credits >= 100) {
    st.credits -= 100;
  } else {
    return;
  }

  spinningNow = true;
  renderSpinModal();

  // Weighted prize pick
  const weights = [20, 18, 12, 20, 4, 15, 6, 5];
  const totalW = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * totalW;
  let winIdx = 0;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { winIdx = i; break; }
  }

  const prize = SPIN_PRIZES[winIdx];
  const sliceDeg = 360 / SPIN_PRIZES.length;
  const targetMod = (360 - winIdx * sliceDeg) % 360;
  const jitter = (Math.random() - 0.5) * 20;
  const curMod = ((wheelDeg % 360) + 360) % 360;
  let delta = (targetMod - curMod + 360) % 360;
  wheelDeg += 360 * 5 + delta + jitter;

  const rotEl = document.getElementById('spin-wheel-rotator');
  rotEl.style.transform = `rotate(${wheelDeg}deg)`;

  const banner = document.getElementById('spin-result-banner');
  banner.textContent = 'Spinning for Bio-Credits...';

  let tickCount = 0;
  const tickTimer = setInterval(() => {
    sound.playSpinTick();
    tickCount++;
    if (tickCount >= 14) clearInterval(tickTimer);
  }, 240);

  setTimeout(() => {
    clearInterval(tickTimer);
    st.credits += prize.credits;
    st.freeSpins += prize.spins;
    spinningNow = false;
    sound.playAuthSuccess();
    saveStatsDebounced();
    syncProfileToHub();
    renderSpinModal();
    banner.textContent = prize.spins > 0
      ? `🎉 WON +${prize.spins} FREE SPINS & ◈ ${prize.credits} CREDITS!`
      : `🎉 JACKPOT! WON ◈ ${prize.credits} BIO-CREDITS!`;
  }, 4300);
}

function closeCharacterArc() {
  const modal = document.getElementById('character-arc-modal');
  if (!modal || modal.classList.contains('hidden')) return;
  modal.classList.add('hidden');
  charPreview.stop();
  if (document.body.classList.contains('phase-arena')) game.setPaused(false);
}

function equipCharacter(characterId) {
  if (!currentUser) return;
  const cfg = getCharacterById(characterId);
  currentUser.stats.characterId = cfg.id;
  previewCharacterId = cfg.id;
  sound.playAuthSuccess();
  saveStatsDebounced();
  syncProfileToHub();
  if (document.body.classList.contains('phase-arena')) {
    game.refreshEquipment();
  }
  if (!document.getElementById('character-arc-modal')?.classList.contains('hidden')) {
    renderCharacterArcModal();
  }
}

// Bio-Armory & Gun Parts Modal
function openArmory() {
  if (!currentUser) return;
  closeSpinModal();
  closeCharacterArc();
  closeSettings();
  if (document.body.classList.contains('phase-arena')) game.setPaused(true);
  renderArmory();
  document.getElementById('armory-modal').classList.remove('hidden');
}

function closeArmory() {
  document.getElementById('armory-modal').classList.add('hidden');
  if (document.body.classList.contains('phase-arena')) game.setPaused(false);
}

// Settings, Keybindings & User Guide Modal
function openSettings(tab = null) {
  if (!currentUser) return;
  closeSpinModal();
  closeCharacterArc();
  closeArmory();
  listeningKeyAction = null;
  if (document.body.classList.contains('phase-arena')) game.setPaused(true);
  if (tab) switchSettingsTab(tab);
  renderSettingsModal();
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettings() {
  listeningKeyAction = null;
  const modal = document.getElementById('settings-modal');
  if (!modal || modal.classList.contains('hidden')) return;
  modal.classList.add('hidden');
  if (document.body.classList.contains('phase-arena')) game.setPaused(false);
}

function switchSettingsTab(tabName) {
  document.querySelectorAll('.settings-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.stab === tabName);
  });
  document.querySelectorAll('.settings-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `stab-${tabName}`);
  });
}

function renderKeybindsList() {
  const list = document.getElementById('keybinds-list');
  if (!list || !currentUser) return;
  const kb = normalizeKeybinds(currentUser.stats.keybinds);
  currentUser.stats.keybinds = kb;

  list.innerHTML = KEYBIND_ACTIONS.map((act) => {
    const isListening = listeningKeyAction === act.id;
    const keyText = isListening ? 'PRESS KEY...' : formatKeyCode(kb[act.id]);
    return `
      <div class="kb-row">
        <span class="kb-label">${act.label}</span>
        <button type="button" class="kb-key-btn ${isListening ? 'listening' : ''}" data-action="${act.id}">
          ${keyText}
        </button>
      </div>`;
  }).join('');

  list.querySelectorAll('.kb-key-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      listeningKeyAction = listeningKeyAction === btn.dataset.action ? null : btn.dataset.action;
      renderKeybindsList();
    });
  });
}

function renderSettingsModal() {
  const cfg = normalizeHudSettings(currentUser?.stats?.hudSettings);
  if (currentUser?.stats) currentUser.stats.hudSettings = cfg;

  const syncGroup = (groupId, activeVal) => {
    document.querySelectorAll(`#${groupId} .seg-btn`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.val === activeVal);
    });
  };
  syncGroup('set-camera-mode', cfg.cameraMode);
  syncGroup('set-hp-position', cfg.hpPosition);
  syncGroup('set-hp-style', cfg.hpStyle);
  syncGroup('set-hp-size', cfg.hpSize);
  syncGroup('set-gun-side', cfg.gunSide);

  const sensRange = document.getElementById('set-mouse-sens');
  const sensVal = document.getElementById('set-mouse-sens-val');
  if (sensRange) sensRange.value = String(cfg.mouseSensitivity || 1.0);
  if (sensVal) sensVal.textContent = `${Number(cfg.mouseSensitivity || 1.0).toFixed(2)}x`;

  const wheelBtn = document.getElementById('set-wheel-gun-toggle');
  if (wheelBtn) {
    wheelBtn.classList.toggle('active', cfg.wheelSwitchesGun);
    wheelBtn.textContent = cfg.wheelSwitchesGun ? 'ON' : 'OFF';
  }
  const ohBtn = document.getElementById('set-overhead-toggle');
  if (ohBtn) {
    ohBtn.classList.toggle('active', cfg.overheadHpBar);
    ohBtn.textContent = cfg.overheadHpBar ? 'ON' : 'OFF';
  }

  renderKeybindsList();
  syncKeybindLabels();
}

function renderArmory() {
  const st = currentUser.stats;
  st.gunParts = normalizeGunParts(st.gunParts);
  document.getElementById('armory-credits').textContent = st.credits;

  const gpGrid = document.getElementById('gunparts-grid');
  if (gpGrid) {
    gpGrid.innerHTML = GUN_PART_SLOTS.map((slotCfg) => {
      const unlocked = st.gunParts.unlocked[slotCfg.slot] || ['std'];
      const equipped = st.gunParts.equipped[slotCfg.slot] || 'std';
      const buttons = slotCfg.options.map((opt) => {
        const isOwned = unlocked.includes(opt.id);
        const isEq = equipped === opt.id;
        const canAfford = st.credits >= opt.cost;
        const tag = isEq
          ? '<span class="emerald">EQUIPPED</span>'
          : isOwned
            ? '<span class="cyan">EQUIP</span>'
            : `<span class="gold">◈ ${opt.cost}</span>`;
        return `
          <button
            type="button"
            class="gunpart-opt-btn ${isEq ? 'equipped' : ''}"
            data-slot="${slotCfg.slot}"
            data-opt="${opt.id}"
            ${!isOwned && !canAfford ? 'disabled' : ''}
          >
            <div class="gunpart-opt-top"><span>${opt.name}</span>${tag}</div>
            <div class="gunpart-opt-sub">${opt.bonusDesc}</div>
          </button>`;
      }).join('');
      return `
        <div class="gunpart-slot-card">
          <div class="gunpart-slot-title">${slotCfg.label}</div>
          ${buttons}
        </div>`;
    }).join('');

    gpGrid.querySelectorAll('.gunpart-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.slot;
        const optId = btn.dataset.opt;
        const slotCfg = GUN_PART_SLOTS.find((s) => s.slot === slot);
        const opt = slotCfg?.options.find((o) => o.id === optId);
        if (!opt) return;
        const unlocked = st.gunParts.unlocked[slot] || ['std'];
        if (!unlocked.includes(optId)) {
          if (st.credits < opt.cost) return;
          st.credits -= opt.cost;
          unlocked.push(optId);
          st.gunParts.unlocked[slot] = unlocked;
        }
        st.gunParts.equipped[slot] = optId;
        sound.playAuthSuccess();
        saveStatsDebounced();
        syncProfileToHub();
        refreshWeaponDockSvgs();
        if (document.body.classList.contains('phase-arena')) {
          game.refreshEquipment();
        }
        renderArmory();
      });
    });
  }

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
        game.emitHud();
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

  document.getElementById('auth-story-btn')?.addEventListener('click', () => {
    sound.playClick();
    storyPlayer.open(0);
  });
  document.getElementById('hub-story-btn')?.addEventListener('click', () => {
    sound.playClick();
    storyPlayer.open(0);
  });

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

  document.getElementById('hub-play-btn')?.addEventListener('click', () => {
    sound.playClick();
    setHubHotspotsOpen(true);
  });
  document.getElementById('hub-hotspot-back-btn')?.addEventListener('click', () => {
    sound.playClick();
    setHubHotspotsOpen(false);
  });

  document.getElementById('hub-spin-btn')?.addEventListener('click', () => {
    sound.playClick();
    openSpinModal();
  });
  document.getElementById('hub-clues-btn')?.addEventListener('click', () => {
    sound.playClick();
    openCluesModal();
  });
  document.getElementById('sector-lock-banner')?.addEventListener('click', () => {
    sound.playClick();
    openCluesModal();
  });
  document.getElementById('close-clues-btn')?.addEventListener('click', closeCluesModal);
  document.getElementById('close-spin-btn')?.addEventListener('click', closeSpinModal);
  document.getElementById('spin-action-btn')?.addEventListener('click', executeSpin);

  document.getElementById('hub-character-btn')?.addEventListener('click', () => { sound.playClick(); openCharacterArc(); });
  document.getElementById('hud-character-btn')?.addEventListener('click', () => { sound.playClick(); openCharacterArc(); });
  document.getElementById('close-char-arc-btn')?.addEventListener('click', closeCharacterArc);
  document.getElementById('equip-character-btn')?.addEventListener('click', () => {
    equipCharacter(previewCharacterId);
  });

  document.querySelectorAll('.arc-seg-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      sound.playClick();
      arcCategoryFilter = tab.dataset.cat || 'all';
      const filtered = arcCategoryFilter === 'all'
        ? CHARACTERS
        : CHARACTERS.filter((c) => c.category === arcCategoryFilter);
      if (filtered.length && !filtered.some((c) => c.id === previewCharacterId)) {
        previewCharacterId = filtered[0].id;
      }
      renderCharacterArcModal();
    });
  });

  document.getElementById('hub-armory-btn').addEventListener('click', () => { sound.playClick(); openArmory(); });
  document.getElementById('hud-armory-btn').addEventListener('click', () => { sound.playClick(); openArmory(); });
  document.getElementById('side-parts-btn')?.addEventListener('click', () => { sound.playClick(); openArmory(); });
  document.getElementById('close-armory-btn').addEventListener('click', closeArmory);

  document.getElementById('hud-camera-btn')?.addEventListener('click', () => {
    sound.playClick();
    game.cycleCameraMode();
  });
  document.getElementById('hud-settings-btn')?.addEventListener('click', () => { sound.playClick(); openSettings(); });
  document.getElementById('hud-top-settings-btn')?.addEventListener('click', () => { sound.playClick(); openSettings(); });
  document.getElementById('close-settings-btn')?.addEventListener('click', closeSettings);
  document.getElementById('settings-open-armory-btn')?.addEventListener('click', () => { sound.playClick(); openArmory(); });

  document.querySelectorAll('.settings-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      sound.playClick();
      listeningKeyAction = null;
      switchSettingsTab(tabBtn.dataset.stab);
      renderKeybindsList();
    });
  });

  const wireSegSetting = (groupId, key) => {
    document.querySelectorAll(`#${groupId} .seg-btn`).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!currentUser) return;
        sound.playClick();
        currentUser.stats.hudSettings = normalizeHudSettings(currentUser.stats.hudSettings);
        currentUser.stats.hudSettings[key] = btn.dataset.val;
        saveStatsDebounced();
        applyHudSettings();
        renderSettingsModal();
      });
    });
  };
  wireSegSetting('set-camera-mode', 'cameraMode');
  wireSegSetting('set-hp-position', 'hpPosition');
  wireSegSetting('set-hp-style', 'hpStyle');
  wireSegSetting('set-hp-size', 'hpSize');
  wireSegSetting('set-gun-side', 'gunSide');

  document.getElementById('set-mouse-sens')?.addEventListener('input', (e) => {
    if (!currentUser) return;
    const val = Math.max(0.3, Math.min(2.5, Number(e.target.value) || 1.0));
    currentUser.stats.hudSettings = normalizeHudSettings(currentUser.stats.hudSettings);
    currentUser.stats.hudSettings.mouseSensitivity = val;
    const sensVal = document.getElementById('set-mouse-sens-val');
    if (sensVal) sensVal.textContent = `${val.toFixed(2)}x`;
    saveStatsDebounced();
    applyHudSettings();
  });

  document.getElementById('set-wheel-gun-toggle')?.addEventListener('click', () => {
    if (!currentUser) return;
    sound.playClick();
    currentUser.stats.hudSettings = normalizeHudSettings(currentUser.stats.hudSettings);
    currentUser.stats.hudSettings.wheelSwitchesGun = !currentUser.stats.hudSettings.wheelSwitchesGun;
    saveStatsDebounced();
    applyHudSettings();
    renderSettingsModal();
  });

  document.getElementById('set-overhead-toggle')?.addEventListener('click', () => {
    if (!currentUser) return;
    sound.playClick();
    currentUser.stats.hudSettings = normalizeHudSettings(currentUser.stats.hudSettings);
    currentUser.stats.hudSettings.overheadHpBar = !currentUser.stats.hudSettings.overheadHpBar;
    saveStatsDebounced();
    applyHudSettings();
    renderSettingsModal();
  });

  document.getElementById('reset-keybinds-btn')?.addEventListener('click', () => {
    if (!currentUser) return;
    sound.playClick();
    listeningKeyAction = null;
    currentUser.stats.keybinds = { ...DEFAULT_KEYBINDS };
    saveStatsDebounced();
    applyHudSettings();
    renderSettingsModal();
  });

  // Allow wheel scrolling directly on the side gun bar (scrolls list or switches weapons if list fits)
  const sideDockEl = document.getElementById('side-gun-dock');
  const sideScrollEl = document.getElementById('side-weapon-scroll');
  sideDockEl?.addEventListener('wheel', (e) => {
    e.stopPropagation();
    if (!sideScrollEl) return;
    if (sideScrollEl.scrollHeight <= sideScrollEl.clientHeight + 2 && game.running && !game.paused && game.hero) {
      e.preventDefault();
      const dir = Math.sign(e.deltaY);
      const nextIdx = (game.hero.activeWeapon + dir + WEAPONS.length) % WEAPONS.length;
      game.selectWeapon(nextIdx);
    }
  }, { passive: false });

  document.getElementById('deploy-arena-btn').addEventListener('click', launchArena);

  const handleLogout = async () => {
    game.stop();
    charPreview.stop();
    await api.logout();
    currentUser = null;
    document.getElementById('gameover-modal').classList.add('hidden');
    document.getElementById('clues-modal')?.classList.add('hidden');
    document.getElementById('spin-modal')?.classList.add('hidden');
    document.getElementById('character-arc-modal')?.classList.add('hidden');
    document.getElementById('armory-modal').classList.add('hidden');
    document.getElementById('settings-modal')?.classList.add('hidden');
    setPhase('auth');
    refreshLeaderboard();
  };

  document.getElementById('hub-logout-btn').addEventListener('click', handleLogout);
  document.getElementById('hud-logout-btn').addEventListener('click', handleLogout);

  document.getElementById('hud-globe-btn').addEventListener('click', () => {
    game.stop();
    api.saveProfile(currentUser.stats);
    syncProfileToHub();
    setHubHotspotsOpen(false);
    setPhase('globe');
  });

  document.getElementById('retry-arena-btn').addEventListener('click', () => {
    if (pendingNextSectorId) {
      const nextId = pendingNextSectorId;
      pendingNextSectorId = null;
      selectSector(nextId, true);
    }
    launchArena();
  });
  document.getElementById('return-globe-btn').addEventListener('click', () => {
    if (pendingNextSectorId) {
      const nextId = pendingNextSectorId;
      pendingNextSectorId = null;
      selectSector(nextId, true);
    }
    document.getElementById('gameover-modal').classList.add('hidden');
    syncProfileToHub();
    renderSectorCards();
    setHubHotspotsOpen(false);
    setPhase('globe');
  });

  document.querySelectorAll('.weapon-slot').forEach((slot) => {
    slot.addEventListener('click', () => game.selectWeapon(Number(slot.dataset.weapon)));
  });
  document.getElementById('skill-heal-btn').addEventListener('click', () => game.tryHeal());
  document.getElementById('skill-ult-btn').addEventListener('click', () => game.tryUltimate());
  document.getElementById('lyra-minimized-btn').addEventListener('click', () => praise.trigger('manual', { force: true }));

  window.addEventListener('keydown', (e) => {
    if (listeningKeyAction && currentUser) {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        listeningKeyAction = null;
        renderKeybindsList();
        return;
      }
      const kb = normalizeKeybinds(currentUser.stats.keybinds);
      const oldCode = kb[listeningKeyAction];
      const conflictAction = Object.keys(kb).find((k) => k !== listeningKeyAction && kb[k] === e.code);
      if (conflictAction) {
        kb[conflictAction] = oldCode;
      }
      kb[listeningKeyAction] = e.code;
      currentUser.stats.keybinds = kb;
      listeningKeyAction = null;
      sound.playAuthSuccess();
      saveStatsDebounced();
      applyHudSettings();
      renderSettingsModal();
      return;
    }

    const kb = normalizeKeybinds(currentUser?.stats?.keybinds);
    if (e.code === 'Escape' && !document.getElementById('story-modal')?.classList.contains('hidden')) {
      storyPlayer.stop();
    } else if (e.code === 'Escape' && !document.getElementById('clues-modal')?.classList.contains('hidden')) {
      closeCluesModal();
    } else if (e.code === 'Escape' && !document.getElementById('spin-modal')?.classList.contains('hidden')) {
      closeSpinModal();
    } else if (e.code === 'Escape' && !document.getElementById('character-arc-modal')?.classList.contains('hidden')) {
      closeCharacterArc();
    } else if (e.code === 'Escape' && !document.getElementById('armory-modal').classList.contains('hidden')) {
      closeArmory();
    } else if (e.code === 'Escape' && !document.getElementById('settings-modal')?.classList.contains('hidden')) {
      closeSettings();
    } else if (e.code === kb.mute && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      sound.toggleMute();
      syncMuteIcons();
    } else if (e.code === kb.globe && document.body.classList.contains('phase-arena') && !game.paused) {
      document.getElementById('hud-globe-btn').click();
    }
  }, true);
}

async function bootstrap() {
  globe.init((sectorId) => selectSector(sectorId, true));
  setupAuthEvents();
  setupHubAndArenaEvents();

  await api.checkServer();
  syncDbStatusPill();

  refreshLeaderboard();

  const restored = await api.restoreSession();
  if (restored) {
    enterGlobeHub(restored);
  } else {
    setPhase('auth');
  }
}

bootstrap();
