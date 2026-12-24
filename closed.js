'use strict';

function readSharedPositions(hash){
 if(!hash||hash.length>16000)return [];
 try{
  const rows=JSON.parse(decodeURIComponent(hash.slice(1)));
  if(!Array.isArray(rows)||rows.length>50)return [];
  const valid=rows.every(row=>{
   if(!Array.isArray(row)||![2,3].includes(row.length))return false;
   const [symbol,day,profit]=row;
   return typeof symbol==='string'&&/^[A-Z0-9][A-Z0-9.\-]{0,14}$/.test(symbol)&&
    typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&
    (row.length===2||profit===null||Number.isFinite(profit)&&Math.abs(profit)<1e10);
  });
  return valid?rows:[];
 }catch{return []}
}

function renderSharedPositions(){
 const rows=readSharedPositions(location.hash);
 const table=document.getElementById('closedTable'), empty=document.getElementById('closedEmpty');
 const withProfit=rows.some(row=>row.length===3);
 const head=table.tHead.rows[0], body=table.tBodies[0];
 document.getElementById('profitNote').hidden=!withProfit;
 for(const column of Array.from(head.cells).slice(2))column.remove();
 if(withProfit){
  const th=document.createElement('th');
  th.scope='col';th.textContent='卖出盈亏 · USD';head.append(th);
 }
 body.replaceChildren();
 const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',signDisplay:'exceptZero'});
 for(const [symbol,day,profit] of rows){
  const row=body.insertRow();
  row.insertCell().textContent=symbol;
  row.insertCell().textContent=day;
  if(withProfit){
   const cell=row.insertCell();
   cell.textContent=Number.isFinite(profit)?usd.format(profit):'—';
   if(Number.isFinite(profit))cell.className=profit<0?'loss':profit>0?'gain':'';
  }
 }
 table.hidden=rows.length===0;empty.hidden=rows.length!==0;
}
renderSharedPositions();
window.addEventListener('hashchange',renderSharedPositions);
