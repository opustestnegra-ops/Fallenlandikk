const icons = {
  steam:'<path fill="currentColor" stroke="none" d="M12 .5a11.5 11.5 0 0 0-11.48 11l6.16 2.55a3.3 3.3 0 0 1 1.94-.59l2.78-4.03v-.05a4.48 4.48 0 1 1 4.48 4.48h-.1l-3.98 2.85a3.4 3.4 0 0 1-6.73.68L1 15.7A11.51 11.51 0 1 0 12 .5Zm3.88 5.9a2.99 2.99 0 1 0 0 5.98 2.99 2.99 0 0 0 0-5.98Zm0 .78a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Zm-7.5 7.07a2.55 2.55 0 1 1-2.27 3.7l1.52.63a1.87 1.87 0 1 0 1.43-3.45l-1.6-.67a2.5 2.5 0 0 1 .92-.21Z"/>',
  cart:'<path d="M2 3h3l3 13h11l3-10H6M9 10h11"/><circle cx="9" cy="20" r="1.25"/><circle cx="18" cy="20" r="1.25"/>',
  wallet:'<path d="M20 8V5H5a3 3 0 0 0-3 3v10a2 2 0 0 0 2 2h16V8H5c-3 0-3-3 0-3l11-3v3"/><path d="M21 12h-5a2 2 0 0 0 0 4h5Z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
  menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
  down:'<path d="M12 3v18m-7-7 7 7 7-7"/>',up:'<path d="M12 21V3m-7 7 7-7 7 7"/>',
  left:'<path d="M15 5l-7 7 7 7"/>',right:'<path d="M9 5l7 7-7 7"/>',chevron:'<path d="M5 9l7 7 7-7"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 1"/>',
  server:'<rect x="3" y="3" width="18" height="7" rx="1"/><rect x="3" y="14" width="18" height="7" rx="1"/><path d="M7 6.5h1M7 17.5h1"/>',
  search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  sort:'<path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  heart:'<path d="M20.5 5.8a5.6 5.6 0 0 0-8 .1L12 6.5l-.6-.6a5.6 5.6 0 0 0-8 7.9L12 22l8.5-8.3a5.6 5.6 0 0 0 0-7.9Z"/>',
  wrench:'<path d="m4 20 9-9m-3-4a6 6 0 0 1 8-5l-4 4 4 4 4-4a6 6 0 0 1-7.6 7.7l-7.9 7.9a2.9 2.9 0 0 1-4-4l7.8-7.8A6 6 0 0 1 10 7Z"/>',
  shirt:'<path d="m3 5 5-2a4 4 0 0 0 8 0l5 2 2 6-5 2v8H6v-8l-5-2Z"/>',
  car:'<path d="M3 11 6 5h12l3 6M2 18v-5l2-2h16l2 2v5H2Zm2 0v2h2v-2m12 0v2h2v-2M5 14.5h2m10 0h2"/>',
  hammer:'<path d="m12 12-9 9-2-2 9-9m-3-3 5-5c4 0 7 2 10 5l-6-1-2 2 3 3-4 4Z"/>',
  settings:'<path d="m10 2-1 3-2 1-3-.5-2 4L4 12l-2 2.5 2 4 3-.5 2 1 1 3h4l1-3 2-1 3 .5 2-4-2-2.5 2-2.5-2-4-3 .5-2-1-1-3Z"/><circle cx="12" cy="12" r="3.5"/>',
  check:'<path d="m4 12 5 5L20 6"/>'
};
function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
$$('[data-icon]').forEach(node => node.innerHTML = icon(node.dataset.icon));

const { catalogItems, orderableItems, delivery, methods, parts: vehicleParts } = globalThis.fallenlandCatalog;
const formatUAH = value => `${new Intl.NumberFormat('uk-UA').format(value)} ₴`;
let balance = 0;
let storeBusy = false;
let cart = JSON.parse(localStorage.getItem('fallenland-cart') || '{}');
const saved = new Set(JSON.parse(localStorage.getItem('fallenland-saved') || '[]'));
let category = 'all';
let selectedTopup = 0;
let currentUser = null;
let authUnavailable = true;
let vehicleOrders = [];
let setSubscriptions = [];
const grid = document.querySelector('#product-grid');
const cartDrawer = document.querySelector('#cart-drawer');
const overlay = document.querySelector('#overlay');
const modal = document.querySelector('#topup-modal');
const toast = document.querySelector('#toast');

