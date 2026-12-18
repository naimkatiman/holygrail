import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, bed, corners, blocks, block } from './clay-world.js'
import { Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry, ExtrudeGeometry, Shape } from '../lib/three.js'
import { flatDesk, settle } from './replay-flat.js'

// The revealed candles as clay pieces in a porcelain case on the desk. Height
// is linear in price on one scale, the newest candle is at the right and the
// case beyond it stays empty: nothing here knows a later observation.
const RISE=5.9,EDGE=.42,TOP=RISE+EDGE*2,BASE=.82,RIM=.3,FRONT=.46,WALL=.46,DESK=.34,REACH=2.3,SHEET=FRONT+.3,BODY=.3,THIN=.19,SLOTS=56,TICKS=10
const hash=t=>((Math.sin(t*.0001+12.9898)*43758.5453)%1+1)%1
const round=(path,x0,y0,x1,y1,radius)=>{
  path.moveTo(x0+radius,y0)
  path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
  path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
  path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
  path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
}
// A case with a recessed back: the rim throws the shadow that gives the
// candles their depth, and its left face carries the price scale.
function casing(wide,label){
  const outline=new Shape(),hole=new Shape(),bevel=.045
  round(outline,-wide/2-label,-BASE,wide/2+RIM,TOP+RIM,.12)
  round(hole,-wide/2,0,wide/2,TOP,.07)
  outline.holes.push(hole)
  const frame=new ExtrudeGeometry(outline,{depth:FRONT+WALL-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:10})
  frame.translate(0,0,-WALL+bevel)
  const back=new BoxGeometry(wide+.1,TOP+.1,WALL-.06)
  back.translate(0,TOP/2,-(WALL-.06)/2)
  return [frame,back]
}

