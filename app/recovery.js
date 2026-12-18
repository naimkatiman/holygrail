import { nearestObservation, recoveryEpisodes } from '../lib/recovery.js'
import { day,stamp,exact,percent,option,icon } from './ui.js'

function elapsed(ms){
  if(ms!=null&&ms<60000)return ms/1000+' sec'
  if(ms==null)return 'Not observed'
  const minutes=Math.floor(ms/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24)
  if(days)return days+'d'+(hours%24?' '+hours%24+'h':'')+(minutes%60?' '+minutes%60+'m':'')
  if(hours)return hours+'h '+minutes%60+'m'
  return minutes+' min'
}

function selectedEpisode(r,choice) {
  const {ranked,slowest,end}=recoveryEpisodes(r.series)
  const idx=ranked[choice]?choice:0
  return {ranked,slowest,end,idx,selected:ranked[idx]}
}

function seriesShape(series,end,episode){
  const start=series[0].t, period=series[end].t-start
  const date=t=>period>=172800000?day(t):exact(t).slice(11,period<120000?19:16)
  const x=i=>900*(series[i].t-start)/period
  const y=i=>12+178*series[i].dd/episode.maximum
  // Retain lows and returns to the high-water mark even in dense files.
  const keys=new Set([0,end,episode.peak,episode.trough,episode.end])
  const span=Math.max(1,Math.ceil((end+1)/450))
  for(let i=0;i<=end;i+=span){
    let shallow=i,deep=i
    for(let j=i+1;j<=Math.min(end,i+span-1);j++){
      if(series[j].dd<series[shallow].dd)shallow=j
      if(series[j].dd>series[deep].dd)deep=j
    }
    keys.add(shallow);keys.add(deep)
  }
  const path=[...keys].sort((a,b)=>a-b).map((i,k)=>(k?'L':'M')+x(i).toFixed(3)+' '+y(i).toFixed(3)).join('')
  const fall=x(episode.trough)-x(episode.peak)
  const rebound=x(episode.end)-x(episode.trough)
  return `<div class="submersion">
    <svg viewBox="0 0 900 204" preserveAspectRatio="none" role="img" aria-label="Cash-flow-adjusted equity decline below previous peaks, by elapsed time">
     <defs><linearGradient id="sink" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fdd385" stop-opacity=".16"/><stop offset="1" stop-color="#ff805f" stop-opacity=".9"/></linearGradient></defs>
     <rect x="${x(episode.peak)}" width="${fall}" height="204" fill="#ffad76" opacity=".16"/>
     <rect x="${x(episode.trough)}" width="${rebound}" height="204" fill="${episode.recovered==null?'#a7b9c1':'#75ebc4'}" opacity=".18"/>
     <path d="M${x(episode.trough)} 0v204" stroke="#fee5bf" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>
     <path d="M0 12H900" stroke="#91e8c0" stroke-width="2"/>
     <path d="M0 101H900M0 190H900" stroke="#91e8c0" stroke-dasharray="4 6" opacity=".28"/>
     <path d="${path}L900 12H0Z" fill="url(#sink)"/>
     <path d="${path}" stroke="#ffc69a" fill="none" stroke-linejoin="round" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>
    <span class="depth-zero">Peak</span><span class="depth-half">${percent(-episode.maximum/2)}</span>
    <span class="depth-max">${percent(-episode.maximum)}</span>
    <i class="peak-start" aria-hidden="true" style="left:${x(episode.peak)/9}%;top:${100*y(episode.peak)/204}%"></i>
    <i class="peak-end${episode.recovered==null?' incomplete':''}" aria-hidden="true" style="left:${x(episode.end)/9}%;top:${100*y(episode.end)/204}%"></i>
    <i class="probe-line"></i><i class="probe-dot"></i>
    <div class="edge-days">${date(start)} <span>${date(start+period/2)}</span><span>${date(series[end].t)}</span></div>
  </div>`
}

