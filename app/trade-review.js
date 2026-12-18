import { icon, escape, price, amount, stamp, exact } from './ui.js'
import { tradeReview, contribution, reviewCSV } from '../lib/trade-review.js'
import { reviewScene } from './review-scene.js'

const lenses=[
  ['timing','Entry time','clock','Net by entry time · UTC'],
  ['size','Size cap','stack','Change in net by size cap'],
  ['costs','Charges','file','Signed charges by type']
]
const money=n=>n==null?'–':(n>=.005?'+':'')+amount(Math.abs(n)<.005?0:n)
const shade=n=>n<0?'negative':n>0?'positive':''
const count=n=>n.toLocaleString('en-US')+(n===1?' trade':' trades')
const cut=5

export const reviewPanel=`<section class="personal" data-review aria-label="Personal trade review">
  <div class="review-board">
    <div class="review-tabs" role="group" aria-label="Review by">${lenses.map(([key,title,symbol])=>
      `<button type="button" data-lens="${key}">${icon(symbol,17)}${title}</button>`).join('')}</div>
    <div class="review-readout" aria-live="polite" aria-atomic="true"></div>
    <div class="review-chart">
      <h2></h2>
      <div class="review-scene" aria-hidden="true"></div>
      <div class="review-axis" role="group"></div>
    </div>
    <div class="review-note"></div>
  </div>
  <div class="review-evidence panel">
    <div class="review-list-head"><h2></h2><button class="review-save" title="CSV includes individual trade IDs">${icon('export',16)} Trade CSV</button></div>
    <div class="review-list"></div>
    <div class="review-pages"><button aria-label="Previous trades">${icon('left')}</button><span></span><button aria-label="Next trades">${icon('right')}</button></div>
  </div>
</section>`

function explanation(lens,group,model,demo,broker){
  if(broker&&lens==='costs')return 'The broker supplies settled P&L without itemized charges. Missing charges are unknown.'
  if(broker&&lens==='size'&&model.eligible)return 'Model only. Caps use up to 20 prior same-symbol closes. Reported P&L scales with broker units.'
  if(lens==='timing')return 'Grouped by entry hour, including winning trades. Hours alone cannot explain a loss.'
  if(lens==='size')return model.eligible?
    'Model only. Each cap uses the last 5–20 earlier closes in that market. Net and costs scale with lots.':
    'A size comparison needs five positions in the same market that closed before the next entry.'
  if(group.value==null)return 'Use profit plus signed commission, fee or swap columns, or an itemized MT5 Positions report. Net alone cannot reveal charges.'
  return (demo?'Simulated charges. ':'')+'Signed amounts are already in net. Swap is financing. Spread and slippage cannot be inferred.'
}

function summary(lens,g,r,model,index,broker){
  const n=g.indices.length, total=r.rows.length
  const size=lens==='size', time=lens==='timing'
  const measure=broker?'P&L':'net'
  const signal=time?(index===model.initial.timing?'Lowest ':'Selected ')+measure:size?'Modeled change':'Signed impact'
  const label=time?g.label:size?g.label:g.label
  const left=time?'Losses':size?'Smaller losses':'Debits'
  const right=time?'Gains':size?'Gains given up':'Credits'
  const sample=time?count(n)+' of '+total:
    size?count(n)+' resized · '+model.eligible+' eligible':n+' of '+count(total)+' itemized'
  const lines=(a,b)=>`<div><span>${a}</span><b class="${shade(b)}">${money(b)}</b></div>`
  const detail=size?lines(left,g.positive)+lines(right,g.negative):lines(left,g.negative)+lines(right,g.positive)
  const note=size&&g.value!==null?'Modeled '+measure+' '+money(r.net+g.value):(broker?'Settled P&L ':'Account net ')+money(r.net)
  return `<div class="review-main"><span>${signal}</span>
    <strong class="${shade(g.value)}" data-review-value>${money(g.value)}</strong>
    <b>${label}</b></div>
    <div class="review-splits">${g.value===null?'<span>No observations</span>':detail}</div>
    <div class="review-coverage">${n?'<button type="button" class="review-jump">'+sample+icon('down',14)+'</button>':'<span>'+sample+'</span>'}<span>${note}</span></div>`
}

function rowButton(lens,g,row,index,broker){
  const delta=contribution(lens,g,row)
  const description=lens==='size'?price(row.lots)+' → '+price(row.baseline*g.key)+(broker?' units':' lots'):
    lens==='timing'?stamp(row.open)+' UTC':g.label+' · Net '+money(row.net)
  return `<button class="review-trade" type="button" data-action="inspect-position" data-index="${index}" title="${escape(row.id)} · ${exact(row.open)}">
    <span><b>${escape(row.symbol)} · ${row.dir===1?'Buy':'Sell'}</b><small>${escape(row.id)}</small></span>
    <span>${description}</span><b class="${shade(delta)}">${money(delta)}</b>${icon('arrow',16)}</button>`
}

