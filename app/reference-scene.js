import { createStage, ease } from './stage-kit.js'
import { paint, ink, phone, daylight, materials, corners, blocks, block, shade, backdrop } from './clay-world.js'
import { labelLayer } from './reference-labels.js'
import { flatChart, frameOf, lens, scrubbing } from './reference-flat.js'
import { plinth, ribbon, engrave, clay, sizes } from './reference-parts.js'
import { BoxGeometry, PlaneGeometry, CapsuleGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, MeshPhysicalMaterial, SpotLight, BackSide, Color } from '../lib/three.js'

// The exposure history as a clay model. One slot per ECB publication day runs
// left to right. A window stands in the slot of its last day: a gain rises
// from the top of the plinth, a loss hangs into the niche, both on one linear
// scale. The loss limit is a sheet across the niche that deeper losses pierce.
// The lip under the niche carries the dates and the reference rate itself,
// with a bracket from the entry day to the exit day of the selected window.
// Text states every value. This places it.
const look={...daylight,near:6,sunFrom:[-.4,.78,.48],sunPower:3,fillPower:.42,softness:2.6,shadowDepth:.86,studio:'day',studioPower:.26,studioTurn:3.04,drift:0,haze:[1.25,3.4],orbit:{azimuth:.5,elevation:.16,rest:.8}}
const none={hx:0}
let rough=null,fine=null
function model(host,targets,handlers){
  const {glaze,porcelain,line}=materials()
  rough||=corners(4)
  fine||=corners(8)
  const labels=labelLayer(host,targets)
  const capacity=96,band={value:.03},dip={value:-1e3},wet={value:new Color(paint.deep.r/paint.loss.r,paint.deep.g/paint.loss.g,paint.deep.b/paint.loss.b)},edge={value:0}
  const body=clay(new MeshStandardMaterial({vertexColors:true,metalness:0,envMapIntensity:1.1}),dip,wet,edge,band,[.5,.86])
  const chosen=clay(new MeshPhysicalMaterial({vertexColors:true,metalness:0,clearcoat:.7,clearcoatRoughness:.22,envMapIntensity:1.5}),dip,wet,edge,band,[.32,.46])
  const rim=new MeshBasicMaterial({color:ink.cord,side:BackSide})
  const glass=new MeshPhysicalMaterial({color:'#ee9a7c',roughness:.1,metalness:0,transparent:true,opacity:.5,depthWrite:false,envMapIntensity:1.6})
  const lit=new MeshStandardMaterial({color:'#e7805c',emissive:'#ff7a4d',emissiveIntensity:.55,roughness:.35})
  const wash=new MeshBasicMaterial({color:'#d9694a',transparent:true,opacity:.1,depthWrite:false})
  const accent=new MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:0})
  const biscuit=new MeshStandardMaterial({color:'#e9e5e2',roughness:.92,metalness:0})
  const inlay=new MeshStandardMaterial({color:'#c6ccd9',roughness:.95,metalness:0})
  const steel=new MeshStandardMaterial({color:'#b4bccb',roughness:.3,metalness:.85,envMapIntensity:2.2})
  const row=blocks(rough,capacity),hero=blocks(fine,1),hull=blocks(fine,1),bits=blocks(rough,40)
  const rowMesh=new Mesh(row,body),heroMesh=new Mesh(hero,chosen),hullMesh=new Mesh(hull,rim),bitMesh=new Mesh(bits,line)
  const path=ribbon(96),leg=ribbon(24)
  const pathMesh=new Mesh(path.geometry,line),legMesh=new Mesh(leg.geometry,accent)
  const beam=new SpotLight('#fff1dc',0,0,.07,1,0)
  const centre=new Float32Array(120),pitch=new Float32Array(120),spot=[0,0]
  let stage=null,d=null,compact=false,built=[],sheet=null,sheetEdge=null,tide=null,knob=null,arm=null,dates=null,inset=null
  let data=null,now=[],slots=0,selected=-1,hovered=-1,born=0,flat=false,chart=null
  let focus=0,level=0,levelGoal=0,held=false,grab=0,press=1,crest=.3

  // Static set: rebuilt only when the layout changes between wide and phone.
  function build(){
    for(const item of built){stage.scene.remove(item);item.geometry.dispose();item.release?.()}
    d=sizes(compact)
    const [frame,fill,...beads]=plinth(d),back=d.back-7.5
    const floor=backdrop({level:d.floor,back,radius:6,pool:[1,d.drop*.3,compact?15:13],depth:.42})
    const shadow=shade({boxes:[[d.x0,d.floor,d.back,d.x1,0,d.front]],sunFrom:look.sunFrom,level:d.floor,lift:.012,back,radius:6,front:d.front+9,top:d.floor+19,span:[d.x0-16,d.x1+18],sun:.42,sky:.5,tint:'#39425c'})
    // The limit rides a rod on the post.
    const rod=new CylinderGeometry(d.line*1.1,d.line*1.1,d.rise+d.knob*2,12)
    rod.translate(d.rodX,-d.plate-d.rise/2,d.front+d.out)
    const mounts=[d.knob*.7,-d.rise-d.knob*.7].map(y=>{
      const mount=new BoxGeometry(d.line*3,d.line*3,d.out)
      mount.translate(d.rodX,-d.plate+y,d.front+d.out/2)
      return mount
    })
    const pill=new CapsuleGeometry(d.knob,d.post*.34,6,16)
    pill.rotateZ(Math.PI/2)
    knob=new Mesh(pill,glaze)
    const span=d.L+d.margin*2-.04
    const slab=new BoxGeometry(span,d.sheet,d.front+d.out-d.wall-.02)
    slab.translate(0,0,(d.front+d.out+d.wall+.02)/2)
    sheet=new Mesh(slab,glass)
    const lip=new BoxGeometry(span,d.sheet*.3,.02)
    lip.translate(0,d.sheet*.36,d.front+d.out)
    sheetEdge=new Mesh(lip,lit)
    const bar=new BoxGeometry(-span/2-d.rodX,d.sheet*.5,d.sheet*.5)
    bar.translate((d.rodX-span/2)/2,0,d.front+d.out)
    arm=new Mesh(bar,steel)
    const film=new PlaneGeometry(span,1)
    film.translate(0,-.5,d.wall+.004)
    tide=new Mesh(film,wash)
    dates=engrave(d,data?data.dates:[])
    const track=new BoxGeometry(span,d.beadTop-d.beadLow,.012)
    track.translate(0,(d.beadTop+d.beadLow)/2,d.front)
    const solid=[new Mesh(frame,porcelain),new Mesh(fill,biscuit),...beads.map(bead=>new Mesh(bead,porcelain)),new Mesh(track,inlay),new Mesh(rod,steel),...mounts.map(mount=>new Mesh(mount,steel)),arm,knob]
    for(const mesh of solid)mesh.castShadow=mesh.receiveShadow=true
    sheet.renderOrder=3
    tide.renderOrder=2
    built=[...solid,floor,shadow,sheet,sheetEdge,tide,dates.mesh]
    for(const mesh of built)mesh.frustumCulled=false
    stage.add(...built)
    stage.cover([0,-d.drop/2,0],Math.hypot(d.x1-d.x0,d.drop+d.lip+d.rise)/2+1.2)
  }
  function redate(){
    const old=dates.mesh
    stage.scene.remove(old)
    old.geometry.dispose()
    old.release()
    dates=engrave(d,data.dates)
    dates.mesh.frustumCulled=false
    built[built.indexOf(old)]=dates.mesh
    stage.add(dates.mesh)
  }
  const home=size=>{
    compact=phone(size)
    if(stage&&d.compact!==compact)build()
    const s=sizes(compact)
    inset=frameOf(host,targets,size,compact,stage?.exploring)
    return {azimuth:compact?.06:.08,elevation:compact?.25:.27,box:[[s.x0,s.floor,s.back],[s.x1,crest*s.rise+.1,s.front]],inset}
  }
  const tone=t=>.93+.14*((Math.sin(t*12.9898)*43758.5453)%1+1)%1
  function aim(target,i){
    const value=data.values[i],base=value>=0?paint.gain:paint.loss,vary=tone(i+data.steps)*(i===hovered?1.14:1)
    target.h=value/data.level*d.rise
    target.r=base.r*vary;target.g=base.g*vary;target.b=base.b*vary
    target.lift=i===hovered?.04:0
  }
  function draw(){
    lens(slots,focus,d.swell,d.reach,-d.L/2,d.L,centre,pitch)
    const steps=data.steps,deep=Math.min(d.depth,d.L/slots*1.3)
    for(let i=0;i<capacity;i++){
      const b=now[i]
      if(!b||i===selected||b.grow<.01){block(row,rough,i,none,0);continue}
      const t=i+steps,tall=Math.max(Math.abs(b.h),.012)
      block(row,rough,i,{x:centre[t],y:b.h<0?-d.plate-tall/2+.01:tall/2,z:d.face+b.lift-deep/2,hx:pitch[t]*.39*b.grow,hy:tall/2,hz:deep/2,r:b.r,g:b.g,b:b.b},d.fillet,(k,y)=>.82+.18*Math.min(1,Math.abs(y)/Math.max(.3,tall*.5)))
    }
    const s=now[selected]
    if(s){
      const t=selected+steps,tall=Math.max(Math.abs(s.h),.012),out=d.outline
      const box={x:centre[t],y:s.h<0?-d.plate-tall/2+.01:tall/2,z:d.face+d.lift*press-deep/2,hx:pitch[t]*(.4+.03*press),hy:tall/2,hz:deep/2+.02,r:s.r*1.06,g:s.g*1.06,b:s.b*1.06}
      block(hero,fine,0,box,d.fillet*1.5)
      block(hull,fine,0,{...box,hx:box.hx+out,hy:box.hy+out,hz:box.hz+out},d.fillet*1.5+out)
      beam.position.set(centre[t]-2.5,d.rise*.9,d.front+16)
      beam.target.position.set(centre[t],s.h<0?s.h*.5-d.plate:s.h*.5,d.face)
      beam.intensity=1.5*press
    }else{block(hero,fine,0,none,0);block(hull,fine,0,none,0);beam.intensity=0}
    for(const g of [row,hero,hull]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
    // Limit sheet, its wash on the back wall and the knob that drags it.
    const on=data.limit<=data.level+1e-12,y=-d.plate-level
    sheet.visible=sheetEdge.visible=tide.visible=on
    sheet.position.y=sheetEdge.position.y=tide.position.y=arm.position.y=y
    arm.visible=on
    tide.scale.y=Math.max(.001,d.drop-d.plate-level)
    knob.position.set(d.rodX,on?y:-d.plate-d.rise,d.front+d.out+grab*d.knob*.5)
    knob.scale.setScalar(1+grab*.12)
    dip.value=on?y:-1e3
    band.value=d.sheet*.55
    edge.value=on?1:0
    // Rate path, bracket, date notches and the half-percent marks by the rod.
    const z=d.front+.012,low=data.low,high=data.high
    const yOf=rate=>d.pathLow+(d.pathHigh-d.pathLow)*(high>low?(rate-low)/(high-low):.5)
    path.set(slots,t=>centre[t],t=>yOf(data.rates[t]),z+.006,d.line*2.1)
    let slot=0
    const bar=(x,y,hx,hy,hz)=>block(bits,rough,slot++,{x,y,z:d.front+hz,hx,hy,hz,r:1,g:1,b:1},Math.min(hx,hy)*.9)
    for(const mark of dates.marks)bar(centre[mark.slot],-d.drop-d.notch/2-.015,d.line*.7,d.notch/2,.008)
    for(let k=1;k*data.tick<=data.level+1e-9&&slot<24;k++)bar(d.rodX+d.post*.27,-d.plate-k*data.tick/data.level*d.rise,d.post*.06,d.line*.5,.006)
    dates.place(centre)
    if(s){
      const a=selected,b=selected+steps,mid=(d.beadTop+d.beadLow)/2,half=(d.beadTop-d.beadLow)/2+d.line
      bar(centre[a],mid,d.line*1.3,half,.03)
      bar(centre[b],mid,d.line*1.3,half,.03)
      bar((centre[a]+centre[b])/2,d.beadLow,(centre[b]-centre[a])/2,d.line*1.3,.03)
      leg.set(steps+1,k=>centre[a+k],k=>yOf(data.rates[a+k]),z+.03,d.line*2.8,data.values[selected]>=0?paint.gain:paint.deep)
    }else leg.set(0)
    while(slot<40)block(bits,rough,slot++,none,0)
    bits.getAttribute('position').needsUpdate=true
  }
  function step(dt,time){
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed)=>{
      const next=snap?target:ease(value,target,dt,speed)
      if(next!==target)moving=true
      return next
    }
    for(let i=0;i<now.length;i++){
      const b=now[i],t=b.goal
      if(!snap&&time<born+i/now.length*460){moving=true;continue}
      b.h=reach(b.h,t.h,7.5);b.grow=reach(b.grow,1,9);b.lift=reach(b.lift,t.lift,18)
      b.r=reach(b.r,t.r,12);b.g=reach(b.g,t.g,12);b.b=reach(b.b,t.b,12)
    }
    focus=reach(focus,Math.max(0,selected)+data.steps,13)
    level=held?levelGoal:reach(level,levelGoal,10)
    grab=reach(grab,held?1:0,16)
    press=reach(press,1,12)
    draw()
    return moving
  }
  // True when a ray meets the front of the model, so a hover names a window
  // only over the model itself.
  function over(ray){
    const o=ray.origin,v=ray.direction
    if(!data||Math.abs(v.z)<1e-9)return false
    const t=(d.face-o.z)/v.z,x=o.x+v.x*t,y=o.y+v.y*t
    return y>=d.floor&&y<=crest*d.rise+.3&&Math.abs(x)<=d.L/2
  }
  function hover(i){
    const next=i??-1
    host.style.cursor=next<0?'':'pointer'
    if(next===hovered)return
    hovered=next
    if(data){now.forEach((b,k)=>aim(b.goal,k));stage?.invalidate()}
    handlers.preview(next<0?null:next)
  }
  // Where things are on screen, for the chips.
  function where(){
    const steps=data.steps,on=data.limit<=data.level+1e-12
    const bar=i=>{
      const b=now[i]
      if(!b)return null
      const x=centre[i+steps],tip=stage.project(x,b.h<0?b.h-d.plate:b.h,d.face,spot)
      if(!tip)return null
      const px=tip[0],py=tip[1],root=stage.project(x,0,d.front,spot)
      return {x:px,tip:py,root:root?root[1]:py,gain:b.h>=0}
    }
    const at=(x,y,z)=>{const p=stage.project(x,y,z,spot);return p?[p[0],p[1]]:null}
    return {width:stage.width,height:stage.height,compact,bar,
      knob:at(d.rodX,-d.plate-(on?level:d.rise),d.front+d.out),post:at(d.rodX,0,d.front)?.[1]??0,gutter:at(0,-d.plate-d.rise-d.gut*(compact?.03:.22),d.face)?.[1]??0,
      bracket:selected>=0?at((centre[selected]+centre[selected+steps])/2,d.floor+.02,d.front):null,
      selected,hovered,indices:data.indices,top:compact?inset.top-58:74,bottom:stage.height-inset.bottom+52}
  }
  function start(){
    stage=createStage(host,{
      look,home,
      // Sideways selects, vertical scrolls, the camera moves only in explore.
      // The axis runs along the face over the slots of the windows as they
      // stand without the lens.
      scrub:{...scrubbing(handlers,()=>now.length,(i,event)=>hover(i!==null&&over(stage.ray(event))?i:null),()=>{
        const bar=selected>=0?where().bar(selected):null
        return bar?[bar.x,Math.min(bar.tip,bar.root)]:null
      }),axis:()=>{
        const u=d.L/slots
        return [[-d.L/2+(data.steps+.5)*u,0,d.face],[d.L/2-u/2,0,d.face]]
      },relay:targets.marks},
      explore:{before:targets.bar},
      drawn(){if(data&&now.length)labels.place(where())},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    build()
    for(const mesh of [rowMesh,heroMesh,bitMesh,pathMesh,legMesh])mesh.castShadow=mesh.receiveShadow=true
    for(const mesh of [rowMesh,heroMesh,hullMesh,bitMesh,pathMesh,legMesh])mesh.frustumCulled=false
    stage.add(rowMesh,heroMesh,hullMesh,bitMesh,pathMesh,legMesh,beam,beam.target)
    host.classList.add('fx-live')
    return true
  }
  function fallback(){
    flat=true
    host.classList.remove('fx-live')
    chart=flatChart(host,targets,handlers)
    if(data){chart.set(data);chart.point(selected)}
  }
  function scrap(){
    stage?.dispose()
    stage=null
    for(const item of built){item.geometry.dispose();item.release?.()}
    built=[]
  }
  // The context came back. The slider stays focused across the swap.
  function revive(){
    const had=host.ownerDocument.activeElement===host
    chart?.destroy()
    chart=null
    scrap()
    flat=false
    if(!start())fallback()
    else if(data){const keep=data,was=selected;data=null;now=[];selected=-1;api.set(keep);api.point(was)}
    if(had&&host.hasAttribute('tabindex'))host.focus({preventScroll:true})
  }
  const api={
    set(next){
      if(flat){data=next;chart.set(next);return}
      const first=!data,old=now,was=first?next.steps:data.steps,fresh=first||data.dates!==next.dates
      data=next
      slots=next.values.length+next.steps
      crest=Math.max(.06,Math.max(...next.values)/next.level)
      now=next.values.map((value,i)=>{
        const b=old[i+next.steps-was],goal={h:0,lift:0,r:0,g:0,b:0}
        return b?{...b,goal}:{h:0,lift:0,r:0,g:0,b:0,grow:first?1:0,goal,raw:true}
      })
      stage.refit(!first)
      for(const [i,b] of now.entries()){
        aim(b.goal,i)
        if(b.raw){b.r=b.goal.r;b.g=b.goal.g;b.b=b.goal.b;b.raw=false}
      }
      if(fresh)redate()
      levelGoal=Math.min(next.limit,next.level)/next.level*d.rise
      if(first){
        born=performance.now()
        level=levelGoal
        focus=slots-1
        stage.animate(step)
      }
      stage.invalidate()
    },
    point(i){
      if(flat){selected=i;chart.point(i);return}
      if(i===selected)return
      if(selected>=0)stage.settle()
      selected=i
      press=stage.still?1:0
      stage.invalidate()
      stage.synced()
    },
    limit(value){
      if(flat){chart.limit(value);return}
      data.limit=value
      levelGoal=Math.min(value,data.level)/data.level*d.rise
      stage.invalidate()
    },
    grip(on){
      if(flat){chart.grip(on);return}
      held=on
      stage.settle()
      stage.invalidate()
    },
    // The loss, as a share of the scale, at a pointer height on the rod.
    reach(clientY){
      if(flat)return chart.reach(clientY)
      const top=stage.project(d.rodX,-d.plate,d.front+d.out,spot)?.[1]??0,low=stage.project(d.rodX,-d.plate-d.rise,d.front+d.out,spot)?.[1]??1
      return (clientY-host.getBoundingClientRect().top-top)/(low-top)
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      scrap()
      for(const item of [row,hero,hull,bits,path.geometry,leg.geometry,body,chosen,rim,glass,lit,wash,accent,biscuit,inlay,steel])item.dispose()
      beam.dispose()
      host.classList.remove('fx-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// data: {values, level, limit, indices:[worst,best,latest], units, steps, rates, dates, low, high, tick}
export function referenceScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  return flatChart(host,targets,handlers)
}
