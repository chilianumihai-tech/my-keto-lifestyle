import {fmt} from './domain.js';
import {METRICS,PERIODS,localInput,parseLocalInput,instantNow,recordedLocal,formatRecorded,elapsedMinutes,durationLabel,measurementsInPeriod,metricSeries,chartCoordinates,lastLoggedMeal} from './routine.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const choices=(obj,selected,label=v=>v)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}"${selected===k?' selected':''}>${esc(label(v))}</option>`).join('');
const formatDate=s=>s.split('-').reverse().join('.');
const input=(id,label,value)=>`<div class="field"><label for="${id}">${label}</label><input type="datetime-local" id="${id}" value="${esc(value)}" required></div>`;
const noteInput=notes=>`<div class="field"><label for="routine-notes">Observații (opțional)</label><textarea id="routine-notes" rows="3" maxlength="1000" placeholder="De ex. contextul zilei, cum te-ai simțit">${esc(notes)}</textarea></div>`;
const parseOriginal=(v,original)=>original&&v===recordedLocal(original.at,original.offset_minutes)?original:parseLocalInput(v);
const original=(at,offset)=>({at,offset_minutes:offset});
export function createRoutineUI({getState,rerender,notify,run,confirm,save,openAssistant=()=>{}}){
 let tab='intervals',form=null,metric='weight_kg',period='30',historyLimit=20,progressLimit=20,clockChanged=false;
 let lastWall=null,lastMono=null;
 const sessions=()=>getState().runtime.fasting_sessions??[],progress=()=>getState().runtime.progress??[],active=()=>sessions().find(s=>s.end_at===null),session=id=>sessions().find(s=>s.id===id),measurement=id=>progress().find(r=>r.id===id);
 function reset(){tab='intervals';form=null;metric='weight_kg';period='30';historyLimit=20;progressLimit=20;clockChanged=false;lastWall=null;lastMono=null;}
 function go(t){tab=t;form=null;location.hash='routine';rerender();}
 function openForm(f){form=f;rerender();document.querySelector('#routine-form')?.scrollIntoView({block:'start'});}
 function sessionForm(mode,r=null,prefill=null){
  const start=r?original(r.start_at,r.start_offset_minutes):prefill,end=r?.end_at?original(r.end_at,r.end_offset_minutes):null;
  return {mode,id:r?.id??null,expected:r?.version??null,start: start?recordedLocal(start.at,start.offset_minutes):localInput(),end:mode==='end'?localInput():end?recordedLocal(end.at,end.offset_minutes):localInput(),startOriginal:start,endOriginal:mode==='end'?null:end,notes:r?.notes??'',activeEdit:mode==='edit'&&r?.end_at===null,fromMeal:!!prefill};
 }
 function progressForm(r=null){const when=r?original(r.measured_at,r.offset_minutes):null;return {mode:r?'progress-edit':'progress-new',id:r?.id??null,expected:r?.version??null,when:when?recordedLocal(when.at,when.offset_minutes):localInput(),whenOriginal:when,values:Object.fromEntries(Object.keys(METRICS).map(k=>[k,r?.[k]??''])),notes:r?.notes??''};}
 function formHTML(){
  if(!form)return '';const f=form;let fields,title;
  if(f.mode.startsWith('progress')){
   title=f.id?'Corectează măsurătoarea':'Înregistrează măsurători';
   fields=input('routine-when','Data și ora măsurării',f.when)+`<div class="routine-fields">${Object.entries(METRICS).map(([k,m])=>`<div class="field"><label for="routine-m-${k}">${m.name} (${m.unit})</label><input id="routine-m-${k}" data-routine-metric="${k}" type="number" inputmode="decimal" min="${m.min}" max="${m.max}" step="${m.step}" value="${esc(f.values[k])}" placeholder="Necompletat"></div>`).join('')}</div><p class="muted">Toate valorile sunt opționale. Completează doar ce ai măsurat sau o observație. O înregistrare pe dată; poți corecta ulterior. Limitele câmpurilor sunt tehnice, nu valori clinice normale.</p>`;
  }else{
   title=({new:'Înregistrează interval anterior',start:'Înregistrează începutul',edit:'Corectează intervalul',end:'Încheie la ora reală'})[f.mode];
   fields=(f.fromMeal?'<p class="hint">Ora este preluată din ultima masă înregistrată, nu dintr-o măsurare automată. Confirmă sau corectează ora reală.</p>':'')+(f.mode==='end'?`<p>Început înregistrat: ${esc(formatRecorded(session(f.id)?.start_at,session(f.id)?.start_offset_minutes))}</p>`:input('routine-start','Data și ora începutului',f.start))+(['new','end'].includes(f.mode)||f.mode==='edit'&&!f.activeEdit?input('routine-end','Data și ora încheierii',f.end):'');
  }
  return `<section class="panel routine-form" id="routine-form"><div class="meal-heading"><h2>${title}</h2><button class="secondary" data-routine-action="cancel">Anulează</button></div>${fields}${noteInput(f.notes)}<p class="muted">Când modifici o oră, este interpretată în fusul orar al dispozitivului. Orele nemodificate își păstrează decalajul original.</p><button class="primary" data-routine-action="save">Salvează local</button></section>`;
 }
 function activeCard(){
  const r=active(),last=lastLoggedMeal(getState().runtime.meal_log);
  if(!r)return `<section class="panel routine-active"><div class="routine-state"><span class="tag neutral">Niciun interval deschis</span></div><h2>Înregistrează un interval</h2><p>Poți nota orele reale dintre mese, fără o durată impusă și fără notificări de prelungire.</p><div class="actions"><button class="primary" data-routine-action="start-now">Înregistrează începutul acum</button><button class="secondary" data-routine-action="start-manual">Alege ora începutului</button></div>${last?`<div class="routine-meal-ref"><p class="muted">Ultima masă din jurnal: ${esc(last.name)} · ${esc(new Date(last.consumed_at).toLocaleString('ro-RO'))}</p><button class="secondary" data-routine-action="use-meal">Folosește ora din jurnal</button></div>`:''}</section>`;
  const mins=elapsedMinutes(r);return `<section class="panel routine-active"><div class="routine-state"><span class="tag neutral">Înregistrare deschisă</span></div><h2>Interval înregistrat</h2><p>Început: <strong>${esc(formatRecorded(r.start_at,r.start_offset_minutes))}</strong></p><div class="routine-elapsed"><small>Timp înregistrat de la început (informativ)</small><strong id="routine-elapsed">${esc(durationLabel(mins))}</strong></div><p id="routine-clock-warning" class="hint" ${mins===null||clockChanged?'':'hidden'}>Ceasul dispozitivului poate fi modificat. Verifică și corectează orele reale; nu continua intervalul din cauza unei erori de ceas.</p><div class="actions"><button class="primary" data-routine-action="end-now" data-id="${esc(r.id)}">Încheie acum</button><button class="secondary" data-routine-action="end-manual" data-id="${esc(r.id)}">Alege ora încheierii</button><button class="text-btn" data-routine-action="edit-session" data-id="${esc(r.id)}">Corectează</button><button class="text-btn" data-routine-action="delete-session" data-id="${esc(r.id)}">Elimină</button></div>${r.notes?`<p class="muted routine-note">${esc(r.notes)}</p>`:''}</section>`;
 }
 function intervalList(){
  const list=sessions().filter(r=>r.end_at!==null).sort((a,b)=>Date.parse(b.start_at)-Date.parse(a.start_at));
  return `<section class="panel"><div class="meal-heading"><h2>Istoric intervale</h2><button class="secondary" data-routine-action="session-new">+ Adaugă interval anterior</button></div>${list.length?`<div class="routine-history">${list.slice(0,historyLimit).map(r=>`<article class="routine-record"><div><strong>${esc(formatRecorded(r.start_at,r.start_offset_minutes))}</strong><small>→ ${esc(formatRecorded(r.end_at,r.end_offset_minutes))}</small>${r.notes?`<p class="routine-note">${esc(r.notes)}</p>`:''}</div><div><strong>${esc(durationLabel(elapsedMinutes(r)))}</strong><div class="actions"><button class="text-btn" data-routine-action="edit-session" data-id="${esc(r.id)}">Editează</button><button class="text-btn" data-routine-action="delete-session" data-id="${esc(r.id)}">Elimină</button></div></div></article>`).join('')}</div>${list.length>historyLimit?`<button class="secondary" data-routine-action="more-sessions">Mai multe (${list.length-historyLimit})</button>`:''}`:'<p class="muted">Nu ai încă intervale încheiate.</p>'}</section>`;
 }
 function intervals(){return `${formHTML()}${activeCard()}<div class="hint routine-guidance">Acesta este un jurnal, nu un program de post. Nu există durată țintă sau obligația de a continua. Postul intermitent nu este potrivit tuturor; discută cu medicul înainte de a-l practica și întrerupe intervalul dacă te simți rău. <a class="text-btn" href="https://www.hopkinsmedicine.org/health/expert-qa/intermittent-fasting-what-is-it-and-how-does-it-work" target="_blank" rel="noopener noreferrer">Informații medicale generale ↗</a></div>${intervalList()}`;}
 function metricCards(rows){
  return `<div class="grid stats routine-stats">${Object.entries(METRICS).map(([k,m])=>{const v=[...rows].reverse().find(r=>r[k]!==null);return `<article class="tile"><small>${m.name}</small><div class="stat">${v?fmt(v[k],1):'—'} ${v?`<small>${m.unit}</small>`:''}</div><p>${v?'La '+formatDate(v.measured_on):'Nicio valoare'}</p></article>`;}).join('')}</div>`;
 }
 function progressPage(){
  const rows=measurementsInPeriod(progress(),period),series=metricSeries(progress(),metric,period);
  return `<div class="actions routine-progress-actions"><button class="primary" data-routine-action="new-progress">+ Înregistrează măsurători</button></div>${formHTML()}<section class="panel"><div class="meal-heading"><h2>Observații și tendințe</h2><div class="field routine-select"><label for="routine-period" class="sr-only">Perioadă</label><select id="routine-period">${choices(PERIODS,period)}</select></div></div><p class="muted">Date introduse de tine, fără evaluare medicală sau ținte automate. Valorile necompletate nu sunt zero.</p>${metricCards(rows)}
 <div class="field"><label for="routine-metric">Indicator în grafic</label><select id="routine-metric">${choices(METRICS,metric,m=>m.name+' ('+m.unit+')')}</select></div>
 ${series.points.length?`<div class="routine-chart"><canvas id="routine-chart" role="img" aria-label="${esc(METRICS[metric].name)}: ${series.points.length} observații. Valorile exacte se găsesc în istoric."></canvas></div><p class="muted">Punctele sunt observații reale, iar spațierea este proporțională cu datele. Nu sunt interpolări sau ținte.</p>`:'<div class="routine-chart-empty">Nu există valori pentru acest indicator în perioada aleasă.</div>'}
 ${series.points.length?`<button class="secondary" data-routine-action="assistant-progress">✦ Discută indicatorul afișat cu ChatGPT</button><p class="muted">Se pregătește local o întrebare cu indicatorul ales, fără observațiile personale sau alte date. Tu decizi dacă o trimiți.</p>`:''}</section>
 <section class="panel"><h2>Istoric măsurători</h2>${rows.length?`<div class="routine-history">${[...rows].reverse().slice(0,progressLimit).map(r=>`<article class="routine-measurement"><div class="meal-heading"><strong>${esc(formatRecorded(r.measured_at,r.offset_minutes))}</strong><div class="actions"><button class="text-btn" data-routine-action="edit-progress" data-id="${esc(r.id)}">Editează</button><button class="text-btn" data-routine-action="delete-progress" data-id="${esc(r.id)}">Elimină</button></div></div><div class="routine-value-grid">${Object.entries(METRICS).map(([k,m])=>`<div><small>${m.name}</small><strong>${r[k]===null?'—':fmt(r[k],1)+' '+m.unit}</strong></div>`).join('')}</div>${r.notes?`<p class="routine-note">${esc(r.notes)}</p>`:''}</article>`).join('')}</div>${rows.length>progressLimit?`<button class="secondary" data-routine-action="more-progress">Mai multe (${rows.length-progressLimit})</button>`:''}`:'<p class="muted">Nu există înregistrări în perioada aleasă.</p>'}</section>`;
 }
 function page(){return `<div class="page-title"><h1>Rutină & progres</h1><p>Jurnalul intervalelor dintre mese și al măsurătorilor personale.</p></div><div class="meal-tabs routine-tabs" role="group" aria-label="Rutină și progres">${[['intervals','Post intermitent'],['progress','Progres']].map(([k,t])=>`<button class="${tab===k?'active':''}" aria-pressed="${tab===k}" data-routine-action="tab" data-tab="${k}">${t}</button>`).join('')}</div>${tab==='intervals'?intervals():progressPage()}`;}
 function draw(){
  const canvas=document.querySelector('#routine-chart');if(!canvas)return;
  const width=Math.max(1,Math.floor(canvas.getBoundingClientRect().width)),height=210,dpr=Math.min(3,globalThis.devicePixelRatio||1);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.scale(dpr,dpr);const series=metricSeries(progress(),metric,period),plot=chartCoordinates(series.points,width,height);if(!plot.points.length)return;
  ctx.font='11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.lineWidth=1;ctx.textAlign='right';ctx.textBaseline='middle';
  for(const tick of plot.ticks){ctx.strokeStyle='#dce4da';ctx.beginPath();ctx.moveTo(plot.left,tick.y);ctx.lineTo(width-plot.right,tick.y);ctx.stroke();ctx.fillStyle='#60756d';ctx.fillText(fmt(tick.value,1),plot.left-5,tick.y);}
  ctx.strokeStyle='#316f62';ctx.lineWidth=2;ctx.beginPath();for(const [i,p] of plot.points.entries()){if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);}ctx.stroke();
  ctx.fillStyle='#316f62';for(const p of plot.points){ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#60756d';ctx.textBaseline='top';const first=plot.points[0],last=plot.points.at(-1);ctx.textAlign='left';ctx.fillText(formatDate(first.date),plot.left,height-23);if(first.date!==last.date){ctx.textAlign='right';ctx.fillText(formatDate(last.date),width-plot.right,height-23);}
 }
 function tick(){
  const el=document.querySelector('#routine-elapsed');if(!el){lastWall=null;lastMono=null;return;}
  const r=active();if(!r)return;
  const wall=Date.now(),mono=globalThis.performance?.now?.()??null;
  if(lastWall!==null&&lastMono!==null&&mono!==null&&Math.abs((wall-lastWall)-(mono-lastMono))>120000)clockChanged=true;
  lastWall=wall;lastMono=mono;
  const minutes=elapsedMinutes(r,wall);el.textContent=durationLabel(minutes);const warning=document.querySelector('#routine-clock-warning');if(warning)warning.hidden=!(clockChanged||minutes===null);
 }
 function handleInput(el){if(!form)return;const key=el.dataset.routineMetric;if(key&&Object.hasOwn(METRICS,key)){form.values[key]=el.value;return;}if(el.id.startsWith('routine-')){const k=el.id.slice(8);if(['start','end','when','notes'].includes(k))form[k]=el.value;}}
 function handleChange(el){if(el.id==='routine-period'){if(Object.hasOwn(PERIODS,el.value)){period=el.value;progressLimit=20;rerender();}return;}if(el.id==='routine-metric'){if(Object.hasOwn(METRICS,el.value)){metric=el.value;rerender();}return;}handleInput(el);}
 function saveOp(op,msg){run(async()=>{await save(op);form=null;if(op.type.startsWith('session_')){clockChanged=false;lastWall=null;lastMono=null;}notify(msg);rerender();});}
 function handleClick(b){
  const a=b.dataset.routineAction,id=b.dataset.id;
  if(a==='tab'){go(b.dataset.tab);return;}
  if(a==='cancel'){form=null;rerender();return;}
  if(a==='start-now'){saveOp({type:'session_add',start:instantNow(),end:null,notes:''},'Începutul a fost înregistrat. Poți încheia oricând.');return;}
  if(a==='start-manual'){openForm(sessionForm('start'));return;}
  if(a==='use-meal'){const m=lastLoggedMeal(getState().runtime.meal_log);if(m){const d=new Date(m.consumed_at);openForm(sessionForm('start',null,original(d.toISOString(),-d.getTimezoneOffset())));}return;}
  if(a==='session-new'){openForm(sessionForm('new'));return;}
  if(a==='edit-session'||a==='end-manual'){const r=session(id);if(r)openForm(sessionForm(a==='end-manual'?'end':'edit',r));return;}
  if(a==='end-now'){const r=session(id);if(r){if(Date.now()<=Date.parse(r.start_at)){notify('Ceasul sau începutul este nevalid. Corectează orele reale sau elimină înregistrarea.',true);return;}saveOp({type:'session_end',id:r.id,expected:r.version,end:instantNow()},'Intervalul a fost încheiat.');}return;}
  if(a==='new-progress'){openForm(progressForm());return;}
  if(a==='edit-progress'){const r=measurement(id);if(r)openForm(progressForm(r));return;}
  if(a==='save'&&form){
   const f=structuredClone(form);let op,msg;
   if(f.mode.startsWith('progress')){const values={};for(const k of Object.keys(METRICS))values[k]=f.values[k]===''?null:Number(f.values[k]);op={type:f.id?'progress_edit':'progress_add',id:f.id,expected:f.expected,when:parseOriginal(f.when,f.whenOriginal),values,notes:f.notes};msg='Măsurătorile au fost salvate local.';}
   else if(f.mode==='end'){op={type:'session_end',id:f.id,expected:f.expected,end:parseOriginal(f.end,f.endOriginal),notes:f.notes};msg='Intervalul a fost încheiat.';}
   else {const isOpen=f.mode==='start'||f.activeEdit;op={type:f.mode==='edit'?'session_edit':'session_add',id:f.id,expected:f.expected,start:parseOriginal(f.start,f.startOriginal),end:isOpen?null:parseOriginal(f.end,f.endOriginal),notes:f.notes};msg='Intervalul a fost salvat local.';}
   saveOp(op,msg);return;
  }
  if(a==='delete-session'||a==='delete-progress'){const r=a==='delete-session'?session(id):measurement(id);if(!r)return;confirm('<h2>Elimini înregistrarea?</h2><p>Ștergerea este locală și nu modifică mesele, inventarul sau alte date.</p>','Elimină',async()=>{await save({type:a==='delete-session'?'session_delete':'progress_delete',id:r.id,expected:r.version});form=null;rerender();notify('Înregistrarea a fost eliminată.');});return;}
  if(a==='more-sessions'){historyLimit+=20;rerender();return;}
  if(a==='more-progress'){progressLimit+=20;rerender();return;}
  if(a==='assistant-progress'){const rows=measurementsInPeriod(progress(),period);if(rows.length)openAssistant(rows,metric,period);}
 }
 return {page,handleInput,handleChange,handleClick,draw,tick,reset,go};
}
