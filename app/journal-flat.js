import { scrubber } from './scrub.js'
import { axisLayer } from './stage-axes.js'
import { labelLayer } from './journal-labels.js'
import { LIP, FRONT, FACE, DEEP, BACK, ROW, CHANNEL, SEAT, wide, slim, side, measure, budget, bottom, slots, tall, tray, tileAt, roofOf, baseOf, ROOM } from './journal-layout.js'

// The short plinth serves the hand, upright or on its side.
export const sideways=size=>size.height<520&&size.width>size.height*1.4
export const phone=size=>size.width<700||sideways(size)
// The shortest trade tile, in CSS px: shorter trades share one tile.
export const TILE=10
// The green cap on a quiet gain, in screen pixels (the model uses the same).
export const CAP=9

// The space the headline, the mode switch and the bar claim, measured from the
// page (never inside a frame loop), and the room left for the model.
export function claims(host,targets,narrow,exploring=false){
  const frame=host.getBoundingClientRect(),box=n=>{const r=n?.getBoundingClientRect();return r&&r.width?{x:r.left-frame.left,y:r.top-frame.top,w:r.width,h:r.height}:null}
  const readout=box(targets.readout),bar=box(targets.bar),head=box(targets.head),explore=box(targets.explore?.())
  const w=frame.width,h=frame.height
  if(exploring)return {readout:null,bar:null,head:null,explore:null,inset:{top:narrow?118:96,bottom:118,left:narrow?10:40,right:narrow?40:72},keep:[]}
  // A landscape phone: the model stands beside the headline, above the bar.
  const aside=sideways({width:w,height:h})
  if(aside){
    const left=readout?readout.x+readout.w+18:w*.4,top=head?head.y+head.h+8:64
    return {readout,bar,head,explore,aside,inset:{top,bottom:h-(bar?bar.y:h)+10,left,right:16},keep:[readout,bar,head,explore,head&&head.y>8?{x:0,y:0,w,h:head.y-4}:null]}
  }
  const top=narrow?(readout?readout.y+readout.h+16:h*.3):(head?head.y+head.h+34:96)
  // In the hand Explore waits beside the mode switch, so only the bar bounds the model.
  const low=narrow?(bar?bar.y:h):Math.min(bar?bar.y:h,explore?explore.y:h)
  const inset=narrow?{top,bottom:h-low+12,left:12,right:12}:{top,bottom:h-low+24,left:Math.max(24,w*.03),right:Math.max(96,w*.07)}
  // The shell's top bar sits over the stage: no label goes under it.
  const shell=head&&head.y>8?{x:0,y:0,w,h:head.y-4}:null
  return {readout,bar,head,explore,aside,inset,keep:[readout,bar,head,explore,shell]}
}

// The model may rise beside the headline, never behind it. Returns the top of
// the box the camera fits: the model's own peak when nothing tall stands under
// the headline, more when something does, so the camera steps back.
export function clearance(view,inset,readout,form,size,bars){
  const floor=bottom(size),wideRoom=view.width-inset.left-inset.right,high=view.height-inset.top-inset.bottom
  const reach=readout?Math.max(0,readout.y+readout.h+22-inset.top):0
  if(!reach||high<80)return size.peak
  const unit=wideRoom/(side(form)*2),limit=(readout.x+readout.w+20-inset.left-wideRoom/2)/unit
  let under=0
  for(const b of bars)if(b.w>0&&b.x-b.w/2<limit)under=Math.max(under,b.h)
  const need=under+size.room
  return Math.max(size.peak,need+reach/unit,reach<high*.9?(need-reach*floor/high)/(1-reach/high):0)
}

// What the model and the flat chart hand to the kit's scrubber: p runs from
// the first bucket (0) to the last (1), one stop per bucket. A press silences
// the headline's status so only the settled reading is spoken, and tells the
// view whether a finger or a pointer holds it.
export function scrubbing(handlers,hover,tap,anchor){
  const last=()=>Math.max(1,handlers.count()-1)
  const pick=p=>{const i=Math.round(p*last());if(i!==handlers.current())handlers.select(i)}
  return {
    label:handlers.label(),steps:handlers.count,position:()=>Math.max(0,handlers.current())/last(),
    start(p,event){handlers.press?.(event);handlers.quiet(true);pick(p)},move:pick,end(p){pick(p);handlers.quiet(false)},
    tap:(p,event)=>{handlers.press?.(event);tap(p,event,pick)},hover,read:handlers.read,anchor
  }
}

