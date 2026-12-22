import {applyRoutineChange} from './routine.js';
import {applyShoppingChange} from './shopping.js';
import {applyLotChange,applyMealChange} from './inventory.js';
import {APP_VERSION,SCHEMA,emptyRuntime,validateBackup,planImport} from './domain.js';
const DB='my-keto-lifestyle';
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
export function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{for(const k of ['catalog','runtime','meta'])if(!r.result.objectStoreNames.contains(k))r.result.createObjectStore(k);};r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('Închide celelalte ferestre ale aplicației.'));});}
function completion(t){return new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error??new Error('Tranzacție anulată.'));t.onerror=()=>reject(t.error??new Error('Eroare de salvare.'));});}
export async function readState(db){const t=db.transaction(['catalog','runtime','meta'],'readonly');const [catalog,runtime,meta]=await Promise.all(['catalog','runtime','meta'].map(k=>req(t.objectStore(k).get('state'))));return {catalog:catalog??null,runtime:runtime??emptyRuntime(),meta:meta??{device_id:crypto.randomUUID(),last_backup_at:null,import_log:[]}};}
export async function saveState(db,s,keys=['catalog','runtime','meta']){const t=db.transaction(keys,'readwrite');const done=completion(t);for(const k of keys)t.objectStore(k).put(s[k],'state');await done;}
export async function initialize(db){const keys=['catalog','runtime','meta'],t=db.transaction(keys,'readwrite'),done=completion(t);let s;try{const [catalog,runtime,meta]=await Promise.all(keys.map(k=>req(t.objectStore(k).get('state'))));s={catalog:catalog??null,runtime:runtime??emptyRuntime(),meta:meta??{device_id:crypto.randomUUID(),last_backup_at:null,import_log:[]}};for(const [i,v] of [catalog,runtime,meta].entries())if(v===undefined)t.objectStore(keys[i]).put(s[keys[i]],'state');}catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e;}await done;return s;}
export async function commitCatalog(db,incoming){const t=db.transaction(['catalog','runtime','meta'],'readwrite');const done=completion(t);let result;try{const [catalog,meta]=await Promise.all(['catalog','meta'].map(k=>req(t.objectStore(k).get('state'))));result=planImport(catalog??null,incoming);if(!result.noOp){t.objectStore('catalog').put(result.catalog,'state');t.objectStore('meta').put({...meta,import_log:[...(meta.import_log??[]),{at:new Date().toISOString(),version:incoming.catalog_version,added:result.added,updated:result.updated}].slice(-100)},'state');}}catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e;}await done;return result;}
export async function toggleFavorite(db,id){const t=db.transaction(['runtime','catalog'],'readwrite'),done=completion(t);try{const [runtime,catalog]=await Promise.all(['runtime','catalog'].map(k=>req(t.objectStore(k).get('state'))));if(!catalog?.recipes.some(r=>r.id===id))throw new Error('Rețetă inexistentă.');runtime.favorites=runtime.favorites.includes(id)?runtime.favorites.filter(x=>x!==id):[...runtime.favorites,id];t.objectStore('runtime').put(runtime,'state');}catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e;}await done;}
export function makeBackup(s){return {format:'my-keto-backup',schema_version:SCHEMA,app_version:APP_VERSION,catalog_version:s.catalog?.catalog_version??null,exported_at:new Date().toISOString(),device_id:s.meta.device_id,stores:structuredClone(s)};}
export async function restoreBackup(db,b){validateBackup(b);await saveState(db,b.stores);}

// Runtime mutation is atomic, including meal creation and lot consumption.
async function mutateRuntime(db,transform){
 const t=db.transaction('runtime','readwrite'),done=completion(t);
 try{const store=t.objectStore('runtime'),runtime=await req(store.get('state'));store.put(transform(runtime),'state');}
 catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e;}
 await done;
}
export async function changeMeals(db,key,mealOrId,remove=false){await mutateRuntime(db,r=>applyMealChange(r,key,mealOrId,remove));}
export async function changeLot(db,op){await mutateRuntime(db,r=>applyLotChange(r,op));}

export async function changeShopping(db,op){
 const t=db.transaction(['catalog','runtime'],'readwrite'),done=completion(t);
 try{const store=t.objectStore('runtime'),[runtime,catalog]=await Promise.all([req(store.get('state')),req(t.objectStore('catalog').get('state'))]);store.put(applyShoppingChange(runtime,op,catalog??null),'state');}
 catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e;}await done;
}

export async function changeRoutine(db,op){await mutateRuntime(db,r=>applyRoutineChange(r,op));}
