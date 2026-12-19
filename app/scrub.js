// On a phone a pointerdown can begin a vertical scroll. Only a completed
// tap or deliberate horizontal movement should select an observation.
export function scrub(host,inspect,onSelect,beginTilt) {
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
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY}
    host.setPointerCapture(event.pointerId)
  },options)
  function track(event,up=false){
    if(!gesture||gesture.id!==event.pointerId)return
    const dx=Math.abs(event.clientX-gesture.x),dy=Math.abs(event.clientY-gesture.y)
    if(!gesture.moved){
      if(Math.max(dx,dy)<7){
        if(up){sample(event);gesture=null}
        return
      }
      gesture.moved=true
      if(dy>=dx){
        // A vertical gesture belongs to the page unless the chart has
        // explicitly captured the full viewport for camera movement.
        gesture.tilt=beginTilt?.()
        if(!gesture.tilt){gesture=null;return}
        host.classList?.add('fx-orbiting')
      }
    }
    if(gesture.tilt){
      // Allow normal finger drift. After a vertical lead-in, the user
      // can turn the camera freely without changing the inspected date.
      const turn=Math.sign(event.clientX-gesture.x)*Math.max(0,dx-12)
      gesture.tilt(gesture.y-event.clientY,turn)
    }
    else sample(event)
    if(up)reset(event)
  }
  host.addEventListener('pointermove',e=>track(e),options)
  host.addEventListener('pointerup',e=>track(e,true),options)
  function reset(e){
    if(e.pointerId!==gesture?.id)return
    gesture=null
    host.classList?.remove('fx-orbiting')
  }
  host.addEventListener('pointercancel',reset,options)
  host.addEventListener('lostpointercapture',reset,options)
  return ()=>controller.abort()
}