// Every label of the model, in priority order: the pinned trade, the hovered
// trade, the chosen bucket's name and value, the other bucket names on the
// lip, the tray caption, the worst trades on their tiles, then the other bucket
// values. get() returns the scene as it stands.
export function wire(layer,targets,get){
  const tileOf=(s,k)=>s.tray?s.tray.tiles.find(t=>t.at===k):null
  const tileTop=(t,out)=>{
    out[0]=(t.x0+t.x1)/2;out[2]=FRONT
    out[1]=t.row>0?t.y+ROW/2:t.y-ROW/2
    return true
  }
  const chosen=i=>()=>get().selected===i
  layer.add(targets.pin,{side:'above',gap:10,lead:()=>true,at:out=>{
    const s=get(),t=s.pinned>=0&&tileOf(s,s.pinned)
    return t?tileTop({...t,row:1,y:s.tray.rows.win},out):false
  }})
  layer.add(targets.tag,{side:'above',gap:10,lead:()=>true,at:out=>{
    const s=get(),k=s.hovered&&s.hovered.kind==='t'&&s.hovered.i!==s.pinned?s.hovered.i:-1,t=k>=0&&tileOf(s,k)
    return t?tileTop({...t,row:1,y:s.tray.rows.win},out):false
  }})
  targets.names.forEach((node,i)=>layer.add(node,{side:'centre',lead:chosen(i),at:out=>{
    const s=get(),b=s.bars[i]
    if(i>=s.n||!b)return false
    out[0]=b.x;out[1]=-(s.pit+LIP/2);out[2]=FRONT
    return true
  }}))
  // The tray's sum sits on the face under it, from the rows' start.
  targets.captions.forEach(node=>layer.add(node,{side:'right',gap:0,at:out=>{
    const s=get()
    if(!s.tray||s.grow<.98)return false
    out[0]=s.tray.start-.02;out[1]=s.tray.rows.low-(s.size.base??.2)/2;out[2]=FRONT
    return true
  }}))
  // The largest trades of the side that decides the bucket's sign are named
  // on their own tiles, each only when its tile is long enough to hold it.
  ;(targets.worst||[]).forEach((node,k)=>{
    const item=layer.add(node,{side:'centre',at:out=>{
      const s=get(),row=(s.data?.values[s.selected]??0)<0?-1:1
      const t=s.tray&&s.grow>=.98?s.tray.tiles.filter(tile=>tile.row===row)[k]:null
      if(!t||t.at<0||(t.x1-t.x0)*s.unit<item.w+10)return false
      out[0]=(t.x0+t.x1)/2;out[1]=t.y;out[2]=FRONT
      return true
    }})
  })
  // A value sits just past its block's end. When something is there already,
  // a gain's value steps one line further up; a loss's moves beside its well's
  // floor, onto the face, since below it are the bucket names.
  const end=i=>out=>{
    const s=get(),b=s.bars[i]
    if(i>=s.n||!b||!s.known(i))return false
    out[0]=b.x
    if(b.h>=0){out[1]=b.h;out[2]=FACE+b.lift-DEEP/2}else{out[1]=Math.min(b.h,-(s.pockets?.[i]??0)),out[2]=FRONT}
    return true
  }
  const up=i=>(get().bars[i]?.h??0)>=0
  const beside=i=>out=>{
    if(!end(i)(out))return false
    const b=get().bars[i]
    if(b.h<0){out[0]=b.x+b.w/2+SEAT;out[1]+=.12}
    return true
  }
  targets.values.forEach((node,i)=>layer.add(node,{side:()=>up(i)?'above':'below',gap:6,lead:chosen(i),at:end(i),
    alt:{side:()=>up(i)?'above':'right',get gap(){return up(i)?30:6},at:beside(i)}}))
}

