// Inventory domain. No DOM, network, or storage. A lot's food and nutrient snapshot is immutable.
import {validateItem,validateMeal,localDate} from './meals.js';
export const LOCATIONS={fridge:'Frigider',freezer:'Congelator',pantry:'Cămară'};
export const FOOD_STATES={raw:'Crud / necesită preparare',cooked:'Gătit',ready:'Gata pentru consum'};
export const DATE_TYPES={none:'Fără termen stabilit',use_by:'A se consuma până la',quality:'Calitate / de preferat înainte de',plan:'Termen orientativ de utilizare'};
export const MAX_LOTS=2000;
const assert=(v,m)=>{if(!v)throw Error(m)};
const str=(x,max=160)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const has=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export const roundG=x=>Math.round((x+Number.EPSILON)*100)/100;
const mass=(x,allowZero=false)=>finite(x)&&x>=(allowZero?0:.01)&&x<=100000&&Math.abs(x-roundG(x))<1e-7;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
export const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const dayDiff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
const dateShift=(d,days)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+days);return x.toISOString().slice(0,10);};
function monthShift(d,months){
 const x=new Date(d+'T00:00:00Z'),day=x.getUTCDate();x.setUTCDate(1);x.setUTCMonth(x.getUTCMonth()+months);const last=new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0)).getUTCDate();x.setUTCDate(Math.min(day,last));return x.toISOString().slice(0,10);
}
function validateDeadline(type,date){
 assert(has(DATE_TYPES,type),'Tip termen invalid.');
 assert(type==='none'?date===null:validDate(date),'Alege o dată validă sau «Fără termen stabilit».');
}
export function suggestedDeadline(c,sourceId,state,location,storedOn,preparedOn=null){
 if(!validDate(storedOn))return null;
 const g=c?.storage_guidance?.find(x=>x.recipe_id===sourceId);
 if(!g)return null;
 // Catalog guidance is a planning aid, never a safety guarantee.
 if(location==='fridge'&&['cooked','ready'].includes(state)&&Number.isInteger(g.fridge_days)&&g.fridge_days>0)return {type:'plan',date:dateShift(validDate(preparedOn)&&preparedOn<storedOn?preparedOn:storedOn,Math.min(g.fridge_days,3)),explanation:'Estimare din fișa rețetei, plafonată la 3 zile; verifică răcirea, eticheta și condițiile reale.'};
 if(location==='freezer'&&Number.isInteger(g.freezer_quality_months)&&g.freezer_quality_months>0)return {type:'quality',date:monthShift(storedOn,g.freezer_quality_months),explanation:'Termen orientativ pentru calitate la păstrare continuă congelat; nu confirmă siguranța.'};
 return null;
}
export function validateLot(l){
 assert(l&&str(l.id)&&l.item&&has(FOOD_STATES,l.food_state)&&has(LOCATIONS,l.location),'Lot invalid.');
 assert(!(l.location==='pantry'&&l.food_state==='cooked'),'Pentru preparate gătite alege frigider sau congelator.');
 validateItem(l.item);assert(!Object.hasOwn(l.item,'lot_id'),'Snapshot de lot invalid.');
 assert(mass(l.item.grams)&&mass(l.quantity_remaining_g,true)&&(l.portion_g===null||mass(l.portion_g)),'Gramaj de lot invalid.');
 assert(validDate(l.stored_on)&&validDate(l.location_since)&&l.location_since>=l.stored_on,'Dată stoc invalidă.');
 assert(l.prepared_on===null||validDate(l.prepared_on)&&l.prepared_on<=l.stored_on,'Dată preparare invalidă.');
 validateDeadline(l.date_type,l.due_date);
 assert(typeof l.notes==='string'&&l.notes.length<=1000&&iso(l.created_at)&&Array.isArray(l.events)&&l.events.length>0&&l.events.length<=2000,'Istoric lot invalid.');
 let balance=0;
 for(let i=0;i<l.events.length;i++){
 const e=l.events[i];assert(e&&str(e.id)&&iso(e.at)&&['create','adjust','move','details','meal','meal_correction'].includes(e.kind)&&finite(e.delta_g)&&Math.abs(e.delta_g-roundG(e.delta_g))<1e-7&&mass(e.after_g,true)&&typeof e.reason==='string'&&e.reason.length<=500&&(e.meal_id===null||str(e.meal_id)),'Eveniment lot invalid.');
 assert((i===0)===(e.kind==='create'),'Istoric de creare invalid.');
 balance=roundG(balance+e.delta_g);assert(balance===e.after_g&&balance>=0,'Istoric cantitativ inconsistent.');
 }
 assert(l.events[0].delta_g===l.item.grams&&balance===l.quantity_remaining_g,'Sold lot inconsistent.');
 return l;
}
function event(l,kind,delta,reason,mealId=null){
 assert(l.events.length<2000,'Limita istoricului lotului a fost atinsă. Exportă backupul.');
 const after=roundG(l.quantity_remaining_g+delta);assert(mass(after,true),'Stoc insuficient sau cantitate nevalidă.');
 l.quantity_remaining_g=after;l.events.push({id:crypto.randomUUID(),at:new Date().toISOString(),kind,delta_g:roundG(delta),after_g:after,reason:String(reason).slice(0,500),meal_id:mealId});
}
export function buildLot({item,quantity_g,portion_g=null,food_state,location,stored_on,prepared_on=null,date_type='none',due_date=null,notes=''},today=localDate()){
 const quantity=roundG(quantity_g);
 assert(mass(quantity)&&finite(quantity_g)&&quantity_g>0&&quantity_g<=100000,'Introdu cantitatea reală cântărită (0,01–100.000 g).');
 assert(validDate(stored_on)&&stored_on<=today,'Data intrării în stoc nu poate fi în viitor.');
 const snapshot=structuredClone(item);delete snapshot.lot_id;snapshot.grams=quantity;
 const lot={id:crypto.randomUUID(),item:snapshot,food_state,location,stored_on,location_since:stored_on,prepared_on,quantity_remaining_g:0,portion_g:portion_g===null?null:roundG(portion_g),date_type,due_date,notes:String(notes).trim(),created_at:new Date().toISOString(),events:[]};
 event(lot,'create',quantity,'Lot cântărit și înregistrat.');
 return validateLot(lot);
}
export function lotStatus(l,today=localDate()){
 const days=l.due_date?dayDiff(l.due_date,today):null;
 if(l.quantity_remaining_g<=0)return {code:'empty',days,label:'Epuizat'};
 if(days===null)return {code:'unknown',days,label:'Termen nespecificat'};
 if(days<0)return {code:'past',days,label:l.date_type==='quality'?'Termen calitate depășit':'Termen depășit'};
 if(days===0)return {code:'soon',days,label:'Termen astăzi'};
 if(days<=2)return {code:'soon',days,label:`Termen în ${days} ${days===1?'zi':'zile'}`};
 return {code:'later',days,label:`Termen în ${days} zile`};
}
export function sortLots(lots){return [...lots].sort((a,b)=>(a.due_date??'9999-12-31').localeCompare(b.due_date??'9999-12-31')||a.stored_on.localeCompare(b.stored_on)||a.id.localeCompare(b.id));}
export function portions(l){
 return l.portion_g?{full:Math.floor((l.quantity_remaining_g+1e-8)/l.portion_g),remainder:roundG(l.quantity_remaining_g-Math.floor((l.quantity_remaining_g+1e-8)/l.portion_g)*l.portion_g)}:null;
}
export function lotBlock(l,today=localDate()){
 if(l.quantity_remaining_g<=0)return 'Lot epuizat.';
 if(l.food_state==='raw')return 'Lot crud: prepară separat și înregistrează produsul finit.';
 if(l.location==='freezer')return 'Lot congelat: pregătește-l/decongelează-l în condiții adecvate și actualizează locul.';
 if(l.due_date&&l.due_date<today)return 'Termen depășit: verifică separat eticheta și condițiile; blocat pentru consum din aplicație.';
 return '';
}
export function makeLotItem(l,grams,today=localDate()){
 validateLot(l);
 const blocked=lotBlock(l,today);assert(!blocked,blocked);
 const g=roundG(grams);assert(mass(g)&&finite(grams)&&g<=l.quantity_remaining_g,'Cantitate mai mare decât stocul disponibil sau nevalidă.');
 return {...structuredClone(l.item),grams:g,lot_id:l.id};
}
function assertLink(i,l){
 assert(l,'Lotul asociat nu există.');
 for(const k of ['kind','source_id','revision','name','provenance'])assert(i[k]===l.item[k],'Snapshot de lot modificat. Elimină componenta și selectează lotul din nou.');
 for(const k of Object.keys(l.item.per_100g))assert(i.per_100g[k]===l.item.per_100g[k],'Valorile snapshot-ului de lot nu corespund.');
 assert(mass(i.grams),'Gramaj legat de lot invalid.');
}
export function validateInventory(runtime){
 const lots=runtime.inventory_lots;
 assert(Array.isArray(lots)&&lots.length<=MAX_LOTS,'Colecție inventar invalidă.');
 const map=new Map;
 for(const l of lots){validateLot(l);assert(!map.has(l.id),'ID lot duplicat.');map.set(l.id,l);}
 for(const m of runtime.meal_templates??[])assert(m.items.every(i=>i.lot_id==null),'Combinațiile nu trebuie să rezerve loturi.');
 for(const m of runtime.meal_log??[])for(const i of m.items)if(i.lot_id!=null)assertLink(i,map.get(i.lot_id));
 return runtime;
}
export function applyLotChange(runtime,op,today=localDate()){
 const next=structuredClone(runtime);const lots=next.inventory_lots??(next.inventory_lots=[]);
 if(op.type==='create'){
 validateLot(op.lot);assert(lots.length<MAX_LOTS,'Limita de loturi a fost atinsă.');assert(!lots.some(l=>l.id===op.lot.id),'Lot deja înregistrat.');lots.push(structuredClone(op.lot));return next;
 }
 const l=lots.find(x=>x.id===op.id);assert(l,'Lot inexistent.');
 if(op.expected!==undefined)assert(op.expected===l.events.at(-1).id,'Lotul a fost modificat. Reîncarcă și redeschide formularul.');
 if(op.type==='adjust'){
 const q=roundG(op.quantity);assert(mass(q,true)&&finite(op.quantity)&&op.quantity>=0&&op.quantity<=100000,'Cantitate invalidă.');
 assert(str(op.reason,500),'Indică motivul corecției.');const delta=roundG(q-l.quantity_remaining_g);if(delta!==0)event(l,'adjust',delta,op.reason);
 }else if(op.type==='move'){
 assert(has(LOCATIONS,op.location)&&op.location!==l.location,'Alege alt loc de păstrare.');
 assert(validDate(op.date)&&op.date>=l.location_since&&op.date<=today,'Dată mutare invalidă.');
 // Moving does not extend dates by itself. Require explicit replacement of the quality date after thawing.
 const oldLoc=l.location,oldDate=l.due_date,oldType=l.date_type;
 validateDeadline(op.date_type,op.due_date);
 if(oldType==='use_by')assert(op.date_type==='use_by'&&op.due_date<=oldDate,'Mutarea nu poate extinde sau elimina termenul de siguranță.');
 if(oldLoc==='freezer'&&op.location!=='freezer')assert(op.date_type!=='none'&&op.date_type!=='quality'&&op.due_date>=op.date&&!(oldType==='use_by'&&oldDate<op.date),'La ieșirea din congelator stabilește explicit un termen de utilizare/siguranță valid.');
 if(op.location==='freezer'&&l.date_type==='use_by'&&l.due_date<op.date)throw Error('Nu congela un lot după termenul de siguranță.');
 assert(str(op.reason,500),'Notează condițiile mutării.');
 l.location=op.location;l.location_since=op.date;l.date_type=op.date_type;l.due_date=op.due_date;
 event(l,'move',0,`${LOCATIONS[oldLoc]} → ${LOCATIONS[op.location]}; ${op.reason}; termen anterior ${oldDate??'nespecificat'} (${DATE_TYPES[oldType]})`);
 }else if(op.type==='details'){
 validateDeadline(op.date_type,op.due_date);
 if(l.date_type==='use_by'&&(op.date_type!=='use_by'||op.due_date>l.due_date))assert(str(op.reason,500),'Corectarea termenului de siguranță trebuie motivată pe baza etichetei reale.');
 const oldDate=l.due_date,oldType=l.date_type;
 l.date_type=op.date_type;l.due_date=op.due_date;l.portion_g=op.portion_g===null?null:roundG(op.portion_g);l.notes=String(op.notes??'').trim();
 event(l,'details',0,`Termen anterior ${oldDate??'nespecificat'} (${DATE_TYPES[oldType]}). ${op.reason||'Actualizare detalii.'}`);
 }else throw Error('Operație lot necunoscută.');
 validateLot(l);return next;
}
const draftUsage=m=>{const map=new Map;for(const i of m?.items??[])if(i.lot_id)map.set(i.lot_id,roundG((map.get(i.lot_id)??0)+i.grams));return map;};
export function applyMealChange(runtime,key,mealOrId,remove=false,today=localDate()){
 assert(['meal_log','meal_templates'].includes(key),'Colecție invalidă.');
 const next=structuredClone(runtime),rows=next[key]??[],lots=next.inventory_lots??(next.inventory_lots=[]);
 if(remove){next[key]=rows.filter(x=>x.id!==mealOrId);return next;} // Physical consumption is not undone by deleting a journal entry.
 const m=structuredClone(mealOrId);validateMeal(m,key==='meal_log');const old=rows.find(x=>x.id===m.id);
 assert(old||rows.length<10000,'Limita de mese a fost atinsă.');
 if(key==='meal_templates'){for(const i of m.items)delete i.lot_id;}
 else{
 const before=draftUsage(old),after=draftUsage(m),map=new Map(lots.map(l=>[l.id,l]));
 if(before.size&&old.local_date!==m.local_date)throw Error('Data unei mese asociate loturilor nu poate fi modificată; corectează jurnalul separat.');
 for(const i of m.items)if(i.lot_id)assertLink(i,map.get(i.lot_id));
 for(const id of new Set([...before.keys(),...after.keys()])){
 const delta=roundG((after.get(id)??0)-(before.get(id)??0)),l=map.get(id);assert(l,'Lot inexistent.');
 if(delta>0){assert(m.local_date===today,'Consumul din stoc se înregistrează numai pentru astăzi.');const blocked=lotBlock(l,today);assert(!blocked,blocked);assert(delta<=l.quantity_remaining_g,'Stoc insuficient pentru '+l.item.name+'.');}
 if(delta!==0)event(l,old?'meal_correction':'meal',-delta,old?'Corecție cantitate jurnal asociat.':'Consum la salvarea mesei în jurnal.',m.id);
 }
 }
 next[key]=[...rows.filter(x=>x.id!==m.id),m];
 validateInventory(next);return next;
}
