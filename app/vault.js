import { amount, percent, exact, day, time, icon } from './ui.js'
import { vaultScene } from './vault-scene.js'
import { selectedEpisode, episodeSheet, recoveryWords } from './recovery.js'
import { levels } from '../lib/levels.js'

// lib/recovery.js counts a drawdown of 1e-12 or less as back at the peak.
// The headline, the chips and the sheet use the same tolerance, so floating
// point residue never reads as "-0.0% below peak".
const AT_PEAK=1e-12
export const settled=dd=>dd==null?null:dd<=AT_PEAK?0:dd

// The snapshots behind the marks: the largest open loss, the deepest drawdown
// below the adjusted peak, the largest cash flow and the latest snapshot.
export function extremes(points,rows) {
  let min=0,max=0,loss=0,drawdown=0,flow=0
  for(let i=0;i<points.length;i++) {
    const x=points[i]
    min=Math.min(min,x.equity,x.balance)
    max=Math.max(max,x.equity,x.balance)
    if(rows[i].floating>rows[loss].floating)loss=i
    if((settled(rows[i].dd)??0)>(settled(rows[drawdown].dd)??0))drawdown=i
    if(Math.abs(x.flow)>Math.abs(points[flow].flow))flow=i
  }
  const latest=points.length-1
  return {min,max,loss:rows[loss].floating?loss:null,drawdown:settled(rows[drawdown].dd)?drawdown:null,flow:points[flow].flow?flow:null,latest}
}

const DAY=86400000
const month=new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric',timeZone:'UTC'})
// Calendar periods for the time axis: UTC days, weeks from Monday, months, years.
const periods=[
  {key:t=>Math.floor(t/DAY),text:day},
  {key:t=>Math.floor((t/DAY+3)/7),text:day},
  {key:t=>{const d=new Date(t);return d.getUTCFullYear()*12+d.getUTCMonth()},text:t=>month.format(t)},
  {key:t=>new Date(t).getUTCFullYear(),text:t=>String(new Date(t).getUTCFullYear())}
]
const starts=(times,key)=>{
  const out=[]
  for(let i=1;i<times.length;i++)if(key(times[i])!==key(times[i-1]))out.push(i)
  return out
}
// Notches where a period begins (at most 60), and dated labels in priority
// order (the first snapshot, the last label, then the rest) for a wide and a
// narrow layout. Labels step through whole periods so their spacing is even.
export function timeAxis(times){
  const n=times.length
  const lists=periods.map(p=>starts(times,p.key))
  const fine=Math.max(0,lists.findIndex(list=>list.length<=60))
  const labels=most=>{
    const k=Math.max(fine,lists.findIndex(list=>list.length+1<=most*3))
    const p=k<0?periods.length-1:k,list=lists[p]
    const stride=Math.max(1,Math.ceil((list.length+1)/most))
    const near=n/(most*2.2)
    const picked=list.filter((i,j)=>(j+1)%stride===0||list.length<most).filter(i=>i>=near)
    const out=[0,...picked]
    const order=[out[0],...(out.length>1?[out.at(-1)]:[]),...out.slice(1,-1)]
    return order.map(i=>({i,text:periods[p].text(times[i])}))
  }
  const wide=labels(8),narrow=labels(4),major=new Set(wide.map(l=>l.i))
  return {ticks:(lists[fine]||[]).slice(0,60).map(i=>({i,major:major.has(i)})),labels:{wide,narrow}}
}

const signed=n=>(n>0?'+':'')+amount(n)
const whole=new Intl.NumberFormat('en-US',{maximumFractionDigits:0}),fraction=new Intl.NumberFormat('en-US',{maximumFractionDigits:2})
const chevron=d=>'<svg class="icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'

// What the headline, the readout and the table say about one snapshot, in one place.
export function reading(mode,point,row){
  if(mode==='recovery'){
    const dd=settled(row.dd)
    if(dd==null)return {figure:'–',unit:'below peak',rate:'',sign:0}
    return {figure:dd?percent(-dd):'0.0%',unit:dd?'below peak':'at peak',rate:'',sign:-dd}
  }
  const gap=point.equity-point.balance
  return {figure:signed(gap),unit:gap<0?'below balance':gap>0?'above balance':'equity = balance',
    rate:point.balance>0&&gap?percent(gap/point.balance)+' of balance':'',sign:gap}
}

