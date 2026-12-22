import {roundG} from './inventory.js';
import {fmt,normalize} from './domain.js';
import {MEAL_TYPES,MEAL_NUTRIENTS,fromCatalog,manualItem,validateItem,summarize,buildMeal,localDate,localTime} from './meals.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={kcal:'Energie',protein_g:'Proteine',fat_g:'Grăsimi',carbs_total_g:'Carbohidrați totali',fiber_g:'Fibre',net_carbs_g:'Carbohidrați neți'};
const ordered=['kcal','net_carbs_g','protein_g','fat_g','fiber_g','carbs_total_g'];
const provenance={missing:'Date lipsă',estimated:'Estimare catalog',verified:'Date verificate în catalog',label_entered:'Etichetă introdusă manual'};
const blankDraft=()=>({name:'',type:MEAL_TYPES[0],date:localDate(),time:localTime(),items:[]});
const freshEditor=()=>({kind:'recipe',query:'',id:'',grams:100,name:'',values:{},index:null});
const unit=k=>k==='kcal'?' kcal':' g';
function totalsHTML(items){
 if(!items.length)return '<p class="muted">Adaugă componente pentru a calcula totalul.</p>';
 const s=summarize(items);
 return `<div class="meal-weight">${fmt(s.grams)} g în total · ${s.count} componente</div>
 <div class="macro-grid">${ordered.map(k=>{const t=s.totals[k],missing=t.missing,known=missing<s.count;return `<div class="macro ${k==='net_carbs_g'?'emphasis':''}"><small>${names[k]}</small><strong>${known?fmt(t.known,k==='kcal'?0:1)+unit(k):'—'}</strong>${missing?`<small class="partial-label">${known?'Subtotal cunoscut':'Necunoscut'} · ${missing} lipsă</small>`:''}</div>`}).join('')}</div>
 ${s.complete?'<p class="muted meal-caption">Valori calculate din sursele selectate; pot fi estimări.</p>':'<div class="hint"><strong>Calcul incomplet.</strong> Valorile lipsă nu sunt zero. Subtotalurile cunoscute nu reprezintă totalul mesei.</div>'}`;
}
function smallSummary(items){
 const s=summarize(items);
 return ['kcal','net_carbs_g','protein_g','fat_g'].map(k=>{const t=s.totals[k];return `<span>${t.missing===s.count?'—':fmt(t.known,k==='kcal'?0:1)+unit(k)+(t.missing?'*':'')}${k==='net_carbs_g'?' neți':k==='protein_g'?' proteine':k==='fat_g'?' grăsimi':''}</span>`;}).join(' · ')+(s.complete?'':' <span class="muted">· Date incomplete</span>');
}
export function createMealUI({getState,rerender,notify,run,save,confirm,openAssistant=()=>{}}){
 let draft=blankDraft(),editor=freshEditor(),tab='builder',journalDate=localDate(),editing=null,editorOpen=true;
 const $=s=>document.querySelector(s);
 function resetDraft(){draft=blankDraft();editor=freshEditor();editing=null;editorOpen=true;}
 function rows(){
 const c=getState().catalog;if(!c)return [];
 const r=editor.kind==='recipe'?c.recipes:editor.kind==='ingredient'?c.ingredients:editor.kind==='product'?c.products:[];
 const query=normalize(editor.query.trim());
 return r.filter(x=>normalize(x.id+' '+x.name+' '+(x.category??'')).includes(query));
 }
 function options(){
 const list=rows();return '<option value="">Alege componenta...</option>'+list.map(x=>`<option value="${esc(x.id)}" ${editor.id===x.id?'selected':''}>${esc(x.id+' · '+x.name+(editor.kind==='recipe'&&!getState().catalog.recipe_nutrition.some(n=>n.recipe_id===x.id)?' (date lipsă)':''))}</option>`).join('');
 }
 function loadSelection(id){
 editor.id=id;
 if(id){const item=fromCatalog(getState().catalog,editor.kind,id);editor.grams=item.grams;}
 }
 function editorDetails(){
 if(editor.kind==='manual')return `<div class="field"><label for="meal-manual-name">Denumire aliment / preparat</label><input type="text" id="meal-manual-name" maxlength="160" value="${esc(editor.name)}" placeholder="Ex. Brânză de vaci 9%"></div>
 <p class="muted">Introdu valorile de pe eticheta exactă, per 100 g. Lasă necompletat ce nu cunoști. Pentru etichetele UE, carbohidrații declarați sunt cei disponibili; fibrele sunt separate.</p><div class="manual-nutrients">${['kcal','protein_g','fat_g','net_carbs_g','fiber_g'].map(k=>`<div class="field"><label for="meal-n-${k}">${k==='net_carbs_g'?'Carbohidrați (UE)':names[k]} (${k==='kcal'?'kcal':'g'})</label><input id="meal-n-${k}" data-meal-nutrient="${k}" type="number" inputmode="decimal" min="0" max="${k==='kcal'?10000:1000}" step="any" placeholder="Necunoscut" value="${esc(editor.values[k]??'')}"></div>`).join('')}</div>`;
 const item=editor.snapshot&&editor.snapshot.kind===editor.kind&&editor.snapshot.source_id===editor.id?editor.snapshot:editor.id?fromCatalog(getState().catalog,editor.kind,editor.id):null;
 return `<div class="field"><label for="meal-query">Caută după nume sau cod</label><input type="search" id="meal-query" value="${esc(editor.query)}" placeholder="Ex. conopidă, G01, ton"></div><div class="field"><label for="meal-source">Componentă</label><select id="meal-source">${options()}</select></div>
 <div id="meal-source-info">${item?sourceInfo(item):''}</div>`;
 }
 function sourceInfo(item){return `<p class="muted">${esc(provenance[item.provenance])}${item.per_100g.kcal!==null?' · '+fmt(item.per_100g.kcal,1)+' kcal / 100 g':''}</p>${item.provenance==='missing'?'<button class="text-btn" data-meal-action="use-label">Introdu valorile de pe etichetă →</button>':''}`;}
 function editorHTML(){
 if(!editorOpen)return '<div class="actions"><button class="secondary" data-meal-action="open-editor">+ Adaugă componentă</button><a class="secondary" href="#inventory">+ Din inventar</a></div>';
 if(editor.kind==='lot')return `<section class="component-editor" id="meal-editor"><h3>Modifică gramajul din lot</h3><p>${esc(editor.snapshot.name)} · stoc asociat. Pentru a înlocui lotul, elimină componenta și selectează alt lot.</p><div class="field"><label for="meal-grams">Cantitate (g)</label><input id="meal-grams" type="number" min=".01" step=".01" inputmode="decimal" value="${esc(editor.grams)}"></div><div class="actions"><button class="primary" data-meal-action="add">Aplică schimbarea</button><button class="secondary" data-meal-action="cancel-editor">Anulează</button></div></section>`;
 return `<section class="component-editor" id="meal-editor"><h3>${editor.index===null?'Adaugă componentă':'Modifică / înlocuiește componenta'}</h3><div class="field"><label for="meal-kind">Sursă</label><select id="meal-kind">${[['recipe','Rețetă din catalog'],['ingredient','Ingredient din catalog'],['product','Produs din catalog'],['manual','Aliment / etichetă manuală']].map(([k,l])=>`<option value="${k}" ${editor.kind===k?'selected':''}>${l}</option>`).join('')}</select></div>
 <div class="meal-editor-fields" id="meal-source-fields">${editorDetails()}</div><div class="field"><label for="meal-grams">Cantitate consumată / planificată (g)</label><input type="number" min="0.01" max="100000" step="any" inputmode="decimal" id="meal-grams" value="${esc(editor.grams)}"></div>
 <div class="actions"><button class="primary" data-meal-action="add">${editor.index===null?'Adaugă la masă':'Aplică schimbarea'}</button><button class="secondary" data-meal-action="cancel-editor">Anulează</button><a class="text-btn" href="#inventory">Din inventar →</a></div></section>`;
 }
 function combos(){
 const a=getState().catalog?.meal_combinations??[];
 if(!a.length)return '';
 return `<details class="panel meal-combos"><summary>Combinații din catalog (${a.length})</summary><p class="muted">Gramajele de pornire sunt orientative și editabile; nu sunt recomandări alimentare.</p><div class="meal-combo-list">${a.map(m=>`<button class="secondary" data-meal-action="combo" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div></details>`;
 }
 function builder(){
 return `<div class="two-col meal-main"><div class="stack"><section class="panel"><div class="meal-heading"><h2>${editing?'Editează masa':'Construiește masa'}</h2><button class="text-btn" data-meal-action="reset">Masă nouă</button></div><div class="field"><label for="meal-name">Denumire (opțional)</label><input id="meal-name" type="text" maxlength="160" value="${esc(draft.name)}" placeholder="Ex. Brânză, macrou și varză murată"></div>
 <div class="field"><label for="meal-type">Tip de masă</label><select id="meal-type">${MEAL_TYPES.map(t=>`<option ${t===draft.type?'selected':''}>${t}</option>`).join('')}</select></div>
 <div class="meal-components">${draft.items.length?draft.items.map((r,i)=>`<article class="meal-item"><div class="meal-item-top"><div><h3>${esc(r.name)}</h3><small>${esc(provenance[r.provenance])} · ${fmt(r.grams,2)} g${r.lot_id?' · din inventar':''}</small></div><button class="secondary meal-edit" data-meal-action="edit-item" data-index="${i}">Schimbă</button></div><p class="meal-mini">${smallSummary([r])}</p><button class="text-btn meal-remove" data-meal-action="remove-item" data-index="${i}">Elimină</button></article>`).join(''):'<p class="hint">Alege rețete, ingrediente sau alimente după etichetă, în orice combinație.</p>'}</div>
 ${editorHTML()}</section>${combos()}</div><div class="stack"><section class="panel meal-total"><h2>Totalul mesei</h2><div id="meal-totals">${totalsHTML(draft.items)}</div>${draft.items.length?'<div class="actions"><button class="secondary" data-meal-action="assistant-draft">✦ Analizează masa cu ChatGPT</button></div>':''}</section>
 <section class="panel"><h2>Salvează</h2><p class="muted">Combinația salvată poate fi refolosită. Jurnalul păstrează gramajele și valorile de la momentul salvării. Componentele din lot se scad din inventar doar la salvarea mesei de astăzi. Combinațiile salvate nu rezervă loturi. Masa în lucru nu se păstrează după închiderea sau reîncărcarea aplicației.</p><div class="meal-datetime"><div class="field"><label for="meal-date">Data mesei</label><input id="meal-date" type="date" value="${esc(draft.date)}"></div><div class="field"><label for="meal-time">Ora</label><input id="meal-time" type="time" value="${esc(draft.time)}"></div></div>
 <div class="actions meal-save"><button class="primary" data-meal-action="save-log" ${!draft.items.length?'disabled':''}>${editing?.key==='meal_log'?'Salvează modificările':'Salvează în jurnal'}</button><button class="secondary" data-meal-action="save-template" ${!draft.items.length?'disabled':''}>${editing?.key==='meal_templates'?'Actualizează combinația':'Salvează combinația'}</button></div></section></div></div>`;
 }
 function savedCard(m,key){
 return `<article class="panel meal-saved"><div class="meal-heading"><div><h3>${esc(m.name)}</h3><small>${esc(m.type)}${key==='meal_log'?' · '+esc(m.local_time):''}</small></div><span class="tag neutral">${m.items.length} comp.</span></div><ul>${m.items.map(r=>`<li>${esc(r.name)} <strong>${fmt(r.grams)} g</strong></li>`).join('')}</ul><p class="meal-mini">${smallSummary(m.items)}</p><div class="actions"><button class="primary" data-meal-action="reuse" data-key="${key}" data-id="${esc(m.id)}">Refolosește</button><button class="secondary" data-meal-action="edit-saved" data-key="${key}" data-id="${esc(m.id)}">Editează</button><button class="secondary" data-meal-action="assistant-saved" data-key="${key}" data-id="${esc(m.id)}">✦ ChatGPT</button><button class="text-btn meal-remove" data-meal-action="delete-saved" data-key="${key}" data-id="${esc(m.id)}">Șterge</button></div></article>`;
 }
 function journal(){
 const all=getState().runtime.meal_log??[],list=all.filter(m=>m.local_date===journalDate).sort((a,b)=>a.local_time.localeCompare(b.local_time));
 return `<div class="two-col"><div class="stack"><section class="panel"><h2>Jurnalul zilei</h2><div class="field"><label for="journal-date">Data</label><input id="journal-date" type="date" value="${esc(journalDate)}"></div><div class="actions"><button class="secondary" data-meal-action="day-prev">← Ziua anterioară</button><button class="secondary" data-meal-action="day-today">Astăzi</button><button class="secondary" data-meal-action="day-next">Ziua următoare →</button></div></section>${list.length?list.map(m=>savedCard(m,'meal_log')).join(''):'<section class="panel empty"><h2>Nicio masă înregistrată</h2><p>Folosește constructorul pentru a salva prima masă.</p><button class="primary" data-meal-action="new-for-date">Adaugă masă</button></section>'}</div><section class="panel"><h2>Total înregistrat</h2><p class="muted">${list.length} mese în jurnal pentru ziua selectată. Nu include alimentele neînregistrate.</p>${totalsHTML(list.flatMap(m=>m.items))}${list.length?'<div class="actions"><button class="secondary" data-meal-action="assistant-day">✦ Analizează ziua cu ChatGPT</button></div>':''}</section></div>`;
 }
 function templates(){
 const list=getState().runtime.meal_templates??[];
 return list.length?`<div class="grid data-grid">${list.map(m=>savedCard(m,'meal_templates')).join('')}</div>`:'<section class="panel empty"><h2>Nicio combinație salvată</h2><p>Construiește o masă și salvează combinația pentru a o repeta.</p></section>';
 }
 function page(){
 return `<div class="page-title"><h1>Mesele mele</h1><p>Combină liber preparatele. Ajustează gramajele, înlocuiește componentele și păstrează mesele preferate.</p></div><div class="meal-tabs" role="group" aria-label="Secțiuni mese">${[['builder','Constructor'],['templates','Combinații'],['journal','Jurnal']].map(([k,l])=>`<button class="${tab===k?'active':''}" aria-pressed="${tab===k}" data-meal-action="tab" data-id="${k}">${l}</button>`).join('')}</div>${tab==='builder'?builder():tab==='templates'?templates():journal()}`;
 }
 function loadSaved(m,key,edit){
 const apply=()=>{resetDraft();Object.assign(draft,{name:m.name,type:m.type,items:structuredClone(m.items).map(i=>{if(!edit||key==='meal_templates')delete i.lot_id;return i;})});if(edit){editing={key,id:m.id,created_at:m.created_at};if(key==='meal_log'){draft.date=m.local_date;draft.time=m.local_time;}}tab='builder';editorOpen=false;rerender();};
 guardDraft(apply);
 }
 function guardDraft(fn){if(draft.items.length||draft.name.trim())confirm('<h2>Înlocuiești masa din constructor?</h2><p>Modificările nesalvate vor fi pierdute.</p>','Înlocuiește',fn);else fn();}
 function handleClick(b){
 const a=b.dataset.mealAction,id=b.dataset.id,i=Number(b.dataset.index),key=b.dataset.key;
 if(a==='assistant-draft'){openAssistant(structuredClone(draft));return;}
 if(a==='assistant-saved'){if(!['meal_log','meal_templates'].includes(key))return;const m=(getState().runtime[key]??[]).find(x=>x.id===id);if(m)openAssistant(structuredClone(m));return;}
 if(a==='assistant-day'){const ms=(getState().runtime.meal_log??[]).filter(m=>m.local_date===journalDate);if(ms.length)openAssistant(structuredClone(ms),journalDate);return;}
 if(a==='tab'){tab=id;rerender();return;}
 if(a==='reset'||a==='new-for-date'){guardDraft(()=>{resetDraft();if(a==='new-for-date')draft.date=journalDate;tab='builder';rerender();});return;}
 if(a==='open-editor'||a==='cancel-editor'){editor=freshEditor();editorOpen=a==='open-editor';rerender();return;}
 if(a==='use-label'){const item=fromCatalog(getState().catalog,editor.kind,editor.id);editor={...editor,kind:'manual',name:item.name,values:{}};rerender();return;}
 if(a==='add'){
 run(async()=>{if(draft.items.length>=100&&editor.index===null)throw Error('Maximum 100 componente per masă.');
 let item;if(editor.kind==='lot'){item={...structuredClone(editor.snapshot),grams:roundG(editor.grams)};}else if(editor.kind==='manual')item=manualItem(editor.name,editor.grams,editor.values);
 else if(editor.snapshot&&editor.snapshot.kind===editor.kind&&editor.snapshot.source_id===editor.id)item={...structuredClone(editor.snapshot),grams:editor.grams};
 else {if(!editor.id)throw Error('Alege o componentă.');item={...fromCatalog(getState().catalog,editor.kind,editor.id),grams:editor.grams};validateItem(item);}
 validateItem(item);if(editor.index===null)draft.items.push(item);else draft.items[editor.index]=item;editor=freshEditor();editorOpen=false;rerender();});return;
 }
 if(a==='edit-item'){
 const r=draft.items[i];if(!r)return;
 if(r.lot_id){editor={...freshEditor(),kind:'lot',grams:r.grams,index:i,snapshot:structuredClone(r)};editorOpen=true;rerender();$('#meal-editor')?.scrollIntoView({block:'nearest'});return;}
 editor={...freshEditor(),kind:r.kind,id:r.source_id??'',grams:r.grams,name:r.name,values:{...r.per_100g},index:i,snapshot:structuredClone(r)};
 // Imported catalog may no longer contain the original item. Use its preserved snapshot as editable manual item.
 if(r.kind!=='manual'&&!rows().some(x=>x.id===r.source_id)){editor.kind='manual';editor.id='';}
 editorOpen=true;rerender();$('#meal-editor')?.scrollIntoView({block:'nearest'});return;
 }
 if(a==='remove-item'){if(draft.items[i]){draft.items.splice(i,1);editor=freshEditor();editorOpen=!draft.items.length;rerender();}return;}
 if(a==='combo'){
 const combo=getState().catalog?.meal_combinations.find(x=>x.id===id);if(!combo)return;guardDraft(()=>{resetDraft();draft.name=combo.name;draft.items=['main_recipe_id','side_recipe_id','sauce_recipe_id'].filter(k=>combo[k]).map(k=>fromCatalog(getState().catalog,'recipe',combo[k]));editorOpen=false;rerender();});return;
 }
 if(a==='save-log'||a==='save-template'){
 const target=a==='save-log'?'meal_log':'meal_templates';
 const doSave=async()=>{const m=buildMeal(draft,target==='meal_log');if(editing?.key===target)Object.assign(m,{id:editing.id,created_at:editing.created_at});if(target==='meal_templates')m.items.forEach(i=>delete i.lot_id);await save(target,m);if(target==='meal_log'){journalDate=m.local_date;tab='journal';}else tab='templates';resetDraft();rerender();notify(target==='meal_log'?'Masa a fost salvată în jurnal. Stocul asociat a fost actualizat.':'Combinația a fost salvată local, fără rezervare de stoc.');};const original=editing?.key==='meal_log'?(getState().runtime.meal_log??[]).find(x=>x.id===editing.id):null;if(target==='meal_log'&&original&&(original.items.some(i=>i.lot_id)||draft.items.some(i=>i.lot_id)))confirm('<h2>Corectezi o masă din inventar?</h2><p>Diferențele de gramaj vor corecta și stocul loturilor: o scădere în jurnal restituie diferența în stoc. Confirmă numai o corecție reală.</p>','Salvează corecția',doSave);else run(doSave);return;
 }
 if(['reuse','edit-saved','delete-saved'].includes(a)){
 if(!['meal_log','meal_templates'].includes(key))return;const m=(getState().runtime[key]??[]).find(x=>x.id===id);if(!m)return;
 if(a==='delete-saved')confirm(`<h2>Ștergi această masă?</h2><p>${esc(m.name)} va fi eliminată din ${key==='meal_log'?'jurnal':'combinații'}.</p>${m.items.some(i=>i.lot_id)?'<p>Stocul consumat fizic nu se restituie automat. Pentru o greșeală corectează cantitatea în inventar separat.</p>':''}`,'Șterge',async()=>{await save(key,id,true);if(editing?.id===id)editing=null;rerender();notify('Înregistrarea a fost ștearsă.');});
 else loadSaved(m,key,a==='edit-saved');return;
 }
 if(a==='day-prev'||a==='day-next'||a==='day-today'){
 if(a==='day-today')journalDate=localDate();else{let d=new Date(journalDate+'T12:00');d.setDate(d.getDate()+(a==='day-next'?1:-1));journalDate=localDate(d);}rerender();
 }
 }
 function handleInput(el){
 if(el.id==='meal-name')draft.name=el.value;
 else if(el.id==='meal-type')draft.type=el.value;
 else if(el.id==='meal-date')draft.date=el.value;
 else if(el.id==='meal-time')draft.time=el.value;
 else if(el.id==='meal-grams')editor.grams=el.valueAsNumber;
 else if(el.id==='meal-manual-name')editor.name=el.value;
 else if(el.dataset.mealNutrient)editor.values[el.dataset.mealNutrient]=el.value===''?null:el.valueAsNumber;
 else if(el.id==='meal-query'){editor.query=el.value;if(!rows().some(x=>x.id===editor.id)){editor.id='';editor.snapshot=null;}$('#meal-source').innerHTML=options();if(!editor.id)$('#meal-source-info').innerHTML='';}
 }
 function handleChange(el){
 if(el.id==='meal-kind'){editor={...freshEditor(),kind:el.value,index:editor.index,grams:editor.grams};rerender();}
 else if(el.id==='meal-source'){editor.snapshot=null;loadSelection(el.value);$('#meal-grams').value=editor.grams;$('#meal-source-info').innerHTML=editor.id?sourceInfo(fromCatalog(getState().catalog,editor.kind,editor.id)):'';}
 else if(el.id==='journal-date'&&el.value){journalDate=el.value;rerender();}
 else handleInput(el);
 }
 function addRecipe(id,grams){
 const r=fromCatalog(getState().catalog,'recipe',id);if(Number.isFinite(grams)&&grams>0)r.grams=grams;validateItem(r);if(draft.items.length>=100)throw Error('Maximum 100 componente per masă.');draft.items.push(r);tab='builder';editorOpen=false;location.hash='meals';rerender();notify('Preparatul a fost adăugat la masă.');
 }
 function addLot(item){validateItem(item);if(!item.lot_id)throw Error('Lot neasociat.');if(draft.items.length>=100)throw Error('Maximum 100 componente per masă.');draft.items.push(structuredClone(item));tab='builder';editorOpen=false;location.hash='meals';rerender();notify('Componenta a fost adăugată din inventar. Stocul se scade numai la salvarea în jurnal.');}
 return {page,handleClick,handleInput,handleChange,addRecipe,addLot,resetDraft};
}
