import { units } from './inventory.mjs';
import './assets/catalog.js';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const { catalogItems, orderableItems, contents, delivery } = globalThis.fallenlandCatalog;
const catalog = new Map(catalogItems.map(item => [item.id, item]));
const adminsFile = new URL('./admins.txt', import.meta.url);

export function isAdmin(steamId) {
  try {
    return /^\d{17}$/.test(steamId) && readFileSync(adminsFile, 'utf8')
      .split(',').some(id => id.trim() === steamId);
  } catch {
    return false;
  }
}

export function profile(account) {
  const { steamId, playerName = '', balance = 0, version = 0 } = account;
  return { steamId, playerName, balance, version };
}

export function playerDetails(db, account) {
  const mine = item => item.steamId === account.steamId;
  // Older game records predate itemized receipts. Never infer prices for them.
  const legacy = [
    ...db.vehicleOrders.filter(o => mine(o) && !o.purchaseId),
    ...db.setSubscriptions.filter(s => mine(s) && !s.purchaseId)
  ].map(item => {
    const id = item.vehicleId || item.setId;
    return { name: catalog.get(id)?.name || id, createdAt: item.createdAt };
  });
  return {
    ...profile(account), createdAt: account.createdAt, lastLoginAt: account.lastLoginAt,
    history: (account.history || []).slice().reverse(), legacy
  };
}

export class StoreError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function ensure(condition, message, status = 400) {
  if (!condition) throw new StoreError(status, message);
}

function clean(value, maxLength) {
  ensure(typeof value === 'string' && value.trim() && value.length <= maxLength &&
    !/[<>\u0000-\u001f]/.test(value), 'Перевір нік або опис товару.');
  return value.trim();
}

export function recordBalance(account, body, after, details) {
  const { balance: before, version } = profile(account);
  ensure(body.version === version, 'Баланс уже змінився. Перевір актуальну суму й повтори дію.', 409);
  ensure(Number.isSafeInteger(after) && after >= 0 && after <= 999999999,
    'Вкажи цілу суму від 0 до 999 999 999 ₴.');
  ensure(before !== after, 'Сума не змінилась.');
  account.balance = after;
  account.version = version + 1;
  (account.history ??= []).push({
    ...details, before, after, createdAt: new Date().toISOString()
  });
}

export function purchase(account, body, connected, products) {
  const playerName = clean(body.playerName, 32);
  ensure(Array.isArray(body.items) && body.items.length && body.items.length <= 100, 'Перевір товари в кошику.');
  const vehicles = [];
  const sets = [];
  const rewards = [];
  const items = body.items.map(row => {
    const product = products.find(p=>p.id===row?.id&&!p.hidden);
    ensure(product, 'Цей товар недоступний.');
    const { id, quantity } = row;
    const { name, price } = product;
    ensure(Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 100, 'Кількість товару має бути від 1 до 100.');
    const item = { id, name, price, quantity };
    if (id === 'part') {
      item.model = clean(row.model, 80);
      item.partName = clean(row.partName, 80);
    }
    if (id === 'flagpole-install' && row.location) item.location = clean(row.location, 160);
    item.delivery = id==='part'?delivery(item):product.mode;
    if(product.items.length)item.contents=product.items;
    if (item.delivery === 'vehicle') vehicles.push(...Array(quantity).fill(id));
    if (item.delivery === 'respawn') sets.push(...Array(quantity).fill(product));
    if (item.delivery === 'item') {
      const bundle = id==='part'?contents(item):units(product);
      ensure(rewards.length + quantity * bundle.length <= 200, 'Розділи замовлення на менші частини (до 200 предметів).');
      for (let i=0; i<quantity; i++) rewards.push(...bundle);
    }
    return item;
  });
  const count = vehicles.length + sets.length;
  ensure(connected || (!count && !rewards.length), 'Автовидачу ще не налаштовано. Кошти не списано.', 503);
  ensure(count <= 10, 'В одному замовленні може бути до 10 авто та сетів разом.');
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  ensure(body.total === total, 'Ціни змінилися. Онови сторінку.', 409);
  ensure(total <= (account.balance ?? 0), 'Недостатньо коштів на балансі.', 409);
  const purchaseId = randomUUID();
  recordBalance(account, body, account.balance - total, { type: 'purchase', purchaseId, playerName, items, total });
  account.playerName = playerName;
  return { purchaseId, vehicles, sets, rewards };
}
