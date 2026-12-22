// Pure domain helpers. A component holds its source and per-100 g snapshot.
export const MEAL_NUTRIENTS=['kcal','protein_g','fat_g','carbs_total_g','fiber_g','net_carbs_g'];
export const MEAL_TYPES=['Prima masă','A doua masă','Altă masă'];
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const assert=(v,m)=>{if(!v)throw Error(m)};
const str=(x,max=160)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const parseDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const localTime=(d=new Date())=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
export const blankNutrition=()=>Object.fromEntries(MEAL_NUTRIENTS.map(k=>[k,null]));
export function fromCatalog(c,kind,id){
 const row=c?.[kind==='recipe'?'recipes':kind==='ingredient'?'ingredients':'products']?.find(x=>x.id===id);
 assert(row,'Componenta nu mai este disponibilă.');
 const n=kind==='recipe'?c.recipe_nutrition.find(x=>x.recipe_id===id)?.per_100g:kind==='ingredient'?row:null;
 // Historic product rows do not establish the exact purchased label.
 const per100=Object.fromEntries(MEAL_NUTRIENTS.map(k=>[k,num(n?.[k])?n[k]:null]));
 return {kind,source_id:id,revision:kind==='recipe'?row.revision:null,name:row.name,grams:kind==='recipe'?(row.portion_g??100):100,per_100g:per100,provenance:kind==='recipe'?(row.nutrition_status==='missing'||!n?'missing':row.nutrition_status):kind==='ingredient'?'estimated':'missing'};
}
export function manualItem(name,grams,values){
 const n=blankNutrition();
 for(const k of ['kcal','protein_g','fat_g','net_carbs_g','fiber_g'])n[k]=values[k]??null;
 // EU nutrition labels list available carbohydrates separately from fibre.
 n.carbs_total_g=n.net_carbs_g===null||n.fiber_g===null?null:n.net_carbs_g+n.fiber_g;
 const r={kind:'manual',source_id:null,revision:null,name:name.trim(),grams,per_100g:n,provenance:MEAL_NUTRIENTS.some(k=>n[k]!==null)?'label_entered':'missing'};
 validateItem(r);return r;
}
export function validateItem(r){
 assert(r&&['recipe','ingredient','product','manual'].includes(r.kind)&&str(r.name)&&num(r.grams)&&r.grams>0&&r.grams<=100000,'Componentă sau gramaj nevalid (max. 100.000 g).');
 assert(r.kind==='manual'?r.source_id===null:str(r.source_id),'Referință componentă invalidă.');
 if(Object.hasOwn(r,'lot_id'))assert(str(r.lot_id)&&Math.abs(r.grams-Math.round(r.grams*100)/100)<1e-7,'Referință lot sau gramaj invalid.');
 assert(r.kind==='recipe'?Number.isSafeInteger(r.revision)&&r.revision>0:r.revision===null,'Revizie componentă invalidă.');
 assert(['missing','estimated','verified','label_entered'].includes(r.provenance),'Proveniență invalidă.');
 assert(r.per_100g&&MEAL_NUTRIENTS.every(k=>r.per_100g[k]===null||num(r.per_100g[k])&&r.per_100g[k]<=(k==='kcal'?10000:1000)),'Valori nutriționale invalide.');
 const n=r.per_100g;
 if([n.carbs_total_g,n.net_carbs_g,n.fiber_g].every(num))assert(Math.abs(n.carbs_total_g-n.net_carbs_g-n.fiber_g)<.15,'Carbohidrați și fibre inconsistente.');
 if(r.kind==='manual')assert(n.carbs_total_g===null?(n.net_carbs_g===null||n.fiber_g===null):num(n.net_carbs_g)&&num(n.fiber_g),'Convenție etichetă invalidă.');
 return r;
}
export function summarize(items){
 const totals=Object.fromEntries(MEAL_NUTRIENTS.map(k=>[k,{known:0,missing:0}]));
 let grams=0;
 for(const r of items){validateItem(r);grams+=r.grams;for(const k of MEAL_NUTRIENTS){const v=r.per_100g[k];if(v===null)totals[k].missing++;else totals[k].known+=v*r.grams/100;}}
 return {grams,count:items.length,totals,complete:items.length>0&&MEAL_NUTRIENTS.every(k=>totals[k].missing===0)};
}
export function validateMeal(m,logged){
 assert(m&&str(m.id)&&str(m.name)&&MEAL_TYPES.includes(m.type)&&Array.isArray(m.items)&&m.items.length>0&&m.items.length<=100,'Masă invalidă.');
 assert(typeof m.created_at==='string'&&Number.isFinite(Date.parse(m.created_at)),'Dată de creare invalidă.');
 if(logged)assert(parseDate(m.local_date)&&typeof m.consumed_at==='string'&&Number.isFinite(Date.parse(m.consumed_at))&&typeof m.local_time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(m.local_time),'Dată de jurnal invalidă.');
 m.items.forEach(validateItem);return m;
}
export function validateMeals(runtime){
 for(const k of ['meal_log','meal_templates']){
 const rows=runtime[k]??(k==='meal_templates'?[]:null);
 assert(Array.isArray(rows)&&rows.length<=10000,'Colecție mese invalidă.');
 const ids=new Set;for(const m of rows){validateMeal(m,k==='meal_log');assert(!ids.has(m.id),'ID masă duplicat.');ids.add(m.id);}
 }
}
export function buildMeal({name,type,items,date,time},logged){
 const m={id:crypto.randomUUID(),name:name.trim()||type,type,items:structuredClone(items),created_at:new Date().toISOString()};
 if(logged){assert(parseDate(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time),'Alege data și ora.');const d=new Date(date+'T'+time);assert(Number.isFinite(d.getTime())&&localDate(d)===date&&localTime(d)===time,'Ora locală nu este validă.');Object.assign(m,{local_date:date,local_time:time,consumed_at:d.toISOString()});}
 return validateMeal(m,logged);
}
