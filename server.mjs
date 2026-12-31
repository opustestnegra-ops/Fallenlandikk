import { inventory, listCategories, createCategory, deleteCategory, saveProduct, loadout } from './inventory.mjs';
import { randomUUID } from 'node:crypto';
import { isAdmin, profile, playerDetails, recordBalance, purchase, StoreError } from './store.mjs';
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
const dayzServerIp = process.env.DAYZ_SERVER_IP?.trim() || '';
const bridgeKey = process.env.DAYZ_SHOP_KEY?.trim() || '';
const bridgeReady = /^[a-f0-9]{64}$/.test(bridgeKey);
const steamEndpoint = 'https://steamcommunity.com/openid/login';
const openIdNamespace = 'http://specs.openid.net/auth/2.0';
const accountsFile = join(root, 'data', 'accounts.json');
const mimeTypes = {
  '.ttf': 'font/ttf',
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
const { vehicles: models, supplies, parts } = globalThis.fallenlandCatalog;
const vehicleClasses = Object.fromEntries(Object.entries(models).map(([id,[type]])=>[id,type]));
const rewardClasses = new Set(['WoodAxe', ...Object.values(supplies).flat(),
  ...Array.from(parts.values(), options=>[...options.values()]).flat()]);
function validReward(row){
  return rewardClasses.has(row.className)||Boolean(row.purchaseId && /^[a-zA-Z0-9_]{1,96}(:[0-9]{1,5})?$/.test(row.className));
}
const DAY_MS = 24 * 60 * 60 * 1000;

function publicVehicleOrder(order) {
  return { id: order.id, vehicleId: order.vehicleId, status: order.status, createdAt: order.createdAt, spawnRequestedAt: order.spawnRequestedAt || null, spawnedAt: order.spawnedAt || null };
}

function publicSetSubscription(subscription) {
  return { name:inventory(accounts).find(p=>p.id===subscription.setId)?.name||subscription.name, active:accounts.accounts[subscription.steamId]?.activeSet===subscription.setId, setId: subscription.setId, expiresAt: subscription.expiresAt };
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
  return account ? { ...profile(account), isAdmin: isAdmin(account.steamId), canDemoTopup: localDemo(request) } : null;
}

function localDemo(request) {
  return !isProduction && ['localhost','127.0.0.1','[::1]'].includes(publicUrl.hostname) && isLoopbackRequest(request);
}

// Serialize every write (including game acknowledgements). Readers only see committed data.
let pendingWrite = Promise.resolve();
function updateAccounts(change) {
  const write = pendingWrite.then(async () => {
    const draft = structuredClone(accounts);
    const result = change(draft);
    await mkdir(dirname(accountsFile), { recursive: true });
    const temporaryFile = accountsFile + '.' + process.pid + '.tmp';
    await writeFile(temporaryFile, JSON.stringify(draft, null, 2), { mode: 0o600 });
    await rename(temporaryFile, accountsFile);
    accounts = draft;
    return result;
  });
  pendingWrite = write.catch(() => {});
  return write;
}

async function storeBody(request) {
  if (request.headers.origin !== baseUrl) throw new StoreError(403, 'Перевір адресу магазину.');
  try {
    const body = JSON.parse(await readRequestBody(request));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new StoreError(400, 'Не вдалося прочитати дані запиту.');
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

function isGameServerRequest(request, key) {
  if (!bridgeReady || !/^[a-f0-9]{64}$/.test(key) || key.length !== 64) return false;
  if (!timingSafeEqual(Buffer.from(key), Buffer.from(bridgeKey))) return false;
  if (!dayzServerIp || localDemo(request)) return true;
  const ip = request.headers['cf-connecting-ip'] || request.socket.remoteAddress;
  return ip?.trim().replace(/^::ffff:/, '') === dayzServerIp;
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
      await updateAccounts(db => {
        const account = db.accounts[steamId] ??= { steamId, playerName: '', createdAt: now };
        account.lastLoginAt = now;
      });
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
      await updateAccounts(db => {
        db.accounts[user.steamId].playerName = playerName;
        db.accounts[user.steamId].updatedAt = new Date().toISOString();
      });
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
      const pending = accounts.rewards.filter(item => item.steamId === user.steamId && item.status === 'pending').length;
      sendJson(response, 200, { orders, pending });
      return;
    }

    if(request.method==='POST' && path==='/api/me/sets'){
      const user=sessionUser(request);
      if(!user)return sendJson(response,401,{error:'Увійди через Steam.'});
      const {id}=await storeBody(request);
      await updateAccounts(db=>{
        if(!db.setSubscriptions.some(s=>s.steamId===user.steamId&&s.setId===id&&Date.parse(s.expiresAt)>Date.now()))throw new StoreError(400,'Сет неактивний.');
        db.accounts[user.steamId].activeSet=id;
      });
      return sendJson(response,200,{ok:true});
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

    if(path==='/api/catalog' && request.method==='GET'){
      const products=inventory(accounts).filter(p=>!p.hidden).map(({editor,items,...p})=>p);
      return sendJson(response,200,{products,categories:listCategories(accounts),revision:accounts.catalogVersion||0});
    }
    if(path.startsWith('/photos/') && request.method==='GET'){
      const file=path.slice(8);
      if(!/^[a-f0-9-]{36}\.webp$/.test(file))return sendText(response,404,'Missing');
      try{
        const photo=await readFile(join(root,'data','photos',file));
        response.writeHead(200,{'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});
        response.end(photo);
      }catch{sendText(response,404,'Missing');}
      return;
    }
    if (path.startsWith('/api/admin/')) {
      const admin = sessionUser(request);
      if (!admin?.isAdmin) return sendJson(response, admin ? 403 : 401, { error: 'Доступ лише для адміністраторів.' });
      if(path==='/api/admin/photo'&&request.method==='POST'){
        if(request.headers.origin!==baseUrl)return sendText(response,403,'Forbidden');
        const chunks=[];
        let size=0;
        for await(const chunk of request){
          if((size+=chunk.length)>3000000)throw new StoreError(413,'Фото завелике.');
          chunks.push(chunk);
        }
        const photo=Buffer.concat(chunks);
        if(photo.length<24||photo.toString('ascii',0,4)!=='RIFF'||photo.toString('ascii',8,15)!=='WEBPVP8'||photo.readUInt32LE(4)!==size-8)
          throw new StoreError(400,'Некоректний формат фото.');
        const file=randomUUID()+'.webp';
        await mkdir(join(root,'data','photos'),{recursive:true});
        await writeFile(join(root,'data','photos',file),photo,{flag:'wx'});
        return sendJson(response,201,{file});
      }
      if(path==='/api/admin/categories'){
        if(request.method!=='POST')return sendText(response,405,'Forbidden');
        const body=await storeBody(request);
        const result=await updateAccounts(db=>{
          if(!sessionUser(request)?.isAdmin)throw new StoreError(403,'Доступ відкликано.');
          const category=createCategory(db,body);
          return {category,categories:listCategories(db),revision:db.catalogVersion};
        });
        return sendJson(response,201,result);
      }
      if(path==='/api/admin/categories/delete'){
        if(request.method!=='POST')return sendText(response,405,'Forbidden');
        const body=await storeBody(request);
        const result=await updateAccounts(db=>{
          if(!sessionUser(request)?.isAdmin)throw new StoreError(403,'Доступ відкликано.');
          const category=deleteCategory(db,body);
          return {category,categories:listCategories(db),revision:db.catalogVersion};
        });
        return sendJson(response,200,result);
      }
      if(path==='/api/admin/catalog'){
        let id;
        if(request.method==='POST'){
          const body=await storeBody(request);
          id=await updateAccounts(db=>{
            if(!sessionUser(request)?.isAdmin)throw new StoreError(403,'Доступ відкликано.');
            return saveProduct(db,body,admin.steamId);
          });
        }else if(request.method!=='GET')return sendText(response,405,'Forbidden');
        return sendJson(response,200,{id,products:inventory(accounts),categories:listCategories(accounts),revision:accounts.catalogVersion||0});
      }
      if (request.method === 'GET' && path === '/api/admin/users') {
        return sendJson(response, 200, { users: Object.values(accounts.accounts).map(profile) });
      }
      const match = path.match(/^\/api\/admin\/users\/(\d{17})(\/balance)?$/);
      const target = match && accounts.accounts[match[1]];
      if (!target) return sendJson(response, 404, { error: 'Гравця не знайдено.' });
      if (!match[2] && request.method === 'GET') {
        return sendJson(response, 200, playerDetails(accounts, target));
      }
      if (match[2] && request.method === 'POST') {
        const body = await storeBody(request);
        const updated = await updateAccounts(db => {
          if (!sessionUser(request)?.isAdmin) throw new StoreError(403, 'Доступ відкликано.');
          const account = db.accounts[match[1]];
          recordBalance(account, body, body.balance, { type: 'admin', adminId: admin.steamId });
          return playerDetails(db, account);
        });
        return sendJson(response, 200, updated);
      }
      return sendJson(response, 405, { error: 'Метод недоступний.' });
    }

    if (request.method === 'POST' && (path === '/api/me/purchases' || path === '/api/dev/topup')) {
      const user = sessionUser(request);
      if (!user) return sendJson(response, 401, { error: 'Спочатку увійди через Steam.' });
      const body = await storeBody(request);
      if (body.steamId !== user.steamId) throw new StoreError(409, 'Акаунт змінився. Онови сторінку.');
      await updateAccounts(db => {
        const account = db.accounts[user.steamId];
        if (path === '/api/dev/topup') {
          if (!localDemo(request)) throw new StoreError(403, 'Тестове поповнення доступне лише локально.');
          if (!Number.isSafeInteger(body.amount) || body.amount < 50 || body.amount > 100000)
            throw new StoreError(400, 'Перевір суму поповнення.');
          recordBalance(account, body, (account.balance ?? 0) + body.amount, { type: 'demo' });
          return;
        }
        if((body.revision??0)!==(db.catalogVersion||0))throw new StoreError(409,'Каталог змінився. Онови сторінку.');
        const { vehicles, sets, rewards, purchaseId } = purchase(account, body, bridgeReady, inventory(db));
        const now = new Date().toISOString();
        const nowMs = Date.parse(now);
        const entry = () => ({ id: randomBytes(12).toString('hex'), steamId:user.steamId, purchaseId, createdAt:now });
        for (const className of rewards) db.rewards.push({ ...entry(), className, status:'pending' });
        for (const vehicleId of vehicles) db.vehicleOrders.push({
          ...entry(), vehicleId, className:vehicleClasses[vehicleId], status:'waiting_for_spawn'
        });
        for (const kit of sets) {
          const setId=kit.id;
          account.activeSet=setId;
          let subscription = db.setSubscriptions.find(item => item.steamId === user.steamId && item.setId === setId);
          if (!subscription) {
            subscription = { steamId: user.steamId, setId, purchaseId, expiresAt: now, createdAt: now };
            db.setSubscriptions.push(subscription);
          }
          const currentExpiry = Math.max(nowMs, Date.parse(subscription.expiresAt) || 0);
          subscription.expiresAt = new Date(currentExpiry + DAY_MS * kit.days).toISOString();
          subscription.updatedAt = now;
          subscription.items=kit.items; subscription.name=kit.name;
        }
      });
      sendJson(response, 201, { user: sessionUser(request) });
      return;
    }

    const spawnVehicleMatch = path.match(/^\/api\/me\/vehicles\/([a-f0-9]{24})\/spawn$/);
    if (request.method === 'POST' && spawnVehicleMatch) {
      if (!bridgeReady || request.headers.origin !== baseUrl) {
        sendJson(response, 403, { error: 'Спавн не налаштовано або запит відхилено.' });
        return;
      }
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Спочатку увійди через Steam.' });
        return;
      }
      const order = await updateAccounts(db => {
        const item = db.vehicleOrders.find(item => item.id === spawnVehicleMatch[1] && item.steamId === user.steamId);
        if (!item) throw new StoreError(404, 'Замовлення не знайдено.');
        if (item.status === 'waiting_for_spawn') {
          item.status = 'spawn_requested';
          item.spawnRequestedAt = new Date().toISOString();
        }
        return publicVehicleOrder(item);
      });
      sendJson(response, 200, { order });
      return;
    }

    if (request.method === 'POST' && path === '/api/dev/test-delivery') {
      if (!localDemo(request) || !hasExpectedOrigin(request) || !bridgeReady) {
        sendJson(response, 403, { error: 'Тестова видача доступна лише на локальному сервері.' });
        return;
      }
      const user = sessionUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Спочатку увійди через Steam.' });
        return;
      }
      const reward = await updateAccounts(db => {
        const existing = db.rewards.find(item => item.steamId === user.steamId && item.className === 'WoodAxe' && item.status === 'pending');
        if (existing) return existing;
        const reward = { id: randomBytes(12).toString('hex'), steamId: user.steamId,
          className: 'WoodAxe', status: 'pending', createdAt: new Date().toISOString() };
        db.rewards.push(reward);
        return reward;
      });
      sendJson(response, 202, { reward: { id: reward.id, className: reward.className, status: reward.status } });
      return;
    }

    // Never place the shared key in URLs or logs. Only the server mod calls these routes.
    if (path.startsWith('/api/game/')) {
      if (request.method !== 'POST') return sendText(response, 405, 'POST_ONLY\n');
      const body = await readRequestBody(request, 256);
      const [key, steamId] = body.trim().split('|');
      if (!isGameServerRequest(request, key) || !/^\d{17}$/.test(steamId))
        return sendText(response, 403, 'SERVER_ONLY\n');
      const mine = item => item.steamId === steamId;
      if (path === '/api/game/pending') {
        const pending = accounts.rewards.filter(item => mine(item) && item.status === 'pending' && validReward(item))
          .slice(0,20).map(item => item.id+'|ITEM|'+item.className);
        const vehicle = accounts.vehicleOrders.find(item => mine(item) && item.status === 'spawn_requested');
        if (vehicle) pending.push(vehicle.id+'|VEHICLE|'+vehicle.className);
        return sendText(response, 200, (pending.join('\n') || 'NONE')+'\n');
      }
      if(path==='/api/game/loadout')return sendText(response,200,loadout(accounts,steamId));
      if (path === '/api/game/sets') {
        const active = accounts.setSubscriptions.filter(item => mine(item) && Date.parse(item.expiresAt)>Date.now());
        return sendText(response, 200, (active.map(item => item.setId+'|'+Date.parse(item.expiresAt)).join('\n') || 'NONE')+'\n');
      }
      const claim = path.match(/^\/api\/game\/claim\/([a-f0-9]{24})$/);
      if (!claim) return sendText(response, 404, 'NOT_FOUND\n');
      const found = await updateAccounts(db => {
        const matches = item => item.id === claim[1] && mine(item);
        const reward = db.rewards.find(matches);
        const vehicle = db.vehicleOrders.find(matches);
        if (reward && validReward(reward)) {
          if (reward.status === 'delivered') return true;
          if (reward.status !== 'pending') return false;
          reward.status = 'delivered';
          reward.deliveredAt = new Date().toISOString();
          return true;
        }
        if (vehicle?.status === 'spawned') return true;
        if (vehicle?.status !== 'spawn_requested') return false;
        vehicle.status = 'spawned';
        vehicle.spawnedAt = new Date().toISOString();
        return true;
      });
      return sendText(response, found ? 200 : 404, found ? 'OK\n' : 'NOT_FOUND\n');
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
    if (error instanceof StoreError) return sendJson(response, error.status, { error: error.message });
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
