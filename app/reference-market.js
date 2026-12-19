import { phoneControls } from './phone.js'
import { angleNavigator } from './angles.js'
import { scrub } from './scrub.js'
import { holdingPath } from './pathlet.js'
import { distribution } from './distribution.js'
import { comparePairs } from './compare.js'
import { landscape } from './surface.js'
import { horizons, windowsByDate } from './horizons.js'
import { flags } from './currency.js'
import { exposures } from '../lib/reference.js'
import { referenceScene } from './reference-scene.js'
import { icon } from './ui.js'

const intervals=[1,5,10,20]
let preferredFlat
const presets=[1000,10000,50000,100000]
const pairs=['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR']
const options={pair:pairs[0],units:10000,side:1,steps:5,limit:1,end:''}
const calendar=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const date=d=>calendar.format(new Date(d+'T00:00Z'))
const day=d=>date(d)+' '+d.slice(0,4)
const signed=new Intl.NumberFormat('en-US',{signDisplay:'exceptZero',minimumFractionDigits:2,maximumFractionDigits:2}).format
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
      <button id="edit-size" aria-expanded="false" aria-controls="position-editor"><span></span>${icon('down',15)}</button>
      <div class="fx-amount" id="position-editor"><label for="fx-units">Position in <span id="fx-base"></span></label>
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
        <span><span class="result-name">Position change</span><span id="fx-duration"></span> · <b id="fx-quote"></b></span>
        <strong id="fx-pnl"></strong>
        <div><b id="fx-pct"></b> <span id="fx-period"></span></div>
        <div class="fx-path"></div>
      </div>
      <div class="fx-rates"><span>Start <b id="fx-from"></b></span>${icon('arrow',16)}<span>End <b id="fx-to"></b></span></div>
    </div>
    <dialog id="fx-theatre" aria-label="Expanded exposure chart"></dialog>
    <div class="fx-interact" role="group" aria-label="Rolling exposure">
      <div class="fx-head">
        <div class="screen-readout">
          <span class="pair-flags"></span>
          <div><b id="fx-detail"></b><small id="fx-direction"></small></div>
          <button id="screen-compare" title="Compare pairs" aria-label="Compare pairs" aria-haspopup="dialog">${icon('stack',16)}Compare</button>
          <div class="screen-price" role="status"><b id="fx-value"></b><small id="fx-dates"></small></div>
        </div>
        <div class="fx-title"><h2>Rolling exposure</h2>
        <div class="fx-gesture"><svg width="18" height="16" viewBox="0 0 20 16" stroke="currentColor" stroke-width="1.6" fill="none" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M2 8h16M6 4 2 8l4 4M14 4l4 4-4 4"/></svg><span></span></div>
      </div><div class="fx-switch" aria-label="ECB publication intervals" role="group">${list(intervals.map(n=>[n,'<span>'+n+'<span class="fx-unit">'+(n===1?' interval':' intervals')+'</span></span><b></b>']),'steps')}</div></div>
      <div class="loss-tour"><label>Loss ≥ <select id="tour-limit" aria-label="Loss threshold"><option value="0.5">0.5%</option><option value="1">1%</option><option value="2">2%</option></select></label>
        <button id="tour-next"><span></span>${icon('right',15)}</button></div>
      <div class="fx-subline"><span id="fx-sample"></span><button id="fx-solo" aria-pressed="false" title="Isolate the selected holding period">Solo</button><button type="button" class="ridge-key" title="Show every holding period from 1 to 20 intervals" aria-pressed="false"><span>Show </span>all 20</button><button id="fx-pin" aria-pressed="false" aria-label="Pin this window for comparison" title="Pin this window for comparison">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 3h12v3h-2l-3 7 2 4H6l2-4 3-7H9zM12 17v6"/></svg>Pin</button>
      <button id="fx-chart-mode" title="Switch chart view"></button><div class="fx-depth"></div><button id="fx-focus" title="Expand chart" aria-label="Expand chart">
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/></svg></button></div>
      <div class="fx-directions" aria-hidden="true"><span>↔ &nbsp;Swipe dates</span><span>↕ &nbsp;Tilt, then turn</span><span class="turn-guide"></span><span class="trace-guide">Hold an interval to trace it</span></div>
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
      <p>Time runs left to right. An interval runs between consecutive ECB publications. The buttons compare returns ending on the selected date. A dash means there is no earlier fixing for that period. Choose Align to see all returns on a single zero line and date axis. Hold an interval button to trace its line without changing the selection. Release to see all four again. Depth restores 3D. Bars shows just the selected holding period as gains and losses. Select a camera arrow or drag the camera control to turn the view. Shift-drag on the chart also rotates it. Swipe left or right to change dates. In the expanded view, drag up or down to tilt, then steer sideways without lifting to turn the camera. Reset brings you back to the starting angle. In portrait, tap an interval label at the left to change the period while keeping the selected date. At an angle, select a dot on the cross section to inspect the same date at a different interval. The ribbons show 1, 5, 10 and 20 ECB intervals, shortest at the front. Tap a ribbon to select its date and interval. Each has its own dashed zero line. The short bars start at zero on the selected date. Mint rises for a gain and coral drops for a loss. The labelled percentage scale and dashed zero line apply to the mint selection. Pin keeps the end date fixed. Both amounts use the current pair, size, direction and interval. Choose Show all 20 to reveal the intermediate periods. Solo shows only the selected interval, with gains above zero in mint and losses below in coral. Select Solo again to restore four ribbons. Height is the percentage change and curves connect observations. The timeline below the chart shows gains above zero and losses below. Bright coral bars reached the selected loss threshold. The coral dashed line marks the loss limit when in range. Compare the highlighted line with the dashed zero line to distinguish gains from losses. Counts describe this sample only. Holidays and weekends may lengthen a window. TradingRail calculates cross rates from same-day euro references and compares overlapping windows. Long uses end minus start, short reverses it. Quote currency change equals that difference times base units. Percentages use the starting rate.</p>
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
  const editSize=q('#edit-size')
  editSize.onclick=()=>{
    const expanded=editSize.getAttribute('aria-expanded')==='true'
    if(expanded&&units.getAttribute('aria-invalid')==='true'){units.focus();return}
    editSize.setAttribute('aria-expanded',String(!expanded))
    if(!expanded){units.focus();units.select()}
  }
  units.onkeydown=e=>{
    if(e.key==='Enter'&&editSize.getAttribute('aria-expanded')==='true'){
      e.preventDefault()
      editSize.focus()
      editSize.click()
    }
  }
  const jump=Array.from(el.querySelectorAll('[data-fx="jump"]'))
  const sizes=Array.from(el.querySelectorAll('[data-size]'))
  const arrows=Array.from(el.querySelectorAll('.fx-scrub button:not(#fx-play)'))
  const pair=q('#fx-pair')
  pair.value=fx.pair
  const compare=q('#fx-compare')
  function compareFrom(event){
    pause()
    clearPreview()
    comparePairs(rows,fx,value=>{
      pair.value=value
      pair.dispatchEvent(new Event('change'))
    },event.currentTarget)
  }
  compare.onclick=q('#screen-compare').onclick=compareFrom
  let periods,scene,indices,daily,drawn,terrain,byDate
  const choices=Array.from(el.querySelectorAll('[data-fx=steps]'))
  const lots=q('#phone-lot')
  lots.onchange=()=>{units.value=lots.value;update()}
  for(const choice of choices)choice.append(document.createElement('small'))
  const marker=q('.return-strip>div')
  const plot=q('.fx-scene')
  const guide=q('.trace-guide')
  const cue=document.createElement('span')
  cue.className='swipe-cue'
  cue.setAttribute('aria-hidden','true')
  cue.innerHTML='<svg viewBox="0 0 38 20" fill="none" width="38" height="20" aria-hidden="true"><path d="M2 10h34M6 6l-4 4 4 4m26-8 4 4-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="19" cy="10" r="5" fill="#baa8ff" stroke="#312450" stroke-width="2"/></svg>Swipe to scan'
  plot.append(cue)
  plot.addEventListener('pointerdown',()=>cue.remove(),{once:true})
  const instruction=guide.textContent
  const scan=document.createElement('div')
  scan.className='scan-reading'
  scan.setAttribute('aria-hidden','true')
  scan.innerHTML='<span></span><b></b><strong></strong>'
  plot.append(scan)
  const traceTag=document.createElement('div')
  traceTag.className='fx-trace-tag'
  traceTag.hidden=true
  plot.append(traceTag)
  const preview=document.createElement('div')
  preview.className='fx-preview'
  preview.hidden=true
  preview.innerHTML=`<em></em><section><span></span><strong></strong>
    <div class="fx-readings">${intervals.map(n=>'<div><b>'+n+' × ECB</b><b></b><b></b></div>').join('')}</div><small></small></section>`
  plot.append(preview)
  const hint=preview.querySelector('section')
  const readings=hint.querySelector('.fx-readings')
  let lastPreview='',hover
  function highlight(step){
    scene?.highlight?.(step)
    for(const button of choices)button.classList.toggle('fx-lit',+button.value===step)
  }
  const clearPreview=()=>{
    preview.hidden=true
    lastPreview=''
    hover=null
    if(!traceTag.hidden)guide.textContent=instruction
    traceTag.hidden=true
    plot.querySelector('.fx-slice .traced')?.classList.remove('traced')
    plot.classList.remove('fx-reading','fx-reading-active')
    highlight()
  }
  for(const button of choices){
    let pressed,skipClick=false
    function trace(){
      if(button.disabled)return
      if(plot.classList.contains('fx-aligned')){
        const step=+button.value
        const sample=byDate.get(fx.end)?.get(step)
        if(!sample)return
        plot.classList.add('fx-reading')
        plot.classList.toggle('fx-reading-active',step===fx.steps)
        plot.querySelector('.fx-slice [data-step="'+step+'"]')?.classList.add('traced')
        traceTag.hidden=false
        guide.textContent=step===fx.steps?'Tracing '+step+(step===1?' interval':' intervals'):step+' preview · '+fx.steps+' selected'
        traceTag.dataset.direction=sample.pnl<0?'down':sample.pnl>0?'up':'flat'
        traceTag.textContent=step+' int. · '+date(sample.end)+' · '+signed(100*sample.change)+'% · '+signed(sample.pnl)+' '+fx.pair.slice(-3)
        traceTag.classList.toggle('long',traceTag.textContent.length>37)
        traceTag.style.borderColor=getComputedStyle(button).getPropertyValue('--color')
        const width=traceTag.offsetWidth
        const x=parseFloat(q('.fx-tag').style.left)+58
        traceTag.style.left=Math.max(0,Math.min(plot.clientWidth-width,x-width/2))+'px'
      }
      highlight(+button.value)
    }
    button.onpointerenter=e=>{if(e.pointerType==='mouse')trace()}
    // Touch browsers can deliver focus after pointerup. Only a keyboard
    // focus should open a new trace once the finger has lifted.
    button.onfocus=()=>{if(button.matches(':focus-visible'))trace()}
    button.onpointerleave=button.onblur=clearPreview
    button.onpointerdown=e=>{
      skipClick=false
      if(!e.isPrimary||e.button!==0||button.disabled||!plot.classList.contains('fx-aligned'))return
      pause()
      pressed={id:e.pointerId,time:e.timeStamp}
      button.setPointerCapture(e.pointerId)
      trace()
    }
    button.oncontextmenu=e=>{if(pressed)e.preventDefault()}
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
      if(pressed?.id!==e.pointerId)return
      const rect=button.getBoundingClientRect()
      skipClick=e.type!=='pointerup'||e.timeStamp-pressed.time>=350||
        e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom
      pressed=null
      clearPreview()
    }
    button.addEventListener('click',e=>{
      if(skipClick&&e.detail){
        clearPreview()
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      skipClick=false
    },true)
  }
  for(const event of ['pointerdown','pointerleave','pointercancel','lostpointercapture']){
    plot.addEventListener(event,clearPreview)
  }
  function previewAt(e){
    if(e.pointerType!=='mouse'||e.buttons||timer||!periods)return
    const hit=scene?.inspect?.(e)
    if(!hit||(!hit.step&&hit.index===+time.value)){clearPreview();return}
    const step=hit.step||fx.steps
    const dateRows=byDate.get(periods[hit.index].end)
    const p=dateRows.get(step)
    if(!p){clearPreview();return}
    const key=p.end+'-'+step
    hover=e
    if(key===lastPreview)return
    lastPreview=key
    highlight(hit.step)
    preview.hidden=false
    preview.dataset.sign=p.change<0?'loss':'gain'
    preview.style.left=hit.x+'px'
    preview.style.setProperty('--dot',hit.y+'px')
    const quote=fx.pair.slice(-3)
    const multi=plot.clientWidth>=460&&!flat&&!solo
    hint.firstChild.textContent=multi?'Ending '+day(p.end)+' · '+quote:step+' × ECB · '+date(p.start)+' – '+date(p.end)
    hint.querySelector('strong').hidden=multi
    readings.hidden=!multi
    if(multi){
      for(const [i,row] of Array.from(readings.children).entries()){
        const period=dateRows.get(intervals[i])
        row.classList.toggle('chosen',intervals[i]===step)
        row.style.setProperty('--hue',getComputedStyle(choices[i]).getPropertyValue('--color')||'#d0c5ff')
        row.dataset.move=period?.pnl<0?'down':period?.pnl>0?'up':'flat'
        row.children[1].textContent=period?signed(period.change*100)+'%':'—'
        row.children[2].textContent=period?signed(period.pnl):'—'
      }
    }else hint.querySelector('strong').textContent=signed(p.pnl)+' '+quote
    hint.lastChild.textContent=multi?'Click to select '+step+' × ECB':signed(100*p.change)+'% · Click to select'
    // A fixed corner keeps the comparison steady while the pointer moves.
    // Switch sides only if the cursor would collide with the readout.
    hint.classList.toggle('fx-wide',multi&&plot.clientWidth>=620)
    if(hint.offsetWidth>plot.clientWidth-14)hint.classList.remove('fx-wide')
    if(multi){
      const width=hint.offsetWidth,height=hint.offsetHeight
      const left=hit.x>plot.clientWidth/2?8:plot.clientWidth-width-8
      const behind=hit.x>=left-12&&hit.x<=left+width+12
      const top=behind&&hit.y>plot.clientHeight-height-18
      hint.style.left=left-hit.x+'px'
      hint.style.top=(top?4:Math.max(4,plot.clientHeight-height-5))+'px'
      return
    }
    const left=hit.x>plot.clientWidth/2?-hint.offsetWidth-15:15
    hint.style.left=Math.max(3-hit.x,Math.min(plot.clientWidth-hint.offsetWidth-hit.x-3,left))+'px'
    hint.style.top=Math.max(4,Math.min(plot.clientHeight-hint.offsetHeight-4,hit.y-hint.offsetHeight/2))+'px'
  }
  plot.addEventListener('pointermove',previewAt)
  plot.addEventListener('chartlayout',()=>{
    if(!hover)return
    lastPreview=''
    previewAt(hover)
  })
  const angles=angleNavigator(q('.fx-depth'),(a,b,drag)=>{
    clearPreview()
    scene?.camera?.(a,b,!drag)
    q('.turn-guide').textContent=(a?Math.abs(a)+'° '+(a<0?'left':'right'):'Centered')+'   ·   '+b+'° tilt'
    plot.classList.toggle('fx-aligned',b===0)
    syncView()
    if(!flat&&!all&&!solo)q('.fx-gesture span').textContent=b===0?'Hold an interval to trace it':'Drag to scan dates · Align to compare'
  })
  angles.bindPlot(plot)
  // A single-finger swipe in the viewer is entirely owned by the plot.
  // Cancel native fling tracking so the browser doesn't swallow the next
  // control tap. Leave two-finger zoom and inline page scrolling alone.
  plot.addEventListener('touchmove',e=>{
    if(theatre.open&&!flat&&e.touches.length===1&&e.cancelable)e.preventDefault()
  },{passive:false})
  const detachScrub=scrub(plot,(e,markers)=>scene?.inspect(e,markers),(i,step)=>{
    if(step){
      if(choices.find(button=>+button.value===step)?.disabled&&pinned)return
      fx.end=periods[i].end
      fx.steps=step
      update()
    }else point(i)
  },()=>{
    if(flat||!theatre.open||!angles.pitch)return
    const start=angles.pitch,yaw=angles.yaw
    const sensitivity=70/Math.max(180,plot.clientHeight)
    pause()
    return (distance,turn)=>angles.set(yaw-turn*.32,start+distance*sensitivity,true)
  })
  let all=false,solo=false
  const layers=q('.ridge-key'),isolate=q('#fx-solo')
  function mode(single,many){
    all=many
    solo=single
    layers.setAttribute('aria-pressed',String(all))
    isolate.setAttribute('aria-pressed',String(solo))
    isolate.textContent=solo?'Exit solo':'Solo'
    isolate.title=solo?'Return to four ribbons':'Isolate the selected holding period'
    layers.innerHTML=all?'Four':'<span>Show </span>all 20'
    layers.title=all?'Return to four ribbons':'Show all 20 holding periods'
    update()
  }
  layers.onclick=()=>mode(false,!all)
  isolate.onclick=()=>mode(!solo,false)
  const view=q('#fx-chart-mode')
  const miniature=`<svg width="32" height="22" viewBox="0 0 32 22" fill="none" stroke-linejoin="round" stroke-width="1.5" aria-hidden="true">
    <path d="M5 10L12 5L16 8L22 2L27 8L31 5V15H5Z" stroke="#eeb3ff" fill="#9050bd"/>
    <path d="M3 14L8 9L14 11L20 6L25 11L29 10V18H3Z" stroke="#bea4ff" fill="#664da9"/>
    <path d="M1 16L6 14L11 16L16 11L21 15L26 13V20H1Z" stroke="#91ffec" fill="#318078"/>
  </svg>`
  // Keep a user's explicit view choice. Respect the lightweight mode
  // and the browser's data-saving request before allocating a renderer.
  let flat=lite||(preferredFlat??!!navigator.connection?.saveData),unavailable=false
  view.onclick=()=>{
    preferredFlat=flat=!flat
    update()
    if(!flat&&!theatre.open&&matchMedia('(max-width: 530px)').matches)expand.click()
  }
  plot.addEventListener('probe',({detail:{x,width}})=>{
    const left=Math.max(0,Math.min(width-116,x-58))
    q('.fx-tag').style.left=left+'px'
    if(cue.isConnected)cue.hidden=left<137
  })
  plot.addEventListener('flat',()=>{flat=unavailable=true;update()})
  let entering=true
  function makeScene(){
    view.hidden=lite||unavailable
    view.innerHTML=flat?miniature+'Explore 3D':icon('bars',15)+'Bars'
    view.setAttribute('aria-label',view.title=flat?'Explore 3D surface':'Bars · View gains and losses for this period in 2D')
    plot.classList.toggle('fx-terrain',!flat)
    q('.fx-depth').hidden=flat
    if(!flat){
      try{
        const model=landscape(plot,terrain,all,solo,{yaw:angles.yaw,pitch:angles.pitch,enter:entering})
        entering=false
        return model
      }catch(error){
        console.warn('Switching to the flat exposure view.',error)
        flat=unavailable=view.hidden=true
        plot.classList.remove('fx-terrain')
      }
    }
    q('.fx-depth').hidden=true
    entering=true
    return referenceScene(plot,periods.map(p=>p.change),fx.limit/100)
  }
  plot.onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.key==='Escape'&&!flat&&!angles.home()){e.preventDefault();angles.restore();return}
    const cursor=+time.value
    const positions={Home:0,End:+time.max,ArrowLeft:cursor-1,ArrowRight:cursor+1,
      ArrowUp:cursor+1,ArrowDown:cursor-1,PageUp:cursor+5,PageDown:cursor-5}
    if(!Object.hasOwn(positions,e.key))return
    e.preventDefault()
    point(Math.max(0,Math.min(+time.max,positions[e.key])))
  }
  const pin=q('#fx-pin')
  let pinned=''
  const anchor=document.createElement('div')
  anchor.className='fx-anchor'
  anchor.hidden=true
  anchor.innerHTML='<em></em><span></span>'
  plot.append(anchor)
  function positionPin(){
    const i=periods.findIndex(p=>p.end===pinned)
    const spot=i<0?null:scene?.coordinate(i)
    anchor.hidden=!spot||fx.end===pinned
    if(anchor.hidden)return
    anchor.classList.toggle('above',spot.y>plot.clientHeight-45)
    anchor.style.left=spot.x+'px'
    anchor.style.setProperty('--pin-y',spot.y+'px')
    anchor.lastChild.textContent=date(pinned)
    anchor.lastChild.style.left=Math.max(4-spot.x,Math.min(-29,plot.clientWidth-spot.x-64))+'px'
  }
  plot.addEventListener('chartlayout',positionPin)
  function showPin(p){
    const index=periods.findIndex(r=>r.end===pinned)
    if(index===-1)pinned=''
    const base=periods[index]
    positionPin()
    q('.fx-pinned').hidden=!base
    pin.setAttribute('aria-pressed',String(!!base))
    pin.setAttribute('aria-label',pin.title=base?'Clear pinned date':'Pin end date for comparison using current settings')
    if(!base)return
    const quote=fx.pair.slice(-3)
    write('recall','Pinned '+date(base.end)+' · '+signed(base.pnl)+' '+quote)
    q('#fx-recall').title='Return to '+day(base.end)
    q('#fx-recall').onclick=()=>point(index)
    const delta=p.pnl-base.pnl
    write('diff',p.end===pinned?'Choose another date':'Difference '+signed(delta)+' '+quote)
    q('#fx-diff').dataset.move=delta<0?'loss':delta>0?'gain':'flat'
  }
  pin.onclick=()=>{
    pause()
    pinned=pinned?'':fx.end
    point(+time.value)
  }
  q('#fx-unpin').onclick=()=>{pin.click();pin.focus()}
  const theatre=q('#fx-theatre'),panel=q('.fx-interact'),expand=q('#fx-focus')
  const phone=phoneControls(panel,theatre,pause,choice=>{
    pause()
    clearPreview()
    const bars=choice==='bars'
    if(bars!==flat){
      preferredFlat=flat=bars
      mode(false,false)
    }else if(!bars&&(solo||all))mode(false,false)
    if(flat)return
    if(choice==='align')angles.set(0,0)
    else angles.restore()
  })
  function syncView(){
    phone.state(flat,lite||unavailable,angles.pitch===0,solo,all,angles.home())
  }
  expand.insertAdjacentHTML('afterbegin','<span>Explore 3D</span>')
  const expandIcon=expand.innerHTML
  let pagePosition
  expand.onclick=()=>{
    if(theatre.open){theatre.close();return}
    pagePosition={top:window.scrollY,width:window.innerWidth}
    theatre.append(panel)
    theatre.showModal()
    phone.sync()
    expand.innerHTML=icon('close')
    expand.setAttribute('aria-label',expand.title='Close expanded chart')
    expand.focus({preventScroll:true})
  }
  theatre.onclose=()=>{
    pause()
    phone.sync()
    theatre.after(panel)
    expand.innerHTML=expandIcon
    expand.setAttribute('aria-label',expand.title='Expand chart')
    expand.focus({preventScroll:true})
    // Reparenting a chart hundreds of pixels high can move the document's
    // scroll anchor. Keep the previous place, or reframe after rotation.
    if(pagePosition.width===window.innerWidth){
      window.scrollTo({top:pagePosition.top,behavior:'instant'})
    }else{
      plot.scrollIntoView({block:'center',behavior:'instant'})
    }
  }
  const play=q('#fx-play')
  let timer
  function pause(){
    if(!timer)return
    clearInterval(timer)
    timer=null
    play.innerHTML=icon('play',18)
    play.setAttribute('aria-label',play.title='Play exposure history')
    for(const status of el.querySelectorAll('.fx-result,.screen-price'))status.setAttribute('aria-live','polite')
  }
  play.onclick=()=>{
    if(timer){pause();return}
    play.innerHTML=icon('pause',18)
    play.setAttribute('aria-label',play.title='Pause exposure history')
    for(const status of el.querySelectorAll('.fx-result,.screen-price'))status.setAttribute('aria-live','off')
    if(+time.value===+time.max)point(0)
    timer=setInterval(()=>{
      if(document.hidden||document.querySelector('dialog[open]:not(#fx-theatre),.market-help[open],body:has(#backdrop:not([hidden]))')){pause();return}
      point(+time.value+1,true)
      if(+time.value===+time.max)pause()
    },480)
  }
  function choiceAmount(button,comparison){
    const amount=button.querySelector('small')
    const cash=comparison?signed(comparison.pnl):'—'
    const quote=fx.pair.slice(-3)
    const compact=cash.length>8?comparison.pnl.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1,signDisplay:'exceptZero'}):cash
    amount.textContent=compact
    amount.dataset.quote=comparison?' '+quote:''
  }
  function point(i,playing=false){
    clearPreview()
    if(!playing)pause()
    const p=periods[i]
    fx.end=p.end
    showPin(p)
    // A single end date cuts through every holding period on the surface.
    const pinnedIndex=pinned?periods.findIndex(r=>r.end===pinned):-1
    for(const button of choices){
      const n=+button.value
      const value=terrain[n-1][i]
      const amount=value==null?'—':signed(100*value)+'%'
      const result=button.querySelector('b')
      result.textContent=amount
      const comparison=byDate.get(p.end).get(n)
      choiceAmount(button,comparison)
      result.dataset.move=value==null||value===0?'flat':value<0?'loss':'gain'
      const span=n+' ECB interval'+(n===1?'':'s')
      const unavailable=pinnedIndex>=0&&terrain[n-1][pinnedIndex]==null
      button.disabled=value==null||unavailable
      button.title=span+(button.disabled?' · Insufficient history for '+day(unavailable?pinned:p.end):' ending '+day(p.end)+' · '+amount)
      button.setAttribute('aria-label',button.title+(comparison&&!button.disabled?', '+signed(comparison.pnl)+' '+fx.pair.slice(-3):''))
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
    scan.firstChild.textContent=date(p.end)
    scan.children[1].textContent=signed(100*p.change)+'%'
    scan.lastChild.textContent=signed(p.pnl)+' '+fx.pair.slice(-3)
    scan.classList.toggle('loss',p.pnl<0)
    scan.classList.toggle('compact',scan.lastChild.textContent.length>15)
    write('pnl',signed(p.pnl))
    const large=signed(p.pnl).length>10
    q('.fx-config').classList.toggle('wide-amount',large)
    q('.screen-readout').classList.toggle('wide-amount',large||fx.units>999999)
    write('detail',fx.pair)
    write('direction',(fx.side===1?'Long':'Short')+' '+unit(fx.units)+' '+fx.pair.slice(0,3))
    write('dates',date(p.start)+' – '+day(p.end))
    write('value',signed(p.pnl)+' '+fx.pair.slice(-3))
    q('#fx-value').dataset.move=p.pnl<0?'down':p.pnl>0?'up':'flat'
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
  const sceneKey=()=>[fx.pair,fx.steps,fx.side,fx.limit,flat,all,solo].join(':')
  function update(){
    pause()
    const valid=units.validity.valid
    q('#fx-error').hidden=valid
    q('.fx-board').classList.toggle('fx-invalid',!valid)
    download.disabled=compare.disabled=!valid
    q('#loss-panel').hidden=!valid
    for(const mark of el.querySelectorAll('.pair-flags'))mark.innerHTML=flags(fx.pair)
    if(valid)fx.units=units.valueAsNumber
    const sizeLabel=valid?unit(fx.units)+' '+fx.pair.slice(0,3):'Edit size'
    editSize.querySelector('span').textContent=sizeLabel
    editSize.setAttribute('aria-label','Edit position size, '+sizeLabel)
    write('base',fx.pair.slice(0,3))
    q('.lot-picker b').textContent=fx.pair.slice(0,3)
    lots.value=units.value
    if(lots.selectedIndex<0)lots.value=''
    write('quote',fx.pair.slice(-3))
    write('duration',fx.steps+' ECB interval'+(fx.steps===1?'':'s'))
    for(const b of el.querySelectorAll('[data-fx]:not([data-fx="jump"])'))b.setAttribute('aria-pressed',String(+b.value===fx[b.dataset.fx]))
    units.setAttribute('aria-invalid',String(!valid))
    for(const lot of el.querySelectorAll('.fx-lots button'))lot.setAttribute('aria-pressed',String(valid&&+lot.value===units.valueAsNumber))
    if(!valid){
      sizes.forEach(b=>b.disabled=true)
      return
    }
    sizes[0].disabled=fx.units<2
    sizes[1].disabled=fx.units>50000000
    daily=exposures(rows,fx.pair,1,1,fx.side)
    periods=exposures(rows,fx.pair,fx.units,fx.steps,fx.side)
    byDate=windowsByDate(rows,fx)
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
      scene=null
      angles.allowAlignment(!flat&&!all&&!solo)
      terrain=horizons(rows,fx)
      scene=makeScene()
      drawn=sceneKey()
    }
    q('.fx-gesture span').textContent=angles.pitch===0?'Hold an interval to trace it':flat?'Drag across bars to inspect a date':solo?'Drag through dates · Color shows gain or loss':all?'Drag through dates · Tilt to see depth':'Drag to scan dates · Align to compare'
    syncView()
    isolate.hidden=layers.hidden=flat
    plot.classList.toggle('fx-single',solo&&!flat)
    q('.fx-head').classList.toggle('fx-keyed',!flat&&!all&&!solo)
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
  return ()=>{phone.destroy();angles.destroy();detachScrub();pause();theatre.onclose=null;theatre.close();scene?.destroy()}
}
