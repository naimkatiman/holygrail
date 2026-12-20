import { exposures } from '../lib/reference.js'
import { polarity } from '../lib/levels.js'
import { referenceScene } from './reference-scene.js'
import { windowTable } from './reference-table.js'
import { icon } from './ui.js'

const pairs=['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR']
const periods=[1,5,10,20]
// One quiet ink per holding period, the same wherever it appears: a cord in
// the frame, a pin on the cursor, a swatch on its chip.
const tones={1:'#bcc4d3',5:'#a1abbf',10:'#8591a9',20:'#6b7893'}
const options={pair:pairs[0],units:10000,side:1,steps:5,limit:1,end:''}
const date=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const day=d=>date(d)+' '+d.slice(0,4)
const signed=(n,dp=2)=>n.toLocaleString('en-US',{signDisplay:'exceptZero',minimumFractionDigits:dp,maximumFractionDigits:dp}).replace('-','−')
const percent=n=>Number(n.toFixed(1))+'%'
// "10–17 Dec" inside one month, "28 Nov–5 Dec" across two.
export function span(start,end){
  const a=date(start),b=date(end)
  return start.slice(0,7)===end.slice(0,7)?a.split(' ')[0]+'–'+b:a+'–'+b
}
const source='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'
const link=`<a href="${source}" target="_blank" rel="noopener noreferrer">European Central Bank ${icon('arrow',14)}</a>`
const list=(items,name)=>items.map(([value,title])=>`<button type="button" data-fx="${name}" value="${value}">${title}</button>`).join('')
const marks=['Worst','Best','Latest'],presets=[.5,1,2]
const days=n=>n===1?'1 day':n+' days'

// The loss count: a window counts when it lost the limit or more.
export const reached=(p,limit)=>p.change*100<=-limit+1e-10

// All four holding periods, the shared scale and every chip's reading,
// computed once per dataset. Values by slot (end date), NaN before a
// period's first window.
export function horizons(rows,pair,units,side){
  const all={},bySlot={}
  let low=0,high=0
  for(const n of periods){
    all[n]=exposures(rows,pair,units,n,side)
    bySlot[n]=new Array(rows.length).fill(NaN)
    all[n].forEach((p,j)=>{bySlot[n][j+n]=p.change;low=Math.min(low,p.change);high=Math.max(high,p.change)})
  }
  return {all,bySlot,lo:Math.min(-.0025,low*1.06),hi:Math.max(.0025,high*1.06),deepest:-low}
}

