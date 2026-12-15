import {esc} from './data.js?v=workspace-2';

// Rebuilt from current data on every report; closed months are not frozen.
export function monthlyOverhead(state,kinds){
 const customers=new Map();for(const p of state.extras?.jobParties||[])if(p.kind==='customer'){const ids=customers.get(p.job_id)||new Set();ids.add(p.party_id);customers.set(p.job_id,ids);}
 const pools=new Map();
 const get=(mode,month)=>{const key=mode+month;if(!pools.has(key))pools.set(key,{cost:0,hours:0,missing:false,categories:{},scopes:new Map(),jobHours:new Map(),perJob:new Map()});return pools.get(key);};
 return {pools,
  hours(mode,month,job,hours){const p=get(mode,month);p.hours+=hours;p.jobHours.set(job,(p.jobHours.get(job)||0)+hours);},
  add(mode,month,job,amount,category,missing=false){
   const ids=kinds.has(job)?[...(customers.get(job)||[])].sort():[],key=ids.join('|'),p=get(mode,month);
   const scope=p.scopes.get(key)||{customers:ids,cost:0,categories:{},missing:false,hours:0};
   scope.cost+=amount;scope.categories[category]=(scope.categories[category]||0)+amount;scope.missing||=missing;p.scopes.set(key,scope);
   p.cost+=amount;p.categories[category]=(p.categories[category]||0)+amount;p.missing||=missing;
  },
  finish(){for(const p of pools.values())for(const scope of p.scopes.values()){
   const eligible=[...p.jobHours].filter(([job,h])=>h>0&&(!scope.customers.length||scope.customers.some(id=>customers.get(job)?.has(id))));
   scope.hours=eligible.reduce((n,[,h])=>n+h,0);
   if(!scope.hours)continue;
   for(const [job] of eligible){const allocation=p.perJob.get(job)||{cost:0,categories:{},missing:false};allocation.cost+=scope.cost/scope.hours;allocation.missing||=scope.missing;for(const [cat,amount] of Object.entries(scope.categories))allocation.categories[cat]=(allocation.categories[cat]||0)+amount/scope.hours;p.perJob.set(job,allocation);}
  }}
 };
}
export function overheadFor(report,job,date,hours,mode='actual'){
 const rate=report.pools.get(mode+date.slice(0,7))?.perJob?.get(job);
 return {cost:(rate?.cost||0)*hours,categories:Object.fromEntries(Object.entries(rate?.categories||{}).map(([k,v])=>[k,v*hours])),missing:hours>0&&!!rate?.missing};
}
export function overheadWarnings(report,state){
 const warnings=[];
 for(const [key,p] of report.pools)if(key.startsWith('actual'))for(const scope of p.scopes?.values()||[])if(!scope.hours&&(scope.cost!==0||scope.missing)){
  const name=scope.customers.length?scope.customers.map(id=>state.extras?.directory?.find(p=>p.id===id)?.name||'Zákazník bez názvu').join(' / '):'Společná režie';
  warnings.push(`<p class="warning">${esc(key.slice(6))} · ${esc(name)}: ${scope.cost.toLocaleString('cs-CZ',{maximumFractionDigits:2})} Kč režie zůstává nerozpočítáno. V měsíci chybí odpracované hodiny příslušných výdělečných zakázek.${scope.missing?' Chybí také nákladová sazba.':''}</p>`);
 }
 return warnings.join('');
}
