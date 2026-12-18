import { createStage, ease, moved } from './stage-kit.js'
import { paint, phone, daylight, materials, bed, corners, blocks } from './clay-world.js'
import { BoxGeometry, Mesh, Group, ExtrudeGeometry, Shape, MeshBasicMaterial, BackSide, Color } from '../lib/three.js'

// One Checkup lens as a clay model. Each bucket is one block: its height is
// the bucket's signed sum on one linear scale and zero is the top edge of the
// plinth. Gains stand on it, losses hang into the niche. The open bucket
// seats its trades beside it on the same scale: gains above the plate,
// losses under it, largest first. Text states, this places.
const ROOF=.03,PIT=2.6,BASE=.5,FRONT=.55,BACK=-2.3,WALL=-1.1,MARGIN=.3,CAP=.38
const FACE=FRONT-.1,DEEP=1.1,THIN=.5
const wide={length:16,cap:17,share:.5,pitch:.34,block:1.9,most:9.5,room:.8,rim:.04,turn:.09,crop:0,narrow:false}
const slim={length:7.8,cap:6,share:.46,pitch:.36,block:1,most:8,room:.95,rim:.05,turn:.08,crop:.34,narrow:true}
const side=form=>form.length/2+MARGIN+CAP

// One linear scale for a lens: model units per account-currency unit. The
// span from the deepest loss to the highest gain takes the budget the screen
// leaves, so the model fills its room. The niche is as deep as the deepest loss.
function measure(level,form,budget){
  const total=level.up+level.down,scale=total>0?budget/total:1
  return {scale,high:level.up*scale,low:level.down*scale,pit:Math.max(1.2,level.down*scale+form.room),peak:Math.max(.9,level.up*scale+.55)}
}
// The model units the screen leaves between the HUD's claims, at the size where the plinth spans its room.
function budget(view,inset,form){
  const unit=Math.max(40,view.width-inset.left-inset.right)/((side(form)-form.crop)*2)
  return Math.max(3,Math.min(form.most,(view.height-inset.top-inset.bottom)/unit-(BASE+.85+form.room)))
}
const tall=(v,size)=>Math.max(-size.low,Math.min(size.high,Math.sign(v)*Math.max(Math.abs(v)*size.scale,.045)))

// Where everything sits along the plinth. The selected bucket opens far
// enough to seat its largest trades; the others share what is left.
function seats(data,selected,form){
  const n=data.values.length,L=form.length,even=L/n
  const list=data.tiles[selected]
  const columns=list?Math.max(list.up.length,list.down.length):0
  const full=columns>form.cap,held=full?form.cap-1:columns,cells=held+(full?1:0)
  const lone=Math.min(even*.72,form.block)
  const open=cells&&n>1?Math.max(even,Math.min(L*form.share,lone+cells*form.pitch+.95)):even
  const rest=n>1?(L-open)/(n-1):L
  const width=Math.min(rest*.72,form.block)
  const slots=[]
  let x=-L/2
  for(let i=0;i<n;i++){
    const w=i===selected?open:rest
    slots.push({x0:x,x1:x+w,x:i===selected&&cells?x+.32+width/2:x+w/2,w:width})
    x+=w
  }
  const s=slots[selected],tiles=[]
  let strip=null,more=0,ups=0,downs=0
  if(s&&cells){
    const from=s.x+width/2+.32,pitch=Math.min((s.x1-.26-from)/cells,form.narrow?.44:.5)
    const place=(v,at,c,row)=>tiles.push({x:from+(c+.5)*pitch,w:Math.min(pitch*.8,.4),v,at,c,row})
    ups=Math.min(list.up.length,held)
    downs=Math.min(list.down.length,held)
    for(let c=0;c<ups;c++)place(list.up[c],list.upAt[c],c,1)
    for(let c=0;c<downs;c++)place(list.down[c],list.downAt[c],c,-1)
    more=list.up.length+list.down.length-ups-downs
    // Trades without a seat: three dots at the end of the row.
    if(full)for(let j=-1;j<2;j++)tiles.push({x:from+(held+.5+j*.3)*pitch,w:pitch*.2,v:null,at:-1,c:held,row:-1})
    strip=[from,from+cells*pitch,pitch]
  }
  return {slots,tiles,strip,more,ups,downs,shown:ups+downs}
}
const slotAt=(bounds,x)=>{
  for(let i=0;i<bounds.length;i++)if(x<bounds[i][1])return i
  return bounds.length-1
}
// The trade tile under a point: its column first, then the row on that side of zero.
function tileAt(lay,x,y,clamp){
  if(!lay.strip)return -1
  const [from,to,pitch]=lay.strip
  if(!clamp&&(x<from-.06||x>to+.06))return -1
  const last=lay.tiles.reduce((most,t)=>Math.max(most,t.c),0)
  const c=Math.max(0,Math.min(last,Math.floor((x-from)/pitch))),row=y>=0?1:-1
  let best=-1,near=Infinity
  lay.tiles.forEach((t,k)=>{
    if(clamp&&t.v===null)return
    const far=Math.abs(t.c-c)*2+(t.row===row?0:1)
    if(far<near){near=far;best=k}
  })
  return !clamp&&near>1?-1:best
}
// A point on the front face is a trade, the rest of the trades, a bucket or nothing.
function locate(lay,form,pit,top,x,y){
  const half=form.length/2+MARGIN
  if(x<-half||x>half||y<-(pit+BASE)||y>top)return null
  const k=tileAt(lay,x,y,false)
  if(k>=0)return lay.tiles[k].v===null?{kind:'m',i:0}:{kind:'t',i:lay.tiles[k].at}
  return {kind:'b',i:slotAt(lay.slots.map(s=>[s.x0,s.x1]),Math.max(-form.length/2,x))}
}
const same=(a,b)=>a===b||Boolean(a&&b&&a.kind===b.kind&&a.i===b.i)

