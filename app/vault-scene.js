import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, bed, corners, blocks } from './clay-world.js'
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Mesh, InstancedMesh, Matrix4, Color, MeshStandardMaterial, MeshPhysicalMaterial, ExtrudeGeometry, Shape, CylinderGeometry, RoundedBoxGeometry, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3 } from '../lib/three.js'
import { ingot } from '../lib/ingot.js'
import { flatVault, arrange } from './risk-flat.js'

// All observations use one common zero and one scale. The last physical
// segment is fractional so the height matches the value, even near zero.
export function layers(value,maximum) {
  if(!Number.isFinite(value)||!Number.isFinite(maximum)||value<0||maximum<=0||value>maximum)throw Error('Invalid amount for positive scale.')
  const height=value/maximum*3
  const pieces=[]
  for(let i=0;i<20;i++) {
    const h=Math.min(.15,height-i*.15)
    if(h<=1e-12)break
    pieces.push({start:i*.15,h})
  }
  return pieces
}

// The account as a clay model. Two stacks of cast bars stand on a plinth:
// balance and equity at the chosen snapshot, one zero, one scale for every
// date. Bars the equity stack lacks are glass. The plinth front carries the
// whole history as a low relief hanging from its lip.
const ROOF=.03,BASE=.4,FRONT=.6,BACK=-1.95,WALL=.34,MARGIN=.26,CAP=.34,ROW=-.9,FACE=FRONT-.09

// Writes one relief column. y runs from the lip to the signed height.
function shape(geometry,template,slot,b,fillet){
  const position=geometry.getAttribute('position').array,color=geometry.getAttribute('color').array
  const start=slot*template.count*3
  if(b.w<.002||Math.abs(b.h)<.0015){position.fill(0,start,start+template.count*3);return}
  const tall=Math.abs(b.h),sunk=b.h<0?Math.min(.02,tall/2):0
  const hx=b.w/2,hy=Math.max(tall-sunk,.004)/2,hz=b.d/2
  const r=Math.min(fillet,hx*.48,hy*.9,hz*.5)
  const cy=b.h<0?-hy-sunk:hy,cz=FACE+b.lift-hz
  for(let i=0;i<template.count;i++){
    const k=i*3,o=start+k
    const y=cy+template.sign[k+1]*(hy-r)+template.round[k+1]*r
    position[o]=b.x+template.sign[k]*(hx-r)+template.round[k]*r
    position[o+1]=y
    position[o+2]=cz+template.sign[k+2]*(hz-r)+template.round[k+2]*r
    // Contact shade: a column is darker where it meets the lip.
    const shade=(.82+.18*Math.min(1,Math.abs(y)/Math.max(.2,tall)))*(Math.abs(template.round[k])>.7?.9:1)
    color[o]=b.cr*shade;color[o+1]=b.cg*shade;color[o+2]=b.cb*shade
  }
}
function plinth(side,span,DROP){
  const FLOOR=-(DROP+BASE)
  const outline=new Shape(),hole=new Shape()
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,-side,FLOOR-.3,side,0,.1)
  round(hole,-span,-DROP,span,-ROOF,.045)
  outline.holes.push(hole)
  const bevel=.05
  const frame=new ExtrudeGeometry(outline,{depth:FRONT-BACK-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:10})
  frame.translate(0,0,BACK+bevel)
  const fill=new BoxGeometry(span*2+.1,DROP-ROOF+.02,WALL-BACK-.1)
  fill.translate(0,-(DROP+ROOF)/2,(WALL+BACK+.1)/2)
  return [frame,fill]
}
const noise=k=>((Math.sin(k*12.9898)*43758.5453)%1+1)%1

