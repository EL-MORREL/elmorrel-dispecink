import {replacementButton} from './attendance-replace.js?v=workspace-2';
import {esc,localDate,time} from './data.js?v=workspace-2';
const overlapDayFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague'});
export function attendanceOverlaps(rows,from,to){
 const minute=v=>Math.floor(Date.parse(v)/60000)*60000;
 const out=[],groups=new Map(),date=s=>overlapDayFormatter.format(new Date(s));
 for(const r of rows){if(!groups.has(r.worker))groups.set(r.worker,[]);groups.get(r.worker).push(r)}
 for(const group of groups.values()){group.sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.id.localeCompare(b.id));for(let i=0;i<group.length;i++)for(let k=i+1;k<group.length;k++){
 const a=group[i],b=group[k];
 // Later starts cannot overlap a finished interval once its end is reached.
 if(a.end&&minute(b.start)>=minute(a.end))break;
 const start=Math.max(minute(a.start),minute(b.start));
 // An unfinished shift has no known duration. Report it separately, never as a proven overlap.
 const uncertain=!a.end||!b.end;if(uncertain&&date(a.start)!==date(b.start))continue;
 const end=Math.min(a.end?minute(a.end):Infinity,b.end?minute(b.end):Infinity);if(!(start<end))continue;
 const d=date(start);if(d<from||d>to)continue;
 out.push({worker:a.worker,job:a.job,date:d,attendance:a.id,otherAttendance:b.id,overlap:{start:new Date(start).toISOString(),end:Number.isFinite(end)?new Date(end).toISOString():null,uncertain},text:uncertain?'Možný překryv — chybí odchod':'Překrývající se docházka'});
 }}return out;
}
const stamp=v=>v?new Date(v).toLocaleString('cs-CZ',{timeZone:'Europe/Prague',day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Odchod chybí';
export function overlapMarkup(s,r,actions=true){const rows=[r.attendance,r.otherAttendance].map(id=>s.attendance.find(t=>t.id===id)).filter(Boolean),o=r.overlap;const seconds=o?.end?Math.round((Date.parse(o.end)-Date.parse(o.start))/1000):0;const duration=seconds>=3600?Math.floor(seconds/3600)+' h '+Math.floor(seconds%3600/60)+' min':seconds>=60?Math.floor(seconds/60)+' min'+(seconds%60?' '+seconds%60+' s':''):seconds+' s';return '<div class="warning"><strong>'+esc(r.text)+'</strong><p>'+(o?.uncertain?'Dokud není doplněný odchod, skutečnou délku překryvu nelze určit.':esc(stamp(o.start)+' – '+stamp(o.end))+'<br><strong>Překryv: '+esc(duration)+'</strong>')+'</p></div>'+rows.map((t,i)=>'<section class="op-item"><strong>'+esc(s.jobs.find(j=>j.id===t.job)?.name||'Zakázka')+'</strong><p>Příchod: '+esc(stamp(t.start))+'<br>Odchod: '+esc(stamp(t.end))+'</p>'+(actions?'<button type="button" data-overlap-edit="'+esc(t.id)+'" data-overlap-other="'+esc(rows[1-i]?.id||'')+'">Upravit tento záznam</button>':'')+'</section>').join('');}
const input=v=>v?localDate(v)+'T'+time(v):'';
export function installOverlapRepair(ctx){const dialog=document.body.appendChild(document.createElement('dialog'));dialog.className='operations-dialog';let generation=0;
 const reset=()=>{generation++;dialog.close();dialog.replaceChildren()};
 function open(id,otherId){if(!ctx.manager())return;reset();document.querySelectorAll('dialog[open]').forEach(d=>d.close());const token=generation,s=ctx.state(),t=s.attendance.find(t=>t.id===id),other=s.attendance.find(t=>t.id===otherId);if(!t||!other||t.worker!==other.worker)return;const issue=attendanceOverlaps([t,other],'','9999-12-31')[0];if(!issue){ctx.message('Záznamy se již nepřekrývají.');ctx.done();return}
 dialog.innerHTML='<form>'+replacementButton(t.id)+'<h2>Opravit překryv docházky</h2><p>'+esc(s.workers.find(w=>w.id===t.worker)?.name||'Pracovník')+'</p>'+overlapMarkup(s,issue,false)+'<h3>Upravujete: '+esc(s.jobs.find(j=>j.id===t.job)?.name||'Zakázka')+'</h3><div class="form-grid"><label>Příchod<input type="datetime-local" name="start" required value="'+esc(input(t.start))+'"></label><label>Odchod<input type="datetime-local" name="end" required value="'+esc(input(t.end))+'"></label><label>Přestávka (minuty)<input type="number" name="break" required min="0" value="'+(Number(t.breakMinutes)||0)+'"></label><label>Důvod opravy<input name="reason" required maxlength="1000"></label></div><p><button type="button" data-align>'+ (Date.parse(t.start)<=Date.parse(other.start)?'Nastavit odchod na příchod druhé zakázky':other.end?'Nastavit příchod na odchod druhé zakázky':'Nejprve doplňte odchod druhé zakázky')+'</button></p><p class="subtle">Druhý záznam zůstane zachovaný. Navržený čas zkontrolujte a potvrďte uložením.</p><p role="alert"></p><button type="submit" class="primary">Uložit opravu</button><button type="button" data-overlap-close>Zpět na kontrolu</button></form>';
 const f=dialog.querySelector('form'),align=f.querySelector('[data-align]');let aligned=null;align.disabled=Date.parse(t.start)>Date.parse(other.start)&&!other.end;align.onclick=()=>{const field=Date.parse(t.start)<=Date.parse(other.start)?'end':'start',value=field==='end'?other.start:other.end;f.elements[field].value=input(value);aligned={field,value};f.elements.reason.value='Oprava návaznosti zakázek po kontrole překryvu';};
 f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('[type=submit]');b.disabled=true;try{for(const old of [t,other]){const current=ctx.state().attendance.find(r=>r.id===old.id);if(!current||['start','end','breakMinutes','job','worker'].some(k=>current[k]!==old[k]))throw Error('Docházka se mezitím změnila. Otevřete kontrolu znovu.');}const value=k=>aligned?.field===k&&f.elements[k].value===input(aligned.value)?aligned.value:f.elements[k].value===input(t[k])?t[k]:new Date(f.elements[k].value).toISOString();await ctx.run('admin_record',{action:'attendance_update',id:t.id,worker:t.worker,job:t.job,start:value('start'),end:value('end'),break:Number(f.elements.break.value),reason:f.elements.reason.value});if(token===generation){reset();ctx.done()}}catch(err){if(token===generation)f.querySelector('[role=alert]').textContent=err.message}finally{b.disabled=false}};dialog.showModal();
 }
 dialog.onclick=e=>{if(e.target.closest('[data-overlap-close]')){reset();ctx.done()}};return {open,reset};}

