// Pure shopping calculations; quantities in original metric units, no density conversions.
import {localDate} from './meals.js';
import {roundG,sortLots,applyLotChange} from './inventory.js';
export const UNITS={g:'g',ml:'ml',buc:'buc.'};
export const CATEGORIES={produce:'Legume, verdețuri',dairy:'Lactate și ouă',protein:'Carne, pește și conserve',pantry:'Cămară și condimente',keto:'Produse keto',other:'Altele'};
export const KINDS={ingredient:'Ingredient din catalog',product:'Produs din catalog',manual:'Aliment manual'};
const assert=(v,m)=>{if(!v)throw Error(m)};
const str=(v,max=160)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const text=(v,max)=>typeof v==='string'&&v.length<=max;
const has=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const num=(v,min=0,max=100000)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(v-roundG(v))<1e-7;
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const norm=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ro');
const key=(r,unit='g')=>JSON.stringify([r.kind,r.kind==='manual'?norm(r.name):r.source_id,unit]);
const add=(a,b)=>roundG(a+b);
const qty=v=>Math.ceil((v-1e-9)*100)/100; // round purchase quantities up to a hundredth of unit
export function categoryFor(ref){
 const n=ref.source_id;
 if(ref.kind==='ingredient'){
  if(['I01','I07','I08','I14','I17','I18','I21','I22','I27','I28','I29','I30'].includes(n))return 'produce';
  if(['I03','I09','I10','I15','I24'].includes(n))return 'dairy';
  return 'pantry';
 }
 if(ref.kind==='product'){
  if(['PR01','PR02','PR03'].includes(n))return 'keto';
  if(['PR04','PR05'].includes(n))return 'protein';
  if(n==='PR06')return 'dairy';if(n==='PR07')return 'produce';
 }
 return 'other';
}
function validateRef(ref){
 assert(ref&&has(KINDS,ref.kind)&&str(ref.name)&&(ref.kind==='manual'?ref.source_id===null:str(ref.source_id)),'Aliment invalid.');
 return ref;
}
export function shoppingRef(c,kind,id,name=''){
 if(kind==='manual')return validateRef({kind,source_id:null,name:String(name).trim()});
 const r=c?.[kind==='ingredient'?'ingredients':kind==='product'?'products':'']?.find(x=>x.id===id);
 assert(r,'Alege un aliment din catalog.');
 return validateRef({kind,source_id:id,name:r.name});
}
function validateItem(r){
 validateRef(r);assert(str(r.id)&&str(r.version)&&iso(r.created_at)&&iso(r.updated_at)&&has(UNITS,r.unit)&&num(r.quantity,.01)&&(r.unit!=='buc'||Number.isInteger(r.quantity))&&has(CATEGORIES,r.category)&&text(r.notes,500)&&typeof r.checked==='boolean','Poziție cumpărături invalidă.');
 assert(r.received_lot_id===null||str(r.received_lot_id)&&r.checked&&iso(r.received_at),'Recepție invalidă.');
 assert(r.received_lot_id!==null||r.received_at===null,'Recepție inconsistentă.');
 assert(['manual','plan','rule'].includes(r.origin),'Proveniență invalidă.');
 return r;
}
function validateRule(r){
 validateRef(r);assert(str(r.id)&&str(r.version)&&iso(r.created_at)&&iso(r.updated_at)&&num(r.min_g,.01)&&num(r.target_g,r.min_g)&&has(CATEGORIES,r.category)&&text(r.notes,500),'Prag sau țintă de reaprovizionare invalidă.');
 return r;
}
export function validateShopping(runtime){
 const items=runtime.shopping_items,rules=Object.hasOwn(runtime,'shopping_rules')?runtime.shopping_rules:[];
 assert(Array.isArray(items)&&items.length<=2000&&Array.isArray(rules)&&rules.length<=500,'Colecție cumpărături invalidă.');
 const ids=new Set,receipts=new Set,ruleKeys=new Set,lotMap=new Map((runtime.inventory_lots??[]).map(l=>[l.id,l]));
 for(const r of items){validateItem(r);assert(!ids.has(r.id),'Poziție duplicată.');ids.add(r.id);if(r.received_lot_id){const l=lotMap.get(r.received_lot_id);assert(l&&key(l.item)===key(r)&&!receipts.has(l.id),'Lot recepționat nevalid sau repetat.');receipts.add(l.id);}}
 for(const r of rules){validateRule(r);assert(!ids.has(r.id)&&!ruleKeys.has(key(r)),'Regulă de reaprovizionare duplicată.');ids.add(r.id);ruleKeys.add(key(r));}
 return runtime;
}
function match(ref,l){return key(ref)===key(l.item)}
function eligible(l,ref,opt,today,fresh=false){
 if(!(l.quantity_remaining_g>0)||l.due_date&&l.due_date<today||!l.due_date&&!opt.unknown||l.location==='freezer'&&(!opt.frozen||fresh))return false;
 if(ref.kind==='ingredient'&&l.food_state==='cooked')return false;
 if(ref.kind==='recipe'&&ref.source_id==='B01'&&l.food_state!=='raw')return false;
 if(ref.kind==='recipe'&&ref.source_id!=='B01'&&l.food_state==='raw')return false;
 if(fresh&&l.events?.some(e=>e.kind==='move'&&e.reason.includes('Congelator')))return false;
 return true;
}
function poolFor(lots){return sortLots(lots).map(l=>({l,remaining:l.quantity_remaining_g}));}
function available(pool,ref,opt,today,fresh=false){return pool.filter(p=>match(ref,p.l)&&eligible(p.l,ref,opt,today,fresh)).reduce((s,p)=>add(s,p.remaining),0);}
function take(pool,ref,n,opt,today,fresh=false){
 let used=0;for(const p of pool){if(!match(ref,p.l)||!eligible(p.l,ref,opt,today,fresh)||p.remaining<=0)continue;const v=Math.min(p.remaining,roundG(n-used));p.remaining=roundG(p.remaining-v);used=add(used,v);if(used>=n)break;}return used;
}
const recipeRef=r=>({kind:'recipe',source_id:r.id,name:r.name});
export function recipePlan(c,lots,requests,opt={},today=localDate()){
 assert(c&&Array.isArray(requests)&&requests.length&&requests.length<=71,'Alege cel puțin o rețetă (max. 71).');
 const pool=poolFor(lots),needs=new Map,results=[],warnings=new Set,components=[],seen=new Set;
 const warn=s=>warnings.add(s);
 function requireIngredient(ref,n,unit){
  if(n<=0)return;const k=key(ref,unit),a=needs.get(k)??{...ref,unit,category:categoryFor(ref),required:0};
  a.required+=n;needs.set(k,a);
 }
 function expand(r,grams,path=[]){
  if(grams<=0)return;
  assert(path.length<20&&!path.includes(r.id),'Ciclu sau adâncime excesivă.');
  const rows=c.recipe_ingredients.filter(i=>i.recipe_id===r.id&&i.include_nutrition);
  if(!r.yield_g||!rows.length){warn(r.id+' · '+r.name+': fișă fără gramaje complete; verifică manual necesarul.');return;}
  for(const row of rows){
   if(row.optional&&!opt.optional)continue;
   const n=row.quantity*grams/r.yield_g;if(!Number.isFinite(n)||n<0||n>10000000)throw Error('Cantitate plan prea mare.');
   if(row.component_recipe_id){
    const child=c.recipes.find(x=>x.id===row.component_recipe_id);assert(child&&row.unit==='g','Componentă fără gramaj.');
    // G31 requires fresh B01; no frozen or previously moved from freezer.
    const fresh=r.id==='G31';const target=qty(n),used=take(pool,recipeRef(child),target,opt,today,fresh);
    components.push({id:child.id,name:child.name,parent:r.id,required:target,stock:used,make:roundG(target-used)});
    expand(child,roundG(target-used),[...path,r.id]);
   }else requireIngredient(shoppingRef(c,'ingredient',row.ingredient_id),n,row.unit);
  }
 }
 // Reserve desired existing finished stock first; cannot spend it twice as a component.
 for(const req of requests){
  const r=c.recipes.find(x=>x.id===req.id);assert(r&&!seen.has(req.id)&&num(req.grams,.01)&&['prepare','target'].includes(req.mode),'Plan rețetă invalid sau duplicat.');
  seen.add(req.id);const used=req.mode==='target'?take(pool,recipeRef(r),req.grams,opt,today,r.id==='G31'):0;
  results.push({id:r.id,name:r.name,mode:req.mode,target:req.grams,stock:used,make:roundG(req.grams-used)});
 }
 // Fresh component requirements take priority over other recipes.
 for(const x of [...results].sort((a,b)=>Number(b.id==='G31')-Number(a.id==='G31')))expand(c.recipes.find(r=>r.id===x.id),x.make);
 const rows=[...needs.values()].map(a=>{
  const required=qty(a.required);assert(num(required,.01),'Necesar prea mare; împarte planul.');
  const stock=a.unit==='g'?take(pool,a,required,opt,today):0;
  return {...a,required,stock,quantity:roundG(required-stock)};
 }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name,'ro'));
 // No ml / g conversion or automatic pack rounding.
 if(rows.some(r=>r.unit!=='g'))warn('Cantitățile în ml rămân separate de stocul cântărit în g. Verifică manual.');
 return {recipes:results,components,rows,warnings:[...warnings]};
}
export function rulePlan(rules,lots,opt={},today=localDate()){
 const pool=poolFor(lots);
 return rules.map(r=>{const stock=available(pool,r,opt,today),physical=lots.filter(l=>match(r,l)&&l.quantity_remaining_g>0).reduce((s,l)=>add(s,l.quantity_remaining_g),0);
  return {...r,unit:'g',stock,physical,required:r.target_g,quantity:stock<r.min_g?roundG(r.target_g-stock):0};
 });
}
const stamp=()=>new Date().toISOString();
const version=()=>crypto.randomUUID();
const touch=r=>{r.version=version();r.updated_at=stamp();return r;};
function makeItem(ref,quantity,unit,category,notes,origin='manual'){
 return validateItem({...validateRef(ref),id:version(),version:version(),created_at:stamp(),updated_at:stamp(),quantity,unit,category,notes,origin,checked:false,received_lot_id:null,received_at:null});
}
function makeRule(ref,min_g,target_g,category,notes){return validateRule({...validateRef(ref),id:version(),version:version(),created_at:stamp(),updated_at:stamp(),min_g,target_g,category,notes});}
function expected(r,op){assert(r&&r.version===op.expected,'Poziția a fost modificată. Reîncarcă aplicația.');}
function mergeSuggestions(items,rows,origin){
 for(const a of rows){if(!a.quantity)continue;
  const pending=items.filter(r=>!r.checked&&key(r,r.unit)===key(a,a.unit));
  const sum=pending.reduce((s,r)=>add(s,r.quantity),0);
  const delta=roundG(a.quantity-sum);if(delta<=0)continue;
  // Existing pending rows represent quantities already on the list, not stock.
  const old=pending.find(r=>r.origin===origin);
  if(old){old.quantity=add(old.quantity,delta);touch(old);}
  else items.push(makeItem({kind:a.kind,source_id:a.source_id,name:a.name},delta,a.unit,a.category,origin==='plan'?'Necesar din plan; verifică cantitatea la cumpărare.':'Necesar pentru pragul de stoc.',origin));
 }
}
export function applyShoppingChange(runtime,op,c=null,today=localDate()){
 let next=structuredClone(runtime);let items=next.shopping_items??(next.shopping_items=[]),rules=next.shopping_rules??(next.shopping_rules=[]);
 if(op.type==='add'||op.type==='edit'){
  const ref=shoppingRef(c,op.ref.kind,op.ref.source_id,op.ref.name);
  const row=makeItem(ref,op.quantity,op.unit,op.category,op.notes);
  if(op.type==='add')items.push(row);
  else {const old=items.find(r=>r.id===op.id);expected(old,op);assert(!old.received_lot_id,'Poziția a fost recepționată.');Object.assign(old,{...ref,quantity:row.quantity,unit:row.unit,category:row.category,notes:row.notes});touch(old);}
 }else if(op.type==='check'||op.type==='delete'){
  const r=items.find(x=>x.id===op.id);expected(r,op);
  if(op.type==='delete')next.shopping_items=items.filter(x=>x.id!==op.id);
  else{assert(!r.received_lot_id,'Poziția recepționată rămâne bifată.');assert(typeof op.checked==='boolean','Stare invalidă.');r.checked=op.checked;touch(r);}
 }else if(op.type==='clear_checked'){next.shopping_items=items.filter(x=>!x.checked);}
 else if(op.type==='rule_add'||op.type==='rule_edit'){
  const ref=shoppingRef(c,op.ref.kind,op.ref.source_id,op.ref.name);
  const row=makeRule(ref,op.min_g,op.target_g,op.category,op.notes);
  if(op.type==='rule_add')rules.push(row);else{const old=rules.find(r=>r.id===op.id);expected(old,op);Object.assign(old,{...ref,min_g:row.min_g,target_g:row.target_g,category:row.category,notes:row.notes});touch(old);}
 }else if(op.type==='rule_delete'){const r=rules.find(x=>x.id===op.id);expected(r,op);next.shopping_rules=rules.filter(x=>x.id!==op.id);}
 else if(op.type==='plan'||op.type==='rules'){
  const p=op.type==='plan'?recipePlan(c,next.inventory_lots,op.requests,op.options,today):rulePlan(rules,next.inventory_lots,op.options,today);
  assert(JSON.stringify(p)===op.preview,'Stocul sau planul s-a modificat. Reîncarcă și recalculează.');
  mergeSuggestions(items,op.type==='plan'?p.rows:p,op.type==='plan'?'plan':'rule');
 }else if(op.type==='receive'){
  const r=items.find(x=>x.id===op.id);expected(r,op);assert(!r.received_lot_id,'Poziția a fost deja recepționată.');
  assert(op.lot&&key(op.lot.item)===key(r),'Alimentul din lot nu corespunde poziției de cumpărături.');
  r.checked=true;r.received_lot_id=op.lot.id;r.received_at=stamp();touch(r);
  next=applyLotChange(next,{type:'create',lot:op.lot},today);
 }else throw Error('Operație cumpărături necunoscută.');
 validateShopping(next);return next;
}
export function listText(items){
 return Object.entries(CATEGORIES).map(([k,t])=>{const rows=items.filter(x=>!x.checked&&x.category===k);return rows.length?t+'\n'+rows.map(r=>'- '+r.name+': '+new Intl.NumberFormat('ro-RO',{maximumFractionDigits:2}).format(r.quantity)+' '+UNITS[r.unit]+(r.notes?' ('+r.notes+')':'')).join('\n'):'';}).filter(Boolean).join('\n\n');
}
