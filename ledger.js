
'use strict'
window.ledgerConfig={"project":"jugajsuykhhmsfmlyrjd","publishableKey":"sb_publishable_u-D1IDZWL0qPjTBv-34RIg_Y1Y5my2m"};
const $=id=>document.getElementById(id),clone=structuredClone
let db=null,tab=0,filter={text:'',kind:'',month:''},timer,client,revision=0,saving=false,checking=false,authorized=false
const {project,publishableKey}=window.ledgerConfig
const home=location.origin+location.pathname
const statusText=(m)=>{$('message').textContent=m}
function screen(title,body,mode='none'){
 $('lock').hidden=false;$('content').hidden=true;$('rail').hidden=true;$('publicShowcase').hidden=true
 $('lockTitle').textContent=title;statusText(body)
 $('signin').hidden=mode!=='login';$('start').hidden=mode!=='start';$('restart').hidden=mode!=='retry'
 $('leave').hidden=!authorized&&mode!=='retry'
}
function showBook(payload){
 valid(payload);db=payload;$('publicShowcase').hidden=true;$('lock').hidden=true;$('content').hidden=false;$('rail').hidden=false
 $('banner').replaceChildren();render();queueMicrotask(refreshMarket)
}
async function synchronize(){
 if(checking||saving||$('dlg').open)return
 checking=true
 try{
 const {data,error}=await client.rpc('portfolio_load')
 if(error)throw error
 if(saving||$('dlg').open)return
 authorized=true
 if(data.rev===0){
 if(db)throw Error('changed')
 screen('首次使用','验证通过。选择本地账本导出的 JSON 备份，确认后再写入私人数据库。','start')
 return
 }
 if(!db||data.rev>revision){
 const updated=!!db
 showBook(data.payload);revision=data.rev
 if(updated)tell('已同步最新记录')
 }
 }catch(e){
 if(!db)screen('暂时无法读取账本',e.code==='42501'?'当前账号没有查看权限。请退出并使用指定的 GitHub 账号。':'请检查登录状态、网络和数据库配置。','retry')
 else banner('未能刷新云端数据。当前显示上一次读取的记录，请稍后重新同步。')
 }finally{checking=false}
}
function banner(t){$('banner').innerHTML='<div class="warn space">'+esc(t)+'</div>'}
function save(d,msg='已同步到云端'){
 valid(d)
 if(!authorized||saving)return
 saving=true
 const modal=$('dlg')
 const buttons=[...modal.querySelectorAll('button'),$('start')]
 buttons.forEach(el=>el.disabled=true)
 const fail=t=>{if(modal.open)$('err').textContent=t;else if(db)banner(t);else statusText(t)}
 ;(async()=>{
 try{
 const {data,error}=await client.rpc('portfolio_commit',{expected:revision,document:d})
 if(error||data!==revision+1){
 fail(error?.code==='40001'?'其他设备已更新。未覆盖云端，请取消后点击同步，再核对本次修改。':'写入未确认，请核对云端版本后再试。')
 return
 }
 revision=data;modal.close();showBook(d);tell(msg)
 }catch{fail('连接中断。请重新同步并核对，避免重复提交。')}
 finally{saving=false;buttons.forEach(el=>el.disabled=false)}
 })()
}
async function logout(){
 if(saving)return
 authorized=false;db=null;revision=0;realizedMap.clear()
 $('app').replaceChildren();$('dlg').close();$('dlg').replaceChildren()
 screen('正在退出','正在清除本页会话。')
 try{await client.auth.signOut({scope:'local'})}finally{location.replace(home)}
}
async function boot(){
 const url=new URL(location.href),code=url.searchParams.get('code')
 if(url.search||url.hash)history.replaceState(null,'',home)
 if(!/^[a-z0-9]{20}$/.test(project)||!/^sb_publishable_[a-zA-Z0-9_-]{15,}$/.test(publishableKey)){
 screen('尚未连接私人数据库','此页面不含账本数据。完成 Supabase 配置后即可登录。')
 return
 }
 if(location.protocol!=='https:'&&location.hostname!=='localhost'){screen('请使用安全连接','通过部署后的 HTTPS 地址打开。');return}
 const transient=new Map(),storage={
 getItem:k=>k.endsWith('-code-verifier')?sessionStorage.getItem(k):transient.get(k)??null,
 setItem:(k,v)=>{if(k.endsWith('-code-verifier'))sessionStorage.setItem(k,v);else transient.set(k,v)},
 removeItem:k=>{transient.delete(k);if(k.endsWith('-code-verifier'))sessionStorage.removeItem(k)}
 }
 client=window.supabase.createClient('https://'+project+'.supabase.co',publishableKey,{auth:{storage,storageKey:'private-ledger-session',flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:true,persistSession:true}})
 $('signin').onclick=async()=>{
 $('signin').disabled=true
 try{
 const {error}=await client.auth.signInWithOAuth({provider:'github',options:{redirectTo:home}})
 if(error)throw error
 }catch{$('signin').disabled=false;statusText('登录未完成，请检查网络和 GitHub 登录配置。')}
 }
 if(!code){screen('私人投资账本',url.searchParams.has('error')?'授权未完成，请重试。':'仅指定的 GitHub 账号可读取和修改私人账本。','login');await renderPublicHome();return}
 const {error,data}=await client.auth.exchangeCodeForSession(code)
 if(error||!data.session){screen('登录未完成','请在当前标签页重新登录。','login');await renderPublicHome();return}
 await synchronize()
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button[data-action]')
 if(!b||b.disabled||!authorized||saving)return
 const a=b.dataset.action
 if(a==='go0'||a==='go1')go(+a[2])
 else if(a==='record')editEntry(null,b.dataset.symbol)
 else ({exportHistory,refreshMarket,editCash,explainValue,historyView,shareClosed,showRealized,showFlow,quotes,snapshot,positionsCSV,backup,all:()=>{resetFilters();go(1)},reset:()=>{resetFilters();render()},export:()=>csv(),exportAll:()=>csv(true),close:()=>$('dlg').close(),file:()=>$('file').click()})[a]?.()
})
function onfilter(e){let k=e.target.dataset.filter;if(['text','month','kind'].includes(k)){filter[k]=e.target.value;refreshLogs()}}
document.addEventListener('input',onfilter)
window.addEventListener('pageshow',e=>{if(e.persisted)location.replace(home)})
window.addEventListener('focus',()=>{if(authorized&&db)synchronize()})
window.addEventListener('beforeunload',e=>{if(saving){e.preventDefault();e.returnValue=''}})
$('dlg').addEventListener('cancel',e=>{if(saving)e.preventDefault()})
$('start').onclick=()=>$('file').click()
$('restart').onclick=()=>location.replace(home)
$('leave').onclick=$('exit').onclick=logout
$('sync').onclick=async()=>{if(!saving&&!checking){await synchronize();if(db&&!$('banner').textContent)tell('已同步')}}