function saveState(){localStorage.setItem('fallenland-cart',JSON.stringify(cart));}
function notify(message){toast.textContent=message;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),2600);}
// Presentation only: item IDs/pricing/delivery come from the original catalog.
const dayzProductImages = {
  quad: {file:'item-quad.png',alt:'Квадроцикл DayZ'},
  m3s: {file:'item-m3s.png',alt:'Вантажівка M3S з тентом'},
  hammer: {"file": "item-m1025.jpg", "alt": "M1025 у грі DayZ"},
  gunter: {"file": "item-gunter.jpg", "alt": "Gunter 2 у грі DayZ"},
  sarka: {"file": "item-sarka.jpg", "alt": "Sarka 120 у грі DayZ"},
  olga: {"file": "item-olga24.jpg", "alt": "Olga 24 у грі DayZ"}
};
function photoFile(p){return p.image || dayzProductImages[p.id]?.file || '';}
function photoAlt(p){return p.alt || dayzProductImages[p.id]?.alt || p.name;}

const artwork = {niva:[0,0],part:[0,512]};
const builtinCategories = {tools:'Інструменти',sets:'Сети',vehicles:'Транспорт',building:'Будівництво',extras:'Запчастини'};
let categories={...builtinCategories};
function applyStoreCategories(entries){
  if(!Array.isArray(entries))return;
  categories=Object.fromEntries(entries.map(c=>[c.id,c.name]));
  const list=$('.category-list'),savedButton=list.querySelector('[data-category="saved"]');
  list.querySelectorAll('[data-custom-category]').forEach(node=>node.remove());
  for(const {id,name} of entries){
    if(Object.hasOwn(builtinCategories,id))continue;
    const button=document.createElement('button');
    button.type='button';button.className='category-button';button.dataset.category=id;button.dataset.customCategory='';
    const picture=document.createElement('span');picture.innerHTML=icon('grid');
    button.append(picture,document.createTextNode(name));button.onclick=()=>selectCategory(id);
    list.insertBefore(button,savedButton);
  }
  if(category!=='all'&&category!=='saved'&&!Object.hasOwn(categories,category))category='all';
}
const categoryHtml=id=>String(categories[id]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const detail = $('#detail');
const lookup = id => catalogItems.find(item=>item.id===id);

function visual(p) {
  if(p.photo)return '<img class="item-photo" src="/photos/'+p.photo+'" alt="Фото товару" loading="lazy">';
  if(p.crop) {
    const [x,y,w,h]=p.crop;
    return `<svg class="tool-image" viewBox="0 0 ${w} ${h}" role="img" aria-label="${p.name}"><svg width="${w}" height="${h}" overflow="hidden"><image x="-${x}" y="-${y}" href="assets/repair-inventory.png" width="1170" height="1218"/></svg></svg>`;
  }
  if(photoFile(p)) return `<img class="item-photo ${p.category}" src="assets/${photoFile(p)}" alt="${photoAlt(p)}" loading="lazy">`;
  const illustration = {rudik:'armory',custom:'custom-outfit','gate-kit':'barricade'}[p.id];
  if(illustration) return `<div class="illustration ${illustration}" role="img" aria-label="Тематична ілюстрація" style="background-image:url(assets/${illustration}.png)"></div>`;
  if(!artwork[p.id])return '<img class="item-photo" src="assets/fallenland-logo.png" alt="FALLENLAND">';
  const [x,y]=artwork[p.id];
  return `<svg class="garage" viewBox="0 0 764 508" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Ілюстрація — ${p.name}"><image href="assets/garage.png" x="-${x+2}" y="-${y+2}" width="1536" height="1024"/></svg>`;
}

function favorite(p) {
  return `<button class="favorite" data-fav="${p.id}" aria-label="Обране — ${p.name}" aria-pressed="${saved.has(p.id)}">${icon('heart')}</button>`;
}

function receiving(item){return methods[item.id==='part'?delivery(item):lookup(item.id)?.mode||delivery(item)];}
function purchase(p,full=false) {
  if(p.id==='part')return `<div class="buy"><strong>${formatUAH(p.price)}</strong>
    <button class="add" data-detail="part" aria-label="Вибрати запчастину">${icon('settings')}<span>Вибрати</span></button></div>`;
  const unit=p.id==='flagpole-install'?'':p.unit || (p.category==='sets'&&p.mode!=='item'?'/ '+(p.days||30)+' дн.':'');
  return `<div class="buy"><strong>${formatUAH(p.price)} <small>${unit}</small></strong>
    ${p.previewOnly?'<small class="preview">Недоступно</small>':`<button class="add" data-add="${p.id}" aria-label="Додати до кошика — ${p.name}">${icon('cart')}<span>${full?'Додати до кошика':'У кошик'}</span></button>`}</div>`;
}

function renderProductCard(p) {
  return `<article class="card" data-sku="${p.id}">
    <div class="visual">${visual(p)}${p.tag?`<span class="tag">${p.tag}</span>`:''}</div>
    ${favorite(p)}
    <div class="item-info"><span class="type">${categoryHtml(p.category)}${p.id==='part'?'':' · '+receiving(p)}</span>
      <h3><button data-detail="${p.id}">${p.name}</button></h3>${purchase(p)}
    </div>
  </article>`;
}

function renderProducts() {
  $$('.category-button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.category===category)));
  const query=$('#search').value.trim().toLocaleLowerCase('uk');
  const visible=catalogItems.filter(p=>
    (category==='all'||p.category===category||(category==='saved'&&saved.has(p.id))) &&
    [p.name,p.code,p.desc,p.searchTerms,categories[p.category]].join(' ').toLocaleLowerCase('uk').includes(query)
  );
  const sort=$('#sort').value;
  if(sort==='price-asc')visible.sort((a,b)=>a.price-b.price);
  if(sort==='price-desc')visible.sort((a,b)=>b.price-a.price);
  if(sort==='name')visible.sort((a,b)=>a.name.localeCompare(b.name,'uk'));
  $('#result-count').textContent=visible.length;
  $('#result-count').setAttribute('aria-label','Знайдено товарів — '+visible.length);
  $('#empty-category').hidden=visible.length!==0;
  $('#empty-category h3').textContent=category==='saved'&&!saved.size?'Натисни на серце, щоб зберегти товар':'За цим запитом товарів не знайдено';
  grid.hidden=visible.length===0;
  grid.innerHTML=visible.map(renderProductCard).join('');
}
function selectCategory(id) {
  category=id;
  $('#search').value='';
  renderProducts();
}
const partGroups = {
  'Ходова частина':['Колесо','Подвійне колесо','Шина'],
  'Двигун та електрика':['Автомобільний акумулятор','Вантажний акумулятор','Радіатор','Свічка запалювання','Свічка розжарювання','Лампочка фари'],
  'Кузов':['Капот','Кришка багажника','Передні ліві двері','Передні праві двері','Задні ліві двері','Задні праві двері','Задні двері']
};
let vehicleModels=catalogItems.filter(p=>p.category==='vehicles');
lookup('part').searchTerms=Object.values(partGroups).flat().join(' ')+' запчастини деталь колесо двері акумулятор';

// Keep each model and part combination separate across reloads.
function partKey(model,name){
  return 'part:'+encodeURIComponent(JSON.stringify([model,name]));
}
function readPart(key){
  if(!key.startsWith('part:'))return null;
  try{
    const [model,name]=JSON.parse(decodeURIComponent(key.slice(5)));
    if(![model,name].every(s=>typeof s==='string'&&s.trim()&&s.length<=80))return null;
    if(key!==partKey(model,name))return null;
    return {model,name};
  }catch{return null;}
}
function cartProduct(key){
  return lookup(readPart(key)?'part':key);
}
function showParts(oldKey){
  const previous=oldKey&&readPart(oldKey);
  const p=lookup('part');
  detail.classList.add('parts-dialog');
  detail.innerHTML=`
    <button class="icon-button" aria-label="Закрити" data-dismiss>${icon('close')}</button>
    <div class="visual">${visual(p)}</div>
    <form class="detail-info" id="part-form">
      <span class="type">Майстерня Fallenland</span>
      <h2 id="detail-title">${p.name}</h2>
      <p>${p.desc}</p>
      <label>Модель транспорту
        <select name="model" required>
          <option value="" disabled selected>Вибери транспорт</option>
          ${vehicleModels.map(v=>`<option>${v.name}</option>`).join('')}
          <option value="other">Інший транспорт</option>
        </select>
      </label>
      <label hidden>Назва моделі<input name="modelText" maxlength="80" placeholder="Введи модель" disabled required></label>
      <label>Запчастина
        <select name="piece" required>
          <option value="" disabled selected>Вибери запчастину</option>
          ${Object.entries(partGroups).map(([group,names])=>`<optgroup label="${group}">${names.map(name=>`<option>${name}</option>`).join('')}</optgroup>`).join('')}
          <option value="other">Інша запчастина</option>
        </select>
      </label>
      <label hidden>Назва запчастини<input name="pieceText" maxlength="80" placeholder="Введи назву деталі" disabled required></label>
      <div class="buy"><strong>${formatUAH(p.price)} <small>за 1 шт.</small></strong>
        <button class="add" type="submit">${icon(oldKey?'check':'cart')}<span>${oldKey?'Зберегти':'Додати до кошика'}</span></button>
      </div>
    </form>`;
  const form=$('#part-form');
  function bindField(name,value){
    const select=form.elements[name], input=form.elements[name+'Text'];
    function sync(){
      input.disabled=select.value!=='other';
      input.parentElement.hidden=input.disabled;
    }
    if(value){
      select.value=value;
      if(!select.value||select.value==='other'){select.value='other';input.value=value;}
    }
    sync();
    select.onchange=sync;
    input.oninput=()=>input.setCustomValidity('');
    return ()=>{
      if(input.disabled)return select.value;
      const text=input.value.trim().replace(/\s+/g,' ');
      if(!text)input.setCustomValidity('Введи назву');
      return text;
    };
  }
  const model=bindField('model',previous?.model);
  const piece=bindField('piece',previous?.name);
  const hint=document.createElement('p');
  form.querySelector('.buy').before(hint);
  function updateOptions(){
    const choices=vehicleParts.get(form.elements.model.value);
    const select=form.elements.piece;
    for(const option of select.querySelectorAll('optgroup option')){
      option.disabled=!!choices&&!choices.has(option.value);
      option.hidden=option.disabled;
    }
    if(select.selectedOptions[0]?.disabled && select.value)select.value='';
    hint.textContent=choices&&select.value!=='other'?'Автовидача в грі. Якщо місця немає, деталь з’явиться під ногами.':'Для інших моделей і деталей потрібна ручна видача адміністратора.';
  }
  form.addEventListener('change',updateOptions);
  updateOptions();
  form.onsubmit=event=>{
    event.preventDefault();
    const vehicle=model(), name=piece();
    if(!form.reportValidity())return;
    const key=partKey(vehicle,name);
    const qty=oldKey?cart[oldKey]:1;
    if(oldKey)delete cart[oldKey];
    cart[key]=(cart[key]||0)+qty;
    detail.close();
    renderCart();
    notify(oldKey?'Запчастину змінено':name+' · '+vehicle+' у кошику');
  };
  detail.showModal();
  detail.scrollTop=0;
  document.body.style.overflow='hidden';
}
function showProduct(id) {
  if(id==='part')return showParts();
  const p=lookup(id);
  detail.classList.remove('parts-dialog');
  detail.innerHTML=`<button class="icon-button" aria-label="Закрити" data-dismiss>${icon('close')}</button>
    <div class="visual" data-sku="${id}">${visual(p)}</div>
    <div class="detail-info"><span class="type">${categoryHtml(p.category)}</span>
    <h2 id="detail-title">${p.name}</h2><p>${p.desc}</p><p>${receiving(p)}</p>${!p.crop&&!photoFile(p)?'<small class="art-note">Тематична ілюстрація. Вигляд у грі може відрізнятися.</small>':''}${purchase(p,true)}</div>`;
  detail.showModal();
  detail.scrollTop=0;
  document.body.style.overflow='hidden';
}
detail.addEventListener('close',()=>document.body.style.overflow=overlay.classList.contains('visible')?'hidden':'');
detail.addEventListener('click',e=>{if(e.target===detail||e.target.closest('[data-dismiss]'))detail.close();});
$('#request-custom').onclick=()=>showProduct('custom');
$$('[data-category]').forEach(button=>button.onclick=()=>selectCategory(button.dataset.category));
$$('[data-go]').forEach(button=>button.onclick=()=>selectCategory(button.dataset.go));
$('#search').addEventListener('input',renderProducts);
$('#sort').addEventListener('change',renderProducts);
$('#reset').onclick=()=>{selectCategory('all');$('#search').focus();};
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const {detail:id,add,fav}=button.dataset;
  if(id)showProduct(id);
  if(add&&orderableItems.has(add)){
    if(detail.open)detail.close();
    cart[add]=(cart[add]||0)+1;
    renderCart();
    notify(lookup(add).name+' у кошику');
  }
  if(fav){
    if(saved.has(fav))saved.delete(fav);else saved.add(fav);
    localStorage.setItem('fallenland-saved',JSON.stringify([...saved]));
    button.setAttribute('aria-pressed',String(saved.has(fav)));
    if(category==='saved')renderProducts();
  }
});
let slideIndex=0;
const slides=$$('.slide');
const bars=$$('.bars button');
function showSlide(n){
  slideIndex=(n+slides.length)%slides.length;
  slides.forEach((s,i)=>s.hidden=slideIndex!==i);
  bars.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===slideIndex)));
}
bars.forEach((b,i)=>b.onclick=()=>showSlide(i));
$$('[data-slide]').forEach(b=>b.onclick=()=>showSlide(slideIndex+Number(b.dataset.slide)));
$$('#copy-ip,[data-copy]').forEach(b=>b.onclick=async()=>{
  const address=b.textContent.trim();
  try{await navigator.clipboard.writeText(address);notify('Адресу сервера скопійовано');}
  catch{notify(address);}
});

