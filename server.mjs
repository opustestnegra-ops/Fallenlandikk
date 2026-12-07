import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { existsSync, readFileSync as readFileSyncNative } from 'node:fs';
import { dirname, join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

function loadLocalEnv() {
  const envFile = join(root, '.env');
  if (!existsSync(envFile)) return;
  for (const line of String(readFileSyncNative(envFile, 'utf8')).split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}

loadLocalEnv();

const port = Number(process.env.PORT || 3001);
const publicUrl = new URL(process.env.BASE_URL || `http://localhost:${port}`);
const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && publicUrl.protocol !== 'https:') throw new Error('BASE_URL must use HTTPS in production.');
if (publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) throw new Error('BASE_URL must be the site origin, without a path or query.');
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('Set SESSION_SECRET to a random value with at least 32 characters in production.');
}

const baseUrl = publicUrl.origin;
const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
const secureCookie = publicUrl.protocol === 'https:';
const dayzServerIp = process.env.DAYZ_SERVER_IP || '';
const steamEndpoint = 'https://steamcommunity.com/openid/login';
const openIdNamespace = 'http://specs.openid.net/auth/2.0';
const accountsFile = join(root, 'data', 'accounts.json');
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

let accounts = { accounts: {} };
try {
  accounts = JSON.parse(await readFile(accountsFile, 'utf8'));
  if (!accounts.accounts || typeof accounts.accounts !== 'object') accounts = { accounts: {} };
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (!Array.isArray(accounts.rewards)) accounts.rewards = [];
if (!Array.isArray(accounts.vehicleOrders)) accounts.vehicleOrders = [];
if (!Array.isArray(accounts.setSubscriptions)) accounts.setSubscriptions = [];
const vehicleClasses = {
  hammer: 'Offroad_02',
  gunter: 'Hatchback_02',
  niva: 'OffroadHatchback',
  sarka: 'Sedan_02',
  olga: 'CivilianSedan',
  m3s: 'Truck_01_Covered'
};
const rewardClasses = ['WoodAxe'];
const availableSets = ['rudik'];
const SET_TERM_MS = 30 * 24 * 60 * 60 * 1000;

function publicVehicleOrder(order) {
  return { id: order.id, vehicleId: order.vehicleId, status: order.status, createdAt: order.createdAt, spawnRequestedAt: order.spawnRequestedAt || null, spawnedAt: order.spawnedAt || null };
}

function publicSetSubscription(subscription) {
  return { setId: subscription.setId, expiresAt: subscription.expiresAt };
}

function signPayload(value) {
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
  const signature = createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function readSignedPayload(value) {
  if (!value) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra) return null;
  const expected = createHmac('sha256', sessionSecret).update(payload).digest();
  let supplied;
  try { supplied = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > Date.now() ? data : null;
  } catch { return null; }
}

function parseCookies(request) {
  const result = {};
  for (const part of (request.headers.cookie || '').split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    result[part.slice(0, separator).trim()] = decodeURIComponent(part.slice(separator + 1).trim());
  }
  return result;
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookie ? '; Secure' : ''}`;
}

function expiredCookie(name) {
  return cookie(name, '', 0);
}

function sessionUser(request) {
  const session = readSignedPayload(parseCookies(request).fl_session);
  if (!session || !/^\d{17}$/.test(String(session.steamId))) return null;
  const account = accounts.accounts[session.steamId];
  return account ? { steamId: account.steamId, playerName: account.playerName || '' } : null;
}

async function persistAccounts() {
  await mkdir(dirname(accountsFile), { recursive: true });
  const temporaryFile = `${accountsFile}.${process.pid}.tmp`;
  await writeFile(temporaryFile, JSON.stringify(accounts, null, 2), { mode: 0o600 });
  await rename(temporaryFile, accountsFile);
}

function sendJson(response, status, data, extraHeaders = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  response.end(JSON.stringify(data));
}

function redirect(response, location, cookies = []) {
  response.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'same-origin',
    ...(cookies.length ? { 'Set-Cookie': cookies } : {})
  });
  response.end();
}

async function readRequestBody(request, maxBytes = 16_384) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Request body is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function hasExpectedOrigin(request) {
  const origin = request.headers.origin;
  return !origin || origin === baseUrl;
}

function isLoopbackRequest(request) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress);
}

function isGameServerRequest(request) {
  if (isLoopbackRequest(request)) return true;
  if (!dayzServerIp) return false;

  // Render forwards Cloudflare's client IP separately. Do not trust
  // X-Forwarded-For here because callers can include their own values.
  const clientIp = request.headers['cf-connecting-ip'];
  return typeof clientIp === 'string' && clientIp.trim() === dayzServerIp;
}

function sendText(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(value);
}

async function verifySteamAssertion(callbackUrl, nonce) {
  const parameters = callbackUrl.searchParams;
  const returnTo = `${baseUrl}/auth/steam/callback?state=${encodeURIComponent(nonce)}`;
  const claimedId = parameters.get('openid.claimed_id') || '';
  const identity = parameters.get('openid.identity') || '';
  const claimedMatch = claimedId.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);

  if (parameters.get('openid.ns') !== openIdNamespace ||
      parameters.get('openid.mode') !== 'id_res' ||
      parameters.get('openid.op_endpoint') !== steamEndpoint ||
      parameters.get('openid.return_to') !== returnTo ||
      !claimedMatch || identity !== claimedId) return null;

  const verification = new URLSearchParams(parameters);
  verification.delete('state');
  verification.set('openid.mode', 'check_authentication');
  const response = await fetch(steamEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: verification,
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Steam verification returned ${response.status}.`);
  const body = await response.text();
  if (!/(?:^|\r?\n)is_valid:true(?:\r?\n|$)/.test(body)) return null;
  return claimedMatch[1];
}