const paths={home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',list:'M8 6h13M8 12h13M8 18h13M3 6h.4M3 12h.4M3 18h.4',pie:'M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8z',cal:'M4 5h16v16H4z M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',plus:'M12 5v14M5 12h14',data:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0 M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',next:'M9 6l6 6-6 6',in:'M6 6l12 12m-11 0h11V7',out:'M6 18 18 6M7 6h11v11',coin:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0 M15 8h-4a2 2 0 1 0 0 4h2a2 2 0 1 1 0 4H9m3-10v2m0 8v2',x:'M6 6l12 12M6 18 18 6',save:'M4 16v4h16v-4M12 3v12M7 10l5 5 5-5',edit:'M4 20l4-1 12-12-3-3L5 16z M14 7l3 3'}
const ic=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[n]+'"/></svg>'
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'), f=(x,n=2)=>Number(x).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}),cash=x=>'$'+f(x),signed=x=>(x<0?'−':x>0?'+':'')+cash(Math.abs(x)),cls=x=>x<0?'loss':x>0?'gain':'',rate=x=>(x>0?'+':'')+f(x)+'%',round=x=>Math.round((x+1e-10)*100)/100,now=()=>{return local8()},uid=()=>crypto.randomUUID(),date=x=>x.replace('T',' '),sum=(a,k)=>round(a.reduce((v,p)=>v+p[k],0))
const symbols=/^[A-Z0-9][A-Z0-9.\-]{0,14}$/, kinds=['买入','卖出','股息','基金分红','基金认购','基金赎回','基金退款','返费','兑换','定投计划','奖励','入金','出金','手续费','税款','利息','月结单','服务开通','其他'],states=['已完成','已交收','入账成功','兑换完成','进行中','已取消'],moneyKinds=['买入','卖出','股息','基金分红','基金认购','基金赎回','基金退款','返费','奖励','入金','出金','手续费','税款','利息'],trades=['买入','卖出','兑换'],neg=['买入','基金认购','手续费','税款','出金'],done=e=>!['进行中','已取消'].includes(e.state),active=e=>done(e)&&moneyKinds.includes(e.kind),ordered=a=>[...a].sort((a,b)=>b.date.localeCompare(a.date)),colors=['#8d302b','#c39c53','#506c62','#80624d','#9d8879','#c7b898']
const nameOf=s=>db.positions.find(p=>p.sym===s)?.name||''
function tell(t){clearTimeout(timer);$('toast').textContent=t;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,3100)}
function go(i){tab=i;render();window.scrollTo(0,0)}
function earnings(d,linked){
 const rows=[],lots=new Map(),all=d.events.filter(done).slice().sort((a,b)=>a.date.localeCompare(b.date))
 for(const e of all){
  const sell=e.kind==='卖出'||e.kind==='基金赎回',past=e.date<=d.base
  const key=e.cur+'|'+e.sym
  let basis=null,why='待补卖出成本',est=false,qty=e.qty
  if(past&&trades.includes(e.kind)){
   let lot=lots.get(key)||{qty:0,cost:0,unknown:false}
   if(sell){
    if(e.fullExit===true&&!qty&&!lot.unknown&&lot.qty>0){qty=lot.qty;est=true}
    if(qty&&!lot.unknown&&qty<=lot.qty+1e-9&&lot.qty>0){
     basis=round(lot.cost*qty/lot.qty)
     why=est?'按历史交收记录及清仓标记计算':'历史交收金额加权平均'
     lot.cost-=basis;lot.qty-=qty
     if(lot.qty<1e-9){lot.qty=0;lot.cost=0}
    }else lot.unknown=true
   }else if(e.qty&&e.kind==='买入'){lot.qty+=e.qty;lot.cost+=e.money}
   else lot.unknown=true
   lots.set(key,lot)
  }
  if(!sell)continue
  if(linked.has(e.id)){basis=linked.get(e.id);why='卖出前持仓均价 × 卖出股数';est=true}
  if(e.basis!=null){basis=e.basis;why='手填本次卖出总成本';est=false;qty=e.qty}
  rows.push({e,qty,basis,why,est,pl:basis===null?null:round(e.money-basis)})
 }
 const currencies=['USD'].map(cur=>{
  let sales=rows.filter(r=>r.e.cur===cur).reverse(),known=sales.filter(r=>r.pl!==null)
  let div=sum(all.filter(e=>e.cur===cur&&['股息','基金分红'].includes(e.kind)),'money')
  const profit=sum(known,'pl')
  return {cur,sales,div,profit,net:round(profit+div),pending:sales.length-known.length,est:known.some(r=>r.est),none:sales.length>0&&!known.length}
 })
 return {currencies,byId:new Map(rows.map(r=>[r.e.id,r]))}
}
const pnlMoney=n=>signed(n)
function showRealized(){
 const groups=stats(db).earned.currencies
 openBox('已实现收益明细',groups.map(r=>{
 const money=n=>pnlMoney(n,r.cur)
 return `<section class="full"><div class="row"><h3>${r.cur} · ${r.pending?'已计算部分':'含分红合计'}${r.sales.some(x=>x.est&&x.e.qty)?'（估算）':''}</h3><b class="amount ${cls(r.net)}">${money(r.net)}</b></div>
 ${r.sales.map(({e,qty,why,basis,pl})=>`<div class="soft space wraptext"><div class="row"><b>${esc(e.sym||e.kind)} · ${e.date.slice(0,10)}</b><b class="${cls(pl)}">${pl===null?'待补成本':money(pl)}</b></div>
 <div>卖出回款 ${f(e.money)}${basis===null?'':' − 对应成本 '+f(basis)}${basis>0?' · '+rate(pl/basis*100):''}</div>
 <small>${why}${qty&&e.qty?' · '+qty+' 股':''}</small>
 <button class="link space" data-edit="${esc(e.id)}" type="button">核对卖出记录 ${ic('next')}</button></div>`).join('')}
 <div class="row space"><span>股息及基金分红</span><b>${money(r.div)}</b></div>
 ${ordered(db.events).filter(e=>e.cur===r.cur&&done(e)&&['股息','基金分红'].includes(e.kind)).map(e=>`<div class="row mini"><span>${e.date.slice(0,10)}　${esc(e.sym||e.kind)}</span><span>${money(e.money)}</span></div>`).join('')}
 </section>`
 }).join('')+'<div class="soft full">卖出按交收回款减去对应成本计算。快照后的联动交易按卖出前均价估算，快照均价可能未含买入费用。可在卖出记录里填写对应总成本。缺少成本的记录暂不计入。股息按到账金额另列，独立记账的返费、奖励和税费不计入本页。</div>')
 $('dlg').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{$('dlg').close();editEntry(b.dataset.edit)})
}

let market={prices:{}},marks=[],fetching=false,loadedMarks=false,notice='',lastCheck=0,repeat=false
const local8=(t=Date.now())=>new Date(t+28800000).toISOString().slice(0,16)
const isDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d<=local8().slice(0,10)
const pos=n=>Number.isFinite(n)&&n>0&&n<1e9
function mergeMarket(data,fromHistory=false){
 if(!data)return
 for(let [s,q] of Object.entries(data.prices||{})){
  if(!symbols.test(s)||!pos(q?.price)||!['Yahoo Finance','Stock Analysis'].includes(q.source)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(q.at)||q.at>local8(Date.now()+120000))continue
  if(!market.prices[s]||q.at>=market.prices[s].at)market.prices[s]={...q,cached:fromHistory}
 }
}
function cashPosition(){
 const anchor=db.usdCash;
 if(!anchor)return null;
 const changes=transactions().filter(e=>active(e)&&e.date.slice(0,10)>anchor.day);
 const balance=round(anchor.amount+changes.reduce((total,e)=>total+(neg.includes(e.kind)?-e.money:e.money),0));
 return {anchor,balance,lastDay:changes[0]?.date.slice(0,10)||anchor.day};
}
function editCash(){
 const state=cashPosition();
 const anchor=state?.anchor;
 openBox('美元现金余额',`
  <div class="soft full">${state?'账本余额 '+cash(state.balance)+' · 流水截至 '+state.lastDay+'<br>':''
  }填入银行该日收盘后的美元活期余额。账本从次日起按美元交收、股息、返费、入金和出金更新余额。可用下一份月结单对账。</div>
  ${field('cashDay','余额日期',anchor?.day||local8().slice(0,10),'type="date" required max="'+local8().slice(0,10)+'"')}
  ${field('cashAmount','账单余额 · USD',anchor?.amount,'type="number" step=".01" min="0" max="9999999999" required')}
  `,()=>{
   const next=clone(db);
   next.usdCash={day:val('cashDay'),amount:Number(val('cashAmount'))};
   save(next,'美元现金已更新');
  });
}

