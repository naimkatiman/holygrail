import { flagLabels } from '../lib/portfolio.js'
import { caliper } from './caliper.js'
import { cash, icon, price, small, stamp } from './ui.js'
import { readout } from './proof-view.js'
import { niceScale } from './scale.js'

const WINDOW=160
const times=n=>+n.toPrecision(3)+'×'

// Every position as a multiple of the median size just before it. The scale
// starts at zero and both reference lines are the ones the flags use.
export function sizeHistory(rows) {
  const shown=rows.slice(-WINDOW).map(row=>({row,ratio:row.baseline?row.lots/row.baseline:null}))
  const scale=niceScale(0,Math.max(2,...shown.map(x=>x.ratio??0)),4)
  return {shown,scale,quick:shown.findLastIndex(x=>x.row.flags.includes('quick'))}
}

export function sizePanel(r) {
  const quick=r.flags.find(x=>x.key==='quick')
  const {shown,scale}=sizeHistory(r.rows)
  const y=v=>100*(1-v/scale.max)
  const terms=r.flags.filter(x=>x!==quick).map(x=>({label:flagLabels[x.key],value:x.coverage?x.n+' of '+x.coverage:'No evidence',
    detail:x.coverage?'Combined P&L '+cash(x.sum):'No comparable records',key:x.key==='size'?'size':''}))
  const summary=readout({label:flagLabels.quick,key:'quick',value:quick.coverage?`${quick.n} <small>of ${quick.coverage}</small>`:'No evidence',terms,
    notes:`<p class="headline-note">${quick.coverage?'Combined P&L <b>'+cash(quick.sum)+'</b>':'No comparable records'}</p>`})
  const bars=shown.map(({row,ratio},i)=>`<i class="${ratio==null?'none':row.flags.includes('quick')?'quick':row.flags.includes('size')?'size':''}" data-bar="${i}"
    style="--h:${ratio==null?0:100*ratio/scale.max}%"></i>`).join('')
  return `<section class="panel instrument" id="sizes">
    <div class="card-head"><h2>Position size against the prior median</h2>${small('patterns','Explain patterns','info')}</div>
    <div class="result-body">${summary}
      <div class="result-chart">
        <div class="ratio-plot">
          ${scale.ticks.map(v=>`<span class="${v===1?'typical':''}" style="top:${y(v)}%">${+v.toFixed(2)}×</span>`).join('')}
          ${scale.ticks.includes(1)?'':`<span class="typical" style="top:${y(1)}%">1×</span>`}
          <div class="ratio-bars" role="img" aria-label="Size of ${shown.length} positions as a multiple of the median of up to 20 earlier positions">${bars}</div><div class="calipers"></div>
        </div>
        <div class="split-days"><span>${stamp(shown[0]?.row.open).split(' · ')[0]}</span><span>${rowsNote(r.rows.length,shown.length)}</span><span>${stamp(shown.at(-1)?.row.open).split(' · ')[0]}</span></div>
        <div class="price-probe">
          <div class="probe-controls">
            <button data-size-step="-1" type="button" aria-label="Earlier position">${icon('left',18)}</button>
            <input id="size-at" type="range" min="0" max="${Math.max(0,shown.length-1)}" step="1" aria-label="Inspect position size">
            <button data-size-step="1" type="button" aria-label="Later position">${icon('right',18)}</button>
          </div>
          <div class="probe-detail" aria-live="polite"><span></span><output for="size-at"></output></div>
          <button type="button" class="btn" id="size-review" data-action="inspect-position">Review ${icon('arrow',14)}</button>
        </div>
      </div>
    </div>
    <p class="panel-note">Flags can overlap. A missing recorded stop does not establish intent.</p>
  </section>`
}

const rowsNote=(all,shown)=>all>shown?`Latest ${shown} of ${all} positions`:`${all} positions, oldest first`

export function connectSizes(r) {
  const root=document.getElementById('sizes')
  if(!root)return
  const {shown,scale,quick}=sizeHistory(r.rows)
  const slider=root.querySelector('#size-at'),plot=root.querySelector('.ratio-bars'),bars=Array.from(plot.children)
  const steps=Array.from(root.querySelectorAll('[data-size-step]'))
  let at=-1
  const pick=i=>{
    i=Math.max(0,Math.min(shown.length-1,i))
    if(i===at||!shown.length)return
    bars[at]?.classList.remove('selected')
    bars[at=i].classList.add('selected')
    const {row,ratio}=shown[i]
    // The caliper runs from the usual size, 1×, to the size of this position.
    const x=100*(i+.5)/shown.length,top=v=>100*(1-v/scale.max)
    root.querySelector('.calipers').innerHTML=ratio==null?'':caliper({left:x+'%',top:top(Math.max(1,ratio))+'%',height:Math.abs(top(ratio)-top(1))+'%',label:times(ratio),side:x>85?'left':'right'})
    slider.value=String(i)
    slider.style.setProperty('--pct',100*i/(shown.length-1||1)+'%')
    const facts=[ratio==null?'No prior median':times(ratio)+' prior median',price(row.lots)+' lots','Net '+cash(row.net),...row.flags.includes('quick')?['After a loss']:[]]
    root.querySelector('.probe-detail span').textContent='Opened '+stamp(row.open)+' UTC'
    root.querySelector('output').innerHTML=facts.map(x=>'<span>'+x+'</span>').join(' ')
    slider.setAttribute('aria-valuetext',stamp(row.open)+', '+facts.join(', '))
    const review=root.querySelector('#size-review')
    review.dataset.index=String(r.rows.indexOf(row))
    review.setAttribute('aria-label','Review position '+row.id)
    for(const b of steps)b.disabled=!shown[i+Number(b.dataset.sizeStep)]
  }
  slider.oninput=()=>pick(+slider.value)
  for(const b of steps)b.onclick=()=>{pick(at+Number(b.dataset.sizeStep));if(b.disabled)slider.focus({preventScroll:true})}
  plot.onpointerdown=plot.onpointermove=e=>{
    const b=plot.getBoundingClientRect()
    pick(Math.floor((e.clientX-b.left)/b.width*shown.length))
  }
  pick(quick<0?shown.length-1:quick)
}
