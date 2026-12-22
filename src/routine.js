// Local descriptive routine and measurement records. No goals, prescriptions or scoring.
import {localDate,localTime} from './meals.js';
const assert=(v,msg)=>{if(!v)throw Error(msg)};
const str=(v,max=160)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const note=v=>typeof v==='string'&&v.length<=1000;
const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const dateValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const offsetValid=v=>Number.isInteger(v)&&Math.abs(v)<=840;
const timestamp=v=>typeof v==='number'&&Number.isFinite(v);
const MAX=10000;
export const METRICS={
 weight_kg:{name:'Greutate',unit:'kg',min:0.1,max:1000,step:0.1},
 waist_cm:{name:'Circumferință talie',unit:'cm',min:0.1,max:500,step:0.1},
 resting_hr_bpm:{name:'Puls de repaus',unit:'bpm',min:1,max:300,step:1},
 sleep_hours:{name:'Somn',unit:'h',min:0,max:24,step:0.1}
}; // Wide data-entry limits only; not clinical reference ranges.
export const PERIODS={30:'Ultimele 30 zile',90:'Ultimele 90 zile',365:'Ultimele 365 zile',all:'Tot istoricul'};
export function localInput(d=new Date()){return localDate(d)+'T'+localTime(d);}
export function parseLocalInput(v){
 assert(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v),'Introdu o dată și o oră valide.');
 const d=new Date(v);assert(Number.isFinite(d.getTime())&&localInput(d)===v,'Data/ora nu există în fusul orar local.');
 return {at:d.toISOString(),offset_minutes:-d.getTimezoneOffset()};
}
export function instantNow(now=Date.now()){assert(timestamp(now),'Ceasul dispozitivului este invalid.');const d=new Date(now);return {at:d.toISOString(),offset_minutes:-d.getTimezoneOffset()};}
export function recordedLocal(at,offset){
 assert(iso(at)&&offsetValid(offset),'Dată sau fus invalid.');
 return new Date(Date.parse(at)+offset*60000).toISOString().slice(0,16);
}
export function offsetLabel(offset){const a=Math.abs(offset);return 'UTC'+(offset<0?'−':'+')+String(Math.floor(a/60)).padStart(2,'0')+':'+String(a%60).padStart(2,'0');}
export function formatRecorded(at,offset){
 if(at==null)return '—';
 const s=recordedLocal(at,offset);return s.slice(8,10)+'.'+s.slice(5,7)+'.'+s.slice(0,4)+' · '+s.slice(11)+' ('+offsetLabel(offset)+')';
}
export function elapsedMinutes(s,now=Date.now()){const end=s.end_at===null?now:Date.parse(s.end_at),start=Date.parse(s.start_at);return Number.isFinite(end)&&Number.isFinite(start)&&end>=start?Math.floor((end-start)/60000):null;}
export function durationLabel(m){if(m===null||!Number.isFinite(m)||m<0)return 'Verifică orele';const h=Math.floor(m/60);return (h?h+' h ':'')+String(m%60).padStart(h?2:1,'0')+' min';}
function checkBase(row){assert(row&&str(row.id)&&str(row.version)&&iso(row.created_at)&&iso(row.updated_at)&&note(row.notes),'Înregistrare nevalidă.');}
function checkSession(s){
 checkBase(s);assert(iso(s.start_at)&&offsetValid(s.start_offset_minutes),'Început invalid.');
 assert(s.end_at===null?s.end_offset_minutes===null:iso(s.end_at)&&offsetValid(s.end_offset_minutes)&&Date.parse(s.end_at)>Date.parse(s.start_at),'Sfârșitul trebuie să fie după început.');
 assert(!Object.hasOwn(s,'target_hours'),'Această versiune nu gestionează obiective de durată.');
 return s;
}
function checkMeasurement(r){
 checkBase(r);assert(iso(r.measured_at)&&offsetValid(r.offset_minutes)&&dateValid(r.measured_on)&&recordedLocal(r.measured_at,r.offset_minutes).slice(0,10)===r.measured_on,'Dată de măsurare invalidă.');
 let contains=false;
 for(const [key,m] of Object.entries(METRICS)){const v=r[key];assert(v===null||typeof v==='number'&&Number.isFinite(v)&&v>=m.min&&v<=m.max&&Math.abs(v/m.step-Math.round(v/m.step))<1e-6,'Valoare invalidă pentru '+m.name+'.');if(v!==null)contains=true;}
 assert(contains||r.notes.trim(),'Înregistrează cel puțin o măsurătoare sau o observație.');
 return r;
}
function validateRows(runtime){
 const sessions=runtime.fasting_sessions,progress=runtime.progress;
 assert(Array.isArray(sessions)&&sessions.length<=MAX&&Array.isArray(progress)&&progress.length<=MAX,'Colecție rutină nevalidă.');
 const ids=new Set,days=new Set;for(const r of progress){checkMeasurement(r);assert(!ids.has(r.id)&&!days.has(r.measured_on),'Măsurătoare duplicată pentru ziua selectată.');ids.add(r.id);days.add(r.measured_on);}
 for(const s of sessions){checkSession(s);assert(!ids.has(s.id),'ID înregistrare duplicat.');ids.add(s.id);}
 const sorted=[...sessions].sort((a,b)=>Date.parse(a.start_at)-Date.parse(b.start_at));
 for(let i=1;i<sorted.length;i++){const prev=sorted[i-1];assert(prev.end_at!==null&&Date.parse(prev.end_at)<=Date.parse(sorted[i].start_at),'Intervalele se suprapun sau există mai multe intervale deschise.');}
 return runtime;
}
export const validateRoutine=validateRows;
const uuid=()=>crypto.randomUUID();
const base=(notes,now)=>({id:uuid(),version:uuid(),created_at:new Date(now).toISOString(),updated_at:new Date(now).toISOString(),notes});
const touch=(r,now)=>{r.version=uuid();r.updated_at=new Date(now).toISOString();};
const expected=(r,op)=>assert(r&&r.version===op.expected,'Înregistrarea a fost modificată. Reîncarcă aplicația.');
function validateInstant(o,now){assert(o&&iso(o.at)&&offsetValid(o.offset_minutes)&&Date.parse(o.at)<=now,'Data nu poate fi în viitor. Verifică ceasul dispozitivului.');return o;}
function getSession(op,now){
 const start=validateInstant(op.start,now),end=op.end===null?null:validateInstant(op.end,now);
 return checkSession({...base(op.notes,now),start_at:start.at,start_offset_minutes:start.offset_minutes,end_at:end?.at??null,end_offset_minutes:end?.offset_minutes??null});
}
function getMeasurement(op,now){
 const when=validateInstant(op.when,now),measured_on=recordedLocal(when.at,when.offset_minutes).slice(0,10),fields={};
 for(const key of Object.keys(METRICS))fields[key]=op.values?.[key]??null;
 return checkMeasurement({...base(op.notes,now),measured_at:when.at,offset_minutes:when.offset_minutes,measured_on,...fields});
}
export function applyRoutineChange(runtime,op,now=Date.now()){
 assert(timestamp(now),'Ceas nevalid.');
 const next=structuredClone(runtime),sessions=next.fasting_sessions??(next.fasting_sessions=[]),progress=next.progress??(next.progress=[]);
 const session=sessions.find(s=>s.id===op.id),measurement=progress.find(r=>r.id===op.id);
 if(op.type==='session_add'){sessions.push(getSession(op,now));}
 else if(op.type==='session_end'){
  expected(session,op);assert(session.end_at===null,'Intervalul este deja încheiat.');const end=validateInstant(op.end,now);
  Object.assign(session,{end_at:end.at,end_offset_minutes:end.offset_minutes});if(op.notes!==undefined)session.notes=op.notes;touch(session,now);
 }else if(op.type==='session_edit'){
  expected(session,op);const row=getSession(op,now);assert((session.end_at===null)===(row.end_at===null),'Încheie intervalul prin acțiunea dedicată.');
  Object.assign(session,{start_at:row.start_at,start_offset_minutes:row.start_offset_minutes,end_at:row.end_at,end_offset_minutes:row.end_offset_minutes,notes:row.notes});touch(session,now);
 }else if(op.type==='session_delete'){expected(session,op);next.fasting_sessions=sessions.filter(r=>r.id!==op.id);}
 else if(op.type==='progress_add'){progress.push(getMeasurement(op,now));}
 else if(op.type==='progress_edit'){
  expected(measurement,op);const r=getMeasurement(op,now);for(const k of ['measured_at','offset_minutes','measured_on','notes',...Object.keys(METRICS)])measurement[k]=r[k];touch(measurement,now);
 }else if(op.type==='progress_delete'){expected(measurement,op);next.progress=progress.filter(r=>r.id!==op.id);}
 else throw Error('Operație rutină necunoscută.');
 return validateRows(next);
}
const shift=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
export function measurementsInPeriod(rows,period,today=localDate()){
 assert(dateValid(today)&&Object.hasOwn(PERIODS,period),'Perioadă invalidă.');
 const from=period==='all'?'0000-01-01':shift(today,1-Number(period));
 return rows.filter(r=>period==='all'||r.measured_on>=from&&r.measured_on<=today).sort((a,b)=>a.measured_on.localeCompare(b.measured_on));
}
export function metricSeries(rows,key,period='all',today=localDate()){
 assert(Object.hasOwn(METRICS,key),'Indicator invalid.');
 const points=measurementsInPeriod(rows,period,today).filter(r=>r[key]!==null).map(r=>({date:r.measured_on,value:r[key]}));
 return {points,latest:points.at(-1)??null,first:points[0]??null};
}
export function chartCoordinates(points,width,height){
 if(!points.length)return {points:[],ticks:[],min:null,max:null};
 const left=49,right=12,top=13,bottom=32,plotW=Math.max(1,width-left-right),plotH=Math.max(1,height-top-bottom);
 const values=points.map(p=>p.value),a=Math.min(...values),b=Math.max(...values),pad=Math.max((b-a)*.12,Math.abs(a)*.015,.1);
 const lo=Math.max(0,a-pad),hi=b+pad,first=Date.parse(points[0].date),last=Date.parse(points.at(-1).date);
 const projected=points.map(p=>({...p,x:left+(first===last ? 0.5 :(Date.parse(p.date)-first)/(last-first))*plotW,y:top+(hi-p.value)/(hi-lo)*plotH}));
 const ticks=[0,1,2,3].map(i=>({value:lo+(hi-lo)*i/3,y:top+plotH*(1-i/3)}));
 return {points:projected,ticks,min:lo,max:hi,left,right,top,bottom};
}
export function lastLoggedMeal(meals,now=Date.now()){
 return [...(meals??[])].filter(m=>Number.isFinite(Date.parse(m.consumed_at))&&Date.parse(m.consumed_at)<=now).sort((a,b)=>Date.parse(b.consumed_at)-Date.parse(a.consumed_at))[0]??null;
}
