import {esc,localDate} from './data.js?v=workspace-2';
const ms=v=>v?Date.parse(v):Infinity;
const time=v=>v?new Date(v).toLocaleString('cs-CZ',{timeZone:'Europe/Prague',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}):'bez odchodu';
export function preserveAttendancePrecision(s,action,p){
 if(action!=='direct_time'&&!(action==='admin_record'&&p.action==='attendance_update'))return p;
 const old=s.attendance.find(t=>t.id===(p.attendance||p.id));if(!old)return p;
 const sameMinute=(a,b)=>a&&b&&Math.floor(ms(a)/60000)===Math.floor(ms(b)/60000);
 return {...p,start:sameMinute(p.start,old.start)?old.start:p.start,end:sameMinute(p.end,old.end)?old.end:p.end};
}
const title=(s,t)=>s.workers.find(w=>w.id===t.worker)?.name||'Pracovník';
export function previousBoundary(s,t){
 const rows=s.attendance.filter(x=>x.worker===t.worker&&x.id!==t.id&&x.job!==t.job&&ms(x.start)<ms(t.start)&&x.end&&Math.abs(ms(x.end)-ms(t.start))<=1000);
 return rows.length===1?rows[0]:null;
}
export function arrivalEditRows(s,p,ids=[],link=true){
 const old=s.attendance.find(t=>t.id===(p.attendance||p.id));
 if(!old)throw Error('Docházka již není dostupná.');
 const selected=[old,...ids.map(id=>s.attendance.find(t=>t.id===id))];
 const workers=new Set();
 return selected.map((t,i)=>{
  if(!t||workers.has(t.worker)||t.job!==old.job||localDate(t.start)!==localDate(old.start))throw Error('Vyberte nejvýše jeden úsek každého pracovníka ze stejné zakázky a dne.');
  workers.add(t.worker);
  const entry=i?{attendance:t.id,worker:t.worker,job:t.job,start:p.start,end:t.end||null,break:t.breakMinutes||0,reason:p.reason}:{...p,attendance:old.id};
  const previous=link&&localDate(entry.start)===localDate(t.start)?previousBoundary(s,t):null;
  if(previous)entry.finish_previous=previous.id;
  if(!Number.isFinite(ms(entry.start))||ms(entry.end)<=ms(entry.start))throw Error(title(s,t)+': příchod musí být před odchodem.');
  if(entry.end&&(ms(entry.end)-ms(entry.start))/60000<Number(entry.break||0))throw Error(title(s,t)+': přestávka je delší než upravený úsek.');
  const spans=[{id:t.id,start:entry.start,end:entry.end}];
  if(previous){
   if(ms(previous.start)>=ms(entry.start)||(ms(entry.start)-ms(previous.start))/60000<Number(previous.breakMinutes||0))throw Error(title(s,t)+': nový příchod je před začátkem předchozí práce nebo nezbývá čas na její přestávku.');
   spans.push({id:previous.id,start:previous.start,end:entry.start});
  }
  for(const span of spans){const collision=s.attendance.find(x=>x.worker===t.worker&&!spans.some(y=>y.id===x.id)&&ms(x.start)<ms(span.end)&&ms(x.end)>ms(span.start));if(collision)throw Error(title(s,t)+': překryv s „'+(s.jobs.find(j=>j.id===collision.job)?.name||'Zakázka')+'“ ('+time(collision.start)+' – '+time(collision.end)+'). Upravte výběr nebo čas.');}
  return {entry,old:t,previous};
 });
}
export function confirmAttendanceTimeEdit(s,action,p){
 const old=s.attendance.find(t=>t.id===(p.attendance||p.id));
 if(!old||!(action==='direct_time'||action==='admin_record'&&p.action==='attendance_update')||p.worker!==old.worker||ms(p.start)===ms(old.start))return Promise.resolve(null);
 return new Promise(resolve=>{
  const candidates=p.job===old.job&&localDate(p.start)===localDate(old.start)?s.attendance.filter(t=>t.job===old.job&&t.worker!==old.worker&&localDate(t.start)===localDate(old.start)).sort((a,b)=>title(s,a).localeCompare(title(s,b),'cs')||ms(a.start)-ms(b.start)):[];
  const d=document.body.appendChild(document.createElement('dialog'));d.className='operations-dialog attendance-time-dialog';
  d.innerHTML='<form><h2>Potvrdit změnu příchodu</h2><p>'+esc(title(s,old))+' · '+esc(s.jobs.find(j=>j.id===old.job)?.name||'Zakázka')+'</p><label class="op-check"><input type="checkbox" name="link" checked>Upravit i odchod z přímo předchozí zakázky</label><p class="subtle">Pouze u úseků, které na sebe navazovaly. Skutečné mezery mezi zakázkami zůstanou zachované.</p>'+(candidates.length?'<label class="op-check"><input type="checkbox" name="many">Upravit i ostatním pracovníkům na této zakázce</label><fieldset data-workers hidden><legend>Vyberte pracovníky a úseky</legend><p class="subtle">Ostatním se změní pouze příchod na '+esc(time(p.start))+', případně předchozí odchod. Jejich konec práce a přestávky zůstanou zachované.</p>'+candidates.map(t=>'<label class="op-check"><input type="checkbox" name="peers" value="'+esc(t.id)+'">'+esc(title(s,t))+' · '+esc(time(t.start)+' – '+time(t.end))+'</label>').join('')+'</fieldset>':'')+'<div data-preview></div><p role="alert"></p><div class="toolbar"><button type="button" data-cancel>Zpět k úpravě</button><button type="submit" class="primary">Potvrdit a uložit</button></div></form>';
  let planned=[];
  const preview=()=>{const f=d.querySelector('form'),many=f.elements.many?.checked;d.querySelector('[data-workers]')?.toggleAttribute('hidden',!many);const ids=many?[...f.querySelectorAll('[name=peers]:checked')].map(x=>x.value):[];
   try{planned=arrivalEditRows(s,p,ids,f.elements.link.checked);d.querySelector('[data-preview]').innerHTML=planned.map(({old:t,entry,previous})=>'<section class="op-item"><strong>'+esc(title(s,t))+'</strong><p>Příchod: '+esc(time(t.start))+' → <strong>'+esc(time(entry.start))+'</strong></p>'+(t.start!==old.start?'<p class="subtle">Původní příchod se liší od prvního pracovníka.</p>':'')+(previous?'<p>Odchod z „'+esc(s.jobs.find(j=>j.id===previous.job)?.name||'Zakázka')+'“: '+esc(time(previous.end))+' → <strong>'+esc(time(entry.start))+'</strong></p>':'<p class="subtle">Předchozí odchod se nemění.</p>')+(ms(entry.end)!==ms(t.end)?'<p>Odchod: '+esc(time(t.end))+' → '+esc(time(entry.end))+'</p>':'')+(Number(entry.break)!==Number(t.breakMinutes||0)?'<p>Přestávka: '+esc(t.breakMinutes||0)+' → '+esc(entry.break)+' minut</p>':'')+'</section>').join('');d.querySelector('[role=alert]').textContent='';f.querySelector('[type=submit]').disabled=false;}catch(e){planned=[];d.querySelector('[data-preview]').textContent='';d.querySelector('[role=alert]').textContent=e.message;f.querySelector('[type=submit]').disabled=true;}
  };
  const done=value=>{d.close();d.remove();resolve(value)};d.querySelector('[data-cancel]').onclick=()=>done(false);d.oncancel=e=>{e.preventDefault();done(false)};d.querySelector('form').onchange=preview;d.querySelector('form').onsubmit=e=>{e.preventDefault();preview();if(planned.length)done(planned.map(x=>x.entry))};preview();d.showModal();
 });
}
