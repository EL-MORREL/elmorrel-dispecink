import {replacementButton} from './attendance-replace.js?v=workspace-2';
import {esc,localDate,time} from './data.js?v=workspace-2';
import {pragueToday} from './arrival-order.js?v=office-workflow-1';
const attendanceKey=(worker,job,date)=>JSON.stringify([worker,job,date]);
// Build once for a bulk check; never retain this index across data changes.
export function missingAttendanceIndex(state){
 const rows=new Map(),historical=new Set();
 for(const row of state.attendance){const key=attendanceKey(row.worker,row.job,localDate(row.start));if(!rows.has(key))rows.set(key,[]);rows.get(key).push(row);}
 for(const row of state.extras?.historicalHours||[])historical.add(attendanceKey(row.worker_id,row.job_id,row.date));
 return {rows,historical};
}
export function missingAttendance(state,a,today=pragueToday(),index=null){
 if(!a?.worker||a.date>=today)return null;
 const key=attendanceKey(a.worker,a.job,a.date),rows=index?(index.rows.get(key)||[]):state.attendance.filter(t=>t.worker===a.worker&&t.job===a.job&&localDate(t.start)===a.date);
 const open=rows.find(t=>!t.end);if(open)return {record:open};
 if(rows.length||(index?index.historical.has(key):(state.extras?.historicalHours||[]).some(t=>t.worker_id===a.worker&&t.job_id===a.job&&t.date===a.date)))return null;
 return {record:null};
}
export function missingAttendanceMarkup(state,a,manager){const missing=manager&&missingAttendance(state,a);return missing?'<div class="warning" style="padding:8px"><strong>'+ (missing.record?'Chybí odchod':'Chybí příchod a odchod')+'</strong><br><button type="button" class="secondary" data-missing-attendance="'+esc(a.id)+'">Doplnit / podle kolegy</button></div>':'';}
const localInput=v=>v?localDate(v)+'T'+time(v):'';
export function installMissingAttendance(ctx){
 const dialog=document.body.appendChild(document.createElement('dialog'));dialog.className='operations-dialog';let generation=0;
 const reset=()=>{generation++;dialog.close();dialog.replaceChildren()};
 document.addEventListener('click',e=>{const b=e.target.closest('[data-missing-attendance]');if(!b)return;e.preventDefault();e.stopPropagation();if(!ctx.manager())return;const s=ctx.state(),a=s.assignments.find(a=>a.id===b.dataset.missingAttendance),missing=missingAttendance(s,a);if(!missing)return;reset();const token=generation,t=missing.record;
 const peers=s.attendance.filter(r=>r.worker!==a.worker&&r.job===a.job&&localDate(r.start)===a.date&&r.end).sort((a,b)=>(s.workers.find(w=>w.id===a.worker)?.name||'').localeCompare(s.workers.find(w=>w.id===b.worker)?.name||'','cs'));
 const name=id=>s.workers.find(w=>w.id===id)?.name||'Pracovník';
 dialog.innerHTML='<form><h2>Doplnit docházku z plánu</h2>'+replacementButton(t?.id||'',a.id)+'<p><strong>'+esc(name(a.worker))+'</strong> · '+esc(s.jobs.find(j=>j.id===a.job)?.name||'Zakázka')+' · '+esc(a.date)+'</p><label>Převzít podle kolegy<select name="peer"><option value="">Zadat ručně</option>'+peers.map(r=>'<option value="'+esc(r.id)+'">'+esc(name(r.worker))+' · '+esc(time(r.start))+' – '+esc(localInput(r.end).replace('T',' '))+'</option>').join('')+'</select></label><p class="subtle">'+(t?'Příchod už je uložený a zůstane zachovaný. Doplníte odchod a ověříte přestávku.':'Příchod podle plánu je pouze návrh. Ověřte skutečný příchod, odchod a přestávku.')+(peers.length?'':' Kolega s dokončenou docházkou na této zakázce a dni není k dispozici.')+'</p><div class="form-grid"><label>Příchod<input name="start" type="datetime-local" required '+(t?'readonly':'')+' value="'+esc(t?localInput(t.start):a.date+'T'+(a.start||'07:00').slice(0,5))+'"></label><label>Odchod<input name="end" type="datetime-local" required></label><label>Přestávka (minuty)<input name="break" type="number" min="0" step="1" required value="'+(Number(t?.breakMinutes)||0)+'"></label><label>Důvod doplnění<input name="reason" required maxlength="1000"></label></div><p role="alert"></p><button type="submit" class="primary">Uložit docházku</button><button type="button" data-missing-close>Zavřít</button></form>';
 const form=dialog.querySelector('form');form.elements.peer.onchange=()=>{const peer=peers.find(r=>r.id===form.elements.peer.value);if(!peer)return;if(!t)form.elements.start.value=localInput(peer.start);form.elements.end.value=localInput(peer.end);if(!t)form.elements.break.value=Number(peer.breakMinutes)||0;form.elements.reason.value='Doplněno podle docházky: '+name(peer.worker)};
 form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;try{const current=missingAttendance(ctx.state(),a);if(!current||(t?current.record?.id!==t.id||current.record.start!==t.start||current.record.end!==t.end||current.record.breakMinutes!==t.breakMinutes:current.record))throw Error('Docházka se mezitím změnila. Zavřete formulář a otevřete ji znovu.');const peer=peers.find(r=>r.id===form.elements.peer.value);const p={worker:a.worker,job:a.job,start:t?t.start:peer&&form.elements.start.value===localInput(peer.start)?peer.start:new Date(form.elements.start.value).toISOString(),end:peer&&form.elements.end.value===localInput(peer.end)?peer.end:new Date(form.elements.end.value).toISOString(),break:Number(form.elements.break.value),reason:form.elements.reason.value};if(localDate(p.start)!==a.date)throw Error('Příchod musí patřit do vybraného dne plánu.');await ctx.run(t?'admin_record':'direct_time',t?{...p,action:'attendance_update',id:t.id}:{...p,attendance:null});if(token===generation)reset()}catch(error){if(token===generation)form.querySelector('[role=alert]').textContent=error.message}finally{button.disabled=false}};dialog.showModal();
 });
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-missing-close]'))reset()});dialog.addEventListener('cancel',reset);return {reset};
}
