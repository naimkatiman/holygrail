import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, bed, corners, blocks, block } from './clay-world.js'
import { signalChart, scaleMarks } from './signals-flat.js'
import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Color, InstancedMesh, SphereGeometry, BoxGeometry, LatheGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, Vector2, Vector3, Matrix4 } from '../lib/three.js'

// The running result as one clay slab on a porcelain plinth. Each scored exit
// is a slat whose top is the running net. The amber layer on it is what costs
// removed, so its top is the gross path. Zero is the plate: results below
// break-even hang under it. Text states the value, this places it.
const LENGTH=16,RISE=7.2,BASE=.66,ROOF=.05,FRONT=.62,BACK=-1.55,WALL=-1.22,FACE=.26,DEEP=1.2,MARGIN=.3,CAP=.5
const SIDE=LENGTH/2+MARGIN+CAP,TOP=ROOF+RISE,STAFF=LENGTH/2+MARGIN+.26,RAIL=-BASE*.45
export const CAPACITY=160
const QUADS=CAPACITY*7,PULL=.3,SPAN=7.2,TURN=.15,TILT=.18
const amber=new Color('#f0a020'),honey=new Color('#c4700c'),burnt=new Color('#b9602a'),ember=new Color('#8a3d1c')

let rough=null,fine=null,resin=null,solid=null,bead=null,stud=null
function finishes(){
  if(resin)return
  rough=corners(3)
  fine=corners(8)
  resin=new MeshPhysicalMaterial({vertexColors:true,transparent:true,opacity:.82,roughness:.2,metalness:0,clearcoat:.45,clearcoatRoughness:.1,envMapIntensity:1.1,emissive:'#b86a08',emissiveIntensity:.2})
  solid=new MeshPhysicalMaterial({color:amber,roughness:.22,metalness:0,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.8})
  bead=new MeshStandardMaterial({color:'#fbfbfd',roughness:.45,metalness:0})
  stud=new MeshStandardMaterial({color:paint.deep,roughness:.55,metalness:0})
}

// The cost layer is one see-through skin. Only faces that meet air are
// written, so the clay shows through the resin instead of stacked inner walls.
function skin(){
  const geometry=new BufferGeometry(),index=new Uint32Array(QUADS*6)
  for(let q=0;q<QUADS;q++)index.set([q*4,q*4+1,q*4+2,q*4,q*4+2,q*4+3],q*6)
  for(const name of ['position','normal','color']){
    const attribute=new BufferAttribute(new Float32Array(QUADS*12),3)
    attribute.setUsage(DynamicDrawUsage)
    geometry.setAttribute(name,attribute)
  }
  geometry.setIndex(new BufferAttribute(index,1))
  return geometry
}

