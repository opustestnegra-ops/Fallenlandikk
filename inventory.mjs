import './assets/catalog.js';
import { StoreError } from './store.mjs';
import { randomUUID } from 'node:crypto';
const {catalogItems,contents,delivery}=globalThis.fallenlandCatalog;
const starter=['MilitaryBeret_CDF','MilitaryBoots_Redpunk','M16A2','Rag:2','DonerKnife'];
const defaults=catalogItems.map(p=>{
  const units=p.id==='rudik'?starter:contents(p);
  const items=units.map((code,i)=>{
    const [itemId,amount]=code.split(':');
    return {itemId,count:1,amount:Number(amount||0),equip:p.id==='rudik'&&i<3};
  });
  return {...p,mode:p.id==='part'?'part':delivery(p),items,days:30,hidden:false};
});
export function inventory(db){
  const all=new Map(defaults.map(p=>[p.id,p]));
  for(const item of Object.values(db.products||{}))all.set(item.id,item);
  return [...all.values()];
}
function check(test,msg){if(!test)throw new StoreError(400,msg)}
function label(v,max,required=false){
  check(typeof v==='string' && v.length<=max && (!required||v.trim()) && !/[<>"\u0000-\u001f]/.test(v),'Перевір текст, довжину та лапки. Можна використовувати «ялинки».');
  return v.trim();
}
function number(v,min,max){
  check(Number.isInteger(v)&&v>=min&&v<=max,'Очікується ціле число від '+min+' до '+max);
  return v;
}
const builtInCategoryNames = {tools:'Інструменти',sets:'Сети',vehicles:'Транспорт',building:'Будівництво',extras:'Запчастини'};
const reservedCategoryNames = ['Усі товари','Усі категорії','Обране','Приховані','all','saved','hidden',...Object.keys(builtInCategoryNames)];
const categoryKey = s => s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('uk');
export function listCategories(db){
  return [...Object.entries(builtInCategoryNames).map(([id,name])=>({id,name})), ...(db.customCategories || [])];
}
export function createCategory(db,b){
  if(b.revision!==(db.catalogVersion||0))throw new StoreError(409,'Каталог змінився. Закрий і знову відкрий редактор.');
  const name=label(b.name,48,true).normalize('NFKC').replace(/\s+/gu,' ').trim();
  check(name.length>0&&name.length<=48&&!/[<>"\p{C}]/u.test(name),'Введи назву категорії до 48 символів.');
  const key=categoryKey(name);
  if(reservedCategoryNames.some(n=>categoryKey(n)===key)||listCategories(db).some(c=>categoryKey(c.name)===key))
    throw new StoreError(409,'Категорія з такою назвою вже існує або зарезервована.');
  const category={id:'cat-'+randomUUID(),name};
  (db.customCategories??=[]).push(category);
  db.catalogVersion=(db.catalogVersion||0)+1;
  return category;
}
export function deleteCategory(db,b){
  if(b.revision!==(db.catalogVersion||0))throw new StoreError(409,'Каталог змінився. Закрий і знову відкрий редактор.');
  check(typeof b.id==='string' && b.id.length>0,'Обери категорію.');
  if(Object.hasOwn(builtInCategoryNames,b.id))throw new StoreError(409,'Системні категорії видаляти не можна.');
  const i=(db.customCategories||[]).findIndex(c=>c.id===b.id);
  if(i<0)throw new StoreError(404,'Категорію не знайдено.');
  const count=inventory(db).filter(p=>p.category===b.id).length;
  if(count)throw new StoreError(409,'Категорія містить товарів: '+count+'. Спочатку перенеси всі товари, включно з прихованими, до іншої категорії.');
  const [category]=db.customCategories.splice(i,1);
  db.catalogVersion=(db.catalogVersion||0)+1;
  return category;
}
export function saveProduct(db,b,admin){
  if(b.revision!==(db.catalogVersion||0))throw new StoreError(409,'Каталог змінився. Онови сторінку перед редагуванням.');
  const old=inventory(db).find(p=>p.id===b.id);
  check(!b.id||old,'Товар не знайдено.');
  const id=old?.id||'sku-'+randomUUID();
  const locked=old&&['part','vehicle'].includes(old.mode);
  const mode=locked?old.mode:b.mode;
  check(locked||['manual','item','respawn'].includes(mode),'Вибери спосіб видачі.');
  check(listCategories(db).some(c=>c.id===b.category),'Невідома категорія.');
  check(mode!=='respawn'||b.category==='sets','Для відродження вибери категорію «Сети».');
  const p={...old,id,code:old?.code||id,name:label(b.name,70,true),price:number(b.price,1,9999999),
    category:locked?old.category:b.category,desc:label(b.desc,750),tag:label(b.tag,28),hidden:b.hidden===true,
    mode,days:number(b.days,1,3650),items:[],photo:b.photo||null,updatedAt:new Date().toISOString(),editor:admin};
  if(!old) p.image='fallenland-logo.png';
  check(!p.photo||typeof p.photo==='string'&&/^[a-f0-9-]{36}\.webp$/.test(p.photo),'Некоректне фото.');
  if(mode==='item'||mode==='respawn'){
    check(Array.isArray(b.items)&&b.items.length>0&&b.items.length<=50,'Додай від 1 до 50 рядків ItemID.');
    p.items=b.items.map(row=>{
      check(typeof row?.itemId==='string'&&/^[A-Za-z0-9_]{1,96}$/.test(row.itemId),'ItemID містить лише латиницю, цифри та _.');
      return {itemId:row.itemId,count:number(row.count,1,50),amount:number(row.amount,0,10000),equip:mode==='respawn'&&row.equip===true};
    });
    check(p.items.reduce((n,x)=>n+x.count,0)<=50,'Максимум 50 речей у комплекті.');
  }
  (db.products??={})[id]=p;
  db.catalogVersion=(db.catalogVersion||0)+1;
  return id;
}
export function units(p){
  return p.items.flatMap(x=>Array(x.count).fill(x.itemId+(x.amount?':'+x.amount:'')));
}
export function loadout(db,steamId){
  const all=inventory(db);
  const active=db.setSubscriptions.filter(s=>s.steamId===steamId&&Date.parse(s.expiresAt)>Date.now())
    .sort((a,b)=>Date.parse(b.updatedAt||b.createdAt)-Date.parse(a.updatedAt||a.createdAt));
  const sub=active.find(s=>s.setId===db.accounts[steamId]?.activeSet)||active[0];
  if(!sub)return 'NONE';
  const p=all.find(p=>p.id===sub.setId);
  const items=p?.mode==='respawn'?p.items:sub.items||defaults.find(d=>d.id===sub.setId)?.items;
  if(!items?.length)return 'NONE';
  return 'KIT|'+items.flatMap(x=>Array(x.count).fill([x.itemId,x.amount,Number(x.equip)].join(':'))).join('|');
}