export function connectReview(ctx,r,save){
  const root=document.querySelector('[data-review]')
  if(!root)return
  const broker=ctx.data.broker
  const data=tradeReview(r.rows)
  const state=ctx.review??={lens:'timing',group:{...data.initial},page:0}
  let scene,group,indices
  const get=s=>root.querySelector(s)
  const tabs=get('.review-tabs').querySelectorAll('button')
  const axis=get('.review-axis')
  const list=get('.review-list'),pages=get('.review-pages')
  const [prev,next]=pages.querySelectorAll('button')
  const download=get('.review-save')
  function evidence(){
    const n=indices.length,start=state.page*cut
    get('.review-list-head h2').textContent=n?'Trades behind this result · '+n:'Trade details'
    list.innerHTML=n?indices.slice(start,start+cut).map(i=>rowButton(state.lens,group,r.rows[i],i,broker)).join(''):
      '<p class="review-missing">'+(group.value===null?'No supporting trades in this file.':'No positions exceeded this size cap.')+'</p>'
    pages.hidden=n<=cut
    prev.disabled=start===0
    next.disabled=start+cut>=n
    pages.querySelector('span').textContent=(start+1)+'–'+Math.min(start+cut,n)+' of '+n
    download.hidden=!n
    if(!n&&state.lens==='costs')list.insertAdjacentHTML('beforeend','<button class="review-template" data-action="template" data-key="itemized">'+icon('export',16)+' Download itemized example</button>')
  }
  function choose(i,keep=false){
    const lens=state.lens
    state.group[lens]=i
    group=data[lens][i]
    if(!keep)state.page=0
    scene?.point(i)
    for(const b of axis.children)b.setAttribute('aria-pressed',String(+b.dataset.group===i))
    get('.review-readout').innerHTML=summary(lens,group,r,data,i,broker)
    const jump=get('.review-jump')
    if(jump)jump.onclick=()=>{
      const first=list.querySelector('button')
      if(first){
        first.scrollIntoView({block:'center'})
        first.focus({preventScroll:true})
      }
    }
    get('.review-note').textContent=explanation(lens,group,data,ctx.data.demo,broker)+' All amounts in account currency.'
    // Preserve original journal indices when ordering by absolute impact.
    const delta=j=>Math.abs(contribution(lens,group,r.rows[j]))
    indices=[...group.indices].sort((a,b)=>delta(b)-delta(a)||b-a)
    evidence()
  }
  function change(lens,keep=false){
    state.lens=lens
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.lens===lens))
    const title=broker&&lens!=='costs'?(lens==='size'?'Change in P&L by size cap':'P&L by entry time · UTC'):lenses.find(row=>row[0]===lens)[3]
    get('.review-chart h2').textContent=title
    axis.setAttribute('aria-label',title)
    const groups=data[lens]
    axis.style.gridTemplateColumns='repeat('+groups.length+',minmax(0,1fr))'
    axis.innerHTML=groups.map((g,i)=>`<button data-group="${i}" aria-label="${g.label}, ${g.value==null?'no data':money(g.value)}">${g.short}</button>`).join('')
    scene?.destroy()
    const host=get('.review-scene')
    host.replaceChildren()
    if(groups.every(g=>g.value===null)){
      scene=null
      host.innerHTML='<div class="review-unknown">'+icon(lens==='size'?'stack':'file',34)+'<b>'+(lens==='size'?'More closed trades needed':'No itemized charges')+'</b></div>'
    }else scene=reviewScene(host,groups.map(g=>g.value),ctx.lite,i=>{if(state.group[lens]!==i)choose(i)})
    choose(state.group[lens],keep)
  }
  for(const tab of tabs)tab.onclick=()=>change(tab.dataset.lens)
  axis.onclick=e=>{
    const b=e.target.closest('button')
    if(b)choose(+b.dataset.group)
  }
  axis.onkeydown=e=>{
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return
    e.preventDefault()
    const i=Math.min(axis.children.length-1,Math.max(0,+e.target.dataset.group+(e.key==='ArrowRight'?1:-1)))
    choose(i)
    axis.children[i].focus()
  }
  for(const b of [prev,next])b.onclick=()=>{
    state.page+=b===prev?-1:1
    evidence()
    if(b.disabled)(b===prev?next:prev).focus({preventScroll:true})
  }
  download.onclick=()=>save('tradingrail-'+state.lens+'-trades.csv',reviewCSV(state.lens,group,r.rows,ctx.data.demo,broker),'text/csv')
  change(state.lens,true)
  return ()=>scene?.destroy()
}
