// Keep one navigator across scene rebuilds. The model uses degrees.
export function angleNavigator(host,onChange) {
  const control=document.createElement('div')
  control.className='fx-angles'
  control.setAttribute('role','group')
  control.setAttribute('aria-label','3D view. Drag the layers or use arrow keys. Home resets the view.')
  const chevron=(label,path)=>`<button type="button" aria-label="${label}" title="${label}"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`
  control.innerHTML=chevron('View from the left','M10 3 5 8l5 5')+`
    <button class="fx-angle-drag" type="button" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home">
      <svg width="30" height="26" viewBox="-15 -13 30 26" fill="#514593" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
        <path opacity=".58"/><path opacity=".82"/><path fill="#8170d8" fill-opacity=".6"/><path stroke="#a4ffef" stroke-width="1.8"/>
      </svg><span></span>
    </button>`+chevron('View from the right','M6 3l5 5-5 5')+'<output aria-live="polite"></output>'
  host.replaceChildren(control)
  const [left,handle,right]=control.querySelectorAll('button')
  handle.id='orbit'
  const paths=handle.querySelectorAll('path'), caption=handle.querySelector('span')
  const status=control.querySelector('output')
  const controller=new AbortController()
  const {signal}=controller
  // A small portrait turn reveals the front edge without merging the lanes.
  const portrait=matchMedia('(max-width: 530px) and (orientation:portrait)')
  let initial=portrait.matches?[15,49]:[16,30]
  let [yaw,pitch]=initial,gesture,skipClick=false,canAlign=true
  const home=()=>yaw===initial[0]&&pitch===initial[1]
  const restore=(immediate=false)=>set(...initial,immediate)
  function render(){
    // Same orthographic projection as surface.js, with the near edge in mint.
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180
    const project=(x,y,z)=>[
      x-z*Math.tan(a),
      z*Math.sin(b)-y*Math.cos(b)
    ].map(n=>n.toFixed(2)).join(' ')
    for(const [i,y] of [-5,0,5].entries()){
      const front='M'+project(-9,y,6)+'L'+project(9,y,6)
      paths[i].setAttribute('d',front+'L'+project(9,y,-6)+'L'+project(-9,y,-6)+'Z')
      if(i===2)paths[3].setAttribute('d',front)
    }
    left.setAttribute('aria-pressed',String(yaw===-30&&pitch===35))
    right.setAttribute('aria-pressed',String(yaw===30&&pitch===35))
    caption.textContent=!pitch?'Depth':!home()?'Reset':canAlign?'Align':'Tilt'
    const action=!pitch?'Restore 3D depth':!home()?'Reset view':canAlign?'Align all four returns at zero':'Tilt to a high view'
    handle.setAttribute('aria-label',action)
    handle.title=action+' · Drag to rotate or use arrow keys'
    if(!gesture) status.value=(yaw?Math.abs(yaw)+'° '+(yaw<0?'left':'right'):'Centered')+', '+pitch+'° elevation'
  }
  function set(a,b,immediate=false){
    const x=Math.max(-35,Math.min(35,Math.round(a)))
    const y=canAlign&&x===0&&b===0?0:Math.max(10,Math.min(65,Math.round(b)))
    if(x===yaw&&y===pitch)return
    yaw=x
    pitch=y
    render()
    onChange(yaw,pitch,immediate||!!gesture)
  }
  left.onclick=()=>set(-30,35)
  right.onclick=()=>set(30,35)
  handle.onclick=e=>{
    if(!skipClick||!e.detail){
      if(home())set(0,canAlign?0:60)
      else restore()
    }
    skipClick=false
  }
  control.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const step=e.shiftKey?1:5
    const next={ArrowLeft:[yaw-step,pitch],ArrowRight:[yaw+step,pitch],
      ArrowDown:[yaw,pitch-step],ArrowUp:[yaw,pitch+step],Home:initial}[e.key]
    if(next){
      e.preventDefault()
      set(...next)
    }
  }
  function bind(node,onChart=false){
    const options={capture:true,signal}
    node.addEventListener('pointerdown',e=>{
      if(host.hidden||gesture||!e.isPrimary||e.button!==0)return
      if(onChart&&(!e.shiftKey||e.target!==node))return
      e.stopImmediatePropagation()
      node.setPointerCapture(e.pointerId)
      skipClick=false
      gesture={node,id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
    },options)
    function track(e) {
      const g=gesture
      if(!g||g.node!==node||g.id!==e.pointerId)return
      e.stopImmediatePropagation()
      const dx=e.clientX-g.x,dy=e.clientY-g.y
      if(!g.moved&&Math.hypot(dx,dy)<5)return
      g.moved=true
      const rate=onChart ? .25 : .45
      set(g.yaw-dx*rate,g.pitch+dy*rate)
    }
    node.addEventListener('pointermove',track,options)
    function end(e){
      const g=gesture
      if(!g||g.node!==node||g.id!==e.pointerId)return
      if(e.type==='pointerup')track(e)
      gesture=null
      if(g.moved){
        skipClick=node===handle
        render()
      }
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(type,end,options)
  }
  portrait.addEventListener('change',()=>{
    const wasHome=home()
    initial=portrait.matches?[15,49]:[16,30]
    if(wasHome)restore(true)
    else render()
  },{signal})
  handle.addEventListener('touchmove',e=>{
    if(e.touches.length===1&&e.cancelable)e.preventDefault()
  },{passive:false,signal})
  bind(handle)
  render()
  return {
    set,home,restore,
    allowAlignment(available){
      canAlign=available
      if(!available&&!pitch)restore(true)
      render()
    },
    get yaw(){return yaw},
    get pitch(){return pitch},
    // Optional, bind once. Keep host.hidden in sync with flat mode.
    bindPlot(node){
      bind(node,true)
    },
    destroy(){
      controller.abort()
      control.remove()
    }
  }
}