function valuation(st){
 const cashState=cashPosition();
 const net=flow('USD').net;
 const unlinked=transactions().some(e=>done(e)&&trades.includes(e.kind)&&e.date>db.base&&!e.apply);
 const hasPrices=st.list.every(p=>p.price>0);
 const mv=hasPrices?st.total:null;
 return {net,unlinked,mv,cashState,total:mv!==null&&cashState?round(mv+cashState.balance):null,pl:hasPrices&&!unlinked?round(st.total-net):null};
}
function marketHead(st){
 const {pl,unlinked,total,cashState}=valuation(st)
 const count=st.list.filter(p=>p.feed&&!p.cached).length
 const times=st.list.filter(p=>p.feed&&!p.cached).map(p=>p.at).sort()
 const asOf=times.length?' · '+date(times[0]).slice(5)+(times.at(-1)===times[0]?'':'–'+(times[0].slice(0,10)===times.at(-1).slice(0,10)?times.at(-1).slice(11):date(times.at(-1)).slice(5)))+' UTC+8':''
 const issue=unlinked?'有交易待核对持仓，累计盈亏暂缺':notice
 return `<section class="quotes"><div class="row tape">
 <span><small>账户总资产 · USD</small><b>${total===null?'—':cash(total)}</b></span>
 <button class="plain" data-action="editCash"><small>美元现金 ${ic('next')}</small><b>${cashState?cash(cashState.balance):'录入余额'}</b></button>
 <button class="plain" data-action="explainValue"><small>美股累计盈亏 · USD ${ic('next')}</small><b class="${cls(pl)}">${pl===null?'—':signed(pl)}</b></button>
 <div class="market-actions"><button class="link" data-action="historyView">估值历史</button><button class="btn" data-action="refreshMarket" ${fetching?'disabled':''}>${fetching?'查询中…':'刷新行情'}</button></div>
 </div><div class="row feed"><small>美股常规时段 · ${count}/${st.list.length} 项在线${count<st.list.length?'，其余沿用参考价':''}${asOf} · 报价可能延迟</small><small>${cashState?'现金基准 '+cashState.anchor.day+' · 流水截至 '+cashState.lastDay:'录入美元现金余额后显示账户总资产'}</small></div>
 ${issue?'<small class="warn">'+esc(issue)+'</small>':''}</section>`
}
function explainValue(){
 const {net,mv,pl}=valuation(stats(db));
 openBox('美股累计盈亏 · USD',`<section class="full">
 <div class="row"><span>美股市值</span><b>${mv===null?'—':cash(mv)}</b></div>
 <div class="row space"><span>减去净投入</span><b>${cash(net)}</b></div>
 <div class="row space"><span>累计盈亏</span><b class="${cls(pl)}">${pl===null?'—':signed(pl)}</b></div>
 <div class="soft space">净投入包含买卖交收、股息、返费、投资奖励及单列费用。</div></section>`)
}
function stockHistory(){
 return marks.filter(({day,info})=>isDay(day)&&info?.scope==='us-stocks'&&Number.isFinite(info.mv)&&Number.isFinite(info.pl));
}
function historyView(){
 const rows=stockHistory();
 openBox('美元账户估值历史',`<div class="full soft">按 UTC+8 每天记录最近一次美股估值。账户总资产按当时的现金账本余额计算。</div><div class="full scroll">${rows.length?'<table><tr><th>日期</th><th>美股市值 USD</th><th>美元现金</th><th>总资产 USD</th></tr>'+rows.map(({day,info:v})=>`<tr><td>${day}</td><td>${cash(v.mv)}</td><td>${Number.isFinite(v.cash)?cash(v.cash):'—'}</td><td>${Number.isFinite(v.total)?cash(v.total):'—'}</td></tr>`).join('')+'</table>':empty()}</div>`)
}
function holdingHistory(st){
 const {list,earned}=st;
 const held=new Set(list.map(p=>p.sym));
 const sales=earned.currencies[0].sales.filter(({e})=>e.kind==='卖出');
 const saleRows=sales.map(({e,qty,pl})=>{
  const status=held.has(e.sym)?'仍持有':e.fullExit?'已清仓':e.apply?'当前无持仓':'待核对';
  return `<tr><td>${esc(e.sym)}</td><td>${e.date.slice(0,10)}</td><td>${qty??'—'}</td><td>${cash(e.money)}</td><td class="${cls(pl)}">${pl===null?'待补成本':signed(pl)}</td><td>${status}</td></tr>`;
 }).join('');
 const records=stockHistory().filter(r=>Array.isArray(r.info.holdings)).map(({day,info})=>({day:day+' · 日估值',positions:info.holdings}));
 records.push({day:date(db.base)+' · 券商快照',positions:db.positions});
 const view=records.map(({day,positions})=>`<details class="space" data-holding-day="${esc(day)}"><summary>${esc(day)} · ${positions.length} 个标的</summary><div class="scroll"><table data-sort-id="${esc(day)}"><thead><tr><th>标的</th><th>股数</th><th>参考价 USD</th><th>市值 USD</th></tr></thead><tbody>${positions.map(p=>`<tr><td>${esc(p.sym)}</td><td>${p.qty}</td><td>${p.price>0?cash(p.price):'—'}</td><td>${cash(p.val)}</td></tr>`).join('')}</tbody></table></div></details>`).join('');
 return `<section class="history-holdings"><div class="row tabhead"><h2>历史持仓</h2><button class="link" data-action="shareClosed">管理公开展示</button></div><h3>卖出记录</h3><div class="scroll">${sales.length?'<table data-sort-id="historical-sales"><thead><tr><th>标的</th><th>交收日期</th><th>股数</th><th>回款 USD</th><th>交易盈亏 USD</th><th>持仓状态</th></tr></thead><tbody>'+saleRows+'</tbody></table>':empty()}</div>
 <h3>持仓快照 · UTC+8</h3>${view}</section>`;
}

function closedShareRows(st){
 const held=new Set(st.list.map(position=>position.sym));
 const bySymbol=new Map();
 for(const sale of st.earned.currencies[0].sales){
  const {e}=sale;
  if(e.kind!=='卖出'||held.has(e.sym))continue;
  if(!bySymbol.has(e.sym))bySymbol.set(e.sym,[]);
  bySymbol.get(e.sym).push(sale);
 }
 return Array.from(bySymbol,([sym,sales])=>{
  const latest=sales[0];
  if(!latest.e.fullExit&&!latest.e.apply)return null;
  const profit=sales.every(sale=>sale.pl!==null)?round(sales.reduce((total,sale)=>total+sale.pl,0)):null;
  return {sym,day:latest.e.date.slice(0,10),profit};
 }).filter(Boolean);
}

const emptyShowcase=()=>({revision:0,snapshot:{rows:[],showMoney:false,showProfit:false}});
let showcaseState=emptyShowcase();
let showcaseBusy=false;

function publicRows(st,selection,showMoney,showProfit){
 const trades=transactions().filter(e=>done(e)&&['买入','卖出'].includes(e.kind)).reverse();
 return closedShareRows(st).filter(row=>selection.has(row.sym)).map(({sym,day,profit})=>{
  const history=trades.filter(e=>e.sym===sym);
  return {
   sym,day,
   ...(showProfit?{profit}:{}),
   trades:history.map(e=>{
    const qty=e.qty??st.earned.byId.get(e.id)?.qty??null;
    return {
     side:e.kind,date:e.dateOnly?e.date.slice(0,10):e.date,qty,
     ...(showMoney&&Number.isFinite(e.money)?{amount:e.money}:{})
    };
   })
  };
 });
}

