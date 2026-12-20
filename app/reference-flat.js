import { scrubber } from './scrub.js'
import { labelLayer } from './reference-labels.js'
import { sizes, field, modeOf, calendar } from './reference-parts.js'
import { levels } from '../lib/levels.js'

// Space the headline, the controls and the chip lanes claim, measured from
// the page, so the frame and its lanes always clear them. A portrait phone
// stacks headline, frame and controls; a landscape phone puts the headline
// and controls in a column on the left of the frame; wider screens seat the
// frame under the headline. Value labels sit on the right of the frame and
// the limit handle straddles its left edge. In explore mode the headline and
// the bar step aside: the frame fills the screen between Close and the strip.
const LANE=42,NARROW=40
export function frameOf(host,targets,size,mode,exploring=false){
  const base=host.getBoundingClientRect(),head=targets.head.getBoundingClientRect(),bar=targets.bar.getBoundingClientRect()
  if(exploring)return {top:(mode==='compact'?134:100)+LANE,bottom:112+LANE,left:mode==='wide'?Math.max(120,size.width*.08):30,right:mode==='wide'?Math.max(90,size.width*.06):46}
  if(mode==='short')return {top:Math.max(64,head.top-base.top)+NARROW-6,bottom:NARROW+4,left:Math.max(head.right,bar.right)-base.left+36,right:48}
  const lane=mode==='compact'?NARROW:LANE
  const top=head.bottom-base.top+lane+(mode==='compact'?2:14),bottom=Math.max(0,base.top+size.height-bar.top)+lane+(mode==='compact'?2:10)
  return mode==='compact'?{top,bottom,left:34,right:46}:{top,bottom,left:Math.max(96,size.width*.07),right:Math.max(84,size.width*.055)}
}

// What both the model and the flat chart hand to the kit's scrubber: p runs
// from the first window (0) to the latest (1), one stop per window. A press
// silences the headline's status so only the settled reading is spoken.
export function scrubbing(handlers,count,hover,anchor){
  const last=()=>Math.max(1,count()-1)
  const pick=p=>{const i=Math.round(p*last());if(i!==handlers.current())handlers.select(i)}
  return {
    label:'Window ending',steps:count,position:()=>Math.max(0,handlers.current())/last(),
    start(p){handlers.quiet(true);handlers.hold(true);pick(p)},move:pick,end(p){pick(p);handlers.hold(false);handlers.quiet(false)},tap:pick,
    hover:(p,event)=>hover(p===null?null:Math.round(p*last()),event),
    read:handlers.read,anchor
  }
}

export const pct=v=>{const n=Math.round(v*1e4)/100;return (n>0?'+':n<0?'−':'')+Math.abs(n)+'%'}

