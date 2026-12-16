const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3080;
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const VENDOR_THREE_DIR = path.join(ROOT_DIR, 'node_modules', 'three');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

function loadOrCreateSecret() {
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, 'utf8');
  return secret;
}

const SESSION_SECRET = process.env.SESSION_SECRET || loadOrCreateSecret();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function defaultProfileStats(faction = 'venom') {
  return {
    faction,
    level: 1,
    xp: 0,
    credits: 350,
    bestScore: 0,
    highestWave: 1,
    totalKills: 0,
    poisonKills: 0,
    comboBest: 0,
    preferredSector: 'malabar',
    unlockedSectors: ['malabar', 'tokyo', 'sahara', 'arctic'],
    weaponLevels: {
      venom: 1,
      blight: 1,
      contagion: 1,
      solar: 1,
      serpent: 1,
    },
  };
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

function readUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    // Seed one starter operator account for instant testing alongside full registration
    const { salt, hash } = hashPassword('earth2026');
    const initial = [
      {
        id: 'op-ace-01',
        username: 'ace',
        displayName: 'Commander Ace',
        email: 'ace@earthdefense.org',
        salt,
        passwordHash: hash,
        avatar: 'valkyrie',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        stats: {
          ...defaultProfileStats('venom'),
          level: 3,
          xp: 420,
          credits: 650,
          bestScore: 4850,
          highestWave: 4,
          totalKills: 64,
          poisonKills: 41,
          comboBest: 12,
        },
      },
    ];
    fs.writeFileSync(USERS_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUsers(users) {
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tmp, USERS_FILE);
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    avatar: user.avatar || 'valkyrie',
    isGuest: Boolean(user.isGuest),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    stats: user.stats || defaultProfileStats(),
  };
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = req.headers.cookie || '';
  const match = cookies.match(/(?:^|;\s*)earth_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function parseJsonBody(req, limitBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function makeCookieHeader(token, maxAgeSeconds = 60 * 60 * 24 * 7) {
  return `earth_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function clearCookieHeader() {
  return 'earth_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

function safeResolve(baseDir, relPath) {
  const cleanRel = relPath.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleanRel);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) return null;
  return resolved;
}

function serveFile(res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'earth-bio-defense', time: new Date().toISOString() });
  }

  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await parseJsonBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const displayName = String(body.displayName || body.username || '').trim().slice(0, 28);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const faction = ['venom', 'plague', 'solar'].includes(body.faction) ? body.faction : 'venom';
    const avatar = ['valkyrie', 'alchemist', 'vanguard'].includes(body.avatar) ? body.avatar : 'valkyrie';

    if (!/^[a-z0-9_.-]{3,20}$/.test(username)) {
      return sendJson(res, 400, { error: 'Callsign must be 3–20 characters (letters, numbers, _, ., -).' });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }
    if (password.length < 4) {
      return sendJson(res, 400, { error: 'Passcode must be at least 4 characters long.' });
    }

    const users = readUsers();
    if (users.some((u) => u.username === username)) {
      return sendJson(res, 409, { error: 'That callsign is already registered. Choose another or sign in.' });
    }
    if (email && users.some((u) => u.email === email)) {
      return sendJson(res, 409, { error: 'That email is already linked to an operator account.' });
    }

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
    users.push(newUser);
    writeUsers(users);

    const token = signToken({ sub: newUser.id, username: newUser.username, exp: Date.now() + 7 * 86400_000 });
    return sendJson(
      res,
      201,
      { token, user: sanitizeUser(newUser) },
      { 'Set-Cookie': makeCookieHeader(token) }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await parseJsonBody(req);
    const identifier = String(body.username || body.identifier || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!identifier || !password) {
      return sendJson(res, 400, { error: 'Enter your callsign/email and passcode.' });
    }

    const users = readUsers();
    const user = users.find((u) => u.username === identifier || u.email === identifier);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Invalid callsign or passcode.' });
    }

    user.lastLoginAt = new Date().toISOString();
    writeUsers(users);

    const token = signToken({ sub: user.id, username: user.username, exp: Date.now() + 7 * 86400_000 });
    return sendJson(
      res,
      200,
      { token, user: sanitizeUser(user) },
      { 'Set-Cookie': makeCookieHeader(token) }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/guest') {
    const guestId = 'guest-' + crypto.randomBytes(4).toString('hex');
    const guestUser = {
      id: guestId,
      username: guestId,
      displayName: 'Guest Operator',
      email: '',
      avatar: 'valkyrie',
      isGuest: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      stats: defaultProfileStats('venom'),
    };
    const token = signToken({ sub: guestId, isGuest: true, exp: Date.now() + 86400_000 });
    return sendJson(
      res,
      200,
      { token, user: sanitizeUser(guestUser) },
      { 'Set-Cookie': makeCookieHeader(token, 86400) }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookieHeader() });
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const token = extractToken(req);
    const payload = verifyToken(token);
    if (!payload) return sendJson(res, 401, { error: 'Not authenticated' });
    if (payload.isGuest) {
      return sendJson(res, 200, {
        user: {
          id: payload.sub,
          username: payload.sub,
          displayName: 'Guest Operator',
          avatar: 'valkyrie',
          isGuest: true,
          stats: defaultProfileStats('venom'),
        },
      });
    }
    const users = readUsers();
    const user = users.find((u) => u.id === payload.sub);
    if (!user) return sendJson(res, 401, { error: 'Session expired' });
    return sendJson(res, 200, { user: sanitizeUser(user) });
  }

  if (req.method === 'POST' && pathname === '/api/profile/save') {
    const token = extractToken(req);
    const payload = verifyToken(token);
    if (!payload) return sendJson(res, 401, { error: 'Authentication required' });
    const body = await parseJsonBody(req);
    if (payload.isGuest) {
      return sendJson(res, 200, { ok: true, guest: true });
    }

    const users = readUsers();
    const idx = users.findIndex((u) => u.id === payload.sub);
    if (idx === -1) return sendJson(res, 404, { error: 'Operator not found' });

    const prev = users[idx].stats || defaultProfileStats();
    const incoming = body.stats || {};
    const prevWL = prev.weaponLevels || {};
    const inWL = incoming.weaponLevels || {};

    users[idx].stats = {
      faction: ['venom', 'plague', 'solar'].includes(incoming.faction) ? incoming.faction : prev.faction,
      level: clampInt(incoming.level, 1, 999, prev.level),
      xp: clampInt(incoming.xp, 0, 10_000_000, prev.xp),
      credits: clampInt(incoming.credits, 0, 10_000_000, prev.credits),
      bestScore: Math.max(prev.bestScore || 0, clampInt(incoming.bestScore, 0, 99_999_999, 0)),
      highestWave: Math.max(prev.highestWave || 1, clampInt(incoming.highestWave, 1, 999, 1)),
      totalKills: Math.max(prev.totalKills || 0, clampInt(incoming.totalKills, 0, 99_999_999, 0)),
      poisonKills: Math.max(prev.poisonKills || 0, clampInt(incoming.poisonKills, 0, 99_999_999, 0)),
      comboBest: Math.max(prev.comboBest || 0, clampInt(incoming.comboBest, 0, 99999, 0)),
      preferredSector: typeof incoming.preferredSector === 'string' ? incoming.preferredSector.slice(0, 24) : prev.preferredSector,
      unlockedSectors: Array.isArray(incoming.unlockedSectors) ? incoming.unlockedSectors.slice(0, 8) : prev.unlockedSectors,
      weaponLevels: {
        venom: clampInt(inWL.venom, 1, 5, prevWL.venom || 1),
        blight: clampInt(inWL.blight, 1, 5, prevWL.blight || 1),
        contagion: clampInt(inWL.contagion, 1, 5, prevWL.contagion || 1),
        solar: clampInt(inWL.solar, 1, 5, prevWL.solar || 1),
        serpent: clampInt(inWL.serpent, 1, 5, prevWL.serpent || 1),
      },
    };
    writeUsers(users);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(users[idx]) });
  }

  if (req.method === 'GET' && pathname === '/api/leaderboard') {
    const users = readUsers();
    const board = users
      .map((u) => ({
        username: u.username,
        displayName: u.displayName,
        faction: u.stats?.faction || 'venom',
        level: u.stats?.level || 1,
        bestScore: u.stats?.bestScore || 0,
        highestWave: u.stats?.highestWave || 1,
        poisonKills: u.stats?.poisonKills || 0,
      }))
      .sort((a, b) => b.bestScore - a.bestScore)
      .slice(0, 10);
    return sendJson(res, 200, { leaderboard: board });
  }

  return sendJson(res, 404, { error: 'Unknown API route' });
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, pathname);
    }

    if (pathname.startsWith('/vendor/three/')) {
      const rel = pathname.slice('/vendor/three/'.length);
      const target = safeResolve(VENDOR_THREE_DIR, rel);
      if (!target) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      return serveFile(res, target);
    }

    if (pathname === '/earth_zoom.html') {
      return serveFile(res, path.join(ROOT_DIR, 'earth_zoom (2).html'));
    }

    const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
    const target = safeResolve(PUBLIC_DIR, rel);
    if (!target) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    return serveFile(res, target);
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`EARTH: Venom Vanguard 3D Server running at http://127.0.0.1:${PORT}`);
});