function model(host,targets,handlers){
  finishes()
  const {matte,glaze,porcelain,line}=materials()
  let stage=null,data=null,now=[],goal=[],selected=-1,hovered=-1,pick=null,born=0,flat=false,chart=null,closing=false
  let lo=0,hi=1,loGoal=0,hiGoal=1,inset=0,marks=[],pane=0
  const knob={at:0,goal:0,size:1,held:false,over:false,on:false},rail={x0:1.4,x1:7.4,g0:1.4,g1:7.4}
  let grip=null,pressed=null,handleNode=null,handleAnchor=null
  const dummy=document.createElement('i')
  const clay=blocks(rough,CAPACITY),cost=skin(),set=blocks(fine,6),hero=blocks(fine,2),ink=blocks(rough,12),fill=blocks(rough,1)
  const dome=new LatheGeometry([[.222,0],[.205,.03],[.2,.09],[.186,.135],[.15,.168],[.09,.182],[.001,.186]].map(([x,y])=>new Vector2(x,y)),36)
  dome.rotateX(Math.PI/2)
  const ball=new SphereGeometry(1,14,10),cube=new BoxGeometry(1.6,1.6,1.6)
  const wins=new InstancedMesh(ball,bead,CAPACITY),losses=new InstancedMesh(cube,stud,CAPACITY)
  const grab=new Mesh(dome,solid)
  const ground=bed(-BASE)
  const meshes=[new Mesh(clay,matte),new Mesh(cost,resin),new Mesh(set,porcelain),new Mesh(hero,glaze),new Mesh(ink,line),new Mesh(fill,solid),grab,wins,losses]
  for(const mesh of meshes){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
  const box={x:0,y:0,z:0,hx:0,hy:0,hz:0,r:1,g:1,b:1},gone={hx:0},matrix=new Matrix4(),spot=new Vector3(),tint=new Color()
  const pitch=()=>LENGTH/Math.max(1,now.length)
  const scale=()=>RISE/((hi-lo)||1)
  // World height of a value. Gains stand on the plate, losses hang under it.
  const level=(value,s,niche)=>value>=0?niche+ROOF+value*s:niche+value*s
  const crown=(c,s,niche)=>niche+ROOF+Math.max(0,c.net,c.gross)*s
  const columnX=i=>-LENGTH/2+(i+.5)*pitch()
  const knobX=()=>rail.x0+(rail.x1-rail.x0)*knob.at

  function aims(){
    const n=data.net.length
    loGoal=0;hiGoal=0
    goal=Array.from({length:n},(_,i)=>{
      const exact=i===selected&&pick?pick:null
      const net=exact?exact.net:data.net[i],gross=Math.max(net,exact?exact.gross:data.gross[i])
      loGoal=Math.min(loGoal,net);hiGoal=Math.max(hiGoal,gross)
      return {net,gross,lift:i===selected?PULL:i===hovered?.1:0,glow:i===selected?1.14:i===hovered?1.08:1}
    })
    marks=scaleMarks(loGoal,hiGoal)
    targets.ticks.forEach((node,k)=>{
      const text=k<marks.length?+marks[k].toPrecision(4)+'R':''
      if(node.textContent!==text)node.textContent=text
    })
    knob.on=data.handle!=null
    if(knob.on&&!knob.held)knob.goal=data.handle
  }
  function put(slot,x,y0,y1,front,hx,color,shade,plate,fillet=0){
    if(y1-y0<.004){block(clay,rough,slot,gone,0);return}
    box.x=x;box.y=(y0+y1)/2;box.z=front-DEEP/2;box.hx=hx;box.hy=(y1-y0)/2;box.hz=DEEP/2
    box.r=color.r*shade;box.g=color.g*shade;box.b=color.b*shade
    // Contact shade: a slat is darker where it meets the plate. Resting slats
    // sit flush as one slab; only a slat pulled out shows its own edges.
    block(clay,rough,slot,box,fillet,(k,y)=>.8+.2*Math.min(1,Math.abs(y-plate)/1.1))
  }
  // One face of the cost layer: corners a, b on the low edge and c, d on the high edge.
  const layer={position:cost.getAttribute('position').array,normal:cost.getAttribute('normal').array,color:cost.getAttribute('color').array,used:0,low:new Color(),high:new Color(),y0:0,y1:1}
  function face(ax,ay,az,bx,by,bz,cx,cy,cz,dx,dy,dz,nx,ny,nz){
    if(layer.used>=QUADS)return
    const o=layer.used++*12,p=layer.position,n=layer.normal,c=layer.color,span=(layer.y1-layer.y0)||1
    p[o]=ax;p[o+1]=ay;p[o+2]=az;p[o+3]=bx;p[o+4]=by;p[o+5]=bz;p[o+6]=cx;p[o+7]=cy;p[o+8]=cz;p[o+9]=dx;p[o+10]=dy;p[o+11]=dz
    for(let k=0;k<12;k+=3){
      n[o+k]=nx;n[o+k+1]=ny;n[o+k+2]=nz
      // Deeper at the foot, lighter at the lip, like poured resin.
      const t=Math.max(0,Math.min(1,(p[o+k+1]-layer.y0)/span))
      c[o+k]=layer.low.r+(layer.high.r-layer.low.r)*t;c[o+k+1]=layer.low.g+(layer.high.g-layer.low.g)*t;c[o+k+2]=layer.low.b+(layer.high.b-layer.low.b)*t
    }
  }
  // Side faces lean their normal forward as well, so a step in the path reads as amber, not as sky.
  const wall=(x,y0,y1,z0,z1,right)=>{
    if(y1-y0<.003||z1-z0<.002)return
    if(right)face(x,y0,z1,x,y0,z0,x,y1,z0,x,y1,z1,.72,0,.69)
    else face(x,y0,z0,x,y0,z1,x,y1,z1,x,y1,z0,-.72,0,.69)
  }
  // The band of one column between y0 and y1. beside is each neighbour as [floor, roof, front].
  function band(x0,x1,y0,y1,front,lid,beside){
    if(y1-y0<.004)return
    const back=FACE-DEEP
    layer.y0=y0;layer.y1=y1
    face(x0,y0,front,x1,y0,front,x1,y1,front,x0,y1,front,0,0,1)
    if(lid)face(x0,y1,front,x1,y1,front,x1,y1,back,x0,y1,back,0,.62,.78)
    for(let k=0;k<2;k++){
      const [floor,roof,face2]=beside[k],x=k?x1:x0
      wall(x,Math.max(y0,roof),y1,back,front,k)
      wall(x,y0,Math.min(y1,floor),back,front,k)
      wall(x,Math.max(y0,floor),Math.min(y1,roof),face2,front,k)
    }
  }
  function part(slot,x,y,z,hx,hy,hz,fillet){
    if(hx<.002||hy<.002){block(set,fine,slot,gone,0);return}
    box.x=x;box.y=y;box.z=z;box.hx=hx;box.hy=hy;box.hz=hz
    block(set,fine,slot,box,fillet)
  }
  function mark(slot,x,y,z,hx,hy,hz){
    if(hx<.001){block(ink,rough,slot,gone,0);return}
    box.x=x;box.y=y;box.z=z;box.hx=hx;box.hy=hy;box.hz=hz
    block(ink,rough,slot,box,.006)
  }
  function rebuild(){
    const s=scale(),niche=-lo*s,plate=niche+ROOF,count=now.length,step=pitch()
    let won=0,lost=0
    const dot=Math.min(.068,step*.44),pins=data?.pins&&dot>.02,wide=Math.max(0,.1-step/2)
    const extent=i=>{
      const c=now[i]
      if(!c)return [niche,plate,FACE-DEEP]
      return [c.net<0?niche+c.net*s:niche,plate+Math.max(0,c.gross,c.net)*s,FACE+c.lift]
    }
    layer.used=0
    let before=extent(-1),here=extent(0)
    for(let i=0;i<CAPACITY;i++){
      const c=now[i]
      if(!c){put(i,0,0,0,0,0,amber,1,0);continue}
      const after=extent(i+1),beside=[before,after]
      const x=columnX(i),front=FACE+c.lift,hx=step/2+wide*Math.min(1,c.lift/PULL)
      const net=c.net,gross=Math.max(c.gross,net),kind=data.kind[i],edge=.016*Math.min(1,c.lift/PULL)
      const vary=(.975+.05*((Math.sin(i*12.9898+count)*43758.5453)%1+1)%1)*(kind<0?.92:1)*c.glow
      if(net>=0){
        put(i,x,plate,plate+net*s,front,hx,paint.gain,vary,plate,edge)
        layer.low.copy(honey).multiplyScalar(c.glow);layer.high.copy(amber).multiplyScalar(c.glow)
        band(x-hx,x+hx,plate+net*s,plate+gross*s,front,true,beside)
      }else{
        if(gross<=0)put(i,x,niche+gross*s,niche+.03,front,hx,paint.loss,vary,niche,edge)
        else{
          put(i,0,0,0,0,0,amber,1,0)
          layer.low.copy(honey).multiplyScalar(c.glow);layer.high.copy(amber).multiplyScalar(c.glow)
          band(x-hx,x+hx,plate,plate+gross*s,front,true,beside)
        }
        layer.low.copy(ember).multiplyScalar(c.glow);layer.high.copy(burnt).multiplyScalar(c.glow)
        band(x-hx,x+hx,niche+net*s,niche+Math.min(0,gross)*s,front,false,beside)
      }
      if(pins&&kind!==0){
        const size=dot*(1+.9*Math.min(1,c.lift/PULL)),top=crown(c,s,niche)
        matrix.makeScale(size,size,size).setPosition(x,top+size*(kind>0?.82:.72),front-.22)
        if(kind>0)wins.setMatrixAt(won++,matrix)
        else losses.setMatrixAt(lost++,matrix)
      }
      before=here;here=after
    }
    cost.setDrawRange(0,layer.used*6)
    wins.count=won;losses.count=lost
    wins.instanceMatrix.needsUpdate=losses.instanceMatrix.needsUpdate=true
    // Porcelain: base, plate, two posts and a back wall that open into a niche under break-even.
    const depth=(FRONT-BACK)/2,middle=(FRONT+BACK)/2,open=niche>.004
    part(0,0,-BASE/2,middle,SIDE,BASE/2,depth,.09)
    part(1,0,niche+ROOF/2,middle,SIDE,ROOF/2,depth,.024)
    part(2,-(SIDE+LENGTH/2+MARGIN)/2,niche/2,middle,open?(SIDE-LENGTH/2-MARGIN)/2:0,niche/2+.01,depth,.05)
    part(3,(SIDE+LENGTH/2+MARGIN)/2,niche/2,middle,open?(SIDE-LENGTH/2-MARGIN)/2:0,niche/2+.01,depth,.05)
    part(4,0,niche/2,(WALL+BACK)/2,open?LENGTH/2+MARGIN+.02:0,niche/2+.01,(WALL-BACK)/2,.03)
    const tall=hi*s
    part(5,STAFF,plate+tall/2,FACE-.5,tall>.2?.04:0,tall/2,.04,.02)
    // The selected exit: a glazed tab on the lip and a glazed band at its net level.
    const pickNow=now[selected]
    if(pickNow){
      const x=columnX(selected),hx=Math.max(step*.62,.085)
      box.x=x;box.y=plate+.028;box.z=FRONT-.07;box.hx=hx;box.hy=.03;box.hz=.075
      block(hero,fine,0,box,.02)
      box.y=level(pickNow.net,s,niche);box.z=FACE+pickNow.lift+.012;box.hx=step/2+wide*Math.min(1,pickNow.lift/PULL)+.014;box.hy=.03;box.hz=.03
      block(hero,fine,1,box,.016)
      stage.focus([x,box.y,FACE])
    }else{block(hero,fine,0,gone,0);block(hero,fine,1,gone,0)}
    // Cost rail on the base front: slot, five marks, amber fill and the knob.
    const kx=knobX(),span=rail.x1-rail.x0
    mark(0,(rail.x0+rail.x1)/2,RAIL,FRONT,knob.on?span/2+.07:0,.03,.012)
    for(let k=0;k<5;k++)mark(1+k,rail.x0+span*k/4,RAIL-.15,FRONT,knob.on?.011:0,.04,.008)
    marks.forEach((value,k)=>{
      if(value>0)mark(6+k,STAFF,plate+value*s,FACE-.5,.1,.012,.055)
      else mark(6+k,LENGTH/2+MARGIN+.11,niche+value*s,FRONT,open?.1:0,.012,.01)
    })
    for(let k=marks.length;k<6;k++)mark(6+k,0,0,0,0,0,0)
    if(knob.on&&kx-rail.x0>.02){
      box.x=(rail.x0-.07+kx)/2;box.y=RAIL;box.z=FRONT+.004;box.hx=(kx-rail.x0+.07)/2;box.hy=.034;box.hz=.014
      block(fill,rough,0,box,.01)
    }else block(fill,rough,0,gone,0)
    grab.visible=knob.on
    grab.position.set(kx,RAIL,FRONT)
    grab.scale.setScalar(knob.size)
    for(const g of [clay,cost,set,hero,ink,fill]){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}
    cost.getAttribute('normal').needsUpdate=true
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
      const c=now[i],t=goal[i]
      if(!snap&&time<born+i/goal.length*520){moving=true;continue}
      c.net=reach(c.net,t.net,8.5);c.gross=reach(c.gross,t.gross,8.5);c.lift=reach(c.lift,t.lift,18);c.glow=reach(c.glow,t.glow,14)
    }
    lo=reach(lo,loGoal,7);hi=reach(hi,hiGoal,7)
    knob.at=knob.held?knob.goal:reach(knob.at,knob.goal,16)
    knob.size=reach(knob.size,knob.held?1.16:knob.over?1.08:1,16)
    rail.x0=reach(rail.x0,rail.g0,6.5);rail.x1=reach(rail.x1,rail.g1,6.5)
    rebuild()
    return moving
  }

  // Resting camera. A wide screen frames the whole slab and lets a rising
  // path use the height beside the headline. A phone frames the slats around
  // the selection and follows it.
  function headroom(size,bottom){
    const floor=Math.max(98,size.height*.105),head=Math.min(300,size.height*.31)
    if(!goal.length)return head
    const s=RISE/((hiGoal-loGoal)||1),niche=-loGoal*s
    let left=niche+ROOF
    for(let i=0;i<Math.ceil(goal.length*.47);i++)left=Math.max(left,crown(goal[i],s,niche))
    const low=size.height-bottom
    return Math.round(Math.max(floor,Math.min(head,low-(low-head)*(BASE+TOP+.3)/(BASE+left+.75))))
  }
  const home=size=>{
    if(!phone(size)){
      // The slab stands just above the bar: when the width sets its size, the spare height goes above it.
      const bottom=176,left=size.width*.028,right=Math.max(168,size.width*.1),deep=FRONT-BACK
      const tall=(size.width-left-right)*((BASE+TOP+.3)*Math.cos(TILT)+deep*Math.sin(TILT))/(2*SIDE*Math.cos(TURN)+deep*Math.sin(TURN))
      inset=Math.round(Math.max(headroom(size,bottom),size.height-bottom-tall))
      rail.g0=1.4;rail.g1=7.4
      return {azimuth:TURN,elevation:TILT,box:[[-SIDE,-BASE,BACK],[SIDE,TOP+.3,FRONT]],inset:{top:inset,bottom,left,right}}
    }
    const span=SPAN,x=goal.length&&selected>=0?-LENGTH/2+(selected+.5)*LENGTH/goal.length:LENGTH/2
    const left=Math.max(-SIDE,Math.min(SIDE-span,x-span*.62))
    pane=left
    rail.g0=left+.6;rail.g1=left+span*.5
    inset=Math.min(212,size.height*.25)
    return {azimuth:.17,elevation:.17,box:[[left,-BASE,WALL],[left+span,TOP+.2,FRONT]],inset:{top:inset,bottom:Math.min(330,size.height*.39),left:6,right:6}}
  }
  function hit(ray,exact,event){
    const o=ray.origin,d=ray.direction
    if(Math.abs(d.z)<1e-9||!now.length)return null
    let t=(FRONT+.1-o.z)/d.z
    const reach=event?.pointerType==='touch'?.52:.36
    if(exact&&knob.on&&Math.hypot(o.x+d.x*t-knobX(),o.y+d.y*t-RAIL)<reach)return {knob:true}
    t=(FACE-o.z)/d.z
    const x=o.x+d.x*t,y=o.y+d.y*t,s=scale(),niche=-lo*s
    const col=Math.max(0,Math.min(now.length-1,Math.floor((x+LENGTH/2)/pitch())))
    const top=crown(now[col],s,niche)
    if(exact&&(Math.abs(x)>LENGTH/2+.06||y<-.02||y>top+.6))return null
    return {col,pin:y>top-.2}
  }
  function hover(found){
    const col=found&&!found.knob?found.col:-1,over=Boolean(found?.knob)
    host.style.cursor=over?'ew-resize':col>=0?'pointer':''
    if(over!==knob.over){knob.over=over;stage?.invalidate()}
    if(col===hovered)return
    hovered=col
    if(data){aims();stage?.invalidate()}
    handlers.preview(col<0?null:col)
  }
  const across=x=>{
    spot.set(x,RAIL,FRONT).project(stage.camera)
    return (spot.x+1)/2*stage.width
  }
  function summit(i,out){
    const c=now[i]
    if(!c)return false
    const s=scale(),niche=-lo*s
    out.set(columnX(i),crown(c,s,niche)+.2,FACE-.2)
    return true
  }
  const edge=()=>phone(stage)?[inset+18,56,stage.height*.42,56]:[104,80,150,80]
  function dock(){
    if(!handleAnchor)return
    const want=!handleNode||!knob.on?dummy:handleNode
    if(handleAnchor.node===want)return
    if(handleAnchor.node!==dummy){handleAnchor.node.style.transform='';handleAnchor.node.style.visibility=''}
    handleAnchor.node=want;handleAnchor.shown=null;handleAnchor.edge=null
    stage.invalidate(false)
  }
  function start(){
    stage=createStage(host,{
      look:{...daylight,aperture:.00014,blur:.0035,drift:.028,orbit:{azimuth:.55,elevation:.18,rest:.8}},
      home,
      pointer:{
        hit:(ray,event)=>hit(ray,true,event),
        hover,
        press(found,event){
          hover(null)
          if(found.knob){
            const a=across(rail.x0),b=across(rail.x1)
            grip={x:event.clientX,from:knob.at,width:Math.max(1,b-a),initial:knob.at}
            knob.held=true
            host.style.cursor='ew-resize'
            stage.invalidate()
            return
          }
          pressed={col:found.col,open:found.pin||found.col===selected,moved:false}
          handlers.select(found.col)
        },
        drag(ray,event){
          if(grip){
            knob.goal=handlers.cost(Math.max(0,Math.min(1,grip.from+(event.clientX-grip.x)/grip.width)),'input')
            stage.invalidate()
            return
          }
          const found=hit(ray,false)
          if(found&&found.col!==selected){pressed.moved=true;handlers.select(found.col)}
        },
        release(event){
          if(grip){
            const from=grip.initial
            grip=null
            knob.held=false
            host.style.cursor=''
            stage.invalidate()
            if(event.type==='pointercancel')knob.goal=handlers.cost(from,'input')
            handlers.cost(null,'change')
            return
          }
          const done=pressed
          pressed=null
          if(done&&!done.moved&&done.open&&event.type==='pointerup')handlers.inspect(done.col)
        }
      },
      drawn(){dock();handlers.placed?.()},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    const leave=stage.dispose
    // Another view that borrows the shared renderer disposes this stage first.
    stage.dispose=()=>{leave();if(!closing)handlers.gone?.()}
    stage.add(...meshes,ground)
    stage.cover([0,2.3,-.4],11.6)
    stage.animate(step)
    stage.anchor(targets.tag,out=>selected>=0&&summit(selected,out),edge)
    stage.anchor(targets.hover,out=>hovered>=0&&hovered!==selected&&summit(hovered,out))
    stage.anchor(targets.zero,out=>{
      const niche=-lo*scale()
      // A phone prints the count on the base front; a wide screen tethers it to the plate end.
      if(phone(stage))out.set(pane+SPAN+4,-BASE,FRONT)
      else out.set(SIDE,niche+ROOF/2,FRONT)
      return Boolean(data&&now.length)
    },()=>phone(stage)?[inset,12,stage.height*.3,stage.width*.5]:[100,150,120,20])
    targets.ticks.forEach((node,k)=>stage.anchor(node,out=>{
      const value=marks[k]
      if(value==null)return false
      const s=scale(),niche=-lo*s
      if(value>0)out.set(STAFF+.12,niche+ROOF+value*s,FACE-.5)
      else out.set(SIDE,niche+value*s,FRONT)
      return true
    }))
    targets.ends.forEach((node,k)=>stage.anchor(node,out=>{out.set((k?1:-1)*LENGTH/2,-BASE,FRONT);return Boolean(data&&now.length)&&!phone(stage)}))
    handleAnchor=stage.anchor(dummy,out=>{out.set(knobX(),-BASE,FRONT);return knob.on},()=>phone(stage)?[0,262,0,126]:[0,130,0,130])
    host.classList.add('sp-live')
    return true
  }
  function fallback(){
    flat=true
    host.classList.remove('sp-live')
    host.style.cursor=''
    handleAnchor=null
    chart=signalChart(host,targets,handlers)
    chart.attach(handleNode)
    if(data){chart.set(data);chart.point(selected,pick)}
  }
  function revive(){
    chart?.destroy()
    chart=null
    closing=true
    stage?.dispose()
    closing=false
    stage=null
    flat=false
    if(!start()){fallback();return}
    dock()
    if(data){const keep=data,at=selected,exact=pick;data=null;now=[];selected=-1;api.set(keep);api.point(at,exact)}
  }
  const api={
    // data: {net, gross, kind, pins, mode, handle} with one entry per column.
    set(next){
      if(flat){data=next;chart.set(next);return}
      const fresh=!data||next.net.length!==now.length,before=inset
      data=next
      if(fresh&&selected>=next.net.length){selected=-1;pick=null}
      aims()
      if(fresh){
        now=goal.map(()=>({net:0,gross:0,lift:0,glow:1}))
        born=performance.now()
        lo=loGoal;hi=hiGoal
        knob.at=knob.goal
      }
      home(stage)
      if(fresh||Math.abs(inset-before)>6)stage.refit(!fresh)
      dock()
      stage.invalidate()
    },
    // exact carries the selected exit's own totals when a column holds several exits.
    point(i,exact=null){
      pick=exact
      if(flat){selected=i;chart.point(i,exact);return}
      const changed=i!==selected
      if(changed&&selected>=0)stage.settle()
      selected=i
      if(data)aims()
      if(changed&&phone(stage))stage.refit()
      stage.invalidate()
    },
    clear(){if(flat)chart.clear();else hover(null)},
    attach(node){
      handleNode=node
      if(flat)chart.attach(node)
      else dock()
    },
    destroy(){
      chart?.destroy()
      closing=true
      stage?.dispose()
      stage=null
      for(const item of [clay,cost,set,hero,ink,fill,dome,ball,cube,ground.geometry])item.dispose()
      wins.dispose();losses.dispose()
      host.classList.remove('sp-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

export function signalScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  const chart=signalChart(host,targets,handlers)
  return {set:chart.set,point:chart.point,clear:chart.clear,attach:chart.attach,destroy:chart.destroy}
}
