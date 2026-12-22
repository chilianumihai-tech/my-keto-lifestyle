import {TOPICS,CHATGPT_URL,buildPrompt} from './assistant.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initial=()=>({topic:'cook',question:'',context:null,includeContext:false,garminLink:'',back:'#home'});
export function createAssistantUI({rerender,notify}){
 let draft=initial();
 const $=s=>document.querySelector(s);
 const prompt=()=>buildPrompt(draft);
 function page(){
 let result='',error='';try{result=prompt();}catch(e){error=e.message;}
 const contextual=draft.context;
 return `<div class="page-title assistant-title"><h1>My Keto Assistant</h1><p>Pregătește întrebări personalizate pentru ChatGPT, folosind numai datele pe care le selectezi.</p></div>
 <div class="assistant-privacy"><span class="privacy-dot"></span><div><strong>Generare locală, controlul tău</strong><p>Întrebarea rămâne în aplicație până când o copiezi și o trimiți tu în ChatGPT. Nu sunt folosite chei API, servere suplimentare sau încărcări automate.</p></div></div>
 <div class="two-col assistant-main"><div class="stack">
 <section class="panel"><h2>Cu ce te pot ajuta?</h2><div class="assistant-topics" role="group" aria-label="Tip de întrebare">${TOPICS.map(t=>`<button data-assistant-action="topic" data-topic="${t.id}" aria-pressed="${draft.topic===t.id}" class="assistant-topic ${draft.topic===t.id?'active':''}"><span class="assistant-topic-icon" aria-hidden="true">${t.icon}</span><span><strong>${esc(t.title)}</strong><small>${esc(t.description)}</small></span></button>`).join('')}</div></section>
 <section class="panel"><h2>Contextul întrebării</h2>
 ${contextual?`<div class="assistant-selected"><div><strong>${esc(contextual.label)}</strong><small>${contextual.kind==='recipe'?'Rețetă selectată':contextual.kind==='day'?'Zi selectată din jurnal':contextual.kind==='inventory'?'Loturi selectate din inventar':contextual.kind==='progress'?'Indicator de progres selectat':'Masă selectată'}</small></div><button class="text-btn" data-assistant-action="remove-context">Elimină</button></div><label class="checkline assistant-check"><input type="checkbox" id="assistant-include" ${draft.includeContext?'checked':''}> Include detaliile selectate în întrebare</label>`:'<p class="muted">Niciun context selectat. Poți deschide Asistentul din rețetar, mese, stoc sau progres.</p>'}
 ${draft.topic==='garmin'?`<div class="field"><label for="assistant-garmin">Link de activitate Garmin Connect (opțional)</label><input type="text" id="assistant-garmin" inputmode="url" maxlength="500" value="${esc(draft.garminLink)}" placeholder="https://connect.garmin.com/modern/activity/…"></div><p class="muted">Lipește linkul sau mesajul distribuit de Garmin. Aplicația nu se conectează la Garmin și nu descarcă automat datele. Poți adăuga mai jos statisticile văzute sau înclinația benzii.</p>`:''}
 <div class="field assistant-question-field"><label for="assistant-question">${draft.topic==='garmin'?'Întrebarea mea / observații, puls, durată, înclinație':'Întrebarea mea / detalii suplimentare (opțional)'}</label><textarea id="assistant-question" rows="5" maxlength="3000" placeholder="${draft.topic==='garmin'?'Ex. compară ritmul și pulsul; înclinație 4%':'Ex. adaptează preparatul pentru Ninja, fără parmezan'}">${esc(draft.question)}</textarea></div>
 <div class="actions"><button class="secondary" data-assistant-action="reset">Întrebare nouă</button>${contextual?`<a class="text-btn" href="${esc(draft.back)}">Înapoi la sursă</a>`:''}</div>
 </section></div>
 <div class="stack assistant-preview-column"><section class="panel assistant-preview-panel"><div class="assistant-preview-header"><h2>Previzualizează întrebarea</h2><span class="tag neutral">Text local</span></div><p class="muted">Verifică textul înainte de a-l copia. Poate conține informații despre alimentație sau antrenamente.</p>
 <p id="assistant-error" role="alert" class="hint" ${error?'':'hidden'}>${esc(error)}</p>
 <label class="sr-only" for="assistant-preview">Textul care va fi copiat</label>
 <textarea id="assistant-preview" rows="15" readonly spellcheck="false">${esc(result)}</textarea>
 <div class="assistant-send actions"><button class="primary" data-assistant-action="copy" ${error?'disabled':''}>1. Copiază întrebarea</button><a class="secondary" href="${CHATGPT_URL}" target="_blank" rel="noopener noreferrer">2. Deschide ChatGPT ↗</a></div>
 <p id="assistant-copy-status" class="muted" role="status" aria-live="polite">Lipește textul în conversația ChatGPT dorită și trimite-l numai când ești gata. Ai nevoie de internet pentru răspuns.</p></section>
 <section class="panel"><h3>Ce se păstrează?</h3><p>Întrebarea în lucru este temporară, nu intră în backup. Rețetarul, mesele și jurnalul rămân în baza locală. Promptul nu deschide automat o conversație și nu transmite date prin link.</p></section></div></div>`;
 }
 function refreshPreview(){
 const el=$('#assistant-preview'),error=$('#assistant-error'),copy=$('[data-assistant-action="copy"]');
 if(!el||!error||!copy)return;
 try{el.value=prompt();error.textContent='';error.hidden=true;copy.disabled=false;}
 catch(e){el.value='';error.textContent=e.message;error.hidden=false;copy.disabled=true;}
 const status=$('#assistant-copy-status');if(status)status.textContent='Verifică textul, apoi copiază-l și lipește-l în ChatGPT.';
 }
 function open(context,topic,back='#home'){
 draft={...initial(),context:context?structuredClone(context):null,includeContext:!!context,topic:TOPICS.some(t=>t.id===topic)?topic:'cook',back:/^#(?:recipe\/[^\s"'<>]+|meals|calculator|inventory|routine|home)$/.test(back)?back:'#home'};
 location.hash='assistant';rerender();
 }
 function reset(){draft=initial();}
 async function handleClick(el){
 const a=el.dataset.assistantAction;
 if(a==='topic'){if(TOPICS.some(t=>t.id===el.dataset.topic)){draft.topic=el.dataset.topic;rerender();}return;}
 if(a==='remove-context'){draft.context=null;draft.includeContext=false;rerender();return;}
 if(a==='reset'){reset();rerender();return;}
 if(a==='copy'){
 let value;try{value=prompt();}catch(e){notify(e.message,true);return;}
 const status=$('#assistant-copy-status');
 try{
 if(!navigator.clipboard?.writeText)throw Error('Clipboard API indisponibil');
 await navigator.clipboard.writeText(value);
 if(status)status.textContent='Întrebarea a fost copiată. Deschide ChatGPT și lipește-o.';
 }catch{
 const preview=$('#assistant-preview');if(preview){preview.focus();preview.select();preview.setSelectionRange?.(0,preview.value.length);}
 if(status)status.textContent='Copierea automată nu a fost permisă. Textul este selectat: folosește Copiază din meniul dispozitivului.';
 }
 }
 }
 function handleInput(el){
 if(el.id==='assistant-question'){draft.question=el.value.slice(0,3000);refreshPreview();}
 else if(el.id==='assistant-garmin'){draft.garminLink=el.value.slice(0,500);refreshPreview();}
 else if(el.id==='assistant-include'){draft.includeContext=el.checked;refreshPreview();}
 }
 return {page,open,reset,handleClick,handleInput,prompt};
}
