import { exposures } from '../lib/reference.js'
import { referenceScene } from './reference-scene.js'
import { icon } from './ui.js'

const pairs=['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR']
const options={pair:pairs[0],units:10000,side:1,steps:5,limit:1,end:''}
const date=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const day=d=>date(d)+' '+d.slice(0,4)
const signed=(n,dp=2)=>n.toLocaleString('en-US',{signDisplay:'exceptZero',minimumFractionDigits:dp,maximumFractionDigits:dp})
const percent=n=>Number(n.toFixed(1))+'%'
const source='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'
const link=`<a href="${source}" target="_blank" rel="noopener noreferrer">European Central Bank ${icon('arrow',14)}</a>`
const list=(items,name)=>items.map(([value,title])=>`<button data-fx="${name}" value="${value}">${title}</button>`).join('')
const marks=['Worst','Best','Latest'],presets=[.5,1,2]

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
    <div class="fx-scene"><svg width="100%" height="100%" aria-hidden="true"></svg></div>
    <svg class="fx-ties" aria-hidden="true" width="100%" height="100%"><path/><path/><path/></svg>
    <div class="fx-result" role="status" aria-atomic="true">
      <p class="fx-figure"><strong id="fx-pnl">0.00</strong><b id="fx-quote"></b></p>
      <p class="fx-line"><b id="fx-pct">0%</b><span class="fx-say" id="fx-say"></span></p>
    </div>
    <span class="fx-tag fx-pin" aria-hidden="true"></span>
    <span class="fx-now fx-pin" aria-hidden="true"></span>
    <div class="fx-marks">${marks.map((title,k)=>`<button class="fx-pin" data-fx="jump" value="${k}"></button>`).join('')}</div>
    <div class="fx-risk fx-pin" aria-hidden="true"><b id="fx-hit"></b><span>lost <i id="fx-level"></i> or more</span></div>
    <button class="fx-knob fx-pin" role="slider" aria-orientation="vertical" aria-label="Loss limit" aria-valuemin="0.1"><i></i></button>
    <div class="fx-marks"></div>
    <span class="fx-rates fx-pin" aria-hidden="true"><span id="fx-start"></span><b id="fx-from"></b>${icon('arrow',14)}<span id="fx-end"></span><b id="fx-to"></b></span>
    <div class="fx-bar">
      <button class="fx-summary" aria-expanded="false" aria-controls="fx-setup" aria-label="Change pair, side, position size and loss limit">
        <b id="fx-sum-pair"></b><span id="fx-sum-side"></span><span id="fx-sum-units"></span>${icon('settings',16)}
      </button>
      <div class="fx-switch" aria-label="ECB publication intervals" role="group">${list([1,5,10,20].map(n=>[n,n+'d']),'steps')}</div>
      <div class="fx-scrub"><button aria-label="Earlier period">${icon('left')}</button><input id="fx-time" type="range" min="0" step="1" aria-label="Period ending"><button aria-label="Later period">${icon('right')}</button></div>
    </div>
    <button class="fx-source" aria-expanded="false" aria-controls="fx-more" aria-label="Data source, methods and downloads">${icon('info',17)}<span>${state}</span><span>${day(last)}</span></button>
    <div class="fx-sheet" id="fx-setup" role="group" aria-label="Position" hidden>
      <div class="fx-field"><label for="fx-pair">Pair</label>
        <select id="fx-pair">${pairs.map(p=>`<option>${p}</option>`).join('')}</select>
        <div class="fx-switch" role="group" aria-label="Side">${list([[1,'Long'],[-1,'Short']],'side')}</div>
      </div>
      <div class="fx-field fx-amount"><label for="fx-units">Position in <span id="fx-base"></span></label>
        <div><input id="fx-units" type="number" inputmode="numeric" required min="1" max="100000000" step="1" value="${fx.units}">
        <button data-size="0.5" aria-label="Halve position">½</button><button data-size="2" aria-label="Double position">2×</button></div>
        <small id="fx-error" hidden>Enter 1 to 100,000,000 whole units.</small>
      </div>
      <div class="fx-field"><label for="fx-limit">Loss limit</label>
        <select id="fx-limit" aria-label="Loss of at least">${presets.map(p=>`<option value="${p}">${p}%</option>`).join('')}<option value="" hidden></option></select>
        <span class="fx-note" id="fx-count"></span>
      </div>
    </div>
    <div class="fx-sheet" id="fx-more" hidden>
      <div class="fx-next">
        <button data-action="review-file">${icon('journal',20)}<span>Review my trades</span>${icon('arrow',16)}</button>
        <button data-action="spread-review">${icon('chart',20)}<span>Check my broker spread</span>${icon('arrow',16)}</button>
        <button id="fx-save">${icon('export',20)}<span>Download CSV<small id="fx-file"></small></span>${icon('arrow',16)}</button>
      </div>
      <p class="fx-attribution">Free daily rates from the ${link}<span>${day(rows[0][0])} to ${day(last)}</span></p>
      <details><summary>How this works</summary>
        <p>Each slot is one ECB publication day and each block is one window, standing on its last day. Its height is the change over that window on one linear scale, and the top of the plinth is zero. Drag the handle on the left to move the loss limit: blocks that hang through the sheet lost at least that much, and the count describes this sample only. The line on the lip is the reference rate, with a bracket from the first to the last day of the selected window. Holidays and weekends may lengthen a window. TradingRail calculates cross rates from same-day euro references and compares overlapping windows. Long uses end minus start, short reverses it. Quote currency change equals that difference times base units. Percentages use the starting rate.</p>
        <p>These are historical reference values. Actual trading costs, execution prices and leverage are excluded. “Worst” selects the lowest observed change in this sample. Losses can exceed it.</p>
      </details>
    </div>
  </section>`
  const q=s=>el.querySelector(s)
  const write=(id,value)=>{q('#fx-'+id).textContent=value}
  const board=q('.fx-stage'),units=q('#fx-units'),time=q('#fx-time'),tag=q('.fx-tag'),tagNow=q('.fx-now'),knob=q('.fx-knob'),risk=q('.fx-risk')
  const jump=Array.from(el.querySelectorAll('[data-fx="jump"]'))
  const sizes=Array.from(el.querySelectorAll('[data-size]'))
  const arrows=Array.from(el.querySelectorAll('.fx-scrub button'))
  const limit=q('#fx-limit'),custom=limit.lastElementChild
  const pair=q('#fx-pair')
  pair.value=fx.pair
  const targets={tag,now:tagNow,marks:jump,risk,knob,rates:q('.fx-rates'),ties:Array.from(el.querySelectorAll('.fx-ties path')),line:q('#fx-pct'),figure:q('.fx-figure'),result:q('.fx-result'),bar:q('.fx-bar'),stamp:0}
  let periods,indices,current=-1,level=.01,ceiling=1
  function point(i){
    const p=periods[i]
    current=i
    fx.end=p.end
    time.value=String(i)
    time.style.setProperty('--pct',100*i/(periods.length-1)+'%')
    time.setAttribute('aria-valuetext',day(p.start)+' to '+day(p.end)+', '+signed(p.pnl)+' '+fx.pair.slice(-3))
    arrows[0].disabled=i===0
    arrows[1].disabled=i===periods.length-1
    write('pnl',signed(p.pnl))
    write('pct',signed(p.change*100)+'%')
    write('say',date(p.start)+' to '+date(p.end)+', '+rate(p.from)+' to '+rate(p.to))
    write('start',date(p.start))
    write('end',date(p.end))
    write('from',rate(p.from))
    write('to',rate(p.to))
    tagNow.textContent=signed(p.pnl)
    const result=q('.fx-result')
    result.classList.toggle('loss',p.pnl<0)
    result.classList.toggle('gain',p.pnl>0)
    jump.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===indices[k])))
    targets.stamp++
    scene.point(i)
  }
  // A preview never changes the selection. It only names the window under the pointer.
  function preview(i){
    if(i===null||i===current){tag.textContent='';targets.stamp++;return}
    const p=periods[i]
    tag.innerHTML='<b>'+signed(p.pnl)+'</b><span>'+date(p.end)+'</span>'
    targets.stamp++
  }
  // The reading the kit's chip shows under a finger, and the headline's
  // status, silenced while a finger moves so only the settled value is spoken.
  function read(){
    const p=periods?.[current]
    return p?{what:date(p.start)+' – '+date(p.end),value:signed(p.change*100)+'%',money:signed(p.pnl)+' '+fx.pair.slice(-3),sign:p.pnl}:null
  }
  const quiet=on=>targets.result.setAttribute('aria-live',on?'off':'polite')
  const scene=referenceScene(q('.fx-scene'),lite,targets,{select:point,preview,read,quiet,current:()=>current})
  const reached=p=>p.change*100<=-fx.limit+1e-10
  // The limit changes the count and the colours. No window is recalculated.
  function count(){
    const size=periods.length,hits=periods.filter(reached).length,text=percent(fx.limit)
    write('hit',hits+' of '+size)
    write('level',text)
    write('count',hits+' of '+size+' windows')
    const preset=presets.includes(fx.limit)
    custom.hidden=preset
    custom.value=preset?'':String(fx.limit)
    custom.textContent=preset?'':text
    limit.value=String(fx.limit)
    knob.setAttribute('aria-valuemax',String(ceiling))
    knob.setAttribute('aria-valuenow',String(fx.limit))
    knob.setAttribute('aria-valuetext',text+', '+hits+' of '+size+' windows lost '+text+' or more')
    targets.stamp++
  }
  function update(){
    const valid=units.validity.valid
    q('#fx-error').hidden=valid
    board.classList.toggle('fx-invalid',!valid)
    q('#fx-save').disabled=!valid
    if(!valid)return
    fx.units=units.valueAsNumber
    sizes[0].disabled=fx.units<2
    sizes[1].disabled=fx.units>50000000
    periods=exposures(rows,fx.pair,fx.units,fx.steps,fx.side)
    const size=periods.length
    indices=[periods.reduce((j,p,i)=>p.pnl<periods[j].pnl?i:j,0),periods.reduce((j,p,i)=>p.pnl>periods[j].pnl?i:j,0),size-1]
    time.max=String(size-1)
    write('base',fx.pair.slice(0,3))
    write('quote',fx.pair.slice(-3))
    write('sum-pair',fx.pair)
    write('sum-side',fx.side===1?'Long':'Short')
    q('#fx-sum-units').innerHTML='<span>'+unit(fx.units)+'</span><span>'+fx.pair.slice(0,3)+'</span>'
    write('file',fx.pair+' · '+unit(fx.units)+' units')
    for(const b of el.querySelectorAll('[data-fx]:not([data-fx="jump"])'))b.setAttribute('aria-pressed',String(+b.value===fx[b.dataset.fx]))
    // Tab order follows the eye: chips above the plinth, the limit handle,
    // then the chips below it, each row left to right.
    const gain=k=>periods[indices[k]].pnl>=0,order=[0,1,2].sort((a,b)=>indices[a]-indices[b])
    const [above,below]=el.querySelectorAll('.fx-marks')
    above.replaceChildren(...order.filter(gain).map(k=>jump[k]))
    below.replaceChildren(...order.filter(k=>!gain(k)).map(k=>jump[k]))
    // Two marks on one window share a chip.
    for(const [j,b] of jump.entries()){
      const result=periods[indices[j]],first=indices.indexOf(indices[j])
      b.hidden=first!==j
      b.innerHTML='<span>'+marks.filter((title,k)=>indices[k]===indices[j]).join(' · ')+'</span><b>'+signed(result.pnl)+'</b>'
    }
    const extreme=Math.max(...periods.map(p=>Math.abs(p.change)))
    level=Math.max(.001,Math.ceil(extreme*500)/500)
    ceiling=Math.max(.1,Math.floor(level*1000+1e-9)/10)
    // The rate on every publication day, read back from the windows themselves.
    const rates=dates.map((d,j)=>j<size?periods[j].from:periods[j-fx.steps].to)
    count()
    scene.set({values:periods.map(p=>p.change),level,limit:fx.limit/100,indices,units:fx.units,steps:fx.steps,rates,dates,low:Math.min(...rates),high:Math.max(...rates),tick:.005})
    const keep=periods.findIndex(p=>p.end===fx.end)
    current=-1
    point(keep<0?size-1:keep)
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
  for(const grip of [knob,risk]){
    grip.onpointerdown=event=>{
      if(!event.isPrimary||event.button>0)return
      event.preventDefault()
      try{grip.setPointerCapture(event.pointerId)}catch{}
      slip=scene.reach(event.clientY)-Math.min(fx.limit/100,level)/level
      scene.grip(true)
      board.classList.add('fx-holding')
    }
    grip.onpointermove=event=>{if(grip.hasPointerCapture(event.pointerId))setLimit((scene.reach(event.clientY)-slip)*level*100)}
    grip.onpointerup=grip.onpointercancel=()=>{scene.grip(false);board.classList.remove('fx-holding')}
  }
  knob.onkeydown=event=>{
    const move={ArrowDown:.1,ArrowRight:.1,ArrowUp:-.1,ArrowLeft:-.1,PageDown:.5,PageUp:-.5}[event.key]
    if(move)setLimit(fx.limit+move)
    else if(event.key==='Home')setLimit(.1)
    else if(event.key==='End')setLimit(ceiling)
    else return
    event.preventDefault()
  }
  limit.onchange=()=>{if(limit.value){fx.limit=+limit.value;count();scene.limit(fx.limit/100)}}
  // Sheets: one open at a time, Escape or an outside press closes, focus returns.
  const sheets=[[q('.fx-summary'),q('#fx-setup')],[q('.fx-source'),q('#fx-more')]]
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
  q('#fx-more').addEventListener('click',event=>{if(event.target.closest('[data-action]'))sheet(-1,false)})
  units.oninput=update
  pair.onchange=()=>{fx.pair=pair.value;update()}
  time.oninput=()=>{scene.clear();point(+time.value)}
  arrows.forEach((b,i)=>b.onclick=()=>{scene.clear();point(+time.value+(i?1:-1));if(b.disabled)time.focus({preventScroll:true})})
  sizes.forEach(b=>b.onclick=()=>{units.value=String(Math.floor(fx.units*Number(b.dataset.size)));update();if(b.disabled)units.focus({preventScroll:true})})
  jump.forEach((b,i)=>b.onclick=()=>{scene.clear();point(indices[i])})
  for(const b of el.querySelectorAll('[data-fx=steps],[data-fx=side]'))b.onclick=()=>{fx[b.dataset.fx]=+b.value;update()}
  q('#fx-save').onclick=()=>{
    const csv=['source,pair,side,base_units,intervals,start,end,start_rate,end_rate,change_percent,change_in_'+fx.pair.slice(-3)+',loss_threshold_pct,reached',
      ...periods.map(p=>['ECB (TradingRail calculations)',fx.pair,fx.side===1?'long':'short',fx.units,fx.steps,p.start,p.end,p.from,p.to,(p.change*100).toFixed(6),p.pnl.toFixed(4),fx.limit,reached(p)?'yes':'no'].join(','))]
    save('tradingrail-'+fx.pair.replace('/','')+'-'+last+'.csv',csv.join('\r\n'),'text/csv')
  }
  // The bar reads in a different order on a phone (scrubber, intervals,
  // summary, with the source at the end of the summary row) than wider (the
  // source opens the bottom row, then summary, intervals, scrubber). Its DOM
  // follows, so Tab moves the way the eye does.
  const narrow=matchMedia('(max-width:699px)')
  function arrange(){
    const bar=targets.bar,parts=[q('.fx-summary'),q('.fx-bar>.fx-switch'),q('.fx-scrub')]
    bar.append(...(narrow.matches?parts.reverse():parts))
    if(narrow.matches)bar.after(q('.fx-source'))
    else bar.before(q('.fx-source'))
  }
  arrange()
  narrow.addEventListener('change',arrange)
  update()
  return ()=>{
    narrow.removeEventListener('change',arrange)
    document.removeEventListener('pointerdown',outside,true)
    scene.destroy()
  }
}
