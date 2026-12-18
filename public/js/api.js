const TOKEN_KEY = 'earth_vanguard_token';
const LOCAL_USERS_KEY = 'earth_vanguard_local_users';
const LOCAL_CURRENT_KEY = 'earth_vanguard_local_session';

function defaultStats(faction = 'venom') {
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
    weaponLevels: { venom: 1, blight: 1, contagion: 1, solar: 1, serpent: 1, viper: 1, railgun: 1 },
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

class AuthClient {
  constructor() {
    this.token = localStorage.getItem(TOKEN_KEY) || '';
    this.serverOnline = false;
    this.dbInfo = null;
  }

  async checkServer() {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      this.serverOnline = res.ok;
      if (res.ok) {
        const data = await res.json().catch(() => null);
        this.dbInfo = data?.db || null;
      }
      return res.ok;
    } catch {
      this.serverOnline = false;
      this.dbInfo = null;
      return false;
    }
  }

  headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this.token) h['Authorization'] = `Bearer ${this.token}`;
    return h;
  }

  setToken(token) {
    this.token = token || '';
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  async request(path, method = 'GET', body = null) {
    const res = await fetch(path, {
      method,
      headers: this.headers(),
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  async restoreSession() {
    if (await this.checkServer()) {
      try {
        const res = await this.request('/api/auth/me', 'GET');
        return res.user;
      } catch {
        this.setToken('');
        return null;
      }
    }
    try {
      const raw = localStorage.getItem(LOCAL_CURRENT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async login(username, password) {
    if (await this.checkServer()) {
      const data = await this.request('/api/auth/login', 'POST', { username, password });
      this.setToken(data.token);
      return data.user;
    }
    // Offline fallback
    const users = JSON.parse(localStorage.getItem(LOCAL_USERS_KEY) || '[]');
    const id = username.trim().toLowerCase();
    if (id === 'ace' && password === 'earth2026') {
      const ace = { id: 'op-ace-01', username: 'ace', displayName: 'Commander Ace', stats: defaultStats('venom') };
      localStorage.setItem(LOCAL_CURRENT_KEY, JSON.stringify(ace));
      return ace;
    }
    const found = users.find((u) => (u.username === id || u.email === id) && u.password === password);
    if (!found) throw new Error('Invalid callsign or passcode.');
    localStorage.setItem(LOCAL_CURRENT_KEY, JSON.stringify(found));
    return found;
  }

  async register(payload) {
    if (await this.checkServer()) {
      const data = await this.request('/api/auth/register', 'POST', payload);
      this.setToken(data.token);
      return data.user;
    }
    const users = JSON.parse(localStorage.getItem(LOCAL_USERS_KEY) || '[]');
    const username = payload.username.trim().toLowerCase();
    if (users.some((u) => u.username === username)) {
      throw new Error('Callsign already exists.');
    }
    const user = {
      id: 'local-' + Date.now(),
      username,
      displayName: payload.displayName || username,
      email: payload.email || '',
      password: payload.password,
      stats: defaultStats(payload.faction || 'venom'),
    };
    users.push(user);
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
    localStorage.setItem(LOCAL_CURRENT_KEY, JSON.stringify(user));
    return user;
  }

  async guestLogin() {
    if (await this.checkServer()) {
      const data = await this.request('/api/auth/guest', 'POST', {});
      this.setToken(data.token);
      return data.user;
    }
    const guest = {
      id: 'guest-' + Math.floor(Math.random() * 9999),
      username: 'guest',
      displayName: 'Guest Operator',
      isGuest: true,
      stats: defaultStats('venom'),
    };
    localStorage.setItem(LOCAL_CURRENT_KEY, JSON.stringify(guest));
    return guest;
  }

  async logout() {
    this.setToken('');
    localStorage.removeItem(LOCAL_CURRENT_KEY);
    if (this.serverOnline) {
      try {
        await this.request('/api/auth/logout', 'POST', {});
      } catch {
        // Ignore logout network error
      }
    }
  }

  async saveProfile(stats) {
    if (this.serverOnline && this.token) {
      try {
        const res = await this.request('/api/profile/save', 'POST', { stats });
        return res.user || null;
      } catch {
        return null;
      }
    }
    try {
      const raw = localStorage.getItem(LOCAL_CURRENT_KEY);
      if (raw) {
        const user = JSON.parse(raw);
        user.stats = stats;
        localStorage.setItem(LOCAL_CURRENT_KEY, JSON.stringify(user));
      }
    } catch {
      // Ignore storage error
    }
    return null;
  }

  async fetchLeaderboard() {
    if (await this.checkServer()) {
      try {
        const data = await this.request('/api/leaderboard', 'GET');
        if (data.db) this.dbInfo = data.db;
        return data.leaderboard || [];
      } catch {
        return [];
      }
    }
    return [{ username: 'ace', displayName: 'Commander Ace', level: 3, bestScore: 4850 }];
  }

  async recordMatch(payload) {
    if (this.serverOnline && this.token) {
      try {
        const data = await this.request('/api/matches', 'POST', payload);
        return data.recent || [];
      } catch {
        return [];
      }
    }
    return [];
  }

  async fetchRecentMatches() {
    if (this.serverOnline && this.token) {
      try {
        const data = await this.request('/api/matches/recent', 'GET');
        return data.matches || [];
      } catch {
        return [];
      }
    }
    return [];
  }
}

export const api = new AuthClient();
