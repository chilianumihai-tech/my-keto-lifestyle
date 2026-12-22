import {validateMeals} from './meals.js';
import {validateInventory} from './inventory.js';
import {validateShopping} from './shopping.js';
import {validateRoutine} from './routine.js';
export const APP_VERSION='0.5.0';
export const SCHEMA=1;
export const NUTRIENTS=['kcal','protein_g','fat_g','carbs_total_g','fiber_g','net_carbs_g'];
export const COLLECTIONS={recipes:'id',ingredients:'id',recipe_ingredients:'id',recipe_steps:'id',recipe_nutrition:'recipe_id',storage_guidance:'recipe_id',variants:'id',products:'id',meal_combinations:'id',meal_prep_templates:'recipe_id',preferences:'key',personal_targets:'key',training_templates:'id',fasting_templates:'id',audit:'id',sources:'id',changelog:'version'};
export const RUNTIME=['profile','inventory_lots','shopping_items','shopping_rules','fasting_sessions','training_sessions','progress'];
const fail=m=>{throw new Error(m)};
const assert=(v,m)=>{if(!v)fail(m)};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.trim().length>0;
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const positive=x=>num(x)&&x>0;
const version=x=>typeof x==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(x);
export const normalize=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export const fmt=(n,d=1)=>n==null?'—':new Intl.NumberFormat('ro-RO',{maximumFractionDigits:d}).format(n);
export function compareVersion(a,b){assert(version(a)&&version(b),'Versiune invalidă.');const aa=a.split('.').map(Number),bb=b.split('.').map(Number);for(let i=0;i<3;i++)if(aa[i]!==bb[i])return Math.sign(aa[i]-bb[i]);return 0;}
function equal(a,b){if(a===b)return true;if(typeof a!==typeof b||a===null||b===null||typeof a!=='object')return false;let ak=Object.keys(a),bk=Object.keys(b);return ak.length===bk.length&&ak.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));}
function finiteTree(x,depth=0){assert(depth<40,'Structură prea adâncă.');if(typeof x==='number')assert(Number.isFinite(x),'Număr nevalid.');if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){assert(!['__proto__','constructor','prototype'].includes(k),'Cheie nesigură.');finiteTree(v,depth+1);}}
function index(rows,key,label){assert(Array.isArray(rows),`Lipsește colecția ${label}.`);assert(rows.length<=50000,`Colecție prea mare: ${label}.`);const m=new Map;for(const r of rows){assert(obj(r)&&str(r[key]),`Cheie invalidă: ${label}.`);assert(!m.has(r[key]),`Cheie duplicată: ${label}/${r[key]}.`);m.set(r[key],r);}return m;}
const blank=()=>Object.fromEntries(NUTRIENTS.map(k=>[k,0]));
export function computeNutrition(c,id,path=[]){
 if(path.includes(id))fail('Ciclu de componente: '+[...path,id].join(' → '));
 const r=c.recipes.find(x=>x.id===id), rows=c.recipe_ingredients.filter(x=>x.recipe_id===id&&x.include_nutrition);
 if(!r||!positive(r.yield_g)||!rows.length)return null;
 const batch=blank();
 for(const row of rows){let p;if(row.component_recipe_id)p=computeNutrition(c,row.component_recipe_id,[...path,id])?.per_100g;else p=c.ingredients.find(x=>x.id===row.ingredient_id);for(const k of NUTRIENTS){if(batch[k]!==null)batch[k]=num(p?.[k])&&num(row.mass_g)?batch[k]+p[k]*row.mass_g/100:null;}}
 const per_100g=Object.fromEntries(NUTRIENTS.map(k=>[k,batch[k]===null?null:batch[k]*100/r.yield_g]));
 return {batch,per_100g};
}
export function scaleNutrition(p,g){assert(positive(g)&&g<=100000,'Gramaj invalid (0–100 kg).');return Object.fromEntries(NUTRIENTS.map(k=>[k,num(p?.[k])?p[k]*g/100:null]));}
export function scaleIngredients(c,id,target){const r=c.recipes.find(x=>x.id===id);assert(positive(target)&&target<=100000&&positive(r?.yield_g),'Randament sau cantitate invalidă.');return c.recipe_ingredients.filter(x=>x.recipe_id===id).map(x=>({...x,scaled_quantity:x.include_nutrition?x.quantity*target/r.yield_g:x.quantity,process_water:!x.include_nutrition}));}
export function validateCatalog(c){
 assert(obj(c)&&c.format==='my-keto-catalog'&&c.schema_version===SCHEMA&&version(c.catalog_version)&&c.units==='metric','Format catalog, schemă, unități sau versiune incompatibilă.');finiteTree(c);
 const maps=Object.fromEntries(Object.entries(COLLECTIONS).map(([k,v])=>[k,index(c[k],v,k)]));const R=maps.recipes,I=maps.ingredients;
 for(const r of R.values()){assert(str(r.name)&&str(r.category)&&str(r.equipment)&&['A','B','C'].includes(r.priority)&&typeof r.selected==='boolean'&&Number.isSafeInteger(r.revision)&&r.revision>=1&&['catalog','draft','detailed','tested','validated'].includes(r.status)&&['missing','estimated','verified'].includes(r.nutrition_status),`Rețetă invalidă: ${r.id}.`);for(const k of ['yield_g','portion_g'])assert(r[k]===null||positive(r[k]),`${r.id}: ${k} invalid.`);}
 for(const i of I.values()){assert(str(i.name)&&i.basis_g===100,`Ingredient invalid: ${i.id}.`);for(const k of NUTRIENTS)assert(i[k]===null||num(i[k]),`${i.id}: ${k} invalid.`);if(i.carb_convention==='total_includes_fiber'&&[i.carbs_total_g,i.fiber_g,i.net_carbs_g].every(num))assert(Math.abs(i.carbs_total_g-i.fiber_g-i.net_carbs_g)<0.06,`Convenție carbohidrați inconsistentă: ${i.id}.`);}
 const edges=new Map([...R.keys()].map(k=>[k,[]]));
 for(const x of maps.recipe_ingredients.values()){assert(R.has(x.recipe_id)&&I.has(x.ingredient_id)&&(!x.component_recipe_id||R.has(x.component_recipe_id)),`Referință lipsă: ${x.id}.`);assert(num(x.quantity)&&num(x.mass_g)&&['g','ml'].includes(x.unit)&&typeof x.include_nutrition==='boolean'&&typeof x.optional==='boolean',`Cantitate invalidă: ${x.id}.`);if(x.component_recipe_id)edges.get(x.recipe_id).push(x.component_recipe_id);}
 const visited=new Set,active=new Set;function walk(id){assert(!active.has(id),'Ciclu de componente: '+id);if(visited.has(id))return;active.add(id);for(const x of edges.get(id))walk(x);active.delete(id);visited.add(id);}for(const id of R.keys())walk(id);
 const seq=new Set;for(const s of maps.recipe_steps.values()){const k=s.recipe_id+'/'+s.step_no;assert(R.has(s.recipe_id)&&Number.isSafeInteger(s.step_no)&&s.step_no>0&&str(s.instruction)&&!seq.has(k),`Pas invalid: ${s.id}.`);seq.add(k);}
 for(const k of ['storage_guidance','meal_prep_templates'])for(const x of maps[k].values())assert(R.has(x.recipe_id),`Referință lipsă: ${k}/${x.recipe_id}.`);
 for(const x of maps.variants.values()){assert(R.has(x.parent_recipe_id)&&positive(x.yield_g)&&positive(x.portion_g)&&Array.isArray(x.ingredients),`Variantă invalidă: ${x.id}.`);for(const y of x.ingredients)assert(I.has(y.ingredient_id)&&num(y.mass_g),`Ingredient variantă invalid: ${x.id}.`);}
 for(const x of maps.meal_combinations.values())for(const k of ['main_recipe_id','side_recipe_id','sauce_recipe_id'])assert(x[k]==null||R.has(x[k]),`Combinație invalidă: ${x.id}.`);
 for(const n of maps.recipe_nutrition.values()){const r=R.get(n.recipe_id);assert(r&&n.revision===r.revision&&n.yield_g===r.yield_g&&n.portion_g===r.portion_g&&positive(n.yield_g)&&positive(n.portion_g),`Nutriție inconsistentă: ${n.recipe_id}.`);const calc=computeNutrition(c,n.recipe_id);assert(calc,`Ingrediente lipsă: ${n.recipe_id}.`);for(const k of NUTRIENTS){for(const [part,expected] of [['batch',calc.batch[k]],['per_100g',calc.per_100g[k]],['per_portion',calc.per_100g[k]===null?null:calc.per_100g[k]*n.portion_g/100]]){const v=n[part]?.[k];assert(expected===null?v===null:num(v)&&Math.abs(v-expected)<=0.02,`Audit nutriție: ${n.recipe_id}/${part}/${k}.`);}}}
 for(const r of R.values())if(['detailed','tested','validated'].includes(r.status)){assert(maps.recipe_nutrition.has(r.id)&&c.recipe_steps.some(s=>s.recipe_id===r.id),`Fișă detaliată incompletă: ${r.id}.`);}
 return c;
}
export function stats(c){const rs=c?.recipes??[];return {selected:rs.filter(r=>r.selected).length,detailed:rs.filter(r=>r.selected&&['detailed','tested','validated'].includes(r.status)).length,bases:rs.filter(r=>!r.selected).length,drafts:rs.filter(r=>r.selected&&r.status==='draft').length};}
export function filterRecipes(c,{query='',category='',equipment='',priority='',status='',favoritesOnly=false,favorites=[]}={}){return (c?.recipes??[]).filter(r=>(!category||r.category===category)&&(!equipment||normalize(r.equipment).includes(normalize(equipment)))&&(!priority||r.priority===priority)&&(!status||r.status===status)&&(!favoritesOnly||favorites.includes(r.id))&&normalize([r.id,r.name,r.category,r.equipment].join(' ')).includes(normalize(query.trim())));}
const children=['recipe_ingredients','recipe_steps','recipe_nutrition','storage_guidance'];
export function planImport(current,incoming){validateCatalog(incoming);if(!current)return {catalog:incoming,added:incoming.recipes.length,updated:0,unchanged:0,retained:0,noOp:false};validateCatalog(current);const cmp=compareVersion(incoming.catalog_version,current.catalog_version);assert(cmp>=0,'Catalog mai vechi; folosește restaurare pentru revenire.');if(equal(current,incoming))return {catalog:current,added:0,updated:0,unchanged:current.recipes.length,retained:0,noOp:true};assert(cmp>0,'Aceeași versiune cu conținut diferit; incrementează versiunea catalogului.');const merged=structuredClone(incoming),old=new Map(current.recipes.map(r=>[r.id,r])),changed=new Set(),added=new Set();let unchanged=0;for(const r of incoming.recipes){const p=old.get(r.id);if(!p){added.add(r.id);continue;}assert(r.revision>=p.revision,`Revizie mai veche: ${r.id}.`);if(r.revision===p.revision){assert(equal(p,r)&&children.every(k=>equal(current[k].filter(x=>x.recipe_id===r.id),incoming[k].filter(x=>x.recipe_id===r.id))),`Conflict la ${r.id}: revizie identică, conținut diferit.`);unchanged++;}else changed.add(r.id);old.delete(r.id);}
 merged.recipes.push(...old.values());for(const k of children)merged[k].push(...current[k].filter(x=>old.has(x.recipe_id)));for(const [k,key] of Object.entries(COLLECTIONS)){if(k==='recipes'||children.includes(k))continue;const keys=new Set(merged[k].map(x=>x[key]));merged[k].push(...current[k].filter(x=>!keys.has(x[key])));}
 // Seed preferences are informational; runtime is never read from catalog import.
 validateCatalog(merged);return {catalog:merged,added:added.size,updated:changed.size,unchanged,retained:old.size,noOp:false};}
