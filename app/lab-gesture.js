// What the model and the flat map both hand to the kit's scrubber. The marker
// is the costs being tested. A sideways drag moves it along the cost axis and
// never scrolls the page; a mouse drag also follows the pointer across the
// delay rows (a finger keeps its delay, the bar's stepper changes it); a tap
// sets both. Arrow keys, Page keys, Home and End step the cost in 0.5 bps.
// locate(event) maps a pointer to grid units {u,v} on the map or null.
export const KEY_STEP=.5

export function markScrub(handlers,locate,anchor){
  const pointer=event=>event&&'pointerType' in event
  function go(p,event,how){
    if(!pointer(event)){
      if(event&&event.type==='keydown')handlers.pickCost(p*handlers.most(),how)
      return
    }
    if(event.type==='pointercancel')return
    const at=locate(event,how==='tap')
    if(!at)return
    if(event.pointerType==='mouse'||how==='tap')handlers.pickGrid(at.u,at.v,how)
    else handlers.pickGrid(at.u,null,how)
  }
  return {
    label:handlers.label,
    steps:()=>Math.round(handlers.most()/KEY_STEP)+1,
    position:()=>handlers.most()>0?handlers.cost()/handlers.most():0,
    start(p,event){handlers.quiet(true);handlers.grip(true);go(p,event,'drag')},
    move(p,event){go(p,event,'drag')},
    end(p,event){go(p,event,'drag');handlers.grip(false);handlers.quiet(false);handlers.settle()},
    tap(p,event){go(p,event,'tap');handlers.settle()},
    hover(p,event){handlers.preview(p===null?null:locate(event,true))},
    read:handlers.read,
    anchor
  }
}