let rough=null,fine=null
function model(host,targets,handlers,small){
  const L=small?{length:6.2,half:1,offset:0,spread:1.2,bins:66,rise:5,drop:1.5}:{length:11.6,half:1.2,offset:2.9,spread:1.52,bins:168,rise:4.4,drop:1.9}
  const RISE=L.rise,GRID=RISE/3,DROP=L.drop,FLOOR=-(DROP+BASE),DEEP=DROP-.16
  const SIDE=L.length/2+MARGIN+CAP,DEPTH=L.half*1.06,NOSE=ROW+.575*DEPTH,LEFT=L.offset-L.spread,RIGHT=L.offset+L.spread
  const {matte,glaze,porcelain,line}=materials()
  rough||=corners(5)
  fine||=corners(8)
  const stone=paint.ground.clone().lerp(paint.cord,.3),ink=paint.cord.clone().lerp(paint.ground,.1),mute=paint.loss.clone().lerp(paint.clay,.6)
  let stage,data=null,flat=null,now=[],goal=[],per=1,selected=-1,hovered=-1,gauge=null,jog=null,lead=-1,born=0,press=0,grow=0,slide=0,slideGoal=0
  const have={balance:0,equity:0},want={balance:0,equity:0}

  const bar=new BufferGeometry()
  bar.setAttribute('position',new Float32BufferAttribute(ingot,3))
  bar.computeVertexNormals()
  const cast=new MeshStandardMaterial({color:'#fff',roughness:.8,metalness:0})
  const glass=new MeshPhysicalMaterial({color:paint.loss,transparent:true,opacity:.56,roughness:.2,metalness:0,clearcoat:1,clearcoatRoughness:.12,envMapIntensity:1.6,depthWrite:false})
  const piles=[new InstancedMesh(bar,cast,21),new InstancedMesh(bar,cast,42),new InstancedMesh(bar,glass,21)]
  const row=blocks(rough,L.bins),hero=blocks(fine,1)
  const [frame,fill]=plinth(SIDE,L.length/2+MARGIN,DROP)
  const ground=bed(FLOOR)
  // The balance level is a cord strung across both stacks.
  const strand=new CylinderGeometry(.014,.014,1,8)
  strand.rotateZ(Math.PI/2)
  const cord=new Mesh(strand,line)
  // The slider is a glazed clip that rides the lip, with a plumb line through the niche.
  const knob=new RoundedBoxGeometry(.24,.4,.22,5,.08)
  const rider=new Mesh(knob,glaze)
  const plumb=new CylinderGeometry(.01,.01,DROP-ROOF-.1,6)
  const drop=new Mesh(plumb,line)
  const dot=new SphereGeometry(.058,16,12)
  const pegs=[0,1,2].map(()=>new Mesh(dot,glaze))
  // A ruler under the niche: one notch where a new day begins, longer for the coarser step.
  const notch=new BoxGeometry(1,1,1)
  const ruler=new InstancedMesh(notch,line,64)
  let trail=null
  const solid=[piles[0],piles[1],new Mesh(row,matte),new Mesh(hero,matte),new Mesh(frame,porcelain),new Mesh(fill,porcelain),cord,rider,drop,...pegs]
  ruler.frustumCulled=false
  for(const mesh of solid){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
  piles[2].frustumCulled=false
  piles[2].renderOrder=2

  const at=i=>-L.length/2+(i+.5)/data.values.length*L.length
  const home=size=>phone(size)
    ?{azimuth:.16,elevation:.2,box:[[-SIDE,FLOOR,BACK],[SIDE,RISE*.9,FRONT]],inset:{top:Math.min(218,size.height*.26),bottom:Math.min(282,size.height*.335),left:4,right:4}}
    :{azimuth:.17,elevation:.19,box:[[-SIDE,FLOOR,BACK],[SIDE,RISE*.92,FRONT]],inset:{top:104,bottom:Math.max(150,size.height*.17),left:size.width*.03,right:size.width*.03}}
  function tint(target,i,glow){
    const value=data.values[i]||0,e=data.episode
    const base=e?(i<e.peak||i>e.end?mute:i<=e.trough?paint.deep:paint.loss):value>=0?paint.gain:paint.loss
    const vary=(.92+.16*noise(i+data.values.length))*glow
    target.cr=base.r*vary;target.cg=base.g*vary;target.cb=base.b*vary
  }
  function aims(){
    const n=data.values.length,scale=DEEP/data.level
    per=Math.max(1,Math.ceil(n/L.bins))
    const count=Math.ceil(n/per),step=L.length/count
    goal=[]
    for(let b=0;b<count;b++){
      let pick=b*per
      for(let i=pick+1;i<Math.min(n,(b+1)*per);i++)if(Math.abs(data.values[i]||0)>Math.abs(data.values[pick]||0))pick=i
      const target={x:-L.length/2+(b+.5)*step,w:Math.min(step*.78,.6),h:(data.values[pick]||0)*scale,d:FACE-WALL,lift:0,pick,cr:0,cg:0,cb:0}
      const over=hovered>=0&&Math.floor(hovered/per)===b
      if(over)target.lift=.04
      tint(target,pick,over?1.14:1)
      goal.push(target)
    }
  }
  // The bars of one stack between two amounts, on the shared grid of twenty.
  function bars(top,from,to){
    const out=[],a=from/data.maximum*3,z=to/data.maximum*3
    if(!(top>0))return out
    for(const p of layers(Math.min(top,data.maximum),data.maximum)){
      const start=Math.max(p.start,a),end=Math.min(p.start+p.h,z)
      if(end-start>1e-9)out.push({start,h:end-start})
    }
    return out
  }
  const matrix=new Matrix4(),size=new Matrix4(),shade=new Color(),spot=new Vector3()
  function pile(mesh,pieces,x,base,from=0){
    const lit=gauge&&(gauge.pile===1)===(x>L.offset)?gauge.bar:-1
    pieces.forEach((p,j)=>{
      const k=Math.round(p.start/.15)+(x>L.offset?31:0)
      matrix.makeRotationY((noise(k)-.5)*.034)
      size.makeScale(L.half,p.h*GRID,DEPTH)
      matrix.multiply(size)
      matrix.setPosition(x+(noise(k+7)-.5)*.022,p.start*GRID,ROW+(noise(k+13)-.5)*.018)
      mesh.setMatrixAt(from+j,matrix)
      if(base)mesh.setColorAt(from+j,shade.copy(base).multiplyScalar((.93+.14*noise(k+3))*(Math.floor(p.start/.15+1e-6)===lit?1.5:1)))
    })
    mesh.count=from+pieces.length
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    return pieces.length
  }
  function rebuild(){
    const balance=have.balance*grow,equity=have.equity*grow,low=Math.min(balance,equity)
    pile(piles[0],bars(balance,0,balance),LEFT,stone)
    const own=pile(piles[1],bars(equity,0,low),RIGHT,ink)
    pile(piles[1],bars(equity,low,equity),RIGHT,paint.gain,own)
    pile(piles[2],bars(balance,equity,balance),RIGHT,null)
    const level=balance/data.maximum*RISE
    cord.visible=balance>0
    cord.scale.x=RIGHT-LEFT+L.half*2+.12
    cord.position.set(L.offset,level-.012,NOSE+.03)
    const bin=selected<0?-1:Math.floor(selected/per)
    for(let i=0;i<L.bins;i++){
      const b=now[i]
      if(!b||i===bin)shape(row,rough,i,{x:0,w:0,h:0,d:0,lift:0,cr:0,cg:0,cb:0},.03)
      else shape(row,rough,i,b,.03)
    }
    if(bin>=0){
      const b=now[bin],own={x:slide,w:Math.min(Math.max(b.w*1.3,.09),L.length/goal.length),h:(data.values[selected]||0)*DEEP/data.level*grow,d:FACE-WALL+.04,lift:.04+.03*press,cr:0,cg:0,cb:0}
      tint(own,selected,1.2)
      shape(hero,fine,0,own,.04)
    }
    for(const g of [row,hero]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
    rider.position.set(slide,-.03,FRONT+.03)
    drop.position.set(slide,-(DROP+ROOF)/2-.04,FRONT-.03)
    stage.focus([RIGHT,(balance+equity)/2/data.maximum*RISE,NOSE])
  }
  // The recovery episode is a cord laid along the column tips, peak to end.
  function route(){
    const n=data.values.length
    data.ticks.slice(0,64).forEach(([i,major],k)=>{
      const tall=major?.13:.07
      matrix.makeScale(.014,tall,.012).setPosition(-L.length/2+i/n*L.length,-DROP-.05-tall/2,FRONT+.004)
      ruler.setMatrixAt(k,matrix)
    })
    ruler.count=Math.min(64,data.ticks.length)
    ruler.instanceMatrix.needsUpdate=true
    if(trail){stage.scene.remove(trail);trail.geometry.dispose();trail=null}
    const e=data.episode
    for(const peg of pegs)peg.visible=Boolean(e)
    if(!e)return
    const first=Math.floor(e.peak/per),last=Math.floor(e.end/per),points=[]
    for(let b=first;b<=last;b++)points.push(new Vector3(goal[b].x,Math.min(-.03,goal[b].h-.03),FACE+.04))
    if(points.length<2)points.push(points[0].clone().setX(points[0].x+.01))
    const y=i=>Math.min(-.03,(data.values[i]||0)*DEEP/data.level-.03)
    points[0].y=y(e.peak)
    const spine=new CatmullRomCurve3(points,false,'catmullrom',.08)
    trail=new Mesh(new TubeGeometry(spine,Math.min(900,points.length*6),.02,6,false),line)
    trail.castShadow=true
    trail.frustumCulled=false
    stage.scene.add(trail)
    ;[e.peak,e.trough,e.end].forEach((i,k)=>pegs[k].position.set(at(i),y(i),FACE+.05))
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
      if(!snap&&time<born+i/goal.length*380){moving=true;continue}
      b.h=reach(b.h,t.h,8);b.lift=reach(b.lift,t.lift,18)
      b.cr=reach(b.cr,t.cr,12);b.cg=reach(b.cg,t.cg,12);b.cb=reach(b.cb,t.cb,12)
    }
    have.balance=reach(have.balance,want.balance,10)
    have.equity=reach(have.equity,want.equity,10)
    grow=reach(grow,1,4.2)
    slide=reach(slide,slideGoal,22)
    press=reach(press,1,13)
    rebuild()
    return moving
  }
  // The relief answers along its whole face: a press or a drag picks the snapshot under it.
  function hit(ray,exact){
    const o=ray.origin,d=ray.direction
    if(!data||Math.abs(d.z)<1e-9)return null
    const t=(FACE-o.z)/d.z,x=o.x+d.x*t,y=o.y+d.y*t,n=data.values.length
    if(exact&&(y<-DROP-.34||y>.42||Math.abs(x)>L.length/2+MARGIN))return null
    return Math.max(0,Math.min(n-1,Math.floor((x+L.length/2)/L.length*n)))
  }
  // A press on a stack reads the level of the bar under it on the shared scale.
  function probe(ray){
    const o=ray.origin,d=ray.direction,t=(NOSE-o.z)/d.z,x=o.x+d.x*t,y=o.y+d.y*t
    if(y<0||selected<0)return null
    for(const [k,cx,value] of [[0,LEFT,have.balance],[1,RIGHT,Math.max(have.balance,have.equity)]]){
      if(Math.abs(x-cx)<=L.half&&y<=value/data.maximum*RISE+.03)return {pile:k,bar:Math.min(19,Math.floor(y/(RISE/20)))}
    }
    // Between the stacks there is no bar to read, yet a sideways drag still scrubs.
    return x>LEFT&&x<RIGHT&&y<=Math.max(have.balance,have.equity)/data.maximum*RISE?{pile:-1,bar:-1,at:hit(ray,false)}:null
  }
  // Above the plinth the pointer still reads the snapshot under it, like a hairline on a chart.
  function air(ray){
    const o=ray.origin,d=ray.direction
    if(!data||Math.abs(d.z)<1e-9)return null
    const t=(FACE-o.z)/d.z,x=o.x+d.x*t,y=o.y+d.y*t
    return y>0&&y<RISE+1.2&&Math.abs(x)<=L.length/2?hit(ray,false):null
  }
  function read(next){
    if(gauge?.pile===next?.pile&&gauge?.bar===next?.bar)return
    gauge=next
    stage?.invalidate()
    if(!next||next.pile<0){gauge=null;handlers.gauge(null);return}
    const top=next.pile?Math.max(data.balance[selected],data.equity[selected]):data.balance[selected]
    handlers.gauge(Math.min((next.bar+1)*data.maximum/20,top),next.pile)
  }
  function hover(h){
    const next=typeof h==='number'?h:h&&h.pile<0?h.at:-1
    read(h!==null&&typeof h==='object'?h:null)
    if(next===hovered)return
    hovered=next
    if(data){aims();stage?.invalidate()}
    handlers.preview(next<0?null:next)
  }
  // Screen pixels one snapshot spans along the relief, for dragging the stacks sideways.
  function pace(){
    const n=data.values.length,a=spot.set(at(0),0,FRONT).project(stage.camera).x
    return Math.max(1.5,Math.abs(spot.set(at(n-1),0,FRONT).project(stage.camera).x-a)/2*stage.width/Math.max(1,n-1))
  }
  const tip=(i,out)=>{
    const h=(data.values[i]||0)*DEEP/data.level
    out.set(at(i),h<0?h-.05:h+.08,FACE)
  }
  const rise=value=>value/data.maximum*RISE*grow
  const edge=()=>phone(stage)?[Math.min(236,stage.height*.28)+20,56,stage.height*.3,56]:[110,70,120,70]
  function start(){
    stage=createStage(host,{
      look:{...daylight,aperture:.00014,blur:.0035,drift:.028,orbit:{azimuth:.34,elevation:.12,rest:.8}},
      home,
      pointer:{
        hit:(ray,event)=>hit(ray,true)??probe(ray)??(event?.type==='pointermove'&&event.buttons===0?air(ray):null),
        hover,
        press(h,event){
          hover(null)
          if(typeof h==='number'){jog=null;handlers.select(h);return}
          jog={x:event.clientX,from:selected,pace:pace()}
          if(event.pointerType!=='mouse')read(h)
        },
        drag(ray,event){
          if(jog){
            read(null)
            const i=Math.max(0,Math.min(data.values.length-1,jog.from+Math.round((event.clientX-jog.x)/jog.pace)))
            if(i!==selected)handlers.select(i)
            return
          }
          const i=hit(ray,false)
          if(i!==null&&i!==selected)handlers.select(i)
        },
        release(){jog=null},
        miss(){read(null)}
      },
      drawn(){
        const span=Math.round((spot.set(0,-DROP,FRONT).project(stage.camera).y-spot.set(0,FLOOR,FRONT).project(stage.camera).y)/2*stage.height)
        if(span!==lead){lead=span;host.parentElement.style.setProperty('--lead',span+'px')}
        arrange(targets.pins(),targets.limit())
      },
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    stage.add(...solid,ruler,piles[2],ground)
    stage.cover([L.offset*.4,1,-.5],SIDE+2.6)
    stage.animate(step)
    stage.anchor(targets.balance,out=>{
      if(!data)return false
      const h=rise(have.balance),high=h>1.15
      targets.balance.classList.toggle('above',!high)
      out.set(LEFT,high?Math.min(h*.5,1.5):h+.12,NOSE)
    })
    stage.anchor(targets.equity,out=>{
      if(!data)return false
      const h=rise(Math.min(have.equity,have.balance)),high=h>1.15
      targets.equity.classList.toggle('above',!high)
      out.set(RIGHT,high?Math.min(h*.5,1.5):h+.12,NOSE)
    })
    stage.anchor(targets.gap,out=>{
      if(!data)return false
      const a=rise(have.balance),b=rise(have.equity)
      out.set(RIGHT,Math.max(a,b)+(Math.min(a,b)>1.15?.06:.62),ROW)
    })
    stage.anchor(targets.tag,out=>{
      if(!data)return false
      if(gauge){out.set(gauge.pile?RIGHT+L.half:LEFT-L.half,(gauge.bar+.5)*RISE/20,NOSE);return}
      if(hovered<0)return false
      tip(hovered,out)
    })
    stage.anchor(targets.from,out=>{if(!data)return false;out.set(-L.length/2-MARGIN+.06,-DROP-.25,FRONT)})
    stage.anchor(targets.to,out=>{if(!data)return false;out.set(L.length/2+MARGIN-.06,-DROP-.25,FRONT)})
    for(const node of targets.marks)stage.anchor(node,out=>{
      const i=data?.marks.get(node)
      if(i==null)return false
      out.set(at(i),FLOOR,FRONT+.03)
    },edge)
    host.classList.add('vault-live')
    return true
  }
  function fallback(){
    host.classList.remove('vault-live')
    flat=flatVault(host,targets,handlers)
    if(data){flat.set(data);flat.point(selected)}
  }
  function revive(){
    flat?.destroy()
    flat=null
    stage?.dispose()
    stage=null
    if(!start()){fallback();return}
    if(data){const keep=data,i=selected;data=null;now=[];selected=-1;api.set(keep);api.point(i)}
  }
  const api={
    set(next){
      if(flat){data=next;flat.set(next);return}
      const first=!data
      data=next
      aims()
      now=goal.map((t,i)=>now[i]&&now.length===goal.length?{...now[i],x:t.x,w:t.w,d:t.d,pick:t.pick}:{...t,h:0,lift:0})
      if(first){born=performance.now();grow=stage.still?1:0}
      route()
      stage.invalidate()
    },
    point(i){
      if(flat){selected=i;flat.point(i);return}
      if(i===selected||!data)return
      if(selected>=0)stage.settle()
      else{have.balance=data.balance[i];have.equity=data.equity[i];slide=at(i)}
      selected=i
      want.balance=data.balance[i]
      want.equity=data.equity[i]
      slideGoal=at(i)
      press=stage.still?1:0
      stage.invalidate()
    },
    clear(){if(flat)flat.clear();else hover(null)},
    destroy(){
      flat?.destroy()
      if(trail){trail.geometry.dispose();trail=null}
      stage?.dispose()
      stage=null
      for(const item of [bar,cast,glass,row,hero,frame,fill,ground.geometry,strand,knob,plumb,dot,notch,ruler,...piles])item.dispose()
      host.classList.remove('vault-live')
    }
  }
  if(!start())fallback()
  return api
}

// data: {balance, equity, maximum, minimum, values, level, episode, marks, ticks}
// A flat drawing serves Lite, signed accounts, browsers without WebGL and a lost context.
export function vaultScene(host,plain,targets,handlers){
  if(plain)return flatVault(host,targets,handlers)
  let small=phone({width:host.clientWidth}),data=null,selected=-1
  let scene=model(host,targets,handlers,small)
  // A phone gets a shorter plinth, so crossing that width builds the other model.
  const watch=new ResizeObserver(()=>{
    const next=phone({width:host.clientWidth})
    if(next===small||!host.clientWidth)return
    small=next
    scene.destroy()
    scene=model(host,targets,handlers,small)
    if(data){scene.set(data);scene.point(selected)}
  })
  watch.observe(host)
  return {
    set(next){data=next;scene.set(next)},
    point(i){selected=i;scene.point(i)},
    clear(){scene.clear()},
    destroy(){watch.disconnect();scene.destroy()}
  }
}
