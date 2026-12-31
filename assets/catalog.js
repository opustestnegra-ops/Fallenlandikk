// Shared by the storefront and the server. Prices are always calculated on the server.
(() => {
// Nine lossless viewports into the supplied transparent DayZ inventory sheet.
// Price in UAH, followed by the crop rectangle (left, top, width, height).
const tools = [
  ['tire-kit','Набір для ремонту шин',80,[793,78,363,248],'Для ремонту пошкоджених автомобільних шин.','колеса покришки tire repair kit'],
  ['duct-tape','Армований скотч',80,[14,827,362,376],'Міцна клейка стрічка для дрібного ремонту спорядження.','ізострічка стрічка duct tape'],
  ['gun-kit','Набір для чищення зброї',100,[13,515,364,188],'Для догляду за вогнепальною зброєю в польових умовах.','збройовий ремкомплект weapon gun cleaning kit'],
  ['leather-kit','Набір для шкіри',80,[800,449,353,320],'Інструменти для ремонту шкіряного одягу та взуття.','шкіри шкіряний leather sewing kit'],
  ['sewing-kit','Швейний набір',80,[410,486,350,240],'Голка й нитки для ремонту тканинного одягу.','голка нитки sewing kit'],
  ['torch','Газовий пальник',80,[411,882,347,265],'Пальник для ремонту металевих деталей. Газовий балон до комплекту не входить.','паяльна лампа blowtorch'],
  ['electrical-kit','Набір електрика',80,[14,94,363,218],'Інструменти для ремонту електроніки.','електроніки electrical repair kit'],
  ['sharpening-stone','Точильний камінь',100,[411,162,348,81],'Для заточування ножів, сокир та інших лез.','точило sharpening stone'],
  ['epoxy','Епоксидна замазка',80,[798,987,354,56],'Для ремонту твердих поверхонь і захисних футлярів.','епоксидка смола epoxy putty']
].map(([id,name,price,crop,desc,searchTerms],i)=>({
  id,name,price,crop,desc,searchTerms,category:'tools',code:'TOOL / 0'+(i+1)
}));
const products = [
  ...tools,
  {id:'flagpole-install',name:'Встановлення флагштока',code:'БАЗА / 02',price:400,category:'building',image:'flagpole.png',unit:'за встановлення',desc:'Встановимо флагшток на вибраному тобою місці, якщо воно відповідає правилам сервера. Місце можна вказати в кошику.',searchTerms:'прапор прапорець флагшток стовп прапора установка флагштока'},
  {id:'fracture',name:'Fracture Set',code:'SET / 001',price:600,category:'sets',image:'fracture_set.jpg',desc:'Комплект спорядження · 30 днів',tag:'Популярне'},
  {id:'urbanwinter',name:'Urban Winter Set',code:'SET / 002',price:400,category:'sets',image:'winterurman_set.jpg',desc:'Зимовий міський комплект · 30 днів'},
  {id:'fl0020',name:'FL0020 Set',code:'SET / 003',price:600,category:'sets',image:'fl0020set.jpg',desc:'Комплект вижившого · 30 днів'},
  {id:'fl0021',name:'FL0021 Set',code:'SET / 004',price:600,category:'sets',image:'fl0021set.jpg',desc:'Комплект спорядження · 30 днів'},
  {id:'omon',name:'OMON Set',code:'SET / 005',price:400,category:'sets',image:'omon_set.png',desc:'Тактичний комплект · 30 днів'},
  {id:'fl0022',name:'FL0022 Set',code:'SET / 006',price:400,category:'sets',image:'fl0022set.jpg',desc:'Комплект вижившого · 30 днів'},
  {id:'fl0023',name:'FL0023 Set',code:'SET / 007',price:400,category:'sets',image:'fl0023set.jpg',desc:'Комплект вижившого · 30 днів'},
  {id:'fl0024',name:'FL0024 Set',code:'SET / 008',price:500,category:'sets',image:'fl0024_set.jpg',desc:'Комплект спорядження · 30 днів'},
  {id:'fl0025',name:'FL0025 Set',code:'SET / 009',price:450,category:'sets',image:'fl0025_set.png',desc:'70 слотів · насіння гарбуза · банка Revo',tag:'70 слотів'},
  {id:'fl0026',name:'FL0026 Set',code:'SET / 010',price:450,category:'sets',image:'fl0026_set.png',desc:'60 слотів · комплект спорядження'},
  {id:'rudik',name:'Rudik Set',code:'SET / 011',price:400,category:'sets',desc:'MilitaryBeret_CDF · MilitaryBoots_Redpunk · M16A2 · 2× Rag · DonerKnife · 30 днів'},
  {id:'custom',name:'Індивідуальний сет',code:'SET / CUSTOM',price:2000,category:'sets',desc:'Перші 30 днів — 2 000 ₴, далі — 300 ₴ за кожні 30 днів. Опиши бажаний одяг у тікеті Discord. Без вогнепальної зброї, великих рюкзаків і бронежилетів.',tag:'На замовлення'},
  {id:'hammer',name:'Хаммер',code:'ТЕХНІКА / 01',price:350,category:'vehicles',desc:'Позашляховик для суворих маршрутів',tag:'Транспорт'},
  {id:'gunter',name:'Gunter',code:'ТЕХНІКА / 02',price:200,category:'vehicles',desc:'Легковий автомобіль'},
  {id:'niva',name:'Ніва',code:'ТЕХНІКА / 03',price:200,category:'vehicles',desc:'Позашляховик'},
  {id:'sarka',name:'Sarka',code:'ТЕХНІКА / 04',price:200,category:'vehicles',desc:'Легковий автомобіль'},
  {id:'olga',name:'Olga',code:'ТЕХНІКА / 05',price:200,category:'vehicles',desc:'Легковий автомобіль'},
  {id:'quad',name:'Квадрік',code:'ТЕХНІКА / 07',price:150,category:'vehicles',desc:'Квадроцикл у різних кольорах. Видає адміністратор.'},
  {id:'part',name:'Запчастина на авто',code:'ЗАПЧАСТИНИ / 01',price:80,category:'extras',desc:'Обери модель і одну деталь. Якщо її немає у списку, вибери «Інша запчастина» та впиши назву.'}
];
const buildingAndTruck = [
  {"id": "gate-kit", "name": "Набір для ванільних воріт", "code": "БАЗА / 01", "price": 300, "category": "building", "desc": "Набір для огорожі, 2 колоди, 18 дощок, коробка цвяхів, дріт, лопата, молоток та плоскогубці. Без встановлення.", "unit": "за набір", "searchTerms": "ворота матеріали інструменти набір ворота ванильные набор установка"},
  {"id": "planks-10", "name": "Дошки ×10", "code": "БАЗА / 03", "price": 100, "category": "building", "desc": "10 дощок для будівництва.", "unit": "за 10 шт.", "image": "item-build-plank.png", "alt": "Дерев’яна дошка DayZ з наданого зображення", "searchTerms": "дошка дошки доска доски дошок стак стек деревина"},
  {"id": "log-1", "name": "Колода ×1", "code": "БАЗА / 04", "price": 20, "category": "building", "desc": "1 дерев’яна колода для будівництва.", "unit": "за 1 шт.", "image": "item-build-log.png", "alt": "Дерев’яна колода DayZ з наданого зображення", "searchTerms": "колода колоди бревно log деревина"},
  {"id": "m3s", "name": "M3S", "code": "ТЕХНІКА / 06", "price": 300, "category": "vehicles", "desc": "Вантажівка з тентованим кузовом.", "unit": "за авто", "searchTerms": "вантажівка грузовик truck m3s м3с мзс"}
];
const catalogItems = [...products, ...buildingAndTruck];
const orderableItems = new Set(catalogItems.map(product => product.id));
const vehicles = {
  hammer: ['Offroad_02','Offroad_02_Wheel','Offroad_02_Hood','Offroad_02_Trunk','Offroad_02_Door_1_1','Offroad_02_Door_2_1','Offroad_02_Door_1_2','Offroad_02_Door_2_2'],
  gunter: ['Hatchback_02','Hatchback_02_Wheel','Hatchback_02_Hood','Hatchback_02_Trunk','Hatchback_02_Door_1_1','Hatchback_02_Door_2_1','Hatchback_02_Door_1_2','Hatchback_02_Door_2_2'],
  niva: ['OffroadHatchback','HatchbackWheel','HatchbackHood','HatchbackTrunk','HatchbackDoors_Driver','HatchbackDoors_CoDriver'],
  sarka: ['Sedan_02','Sedan_02_Wheel','Sedan_02_Hood','Sedan_02_Trunk','Sedan_02_Door_1_1','Sedan_02_Door_2_1','Sedan_02_Door_1_2','Sedan_02_Door_2_2'],
  olga: ['CivilianSedan','CivSedanWheel','CivSedanHood','CivSedanTrunk','CivSedanDoors_Driver','CivSedanDoors_CoDriver','CivSedanDoors_BackLeft','CivSedanDoors_BackRight'],
  m3s: ['Truck_01_Covered','Truck_01_Wheel','Truck_01_Hood',null,'Truck_01_Door_1_1','Truck_01_Door_2_1']
};
const labels = ['Колесо','Капот','Кришка багажника','Передні ліві двері','Передні праві двері','Задні ліві двері','Задні праві двері'];
const parts = new Map();
const assemblies = {};
for (const [id,[type,wheel,...body]] of Object.entries(vehicles)) {
  const model = catalogItems.find(item=>item.id===id).name;
  const truck = id==='m3s';
  const options = new Map(labels.map((label,i)=>[label,[wheel,...body][i]]).filter(([,v])=>v));
  options.set('Лампочка фари','HeadlightH7');
  if (truck) {
    options.set('Подвійне колесо','Truck_01_WheelDouble');
    options.set('Вантажний акумулятор','TruckBattery');
  } else {
    options.set('Автомобільний акумулятор','CarBattery');
    if(id==='hammer') options.set('Свічка розжарювання','GlowPlug');
    else {
      options.set('Свічка запалювання','SparkPlug');
      options.set('Радіатор','CarRadiator');
    }
  }
  assemblies[type] = [...options.values(), 'HeadlightH7', wheel,
    ...(truck ? Array(3).fill('Truck_01_WheelDouble') : [wheel,wheel])];
  options.set('Шина',wheel);
  if(options.has('Кришка багажника'))options.set('Задні двері',options.get('Кришка багажника'));
  parts.set(model,options);
}
const supplies = {
  'tire-kit':['TireRepairKit'], 'duct-tape':['DuctTape'], 'gun-kit':['WeaponCleaningKit'],
  'leather-kit':['LeatherSewingKit'], 'sewing-kit':['SewingKit'], torch:['Blowtorch'],
  'electrical-kit':['ElectronicRepairKit'], 'sharpening-stone':['Whetstone'], epoxy:['EpoxyPutty'],
  'log-1':['WoodenLog'], 'planks-10':['WoodenPlank:10'],
  'gate-kit':['FenceKit','WoodenLog','WoodenLog','WoodenPlank:10','WoodenPlank:8','NailBox','MetalWire','Shovel','Hammer','Pliers']
};
function contents(item) {
  if(item.id==='part'){
    const part=parts.get(item.model)?.get(item.partName);
    return part?[part]:[];
  }
  return supplies[item.id] || [];
}
function delivery(item) {
  if(item.id==='rudik')return 'respawn';
  if(Object.hasOwn(vehicles,item.id))return 'vehicle';
  return contents(item).length?'item':'manual';
}
const methods={respawn:'При відродженні',vehicle:'Спавн із профілю',item:'Автовидача в грі',manual:'Видає адміністратор'};
globalThis.fallenlandCatalog = {catalogItems,orderableItems,vehicles,assemblies,supplies,parts,contents,delivery,methods};
})();
