import { scrubber } from './scrub.js'
import { labelLayer } from './reference-labels.js'
import { sizes, field, modeOf, calendar, ranked } from './reference-parts.js'
import { levels } from '../lib/levels.js'

// Air in px the scale keeps above the highest and below the lowest change,
// so the Best and Worst chips sit next to their bars without covering any.
export const AIR=40

// Space the headline, the controls, the value labels, the month row and the
// limit handle claim, measured from the page, so the frame always clears
// them. A portrait phone stacks headline, frame and periods; a landscape
// phone puts the headline and periods in a column left of the frame; wider
// screens seat the frame under the headline. Value labels sit left of the
// frame, the limit handle in the gutter on its right. In explore mode the
// headline and the bar step aside: the frame fills the screen between Close
// and the strip.
const BELOW=30
export function frameOf(host,targets,size,mode,exploring=false){
  const base=host.getBoundingClientRect(),head=targets.head.getBoundingClientRect(),bar=targets.bar.getBoundingClientRect()
  const wide=mode==='wide'
  if(exploring)return {top:(mode==='compact'?134:100)+8,bottom:112+BELOW,left:wide?Math.max(90,size.width*.06):42,right:wide?Math.max(120,size.width*.08):70}
  if(mode==='short')return {top:Math.max(64,head.top-base.top)+6,bottom:BELOW+2,left:Math.max(head.right,bar.right)-base.left+54,right:70}
  if(mode==='compact')return {top:head.bottom-base.top+10,bottom:Math.max(0,base.top+size.height-bar.top)+BELOW+2,left:50,right:68}
  // Desktop: the periods sit at the top right beside the headline when there
  // is room, otherwise under the frame.
  const low=bar.top>base.top+size.height/2
  return {top:Math.max(head.bottom,low?0:bar.bottom)-base.top+22,bottom:low?Math.max(0,base.top+size.height-bar.top)+BELOW+10:96,
    left:Math.max(84,size.width*.06),right:Math.max(124,size.width*.08)}
}

// What both the model and the flat chart hand to the kit's scrubber: p runs
// from the first window (0) to the latest (1), one stop per window. A press
// silences the headline's status so only the settled reading is spoken.
// The kit's chip stays 1.6 s after a release or a tap and then fades, so the
// Best, Worst and Latest marks wait until it has gone before they return.
// release() is for the view's destroy: the wait is dropped and hold is never
// called again, so nothing lays out a chart that has left the page.
export const LINGER=1800
export function scrubbing(handlers,count,hover,anchor){
  const last=()=>Math.max(1,count()-1)
  const pick=p=>{const i=Math.round(p*last());if(i!==handlers.current())handlers.select(i)}
  let timer=0,gone=false
  const hold=on=>{clearTimeout(timer);if(gone)return;if(on)handlers.hold(true);else timer=setTimeout(()=>{if(!gone)handlers.hold(false)},LINGER)}
  return {
    label:'Window ending',steps:count,position:()=>Math.max(0,handlers.current())/last(),
    start(p){handlers.quiet(true);hold(true);pick(p)},move:pick,end(p){pick(p);hold(false);handlers.quiet(false)},tap(p){hold(true);pick(p);hold(false)},
    hover:(p,event)=>hover(p===null?null:Math.round(p*last()),event),
    read:handlers.read,anchor,
    release(){gone=true;clearTimeout(timer)}
  }
}

// The headline's status speaks a committed selection once. A finger press
// and a mouse hover both silence it, and the hover's last write, back to the
// selection, lands before it speaks again, so moving over the bars and
// leaving them says nothing.
export function headline(node,show,current){
  let pressed=false,hovering=false
  const live=()=>node.setAttribute('aria-live',pressed||hovering?'off':'polite')
  return {
    quiet(on){pressed=on;live()},
    preview(i){
      hovering=i!==null
      if(hovering)live()
      show(hovering?i:current())
      if(!hovering)live()
    }
  }
}

export const pct=v=>{const n=Math.round(v*1e4)/100;return (n>0?'+':n<0?'−':'')+Math.abs(n)+'%'}

