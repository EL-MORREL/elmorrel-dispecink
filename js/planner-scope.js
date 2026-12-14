import {esc,saveAssignment} from './data.js?v=workspace-2';

export function planScopeMarkup(state,id){
 const row=state.assignments.find(a=>a.id===id);if(!row)return '';
 const peers=state.assignments.filter(a=>a.job===row.job&&a.date===row.date);
 const workers=[...new Set(peers.map(a=>a.worker))];
 return `<fieldset class="full" data-plan-scope><legend>Koho se změna týká</legend><label>Rozsah<select name="planScope"><option value="one">Jen tomuto pracovníkovi</option><option value="selected">Vybraným pracovníkům</option><option value="all">Všem na zakázce v tomto dni (${workers.length})</option></select></label><div data-plan-workers hidden>${workers.map(worker=>`<label class="checkbox-row"><input type="checkbox" name="planWorkers" value="${esc(worker)}" ${worker===row.worker?'checked':''}>${esc(state.workers.find(w=>w.id===worker)?.name||'Pracovník')} · ${peers.filter(a=>a.worker===worker).map(a=>`${esc(a.start)} (${esc(a.planned)} h)`).join(', ')}</label>`).join('')}</div><p class="subtle">Změna se týká pouze plánu v tomto dni. Docházka a vykázané hodiny zůstanou zachované.</p></fieldset>`;
}
export function bindPlanScope(root){
 const select=root.querySelector('[name=planScope]');if(!select)return;
 const update=()=>{root.querySelector('[data-plan-workers]').hidden=select.value!=='selected';const worker=root.querySelector('[name=worker]');if(worker)worker.disabled=select.value!=='one';};
 select.addEventListener('change',update);update();
}
export function selectedPlans(state,id,form){
 const row=state.assignments.find(a=>a.id===id);if(!row)throw Error('Přiřazení už není dostupné.');
 const peers=state.assignments.filter(a=>a.job===row.job&&a.date===row.date),scope=form.get('planScope')||'one';
 const chosen=form.getAll('planWorkers');
 const ids=scope==='all'?peers.map(a=>a.id):scope==='selected'?peers.filter(a=>chosen.includes(a.worker)).map(a=>a.id):peers.filter(a=>a.worker===row.worker).map(a=>a.id);
 if(!ids.length)throw Error('Vyberte alespoň jednoho pracovníka.');
 if(ids.some(id=>!peers.some(a=>a.id===id)))throw Error('Výběr obsahuje jinou zakázku nebo den.');
 return peers.filter(a=>ids.includes(a.id));
}
export function saveScopedPlan(state,row,vehicles,form){
 if(!state.assignments.some(a=>a.id===row.id))return saveAssignment(state,row,vehicles);
 const original=state.assignments.find(a=>a.id===row.id),rows=selectedPlans(state,row.id,form),multi=(form.get('planScope')||'one')!=='one';
 const changes={};for(const key of ['job','date','start','planned'])if(row[key]!==original[key])changes[key]=row[key];
 let next=state;
 // Keep shared vehicle booking identities and hours on unchanged job/day.
 const vehicleRows=vehicles.map(v=>{
  const old=state.vehicleBookings.find(b=>b.job===row.job&&b.date===row.date&&b.vehicle===v.vehicle);
  return old?{...old}:v;
 });
 for(const a of rows)next=saveAssignment(next,multi||a.id!==row.id?{...a,...changes}:{...a,...row},vehicleRows);
 return next;
}
