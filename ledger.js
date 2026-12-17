
'use strict'
window.ledgerConfig={"project":"jugajsuykhhmsfmlyrjd","publishableKey":"sb_publishable_u-D1IDZWL0qPjTBv-34RIg_Y1Y5my2m"};
const $=id=>document.getElementById(id),clone=structuredClone
let db=null,tab=0,filter={text:'',kind:'',month:'',cur:''},timer,client,revision=0,saving=false,checking=false,authorized=false
const {project,publishableKey}=window.ledgerConfig
const home=location.origin+location.pathname
const statusText=(m)=>{$('message').textContent=m}
function screen(title,body,mode='none'){
 $('lock').hidden=false;$('content').hidden=true;$('rail').hidden=true
 $('lockTitle').textContent=title;statusText(body)
 $('signin').hidden=mode!=='login';$('start').hidden=mode!=='start';$('restart').hidden=mode!=='retry'
 $('leave').hidden=!authorized&&mode!=='retry'
}
function showBook(payload){
 valid(payload);db=payload;$('lock').hidden=true;$('content').hidden=false;$('rail').hidden=false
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
 if(!code){screen('私人投资账本',url.searchParams.has('error')?'授权未完成，请重试。':'仅指定的 GitHub 账号可读取和修改记录。','login');return}
 const {error,data}=await client.auth.exchangeCodeForSession(code)
 if(error||!data.session){screen('登录未完成','请在当前标签页重新登录。','login');return}
 await synchronize()
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button[data-action]')
 if(!b||b.disabled||!authorized||saving)return
 const a=b.dataset.action
 if(a==='go0'||a==='go1')go(+a[2])
 else if(a==='record')editEntry(null,b.dataset.symbol)
 else ({exportHistory,refreshMarket,fundInfo,explainValue,historyView,showRealized,showFlow,togglePositions,quotes,snapshot,positionsCSV,backup,all:()=>{resetFilters();go(1)},reset:()=>{resetFilters();render()},export:()=>csv(),exportAll:()=>csv(true),close:()=>$('dlg').close(),file:()=>$('file').click()})[a]?.()
})
function onfilter(e){let k=e.target.dataset.filter;if(['text','month','kind','cur'].includes(k)){filter[k]=e.target.value;refreshLogs()}}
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
 const currencies=['USD','HKD'].map(cur=>{
  let sales=rows.filter(r=>r.e.cur===cur).reverse(),known=sales.filter(r=>r.pl!==null)
  let div=sum(all.filter(e=>e.cur===cur&&['股息','基金分红'].includes(e.kind)),'money')
  const profit=sum(known,'pl')
  return {cur,sales,div,profit,net:round(profit+div),pending:sales.length-known.length,est:known.some(r=>r.est),none:sales.length>0&&!known.length}
 })
 return {currencies,byId:new Map(rows.map(r=>[r.e.id,r]))}
}
const pnlMoney=(n,c)=>signed(n).replace('$',c==='HKD'?'HK$':'$')
function showRealized(){
 const groups=stats(db).earned.currencies
 openBox('已实现收益明细',groups.map(r=>{
 if(r.cur!=='USD'&&!r.sales.length&&!r.div)return ''
 const money=n=>pnlMoney(n,r.cur)
 return `<section class="full"><div class="row"><h3>${r.cur} · ${r.pending?'已计算部分':'含分红合计'}${r.sales.some(x=>x.est&&x.e.qty)?'（估算）':''}</h3><b class="amount ${cls(r.net)}">${money(r.net)}</b></div>
 ${r.sales.map(({e,qty,why,basis,pl})=>`<div class="soft space wraptext"><div class="row"><b>${esc(e.sym||e.kind)} · ${e.date.slice(0,10)}</b><b class="${cls(pl)}">${pl===null?'待补成本':money(pl)}</b></div>
 <div>卖出回款 ${f(e.money)}${basis===null?'':' − 对应成本 '+f(basis)}${basis>0?' · '+rate(pl/basis*100):''}</div>
 <small>${why}${qty&&e.qty?' · '+qty+(e.kind==='基金赎回'?' 份':' 股'):''}</small>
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
 for(let k of ['fund','fx']){
  let item=data[k]
  if(isDay(item?.date)&&pos(k==='fund'?item.price:item.rate)&&(!market[k]||item.date>=market[k].date))market[k]={...item,cached:fromHistory}
 }
}
function fundState(){
 const rows=transactions().filter(e=>active(e)&&e.cur==='HKD'&&e.kind.startsWith('基金')).reverse()
 const lots=rows.filter(e=>['基金认购','基金赎回'].includes(e.kind))
 const name=lots.find(e=>e.note&&db.fundNote?.includes(e.note.split(' · ')[0]))?.note.split(' · ')[0]||'港元基金'
 let qty=0,bad=false
 const nav=market.fund
 for(let e of lots){
  if(!(e.qty>0)||(e.sym?e.sym!==nav?.isin:!e.note||e.note.split(' · ')[0]!==name))bad=true
  qty+=e.qty*(e.kind==='基金认购'?1:-1)
  if(qty< -1e-7)bad=true
 }
 qty=+qty.toFixed(8)
 const amount=k=>sum(rows.filter(e=>e.kind===k),'money')
 const net=round(amount('基金认购')-amount('基金退款')-amount('基金赎回')),div=amount('基金分红')
 const mv=bad||qty&&!nav?null:round(qty*(nav?.price||0))
 return {name,qty,bad,mv,net,div,buy:amount('基金认购'),refund:amount('基金退款'),sold:amount('基金赎回'),pl:mv===null?null:round(mv-net+div),has:lots.length>0}
}
function valuation(st){
 const fund=fundState(),fx=market.fx?.rate,u=flow('USD').net,h=flow('HKD').net
 const mismatch=db.events.some(e=>done(e)&&(trades.includes(e.kind)&&(e.cur!=='USD'||e.date>db.base&&!e.apply)||e.kind.startsWith('基金')&&e.cur!=='HKD'))
 const ready=!mismatch&&fund.mv!==null&&fx&&st.list.every(p=>p.price>0)
 return {fund,u,h,fx,mismatch,mv:ready?round(st.total+fund.mv/fx):null,pl:ready?round(st.total-u+(fund.mv-h)/fx):null}
}
function marketHead(st){
 const {fund:g,mv,pl,fx,mismatch}=valuation(st),nav=market.fund
 const count=st.list.filter(p=>p.feed&&!p.cached).length
 const times=st.list.filter(p=>p.feed&&!p.cached).map(p=>p.at).sort()
 const asOf=times.length?' · '+date(times[0]).slice(5)+(times.at(-1)===times[0]?'':'–'+(times[0].slice(0,10)===times.at(-1).slice(0,10)?times.at(-1).slice(11):date(times.at(-1)).slice(5)))+' UTC+8':''
 const issue=mismatch?'有交易未联动持仓，暂不合并':g.bad?'请核对基金份额及类别':notice
 return `<section class="quotes"><div class="row tape">
 <span><small>合计市值 · USD</small><b>${mv===null?'—':cash(mv)}</b></span>
 <button class="plain" data-action="explainValue"><small>累计盈亏 · 含奖励 ${ic('next')}</small><b class="${cls(pl)}">${pl===null?'—':signed(pl)}</b></button>
 <button class="plain" data-action="fundInfo"><small>基金市值 · 认购 HK${cash(g.buy)} ${ic('next')}</small><b>${g.mv===null?'—':'HK'+cash(g.mv)}</b> <span class="${cls(g.pl)}">${g.pl===null?'':'含息 '+pnlMoney(g.pl,'HKD')}</span></button>
 <div class="market-actions"><button class="link" data-action="historyView">估值历史</button><button class="btn" data-action="refreshMarket" ${fetching?'disabled':''}>${fetching?'查询中…':'刷新行情'}</button></div>
 </div><div class="row feed"><small>美股常规时段 · ${count}/${st.list.length} 项在线${count<st.list.length?'，其余沿用参考价':''}${asOf} · 报价可能延迟</small><small>${nav?'净值 HK'+cash(nav.price)+' · '+nav.date+(nav.cached?' 缓存':''):'净值待更新'}　${fx?'USD/HKD '+f(fx,4)+' · '+market.fx.date+(market.fx.cached?' 缓存':''):'汇率待更新'}</small></div>
 ${issue?'<small class="warn">'+esc(issue)+'</small>':''}</section>`
}
function explainValue(){
 const st=stats(db),{u,h,fx,fund:g,mv,pl}=valuation(st)
 openBox('累计盈亏 · 美元',`<section class="full">
 <div class="row"><span>美股市值 − 美元净投入</span><b>${signed(round(st.total-u))}</b></div>
 <small>${cash(st.total)} − ${cash(u)}</small>
 <div class="row space"><span>港元基金市值 − 港元净投入</span><b>${g.mv===null?'—':pnlMoney(round(g.mv-h),'HKD')}</b></div>
 <small>${g.mv===null?'—':'HK'+cash(g.mv)} − HK${cash(h)}</small>
 <div class="row space"><span>合计市值</span><b>${mv===null?'—':cash(mv)}</b></div>
 <div class="row space"><span>累计盈亏</span><b class="${cls(pl)}">${pl===null?'—':signed(pl)}</b></div>
 <div class="soft space">每种货币的持仓市值减去净投入，再用同一参考汇率折成美元。已包含买卖交收、分红、返费、投资奖励及单列费用，勿再加已实现收益。港元奖励单独抵减净投入，不计入基金业绩。未计历史换汇损益或账户闲置现金。<br><br>${fx?'Frankfurter · '+market.fx.date+' · 1 USD = '+f(fx,4)+' HKD':'等待汇率'}。以账本记录完整、持仓已核对为前提。</div></section>`)
}
function fundInfo(){
 const g=fundState(),q=market.fund
 openBox('基金估值 · HKD',`<section class="full"><b>${esc(g.name)}</b><small>${q?'Franklin Templeton · '+esc(q.isin)+' · '+q.date+(q.cached?' 缓存':''):'暂未取得净值'}</small>
 ${[['认购金额','HK'+cash(g.buy)],['认购余额退款',f(g.refund)],...(g.sold?[['赎回到账',f(g.sold)]]:[]),['持有份额',g.bad?'待核对':g.qty],['每份净值',q?f(q.price,4):'—'],['基金市值',g.mv===null?'—':f(g.mv)],['已收分红',f(g.div)],['累计盈亏（含分红）',g.pl===null?'—':pnlMoney(g.pl,'HKD')]].map(([a,b])=>`<div class="row space"><span>${a}</span><b>${b}</b></div>`).join('')}
 <div class="soft space">${g.mv===null?'等待净值或核对份额。':'市值 '+f(g.mv)+' ＋ 分红 '+f(g.div)+' ＋ 退款 '+f(g.refund)+(g.sold?' ＋ 赎回 '+f(g.sold):'')+' − 认购 '+f(g.buy)+' ＝ '+pnlMoney(g.pl,'HKD')}<br>股票现金奖励不计入基金收益。新增同一基金的认购或赎回时，请填写实际份额，代码使用上方 ISIN。</div></section>`)
}
function historyView(){
 const rows=marks.filter(r=>isDay(r.day)&&Number.isFinite(r.info?.mv)&&Number.isFinite(r.info.pl))
 openBox('估值历史',`<div class="full soft">按北京时间每天保留一次最近的完整在线估值，只记录打开账本并成功刷新行情的日期。含基金及奖励，按当次参考汇率折算。历史记录保留当时的持仓与报价。</div><div class="full scroll">${rows.length?'<table><tr><th>日期</th><th>市值 USD</th><th>累计盈亏 USD</th><th>USD/HKD</th></tr>'+rows.map(({day,info:v})=>`<tr><td>${day}</td><td>${cash(v.mv)}</td><td class="${cls(v.pl)}">${signed(v.pl)}</td><td>${f(v.fx?.rate,4)}</td></tr>`).join('')+'</table>':empty()}</div>`)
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
  for(let q of [...Object.values(market.prices),market.fx,market.fund])if(q)q.cached=true
  if(error||!data?.prices)throw Error('行情服务暂不可用'+(error?.context?.status?' ('+error.context.status+')':'')+'，保留上次参考价')
  mergeMarket(data)
  const st=stats(db),{mv,pl}=valuation(st)
  const incomplete=[!data.fund?'基金净值':'',!data.fx?'汇率':'',...syms.filter(s=>!data.prices[s])].filter(Boolean)
  if(incomplete.length)notice='暂未取得 '+incomplete.join('、')+'，已保留可用参考值'
  else if(mv!==null&&!market.fund?.cached&&!market.fx?.cached&&st.list.every(p=>p.feed&&!p.cached)){
   const info={prices:Object.fromEntries(syms.map(s=>[s,market.prices[s]])),fx:market.fx,fund:market.fund,mv,pl,rev}
   const prev=marks[0]
   if(prev?.day!==local8().slice(0,10)||prev.info.rev!==rev||mv!==prev.info.mv||pl!==prev.info.pl||prev.info.fund?.date!==market.fund.date||prev.info.fx?.date!==market.fx.date||syms.some(s=>prev.info.prices?.[s]?.at!==info.prices[s].at)){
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
 return `<section><div class="row tabhead"><div class="flex"><h2>美股分布</h2><em>Portfolio</em></div><button class="link" id="showPositions" data-action="togglePositions">${expanded?"收起持仓":"查看持仓"} ${ic('next')}</button></div><div class="allocBody"><div class="ring" style="background:${st.total?'conic-gradient('+parts+')':'var(--shade)'}"><div><b>${st.list.length}</b><small>持仓标的</small></div></div><div class="legend">${a.map((p,i)=>`<div class="row"><span><i class="dot" style="background:${colors[i]}"></i>${p.sym}</span><b>${st.total?f(p.val/st.total*100,1):'0'}%</b></div>`).join('')}</div></div></section>`
}
function logRow(e){
 const result=realizedMap.get(e.id)
 let s=e.money!=null?((active(e)&&!['买入','卖出','基金认购','基金赎回'].includes(e.kind)?neg.includes(e.kind)?'−':'+':'')+(e.cur==='HKD'?'HK':'')+cash(e.money)):e.qty?e.qty+' 股':e.state
 const note=e.note.replace('定投计划费用到账','定投费用返还')
 const desc=tab===1?(note||nameOf(e.sym)):nameOf(e.sym)||note
 const meta=result?(result.pl===null?'待补成本':'盈亏 '+pnlMoney(result.pl,e.cur)):e.qty&&e.money?e.qty+(e.kind.startsWith('基金')?' 份':' 股'):e.state
 return `<button class="row line" data-id="${esc(e.id)}"><time>${tab===1?e.date.slice(0,10):e.date.slice(5,10).replace('-','/')}${tab===1&&!e.dateOnly?'<small>'+e.date.slice(11)+'</small>':''}</time><div class="desc"><b>${e.sym?'<span>'+esc(e.sym)+'</span> · ':''}${esc(e.kind)}</b><small>${esc(desc)}${e.apply?' · 已联动':''}</small></div><div class="end"><b>${s}</b><small>${meta}</small></div></button>`
}
function overview(st){
 let events=transactions(),us=events.filter(e=>e.cur==='USD'&&active(e))
 return `${marketHead(st)}${figures(st)}
 <div class="middle">${chart(st)}
 <section><div class="row tabhead"><div class="flex"><h2>最近交易</h2><em>Transactions</em></div><button class="link" data-action="all">全部 ${events.length} 笔 ${ic('next')}</button></div><div>${events.slice(0,4).map(logRow).join('')||empty()}</div></section></div>
 <div class="minirow row"><span>买入支出 <b>${cash(sum(us.filter(e=>e.kind==='买入'),'money'))}</b></span><span>卖出回款 <b>${cash(sum(us.filter(e=>e.kind==='卖出'),'money'))}</b></span><span>返费 <b>${cash(sum(us.filter(e=>e.kind==='返费'),'money'))}</b></span><span>基金认购 <b>HK${cash(fundState().buy)}</b></span></div>
 <div id="positions" ${expanded?"":"hidden"}>${holdings(st)}</div>`
}
function render(){
 const st=stats(db);realizedMap=st.earned.byId
 $('nav').innerHTML=['总览','交易记录'].map((t,i)=>`<button class="${tab===i?'on':''}" aria-pressed="${tab===i}" data-action="go${i}"><em>${['Overview','Transactions'][i]} · </em>${t}</button>`).join('')
 $('app').innerHTML=[overview,ledger][tab](st)
 const manual=db.events.some(e=>e.apply)
 $('stamp').textContent='持仓快照 '+date(db.base).slice(0,10)+(manual?' · 含后续记录':'')+' · UTC+8'
 if(tab===1)refreshLogs()
}

let realizedMap=new Map()
function flow(c,m=''){
 const a=db.events.filter(e=>e.cur===c&&e.date.startsWith(m)&&active(e)&&!['入金','出金'].includes(e.kind))
 const out=sum(a.filter(e=>neg.includes(e.kind)),'money'),inc=sum(a.filter(e=>!neg.includes(e.kind)),'money')
 return {out,inc,net:round(out-inc)}
}
function showFlow(){
 const months=[...new Set(transactions().map(e=>e.date.slice(0,7)))]
 openBox('投资净投入', ['USD','HKD'].map(c=>{
 let rows=months.filter(m=>{let a=flow(c,m);return a.out||a.inc})
 return '<div class="full scroll"><h3>'+c+'</h3><table><tr><th>月份</th><th>买入及费用</th><th>回款及收入</th><th>净投入</th></tr>'+[...rows,''].map(m=>{let a=flow(c,m);return '<tr><td>'+(m||'合计')+'</td><td>'+f(a.out)+'</td><td>'+f(a.inc)+'</td><td><b>'+f(a.net)+'</b></td></tr>'}).join('')+'</table></div>'}).join('')+
 '<div class="soft full">买入时，现金转为持仓，买入金额不计为亏损。投入包括买入、认购和单列的费用税款。卖出、赎回、分红、返费、投资奖励及利息抵减支出。负数表示收回的金额更多。<br><br>不含银行消费、普通换汇、出入金和未执行的定投。净投入不等于账户余额或投资盈亏。</div>')
}
const transactionKinds=kinds.filter(k=>!['定投计划','月结单','服务开通'].includes(k))
const transactions=()=>ordered(db.events.filter(e=>transactionKinds.includes(e.kind)))
let expanded=false
function togglePositions(){
 expanded=!expanded
 $('positions').hidden=!expanded
 $('showPositions').innerHTML=(expanded?'收起持仓':'查看持仓')+ic('next')
 if(expanded)$('positions').scrollIntoView({block:'nearest'})
}
function opts(a,v,all){return (all?'<option value="">'+all+'</option>':'')+a.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}
const empty=()=>'<div class="empty">暂无记录</div>',summary=a=>'<div class="summary">'+a.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')+'</div>'
function resetFilters(){filter={text:'',kind:'',cur:'',month:''}}
function ledger(){
 let months=[...new Set(transactions().map(e=>e.date.slice(0,7)))]
 if(!months.includes(filter.month))filter.month=''
 return `<section class="card"><div class="filters"><input aria-label="搜索交易" placeholder="搜索代码、名称、备注" value="${esc(filter.text)}" data-filter="text"><select aria-label="月份" data-filter="month">${opts(months,filter.month,'全部月份')}</select><select aria-label="类型" data-filter="kind">${opts(transactionKinds,filter.kind,'全部类型')}</select><select aria-label="币种" data-filter="cur">${opts(['USD','HKD'],filter.cur,'全部币种')}</select><button class="link" data-action="reset">重置</button></div><div id="logs"></div></section>`
}
function filtered(){return transactions().filter(e=>(!filter.month||e.date.startsWith(filter.month))&&(!filter.kind||e.kind===filter.kind)&&(!filter.cur||e.cur===filter.cur)&&[e.sym,e.note,e.kind,nameOf(e.sym)].join(' ').toLowerCase().includes(filter.text.trim().toLowerCase()))}
function refreshLogs(){
 let a=filtered()
 $('logs').innerHTML=['USD','HKD'].map(c=>{let r=a.filter(e=>e.cur===c&&active(e));if(!r.length)return ''
 let amount=k=>sum(r.filter(e=>k==='in'?!neg.includes(e.kind):k==='out'?neg.includes(e.kind):e.kind===k),'money')
 return summary([['买入及认购 · '+c,f(amount('买入')+amount('基金认购'))],['卖出及赎回 · '+c,f(amount('卖出')+amount('基金赎回'))],['股息及分红 · '+c,f(amount('股息')+amount('基金分红'))],['净投入 · '+c,f(round(amount('out')-amount('出金')-amount('in')+amount('入金')))]])}).join('')+`<div class="row"><small>共 ${a.length} 条 · 净投入按筛选结果计算 · 点击编辑</small><button class="link" data-action="export">导出筛选结果 ${ic('save')}</button></div><div>${a.map(logRow).join('')||empty()}</div>`
}
function holdings(st){
 return `<section class="card"><div class="row tabhead"><h2>美股持仓</h2><button class="btn" data-action="quotes">${ic('edit')}手动填价</button></div><div class="scroll"><table><thead><tr><th>标的</th><th>市值 / 占比</th><th>数量</th><th>参考价 / 均价</th><th>持仓盈亏</th><th>参考价来源</th><th>操作</th></tr></thead><tbody>${st.list.map(p=>`<tr><td><b>${p.sym}</b><small>${esc(p.name)}</small></td><td><b>${cash(p.val)}</b><small>${st.total?f(100*p.val/st.total,2):0}%</small></td><td>${p.qty}</td><td>${p.price?f(p.price,3):'待填'}<small>${f(p.cost,4)}</small></td><td class="${cls(p.pl)}">${signed(p.pl)}<small class="${cls(p.pl)}">${p.pct===null?'—':rate(p.pct)}</small></td><td>${p.feed?esc(p.feed)+(p.cached?' · 缓存':''):p.est?'交收金额估算':p.at===db.base?'原始快照':p.at?'手动更新':'待更新'}<small>${date(p.at)}</small></td><td><button class="link" data-action="record" data-symbol="${p.sym}">记一笔</button></td></tr>`).join('')}</tbody></table></div>
 <div class="soft space">按 ${date(db.base)} 的持仓快照和之后勾选联动的交易计算。买入按交收金额加权平均，卖出不改变剩余均价，联动兑换按零成本计入。未填价格的新增兑换暂按零市值。在线估值按持股数乘均价计算参考成本，原快照按券商展示值保留，舍入可能相差数分。表内浮盈亏不含已卖出收益与股息，两项另见总览收益明细。<br>行情时间为 UTC+8，常规交易时段在前台约每分钟查询。延迟或未取得报价时沿用最近参考值。各项按美元显示，红涨绿跌。</div><div class="row space"><button class="link" data-action="snapshot">查看原始快照与当日盈亏 ${ic('next')}</button><button class="link" data-action="positionsCSV">导出持仓</button></div></section>`
}
function openBox(title,content,submit,remove){
 const dlg=$('dlg')
 dlg.innerHTML=`<div class="row"><h2>${title}</h2><button aria-label="关闭" data-action="close">${ic('x')}</button></div><form id="frm" class="form">${content}<div class="warn full" id="err"></div>${submit?`<div class="actions full">${remove?'<button type="button" class="danger" id="del">删除</button>':''}<button type="button" class="btn" data-action="close">取消</button><button class="primary" type="submit">保存</button></div>`:''}</form>`
 function run(f){try{f()}catch(e){$('err').textContent=e.message}}
 $('frm').onsubmit=e=>{e.preventDefault();if(submit)run(submit)}
 if(remove)$('del').onclick=()=>{if(confirm('确定删除这条记录？如已联动，将同步重算持仓。'))run(remove)}
 dlg.showModal()
}
function field(id,label,v='',attrs='',full=false){return `<label class="${full?'full':''}">${label}<input id="${id}" value="${esc(v)}" ${attrs}></label>`}
const numAttr='type="number" step=".01" min=".01" max="9999999999"',codeAttr='maxlength="15" placeholder="如 ABC" style="text-transform:uppercase"',val=id=>$(id).value.trim(),sel=(id,t,a,v)=>`<label>${t}<select id="${id}">${opts(a,v)}</select></label>`
function editEntry(id=null,sym=''){
 const old=db.events.find(e=>e.id===id),e=old||{date:now(),sym,kind:'买入',cur:'USD',money:null,note:'',state:'已完成'}
 openBox(old?'查看 / 编辑交易':'记一笔',`
 ${sel('kind','操作类型',transactionKinds,e.kind)}${field('sym','代码',e.sym,codeAttr+' list="tickers"')}<datalist id="tickers">${opts([...new Set([...db.positions,...db.events].map(x=>x.sym).filter(Boolean))])}</datalist>
 ${field('time',e.dateOnly?'记账日期（月结单未列时间）':'记账时间',e.dateOnly?e.date.slice(0,10):e.date,'type="'+(e.dateOnly?'date':'datetime-local')+'" required',true)}
 ${sel('cur','币种',['USD','HKD'],e.cur)}${field('money','交收 / 收支金额（正数）',e.money,numAttr)}
 ${field('qty','股数 / 份额（可留空）',e.qty,'type="number" step="0.00000001" min="0.00000001" placeholder="按实际成交填写"') }${sel('state','状态',states,e.state)}
 <div id="basisField" class="full">${field('basis','本次卖出部分的总成本（可选）',e.basis,'type="number" step=".01" min="0" placeholder="仅填本次卖出部分的总成本"')}<small>有交收单时可填准确成本。留空使用历史或联动持仓均价，无法匹配时标记为待补。</small></div>
 <label class="full">备注<textarea id="note" maxlength="500" rows="3" placeholder="记录成交、费用或投资想法">${esc(e.note)}</textarea></label>
 <div class="soft full"><label class="check" id="assoc"><input type="checkbox" id="apply" ${e.apply?'checked':''}>同步更新美股持仓</label><div id="hint"></div>${e.source?'<small>来源 · '+esc(e.source)+'</small>':''}</div>`,()=>{
 let d=clone(db),entry={...e,id:id||uid(),date:val('time')+(e.dateOnly?'T00:00':''),kind:val('kind'),sym:val('sym').toUpperCase(),money:!$('money').disabled&&val('money')?+val('money'):null,qty:!$('qty').disabled&&val('qty')?+val('qty'):null,cur:val('cur'),note:val('note'),state:val('state'),apply:$('apply').checked&&!$('assoc').hidden,source:old?(e.source||'手工') .replace(/ · 已编辑$/,'')+' · 已编辑':'手工'}
 entry.basis=!$('basisField').hidden&&val('basis')!==''?+val('basis'):null
 if(!entry.sym&&!entry.note&&entry.kind==='其他')throw Error('请填写代码或备注。')
 if(!old&&d.events.some(r=>['date','sym','cur','money','qty','kind'].every(k=>r[k]===entry[k]))&&!confirm('已有相同记录。仍要添加吗？'))return
 if(old)d.events[d.events.findIndex(r=>r.id===id)]=entry;else d.events.push(entry)
 valid(d);if(tab===1)resetFilters();save(d,entry.apply?'已保存，持仓已重算':'已保存交易')
 },old?()=>{let d=clone(db);d.events=d.events.filter(x=>x.id!==id);save(d,'已删除')}:null)
 function hint(){
 const k=val('kind'),fundTrade=['基金认购','基金赎回'].includes(k),isTrade=trades.includes(k),past=val('time')<=db.base,can=isTrade&&!past&&val('cur')==='USD'&&done({state:val('state')})
 $('basisField').hidden=!['卖出','基金赎回'].includes(k);$('basis').disabled=$('basisField').hidden
 $('assoc').hidden=!can
 $('qty').required=(!old&&fundTrade)||k==='兑换'||(can&&$('apply').checked)
 $('sym').required=isTrade||['股息','定投计划'].includes(k)
 $('money').required=moneyKinds.includes(k)
 $('money').disabled=!moneyKinds.includes(k)
 $('qty').disabled=!isTrade&&!['基金认购','基金赎回'].includes(k)
 $('hint').textContent=fundTrade?'当前只自动估值已接入的港元基金。请核对币种和份额，代码填写对应 ISIN '+(market.fund?.isin||'')+'。':can?(k==='兑换'?'勾选后按零成本加入，请在持仓页更新参考价。':'填入实际股数并勾选才会更新持仓。手续费已含在交收金额时，无需另记。'):past&&isTrade?'早于或等于快照时间，仅保存流水，不重复计入持仓。':moneyKinds.includes(k)?'已完成的收支按币种分别汇总。':'此记录不现金变动（买入为负）。'
 }
 for(let i of ['kind','time','state','apply','cur'])$(i).onchange=()=>{if(i==='kind'&&!old&&['基金认购','基金赎回','基金退款','基金分红'].includes(val('kind'))){$('cur').value='HKD'}hint()}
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
 openBox('原始美股快照',`<p class="soft full">${date(db.base)} · USD · 原始持仓数据</p><div class="scroll full"><table><tr><th>标的 / 数量</th><th>价格 / 成本</th><th>市值 / 盈亏</th><th>当日盈亏</th></tr>${db.positions.map(p=>`<tr><td>${p.sym}<small>${p.qty}</small></td><td>${f(p.price,3)}<small>${f(p.cost,4)}</small></td><td>${cash(p.val)}<small>${signed(p.pl)}</small></td><td>${signed(p.day)}<small>${rate(p.dp)}</small></td></tr>`).join('')}</table></div>`)
}
function download(name,str,mime='application/json'){
 let a=document.createElement('a'),url=URL.createObjectURL(new Blob([str],{type:mime}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function saveCsv(title,rows){
 const safe=x=>{let t=String(x??'');if(typeof x==='string'&&/^\s*[+=@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'}
 download(title+'-'+now().slice(0,10)+'.csv','\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
function csv(all=false){saveCsv('投资流水',[['时间','类别','代码','币种','金额','股数或份额','状态','计入现金收支','联动持仓','备注','来源','卖出总成本','已实现交易盈亏','成本口径'],...(all?transactions():filtered()).map(e=>[e.dateOnly?e.date.slice(0,10):date(e.date),e.kind,e.sym,e.cur,e.money,e.qty,e.state,active(e)?neg.includes(e.kind)?-e.money:e.money:0,e.apply?'是':'否',e.note,e.source,realizedMap.get(e.id)?.basis,realizedMap.get(e.id)?.pl,realizedMap.get(e.id)?.why])])}
function positionsCSV(){saveCsv('美股持仓',[['代码','名称','数量','成本单价','参考价','市值USD','持仓盈亏USD','持仓盈亏率%','参考价时间'],...stats(db).list.map(p=>[p.sym,p.name,p.qty,p.cost,p.price,p.val,p.pl,p.pct,date(p.at)])])}
function backup(){download('拾股备份-'+now().replace(':','-')+'.json',JSON.stringify(db,null,2))}
function exportHistory(){saveCsv('估值历史',[['日期 UTC+8','总市值 USD','累计盈亏 USD','基金单位净值 HKD','净值日期','USD/HKD','汇率日期','美股价格与来源'],...marks.map(({day,info:i})=>[day,i.mv,i.pl,i.fund?.price,i.fund?.date,i.fx?.rate,i.fx?.date,JSON.stringify(i.prices)])])}
function manage(){
 openBox('数据管理',`<div class="soft full">数据保存在私人数据库中，刷新或关闭页面后需重新登录。备份文件未加密，请妥善保管。</div>
 <button class="primary full" type="button" data-action="backup">${ic('save')}导出账本备份 · JSON</button>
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
