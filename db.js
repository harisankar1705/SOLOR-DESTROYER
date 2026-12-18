const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'earth.db');
const LEGACY_USERS_FILE = path.join(DATA_DIR, 'users.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

const WEAPON_KEYS = ['venom', 'blight', 'contagion', 'solar', 'serpent', 'viper', 'railgun'];
const VALID_CHARACTERS = ['saffron', 'shinobi', 'crimson', 'wraith', 'cobalt', 'plague', 'mech'];
const PART_SLOTS = {
  barrel: ['std', 'rifled', 'heavy'],
  core: ['std', 'isotope', 'omega'],
  mag: ['std', 'rapid', 'overload'],
  optic: ['std', 'reflex', 'predator'],
};

function defaultProfileStats(faction = 'venom') {
  return {
    faction,
    characterId: 'plague',
    level: 1,
    campaignLevel: 0,
    xp: 0,
    credits: 350,
    freeSpins: 3,
    bestScore: 0,
    highestWave: 1,
    totalKills: 0,
    poisonKills: 0,
    headshots: 0,
    comboBest: 0,
    preferredSector: 'malabar',
    unlockedSectors: ['malabar', 'tokyo', 'sahara', 'arctic', 'russia'],
    weaponLevels: {
      venom: 1,
      blight: 1,
      contagion: 1,
      solar: 1,
      serpent: 1,
      viper: 1,
      railgun: 1,
    },
    gunParts: {
      equipped: { barrel: 'std', core: 'std', mag: 'std', optic: 'std' },
      unlocked: { barrel: ['std'], core: ['std'], mag: ['std'], optic: ['std'] },
    },
    hudSettings: {
      hpPosition: 'bottom',
      hpStyle: 'segmented',
      hpSize: 'standard',
      overheadHpBar: false,
      gunSide: 'left',
      wheelSwitchesGun: false,
      cameraMode: 'tps',
      mouseSensitivity: 1.0,
    },
    keybinds: {
      moveUp: 'KeyW',
      moveDown: 'KeyS',
      moveLeft: 'KeyA',
      moveRight: 'KeyD',
      jump: 'Space',
      dash: 'ShiftLeft',
      crouch: 'ControlLeft',
      heal: 'KeyQ',
      ult: 'KeyR',
      quickFlask: 'KeyF',
      cameraToggle: 'KeyP',
      weapon1: 'Digit1',
      weapon2: 'Digit2',
      weapon3: 'Digit3',
      weapon4: 'Digit4',
      weapon5: 'Digit5',
      weapon6: 'Digit6',
      weapon7: 'Digit7',
      armory: 'KeyB',
      settings: 'KeyV',
      cheer: 'KeyC',
      mute: 'KeyM',
      globe: 'KeyG',
    },
  };
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHashHex) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    email TEXT,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar TEXT NOT NULL DEFAULT 'valkyrie',
    faction TEXT NOT NULL DEFAULT 'venom',
    character_id TEXT NOT NULL DEFAULT 'plague',
    level INTEGER NOT NULL DEFAULT 1,
    campaign_level INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    credits INTEGER NOT NULL DEFAULT 350,
    free_spins INTEGER NOT NULL DEFAULT 3,
    best_score INTEGER NOT NULL DEFAULT 0,
    highest_wave INTEGER NOT NULL DEFAULT 1,
    total_kills INTEGER NOT NULL DEFAULT 0,
    poison_kills INTEGER NOT NULL DEFAULT 0,
    headshots INTEGER NOT NULL DEFAULT 0,
    combo_best INTEGER NOT NULL DEFAULT 0,
    preferred_sector TEXT NOT NULL DEFAULT 'malabar',
    unlocked_sectors_json TEXT NOT NULL DEFAULT '["malabar","tokyo","sahara","arctic","russia"]',
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_weapon_levels (
    user_id TEXT NOT NULL,
    weapon_key TEXT NOT NULL,
    tier INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, weapon_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_gun_parts (
    user_id TEXT NOT NULL,
    slot TEXT NOT NULL,
    equipped_id TEXT NOT NULL DEFAULT 'std',
    unlocked_json TEXT NOT NULL DEFAULT '["std"]',
    PRIMARY KEY (user_id, slot),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY,
    hud_settings_json TEXT NOT NULL,
    keybinds_json TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS match_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    sector_id TEXT NOT NULL,
    camera_mode TEXT NOT NULL DEFAULT 'tps',
    score INTEGER NOT NULL DEFAULT 0,
    wave_reached INTEGER NOT NULL DEFAULT 1,
    kills INTEGER NOT NULL DEFAULT 0,
    headshots INTEGER NOT NULL DEFAULT 0,
    poison_kills INTEGER NOT NULL DEFAULT 0,
    combo_best INTEGER NOT NULL DEFAULT 0,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    played_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_users_best_score ON users(best_score DESC);
  CREATE INDEX IF NOT EXISTS idx_matches_user ON match_history(user_id, played_at DESC);
`);

try {
  db.exec('ALTER TABLE users ADD COLUMN campaign_level INTEGER NOT NULL DEFAULT 0;');
} catch {
  // Column already exists
}

function normalizeStats(incoming, prev = null) {
  const base = prev || defaultProfileStats();
  const inObj = incoming || {};
  const defaults = defaultProfileStats(base.faction || 'venom');

  const prevWL = base.weaponLevels || defaults.weaponLevels;
  const inWL = inObj.weaponLevels || {};
  const weaponLevels = {};
  for (const wk of WEAPON_KEYS) {
    weaponLevels[wk] = clampInt(inWL[wk], 1, 5, prevWL[wk] || 1);
  }

  const prevGP = base.gunParts || defaults.gunParts;
  const inGP = inObj.gunParts || {};
  const gunParts = { equipped: {}, unlocked: {} };
  for (const [slot, allowed] of Object.entries(PART_SLOTS)) {
    const rawArr = inGP.unlocked?.[slot] || prevGP.unlocked?.[slot] || ['std'];
    const clean = Array.isArray(rawArr) ? rawArr.filter((id) => allowed.includes(id)) : [];
    if (!clean.includes('std')) clean.unshift('std');
    gunParts.unlocked[slot] = [...new Set(clean)];
    const candEq = inGP.equipped?.[slot] || prevGP.equipped?.[slot] || 'std';
    gunParts.equipped[slot] = gunParts.unlocked[slot].includes(candEq) ? candEq : 'std';
  }

  const prevHUD = base.hudSettings || defaults.hudSettings;
  const inHUD = inObj.hudSettings || {};
  const sensRaw = Number(inHUD.mouseSensitivity ?? prevHUD.mouseSensitivity ?? 1.0);
  const hudSettings = {
    hpPosition: ['bottom', 'top', 'both'].includes(inHUD.hpPosition) ? inHUD.hpPosition : (prevHUD.hpPosition || 'bottom'),
    hpStyle: ['segmented', 'solid', 'crimson'].includes(inHUD.hpStyle) ? inHUD.hpStyle : (prevHUD.hpStyle || 'segmented'),
    hpSize: ['compact', 'standard', 'large'].includes(inHUD.hpSize) ? inHUD.hpSize : (prevHUD.hpSize || 'standard'),
    overheadHpBar: inHUD.overheadHpBar !== undefined ? Boolean(inHUD.overheadHpBar) : Boolean(prevHUD.overheadHpBar),
    gunSide: ['left', 'right'].includes(inHUD.gunSide) ? inHUD.gunSide : (prevHUD.gunSide || 'left'),
    wheelSwitchesGun: inHUD.wheelSwitchesGun !== undefined ? Boolean(inHUD.wheelSwitchesGun) : Boolean(prevHUD.wheelSwitchesGun),
    cameraMode: ['tps', 'fps', 'arcade'].includes(inHUD.cameraMode) ? inHUD.cameraMode : (prevHUD.cameraMode || 'tps'),
    mouseSensitivity: Number.isFinite(sensRaw) ? Math.max(0.3, Math.min(2.5, Number(sensRaw.toFixed(2)))) : 1.0,
  };

  const defaultKB = defaults.keybinds;
  const prevKB = base.keybinds || defaultKB;
  const inKB = inObj.keybinds || {};
  const keybinds = {};
  for (const k of Object.keys(defaultKB)) {
    const cand = inKB[k] || prevKB[k] || defaultKB[k];
    keybinds[k] = typeof cand === 'string' && /^[A-Za-z0-9]{1,24}$/.test(cand) ? cand : defaultKB[k];
  }
  // Upgrade legacy profiles smoothly when jump is newly added and dash held Space
  if (!inKB.jump && !prevKB.jump && keybinds.dash === 'Space') {
    keybinds.jump = 'Space';
    keybinds.dash = 'ShiftLeft';
  }

  const nextCampaign = Math.max(base.campaignLevel || 0, clampInt(inObj.campaignLevel, 0, 100, 0));
  const allowedSectors = ['malabar', 'tokyo', 'sahara', 'arctic', 'russia'];
  if (nextCampaign >= 100) allowedSectors.push('antarctica');
  const rawPref = typeof inObj.preferredSector === 'string' ? inObj.preferredSector.slice(0, 24) : base.preferredSector;

  return {
    faction: ['venom', 'plague', 'solar'].includes(inObj.faction) ? inObj.faction : base.faction,
    characterId: VALID_CHARACTERS.includes(inObj.characterId)
      ? inObj.characterId
      : (VALID_CHARACTERS.includes(base.characterId) ? base.characterId : 'plague'),
    level: clampInt(inObj.level, 1, 999, base.level),
    campaignLevel: nextCampaign,
    xp: clampInt(inObj.xp, 0, 10_000_000, base.xp),
    credits: clampInt(inObj.credits, 0, 10_000_000, base.credits),
    freeSpins: clampInt(inObj.freeSpins, 0, 999, base.freeSpins !== undefined ? base.freeSpins : 3),
    bestScore: Math.max(base.bestScore || 0, clampInt(inObj.bestScore, 0, 99_999_999, 0)),
    highestWave: Math.max(base.highestWave || 1, clampInt(inObj.highestWave, 1, 999, 1)),
    totalKills: Math.max(base.totalKills || 0, clampInt(inObj.totalKills, 0, 99_999_999, 0)),
    poisonKills: Math.max(base.poisonKills || 0, clampInt(inObj.poisonKills, 0, 99_999_999, 0)),
    headshots: Math.max(base.headshots || 0, clampInt(inObj.headshots, 0, 99_999_999, 0)),
    comboBest: Math.max(base.comboBest || 0, clampInt(inObj.comboBest, 0, 99999, 0)),
    preferredSector: allowedSectors.includes(rawPref) ? rawPref : 'malabar',
    unlockedSectors: allowedSectors,
    weaponLevels,
    gunParts,
    hudSettings,
    keybinds,
  };
}

function hydrateUserRow(row) {
  if (!row) return null;
  const wlRows = db.prepare('SELECT weapon_key, tier FROM user_weapon_levels WHERE user_id = ?').all(row.id);
  const weaponLevels = { venom: 1, blight: 1, contagion: 1, solar: 1, serpent: 1, viper: 1, railgun: 1 };
  for (const r of wlRows) {
    if (WEAPON_KEYS.includes(r.weapon_key)) weaponLevels[r.weapon_key] = r.tier;
  }

  const gpRows = db.prepare('SELECT slot, equipped_id, unlocked_json FROM user_gun_parts WHERE user_id = ?').all(row.id);
  const gunParts = {
    equipped: { barrel: 'std', core: 'std', mag: 'std', optic: 'std' },
    unlocked: { barrel: ['std'], core: ['std'], mag: ['std'], optic: ['std'] },
  };
  for (const r of gpRows) {
    if (PART_SLOTS[r.slot]) {
      gunParts.equipped[r.slot] = r.equipped_id || 'std';
      try {
        gunParts.unlocked[r.slot] = JSON.parse(r.unlocked_json || '["std"]');
      } catch {
        gunParts.unlocked[r.slot] = ['std'];
      }
    }
  }

  const prefRow = db.prepare('SELECT hud_settings_json, keybinds_json FROM user_preferences WHERE user_id = ?').get(row.id);
  let rawHud = {};
  let rawKb = {};
  if (prefRow) {
    try { rawHud = JSON.parse(prefRow.hud_settings_json || '{}'); } catch { rawHud = {}; }
    try { rawKb = JSON.parse(prefRow.keybinds_json || '{}'); } catch { rawKb = {}; }
  }

  let unlockedSectors = ['malabar', 'tokyo', 'sahara', 'arctic'];
  try {
    const parsed = JSON.parse(row.unlocked_sectors_json || '[]');
    if (Array.isArray(parsed) && parsed.length) unlockedSectors = parsed;
  } catch {
    // keep defaults
  }

  const stats = normalizeStats({
    faction: row.faction,
    characterId: row.character_id,
    level: row.level,
    campaignLevel: row.campaign_level ?? 0,
    xp: row.xp,
    credits: row.credits,
    freeSpins: row.free_spins,
    bestScore: row.best_score,
    highestWave: row.highest_wave,
    totalKills: row.total_kills,
    poisonKills: row.poison_kills,
    headshots: row.headshots,
    comboBest: row.combo_best,
    preferredSector: row.preferred_sector,
    unlockedSectors,
    weaponLevels,
    gunParts,
    hudSettings: rawHud,
    keybinds: rawKb,
  });

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    salt: row.salt,
    passwordHash: row.password_hash,
    avatar: row.avatar || 'valkyrie',
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    stats,
  };
}

function insertFullUser(u) {
  const st = normalizeStats(u.stats, defaultProfileStats(u.stats?.faction || 'venom'));
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (
      id, username, display_name, email, salt, password_hash, avatar,
      faction, character_id, level, campaign_level, xp, credits, free_spins, best_score, highest_wave,
      total_kills, poison_kills, headshots, combo_best,
      preferred_sector, unlocked_sectors_json, created_at, last_login_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    u.id,
    u.username,
    u.displayName || u.username,
    u.email || `${u.username}@earth.local`,
    u.salt,
    u.passwordHash,
    u.avatar || 'valkyrie',
    st.faction,
    st.characterId,
    st.level,
    st.campaignLevel || 0,
    st.xp,
    st.credits,
    st.freeSpins,
    st.bestScore,
    st.highestWave,
    st.totalKills,
    st.poisonKills,
    st.headshots,
    st.comboBest,
    st.preferredSector,
    JSON.stringify(st.unlockedSectors),
    u.createdAt || nowIso,
    u.lastLoginAt || nowIso
  );

  const insWL = db.prepare('INSERT OR REPLACE INTO user_weapon_levels (user_id, weapon_key, tier) VALUES (?, ?, ?)');
  for (const wk of WEAPON_KEYS) {
    insWL.run(u.id, wk, st.weaponLevels[wk] || 1);
  }

  const insGP = db.prepare('INSERT OR REPLACE INTO user_gun_parts (user_id, slot, equipped_id, unlocked_json) VALUES (?, ?, ?, ?)');
  for (const slot of Object.keys(PART_SLOTS)) {
    insGP.run(u.id, slot, st.gunParts.equipped[slot] || 'std', JSON.stringify(st.gunParts.unlocked[slot] || ['std']));
  }

  db.prepare('INSERT OR REPLACE INTO user_preferences (user_id, hud_settings_json, keybinds_json) VALUES (?, ?, ?)').run(
    u.id,
    JSON.stringify(st.hudSettings),
    JSON.stringify(st.keybinds)
  );
}

function bootstrapDatabase() {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (countRow && countRow.cnt > 0) return;

  db.exec('BEGIN');
  try {
    if (fs.existsSync(LEGACY_USERS_FILE)) {
      const raw = fs.readFileSync(LEGACY_USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const legacyUser of parsed) {
          if (legacyUser && legacyUser.id && legacyUser.username && legacyUser.salt && legacyUser.passwordHash) {
            insertFullUser(legacyUser);
          }
        }
        db.exec('COMMIT');
        console.log(`[SQLite] Migrated ${parsed.length} operator(s) from data/users.json into data/earth.db`);
        return;
      }
    }

    const { salt, hash } = hashPassword('earth2026');
    insertFullUser({
      id: 'op-ace-01',
      username: 'ace',
      displayName: 'Commander Ace',
      email: 'ace@earthdefense.org',
      salt,
      passwordHash: hash,
      avatar: 'valkyrie',
      stats: {
        ...defaultProfileStats('venom'),
        level: 3,
        xp: 420,
        credits: 650,
        bestScore: 4850,
        highestWave: 4,
        totalKills: 64,
        poisonKills: 41,
        headshots: 18,
        comboBest: 12,
      },
    });
    db.exec('COMMIT');
    console.log('[SQLite] Seeded starter Commander Ace account into data/earth.db');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[SQLite bootstrap error]', err);
  }
}

bootstrapDatabase();

function findUserById(id) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return hydrateUserRow(row);
}

function findUserByIdentifier(identifier) {
  const clean = String(identifier || '').trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ? LIMIT 1').get(clean, clean);
  return hydrateUserRow(row);
}

function createUser({ username, displayName, email, password, faction = 'venom', avatar = 'valkyrie' }) {
  const { salt, hash } = hashPassword(password);
  const newUser = {
    id: 'op-' + crypto.randomUUID(),
    username,
    displayName: displayName || username,
    email: email || `${username}@earth.local`,
    salt,
    passwordHash: hash,
    avatar,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    stats: defaultProfileStats(faction),
  };

  db.exec('BEGIN');
  try {
    insertFullUser(newUser);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return findUserById(newUser.id);
}

function touchLastLogin(id) {
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), id);
}

function syncCloudUser(cloudUser, rawPassword = '') {
  if (!cloudUser || !cloudUser.username) return null;
  const cleanUser = String(cloudUser.username).trim().toLowerCase();
  const existing = findUserByIdentifier(cleanUser);
  const mergedStats = normalizeStats(cloudUser.stats);
  if (existing) {
    if (rawPassword) {
      const { salt, hash } = hashPassword(rawPassword);
      db.prepare('UPDATE users SET display_name = ?, email = ?, salt = ?, password_hash = ?, last_login_at = ? WHERE id = ?')
        .run(
          cloudUser.displayName || existing.displayName,
          cloudUser.email || existing.email,
          salt,
          hash,
          new Date().toISOString(),
          existing.id
        );
    } else {
      touchLastLogin(existing.id);
    }
    return saveUserStatsDirect(existing.id, mergedStats);
  }
  const { salt, hash } = hashPassword(rawPassword || crypto.randomBytes(16).toString('hex'));
  const newUser = {
    id: `sb-${cloudUser.id}`,
    username: cleanUser,
    displayName: cloudUser.displayName || cleanUser,
    email: cloudUser.email || `${cleanUser}@earth.local`,
    salt,
    passwordHash: hash,
    avatar: cloudUser.avatar || 'valkyrie',
    createdAt: cloudUser.createdAt || new Date().toISOString(),
    lastLoginAt: cloudUser.lastLoginAt || new Date().toISOString(),
    stats: mergedStats,
  };
  db.exec('BEGIN');
  try {
    insertFullUser(newUser);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return findUserById(newUser.id);
}

function saveUserStatsDirect(id, merged) {
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE users SET
        faction = ?, character_id = ?, level = ?, campaign_level = ?, xp = ?, credits = ?, free_spins = ?,
        best_score = ?, highest_wave = ?, total_kills = ?, poison_kills = ?,
        headshots = ?, combo_best = ?, preferred_sector = ?, unlocked_sectors_json = ?
      WHERE id = ?
    `).run(
      merged.faction,
      merged.characterId,
      merged.level,
      merged.campaignLevel || 0,
      merged.xp,
      merged.credits,
      merged.freeSpins,
      merged.bestScore,
      merged.highestWave,
      merged.totalKills,
      merged.poisonKills,
      merged.headshots,
      merged.comboBest,
      merged.preferredSector,
      JSON.stringify(merged.unlockedSectors),
      id
    );

    const upWL = db.prepare('INSERT OR REPLACE INTO user_weapon_levels (user_id, weapon_key, tier) VALUES (?, ?, ?)');
    for (const wk of WEAPON_KEYS) {
      upWL.run(id, wk, merged.weaponLevels[wk] || 1);
    }

    const upGP = db.prepare('INSERT OR REPLACE INTO user_gun_parts (user_id, slot, equipped_id, unlocked_json) VALUES (?, ?, ?, ?)');
    for (const slot of Object.keys(PART_SLOTS)) {
      upGP.run(id, slot, merged.gunParts.equipped[slot] || 'std', JSON.stringify(merged.gunParts.unlocked[slot] || ['std']));
    }

    db.prepare('INSERT OR REPLACE INTO user_preferences (user_id, hud_settings_json, keybinds_json) VALUES (?, ?, ?)').run(
      id,
      JSON.stringify(merged.hudSettings),
      JSON.stringify(merged.keybinds)
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return findUserById(id);
}

function saveUserStats(id, incomingStats) {
  const existing = findUserById(id);
  if (!existing) return null;
  const merged = normalizeStats(incomingStats, existing.stats);
  return saveUserStatsDirect(id, merged);
}

function recordMatch({ userId, sectorId, cameraMode, score, waveReached, kills, headshots, poisonKills, comboBest, durationSec }) {
  const userExists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId);
  if (!userExists) return null;
  const info = db.prepare(`
    INSERT INTO match_history (
      user_id, sector_id, camera_mode, score, wave_reached, kills, headshots, poison_kills, combo_best, duration_sec, played_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    String(sectorId || 'malabar').slice(0, 24),
    ['tps', 'fps', 'arcade'].includes(cameraMode) ? cameraMode : 'tps',
    clampInt(score, 0, 99_999_999, 0),
    clampInt(waveReached, 1, 999, 1),
    clampInt(kills, 0, 999_999, 0),
    clampInt(headshots, 0, 999_999, 0),
    clampInt(poisonKills, 0, 999_999, 0),
    clampInt(comboBest, 0, 99_999, 0),
    clampInt(durationSec, 0, 86_400, 0),
    new Date().toISOString()
  );
  return { id: Number(info.lastInsertRowid) };
}

function getRecentMatches(userId, limit = 8) {
  return db.prepare(`
    SELECT id, sector_id AS sectorId, camera_mode AS cameraMode, score,
           wave_reached AS waveReached, kills, headshots, poison_kills AS poisonKills,
           combo_best AS comboBest, duration_sec AS durationSec, played_at AS playedAt
    FROM match_history
    WHERE user_id = ?
    ORDER BY played_at DESC
    LIMIT ?
  `).all(userId, limit);
}

function getLeaderboard(limit = 10) {
  return db.prepare(`
    SELECT username, display_name AS displayName, faction, level,
           best_score AS bestScore, highest_wave AS highestWave,
           poison_kills AS poisonKills, headshots
    FROM users
    ORDER BY best_score DESC, level DESC
    LIMIT ?
  `).all(limit);
}

function getDatabaseStats() {
  const u = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  const m = db.prepare('SELECT COUNT(*) AS cnt FROM match_history').get();
  return {
    engine: 'SQLite (node:sqlite)',
    dbPath: 'data/earth.db',
    usersCount: u?.cnt || 0,
    matchesCount: m?.cnt || 0,
  };
}

module.exports = {
  defaultProfileStats,
  normalizeStats,
  verifyPassword,
  findUserById,
  findUserByIdentifier,
  createUser,
  syncCloudUser,
  touchLastLogin,
  saveUserStats,
  recordMatch,
  getRecentMatches,
  getLeaderboard,
  getDatabaseStats,
};
