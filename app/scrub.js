// On a phone a pointerdown can begin a vertical scroll. Only a completed
// tap or deliberate horizontal movement should select an observation.
export function scrub(host,inspect,onSelect,beginTilt) {
  const controller=new AbortController()
  const options={signal:controller.signal}
  const view=host.ownerDocument?.defaultView
  let gesture,frame=null
  function unschedule(){
    if(frame!==null)view.cancelAnimationFrame(frame)
    frame=null
  }
  function sample(event) {
    const hit=inspect(event,gesture.last==null&&!gesture.moved)
    if(!hit||hit.index===gesture.last)return
    gesture.last=hit.index
    if(hit.step)gesture=null
    onSelect(hit.index,hit.step)
  }
  host.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0||event.target!==host)return
    if(gesture)return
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
      }else if(event.pointerType==='touch'){
        host.classList?.add('fx-scanning')
      }
    }
    // Decide the gesture from its first movement. Only the most recent
    // position matters for drawing. A release always wins over a queued move.
    if(up||!view){
      unschedule()
      paint(event)
      if(up)reset(event)
    }else{
      gesture.latest=event
      if(frame===null)frame=view.requestAnimationFrame(()=>{
        frame=null
        paint(gesture.latest)
      })
    }
  }
  function paint(event){
    if(gesture.tilt){
      const dx=Math.abs(event.clientX-gesture.x)
      // Allow normal finger drift. After a vertical lead-in, the user
      // can turn the camera freely without changing the inspected date.
      const turn=Math.sign(event.clientX-gesture.x)*Math.max(0,dx-12)
      gesture.tilt(gesture.y-event.clientY,turn)
    }
    else sample(event)
  }
  host.addEventListener('pointermove',e=>track(e),options)
  host.addEventListener('pointerup',e=>track(e,true),options)
  function reset(e){
    if(e.pointerId!==gesture?.id)return
    unschedule()
    gesture=null
    host.classList?.remove('fx-orbiting')
    host.classList?.remove('fx-scanning')
  }
  host.addEventListener('pointercancel',reset,options)
  host.addEventListener('lostpointercapture',reset,options)
  return ()=>{unschedule();controller.abort()}
}
