import { stressPaths,breachSummary } from '../lib/research.js'
import { percent } from './ui.js'
import { riskScene,clearField } from './risk-field.js'

export function pathSlot(r) {
  if(!r.stress)return '<section class="panel intro" id="paths">At least 10 scored results are needed for stress tests.</section>'
  return `<section class="panel drop-study" id="paths">
   <div class="drop-field">
    <div class="drop-head"><h2>Drawdown stress</h2><div class="segmented">
     <button data-risk-volume type="button" aria-pressed="true">3D</button><button data-risk-flat type="button" aria-pressed="false">Flat</button></div></div>
    <button class="drop-count" type="button" aria-live="polite"></button>
    <div class="risk-board" aria-label="1,000 simulated paths ordered by maximum drawdown" role="img"></div>
    <div class="risk-flat" hidden></div>
    <div class="drop-axis"><span data-least></span><span>One bar per path</span><span data-most></span></div>
    <label class="path-rank">Drawdown rank <input type="range" id="rank" min="1" max="1000" step="1"><output for="rank"></output></label>
   </div>
   <div class="path-settings">
    <div class="drop-head"><h2>Simulated path <span data-order></span></h2><span class="tag" data-breach></span></div>
    <div class="path-readout"></div>
    <div class="presets"><button type="button" data-rank="500">Median</button>
     <button type="button" data-rank="950">95th</button>
     <button type="button" data-rank="1000">Worst</button></div>
    <div class="stress-sliders">
     <label>Risk per trade <output for="risk-size"></output><input type="range" id="risk-size" min="0.1" max="5" step="0.1"></label>
     <label>Drawdown limit <output for="risk-limit"></output><input type="range" id="risk-limit" min="1" max="100" step="1"></label>
    </div>
    <p class="helper">${r.stress.horizon} trades per path in blocks of five. Excludes overlaps and margin. Simulations are not forecasts.</p>
   </div></section>`
}

function pathShape(p) {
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
      <rect x="${x(a)}" width="${x(b)-x(a)}" y="1" height="92" fill="#ffe9df"/>
      <path d="M0 ${y(1)}H300" stroke="#829e97" stroke-dasharray="3 4"/>
      <path d="${d}" stroke="#0e7760" stroke-width="1.8" fill="none"/>
      <path d="${span}" stroke="#bd4137" stroke-dasharray="4 3" stroke-width="2.3" stroke-linecap="round"/>
    </svg>
    <small>${loss>0?'Largest decline · trades '+(a+1)+' to '+b:'No decline in this path'}</small>`
}

function range(node,value) {
  node.value=value
  const size=100*(value-node.min)/(node.max-node.min)
  node.style.setProperty('--pct',size+'%')
}

function drawFlat(paths,limit,k) {
  const bars=paths.map((p,i)=>{
    const height=1+150*p.worst
    return `<rect x="${i}" y="${156-height}" width="1.2" height="${height}" fill="${p.worst>=limit/100?'#ff9072':'#46cba4'}"/>`
  }).join('')
  return `<svg viewBox="0 0 1000 165" preserveAspectRatio="none" role="img" aria-label="One column per simulated drawdown ordered from smallest to largest">
    ${bars}<path d="M${k} 0V156" stroke="#ffe8ab" stroke-width="5"/>
    <path d="M0 ${155-1.5*limit}H1000" stroke="white" stroke-width="1.5" stroke-dasharray="5 4"/>
    </svg>`
}

export function connectPaths(ctx,r) {
  clearField()
  const host=document.getElementById('paths')
  if(!host||!r?.stress)return
  const q=s=>host.querySelector(s)
  const stage=q('.risk-board'), flat=q('.risk-flat'), volume=q('[data-risk-volume]'), fallback=q('[data-risk-flat]')
  const rank=q('#rank'),size=q('#risk-size'),threshold=q('#risk-limit')
  const switches=host.querySelectorAll('button[data-rank]')
  let risk=ctx.controls.riskPct
  let paths=stressPaths(r.rows,risk).paths
  let paint
  function choose(index) {
    ctx.rank=Math.max(0,Math.min(paths.length-1,index))
    update()
  }
  function mode(isFlat) {
    if(!ctx.lite)ctx.flatRisk=isFlat
    volume.setAttribute('aria-pressed',String(!isFlat))
    fallback.setAttribute('aria-pressed',String(isFlat))
    flat.hidden=!isFlat
    stage.hidden=isFlat
    update()
  }
  function update() {
    const idx=ctx.rank,limit=ctx.limit
    const sample=paths[idx]
    const counts=breachSummary(paths,limit)
    const count=q('.drop-count')
    const hit=sample.worst>=limit/100
    count.disabled=counts.count===0
    count.innerHTML='<strong>'+counts.count+' <span>/ 1,000</span></strong><span><b>'+percent(counts.fraction)+'</b> reached at least '+limit+'% drawdown</span>'+
      (counts.count?'<span class="at-risk">View worst →</span>':'')
    q('[data-order]').textContent='· '+(idx+1)
    q('[data-breach]').textContent=hit?'Hit limit':'Below limit'
    q('[data-breach]').className='tag '+(hit?'negative':'neutral')
    q('[data-least]').textContent='Min '+percent(paths[0].worst)
    q('[data-most]').textContent='Max '+percent(paths.at(-1).worst)
    q('.path-readout').innerHTML=pathShape(sample)
    q('[for=rank]').textContent=idx+1
    q('[for=risk-limit]').textContent=limit+'%'
    q('[for=risk-size]').textContent=risk.toFixed(1)+'%'
    range(size,risk)
    range(threshold,limit)
    range(rank,idx+1)
    switches.forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.getAttribute('data-rank')===idx+1)))
    if(!stage.hidden && paint)paint(paths,limit,idx)
    else flat.innerHTML=drawFlat(paths,limit,idx)
  }
  try{if(!ctx.lite)paint=riskScene(stage,choose)}catch{clearField()}
  if(!paint){volume.disabled=true;volume.textContent='3D off'}
  q('.drop-count').onclick=()=>choose(paths.length-1)
  volume.onclick=()=>mode(false)
  fallback.onclick=()=>mode(true)
  flat.onclick=e=>{
    const b=flat.getBoundingClientRect()
    choose(Math.floor((e.clientX-b.left)*paths.length/b.width))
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
    }catch{range(size,risk);q('.drop-count').textContent='Risk too large for this sample. Check the stop distances.'}
  }
  switches.forEach(btn=>btn.addEventListener('click',()=>choose(+btn.getAttribute('data-rank')-1)))
  mode(!paint||ctx.flatRisk===true)
}
