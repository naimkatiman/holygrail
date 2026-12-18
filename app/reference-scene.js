import { createStage, cove, ease, moved } from './stage-kit.js'
import { BoxGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, ExtrudeGeometry, Shape, CylinderGeometry, Color, Vector3 } from '../lib/three.js'

// The exposure history as a clay model. Height is linear in the change of
// each window and zero is the top edge of the plinth. Gains stand on it,
// losses hang through it into the niche. Text states the value, this places it.
const LENGTH=16,RISE=3.9,ROOF=.03,DROP=RISE+.22,BASE=.42,FRONT=.55,BACK=-2.1,WALL=-.14,MARGIN=.28,CAP=.36
const FLOOR=-(DROP+BASE),SIDE=LENGTH/2+MARGIN+CAP,FACE=FRONT-.1
const ink={gain:'#4d9c82',loss:'#c98466',deep:'#9c3f30',glaze:'#1a45cc',clay:'#f3f4f7',cord:'#1b2947'}
const paint=Object.fromEntries(Object.entries(ink).map(([key,value])=>[key,new Color(value)]))
const phone=size=>size.width<700

// Corner template: each vertex knows its corner and its direction on the
// fillet, so a block keeps one true edge radius at any size.
function corners(segments){
  const box=new BoxGeometry(1,1,1,segments,segments,segments)
  const at=box.getAttribute('position'),half=.5/segments
  const sign=new Float32Array(at.count*3),round=new Float32Array(at.count*3),v=new Vector3()
  for(let i=0;i<at.count;i++){
    v.fromBufferAttribute(at,i)
    sign.set([Math.sign(v.x),Math.sign(v.y),Math.sign(v.z)],i*3)
    v.set(v.x-Math.sign(v.x)*half,v.y-Math.sign(v.y)*half,v.z-Math.sign(v.z)*half).normalize()
    round.set([v.x,v.y,v.z],i*3)
  }
  const index=Array.from(box.getIndex().array)
  box.dispose()
  return {sign,round,index,count:at.count}
}
function blocks(template,capacity){
  const geometry=new BufferGeometry()
  const position=new BufferAttribute(new Float32Array(capacity*template.count*3),3)
  const normal=new BufferAttribute(new Float32Array(capacity*template.count*3),3)
  const color=new BufferAttribute(new Float32Array(capacity*template.count*3),3)
  const index=new Uint32Array(capacity*template.index.length)
  for(let b=0;b<capacity;b++){
    normal.array.set(template.round,b*template.count*3)
    for(let k=0;k<template.index.length;k++)index[b*template.index.length+k]=template.index[k]+b*template.count
  }
  position.setUsage(DynamicDrawUsage)
  color.setUsage(DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',color)
  geometry.setIndex(new BufferAttribute(index,1))
  return geometry
}
// Writes one block. y runs from zero to the signed height.
function shape(geometry,template,slot,b,fillet,tone){
  const position=geometry.getAttribute('position').array,color=geometry.getAttribute('color').array
  // A loss starts just under the plinth surface, so its top never shows through.
  const tall=Math.abs(b.h),sunk=b.h<0?Math.min(.02,tall/2):0
  const hx=b.w/2,hy=Math.max(tall-sunk,.004)/2,hz=b.d/2
  const r=Math.min(fillet,hx*.48,hy*.9,hz*.5)
  const cy=b.h<0?-hy-sunk:hy,cz=FACE+b.lift-hz
  const start=slot*template.count*3
  if(b.w<.002){position.fill(0,start,start+template.count*3);return}
  for(let i=0;i<template.count;i++){
    const k=i*3,o=start+k
    const y=cy+template.sign[k+1]*(hy-r)+template.round[k+1]*r
    position[o]=b.x+template.sign[k]*(hx-r)+template.round[k]*r
    position[o+1]=y
    position[o+2]=cz+template.sign[k+2]*(hz-r)+template.round[k+2]*r
    // Contact shade: a block is darker where it meets the zero plate.
    const contact=.8+.2*Math.min(1,Math.abs(y)/Math.max(.25,tall))
    const side=Math.abs(template.round[k])>.7?.9:1
    const shade=tone?contact*side:1
    color[o]=b.r*shade;color[o+1]=b.g*shade;color[o+2]=b.b*shade
  }
}
function plinth(){
  const outline=new Shape(),hole=new Shape(),r=.1,q=.045
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,-SIDE,FLOOR-.3,SIDE,0,r)
  round(hole,-(LENGTH/2+MARGIN),-DROP,LENGTH/2+MARGIN,-ROOF,q)
  outline.holes.push(hole)
  const bevel=.05
  const frame=new ExtrudeGeometry(outline,{depth:FRONT-BACK-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:10})
  frame.translate(0,0,BACK+bevel)
  const fill=new BoxGeometry(LENGTH+MARGIN*2+.1,DROP-ROOF+.02,WALL-BACK-.1)
  fill.translate(0,-(DROP+ROOF)/2,(WALL+BACK+.1)/2)
  return [frame,fill]
}