let rough=null,fine=null
function model(host,targets,handlers){
  const {matte,glaze,porcelain,line}=materials()
  rough||=corners(4)
  fine||=corners(8)
  let stage,data=null,now=[],goal=[],lay=null,hovered=-1,picked=-1,born=0,held=null,over='',flat=false,chart=null,ray=null,pitch=.3
  const view={min:0,max:1},aim={min:0,max:1},lv={},lg={}
  const row=blocks(rough,SLOTS*3),marks=blocks(rough,TICKS+3),slab=blocks(fine,1),hero=blocks(fine,3)
  const ground=bed(-BASE-DESK)
  const pane=new BoxGeometry(1,1,1),rod=new CylinderGeometry(1,1,1,12)
  rod.rotateZ(Math.PI/2)
  const glass=color=>new MeshStandardMaterial({color,transparent:true,opacity:.44,roughness:.18,metalness:0,depthWrite:false})
  const solid=color=>new MeshStandardMaterial({color,roughness:.5,metalness:0})
  const sheets={},made=[]
  for(const [kind,color] of [['stop',paint.deep],['target',paint.gain]]){
    const top=new Mesh(pane,glass(color)),rail=new Mesh(rod,solid(color))
    top.renderOrder=2
    sheets[kind]={top,rail}
    made.push(top.material,rail.material)
  }
  const entry=new Mesh(rod,line),latest=new Mesh(rod,glaze)
  const frame=new Mesh(pane,porcelain),back=new Mesh(pane,porcelain)
  const solids=[new Mesh(row,matte),new Mesh(marks,matte),new Mesh(slab,porcelain),new Mesh(hero,glaze),entry,latest,frame,back]
  for(const mesh of solids){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
  solids[1].castShadow=entry.castShadow=latest.castShadow=false
  let shell=[]
  const touch=()=>stage?.invalidate()
  const Y=value=>EDGE+(value-view.min)/(view.max-view.min||1)*RISE
  // A level beyond the scale waits on the edge of the case.
  const shelf=value=>Math.max(.1,Math.min(TOP-.1,Y(value)))
  const small=()=>Boolean(lay?.small)

  // The case takes the shape of the free part of the canvas, so a phone
  // gets a tall case with fewer candles instead of a shrunken wide one.
  function fit(size){
    const narrow=phone(size)
    const inset=narrow?{top:Math.min(152,size.height*.182),bottom:Math.min(262,size.height*.312),left:2,right:2}:
      {top:Math.max(182,size.height*.2),bottom:Math.max(112,size.height*.122),left:Math.max(22,size.width*.024),right:Math.max(160,size.width*.118)}
    const roomW=Math.max(40,size.width-inset.left-inset.right),roomH=Math.max(40,size.height-inset.top-inset.bottom)
    const tall=TOP+RIM+BASE+DESK+.42
    let label=.9,wide=10
    for(let pass=0;pass<3;pass++){
      wide=Math.max(5.6,Math.min(22,roomW/roomH*tall-label-RIM-.5))
      label=Math.max(.62,Math.min(1.5,(narrow?52:66)/(roomW/(wide+label+RIM+.5))))
    }
    const unit=roomW/(wide+label+RIM+.5)
    const next={wide,label,small:narrow,future:narrow?Math.min(wide*.36,112/unit):Math.max(.7,52/unit)}
    if(!lay||Math.abs(next.wide-lay.wide)>.01||Math.abs(next.label-lay.label)>.01||next.small!==lay.small){lay=next;relay()}
    return {azimuth:0,elevation:.2,box:[[-wide/2-label-.25,-BASE-DESK,-WALL],[wide/2+RIM+.25,TOP+RIM,REACH]],inset}
  }
  function relay(){
    for(const item of shell)item.dispose()
    shell=casing(lay.wide,lay.label)
    frame.geometry=shell[0]
    back.geometry=shell[1]
    const left=-lay.wide/2-lay.label-.25,right=lay.wide/2+RIM+.25
    block(slab,fine,0,{x:(left+right)/2,y:-BASE-DESK/2,z:(REACH-WALL-.2)/2,hx:(right-left)/2,hy:DESK/2,hz:(REACH+WALL+.2)/2,r:1,g:1,b:1},.09)
    slab.getAttribute('position').needsUpdate=true
    for(const {top,rail} of Object.values(sheets)){
      top.scale.set(lay.wide-.03,.026,SHEET)
      rail.scale.set(lay.wide-.03,.032,.032)
    }
    entry.scale.set(lay.wide-.1,.014,.014)
    stage?.cover([0,TOP*.36,.4],Math.hypot(lay.wide/2+lay.label+1.2,TOP*.66)+1)
    if(data)aims()
  }
  function aims(){
    const n=data.points.length,edge=lay.wide/2-lay.future
    pitch=Math.min(.6,(lay.wide-lay.future-.2)/Math.max(n,8))
    goal=data.points.map((p,i)=>({t:p.t,x:edge-(n-i-.5)*pitch,o:p.o,h:p.h,l:p.l,c:p.c,w:Math.min(.2,pitch*.35),lift:i===hovered||i===picked?.16:0}))
    aim.min=data.min
    aim.max=data.max
    Object.assign(lg,{stop:data.plan?.stop,target:data.plan?.target,entry:data.entry,last:data.last.c})
    for(const key of Object.keys(lg))if(!Number.isFinite(lv[key])||data.live)lv[key]=lg[key]
  }
  function rebuild(){
    const none={r:0,g:0,b:0,x:0,y:0,z:0,hx:0,hy:0,hz:0}
    const side=k=>Math.abs(rough.round[k])>.7?.88:1
    for(let i=0;i<SLOTS;i++){
      const c=now[i]
      if(!c){for(let k=0;k<3;k++)block(row,rough,i*3+k,none,.02);continue}
      const up=c.c>=c.o,base=up?paint.gain:paint.loss,lit=(.93+.12*hash(c.t))*(1+c.lift*1.1)
      const top=Y(Math.max(c.o,c.c)),low=Y(Math.min(c.o,c.c)),hy=Math.max((top-low)/2,.04),mid=(top+low)/2
      const deep=(up?BODY:THIN)+c.lift,cap=Math.min(.06,hy*.42)
      block(row,rough,i*3,{x:c.x,y:(Y(c.h)+Y(c.l))/2,z:.07+c.lift,hx:Math.max(.016,c.w*.17),hy:Math.max((Y(c.h)-Y(c.l))/2,hy),hz:.05,r:base.r*.62,g:base.g*.62,b:base.b*.62},.014)
      block(row,rough,i*3+1,{x:c.x,y:mid,z:deep/2,hx:c.w,hy,hz:deep/2,r:base.r*lit,g:base.g*lit,b:base.b*lit},.04,side)
      // The pale band marks the closing end, so direction reads without colour.
      block(row,rough,i*3+2,{x:c.x,y:up?top-cap:low+cap,z:deep,hx:c.w*.98,hy:cap,hz:.016,r:base.r+(1-base.r)*.56,g:base.g+(1-base.g)*.56,b:base.b+(1-base.b)*.56},.014)
    }
    const groove=paint.ground
    for(let k=0;k<TICKS;k++){
      const tick=data.ticks[k],y=tick?Y(tick.v):-1
      block(marks,rough,k,tick&&y>.12&&y<TOP-.12?{x:0,y,z:.002,hx:lay.wide/2-.12,hy:.011,hz:.006,r:groove.r*.88,g:groove.g*.88,b:groove.b*.88}:none,.005)
    }
    const chosen=now[hovered>=0?hovered:picked],free=data.plan&&!data.plan.locked
    // The chosen candle stands in a lit column of the back wall.
    block(marks,rough,TICKS,chosen?{x:chosen.x,y:TOP/2,z:.003,hx:Math.max(.09,pitch*.5),hy:TOP/2-.1,hz:.005,r:1.08,g:1.08,b:1.1}:none,.004)
    block(hero,fine,0,chosen?{...none,x:chosen.x,y:-.03,z:FRONT+.01,hx:Math.max(.1,pitch*.42),hy:.028,hz:.03}:none,.02)
    ;['stop','target'].forEach((kind,k)=>{
      const {top,rail}=sheets[kind],y=shelf(lv[kind]),on=Number.isFinite(lv[kind])&&Boolean(data.plan),hot=over===kind||held?.kind===kind
      top.visible=rail.visible=on
      top.position.set(0,y,SHEET/2)
      rail.position.set(0,y,SHEET)
      top.material.opacity=hot?.64:.44
      block(hero,fine,1+k,on&&free?{...none,x:lay.wide/2-.36,y,z:SHEET,hx:hot?.25:.2,hy:.075,hz:.075}:none,.07)
    })
    entry.visible=Number.isFinite(lv.entry)
    entry.position.set(0,entry.visible?shelf(lv.entry):0,BODY+.1)
    const newest=now.at(-1),mark=entry.visible?now[data.filled]:null
    // An open position: a stud on the candle it was filled on, and a gauge on
    // the right wall from the entry to the last close, coloured by the result.
    block(marks,rough,TICKS+1,mark?{x:mark.x,y:shelf(lv.entry),z:BODY+.1,hx:.075,hy:.075,hz:.05,r:.08,g:.12,b:.22}:none,.05)
    if(entry.visible&&newest&&data.open){
      const a=shelf(lv.entry),b=shelf(lv.last),tint=data.open.net<0?paint.loss:paint.gain
      block(marks,rough,TICKS+2,{x:lay.wide/2-.13,y:(a+b)/2,z:.1,hx:.085,hy:Math.max(Math.abs(a-b)/2,.03),hz:.1,r:tint.r,g:tint.g,b:tint.b},.03)
    }else block(marks,rough,TICKS+2,none,.03)
    if(newest){
      const from=newest.x+newest.w,to=lay.wide/2
      latest.scale.set(Math.max(.01,to-from),.02,.02)
      latest.position.set((from+to)/2,Y(lv.last),BODY+.05)
    }
    for(const g of [row,marks,hero]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
  }
  function step(dt,time){
    if(!data)return false
    let moving=false
    const snap=stage.still
    // Prices settle within a thousandth of the scale, whatever the quote size.
    const near=(aim.max-aim.min)*.001
    const reach=(value,target,speed,close=.002)=>{
      const next=snap||Math.abs(target-value)<close?target:ease(value,target,dt,speed)
      if(next!==target)moving=true
      return next
    }
    view.min=reach(view.min,aim.min,7,near)
    view.max=reach(view.max,aim.max,7,near)
    for(let i=0;i<goal.length;i++){
      const c=now[i],t=goal[i]
      if(!snap&&time<born+i/goal.length*520){moving=true;continue}
      c.x=reach(c.x,t.x,10);c.w=reach(c.w,t.w,12);c.lift=reach(c.lift,t.lift,16)
      c.o=reach(c.o,t.o,9,near);c.h=reach(c.h,t.h,7,near);c.l=reach(c.l,t.l,7,near);c.c=reach(c.c,t.c,9,near)
    }
    for(const key of Object.keys(lg))lv[key]=held||!Number.isFinite(lg[key])?lg[key]:reach(lv[key],lg[key],12,near)
    rebuild()
    return moving
  }
  const cross=z=>{
    const t=(z-ray.origin.z)/ray.direction.z
    return [ray.origin.x+ray.direction.x*t,ray.origin.y+ray.direction.y*t]
  }
  const column=x=>Math.max(0,Math.min(goal.length-1,Math.floor((x-(lay.wide/2-lay.future-goal.length*pitch))/pitch)))
  // A sheet first (its surface or its front rail), then the candle column.
  function hit(next){
    ray={origin:next.origin.clone(),direction:next.direction.clone()}
    if(!data||!goal.length)return null
    if(data.plan&&!data.plan.locked)for(const kind of ['stop','target']){
      const y=shelf(lv[kind]),t=(y-ray.origin.y)/ray.direction.y
      const z=ray.origin.z+ray.direction.z*t,x=ray.origin.x+ray.direction.x*t,[fx,fy]=cross(SHEET)
      if((t>0&&z>-.02&&z<SHEET+.06&&Math.abs(x)<lay.wide/2)||(Math.abs(fy-y)<.16&&Math.abs(fx)<lay.wide/2+.1))return kind
    }
    const [x,y]=cross(BODY)
    if(y<0||y>TOP||Math.abs(x)>lay.wide/2)return null
    return column(x)
  }
  function hover(found){
    const next=typeof found==='number'?found:-1,name=typeof found==='string'?found:''
    host.style.cursor=name?'ns-resize':next>=0?'pointer':''
    if(next===hovered&&name===over)return
    hovered=next
    over=name
    if(data){aims();touch()}
    handlers.tag(hovered>=0?hovered:picked,false)
  }
  const pills=()=>[targets.target,targets.last,targets.entry,targets.stop]
  const edge=out=>out.setX(small()?lay.wide/2-.06:lay.wide/2+RIM+.02)
  const pad=()=>[84,8,small()?stage.height*.34:96,8]
  function start(){
    stage=createStage(host,{
      look:{...daylight,sunFrom:[-.4,.6,.69],softness:8,orbit:{azimuth:.5,elevation:.16,rest:.8}},
      home:fit,
      pointer:{
        hit,hover,
        press(found){
          hover(null)
          if(typeof found==='string'){
            held={kind:found,from:lv[found],y:cross(SHEET)[1],span:(view.max-view.min)/RISE}
            handlers.grab(found)
          }else{picked=found===picked?-1:found;aims();handlers.tag(picked,true)}
          touch()
        },
        drag(next){
          ray=next
          if(held){handlers.level(held.kind,held.from+(cross(SHEET)[1]-held.y)*held.span);return}
          const i=column(cross(BODY)[0])
          if(i!==picked){picked=i;aims();touch();handlers.tag(i,true)}
        },
        release(){
          if(!held)return
          held=null
          handlers.drop()
        },
        miss(){if(picked>=0){picked=-1;aims();touch();handlers.tag(-1,true)}}
      },
      drawn(){settle(pills(),16)},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    stage.add(...solids,ground,...Object.values(sheets).flatMap(sheet=>[sheet.top,sheet.rail]))
    relay()
    stage.animate(step)
    targets.ticks.forEach((node,k)=>stage.anchor(node,out=>{
      const tick=data?.ticks[k],y=tick?Y(tick.v):-1
      out.set(-lay.wide/2-.13,y,FRONT)
      return y>.1&&y<TOP-.1
    }))
    targets.times.forEach((node,k)=>stage.anchor(node,out=>{
      const c=now[data?.times[k]?.i]
      if(c)out.set(c.x,-BASE*.5,FRONT)
      return Boolean(c)
    }))
    stage.anchor(targets.tag,out=>{
      const c=now[hovered>=0?hovered:picked]
      if(c)out.set(c.x,Y(c.h)+.06,BODY+c.lift)
      return Boolean(c)
    })
    for(const kind of ['stop','target'])stage.anchor(targets[kind],out=>{edge(out.set(0,shelf(lv[kind]),SHEET));return Boolean(data?.plan)},pad)
    stage.anchor(targets.entry,out=>{edge(out.set(0,shelf(lv.entry),BODY+.1));return Number.isFinite(lv.entry)},pad)
    stage.anchor(targets.last,out=>{edge(out.set(0,Y(lv.last),BODY+.05));return Boolean(data)},pad)
    host.classList.add('rp-live')
    return true
  }
  function fallback(){
    flat=true
    host.classList.remove('rp-live')
    chart=flatDesk(host,targets,handlers)
    if(data){chart.set(data);chart.pick(picked)}
  }
  function revive(){
    chart?.destroy()
    chart=null
    stage?.dispose()
    stage=null
    flat=false
    if(!start()){fallback();return}
    if(data){const keep=data;data=null;now=[];api.set(keep)}
  }
  const api={
    set(next){
      if(chart){data=next;chart.set(next);if(!flat)touch();return}
      const old=new Map(now.map(c=>[c.t,c])),first=!data||!next.points.some(p=>old.has(p.t))
      data=next
      if(!next.live)hovered=-1
      aims()
      now=goal.map(t=>{
        const from=old.get(t.t)
        return from?{...from}:{...t,x:first?t.x:t.x+pitch,h:t.o,l:t.o,c:t.o,w:first?t.w:0,lift:0}
      })
      if(first){born=performance.now();view.min=aim.min;view.max=aim.max;Object.assign(lv,lg)}
      touch()
    },
    pick(i){
      picked=i
      if(chart)chart.pick(i)
      else if(data){aims();touch()}
    },
    // Pixels on screen for one unit of price, for a tag dragged in the page.
    span(){
      if(chart)return chart.span()
      const spot=stage.camera.position.clone(),at=y=>spot.set(lay.wide/2,y,SHEET).project(stage.camera).y
      return Math.abs(at(TOP)-at(0))*stage.height/2/TOP*RISE/(view.max-view.min||1)
    },
    // Print uses the flat drawing, then the stage takes over again.
    paper(on){
      if(flat||Boolean(chart)===on)return
      if(on){host.classList.remove('rp-live');chart=flatDesk(host,targets,handlers);if(data)chart.set(data)}
      else{chart.destroy();chart=null;host.classList.add('rp-live');touch()}
    },
    destroy(){
      chart?.destroy()
      stage?.dispose()
      stage=null
      for(const item of [row,marks,slab,hero,pane,rod,ground.geometry,...shell,...made])item.dispose()
      host.classList.remove('rp-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// model: see deskModel(). handlers: tag(index,pinned), grab(kind), level(kind,price), drop().
export function candleScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  const chart=flatDesk(host,targets,handlers)
  return {set:chart.set,pick:chart.pick,span:chart.span,paper(){},destroy:chart.destroy}
}
