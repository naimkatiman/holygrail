import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, corners, blocks, block, ground } from './clay-world.js'
import { signalChart, scrubbing } from './signals-flat.js'
import { crossings, laneSlots, leanFor } from './signals-shape.js'
import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial, BufferGeometry, BufferAttribute, DynamicDrawUsage, Color } from '../lib/three.js'

// SignalProof as one porcelain stand. On its deck the running result after
// costs is a clay ridge, and costs are a translucent amber layer on top of it
// whose upper edge is the result before costs, so the cost is the volume
// between the two. Below zero the ridge hangs into an open niche. The front
// of the stand carries the trade lane: every exit is a mark that rises for a
// gain and hangs for a loss from its own zero line, on its own R scale. One
// exit is selected at a time: a glass slice marks it on the ridge, its mark
// steps forward and shows its own path from stop to target with its cost.
// Text states every value; the model places it.
const MOST=480
const amber=new Color('#f0a83a')
const lift=1.14

function sizes(compact){
  // World units. A phone gets a taller stand, so the whole run fills half the screen.
  const L=compact?12:16,rise=compact?12.8:6.4,lane=compact?4.4:2.1
  return {compact,L,rise,lane,gap:compact?.62:.5,below:compact?.42:.36,side:L/2+.45,
    zb:-.62,zf:.32,back:-1.1,front:.78,wall:.13,out:.07}
}

// A growing list of lit triangles with their own normals and colours.
function sheet(capacity){
  const geometry=new BufferGeometry()
  for(const name of ['position','normal','color']){
    const attribute=new BufferAttribute(new Float32Array(capacity*9),3)
    attribute.setUsage(DynamicDrawUsage)
    geometry.setAttribute(name,attribute)
  }
  const where=geometry.getAttribute('position').array,facing=geometry.getAttribute('normal').array,tone=geometry.getAttribute('color').array
  const w={geometry,capacity,used:0,
    reset(){w.used=0},
    // a b c d counter-clockwise from the front, each [x,y,z,nx,ny,nz]; col is one colour or four.
    quad(a,b,c,d,col){w.tri(a,b,c,col,0,1,2);w.tri(a,c,d,col,0,2,3)},
    tri(a,b,c,col,i,j,k){
      if(w.used>=w.capacity)return
      const o=w.used++*9,list=[a,b,c],cols=Array.isArray(col)?[col[i],col[j],col[k]]:[col,col,col]
      for(let v=0;v<3;v++){
        const q=list[v],e=o+v*3,hue=cols[v]
        where[e]=q[0];where[e+1]=q[1];where[e+2]=q[2];facing[e]=q[3];facing[e+1]=q[4];facing[e+2]=q[5]
        tone[e]=hue.r;tone[e+1]=hue.g;tone[e+2]=hue.b
      }
    },
    done(){
      geometry.setDrawRange(0,w.used*3)
      for(const name of ['position','normal','color'])geometry.getAttribute(name).needsUpdate=true
    }
  }
  return w
}

// Smooth normals along a profile: the slope at each point, averaged with its neighbours.
function slopes(ys,x,n,out){
  for(let i=0;i<=n;i++){
    const a=Math.max(0,i-1),b=Math.min(n,i+1)
    out[i]=(ys[b]-ys[a])/((x(b)-x(a))||1)
  }
}