// The value axis: round levels at the plinth's right end, zero named in
// words. Gains are read against lines behind the bars, losses against the face.
// In the hand the width belongs to the slots: the gain levels sit on their
// lines at the left end, and every block carries its own value.
export function axisSpec(data,size,form,narrow){
  const words=v=>v===0?'0 break-even':(v>0?'+':'-')+Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:2})
  // Zero is named where the first slots leave the plane free above it.
  const free=k=>!(data.values[k]>0)
  const zero=free(0)&&free(1)?'0 break-even':free(0)?'0':''
  // Zero sits just above the plane it names, never over the wells under it.
  if(narrow)return {value:{min:-data.level.down,max:data.level.up,at:v=>[-side(form)+.06,v?v*size.scale:size.room*.5,BACK],format:v=>v>0?words(v):v===0?zero:'',side:'right',most:3}}
  return {value:{min:-data.level.down,max:data.level.up,at:v=>[side(form)+.04,v*size.scale,v>0?BACK:FRONT],format:words,side:'right',most:5}}
}

// Flat chart for Lite, for browsers without WebGL and after a lost context.
// Same slots, same scale, same pockets, same tray, same labels, same gestures.
export function flatChart(host,targets,handlers){
  const svg=host.querySelector('svg'),layer=labelLayer(),axes=axisLayer(host)
  const state={data:null,form:wide,size:null,bars:[],n:0,pit:1,tray:null,selected:-1,hovered:null,pinned:-1,grow:1,unit:40,pockets:[],known:i=>state.data?.values[i]!==null}
  let area=null,room=null,extra=0
  wire(layer,targets,()=>state)
  const project=(x,y,z,out)=>{out[0]=area.x(x);out[1]=area.y(y);return out}
  function layout(){
    const w=host.clientWidth,h=host.clientHeight,{data}=state
    // A host under 2 px wide is a browser mid-resize: wait for the real size.
    if(w<2||h<2||!data)return
    const small=phone({width:w,height:h}),form=state.form=small?slim:wide
    room=claims(host,targets,small)
    const inset={...room.inset,right:room.inset.right+extra}
    const b=budget({width:w,height:h},inset,form)
    const size=state.size=measure(data.level,form,b.value,ROOM/b.unit,6/b.unit,roofOf(b.unit),baseOf(b.unit))
    state.pit=size.pit
    const list=slots(state.n=data.values.length,form)
    state.bars=list.map((s,i)=>({x:s.x,w:s.w,h:tall(data.values[i],size),lift:0}))
    const floor=bottom(size),peak=small||room.aside?size.peak:clearance({width:w,height:h},inset,room.readout,form,size,state.bars)
    const end=side(form)
    const unit=Math.max(4,Math.min((w-inset.left-inset.right)/(end*2),(h-inset.top-inset.bottom)/(peak-floor)))
    state.unit=unit
    state.tray=state.selected>=0&&state.selected<list.length?tray(data.splits[state.selected],form,size,TILE/unit):null
    const mid=inset.left+(w-inset.left-inset.right)/2,zero=inset.top+(h-inset.top-inset.bottom)/2+(peak+floor)/2*unit
    area={x:u=>mid+u*unit,y:v=>zero-v*unit,unit}
    const X=area.x,Y=area.y,inner=form.length/2+form.margin
    const rect=(cls,x0,y0,x1,y1,r)=>{
      const width=Math.max(0,X(x1)-X(x0)),height=Math.max(0,Y(y0)-Y(y1))
      return '<rect class="'+cls+'" x="'+X(x0).toFixed(1)+'" y="'+Y(y1).toFixed(1)+'" width="'+width.toFixed(1)+'" height="'+height.toFixed(1)+'" rx="'+Math.max(0,Math.min(r,width/2,height/2)).toFixed(1)+'"/>'
    }
    const r=state.tray?state.tray.rows:{top:-(size.pit+LIP),low:-(size.pit+LIP)-CHANNEL}
    let body=rect('dna-frame',-end,floor,end,0,8)+rect('dna-channel',-inner,r.low,inner,r.top,4)
    state.pockets=[]
    state.bars.forEach((bar,i)=>{
      const v=data.values[i]
      if(v===null||!bar.w)return
      const kind=v>0?'gain':v<0?'loss':'none',now=i===state.selected,over=state.hovered&&state.hovered.kind==='b'&&state.hovered.i===i
      const roof=bar.h<0?size.roof:0,lo=Math.min(0,bar.h),hi=Math.max(0,bar.h)-roof
      // A loss hangs in a well under the roof of break-even.
      if(bar.h<0){state.pockets[i]=-bar.h+SEAT;body+=rect('dna-pocket',bar.x-bar.w/2-SEAT,bar.h-SEAT,bar.x+bar.w/2+SEAT,-roof,2)}
      if(now)body+=rect('dna-lift',bar.x-bar.w/2-.03,lo-(bar.h<0?.05:0),bar.x+bar.w/2+.03,hi+(bar.h>=0?.05:0),Math.min(6,bar.w*unit*.12))
      body+=rect('dna-col '+kind+(now?' now':'')+(over?' over':''),bar.x-bar.w/2,lo,bar.x+bar.w/2,hi,Math.min(5,bar.w*unit*.1))
      // A quiet gain keeps its sign in a green cap, as on the model.
      if(v>0&&!now&&!over)body+=rect('dna-col gain cap',bar.x-bar.w/2,Math.max(0,hi-CAP/unit),bar.x+bar.w/2,hi,Math.min(5,bar.w*unit*.1))
    })
    if(state.tray)for(const t of state.tray.tiles){
      const lit=t.at===state.pinned||(state.hovered&&state.hovered.kind==='t'&&state.hovered.i===t.at)
      body+=rect('dna-col tile '+(t.v>0?'gain':t.v<0?'loss':'none')+(lit?' over':'')+(t.at<0?' rest':''),t.x0,t.y-ROW*.42,t.x1,t.y+ROW*.42,Math.min(3,(t.x1-t.x0)*unit/2))
    }
    svg.innerHTML=body
    axes.set(axisSpec(data,size,form,small||room.aside))
    axes.place(project,w,h)
    layer.claim(room.keep)
    layer.place(project,w,h)
  }
  // Which piece is under a page point: a trade tile, a bucket, or nothing.
  function find(event){
    if(!area||!state.data)return null
    const box=host.getBoundingClientRect(),x=(event.clientX-box.left-area.x(0))/area.unit,y=(area.y(0)-(event.clientY-box.top))/area.unit
    const end=side(state.form)
    if(Math.abs(x)>end||y>state.size.peak||y<bottom(state.size))return null
    if(state.tray){const k=tileAt(state.tray,x,y);if(k>=0)return {kind:'t',i:state.tray.tiles[k].at}}
    if(y<-(state.size.pit+LIP))return null
    const list=slots(state.n,state.form)
    let i=0
    while(i<list.length-1&&x>list[i].x1)i++
    return {kind:'b',i}
  }
  function hover(next){
    const same=next===state.hovered||(next&&state.hovered&&next.kind===state.hovered.kind&&next.i===state.hovered.i)
    if(same)return
    state.hovered=next
    host.style.cursor=next?.kind==='t'?'pointer':''
    layout()
    handlers.preview(next)
  }
  const scrub=scrubber(host,{...scrubbing(handlers,(p,event)=>hover(p===null?null:find(event)),(p,event,pick)=>{
    const hit=find(event)
    if(hit&&hit.kind==='t'){handlers.tile(hit.i,event.pointerType==='mouse');return}
    handlers.tile(-1,false)
    pick(p)
  },()=>{
    const b=state.bars[state.selected]
    return b&&area?[area.x(b.x),area.y(Math.max(0,b.h))]:null
  }),relay:targets.names,span:()=>{
    if(!area||!state.n)return [0,0,host.clientWidth,0]
    const list=slots(state.n,state.form)
    return [area.x(list[0].x),area.y(0),area.x(list[list.length-1].x),area.y(0)]
  }})
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){state.data=next;state.pinned=-1;state.hovered=null;layout()},
    point(i){state.selected=i;state.pinned=-1;state.hovered=null;layout();scrub.sync()},
    pick(k){if(k!==state.pinned){state.pinned=k;layout()}},
    room(right){extra=right;layout()},
    measure(){layer.measure();layout()},
    label(text){host.setAttribute('aria-label',text)},
    clear(){hover(null)},
    destroy(){
      watch.disconnect()
      scrub.destroy()
      axes.release()
      layer.clear()
      host.style.cursor=''
      svg.innerHTML=''
    }
  }
}