export function recoveryPanel(ctx,r){
  const {ranked,slowest,end,idx,selected:e}=selectedEpisode(r,ctx.episode)
  if(!e)return '<section class="panel intro" id="recovery"><h2>No drawdown recorded</h2><p>No observed equity fell below its adjusted peak during the linked period.</p></section>'
  const fall=r.series[e.trough].t-r.series[e.peak].t
  const point=(label,i,extra='')=>`<button data-observe="${i}" type="button">
    <small>${label}</small><b title="${exact(r.series[i].t)}">${stamp(r.series[i].t)}</b><span>${extra}</span>${icon('right',15)}</button>`
  const label=i=>(i+1)+' · '+day(r.series[ranked[i].trough].t)+' · '+percent(-ranked[i].depth)
  const options=ranked.slice(0,100).map((t,i)=>option(i,label(i),idx))
  if(idx>=100)options.push(option(idx,label(idx),idx))
  return `<section class="panel recovery" id="recovery">
   <div class="recovery-plot">
    <div class="drop-head"><h2>Below the peak</h2><span>Adjusted equity</span></div>
    <div class="recovery-sample" aria-live="polite"><strong></strong><span></span></div>
    ${seriesShape(r.series,end,{...e,maximum:ranked[0].depth})}
    <div class="depth-navigation"><label for="probe">Inspect observation</label>
      <input id="probe" type="range" min="0" max="${end}" value="${e.trough}" step="1">
      <button type="button" id="inspect-balance">View balance ${icon('arrow',15)}</button>
    </div>
    <small>Shading follows the selected period. Cash flows excluded.</small>
   </div>
   <div class="episode">
    <div class="drop-head"><h2>Recovery</h2>
      <select aria-label="Choose a drawdown" id="cycle">${options.join('')}</select>
    </div>
    <div class="episode-choice">
      <button type="button" data-cycle="0" aria-pressed="${idx===0}">Deepest</button>
      <button type="button" data-cycle="${slowest}" ${slowest==null?'disabled':''} aria-pressed="${idx===slowest&&slowest!==0}">${slowest===0?'Also slowest':'Slowest recovery'}</button>
    </div>
    <div class="duration" aria-live="polite">
      <strong>${e.recovered==null?'Unresolved · '+elapsed(e.duration)+' observed':'Peak to recovery · '+elapsed(e.duration)}</strong>
      <div class="phase-bar ${e.recovered==null?'unresolved':''}" aria-hidden="true"><i style="width:${100*fall/e.duration}%"></i></div>
      <span>Peak to low<b>${elapsed(fall)}</b></span>
      <span>Low to recovery<b>${elapsed(e.recovery)}</b></span>
    </div>
    <div class="milestones">
      ${point('Prior peak',e.peak,'0%')}
      ${point('Low',e.trough,percent(-e.depth))}
      ${e.recovered==null?point('Last linked',e.end,'Still below peak'):point('Recovered',e.recovered,'At or above peak')}
    </div>
    <small>UTC · ${ranked.length} observed decline${ranked.length===1?'':'s'}${ranked.length>100?' · 100 deepest listed':''}. Between snapshots the path is unknown.</small>
   </div>
  </section>`
}

export function connectRecovery(ctx,r,refresh) {
  const root=document.getElementById('recovery')
  if(root)for(const b of document.querySelectorAll('button[data-snapshot]')){
    b.addEventListener('click',()=>amounts(+b.getAttribute('data-snapshot')))
  }
  if(!root?.querySelector('.submersion'))return
  const q=s=>root.querySelector(s)
  const {ranked,end,selected:e}=selectedEpisode(r,ctx.episode)
  const bars=r.series,slider=q('#probe'),area=q('.submersion')
  const duration=bars[end].t-bars[0].t
  function select(i){
    const u=(bars[i].t-bars[0].t)/duration
    const y=(12+178*bars[i].dd/ranked[0].depth)/204
    slider.value=i
    slider.style.setProperty('--pct',(100*i/end)+'%')
    slider.setAttribute('aria-valuetext',exact(bars[i].t)+', '+percent(bars[i].dd)+' drawdown')
    area.style.setProperty('--pos',u*100+'%')
    area.style.setProperty('--depth',100*y+'%')
    q('.recovery-sample strong').textContent=percent(-bars[i].dd)
    q('.recovery-sample span').textContent=exact(bars[i].t).replace('.000','')
  }
  const read=e=>{
    const b=area.getBoundingClientRect()
    const target=bars[0].t+duration*(e.clientX-b.left)/b.width
    select(nearestObservation(bars,end,target))
  }
  slider.oninput=()=>select(+slider.value)
  area.onpointerdown=e=>{area.setPointerCapture(e.pointerId);read(e)}
  area.onpointermove=e=>{if(area.hasPointerCapture(e.pointerId))read(e)}
  const choose=i=>{ctx.episode=i;refresh('cycle')}
  q('#cycle').onchange=event=>choose(+event.target.value)
  root.querySelectorAll('button[data-cycle]').forEach(b=>b.addEventListener('click',()=>choose(+b.getAttribute('data-cycle'))))
  function amounts(i){
    ctx.snapshot=i;ctx.riskMode='balance'
    refresh('observation')
    document.querySelector('.vault')?.scrollIntoView({block:'center'})
  }
  q('#inspect-balance').onclick=()=>amounts(+slider.value)
  root.querySelectorAll('[data-observe]').forEach(b=>b.addEventListener('click',()=>amounts(+b.getAttribute('data-observe'))))
  select(e.trough)
}
