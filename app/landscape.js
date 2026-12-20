import { landscape,nearestScenario,zeroBand } from '../lib/landscape.js'
import { terrainScene } from './terrain.js'
import { relief,delayText,delayUnit } from './lab-relief.js'
import { strategyControls } from './proof-view.js'
import { multiple,escape,icon,date } from './ui.js'

// The 49 replays depend on the data, the signals and every cost except the
// two being varied, so a re-render with the same inputs reuses the last grid.
let memo=null,leave=null,sheetOpen=-1,jump=''
function scenarios(ctx,r){
  const {spread,slip,delay,...fixed}=r.settings
  const axis=ctx.data.market.step?'spread':'slip'
  const key=JSON.stringify([fixed,axis==='spread'?slip:spread,ctx.controls.rule,ctx.controls.rule==='import'?0:[ctx.controls.length,ctx.controls.reward,ctx.controls.stopBps],r.inputs.length])
  if(memo?.data===ctx.data&&memo.key===key)return memo.grid
  const grid=landscape(ctx.data.market,r.inputs,r.settings)
  memo={data:ctx.data,key,grid}
  return grid
}

export function mountLandscape(ctx,r,apply) {
  leave?.()
  leave=null
  const root=document.getElementById('cost-surface')
  if(!root)return
  const grid=scenarios(ctx,r)
  if(!grid.cells.some(p=>p.n)){
    root.innerHTML='<section class="panel"><p class="helper">'+escape(grid.reason||'These scenarios have no scored results.')+'</p></section>'+strategyControls(ctx)
    return
  }
  const fee=grid.axis==='spread'?'Spread':'Slippage'
  const cols=grid.columns.length,rows=grid.rows.length
  const field=relief(grid.cells,cols,rows)
  const nearest=nearestScenario(grid,r.settings)
  let active=ctx.scenarioIndex ?? nearest
  if(!grid.cells[active])active=nearest
  const market=ctx.data.market,bars=market.bars
  const candles=(market.step%60000?market.step/1000+'s':market.step/60000+'m')+' candles'
  const mark=(key,title,k)=>k<0?'':`<button class="lab-mark lab-pin" type="button" data-jump="${k}" data-kind="${key}"><span>${title}</span><b>${multiple(field.value[k])}</b></button>`
  root.innerHTML=`<section class="lab-stage${ctx.lite?' lab-plain':''}">
    <div class="lab-scene" aria-hidden="true"><svg width="100%" height="100%"></svg></div>
    <div class="lab-result" role="status" aria-atomic="true">
      <p class="lab-figure"><strong id="lab-avg"></strong><b>R<span> per signal</span></b></p>
      <p class="lab-line"><span id="lab-count"></span><span id="lab-band"></span><b id="lab-warn" hidden>Small sample</b></p>
    </div>
    <span class="lab-level lab-pin"><span>Break-even</span><b>0R</b><span>${field.above} of ${field.scored} above</span></span>
    <div class="lab-marks">${mark('best','Best',field.best)}${mark('worst','Worst',field.worst)}</div>
    <span class="lab-now lab-pin below" aria-hidden="true">Active</span>
    <span class="lab-hover lab-pin" aria-hidden="true"></span>
    <button class="lab-tag lab-pin" id="lab-probe" type="button" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End Enter"></button>
    <div class="lab-bar">
      <button class="lab-summary" type="button" aria-expanded="false" aria-controls="lab-setup" aria-label="Strategy rules and research settings">
        <b id="lab-rule"></b><span>${r.inputs.length} signals</span>${icon('settings',16)}
      </button>
      <label class="lab-dial"><span>${fee}</span><b data-fee></b><input type="range" id="surface-fee" min="0" max="${cols-1}" step="1"></label>
      <label class="lab-dial"><span>Delay</span><b data-wait></b><input type="range" id="surface-wait" min="0" max="${rows-1}" step="1"></label>
      <button class="lab-apply" id="lab-apply" type="button" data-apply></button>
    </div>
    <div class="lab-aside"><button class="lab-source" type="button" aria-expanded="false" aria-controls="lab-more" aria-label="How to read this model, data and next checks">${icon('info',18)}<span>Guide</span></button></div>
    <div class="lab-jumps" role="group" aria-label="More checks below">
      <button type="button" data-action="study" data-key="periods">${icon('history',16)}Holdout</button>
      <button type="button" data-action="study" data-key="paths">${icon('bars',16)}Stress</button>
    </div>
    <div class="lab-sheet" id="lab-setup" role="group" aria-label="Strategy" hidden>${strategyControls(ctx)}</div>
    <div class="lab-sheet" id="lab-more" hidden>
      <div class="lab-next">
        <button type="button" data-action="study" data-key="periods">${icon('history',20)}<span>Holdout<small>Earlier against later signals</small></span>${icon('arrow',16)}</button>
        <button type="button" data-action="study" data-key="paths">${icon('bars',20)}<span>Stress<small>1,000 resampled paths</small></span>${icon('arrow',16)}</button>
        <button type="button" data-scroll=".stage">${icon('chart',20)}<span>Results<small>Curve, costs and every signal</small></span>${icon('arrow',16)}</button>
      </div>
      <p class="lab-facts">${r.rows.length} candidates on ${candles}<span>${date(bars[0].t)} to ${date(bars.at(-1).t)} · UTC</span></p>
      <details><summary>How this works</summary>
        <p>Every point replays all signals at one ${fee.toLowerCase()} and one entry delay: ${cols*rows} scenarios. Height is the average result per signal in R on one linear scale. The glass sheet is zero. Land above it averaged a gain, land under it a loss, and the white line is where the surface between measured scenarios meets zero.</p>
        <p>The probe snaps to measured scenarios only. Using a scenario copies its ${fee.toLowerCase()} and delay into the results below. Fills are modeled from quotes and broker fills are unverified. Tuning costs or rules after seeing a result makes it exploratory.</p>
      </details>
    </div>
  </section>`
  const q=s=>root.querySelector(s)
  const board=q('.lab-stage'),tag=q('.lab-tag'),hover=q('.lab-hover'),commit=q('[data-apply]')
  const feeSlider=q('#surface-fee'),waitSlider=q('#surface-wait')
  const marks=Array.from(root.querySelectorAll('.lab-mark'))
  q('#lab-rule').textContent=q('#rule')?.selectedOptions[0]?.textContent||'Strategy'
  const wait=delayUnit(grid.rows)
  const spot=c=>'<span>'+c.cost+' bps</span><span>'+delayText(c.delay)+'</span>'
  const same=c=>r.settings[grid.axis]===c.cost&&r.settings.delay===c.delay
  const use=focus=>{
    const c=grid.cells[active]
    if(c.n&&!same(c))apply({...r.settings,[grid.axis]:c.cost,delay:c.delay},focus)
  }
  function select(index) {
    const c=grid.cells[index]
    if(!c)return
    active=index
    ctx.scenarioIndex=active
    const here=same(c),score=c.n?multiple(c.avg):'Unscored'
    q('#lab-avg').textContent=c.n?score.slice(0,-1):score
    q('.lab-result').classList.toggle('loss',c.n>0&&c.avg<0)
    q('.lab-result').classList.toggle('none',!c.n)
    q('#lab-count').textContent=c.n+' of '+r.inputs.length+' scored'
    q('#lab-band').textContent=zeroBand(grid,c).replace('band · ','')+' at '+delayText(c.delay)
    q('#lab-warn').hidden=c.n>=30
    q('[data-fee]').textContent=c.cost+' bps'
    q('[data-wait]').textContent=delayText(c.delay)
    for (const [slider,value,text] of [[feeSlider,c.i,c.cost+' basis points'],[waitSlider,c.j,c.delay+' seconds']]) {
      slider.value=value
      slider.setAttribute('aria-valuetext',text)
      slider.style.setProperty('--pct',100*value/slider.max+'%')
    }
    commit.disabled=here||!c.n
    commit.innerHTML=here?icon('check',17)+'<span>Active scenario</span>':'<span>Use this scenario</span>'+icon('arrow',17)
    tag.innerHTML='<b>'+score+'</b>'+spot(c)+icon(here?'check':'arrow',15)
    tag.classList.toggle('loss',c.n>0&&c.avg<0)
    tag.classList.toggle('held',here)
    tag.setAttribute('aria-disabled',String(here||!c.n))
    tag.setAttribute('aria-label',c.cost+' basis points, '+delayText(c.delay)+' delay, '+score+' per signal. '+(here?'Active scenario.':'Press Enter to use this scenario.')+' Arrow keys move the probe.')
    q('.lab-now').classList.toggle('on',!here)
    marks.forEach(node=>node.setAttribute('aria-pressed',String(+node.dataset.jump===index)))
    scene.point(index)
  }
  // A preview names the scenario under the pointer. It never moves the probe.
  function preview(index){
    const c=index===null||index===active?null:grid.cells[index]
    hover.classList.toggle('on',Boolean(c))
    if(!c)return
    hover.innerHTML='<b>'+(c.n?multiple(c.avg):'Unscored')+'</b>'+spot(c)
    hover.classList.toggle('loss',c.n>0&&c.avg<0)
  }
  const place=(value,list)=>{
    const last=list.length-1
    if(value<=list[0])return 0
    if(value>=list[last])return last
    const k=list.findIndex(n=>n>value)
    return k-1+(value-list[k-1])/(list[k]-list[k-1])
  }
  const scene=terrainScene(q('.lab-scene'),ctx.lite,{tag,hover,level:q('.lab-level'),marks,now:q('.lab-now')},{select,preview})
  scene.set({field,columns:grid.columns,delays:grid.rows.map(n=>wait==='min'?n/60:n),unit:'bps',wait,
    live:{u:place(r.settings[grid.axis],grid.columns),v:place(r.settings.delay,grid.rows)}})

  // Sheets: one open at a time, Escape or an outside press closes, focus returns.
  const sheets=[[q('.lab-summary'),q('#lab-setup')],[q('.lab-source'),q('#lab-more')]]
  function sheet(index,focus){
    sheets.forEach(([button,panel],k)=>{
      const open=k===index
      if(!open&&!panel.hidden&&focus&&panel.contains(document.activeElement))button.focus({preventScroll:true})
      panel.hidden=!open
      button.setAttribute('aria-expanded',String(open))
    })
    sheetOpen=index
    board.classList.toggle('lab-open',index>=0)
    if(index>=0&&focus)sheets[index][1].querySelector('select,input,button,a,summary')?.focus({preventScroll:true})
  }
  sheets.forEach(([button,panel],k)=>{button.onclick=()=>sheet(panel.hidden?k:-1,true)})
  const outside=event=>{
    if(sheets.every(([button,panel])=>panel.hidden||panel.contains(event.target)||button.contains(event.target)))return
    sheet(-1,false)
  }
  board.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||sheets.every(([,panel])=>panel.hidden))return
    event.stopPropagation()
    sheet(-1,true)
  })
  document.addEventListener('pointerdown',outside,true)
  // A jump to a pane below re-renders the page first, then scrolls there.
  board.addEventListener('click',event=>{
    const to=event.target.closest('[data-action=study]')
    if(to){jump='#mode-'+to.dataset.key;sheetOpen=-1}
    const far=event.target.closest('[data-scroll]')
    if(far){sheet(-1,false);reach(far.dataset.scroll)}
  })
  if(sheetOpen>=0)sheet(sheetOpen,false)
  if(jump){reach(jump);jump=''}

  feeSlider.oninput=waitSlider.oninput=()=>{scene.clear();select(+feeSlider.value+cols*waitSlider.value)}
  marks.forEach(node=>{node.onclick=()=>{scene.clear();select(+node.dataset.jump)}})
  commit.onclick=()=>use('lab-apply')
  tag.onclick=()=>use('lab-probe')
  tag.onkeydown=event=>{
    const c=grid.cells[active]
    const move={ArrowDown:c.j<rows-1?cols:0,ArrowUp:c.j?-cols:0,ArrowRight:c.i<cols-1?1:0,ArrowLeft:c.i?-1:0,
      Home:-c.i,End:cols-1-c.i,PageUp:-c.j*cols,PageDown:(rows-1-c.j)*cols}
    if(Object.hasOwn(move,event.key)){event.preventDefault();scene.clear();select(active+move[event.key])}
    // Handled here, so a rebuilt button never receives the default activation.
    if(event.key==='Enter'){event.preventDefault();use('lab-probe')}
  }
  leave=()=>{
    document.removeEventListener('pointerdown',outside,true)
    scene.destroy()
  }
  select(active)
}

function reach(target){
  const node=document.querySelector(target)
  if(!node)return
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
  node.scrollIntoView({block:target==='.stage'?'start':'center',behavior:calm?'auto':'smooth'})
}

export function landscapeSlot(){
  return '<div id="cost-surface"></div>'
}
