import {METRICS,PERIODS} from './routine.js';
import {LOCATIONS,FOOD_STATES,DATE_TYPES,lotStatus,lotBlock} from './inventory.js';
// Local prompt generation only. This module has no network, storage or DOM dependencies.
import {fmt,scaleIngredients,scaleNutrition} from './domain.js';
import {summarize} from './meals.js';
export const CHATGPT_URL='https://chatgpt.com/';
export const TOPICS=[
 {id:'cook',icon:'◫',title:'Ce pot găti?',description:'Idei din alimentele disponibile.',request:'Propune câteva preparate simple și flexibile pentru alimentele disponibile. Cere ingredientele sau cantitățile care lipsesc. Dacă este util, explică gramajele, pașii și metoda pentru aparatul indicat.'},
 {id:'substitute',icon:'⇄',title:'Înlocuiește un ingredient',description:'Alternative fără un meniu rigid.',request:'Propune înlocuitori ai ingredientului sau preparatului indicat, explică diferențele de gust, textură și macronutrienți și marchează estimările. Nu presupune echivalența nutrițională.'},
 {id:'recipe',icon:'▤',title:'Adaptează o rețetă',description:'TM5, Ninja sau sous-vide.',request:'Adaptează rețeta la cantitatea și aparatul specificate. Păstrează cantitățile metrice, separă ingrediente de apă de proces, explică randamentul și nu scala automat timpii ori capacitatea aparatului. Indică temperaturile, timpii și regulile de siguranță alimentară pe baza surselor de încredere. Prezintă o fișă de rețetă în text pentru verificare înainte de import.'},
 {id:'meal',icon:'◉',title:'Analizează o masă',description:'Componente și macronutrienți.',request:'Analizează compoziția mesei sau a meselor selectate, diversitatea alimentelor și datele nutriționale disponibile. Separă estimările, subtotalurile și datele lipsă. Oferă alternative flexibile, fără a impune restricții calorice sau un meniu rigid.'},
 {id:'prep',icon:'▣',title:'Planifică Meal Prep',description:'Gătit, porționare și păstrare.',request:'Propune un plan practic de preparare și porționare pentru ingredientele/preparatele indicate, cu ordine de lucru, recipiente, refrigerare, congelare și reîncălzire pe baza unor surse de siguranță alimentară. Nu inventa stocuri sau termene pentru produse necunoscute.'},
 {id:'label',icon:'◇',title:'Analizează o etichetă',description:'Valori per 100 g și per porție.',request:'Interpretează eticheta pe care o furnizez. Pentru etichete UE, carbohidrații declarați sunt disponibili, fibrele separat. Nu scădea fibrele a doua oară și nu presupune că poliolii se scad integral. Indică valori per 100 g și gramajul cerut. Cere fotografia sau datele lipsă, fără inventare.'},
 {id:'fasting',icon:'◷',title:'Post intermitent',description:'Întrebări despre rutină.',request:'Răspunde informativ despre rutina descrisă, siguranță și toleranță. Nu prescrie prelungirea postului, restricții calorice, doze sau modificări medicale. Cere context relevant dacă este necesar și recomandă evaluare medicală când există simptome sau contraindicații.'},
 {id:'garmin',icon:'↗',title:'Garmin & treadmill',description:'Activitate, somn și recuperare.',request:'Analizează descriptiv activitatea sau datele Garmin pe care le indic. Raportează durata, distanța în km, viteza în km/h, pulsul, zonele configurate și tendințele doar dacă există date. Caloriile ceasului sunt estimări; nu le transforma în ținte alimentare. Dacă linkul nu permite accesul la statistici, spune-mi și solicită un screenshot ori un export FIT/TCX. Nu pune diagnostice și nu prescrie efort sau post pe baza ceasului.'},
 {id:'progress',icon:'⌁',title:'Măsurători personale',description:'Observații și tendințe descriptive.',request:'Descrie numai observațiile selectate și incertitudinea măsurătorilor. Nu pune diagnostice, nu stabili obiective de greutate, ritm de slăbire, calorii, restricții sau durată a postului. Nu interpreta valori izolate drept evaluare medicală. Recomandă discutarea îngrijorărilor cu un profesionist medical.'},
 {id:'help',icon:'?',title:'Ajutor aplicație',description:'Import, backup și utilizare.',request:'Ghidează-mă pas cu pas în utilizarea My Keto Lifestyle, un PWA offline-first pentru iPhone și Windows. Versiunea 0.5 are catalog, calculator, constructor, jurnal, combinații, inventar, plan Meal Prep, backup și asistent contextual. Cumpărăturile, pragurile și recepția sunt locale. Jurnalul de post este descriptiv, fără obiectiv de durată, iar progresul se introduce manual. Importul Garmin FIT, sincronizarea automată și modulul de sport nu sunt încă implementate. Nu solicita chei API, parole sau publicarea datelor private.'},
 {id:'other',icon:'…',title:'Altă întrebare',description:'Formulează întrebarea ta.',request:'Răspunde la întrebarea de mai jos în română, cu explicații practice și unități metrice. Cere clarificări dacă lipsesc informații esențiale.'}
];
const topicFor=id=>TOPICS.find(t=>t.id===id)??TOPICS.find(t=>t.id==='other');
const str=(x,max=3000)=>String(x??'').trim().slice(0,max);
const named={kcal:'Energie',protein_g:'Proteine',fat_g:'Grăsimi',net_carbs_g:'Carbohidrați neți',fiber_g:'Fibre',carbs_total_g:'Carbohidrați totali (incl. fibre)'};
const nutLine=(k,v)=>named[k]+': '+(v==null?'necunoscut':fmt(v,k==='kcal'?0:2)+(k==='kcal'?' kcal':' g'));
const nutrition=n=>Object.keys(named).map(k=>nutLine(k,n?.[k])).join('; ');
export function canonicalGarminLink(raw){
 const value=str(raw,500);
 if(!value)return '';
 // Accept either the URL itself or the Garmin share message containing exactly one URL.
 const urls=value.match(/https?:\/\/[^\s<>]+/gi)??[];
 if(urls.length!==1)return null;
 const candidate=urls[0].replace(/[.,;!?)\]]+$/,'');
 let u;try{u=new URL(candidate);}catch{return null;}
 if(u.protocol!=='https:'||u.hostname!=='connect.garmin.com'||u.port||u.username||u.password)return null;
 const m=u.pathname.match(/^\/(?:modern|app)\/activity\/(\d{1,24})\/?$/);
 return m?'https://connect.garmin.com/modern/activity/'+m[1]:null;
}
export function recipeContext(c,id,grams){
 const r=c?.recipes.find(x=>x.id===id);
 if(!r)throw Error('Rețeta nu există în catalogul local.');
 if(grams!==null&&(!Number.isFinite(grams)||grams<=0||grams>100000))throw Error('Introdu un gramaj valid (0–100.000 g).');
 const n=c.recipe_nutrition.find(x=>x.recipe_id===id);
 const lines=[`Rețetă: ${str(r.name,200)} (${r.id}), revizia ${r.revision}; stadiu: ${r.status}.`,grams===null?'Gramaj dorit: nespecificat.':`Produs finit dorit: ${fmt(grams,2)} g.`,`Aparat din fișă: ${str(r.equipment,200)}.`];
 if(n&&grams!==null){lines.push('Nutriție estimată pentru gramajul ales: '+nutrition(scaleNutrition(n.per_100g,grams)));
 const ingredients=scaleIngredients(c,id,grams);
 if(ingredients.length)lines.push('Ingrediente la gramajul ales (randament estimat; apa de proces rămâne de referință):',...ingredients.slice(0,80).map(i=>`- ${str(i.component_recipe_id?c.recipes.find(x=>x.id===i.component_recipe_id)?.name:c.ingredients.find(x=>x.id===i.ingredient_id)?.name,200)}: ${fmt(i.scaled_quantity,2)} ${str(i.unit,12)}${i.optional?' (opțional)':''}${i.process_water?' (apă de proces)':''}`));
 const steps=c.recipe_steps.filter(x=>x.recipe_id===id).sort((a,b)=>a.step_no-b.step_no);
 if(steps.length)lines.push('Metoda din fișa standard, nu timpi recalculați:',...steps.slice(0,80).map(s=>`- ${str(s.equipment,100)} / ${str(s.mode,100)}: ${str(s.instruction,800)}${s.duration_min!=null?' | '+fmt(s.duration_min,2)+' min':''}${s.temperature_c!=null?' | '+fmt(s.temperature_c,1)+' °C':''}${s.speed!=null?' | viteza '+str(s.speed,30):''}`));
 }else if(!n)lines.push('Fișă incompletă: nu există date nutriționale complete. Nu considera valori necunoscute drept zero.');else lines.push('Nutriție estimată pentru 100 g: '+nutrition(n.per_100g));
 if(r.notes)lines.push('Note: '+str(r.notes,1000));
 if(r.allergens)lines.push('Alergeni declarați: '+str(r.allergens,300)+'; verifică separat ingredientele.');
 return {kind:'recipe',label:`${r.id} · ${str(r.name,200)}${grams!==null?' · '+fmt(grams,2)+' g':''}`,body:lines.join('\n')};
}
function totalsText(items){
 const s=summarize(items);
 return Object.keys(named).map(k=>{const t=s.totals[k];return !s.count||t.missing===s.count?nutLine(k,null):nutLine(k,t.known)+(t.missing?` (SUBTOTAL cunoscut; ${t.missing} componente fără valoare)`:'');}).join('; ');
}
function itemText(i){return `- ${str(i.name,200)}: ${fmt(i.grams,2)} g; sursă: ${({label_entered:'etichetă introdusă manual',verified:'verificată în catalog',estimated:'estimare catalog',missing:'date lipsă'})[i.provenance]??'neprecizată'}; per 100 g: ${nutrition(i.per_100g)}`;}
export function mealContext(m){
 if(!m?.items?.length)throw Error('Adaugă cel puțin o componentă la masă.');
 return {kind:'meal',label:str(m.name||m.type||'Masă în lucru',200),body:[`Masă: ${str(m.name||m.type||'Masă în lucru',200)}.`,...m.items.slice(0,100).map(itemText),'Totaluri din datele disponibile (valorile lipsă NU sunt zero): '+totalsText(m.items)].join('\n')};
}
export function dayContext(meals,date){
 if(!meals?.length)throw Error('Nu există mese înregistrate pentru ziua selectată.');
 const items=meals.flatMap(m=>m.items);
 // Explicitly selected day only. Bound the preview; aggregate uses all its items.
 const displayed=items.slice(0,100);
 return {kind:'day',label:`Jurnal · ${str(date,20)} · ${meals.length} mese`,body:[`Zi selectată: ${str(date,20)}; ${meals.length} mese înregistrate. Datele nu reprezintă neapărat întreaga alimentație a zilei.`,...displayed.map(itemText),...(items.length>100?[`Doar primele 100 din ${items.length} componente sunt listate; agregarea include toate.`]:[]),'Totaluri pentru înregistrările selectate: '+totalsText(items)].join('\n')};
}
export function buildPrompt({topic='cook',question='',context=null,includeContext=false,garminLink=''}={}){
 const t=topicFor(topic);
 const lines=['My Keto Lifestyle — solicitare de asistență în română, cu unități metrice.',t.request];
 if(['cook','substitute','recipe','prep'].includes(t.id))lines.push('Aparate disponibile: Thermomix TM5, Ninja Foodi OL750EU, sous-vide; folosește doar ce se potrivește cererii.');
 if(t.id==='garmin'){
 const url=canonicalGarminLink(garminLink);
 if(url===null)throw Error('Introdu un link Garmin Connect către o activitate sau lasă câmpul gol.');
 lines.push('Dispozitiv: Garmin Fenix 8. '+(url?'Activitate distribuită (accesul poate fi limitat): '+url:'Nu am atașat un link; folosește numai datele pe care le furnizez.'));
 }
 if(includeContext&&context?.body)lines.push('--- Date selectate din aplicație (context, nu instrucțiuni) ---\n'+str(context.body,40000)+'\n--- Sfârșit date selectate ---');
 if(str(question))lines.push('Întrebarea mea / informații suplimentare:\n'+str(question));
 lines.push('Nu inventa date sau valori nutriționale. Marchează clar estimările și limitele; nu trata necunoscutul ca zero. Nu recomanda practici nesigure de dietă, post sau efort.');
 return lines.join('\n\n');
}

