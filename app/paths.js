import { stressPaths,breachSummary } from '../lib/research.js'
import { percent, control, mirror } from './ui.js'
import { box, slices, spaceTools, connectSpace } from './space.js'
import { niceScale } from './scale.js'

export function pathSlot(r) {
  if(!r.stress)return '<section class="panel intro" id="paths">At least 10 scored results are needed for stress tests.</section>'
  return '<section class="panel split drop-study" id="paths"></section>'
}

function shell(ctx,r,spatial,limit,risk) {
  return `<div class="drop-field">
    <div class="card-head"><h2>Drawdown stress</h2>${ctx.lite?'':`<div class="segmented" role="group" aria-label="Stress view">
     <button data-risk-flat type="button" aria-pressed="${!spatial}">All paths</button><button data-risk-volume type="button" aria-pressed="${spatial}">3D curves</button></div>`}</div>
    <button class="drop-count" type="button" aria-live="polite"></button>
    ${spatial?`<div class="space" tabindex="0" role="group" aria-label="Simulated capital curves ordered by drawdown rank. Arrow keys move the rank."></div>
      ${spaceTools('turn-paths','Depth = drawdown rank, worst at the front. 21 of 1,000 curves shown.')}`:
      `<div class="risk-flat"></div><div class="drop-axis"><span data-least></span><span>One column per path, ordered by maximum drawdown</span><span data-most></span></div>`}
    ${control({id:'rank',label:'Drawdown rank',hint:'1 is the mildest of 1,000',min:1,max:1000,step:1,value:500})}
   </div>
   <div class="path-settings">
    <div class="card-head"><h2>Simulated path <span data-order></span></h2><span class="tag" data-breach></span></div>
    <div class="path-readout"></div>
    <div class="presets" role="group" aria-label="Choose a path"><button type="button" data-rank="500">Median</button>
     <button type="button" data-rank="950">95th</button>
     <button type="button" data-rank="1000">Worst</button></div>
    ${control({id:'risk-size',label:'Risk per trade',min:.1,max:5,step:.1,value:risk,unit:'%'})}
    ${control({id:'risk-limit',label:'Drawdown limit',min:1,max:100,step:1,value:limit,unit:'%'})}
    <p class="helper">${r.stress.horizon} trades per path in blocks of five. Excludes overlaps and margin. Simulations are not forecasts.</p>
   </div>`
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
    <svg class="path-line" viewBox="0 0 300 94" preserveAspectRatio="none" role="img" aria-label="Simulated capital, with its largest peak-to-trough loss highlighted">
      <rect class="loss-span" x="${x(a)}" width="${x(b)-x(a)}" y="1" height="92"/>
      <path class="zero" d="M0 ${y(1)}H300"/>
      <path class="line ink-main" d="${d}"/>
      <path class="line ink-loss" d="${span}" stroke-dasharray="4 3"/>
    </svg>
    <small>${loss>0?'Largest decline · trades '+(a+1)+' to '+b:'No decline in this path'}</small>`
}

function drawFlat(paths,limit,k) {
  const scale=niceScale(0,Math.max(paths.at(-1).worst,limit/100),4)
  const y=v=>160-152*v/scale.max
  const bars=['',' over'].map(kind=>{
    const d=paths.map((p,i)=>(p.worst>=limit/100)===Boolean(kind)?`M${i+.5} 160V${y(p.worst).toFixed(1)}`:'').join('')
    return `<path class="rank-bars${kind}" d="${d}"/>`
  }).join('')
  return `<div class="rank-scale">${scale.ticks.map(v=>`<span style="top:${y(v)/1.65}%">${+(v*100).toFixed(1)}%</span>`).join('')}</div>
    <div class="rank-area"><svg viewBox="0 0 1000 165" preserveAspectRatio="none" role="img" aria-label="One column per simulated drawdown ordered from smallest to largest">
    ${scale.ticks.map(v=>`<path class="grid" d="M0 ${y(v)}H1000"/>`).join('')}${bars}
    <path class="limit" d="M0 ${y(limit/100)}H1000"/><path class="pick-line" d="M${k+.5} 0V160"/>
    </svg><b class="limit-label" style="top:${y(limit/100)/1.65}%">Limit ${limit}%</b></div>`
}

// Twenty-one ranks spread across the 1,000 paths, plus the selected one.
export function rankSample(index,count=1000) {
  const ranks=Array.from({length:21},(_,i)=>Math.round(i*(count-1)/20))
  return [...new Set([...ranks,index])].sort((a,b)=>a-b)
}

function curveScene(view,paths,limit,index) {
  const shown=rankSample(index,paths.length)
  const values=shown.flatMap(i=>[Math.min(...paths[i].curve),Math.max(...paths[i].curve)]).map(v=>v-1)
  const scale=niceScale(Math.min(0,...values),Math.max(0,...values),4)
  const last=paths[0].curve.length-1
  const y=v=>(v-scale.min)/(scale.max-scale.min),z=i=>i/(paths.length-1)
  const sets=shown.map(i=>({z:z(i),tone:(i===index?'now ':'')+(paths[i].worst>=limit/100?'over':'quiet'),
    points:Array.from(paths[i].curve,(v,k)=>[k/last,y(v-1)]),mark:i===index?[1,y(paths[i].finish)]:null}))
  return {svg:box(view,{x:[0,.5,1].map(v=>[v,v?Math.round(v*last)+(v===1?' trades':''):'Start']),
      y:scale.ticks.map(v=>[y(v),(v>0?'+':'')+Math.round(v*100)+'%',v===0]),z:[[0,'Rank 1'],[1,'Rank 1,000']]})+slices(view,sets,y(0)),
    marks:shown.flatMap(i=>[0,.25,.5,.75,1].map(t=>{const k=Math.round(t*last);return [...view.at(k/last,y(paths[i].curve[k]-1),z(i)),i]}))}
}

export function connectPaths(ctx,r) {
  const host=document.getElementById('paths')
  if(!host||!r?.stress)return
  const spatial=!ctx.lite&&ctx.depth.paths
  let risk=ctx.controls.riskPct
  host.innerHTML=shell(ctx,r,spatial,ctx.limit,risk)
  const q=s=>host.querySelector(s)
  const rank=q('#rank'),size=q('#risk-size'),threshold=q('#risk-limit'),flat=q('.risk-flat'),stage=q('.space')
  const switches=host.querySelectorAll('button[data-rank]')
  let paths=stressPaths(r.rows,risk).paths
  let draw
  function choose(index) {
    ctx.rank=Math.max(0,Math.min(paths.length-1,index))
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
    q('.path-readout').innerHTML=pathShape(sample)
    size.value=risk
    threshold.value=limit
    rank.value=idx+1
    for(const input of [size,threshold,rank])mirror(input)
    switches.forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.getAttribute('data-rank')===idx+1)))
    if(flat){
      q('[data-least]').textContent='Min '+percent(paths[0].worst)
      q('[data-most]').textContent='Max '+percent(paths.at(-1).worst)
      flat.innerHTML=drawFlat(paths,limit,idx)
    }
    draw?.()
  }
  if(stage)draw=connectSpace(stage,{tools:q('.space-tools'),state:ctx.views.paths,select:choose,pad:{right:92},
    paint:view=>curveScene(view,paths,ctx.limit,ctx.rank),
    move:key=>choose(key==='Home'?0:key==='End'?999:ctx.rank+(['ArrowRight','ArrowUp'].includes(key)?1:-1))})
  const mode=value=>{
    ctx.depth.paths=value
    connectPaths(ctx,r)
    document.querySelector(value?'[data-risk-volume]':'[data-risk-flat]')?.focus({preventScroll:true})
  }
  if(!ctx.lite){q('[data-risk-volume]').onclick=()=>mode(true);q('[data-risk-flat]').onclick=()=>mode(false)}
  q('.drop-count').onclick=()=>choose(paths.length-1)
  if(flat){
    const scrub=e=>{
      const b=q('.rank-area').getBoundingClientRect()
      choose(Math.floor((e.clientX-b.left)*paths.length/b.width))
    }
    flat.onpointerdown=e=>{flat.setPointerCapture(e.pointerId);scrub(e)}
    flat.onpointermove=e=>{if(flat.hasPointerCapture(e.pointerId))scrub(e)}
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
    }catch{size.value=risk;mirror(size,true);q('.drop-count').textContent='Risk too large for this sample. Check the stop distances.'}
  }
  switches.forEach(btn=>btn.addEventListener('click',()=>choose(+btn.getAttribute('data-rank')-1)))
  update()
}
