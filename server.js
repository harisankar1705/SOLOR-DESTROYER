const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const PORT = Number(process.env.PORT) || 3080;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const VENDOR_THREE_DIR = path.join(ROOT_DIR, 'node_modules', 'three');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');
const SUPABASE_API_BASE = process.env.SUPABASE_API_BASE || 'https://suqtdplcjhgtalhgpfdj.supabase.co/functions/v1/earth-api';
const SUPABASE_PUB_KEY = process.env.SUPABASE_PUB_KEY || 'sb_publishable_JoJR4rof8KZGQEB8zoTevg_eaaIGfUU';

async function callSupabaseApi(route, method = 'GET', body = null, cloudToken = '', timeoutMs = 3500) {
  const headers = {
    apikey: SUPABASE_PUB_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (cloudToken) headers['x-earth-token'] = cloudToken;
  try {
    const res = await fetch(`${SUPABASE_API_BASE}${route}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    return { networkOk: true, status: res.status, data };
  } catch (err) {
    return { networkOk: false, status: 0, error: err?.message || 'Cloud unreachable', data: {} };
  }
}

function hydrateCloudForWeb(cloudUser, rawPassword = '') {
  const local = db.syncCloudUser(cloudUser, rawPassword);
  return sanitizeUser({
    ...cloudUser,
    id: local?.id || cloudUser.id,
    stats: db.normalizeStats(cloudUser.stats, local?.stats),
  });
}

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
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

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
    stats: user.stats || db.defaultProfileStats(),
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

function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const noCache = ext === '.html' || ext === '.css' || ext === '.js' || ext === '.mjs';
    const cacheCtrl = noCache ? 'no-cache, must-revalidate' : 'public, max-age=3600';
    const total = stat.size;
    const rangeHeader = req.headers.range;

    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
      const [rawStart, rawEnd] = rangeHeader.trim().replace(/^bytes=/i, '').split('-');
      let start = rawStart ? Number(rawStart) : 0;
      let end = rawEnd ? Number(rawEnd) : total - 1;
      if (!rawStart && rawEnd) {
        start = Math.max(0, total - Number(rawEnd));
        end = total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      end = Math.min(end, total - 1);
      res.writeHead(206, {
        'Content-Type': mime,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': cacheCtrl,
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Content-Length': total,
      'Cache-Control': cacheCtrl,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

async function handleApi(req, res, pathname) {
  if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/health') {
    if (req.method === 'HEAD') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end();
    }
    const cloud = await callSupabaseApi('/health', 'GET', null, '', 1200);
    if (cloud.networkOk && cloud.status === 200 && cloud.data?.ok) {
      return sendJson(res, 200, {
        ok: true,
        service: 'earth-bio-defense',
        db: {
          engine: cloud.data.engine || 'Supabase Postgres + Edge',
          dbPath: 'Supabase Cloud + data/earth.db fallback',
          usersCount: cloud.data.usersCount ?? 0,
          matchesCount: cloud.data.matchesCount ?? 0,
          cloudOnline: true,
        },
        time: new Date().toISOString(),
      });
    }
    return sendJson(res, 200, {
      ok: true,
      service: 'earth-bio-defense',
      db: db.getDatabaseStats(),
      time: new Date().toISOString(),
    });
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

    const cloud = await callSupabaseApi('/auth/register', 'POST', { username, displayName, email, password, faction });
    if (cloud.networkOk && (cloud.status === 200 || cloud.status === 201) && cloud.data?.user) {
      const user = hydrateCloudForWeb(cloud.data.user, password);
      const token = signToken({
        sub: user.id,
        username: user.username,
        cloudToken: cloud.data.token,
        exp: Date.now() + 7 * 86400_000,
      });
      return sendJson(res, 201, { token, user }, { 'Set-Cookie': makeCookieHeader(token) });
    }
    if (cloud.networkOk && cloud.status >= 400 && cloud.status < 500) {
      return sendJson(res, cloud.status, { error: cloud.data?.error || 'Registration failed.' });
    }

    if (db.findUserByIdentifier(username)) {
      return sendJson(res, 409, { error: 'That callsign is already registered. Choose another or sign in.' });
    }
    if (email && db.findUserByIdentifier(email)) {
      return sendJson(res, 409, { error: 'That email is already linked to an operator account.' });
    }

    const newUser = db.createUser({ username, displayName, email, password, faction, avatar });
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

    const cloud = await callSupabaseApi('/auth/login', 'POST', { username: identifier, password });
    if (cloud.networkOk && cloud.status === 200 && cloud.data?.user) {
      const user = hydrateCloudForWeb(cloud.data.user, password);
      const token = signToken({
        sub: user.id,
        username: user.username,
        cloudToken: cloud.data.token,
        exp: Date.now() + 7 * 86400_000,
      });
      return sendJson(res, 200, { token, user }, { 'Set-Cookie': makeCookieHeader(token) });
    }
    if (cloud.networkOk && cloud.status >= 400 && cloud.status < 500) {
      return sendJson(res, cloud.status, { error: cloud.data?.error || 'Invalid callsign or passcode.' });
    }

    const user = db.findUserByIdentifier(identifier);
    if (!user || !db.verifyPassword(password, user.salt, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Invalid callsign or passcode.' });
    }

    db.touchLastLogin(user.id);
    const freshUser = db.findUserById(user.id);
    const token = signToken({ sub: freshUser.id, username: freshUser.username, exp: Date.now() + 7 * 86400_000 });
    return sendJson(
      res,
      200,
      { token, user: sanitizeUser(freshUser) },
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
      stats: db.defaultProfileStats('venom'),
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
          stats: db.defaultProfileStats('venom'),
        },
      });
    }
    if (payload.cloudToken) {
      const cloud = await callSupabaseApi('/auth/me', 'GET', null, payload.cloudToken, 2500);
      if (cloud.networkOk && cloud.status === 200 && cloud.data?.user) {
        return sendJson(res, 200, { user: hydrateCloudForWeb(cloud.data.user) });
      }
      if (cloud.networkOk && cloud.status === 401) {
        return sendJson(res, 401, { error: 'Session expired' });
      }
    }
    const user = db.findUserById(payload.sub);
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

    let updated = db.saveUserStats(payload.sub, body.stats || {});
    if (payload.cloudToken) {
      const cloud = await callSupabaseApi(
        '/profile/save',
        'POST',
        { stats: updated ? updated.stats : (body.stats || {}) },
        payload.cloudToken
      );
      if (cloud.networkOk && cloud.status === 200 && cloud.data?.user) {
        return sendJson(res, 200, { ok: true, user: hydrateCloudForWeb(cloud.data.user) });
      }
    }
    if (!updated) return sendJson(res, 404, { error: 'Operator not found' });
    return sendJson(res, 200, { ok: true, user: sanitizeUser(updated) });
  }

  if (req.method === 'POST' && pathname === '/api/matches') {
    const token = extractToken(req);
    const payload = verifyToken(token);
    if (!payload) return sendJson(res, 401, { error: 'Authentication required' });
    const body = await parseJsonBody(req);
    if (payload.isGuest) {
      return sendJson(res, 200, { ok: true, guest: true });
    }
    const matchInput = {
      sectorId: body.sectorId,
      cameraMode: body.cameraMode,
      score: body.score,
      waveReached: body.waveReached,
      kills: body.kills,
      headshots: body.headshots,
      poisonKills: body.poisonKills,
      comboBest: body.comboBest,
      durationSec: body.durationSec,
    };
    const resMatch = db.recordMatch({ userId: payload.sub, ...matchInput });
    if (payload.cloudToken) {
      const cloud = await callSupabaseApi('/matches', 'POST', matchInput, payload.cloudToken);
      if (cloud.networkOk && (cloud.status === 200 || cloud.status === 201)) {
        return sendJson(res, 201, { ok: true, match: cloud.data.match, recent: cloud.data.recent || [] });
      }
    }
    return sendJson(res, 201, { ok: true, match: resMatch, recent: db.getRecentMatches(payload.sub, 8) });
  }

  if (req.method === 'GET' && pathname === '/api/matches/recent') {
    const token = extractToken(req);
    const payload = verifyToken(token);
    if (!payload) return sendJson(res, 401, { error: 'Not authenticated' });
    if (payload.isGuest) {
      return sendJson(res, 200, { matches: [] });
    }
    if (payload.cloudToken) {
      const cloud = await callSupabaseApi('/matches/recent', 'GET', null, payload.cloudToken, 2500);
      if (cloud.networkOk && cloud.status === 200 && Array.isArray(cloud.data?.matches)) {
        return sendJson(res, 200, { matches: cloud.data.matches });
      }
    }
    return sendJson(res, 200, { matches: db.getRecentMatches(payload.sub, 8) });
  }

  if (req.method === 'GET' && pathname === '/api/leaderboard') {
    const cloud = await callSupabaseApi('/leaderboard', 'GET', null, '', 2500);
    if (cloud.networkOk && cloud.status === 200 && Array.isArray(cloud.data?.leaderboard)) {
      return sendJson(res, 200, {
        leaderboard: cloud.data.leaderboard,
        db: {
          engine: cloud.data.db?.engine || 'Supabase Postgres',
          dbPath: 'Supabase Cloud + data/earth.db fallback',
          usersCount: cloud.data.db?.usersCount ?? 0,
          matchesCount: cloud.data.db?.matchesCount ?? 0,
          cloudOnline: true,
        },
      });
    }
    return sendJson(res, 200, { leaderboard: db.getLeaderboard(10), db: db.getDatabaseStats() });
  }

  return sendJson(res, 404, { error: 'Unknown API route' });
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);

    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/health' || pathname === '/healthz')) {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end();
      }
      return sendJson(res, 200, { ok: true, service: 'earth-bio-defense' });
    }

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
      return serveFile(req, res, target);
    }

    const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
    const target = safeResolve(PUBLIC_DIR, rel);
    if (!target) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    return serveFile(req, res, target);
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  }
});

server.on('error', (err) => {
  console.error('[server listen error]', err);
});

process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});

server.listen(PORT, HOST, () => {
  const stats = db.getDatabaseStats();
  console.log(`EARTH: Venom Vanguard 3D Server running at http://${HOST}:${PORT} | ${stats.engine} (${stats.usersCount} users, ${stats.matchesCount} matches)`);
});
