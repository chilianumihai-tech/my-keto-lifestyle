import {fmt,normalize} from './domain.js';
import {fromCatalog,manualItem,blankNutrition,localDate} from './meals.js';
import {LOCATIONS,FOOD_STATES,DATE_TYPES,buildLot,suggestedDeadline,lotStatus,lotBlock,sortLots,portions,makeLotItem,roundG} from './inventory.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=s=>s?s.split('-').reverse().join('.'):'Nespecificat';
const choices=(dict,selected)=>Object.entries(dict).map(([k,v])=>`<option value="${esc(k)}"${k===selected?' selected':''}>${esc(v)}</option>`).join('');
const fresh=()=>({kind:'recipe',source:'',query:'',name:'',quantity:'',portion:'',state:'',location:'fridge',stored:localDate(),prepared:'',dateType:'none',due:'',notes:'',reason:'',values:{},ack:false});
const inputNum=(v)=>v===''?null:Number(v);
const provenance={estimated:'Estimare catalog',verified:'Verificat în catalog',label_entered:'Etichetă introdusă',missing:'Date nutriționale lipsă'};
export function createInventoryUI({getState,rerender,notify,run,save,addToMeal,openAssistant,openShoppingPlan=()=>{},openShoppingRule=()=>{},afterReceipt=()=>{}}){
 let tab='stock',filters={query:'',location:'',state:'',showEmpty:false},form=null,mode='',lotId='';
 const $=s=>document.querySelector(s),catalog=()=>getState().catalog,lots=()=>getState().runtime.inventory_lots??[],byId=id=>lots().find(l=>l.id===id);
 function reset(){tab='stock';form=null;mode='';lotId='';filters={query:'',location:'',state:'',showEmpty:false};}
 function visible(){return sortLots(lots().filter(l=>(filters.showEmpty||l.quantity_remaining_g>0)&&(!filters.location||l.location===filters.location)&&(!filters.state||l.food_state===filters.state)&&normalize(l.item.name+' '+(l.item.source_id??'')).includes(normalize(filters.query.trim()))));}
 function catalogRows(){const c=catalog();if(!c)return [];const rows=form.kind==='recipe'?c.recipes:form.kind==='ingredient'?c.ingredients:form.kind==='product'?c.products:[];return rows.filter(x=>normalize(x.name+' '+x.id).includes(normalize(form.query.trim())));}
 function sourceOptions(){return '<option value="">Alege...</option>'+catalogRows().map(x=>`<option value="${esc(x.id)}"${form.source===x.id?' selected':''}>${esc(x.id+' · '+x.name)}</option>`).join('');}
 function recipeDefaults(id,template){
 const r=catalog()?.recipes.find(x=>x.id===id);if(!r)throw Error('Rețeta nu există.');
 form.kind='recipe';form.source=id;form.portion=template?.unit==='ml'?'':template?.portion_quantity??r.portion_g??'';form.location=template?.location??'fridge';
 form.state=id==='B01'||/\bcrud\b/i.test(template?.notes??'')?'raw':id==='G31'?'ready':template&&/gătit/i.test(template.notes??'')?'cooked':'';
 // Real weighed quantity always remains blank; a planning proposal never becomes stock automatically.
 if(template?.notes)form.notes=template.notes.slice(0,1000);
 if(template?.recipe_id==='G28'){form.kind='manual';form.source='';form.name='Pulpă de vinete (fără maioneză)';form.state='';}
 if(template?.unit==='ml')form.notes+='; cântărește masa porției, nu converti ml în g automat.';
 }
 function openRecipe(id,template=null){
 form=fresh();mode='create';lotId='';recipeDefaults(id,template);tab='stock';location.hash='inventory';rerender();$('#lot-form')?.scrollIntoView({block:'start'});
 }
 function openShopping(row){
 if(row.received_lot_id)throw Error('Poziția a fost deja recepționată.');form={...fresh(),kind:row.kind,source:row.source_id??'',name:row.name,receipt:{id:row.id,expected:row.version},receiptAck:false};mode='create';lotId='';tab='stock';location.hash='inventory';rerender();$('#lot-form')?.scrollIntoView({block:'start'});
 }
 function newForm(){mode='create';lotId='';form=fresh();tab='stock';rerender();$('#lot-form')?.scrollIntoView({block:'start'});}
 function sourceHTML(){
 if(form.kind==='manual')return `<div class="field"><label for="lot-name">Denumire aliment</label><input id="lot-name" ${form.receipt?'readonly':''} maxlength="160" type="text" value="${esc(form.name)}" placeholder="Ex. Cașcaval, măsline"></div><details><summary>Valori etichetă per 100 g (opțional)</summary><p class="muted">Carbohidrați disponibili conform etichetei UE; fibrele separat. Lasă necunoscutul gol.</p><div class="manual-nutrients">${[['kcal','Energie (kcal)'],['protein_g','Proteine (g)'],['fat_g','Grăsimi (g)'],['net_carbs_g','Carbohidrați UE (g)'],['fiber_g','Fibre (g)']].map(([k,t])=>`<div class="field"><label for="lot-n-${k}">${t}</label><input id="lot-n-${k}" data-lot-nutrient="${k}" type="number" inputmode="decimal" min="0" step="any" value="${esc(form.values[k]??'')}" placeholder="Necunoscut"></div>`).join('')}</div></details>`;
 return `<div class="field"><label for="lot-query">Caută în catalog</label><input id="lot-query" ${form.receipt?'disabled':''} type="search" value="${esc(form.query)}" placeholder="Ex. G01, ton, unt"></div><div class="field"><label for="lot-source">Aliment / rețetă</label><select id="lot-source" ${form.receipt?'disabled':''}>${sourceOptions()}</select></div><p id="lot-source-note" class="muted">${esc(sourceNote())}</p>`;
 }
 function sourceNote(){if(!form.source)return '';const c=catalog(),r=c?.recipes.find(x=>x.id===form.source),t=c?.meal_prep_templates.find(x=>x.recipe_id===form.source);if(form.kind==='recipe'&&r)return [r.yield_g?`Randament standard estimat: ${fmt(r.yield_g)} g.`:'Fișă fără randament standard.',t?.target_portions!=null&&t?.portion_quantity!=null?`Plan catalog: ${t.target_portions} × ${t.portion_quantity} ${t.unit} (propunere).`:'','Cântărește lotul real.'].join(' ');if(form.kind==='product')return 'Eticheta exactă a produsului nu este confirmată; folosește aliment manual pentru a introduce valori.';return 'Coeficient nutrițional generic, estimat.';}
 function deadlineFields(){
 const suggest=mode==='create'&&form.kind==='recipe'?suggestedDeadline(catalog(),form.source,form.state,form.location,form.stored,form.prepared):null;
 return `<div class="field"><label for="lot-dateType">Tip de termen</label><select id="lot-dateType">${choices(DATE_TYPES,form.dateType)}</select></div>
 <div class="field" id="lot-due-wrap" ${form.dateType==='none'?'hidden':''}><label for="lot-due">Data de pe etichetă / termenul orientativ</label><input id="lot-due" type="date" value="${esc(form.due)}"></div>
 <div id="lot-suggestion">${suggest?`<div class="hint">${esc(suggest.explanation)} <strong>${date(suggest.date)}</strong><div><button class="secondary" data-inv-action="suggest">Folosește ca termen orientativ</button></div></div>`:''}</div>`;
 }
 function formHTML(){
 if(!form)return '';
 const l=byId(lotId);
 let body='';
 if(mode==='create'){
 body=`${form.receipt?'<div class="hint">Recepție din lista de cumpărături. Introdu masa reală cântărită, nu cantitatea planificată. Salvarea închide întreaga poziție și creează un singur lot. Pentru o recepție parțială, ajustează poziția sau adaugă separat diferența.</div>':''}<div class="field"><label for="lot-kind">Sursă aliment</label><select id="lot-kind" ${form.receipt?'disabled':''}>${choices({recipe:'Rețetă din catalog',ingredient:'Ingredient din catalog',product:'Produs din catalog',manual:'Aliment manual / etichetă'},form.kind)}</select></div><div id="lot-source-fields">${sourceHTML()}</div>
 <div class="inv-fields"><div class="field"><label for="lot-quantity">Cantitate reală cântărită (g)</label><input id="lot-quantity" type="number" inputmode="decimal" min=".01" max="100000" step="any" value="${esc(form.quantity)}" placeholder="Cântărește lotul"></div><div class="field"><label for="lot-portion">Gramaj/porție (g, opțional)</label><input id="lot-portion" type="number" inputmode="decimal" min=".01" max="100000" step="any" value="${esc(form.portion)}" placeholder="Ex. 200"></div>
 <div class="field"><label for="lot-state">Stare aliment</label><select id="lot-state"><option value="">Alege starea reală</option>${choices(FOOD_STATES,form.state)}</select></div><div class="field"><label for="lot-location">Loc de păstrare</label><select id="lot-location">${choices(LOCATIONS,form.location)}</select></div><div class="field"><label for="lot-stored">Data intrării în stoc</label><input id="lot-stored" type="date" max="${localDate()}" value="${esc(form.stored)}"></div><div class="field"><label for="lot-prepared">Data preparării (opțional)</label><input id="lot-prepared" type="date" max="${localDate()}" value="${esc(form.prepared)}"></div></div>${deadlineFields()}<div class="field"><label for="lot-notes">Note (ambalaj, etichetă, condiții)</label><textarea id="lot-notes" rows="3" maxlength="1000">${esc(form.notes)}</textarea></div>${form.receipt?`<label class="checkline"><input type="checkbox" id="lot-receiptAck" ${form.receiptAck?'checked':''}> Confirm închiderea poziției și cantitatea reală a lotului.</label>`:''}`;
 }else if(l&&mode==='adjust'){
 body=`<p>Stoc înregistrat: <strong>${fmt(l.quantity_remaining_g,2)} g</strong>. Introdu cantitatea rămasă efectivă, inclusiv 0 dacă lotul s-a terminat.</p><div class="field"><label for="lot-quantity">Cantitate rămasă reală (g)</label><input id="lot-quantity" type="number" min="0" max="100000" step="any" value="${esc(form.quantity)}"></div><div class="field"><label for="lot-reason">Motiv (ex. aruncat, cântărire corectată)</label><input type="text" id="lot-reason" maxlength="500" value="${esc(form.reason)}"></div><p class="muted">Corecția de stoc nu înregistrează o masă în jurnal.</p>`;
 }else if(l&&mode==='move'){
 body=`<p>Muți întregul rest de <strong>${fmt(l.quantity_remaining_g,2)} g</strong> din ${LOCATIONS[l.location].toLowerCase()}. Termenele nu se prelungesc automat.</p><div class="field"><label for="lot-location">Loc nou</label><select id="lot-location">${choices(LOCATIONS,form.location)}</select></div><div class="field"><label for="lot-stored">Data mutării</label><input id="lot-stored" type="date" max="${localDate()}" value="${esc(form.stored)}"></div>${deadlineFields()}<div class="field"><label for="lot-reason">Condiții / motiv (inclusiv decongelare dacă este cazul)</label><input type="text" maxlength="500" id="lot-reason" value="${esc(form.reason)}"></div><p class="hint">Pentru decongelare și păstrarea ulterioară verifică instrucțiunile reale. La ieșirea din congelator introdu explicit termenul de utilizare; nu presupune o durată nouă completă.</p>`;
 }else if(l&&mode==='details'){
 body=`<div class="field"><label for="lot-portion">Gramaj/porție (g, opțional)</label><input id="lot-portion" type="number" min=".01" max="100000" step="any" value="${esc(form.portion)}"></div>${deadlineFields()}<div class="field"><label for="lot-notes">Note</label><textarea id="lot-notes" rows="3" maxlength="1000">${esc(form.notes)}</textarea></div><div class="field"><label for="lot-reason">Motiv corecție (necesar pentru modificarea unui termen de siguranță)</label><input type="text" id="lot-reason" maxlength="500" value="${esc(form.reason)}"></div>`;
 }else if(l&&mode==='consume'){
 body=`<p>Disponibil: <strong>${fmt(l.quantity_remaining_g,2)} g</strong>. Nu se scade încă nimic din inventar.</p><div class="field"><label for="lot-quantity">Cantitate pentru masa de astăzi (g)</label><input id="lot-quantity" type="number" min=".01" max="${l.quantity_remaining_g}" step="any" value="${esc(form.quantity)}"></div><label class="checkline"><input id="lot-ack" type="checkbox" ${form.ack?'checked':''}> Am verificat eticheta, condițiile de păstrare și faptul că produsul este potrivit pentru consum.</label><p class="muted">Cantitatea va fi scăzută doar la salvarea în jurnal; combinațiile nu rezervă stoc.</p>`;
 }else return '';
 return `<section class="panel inv-form" id="lot-form"><div class="meal-heading"><h2>${({create:'Înregistrează lot',adjust:'Corectează cantitatea',move:'Mută lotul',details:'Detalii lot',consume:'Adaugă din lot la masă'})[mode]}${l?' · '+esc(l.item.name):''}</h2><button class="secondary" data-inv-action="cancel">Anulează</button></div>${body}<div class="actions"><button class="primary" data-inv-action="save">${mode==='consume'?'Adaugă la constructor':'Salvează local'}</button></div></section>`;
 }
 function card(l){
 const status=lotStatus(l),p=portions(l),blocked=lotBlock(l);
 return `<article class="panel inv-lot"><div class="meal-heading"><div><h3>${esc(l.item.name)}</h3><small>${LOCATIONS[l.location]} · ${FOOD_STATES[l.food_state]}</small></div><span class="tag inv-status ${status.code}">${status.label}</span></div><div class="inv-amount"><strong>${fmt(l.quantity_remaining_g,2)} <small>g</small></strong>${p?`<span>${p.full} ${p.full===1?'porție':'porții'} × ${fmt(l.portion_g,2)} g${p.remainder?' + '+fmt(p.remainder,2)+' g':''}</span>`:'<span>Porție nestabilită</span>'}</div><div class="inv-meta"><span>Intrat: ${date(l.stored_on)}</span><span>${l.prepared_on?'Preparat: '+date(l.prepared_on):''}</span><span>${esc(DATE_TYPES[l.date_type])}: ${date(l.due_date)}</span><span>${esc(provenance[l.item.provenance])}</span></div>${l.notes?`<p class="muted inv-notes">${esc(l.notes)}</p>`:''}
 <div class="actions"><button class="primary" data-inv-action="consume" data-id="${esc(l.id)}" ${blocked?'disabled':''}>Adaugă la masă</button><button class="secondary" data-inv-action="adjust" data-id="${esc(l.id)}">Corectează</button><button class="secondary" data-inv-action="move" data-id="${esc(l.id)}" ${!l.quantity_remaining_g?'disabled':''}>Mută</button><button class="text-btn" data-inv-action="details" data-id="${esc(l.id)}">Detalii</button>${l.item.kind!=='recipe'?`<button class="text-btn" data-inv-action="shopping-rule" data-id="${esc(l.id)}">Prag stoc</button>`:''}</div>
 ${blocked&&l.quantity_remaining_g>0?`<small class="muted">${esc(blocked)}</small>`:''}<details class="inv-history"><summary>Istoric (${l.events.length})</summary><ul>${[...l.events].reverse().map(e=>`<li><span>${esc(new Date(e.at).toLocaleString('ro-RO'))} · ${esc(e.reason)}</span><strong>${e.delta_g>0?'+':''}${fmt(e.delta_g,2)} g → ${fmt(e.after_g,2)} g</strong></li>`).join('')}</ul></details></article>`;
 }
 function cards(){
 const list=visible();return `<div class="inv-list-header"><p class="muted">${list.length} loturi · ordonare după termen (FEFO)</p>${list.some(l=>l.quantity_remaining_g>0)?'<button class="secondary" data-inv-action="assistant">✦ Ce pot găti din stocul afișat?</button>':''}</div>${list.length?`<div class="grid data-grid">${list.map(card).join('')}</div>`:'<section class="panel empty"><h2>Niciun lot găsit</h2><p>Înregistrează cantități reale sau schimbă filtrele.</p></section>'}`;
 }
 function stock(){
 const active=lots().filter(l=>l.quantity_remaining_g>0);
 const alerts=active.filter(l=>['past','soon','unknown'].includes(lotStatus(l).code)).length;
 return `<section class="grid stats inv-stats">${Object.entries(LOCATIONS).map(([k,t])=>{const a=active.filter(l=>l.location===k);return `<article class="tile"><small>${t}</small><div class="stat">${fmt(a.reduce((s,l)=>s+l.quantity_remaining_g,0)/1000,2)} kg</div><p>${a.length} loturi</p></article>`;}).join('')}<article class="tile"><small>De verificat</small><div class="stat">${alerts}</div><p>Termene apropiate, depășite sau lipsă</p></article></section>
 ${formHTML()}<div class="filterbox"><div class="field"><label for="inv-query">Caută în inventar</label><input id="inv-query" type="search" placeholder="Ex. conopidă, pui, cașcaval" value="${esc(filters.query)}"></div><div class="inv-fields"><div class="field"><label for="inv-filter-location">Loc</label><select id="inv-filter-location"><option value="">Toate</option>${choices(LOCATIONS,filters.location)}</select></div><div class="field"><label for="inv-filter-state">Stare</label><select id="inv-filter-state"><option value="">Toate</option>${choices(FOOD_STATES,filters.state)}</select></div></div><label class="checkline"><input type="checkbox" id="inv-empty" ${filters.showEmpty?'checked':''}> Afișează și loturile epuizate</label></div><div id="inv-results">${cards()}</div><div class="hint">Termenele sunt un instrument de organizare, nu o dovadă de siguranță. Respectă eticheta, temperatura și condițiile reale de păstrare; pentru produse perisabile, frigider ≤ 4°C, congelator ≤ −18°C. <a class="text-btn" href="https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts" target="_blank" rel="noopener noreferrer">Ghid păstrare ↗</a></div>`;
 }
 function prep(){
 const c=catalog(),templates=c?.meal_prep_templates??[];
 return `<section class="panel"><h2>Plan de pregătire</h2><p>Propunerile catalogului nu sunt stoc real. Cântărește fiecare tranșă și înregistrează doar ce ai preparat sau cumpărat efectiv. Porțiile rămân ajustabile.</p></section>${templates.length?`<div class="grid data-grid prep-grid">${templates.map(t=>{const r=c.recipes.find(x=>x.id===t.recipe_id);const amount=lots().filter(l=>l.item.kind==='recipe'&&l.item.source_id===t.recipe_id&&l.location===t.location).reduce((s,l)=>s+l.quantity_remaining_g,0);return `<article class="panel prep-card"><div class="code">${esc(t.recipe_id)}</div><h3>${esc(r?.name??t.recipe_id)}</h3><div class="prep-amount">${t.target_portions==null||t.portion_quantity==null?'Cantitate la alegere':fmt(t.target_portions)+' × '+fmt(t.portion_quantity)+' '+esc(t.unit)} <small>țintă propusă</small></div><p>${LOCATIONS[t.location]??esc(t.location)} · ${esc(t.notes)}</p><p class="muted">${t.recipe_id==='G28'?'Pulpa simplă se înregistrează separat, ca aliment manual.':`Stoc în locul propus: ${fmt(amount,2)} g (include toate stările și termenele; verifică loturile)`}</p><div class="actions"><button class="primary" data-inv-action="template" data-id="${esc(t.recipe_id)}">Înregistrează lot real</button><a class="secondary" href="#recipe/${encodeURIComponent(t.recipe_id)}">Vezi fișa</a>${t.unit==='g'&&t.target_portions>0&&t.portion_quantity>0&&t.recipe_id!=='G28'?`<button class="secondary" data-inv-action="shopping-plan" data-id="${esc(t.recipe_id)}">Plan cumpărături</button>`:''}</div></article>`;}).join('')}</div>`:'<section class="panel empty"><h2>Importă catalogul pentru propuneri</h2><p>Poți înregistra totuși alimente manuale.</p></section>'}`;
 }
 function page(){return `<div class="page-title"><h1>Meal Prep & inventar</h1><p>Porții, loturi și cantități reale, păstrate local.</p><div class="actions inv-top"><button class="primary" data-inv-action="new">+ Înregistrează lot</button></div></div><div class="meal-tabs inv-tabs" role="group" aria-label="Secțiuni inventar">${[['stock','Stocuri'],['prep','Plan Meal Prep']].map(([k,t])=>`<button class="${tab===k?'active':''}" aria-pressed="${tab===k}" data-inv-action="tab" data-tab="${k}">${t}</button>`).join('')}</div>${tab==='stock'?stock():prep()}`;}
 function refreshCards(){const e=$('#inv-results');if(e)e.innerHTML=cards();}
 function handleInput(el){
 if(el.dataset.lotNutrient&&form){form.values[el.dataset.lotNutrient]=el.value;return;}
 if(el.id==='inv-query'){filters.query=el.value;refreshCards();return;}
 if(!form)return;
 const key=el.id.startsWith('lot-')?el.id.slice(4):'';if(['name','quantity','portion','state','location','stored','prepared','dateType','due','notes','reason'].includes(key))form[key]=el.value;
 if(key==='ack')form.ack=el.checked;
 if(key==='receiptAck')form.receiptAck=el.checked;
 if(key==='query'){form.query=el.value;if(!catalogRows().some(x=>x.id===form.source))form.source='';$('#lot-source').innerHTML=sourceOptions();$('#lot-source-note').textContent=sourceNote();}
 }
 function handleChange(el){
 if(el.id==='inv-filter-location'){filters.location=el.value;refreshCards();}
 else if(el.id==='inv-filter-state'){filters.state=el.value;refreshCards();}
 else if(el.id==='inv-empty'){filters.showEmpty=el.checked;refreshCards();}
 else if(form&&el.id==='lot-kind'){form.kind=el.value;form.source='';form.query='';form.values={};rerender();}
 else if(form&&el.id==='lot-source'){form.source=el.value;if(form.kind==='recipe'&&form.source){const r=catalog()?.recipes.find(x=>x.id===form.source);if(r?.portion_g)form.portion=r.portion_g;}form.dateType='none';form.due='';rerender();}
 else if(form&&['lot-location','lot-state','lot-stored','lot-prepared','lot-dateType'].includes(el.id)){handleInput(el);if(el.id==='lot-dateType'&&form.dateType==='none')form.due='';rerender();}
 else handleInput(el);
 }
 function handleClick(b){
 const a=b.dataset.invAction,id=b.dataset.id;
 if(a==='new'){newForm();return;}
 if(a==='tab'){tab=b.dataset.tab;rerender();return;}
 if(a==='cancel'){form=null;mode='';lotId='';rerender();return;}
 if(a==='shopping-rule'){const l=byId(id);if(l)openShoppingRule(l);return;}
 if(a==='shopping-plan'){const t=catalog()?.meal_prep_templates.find(x=>x.recipe_id===id);if(t&&t.unit==='g'&&t.target_portions>0&&t.portion_quantity>0&&id!=='G28')openShoppingPlan(id,t.target_portions*t.portion_quantity,'target');return;}
 if(a==='template'){const t=catalog()?.meal_prep_templates.find(x=>x.recipe_id===id);if(t)openRecipe(id,t);return;}
 if(a==='assistant'){const v=visible().filter(l=>l.quantity_remaining_g>0);if(v.length)openAssistant(structuredClone(v));return;}
 if(a==='suggest'){const s=suggestedDeadline(catalog(),form.source,form.state,form.location,form.stored,form.prepared);if(s){form.dateType=s.type;form.due=s.date;rerender();}return;}
 if(['adjust','move','details','consume'].includes(a)){
 const l=byId(id);if(!l)return;mode=a;lotId=id;form={...fresh(),quantity:a==='consume'?Math.min(l.portion_g??100,l.quantity_remaining_g):l.quantity_remaining_g,portion:l.portion_g??'',location:l.location,stored:localDate(),dateType:l.date_type,due:l.due_date??'',notes:l.notes,expected:l.events.at(-1).id};tab='stock';rerender();$('#lot-form')?.scrollIntoView({block:'start'});return;
 }
 if(a==='save'&&form)run(async()=>{
 const f=structuredClone(form),m=mode,l=byId(lotId),deadline={date_type:f.dateType,due_date:f.dateType==='none'?null:f.due};
 if(m==='consume'){if(!f.ack)throw Error('Confirmă că ai verificat alimentul și condițiile de păstrare.');if(!l)throw Error('Lot inexistent.');const item=makeLotItem(l,Number(f.quantity));addToMeal(item);form=null;mode='';lotId='';return;}
 let op;
 if(m==='create'){
 if(f.receipt&&!f.receiptAck)throw Error('Confirmă recepția și închiderea poziției.');
 if(!f.quantity)throw Error('Introdu cantitatea reală cântărită.');
 const quantity=Number(f.quantity);let item;
 if(f.kind==='manual'){item=manualItem(f.name,roundG(quantity),Object.fromEntries(Object.entries(f.values).map(([k,v])=>[k,inputNum(v)])));}
 else{if(!f.source)throw Error('Alege alimentul din catalog.');item=fromCatalog(catalog(),f.kind,f.source);if(f.kind==='recipe'&&f.state==='raw')Object.assign(item,{per_100g:blankNutrition(),provenance:'missing'});}
 op={type:'create',lot:buildLot({item,quantity_g:quantity,portion_g:inputNum(f.portion),food_state:f.state,location:f.location,stored_on:f.stored,prepared_on:f.prepared||null,notes:f.notes,...deadline})};if(f.receipt)op.receipt=f.receipt;
 }else if(m==='adjust'){if(f.quantity==='')throw Error('Introdu cantitatea rămasă.');op={type:m,id:lotId,quantity:Number(f.quantity),reason:f.reason,expected:f.expected};}
 else if(m==='move')op={type:m,id:lotId,location:f.location,date:f.stored,reason:f.reason,expected:f.expected,...deadline};
 else if(m==='details')op={type:m,id:lotId,portion_g:inputNum(f.portion),notes:f.notes,reason:f.reason,expected:f.expected,...deadline};
 else return;
 await save(op);form=null;mode='';lotId='';if(op.receipt){afterReceipt();notify('Lot recepționat și poziție bifată.');}else{notify('Inventarul a fost actualizat local.');rerender();}
 });
 }
 return {page,handleInput,handleChange,handleClick,openRecipe,openShopping,reset};
}