// Flat chart for Lite, for browsers without WebGL and after a lost context:
// the same frame seen straight on, with the same slots, ranked row, scale,
// limit, chips, gestures and selection as the model.
export function flatChart(host,targets,handlers){
  const svg=host.querySelector('svg'),labels=labelLayer(host,targets)
  let data=null,selected=-1,hovered=-1,held=false,area=null,order=[],rankOf=[]
  const shown=()=>hovered>=0?hovered:selected
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(w<2||h<2||!data)return
    const mode=modeOf({width:w,height:h},{width:innerWidth,height:innerHeight}),inset=frameOf(host,targets,{width:w,height:h},mode)
    const roomW=Math.max(40,w-inset.left-inset.right),roomH=Math.max(40,h-inset.top-inset.bottom)
    const d=sizes(mode,roomW/roomH),slots=data.dates.length
    const s=Math.min(roomW/(d.x1-d.x0),roomH/(d.yt-d.yb)),f=field(d,slots,data.lo,data.hi,AIR/s)
    const cx=inset.left+roomW/2-(d.x0+d.x1)/2*s,cy=inset.top+roomH/2+(d.yb+d.yt)/2*s
    const X=x=>cx+x*s,Y=y=>cy-y*s,n=v=>Math.max(0,v).toFixed(1)
    const steps=data.steps,y0=Y(f.y0),pitch=f.u*s,wide=Math.max(2,pitch*(d.compact?.8:.7)),m=order.length,rp=f.pitch(m)*s
    const limitY=Y(f.y(-data.limit)),most=mode==='wide'?6:5
    let body='<rect class="fx-case" x="'+X(d.x0)+'" y="'+Y(d.yt)+'" width="'+n((d.x1-d.x0)*s)+'" height="'+n((d.yt-d.yb)*s)+'" rx="'+n(d.bevel*2.4*s)+'"/>'
      +'<rect class="fx-field" x="'+X(d.in0)+'" y="'+Y(d.top)+'" width="'+n((d.in1-d.in0)*s)+'" height="'+n((d.top+d.mb)*s)+'" rx="'+n(d.bevel*.7*s)+'"/>'
      +'<rect class="fx-case" x="'+X((d.t1+d.r0)/2-d.gap*.17)+'" y="'+Y(d.top)+'" width="'+n(d.gap*.34*s)+'" height="'+n((d.top+d.mb)*s)+'"/>'
    for(const v of levels(data.lo,data.hi,most))if(v)body+='<path class="fx-grid" d="M'+X(d.in0)+' '+Y(f.y(v)).toFixed(1)+'H'+X(d.in1)+'"/>'
    body+='<rect class="fx-under" x="'+X(d.in0)+'" y="'+limitY.toFixed(1)+'" width="'+n((d.in1-d.in0)*s)+'" height="'+n(Y(-d.mb)-limitY)+'"/>'
    const at=shown(),slot=at>=0?at+steps:-1,picked=at>=0?rankOf[at]:-1
    const column=(x,bw,v,now)=>{
      const tall=Math.max(1.5,Math.abs(v)*f.K*s),gain=v>=0,kind=(gain?'gain':'loss')+(now?' now':'')
      let out='<rect class="fx-col '+kind+'" x="'+(x-bw/2).toFixed(1)+'" width="'+n(bw)+'" y="'+(gain?y0-tall:y0).toFixed(1)+'" height="'+n(tall)+'" rx="'+Math.min(2,bw*.25).toFixed(1)+'"/>'
      if(!gain&&y0+tall>limitY)out+='<rect class="fx-col deep'+(now?' now':'')+'" x="'+(x-bw/2).toFixed(1)+'" width="'+n(bw)+'" y="'+limitY.toFixed(1)+'" height="'+n(y0+tall-limitY)+'"/>'
      return out
    }
    if(at>=0){
      // A lit column behind the shown window and behind its rank.
      const fieldTop=Y(d.H).toFixed(1),fieldH=n(d.H*s),cw=Math.min(pitch,Math.max(pitch*.9,8)),rw=Math.max(rp,6)
      body+='<rect class="fx-lane" x="'+(X(f.x(slot))-cw/2).toFixed(1)+'" y="'+fieldTop+'" width="'+n(cw)+'" height="'+fieldH+'"/>'
      body+='<rect class="fx-lane" x="'+(X(f.rank(picked,m))-rw/2).toFixed(1)+'" y="'+fieldTop+'" width="'+n(rw)+'" height="'+fieldH+'"/>'
      const v=data.values[at],top=v>=0?y0-Math.abs(v)*f.K*s:y0
      if(top>Y(d.top)+1)body+='<path class="fx-rod" d="M'+X(f.x(slot))+' '+Y(d.top)+'V'+top.toFixed(1)+'"/>'
    }
    data.values.forEach((v,i)=>{if(i!==at)body+=column(X(f.x(i+steps)),wide,v,false)})
    order.forEach((i,k)=>{if(k!==picked)body+=column(X(f.rank(k,m)),Math.max(1,rp),data.values[i],false)})
    if(at>=0){
      body+=column(X(f.x(slot)),wide*(d.compact?1.2:1.3),data.values[at],true)
      body+=column(X(f.rank(picked,m)),Math.max(2.4,rp),data.values[at],true)
      for(const x of [X(f.x(slot)),X(f.rank(picked,m))])body+='<rect class="fx-mark" x="'+(x-d.caret*s).toFixed(1)+'" y="'+(Y(d.top+d.bw*.5)-2).toFixed(1)+'" width="'+n(d.caret*2*s)+'" height="4" rx="2"/>'
    }
    body+='<rect class="fx-deck" x="'+X(d.in0)+'" y="'+(y0-2)+'" width="'+n((d.in1-d.in0)*s)+'" height="4" rx="2"/>'
    body+='<path class="fx-sheet-line" d="M'+X(d.in0)+' '+limitY.toFixed(1)+'H'+X(d.in1)+'"/>'
    // Value levels left of the frame, months and the ranked field's name under it.
    for(const v of levels(data.lo,data.hi,most))body+='<text class="fx-level'+(v?'':' zero')+'" x="'+(X(d.x0)-7)+'" y="'+(Y(f.y(v))+4.5).toFixed(1)+'" text-anchor="end">'+pct(v)+'</text>'
    const under=(Y(d.yb)+18).toFixed(1)
    body+='<text class="fx-date" x="'+X((d.r0+d.r1)/2)+'" y="'+under+'" text-anchor="middle">Ranked</text>'
    for(const mark of calendar(data.dates,d.compact))body+='<text class="fx-date" x="'+X(f.x(mark.slot))+'" y="'+under+'" text-anchor="middle">'+mark.text+'</text>'
    // The bracket in the lip spans the shown window's days.
    if(at>=0){
      const a=X(f.x(at)).toFixed(1),b=X(f.x(slot)).toFixed(1),mid=Y(-d.mb-d.lip*.5),reach=Math.max(3,d.lip*.26*s)
      body+='<path class="fx-clamp" d="M'+a+' '+(mid-reach).toFixed(1)+'V'+(mid+reach).toFixed(1)+'H'+b+'V'+(mid-reach).toFixed(1)+'"/>'
    }
    svg.innerHTML=body
    area={zero:y0,K:f.K*s,x:t=>X(f.x(t)),floor:f.y0/f.K*100}
    const bar=i=>{
      const v=data.values[i]
      if(v===undefined)return null
      const tall=Math.abs(v)*f.K*s
      return {x:X(f.x(i+steps)),tip:v>=0?y0-tall-2:y0+tall+2,root:y0,gain:v>=0}
    }
    labels.place({width:w,height:h,compact:d.compact,bar,shown:at,held,indices:data.indices,limit:limitY,
      field:{left:X(d.in0),right:X(d.in1),top:Y(d.top),bottom:Y(-d.mb)},plot:{left:X(d.t0),right:X(d.t1)},frame:{right:X(d.x1)},
      lanes:{top:Y(f.y(data.top))-2,bottom:Y(f.y(data.bottom))+2}})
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
  const gestures=scrubbing(own,count,(i,event)=>hover(i===null?-1:i),()=>{
    const at=shown()
    if(at<0||!area)return null
    const v=data.values[at]
    return [area.x(at+data.steps),area.zero-Math.max(0,v)*area.K]
  })
  const scrub=scrubber(host,{...gestures,relay:targets.marks,span:()=>{
    if(!area||!data)return [0,0,host.clientWidth,0]
    return [area.x(data.steps),area.zero,area.x(data.dates.length-1),area.zero]
  }})
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;({order,rank:rankOf}=ranked(next.values));hovered=-1;layout()},
    point(i){if(i!==selected){selected=i;layout()}scrub.sync()},
    limit(value){data.limit=value;layout()},
    range(lo,hi){data.lo=lo;data.hi=hi;layout()},
    grip(){layout()},
    // The loss, in percent, at a pointer height on the limit; the deepest the field shows.
    reach(clientY){return area?(clientY-host.getBoundingClientRect().top-area.zero)/area.K*100:0},
    floor(){return area?area.floor:Infinity},
    clear(){hover(-1)},
    destroy(){
      watch.disconnect()
      scrub.destroy()
      gestures.release()
      host.style.cursor=''
      svg.innerHTML=''
    }
  }
}