function orderableCartEntries(){
  return Object.entries(cart).filter(([id,qty])=>(orderableItems.has(id)||(orderableItems.has('part')&&readPart(id)))&&Number.isSafeInteger(qty)&&qty>0);
}
function renderCart(){
  const entries=orderableCartEntries();
  const count=entries.reduce((sum,[,qty])=>sum+qty,0);
  const total=entries.reduce((sum,[id,qty])=>sum+cartProduct(id).price*qty,0);
  $('#flag-location-field').hidden=!cart['flagpole-install'];
  $('#cart-count').textContent=count;
  $('#open-cart').setAttribute('aria-label','Відкрити кошик, товарів '+count);
  $('#balance-label').textContent=formatUAH(balance);
  $('#cart-total').textContent=formatUAH(total);
  $('#balance-hint').textContent='Баланс '+formatUAH(balance)+(total>balance?' · бракує '+formatUAH(total-balance):'');
  $('#checkout').disabled=storeBusy||!entries.length;
  $('#checkout').innerHTML=!currentUser?'Увійти через Steam '+icon('steam'):total>balance?'Поповнити баланс':'Оформити замовлення '+icon('right');
  $('#cart-items').innerHTML=entries.length?entries.map(([id,qty])=>{
    const p=cartProduct(id);
    const choice=readPart(id);
    const method=choice?receiving({id:'part',model:choice.model,partName:choice.name}):receiving(p);
    return `<div class="cart-item" data-sku="${id}">
      <div class="thumb">${visual(p)}</div>
      <div><strong>${p.name}</strong><small style="display:block;color:#ccbab1">${method}</small>${p.id==='part'?'<small class="part-summary"></small><button class="change-part" data-edit-part>Вибрати деталь</button>':''}
      <div class="quantity"><button aria-label="Зменшити кількість" data-change="-1">${icon('minus')}</button>${qty}<button aria-label="Збільшити кількість" data-change="1">${icon('plus')}</button></div></div>
      <span>${formatUAH(p.price*qty)}</span>
      <button data-remove aria-label="Видалити ${p.name}">${icon('close')}</button>
    </div>`;
  }).join(''):'<div class="empty-cart">Кошик поки порожній.<br>Додай товари з каталогу.</div>';
  $$('.cart-item [data-edit-part]').forEach(button=>{
    const choice=readPart(button.closest('[data-sku]').dataset.sku);
    if(!choice)return;
    button.parentElement.querySelector('strong').textContent=choice.name;
    button.previousElementSibling.textContent=choice.model;
    button.textContent='Змінити';
  });
  saveState();
}
let returnToCart=false;
let lastFocus;
function setPanel(panel){
  if(panel&&!overlay.classList.contains('visible'))lastFocus=document.activeElement;
  $('#account-popover').hidden=true;
  overlay.classList.toggle('visible',Boolean(panel));
  document.body.style.overflow=panel?'hidden':'';
  $$('header,main,footer,.skip').forEach(el=>el.inert=Boolean(panel));
  for(const el of [cartDrawer,modal]){
    el.classList.toggle('open',panel===el);
    el.setAttribute('aria-hidden',String(el!==panel));
    el.inert=el!==panel;
  }
  if(panel)panel.querySelector('.icon-button').focus();
  else lastFocus?.focus();
}
function hideOverlay(){
  if(!overlay.classList.contains('visible'))return;
  if(returnToCart&&modal.classList.contains('open'))openCart();
  else setPanel(null);
}
function openCart(){returnToCart=false;renderCart();setPanel(cartDrawer);}
function openTopup(){
  if(!currentUser){
    if(authUnavailable)notify('Steam тимчасово недоступний');
    else location.assign('/auth/steam');
    return;
  }
  const demo=currentUser.canDemoTopup;
  modal.querySelector('.modal-intro').textContent=demo?'Обери суму в гривнях або введи свою.':
    'Для поповнення звернися до адміністратора. Твій SteamID — '+currentUser.steamId;
  modal.querySelectorAll('.amount-options,.custom-amount,.topup-submit').forEach(el=>el.hidden=!demo);
  returnToCart=cartDrawer.classList.contains('open');
  setPanel(modal);
}
$('#cart-items').addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const id=button.closest('[data-sku]').dataset.sku;
  if(button.hasAttribute('data-edit-part'))return showParts(id);
  if(button.hasAttribute('data-remove'))delete cart[id];
  else if((cart[id]+=Number(button.dataset.change))<1)delete cart[id];
  renderCart();
});
$('#open-cart').onclick=openCart;
$('#open-topup').onclick=$('#cart-topup').onclick=openTopup;
$$('.close-drawer,.modal-close').forEach(button=>button.onclick=hideOverlay);
overlay.onclick=hideOverlay;
$$('[data-amount]').forEach(button=>button.onclick=()=>{
  $$('[data-amount]').forEach(option=>option.classList.toggle('selected',option===button));
  selectedTopup=Number(button.dataset.amount);
  $('#custom-amount').value='';
});
$('#custom-amount').oninput=e=>{
  selectedTopup=Number(e.target.value);
  $$('[data-amount]').forEach(option=>option.classList.remove('selected'));
};
async function refreshBalance(){
  if(!currentUser || storeBusy || document.hidden)return;
  try {
    const response=await fetch('/api/me');
    if(!response.ok)return;
    const {user}=await response.json();
    if(storeBusy||!currentUser)return;
    if(user?.steamId!==currentUser.steamId){location.reload();return;}
    if(user.version<currentUser.version)return;
    if(!user.isAdmin && $('#admin-panel').open)$('#admin-panel').close();
    $('#open-admin').hidden=!user.isAdmin;
    currentUser=user;
    if(balance!==user.balance){balance=user.balance;renderCart();}
  }catch{}
}
window.addEventListener('focus',refreshBalance);
setInterval(refreshBalance,30000);

