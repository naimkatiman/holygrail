import { holdout } from '../lib/research.js'
import { badge,day,multiple,percent,stamp } from './ui.js'

// Preserve publication order in the display. Every row crossing the cutoff
// stays out of the earlier score, even if its entry was known at the cutoff.
export function periods(rows,fraction) {
  const all=rows.filter(r=>r.state!=='different'&&r.state!=='edited').sort((a,b)=>a.t-b.t)
  const split=holdout(all,fraction)
  const boundary=all.findIndex(r=>r.t>=split.cutoff)
  const samples=all.map(row=>({
    time:row.t, net:row.net, later:row.t>=split.cutoff,
    purged:row.t<split.cutoff && (row.at==null || row.at>=split.cutoff)
  }))
  return { samples, split, boundary }
}

function outcomeBars(samples,boundary) {
  const max=Math.max(1,...samples.map(p=>p.purged?0:Math.abs(p.net||0)))
  const span=900, step=span/samples.length, w=step*.78
  const bars=samples.map((p,i)=>{
    const x=i*step+step*.11, h=Math.max(Math.abs(p.net||0)*76/max,2)
    const ink=p.net==null||p.purged?'#c3c9c6':p.later?'#f7cf77':'#5be0b5'
    if(p.net==null||p.purged) return `<rect x="${x}" y="80" width="${w}" height="8" fill="${ink}"/>`
    return `<rect x="${x}" y="${p.net>0?84-h:84}" width="${w}" height="${h}" rx="${Math.min(2,w/2)}" fill="${ink}"/>`
  }).join('')
  const pct=boundary/samples.length*100
  return `<div class="split-plot" style="--cut:${pct}%">
    <div class="split-kpis"><span>+${max.toFixed(2)}R</span><span>0R</span><span>−${max.toFixed(2)}R</span></div>
    <svg viewBox="0 0 900 168" preserveAspectRatio="none" aria-label="Net R per published signal before and after the split" role="img">
      <path d="M0 84H900" stroke="#94aeaa" stroke-width="1.5"/>${bars}
    </svg>
    <span class="divider" data-cut="${day(samples[boundary].time)}" aria-hidden="true"></span>
    <div class="split-days"><span>${day(samples[0].time)}</span><span>${day(samples.at(-1).time)}</span></div>
  </div>`
}

function metricSet(label,values) {
  return `<div><span>${label}</span>
    <strong>${multiple(values.avg)}</strong>
    <small>${values.n} scored · ${percent(values.rate)} positive</small></div>`
}

export function splitContent(rows,fraction) {
  const {samples,split,boundary}=periods(rows,fraction)
  if(!samples.length)return '<p>No comparable entries in this market.</p>'
  const delta=split.test.n && split.train.n?split.test.avg-split.train.avg:null
  return `<div class="era-info">${metricSet('Earlier sample',split.train)}<span class="era-delta">Change <b>${multiple(delta)}</b></span>${metricSet('Later sample',split.test)}</div>
    ${outcomeBars(samples,boundary)}
    <div class="era-summary">
      <span>${stamp(split.cutoff)} UTC · ${split.purged} excluded at cutoff</span>
      ${badge(split.status,'neutral')}
    </div>`
}

export function splitPanel(rows,fraction) {
  return `<section class="panel split-panel" id="periods">
    <header><h2>Earlier vs later</h2><span>Net R per signal</span></header>
    <div class="era-result">${splitContent(rows,fraction)}</div>
    <div class="era-controls"><label for="ctrl-fraction">Later share<small>15% to 50%</small></label>
      <button type="button" data-shift="-5" aria-label="Decrease later share" ${fraction<=.15?'disabled':''}>−</button>
      <input id="ctrl-fraction" type="range" min="15" max="50" value="${Math.round(100*fraction)}" step="5" data-field="fraction" data-unit="%" style="--pct:${(100*fraction-15)/35*100}%">
      <output for="ctrl-fraction">${Math.round(100*fraction)}%</output><button type="button" data-shift="5" aria-label="Increase later share" ${fraction>=.50?'disabled':''}>+</button>
    </div>
    <p>Changing a rule after seeing these outcomes makes the later sample exploratory. Test again on new observations.</p>
  </section>`
}

export function connectDivider() {
  const root=document.getElementById('periods')
  if(!root)return
  const input=root.querySelector('input')
  root.querySelectorAll('button').forEach(button=>{
    button.onclick=()=>{
      const step=Number(button.dataset.shift)
      input.value=String(+input.value+step)
      input.dispatchEvent(new Event('change',{bubbles:true}))
    }
  })
  let pointer=null, start, bounds
  const drag=e=>{
    const pct=100*(1-(e.clientX-bounds.left)/bounds.width)
    const next=String(Math.min(50,Math.max(15,Math.round(pct/5)*5)))
    if(next!==input.value) {
      input.value=next
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
  }
  root.onpointerdown=e=>{
    if(!(e.target instanceof Element)||pointer!=null||e.button!==0)return
    const region=e.target.closest('.split-plot')
    if(!region)return
    pointer=e.pointerId
    start=input.value
    bounds=region.getBoundingClientRect()
    root.setPointerCapture(pointer)
    drag(e)
  }
  root.onpointermove=e=>{ if(pointer===e.pointerId) drag(e) }
  const end=e=>{
    if(e.pointerId!==pointer)return
    pointer=null
    if(e.type==='pointercancel')input.value=start
    input.dispatchEvent(new Event('change',{bubbles:true}))
  }
  root.onpointerup=root.onpointercancel=root.onlostpointercapture=end
}