export function vaultPanel(ctx,r) {
  const data=ctx.data.equity,n=data.length
  const pane=ctx.riskMode==='recovery'?'recovery':'balance'
  const modes=[['balance','Open loss'],['recovery','Drawdown']].map(([key,name])=>
    `<button type="button" id="risk-${key}" data-mode="${key}" aria-pressed="${key===pane}">${name}</button>`).join('')
  const row=(name,key)=>`<div><dt>${name}</dt><dd data-${key}></dd></div>`
  return `<section class="vault-stage${ctx.lite?' vault-plain':''}" id="exposure" aria-label="Open loss over time">
    <div class="vault-scene"><svg width="100%" height="100%" aria-hidden="true"></svg></div>
    <svg class="vault-ties" aria-hidden="true" width="100%" height="100%"></svg>
    <div class="vault-result" role="status" aria-live="polite" aria-atomic="true">
      <p class="vault-figure"><strong id="floating"></strong><b data-unit></b></p>
      <p class="vault-line"><b data-rate></b><span data-when></span></p>
    </div>
    <div class="vault-marks">
      <button type="button" class="vault-pin" data-mark="worst"></button>
      <button type="button" class="vault-pin vault-recover" data-mark="recover"></button>
      <button type="button" class="vault-pin" data-mark="flow"></button>
    </div>
    <span class="vault-pin vault-name" data-tag="equity" aria-hidden="true">Equity</span>
    <span class="vault-pin vault-tag" aria-hidden="true"></span>
    <p class="vault-caveat">Snapshots can miss losses between observations.</p>
    <div class="vault-bar">
      <div class="vault-switch" role="group" aria-label="Measure">${modes}</div>
      <div class="vault-step">
        <button type="button" data-earlier aria-label="Previous snapshot">${chevron('m15 6-6 6 6 6')}</button>
        <button type="button" class="vault-summary" aria-expanded="false" aria-controls="vault-detail" aria-label="Snapshot details"><b data-count></b><span data-total></span></button>
        <button type="button" data-later aria-label="Next snapshot">${chevron('m9 6 6 6-6 6')}</button>
      </div>
    </div>
    <div class="vault-sheet" id="vault-detail" role="group" aria-label="Snapshot details" hidden>
      <label class="vault-goto" for="vault-goto">Snapshot<input id="vault-goto" type="number" inputmode="numeric" min="1" max="${n}" step="1"><span>of ${n}</span></label>
      <dl>${row('Time','time')+row('Balance','balance')+row('Equity','equity')+row('Equity minus balance','float')+row('Share of balance','share')+row('Below peak equity','dd')+row('Cash flow','flow')}</dl>
      <div class="vault-episode"></div>
      <details class="vault-how"><summary>${icon('info',16)}How to read</summary>
        <p>The top edge of the dip is the balance. Its lower edge is equity. The dip between them is the open loss, balance minus equity: the deeper it hangs, the darker the clay. Levels on the left are in account currency.</p>
        <p>The bracket under it runs from the low of the chosen decline to the snapshot where equity is back at its earlier peak, cash flows excluded. Drawdown hangs that decline below the peak instead.</p>
        <p>Drag sideways across the model, or use the arrow keys, to move through time. Gaps between snapshots are not drawn. Snapshots can miss losses between observations.</p>
      </details>
    </div>
  </section>`
}

let close=null
export function clearVault() {
  close?.()
  close=null
}

// The equity edge is named halfway back up from the worst moment, on the
// side it recovers, so the chip points at the line that matters and never
// competes with the Worst chip for one place.
export function nameAt(values,worst){
  if(worst==null)return null
  const half=Math.abs(values[worst])/2,n=values.length
  for(const dir of [1,-1])
    for(let i=worst+dir;i>=0&&i<n;i+=dir){
      if(!Number.isFinite(values[i]))break
      if(Math.abs(values[i])<=half)return i
    }
  return worst
}

