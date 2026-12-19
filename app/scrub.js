// On a phone a pointerdown can begin a vertical scroll. Only a completed
// tap or deliberate horizontal movement should select an observation.
export function scrub(host,inspect,onSelect) {
  const controller=new AbortController()
  const options={signal:controller.signal}
  let gesture
  function sample(event) {
    const hit=inspect(event,gesture.last==null&&!gesture.moved)
    if(!hit||hit.index===gesture.last)return
    gesture.last=hit.index
    if(hit.step)gesture=null
    onSelect(hit.index,hit.step)
  }
  host.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0||event.target!==host)return
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,drag:event.pointerType==='mouse'}
    host.setPointerCapture(event.pointerId)
    if(gesture.drag)sample(event)
  },options)
  function track(event,up=false){
    if(!gesture||gesture.id!==event.pointerId)return
    const dx=Math.abs(event.clientX-gesture.x),dy=Math.abs(event.clientY-gesture.y)
    if(dx>=7)gesture.moved=true
    if(!gesture.drag){
      if(dy>=7&&dy>=dx){gesture=null;return}
      if(dx<7&&!up)return
      gesture.drag=true
    }
    sample(event)
    if(up)gesture=null
  }
  host.addEventListener('pointermove',e=>track(e),options)
  host.addEventListener('pointerup',e=>track(e,true),options)
  const reset=e=>{if(e.pointerId===gesture?.id)gesture=null}
  host.addEventListener('pointercancel',reset,options)
  host.addEventListener('lostpointercapture',reset,options)
  return ()=>controller.abort()
}