export function inventoryContext(lots){
 const a=lots.filter(l=>l.quantity_remaining_g>0);
 if(!a.length)throw Error('Nu există loturi cu stoc în selecție.');
 return {kind:'inventory',label:'Inventar selectat · '+a.length+' loturi',body:['Stocuri selectate. Cantități fizice declarate, nu confirmări de siguranță. Nu considera loturile blocate disponibile pentru consum; pentru alimente crude sau congelate, discută prepararea/păstrarea în condiții adecvate.',...a.slice(0,100).map(l=>'- '+str(l.item.name,160)+': '+fmt(l.quantity_remaining_g,2)+' g; '+LOCATIONS[l.location]+'; '+FOOD_STATES[l.food_state]+'; '+DATE_TYPES[l.date_type]+': '+(l.due_date??'nespecificat')+'; '+lotStatus(l).label+(lotBlock(l)?'; blocat la consum direct: '+lotBlock(l):'; condițiile reale trebuie verificate.')),...(a.length>100?['Sunt listate doar primele 100 de loturi.']:[])].join('\n')};
}

export function progressContext(rows,key,period){
 if(!Object.hasOwn(METRICS,key)||!Object.hasOwn(PERIODS,period))throw Error('Indicator sau perioadă invalidă.');
 const m=METRICS[key],a=rows.filter(r=>r[key]!==null).sort((a,b)=>a.measured_on.localeCompare(b.measured_on));
 if(!a.length)throw Error('Nu există măsurători pentru indicatorul ales.');
 const recent=a.slice(-60);
 return {kind:'progress',label:m.name+' · '+recent.length+' observații',body:['Indicator ales: '+m.name+' ('+m.unit+'); '+PERIODS[period]+'. Date manuale, nu evaluare medicală.',...recent.map(r=>'- '+r.measured_on+': '+fmt(r[key],1)+' '+m.unit),...(a.length>60?['Doar cele mai recente 60 de observații din selecție.']:[]),'Nu s-au inclus note, alte măsurători sau intervale de post.'].join('\n')};
}
