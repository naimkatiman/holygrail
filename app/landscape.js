import { landscape,nearestScenario,zeroBand } from '../lib/landscape.js'
import { terrain, detachLandscape } from './terrain.js'
import { multiple,escape,icon } from './ui.js'

const delayLabel=n=>n%60===0?n/60+' min':n+' s'

function flatGrid(grid) {
  const cols=grid.columns
  return `<div class="flat-map" role="group" aria-label="Mean net return in R, by cost in basis points and delay in seconds">
    <span>s / bp</span>${cols.map(v=>`<span>${v}</span>`).join('')}
    ${grid.cells.map((cell,k)=>`${cell.i===0?'<span>'+cell.delay+'</span>':''}
    <button class="${cell.n?(cell.avg>=0?'gain':'loss'):''}" data-cell="${k}"
      aria-label="${cell.delay} seconds, ${cell.cost} basis points, ${cell.n?multiple(cell.avg):'no score'}">
      ${cell.n?cell.avg.toFixed(2).replace(/^(-?)0\./,'$1.'):'–'}</button>`).join('')}
  </div>`
}

export function mountLandscape(ctx,r,apply) {
  detachLandscape()
  const root=document.getElementById('cost-surface')
  if(!root)return
  const grid=landscape(ctx.data.market,r.inputs,r.settings)
  if(!grid.cells.some(p=>p.n)){
    root.innerHTML='<p class="helper">'+escape(grid.reason||'These scenarios have no scored results.')+'</p>'
    return
  }
  const fee=grid.axis==='spread'?'Spread':'Slippage'
  const nearest=nearestScenario(grid,r.settings)
  let active=ctx.scenarioIndex ?? nearest
  if(!grid.cells[active])active=nearest
  const avgs=grid.cells.filter(c=>c.n).map(c=>c.avg)
  const bounds=[Math.min(...avgs),Math.max(...avgs)]
  const sign=bounds[0]>=0?'gains':bounds[1]<=0?'losses':'mixed'
  root.innerHTML=`<section class="terrain">
    <div class="terrain-head"><h2>Cost landscape</h2>
      <div class="segmented"><button data-volume type="button" aria-pressed="true">3D</button>
        <button data-flat type="button" aria-pressed="false">Grid</button></div>
    </div>
    <div class="terrain-board" tabindex="0" role="group" aria-label="Move across scenarios with arrow keys">
      <div class="terrain-points" aria-hidden="true"></div></div>
    <div class="flat-host" hidden>${flatGrid(grid)}</div>
    <div class="terrain-foot ${sign}"><span>${multiple(bounds[0])}</span><i></i><span>${multiple(bounds[1])}</span>${bounds[0]<0&&bounds[1]>0?'<small>Line ≈ 0R</small>':''}
      <label>Rotate<input type="range" min="12" max="64" value="29" aria-label="Rotate cost landscape"></label></div>
  </section>
  <section class="scenario-controls">
    <h2>Preview</h2>
    <div class="scenario-score" aria-live="polite"></div>
    <label>${fee}<b data-fee></b><input aria-label="Preview ${fee.toLowerCase()}" type="range" id="surface-fee" min="0" max="${grid.columns.length-1}" step="1"></label>
    <label>Entry delay<b data-wait></b><input aria-label="Preview entry delay" type="range" id="surface-wait" min="0" max="${grid.rows.length-1}" step="1"></label>
    <div class="zero-band"></div>
    <button class="btn primary" type="button" data-apply>Use this scenario ${icon('arrow',17)}</button>
  </section>`
  const q=s=>root.querySelector(s)
  const stage=q('.terrain-board'), volume=q('[data-volume]'), flat=q('[data-flat]'), commit=q('[data-apply]')
  const feeSlider=q('#surface-fee'), waitSlider=q('#surface-wait')
  const length=grid.columns.length
  const buttons=Array.from(root.querySelectorAll('button')).filter(btn=>btn.hasAttribute('data-cell'))
  let shape
  function select(index) {
    const c=grid.cells[index]
    if(!c)return
    active=index
    ctx.scenarioIndex=active
    const same=r.settings[grid.axis]===c.cost&&r.settings.delay===c.delay
    q('.scenario-score').innerHTML='<b class="scenario-label">Preview</b><strong class="'+(c.avg<0?'down':'up')+'">'+(c.n?multiple(c.avg):'Unscored')+
      '</strong><span>Avg. per signal · '+c.n+' of '+r.inputs.length+' scored</span>'+
      (c.n<30?'<small>Small sample</small>':'')
    q('[data-fee]').textContent=c.cost+' bps'
    q('[data-wait]').textContent=delayLabel(c.delay)
    const band=zeroBand(grid,c)
    const range=grid.cells.filter(p=>p.j===c.j)
    const right=range.findIndex((p,i)=>i>0 && range[i-1].avg*p.avg<0)
    const ends=right>0 && band.startsWith('Break-even')?'<small>'+multiple(range[right-1].avg)+' → '+multiple(range[right].avg)+'</small>':''
    q('.zero-band').innerHTML=band+' at '+delayLabel(c.delay)+ends
    for (const [slider,value,text] of [[feeSlider,c.i,c.cost+' basis points'],[waitSlider,c.j,c.delay+' seconds']]) {
      slider.value=value
      slider.setAttribute('aria-valuetext',text)
      slider.style.setProperty('--pct',100*value/slider.max+'%')
    }
    commit.disabled=same||!c.n
    commit.innerHTML=same?icon('check')+' Active scenario':'Use this scenario '+icon('arrow',17)
    buttons.forEach(cell=>cell.setAttribute('aria-pressed',String(+cell.dataset.cell===index)))
    shape?.highlight(active)
  }
  function mode(flatten) {
    stage.hidden=flatten
    if(q('.terrain-foot small'))q('.terrain-foot small').hidden=flatten
    q('.flat-host').hidden=!flatten
    q('.terrain-foot label').hidden=flatten
    volume.setAttribute('aria-pressed',String(!flatten))
    flat.setAttribute('aria-pressed',String(flatten))
    if(!ctx.lite)ctx.flatSurface=flatten
  }
  try { if(!ctx.lite)shape=terrain(stage,grid,select) } catch { detachLandscape() }
  if(!shape) {volume.disabled=true;volume.textContent='3D off'}
  mode(!shape||ctx.flatSurface===true)
  flat.onclick=()=>mode(true)
  volume.onclick=()=>mode(false)
  q('.terrain-foot input').oninput=e=>shape?.rotate(Number(e.target.value))
  feeSlider.oninput=waitSlider.oninput=()=>select(+feeSlider.value+length*waitSlider.value)
  stage.onkeydown=e=>{
    const c=grid.cells[active]
    const move={ArrowDown:c.j<grid.rows.length-1?length:0,ArrowUp:c.j?-length:0,
      ArrowRight:c.i<length-1?1:0,ArrowLeft:c.i?-1:0}
    if(Object.hasOwn(move,e.key)){e.preventDefault();select(active+move[e.key])}
  }
  for(const btn of buttons)btn.onclick=()=>select(Number(btn.dataset.cell))
  commit.onclick=()=>{
    const c=grid.cells[active]
    if(c.n)apply({...r.settings,[grid.axis]:c.cost,delay:c.delay})
  }
  select(active)
}

export function landscapeSlot(){
  return '<div id="cost-surface" class="panel"></div>'
}