function showcaseCards(snapshot){
 if(!snapshot.rows.length)return '<p class="empty">暂无公开的已平仓仓位。</p>';
 return snapshot.rows.map(entry=>`
  <section class="showcase-card">
   <div class="row tabhead"><h3>${esc(entry.sym)}</h3><small>平仓日期 · ${esc(entry.day)}</small></div>
   ${snapshot.showProfit?`<div class="row space"><small>已记录卖出盈亏 · USD</small><b class="${cls(entry.profit)}">${Number.isFinite(entry.profit)?signed(entry.profit):'—'}</b></div>`:''}
   <div class="scroll"><table data-sort-id="${esc(entry.sym)}"><thead><tr><th>买卖</th><th>记账时间 · UTC+8</th><th>股数</th>${snapshot.showMoney?'<th>交收金额 · USD</th>':''}</tr></thead><tbody>
   ${entry.trades.map(trade=>`<tr><td>${esc(trade.side)}</td><td data-value="${esc(trade.date)}">${esc(date(trade.date))}</td><td>${trade.qty===null?'—':f(trade.qty,8).replace(/\.?0+$/,'')}</td>${snapshot.showMoney?`<td>${Number.isFinite(trade.amount)?cash(trade.amount):'—'}</td>`:''}</tr>`).join('')}
   </tbody></table></div>
  </section>`).join('');
}

async function readShowcase(){
 const {data,error}=await client.rpc('portfolio_showcase');
 if(error||!data||!Array.isArray(data.snapshot?.rows))throw Error('showcase unavailable');
 showcaseState=data;
 return data;
}

async function renderPublicHome(){
 const target=$('publicShowcase');
 try{
  const {snapshot,updatedAt}=await readShowcase();
  if(authorized)return;
  if(!snapshot.rows.length)return;
  $('lockTitle').textContent='登录私人账本';
  target.innerHTML=`<div class="row tabhead"><h2>已平仓仓位</h2><small>更新于 ${updatedAt?esc(date(local8(Date.parse(updatedAt))))+' UTC+8':'—'}</small></div>
   ${showcaseCards(snapshot)}
   <p class="soft">买卖时间按账本记录。仅有日期的流水以日期显示；股数缺失时用「—」表示。</p>`;
  enhanceTables(target,'public-showcase');
  target.hidden=false;
 }catch{
  if(!authorized)statusText('公开展示暂未加载。可登录私人账本，或刷新页面重试。');
 }
}

async function shareClosed(){
 if(showcaseBusy||!authorized||!db)return;
 showcaseBusy=true;
 const book=db;
 try{
  const {snapshot}=await readShowcase();
  if(!authorized||book!==db||$('dlg').open)return;
  const st=stats(db);
  const candidates=closedShareRows(st);
  const published=new Set(snapshot.rows.map(row=>row.sym));
  openBox('首页公开展示',`
   <p class="soft full">发布后，任何访客打开账本首页都能看见选中的已平仓标的、买卖时间和股数。下方可预览公开内容。</p>
   <fieldset class="full share-fields"><legend>选择已平仓标的</legend>
    ${candidates.length?candidates.map(({sym,day},index)=>`<label class="check"><input type="checkbox" name="publicHolding" value="${index}" ${published.has(sym)?'checked':''}> ${esc(sym)} · ${esc(day)}</label>`).join(''):'目前没有可发布的已平仓标的。'}
    <label class="check"><input type="checkbox" id="showTradeMoney" ${snapshot.showMoney?'checked':''}>显示每笔交收金额 · USD</label>
    <label class="check"><input type="checkbox" id="showSaleProfit" ${snapshot.showProfit?'checked':''}>显示卖出盈亏 · USD</label>
   </fieldset>
   <div id="showcasePreview" class="full"></div>
   <div class="row full showcase-actions">
    <button id="removeShowcase" class="btn" type="button" ${published.size?'':'hidden'}>撤下公开展示</button>
    <button id="publishShowcase" class="primary" type="button">发布到首页</button>
   </div>`);
  const dialog=$('dlg'), preview=$('showcasePreview'), publish=$('publishShowcase'), remove=$('removeShowcase');
  function getCandidate(){
   const selection=new Set(Array.from(dialog.querySelectorAll('input[name="publicHolding"]:checked'),box=>candidates[Number(box.value)].sym));
   const showMoney=$('showTradeMoney').checked;
   const showProfit=$('showSaleProfit').checked;
   return {rows:publicRows(st,selection,showMoney,showProfit),showMoney,showProfit};
  }
  function update(){
   const candidate=getCandidate();
   const limit=candidate.rows.length>50||candidate.rows.some(row=>row.trades.length>150)||JSON.stringify(candidate).length>48000;
   publish.disabled=showcaseBusy||!candidate.rows.length||limit;
   remove.disabled=showcaseBusy;
   $('err').textContent=limit?'公开展示最多 50 个标的、每个标的最多 150 笔，请减少选择。':'';
   preview.innerHTML=showcaseCards(candidate);
   enhanceTables(preview,'public-preview');
  }
  async function commit(candidate){
   if(showcaseBusy||book!==db)return;
   const expected=showcaseState.revision;
   const sourceRevision=revision;
   showcaseBusy=true;
   const inputs=Array.from(dialog.querySelectorAll('input, button'));
   for(const el of inputs)el.disabled=true;
   try{
    const {data,error}=await client.rpc('portfolio_publish_showcase',{expected,source_revision:sourceRevision,candidate});
    if(error||!data||data.revision!==expected+1)throw error||Error('publish');
    showcaseState=data;
    dialog.close();
    tell(candidate.rows.length?'已发布到首页':'已撤下公开展示');
   }catch(error){
    const message=error?.code==='40001'?'账本或公开内容已更新。请关闭窗口并重新打开发布页面。':'暂时无法确认发布。关闭后重新打开可核对状态。';
    for(const el of inputs)el.disabled=false;
    $('err').textContent=message;
   }finally{showcaseBusy=false}
  }
  dialog.onchange=update;
  publish.onclick=()=>commit(getCandidate());
  remove.onclick=()=>commit(emptyShowcase().snapshot);
  showcaseBusy=false;
  update();
 }catch{
  if(authorized)tell('暂时无法读取公开展示状态');
 }finally{showcaseBusy=false}
}

