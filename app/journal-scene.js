import { createStage, ease } from './stage-kit.js'
import { paint, daylight, materials, corners, blocks, ground } from './clay-world.js'
import { labelLayer } from './journal-labels.js'
import { flatChart, phone, claims, clearance, scrubbing, wire, axisSpec } from './journal-flat.js'
import { FRONT, BACK, WALL, FACE, DEEP, HANG, PROUD, LIP, ROW, CHANNEL, BASE, CUT, wide, slim, side, measure, budget, bottom, slots, tall, tray, tileAt } from './journal-layout.js'
import { BoxGeometry, Mesh, Group, ExtrudeGeometry, Shape, SpotLight, Color } from '../lib/three.js'

// One Checkup lens as a clay model (see journal-layout.js for where things
// sit). The selected bucket lifts toward you under its own light; its trades
// lie in the tray below. Text states, this places.
const PIT=2.6
const REST=-(PIT+LIP+CHANNEL+BASE)
// A tight occlusion radius: a block close to the face darkens only its own
// crease, never a halo that could be read as a second block.
const look={...daylight,occlusionRadius:.2,drift:0,orbit:{azimuth:.5,elevation:.16,rest:.8}}

// Writes one block: y runs from zero to the signed height, the front face sits
// at z. A loss starts just under the plate, so its top never shows through.
function seat(geometry,template,slot,b,fillet,tone){
  const position=geometry.getAttribute('position').array,color=geometry.getAttribute('color').array
  const start=slot*template.count*3
  if(!b||b.w<.002||Math.abs(b.h)<.002){position.fill(0,start,start+template.count*3);return}
  const height=Math.abs(b.h),sunk=b.h<0?Math.min(.02,height/2):0
  const hx=b.w/2,hy=Math.max(height-sunk,.004)/2,hz=b.d/2
  const r=Math.min(fillet,hx*.48,hy*.9,hz*.5)
  const cy=(b.y??0)+(b.h<0?-hy-sunk:hy),cz=b.z-hz
  for(let i=0;i<template.count;i++){
    const k=i*3,o=start+k
    const y=cy+template.sign[k+1]*(hy-r)+template.round[k+1]*r
    position[o]=b.x+template.sign[k]*(hx-r)+template.round[k]*r
    position[o+1]=y
    position[o+2]=cz+template.sign[k+2]*(hz-r)+template.round[k+2]*r
    // Contact shade: a block darkens a little where it meets the plate.
    const contact=tone?.84+.16*Math.min(1,Math.abs(y-(b.y??0))/Math.max(.25,height)):1
    color[o]=b.r*contact;color[o+1]=b.g*contact;color[o+2]=b.b*contact
  }
}
// The porcelain at one rest depth: a solid face the losses hang on, a lip for
// the bucket names and a shallow tray channel for the trades. Everything below
// the face's top keeps a rest height, so the face can deepen or rise.
function plinth(form){
  const outline=new Shape(),channel=new Shape(),outer=side(form),inner=form.length/2+form.margin
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,-outer,REST,outer,0,.12)
  round(channel,-inner,-(PIT+LIP+CHANNEL),inner,-(PIT+LIP),.06)
  outline.holes.push(channel)
  const bevel=.045
  const frame=new ExtrudeGeometry(outline,{depth:FRONT-BACK-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:12})
  frame.translate(0,0,BACK+bevel)
  const floor=new BoxGeometry(inner*2+.1,CHANNEL+.02,FRONT-CUT-BACK-.1)
  floor.translate(0,-(PIT+LIP+CHANNEL/2),(FRONT-CUT+BACK+.1)/2)
  return [frame,floor].map(geometry=>({geometry,rest:Float32Array.from(geometry.getAttribute('position').array)}))
}
function deepen(part,pit){
  const at=part.geometry.getAttribute('position'),live=at.array,rest=part.rest
  for(let k=1;k<rest.length;k+=3)live[k]=rest[k]<-.6?rest[k]+PIT-pit:rest[k]
  at.needsUpdate=true
  part.geometry.computeBoundingSphere()
}

