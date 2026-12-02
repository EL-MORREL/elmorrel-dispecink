export function bindManualArrivalOrder(fields,state,preserveInitial=false){
 const worker=fields.querySelector('[name=worker]'),start=fields.querySelector('[name=start]'),jobs=fields.querySelector('[name=job]');
 const options=[...jobs.options].map(option=>({option,label:option.textContent}));
 function update(preserve=true){
  const selected=jobs.value,day=start.value.slice(0,10);
  const planned=new Set(state().assignments.filter(a=>a.worker===worker.value&&a.date===day).map(a=>a.job));
  const ordered=[...options].sort((a,b)=>Number(planned.has(b.option.value))-Number(planned.has(a.option.value))||a.label.localeCompare(b.label,'cs',{numeric:true,sensitivity:'base'}));
  for(const {option,label} of ordered){option.textContent=(planned.has(option.value)?'Naplánováno · ':'')+label;jobs.append(option)}
  jobs.value=preserve?selected:(ordered[0]?.option.value||'');
 }
 fields.onchange=e=>{if(e.target===worker||e.target===start)update()};
 update(preserveInitial);
}