// Flat chart for Lite, for browsers without WebGL and after a lost context:
// the same frame seen straight on, with the same slots, scale, limit, cords,
// chips, gestures and selection as the model.
export function flatChart(host,targets,handlers){
  const svg=host.querySelector('svg'),labels=labelLayer(host,targets)
  let data=null,selected=-1,hovered=-1,held=false,area=null
  const shown=()=>hovered>=0?hovered:selected
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(w<2||h<2||!data)return
    const mode=modeOf({width:w,height:h},{width:innerWidth,height:innerHeight}),inset=frameOf(host,targets,{width:w,height:h},mode)
    const roomW=Math.max(40,w-inset.left-inset.right),roomH=Math.max(40,h-inset.top-inset.bottom)
    const d=sizes(mode,roomW/roomH),slots=data.dates.length,f=field(d,slots,data.lo,data.hi)
    const s=Math.min(roomW/(d.x1-d.x0),roomH/(d.yt-d.yb))
    const cx=inset.left+roomW/2-(d.x0+d.x1)/2*s,cy=inset.top+roomH/2+(d.yb+d.yt)/2*s
    const X=x=>cx+x*s,Y=y=>cy-y*s,n=v=>Math.max(0,v).toFixed(1)
    const steps=data.steps,y0=Y(f.y0),pitch=f.u*s,wide=Math.max(1.5,pitch*.68)
    const on=data.limit<=-data.lo+1e-12,limitY=Y(f.y(-data.limit))
    let body='<rect class="fx-case" x="'+X(d.x0)+'" y="'+Y(d.yt)+'" width="'+n((d.x1-d.x0)*s)+'" height="'+n((d.yt-d.yb)*s)+'" rx="'+n(d.bevel*2.2*s)+'"/>'
      +'<rect class="fx-field" x="'+X(d.in0)+'" y="'+Y(d.top)+'" width="'+n((d.in1-d.in0)*s)+'" height="'+n((d.top+d.mb)*s)+'" rx="'+n(d.bevel*.8*s)+'"/>'
    for(const v of levels(data.lo,data.hi,mode==='wide'?6:4))if(v)body+='<path class="fx-grid" d="M'+X(d.in0)+' '+Y(f.y(v)).toFixed(1)+'H'+X(d.in1)+'"/>'
    if(on)body+='<rect class="fx-under" x="'+X(d.in0)+'" y="'+limitY+'" width="'+n((d.in1-d.in0)*s)+'" height="'+n(Y(-d.mb)-limitY)+'"/>'
    for(const lane of data.lanes){
      let line=''
      for(let t=lane.steps;t<slots;t++)line+=(t>lane.steps?'L':'M')+X(f.x(t)).toFixed(1)+' '+Y(f.y(lane.values[t])).toFixed(1)
      body+='<path class="fx-cord" style="stroke:'+lane.tone+'" d="'+line+'"/>'
    }
    const at=shown(),slot=at>=0?at+steps:-1
    if(at>=0)body+='<path class="fx-rod" d="M'+X(f.x(slot))+' '+Y(d.top)+'V'+Y(-d.mb)+'"/>'
    data.values.forEach((v,i)=>{
      const w_=i===at?wide*1.55:wide,x=X(f.x(i+steps))-w_/2,tall=Math.max(1.5,Math.abs(v)*f.K*s),gain=v>=0
      const kind=(gain?'gain':'loss')+(i===at?' now':'')
      body+='<rect class="fx-col '+kind+'" x="'+x.toFixed(1)+'" width="'+w_.toFixed(1)+'" y="'+(gain?y0-tall:y0).toFixed(1)+'" height="'+tall.toFixed(1)+'" rx="'+Math.min(2,w_*.25).toFixed(1)+'"/>'
      if(on&&!gain&&y0+tall>limitY)body+='<rect class="fx-col deep'+(i===at?' now':'')+'" x="'+x.toFixed(1)+'" width="'+w_.toFixed(1)+'" y="'+limitY.toFixed(1)+'" height="'+(y0+tall-limitY).toFixed(1)+'"/>'
    })
    body+='<rect class="fx-deck" x="'+X(d.in0)+'" y="'+(y0-2)+'" width="'+n((d.in1-d.in0)*s)+'" height="4" rx="2"/>'
    if(on)body+='<path class="fx-sheet-line" d="M'+X(d.in0)+' '+limitY+'H'+X(d.in1)+'"/>'
    if(at>=0)for(const lane of data.lanes){
      const v=lane.values[slot]
      if(Number.isFinite(v))body+='<circle class="fx-dot" style="fill:'+lane.tone+'" cx="'+X(f.x(slot))+'" cy="'+Y(f.y(v)).toFixed(1)+'" r="'+(d.compact?3.5:3)+'"/>'
    }
    // Value levels on the right of the frame, months and the rate in the lip.
    for(const v of levels(data.lo,data.hi,mode==='wide'?6:4))body+='<text class="fx-level'+(v?'':' zero')+'" x="'+(X(d.x1)+7)+'" y="'+(Y(f.y(v))+4.5).toFixed(1)+'">'+pct(v)+'</text>'
    for(const mark of calendar(data.dates,d.compact))body+='<text class="fx-date" x="'+X(f.x(mark.slot))+'" y="'+(Y(d.dateY)+16).toFixed(1)+'" text-anchor="middle">'+mark.text+'</text>'
    const span=data.high-data.low,rateY=r=>Y(d.pathLow+(d.pathHigh-d.pathLow)*(span>0?(r-data.low)/span:.5))
    let line=''
    for(let t=0;t<slots;t++)line+=(t?'L':'M')+X(f.x(t)).toFixed(1)+' '+rateY(data.rates[t]).toFixed(1)
    body+='<path class="fx-rate" d="'+line+'"/>'
    if(at>=0){
      let leg=''
      for(let t=at;t<=slot;t++)leg+=(t>at?'L':'M')+X(f.x(t)).toFixed(1)+' '+rateY(data.rates[t]).toFixed(1)
      const a=X(f.x(at)),b=X(f.x(slot)),top=Y(d.pathHigh)-4,low=Y(d.pathLow)+4
      body+='<path class="fx-leg '+(data.values[at]>=0?'gain':'loss')+'" d="'+leg+'"/><path class="fx-clamp" d="M'+a+' '+top+'V'+low+'H'+b+'V'+top+'"/>'
    }
    svg.innerHTML=body
    area={left:X(d.in0),right:X(d.in1),zero:y0,K:f.K*s,x:t=>X(f.x(t))}
    const bar=i=>{
      const v=data.values[i]
      if(v===undefined)return null
      const tall=Math.abs(v)*f.K*s
      return {x:X(f.x(i+steps)),tip:v>=0?y0-tall:y0+tall,root:y0,gain:v>=0}
    }
    labels.place({width:w,height:h,compact:d.compact,bar,shown:at,held,indices:data.indices,limit:on?limitY:null,
      field:{left:X(d.in0),right:X(d.in1),top:Y(d.top),bottom:Y(-d.mb)},lanes:{top:Y(d.yt)-6,bottom:Y(d.yb)+6}})
  }
  function hover(i){
    if(i===hovered)return
    hovered=i
    host.style.cursor=i<0?'':'pointer'
    handlers.preview(i<0?null:i)
    layout()
  }
  // Sideways selects and vertical scrolls, as on the model: the same scrubber.
  const count=()=>data?data.values.length:1
  const own={...handlers,hold:on=>{held=on;layout()}}
  const scrub=scrubber(host,{...scrubbing(own,count,(i,event)=>hover(i===null?-1:i),()=>{
    const at=shown()
    if(at<0||!area)return null
    const v=data.values[at]
    return [area.x(at+data.steps),area.zero-Math.max(0,v)*area.K]
  }),relay:targets.marks,span:()=>{
    if(!area||!data)return [0,0,host.clientWidth,0]
    return [area.x(data.steps),area.zero,area.x(data.dates.length-1),area.zero]
  }})
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;hovered=-1;layout()},
    point(i){if(i!==selected){selected=i;layout()}scrub.sync()},
    limit(value){data.limit=value;layout()},
    grip(){layout()},
    // The loss, in percent, at a pointer height on the limit.
    reach(clientY){return area?(clientY-host.getBoundingClientRect().top-area.zero)/area.K*100:0},
    clear(){hover(-1)},
    destroy(){
      watch.disconnect()
      scrub.destroy()
      host.style.cursor=''
      svg.innerHTML=''
    }
  }
}