// Targets for every piece: position, size and colour.
function aims(data,lay,size,form,selected,hovered,pinned){
  const over=(kind,i)=>Boolean(hovered)&&hovered.kind===kind&&hovered.i===i
  const bars=data.values.map((v,i)=>{
    const s=lay.slots[i]
    const base=!v?paint.ground:v>0?paint.gain:i===data.worst?paint.deep:paint.loss
    const glow=(i===selected?1.06:1)*(over('b',i)?1.16:1)
    return {x:s.x,w:v===null?0:s.w,h:v===null?0:v===0?.03:tall(v,size),d:DEEP,lift:i===selected?.08:over('b',i)?.14:0,
      r:base.r*glow,g:base.g*glow,b:base.b*glow,c:(s.x0+s.x1)/2,s:s.x1-s.x0}
  })
  const chips=lay.tiles.map((t,k)=>{
    const base=t.v===null?paint.cord:!t.v?paint.ground:t.v>0?paint.gain:paint.loss
    const lit=t.v===null?over('m',0):t.at===pinned||over('t',t.at)
    const vary=(t.v===null?1:.92+.16*((Math.sin(k*12.9898+selected*3.1)*43758.5453)%1+1)%1)*(lit?1.2:1)
    return {x:t.x,w:t.w,h:t.v===null?-t.w:t.v===0?.03:tall(t.v,size),d:t.v===null?t.w:THIN,lift:lit?.09:0,r:base.r*vary,g:base.g*vary,b:base.b*vary}
  })
  return {bars,chips}
}

// Where a label for a piece goes, in model space. False hides it.
function spot(state,kind,i,out){
  const {bars,chips,lay,data,form,pit}=state
  if(!data||!lay)return false
  const tip=b=>{
    if(b.h>=0)out.set(b.x,b.h+.1,FACE+b.lift-b.d/2)
    else out.set(b.x,b.h-.07,FACE+b.lift)
    return true
  }
  if(kind==='pill')return bars[i]?tip(bars[i]):false
  if(kind==='head'){
    const b=bars[i]
    if(!b)return false
    out.set(b.x,Math.max(0,b.h),FACE+b.lift-b.d/2)
    return true
  }
  if(kind==='axis'){
    if(!bars[i])return false
    out.set(bars[i].c,-pit-BASE/2,FRONT)
    return true
  }
  if(kind==='zero'){out.set(side(form),0,FRONT);return true}
  if(kind==='tile'){
    const k=lay.tiles.findIndex(t=>t.at===i&&t.v!==null)
    return k>=0&&chips[k]?tip(chips[k]):false
  }
  if(kind==='more')return lay.more&&chips.length>1?tip(chips[chips.length-2]):false
  // A split names one row of trades: gains from the tallest tile, losses
  // from a tile clear of the bucket's own tag. Both hang to the right, over
  // smaller tiles.
  const count=kind==='gains'?lay.ups:lay.downs
  const k=kind==='gains'?0:lay.ups+Math.min(form.narrow?3:2,count-1)
  return count&&chips[k]?tip(chips[k]):false
}