async function submitStore(path,fields,onSuccess){
  if(storeBusy||!currentUser)return;
  storeBusy=true;
  $('#topup-submit').disabled=$('#checkout').disabled=true;
  $('#cart-items').inert=true;
  try {
    const {steamId,version}=currentUser;
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({steamId,version,...fields})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Не вдалося зберегти зміни.');
    currentUser=result.user;
    onSuccess();
    renderSteamAccount();
    hideOverlay();
  }catch(error){
    notify(error.message);
  }finally{
    storeBusy=false;
    $('#topup-submit').disabled=false;
    $('#cart-items').inert=false;
    renderCart();
    refreshBalance();
  }
}
$('#topup-submit').onclick=()=>{
  if(!Number.isSafeInteger(selectedTopup)||selectedTopup<50||selectedTopup>100000){notify('Введи цілу суму від 50 до 100 000 ₴');return;}
  submitStore('/api/dev/topup',{amount:selectedTopup},()=>{
    selectedTopup=0;
    $('#custom-amount').value='';
    $$('[data-amount]').forEach(option=>option.classList.remove('selected'));
    notify('Демобаланс поповнено');
  });
};

$('#checkout').addEventListener('click',()=>{
  const entries=orderableCartEntries();
  if(!entries.length)return;
  if(cart.part){showParts('part');return;}
  const total=entries.reduce((sum,[id,qty])=>sum+cartProduct(id).price*qty,0);
  if(total>balance){openTopup();return;}
  const playerName=$('#player-name').value.trim();
  if(!playerName){notify('Вкажи ігровий нікнейм');$('#player-name').focus();return;}
  const items=entries.map(([key,quantity])=>{
    const part=readPart(key);
    if(part)return {id:'part',quantity,model:part.model,partName:part.name};
    if(key==='flagpole-install')return {id:key,quantity,location:$('#flag-location').value.trim()};
    return {id:key,quantity};
  });
  submitStore('/api/me/purchases',{items,total,playerName,revision:catalogRevision},()=>{
    for(const [key,qty] of entries)if((cart[key]-=qty)<=0)delete cart[key];
    $('#flag-location').value='';
    notify('Замовлення оформлено. '+[...new Set(items.map(receiving))].join(' · '));
  });
});

