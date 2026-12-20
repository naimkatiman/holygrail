import { icon, multiple, exact, day, time } from './ui.js'

export const railInspector = `<div class="rail-inspector" role="group" aria-label="Scored exits">
  <div class="rail-selection">
    <div class="rail-readout">
      <span><span class="rail-id"></span><span class="rail-short">Selected exit</span><b class="rail-index"></b></span>
      <span>Trade net <b class="rail-result"></b></span>
      <span class="rail-running">Running net <b class="rail-total"></b></span>
    </div>
    <div class="rail-scrub">
      <button type="button" aria-label="Previous scored exit">${icon('left')}</button>
      <input aria-label="Scored exit" type="range" min="1" step="1">
      <button type="button" aria-label="Next scored exit">${icon('right')}</button>
    </div>
    <button type="button" class="rail-open">Inspect exit ${icon('arrow',16)}</button>
  </div>
</div>`

// A touch release can synthesize a click after the chart has been scrubbed.
// Stable handlers let the same plot rebind on resize without stacking listeners.
const gestures = new WeakMap()
function scrub(e) {
  const el=e.currentTarget
  if(e.type==='pointerdown' && e.isPrimary) gestures.set(el,{id:e.pointerId,x:e.clientX})
  const drag=gestures.get(el)
  if(!drag)return
  if(e.type==='click'||e.type==='pointercancel'){
    gestures.delete(el)
    if(e.type==='click'&&drag.moved&&e.detail) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  } else if(drag.id===e.pointerId && Math.abs(e.clientX-drag.x)>5) drag.moved=true
}

// With a scene the selection is drawn by the stage: scene.point(i,p) places
// it and scene.clear() drops the hover. Without one the pins are laid over
// the flat plot at x(i), y(value).
export function bindRail(el,points,x,y,openRow,selection=null,scene=null) {
  const rail=el.closest('.plot-panel,.sp-stage').querySelector('.rail-inspector')
  const track=rail.querySelector('input'), inspect=rail.querySelector('.rail-open')
  const [prev,next]=rail.querySelectorAll('.rail-scrub button')
  const last=points.length-1
  const selected=selection?.id==null?-1:points.findIndex(p=>p.id===selection.id)
  const initial=selected>0?selected:last
  const tooltip=el.querySelector('.tooltip'), ruler=el.querySelector('.cross')
  track.max=String(last)
  const pin=document.createElement('span'), tag=document.createElement('span')
  tag.className='cost-pin'
  tag.setAttribute('aria-hidden','true')
  tag.innerHTML='<time></time><b></b><span></span>'
  const [date,net,fees]=tag.children
  pin.className='rail-pin'
  pin.setAttribute('aria-hidden','true')
  if(!scene){
    el.append(pin,tag)
    for(const event of ['pointerdown','pointermove','pointerup','pointercancel','click']) el.addEventListener(event,scrub,true)
  }

  const width=el.clientWidth, span=tag.offsetWidth
  function sync(i) {
    const p=points[i]
    if(!p?.order)return
    if(selection)selection.id=p.id
    const result=multiple(p.order.net), total=multiple(p.net), cost=multiple(p.cost,false)
    if(scene)scene.point(i,p)
    else{
      pin.style.left=x(i)+'px'
      pin.style.top=y(p.gross)+'px'
      pin.style.height=(y(p.net)-y(p.gross))+'px'
      date.textContent=day(p.t)+' · '+time(p.t)
      net.textContent=total+' net'
      fees.textContent=cost+' costs'
      const mark=x(i)
      const origin=Math.max(2,Math.min(mark-span/2,width-span-2))
      tag.style.setProperty('--guide',(mark-origin-1)+'px')
      tag.style.left=origin+'px'
      tag.style.setProperty('--lead',Math.max(0,y(p.gross)-29)+'px')
    }
    track.value=i
    track.style.setProperty('--pct',(last===1?100:100*(i-1)/(last-1))+'%')
    track.setAttribute('aria-valuetext',`Exit ${i} of ${last}, ${exact(p.t)}, trade net ${result}, running net ${total}, costs so far ${cost}`)
    prev.disabled=i===1
    next.disabled=i===last
    rail.querySelector('.rail-index').textContent=`${i} of ${last}`
    const id=rail.querySelector('.rail-id')
    id.textContent=id.title=p.id
    rail.querySelector('.rail-total').textContent=total
    rail.querySelector('.rail-result').textContent=result
    inspect.title=inspect.ariaLabel='Inspect '+p.id
  }
  function stepTo(i) {
    // The slider can have focus with a stationary pointer still over the plot.
    if(tooltip&&ruler)tooltip.hidden=ruler.hidden=true
    scene?.clear()
    sync(i)
  }
  track.oninput=()=>stepTo(+track.value)
  for(const button of [prev,next])button.onclick=()=>{
    stepTo(+track.value+(button===prev?-1:1))
    if(button.disabled)track.focus({preventScroll:true})
  }
  inspect.onclick=()=>openRow(points[+track.value].id)
  track.onkeydown=e=>{
    if(e.key!=='Enter')return
    e.preventDefault()
    if(!e.repeat)inspect.click()
  }
  sync(initial)
  return sync
}