// Keep marker labels apart when two windows sit next to each other.
// A label under the model moves down while there is room above the controls.
const shelf=(host,width,height)=>host.getBoundingClientRect().top+height-(width<700?Math.min(262,height*.31)+4:106)
function arrange(targets,limit){
  const boxes=[]
  for(const node of targets.marks){
    node.style.setProperty('--stack','0px')
    const box=node.getBoundingClientRect(),below=node.classList.contains('below')
    let shift=0
    for(const other of boxes){
      if(box.left<other.right+1&&box.right>other.left-1&&box.top+shift<other.bottom+2&&box.bottom+shift>other.top-2)shift=below&&other.bottom+4+box.height<=limit?other.bottom-box.top+4:other.top-box.bottom-4
    }
    if(shift)node.style.setProperty('--stack',shift+'px')
    boxes.push({left:box.left,right:box.right,top:box.top+shift,bottom:box.bottom+shift})
  }
}

let kit=null
function parts(){
  if(kit)return kit
  const matte=new MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:0})
  const glaze=new MeshPhysicalMaterial({color:paint.glaze,roughness:.16,metalness:0,ior:1.8,clearcoat:1,clearcoatRoughness:.1,envMapIntensity:3.2})
  const porcelain=new MeshStandardMaterial({color:paint.clay,roughness:.74,metalness:0})
  const ground=new MeshStandardMaterial({color:'#cbd3e0',roughness:.92,metalness:0,envMapIntensity:.55})
  const line=new MeshStandardMaterial({color:paint.cord,roughness:.6,metalness:0})
  kit={matte,glaze,porcelain,ground,line,rough:corners(5),fine:corners(9)}
  return kit
}