async function serveStatic(pathname, response) {
  let filePath;
  if (pathname === '/' || pathname === '/index.html') filePath = join(root, 'index.html');
  else if (pathname === '/app.js' || pathname === '/styles.css') filePath = join(root, pathname.slice(1));
  else if (pathname.startsWith('/assets/')) {
    const relativeAsset = normalize(pathname.slice('/assets/'.length));
    if (!relativeAsset || relativeAsset.startsWith('..') || relativeAsset.includes('\\')) {
      response.writeHead(404).end('Not found');
      return;
    }
    filePath = join(root, 'assets', relativeAsset);
  } else {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }

  try {
    const contents = await readFile(filePath);
    response.writeHead(200, {
      'Content-Type': mimeTypes[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': filePath.endsWith('.html') || filePath.endsWith('.js') ? 'no-store' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    response.end(contents);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
}

const server = createServer(async (request, response) => {
  const requestUrl = new URL(request.url, baseUrl);
  const path = requestUrl.pathname;

  try {
    if (request.method === 'GET' && path === '/auth/steam') {
      const nonce = randomBytes(24).toString('base64url');
      const returnTo = `${baseUrl}/auth/steam/callback?state=${encodeURIComponent(nonce)}`;
      const state = signPayload({ nonce, exp: Date.now() + 10 * 60 * 1000 });
      const loginUrl = new URL(steamEndpoint);
      loginUrl.searchParams.set('openid.ns', openIdNamespace);
      loginUrl.searchParams.set('openid.mode', 'checkid_setup');
      loginUrl.searchParams.set('openid.return_to', returnTo);
      loginUrl.searchParams.set('openid.realm', `${baseUrl}/`);
      loginUrl.searchParams.set('openid.identity', 'http://specs.openid.net/auth/2.0/identifier_select');
      loginUrl.searchParams.set('openid.claimed_id', 'http://specs.openid.net/auth/2.0/identifier_select');
      redirect(response, loginUrl.toString(), [cookie('fl_openid_state', state, 600)]);
      return;
    }

    if (request.method === 'GET' && path === '/auth/steam/callback') {
      const state = readSignedPayload(parseCookies(request).fl_openid_state);
      const callbackState = requestUrl.searchParams.get('state');
      const clearState = expiredCookie('fl_openid_state');
      if (!state || !callbackState || state.nonce !== callbackState) {
        redirect(response, '/?auth=failed#home', [clearState]);
        return;
      }
      const steamId = await verifySteamAssertion(requestUrl, state.nonce);
      if (!steamId) {
        redirect(response, '/?auth=failed#home', [clearState]);
        return;
      }
      const now = new Date().toISOString();
      const account = accounts.accounts[steamId] || { steamId, playerName: '', createdAt: now };
      account.lastLoginAt = now;
      accounts.accounts[steamId] = account;
      await persistAccounts();
      const session = signPayload({ steamId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
      redirect(response, '/?auth=success#home', [cookie('fl_session', session, 7 * 24 * 60 * 60), clearState]);
      return;
    }

    if (request.method === 'GET' && path === '/api/me') {
      sendJson(response, 200, { user: sessionUser(request) });
      return;
    }

    if (request.method === 'PUT' && path === '/api/me/player-name') {
      if (!hasExpectedOrigin(request)) {
        sendJson(response, 403, { error: 'Origin check failed.' });
        return;
      }
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Sign in with Steam first.' });
        return;
      }
      const body = JSON.parse(await readRequestBody(request));
      const playerName = String(body.playerName || '').trim();
      if (!playerName || playerName.length > 32 || /[<>\u0000-\u001f]/.test(playerName)) {
        sendJson(response, 400, { error: 'Нік має містити від 1 до 32 символів.' });
        return;
      }
      accounts.accounts[user.steamId].playerName = playerName;
      accounts.accounts[user.steamId].updatedAt = new Date().toISOString();
      await persistAccounts();
      sendJson(response, 200, { user: sessionUser(request) });
      return;
    }

    if (request.method === 'GET' && path === '/api/me/vehicles') {
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Sign in with Steam first.' });
        return;
      }
      const orders = accounts.vehicleOrders.filter(item => item.steamId === user.steamId).map(publicVehicleOrder);
      sendJson(response, 200, { orders });
      return;
    }

    if (request.method === 'GET' && path === '/api/me/sets') {
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Sign in with Steam first.' });
        return;
      }
      const sets = accounts.setSubscriptions.filter(item => item.steamId === user.steamId).map(publicSetSubscription);
      sendJson(response, 200, { sets });
      return;
    }

    if (request.method === 'POST' && path === '/api/dev/demo-purchase') {
      if (!isLoopbackRequest(request) || !hasExpectedOrigin(request)) {
        sendJson(response, 403, { error: 'Замовлення транспорту доступне лише в локальному тесті.' });
        return;
      }
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Спочатку увійди через Steam.' });
        return;
      }
      const body = JSON.parse(await readRequestBody(request));
      const vehicles = Array.isArray(body.vehicles) ? body.vehicles : [];
      const sets = Array.isArray(body.sets) ? body.sets : [];
      if ((!vehicles.length && !sets.length) || vehicles.length + sets.length > 10 || vehicles.some(id => typeof id !== 'string' || !vehicleClasses[id]) || sets.some(id => typeof id !== 'string' || !availableSets.includes(id))) {
        sendJson(response, 400, { error: 'У списку є транспорт, який ще не налаштований для спавну.' });
        return;
      }
      const now = new Date().toISOString();
      const nowMs = Date.now();
      const newOrders = vehicles.map(vehicleId => ({ id: randomBytes(12).toString('hex'), steamId: user.steamId, vehicleId, className: vehicleClasses[vehicleId], status: 'waiting_for_spawn', createdAt: now }));
      accounts.vehicleOrders.push(...newOrders);
      for (const setId of sets) {
        let subscription = accounts.setSubscriptions.find(item => item.steamId === user.steamId && item.setId === setId);
        if (!subscription) {
          subscription = { steamId: user.steamId, setId, expiresAt: new Date(nowMs).toISOString(), createdAt: now };
          accounts.setSubscriptions.push(subscription);
        }
        const currentExpiry = Math.max(nowMs, Date.parse(subscription.expiresAt) || 0);
        subscription.expiresAt = new Date(currentExpiry + SET_TERM_MS).toISOString();
        subscription.updatedAt = now;
      }
      await persistAccounts();
      const orders = accounts.vehicleOrders.filter(item => item.steamId === user.steamId).map(publicVehicleOrder);
      sendJson(response, 201, { orders });
      return;
    }

    const spawnVehicleMatch = path.match(/^\/api\/me\/vehicles\/([a-f0-9]{24})\/spawn$/);
    if (request.method === 'POST' && spawnVehicleMatch) {
      if (!isLoopbackRequest(request) || !hasExpectedOrigin(request)) {
        sendJson(response, 403, { error: 'Спавн доступний лише в локальному тесті.' });
        return;
      }
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Спочатку увійди через Steam.' });
        return;
      }
      const order = accounts.vehicleOrders.find(item => item.id === spawnVehicleMatch[1] && item.steamId === user.steamId);
      if (!order) {
        sendJson(response, 404, { error: 'Замовлення не знайдено.' });
        return;
      }
      if (order.status === 'waiting_for_spawn') {
        order.status = 'spawn_requested';
        order.spawnRequestedAt = new Date().toISOString();
        await persistAccounts();
      }
      sendJson(response, 200, { order: publicVehicleOrder(order) });
      return;
    }

    if (request.method === 'POST' && path === '/api/dev/test-delivery') {
      if (!isLoopbackRequest(request) || !hasExpectedOrigin(request)) {
        sendJson(response, 403, { error: 'Тестова видача доступна лише на локальному сервері.' });
        return;
      }
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Спочатку увійди через Steam.' });
        return;
      }
      let reward = accounts.rewards.find(item => item.steamId === user.steamId && item.className === 'WoodAxe' && item.status === 'pending');
      if (!reward) {
        reward = {
          id: randomBytes(12).toString('hex'),
          steamId: user.steamId,
          className: 'WoodAxe',
          status: 'pending',
          createdAt: new Date().toISOString()
        };
        accounts.rewards.push(reward);
        await persistAccounts();
      }
      sendJson(response, 202, { reward: { id: reward.id, className: reward.className, status: reward.status } });
      return;
    }

    const pendingMatch = path.match(/^\/api\/game\/pending\/(\d{17})$/);
    if (request.method === 'GET' && pendingMatch) {
      if (!isGameServerRequest(request)) {
        sendText(response, 403, 'SERVER_ONLY\n');
        return;
      }
      const steamId = pendingMatch[1];
      const pending = accounts.rewards.filter(item => item.steamId === steamId && item.status === 'pending' && rewardClasses.includes(item.className)).map(item => `${item.id}|ITEM|${item.className}`);
      const vehicles = accounts.vehicleOrders.filter(item => item.steamId === steamId && item.status === 'spawn_requested').map(item => `${item.id}|VEHICLE|${item.className}`);
      const queue = [...pending, ...vehicles];
      sendText(response, 200, queue.length ? queue.join('\n') + '\n' : 'NONE\n');
      return;
    }

    const activeSetsMatch = path.match(/^\/api\/game\/sets\/(\d{17})$/);
    if (request.method === 'GET' && activeSetsMatch) {
      if (!isGameServerRequest(request)) {
        sendText(response, 403, 'SERVER_ONLY\n');
        return;
      }
      const steamId = activeSetsMatch[1];
      const activeSets = accounts.setSubscriptions.filter(item => item.steamId === steamId && Date.parse(item.expiresAt) > Date.now());
      sendText(response, 200, activeSets.length ? activeSets.map(item => `${item.setId}|${Date.parse(item.expiresAt)}`).join('\n') + '\n' : 'NONE\n');
      return;
    }

    const claimMatch = path.match(/^\/api\/game\/claim\/([a-f0-9]{24})$/);
    if (request.method === 'POST' && claimMatch) {
      if (!isGameServerRequest(request)) {
        sendText(response, 403, 'SERVER_ONLY\n');
        return;
      }
      const body = JSON.parse(await readRequestBody(request));
      const reward = accounts.rewards.find(item => item.id === claimMatch[1]);
      const vehicle = accounts.vehicleOrders.find(item => item.id === claimMatch[1]);
      const entry = reward || vehicle;
      if (!entry || entry.steamId !== String(body.steamId) || (reward && !rewardClasses.includes(reward.className)) || (vehicle && vehicle.status !== 'spawn_requested')) {
        sendText(response, 404, 'NOT_FOUND\n');
        return;
      }
      if (reward && reward.status === 'pending') {
        reward.status = 'delivered';
        reward.deliveredAt = new Date().toISOString();
        await persistAccounts();
      } else if (vehicle && vehicle.status === 'spawn_requested') {
        vehicle.status = 'spawned';
        vehicle.spawnedAt = new Date().toISOString();
        await persistAccounts();
      }
      sendText(response, 200, 'OK\n');
      return;
    }

    if (request.method === 'POST' && path === '/auth/logout') {
      if (!hasExpectedOrigin(request)) {
        sendJson(response, 403, { error: 'Origin check failed.' });
        return;
      }
      response.writeHead(204, { 'Cache-Control': 'no-store', 'Set-Cookie': expiredCookie('fl_session') });
      response.end();
      return;
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      await serveStatic(path, response);
      return;
    }
    sendJson(response, 405, { error: 'Method not allowed.' }, { Allow: 'GET, HEAD, PUT, POST' });
  } catch (error) {
    console.error('Request failed:', error.message);
    if (path.startsWith('/api/')) sendJson(response, 500, { error: 'Сталася помилка сервера.' });
    else if (!response.headersSent) redirect(response, '/?auth=failed#home', [expiredCookie('fl_openid_state')]);
    else response.destroy();
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Fallenland store is running at ${baseUrl}`);
  if (!process.env.SESSION_SECRET) console.warn('Using an ephemeral session secret. Add SESSION_SECRET to .env before deployment.');
});
