import { exposures } from '../lib/reference.js'
import { referenceScene } from './reference-scene.js'
import { icon } from './ui.js'

const pairs=['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR']
const options={pair:pairs[0],units:10000,side:1,steps:5,limit:1,end:''}
const date=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const day=d=>date(d)+' '+d.slice(0,4)
const signed=(n,dp=2)=>n.toLocaleString('en-US',{signDisplay:'exceptZero',minimumFractionDigits:dp,maximumFractionDigits:dp})
const source='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'
const link=`<a href="${source}" target="_blank" rel="noopener noreferrer">European Central Bank ${icon('arrow',14)}</a>`
const list=(items,name)=>items.map(([value,title])=>`<button data-fx="${name}" value="${value}">${title}</button>`).join('')
const marks=['Worst','Best','Latest']

export function mountMarket(el,lite,save){
  const data=document.querySelector('#ecb-fixings')
  if(!(data instanceof HTMLTemplateElement))throw Error('Missing ECB observations')
  const rows=JSON.parse(data.content.textContent)
  const last=rows.at(-1)[0]
  const age=(Date.now()-Date.parse(last))/86400000
  const state=age>5?'ECB older snapshot':data.dataset.mode==='feed'?'ECB reference':'ECB snapshot'
  const unit=n=>n.toLocaleString('en-US')
  const fx=options
  function rate(n){return n.toFixed(fx.pair.endsWith('JPY')?3:5)}
  el.innerHTML=`<section class="fx-stage${lite?' fx-plain':''}">
    <div class="fx-scene" aria-hidden="true"><svg width="100%" height="100%"></svg></div>
    <div class="fx-result" role="status" aria-atomic="true">
      <p class="fx-figure"><strong id="fx-pnl"></strong><b id="fx-quote"></b></p>
      <p class="fx-line"><b id="fx-pct"></b><span id="fx-period"></span><span class="fx-rates"><span id="fx-from"></span>${icon('arrow',14)}<span id="fx-to"></span></span></p>
    </div>
    <span class="fx-tag fx-pin" aria-hidden="true"></span>
    <div class="fx-marks">${marks.map((title,k)=>`<button class="fx-pin" data-fx="jump" value="${k}"></button>`).join('')}</div>
    <label class="fx-risk fx-pin"><span>Loss</span>
      <select id="fx-limit" aria-label="Loss of at least"><option value="0.5">0.5%</option><option value="1">1%</option><option value="2">2%</option></select>
      <b id="fx-hit" aria-live="polite"></b>
    </label>
    <div class="fx-bar">
      <button class="fx-summary" aria-expanded="false" aria-controls="fx-setup" aria-label="Change pair, side and position size">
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
    </div>
    <div class="fx-sheet" id="fx-more" hidden>
      <div class="fx-next">
        <button data-action="review-file">${icon('journal',20)}<span>Review my trades</span>${icon('arrow',16)}</button>
        <button data-action="spread-review">${icon('chart',20)}<span>Check my broker spread</span>${icon('arrow',16)}</button>
        <button id="fx-save">${icon('export',20)}<span>Download CSV<small id="fx-count"></small></span>${icon('arrow',16)}</button>
      </div>
      <p class="fx-attribution">Free daily rates from the ${link}<span>${day(rows[0][0])} to ${day(last)}</span></p>
      <details><summary>How this works</summary>
        <p>Each block spans the selected number of ECB publication intervals. Its height is the change over that window on one linear scale, and the top edge of the plinth is zero. The cord marks the selected loss level when it falls within the scale. Counts describe this sample only. Holidays and weekends may lengthen a window. TradingRail calculates cross rates from same-day euro references and compares overlapping windows. Long uses end minus start, short reverses it. Quote currency change equals that difference times base units. Percentages use the starting rate.</p>
        <p>These are historical reference values. Actual trading costs, execution prices and leverage are excluded. “Worst” selects the lowest observed change in this sample. Losses can exceed it.</p>
      </details>
    </div>
  </section>`
  const q=s=>el.querySelector(s)
  const write=(id,value)=>{q('#fx-'+id).textContent=value}
  const board=q('.fx-stage'),units=q('#fx-units'),time=q('#fx-time'),tag=q('.fx-tag')
  const jump=Array.from(el.querySelectorAll('[data-fx="jump"]'))
  const sizes=Array.from(el.querySelectorAll('[data-size]'))
  const arrows=Array.from(el.querySelectorAll('.fx-scrub button'))
  const limit=q('#fx-limit')
  limit.value=String(fx.limit)
  limit.onchange=()=>{fx.limit=+limit.value;update()}
  const pair=q('#fx-pair')
  pair.value=fx.pair
  let periods,indices,current=-1
  function point(i){
    const p=periods[i]
    current=i
    fx.end=p.end
    time.value=String(i)
    time.style.setProperty('--pct',100*i/(periods.length-1)+'%')
    time.setAttribute('aria-valuetext',day(p.start)+' to '+day(p.end)+', '+signed(p.pnl)+' '+fx.pair.slice(-3))
    arrows[0].disabled=i===0
    arrows[1].disabled=i===periods.length-1
    scene.point(i)
    write('pnl',signed(p.pnl))
    write('pct',signed(p.change*100)+'%')
    q('#fx-period').innerHTML='<span>'+date(p.start)+'</span>'+icon('arrow',14)+'<span>'+date(p.end)+'</span>'
    write('from',rate(p.from))
    write('to',rate(p.to))
    q('.fx-result').classList.toggle('loss',p.pnl<0)
    jump.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===indices[k])))
  }
  // A preview never changes the selection. It only names the window under the pointer.
  function preview(i){
    if(i===null||i===current){tag.textContent='';tag.classList.remove('on');return}
    const p=periods[i]
    tag.innerHTML='<b>'+signed(p.pnl)+'</b><span>'+date(p.end)+'</span>'
    tag.classList.toggle('below',p.change<0)
    tag.classList.add('on')
  }
  const scene=referenceScene(q('.fx-scene'),lite,{tag,marks:jump,cord:q('.fx-risk')},{select:point,preview})
  const reached=p=>p.change*100<=-fx.limit+1e-10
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
    const hits=periods.filter(reached).length
    write('hit',hits+' of '+size)
    q('#fx-hit').setAttribute('aria-label',hits+' of '+size+' windows')
    write('base',fx.pair.slice(0,3))
    write('quote',fx.pair.slice(-3))
    write('sum-pair',fx.pair)
    write('sum-side',fx.side===1?'Long':'Short')
    q('#fx-sum-units').innerHTML='<span>'+unit(fx.units)+'</span><span>'+fx.pair.slice(0,3)+'</span>'
    write('count',fx.pair+' · '+unit(fx.units)+' units')
    for(const b of el.querySelectorAll('[data-fx]:not([data-fx="jump"])'))b.setAttribute('aria-pressed',String(+b.value===fx[b.dataset.fx]))
    for(const [j,b] of jump.entries()){
      const result=periods[indices[j]]
      b.innerHTML='<span>'+marks[j]+'</span><b>'+signed(result.pnl)+'</b>'
      b.classList.toggle('below',result.change<0)
    }
    const extreme=Math.max(...periods.map(p=>Math.abs(p.change)))
    scene.set({values:periods.map(p=>p.change),reached:periods.map(reached),level:Math.max(.001,Math.ceil(extreme*500)/500),limit:fx.limit/100,indices,units:fx.units})
    const keep=periods.findIndex(p=>p.end===fx.end)
    current=-1
    point(keep<0?size-1:keep)
  }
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
  update()
  return ()=>{
    document.removeEventListener('pointerdown',outside,true)
    scene.destroy()
  }
}
