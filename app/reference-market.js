import { scrub } from './scrub.js'
import { holdingPath } from './pathlet.js'
import { distribution } from './distribution.js'
import { comparePairs } from './compare.js'
import { landscape } from './surface.js'
import { horizons } from './horizons.js'
import { flags } from './currency.js'
import { exposures } from '../lib/reference.js'
import { referenceScene } from './reference-scene.js'
import { icon } from './ui.js'

const intervals=[1,5,10,20]
let preferredFlat
const presets=[1000,10000,50000,100000]
const pairs=['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR']
const options={pair:pairs[0],units:10000,side:1,steps:5,limit:1,end:''}
const date=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const day=d=>date(d)+' '+d.slice(0,4)
const signed=(n,dp=2)=>n.toLocaleString('en-US',{signDisplay:'exceptZero',minimumFractionDigits:dp,maximumFractionDigits:dp})
const source='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'
const link=`<a href="${source}" target="_blank" rel="noopener noreferrer">European Central Bank ${icon('arrow',14)}</a>`
const list=(items,name)=>items.map(([value,title])=>`<button data-fx="${name}" value="${value}">${name==='side'?icon(+value===1?'trend':'drop',17):''}${title}</button>`).join('')

export function mountMarket(el,lite,save){
  const data=document.querySelector('#ecb-fixings')
  if(!(data instanceof HTMLTemplateElement))throw Error('Missing ECB observations')
  const rows=JSON.parse(data.content.textContent)
  const last=rows.at(-1)[0]
  const age=(Date.now()-Date.parse(last))/86400000
  const state=age>5?'ECB · Older snapshot':data.dataset.mode==='feed'?'ECB reference':'ECB snapshot'
  const unit=n=>n.toLocaleString('en-US')
  const fx=options
  function rate(n){return n.toFixed(fx.pair.endsWith('JPY')?3:5)}
  el.innerHTML=`<section class="panel fx-board">
    <div class="fx-config">
      <div class="fx-source">${icon('calendar',16)} ${state} · ${day(last)}</div>
      <div class="fx-market"><div class="pair-picker"><span class="pair-flags"></span><select id="fx-pair" aria-label="Currency pair">${pairs.map(p=>`<option>${p}</option>`).join('')}</select>${icon('down',18)}
        <button id="fx-compare" title="Compare pairs" aria-label="Compare pairs">${icon('stack',18)}<span>Compare</span></button></div>
      <div class="fx-switch">${list([[1,'Long'],[-1,'Short']],'side')}</div></div>
      <div class="fx-amount"><label for="fx-units">Position in <span id="fx-base"></span></label>
        <label class="lot-picker"><span>Size · <b></b></span>${icon('down',14)}
          <select id="phone-lot" aria-label="Position size presets">
            <option disabled value="">Select position size</option>
            ${presets.map(n=>'<option value="'+n+'">'+unit(n)+'</option>').join('')}
          </select>
        </label>
        <div><input id="fx-units" aria-describedby="fx-error" type="number" inputmode="numeric" required min="1" max="100000000" step="1" value="${fx.units}">
        <button data-size="0.5" aria-label="Halve position">½</button><button data-size="2" aria-label="Double position">2×</button></div>
        <nav class="fx-lots" aria-label="Quick position size">${presets.map(n=>`<button value="${n}">${n/1000}k</button>`).join('')}</nav>
        <small id="fx-error" role="alert" hidden>Enter 1 to 100,000,000 whole units.</small>
      </div>
      <div class="fx-result" role="status" aria-atomic="true">
        <span>Position change · <b id="fx-quote"></b></span>
        <strong id="fx-pnl"></strong>
        <div><b id="fx-pct"></b> <span id="fx-period"></span></div>
        <div class="fx-path"></div>
      </div>
      <div class="fx-rates"><span>Start <b id="fx-from"></b></span>${icon('arrow',16)}<span>End <b id="fx-to"></b></span></div>
    </div>
    <dialog id="fx-theatre" aria-label="Expanded exposure chart"></dialog>
    <div class="fx-interact" role="group" aria-label="Rolling exposure">
      <div class="screen-readout"><b id="fx-detail"></b><span id="fx-value"></span></div>
      <div class="fx-head"><h2>Rolling exposure</h2><div class="fx-switch" aria-label="ECB publication intervals" role="group">${list(intervals.map(n=>[n,n+(n===1?' interval':' intervals')+'<b></b>']),'steps')}</div></div>
      <div class="loss-tour"><label>Loss ≥ <select id="tour-limit" aria-label="Loss threshold"><option value="0.5">0.5%</option><option value="1">1%</option><option value="2">2%</option></select></label>
        <button id="tour-next"><span></span>${icon('right',15)}</button></div>
      <div class="fx-subline"><span id="fx-sample"></span><button type="button" class="ridge-key" title="Show every holding period from 1 to 20 intervals" aria-pressed="false">All 20</button><button id="fx-pin" aria-pressed="false" aria-label="Pin this window for comparison" title="Pin this window for comparison">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 3h12v3h-2l-3 7 2 4H6l2-4 3-7H9zM12 17v6"/></svg>Pin</button>
      <button id="fx-chart-mode" title="Switch chart view"></button><div class="fx-depth">
        <button id="orbit" aria-pressed="false" title="Rotate by dragging the chart or using arrow keys">${icon('reset',15)}Rotate</button>
        <button id="home-view" hidden>Reset</button>
      </div><button id="fx-focus" title="Expand chart" aria-label="Expand chart">
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/></svg></button></div>
      <div class="fx-scene" role="slider" tabindex="0" aria-label="Inspect a window ending on" aria-valuemin="0"><svg width="100%" height="100%"></svg><i></i><span class="fx-tag"></span></div>
      <div class="fx-axis"></div>
      <div class="fx-pinned" hidden><button id="fx-recall"></button><span id="fx-diff"></span><button id="fx-unpin" aria-label="Clear pinned date">${icon('close',16)}</button></div>
      <div class="fx-scrub"><button id="fx-play" aria-label="Play exposure history" title="Play exposure history">${icon('play',18)}</button><button aria-label="Earlier period">${icon('left')}</button><div class="return-strip"><div aria-hidden="true"></div><input id="fx-time" type="range" min="0" step="1" aria-label="Period ending"></div><button aria-label="Later period">${icon('right')}</button></div>
      <div class="fx-jump">${list([['worst','Worst'],['best','Best'],['latest','Latest']],'jump')}</div>
    </div>
  </section>
  <div class="fx-lower"><div id="loss-panel"></div><div class="fx-next">
    <button data-action="review-file">${icon('journal',26)}<span><b>Review my trades</b><small>Positions CSV or MT5 report</small></span>${icon('arrow')}</button>
    <button data-action="spread-review">${icon('chart',26)}<span><b>Check broker spreads</b><small>MT5 ticks · Local analysis</small></span>${icon('arrow')}</button>
    <button id="fx-save" aria-label="Export full breakdown as CSV">${icon('export',17)}<span>Export CSV</span></button>
  </div>
  </div><div class="fx-attribution"><span>Free daily rates from the ${link} · ${day(rows[0][0])} – ${day(last)}</span>
    <details><summary>How this works</summary>
      <p>Time runs left to right. An interval runs between consecutive ECB publications. The buttons compare returns ending on the selected date. A dash means there is no earlier fixing for that period. At an angle, select a dot on the cross section to inspect the same date at a different interval. The ribbons show 1, 5, 10 and 20 ECB intervals, shortest at the front. Each has its own dotted break-even guide. The labelled percentage scale and dashed zero line apply to the mint selection. Choose All 20 to reveal the intermediate periods. The mint line follows your selection. Height is the percentage change and curves connect observations. The timeline below the chart shows gains above zero and losses below. Bright coral bars reached the selected loss threshold. The coral dashed line marks the loss limit when in range. Compare the highlighted line with the dashed zero line to distinguish gains from losses. Counts describe this sample only. Holidays and weekends may lengthen a window. TradingRail calculates cross rates from same-day euro references and compares overlapping windows. Long uses end minus start, short reverses it. Quote currency change equals that difference times base units. Percentages use the starting rate.</p>
      <p>These are historical reference values. Actual trading costs, execution prices and leverage are excluded. “Worst” selects the lowest observed change in this sample. Losses can exceed it.</p>
    </details>
  </div>`
  const q=s=>el.querySelector(s)
  const heading=document.querySelector('#heading')
  const sourceBadge=q('.fx-source')
  heading.querySelector('h1').after(sourceBadge)
  const links=heading.querySelector('.connections')
  if(links){
    const shortcuts=links.cloneNode(true)
    shortcuts.classList.add('phone-links')
    q('.fx-lower').before(shortcuts)
  }
  const download=q('#fx-save')
  heading.append(download)
  const write=(id,value)=>{q('#fx-'+id).textContent=value}
  const units=q('#fx-units'),time=q('#fx-time')
  const jump=Array.from(el.querySelectorAll('[data-fx="jump"]'))
  const sizes=Array.from(el.querySelectorAll('[data-size]'))
  const arrows=Array.from(el.querySelectorAll('.fx-scrub button:not(#fx-play)'))
  const pair=q('#fx-pair')
  pair.value=fx.pair
  const compare=q('#fx-compare')
  compare.onclick=()=>comparePairs(rows,fx,value=>{
    pair.value=value
    pair.dispatchEvent(new Event('change'))
  },compare)
  let periods,scene,indices,daily,drawn,terrain
  const choices=Array.from(el.querySelectorAll('[data-fx=steps]'))
  const lots=q('#phone-lot')
  lots.onchange=()=>{units.value=lots.value;update()}
  const marker=q('.return-strip>div')
  const plot=q('.fx-scene')
  const preview=document.createElement('div')
  preview.className='fx-preview'
  preview.hidden=true
  preview.innerHTML='<em></em><section><span></span><strong></strong><small></small></section>'
  plot.append(preview)
  const hint=preview.querySelector('section')
  const clearPreview=()=>{preview.hidden=true}
  for(const event of ['pointerdown','pointerleave','pointercancel','lostpointercapture']){
    plot.addEventListener(event,clearPreview)
  }
  plot.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||rotating||e.buttons||timer||!periods)return
    const hit=scene?.inspect?.(e)
    if(!hit||(!hit.step&&hit.index===+time.value)){clearPreview();return}
    const p=hit.step?exposures(rows,fx.pair,fx.units,hit.step,fx.side).find(p=>p.end===fx.end):periods[hit.index]
    if(!p){clearPreview();return}
    preview.hidden=false
    preview.dataset.sign=p.change<0?'loss':'gain'
    preview.style.left=hit.x+'px'
    preview.style.setProperty('--dot',hit.y+'px')
    hint.firstChild.textContent=(hit.step?hit.step+' × ECB · ':'')+date(p.start)+' – '+date(p.end)
    hint.querySelector('strong').textContent=signed(p.pnl)+' '+fx.pair.slice(-3)
    hint.lastChild.textContent=signed(100*p.change)+'% · Click to select'
    const left=hit.x>plot.clientWidth/2?-hint.offsetWidth-15:15
    hint.style.left=Math.max(3-hit.x,Math.min(plot.clientWidth-hint.offsetWidth-hit.x-3,left))+'px'
    hint.style.top=Math.max(4,Math.min(plot.clientHeight-hint.offsetHeight-4,hit.y-hint.offsetHeight/2))+'px'
  })
  const orbit=q('#orbit'), home=q('#home-view')
  let yaw=0,pitch=30,rotating=false,origin
  function orient(a,b){
    yaw=Math.min(35,Math.max(-35,a))
    pitch=Math.min(65,Math.max(10,b))
    scene?.camera?.(yaw,pitch)
    home.hidden=!yaw&&pitch===30
  }
  orbit.onclick=()=>{
    clearPreview()
    rotating=!rotating
    orbit.setAttribute('aria-pressed',String(rotating))
    plot.classList.toggle('rotating',rotating)
    orbit.lastChild.textContent=rotating?'Done':'Rotate'
  }
  orbit.onkeydown=e=>{
    if(!rotating)return
    const move={ArrowUp:[0,5],ArrowDown:[0,-5],ArrowRight:[5,0],ArrowLeft:[-5,0]}[e.key]
    if(move){e.preventDefault();orient(yaw+move[0],pitch+move[1])}
  }
  home.onclick=()=>{if(rotating)orbit.click();orient(0,30);orbit.focus({preventScroll:true})}
  orbit.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&rotating){e.preventDefault();orbit.click()}
  })
  plot.addEventListener('pointerdown',e=>{
    if(flat||!rotating||!e.isPrimary)return
    e.stopImmediatePropagation()
    plot.setPointerCapture(e.pointerId)
    origin=[e.clientX,e.clientY,yaw,pitch]
  },true)
  plot.addEventListener('pointermove',e=>{
    if(flat||!rotating||!origin||!plot.hasPointerCapture(e.pointerId))return
    e.stopImmediatePropagation()
    orient(origin[2]+(e.clientX-origin[0])*.19,origin[3]+(e.clientY-origin[1])*.23)
  },true)
  const detachScrub=scrub(plot,(e,markers)=>scene?.inspect(e,markers),(i,step)=>{
    if(step){
      fx.steps=step
      update()
    }else point(i)
  })
  let all=false
  const layers=q('.ridge-key')
  layers.onclick=()=>{
    all=!all
    layers.setAttribute('aria-pressed',String(all))
    layers.title=all?'Return to four ribbons':'Show all 20 holding periods'
    update()
  }
  const view=q('#fx-chart-mode')
  // Narrow screens start with the loss bars. Keep an explicit view
  // choice when the user rotates the device or returns from a tool.
  let flat=lite||(preferredFlat??matchMedia('(max-width: 530px)').matches),unavailable=false
  view.onclick=()=>{
    if(rotating)orbit.click()
    preferredFlat=flat=!flat
    update()
  }
  plot.addEventListener('probe',({detail:{x}})=>{
    q('.fx-tag').style.left=Math.max(0,Math.min(plot.clientWidth-116,x-58))+'px'
  })
  plot.addEventListener('flat',()=>{flat=unavailable=true;update()})
  function makeScene(){
    view.hidden=lite||unavailable
    view.innerHTML=flat?icon('stack',15)+'Explore 3D':icon('bars',15)+'2D'
    view.setAttribute('aria-label',flat?'Explore 3D surface':'Switch to 2D bars')
    plot.classList.toggle('fx-terrain',!flat)
    plot.classList.toggle('rotating',!flat&&rotating)
    q('.fx-depth').hidden=flat
    if(!flat){
      try{
        const model=landscape(plot,terrain,all)
        if(yaw||pitch!==30)model.camera(yaw,pitch)
        return model
      }catch(error){
        console.warn('Switching to the flat exposure view.',error)
        flat=unavailable=view.hidden=true
        plot.classList.remove('fx-terrain')
      }
    }
    q('.fx-depth').hidden=true
    return referenceScene(plot,periods.map(p=>p.change),fx.limit/100)
  }
  plot.onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.key==='Escape'&&rotating){e.preventDefault();orbit.click();return}
    const cursor=+time.value
    const positions={Home:0,End:+time.max,ArrowLeft:cursor-1,ArrowRight:cursor+1,
      ArrowUp:cursor+1,ArrowDown:cursor-1,PageUp:cursor+5,PageDown:cursor-5}
    if(!Object.hasOwn(positions,e.key))return
    e.preventDefault()
    point(Math.max(0,Math.min(+time.max,positions[e.key])))
  }
  const pin=q('#fx-pin')
  let pinned=''
  function showPin(p){
    const index=periods.findIndex(r=>r.end===pinned)
    if(index===-1)pinned=''
    const base=periods[index]
    q('.fx-pinned').hidden=!base
    pin.setAttribute('aria-pressed',String(!!base))
    pin.setAttribute('aria-label',pin.title=base?'Clear pinned date':'Pin this window for comparison')
    if(!base)return
    write('recall',date(base.end)+' · '+signed(base.pnl))
    q('#fx-recall').title='Return to '+day(base.end)
    q('#fx-recall').onclick=()=>point(index)
    write('diff','Difference '+signed(p.pnl-base.pnl)+' '+fx.pair.slice(-3))
  }
  pin.onclick=()=>{
    pause()
    pinned=pinned?'':fx.end
    showPin(periods[+time.value])
  }
  q('#fx-unpin').onclick=()=>{pin.click();pin.focus()}
  const theatre=q('#fx-theatre'),panel=q('.fx-interact'),expand=q('#fx-focus')
  const expandIcon=expand.innerHTML
  expand.onclick=()=>{
    if(theatre.open){theatre.close();return}
    theatre.append(panel)
    theatre.showModal()
    expand.innerHTML=icon('close')
    expand.setAttribute('aria-label',expand.title='Close expanded chart')
    expand.focus({preventScroll:true})
  }
  theatre.onclose=()=>{
    pause()
    theatre.after(panel)
    expand.innerHTML=expandIcon
    expand.setAttribute('aria-label',expand.title='Expand chart')
    expand.focus({preventScroll:true})
  }
  const play=q('#fx-play')
  let timer
  function pause(){
    if(!timer)return
    clearInterval(timer)
    timer=null
    play.innerHTML=icon('play',18)
    play.setAttribute('aria-label',play.title='Play exposure history')
    q('.fx-result').setAttribute('aria-live','polite')
  }
  play.onclick=()=>{
    if(timer){pause();return}
    play.innerHTML=icon('pause',18)
    play.setAttribute('aria-label',play.title='Pause exposure history')
    q('.fx-result').setAttribute('aria-live','off')
    if(+time.value===+time.max)point(0)
    timer=setInterval(()=>{
      if(document.hidden||document.querySelector('dialog[open]:not(#fx-theatre),.market-help[open],body:has(#backdrop:not([hidden]))')){pause();return}
      point(+time.value+1,true)
      if(+time.value===+time.max)pause()
    },480)
  }
  function point(i,playing=false){
    clearPreview()
    if(!playing)pause()
    const p=periods[i]
    fx.end=p.end
    showPin(p)
    // A single end date cuts through every holding period on the surface.
    for(const button of choices){
      const n=+button.value
      const value=terrain[n-1][i]
      const amount=value==null?'—':signed(100*value)+'%'
      const result=button.querySelector('b')
      result.textContent=amount
      result.dataset.move=value==null||value===0?'flat':value<0?'loss':'gain'
      const span=n+' ECB interval'+(n===1?'':'s')
      button.disabled=value==null
      button.title=span+(value==null?' · Insufficient history for '+day(p.end):' ending '+day(p.end)+' · '+amount)
      button.setAttribute('aria-label',button.title)
    }
    time.value=String(i)
    time.style.setProperty('--progress',100*i/(periods.length-1)+'%')
    marker.querySelector('.current')?.classList.remove('current')
    marker.children[i].classList.add('current')
    time.setAttribute('aria-valuetext',day(p.start)+' to '+day(p.end)+', '+signed(p.pnl)+' '+fx.pair.slice(-3))
    plot.setAttribute('aria-valuetext',time.getAttribute('aria-valuetext'))
    plot.setAttribute('aria-valuenow',String(i))
    plot.setAttribute('aria-valuemax',time.max)
    arrows[0].disabled=i===0
    arrows[1].disabled=i===periods.length-1
    scene?.point(i)
    q('.fx-tag').classList.toggle('below',p.pnl<0)
    q('.fx-tag').textContent=date(p.end)+' · '+signed(100*p.change)+'%'
    write('pnl',signed(p.pnl))
    q('.fx-config').classList.toggle('wide-amount',signed(p.pnl).length>10)
    write('detail',fx.pair+' · '+(fx.side===1?'Long':'Short')+' '+unit(fx.units))
    write('value',date(p.start)+' – '+day(p.end)+' · '+signed(p.pnl)+' '+fx.pair.slice(-3))
    write('pct',signed(p.change*100)+'%')
    write('period',date(p.start)+' – '+date(p.end))
    q('.fx-path').innerHTML=holdingPath(daily,p,fx.side)
    write('from',rate(p.from))
    write('to',rate(p.to))
    q('.fx-result').classList.toggle('loss',p.pnl<0)
    jump.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===indices[k])))
  }
  const reached=p=>p.change*100<=-fx.limit+1e-10
  const threshold=q('#tour-limit'),tour=q('#tour-next')
  threshold.onchange=()=>{fx.limit=+threshold.value;update()}
  function tourLosses(){
    const losses=periods.flatMap((p,i)=>reached(p)?[i]:[])
    const percent=(100*losses.length/periods.length).toFixed(1)
    threshold.value=String(fx.limit)
    tour.querySelector('span').textContent=losses.length+' of '+periods.length+' windows · '+percent+'%'
    tour.disabled=!losses.length
    tour.title=losses.length?'Inspect next loss of at least '+fx.limit+'%':'No losses at this threshold'
    tour.setAttribute('aria-label',tour.textContent+'. '+tour.title)
    tour.onclick=()=>point(losses.find(i=>i>+time.value)??losses[0])
  }
  const sceneKey=()=>[fx.pair,fx.steps,fx.side,fx.limit,flat,all].join(':')
  function update(){
    pause()
    const valid=units.validity.valid
    q('#fx-error').hidden=valid
    q('.fx-board').classList.toggle('fx-invalid',!valid)
    download.disabled=compare.disabled=!valid
    q('#loss-panel').hidden=!valid
    q('.pair-flags').innerHTML=flags(fx.pair)
    write('base',fx.pair.slice(0,3))
    q('.lot-picker b').textContent=fx.pair.slice(0,3)
    lots.value=units.value
    if(lots.selectedIndex<0)lots.value=''
    write('quote',fx.pair.slice(-3))
    for(const b of el.querySelectorAll('[data-fx]:not([data-fx="jump"])'))b.setAttribute('aria-pressed',String(+b.value===fx[b.dataset.fx]))
    units.setAttribute('aria-invalid',String(!valid))
    for(const lot of el.querySelectorAll('.fx-lots button'))lot.setAttribute('aria-pressed',String(valid&&+lot.value===units.valueAsNumber))
    if(!valid){
      sizes.forEach(b=>b.disabled=true)
      return
    }
    fx.units=units.valueAsNumber
    sizes[0].disabled=fx.units<2
    sizes[1].disabled=fx.units>50000000
    daily=exposures(rows,fx.pair,1,1,fx.side)
    periods=exposures(rows,fx.pair,fx.units,fx.steps,fx.side)
    const size=periods.length
    indices=[periods.reduce((j,p,i)=>p.pnl<periods[j].pnl?i:j,0),periods.reduce((j,p,i)=>p.pnl>periods[j].pnl?i:j,0),size-1]
    time.max=String(size-1)
    // Keep a symmetric scale around zero even when every window lost money.
    const peak=Math.max(1e-12,...periods.map(p=>Math.abs(p.change)))
    marker.innerHTML=periods.map(p=>{
      const shade=reached(p)?'breach':p.change<0?'negative':p.change?'positive':'unchanged'
      return '<i class="'+shade+'" style="height:'+Math.max(2,Math.abs(p.change/peak)*48)+'%"></i>'
    }).join('')
    tourLosses()
    distribution(q('#loss-panel'), periods, fx.limit, next=>{fx.limit=next;update()}, point)
    download.title=fx.pair+' · '+unit(fx.units)+' units · CSV'
    q('.fx-axis').innerHTML=[0,Math.floor(size/2),size-1].map(j=>'<span>'+date(periods[j].end)+'</span>').join('')
    for(const [j,b] of jump.entries()) {
      const sample=periods[indices[j]],result=sample.pnl
      const name=['Worst','Best','Latest'][j]
      const amount=signed(result)
      const compact=amount.length>8?result.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1,signDisplay:'exceptZero'}):amount
      b.title=name+' · '+day(sample.end)+' · '+amount+' '+fx.pair.slice(-3)
      b.setAttribute('aria-label',b.title)
      b.dataset.direction=result<0?'down':result>0?'up':'flat'
      b.innerHTML=name+'<b><span>'+amount+'</span><span>'+compact+'</span></b><small>'+date(sample.end)+'</small>'
    }
    // Unit size changes P&L but leaves the percentage geometry unchanged.
    if(drawn!==sceneKey()){
      scene?.destroy()
      terrain=horizons(rows,fx)
      scene=makeScene()
      drawn=sceneKey()
    }
    q('.ridge-key').hidden=flat
    q('#fx-sample').innerHTML=fx.steps+' ECB interval'+(fx.steps===1?'':'s')+'<span> · '+size+' windows</span>'
    const keep=periods.findIndex(p=>p.end===fx.end)
    point(keep<0?size-1:keep)
  }
  for(const lot of el.querySelectorAll('.fx-lots button'))lot.onclick=()=>{units.value=lot.value;update()}
  units.oninput=update
  pair.onchange=()=>{fx.pair=pair.value;update()}
  time.oninput=()=>point(+time.value)
  arrows.forEach((b,i)=>b.onclick=()=>{point(+time.value+(i?1:-1));if(b.disabled)time.focus({preventScroll:true})})
  sizes.forEach(b=>b.onclick=()=>{units.value=String(Math.floor(fx.units*Number(b.dataset.size)));update()})
  jump.forEach((b,i)=>b.onclick=()=>point(indices[i]))
  for(const b of el.querySelectorAll('[data-fx=steps],[data-fx=side]'))b.onclick=()=>{fx[b.dataset.fx]=+b.value;update()}
  download.onclick=()=>{
    const csv=['source,pair,side,base_units,intervals,start,end,start_rate,end_rate,change_percent,change_in_'+fx.pair.slice(-3)+',loss_threshold_pct,reached',
      ...periods.map(p=>['ECB (TradingRail calculations)',fx.pair,fx.side===1?'long':'short',fx.units,fx.steps,p.start,p.end,p.from,p.to,(p.change*100).toFixed(6),p.pnl.toFixed(4),fx.limit,reached(p)?'yes':'no'].join(','))]
    save('tradingrail-'+fx.pair.replace('/','')+'-'+last+'.csv',csv.join('\r\n'),'text/csv')
  }
  update()
  return ()=>{detachScrub();pause();theatre.onclose=null;theatre.close();scene?.destroy()}
}
