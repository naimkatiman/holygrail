import { createStage, ease } from './stage-kit.js'
import { paint, daylight, materials, corners, blocks, block, ground } from './clay-world.js'
import { labelLayer } from './reference-labels.js'
import { flatChart, frameOf, scrubbing, pct } from './reference-flat.js'
import { sizes, field, modeOf, frame, ribbon, calendar, clay } from './reference-parts.js'
import { levels } from '../lib/levels.js'
import { BoxGeometry, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, SpotLight, Color } from '../lib/three.js'

// The exposure history in a shallow porcelain frame, seen almost straight on
// through a long lens, so equal values look equal. One slot per ECB
// publication day runs left to right. A window stands in the slot of its last
// day on the zero deck: a gain rises from it, a loss hangs below it, all four
// holding periods on one linear scale. The other three periods run as fine
// cords behind the bars; the cursor marks the same end date on all of them.
// The limit is a sheet below the deck that deeper losses pierce. The lip
// carries the months and the reference rate, with a bracket from the entry
// day to the exit day of the shown window. Text states every value. This places it.
const look={...daylight,fov:10,near:6,sunFrom:[-.5,.7,.55],haze:[1.3,3.6],drift:0,orbit:{azimuth:.5,elevation:.16,rest:.8}}
const none={hx:0}
let rough=null,fine=null
function model(host,targets,handlers){
  const {porcelain,line}=materials()
  rough||=corners(4)
  fine||=corners(8)
  const labels=labelLayer(host,targets)
  const capacity=96,band={value:.03},dip={value:-1e3},wet={value:new Color(paint.deep.r/paint.loss.r,paint.deep.g/paint.loss.g,paint.deep.b/paint.loss.b)},edge={value:0}
  const body=clay(new MeshStandardMaterial({vertexColors:true,metalness:0,envMapIntensity:1.1}),dip,wet,edge,band,[.48,.84])
  const chosen=clay(new MeshPhysicalMaterial({vertexColors:true,metalness:0,clearcoat:.8,clearcoatRoughness:.2,envMapIntensity:1.6}),dip,wet,edge,band,[.3,.44])
  const glass=materials().sheet.clone()
  glass.color.set('#ee9a7c');glass.opacity=.3
  const lit=new MeshStandardMaterial({color:'#e7805c',emissive:'#ff7a4d',emissiveIntensity:.5,roughness:.35})
  const accent=new MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:0})
  const back=new MeshStandardMaterial({color:'#eceff5',roughness:.9,metalness:0})
  const groove=new MeshStandardMaterial({color:'#cdd4e1',roughness:.9,metalness:0})
  const inlay=new MeshStandardMaterial({color:'#dde2eb',roughness:.95,metalness:0})
  const cobalt=new MeshStandardMaterial({color:'#2348d0',roughness:.4,metalness:0,emissive:'#2348d0',emissiveIntensity:.18})
  const row=blocks(rough,capacity),hero=blocks(fine,1),bits=blocks(rough,48),pins=blocks(fine,4)
  const rowMesh=new Mesh(row,body),heroMesh=new Mesh(hero,chosen),bitMesh=new Mesh(bits,groove),pinMesh=new Mesh(pins,accent)
  const path=ribbon(capacity),leg=ribbon(32),cords=[ribbon(capacity),ribbon(capacity),ribbon(capacity)]
  const pathMesh=new Mesh(path.geometry,line),legMesh=new Mesh(leg.geometry,accent),cordMeshes=cords.map(c=>new Mesh(c.geometry,accent))
  const unit=new BoxGeometry(1,1,1)
  const deck=new Mesh(unit,porcelain),deckEdge=new Mesh(unit,line),rod=new Mesh(unit,cobalt),sheet=new Mesh(unit,glass),sheetEdge=new Mesh(unit,lit)
  const beam=new SpotLight('#fff1dc',0,0,.06,1,0)
  const spot=[0,0],tint=new Color()
  let stage=null,d=null,mode='',built=[],set=null,axes=null,inset=null
  let data=null,now=[],slots=0,selected=-1,hovered=-1,born=0,flat=false,chart=null,held=false
  let lo=-.01,hi=.01,level=0,levelGoal=0,grabbed=false,grab=0,press=1
  const shown=()=>hovered>=0?hovered:selected

  // Static set: rebuilt only when the frame's proportions change.
  function build(){
    for(const item of built){stage.scene.remove(item);item.geometry.dispose()}
    set?.release()
    const f=frame(d)
    const solid=[new Mesh(f.case,porcelain),new Mesh(f.panel,back),new Mesh(f.track,inlay)]
    solid[0].castShadow=solid[0].receiveShadow=true
    // The back panel takes no cast shadows: a shadow of a bar there would
    // read as a second set of bars.
    solid[1].receiveShadow=false
    solid[2].receiveShadow=true
    built=solid
    for(const mesh of built)mesh.frustumCulled=false
    stage.add(...built)
    set=ground(stage,{boxes:[f.box],level:d.yb,pool:[0,d.H*.4,d.compact?16:14],depth:.4})
  }
  const home=size=>{
    const next=modeOf(size,{width:innerWidth,height:innerHeight})
    inset=frameOf(host,targets,size,next,stage?.exploring)
    if(!stage?.exploring||!d){
      const fresh=sizes(next,(size.width-inset.left-inset.right)/Math.max(40,size.height-inset.top-inset.bottom))
      if(!d||fresh.mode!==d.mode||fresh.H!==d.H){d=fresh;mode=next;if(stage)build();if(data)rescale()}
    }
    return {azimuth:d.compact?-.012:-.018,elevation:d.compact?.07:.085,box:[[d.x0,d.yb,d.zb-.12],[d.x1,d.yt,d.zf]],inset}
  }
  // Numbered levels on the right of the frame and month names in the lip.
  function rescale(){
    if(!axes||!data)return
    axes.set({
      value:{min:data.lo,max:data.hi,most:d.mode==='wide'?6:4,side:'right',format:pct,
        at:v=>[d.x1,field(d,slots,lo,hi).y(v),d.zf],stop:v=>[d.x1-.02,field(d,slots,lo,hi).y(v),d.zf]},
      along:{side:'below',ticks:calendar(data.dates,d.compact).map(m=>({at:[field(d,slots,lo,hi).x(m.slot),d.dateY,d.zf],text:m.text}))}
    })
  }
  const tone=t=>.94+.12*((Math.sin(t*12.9898)*43758.5453)%1+1)%1
  function aim(b,i){
    const value=data.values[i],base=value>=0?paint.gain:paint.loss,vary=tone(i+data.steps)
    b.goal=value
    b.tr=base.r*vary;b.tg=base.g*vary;b.tb=base.b*vary
  }
  function draw(){
    const f=field(d,slots,lo,hi),steps=data.steps,at=shown()
    const half=stage.atLeast(f.u*.34,0,f.y0,d.barZ,2.2),deep=d.depth/2,front=d.barZ
    for(let i=0;i<capacity;i++){
      const b=now[i]
      if(!b||i===at||b.grow<.01){block(row,rough,i,none,0);continue}
      const tall=Math.max(Math.abs(b.v)*f.K,.012)*b.grow,up=b.v>=0
      block(row,rough,i,{x:f.x(i+steps),y:up?f.y0+d.deck/2+tall/2:f.y0-d.deck/2-tall/2,z:front,hx:half,hy:tall/2,hz:deep,r:b.r,g:b.g,b:b.b},d.line*.9,(k,y)=>.86+.14*Math.min(1,Math.abs(y-f.y0)/Math.max(.3,tall*.5)))
    }
    const s=now[at]
    if(s){
      const x=f.x(at+steps),tall=Math.max(Math.abs(s.v)*f.K,.012),up=s.v>=0
      block(hero,fine,0,{x,y:up?f.y0+d.deck/2+tall/2:f.y0-d.deck/2-tall/2,z:front+d.lift*press,hx:half*1.55,hy:tall/2,hz:deep,r:s.r*1.08,g:s.g*1.08,b:s.b*1.08},d.line*.9)
      beam.position.set(x-2.5,f.y0+d.H*.9,d.zf+16)
      beam.target.position.set(x,up?f.y0+tall*.5:f.y0-tall*.5,front)
      beam.intensity=1.3*press
      rod.visible=true
      rod.position.set(x,(d.top-d.mb)/2,d.rodZ)
      rod.scale.set(stage.atLeast(d.rod,x,f.y0,d.rodZ,1.4)*2,d.top+d.mb,d.rod*2)
    }else{block(hero,fine,0,none,0);beam.intensity=0;rod.visible=false}
    for(const g of [row,hero]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
    // The zero deck and its inked front edge, the limit sheet below it.
    const span=d.in1-d.in0-.02
    deck.position.set(0,f.y0,(d.zb+d.zf-.04)/2)
    deck.scale.set(span,d.deck,d.zf-.04-d.zb)
    deckEdge.position.set(0,f.y0,d.zf-.035)
    deckEdge.scale.set(span,d.deck*.42,.012)
    const on=data.limit<=-data.lo+1e-12,y=f.y0-level*f.K
    sheet.visible=sheetEdge.visible=on
    sheet.position.set(0,y,(d.zb+d.zf-.04)/2)
    sheet.scale.set(span,d.sheet,d.zf-.04-d.zb)
    sheetEdge.position.set(0,y+d.sheet*.36,d.zf-.035)
    sheetEdge.scale.set(span,d.sheet*.3,.02)
    dip.value=on?y:-1e3
    band.value=d.sheet*.55
    edge.value=on?1:0
    // Gridlines grooved into the back panel at every numbered level.
    let slot=0
    const bit=(x,y,hx,hy,hz,z)=>block(bits,rough,slot++,{x,y,z,hx,hy,hz,r:1,g:1,b:1},Math.min(hx,hy)*.9)
    for(const v of levels(data.lo,data.hi,d.mode==='wide'?6:4))if(v&&slot<10)bit(0,f.y(v),span/2,d.grid,.004,d.zb+.004)
    // The other holding periods as cords on the same scale, each with a pin
    // where the cursor crosses it.
    data.lanes.forEach((lane,k)=>{
      tint.set(lane.tone)
      cords[k].set(slots-lane.steps,t=>f.x(t+lane.steps),t=>f.y(lane.values[t+lane.steps]),d.cordZ+k*.012,stage.atLeast(d.cord/2,0,f.y0,d.cordZ,.75)*2,tint)
      const v=s?lane.values[at+steps]:NaN
      block(pins,fine,k,Number.isFinite(v)?{x:f.x(at+steps),y:f.y(v),z:d.cordZ+.06,hx:d.dot,hy:d.dot,hz:d.dot*.6,r:tint.r,g:tint.g,b:tint.b}:none,d.dot)
    })
    for(let k=data.lanes.length;k<3;k++){cords[k].set(0);block(pins,fine,k,none,0)}
    pins.getAttribute('position').needsUpdate=true;pins.getAttribute('color').needsUpdate=true
    // Rate path in the lip, with the shown window's leg and bracket.
    const z=d.zf+.012,span2=data.high-data.low
    const yOf=rate=>d.pathLow+(d.pathHigh-d.pathLow)*(span2>0?(rate-data.low)/span2:.5)
    path.set(slots,t=>f.x(t),t=>yOf(data.rates[t]),z+.006,d.line*2)
    if(s){
      const a=at,b=at+steps,mid=(d.pathHigh+d.pathLow)/2,reach=(d.pathHigh-d.pathLow)/2+d.line*3
      bit(f.x(a),mid,d.line*1.2,reach,.02,d.zf+.02)
      bit(f.x(b),mid,d.line*1.2,reach,.02,d.zf+.02)
      bit((f.x(a)+f.x(b))/2,mid-reach,(f.x(b)-f.x(a))/2,d.line*1.2,.02,d.zf+.02)
      leg.set(steps+1,k=>f.x(a+k),k=>yOf(data.rates[a+k]),z+.03,d.line*3,s.v>=0?paint.gain:paint.deep)
    }else leg.set(0)
    while(slot<48)block(bits,rough,slot++,none,0)
    bits.getAttribute('position').needsUpdate=true
  }
  function step(dt,time){
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed,small=1e-4)=>{
      const next=snap?target:ease(value,target,dt,speed,small)
      if(next!==target)moving=true
      return next
    }
    // Arrival: the bars rise left to right and are all up by about 1.1 s.
    for(let i=0;i<now.length;i++){
      const b=now[i]
      if(!snap&&time<born+i/now.length*520){moving=true;continue}
      b.grow=reach(b.grow,1,9,1e-3);b.v=reach(b.v,b.goal,9,1e-6)
      b.r=reach(b.r,b.tr,12,1e-3);b.g=reach(b.g,b.tg,12,1e-3);b.b=reach(b.b,b.tb,12,1e-3)
    }
    lo=reach(lo,data.lo,8,1e-6);hi=reach(hi,data.hi,8,1e-6)
    level=grabbed?levelGoal:reach(level,levelGoal,10,1e-6)
    grab=reach(grab,grabbed?1:0,16,1e-3)
    press=reach(press,1,12,1e-3)
    draw()
    return moving
  }
  // True when a ray meets the face of the field, so a hover names a window
  // only over the frame itself.
  function over(ray){
    const o=ray.origin,v=ray.direction
    if(!data||Math.abs(v.z)<1e-9)return false
    const t=(d.barZ-o.z)/v.z,x=o.x+v.x*t,y=o.y+v.y*t
    return y>=d.yb&&y<=d.yt&&x>=d.in0&&x<=d.in1
  }
  function hover(i){
    const next=i??-1
    host.style.cursor=next<0?'':'pointer'
    if(next===hovered)return
    hovered=next
    handlers.preview(next<0?null:next)
    stage?.invalidate(false)
  }
  // Where things are on screen, for the chips.
  function where(){
    const f=field(d,slots,lo,hi),steps=data.steps,on=data.limit<=-data.lo+1e-12
    const at=(x,y,z)=>{const p=stage.project(x,y,z,spot);return p?[p[0],p[1]]:null}
    const bar=i=>{
      const b=now[i]
      if(!b)return null
      const x=f.x(i+steps),z=i===shown()?d.barZ+d.lift*press:d.barZ,tall=Math.abs(b.v)*f.K*b.grow
      const tip=at(x,b.v>=0?f.y0+d.deck/2+tall:f.y0-d.deck/2-tall,z+d.depth/2),root=at(x,f.y0,d.zf)
      return tip&&root?{x:tip[0],tip:tip[1],root:root[1],gain:b.v>=0}:null
    }
    const tl=at(d.in0,d.top,d.zf),br=at(d.in1,-d.mb,d.zf),top=at(0,d.yt,d.zf),low=at(0,d.yb,d.zf),limit=on?at(d.in0,f.y0-level*f.K,d.zf):null
    return {width:stage.width,height:stage.height,compact:d.compact,bar,shown:shown(),held,indices:data.indices,limit:limit?limit[1]:null,
      field:{left:tl?.[0]??0,right:br?.[0]??0,top:tl?.[1]??0,bottom:br?.[1]??0},lanes:{top:(top?.[1]??0)-6,bottom:(low?.[1]??0)+6}}
  }
  const own={...handlers,hold:on=>{held=on;stage?.invalidate(false)}}
  function start(){
    stage=createStage(host,{
      look,home,
      // Sideways selects, vertical scrolls, the camera moves only in explore.
      // The axis runs along the face over the slots of the windows.
      scrub:{...scrubbing(own,()=>now.length,(i,event)=>hover(i!==null&&over(stage.ray(event))?i:null),()=>{
        const bar=shown()>=0?where().bar(shown()):null
        return bar?[bar.x,Math.min(bar.tip,bar.root)]:null
      }),axis:()=>{
        const f=field(d,slots,lo,hi)
        return [[f.x(data.steps),f.y0,d.barZ],[f.x(slots-1),f.y0,d.barZ]]
      },relay:targets.marks},
      explore:{before:targets.after},
      drawn(){if(data&&now.length)labels.place(where())},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    axes=stage.axes()
    build()
    for(const mesh of [rowMesh,heroMesh])mesh.castShadow=mesh.receiveShadow=true
    for(const mesh of [deck,sheet,sheetEdge])mesh.receiveShadow=true
    deck.castShadow=true
    const parts=[rowMesh,heroMesh,bitMesh,pinMesh,pathMesh,legMesh,...cordMeshes,deck,deckEdge,rod,sheet,sheetEdge]
    for(const mesh of parts)mesh.frustumCulled=false
    sheet.renderOrder=3
    stage.add(...parts,beam,beam.target)
    host.classList.add('fx-live')
    return true
  }
  function fallback(){
    flat=true
    axes=null
    host.classList.remove('fx-live')
    chart=flatChart(host,targets,handlers)
    if(data){chart.set(data);chart.point(selected)}
  }
  function scrap(){
    stage?.dispose()
    stage=null
    axes=null
    set?.release()
    set=null
    for(const item of built)item.geometry.dispose()
    built=[]
  }
  // The context came back. The slider stays focused across the swap.
  function revive(){
    const had=host.ownerDocument.activeElement===host
    chart?.destroy()
    chart=null
    scrap()
    flat=false
    d=null
    if(!start())fallback()
    else if(data){const keep=data,was=selected;data=null;now=[];selected=-1;api.set(keep);api.point(was)}
    if(had&&host.hasAttribute('tabindex'))host.focus({preventScroll:true})
  }
  const api={
    set(next){
      if(flat){data=next;chart.set(next);return}
      const first=!data,old=now,was=first?next.steps:data.steps
      data=next
      slots=next.dates.length
      // A bar keeps its slot (its end date) across a change of period, so it
      // grows or shrinks to the new value instead of jumping.
      now=next.values.map((value,i)=>{
        const b=old[i+next.steps-was]
        return b?{...b}:{v:0,grow:first?0:1,r:0,g:0,b:0,raw:true}
      })
      for(const [i,b] of now.entries()){
        aim(b,i)
        if(b.raw){b.r=b.tr;b.g=b.tg;b.b=b.tb;b.raw=false}
      }
      if(hovered>=now.length)hovered=-1
      levelGoal=Math.min(next.limit,-next.lo)
      if(first){
        born=performance.now()
        lo=next.lo;hi=next.hi
        level=levelGoal
        stage.animate(step)
      }
      rescale()
      stage.invalidate()
    },
    point(i){
      if(flat){selected=i;chart.point(i);return}
      if(i===selected)return
      selected=i
      press=stage.still?1:0
      stage.invalidate(false)
      stage.synced()
    },
    limit(value){
      if(flat){chart.limit(value);return}
      data.limit=value
      levelGoal=Math.min(value,-data.lo)
      stage.invalidate()
    },
    grip(on){
      if(flat){chart.grip(on);return}
      grabbed=on
      stage.invalidate()
    },
    // The loss, in percent, at a pointer height on the limit sheet.
    reach(clientY){
      if(flat)return chart.reach(clientY)
      const f=field(d,slots,lo,hi),zero=stage.project(d.in0,f.y0,d.zf,spot)?.[1]??0,one=stage.project(d.in0,f.y0-.01*f.K,d.zf,spot)?.[1]??1
      return (clientY-host.getBoundingClientRect().top-zero)/(one-zero)
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      scrap()
      for(const item of [row,hero,bits,pins,unit,path.geometry,leg.geometry,...cords.map(c=>c.geometry),body,chosen,glass,lit,accent,back,groove,inlay,cobalt])item.dispose()
      beam.dispose()
      host.classList.remove('fx-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// data: {values, steps, dates, rates, low, high, lo, hi, limit, indices:[worst,best,latest], lanes:[{steps, values by slot, tone}]}
export function referenceScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  return flatChart(host,targets,handlers)
}
