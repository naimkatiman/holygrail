import { createStage, ease } from './stage-kit.js'
import { paint, daylight, materials, corners, blocks, block, ground } from './clay-world.js'
import { labelLayer } from './reference-labels.js'
import { flatChart, frameOf, scrubbing, pct, AIR } from './reference-flat.js'
import { sizes, field, modeOf, frame, calendar, clay, ranked } from './reference-parts.js'
import { levels } from '../lib/levels.js'
import { BoxGeometry, Mesh, MeshStandardMaterial, SpotLight, Color, FrontSide } from '../lib/three.js'

// The exposure history in a shallow porcelain slab, seen straight on through
// a very long lens, so the face is flat and equal values look equal. On the
// left one slot per ECB publication day: a window stands in the slot of its
// last day on the zero deck, a gain rises from it, a loss hangs below it. On
// the right the same windows stand ranked from best to worst on the same
// scale, so the limit sheet cuts the ranked row exactly where the losses
// that count begin. The lip carries the reference rate, with a bracket from
// the entry day to the exit day of the shown window. Text states every
// value. This places it.
const look={...daylight,fov:8,shadowDepth:.6,near:20,far:3000,sunFrom:[-.5,.72,.5],haze:[1.6,4],drift:0,orbit:{azimuth:.5,elevation:.16,rest:.8}}
const none={hx:0}
let rough=null,fine=null
function model(host,targets,handlers){
  const {porcelain,line}=materials()
  rough||=corners(4)
  fine||=corners(8)
  const labels=labelLayer(host,targets)
  const capacity=96,band={value:.03},dip={value:-1e3},wet={value:new Color(paint.deep.r/paint.loss.r,paint.deep.g/paint.loss.g,paint.deep.b/paint.loss.b)},edge={value:0}
  const body=clay(new MeshStandardMaterial({vertexColors:true,metalness:0,envMapIntensity:1.1}),dip,wet,edge,band,[.48,.84])
  const chosen=clay(new MeshStandardMaterial({vertexColors:true,metalness:0,envMapIntensity:1}),dip,wet,edge,band,[.3,.46])
  const glass=materials().sheet.clone()
  // One-sided and only as deep as the bars: seen from a little above, a glass
  // the full depth of the case shows its top as a band that reads as a range.
  glass.color.set('#ee9a7c');glass.opacity=.2;glass.rimStrength=.5;glass.side=FrontSide
  const lit=new MeshStandardMaterial({color:'#e7805c',emissive:'#ff7a4d',emissiveIntensity:.55,roughness:.35})
  const back=new MeshStandardMaterial({color:'#eef0f5',roughness:.92,metalness:0})
  // The case in porcelain that glows a little from within, so the inner wall
  // turned from the sun reads as a lit edge rather than a grey bar.
  const shell=porcelain.clone();shell.emissive.set('#efe9e1');shell.emissiveIntensity=.3
  const groove=new MeshStandardMaterial({color:'#d3d9e4',roughness:.9,metalness:0})
  const cobalt=new MeshStandardMaterial({color:'#2348d0',roughness:.4,metalness:0,emissive:'#2348d0',emissiveIntensity:.2})
  const halo=new MeshStandardMaterial({color:'#dfe6fb',roughness:.9,metalness:0,emissive:'#cdd9ff',emissiveIntensity:.32})
  const row=blocks(rough,capacity),hero=blocks(fine,2),rank=blocks(rough,capacity),bits=blocks(rough,24),marks=blocks(fine,5),inked=blocks(fine,2)
  const rowMesh=new Mesh(row,body),heroMesh=new Mesh(hero,chosen),rankMesh=new Mesh(rank,body),bitMesh=new Mesh(bits,groove),markMesh=new Mesh(marks,cobalt),inkMesh=new Mesh(inked,line)
  const unit=new BoxGeometry(1,1,1)
  const deck=new Mesh(unit,porcelain),deckEdge=new Mesh(unit,line),rod=new Mesh(unit,cobalt),sheet=new Mesh(unit,glass),sheetEdge=new Mesh(unit,lit),column=new Mesh(unit,halo),rankColumn=new Mesh(unit,halo)
  const beam=new SpotLight('#fff1dc',0,0,.05,1,0)
  const spot=[0,0]
  let stage=null,d=null,built=[],set=null,axes=null,inset=null,pad=0
  let data=null,now=[],line_=[],order=[],rankOf=[],slots=0,selected=-1,hovered=-1,born=0,flat=false,chart=null,held=false
  let lo=-.01,hi=.01,level=0,levelGoal=0,grabbed=false,press=1
  const shown=()=>hovered>=0?hovered:selected
  const at=f=>field(d,slots,lo,hi,pad)

  // Static set: rebuilt only when the frame's proportions change.
  function build(){
    for(const item of built){stage.scene.remove(item);item.geometry.dispose()}
    set?.release()
    const f=frame(d)
    const solid=[new Mesh(f.case,shell),new Mesh(f.panel,back),new Mesh(f.rib,porcelain)]
    // The case casts its shadow on the floor but takes none: a bar's shadow on
    // its inner floor would read as a dash of data.
    solid[0].castShadow=true;solid[0].receiveShadow=false
    // The back panel takes no cast shadows: a shadow of a bar there would
    // read as a second set of bars.
    solid[1].receiveShadow=false
    solid[2].castShadow=false;solid[2].receiveShadow=false

    built=solid
    for(const mesh of built)mesh.frustumCulled=false
    stage.add(...built)
    set=ground(stage,{boxes:[f.box],level:d.yb,pool:[0,d.H*.4,d.compact?9:15],depth:.34})
  }
  const home=size=>{
    const next=modeOf(size,{width:innerWidth,height:innerHeight})
    inset=frameOf(host,targets,size,next,stage?.exploring)
    if(!stage?.exploring||!d){
      const fresh=sizes(next,(size.width-inset.left-inset.right)/Math.max(40,size.height-inset.top-inset.bottom))
      if(!d||fresh.mode!==d.mode||fresh.H!==d.H){d=fresh;if(stage)build();if(data)rescale()}
    }
    return {azimuth:0,elevation:d.tilt,box:[[d.x0,d.yb,d.zb-.1],[d.x1,d.yt,d.zf]],inset}
  }
  // Numbered levels on the left of the frame; month names and the ranked
  // field's name under it.
  function rescale(){
    if(!axes||!data)return
    const f=()=>at()
    axes.set({
      value:{min:data.lo,max:data.hi,most:d.mode==='wide'?6:5,side:'left',format:pct,
        at:v=>[d.x0,f().y(v),d.zf],stop:v=>[d.in0,f().y(v),d.zf]},
      along:{side:'below',ticks:[{at:[(d.r0+d.r1)/2,d.yb,d.zf],text:'Ranked'},
        ...calendar(data.dates,d.compact).map(m=>({at:[f().x(m.slot),d.yb,d.zf],text:m.text}))]}
    })
  }
  const tone=t=>.95+.1*((Math.sin(t*12.9898)*43758.5453)%1+1)%1
  function aim(b,i){
    const value=data.values[i],base=value>=0?paint.gain:paint.loss,vary=tone(i+data.steps)
    b.goal=value
    b.tr=base.r*vary;b.tg=base.g*vary;b.tb=base.b*vary
  }
  const lift=(i,y)=>.88+.12*Math.min(1,Math.abs(y)/.3)
  function draw(){
    pad=AIR*stage.pixels(0,d.H/2,d.zf)
    const f=at(),steps=data.steps,shownAt=shown(),y0=f.y0,front=d.barZ,deep=d.depth/2
    // On a phone the dated bars all but touch, so the row reads as one
    // relief rather than a comb of hairlines; wider screens keep gaps.
    const half=stage.atLeast(f.u*(d.compact?.46:.35),0,y0,front,1.5)
    // A bar drawn forward of the row is raised by what the camera's height
    // would lower it, so its tip still reads at its value.
    const rise=z=>(z-front)*Math.tan(d.tilt)
    const bar=(g,tpl,slot,x,b,hx,z,glow)=>{
      const tall=Math.max(Math.abs(b.v)*f.K,.012)*b.grow,up=b.v>=0
      block(g,tpl,slot,{x,y:(up?y0+d.deck/2+tall/2:y0-d.deck/2-tall/2)+rise(z),z,hx,hy:tall/2,hz:deep,r:b.r*glow,g:b.g*glow,b:b.b*glow},Math.min(d.line*.9,hx*.24),(k,y)=>lift(k,y-y0))
    }
    // The ink edge: a dark block a pixel larger, just behind the shown bar.
    const inkFor=(slot,x,b,hx,z,px)=>{
      const tall=Math.max(Math.abs(b.v)*f.K,.012)*b.grow+px*1.5,up=b.v>=0
      block(inked,fine,slot,{x,y:(up?y0+d.deck/2+tall/2:y0-d.deck/2-tall/2)+rise(z),z:z-px*.6,hx:hx+px*1.1,hy:tall/2,hz:deep*.96,r:1,g:1,b:1},Math.min(d.line*.9,hx*.24))
    }
    for(let i=0;i<capacity;i++){
      const b=now[i]
      if(!b||i===shownAt||b.grow<.01){block(row,rough,i,none,0);continue}
      bar(row,rough,i,f.x(i+steps),b,half,front,1)
    }
    // The ranked field: the same windows from best to worst, touching, so
    // the row reads as one profile that the limit cuts.
    const m=line_.length,ph=f.pitch(m)/2,picked=shownAt>=0?rankOf[shownAt]:-1
    for(let k=0;k<capacity;k++){
      const b=line_[k]
      if(!b||k===picked||b.grow<.01){block(rank,rough,k,none,0);continue}
      bar(rank,rough,k,f.rank(k,m),b,ph,front,1)
    }
    const s=now[shownAt]
    if(s){
      const x=f.x(shownAt+steps),tall=Math.abs(s.v)*f.K,up=s.v>=0
      // The shown window steps out of the row toward the light, at least
      // 7 px wide, in an ink edge, so it reads on a phone's thin bars.
      const z=front+d.lift*press,hx=Math.max(half,stage.atLeast(half,x,y0,z,3.5)),px=stage.pixels(x,y0,z)
      bar(hero,fine,0,x,s,hx,z,1)
      inkFor(0,x,s,hx,z,px)
      const r=line_[picked]
      if(r){
        const rx=Math.max(ph,stage.atLeast(ph,0,y0,z,2.5))
        bar(hero,fine,1,f.rank(picked,m),r,rx,z,1)
        inkFor(1,f.rank(picked,m),r,rx,z,px)
      }else{block(hero,fine,1,none,0);block(inked,fine,1,none,0)}
      // A lit column on the back panel behind the shown window and behind its
      // rank, so the selection reads at a glance on a field of thin bars.
      const lane=(mesh,cx,w)=>{mesh.visible=true;mesh.position.set(cx,d.H/2,d.zb+.002);mesh.scale.set(w,d.H,.004)}
      lane(column,x,Math.max(f.u,stage.atLeast(f.u/2,x,y0,d.zb,7)*2))
      if(r)lane(rankColumn,f.rank(picked,m),Math.max(f.pitch(m),stage.atLeast(ph,0,y0,d.zb,5)*2));else rankColumn.visible=false
      beam.position.set(x-3,y0+d.H*.9,d.zf+40)
      beam.target.position.set(x,up?y0+tall*.5:y0-tall*.5,front)
      beam.intensity=.3*press
      // The cursor: from the top of the field down to the bar, never over it.
      const end=up?y0+d.deck/2+tall:y0+d.deck/2
      rod.visible=end<d.top-.02
      rod.position.set(x,(d.top+end)/2,d.rodZ)
      rod.scale.set(stage.atLeast(d.rod,x,y0,d.rodZ,1.4)*2,Math.max(.01,d.top-end),d.rod*2)
      // A cobalt mark on the top rim over the shown slot and over its rank.
      const my=d.top+d.bw*.5,mz=d.zf+.005
      block(marks,fine,0,{x,y:my,z:mz,hx:d.caret,hy:d.bw*.3,hz:.03,r:1,g:1,b:1},d.bw*.15)
      if(picked>=0)block(marks,fine,1,{x:f.rank(picked,m),y:my,z:mz,hx:d.caret,hy:d.bw*.3,hz:.03,r:1,g:1,b:1},d.bw*.15);else block(marks,fine,1,none,0)
    }else{for(const k of [0,1]){block(hero,fine,k,none,0);block(inked,fine,k,none,0);block(marks,fine,k,none,0)}beam.intensity=0;rod.visible=false;column.visible=rankColumn.visible=false}
    for(const g of [row,hero,rank,inked]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
    marks.getAttribute('position').needsUpdate=true
    // The zero deck and its inked front edge across both fields, the limit sheet below it.
    // Deck and glass are only as deep as the bars, so their tops stay thin ledges.
    const span=d.in1-d.in0-.02,back=d.barZ-d.depth/2-d.rod*3,mid=(back+d.zf-.04)/2,thick=d.zf-.04-back
    deck.position.set(0,y0,mid)
    deck.scale.set(span,d.deck,thick)
    deckEdge.position.set(0,y0,d.zf-.035)
    deckEdge.scale.set(span,d.deck*.42,.012)
    const y=y0-level*f.K
    sheet.position.set(0,y,mid)
    sheet.scale.set(span,d.sheet,thick)
    sheetEdge.position.set(0,y+d.sheet*.36,d.zf-.035)
    sheetEdge.scale.set(span,d.sheet*.3,.02)
    dip.value=y
    band.value=d.sheet*.55
    edge.value=1
    // Gridlines grooved into the back panel at every numbered level.
    let slot=0
    const bit=(x,y,hx,hy,hz,z)=>block(bits,rough,slot++,{x,y,z,hx,hy,hz,r:1,g:1,b:1},Math.min(hx,hy)*.9)
    for(const v of levels(data.lo,data.hi,d.mode==='wide'?6:5))if(v&&slot<10)bit(0,f.y(v)-(d.barZ+deep-d.wireZ)*Math.tan(d.tilt),span/2,d.grid,d.grid,d.wireZ)
    // A bracket in the lip from the first to the last day of the shown
    // window: the bar stands on the last day and measures the whole span.
    while(slot<10)block(bits,rough,slot++,none,0)
    if(s){
      const a=f.x(shownAt),b=f.x(shownAt+steps),mid2=-d.mb-d.lip*.5,reach=d.lip*.26,thick=Math.max(d.line*1.2,stage.pixels(a,mid2,d.zf)*1.2)
      block(marks,fine,2,{x:a,y:mid2,z:d.zf+.02,hx:thick,hy:reach,hz:.02,r:1,g:1,b:1},thick*.9)
      block(marks,fine,3,{x:b,y:mid2,z:d.zf+.02,hx:thick,hy:reach,hz:.02,r:1,g:1,b:1},thick*.9)
      block(marks,fine,4,{x:(a+b)/2,y:mid2-reach+thick,z:d.zf+.02,hx:Math.max(thick,(b-a)/2),hy:thick,hz:.02,r:1,g:1,b:1},thick*.9)
    }else for(const k of [2,3,4])block(marks,fine,k,none,0)
    marks.getAttribute('position').needsUpdate=true
    while(slot<24)block(bits,rough,slot++,none,0)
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
    // Arrival: the dated bars rise left to right, the ranked row after them;
    // everything stands by about 1.2 s.
    const n=now.length
    for(let i=0;i<n;i++){
      const b=now[i]
      if(!snap&&time<born+i/n*480){moving=true;continue}
      b.grow=reach(b.grow,1,10,1e-3);b.v=reach(b.v,b.goal,9,1e-6)
      b.r=reach(b.r,b.tr,12,1e-3);b.g=reach(b.g,b.tg,12,1e-3);b.b=reach(b.b,b.tb,12,1e-3)
    }
    for(const b of line_){
      if(!snap&&time<born+380){moving=true;continue}
      b.grow=reach(b.grow,1,10,1e-3);b.v=reach(b.v,b.goal,9,1e-6)
      const base=b.v>=0?paint.gain:paint.loss
      b.r=base.r;b.g=base.g;b.b=base.b
    }
    lo=reach(lo,data.lo,8,1e-6);hi=reach(hi,data.hi,8,1e-6)
    level=grabbed?levelGoal:reach(level,levelGoal,10,1e-6)
    press=reach(press,1,12,1e-3)
    draw()
    return moving
  }
  // True when a ray meets the face of the dated field, so a hover names a
  // window only over the bars themselves.
  function over(ray){
    const o=ray.origin,v=ray.direction
    if(!data||Math.abs(v.z)<1e-9)return false
    const t=(d.barZ-o.z)/v.z,x=o.x+v.x*t,y=o.y+v.y*t
    return y>=-d.mb&&y<=d.top&&x>=d.in0&&x<=d.t1+d.gap*.2
  }
  function hover(i){
    const next=i??-1
    host.style.cursor=next<0?'':'pointer'
    if(next===hovered)return
    hovered=next
    handlers.preview(next<0?null:next)
    stage?.invalidate(false)
  }
  // Where things are on screen, for the chips. Projections only, no layout.
  function where(){
    const f=at(),steps=data.steps,shownAt=shown()
    const to=(x,y,z)=>{const p=stage.project(x,y,z,spot);return p?[p[0],p[1]]:null}
    const bar=i=>{
      const b=now[i]
      if(!b)return null
      const x=f.x(i+steps),lift=i===shownAt?d.lift*press:0,z=d.barZ+lift,tall=Math.abs(b.v)*f.K*b.grow
      const tip=to(x,(b.v>=0?f.y0+d.deck/2+tall:f.y0-d.deck/2-tall)+lift*Math.tan(d.tilt),z+d.depth/2),root=to(x,f.y0,d.zf)
      return tip&&root?{x:tip[0],tip:tip[1],root:root[1],gain:b.v>=0}:null
    }
    const tl=to(d.in0,d.top,d.zf),br=to(d.in1,-d.mb,d.zf),edge=to(d.x1,0,d.zf),p0=to(d.t0,0,d.zf),p1=to(d.t1,0,d.zf)
    const high=to(0,f.y(data.top)+d.deck/2,d.zf),low=to(0,f.y(data.bottom)-d.deck/2,d.zf),limit=to(d.in1,f.y0-level*f.K,d.zf)
    return {width:stage.width,height:stage.height,compact:d.compact,bar,shown:shownAt,held,indices:data.indices,limit:limit?limit[1]:null,
      field:{left:tl?.[0]??0,right:br?.[0]??0,top:tl?.[1]??0,bottom:br?.[1]??0},plot:{left:p0?.[0]??0,right:p1?.[0]??0},frame:{right:edge?.[0]??0},
      lanes:{top:high?.[1]??0,bottom:low?.[1]??0}}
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
        const f=at()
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
    // Only the lifted bar casts: a row bar's shadow on its neighbour darkens a
    // stripe of it, which reads as a second tone of value, and costs a pass.
    for(const mesh of [rowMesh,heroMesh,rankMesh])mesh.receiveShadow=true
    heroMesh.castShadow=true
    // The deck and the limit glass take no shadows: a bar's shadow on a flat
    // shelf reads as a second, shorter bar.
    deck.castShadow=true
    const parts=[rowMesh,heroMesh,inkMesh,rankMesh,bitMesh,markMesh,deck,deckEdge,rod,sheet,sheetEdge,column,rankColumn]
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
    else if(data){const keep=data,was=selected;data=null;now=[];line_=[];selected=-1;api.set(keep);api.point(was)}
    if(had&&host.hasAttribute('tabindex'))host.focus({preventScroll:true})
  }
  const api={
    set(next){
      if(flat){data=next;chart.set(next);return}
      const first=!data,old=now,oldLine=line_,was=first?next.steps:data.steps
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
      // The ranked row keeps its shape: rank k starts from the old row's
      // value at the same fraction and eases to its new value.
      ;({order,rank:rankOf}=ranked(next.values))
      const m=order.length
      line_=order.map((i,k)=>{
        const o=oldLine[Math.round(k/Math.max(1,m-1)*Math.max(0,oldLine.length-1))]
        return {v:o?o.v:0,grow:first||!o?0:1,goal:next.values[i],r:0,g:0,b:0}
      })
      if(hovered>=now.length)hovered=-1
      levelGoal=next.limit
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
      levelGoal=value
      stage.invalidate()
    },
    // A new range (a limit set past the drawn one, by keys or the sheet).
    range(lo_,hi_){
      if(flat){chart.range(lo_,hi_);return}
      data.lo=lo_;data.hi=hi_
      rescale()
      stage.invalidate()
    },
    grip(on){
      if(flat){chart.grip(on);return}
      grabbed=on
      stage.invalidate()
    },
    // The loss, in percent, at a pointer height on the limit; and the
    // deepest loss the drawn field can show.
    reach(clientY){
      if(flat)return chart.reach(clientY)
      const f=at(),zero=stage.project(d.in1,f.y0,d.zf,spot)?.[1]??0,one=stage.project(d.in1,f.y0-.01*f.K,d.zf,spot)?.[1]??1
      return (clientY-host.getBoundingClientRect().top-zero)/(one-zero)
    },
    floor(){
      if(flat)return chart.floor()
      const f=at()
      return f.y0/f.K*100
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      scrap()
      for(const item of [row,hero,inked,rank,bits,marks,unit,body,chosen,glass,lit,back,shell,groove,cobalt,halo])item.dispose()
      beam.dispose()
      host.classList.remove('fx-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// data: {values, steps, dates, rates, low, high, lo, hi, top, bottom, limit, indices:[worst,best,latest]}
export function referenceScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  return flatChart(host,targets,handlers)
}
