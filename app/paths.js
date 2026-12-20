import { stressPaths,breachSummary } from '../lib/research.js'
import { percent } from './ui.js'

export function pathSlot(r) {
  if(!r.stress)return '<section class="panel intro" id="paths">At least 10 scored results are needed for stress tests.</section>'
  return `<section class="panel drop-study" id="paths">
   <div class="drop-field">
    <p class="drop-count" role="status"></p>
    <div class="risk-flat"><div class="risk-bars" role="img" aria-label="One column per simulated path, ordered from the smallest to the largest drawdown"></div>
     <span class="risk-line" aria-hidden="true"><b></b></span></div>
    <div class="drop-axis"><span data-least></span><span data-most></span></div>
   </div>
   <div class="path-settings">
    <div class="path-readout"></div>
    <div class="presets" role="group" aria-label="Jump to a path"><button type="button" data-rank="500">Median</button>
     <button type="button" data-rank="950">95th</button>
     <button type="button" data-rank="1000">Worst</button></div>
    <div class="stress-sliders">
     <label>Path rank <output for="rank"></output><input type="range" id="rank" min="1" max="1000" step="1"></label>
     <label>Risk per trade <output for="risk-size"></output><input type="range" id="risk-size" min="0.1" max="5" step="0.1"></label>
     <label>Drawdown limit <output for="risk-limit"></output><input type="range" id="risk-limit" min="1" max="100" step="1"></label>
    </div>
    <p class="helper">${r.stress.horizon} trades per path in blocks of five. Excludes overlaps and margin. Simulations are not forecasts.</p>
   </div></section>`
}