// Labels never stack: the first in the list wins, a later one that would
// touch it steps aside.
function tidy(list){
  const kept=[]
  for(const node of list){
    if(!node)continue
    const box=node.style.visibility==='hidden'?null:node.getBoundingClientRect()
    if(!box||!box.width){node.classList.remove('clash');continue}
    const clash=kept.some(o=>box.left<o.right+5&&box.right>o.left-5&&box.top<o.bottom+3&&box.bottom>o.top-3)
    node.classList.toggle('clash',clash)
    if(!clash)kept.push(box)
  }
}
const order=(targets,data,selected,hovered)=>new Set([targets.pin,targets.tag,targets.pills[hovered&&hovered.kind==='b'?hovered.i:-1],
  targets.pills[selected],targets.more,targets.pills[data?data.worst:-1],targets.gains,targets.losses,targets.zero,...targets.pills])

// The headline is tied to its block: a rule under the result runs to the
// selected bucket and drops onto it.
function tie(host,targets,x,y,under){
  const path=targets.tie.firstElementChild,dot=targets.tie.lastElementChild
  const frame=host.getBoundingClientRect(),box=targets.readout.getBoundingClientRect()
  if(x===null||!box.width){targets.tie.style.visibility='hidden';return}
  targets.tie.style.visibility=''
  const x0=box.left-frame.left,y0=box.bottom-frame.top+13,end=Math.max(y0,under?y-5:y),r=Math.min(14,Math.abs(x-x0)/2,(end-y0)/2)
  const turn=x>=x0?1:-1
  path.setAttribute('d','M'+x0+' '+y0+'H'+(x-turn*r)+'Q'+x+' '+y0+' '+x+' '+(y0+r)+'V'+end)
  dot.setAttribute('cx',x)
  dot.setAttribute('cy',end)
}
// What the HUD claims of the screen: the band under the view's own controls
// (head), the headline block (down to top, across to right) and the bar.
function claims(host,targets,narrow){
  const frame=host.getBoundingClientRect(),top=targets.readout.getBoundingClientRect(),bar=targets.bar.getBoundingClientRect(),head=targets.head.getBoundingClientRect()
  return {head:(head.width?head.bottom-frame.top:frame.height*.12)+(narrow?46:54),
    top:top.width?top.bottom-frame.top+(narrow?24:30):frame.height*.3,right:top.width?top.right-frame.left+26:frame.width*.4,
    bottom:bar.width?frame.bottom-bar.top+(narrow?10:26):frame.height*.2}
}
// The model may rise beside the headline, never behind it. Returns the top of
// the box the camera fits: the model's own peak when nothing tall stands
// under the headline, more when something does, so the camera steps back.
function clearance(view,inset,room,form,size,pieces){
  const floor=-(size.pit+BASE),wide=view.width-inset.left-inset.right,high=view.height-inset.top-inset.bottom
  const reach=Math.max(0,room.top-inset.top)
  if(!reach||high<80)return size.peak
  const unit=wide/((side(form)-form.crop)*2),limit=(room.right-inset.left-wide/2)/unit
  let under=0
  for(const b of pieces)if(b.w>0&&b.x-b.w/2<limit)under=Math.max(under,b.h)
  const need=under+(under>.2?.8:.5)
  return Math.max(size.peak,need+reach/unit,reach<high*.9?(need-reach*floor/high)/(1-reach/high):0)
}