let fine=null,tiny=null
function model(host,targets,handlers){
  const {matte,porcelain}=materials()
  fine||=corners(8)
  tiny||=corners(2)
  const layer=labelLayer()
  // The scene as the labels see it: animated bars, the tray, the selection.
  const state={data:null,form:null,size:null,n:0,bars:[],tray:null,pit:PIT,selected:-1,hovered:null,pinned:-1,grow:1,known:i=>state.data?.values[i]!==null}
  let stage=null,goal=[],born=0,blocksDue=true,laid=null,held=false,flat=false,chart=null,body=[],seen=NaN,set=null,setFloor=0,room=null,extra=0,light=0,axes=null,unit=40
  // Gains stand and cast; losses are set into the face and cast nothing, so
  // no shadow on the face can be read as a second block.
  const bars=blocks(fine,8),hangs=blocks(fine,8),strip=blocks(tiny,180)
  const root=new Group()
  // The back of the niche and the tray floor are their own porcelain, a shade
  // cooler, so a recess reads as a lit case rather than a hole.
  const recess=porcelain.clone()
  recess.color=new Color('#e6eaf1')
  recess.sheen=.3
  const parts=[new Mesh(bars,matte),new Mesh(hangs,matte),new Mesh(strip,matte)]
  for(const mesh of parts){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
  parts[1].castShadow=false
  root.add(...parts)
  // The light on the selected bucket.
  const beam=new SpotLight('#fff4e6',0,0,.16,.85,0)
  wire(layer,targets,()=>state)

  function reform(next){
    for(const mesh of body){root.remove(mesh);mesh.geometry.dispose()}
    state.form=next
    body=plinth(next).map((part,k)=>{
      const mesh=new Mesh(part.geometry,k?recess:porcelain)
      // The frame casts no shadow: its own would fill the niche and read as data.
      mesh.castShadow=false
      mesh.receiveShadow=true
      mesh.frustumCulled=false
      mesh.userData=part
      return mesh
    })
    root.add(...body)
    seen=NaN
  }
  // Grounds the set at the plinth's resting depth for this lens; the floor
  // then follows the niche while it deepens or rises.
  function settle(){
    if(!stage||!state.size)return
    set?.release()
    setFloor=bottom(state.size)
    const s=side(state.form)
    set=ground(stage,{boxes:[[-s,setFloor,BACK,s,0,FRONT]],depth:.34})
    set.floor.frustumCulled=set.shadow.frustumCulled=false
  }
  function gauge(view){
    const form=state.form
    room=claims(host,targets,form.narrow,stage?.exploring)
    const inset={...room.inset,right:room.inset.right+extra}
    const b=budget(view,inset,form)
    unit=b.unit
    return {inset,size:state.data?measure(state.data.level,form,b.value,26/b.unit):null}
  }
  const home=view=>{
    const next=phone(view)?slim:wide,cut=next!==state.form
    if(cut)reform(next)
    const {inset,size}=gauge(view)
    const changed=size&&(!state.size||Math.abs(size.scale-state.size.scale)>state.size.scale*1e-6||Math.abs(size.room-state.size.room)>1e-6)
    if(changed){
      state.size=size
      plan()
      if(cut||!set)settle()
      axes?.set(axisSpec(state.data,size,next,next.narrow||room.aside))
    }
    layer.claim(room.keep)
    const s=side(next),floor=state.size?bottom(state.size):REST
    const top=state.size?(next.narrow||room.aside||stage?.exploring?state.size.peak:clearance(view,inset,room.readout,next,state.size,goal)):1.6
    return {azimuth:next.narrow?.05:.07,elevation:next.narrow?.13:.15,box:[[-s,floor,WALL],[s,top,FRONT+PROUD+.16]],inset}
  }
  function plan(){
    const {data,form,size}=state
    if(!data||!size)return
    const list=slots(data.values.length,form)
    // The selected block keeps its colour and steps forward into its light; the
    // others stay in their colour, a little paler, so the eye lands on one.
    const any=state.selected>=0
    goal=list.map((s,i)=>{
      const v=data.values[i],now=i===state.selected,over=state.hovered&&state.hovered.kind==='b'&&state.hovered.i===i
      const base=v===null||v===0?paint.ground:v>0?paint.gain:paint.loss
      const pale=any&&!now?(over?.05:.14):0,glow=now?1.06:1
      const mix=c=>(base[c]*(1-pale)+paint.clay[c]*pale)*glow
      return {x:s.x,w:v===null?0:s.w,h:tall(v,size),lift:now?FRONT-FACE+.02:over?.05:0,r:mix('r'),g:mix('g'),b:mix('b')}
    })
    state.n=list.length
    state.tray=state.selected>=0&&state.selected<list.length?tray(data.splits[state.selected],data.level,form,size,90,list[state.selected].x0+.04):null
  }
  function rebuild(){
    const {form}=state
    if(state.pit!==seen){
      seen=state.pit
      for(const mesh of body)deepen(mesh.userData,seen)
      if(set){const dy=bottom({pit:seen})-setFloor;set.floor.position.y=set.shadow.position.y=dy}
    }
    // Only what moved is written and uploaded again.
    if(blocksDue){
      blocksDue=false
      for(const g of [bars,hangs]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
      for(let i=0;i<8;i++){
        const b=state.bars[i]
        const up=b&&b.h>=0
        seat(bars,fine,i,up&&{x:b.x,w:b.w,h:b.h,d:DEEP,z:FACE+b.lift,r:b.r,g:b.g,b:b.b},.06,true)
        seat(hangs,fine,i,b&&!up&&{x:b.x,w:b.w,h:b.h,d:HANG,z:FRONT+PROUD+b.lift,r:b.r,g:b.g,b:b.b},.06,true)
      }
    }
    // Tiles grow along their row from its start.
    const t=state.tray,reach=t?t.start+(Math.max(t.ends.win,t.ends.loss)-t.start)*state.grow:0
    const over=state.hovered&&state.hovered.kind==='t'?state.hovered.i:-1
    const key=[t,reach,state.pinned,over,state.selected]
    if(!laid||key.some((v,i)=>v!==laid[i])){
      laid=key
      for(const name of ['position','color'])strip.getAttribute(name).needsUpdate=true
      for(let k=0;k<180;k++){
        const tile=t?.tiles[k]
        if(!tile||tile.x0>reach){seat(strip,tiny,k,null);continue}
        const lit=tile.at===state.pinned||tile.at===over
        const base=tile.v>0?paint.gain:tile.v<0?paint.loss:paint.ground
        const vary=(.94+.12*(((Math.sin(k*12.9898+state.selected*3.1)*43758.5453)%1+1)%1))*(lit?1.16:1)
        seat(strip,tiny,k,{x:(tile.x0+Math.min(tile.x1,reach))/2,y:tile.y-ROW*.42,w:Math.max(.006,Math.min(tile.x1,reach)-tile.x0),h:ROW*.84,d:.13,z:FRONT-CUT+.14+(lit?.05:0),r:base.r*vary,g:base.g*vary,b:base.b*vary},.018,false)
      }
    }
    const s=state.bars[state.selected]
    if(s&&s.w){
      beam.position.set(s.x-2.2,Math.max(0,s.h)+4.5,FRONT+7)
      beam.target.position.set(s.x,s.h/2,s.h<0?FRONT:FACE)
      beam.target.updateMatrixWorld()
    }
    beam.intensity=s&&s.w?light*2.4:0
  }
  function step(dt,time){
    if(!goal.length||!state.size)return false
    let moving=false
    // Reduced motion cuts; so does a scrub, where the finger is the motion.
    const snap=stage.still||held
    const reach=(value,target,speed)=>{
      // A snap of a fiftieth of a pixel's worth ends each move well inside 1.8 s.
      const next=snap?target:ease(value,target,dt,speed,2e-3)
      if(next!==target)moving=true
      return next
    }
    state.pit=reach(state.pit,state.size.pit,12)
    light=reach(light,state.selected>=0?1:0,12)
    state.grow=reach(state.grow,1,10)
    while(state.bars.length<goal.length)state.bars.push({...goal[state.bars.length],h:0,lift:0})
    state.bars.forEach((b,i)=>{
      const t=goal[i]||{...b,h:0,w:0,lift:0}
      if(!snap&&time<born+i*40){moving=true;return}
      const was=b.x+b.w*3+b.h*7+b.lift*11+b.r+b.g*13+b.b*17
      for(const key of ['x','w'])b[key]=reach(b[key],t[key],12)
      b.h=reach(b.h,t.h,11)
      for(const key of ['lift','r','g','b'])b[key]=reach(b[key],t[key],14)
      if(b.x+b.w*3+b.h*7+b.lift*11+b.r+b.g*13+b.b*17!==was)blocksDue=true
    })
    while(state.bars.length>goal.length&&!state.bars.at(-1).w&&Math.abs(state.bars.at(-1).h)<.001){state.bars.pop();blocksDue=true}
    rebuild()
    return moving
  }
  // A ray onto the model's front: a trade tile, a bucket, or nothing.
  function find(ray){
    const d=ray.direction,o=ray.origin
    if(!state.size||Math.abs(d.z)<1e-9)return null
    const at=z=>{const t=(z-o.z)/d.z;return t>0?{x:o.x+d.x*t,y:o.y+d.y*t}:null}
    const front=at(FRONT)
    if(!front||Math.abs(front.x)>side(state.form))return null
    if(state.tray){
      const p=at(FRONT-CUT+.14),k=p?tileAt(state.tray,p.x,p.y):-1
      if(k>=0)return {kind:'t',i:state.tray.tiles[k].at}
    }
    const p=at(FACE)
    if(!p||p.y>state.size.peak||p.y<-(state.size.pit+LIP))return null
    const list=slots(state.n,state.form)
    let i=0
    while(i<list.length-1&&p.x>list[i].x1)i++
    return {kind:'b',i}
  }
  function hover(next){
    const same=next===state.hovered||(next&&state.hovered&&next.kind===state.hovered.kind&&next.i===state.hovered.i)
    if(same)return
    state.hovered=next
    host.style.cursor=next?.kind==='t'?'pointer':''
    plan()
    stage?.invalidate()
    handlers.preview(next)
  }
  // While a finger or pointer scrubs, selection changes land at once.
  function hold(scrub){
    return {...scrub,start(p){held=true;scrub.start(p)},end(p){scrub.end(p);held=false}}
  }
  function start(){
    if(!state.form)reform(phone({width:host.clientWidth||innerWidth})?slim:wide)
    stage=createStage(host,{
      look,home,
      // Sideways selects bucket by bucket, vertical scrolls, the camera moves only in explore.
      scrub:{...hold(scrubbing(handlers,(p,event)=>hover(p===null?null:find(stage.ray(event))),(p,event,pick)=>{
        const hit=find(stage.ray(event))
        if(hit&&hit.kind==='t'){handlers.tile(hit.i,event.pointerType==='mouse');return}
        handlers.tile(-1,false)
        pick(p)
      },()=>{
        const b=state.bars[state.selected]
        return b?stage.project(b.x,Math.max(0,b.h),FACE,[0,0]):null
      })),axis:()=>{
        const list=slots(state.n||1,state.form)
        return [[list[0].x,0,FACE],[list[list.length-1].x,0,FACE]]
      },relay:targets.names},
      // Explore comes after the bar in the tab order, as it sits to its right.
      explore:{before:host.parentElement.querySelector('.dna-sheet'),frame:host.parentElement},
      drawn(){if(state.data)layer.place(stage.project,stage.width,stage.height)},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    stage.own(recess)
    stage.add(root,beam,beam.target)
    stage.animate(step)
    axes=stage.axes()
    host.classList.add('dna-live')
    return true
  }
  function fallback(){
    flat=true
    host.classList.remove('dna-live')
    axes=null
    set?.release();set=null
    chart=flatChart(host,targets,handlers)
    if(state.data){chart.set(state.data);chart.point(state.selected);chart.pick(state.pinned);chart.room(extra)}
  }
  function revive(){
    const had=host.ownerDocument.activeElement===host
    chart?.destroy()
    chart=null
    stage?.dispose()
    stage=null
    flat=false
    if(!start()){fallback();return}
    if(state.data){
      const keep=state.data,index=state.selected,tile=state.pinned
      state.data=null;state.bars=[];state.size=null;state.selected=-1;blocksDue=true;laid=null
      api.set(keep);api.point(index);api.pick(tile)
    }
    if(had&&host.hasAttribute('tabindex'))host.focus({preventScroll:true})
  }
  const api={
    set(next){
      if(flat){state.data=next;chart.set(next);return}
      const first=!state.data
      state.data=next
      state.pinned=-1
      state.hovered=null
      if(state.selected>=next.values.length)state.selected=-1
      state.size=gauge({width:stage.width,height:stage.height}).size
      if(first){born=performance.now();state.pit=state.size.pit}
      plan()
      settle()
      axes?.set(axisSpec(next,state.size,state.form,state.form.narrow||room?.aside))
      layer.measure()
      stage.refit(!first)
      stage.invalidate()
    },
    point(i){
      if(flat){state.selected=i;state.pinned=-1;state.hovered=null;chart.point(i);return}
      if(i===state.selected||!state.data)return
      state.selected=i
      state.pinned=-1
      state.hovered=null
      state.grow=stage.still?1:0
      plan()
      stage.invalidate()
      stage.synced()
    },
    pick(k){
      if(flat){state.pinned=k;chart.pick(k);return}
      if(k===state.pinned)return
      state.pinned=k
      layer.measure()
      stage.invalidate()
    },
    room(right){
      extra=right
      if(flat){chart.room(right);return}
      stage.refit()
    },
    // Label texts changed: measure them again. With fit, the headline changed
    // too and the camera makes room for it (never during a scrub).
    measure(fit=false){
      if(flat){chart.measure();return}
      layer.measure()
      if(fit)stage.refit()
      else stage.invalidate()
    },
    label(text){host.setAttribute('aria-label',text)},
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      set?.release()
      stage?.dispose()
      stage=null
      for(const item of [bars,hangs,strip,...body.map(mesh=>mesh.geometry)])item.dispose()
      beam.dispose()
      layer.clear()
      host.classList.remove('dna-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// data: {key, values:(number|null)[], splits:{up,upAt,down,downAt}[], level:{up,down,most}, worst}
// targets: {values, names, captions, tag, pin, readout, bar, head, explore()}
// handlers: select(i), tile(rank, open), preview(hit), read(), quiet(on), current(), count(), label()
export function journalScene(host,lite,targets,handlers){
  return lite?flatChart(host,targets,handlers):model(host,targets,handlers)
}