function pathShape(p,k,hit) {
  const hi=Math.max(...p.curve),lo=Math.min(...p.curve)
  const x=i=>i/(p.curve.length-1)*300
  const y=v=>86-78*(v-lo)/(hi-lo||1)
  const d=Array.from(p.curve,(v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('')
  let top=0,loss=0,a=0,b=0
  for(let i=1;i<p.curve.length;i++){
    if(p.curve[i]>p.curve[top])top=i
    const dd=1-p.curve[i]/p.curve[top]
    if(dd>loss){loss=dd;a=top;b=i}
  }
  const span=`M${x(a)} ${y(p.curve[a])} L${x(b)} ${y(p.curve[b])}`
  return `<div class="path-numbers"><span>Max drawdown<b class="down">${percent(p.worst)}</b></span>
     <span>Finish vs start<b>${p.finish>0?'+':''}${percent(p.finish)}</b></span></div>
    <svg viewBox="0 0 300 94" role="img" aria-label="Simulated capital, with its largest peak-to-trough loss highlighted">
      <rect x="${x(a)}" width="${x(b)-x(a)}" y="1" height="92" rx="4" fill="#f6e3da"/>
      <path d="M0 ${y(1)}H300" stroke="#a9b3c6" stroke-dasharray="3 4"/>
      <path d="${d}" stroke="#1b2947" stroke-width="1.8" fill="none" stroke-linejoin="round"/>
      <path d="${span}" stroke="#b4472c" stroke-dasharray="4 3" stroke-width="2.3" stroke-linecap="round"/>
    </svg>
    <small>Path ${k+1} · ${hit?'reached the limit':'stayed inside the limit'} · ${loss>0?'largest decline over trades '+(a+1)+' to '+b:'no decline'}</small>`
}

function range(node,value) {
  node.value=value
  const size=100*(value-node.min)/(node.max-node.min)
  node.style.setProperty('--pct',size+'%')
}

// Columns hang from the top edge: the deeper the column, the larger the drawdown.
const DEEP=150
const reachOf=paths=>Math.max(.02,paths.at(-1).worst)
function drawFlat(paths,limit,k) {
  const most=reachOf(paths)
  const bars=paths.map((p,i)=>`<rect x="${i}" y="0" width="1.1" height="${(1+(DEEP-1)*p.worst/most).toFixed(2)}" fill="${i===k?'#1a45cc':p.worst>=limit/100?'#c98466':'#b9c3d4'}"/>`).join('')
  return `<svg viewBox="0 0 1000 ${DEEP}" preserveAspectRatio="none" aria-hidden="true">${bars}
    <rect x="${Math.max(0,k-2)}" y="0" width="5" height="${(1+(DEEP-1)*paths[k].worst/most).toFixed(2)}" fill="#1a45cc"/></svg>`
}

export function connectPaths(ctx,r) {
  const host=document.getElementById('paths')
  if(!host||!r?.stress)return
  const q=s=>host.querySelector(s)
  const flat=q('.risk-flat'),bars=q('.risk-bars'),mark=q('.risk-line')
  const rank=q('#rank'),size=q('#risk-size'),threshold=q('#risk-limit')
  const switches=host.querySelectorAll('button[data-rank]')
  let risk=ctx.controls.riskPct
  let paths=stressPaths(r.rows,risk).paths
  function choose(index) {
    ctx.rank=Math.max(0,Math.min(paths.length-1,index))
    update()
  }
  function update() {
    const idx=ctx.rank,limit=ctx.limit
    const sample=paths[idx]
    const counts=breachSummary(paths,limit)
    const hit=sample.worst>=limit/100
    q('.drop-count').innerHTML='<strong>'+counts.count+'</strong><span>of 1,000 paths fell '+limit+'% or more</span><b>'+percent(counts.fraction)+'</b>'
    q('[data-least]').textContent='Smallest '+percent(paths[0].worst)
    q('[data-most]').textContent='Largest '+percent(paths.at(-1).worst)
    q('.path-readout').innerHTML=pathShape(sample,idx,hit)
    q('[for=rank]').textContent=idx+1
    q('[for=risk-limit]').textContent=limit+'%'
    q('[for=risk-size]').textContent=risk.toFixed(1)+'%'
    range(size,risk)
    range(threshold,limit)
    range(rank,idx+1)
    switches.forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.getAttribute('data-rank')===idx+1)))
    bars.innerHTML=drawFlat(paths,limit,idx)
    // The limit is a line across the columns. Beyond the deepest path it rests on the bottom edge.
    const depth=Math.min(1,limit/100/reachOf(paths))
    // The line keeps its 2px inside the box at the bottom edge, and the 30px
    // pill on it stays whole inside the clipped box at either edge.
    mark.style.top=depth>=1?'calc(100% - 2px)':depth*100+'%'
    mark.classList.toggle('beyond',limit/100>reachOf(paths))
    const pill=mark.querySelector('b'),tall=flat.clientHeight||0,line=Math.min(tall-2,depth*tall)
    pill.textContent=limit+'%'
    pill.style.top=(tall?Math.max(2-line,Math.min(-15,tall-line-32)):-15)+'px'
  }
  // Drag near the line to move the limit. Anywhere else picks the path under the pointer.
  let grip=null
  const box=()=>flat.getBoundingClientRect()
  const pick=event=>choose(Math.floor((event.clientX-box().left)*paths.length/box().width))
  const lift=event=>{
    const next=Math.max(1,Math.min(100,Math.round(100*reachOf(paths)*(event.clientY-box().top)/box().height)))
    if(next!==ctx.limit){ctx.limit=next;update()}
  }
  // A finger only picks once it is known not to be scrolling the page: on a
  // sideways move or a lift without travel. A scroll the browser takes over
  // (pointercancel) puts back the path that was selected before the press.
  let press=null
  flat.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0)return
    const line=box().top+box().height*Math.min(1,ctx.limit/100/reachOf(paths))
    grip=Math.abs(event.clientY-line)<=14&&event.pointerType!=='touch'||event.target.closest('.risk-line b')?'limit':'path'
    press=event.pointerType==='touch'&&grip==='path'?{x:event.clientX,y:event.clientY,rank:ctx.rank,sure:false}:null
    try{flat.setPointerCapture(event.pointerId)}catch{}
    if(grip==='path'&&!press)pick(event)
  }
  flat.onpointermove=event=>{
    if(!grip||!flat.hasPointerCapture(event.pointerId))return
    if(grip==='limit')return lift(event)
    if(press&&!press.sure){
      const dx=Math.abs(event.clientX-press.x),dy=Math.abs(event.clientY-press.y)
      if(dx<7||dx<=dy)return
      press.sure=true
    }
    pick(event)
  }
  flat.onpointerup=event=>{
    if(press&&!press.sure&&Math.hypot(event.clientX-press.x,event.clientY-press.y)<8)pick(event)
    grip=press=null
  }
  flat.onpointercancel=()=>{
    if(press&&ctx.rank!==press.rank)choose(press.rank)
    grip=press=null
  }
  rank.oninput=()=>choose(+rank.value-1)
  threshold.oninput=()=>{ctx.limit=+threshold.value;update()}
  size.oninput=()=>{
    try{
      const simulated=stressPaths(r.rows,+size.value)
      risk=+size.value
      paths=simulated.paths
      ctx.controls.riskPct=risk
      update()
    }catch{
      range(size,risk)
      q('[for=risk-size]').textContent=risk.toFixed(1)+'%'
      q('.drop-count').innerHTML='<span>Risk too large for this sample. Check the stop distances.</span>'
    }
  }
  switches.forEach(btn=>btn.addEventListener('click',()=>choose(+btn.getAttribute('data-rank')-1)))
  update()
}