export function connectVault(ctx,r) {
  clearVault()
  const root=document.querySelector('#exposure')
  if(!root)return
  const points=ctx.data.equity,series=r.series,domain=extremes(points,series),last=domain.latest
  const q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s))
  const write=(key,value)=>{q('[data-'+key+']').textContent=value}
  const host=q('.vault-scene'),goto=q('#vault-goto'),figure=q('#floating'),result=q('.vault-result'),bar=q('.vault-bar')
  const earlier=q('[data-earlier]'),later=q('[data-later]'),summary=q('.vault-summary'),sheet=q('#vault-detail')
  const modes=all('[data-mode]')
  const chips={worst:q('[data-mark=worst]'),recover:q('[data-mark=recover]'),flow:q('[data-mark=flow]'),equity:q('[data-tag=equity]'),hover:q('.vault-tag')}
  const gaps=points.map(p=>p.equity-p.balance),downs=series.map(row=>{const dd=settled(row.dd);return dd==null?NaN:-dd})
  const axis=timeAxis(points.map(p=>p.t))
  let mode=ctx.riskMode==='recovery'?'recovery':'balance',shown=null
  const pick=()=>mode==='recovery'?domain.drawdown:domain.loss
  let index=Math.max(0,Math.min(last,ctx.snapshot??pick()??last))
  // Where the model and the chips may go, in host pixels: below the headline,
  // above the bar, clear of the explore button.
  function room({width,height},exploring){
    const box=host.getBoundingClientRect()
    const rect=node=>{
      if(!node||node.hidden)return null
      const b=node.getBoundingClientRect()
      return b.width?[b.left-box.left,b.top-box.top,b.width,b.height]:null
    }
    const phone=width<700,gutter=phone?14:Math.min(40,Math.max(20,width*.028))
    const head=exploring?null:rect(result),controls=exploring?null:rect(bar),explore=rect(q('.stage-explore'))
    // On a wide screen the bar sits beside the headline; elsewhere it closes the stage.
    const raised=controls&&controls[1]<height/2,low=raised?null:controls
    // A cash flow is marked above the top face: leave its chip a row there.
    const top=exploring?72:Math.max(phone?64:72,head?head[1]+head[3]+(phone?18:22):0,raised?controls[1]+controls[3]+14:0)+(domain.flow!=null?(phone?38:30):0)
    // The dated labels hang under the set: keep a row for them above the bar,
    // the caveat and the explore button.
    const landscape=!phone&&height<520,caveat=exploring||landscape?null:rect(q('.vault-caveat'))
    const floor=Math.min(low?low[1]:height,explore&&(phone||raised)?explore[1]:height,caveat&&getComputedStyle(q('.vault-caveat')).display!=='none'?caveat[1]:height)
    const bottom=exploring?110:Math.max(40,height-floor+(phone?10:18)+24)
    const inset={top,bottom,left:gutter+(landscape&&head?Math.min(width*.4,head[0]+head[2]):0),right:gutter}
    if(landscape)inset.top=(exploring?72:64)+(domain.flow!=null?30:0)
    return {inset,frame:{left:8,top:Math.max(8,inset.top-(domain.flow!=null?(phone?44:40):6)),right:width-8,bottom:height-bottom+2},avoid:[explore,head,raised?controls:null].filter(Boolean)}
  }
  const targets={ties:q('.vault-ties'),chips:Object.values(chips),marks:[chips.worst,chips.recover,chips.flow],bar,room,...chips}
  const handlers={
    select:(i,live)=>select(i,live),
    current:()=>index,
    preview,
    quiet:on=>result.setAttribute('aria-live',on?'off':'polite'),
    clear:()=>scene.clear(),
    read(){
      const s=reading(mode,points[index],series[index])
      return {what:day(points[index].t)+' · '+time(points[index].t),value:s.figure,money:s.rate||s.unit,sign:s.sign}
    }
  }
  const scene=vaultScene(host,ctx.lite,targets,handlers)
  const episode=()=>selectedEpisode(r,ctx.episode)
  // What the model shows: every open loss or every drawdown, with the chosen decline bracketed.
  function frame(regrow){
    const recovery=mode==='recovery',values=recovery?downs:gaps
    let low=0,high=0
    for(const v of values)if(Number.isFinite(v)){low=Math.min(low,v);high=Math.max(high,v)}
    const e=episode().selected,worst=pick()
    const floor=low<0?low*1.14:recovery?-.01:-Math.max(1,points[0].balance*.01)
    const marks=levels(floor,high>0?high*1.08:0,6),step=marks[1]-marks[0]
    const format=recovery
      ?v=>v===0?'Peak':(v*100).toFixed(step<.01?1:0)+'%'
      :v=>v===0?'Balance':(step<1?fraction:whole).format(v)
    const t=i=>day(points[i].t)+' '+time(points[i].t)
    chips.worst.hidden=worst==null
    chips.worst.innerHTML=worst==null?'':'<b>Worst</b>'
    chips.worst.setAttribute('aria-label','Worst, '+t(worst))
    chips.recover.hidden=!e
    chips.recover.innerHTML=e?'<b>'+recoveryWords(series,e)+'</b>':''
    const flow=domain.flow
    chips.flow.hidden=flow==null
    chips.flow.innerHTML=flow==null?'':'<span>'+(points[flow].flow>0?'Deposit':'Withdrawal')+'</span><b>'+signed(points[flow].flow)+'</b>'
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
    shown={recovery,worst,e}
    scene.set({n:points.length,values,floor,top:high>0?high*1.08:0,format,ticks:axis.ticks,labels:axis.labels,
      episode:e?{trough:e.trough,end:e.end,recovered:e.recovered}:null,worst,flow,named:nameAt(values,worst)},regrow)
  }
  // The selected snapshot everywhere: headline, readout, sheet, chips and model.
  function select(i,live=false) {
    index=Math.max(0,Math.min(last,i))
    ctx.snapshot=index
    const p=points[index],row=series[index],s=reading(mode,p,row),dd=settled(row.dd)
    figure.textContent=s.figure
    figure.style.setProperty('--chars',String(Math.max(6,s.figure.length)))
    result.classList.toggle('loss',s.sign<0)
    result.classList.toggle('gain',s.sign>0)
    write('unit',s.unit)
    write('rate',s.rate)
    write('when',day(p.t)+' '+time(p.t))
    write('count',String(index+1))
    write('total','of '+points.length)
    earlier.disabled=index===0
    later.disabled=index===last
    goto.value=String(index+1)
    write('time',exact(p.t).replace('.000',''))
    write('balance',amount(p.balance))
    write('equity',amount(p.equity))
    write('float',signed(gaps[index]))
    write('share',p.balance>0?percent(gaps[index]/p.balance):'–')
    write('dd',dd==null?'–':dd?percent(-dd):'0.0% (at peak)')
    write('flow',p.flow?signed(p.flow):'None')
    const e=shown?.e
    chips.worst.setAttribute('aria-pressed',String(shown?.worst===index))
    chips.recover.setAttribute('aria-pressed',String(Boolean(e)&&e.end===index))
    chips.flow.setAttribute('aria-pressed',String(domain.flow===index))
    scene.point(index,live)
  }
  function preview(i){
    const tag=chips.hover
    if(i===null||i===index){tag.textContent='';return}
    const s=reading(mode,points[i],series[i])
    tag.innerHTML='<b>'+s.figure+'</b><span>'+day(points[i].t)+' '+time(points[i].t)+'</span>'
  }
  // The decline chooser lives in the sheet and is rebuilt in place, so the stage never reloads.
  function list(){
    const box=q('.vault-episode')
    box.innerHTML=episodeSheet(r,ctx.episode)
    const cycle=q('#cycle')
    if(cycle)cycle.onchange=()=>choose(+cycle.value,'#cycle')
    for(const b of all('[data-shortcut]'))b.onclick=()=>choose(+b.dataset.cycle,'[data-shortcut="'+b.dataset.shortcut+'"]')
  }
  function choose(i,focus){
    ctx.episode=i
    scene.clear()
    list()
    frame(false)
    const e=episode().selected
    select(e?e.trough:index)
    const next=q(focus)
    ;(next&&!next.disabled?next:q('#cycle'))?.focus({preventScroll:true})
  }
  // The sheet: Escape or a press outside closes it and focus returns to its button.
  function open(show,focus){
    if(!show&&!sheet.hidden&&focus&&sheet.contains(document.activeElement))summary.focus({preventScroll:true})
    sheet.hidden=!show
    summary.setAttribute('aria-expanded',String(show))
    root.classList.toggle('vault-open',show)
    if(show&&focus)Array.from(sheet.querySelectorAll('input,select,button,summary')).find(node=>!node.disabled&&!node.closest('[hidden]'))?.focus({preventScroll:true})
  }
  summary.onclick=()=>open(sheet.hidden,true)
  const outside=event=>{
    if(sheet.hidden||sheet.contains(event.target)||summary.contains(event.target))return
    open(false,false)
  }
  document.addEventListener('pointerdown',outside,true)
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||sheet.hidden)return
    event.stopPropagation()
    open(false,true)
  })
  for(const b of modes)b.onclick=()=>{
    if(b.dataset.mode===mode)return
    mode=ctx.riskMode=b.dataset.mode
    scene.clear()
    frame(true)
    select(index)
    scene.remeasure()
  }
  goto.onchange=()=>{
    if(goto.validity.valid&&goto.value){scene.clear();select(goto.valueAsNumber-1)}
    else goto.value=String(index+1)
  }
  // A step button that runs out at either end hands focus to the model, never to the page.
  earlier.onclick=()=>{scene.clear();select(index-1);if(earlier.disabled)host.focus({preventScroll:true})}
  later.onclick=()=>{scene.clear();select(index+1);if(later.disabled)host.focus({preventScroll:true})}
  chips.worst.onclick=()=>{if(shown?.worst!=null){scene.clear();select(shown.worst)}}
  chips.recover.onclick=()=>{if(shown?.e){scene.clear();select(shown.e.end)}}
  chips.flow.onclick=()=>{if(domain.flow!=null){scene.clear();select(domain.flow)}}
  const rows=Array.from(document.querySelectorAll('button[data-snapshot]'))
  const jump=event=>{
    scene.clear()
    select(+event.currentTarget.getAttribute('data-snapshot'))
    root.scrollIntoView({block:'start'})
    host.focus({preventScroll:true})
  }
  for(const b of rows)b.addEventListener('click',jump)
  close=()=>{
    document.removeEventListener('pointerdown',outside,true)
    for(const b of rows)b.removeEventListener('click',jump)
    scene.destroy()
  }
  // The headline is written before the model is fitted, so its height counts.
  list()
  select(index)
  frame(true)
  select(index)
}