function repaint(){if(db&&authorized&&!tab&&!$('dlg').open&&!saving)render()}
async function refreshMarket(){
 if(!db||!authorized)return
 if(fetching){repeat=true;return}
 const book=db,rev=revision
 fetching=true;notice='';repaint()
 try{
  if(!loadedMarks){
   const {data,error}=await client.rpc('portfolio_marks',{})
   if(!error&&Array.isArray(data)&&authorized){
    marks=data;loadedMarks=true;mergeMarket(marks[0]?.info,true);repaint()
   }
  }
  if(book!==db)return
  const syms=stats(db).list.map(p=>p.sym)
  const {data,error}=await client.functions.invoke('market-prices',{body:{symbols:syms}})
  if(book!==db||!authorized)return
  for(let q of Object.values(market.prices))if(q)q.cached=true
  if(error||!data?.prices)throw Error('行情服务暂不可用'+(error?.context?.status?' ('+error.context.status+')':'')+'，保留上次参考价')
  mergeMarket(data)
  const st=stats(db),{mv,pl,cashState,total}=valuation(st)
  const incomplete=syms.filter(s=>!market.prices[s]||market.prices[s].cached)
  if(incomplete.length)notice='暂未取得 '+incomplete.join('、')+'，已保留可用参考值'
  else if(mv!==null&&pl!==null&&st.list.every(p=>p.feed&&!p.cached)){
   const holdings=st.list.map(({sym,qty,price,val})=>({sym,qty,price,val}));
   const info={holdings,prices:Object.fromEntries(syms.map(s=>[s,market.prices[s]])),scope:'us-stocks',fx:null,fund:null,mv,pl,cash:cashState?.balance??null,total,rev}
   const prev=marks[0]
   if(prev?.day!==local8().slice(0,10)||!prev.info.holdings||prev.info.rev!==rev||mv!==prev.info.mv||pl!==prev.info.pl||total!==prev.info.total||prev.info.scope!==info.scope||syms.some(s=>prev.info.prices?.[s]?.at!==info.prices[s].at)){
    const response=await client.rpc('portfolio_marks',{info_in:info,expected:rev})
    if(!response.error&&authorized){marks=response.data;loadedMarks=true}
    else notice='行情已读取，历史估值暂未保存，请同步后重试'
   }
  }
 }catch(e){notice=e.message?.startsWith('行情服务')?e.message:'行情查询中断，请稍后重试'}
 finally{lastCheck=Date.now();fetching=false;repaint();if(repeat){repeat=false;refreshMarket()}}
}
function tick(){
 if(!db||!authorized||document.hidden||fetching||saving||$('dlg').open)return
 let parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit',minute:'2-digit',weekday:'short'}).formatToParts(new Date())
 const get=k=>parts.find(p=>p.type===k).value,m=+get('hour')*60+ +get('minute')
 const session=!['Sat','Sun'].includes(get('weekday'))&&m>=570&&m<=980
 if(Date.now()-lastCheck>=(session?59000:3600000))refreshMarket()
}
setInterval(tick,5000)
document.addEventListener('visibilitychange',tick)
$('dlg').addEventListener('close',repaint)

function stats(d){
 let linked=new Map()
 let map=new Map(d.positions.map(p=>[p.sym,{...p,at:d.base}]))
 for(let e of d.events.filter(e=>e.apply).sort((a,b)=>a.date.localeCompare(b.date))){
 if(!trades.includes(e.kind)||e.date<=d.base||!done(e)||e.cur!=='USD'||!(e.qty>0))throw Error('联动持仓需要快照之后的已完成美元交易和实际股数。')
 let p=map.get(e.sym)||{sym:e.sym,name:'',qty:0,cost:0,price:0,at:''}
 if(e.kind==='卖出'){if(p.qty+1e-9<e.qty)throw Error(e.sym+' 在 '+date(e.date)+' 的可用股数不足，请检查前后交易。');linked.set(e.id,round(p.cost*e.qty));p.qty-=e.qty}
 else{p.cost=(p.qty*p.cost+(e.money||0))/(p.qty+e.qty);p.qty+=e.qty}
 if(p.qty<1e-9){map.delete(e.sym);continue}
 p.qty=+p.qty.toFixed(8);p.changed=true
 if(e.money){p.price=e.money/e.qty;p.at=e.date;p.est=true}
 map.set(e.sym,p)
 }
 for(let p of map.values()){
 let q=d.quotes[p.sym]
 if(q&&q.at>=p.at){p.price=q.price;p.at=q.at;p.est=false;p.changed=true}
 const feed=d===db?market.prices[p.sym]:null
 if(feed&&feed.at>=p.at){p.price=feed.price;p.at=feed.at;p.feed=feed.source;p.cached=feed.cached;p.est=false;p.changed=true}
 if(p.changed){p.val=round(p.qty*p.price);p.pl=round(p.val-round(p.qty*p.cost));p.pct=p.cost?100*(p.price/p.cost-1):null;p.day=null}
 }
 let list=[...map.values()].sort((a,b)=>b.val-a.val),total=sum(list,'val'),pl=sum(list,'pl'),cost=round(total-pl)
 return {earned:earnings(d,linked),list,total,pl,cost,pct:cost?100*pl/cost:0,}
}

