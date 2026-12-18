import { amount, percent, exact, date, day, time, icon } from './ui.js'
import { vaultScene } from './vault-scene.js'
import { selectedEpisode, episodeSheet } from './recovery.js'

export function extremes(points,rows) {
  let min=0,max=0,loss=0,drawdown=0,flow=0
  for(let i=0;i<points.length;i++) {
    const x=points[i]
    min=Math.min(min,x.equity,x.balance)
    max=Math.max(max,x.equity,x.balance)
    if(rows[i].floating>rows[loss].floating)loss=i
    if(rows[i].dd!=null&&rows[i].dd>rows[drawdown].dd)drawdown=i
    if(Math.abs(x.flow)>Math.abs(points[flow].flow))flow=i
  }
  const latest=points.length-1
  return {min,max,loss:rows[loss].floating?loss:null,drawdown:rows[drawdown].dd?drawdown:null,flow:points[flow].flow?flow:null,latest}
}

const signed=n=>(n>0?'+':'')+amount(n)
const moment=t=>date(t)+' · '+time(t)

export function vaultPanel(ctx,r) {
  const data=ctx.data.equity,bounds=extremes(data,r.series)
  const gap=i=>data[i].equity-data[i].balance
  // Markers that fall on one snapshot share one chip, so no label covers another.
  const chips=new Map()
  for(const [key,name,value] of [['loss','Worst',i=>signed(gap(i))],['drawdown','Drawdown',i=>percent(-r.series[i].dd)],['flow','Cash flow',i=>signed(data[i].flow)],['latest','Latest',i=>signed(gap(i))]]){
    const i=bounds[key]
    if(i==null)continue
    const chip=chips.get(i)??{keys:[],body:''}
    chip.keys.push(key)
    chip.body+='<span>'+name+'</span><b>'+value(i)+'</b>'
    chips.set(i,chip)
  }
  const marks=[...chips].map(([i,chip])=>`<button type="button" class="vault-pin" data-mark="${chip.keys.join(' ')}" data-at="${i}">${chip.body}</button>`).join('')
  const pane=ctx.riskMode==='recovery'?'recovery':'balance'
  const modes=[['balance','Floating','stack'],['recovery','Recovery','trend']].map(([key,name,ico])=>
    `<button type="button" id="risk-${key}" data-mode="${key}" aria-pressed="${key===pane}">${icon(ico,16)}${name}</button>`).join('')
  const row=(name,key)=>`<div><dt>${name}</dt><dd data-${key}></dd></div>`
  return `<section class="vault-stage${ctx.lite||bounds.min<0?' vault-plain':''}" id="exposure" aria-label="Balance and equity at one snapshot">
    <div class="vault-scene" aria-hidden="true"><svg width="100%" height="100%"></svg></div>
    <div class="vault-result" aria-live="polite" aria-atomic="true">
      <p class="vault-figure"><strong id="floating"></strong><b data-unit></b></p>
      <p class="vault-line"><b data-rate></b><span data-when></span></p>
    </div>
    <span class="vault-pin vault-name" data-tag="balance"><span>Balance</span><b></b></span>
    <span class="vault-pin vault-name" data-tag="equity"><span>Equity</span><b></b></span>
    <span class="vault-pin vault-gap" data-tag="gap"><b></b><span></span></span>
    <span class="vault-pin vault-tag" aria-hidden="true"></span>
    <span class="vault-pin vault-edge">${day(data[0].t)}</span><span class="vault-pin vault-edge last">${day(data[bounds.latest].t)}</span>
    <div class="vault-marks" data-set="balance"${pane==='balance'?'':' hidden'}>${marks}</div>
    <div class="vault-marks" data-set="recovery"${pane==='recovery'?'':' hidden'}>${['peak','trough','end'].map(key=>`<button type="button" class="vault-pin" data-step="${key}"></button>`).join('')}</div>
    <div class="vault-bar">
      <div class="vault-switch" role="group" aria-label="History shown on the plinth">${modes}</div>
      <div class="vault-scrub"><button type="button" data-earlier aria-label="Previous snapshot">${icon('left')}</button><input id="observation" type="range" min="0" max="${bounds.latest}" step="1" aria-label="Account snapshot"><button type="button" data-later aria-label="Next snapshot">${icon('right')}</button></div>
      <button type="button" class="vault-summary" aria-expanded="false" aria-controls="vault-detail" aria-label="Exact values for this snapshot"><b data-count></b><span data-total></span>${icon('settings',16)}</button>
    </div>
    <button type="button" class="vault-source" aria-expanded="false" aria-controls="vault-more" aria-label="How to read this model">${icon('info',17)}<span>How to read</span></button>
    <p class="vault-caveat">Snapshots can miss losses between observations.</p>
    <div class="vault-sheet" id="vault-detail" role="group" aria-label="Snapshot" hidden>
      <div class="vault-episode"${pane==='recovery'?'':' hidden'}></div>
      <label class="vault-goto" for="vault-goto">Snapshot<input id="vault-goto" type="number" inputmode="numeric" min="1" max="${data.length}" step="1"><span>of ${data.length}</span></label>
      <dl>${row('Time','time')+row('Balance','balance')+row('Equity','equity')+row('Floating P&amp;L','float')+row('Share of balance','share')+row('Equity drawdown','dd')+row('External cash flow','flow')}</dl>
    </div>
    <div class="vault-sheet" id="vault-more" hidden>
      <p>Two stacks of cast bars show balance and equity at the chosen snapshot. Both stand on one zero and use one height scale for every date. Glass bars are the part equity lacks against balance, the open loss. Green bars above the cord are open profit.</p>
      <p>The plinth front holds every snapshot in order. Floating hangs each open loss from the lip, scaled to the largest one. Recovery hangs the equity decline below its cash-flow-adjusted peak and lays a cord along the chosen decline.</p>
      <p>${bounds.min<0?'This account has values below zero, so signed flat bars share one zero. ':''}Account currency. Gaps in time between snapshots are not drawn. Snapshots can miss losses between observations.</p>
    </div>
  </section>`
}