export function mountMarket(el,lite,save){
  const data=document.querySelector('#ecb-fixings')
  if(!(data instanceof HTMLTemplateElement))throw Error('Missing ECB observations')
  const rows=JSON.parse(data.content.textContent)
  const last=rows.at(-1)[0],dates=rows.map(row=>row[0])
  const age=(Date.now()-Date.parse(last))/86400000
  const state=age>5?'ECB older snapshot':data.dataset.mode==='feed'?'ECB reference':'ECB snapshot'
  const unit=n=>n.toLocaleString('en-US')
  const fx=options
  function rate(n){return n.toFixed(fx.pair.endsWith('JPY')?3:5)}
  el.innerHTML=`<section class="fx-stage${lite?' fx-plain':''}">
    <div class="fx-head">
      <div class="fx-result" role="status" aria-live="polite" aria-atomic="true">
        <p class="fx-figure"><strong id="fx-pnl">0.00</strong><b id="fx-quote"></b></p>
        <p class="fx-line"><span id="fx-say"></span><b class="tone" id="fx-pct">0%</b><span class="fx-say" id="fx-rates"></span></p>
      </div>
      <div class="fx-row">
        <button type="button" class="fx-position" aria-expanded="false" aria-controls="fx-setup">
          <span id="fx-sum-side"></span><span id="fx-sum-units"></span><b id="fx-sum-pair"></b>${icon('settings',16)}
        </button>
        <button type="button" class="fx-source" aria-expanded="false" aria-controls="fx-more" aria-label="Data source, methods and downloads">${icon('info',18)}<span>${state}</span></button>
      </div>
      <p class="fx-count"><b class="tone" id="fx-hit"></b> <span>lost over</span> <b id="fx-level"></b></p>
    </div>
    <div class="fx-scene"><svg width="100%" height="100%" aria-hidden="true"></svg></div>
    <svg class="fx-ties" aria-hidden="true" width="100%" height="100%"><path/><path/><path/></svg>
    <span class="fx-when fx-pin" data-fixed="1" aria-hidden="true"></span>
    <div class="fx-marks">${[1,0,2].map(k=>`<button type="button" class="fx-pin" data-fx="jump" value="${k}"></button>${k===1?'<button type="button" class="fx-knob fx-pin" role="slider" aria-orientation="vertical" aria-label="Loss limit" aria-valuemin="0.1"><i aria-hidden="true"></i><span>Limit</span><b id="fx-knob-value"></b></button>':''}`).join('')}</div>
    <div class="fx-bar">
      <div class="fx-periods" role="group" aria-label="Holding period, with each period's change for the shown end date">${periods.map(n=>`<button type="button" data-fx="steps" value="${n}"><i style="--tone:${tones[n]}"></i><span>${n}d</span><b class="tone"></b></button>`).join('')}</div>
    </div>
    <div class="fx-sheet" id="fx-setup" role="group" aria-label="Position" hidden>
      <div class="fx-field"><label for="fx-pair">Pair</label>
        <select id="fx-pair">${pairs.map(p=>`<option>${p}</option>`).join('')}</select>
        <div class="fx-switch" role="group" aria-label="Side">${list([[1,'Long'],[-1,'Short']],'side')}</div>
      </div>
      <div class="fx-field fx-amount"><label for="fx-units">Position in <span id="fx-base"></span></label>
        <div><input id="fx-units" type="number" inputmode="numeric" required min="1" max="100000000" step="1" value="${fx.units}">
        <button type="button" data-size="0.5" aria-label="Halve position">½</button><button type="button" data-size="2" aria-label="Double position">2×</button></div>
        <small id="fx-error" hidden>Enter 1 to 100,000,000 whole units.</small>
      </div>
      <div class="fx-field"><label for="fx-limit">Loss limit</label>
        <select id="fx-limit" aria-label="Loss of more than">${presets.map(p=>`<option value="${p}">${p}%</option>`).join('')}<option value="" hidden></option></select>
        <span class="fx-note" id="fx-count"></span>
      </div>
      <button type="button" class="fx-done">Done</button>
    </div>
    <div class="fx-sheet" id="fx-more" hidden>
      <div class="fx-next">
        <button type="button" data-action="review-file">${icon('journal',20)}<span>Review my trades</span>${icon('arrow',16)}</button>
        <button type="button" data-action="spread-review">${icon('chart',20)}<span>Check my broker spread</span>${icon('arrow',16)}</button>
        <button type="button" id="fx-save">${icon('export',20)}<span>Download CSV<small id="fx-file"></small></span>${icon('arrow',16)}</button>
      </div>
      <p class="fx-attribution">Free daily rates from the ${link}<span>${day(rows[0][0])} to ${day(last)} · ${state}</span></p>
      <details><summary>How this works</summary>
        <p>Each slot is one ECB publication day and each bar is one window, standing on its last day. Its height is the change over that window: the deck in the middle is zero, gains rise from it and losses hang below it. All four holding periods share one scale; the period you choose is drawn as bars and the other three as cords, and the cursor marks the same end date on all of them. Drag the limit handle on the left edge to move the loss limit: bars that hang through the sheet lost more than that, and the count describes this sample only. The line in the lip is the reference rate, with a bracket from the first to the last day of the shown window. Holidays and weekends may lengthen a window. TradingRail calculates cross rates from same-day euro references and compares overlapping windows. Long uses end minus start, short reverses it. Quote currency change equals that difference times base units. Percentages use the starting rate.</p>
        <p>These are historical reference values. Actual trading costs, execution prices and leverage are excluded. “Worst” selects the lowest observed change in this sample. Losses can exceed it.</p>
      </details>
    </div>
  </section>
  <section class="fx-below" aria-labelledby="fx-below-title"></section>`
  const q=s=>el.querySelector(s)
  const write=(id,value)=>{q('#fx-'+id).textContent=value}
  const board=q('.fx-stage'),units=q('#fx-units'),when=q('.fx-when'),knob=q('.fx-knob'),result=q('.fx-result')
  // Tab order runs top to bottom (Best, the limit, Worst, Latest); the
  // array keeps the order of indices: worst, best, latest.
  const jump=Array.from(el.querySelectorAll('[data-fx="jump"]')).sort((a,b)=>+a.value-+b.value)
  const sizes=Array.from(el.querySelectorAll('[data-size]'))
  const chips=Array.from(el.querySelectorAll('[data-fx="steps"]'))
  const limit=q('#fx-limit'),custom=limit.lastElementChild
  const pair=q('#fx-pair')
  const table=windowTable(q('.fx-below'))
  pair.value=fx.pair
  const targets={when,marks:jump,knob,head:q('.fx-head'),after:q('#fx-setup'),ties:Array.from(el.querySelectorAll('.fx-ties path')),bar:q('.fx-bar'),stamp:0}
  let span_=null,windows=[],indices=[],current=-1,ceiling=1
  // The headline, the tag and every period chip state the shown window:
  // the selection, or the window under a resting pointer.
  function show(i){
    const p=windows[i]
    if(!p)return
    const tone=polarity(p.pnl)
    write('pnl',signed(p.pnl))
    const pct=q('#fx-pct')
    pct.textContent=signed(p.change*100)+'%'
    pct.dataset.tone=tone.tone
    write('say',fx.steps+'-day change ')
    write('rates',rate(p.from)+' → '+rate(p.to))
    when.textContent=span(p.start,p.end)
    result.classList.toggle('loss',p.pnl<0)
    result.classList.toggle('gain',p.pnl>0)
    const slot=i+fx.steps
    for(const b of chips){
      const n=+b.value,v=span_.bySlot[n][slot],out=b.querySelector('b')
      out.textContent=Number.isFinite(v)?signed(v*100)+'%':'–'
      out.dataset.tone=Number.isFinite(v)?polarity(v).tone:'flat'
      b.setAttribute('aria-label',days(n)+', '+(Number.isFinite(v)?signed(v*100)+'%':'no window ending '+date(windows[i].end)))
    }
    targets.stamp++
  }
  function point(i){
    const p=windows[i]
    scene.clear()
    current=i
    fx.end=p.end
    show(i)
    jump.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===indices[k])))
    scene.point(i)
  }
  // A preview never changes the selection. It shows the window under the
  // pointer the way a finger shows it, and the selection comes back after.
  function preview(i){show(i===null?current:i)}
  // The reading the kit's chip shows under a finger, and the headline's
  // status, silenced while a finger moves so only the settled value is spoken.
  function read(){
    const p=windows[current]
    return p?{what:span(p.start,p.end)+' · '+days(fx.steps),value:signed(p.change*100)+'%',money:signed(p.pnl)+' '+fx.pair.slice(-3),sign:p.pnl}:null
  }
  const quiet=on=>result.setAttribute('aria-live',on?'off':'polite')
  const scene=referenceScene(q('.fx-scene'),lite,targets,{select:point,preview,read,quiet,hold(){},current:()=>current})
  // The limit changes the count and the colours. No window is recalculated.
  function count(){
    const size=windows.length,hits=windows.filter(p=>reached(p,fx.limit)).length,text=percent(fx.limit)
    const hit=q('#fx-hit')
    hit.textContent=hits+' of '+size
    hit.dataset.tone=hits?'loss':'flat'
    write('level',text)
    write('knob-value',text)
    write('count',hits+' of '+size+' windows lost more')
    const preset=presets.includes(fx.limit)
    custom.hidden=preset
    custom.value=preset?'':String(fx.limit)
    custom.textContent=preset?'':text
    limit.value=String(fx.limit)
    knob.setAttribute('aria-valuemax',String(ceiling))
    knob.setAttribute('aria-valuenow',String(fx.limit))
    knob.setAttribute('aria-valuetext',text+', '+hits+' of '+size+' windows lost more than '+text)
    table.limit(fx.limit)
    targets.stamp++
  }
  function update(){
    const valid=units.validity.valid
    q('#fx-error').hidden=valid
    board.classList.toggle('fx-invalid',!valid)
    q('#fx-save').disabled=!valid
    // The position reads what the field holds, even while it is invalid.
    const shownUnits=valid?unit(units.valueAsNumber):(units.value||'0')
    write('sum-pair',fx.pair)
    write('sum-side',fx.side===1?'Long':'Short')
    write('sum-units',shownUnits)
    q('.fx-position').setAttribute('aria-label','Position: '+fx.pair+', '+(fx.side===1?'long':'short')+' '+shownUnits+' '+fx.pair.slice(0,3)+'. Change pair, side, size and loss limit')
    if(!valid)return
    fx.units=units.valueAsNumber
    sizes[0].disabled=fx.units<2
    sizes[1].disabled=fx.units>50000000
    span_=horizons(rows,fx.pair,fx.units,fx.side)
    windows=span_.all[fx.steps]
    const size=windows.length
    indices=[windows.reduce((j,p,i)=>p.pnl<windows[j].pnl?i:j,0),windows.reduce((j,p,i)=>p.pnl>windows[j].pnl?i:j,0),size-1]
    write('base',fx.pair.slice(0,3))
    write('quote',fx.pair.slice(-3))
    write('file',fx.pair+' · '+unit(fx.units)+' units')
    for(const b of el.querySelectorAll('[data-fx=steps],[data-fx=side]'))b.setAttribute('aria-pressed',String(+b.value===fx[b.dataset.fx]))
    // Two marks on one window share a chip.
    for(const [j,b] of jump.entries()){
      const p=windows[indices[j]],first=indices.indexOf(indices[j])
      b.hidden=first!==j
      b.innerHTML='<span>'+marks.filter((title,k)=>indices[k]===indices[j]).join(' · ')+'</span><b class="tone" data-tone="'+polarity(p.pnl).tone+'">'+signed(p.pnl)+'</b>'
      b.setAttribute('aria-label',marks.filter((title,k)=>indices[k]===indices[j]).join(' and ')+' window, '+span(p.start,p.end)+', '+signed(p.pnl)+' '+fx.pair.slice(-3))
    }
    // The limit reaches as deep as the deepest loss of any period.
    ceiling=Math.max(.1,Math.floor(span_.deepest*1000+1e-9)/10)
    fx.limit=Math.min(fx.limit,ceiling)
    // The rate on every publication day, read back from the windows themselves.
    const rates=dates.map((d,j)=>j<size?windows[j].from:windows[j-fx.steps].to)
    table.set(windows,{quote:fx.pair.slice(-3),limit:fx.limit,span})
    count()
    scene.set({values:windows.map(p=>p.change),steps:fx.steps,dates,rates,low:Math.min(...rates),high:Math.max(...rates),
      lo:span_.lo,hi:span_.hi,limit:fx.limit/100,indices,
      lanes:periods.filter(n=>n!==fx.steps).map(n=>({steps:n,values:span_.bySlot[n],tone:tones[n]}))})
    // The tag keeps the width of its longest date for this dataset, read
    // once here so a scrub never measures it.
    const longest=windows.reduce((a,p)=>{const t=span(p.start,p.end);return t.length>a.length?t:a},'')
    when.style.minWidth=''
    when.textContent=longest
    when.style.minWidth=Math.ceil(when.getBoundingClientRect().width)+'px'
    // The same end date in the new period, or the nearest window to it.
    // A first visit opens on the latest window.
    let keep=fx.end?windows.findIndex(p=>p.end>=fx.end):-1
    if(keep<0)keep=size-1
    current=-1
    point(keep)
  }
  function setLimit(value){
    const next=Math.round(Math.max(.1,Math.min(ceiling,value))*10)/10
    if(next===fx.limit)return
    fx.limit=next
    count()
    scene.limit(next/100)
  }
  // The handle: drag it, or step it with the arrow keys.
  let slip=0
  knob.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0)return
    event.preventDefault()
    try{knob.setPointerCapture(event.pointerId)}catch{}
    slip=scene.reach(event.clientY)-fx.limit
    scene.grip(true)
    board.classList.add('fx-holding')
  }
  knob.onpointermove=event=>{if(knob.hasPointerCapture(event.pointerId))setLimit(scene.reach(event.clientY)-slip)}
  knob.onpointerup=knob.onpointercancel=()=>{scene.grip(false);board.classList.remove('fx-holding')}
  knob.onkeydown=event=>{
    const move={ArrowDown:.1,ArrowLeft:-.1,ArrowUp:-.1,ArrowRight:.1,PageDown:.5,PageUp:-.5}[event.key]
    if(move)setLimit(fx.limit+move)
    else if(event.key==='Home')setLimit(.1)
    else if(event.key==='End')setLimit(ceiling)
    else return
    event.preventDefault()
  }
  limit.onchange=()=>{if(limit.value)setLimit(+limit.value)}
  // Sheets: one open at a time, Escape, Done or an outside press closes, focus returns.
  const sheets=[[q('.fx-position'),q('#fx-setup')],[q('.fx-source'),q('#fx-more')]]
  function sheet(index,focus){
    sheets.forEach(([button,panel],k)=>{
      const open=k===index
      if(!open&&!panel.hidden&&focus&&panel.contains(document.activeElement))button.focus({preventScroll:true})
      panel.hidden=!open
      button.setAttribute('aria-expanded',String(open))
    })
    board.classList.toggle('fx-open',index>=0)
    if(index>=0&&focus)sheets[index][1].querySelector('select,input,button,a')?.focus({preventScroll:true})
  }
  sheets.forEach(([button,panel],k)=>{button.onclick=()=>sheet(panel.hidden?k:-1,true)})
  q('.fx-done').onclick=()=>sheet(-1,true)
  const outside=event=>{
    if(sheets.every(([button,panel])=>panel.hidden||panel.contains(event.target)||button.contains(event.target)))return
    sheet(-1,false)
  }
  const keys=event=>{
    if(event.key!=='Escape'||sheets.every(([,panel])=>panel.hidden))return
    event.stopPropagation()
    sheet(-1,true)
  }
  document.addEventListener('pointerdown',outside,true)
  board.addEventListener('keydown',keys)
  // A dialog opened from the source sheet returns focus to the source
  // button: focus moves there before the sheet hides its own button.
  q('#fx-more').addEventListener('click',event=>{if(event.target.closest('[data-action]'))sheet(-1,true)})
  units.oninput=update
  pair.onchange=()=>{fx.pair=pair.value;update()}
  sizes.forEach(b=>b.onclick=()=>{units.value=String(Math.floor(fx.units*Number(b.dataset.size)));update();if(b.disabled)units.focus({preventScroll:true})})
  jump.forEach((b,i)=>b.onclick=()=>point(indices[i]))
  for(const b of el.querySelectorAll('[data-fx=steps],[data-fx=side]'))b.onclick=()=>{if(+b.value!==fx[b.dataset.fx]){fx[b.dataset.fx]=+b.value;update()}}
  q('#fx-save').onclick=()=>{
    const csv=['source,pair,side,base_units,intervals,start,end,start_rate,end_rate,change_percent,change_in_'+fx.pair.slice(-3)+',loss_threshold_pct,reached',
      ...windows.map(p=>['ECB (TradingRail calculations)',fx.pair,fx.side===1?'long':'short',fx.units,fx.steps,p.start,p.end,p.from,p.to,(p.change*100).toFixed(6),p.pnl.toFixed(4),fx.limit,reached(p,fx.limit)?'yes':'no'].join(','))]
    save('tradingrail-'+fx.pair.replace('/','')+'-'+last+'.csv',csv.join('\r\n'),'text/csv')
  }
  update()
  return ()=>{
    document.removeEventListener('pointerdown',outside,true)
    table.release()
    scene.destroy()
  }
}
