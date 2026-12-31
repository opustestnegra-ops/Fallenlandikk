(()=>{
 const dlg=$('#editor'),form=$('#ed-form'),f=form.elements,rows=$('#ed-rows'),list=$('#ed-list');
 const status=msg=>$('#ed-status').textContent=msg;
 let data, current, photo, dirty=false, busy=false;
 const selected=new Set();let visibleProducts=[];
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
 const deleteForm=$('#ed-category-delete-form'),deleteName=$('#ed-category-delete-name'),deleteToggle=$('#ed-delete-category');
 const deleteButton=deleteForm.querySelector('button[type=submit]');
 function deleteState(){
   const category=data?.categories?.find(c=>c.id===deleteName.value&&!Object.hasOwn(builtinCategories,c.id));
   const count=category?data.products.filter(p=>p.category===category.id).length:0;
   const usesDraft=!!(category&&dirty&&field('category').value===category.id);
   deleteButton.disabled=!category||count>0||usesDraft||busy;
   let info='Системні категорії захищені.';
   if(!category)info='Немає створених категорій для видалення. '+info;
   else if(count)info='Товарів у категорії: '+count+' (також приховані). Спочатку перенеси їх до іншої категорії. '+info;
   else if(usesDraft)info='Обери іншу категорію в незбереженому товарі або скасуй його чернетку.';
   else info='Категорія порожня. Товари не буде видалено. '+info;
   $('#ed-category-delete-info').textContent=info;
 }
 function refreshDeleteList(entries){
   const old=deleteName.value;
   deleteName.replaceChildren(...entries.filter(c=>!Object.hasOwn(builtinCategories,c.id)).map(c=>new Option(c.name,c.id)));
   if([...deleteName.options].some(o=>o.value===old))deleteName.value=old;
   deleteName.disabled=!deleteName.options.length;
   deleteState();
 }
 function showDeleteForm(open,focus=true){
   deleteForm.hidden=!open;deleteToggle.setAttribute('aria-expanded',String(open));
   if(open){showCategoryForm(false,false);deleteState();if(focus)(deleteName.disabled?deleteToggle:deleteName).focus()}
   else if(focus)deleteToggle.focus();
 }
 deleteToggle.onclick=()=>{if(data&&!busy){status('');showDeleteForm(deleteForm.hidden)}};
 deleteName.onchange=deleteState;
 $('#ed-category-delete-cancel').onclick=()=>{if(!busy){showDeleteForm(false);status('')}};
 deleteForm.onsubmit=async e=>{
   e.preventDefault();deleteState();if(!data||deleteButton.disabled)return;
   const cat=data.categories.find(c=>c.id===deleteName.value);
   if(!cat||!confirm('Видалити порожню категорію «'+cat.name+'»?'))return;
   busy=true;deleteForm.inert=true;form.inert=true;status('Видаляю категорію…');
   try{
     const result=await api('categories/delete',{id:cat.id,revision:data.revision});
     data.revision=result.revision;data.categories=result.categories;
     refreshOptions(result.categories);applyStoreCategories(result.categories);renderProducts();render();
     showDeleteForm(false);status('Категорію «'+result.category.name+'» видалено. Товари залишилися без змін.');
     try{await syncCatalog()}catch{notify('Категорію видалено. Онови сторінку, щоб синхронізувати весь каталог.')}
   }catch(err){status(err.message)}finally{busy=false;deleteForm.inert=false;form.inert=false;refreshSelection();deleteState()}
 };

 function refreshOptions(entries){
   const select=field('category'),filter=$('#ed-filter'),oldSelect=select.value,oldFilter=filter.value;
   select.replaceChildren();filter.replaceChildren(new Option('Усі категорії',''),new Option('Приховані','hidden'));
   for(const {id,name} of entries){
     select.add(new Option(name,id));filter.add(new Option(name,id));
   }
   if([...select.options].some(o=>o.value===oldSelect))select.value=oldSelect;
   if([...filter.options].some(o=>o.value===oldFilter))filter.value=oldFilter;
   refreshDeleteList(entries);
 }
 function showCategoryForm(open,focus=true){
   categoryForm.hidden=!open;categoryToggle.setAttribute('aria-expanded',String(open));
   if(open){showDeleteForm(false,false);categoryName.focus()}else{categoryForm.reset();if(focus)categoryToggle.focus()}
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
   }catch(err){status(err.message)}finally{busy=false;categoryForm.inert=false;form.inert=false;deleteState()}
 };
 function refreshSelection(){
   const ids=new Set((data?.products||[]).map(p=>p.id));
   for(const id of selected)if(!ids.has(id))selected.delete(id);
   const count=selected.size,inside=visibleProducts.filter(p=>selected.has(p.id)).length;
   $('#ed-selected-count').textContent='Позначено '+count+' з '+ids.size+' у каталозі'+(count>inside?' · поза фільтром '+(count-inside):'');
   $('#ed-select-all').disabled=!data||busy||count===ids.size;
   $('#ed-clear-selected').disabled=!data||busy||count===0;
   list.querySelectorAll('input[data-select-product]').forEach(n=>n.checked=selected.has(n.dataset.selectProduct));
 }
 $('#ed-select-all').onclick=()=>{if(!data||busy)return;for(const p of data.products)selected.add(p.id);refreshSelection()};
 $('#ed-clear-selected').onclick=()=>{if(busy)return;selected.clear();refreshSelection()};
 function render(){
   const term=$('#ed-find').value.trim().toLowerCase(),filter=$('#ed-filter').value;
   list.replaceChildren();
   const filtered=data.products.filter(p=>(!filter||(filter==='hidden'?p.hidden:p.category===filter))&&
      [p.name,p.code,...p.items.map(r=>r.itemId)].join(' ').toLowerCase().includes(term));
   visibleProducts=filtered;
   $('#ed-count').textContent='Знайдено '+filtered.length+' з '+data.products.length;
   for(const p of filtered){
     const b=document.createElement('button');
     b.setAttribute('aria-pressed',String(current?.id===p.id));
     b.innerHTML='<div class="visual">'+visual(p)+'</div><div><strong></strong><small></small></div>';
     b.querySelector('strong').textContent=p.name;
     b.querySelector('small').textContent=formatUAH(p.price)+' · '+(p.hidden?'Приховано':modes[p.mode]);
     b.onclick=()=>{if(safe())edit(p)};
     const row=document.createElement('div'),mark=document.createElement('input');
     row.className='ed-product-row';mark.type='checkbox';mark.dataset.selectProduct=p.id;
     mark.setAttribute('aria-label','Позначити товар «'+p.name+'»');
     mark.onchange=()=>{if(mark.checked)selected.add(p.id);else selected.delete(p.id);refreshSelection()};
     row.append(mark,b);list.append(row);
   }
   refreshSelection();deleteState();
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
   showCategoryForm(false,false);showDeleteForm(false,false);selected.clear();visibleProducts=[];
   dlg.showModal();form.hidden=true;list.replaceChildren();data=null;refreshSelection();status('Завантажую каталог…');
   $('#ed-find').value=$('#ed-filter').value='';
   try{
     data=await api('catalog');
     refreshOptions(data.categories||Object.entries(builtinCategories).map(([id,name])=>({id,name})));
     const ids=new Set(data.products.flatMap(p=>p.items.map(i=>i.itemId)));
     $('#ed-suggest').replaceChildren(...Array.from(ids,id=>new Option(id,id)));
     edit(data.products[0]);
   }catch(e){status(e.message)}
 };
 $('#ed-find').oninput=$('#ed-filter').onchange=()=>{if(data)render()};
 form.oninput=()=>{dirty=true;deleteState()};
 field('mode').onchange=()=>{if(field('mode').value==='respawn')field('category').value='sets';update();deleteState()};
 field('category').onchange=()=>{if(field('category').value!=='sets'&&field('mode').value==='respawn')field('mode').value='item';update();deleteState()};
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
   }catch(err){status(err.message)}finally{busy=false;form.inert=false;refreshSelection();deleteState()}
 };
 $('#ed-close').onclick=()=>{if(safe())dlg.close()};
 dlg.oncancel=e=>{if(!safe())e.preventDefault()};
 dlg.onclose=()=>{dirty=false;data=null;selected.clear();visibleProducts=[];list.replaceChildren();form.reset();refreshSelection();showDeleteForm(false,false)};
 $('#admin-panel').addEventListener('close',()=>dlg.close());
})();
