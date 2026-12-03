import {attendanceAbsenceOverlap} from './absence-overlap.js?v=1';
import {attendanceOverlaps} from './overlap-repair.js?v=fast-checks-1';
import {missingAttendance,missingAttendanceIndex} from './missing-attendance.js?v=fast-checks-1';
import {pragueToday} from './arrival-order.js?v=office-workflow-1';
const dayFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague'});
export function attendanceChecks(state,from='',to=pragueToday()){
 const today=pragueToday(),date=s=>dayFormatter.format(new Date(s)),issues=[],seen=new Set(),missingIndex=missingAttendanceIndex(state);
 for(const a of state.assignments||[]){const key=[a.worker,a.job,a.date].join('|');if(a.date<from||a.date>to||seen.has(key))continue;seen.add(key);const missing=missingAttendance(state,a,today,missingIndex);if(missing)issues.push({worker:a.worker,job:a.job,date:a.date,assignment:a.id,attendance:missing.record?.id,text:missing.record?'Chybí odchod':'Chybí příchod a odchod',missing:true});}
 const rows=state.attendance.filter(a=>date(a.start)>=from&&date(a.start)<=to);
 for(const a of rows){const d=date(a.start),base={worker:a.worker,job:a.job,date:d,attendance:a.id};
 if(!a.end&&d<today&&!issues.some(r=>r.attendance===a.id))issues.push({...base,text:'Chybí odchod'});
 if((state.extras?.absences||[]).some(x=>attendanceAbsenceOverlap(a,x)))issues.push({...base,text:'Práce se časově překrývá se schváleným volnem — upravte čas práce nebo volna'});
 }
 issues.push(...attendanceOverlaps(state.attendance,from,to));
 for(const r of state.extras?.requests||[]){const d=date(r.proposed_start);if(r.status==='pending'&&d>=from&&d<=to&&!issues.some(i=>i.worker===r.worker_id&&i.job===r.job_id&&i.date===d))issues.push({worker:r.worker_id,job:r.job_id,date:d,attendance:r.attendance_id,text:'Návrh opravy čeká na schválení'});}
 return issues.sort((a,b)=>b.date.localeCompare(a.date)||(state.workers.find(w=>w.id===a.worker)?.name||'').localeCompare(state.workers.find(w=>w.id===b.worker)?.name||'','cs'));
}