// Writes one block. y runs from zero to the signed height, the front face
// sits on the plinth face plus lift.
function seat(geometry,template,slot,b,fillet,tone){
  const position=geometry.getAttribute('position').array,color=geometry.getAttribute('color').array
  const start=slot*template.count*3
  if(!b||b.w<.002){position.fill(0,start,start+template.count*3);return}
  // A loss starts just under the plinth surface, so its top never shows through.
  const height=Math.abs(b.h),sunk=b.h<0?Math.min(.02,height/2):0
  const hx=b.w/2,hy=Math.max(height-sunk,.004)/2,hz=b.d/2
  const r=Math.min(fillet,hx*.48,hy*.9,hz*.5)
  const cy=b.h<0?-hy-sunk:hy,cz=FACE+b.lift-hz
  for(let i=0;i<template.count;i++){
    const k=i*3,o=start+k
    const y=cy+template.sign[k+1]*(hy-r)+template.round[k+1]*r
    position[o]=b.x+template.sign[k]*(hx-r)+template.round[k]*r
    position[o+1]=y
    position[o+2]=cz+template.sign[k+2]*(hz-r)+template.round[k+2]*r
    // Contact shade: a block is darker where it meets the zero plate.
    const contact=.8+.2*Math.min(1,Math.abs(y)/Math.max(.25,height))
    const flank=Math.abs(template.round[k])>.7?.9:1
    const shade=tone?contact*flank:1
    color[o]=b.r*shade;color[o+1]=b.g*shade;color[o+2]=b.b*shade
  }
}
// The porcelain is modelled at one niche depth. Everything under the roof
// keeps a rest height, so the niche can deepen or rise to fit the lens.
function plinth(form){
  const outline=new Shape(),hole=new Shape(),outer=side(form),inner=form.length/2+MARGIN
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,-outer,-(PIT+BASE)-.3,outer,0,.1)
  round(hole,-inner,-PIT,inner,-ROOF,.045)
  outline.holes.push(hole)
  const bevel=.05
  const frame=new ExtrudeGeometry(outline,{depth:FRONT-BACK-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:10})
  frame.translate(0,0,BACK+bevel)
  const fill=new BoxGeometry(inner*2+.1,PIT-ROOF+.02,WALL-BACK-.1)
  fill.translate(0,-(PIT+ROOF)/2,(WALL+BACK+.1)/2)
  return [frame,fill].map(geometry=>({geometry,rest:Float32Array.from(geometry.getAttribute('position').array)}))
}
function deepen(part,pit){
  const at=part.geometry.getAttribute('position'),live=at.array,rest=part.rest
  for(let k=1;k<rest.length;k+=3)live[k]=rest[k]<-.6?rest[k]+PIT-pit:rest[k]
  at.needsUpdate=true
}