export function validateBackup(b){assert(obj(b)&&b.format==='my-keto-backup'&&b.schema_version===SCHEMA&&version(b.app_version)&&compareVersion(b.app_version,APP_VERSION)<=0&&str(b.exported_at)&&Number.isFinite(Date.parse(b.exported_at))&&str(b.device_id)&&obj(b.stores),'Backup incompatibil.');finiteTree(b);const s=b.stores;assert(Object.keys(s).sort().join()===['catalog','meta','runtime'].sort().join(),'Stores necunoscute.');if(s.catalog!==null)validateCatalog(s.catalog);assert(b.catalog_version===(s.catalog?.catalog_version??null),'Versiune backup inconsistentă.');assert(obj(s.runtime)&&Array.isArray(s.runtime.favorites)&&s.runtime.favorites.every(x=>str(x)&&s.catalog?.recipes.some(r=>r.id===x))&&new Set(s.runtime.favorites).size===s.runtime.favorites.length,'Favorite invalide.');for(const k of RUNTIME.filter(k=>!['inventory_lots','shopping_items','shopping_rules','fasting_sessions','progress'].includes(k)))assert(Array.isArray(s.runtime[k])&&s.runtime[k].length===0,`Store ${k} neimplementat în MVP 0.5; restaurare refuzată.`);validateMeals(s.runtime);validateInventory(s.runtime);validateShopping(s.runtime);validateRoutine(s.runtime);assert(Object.keys(s.runtime).every(k=>[...RUNTIME,'favorites','meal_log','meal_templates'].includes(k)),'Runtime necunoscut.');assert(obj(s.meta)&&str(s.meta.device_id)&&s.meta.device_id===b.device_id&&(s.meta.last_backup_at===null||Number.isFinite(Date.parse(s.meta.last_backup_at)))&&Array.isArray(s.meta.import_log),'Metadate backup invalide.');return b;}
export function emptyRuntime(){return {favorites:[],meal_log:[],meal_templates:[],...Object.fromEntries(RUNTIME.map(k=>[k,[]]))};}
export function parseJson(text){assert(typeof text==='string'&&text.length<=10*1024*1024,'Fișier prea mare (max. 10 MB).');try{return JSON.parse(text);}catch{fail('Fișier JSON nevalid.');}}
