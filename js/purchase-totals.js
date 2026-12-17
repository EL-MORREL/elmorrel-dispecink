import {allocationsOf} from './purchase-shares.js?v=returns-1';
const cents=n=>Math.round(Number(n||0)*100);
// Rows already reflect supplier, date, number and active/archive filters.
// A job filter counts only that job's share, not the whole shared purchase.
export function unbilledTotal(rows,job=''){
 return rows.reduce((sum,p)=>{const shares=allocationsOf(p);
  if(job==='unassigned')return sum+cents(p.amount)-shares.reduce((n,a)=>n+cents(a.amount),0);
  if(job)return sum+shares.filter(a=>a.job_id===job&&!a.invoice_id).reduce((n,a)=>n+cents(a.amount),0);
  return sum+cents(p.amount)-shares.filter(a=>a.invoice_id).reduce((n,a)=>n+cents(a.amount),0);
 },0)/100;
}