let close=null
export function clearVault() {
  close?.()
  close=null
}

export function connectVault(ctx,r) {
  clearVault()
  const root=document.querySelector('#exposure')
  if(!root)return
  const data=ctx.data.equity,series=r.series,domain=extremes(data,series)
  const q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s))
  const write=(key,value)=>{q('[data-'+key+']').textContent=value}
  const size=q('#observation'),goto=q('#vault-goto'),figure=q('#floating'),result=q('.vault-result'),tag=q('.vault-tag')
  const jump=all('[data-mark]'),steps=all('[data-step]'),sets=all('.vault-marks'),modes=all('[data-mode]')
  const names={balance:q('[data-tag=balance]'),equity:q('[data-tag=equity]'),gap:q('[data-tag=gap]')}
  const gaps=data.map(p=>p.equity-p.balance),declines=series.map(row=>row.dd==null?0:-row.dd)
  const balances=data.map(p=>p.balance),equities=data.map(p=>p.equity)
  let mode=ctx.riskMode==='recovery'?'recovery':'balance'
  let index=Math.max(0,Math.min(domain.latest,ctx.snapshot??domain.loss??domain.drawdown??domain.latest))
  const edges=all('.vault-edge')
  // Ruler notches where a new UTC day begins. Long files step up to weeks, months or years.
  const starts=span=>data.map((p,i)=>i&&Math.floor(p.t/span)!==Math.floor(data[i-1].t/span)?i:0).filter(Boolean)
  const spans=[86400000,604800000,2592000000,31536000000].map(starts),fit=Math.max(0,spans.findIndex(list=>list.length<=48))
  const coarse=new Set(spans[Math.min(3,fit+1)]),ticks=spans[fit].map(i=>[i,coarse.has(i)])
  const targets={...names,tag,from:edges[0],to:edges[1],marks:[...jump,...steps],pins:()=>(mode==='recovery'?steps:jump).filter(node=>node.style.visibility!=='hidden'),limit:()=>q('.vault-bar').getBoundingClientRect().top-6}
  function preview(i){
    if(i===null||i===index){if(!tag.classList.contains('side')){tag.textContent='';tag.classList.remove('on')}return}
    const value=mode==='recovery'?percent(-series[i].dd):signed(gaps[i])
    tag.innerHTML='<b>'+value+'</b><span>'+day(data[i].t)+' '+time(data[i].t)+'</span>'
    tag.classList.toggle('below',(mode==='recovery'?declines[i]:gaps[i])<0)
    tag.classList.remove('side','right')
    tag.classList.add('on')
  }
  // The height of one bar read on the shared scale.
  function gauge(level,pile){
    tag.classList.toggle('on',level!==null)
    tag.classList.toggle('side',level!==null)
    tag.classList.toggle('right',level!==null&&pile===1)
    tag.classList.remove('below')
    tag.innerHTML=level===null?'':'<span>Level</span><b>'+amount(level)+'</b>'
  }
  const scene=vaultScene(q('.vault-scene'),ctx.lite||domain.min<0,targets,{select:i=>select(i),preview,gauge})
  const episode=()=>selectedEpisode(r,ctx.episode)
  // What the plinth shows: every open gap, or the decline below the adjusted peak with one episode marked.
  function frame(){
    const recovery=mode==='recovery',e=recovery?episode().selected:null
    const values=recovery?declines:gaps
    const marks=new Map()
    if(e){
      marks.set(steps[0],e.peak)
      marks.set(steps[1],e.trough)
      if(e.end!==e.trough)marks.set(steps[2],e.end)
      steps[0].innerHTML='<span>Peak</span><b>'+day(series[e.peak].t)+'</b>'
      steps[1].innerHTML='<span>Low</span><b>'+percent(-e.depth)+'</b>'
      steps[2].innerHTML='<span>'+(e.recovered==null?'Last':'Recovered')+'</span><b>'+day(series[e.end].t)+'</b>'
    }
    if(!recovery)for(const b of jump)marks.set(b,+b.dataset.at)
    for(const node of sets)node.hidden=node.dataset.set!==mode
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
    scene.set({balance:balances,equity:equities,maximum:domain.max,minimum:domain.min,values,level:values.reduce((most,v)=>Math.max(most,Math.abs(v)),1e-9),
      episode:e?{peak:e.peak,trough:e.trough,end:e.end}:null,marks,ticks})
  }
  function select(i) {
    index=Math.max(0,Math.min(domain.latest,i))
    const raw=data[index],row=series[index],gap=gaps[index],recovery=mode==='recovery'
    ctx.snapshot=index
    size.value=String(index)
    size.style.setProperty('--pct',100*index/Math.max(1,domain.latest)+'%')
    size.setAttribute('aria-valuetext',exact(raw.t))
    goto.value=String(index+1)
    q('[data-earlier]').disabled=index===0
    q('[data-later]').disabled=index===domain.latest
    for(const b of jump)b.setAttribute('aria-pressed',String(+b.dataset.at===index))
    const e=episode().selected
    steps.forEach((b,k)=>b.setAttribute('aria-pressed',String(Boolean(e)&&[e.peak,e.trough,e.end][k]===index)))
    names.balance.lastElementChild.textContent=amount(raw.balance)
    names.equity.lastElementChild.textContent=amount(raw.equity)
    names.gap.firstElementChild.textContent=signed(gap)
    names.gap.lastElementChild.textContent=raw.balance>0?percent(gap/raw.balance):''
    names.gap.classList.toggle('gain',gap>0)
    names.gap.hidden=gap===0
    const headline=recovery?percent(row.dd==null?NaN:-row.dd):signed(gap)
    figure.textContent=headline
    figure.style.setProperty('--chars',String(Math.max(6,headline.length)))
    const sign=recovery?-(row.dd||0):gap
    result.classList.toggle('loss',sign<0)
    result.classList.toggle('gain',sign>0)
    write('unit',recovery?'below peak':'floating')
    write('rate',recovery||!(raw.balance>0)?'':percent(gap/raw.balance)+' of balance')
    write('when',moment(raw.t))
    write('count',String(index+1))
    write('total','of '+data.length)
    write('time',exact(raw.t).replace('.000',''))
    write('balance',amount(raw.balance))
    write('equity',amount(raw.equity))
    write('float',signed(gap))
    write('share',raw.balance>0?percent(gap/raw.balance):'–')
    write('dd',row.dd==null?'–':percent(-row.dd))
    write('flow',amount(raw.flow))
    scene.point(index)
  }
  function choose(i,focus){
    ctx.episode=i
    list()
    frame()
    const e=episode().selected
    select(e?e.trough:index)
    q(focus)?.focus({preventScroll:true})
  }
  // The decline chooser lives in the sheet and is rebuilt in place, so the stage never reloads.
  function list(){
    const box=q('.vault-episode')
    box.hidden=mode!=='recovery'
    box.innerHTML=episodeSheet(r,ctx.episode)
    const cycle=q('#cycle')
    if(cycle)cycle.onchange=()=>choose(+cycle.value,'#cycle')
    for(const b of all('[data-cycle]'))b.onclick=()=>choose(+b.dataset.cycle,'[data-cycle="'+b.dataset.cycle+'"]')
  }
  // Sheets: one open at a time, Escape or an outside press closes, focus returns.
  const sheets=[[q('.vault-summary'),q('#vault-detail')],[q('.vault-source'),q('#vault-more')]]
  function sheet(open,focus){
    sheets.forEach(([button,panel],k)=>{
      const show=k===open
      if(!show&&!panel.hidden&&focus&&panel.contains(document.activeElement))button.focus({preventScroll:true})
      panel.hidden=!show
      button.setAttribute('aria-expanded',String(show))
    })
    root.classList.toggle('vault-open',open>=0)
    if(open>=0&&focus)sheets[open][1].querySelector('select,input,button,a')?.focus({preventScroll:true})
  }
  sheets.forEach(([button,panel],k)=>{button.onclick=()=>sheet(panel.hidden?k:-1,true)})
  const outside=event=>{
    if(sheets.every(([button,panel])=>panel.hidden||panel.contains(event.target)||button.contains(event.target)))return
    sheet(-1,false)
  }
  document.addEventListener('pointerdown',outside,true)
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||sheets.every(([,panel])=>panel.hidden))return
    event.stopPropagation()
    sheet(-1,true)
  })
  for(const b of modes)b.onclick=()=>{
    mode=ctx.riskMode=b.dataset.mode
    scene.clear()
    list()
    frame()
    select(index)
  }
  size.oninput=()=>{scene.clear();select(+size.value)}
  goto.onchange=()=>{if(goto.validity.valid&&goto.value)select(goto.valueAsNumber-1);else goto.value=String(index+1)}
  q('[data-earlier]').onclick=()=>{scene.clear();select(index-1);if(index===0)size.focus({preventScroll:true})}
  q('[data-later]').onclick=()=>{scene.clear();select(index+1);if(index===domain.latest)size.focus({preventScroll:true})}
  for(const b of jump)b.onclick=()=>{scene.clear();select(+b.dataset.at)}
  steps.forEach((b,k)=>b.onclick=()=>{
    const e=episode().selected
    scene.clear()
    if(e)select([e.peak,e.trough,e.end][k])
  })
  for(const b of document.querySelectorAll('button[data-snapshot]')){
    b.addEventListener('click',()=>{
      select(+b.getAttribute('data-snapshot'))
      root.scrollIntoView({block:'start'})
      size.focus({preventScroll:true})
    })
  }
  close=()=>{
    document.removeEventListener('pointerdown',outside,true)
    scene.destroy()
  }
  list()
  frame()
  select(index)
}
