// Chips on the exposure frame, placed in fixed lanes so they never trade
// places during a scrub. The tag that names the shown window travels along
// the lane above the frame; Best sits in that lane at its own window; Worst
// and Latest sit in the lane under the lip. Best, Worst and Latest step aside
// while a finger is down, and a chip whose window is the shown one gives way
// to the tag. The limit handle rides the limit sheet on the frame's left
// edge. The model and the flat chart both call place() with the same
// description of where things are, in host pixels.
const EDGE=8,GAP=8

export function labelLayer(host,targets){
  const sizes=new Map(),shown=new Map(),placed=[],dots=[]
  // A chip is measured again only when its own text or the host size
  // changed. The travelling tag holds one width per dataset (its min-width
  // fits the longest date), so a scrub frame never reads layout.
  function size(node,geo){
    const text=node.dataset.fixed?node.style.minWidth:node.textContent,k=geo.width+'x'+geo.height+':'+node.className
    let s=sizes.get(node)
    if(!s||s.text!==text||s.k!==k){s={text,k,w:node.offsetWidth,h:node.offsetHeight};sizes.set(node,s)}
    return s
  }
  function show(node,on){
    if(shown.get(node)===on)return
    shown.set(node,on)
    node.style.visibility=on?'':'hidden'
  }
  function put(node,x,y){
    node.style.transform='translate('+Math.round(x*2)/2+'px,'+Math.round(y*2)/2+'px)'
  }
  const clash=(a,x,w)=>x<a.x+a.w+GAP&&x+w+GAP>a.x
  // The free x in one lane nearest to want, or null when the lane is full.
  function slot(want,w,geo,lane){
    const low=EDGE,high=geo.width-EDGE-w,clamp=v=>Math.max(low,Math.min(high,v))
    let x=clamp(want)
    const taken=placed.filter(a=>a.lane===lane)
    if(!taken.some(a=>clash(a,x,w)))return x
    let best=null
    for(const a of taken)for(const c of [a.x-w-GAP,a.x+a.w+GAP]){
      if(c<low||c>high||taken.some(b=>clash(b,c,w)))continue
      if(best===null||Math.abs(c-want)<Math.abs(best-want))best=c
    }
    return best
  }
  const mark=(x,y)=>'M'+(x-2.5)+' '+y+'a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0Z'
  // A leader from the chip's near edge to the bar tip: straight down or up
  // when the chip sits over the bar, with one bend when it had to slide.
  function leader(box,tx,ty,above){
    const r=Math.min(10,box.h/2),ax=Math.max(box.x+r,Math.min(box.x+box.w-r,tx)),ay=above?box.y+box.h:box.y
    dots.push(mark(tx,ty))
    if(ax===tx)return 'M'+tx+' '+ay+'V'+ty
    const bend=ay+(above?1:-1)*Math.min(12,Math.abs(ty-ay)*.5)
    return 'M'+ax+' '+ay+'V'+bend+'L'+tx+' '+(bend+(above?1:-1)*Math.min(8,Math.abs(ty-bend)))+'V'+ty
  }
  function chip(node,geo,i,lane,lines){
    const bar=i>=0?geo.bar(i):null
    if(!bar){show(node,false);return null}
    const {w,h}=size(node,geo)
    if(!w){show(node,false);return null}
    const y=lane==='top'?geo.lanes.top-h:geo.lanes.bottom
    const x=slot(bar.x-w/2,w,geo,lane)
    if(x===null){show(node,false);return null}
    const box={x,y,w,h,lane}
    placed.push(box)
    put(node,x,y)
    show(node,true)
    if(lines)lines.push(leader(box,bar.x,lane==='top'?bar.tip-3:bar.tip+3,lane==='top'))
    return box
  }
  function place(geo){
    placed.length=dots.length=0
    const lines=[],[worst,best,latest]=geo.indices,at=geo.shown
    // The tag names the shown window and travels with it. While a finger is
    // down the kit's reading chip names it, so the tag steps aside.
    if(geo.held)show(targets.when,false)
    const tag=geo.held?null:chip(targets.when,geo,at,'top',null)
    const bar=at>=0?geo.bar(at):null
    let cue=''
    if(tag&&bar)cue='M'+bar.x+' '+(tag.y+tag.h)+'V'+geo.field.top
    // Fixed marks: hidden while a finger is down and when the tag is on them.
    const quiet=geo.held
    const want=[[0,worst,'bottom'],[2,latest,'bottom'],[1,best,'top']]
    for(const [k,i,lane] of want){
      const node=targets.marks[k]
      if(quiet||i===at||node.hidden||i<0)show(node,false)
      else chip(node,geo,i,lane,lines)
    }
    // The limit handle straddles the frame's left edge, centred on the sheet.
    const knob=targets.knob
    if(geo.limit!==null){
      const {w,h}=size(knob,geo),x=Math.max(EDGE,geo.field.left-w/2),y=Math.max(geo.field.top-h/2,Math.min(geo.field.bottom-h/2,geo.limit-h/2))
      put(knob,x,y)
      show(knob,true)
    }else show(knob,false)
    targets.ties[0].setAttribute('d',lines.join(''))
    targets.ties[1].setAttribute('d',dots.join(''))
    targets.ties[2].setAttribute('d',cue)
  }
  return {place}
}