function model(host,targets,handlers){
  const {matte,glaze,porcelain,ground,line,rough,fine}=parts()
  let stage,data=null,now=[],goal=[],selected=-1,hovered=-1,born=0,cordY=0,cordGoal=0,press=0,flat=false
  const capacity=96
  const row=blocks(rough,capacity),hero=blocks(fine,2)
  const [frame,fill]=plinth()
  const floor=cove({level:FLOOR,back:-46,radius:18,front:70,width:300,height:80})
  // The loss level is a cord strung across the niche, just proud of the block fronts.
  const strand=new CylinderGeometry(.015,.015,LENGTH+MARGIN*2+.1,8)
  strand.rotateZ(Math.PI/2)
  const cord=new Mesh(strand,line)
  cord.position.z=FACE+.08
  const meshes=[new Mesh(row,matte),new Mesh(hero,glaze),new Mesh(frame,porcelain),new Mesh(fill,porcelain),cord]
  for(const mesh of meshes)mesh.traverse(node=>{node.castShadow=node.receiveShadow=true;node.frustumCulled=false})
  const bed=new Mesh(floor,ground)
  bed.receiveShadow=true
  const pitch=()=>LENGTH/goal.length
  const depth=(units,step)=>Math.min(.6,step*(.8+.035*Math.log2(Math.max(1,units))))
  // A phone frames the windows around the selection and follows it.
  // A wide screen frames the whole history.
  const home=size=>{
    const peak=goal.reduce((most,b)=>Math.max(most,b.h),.5)+.25
    if(!phone(size))return {azimuth:.34,elevation:.21,box:[[-SIDE,FLOOR,BACK],[SIDE,peak,FRONT]],inset:{top:Math.max(256,size.height*.27),bottom:Math.max(170,size.height*.19),left:size.width*.035,right:Math.max(210,size.width*.05)}}
    const span=5.2,edge=LENGTH/2+MARGIN+.1,x=goal[selected]?.x??LENGTH/2
    const left=Math.max(-edge,Math.min(edge-span,x-span*.68))
    return {azimuth:.32,elevation:.22,box:[[left,-DROP,WALL],[left+span,peak,FACE]],inset:{top:Math.min(236,size.height*.28),bottom:Math.min(262,size.height*.31),left:8,right:8}}
  }
  function paintBlock(target,i){
    const value=data.values[i],base=value>=0?paint.gain:data.reached[i]?paint.deep:paint.loss
    const vary=.91+.18*((Math.sin(i*12.9898+data.values.length)*43758.5453)%1+1)%1
    const glow=i===hovered?1.16:1
    target.r=base.r*vary*glow;target.g=base.g*vary*glow;target.b=base.b*vary*glow
  }
  function aims(){
    const n=data.values.length,step=LENGTH/n,scale=RISE/data.level
    goal=data.values.map((value,i)=>{
      const target={x:-LENGTH/2+(i+.5)*step,w:step*.76,h:value*scale,d:depth(data.units,step),lift:i===hovered?.035:0,r:0,g:0,b:0}
      paintBlock(target,i)
      return target
    })
    cordGoal=-Math.min(data.limit,data.level*1.2)*scale
    cord.visible=data.limit<=data.level+1e-12
  }
  function rebuild(){
    for(let i=0;i<capacity;i++){
      const b=now[i]
      if(!b||i===selected)shape(row,rough,i,{x:0,w:0,h:0,d:0,lift:0,r:0,g:0,b:0},.03,true)
      else shape(row,rough,i,b,.034,true)
    }
    const s=now[selected]
    if(s){
      shape(hero,fine,0,{...s,w:s.w*(1.04+.18*press),d:s.d*1.15,lift:.05*press,r:1,g:1,b:1},.05,false)
      // A glazed inlay on the lip keeps the selected window findable when its block is a sliver.
      shape(hero,fine,1,{x:s.x,w:pitch()*.9,h:.06,d:.075,lift:FRONT-.012-FACE,r:1,g:1,b:1},.02,false)
    }
    for(const g of [row,hero]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
    cord.position.y=cordY
    if(s)stage.focus([s.x,s.h/2,FACE])
  }
  function step(dt,time){
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed)=>{
      const next=snap?target:ease(value,target,dt,speed)
      if(next!==target)moving=true
      return next
    }
    for(let i=0;i<goal.length;i++){
      const b=now[i],t=goal[i]
      if(!snap&&time<born+i/goal.length*420){moving=true;continue}
      b.x=reach(b.x,t.x,9);b.w=reach(b.w,t.w,9);b.h=reach(b.h,t.h,7.5);b.d=reach(b.d,t.d,9);b.lift=reach(b.lift,t.lift,18)
      b.r=reach(b.r,t.r,12);b.g=reach(b.g,t.g,12);b.b=reach(b.b,t.b,12)
    }
    cordY=reach(cordY,cordGoal,8)
    press=reach(press,1,13)
    rebuild()
    return moving
  }
  // Exact hit on a block first, then the column the pointer is over.
  function hit(ray,exact){
    let best=-1,near=Infinity
    const o=ray.origin,d=ray.direction
    for(let i=0;i<now.length;i++){
      const b=now[i],x0=b.x-b.w/2,x1=b.x+b.w/2,y0=Math.min(0,b.h),y1=Math.max(0,b.h),z1=FACE+b.lift,z0=z1-b.d
      let t0=0,t1=Infinity
      for(const [p,v,a,c] of [[o.x,d.x,x0,x1],[o.y,d.y,y0,y1],[o.z,d.z,z0,z1]]){
        if(Math.abs(v)<1e-9){if(p<a||p>c){t0=Infinity;break}continue}
        const u=(a-p)/v,w=(c-p)/v
        t0=Math.max(t0,Math.min(u,w));t1=Math.min(t1,Math.max(u,w))
      }
      if(t0<=t1&&t0<near){near=t0;best=i}
    }
    if(best>=0||Math.abs(d.z)<1e-9)return best<0?null:best
    const t=(FACE-o.z)/d.z,x=o.x+d.x*t,y=o.y+d.y*t
    if(exact&&(y<-DROP||y>RISE+.4||Math.abs(x)>LENGTH/2+.1))return null
    return Math.max(0,Math.min(now.length-1,Math.floor((x+LENGTH/2)/pitch())))
  }
  function hover(i){
    const next=i??-1
    if(next===hovered)return
    hovered=next
    if(data){aims();stage?.invalidate()}
    handlers.preview(next<0?null:next)
  }
  // Where a label for block i goes: above a gain, under the tip of the
  // deepest loss, on the base band for any other loss.
  function tip(i,out,deepest){
    const b=now[i]
    if(!b)return false
    if(b.h>=0)out.set(b.x,b.h+.12,FACE-b.d/2)
    else if(deepest)out.set(b.x,b.h-.08,FACE)
    else out.set(b.x,-DROP-.04,FRONT+.04)
    return true
  }
  const edge=()=>phone(stage)?[Math.min(236,stage.height*.28)+26,60,stage.height*.37,60]:[110,70,120,70]
  function start(){
    stage=createStage(host,{
      look:{fov:17,softness:7,background:'#f3f5f9',aperture:.00016,blur:.004,drift:.03,orbit:{azimuth:.62,elevation:.2,rest:.8},haze:[1.02,1.8],sun:'#fff0dc',sunFrom:[-.6,.66,.45],sunPower:4.2,fill:'#bcd0ff',bounce:'#e8e4dc',fillPower:.55,environment:.3,
        panels:[[[-.55,.62,.56],26,18,'#fff8ee',7],[[.8,.25,-.5],6,20,'#d5e4ff',1.6],[[-.3,-.12,.95],16,9,'#ffffff',2.4]]},
      home,
      pointer:{
        hit:(ray,event)=>hit(ray,true),
        hover,
        press(i){hover(null);handlers.select(i)},
        drag(ray){const i=hit(ray,false);if(i!==null&&i!==selected)handlers.select(i)}
      },
      drawn(){arrange(targets,shelf(host,stage.width,stage.height))},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    stage.add(...meshes,bed)
    stage.cover([1,-1,-.6],10.6)
    stage.animate(step)
    stage.anchor(targets.tag,out=>hovered>=0&&tip(hovered,out,true))
    targets.marks.forEach((node,k)=>stage.anchor(node,out=>data?tip(data.indices[k],out,k===0&&!node.dataset.edge):false,edge))
    // The loss chip hangs off the right end of the cord. A phone has no room
    // beside the model, so there it docks under the result.
    stage.anchor(targets.cord,out=>{out.set(SIDE,cord.visible?cordY:-DROP,FRONT);return Boolean(data)},()=>phone(stage)?[190,14,stage.height-190,stage.width-14]:[100,190,110,20])
    host.classList.add('fx-live')
    return true
  }
  let chart=null
  function fallback(){
    flat=true
    host.classList.remove('fx-live')
    chart=plain(host,targets,handlers)
    if(data){chart.set(data);chart.point(selected)}
  }
  function revive(){
    chart?.destroy()
    chart=null
    stage?.dispose()
    stage=null
    flat=false
    if(!start()){fallback();return}
    if(data){const keep=data;data=null;now=[];api.set(keep);api.point(selected)}
  }
  const api={
    set(next){
      if(flat){data=next;chart.set(next);return}
      const first=!data,old=now,shift=next.values.length-old.length
      data=next
      aims()
      now=goal.map((t,i)=>{
        const from=old[i-shift]
        return from?{...from}:{...t,h:0,w:first?t.w:0,lift:0}
      })
      if(first){born=performance.now();cordY=cordGoal}
      stage.refit(!first)
      stage.invalidate()
    },
    point(i){
      if(flat){selected=i;chart.point(i);return}
      if(i===selected)return
      // The first selection is the view's own, so the idle drift survives it.
      if(selected>=0)stage.settle()
      selected=i
      press=stage.still?1:0
      if(phone(stage))stage.refit()
      stage.invalidate()
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      stage?.dispose()
      stage=null
      for(const item of [row,hero,frame,fill,floor,strand])item.dispose()
      host.classList.remove('fx-live')
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// Flat chart for Lite, for browsers without WebGL and after a lost context.
// Same scale rule, same colours, same selection.
function plain(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN}
  let data=null,selected=-1,hovered=-1,area=null
  const put=(node,x,y,show=true)=>{
    node.style.visibility=show?'':'hidden'
    node.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||!data)return
    const small=phone({width:w})
    const left=small?16:w*.07,right=w-(small?16:Math.max(230,w*.09)),top=small?Math.min(250,h*.3)+44:h*.27,bottom=h-(small?Math.min(262,h*.31)+58:h*.2)
    const n=data.values.length,step=(right-left)/n,zero=(top+bottom)/2,scale=(bottom-top)/2/data.level
    area={left,right,top,bottom,step,zero,scale,n}
    let body='<rect class="fx-plate" x="'+(left-14)+'" y="'+(zero-3)+'" width="'+(right-left+28)+'" height="6" rx="3"/>'
    data.values.forEach((v,i)=>{
      const tall=Math.max(1.5,Math.abs(v)*scale),kind=i===selected?'now':v>=0?'gain':data.reached[i]?'deep':'loss'
      body+='<rect class="fx-col '+kind+(i===hovered?' over':'')+'" x="'+(left+i*step+step*.12)+'" width="'+step*.76+'" y="'+(v>=0?zero-tall:zero)+'" height="'+tall+'" rx="'+Math.min(3,step*.2)+'"/>'
    })
    const cordY=zero+data.limit*scale
    if(data.limit<=data.level+1e-12)body+='<path class="fx-cord" d="M'+(left-14)+' '+cordY+'H'+(right+14)+'"/>'
    svg.innerHTML=body
    const tipY=i=>data.values[i]>=0?zero-Math.abs(data.values[i])*scale-8:bottom+10
    targets.marks.forEach((node,k)=>put(node,Math.max(66,Math.min(w-66,left+(data.indices[k]+.5)*step)),tipY(data.indices[k])))
    if(small)put(targets.cord,w-14,190)
    else put(targets.cord,right+18,data.limit<=data.level+1e-12?cordY:bottom)
    if(hovered>=0)put(targets.tag,left+(hovered+.5)*step,data.values[hovered]>=0?zero-Math.abs(data.values[hovered])*scale-8:zero+Math.abs(data.values[hovered])*scale+8)
    else put(targets.tag,0,0,false)
    arrange(targets,shelf(host,w,h))
  }
  const index=event=>{
    const box=host.getBoundingClientRect()
    return Math.max(0,Math.min(area.n-1,Math.floor((event.clientX-box.left-area.left)/area.step)))
  }
  const inside=event=>{
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    return area&&x>=area.left-6&&x<=area.right+6&&y>=area.top-30&&y<=area.bottom+20
  }
  function hover(i){
    if(i===hovered)return
    hovered=i
    layout()
    handlers.preview(i<0?null:i)
  }
  host.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0||!inside(event))return
    try{host.setPointerCapture(event.pointerId)}catch{}
    hover(-1)
    handlers.select(index(event))
  }
  host.onpointermove=event=>{
    if(host.hasPointerCapture(event.pointerId)){if(area)handlers.select(index(event));return}
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    hover(inside(event)?index(event):-1)
  }
  host.onpointerleave=()=>hover(-1)
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;layout()},
    point(i){if(i!==selected){selected=i;layout()}},
    clear(){hover(-1)},
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerleave=null
      svg.innerHTML=''
    }
  }
}

// data: {values, reached, level, limit, indices:[worst,best,latest], units}
export function referenceScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  const chart=plain(host,targets,handlers)
  return {set:chart.set,point:chart.point,clear:chart.clear,destroy:chart.destroy}
}
