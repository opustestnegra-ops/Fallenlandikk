(()=>{
 const dlg=$('#editor'),form=$('#ed-form'),f=form.elements,rows=$('#ed-rows'),list=$('#ed-list');
 const status=msg=>$('#ed-status').textContent=msg;
 let data, current, photo, dirty=false, busy=false;
 const modes={...methods,part:'За моделлю авто'};
 const field=name=>f.namedItem(name);
 const locked=p=>['part','vehicle'].includes(p.mode);
 const safe=()=>!busy&&(!dirty||confirm('Відкинути незбережені зміни?'));
 async function api(route,body){
   const response=await fetch('/api/admin/'+route,body?{method:'POST',headers:{'Content-Type':body instanceof Blob?'image/webp':'application/json'},body:body instanceof Blob?body:JSON.stringify(body)}:{});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Перевір доступ');
   return result;
 }
 const categoryForm=$('#ed-category-form'),categoryName=$('#ed-category-name'),categoryToggle=$('#ed-new-category');
 const filters=$('#ed-category-filters'),filterList=$('#ed-filter-list'),filterSummary=$('#ed-filter-summary');
 let categoryFilter='';
 function updateFilterLabel(entries){
   const active=entries.find(c=>c.id===categoryFilter);
   if(!active)categoryFilter='';
   $('#ed-filter-label').textContent=active?.name||'Усі категорії';
   for(const button of filterList.querySelectorAll('[data-ed-filter]'))
     button.setAttribute('aria-pressed',String(button.dataset.edFilter===categoryFilter));
 }
 function refreshFilters(categories){
   const entries=[{id:'',name:'Усі категорії'},{id:'hidden',name:'Приховані'},...categories.filter(c=>!Object.hasOwn(builtinCategories,c.id)),...categories.filter(c=>Object.hasOwn(builtinCategories,c.id))];
   filterList.replaceChildren();
   for(const category of entries){
     const row=document.createElement('div'),button=document.createElement('button');
     row.className='ed-category-row';
     button.type='button';button.className='ed-category-choice';button.dataset.edFilter=category.id;button.textContent=category.name;
     button.onclick=()=>{
       if(!data||busy)return;
       categoryFilter=category.id;updateFilterLabel(entries);filters.open=false;filterSummary.focus();render();
     };
     row.append(button);
     if(category.id&&category.id!=='hidden'&&!Object.hasOwn(builtinCategories,category.id)){
       const remove=document.createElement('button');
       remove.type='button';remove.className='ed-category-remove';remove.dataset.edRemove=category.id;
       remove.textContent='×';remove.title='Видалити категорію «'+category.name+'»';remove.setAttribute('aria-label',remove.title);
       remove.onclick=e=>{e.stopPropagation();deleteCategory(category.id)};
       row.append(remove);
     }
     filterList.append(row);
   }
   updateFilterLabel(entries);
 }
 dlg.addEventListener('click',e=>{if(filters.open&&!filters.contains(e.target))filters.open=false});
 dlg.addEventListener('keydown',e=>{if(filters.open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();filters.open=false;filterSummary.focus()}},true);
 async function deleteCategory(id){
   if(!data||busy)return;
   const cat=data.categories?.find(c=>c.id===id&&!Object.hasOwn(builtinCategories,c.id));
   if(!cat)return;
   const count=data.products.filter(p=>p.category===id).length;
   if(count){filters.open=false;filterSummary.focus();status('Категорія «'+cat.name+'» містить товарів: '+count+' (також приховані). Спочатку перенеси їх до іншої категорії.');return}
   if(dirty&&field('category').value===id){filters.open=false;filterSummary.focus();status('Обери іншу категорію в незбереженому товарі або скасуй його чернетку.');return}
   if(!confirm('Видалити порожню категорію «'+cat.name+'»?'))return;
   busy=true;filters.inert=true;form.inert=true;status('Видаляю категорію…');
   try{
     const result=await api('categories/delete',{id:cat.id,revision:data.revision});
     data.revision=result.revision;data.categories=result.categories;
     refreshOptions(result.categories);applyStoreCategories(result.categories);renderProducts();render();
     filters.open=false;status('Категорію «'+result.category.name+'» видалено. Товари залишилися без змін.');
     try{await syncCatalog()}catch{notify('Категорію видалено. Онови сторінку, щоб синхронізувати весь каталог.')}
   }catch(err){filters.open=false;status(err.message)}finally{busy=false;filters.inert=false;form.inert=false;filterSummary.focus()}
 }
 function refreshOptions(entries){
   const select=field('category'),oldSelect=select.value;
   select.replaceChildren();
   for(const {id,name} of entries)select.add(new Option(name,id));
   if([...select.options].some(o=>o.value===oldSelect))select.value=oldSelect;
   refreshFilters(entries);
 }
 function showCategoryForm(open,focus=true){
   categoryForm.hidden=!open;categoryToggle.setAttribute('aria-expanded',String(open));
   if(open){filters.open=false;categoryName.focus()}else{categoryForm.reset();if(focus)categoryToggle.focus()}
 }
 categoryToggle.onclick=()=>{if(data&&!busy){status('');showCategoryForm(categoryForm.hidden)}};
 $('#ed-category-cancel').onclick=()=>{if(!busy){showCategoryForm(false);status('')}};
 categoryForm.onsubmit=async e=>{
   e.preventDefault();if(!data||busy)return;
   const name=categoryName.value.trim();if(!name){status('Введи назву категорії.');categoryName.focus();return}
   busy=true;categoryForm.inert=true;form.inert=true;status('Створюю категорію…');
   try{
     const result=await api('categories',{name,revision:data.revision});
     data.revision=result.revision;data.categories=result.categories;
     refreshOptions(result.categories);applyStoreCategories(result.categories);renderProducts();
     showCategoryForm(false);status('Створено категорію «'+result.category.name+'». Її можна вибрати в товарі.');
     try{await syncCatalog()}catch{notify('Категорію збережено. Онови вітрину, щоб синхронізувати весь каталог.')} 
   }catch(err){status(err.message)}finally{busy=false;categoryForm.inert=false;form.inert=false}
 };
 function render(){
   const term=$('#ed-find').value.trim().toLowerCase(),filter=categoryFilter;
   list.replaceChildren();
   const filtered=data.products.filter(p=>(!filter||(filter==='hidden'?p.hidden:p.category===filter))&&
      [p.name,p.code,...p.items.map(r=>r.itemId)].join(' ').toLowerCase().includes(term));
   $('#ed-count').textContent='Знайдено '+filtered.length+' з '+data.products.length;
   for(const p of filtered){
     const b=document.createElement('button');
     b.setAttribute('aria-pressed',String(current?.id===p.id));
     b.innerHTML='<div class="visual">'+visual(p)+'</div><div><strong></strong><small></small></div>';
     b.querySelector('strong').textContent=p.name;
     b.querySelector('small').textContent=formatUAH(p.price)+' · '+(p.hidden?'Приховано':modes[p.mode]);
     b.onclick=()=>{if(safe())edit(p)};
     list.append(b);
   }
 }
 function update(){
   const mode=field('mode').value;
   $('#ed-items').hidden=!['respawn','item'].includes(mode);
   $('#ed-days').hidden=field('category').value!=='sets'||mode==='item';
   field('days').disabled=$('#ed-days').hidden;
   rows.classList.toggle('kit',mode==='respawn');
 }
 function add(item={}){
   const row=document.createElement('div');
   row.innerHTML='<label>ItemID<input list="ed-suggest" placeholder="Напр. Rag" maxlength="96"></label><label>К-сть<input type="number" min="1" max="50"></label><label>Стос<input type="number" min="0" max="10000"></label><label class="equip">Одягти<input type="checkbox"></label><button type="button" aria-label="Видалити рядок">×</button>';
   const [id,n,q,e]=row.querySelectorAll('input');
   id.value=item.itemId||'';n.value=item.count??1;q.value=item.amount??0;e.checked=item.equip??(field('mode').value==='respawn');
   row.querySelector('button').onclick=()=>{row.remove();dirty=true};
   row.read=()=>({itemId:id.value.trim(),count:n.valueAsNumber,amount:q.valueAsNumber,equip:e.checked});
   rows.append(row);
 }
 function edit(p){
   current=p;photo=p.photo||null;
   form.hidden=false;form.reset();status('');
   $('#ed-title').textContent=p.id?'Редагування':'Нова позиція';
   $('#ed-copy').hidden=!p.id;
   $('#ed-preview').innerHTML=visual(p);
   field('title').value=p.name;field('price').value=p.price||'';
   for(const key of ['category','desc','tag','days'])field(key).value=p[key]??'';
   field('unlisted').checked=!!p.hidden;
   field('mode').replaceChildren();
   for(const key of locked(p)?[p.mode]:['manual','item','respawn'])field('mode').add(new Option(modes[key],key));
   field('mode').value=p.mode;
   field('category').disabled=field('mode').disabled=locked(p);
   rows.replaceChildren();p.items.forEach(add);
   $('#ed-meta').textContent=p.editor?'Змінив '+p.editor+' · '+new Date(p.updatedAt).toLocaleString('uk-UA'):p.code||'';
   dirty=false;update();render();form.scrollTop=0;
 }
 $('#manage-products').onclick=async()=>{
   if(!currentUser?.isAdmin)return;
   showCategoryForm(false,false);filters.open=false;filterList.replaceChildren();categoryFilter='';$('#ed-filter-label').textContent='Усі категорії';
   dlg.showModal();form.hidden=true;list.replaceChildren();data=null;status('Завантажую каталог…');
   $('#ed-find').value='';
   try{
     data=await api('catalog');
     refreshOptions(data.categories||Object.entries(builtinCategories).map(([id,name])=>({id,name})));
     const ids=new Set(data.products.flatMap(p=>p.items.map(i=>i.itemId)));
     $('#ed-suggest').replaceChildren(...Array.from(ids,id=>new Option(id,id)));
     edit(data.products[0]);
   }catch(e){status(e.message)}
 };
 $('#ed-find').oninput=()=>{if(data)render()};
 form.oninput=()=>{dirty=true};
 field('mode').onchange=()=>{if(field('mode').value==='respawn')field('category').value='sets';update()};
 field('category').onchange=()=>{if(field('category').value!=='sets'&&field('mode').value==='respawn')field('mode').value='item';update()};
 $('#ed-add').onclick=()=>{add();rows.lastChild.querySelector('input').focus();dirty=true};
 $('#ed-import').onclick=()=>{
   const entries=$('#ed-paste').value.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean).map(x=>x.match(/^(?:(\d+)\s*[xх×]\s*)?([a-z0-9_]+)(?::(\d+))?$/i));
   if(entries.some(m=>!m)||entries.length+rows.children.length>50)return status('Перевір список. Формат — 2x Rag, DonerKnife. До 50 рядків.');
   entries.forEach(m=>add({itemId:m[2],count:Number(m[1]||1),amount:Number(m[3]||0)}));
   $('#ed-paste').value='';dirty=true;status('Додано рядків — '+entries.length);
 };
 for(const kit of [false,true])$(kit?'#ed-kit':'#ed-new').onclick=()=>{
   if(!data||!safe())return;
   edit({name:'',category:kit?'sets':'tools',days:30,mode:kit?'respawn':'item',items:[]});
   field('title').focus();
 };
 $('#ed-copy').onclick=()=>{
   if(!safe())return;
   edit({...current,id:undefined,code:'',editor:null,name:current.name+' (копія)',mode:locked(current)?'manual':current.mode,hidden:true});
   dirty=true;status('Копія прихована. Перевір фото й спосіб видачі перед публікацією.');
 };
 $('#ed-reset').onclick=()=>{photo=null;$('#ed-file').value='';$('#ed-preview').innerHTML=visual({...current,photo:null});dirty=true};
 $('#ed-file').onchange=async e=>{
   const file=e.target.files[0];if(!file)return;
   busy=true;form.inert=true;
   try{
     if(file.size>12582912||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Вибери JPG, PNG або WebP до 12 МБ.');
     const img=await createImageBitmap(file);
     const scale=Math.min(1,1400/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
     canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
     canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.88));
     if(!blob)throw Error('Не вдалося підготувати фото');
     photo=blob;$('#ed-preview').replaceChildren(canvas);status('Фото готове. Збережи товар.');dirty=true;
   }catch(err){status(err.message)}finally{busy=false;form.inert=false}
 };
 form.onsubmit=async e=>{
   e.preventDefault();if(busy)return;
   busy=true;form.inert=true;status('Зберігаю…');
   try{
     const body={revision:data.revision,id:current.id,name:field('title').value.trim(),price:field('price').valueAsNumber,
       days:field('days').disabled?30:field('days').valueAsNumber,hidden:field('unlisted').checked,items:[...rows.children].map(r=>r.read())};
     for(const key of ['mode','category','tag','desc'])body[key]=field(key).value;
     if(!$('#ed-items').hidden&&body.items.some(i=>!i.itemId))throw Error('Заповни ItemID або видали порожній рядок.');
     if(photo instanceof Blob)photo=(await api('photo',photo)).file;
     data=await api('catalog',{...body,photo});
     if(data.categories)refreshOptions(data.categories);
     edit(data.products.find(p=>p.id===data.id));
     status(current.hidden?'Збережено. Товар приховано.':'Збережено й опубліковано');
     await syncCatalog();
   }catch(err){status(err.message)}finally{busy=false;form.inert=false}
 };
 $('#ed-close').onclick=()=>{if(safe())dlg.close()};
 dlg.oncancel=e=>{if(!safe())e.preventDefault()};
 dlg.onclose=()=>{dirty=false;data=null;list.replaceChildren();form.reset();filters.open=false};
 $('#admin-panel').addEventListener('close',()=>dlg.close());
})();