const toggleNav=document.querySelector('#menu-toggle'), mainNav=document.querySelector('.nav-links');
function setNav(open){mainNav.classList.toggle('open',open);toggleNav.setAttribute('aria-expanded',String(open));toggleNav.setAttribute('aria-label',open?'Закрити меню':'Відкрити меню');}
toggleNav.addEventListener('click',()=>setNav(!mainNav.classList.contains('open')));
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&mainNav.classList.contains('open')){setNav(false);toggleNav.focus();}});
document.querySelectorAll('.nav-links a').forEach(link=>link.addEventListener('click',()=>setNav(false)));
function renderVehicleOrders(){const section=document.querySelector('#account-vehicles');const list=document.querySelector('#vehicle-orders');if(!section||!list)return;section.hidden=!currentUser||vehicleOrders.length===0;list.innerHTML=vehicleOrders.map(order=>{const product=lookup(order.vehicleId);const status=order.status==='waiting_for_spawn'?'Очікує спавну':order.status==='spawn_requested'?'Вийди на відкрите місце в грі':order.status==='spawned'?'Заспавнено':'Статус невідомий';const canSpawn=order.status==='waiting_for_spawn';return `<div class="vehicle-order"><div><strong>${product?.name||order.vehicleId}</strong><small>${status}</small></div><button type="button" data-spawn="${order.id}" ${canSpawn?'':'disabled'}>${canSpawn?'Заспавнити':'✓'}</button></div>`;}).join('');}
function renderSetSubscriptions(){const section=document.querySelector('#account-sets');const list=document.querySelector('#set-subscriptions');if(!section||!list)return;const now=Date.now();const active=setSubscriptions.filter(item=>Date.parse(item.expiresAt)>now);section.hidden=!currentUser||active.length===0;list.innerHTML=active.map(item=>{const days=Math.ceil((Date.parse(item.expiresAt)-now)/86400000);return `<div class="set-subscription"><strong>${item.name||item.setId}</strong><small>Ще ${days} дн.</small>${item.active||active.length===1?'<small>Вибрано</small>':'<button data-kit="'+item.setId+'">Вибрати</button>'}</div>`;}).join('');}
async function loadAccountSets(){if(!currentUser){setSubscriptions=[];renderSetSubscriptions();return;}try{const response=await fetch('/api/me/sets');if(!response.ok)throw new Error('');const data=await response.json();setSubscriptions=data.sets||[];}catch{setSubscriptions=[];}renderSetSubscriptions();}
async function loadVehicleOrders(){
  const steamId=currentUser?.steamId;
  if(!steamId)return;
  try{
    const response=await fetch('/api/me/vehicles');
    if(!response.ok)return;
    const data=await response.json();
    if(steamId!==currentUser?.steamId)return;
    vehicleOrders=data.orders||[];
    $('#account-pending').hidden=!data.pending;
    $('#account-pending').textContent='Предметів у черзі — '+data.pending+'. Зайди у гру й вийди з транспорту.';
    renderVehicleOrders();
  }catch{}
}
setInterval(()=>{if(!$('#account-popover').hidden)loadVehicleOrders();},7000);
async function loadSteamAccount(){try{const response=await fetch('/api/me',{headers:{Accept:'application/json'}});if(!response.ok)throw new Error('Steam account service unavailable');const data=await response.json();currentUser=data.user||null;authUnavailable=false;}catch{authUnavailable=true;currentUser=null;}renderSteamAccount();const authResult=new URLSearchParams(location.search).get('auth');if(authResult){notify(authResult==='success'&&currentUser?'Steam акаунт прив’язано до Fallenland':'Не вдалося увійти через Steam');history.replaceState({},'',location.pathname+location.hash);}}
function renderSteamAccount(){
  balance=currentUser?.balance??0;
  $('#open-admin').hidden=!currentUser?.isAdmin;
  if(!currentUser?.isAdmin && $('#admin-panel').open)$('#admin-panel').close();
  const login=document.querySelector('#steam-login');const accountButton=document.querySelector('#steam-account-button');login.hidden=Boolean(currentUser);accountButton.hidden=!currentUser;document.querySelector('#queue-test-delivery').hidden=!currentUser||!['localhost','127.0.0.1'].includes(location.hostname);if(currentUser){document.querySelector('#account-header-name').textContent=currentUser.playerName||`Steam · ${currentUser.steamId.slice(-5)}`;document.querySelector('#account-steam-id').textContent=currentUser.steamId;const nickname=document.querySelector('#linked-player-name');if(document.activeElement!==nickname)nickname.value=currentUser.playerName||'';if(currentUser.playerName&&!document.querySelector('#player-name').value)document.querySelector('#player-name').value=currentUser.playerName;renderCart();loadVehicleOrders();loadAccountSets();}else{$('#account-pending').hidden=true;vehicleOrders=[];setSubscriptions=[];renderVehicleOrders();renderSetSubscriptions();renderCart();}if(authUnavailable)login.title='Steam-вхід працює, коли сайт запущено через Node-сервер';}