function valid(d){
 if(d.usdCash!=null&&(!isDay(d.usdCash.day)||!Number.isFinite(d.usdCash.amount)||d.usdCash.amount<0||d.usdCash.amount>9999999999))
  throw Error('请核对美元现金的余额日期和金额。');
 const ok=(v,m=140)=>typeof v==='string'&&v.length<=m,dt=v=>ok(v,16)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v)&&isFinite(Date.parse(v)),num=v=>Number.isFinite(v)&&v>0&&v<1e12,sym=v=>ok(v)&&symbols.test(v),unique=(a,k)=>new Set(a.map(p=>p[k])).size===a.length
 if(d.version!==1||!dt(d.base)||!Array.isArray(d.positions)||!Array.isArray(d.events)||!Array.isArray(d.plans)||!d.quotes||Array.isArray(d.quotes)||typeof d.quotes!=='object'||!unique(d.events,'id')||!unique(d.positions,'sym')||!unique(d.plans,'sym'))throw Error('账本结构不正确，或有重复记录。')
 for(let e of d.events)if(!ok(e.id,70)||!e.id||!dt(e.date)||!kinds.includes(e.kind)||!states.includes(e.state)||!['USD','HKD'].includes(e.cur)||!(sym(e.sym)||e.sym==='')||(!e.sym&&[...trades,'股息','定投计划'].includes(e.kind))||!ok(e.note,500)||typeof e.apply!=='boolean'||!(num(e.money)||e.money===null&&!moneyKinds.includes(e.kind))||!(num(e.qty)||e.qty===null&&e.kind!=='兑换'))throw Error('请检查日期、代码、金额和股数。买卖需填正数金额，兑换需填股数。')
 for(const e of d.events)if(e.basis!=null&&!(e.basis===0||num(e.basis)))throw Error('卖出总成本必须为非负数。')
 for(let p of d.positions)if(!sym(p.sym)||!ok(p.name)||!num(p.qty)||!num(p.price)||!Number.isFinite(p.cost)||p.cost<0||![p.val,p.pl,p.pct,p.dp,p.day].every(Number.isFinite))throw Error('持仓快照格式错误。')
 for(let p of d.plans)if(!sym(p.sym)||!num(p.money)||typeof p.active!=='boolean')throw Error('请检查定投代码和每周金额。')
 for(let [s,q] of Object.entries(d.quotes))if(!sym(s)||!num(q.price)||!dt(q.at))throw Error('价格或更新时间无效。')
 stats(d)
}
function figures(st){
 const r=st.earned.currencies[0],estimated=r.est&&r.sales.some(x=>x.est&&x.e.qty)
 return `<div class="figures">
 <div><small>美股市值 · USD</small><strong>${cash(st.total)}</strong><span class="detail">参考成本 ${cash(st.cost)}</span></div>
 <div><small>美股持仓盈亏</small><strong class="${cls(st.pl)}">${signed(st.pl)}</strong><span class="detail">收益率 ${rate(st.pct)}</span></div>
 <div class="results"><small>美元已实现收益${estimated?' · 估算':''}</small><strong class="${cls(r.net)}">${signed(r.net)}</strong><button class="link" data-action="showRealized">${r.pending?r.pending+' 笔待补成本':'含股息 '+cash(r.div)} · 明细 ${ic('next')}</button></div>
 <div><small>美元净投入</small><strong>${cash(flow('USD').net)}</strong><button class="link" data-action="showFlow">按月查看 ${ic('next')}</button></div>
 </div>`
}
function chart(st){
 let a=st.list.slice(0,5);if(st.list.length>5)a.push({sym:'其他',val:sum(st.list.slice(5),'val')})
 let z=0,parts=a.map((p,i)=>{let t=z;z+=st.total?p.val/st.total*100:0;return colors[i]+' '+t+'% '+z+'%'}).join(',')
 return `<section><div class="row tabhead"><div class="flex"><h2>美股分布</h2><em>Portfolio</em></div></div><div class="allocBody"><div class="ring" style="background:${st.total?'conic-gradient('+parts+')':'var(--shade)'}"><div><b>${st.list.length}</b><small>持仓标的</small></div></div><div class="legend">${a.map((p,i)=>`<div class="row"><span><i class="dot" style="background:${colors[i]}"></i>${p.sym}</span><b>${st.total?f(p.val/st.total*100,1):'0'}%</b></div>`).join('')}</div></div></section>`
}
function logRow(e){
 const result=realizedMap.get(e.id)
 let s=e.money!=null?((active(e)&&!['买入','卖出','基金认购','基金赎回'].includes(e.kind)?neg.includes(e.kind)?'−':'+':'')+cash(e.money)):e.qty?e.qty+' 股':e.state
 const note=e.note.replace('定投计划费用到账','定投费用返还')
 const desc=tab===1?(note||nameOf(e.sym)):nameOf(e.sym)||note
 const meta=result?(result.pl===null?'待补成本':'盈亏 '+pnlMoney(result.pl,e.cur)):e.qty&&e.money?e.qty+' 股':e.state
 return `<button class="row line" data-id="${esc(e.id)}"><time>${tab===1?e.date.slice(0,10):e.date.slice(5,10).replace('-','/')}${tab===1&&!e.dateOnly?'<small>'+e.date.slice(11)+'</small>':''}</time><div class="desc"><b>${e.sym?'<span>'+esc(e.sym)+'</span> · ':''}${esc(e.kind)}</b><small>${esc(desc)}${e.apply?' · 已联动':''}</small></div><div class="end"><b>${s}</b><small>${meta}</small></div></button>`
}
function overview(st){
 let events=transactions(),us=events.filter(e=>e.cur==='USD'&&active(e))
 return `${marketHead(st)}${figures(st)}
 <div class="middle">${chart(st)}
 <section><div class="row tabhead"><div class="flex"><h2>最近交易</h2><em>Transactions</em></div><button class="link" data-action="all">全部 ${events.length} 笔 ${ic('next')}</button></div><div>${events.slice(0,4).map(logRow).join('')||empty()}</div></section></div>
 <div class="minirow row"><span>买入支出 <b>${cash(sum(us.filter(e=>e.kind==='买入'),'money'))}</b></span><span>卖出回款 <b>${cash(sum(us.filter(e=>e.kind==='卖出'),'money'))}</b></span><span>返费 <b>${cash(sum(us.filter(e=>e.kind==='返费'),'money'))}</b></span><span>股息 <b>${cash(sum(us.filter(e=>e.kind==='股息'),'money'))}</b></span></div>
 <div id="positions">${holdings(st)}${holdingHistory(st)}</div>`
}
const tableOrders=new Map();
const tableTextOrder=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
function sortValue(cell){
 const label=cell.dataset.value??cell.textContent.trim();
 if(!label||['—','待填','待补成本','待更新'].includes(label))return null;
 const normalized=label.replace(/[,$%\s]/g,'').replace('−','-');
 return /^[-+]?\d+(?:\.\d+)?$/.test(normalized)?Number(normalized):label;
}
function applyTableOrder(table,order){
 const header=table.tHead.rows[0];
 for(const [index,th] of Array.from(header.cells).entries()){
  const active=index===order.column;
  if(active)th.setAttribute('aria-sort',order.direction===1?'ascending':'descending');
  else th.removeAttribute('aria-sort');
  th.querySelector('.sort-arrow').textContent=active?(order.direction===1?'↑':'↓'):'↕';
 }
 const body=table.tBodies[0];
 if(!body)return;
 const rows=Array.from(body.rows).map((row,index)=>({row,index,value:sortValue(row.cells[order.column])}));
 rows.sort((a,b)=>{
  if(a.value===null||b.value===null)return a.value===b.value?a.index-b.index:a.value===null?1:-1;
  const delta=typeof a.value==='number'&&typeof b.value==='number'?a.value-b.value:tableTextOrder.compare(String(a.value),String(b.value));
  return order.direction*delta||a.index-b.index;
 });
 body.append(...rows.map(r=>r.row));
}
function enhanceTables(root,group){
 for(const [index,table] of Array.from(root.querySelectorAll('table')).entries()){
  const key=group+'|'+(table.dataset.sortId||index);
  if(!table.tHead&&table.rows[0]?.querySelector('th'))table.createTHead().append(table.rows[0]);
  const header=table.tHead?.rows[0];
  if(!header)continue;
  for(const row of Array.from(table.tBodies[0]?.rows||[])){
   if(row.dataset.total!==undefined)(table.tFoot||table.createTFoot()).append(row);
  }
  for(const [column,th] of Array.from(header.cells).entries()){
   const name=th.textContent.trim();
   const button=document.createElement('button');
   button.type='button';button.className='table-sort';
   button.setAttribute('aria-label','按'+name+'排序');
   const arrow=document.createElement('span');
   arrow.className='sort-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='↕';
   button.append(name,arrow);
   button.onclick=()=>{
    const previous=tableOrders.get(key);
    const order={column,direction:previous?.column===column?-previous.direction:1};
    tableOrders.set(key,order);
    applyTableOrder(table,order);
   };
   th.scope='col';
   th.replaceChildren(button);
  }
  if(!tableOrders.has(key)&&table.dataset.sortId==='current-holdings')tableOrders.set(key,{column:1,direction:-1});
  const order=tableOrders.get(key);
  if(order)applyTableOrder(table,order);
 }
}

function render(){
 const st=stats(db);realizedMap=st.earned.byId
 $('nav').innerHTML=['总览','交易记录'].map((t,i)=>`<button class="${tab===i?'on':''}" aria-pressed="${tab===i}" data-action="go${i}"><em>${['Overview','Transactions'][i]} · </em>${t}</button>`).join('')
 const openDays=new Set(Array.from($('app').querySelectorAll('details[data-holding-day][open]'),el=>el.dataset.holdingDay));
 $('app').innerHTML=[overview,ledger][tab](st);
 for(const detail of $('app').querySelectorAll('details[data-holding-day]'))detail.open=openDays.has(detail.dataset.holdingDay);
 enhanceTables($('app'),tab===0?'overview':'transactions');
 const manual=db.events.some(e=>e.apply)
 $('stamp').textContent='持仓快照 '+date(db.base).slice(0,10)+(manual?' · 含后续记录':'')+' · UTC+8'
 if(tab===1)refreshLogs()
}

