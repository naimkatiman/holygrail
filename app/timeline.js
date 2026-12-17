import { lowerBound } from '../lib/proof.js'
import { price, stamp } from './ui.js'

// Bound the path by what could be seen when the outcome was recorded. Only
// the open may be shown if the order filled on the opening quote of a bar.
export function evidenceWindow(row,market,limit=38) {
  if (!market || market.symbol!==row.symbol || ['edited','missing','different','gap'].includes(row.state)) return []
  const {bars,step}=market
  const boundary=row.at??Math.min(row.end,bars.at(-1).t+step)
  const lower=Math.max(0,lowerBound(bars,row.t)-4)
  const upper=lowerBound(bars,boundary-step+1)
  const sample=bars.slice(lower,upper)
  if(step && row.at!==null && ['target','stop','missed','invalidated'].includes(row.state)){
    const next=bars[lowerBound(bars,row.at)]
    if(next?.t===row.at && (row.at===row.entryAt||row.state==='missed'||
       (row.exit!=null&&row.exit===next.o))) {
      sample.push({t:next.t,o:next.o,h:next.o,l:next.o,c:next.o,instant:true})
    }
  }
  if(sample.length<=limit)return sample
  const size=Math.ceil(sample.length/limit)
  const packed=[]
  for(let i=0;i<sample.length;i+=size) {
    const slice=sample.slice(i,i+size)
    let h=-Infinity,l=Infinity
    for(const b of slice){h=Math.max(h,b.h);l=Math.min(l,b.l)}
    packed.push({t:slice[0].t,o:slice[0].o,h,l,c:slice.at(-1).c,group:slice.length,through:slice.at(-1).t+(slice.at(-1).instant?0:step)})
  }
  return packed
}

export function timeline(row,market) {
  const bars=evidenceWindow(row,market)
  if (!bars.length) return ''
  const max=Math.max(row.exit??row.planned,row.target,row.stop,...bars.map(b=>b.h))
  const min=Math.min(row.exit??row.planned,row.target,row.stop,...bars.map(b=>b.l))
  const y=v=>15+(max-v)*162/(max-min||1)
  const x=i=>18+384*(i+0.5)/bars.length
  const high=row.dir===1?row.target:row.stop, low=row.dir===1?row.stop:row.target
  const mint='#83eec2',peach='#ff9a86'
  const levels=[[high,row.dir===1?mint:peach],[row.planned,'#dcefe8'],[low,row.dir===1?peach:mint]]
  const entered=row.entryAt==null?-1:Math.max(0,lowerBound(bars,row.entryAt+1)-1)
  const w=Math.min(22,228/bars.length)
  const through=b=>b.through??b.t+(b.instant?0:market.step)
  const candles=bars.map((b,i)=>{
    const cx=x(i), color=b.t<row.t?'#83a29f':b.c>=b.o?mint:peach
    return `<g class="path-candle" data-step="${i}" data-t="${through(b)}" data-price="${price(b.c)}" data-x="${cx}">
      <path d="M${cx} ${y(b.h)}V${y(b.l)}" stroke="${color}" stroke-width="1.4"/>
      <rect x="${cx-w/2}" width="${w}" y="${y(Math.max(b.o,b.c))}" height="${Math.max(2,Math.abs(y(b.c)-y(b.o)))}" fill="${color}" rx="1.5"/>
      <rect x="${cx-192/bars.length}" width="${384/bars.length}" height="193" fill="transparent"/></g>`
  }).join('')
  const levelLines=levels.map(([v,ink])=>`<path d="M5 ${y(v)}H415" stroke="${ink}" stroke-width="1.25" opacity=".75" stroke-dasharray="6 4"/>`).join('')
  const last=bars.at(-1)
  const stage=entered===-1?'':`<path d="M${x(entered)} 3V186" stroke="#ffd083" stroke-width="1" stroke-dasharray="4 3"/>
    <path d="M${x(entered)-6} 3h12l-6 8Z" fill="#ffd083"/>`
  const exit=Number.isFinite(row.exit)?`<g class="exit-mark" pointer-events="none">
    <circle cx="${x(bars.length-1)}" cy="${y(row.exit)}" r="7" fill="#0b2420" stroke="white" stroke-width="2.5"/>
    <circle cx="${x(bars.length-1)}" cy="${y(row.exit)}" r="2.3" fill="white"/>
    </g>`:''
  const cursor=`<rect id="trace-cursor" x="${x(bars.length-1)-w}" width="${2*w}" y="0" height="192" fill="white" opacity="0.09" rx="4" data-radius="${w}"/>`
  const note=bars.some(b=>b.group)?'Grouped midpoint candles':market.step?'Midpoint at close':'Midpoint ticks'
  return `<section class="trace">
    <div class="trace-levels">
      <div>Stop<b>${price(row.stop)}</b></div>
      <div>Planned entry<b>${price(row.planned)}</b></div>
      <div>Target<b>${price(row.target)}</b></div>
    </div>
    <svg viewBox="0 0 420 192" preserveAspectRatio="none" role="img" aria-label="Price path with stop, planned entry and target">
      ${levelLines}${cursor}${candles}${stage}${exit}
    </svg>
    <div class="trace-labels"><span>${note}</span>${exit?'<span class="exit-key">Exit midpoint</span>':''}${entered>=0?'<span class="entry-key">Entry bucket</span>':''}</div>
    <div class="trace-readout"><output for="trace-at">${stamp(through(last))} UTC · ${price(last.c)}</output>
      ${bars.length>1?`<input id="trace-at" type="range" aria-label="Inspect price observation" min="0" max="${bars.length-1}" value="${bars.length-1}" step="1">`:''}
    </div>
  </section>`
}

export function bindTimeline(panel) {
  const cursor=panel.querySelector('#trace-cursor')
  const slider=panel.querySelector('#trace-at')
  if(!slider||!cursor)return
  const steps=panel.querySelectorAll('[data-step]')
  function inspect(i) {
    const bar=steps[i].dataset
    slider.value=i
    const label=stamp(Number(bar.t))+' UTC · '+bar.price
    slider.setAttribute('aria-valuetext',label)
    panel.querySelector('.trace-readout output').textContent=label
    cursor.setAttribute('x',String(+bar.x-Number(cursor.dataset.radius)))
    slider.style.setProperty('--pct',100*i/(steps.length-1)+'%')
  }
  slider.oninput=()=>inspect(Number(slider.value))
  steps.forEach((g,i)=>{g.onpointerenter=()=>inspect(i); g.onclick=()=>inspect(i)})
  inspect(steps.length-1)
}
