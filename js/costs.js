import {monthlyOverhead,overheadFor} from './monthly-overhead.js?v=customer-month-1';
export {overheadFor,overheadWarnings} from './monthly-overhead.js?v=customer-month-1';
import {manualCostTotal} from './manual-costs.js?v=manual-costs-1';
import {warrantyWork,warrantyPurchases} from './warranty-data.js?v=workspace-2';
import {purchaseShares} from './purchase-shares.js?v=returns-1';
export function costReport(state,finance,from,to){
 const shares=warrantyPurchases(state,purchaseShares(finance));
 const entries=finance.entries||[],kinds=new Set((finance.jobKinds||[]).filter(k=>k.overhead).map(k=>k.job_id));
 const rates=entries.filter(e=>e.kind==='rate').sort((a,b)=>b.valid_from.localeCompare(a.valid_from));
 const result=new Map(state.jobs.map(j=>[j.id,{id:j.id,name:j.name,overhead:kinds.has(j.id),plannedHours:0,actualHours:0,plannedCost:0,actualCost:0,plannedOverhead:0,actualOverhead:0,actualOverheadCategories:{},plannedOverheadCategories:{},missingRates:0,warrantyCost:0,warrantyHours:0}]));
 const overheadCategory=e=>{if(e.cost_category)return e.cost_category;const label=String(e.overhead_category||'').trim().toLocaleLowerCase('cs');return (finance.categories||[]).find(c=>c.id===e.overhead_category||c.name.toLocaleLowerCase('cs')===label)?.id||({'doprava':'transport','materiál':'material','práce':'labor','ostatní':'other'})[label]||'overhead';};
 const addCategory=(pool,key,amount)=>{pool.categories??={};pool.categories[key]=(pool.categories[key]||0)+amount;};
 const allocation=monthlyOverhead(state,kinds),pools=allocation.pools,workers=new Map(),issues=[];
 const dateOf=s=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague'}).format(new Date(s));
 const actual=warrantyWork(state,state.attendance.filter(a=>a.end).map(a=>({sourceId:a.id,sourceType:'attendance',worker:a.worker,job:a.job,date:dateOf(a.start),hours:Math.max(0,(new Date(a.end)-new Date(a.start))/3600000-(a.breakMinutes||0)/60)})).concat((state.extras?.historicalHours||[]).map(h=>({sourceId:h.id,sourceType:'historical',worker:h.worker_id,job:h.job_id,date:h.date,hours:Number(h.hours)}))));
 const planned=state.assignments.map(a=>({worker:a.worker,job:a.job,date:a.date,hours:Number(a.planned)}));
 // Monthly pools are calculated over full months; selected days receive their share only.
 for(const [mode,rows] of [['actual',actual],['planned',planned]])for(const r of rows){
  if(r.date.slice(0,7)<from.slice(0,7)||r.date.slice(0,7)>to.slice(0,7))continue;
  const job=result.get(r.job);if(!job)continue;const rate=rates.find(e=>e.worker_id===r.worker&&e.valid_from<=r.date);const amount=rate?Number(rate.amount)*r.hours:0;
  if(job.overhead)allocation.add(mode,r.date.slice(0,7),r.job,amount,'overhead',!rate&&r.hours>0);else allocation.hours(mode,r.date.slice(0,7),r.job,r.hours);
  if(r.date<from||r.date>to)continue;
  if(r.warranty){job.warrantyHours+=r.hours;job.warrantyCost+=amount;}job[mode+'Hours']+=r.hours;job[mode+'Cost']+=amount;if(!rate&&r.hours){job.missingRates++;issues.push({kind:'rate',worker:r.worker,date:r.date,job:r.job})}
  if(mode==='actual'){const w=workers.get(r.worker)||{id:r.worker,hours:0,cost:0,missingRates:0};w.hours+=r.hours;w.cost+=amount;if(!rate&&r.hours)w.missingRates++;workers.set(r.worker,w)}
 }
 for(const e of [...entries.filter(e=>e.kind==='overhead'),...shares.filter(p=>p.is_overhead||kinds.has(p.job_id)).map(p=>({job_id:p.job_id,valid_from:p.order_date,amount:p.amount,cost_category:p.cost_category}))]){if(e.valid_from.slice(0,7)<from.slice(0,7)||e.valid_from.slice(0,7)>to.slice(0,7))continue;for(const mode of ['actual','planned'])allocation.add(mode,e.valid_from.slice(0,7),e.job_id,Number(e.amount),overheadCategory(e));}
 allocation.finish();
 for(const [mode,rows] of [['actual',actual],['planned',planned]])for(const r of rows){if(r.date<from||r.date>to)continue;const job=result.get(r.job),share=overheadFor({pools},r.job,r.date,r.hours,mode);if(job&&!job.overhead){job[mode+'Overhead']+=share.cost;for(const [category,amount] of Object.entries(share.categories)){const target=job[mode+'OverheadCategories'];target[category]=(target[category]||0)+amount;}if(r.warranty)job.warrantyCost+=share.cost;if(share.missing)job.missingRates++;}}
 for(const j of result.values()){
  j.warrantyCost+=shares.filter(p=>p.warranty&&p.job_id===j.id&&p.order_date>=from&&p.order_date<=to).reduce((n,p)=>n+Number(p.amount),0);
  j.sharedPurchases=shares.filter(p=>p.job_id===j.id&&p.shared&&p.order_date>=from&&p.order_date<=to).length;
  j.purchaseCost=shares.filter(p=>!p.is_overhead&&p.job_id===j.id&&p.order_date>=from&&p.order_date<=to).reduce((n,p)=>n+Number(p.amount),0);
  const budget=entries.find(e=>e.kind==='budget'&&e.job_id===j.id);j.price=budget?Number(budget.amount)+entries.filter(e=>e.kind==='change'&&e.job_id===j.id&&e.status==='approved').reduce((n,e)=>n+Number(e.amount),0):null;
  const invoices=entries.filter(e=>e.kind==='invoice'&&e.job_id===j.id);j.invoiced=invoices.reduce((n,e)=>n+Number(e.amount),0);
  j.periodInvoiced=invoices.filter(e=>e.dates.every(d=>d>=from&&d<=to)).reduce((n,e)=>n+Number(e.amount),0);
  j.partialInvoice=invoices.some(e=>e.dates.some(d=>d>=from&&d<=to)&&!e.dates.every(d=>d>=from&&d<=to));
  j.manualCost=invoices.filter(e=>e.valid_from>=from&&e.valid_from<=to).reduce((n,e)=>n+manualCostTotal(e),0);
  j.actualResult=j.missingRates?null:j.periodInvoiced-j.actualCost-j.actualOverhead-j.purchaseCost-j.manualCost;
  j.plannedResult=j.missingRates||j.price===null?null:j.price-j.plannedCost-j.plannedOverhead-j.purchaseCost-j.manualCost;
 }
 return {jobs:[...result.values()],workers:[...workers.values()],issues,pools};
}