let realizedMap=new Map()
function flow(c,m=''){
 const a=db.events.filter(e=>e.cur===c&&transactionKinds.includes(e.kind)&&e.date.startsWith(m)&&active(e)&&!['入金','出金'].includes(e.kind))
 const out=sum(a.filter(e=>neg.includes(e.kind)),'money'),inc=sum(a.filter(e=>!neg.includes(e.kind)),'money')
 return {out,inc,net:round(out-inc)}
}
function showFlow(){
 const months=[...new Set(transactions().map(e=>e.date.slice(0,7)))]
 openBox('投资净投入', ['USD'].map(c=>{
 let rows=months.filter(m=>{let a=flow(c,m);return a.out||a.inc})
 return '<div class="full scroll"><h3>'+c+'</h3><table><tr><th>月份</th><th>买入及费用</th><th>回款及收入</th><th>净投入</th></tr>'+[...rows,''].map(m=>{let a=flow(c,m);return (m?'<tr>':'<tr data-total>')+'<td>'+(m||'合计')+'</td><td>'+f(a.out)+'</td><td>'+f(a.inc)+'</td><td><b>'+f(a.net)+'</b></td></tr>'}).join('')+'</table></div>'}).join('')+
 '<div class="soft full">买入时，现金转为持仓，买入金额不计为亏损。买入及费用包含买入交收金额、单列手续费与税款。卖出回款、股息、返费、投资奖励及利息抵减投入。负数表示收回的金额更多。<br><br>不含银行消费、普通换汇、出入金和未执行的定投。净投入不等于账户余额或投资盈亏。</div>')
}
const transactionKinds=kinds.filter(k=>!k.startsWith('基金')&&!['定投计划','月结单','服务开通'].includes(k))
const transactions=()=>ordered(db.events.filter(e=>e.cur==='USD'&&transactionKinds.includes(e.kind)))
function opts(a,v,all){return (all?'<option value="">'+all+'</option>':'')+a.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}
const empty=()=>'<div class="empty">暂无记录</div>',summary=a=>'<div class="summary">'+a.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')+'</div>'
function resetFilters(){filter={text:'',kind:'',month:''}}
function ledger(){
 let months=[...new Set(transactions().map(e=>e.date.slice(0,7)))]
 if(!months.includes(filter.month))filter.month=''
 return `<section class="card"><div class="filters"><input aria-label="搜索交易" placeholder="搜索代码、名称、备注" value="${esc(filter.text)}" data-filter="text"><select aria-label="月份" data-filter="month">${opts(months,filter.month,'全部月份')}</select><select aria-label="类型" data-filter="kind">${opts(transactionKinds,filter.kind,'全部类型')}</select><button class="link" data-action="reset">重置</button></div><div id="logs"></div></section>`
}
function filtered(){return transactions().filter(e=>(!filter.month||e.date.startsWith(filter.month))&&(!filter.kind||e.kind===filter.kind)&&[e.sym,e.note,e.kind,nameOf(e.sym)].join(' ').toLowerCase().includes(filter.text.trim().toLowerCase()))}
function refreshLogs(){
 let a=filtered()
 $('logs').innerHTML=['USD'].map(c=>{let r=a.filter(active);if(!r.length)return ''
 let amount=k=>sum(r.filter(e=>k==='in'?!neg.includes(e.kind):k==='out'?neg.includes(e.kind):e.kind===k),'money')
 return summary([['买入 · '+c,f(amount('买入'))],['卖出回款 · '+c,f(amount('卖出'))],['股息 · '+c,f(amount('股息'))],['净投入 · '+c,f(round(amount('out')-amount('出金')-amount('in')+amount('入金')))]])}).join('')+`<div class="row"><small>共 ${a.length} 条 · 净投入按筛选结果计算 · 点击编辑</small><button class="link" data-action="export">导出筛选结果 ${ic('save')}</button></div><div>${a.map(logRow).join('')||empty()}</div>`
}
function holdings(st){
 return `<section class="card"><div class="row tabhead"><h2>美股持仓</h2><button class="btn" data-action="quotes">${ic('edit')}手动填价</button></div><div class="scroll"><table data-sort-id="current-holdings"><thead><tr><th>标的</th><th>市值 / 占比</th><th>数量</th><th>参考价 / 均价</th><th>持仓盈亏</th><th>参考价来源</th></tr></thead><tbody>${st.list.map(p=>`<tr><td data-value="${p.sym}"><b>${p.sym}</b><small>${esc(p.name)}</small><button class="link position-entry" data-action="record" data-symbol="${p.sym}">记一笔</button></td><td data-value="${p.val}"><b>${cash(p.val)}</b><small>${st.total?f(100*p.val/st.total,2):0}%</small></td><td>${p.qty}</td><td data-value="${p.price||''}">${p.price?f(p.price,3):'待填'}<small>${f(p.cost,4)}</small></td><td data-value="${p.pl}" class="${cls(p.pl)}">${signed(p.pl)}<small class="${cls(p.pl)}">${p.pct===null?'—':rate(p.pct)}</small></td><td data-value="${esc(p.feed||(p.est?'交收金额估算':p.at===db.base?'原始快照':p.at?'手动更新':''))}">${p.feed?esc(p.feed)+(p.cached?' · 缓存':''):p.est?'交收金额估算':p.at===db.base?'原始快照':p.at?'手动更新':'待更新'}<small>${date(p.at)}</small></td></tr>`).join('')}</tbody></table></div>
 <div class="soft space">按 ${date(db.base)} 的持仓快照和之后勾选联动的交易计算。买入按交收金额加权平均，卖出不改变剩余均价，联动兑换按零成本计入。未填价格的新增兑换暂按零市值。在线估值按持股数乘均价计算参考成本，原快照按券商展示值保留，舍入可能相差数分。表内浮盈亏不含已卖出收益与股息，两项另见总览收益明细。<br>行情时间为 UTC+8，常规交易时段在前台约每分钟查询。延迟或未取得报价时沿用最近参考值。各项按美元显示，红涨绿跌。</div><div class="row space"><button class="link" data-action="snapshot">查看原始快照与当日盈亏 ${ic('next')}</button><button class="link" data-action="positionsCSV">导出持仓</button></div></section>`
}
function openBox(title,content,submit,remove){
 const dlg=$('dlg')
 dlg.innerHTML=`<div class="row"><h2>${title}</h2><button aria-label="关闭" data-action="close">${ic('x')}</button></div><form id="frm" class="form">${content}<div class="warn full" id="err"></div>${submit?`<div class="actions full">${remove?'<button type="button" class="danger" id="del">删除</button>':''}<button type="button" class="btn" data-action="close">取消</button><button class="primary" type="submit">保存</button></div>`:''}</form>`
 function run(f){try{f()}catch(e){$('err').textContent=e.message}}
 $('frm').onsubmit=e=>{e.preventDefault();if(submit)run(submit)}
 if(remove)$('del').onclick=()=>{if(confirm('确定删除这条记录？如已联动，将同步重算持仓。'))run(remove)}
 dlg.onchange=null;
 enhanceTables(dlg,title);
 dlg.showModal()
}
function field(id,label,v='',attrs='',full=false){return `<label class="${full?'full':''}">${label}<input id="${id}" value="${esc(v)}" ${attrs}></label>`}
const numAttr='type="number" step=".01" min=".01" max="9999999999"',codeAttr='maxlength="15" placeholder="如 ABC" style="text-transform:uppercase"',val=id=>$(id).value.trim(),sel=(id,t,a,v)=>`<label>${t}<select id="${id}">${opts(a,v)}</select></label>`
function editEntry(id=null,sym=''){
 const old=transactions().find(e=>e.id===id),e=old||{date:now(),sym,kind:'买入',cur:'USD',money:null,note:'',state:'已完成'}
 openBox(old?'查看 / 编辑交易':'记一笔',`
 ${sel('kind','操作类型',transactionKinds,e.kind)}${field('sym','代码',e.sym,codeAttr+' list="tickers"')}<datalist id="tickers">${opts([...new Set([...db.positions,...transactions()].map(x=>x.sym).filter(Boolean))])}</datalist>
 ${field('time',e.dateOnly?'记账日期（月结单未列时间）':'记账时间',e.dateOnly?e.date.slice(0,10):e.date,'type="'+(e.dateOnly?'date':'datetime-local')+'" required',true)}
 ${field('money','交收金额 · USD（正数）',e.money,numAttr)}
 ${field('qty','股数（可留空）',e.qty,'type="number" step="0.00000001" min="0.00000001" placeholder="按实际成交填写"') }${sel('state','状态',states,e.state)}
 <div id="basisField" class="full">${field('basis','本次卖出部分的总成本（可选）',e.basis,'type="number" step=".01" min="0" placeholder="仅填本次卖出部分的总成本"')}<small>有交收单时可填准确成本。留空使用历史或联动持仓均价，无法匹配时标记为待补。</small></div>
 <label class="full">备注<textarea id="note" maxlength="500" rows="3" placeholder="记录成交、费用或投资想法">${esc(e.note)}</textarea></label>
 <div class="soft full"><label class="check" id="assoc"><input type="checkbox" id="apply" ${e.apply?'checked':''}>同步更新美股持仓</label><div id="hint"></div>${e.source?'<small>来源 · '+esc(e.source)+'</small>':''}</div>`,()=>{
 let d=clone(db),entry={...e,id:id||uid(),date:val('time')+(e.dateOnly?'T00:00':''),kind:val('kind'),sym:val('sym').toUpperCase(),money:!$('money').disabled&&val('money')?+val('money'):null,qty:!$('qty').disabled&&val('qty')?+val('qty'):null,cur:'USD',note:val('note'),state:val('state'),apply:$('apply').checked&&!$('assoc').hidden,source:old?(e.source||'手工') .replace(/ · 已编辑$/,'')+' · 已编辑':'手工'}
 entry.basis=!$('basisField').hidden&&val('basis')!==''?+val('basis'):null
 if(!entry.sym&&!entry.note&&entry.kind==='其他')throw Error('请填写代码或备注。')
 if(!old&&d.events.some(r=>['date','sym','cur','money','qty','kind'].every(k=>r[k]===entry[k]))&&!confirm('已有相同记录。仍要添加吗？'))return
 if(old)d.events[d.events.findIndex(r=>r.id===id)]=entry;else d.events.push(entry)
 valid(d);if(tab===1)resetFilters();save(d,entry.apply?'已保存，持仓已重算':'已保存交易')
 },old?()=>{let d=clone(db);d.events=d.events.filter(x=>x.id!==id);save(d,'已删除')}:null)
 function hint(){
 const k=val('kind'),isTrade=trades.includes(k),past=val('time')<=db.base,can=isTrade&&!past&&done({state:val('state')})
 $('basisField').hidden=k!=='卖出';$('basis').disabled=$('basisField').hidden
 $('assoc').hidden=!can
 $('qty').required=k==='兑换'||(can&&$('apply').checked)
 $('sym').required=isTrade||['股息','定投计划'].includes(k)
 $('money').required=moneyKinds.includes(k)
 $('money').disabled=!moneyKinds.includes(k)
 $('qty').disabled=!isTrade
 $('hint').textContent=can?(k==='兑换'?'勾选后按零成本加入，请在持仓页更新参考价。':'填入实际股数并勾选才会更新持仓。手续费已含在交收金额时，无需另记。'):past&&isTrade?'早于或等于快照时间，仅保存流水，不重复计入持仓。':moneyKinds.includes(k)?'已完成的收支以美元汇总。':'此记录不影响现金。'
 }
 for(let i of ['kind','time','state','apply'])$(i).onchange=hint;
 hint()
}
function quotes(){
 let list=stats(db).list
 openBox('更新参考价',`<div class="soft full">仅填需要手动修正的价格。更新的在线报价会替代手填价。仅影响市值和浮盈亏，不产生现金流水。</div>`+list.map((p,i)=>field('price'+i,p.sym,'','type="number" min=".000001" step="any" placeholder="'+f(p.price,3)+'"')).join(''),()=>{
 let d=clone(db)
 list.forEach((p,i)=>{if(val('price'+i)){if(p.at>now())throw Error('存在未来时间的交易，请检查日期。');d.quotes[p.sym]={price:+val('price'+i),at:now()}}})
 save(d)
 })
}
function snapshot(){
 openBox('原始美股快照',`<p class="soft full">${date(db.base)} · USD · 原始持仓数据</p><div class="scroll full"><table><tr><th>标的 / 数量</th><th>价格 / 成本</th><th>市值 / 盈亏</th><th>当日盈亏</th></tr>${db.positions.map(p=>`<tr><td data-value="${p.sym}">${p.sym}<small>${p.qty}</small></td><td data-value="${p.price}">${f(p.price,3)}<small>${f(p.cost,4)}</small></td><td data-value="${p.val}">${cash(p.val)}<small>${signed(p.pl)}</small></td><td data-value="${p.day}">${signed(p.day)}<small>${rate(p.dp)}</small></td></tr>`).join('')}</table></div>`)
}
function download(name,str,mime='application/json'){
 let a=document.createElement('a'),url=URL.createObjectURL(new Blob([str],{type:mime}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function saveCsv(title,rows){
 const safe=x=>{let t=String(x??'');if(typeof x==='string'&&/^\s*[+=@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'}
 download(title+'-'+now().slice(0,10)+'.csv','\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
function csv(all=false){saveCsv('投资流水',[['时间','类别','代码','币种','金额','股数','状态','计入现金收支','联动持仓','备注','来源','卖出总成本','已实现交易盈亏','成本口径'],...(all?transactions():filtered()).map(e=>[e.dateOnly?e.date.slice(0,10):date(e.date),e.kind,e.sym,e.cur,e.money,e.qty,e.state,active(e)?neg.includes(e.kind)?-e.money:e.money:0,e.apply?'是':'否',e.note,e.source,realizedMap.get(e.id)?.basis,realizedMap.get(e.id)?.pl,realizedMap.get(e.id)?.why])])}
function positionsCSV(){saveCsv('美股持仓',[['代码','名称','数量','成本单价','参考价','市值USD','持仓盈亏USD','持仓盈亏率%','参考价时间'],...stats(db).list.map(p=>[p.sym,p.name,p.qty,p.cost,p.price,p.val,p.pl,p.pct,date(p.at)])])}
function backup(){download('拾股备份-'+now().replace(':','-')+'.json',JSON.stringify(db,null,2))}
function exportHistory(){
 saveCsv('美股估值历史',[['日期 UTC+8','美股市值 USD','美元现金','总资产 USD','美股累计盈亏 USD','报价与来源'],
  ...stockHistory().map(({day,info})=>[day,info.mv,info.cash,info.total,info.pl,JSON.stringify(info.prices)])]);
}
function manage(){
 openBox('数据管理',`<div class="soft full">数据保存在私人数据库中，刷新或关闭页面后需重新登录。完整备份包含存档的原始流水。</div>
 <button class="primary full" type="button" data-action="backup">${ic('save')}导出完整备份 · JSON</button>
 <button class="btn full" type="button" data-action="file">从 JSON 恢复账本</button>
 <button class="btn" type="button" data-action="exportAll">全部交易 CSV</button><button class="btn" type="button" data-action="positionsCSV">美股持仓 CSV</button>
 <button class="btn full" type="button" data-action="exportHistory">另存估值历史 · CSV</button><div class="full soft">估值历史独立保存，恢复账本不会修改历史。只记录投资活动。净投入是买入及费用扣除回款和收入后的金额，持仓盈亏按快照及之后联动的交易计算。股息与卖出盈亏可在总览查看。返费抵减净投入。</div>`)
}
$('file').onchange=async ev=>{
 let file=ev.target.files[0];if(!file)return;ev.target.value=''
 try{if(file.size>15000000)throw Error('文件过大');let d=JSON.parse(await file.text());valid(d)
 if(!authorized)return; if(confirm(db?'将用备份中的 '+d.events.length+' 条记录替换云端账本。请确认已有备份。':'将向已验证的私人数据库写入 '+d.events.length+' 条记录及持仓。确认导入？')){resetFilters();save(d,'已恢复账本')}}
 catch(e){const msg='请使用本地账本导出的完整 JSON 备份。';if($('dlg').open)$('err').textContent=msg;else statusText(msg)}
}
$('app').onclick=ev=>{let b=ev.target.closest('[data-id]');if(b)editEntry(b.dataset.id)}
$('add').innerHTML=ic('plus')+'记一笔';$('add').onclick=()=>editEntry()
$('backup').innerHTML=ic('data')+'数据管理';$('backup').onclick=manage
boot().catch(()=>screen('连接未完成','请检查网络和项目配置，再重新登录。','retry'))