let rough=null,fine=null
function model(host,targets,handlers){
  const {matte,glaze,porcelain,line}=materials()
  rough||=corners(5)
  fine||=corners(9)
  const state={data:null,form:null,lay:null,bars:[],chips:[],pit:PIT}
  let stage=null,size=null,goal=null,selected=-1,hovered=null,pinned=-1,born=0,spawn=0,grip=null,owed=false,flat=false,chart=null,body=[],seen=NaN
  const extra={right:0,bottom:0},head={x:0,y:0,on:false},knob={x:0,w:0,on:false},touch={x:0,y:0}
  const row=blocks(fine,8),strip=blocks(rough,40),hero=blocks(rough,2),ticks=blocks(rough,8),hull=blocks(fine,1)
  const root=new Group(),ground=bed(-(PIT+BASE))
  const edge=new MeshBasicMaterial({color:paint.glaze,side:BackSide})
  // The back of the niche is its own porcelain: it glows a little, so the recess reads as a lit case, not a hole.
  const recess=porcelain.clone()
  recess.color=new Color('#b9c4da')
  recess.emissive=new Color('#aebbd6')
  recess.emissiveIntensity=.22
  const outline=new Mesh(hull,edge)
  const parts=[new Mesh(row,matte),new Mesh(strip,matte),new Mesh(hero,glaze),new Mesh(ticks,line)]
  for(const mesh of parts){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
  outline.frustumCulled=false
  root.add(...parts,outline)
  // The porcelain is cut to the screen: a long plinth on a desk, a short one in the hand.
  function reform(next){
    for(const mesh of body){root.remove(mesh);mesh.geometry.dispose()}
    state.form=next
    body=plinth(next).map((part,k)=>{
      const mesh=new Mesh(part.geometry,k?recess:porcelain)
      mesh.castShadow=true
      mesh.receiveShadow=!k
      mesh.frustumCulled=false
      mesh.userData=part
      return mesh
    })
    root.add(...body)
    seen=NaN
    stage?.cover([1.4,-1,-1],side(next)+4)
  }
  // The HUD's claims on this screen and the scale they leave. On a phone the
  // headline spans the screen, so the model starts under it.
  function gauge(view){
    const form=state.form,room=claims(host,targets,form.narrow)
    const inset=form.narrow?{top:room.top,bottom:room.bottom+extra.bottom,left:4,right:4}:
      {top:room.head,bottom:room.bottom+extra.bottom,left:view.width*.03,right:Math.max(196,view.width*.05)+extra.right}
    return {room,inset,size:state.data?measure(state.data.level,form,budget(view,inset,form)):null}
  }
  const home=view=>{
    const next=phone(view)?slim:wide,cut=next!==state.form
    if(cut)reform(next)
    const end=side(next)-next.crop,{room,inset,size:fresh}=gauge(view)
    if(fresh&&(cut||!size||Math.abs(fresh.scale-size.scale)>size.scale*1e-6)){
      size=fresh
      if(cut){plan(true);settle()}
      else if(goal)goal=aims(state.data,state.lay,size,next,selected,hovered,pinned)
    }
    const floor=-((size?size.pit:PIT)+BASE)
    const top=size&&goal?clearance(view,inset,room,next,size,[...goal.bars,...goal.chips]):1.6
    return {azimuth:next.turn,elevation:.15,box:[[-end,floor,next.narrow?WALL:BACK],[end,top,FRONT]],inset}
  }
  function plan(fresh){
    const {data,form}=state
    state.lay=seats(data,selected,form)
    goal=aims(data,state.lay,size,form,selected,hovered,pinned)
    const old=state.bars
    state.bars=goal.bars.map((t,i)=>old[i]?{...old[i]}:{...t,h:0,lift:0})
    handlers.seated(state.lay.shown,state.lay.more)
    if(fresh){
      state.chips=goal.chips.map(t=>({...t,h:0,lift:0}))
      spawn=performance.now()
    }
  }
  function settle(){
    state.bars=goal.bars.map(t=>({...t}))
    state.chips=goal.chips.map(t=>({...t}))
    state.pit=size.pit
    born=spawn=0
    rebuild()
  }
  function rebuild(){
    const {bars,chips,form}=state
    if(state.pit!==seen){
      seen=state.pit
      for(const mesh of body)deepen(mesh.userData,seen)
      ground.position.y=PIT-seen
    }
    for(let i=0;i<8;i++)seat(row,fine,i,bars[i],.07,true)
    for(let k=0;k<40;k++)seat(strip,rough,k,chips[k],.035,true)
    const s=bars[selected],rim=form.rim
    // A glazed bead on the lip brackets the open bucket; a glazed rim outlines its block.
    seat(hero,rough,0,s&&{x:s.c,w:Math.max(.2,s.s-.22),h:.055,d:.07,lift:FRONT-.012-FACE,r:1,g:1,b:1},.02,false)
    // While a finger scrubs the buckets a glazed knob rides the lip under it.
    seat(hero,rough,1,knob.w>.01&&{x:knob.x,w:knob.w,h:knob.w,d:knob.w,lift:FRONT+knob.w*.6-FACE,r:1,g:1,b:1},.05,false)
    seat(hull,fine,0,s&&s.w>.01&&Math.abs(s.h)>.02&&{x:s.x,w:s.w+rim*2,h:s.h+Math.sign(s.h)*rim,d:s.d+rim*2,lift:s.lift+rim,r:1,g:1,b:1},.07+rim,false)
    for(let i=0;i<8;i++){
      const b=bars[i],last=i>=bars.length-1
      seat(ticks,rough,i,b&&!last&&{x:b.c+b.s/2,w:.03,h:-.12,d:.02,lift:FRONT+.004-FACE,r:1,g:1,b:1},.004,false)
    }
    for(const g of [row,strip,hero,ticks,hull])g.getAttribute('position').needsUpdate=true
    for(const g of [row,strip])g.getAttribute('color').needsUpdate=true
    if(s)stage?.focus([s.x,s.h/2,FACE])
  }
  function step(dt,time){
    if(!goal)return false
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed)=>{
      const next=snap?target:ease(value,target,dt,speed)
      if(next!==target)moving=true
      return next
    }
    const glide=(b,t,keys,speed)=>{for(const key of keys)b[key]=reach(b[key],t[key],speed)}
    state.pit=reach(state.pit,size.pit,7)
    knob.w=reach(knob.w,knob.on?.26:0,18)
    goal.bars.forEach((t,i)=>{
      const b=state.bars[i]
      if(!snap&&time<born+i*70){moving=true;return}
      glide(b,t,['x','w','d','c','s'],9)
      glide(b,t,['h'],7.5)
      glide(b,t,['lift','r','g','b'],14)
    })
    goal.chips.forEach((t,k)=>{
      const b=state.chips[k]
      if(!b)return
      if(!snap&&time<spawn+80+state.lay.tiles[k].c*18){moving=true;return}
      b.x=t.x;b.w=t.w;b.d=t.d
      glide(b,t,['h'],11)
      glide(b,t,['lift','r','g','b'],16)
    })
    rebuild()
    return moving
  }
  const face=ray=>{
    const d=ray.direction,o=ray.origin
    if(Math.abs(d.z)<1e-9)return null
    const t=(FACE-o.z)/d.z
    return t>0?{x:o.x+d.x*t,y:o.y+d.y*t}:null
  }
  function find(ray){
    const p=face(ray)
    if(p){touch.x=p.x;touch.y=p.y}
    return p&&state.data&&state.lay?locate(state.lay,state.form,size.pit,size.peak-.1,p.x,p.y):null
  }
  function hover(next){
    if(same(next,hovered))return
    hovered=next
    if(state.data&&!flat){goal=aims(state.data,state.lay,size,state.form,selected,hovered,pinned);stage?.invalidate()}
    handlers.preview(next)
  }
  const at=(kind,i)=>out=>spot(state,kind,typeof i==='function'?i():i,out)
  const rim=()=>state.form.narrow?[stage.height*.2,40,stage.height*.3,40]:[96,64,112,64]
  // A stand-in for a DOM node: the stage writes the projected head of the selected block here.
  const probe={dataset:{},style:{set visibility(v){head.on=v!=='hidden'},set transform(v){const m=/\(([-\d.]+)px,([-\d.]+)px/.exec(v);if(m){head.x=+m[1];head.y=+m[2]}}}}
  function start(){
    if(!state.form)reform(phone({width:host.clientWidth||innerWidth})?slim:wide)
    stage=createStage(host,{
      look:{...daylight,aperture:.00014,blur:.0035,drift:.02,orbit:{azimuth:.5,elevation:.16,rest:.8}},
      home,
      pointer:{
        hit:ray=>find(ray),
        hover,
        // A gesture is read against the seats it started on, so a bucket that
        // opens under the finger does not change what the finger means.
        press(hit){
          grip={kind:hit.kind,first:hit.i,moved:false,bounds:state.lay.slots.map(s=>[s.x0,s.x1])}
          hover(null)
          const half=state.form.length/2
          knob.x=Math.max(-half,Math.min(half,touch.x))
          knob.on=hit.kind==='b'
          if(hit.kind==='t')handlers.tile(hit.i,false)
          else if(hit.kind==='b')handlers.select(hit.i)
          stage.invalidate()
        },
        drag(ray){
          const p=face(ray)
          if(!p||!grip)return
          grip.moved=true
          const half=state.form.length/2
          knob.x=Math.max(-half,Math.min(half,p.x))
          stage.invalidate()
          if(grip.kind==='t'){
            const k=tileAt(state.lay,p.x,p.y,true)
            if(k>=0&&state.lay.tiles[k].at!==pinned)handlers.tile(state.lay.tiles[k].at,false)
          }else if(grip.kind==='b'){
            const i=slotAt(grip.bounds,p.x)
            if(i!==selected)handlers.select(i)
          }
        },
        // A mouse click on a trade opens it. A finger pins it first: its tag is the button.
        release(event){
          if(grip&&!grip.moved&&event.type==='pointerup'){
            if(grip.kind==='t')handlers.tile(grip.first,event.pointerType!=='touch')
            if(grip.kind==='m')handlers.rest()
          }
          grip=null
          knob.on=false
          if(owed){owed=false;stage.refit()}
        },
        miss(){handlers.tile(-1,false)}
      },
      drawn(){
        tidy(order(targets,state.data,selected,hovered))
        const b=state.bars[selected]
        tie(host,targets,head.on&&b?head.x:null,head.y,b&&b.h<0)
      },
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    stage.own(edge,recess)
    stage.add(root,ground)
    stage.cover([1.4,-1,-1],side(state.form)+4)
    stage.animate(step)
    targets.pills.forEach((node,i)=>stage.anchor(node,at('pill',i),rim))
    targets.axis.forEach((node,i)=>stage.anchor(node,at('axis',i)))
    stage.anchor(targets.gains,at('gains'),rim)
    stage.anchor(targets.losses,at('losses'),rim)
    stage.anchor(targets.more,at('more'),rim)
    stage.anchor(targets.tag,out=>Boolean(hovered)&&hovered.kind==='t'&&hovered.i!==pinned&&spot(state,'tile',hovered.i,out),rim)
    stage.anchor(targets.pin,at('tile',()=>pinned),rim)
    stage.anchor(targets.zero,at('zero'),()=>[96,(stage.width<1000?150:196)+extra.right,112,20])
    stage.anchor(probe,at('head',()=>selected))
    host.classList.add('dna-live')
    return true
  }
  function fallback(){
    flat=true
    host.classList.remove('dna-live')
    chart=plain(host,targets,handlers)
    if(state.data){chart.set(state.data);chart.point(selected);chart.pick(pinned)}
  }
  function revive(){
    chart?.destroy()
    chart=null
    stage?.dispose()
    stage=null
    flat=false
    if(!start()){fallback();return}
    if(state.data){
      const keep=state.data,index=selected,tile=pinned
      state.data=null;state.bars=[];state.chips=[];selected=-1
      api.set(keep);api.point(index);api.pick(tile)
      stage.refit(false)
    }
  }
  const api={
    set(next){
      if(flat){state.data=next;chart.set(next);return}
      const first=!state.data,swap=!first&&state.data.key!==next.key
      state.data=next
      size=gauge({width:stage.width,height:stage.height}).size
      pinned=-1
      if(selected>=next.values.length)selected=-1
      if(first){born=performance.now();state.pit=size.pit}
      else if(swap)born=performance.now()-1e4
      plan(true)
      stage.invalidate()
    },
    point(i){
      if(flat){selected=i;chart.point(i);return}
      if(i===selected||!state.data)return
      if(selected>=0)stage.settle()
      selected=i
      pinned=-1
      plan(true)
      stage.invalidate()
    },
    pick(k){
      if(flat){pinned=k;chart.pick(k);return}
      if(k===pinned)return
      pinned=k
      if(state.data){goal=aims(state.data,state.lay,size,state.form,selected,hovered,pinned);stage.invalidate()}
    },
    room(right,bottom){
      if(flat){chart.room(right,bottom);return}
      if(extra.right===right&&extra.bottom===bottom)return
      extra.right=right;extra.bottom=bottom
      stage.refit()
    },
    // Called once the headline is written. The camera makes room when a tall
    // piece moves under the headline, but never under a finger.
    fit(glide){
      if(flat)chart.fit()
      else if(grip)owed=true
      else stage.refit(glide)
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      stage?.dispose()
      stage=null
      for(const item of [row,strip,hero,ticks,hull,ground.geometry,...body.map(mesh=>mesh.geometry)])item.dispose()
      host.classList.remove('dna-live')
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// Flat chart for Lite, for browsers without WebGL and after a lost context.
// Same seats, same scale, same colours, same selection.
function plain(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN},extra={right:0,bottom:0}
  const state={data:null,form:wide,lay:null,bars:[],chips:[],pit:PIT}
  let selected=-1,hovered=null,pinned=-1,area=null,grip=null,size=null
  const point={x:0,y:0,set(x,y){this.x=x;this.y=y}}
  const put=(node,kind,i)=>{
    const show=Boolean(area)&&spot(state,kind,i,point)!==false
    node.style.visibility=show?'':'hidden'
    if(show)node.style.transform='translate('+Math.round(area.x(point.x))+'px,'+Math.round(area.y(point.y))+'px)'
  }
  function layout(){
    const w=host.clientWidth,h=host.clientHeight,{data}=state
    if(!w||!h||!data)return
    const small=phone({width:w})
    const form=state.form=small?slim:wide
    const room=claims(host,targets,small),end=side(form)
    const top=small?room.top:room.head,bottom=h-room.bottom-extra.bottom-8
    const left=small?12:w*.04,right=w-(small?12:Math.max(206,w*.06))-extra.right
    size=measure(data.level,form,budget({width:w,height:h},{top,bottom:h-bottom,left,right:w-right},form))
    state.pit=size.pit
    state.lay=seats(data,selected,form)
    const goal=aims(data,state.lay,size,form,selected,hovered,pinned)
    state.bars=goal.bars
    state.chips=goal.chips
    handlers.seated(state.lay.shown,state.lay.more)
    const floor=-(size.pit+BASE)
    const peak=clearance({width:w,height:h},{top,bottom:h-bottom,left,right:w-right},room,form,size,[...goal.bars,...goal.chips])
    const unit=Math.max(4,Math.min((right-left)/(end*2),(bottom-top)/(peak-floor)))
    const mid=(left+right)/2,zero=(top+bottom)/2+(peak+floor)/2*unit
    area={x:u=>mid+u*unit,y:v=>zero-v*unit,u:px=>(px-mid)/unit,v:px=>(zero-px)/unit}
    const X=area.x,Y=area.y,inner=form.length/2+MARGIN
    const box=(cls,x0,y0,x1,y1,r)=>'<rect class="'+cls+'" x="'+X(x0).toFixed(1)+'" y="'+Y(y1).toFixed(1)+'" width="'+(X(x1)-X(x0)).toFixed(1)+'" height="'+Math.max(1.5,Y(y0)-Y(y1)).toFixed(1)+'" rx="'+r+'"/>'
    let body=box('dna-frame',-end,floor,end,0,9)+box('dna-niche',-inner,-size.pit,inner,-.07,5)
    const s=state.bars[selected]
    if(s)body+=box('dna-bead',s.c-s.s/2+.11,-.07,s.c+s.s/2-.11,.02,2)
    state.bars.forEach((b,i)=>{
      if(b.w<.01)return
      const v=data.values[i],kind=!v?'none':v>0?'gain':i===data.worst?'deep':'loss'
      body+=box('dna-col '+kind+(i===selected?' now':'')+(hovered&&hovered.kind==='b'&&hovered.i===i?' over':''),b.x-b.w/2,Math.min(0,b.h),b.x+b.w/2,Math.max(0,b.h),Math.min(5,b.w*unit*.12).toFixed(1))
    })
    state.chips.forEach((b,k)=>{
      const t=state.lay.tiles[k],kind=!t.v?'none':t.v>0?'gain':'loss'
      const lit=t.v===null?hovered&&hovered.kind==='m':t.at===pinned||(hovered&&hovered.kind==='t'&&hovered.i===t.at)
      body+=box('dna-col '+kind+(lit?' over':''),b.x-b.w/2,Math.min(0,b.h),b.x+b.w/2,Math.max(0,b.h),2)
    })
    svg.innerHTML=body
    targets.pills.forEach((node,i)=>put(node,'pill',i))
    targets.axis.forEach((node,i)=>put(node,'axis',i))
    put(targets.gains,'gains',0)
    put(targets.losses,'losses',0)
    put(targets.more,'more',0)
    put(targets.zero,'zero',0)
    put(targets.pin,'tile',pinned)
    put(targets.tag,'tile',hovered&&hovered.kind==='t'&&hovered.i!==pinned?hovered.i:-1)
    tidy(order(targets,data,selected,hovered))
    const on=s&&spot(state,'head',selected,point)!==false
    tie(host,targets,on?X(point.x):null,on?Y(point.y):0,Boolean(s)&&s.h<0)
  }
  const find=event=>{
    if(!area)return null
    const box=host.getBoundingClientRect()
    return {x:area.u(event.clientX-box.left),y:area.v(event.clientY-box.top)}
  }
  const under=p=>locate(state.lay,state.form,size.pit,size.peak-.1,p.x,p.y)
  function hover(next){
    if(same(next,hovered))return
    hovered=next
    layout()
    handlers.preview(next)
  }
  host.onpointerdown=event=>{
    const p=find(event)
    const hit=p&&event.isPrimary&&event.button<=0?under(p):null
    if(!hit){if(p&&event.isPrimary)handlers.tile(-1,false);return}
    try{host.setPointerCapture(event.pointerId)}catch{}
    grip={kind:hit.kind,first:hit.i,moved:false,x:event.clientX,bounds:state.lay.slots.map(s=>[s.x0,s.x1])}
    hover(null)
    if(hit.kind==='t')handlers.tile(hit.i,false)
    else if(hit.kind==='b')handlers.select(hit.i)
  }
  host.onpointermove=event=>{
    const p=find(event)
    if(!p)return
    if(grip&&host.hasPointerCapture(event.pointerId)){
      if(Math.abs(event.clientX-grip.x)<4&&!grip.moved)return
      grip.moved=true
      if(grip.kind==='t'){
        const k=tileAt(state.lay,p.x,p.y,true)
        if(k>=0&&state.lay.tiles[k].at!==pinned)handlers.tile(state.lay.tiles[k].at,false)
      }else if(grip.kind==='b'){
        const i=slotAt(grip.bounds,p.x)
        if(i!==selected)handlers.select(i)
      }
      return
    }
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    hover(under(p))
  }
  host.onpointerup=host.onpointercancel=event=>{
    if(grip&&event.type==='pointerup'&&!grip.moved){
      if(grip.kind==='t')handlers.tile(grip.first,event.pointerType!=='touch')
      if(grip.kind==='m')handlers.rest()
    }
    grip=null
  }
  host.onpointerleave=()=>hover(null)
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){state.data=next;pinned=-1;if(selected>=next.values.length)selected=-1;layout()},
    point(i){if(i!==selected){selected=i;pinned=-1;layout()}},
    pick(k){if(k!==pinned){pinned=k;layout()}},
    room(right,bottom){extra.right=right;extra.bottom=bottom;layout()},
    fit:layout,
    clear(){hover(null)},
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=host.onpointerleave=null
      svg.innerHTML=''
    }
  }
}

// data: {key, values:(number|null)[], tiles:{up,upAt,down,downAt}[], level:{up,down}, worst}
// targets: {pills, axis, gains, losses, tag, pin, more, zero, tie, readout, bar, head}
// handlers: select(bucket), tile(position, open), rest(), preview(hit), seated(shown, more)
export function journalScene(host,lite,targets,handlers){
  return lite?plain(host,targets,handlers):model(host,targets,handlers)
}