function model(host,targets,handlers){
  const {matte,glaze,porcelain,line,sheet:glass}=materials()
  const rough=corners(3),fine=corners(6)
  // Dense enough that the green floor under it does not print through as a
  // second, stepped band; still light enough to read as a layer, not a wall.
  const resin=new MeshPhysicalMaterial({color:amber,transparent:true,opacity:.84,roughness:.42,metalness:0,clearcoat:0,
    envMapIntensity:.7,emissive:'#d07a10',emissiveIntensity:.14,depthWrite:false})
  const inlay=new MeshStandardMaterial({color:'#dfe3ec',roughness:.9,metalness:0})
  const cursor=glass.clone()
  cursor.color.set('#b9c9f5');cursor.rimColor='#e3ebff';cursor.rimStrength=.7;cursor.opacity=.3
  const body=sheet(8000),cost=sheet(8000),edges=sheet(4000)
  const set=blocks(fine,10),marks=blocks(rough,MOST),hero=blocks(fine,8),pieces=blocks(rough,8),slice=blocks(fine,2)
  const bodyMesh=new Mesh(body.geometry,matte),costMesh=new Mesh(cost.geometry,resin),edgeMesh=new Mesh(edges.geometry,new MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:0}))
  const setMesh=new Mesh(set,porcelain),markMesh=new Mesh(marks,matte),heroMesh=new Mesh(hero,matte),pieceMesh=new Mesh(pieces,line),sliceMesh=new Mesh(slice,cursor)
  const panelGeo=blocks(rough,2),panelMesh=new Mesh(panelGeo,inlay),capGeo=blocks(fine,1),capMesh=new Mesh(capGeo,resin),grid=blocks(rough,12),gridMesh=new Mesh(grid,inlay)
  const meshes=[bodyMesh,costMesh,edgeMesh,setMesh,markMesh,heroMesh,pieceMesh,sliceMesh,panelMesh,capMesh,gridMesh]
  for(const mesh of meshes){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}  // Nothing translucent or on the back wall writes a shadow that could be read as another series.
  // The ridge casts none either: on the back wall its shadow read as a ghost copy of the line.
  for(const mesh of [bodyMesh,costMesh,sliceMesh,capMesh,gridMesh,edgeMesh,heroMesh,pieceMesh,markMesh,panelMesh])mesh.castShadow=false
  costMesh.renderOrder=2;capMesh.renderOrder=2;sliceMesh.renderOrder=3
  let stage=null,d=sizes(false),data=null,flat=false,chart=null,born=0,grown=1,selected=0,push=0,floor=null,slots=[]
  let show={net:null,gross:null,trade:null},goal=null,scale={s:1,plate:0,sl:1,zero:0}
  const none={hx:0},box={x:0,y:0,z:0,hx:0,hy:0,hz:0,r:1,g:1,b:1}
  const x=i=>-d.L/2+(data&&data.n?i/data.n:0)*d.L
  const gain=paint.gain,loss=paint.loss
  const tint=(c,k)=>({r:c.r*k,g:c.g*k,b:c.b*k})
  const mix=(c,to,k)=>{const o=new Color(to);return {r:c.r+(o.r-c.r)*k,g:c.g+(o.g-c.g)*k,b:c.b+(o.b-c.b)*k}}
  let lit=null

  // The scale: the ridge always fills the stand's height from its lowest
  // round level to its highest, and zero is the plate.
  function measure(m){
    const span=(m.top-m.bottom)||1,s=d.rise/span
    const sl=d.lane/((m.laneHi-m.laneLo)||1),laneTop=-d.gap
    return {s,plate:-m.bottom*s,sl,zero:laneTop-m.laneHi*sl,low:laneTop-d.lane}
  }
  const yOf=v=>scale.plate+v*scale.s
  const laneY=v=>scale.zero+v*scale.sl

  function build(){
    floor?.release()
    const base=-(d.gap+d.lane+d.below)
    floor=ground(stage,{boxes:[[-d.side,base,d.back,d.side,0,d.front],[-d.L/2-.3,0,d.back,d.L/2+.3,d.rise+.18,d.back+d.wall]],level:base})
  }
  function drawRidge(){
    const n=data.n,net=show.net,gross=show.gross,zf=d.zf,zb=d.zb,draw=data.draw
    body.reset();cost.reset();edges.reset()
    if(!n){body.done();cost.done();edges.done();return}
    const ny=new Float64Array(n+1),gy=new Float64Array(n+1),dn=new Float64Array(n+1)
    for(let i=0;i<=n;i++){ny[i]=net[i]*scale.s;gy[i]=gross[i]*scale.s}
    slopes(ny,x,n,dn)
    const p0=scale.plate,count=Math.min(n,Math.ceil(grown*n))
    const up=(k,sign)=>{const l=Math.hypot(k,1);return [-k/l*sign,1/l*sign,0]}
    // Net body: front, back and the smooth upper (or, under zero, lower) surface.
    for(const [xa,ya,xb,yb] of crossings(Array.from(ny.subarray(0,count+1)),x)){
      const sign=(ya+yb)>=0?1:-1,col=sign>0?gain:loss,ia=Math.round((xa+d.L/2)/d.L*n),ib=Math.round((xb+d.L/2)/d.L*n)
      const na=up(dn[Math.min(n,ia)],sign),nb=up(dn[Math.min(n,ib)],sign)
      // Under zero the profile runs below its base, so the winding flips to keep the front face facing out.
      const face=[[xa,p0,zf,0,0,1],[xb,p0,zf,0,0,1],[xb,p0+yb,zf,0,0,1],[xa,p0+ya,zf,0,0,1]]
      const rear=[[xb,p0,zb,0,0,-1],[xa,p0,zb,0,0,-1],[xa,p0+ya,zb,0,0,-1],[xb,p0+yb,zb,0,0,-1]]
      if(sign>0){body.quad(...face,col);body.quad(...rear,col)}
      else{body.quad(face[3],face[2],face[1],face[0],col);body.quad(rear[3],rear[2],rear[1],rear[0],col)}
      const top=[[xa,p0+ya,zf,...na],[xb,p0+yb,zf,...nb],[xb,p0+yb,zb,...nb],[xa,p0+ya,zb,...na]]
      if(sign>0)body.quad(...top,col)
      else body.quad(top[3],top[2],top[1],top[0],tint(col,.92))
    }
    const xe=x(count),ye=ny[count]
    if(Math.abs(ye)>1e-4){
      const col=ye>0?gain:loss,lo=Math.min(p0,p0+ye),hi=Math.max(p0,p0+ye)
      body.quad([xe,lo,zf,1,0,0],[xe,lo,zb,1,0,0],[xe,hi,zb,1,0,0],[xe,hi,zf,1,0,0],tint(col,.9))
    }
    body.done()
    // Cost: the volume between after and before costs, open underneath, with
    // a crisp lip along its top edge (the result before costs).
    const wide=stage.pixels(0,p0,zf)
    if(!draw){
      // One even amber sheet on the front face, so the layer reads as a single
      // ribbon whose top edge is the lip: no gradient band at the seam, and no
      // receding top face, which printed as a pale ghost above the lip.
      for(let i=0;i<count;i++){
        const xa=x(i),xb=x(i+1),na=p0+ny[i],nb=p0+ny[i+1],ga=p0+gy[i],gb=p0+gy[i+1]
        if(ga-na<1e-5&&gb-nb<1e-5)continue
        cost.quad([xa,na,zf+.003,0,0,1],[xb,nb,zf+.003,0,0,1],[xb,gb,zf+.003,0,0,1],[xa,ga,zf+.003,0,0,1],amber)
      }
      // Lip: about two pixels of deep amber on the front top edge.
      const h=Math.max(.022,wide*2.2)
      const lipCol=new Color('#c4680a'),netCol=new Color('#2c7a5f')
      for(let i=0;i<count;i++){
        const xa=x(i),xb=x(i+1),ga=p0+gy[i],gb=p0+gy[i+1]
        if(gy[i]-ny[i]<1e-4&&gy[i+1]-ny[i+1]<1e-4)continue
        edges.quad([xa,ga-h,zf+.006,0,0,1],[xb,gb-h,zf+.006,0,0,1],[xb,gb,zf+.006,0,0,1],[xa,ga,zf+.006,0,0,1],lipCol)
      }
      // A finer seam where after costs meets the cost layer.
      const k=Math.max(.012,wide*1.1)
      for(let i=0;i<count;i++){
        const xa=x(i),xb=x(i+1),na=p0+ny[i],nb=p0+ny[i+1]
        edges.quad([xa,na-k,zf+.005,0,0,1],[xb,nb-k,zf+.005,0,0,1],[xb,nb+k*.4,zf+.005,0,0,1],[xa,na+k*.4,zf+.005,0,0,1],netCol)
      }
    }
    cost.done();edges.done()
  }
  function part(geo,tpl,slot,x0,y0,z0,x1,y1,z1,fillet,col){
    if(x1-x0<.001||y1-y0<.001){block(geo,tpl,slot,none,0);return}
    box.x=(x0+x1)/2;box.y=(y0+y1)/2;box.z=(z0+z1)/2;box.hx=(x1-x0)/2;box.hy=(y1-y0)/2;box.hz=(z1-z0)/2
    box.r=col?.r??1;box.g=col?.g??1;box.b=col?.b??1
    block(geo,tpl,slot,box,fillet)
  }
  function drawSet(){
    const base=-(d.gap+d.lane+d.below),L=d.L,open=scale.plate>.01
    part(set,fine,0,-d.side,base,d.back,d.side,0,d.front,.08)
    part(set,fine,1,-L/2-.3,0,d.back,L/2+.3,d.rise+.18,d.back+d.wall,.04)
    // The plate at zero, on two posts, when the ridge has anything under zero.
    part(set,fine,2,-L/2-.3,scale.plate-.035,d.zb-.12,L/2+.3,open?scale.plate+.0:0,d.zf+.12,.02)
    part(set,fine,3,-L/2-.3,0,d.zb-.12,-L/2-.12,open?scale.plate:0,d.zf+.12,.02)
    part(set,fine,4,L/2+.12,0,d.zb-.12,L/2+.3,open?scale.plate:0,d.zf+.12,.02)
    // Lane: a recessed panel across the front with its zero line.
    part(panelGeo,rough,0,-L/2-.2,scale.low-.14,d.front,L/2+.2,-d.gap+.14,d.front+.012,.05)
    const zt=Math.max(.011,stage.pixels(0,scale.zero,d.front)*.7)
    part(pieces,rough,0,-L/2-.2,scale.zero-zt,d.front+.012,L/2+.2,scale.zero+zt,d.front+.024,.006)
    // Level lines on the back wall, one per numbered level.
    let k=0
    for(let v=data.bottom;v<=data.top+1e-9&&k<12;v+=data.step){
      const y=yOf(v),h=Math.max(.008,stage.pixels(0,y,d.back)*.75)
      part(grid,rough,k++,-L/2-.25,y-h,d.back+d.wall,L/2+.25,y+h,d.back+d.wall+.006,.003)
    }
    while(k<12)block(grid,rough,k++,none,0)
  }
  // Lane marks: a gain rises, a loss hangs; a trade closed by its time limit
  // is half as wide as one closed by its stop or target, so how it closed
  // reads from the shape. A lit group keeps its colour, the rest fade.
  const faded={gain:mix(gain,'#e3e7ee',.7),loss:mix(loss,'#e3e7ee',.7)}
  function drawLane(){
    const n=data.n,trade=show.trade,front=d.front+.012,pitch=d.L/Math.max(1,n)
    // Under about 1.6 px per exit the marks are allowed to touch and read as a band.
    const dense=pitch/stage.pixels(0,scale.zero,front)<1.6
    let k=0
    for(const i of slots){
      if(k>=MOST)break
      if(i+1>grown*n+1e-9){block(marks,rough,k++,none,0);continue}
      // At least a pixel and a quarter wide, never wider than about two thirds of
      // the pitch: neighbours stay apart, so the lane reads as marks, not blocks.
      const xc=x(i+1),least=stage.atLeast(.001,xc,scale.zero,front,1.25)
      const v=trade[i],full=dense?Math.max(pitch*.5,least):Math.min(pitch*.34,Math.max(pitch*.3,least)),y0=scale.zero,y1=laneY(v)
      const hx=data.kind[i]==='time'?full*.5:full,dim=lit&&data.kind[i]!==lit
      const lo=Math.min(y0,y1),hi=Math.max(y0,y1,lo+.01)
      part(marks,rough,k++,xc-hx,lo,front,xc+hx,hi,front+d.out,Math.min(hx*.6,.02),v>=0?(dim?faded.gain:gain):(dim?faded.loss:loss))
    }
    // Draw and upload only the slots in use.
    marks.setDrawRange(0,k*rough.index.length)
    for(const name of ['position','color']){const a=marks.getAttribute(name);a.clearUpdateRanges();a.addUpdateRange(0,Math.max(1,k)*rough.count*3);a.needsUpdate=true}
  }
  // The selected exit: a glass slice through the ridge, its mark forward and
  // lit, and its own path: stop, entry, target, gross and net ends.
  function drawPick(){
    const i=selected,n=data.n
    for(let k=0;k<8;k++)block(hero,fine,k,none,0)
    block(slice,fine,0,none,0);block(slice,fine,1,none,0);block(capGeo,fine,0,none,0)
    if(!i||!n||i>grown*n+1e-9||handlers.veiled?.())return
    const xc=x(i),top=yOf(Math.max(0,show.gross[i],show.net[i])),floorY=Math.min(scale.plate,yOf(show.net[i]))
    const px=stage.pixels(xc,top,d.zf)
    // A glass slice through the ridge at the selected exit, at least ten pixels wide.
    const half=Math.max(d.L/n*.5,px*5)
    part(slice,fine,0,xc-half,Math.max(0,floorY-.05),d.zb-.09,xc+half,top+.32,d.zf+.09,.02)
    const v=data.trade[i-1],g=data.tradeGross[i-1],front=d.front+.012+push*.2,deep=front+d.out*1.3
    const col=v>=0?gain:loss,bright=tint(col,lift),hx=Math.max(d.L/n*.42,px*3.5)*(data.kind[i-1]==='time'?.6:1)
    const y0=scale.zero,y1=laneY(v)
    // The trade itself, stepped forward: its result bar from entry (the lane's
    // zero) with the cost an amber cap from after to before costs, and beside
    // it a ruler of its plan: a rod from stop to target, a red foot at the
    // stop, a green head at the target and a dark tick at the entry.
    const stop=data.stop[i-1],target=data.target[i-1],clip=y=>Math.max(scale.low+.02,Math.min(-d.gap-.02,y))
    const known=Number.isFinite(stop)&&Number.isFinite(target)
    part(hero,fine,0,xc-hx,Math.min(y0,y1),front,xc+hx,Math.max(y0,y1,Math.min(y0,y1)+.012),deep,.025,bright)
    if(Math.abs(g-v)>1e-4)part(capGeo,fine,0,xc-hx,Math.min(laneY(g),y1),front,xc+hx,Math.max(laneY(g),y1),deep+.004,.012)
    // The ruler stands right of the bar, or left of it where the right would leave the lane panel.
    const arm=px*5,rim=d.L/2+.2,right=xc+hx+px*4
    const t=Math.max(.012,px*1.25),rod=right+arm>rim-px*2?xc-hx-px*4:right,face=deep+.03
    if(known){
      const a=clip(laneY(Math.min(stop,target))),b=clip(laneY(Math.max(stop,target)))
      part(hero,fine,1,rod-Math.max(.008,px*.8),a,face-.02,rod+Math.max(.008,px*.8),b,face,.004,paint.cord)
      part(hero,fine,2,rod-arm,clip(laneY(stop))-t,face-.02,rod+arm,clip(laneY(stop))+t,face+.01,.006,paint.deep)
      part(hero,fine,5,rod-arm,clip(laneY(target))-t,face-.02,rod+arm,clip(laneY(target))+t,face+.01,.006,tint(gain,.8))
    }else{block(hero,fine,1,none,0);block(hero,fine,2,none,0);block(hero,fine,5,none,0)}
    part(hero,fine,3,(known?rod:xc)-arm,y0-t*.8,face-.02,(known?rod:xc+hx)+arm,y0+t*.8,face+.012,.004,paint.cord)
    // A glazed tab on the deck edge ties the slice to the lane below.
    part(hero,fine,4,xc-half,-.05,d.front-.06,xc+half,.012,d.front+.03,.01,paint.glaze)
  }
  const dirty={ridge:true,set:true,lane:true,pick:true}
  const touch=(...list)=>{for(const g of list){g.getAttribute('position').needsUpdate=true;g.getAttribute('color').needsUpdate=true}}
  function draw(){
    if(dirty.ridge)drawRidge()
    if(dirty.set){drawSet();touch(set,panelGeo,pieces,grid)}
    if(dirty.lane)drawLane()
    if(dirty.pick){drawPick();touch(hero,slice,capGeo)}
    dirty.ridge=dirty.set=dirty.lane=dirty.pick=false
  }
  const redraw=()=>{dirty.ridge=dirty.set=dirty.lane=dirty.pick=true}
  function step(dt,time){
    if(!data)return false
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed,small=1e-4)=>{
      const next=snap?target:ease(value,target,dt,speed,small)
      if(next!==target)moving=true
      return next
    }
    // Arrival: the run draws itself left to right, done by 0.9 s.
    if(grown<1){grown=snap?1:Math.min(1,(time-born)/900);moving=true;dirty.ridge=dirty.lane=dirty.pick=true}
    const n=data.n
    // Only what moved is rebuilt: a selection touches the pick, a cost step the ridge and the lane.
    let was=moving
    moving=false
    for(let i=0;i<=n;i++){
      show.net[i]=reach(show.net[i],goal.net[i],10,.002)
      show.gross[i]=reach(show.gross[i],goal.gross[i],10,.002)
    }
    if(moving)dirty.ridge=dirty.pick=true
    was=was||moving;moving=false
    for(let i=0;i<n;i++)show.trade[i]=reach(show.trade[i],goal.trade[i],12,.001)
    if(moving)dirty.lane=dirty.pick=true
    was=was||moving;moving=false
    push=reach(push,1,14)
    if(moving)dirty.pick=true
    draw()
    leanTag()
    return was||moving
  }
  // The resting camera frames the whole run between the headline and the bar
  // and never moves while a selection changes.
  const home=size=>{
    const compact=phone(size)
    const inset=handlers.inset(size,compact,stage?.exploring)
    // A phone's stand takes the shape of the room it has: tall on a tall
    // screen, lower and wider on a short one, so it always fills the width.
    let next=compact===d.compact?d:sizes(compact)
    if(compact&&!stage?.exploring){
      const w=size.width-inset.left-inset.right,h=size.height-inset.top-inset.bottom
      const fit=w>40&&h>40?(next.L+.9)*h/w*.9-(next.gap+next.lane+next.below+.3):next.rise
      const rise=Math.max(6.4,Math.min(12.8,fit))
      if(Math.abs(rise-next.rise)>.2)next={...next,rise}
    }
    if(next!==d){d=next;if(stage&&data){scale=measure(data);build();label(true)}}
    // A new resting camera changes how many pixels a world unit covers.
    redraw()
    const base=-(d.gap+d.lane+d.below)
    return {azimuth:compact?.06:.1,elevation:compact?.12:.14,box:[[-d.side,base,d.back],[d.side,d.rise+.3,d.front+.2]],inset}
  }
  // Where things are on screen, for the readouts.
  function start(){
    stage=createStage(host,{
      look:{...daylight,keyRise:.06},
      home,
      scrub:{...scrubbing(handlers,()=>data?.n||0,(p,event)=>handlers.hover(p,event),()=>{
        const at=selected?stage.project(x(selected),yOf(Math.max(0,show.gross[selected],show.net[selected]))+.3,d.zf,[0,0]):null
        return at
      }),
      axis:()=>{const n=data?.n||1;return [[x(Math.min(1,n)),0,d.front],[x(n),0,d.front]]},
      relay:targets.relay},
      explore:{label:'Explore the result in 3D'},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    const leave=stage.dispose
    // Another view that borrows the shared renderer disposes this stage first.
    stage.dispose=()=>{leave();if(!closing)handlers.gone?.()}
    labelled=''
    stage.add(...meshes)
    anchors()
    host.classList.add('sp-live')
    handlers.flat?.(false)
    return true
  }
  let axes=null,lanes=null
  function anchors(){
    const {tag,kinds,knob,laneName}=targets
    // The tag's foot stays below the headline (its card is about 60 px tall on
    // a phone, 80 px on a desktop) and the card inside the screen on the side it leans to.
    const wide=()=>{
      const small=handlers.small(phone(stage)),narrow=small&&stage.width<360,top=tagTop||handlers.roof(small)
      const side=narrow?60:small?104:130,far=narrow?96:small?160:200
      return tag.classList.contains('sp-left')?[top,30,24,far]:tag.classList.contains('sp-right')?[top,far,24,30]:[top,side,24,side]
    }
    stage.anchor(tag,out=>{
      if(!data?.n||!selected)return false
      out.set(x(selected),yOf(Math.max(0,show.gross[selected],show.net[selected]))+.18,d.zf);return true
    },wide)
    stage.anchor(kinds,out=>{if(!data?.n)return false;out.set(0,scale.low-.14,d.front+.012);return true},()=>{const h=handlers.half()+8;return [0,h+(handlers.aside?.()||0),0,h+(handlers.lead?.()||0)]})
    knobAnchor=stage.anchor(knob,out=>{
      if(!data?.n||data.draw)return false
      const n=data.n;out.set(x(n),yOf((show.net[n]+show.gross[n])/2),d.zf);return true
    })
    stage.anchor(laneName,out=>{if(!data?.n||d.compact)return false;out.set(-d.L/2-.3,scale.zero,d.front);return true})
    axes=stage.axes();lanes=stage.axes()
  }
  let knobAnchor=null,labelled=''
  // Which way the tag leans, worked out when the selection or the frame
  // changes, never per drawn frame.
  const foot=[0,0],spot=[0,0],edge=[0,0]
  function leanTag(){
    if(flat||!stage||!data?.n||!selected)return
    const n=data.n,at=stage.project(x(selected),yOf(Math.max(0,show.gross[selected],show.net[selected]))+.18,d.zf,foot)
    if(!at)return
    const knob=!data.draw&&stage.project(x(n),yOf((show.net[n]+show.gross[n])/2),d.zf,spot),small=handlers.small(phone(stage))
    // The value levels stand just left of the stand: the card starts right of them.
    const levels=stage.project(-d.L/2-.36,yOf(data.top),d.zf,edge)
    const place=leanFor(n>1?(selected-1)/(n-1):.5,at,knob||null,small,stage.width,(a,b)=>handlers.roof(small,a,b),levels?levels[0]+8:4)
    tagTop=place.top
    handlers.lean(place)
  }
  let tagTop=0
  function label(force){
    if(!data||!axes)return
    // The levels move only when the round scale or the dates do, not on every cost step.
    const key=[data.n,data.draw,data.bottom,data.top,data.step,data.laneLo,data.laneHi,d.compact].join()
    if(!force&&key===labelled)return
    labelled=key
    const R=v=>(v<0?'−':v>0&&data.draw?'':'')+Math.abs(+v.toPrecision(6))+'R'
    const signed=v=>(v>0?'+':v<0?'−':'')+Math.abs(+v.toPrecision(6))+'R'
    // Value levels only: the tag and the chip carry each exit's date and size.
    axes.set({value:{min:data.bottom,max:data.top,most:d.compact?4:5,side:'left',format:R,at:v=>[-d.L/2-.36,yOf(v),d.zf],stop:v=>[-d.L/2,yOf(v),d.zf]}})
    // A phone's first screen keeps to its word budget: the lane is read through the tag and the groups.
    lanes.set(d.compact?{}:{value:{min:data.laneLo,max:data.laneHi,most:3,side:'right',format:signed,at:v=>[d.L/2+.36,laneY(v),d.front],stop:v=>[d.L/2+.2,laneY(v),d.front]}})
  }
  function fallback(){
    flat=true
    host.classList.remove('sp-live')
    axes=lanes=knobAnchor=null
    chart=signalChart(host,targets,handlers)
    chart.focus(lit)
    if(data){chart.set(data);chart.point(selected)}
  }
  let closing=false
  function scrap(){
    floor?.release();floor=null
    closing=true
    stage?.dispose();stage=null
    closing=false
  }
  // The context came back: the slider keeps focus across the swap.
  function revive(){
    const had=host.ownerDocument.activeElement===host
    chart?.destroy();chart=null
    scrap()
    flat=false
    if(!start())fallback()
    else if(data){const keep=data,at=selected;data=null;api.set(keep);api.point(at)}
    if(had&&host.hasAttribute('tabindex'))host.focus({preventScroll:true})
  }
  const api={
    set(next){
      if(flat){data=next;chart.set(next);return}
      const first=!data,fresh=first||next.n!==data.n||next.draw!==data.draw
      data=next
      if(first)d=sizes(phone(stage.width?stage:{width:host.clientWidth}))
      scale=measure(next)
      slots=laneSlots(next.trade,MOST)
      goal={net:next.net,gross:next.gross,trade:next.trade}
      if(fresh){
        show={net:Float64Array.from(next.net),gross:Float64Array.from(next.gross),trade:Float64Array.from(next.trade)}
        born=performance.now();grown=first&&!stage.still?0:1
      }
      if(first){build();stage.animate(step)}
      if(selected>next.n)selected=next.n
      label()
      // A cost change keeps the frame: only a new run or a new chart reframes.
      if(fresh)stage.refit(!first)
      redraw()
      stage.invalidate()
      leanTag()
    },
    point(i){
      if(flat){selected=i;chart.point(i);return}
      if(i===selected)return
      selected=i
      push=stage.still?1:0
      dirty.pick=true
      leanTag()
      stage.invalidate(false)
      stage.synced()
    },
    synced(){if(flat)chart.synced();else stage?.synced()},
    reveal(){if(flat){chart.reveal();return}dirty.pick=true;stage?.invalidate(false)},
    focus(key){
      if(flat){lit=key;chart.focus(key);return}
      if(key===lit)return
      lit=key
      if(!data)return
      dirty.lane=true
      stage.invalidate(false)
    },
    relabel(){if(flat)chart.relabel?.();else label(true)},
    destroy(){
      chart?.destroy()
      scrap()
      for(const item of [body.geometry,cost.geometry,edges.geometry,set,marks,hero,pieces,slice,panelGeo,capGeo,grid,resin,inlay,cursor,edgeMesh.material])item.dispose()
      host.classList.remove('sp-live')
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

export function signalScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  return signalChart(host,targets,handlers)
}