document.querySelector('#steam-login').addEventListener('click',event=>{if(authUnavailable){event.preventDefault();notify('Щоб увімкнути Steam-вхід, запусти сайт командою npm start');}});
document.querySelector('#steam-account-button').addEventListener('click',()=>{loadVehicleOrders();document.querySelector('#account-popover').hidden=!document.querySelector('#account-popover').hidden;});
document.addEventListener('click',event=>{const controls=document.querySelector('.account-controls');if(!controls.contains(event.target))document.querySelector('#account-popover').hidden=true;});
document.querySelector('#save-player-name').addEventListener('click',async()=>{if(!currentUser)return;const playerName=document.querySelector('#linked-player-name').value.trim();if(!playerName){notify('Введи ігровий нік');return;}try{const response=await fetch('/api/me/player-name',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({playerName})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Не вдалося зберегти нік');currentUser=data.user;document.querySelector('#player-name').value=currentUser.playerName;renderSteamAccount();notify('Ігровий нік збережено в акаунті');}catch(error){notify(error.message||'Не вдалося зберегти нік');}});
document.querySelector('#queue-test-delivery').addEventListener('click',async()=>{try{const response=await fetch('/api/dev/test-delivery',{method:'POST'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Не вдалося створити тестове замовлення');notify(`WoodAxe поставлено в чергу для SteamID ${currentUser.steamId}`);}catch(error){notify(error.message||'Не вдалося створити тестове замовлення');}});
document.querySelector('#vehicle-orders').addEventListener('click',async event=>{const button=event.target.closest('[data-spawn]');if(!button)return;button.disabled=true;try{const response=await fetch(`/api/me/vehicles/${encodeURIComponent(button.dataset.spawn)}/spawn`,{method:'POST'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Не вдалося поставити авто в чергу');await loadVehicleOrders();notify('Запит на спавн створено. Зайди на сервер, щоб отримати авто.');}catch(error){button.disabled=false;notify(error.message||'Не вдалося поставити авто в чергу');}});
document.querySelector('#steam-logout').addEventListener('click',async()=>{try{await fetch('/auth/logout',{method:'POST'});}finally{currentUser=null;vehicleOrders=[];setSubscriptions=[];document.querySelector('#account-popover').hidden=true;document.querySelector('#player-name').value='';renderSteamAccount();notify('Ви вийшли з акаунта');}});
document.querySelector('#checkout').addEventListener('click',event=>{if(!currentUser){event.preventDefault();event.stopImmediatePropagation();if(authUnavailable)notify('Steam тимчасово недоступний');else location.assign('/auth/steam');return;}} ,true);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!detail.open){hideOverlay();$('#account-popover').hidden=true;}});
let catalogRevision=0;
async function syncCatalog(){
  const response=await fetch('/api/catalog');
  if(!response.ok)throw Error('Не вдалося завантажити каталог');
  const data=await response.json();
  catalogRevision=data.revision;
  applyStoreCategories(data.categories);
  catalogItems.splice(0,catalogItems.length,...data.products);
  orderableItems.clear();
  for(const p of catalogItems)orderableItems.add(p.id);
  vehicleModels=catalogItems.filter(p=>p.category==='vehicles');
  $('#request-custom').hidden=!lookup('custom');
  renderProducts();renderCart();
}
$('#set-subscriptions').onclick=async e=>{
  const id=e.target.dataset.kit;
  if(!id)return;
  const r=await fetch('/api/me/sets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
  if(r.ok)await loadAccountSets();
  notify(r.ok?'Сет вибрано для наступного відродження':'Не вдалося вибрати сет');
};
syncCatalog().catch(e=>{notify(e.message);renderProducts();renderCart();}).finally(loadSteamAccount);
