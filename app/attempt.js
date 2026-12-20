import { icon, date, exact, multiple, escape, tone } from './ui.js'
import { states, direction, resultBadge } from './proof-view.js'
import { timeline, bindTimeline } from './timeline.js'
import { explanations } from '../lib/proof.js'
import { formatter, precision } from './replay-model.js'

// Prices in the review use the desk's format: the decimals of the quotes
// revealed when the trade closed, never fewer than two. The shared price
// path writes its own numbers, so they are rewritten to the same format.
const quotes=(row,market)=>formatter(precision(market.bars.slice(Math.max(0,(row.observedCount||market.bars.length)-200),row.observedCount||market.bars.length)))
function tidy(html,show) {
  const fix=(match,head,value,tail)=>head+show(Number(value.replace(/,/g,'')))+tail
  return html.replace(/(data-price=")(-?[\d,]+(?:\.\d+)?)(")/g,fix)
    .replace(/(<b>)(-?[\d,]+(?:\.\d+)?)(<\/b>)/g,fix)
    .replace(/(<span style="top:[^"]*">)(-?[\d,]+(?:\.\d+)?)(<\/span>)/g,fix)
    .replace(/( · )(-?[\d,]+(?:\.\d+)?)(<\/(?:span|output)>)/g,fix)
}

function outcomeRoute(row,market) {
  const bar=market.bars[row.observedCount-1]
  if(row.net==null) return explanations[row.state]
  if(row.state==='manual')return market.step?(row.entryAt===row.t?'The close and next open share a timestamp. Both fills use opening midpoints.':'Entry and exit use opening midpoints.'):'Entry and manual exit use the next observed midpoint.'
  if(row.state==='time')return explanations.time
  if(!market.step)return 'Resolved at the recorded tick. '+explanations[row.state]
  if(bar.t===row.at) {
    if(row.state==='target'&&row.exit!==bar.o)return 'Target filled at the modeled level when the candle opened beyond it.'
    return 'Resolved at the opening quote. Later prices in that candle are hidden.'
  }
  return 'Resolved by candle close. The exact touch time is unknown.'
}

function reviewStrip(history,index) {
  let worst=null,maximum=0
  history.forEach((row,i)=>{
    if(!Number.isFinite(row.net))return
    maximum=Math.max(maximum,Math.abs(row.net))
    if(row.net<0&&(worst==null||row.net<history[worst].net))worst=i
  })
  const start=Math.max(0,Math.min(index-3,history.length-7))
  const jump=(label,i,inner,extra='')=>`<button type="button" data-action="review-attempt" data-index="${i}"
    aria-label="${escape(label)}" ${i<0||i>=history.length?'disabled':''} ${extra}>${inner}</button>`
  const list=history.slice(start,start+7).map((x,j)=>{
    const i=start+j
    const size=x.net==null||x.net===0?0:Math.max(2,Math.abs(x.net)/maximum*24)
    const name='Order '+(i+1)+', '+states[x.state]+(x.net==null?', unscored':', '+multiple(x.net))
    const style=x.net==null?'skipped':x.net===0?'even':tone(x.net)
    return jump(name,i,`<i class="${style}" style="height:${size}px"></i><span>${i+1}</span>`,
      `aria-pressed="${index===i}" title="${escape(name)}"`)
  }).join('')
  return `<div class="order-strip">
    <div><h3>Order ${index+1} of ${history.length}</h3>
      ${worst==null?'':jump('Review largest loss',worst,icon('drop',15)+'Largest loss')}</div>
    ${history.length>1?`<div class="order-rail">${jump('Previous order',index-1,icon('left',16))}
      <div class="order-bars">${list}</div>${jump('Next order',index+1,icon('right',16))}</div>`:''}
  </div>`
}

export function attemptReview(history,index,market) {
  const row=history[index]
  const cost=Number.isFinite(row.net)?`<div class="fill-equation">
    <span>Gross<b>${multiple(row.gross)}</b></span>
    <span>Spread<b>${multiple(-row.spread)}</b></span>
    <span>Slip + fees<b>${multiple(-row.charges)}</b></span>
    <span>Net<b class="${tone(row.net)}">${multiple(row.net)}</b></span>
  </div>`:''
  const decision=market.step?row.t:row.t-1
  const oneDay=[row.entryAt,row.at].every(t=>t==null||date(t)===date(decision))
  const clock=t=>t==null?'Unresolved':exact(t).replace('.000','').slice(oneDay?11:0,-4)
  const show=quotes(row,market)
  const event=(name,p,t)=>`<div><span>${name}</span><strong>${p==null?'–':show(p)}</strong>
    <small title="${exact(t)}">${clock(t)}</small></div>`
  const proof=tidy(timeline(row,market,true),show)
  return `<article class="inspect practice-review">
    ${row.sample?'<div class="order-strip"><div><h3>Sample trade</h3></div></div>':reviewStrip(history,index)}
    <div class="inspect-head">
      <div class="row">${direction(row.dir)} <strong>${escape(row.symbol)}</strong> ${resultBadge(row)}</div>
      <div><span>Net</span><strong class="${tone(row.net)}">${row.net==null?'Unscored':multiple(row.net)}</strong></div>
    </div>
    <div class="review-time">${oneDay?date(decision)+' · ':''}UTC · Simulated midpoints</div>
    <div class="review-fills">${event(market.step?'Decision close':'Decision tick',row.planned,decision)}
      ${event(market.step?'Next open':'Next tick',row.entry,row.entryAt)}${event('Exit',row.exit,row.exit==null?null:row.at)}</div>
    ${proof}
    ${cost}
    <p class="review-note">${icon('info',15)}${escape(outcomeRoute(row,market))}</p>
  </article>`
}

export function bindAttempt(dialog,row,market) {
  const body=dialog.querySelector('.practice-review')
  bindTimeline(body)
  body.onclick=event=>{
    const fit=event.target.closest('.fit-choice')
    if(!fit)return
    const at=body.querySelector('#trace-at')?.value
    const mode=fit.getAttribute('data-fit')!=='true'
    body.querySelector('.trace').outerHTML=tidy(timeline(row,market,mode),quotes(row,market))
    bindTimeline(body)
    if(at!=null){
      const slider=body.querySelector('#trace-at')
      slider.value=at
      slider.dispatchEvent(new Event('input'))
    }
    body.querySelector('.fit-choice').focus({preventScroll:true})
  }
}
