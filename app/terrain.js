import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, bed, corners, blocks, block } from './clay-world.js'
import { BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, PlaneGeometry, SphereGeometry, CylinderGeometry, TorusGeometry, InstancedMesh, Matrix4, Color, DoubleSide, Vector3, Quaternion } from '../lib/three.js'
import { engraving, slab } from './lab-ticks.js'
import { bandStep } from './lab-relief.js'
import { flatBoard, arrange } from './lab-flat.js'

// The cost landscape as a clay model on a porcelain plinth. Height is linear
// in the average result of each scenario. Zero is the glass sheet: land that
// averaged a gain stands above it, land that averaged a loss lies under it.
const SPAN=2.4,S=8,THICK=.4,SINK=.34,OVER=.2,RAIL=.46,PIN=.8,GLASS=.028
const frame=small=>small?{W:7.4,D:8.5,front:1.85,right:1.95,rim:.36,glyph:.5,lead:true}:{W:15,D:6.2,front:1.58,right:2.1,rim:.5,glyph:.4,lead:false}
const UP=new Vector3(0,1,0)
let rough=null,fine=null,memory=null

function model(host,targets,handlers){
  const {glaze,porcelain,line}=materials()
  rough||=corners(4)
  fine||=corners(8)
  const clay=materials().matte.clone()
  clay.side=DoubleSide
  const glass=new MeshPhysicalMaterial({color:new Color('#f4f7ff'),transparent:true,opacity:.07,roughness:.04,metalness:0,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:.9,depthWrite:false})
  const edge=new MeshStandardMaterial({color:'#ffffff',emissive:'#ffffff',emissiveIntensity:.42,roughness:.25})
  const lit=new MeshStandardMaterial({color:'#ffffff',emissive:'#ffffff',emissiveIntensity:1,roughness:.5,side:DoubleSide})
  const print=new MeshStandardMaterial({color:'#ffffff',roughness:.74,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  const tones={gain:paint.gain,loss:paint.loss,none:new Color('#c5cbd6'),wall:new Color('#e3e4e8')}
  let stage=null,data=null,dims=frame(false),small=false,flat=false,chart=null
  let now=[],goal=[],scale=1,floor=-1,reach=1,band=1,selected=-1,hovered=-1,press=1,shapeDue=true
  const pin={u:0,v:0,set:false}
  const body=new BufferGeometry(),coast=new BufferGeometry(),cross=new BufferGeometry()
  const sheet=blocks(fine,1),rim=blocks(rough,4),beads=blocks(fine,2)
  let buffers=null,studs=null,pieces=[],prints=[]
  const stem=new CylinderGeometry(.03,.03,1,10),head=new SphereGeometry(.17,28,18),hoop=new TorusGeometry(.26,.035,10,40),dot=new SphereGeometry(.05,12,8),ghost=new SphereGeometry(.11,20,14)
  stem.translate(0,.5,0)
  hoop.rotateX(Math.PI/2)
  const meshes={
    body:new Mesh(body,clay),coast:new Mesh(coast,lit),cross:new Mesh(cross,glaze),sheet:new Mesh(sheet,glass),rim:new Mesh(rim,edge),beads:new Mesh(beads,glaze),
    stem:new Mesh(stem,glaze),head:new Mesh(head,glaze),hoop:new Mesh(hoop,glaze),live:new Mesh(hoop,line),ghost:new Mesh(ghost,porcelain)
  }
  for(const mesh of Object.values(meshes)){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
  meshes.sheet.castShadow=meshes.rim.castShadow=meshes.coast.castShadow=meshes.cross.castShadow=meshes.ghost.castShadow=false
  meshes.sheet.renderOrder=2
  // Glass is drawn in the colour pass only: depth and occlusion passes see the clay through it.
  meshes.sheet.onBeforeRender=(renderer,scene,camera,geometry,material)=>{if(material!==glass)geometry.setDrawRange(0,0)}
  meshes.sheet.onAfterRender=(renderer,scene,camera,geometry)=>{geometry.setDrawRange(0,Infinity)}
  meshes.live.scale.setScalar(.72)
  let ground=null
  const x=u=>(u/(data.field.cols-1)-.5)*dims.W
  const z=v=>(v/(data.field.rows-1)-.5)*dims.D
  // Height of the model at grid position (u,v), blended from the node heights on show.
  function high(u,v){
    const {cols,rows}=data.field
    const cu=Math.min(cols-1,Math.max(0,u)),cv=Math.min(rows-1,Math.max(0,v))
    const i=Math.min(cols-2,Math.floor(cu)),j=Math.min(rows-2,Math.floor(cv)),a=cu-i,b=cv-j,k=j*cols+i
    return (now[k]*(1-a)+now[k+1]*a)*(1-b)+(now[k+cols]*(1-a)+now[k+cols+1]*a)*b
  }
  const home=size=>{
    if(data&&phone(size)!==small)queueMicrotask(()=>{if(stage&&data)api.set(data)})
    const f=dims,peak=Math.max(.4,...goal)+PIN+.2,dock=size.width<960?84:0
    const box=[[-f.W/2-f.rim,floor-THICK,-f.D/2-f.rim],[f.W/2+f.right,peak,f.D/2+f.front]]
    if(!phone(size))return {azimuth:.025,elevation:.54,box,inset:{top:272,bottom:Math.max(128,size.height*.135)+dock,left:size.width*.03,right:size.width*.03}}
    return {azimuth:.02,elevation:.6,box,inset:{top:Math.min(250,size.height*.3),bottom:Math.min(262,size.height*.31),left:2,right:2}}
  }

  // Set pieces that depend on the layout and the axes: plinth, sheet, posts, engraved ticks.
  function dress(){
    for(const item of pieces)item.dispose()
    for(const mesh of prints)stage.scene.remove(mesh)
    if(ground){stage.scene.remove(ground);ground.geometry.dispose()}
    pieces=[];prints=[]
    const f=dims,{cols,rows}=data.field
    const base=slab(-f.W/2-f.rim,f.W/2+f.right,-f.D/2-f.rim,f.D/2+f.front,floor,THICK)
    const plinth=new Mesh(base,porcelain)
    plinth.castShadow=plinth.receiveShadow=true
    ground=bed(floor-THICK)
    const most=stage.renderer.capabilities.getMaxAnisotropy()
    const pad=.9
    const deep=f.front-RAIL-.1,wide=f.right-RAIL-.1
    const along=engraving({along:'x',width:f.W+pad*2+.6,depth:deep,glyph:f.glyph,stretch:1.7,unit:data.unit,anisotropy:most,
      marks:data.columns.map((n,i)=>({at:pad+i/(cols-1)*f.W,text:String(n)}))})
    const across=engraving({along:'z',width:wide,depth:f.D+pad*2,glyph:f.glyph,stretch:1.7,unit:data.wait,lead:f.lead,anisotropy:most,
      marks:data.delays.map((n,j)=>({at:pad+j/(rows-1)*f.D,text:String(n)}))})
    const strip=(texture,w,d,cx,cz)=>{
      const geometry=new PlaneGeometry(w,d)
      geometry.rotateX(-Math.PI/2)
      const material=print.clone()
      material.map=texture
      const mesh=new Mesh(geometry,material)
      mesh.position.set(cx,floor+.004,cz)
      mesh.receiveShadow=true
      pieces.push(geometry,material,texture)
      prints.push(mesh)
      return mesh
    }
    const front=strip(along,f.W+pad*2+.6,deep,.3,f.D/2+RAIL+deep/2)
    const side=strip(across,wide,f.D+pad*2,f.W/2+RAIL+wide/2,0)
    pieces.push(base)
    prints.push(plinth)
    stage.add(plinth,ground,front,side)
    // The sheet lies with its top at zero. Its polished edge is the zero line on every wall.
    const sx=f.W/2+OVER,sz=f.D/2+OVER,bar=.022
    block(sheet,fine,0,{x:0,y:0,z:0,hx:sx,hy:GLASS,hz:sz,r:1,g:1,b:1},.02)
    block(rim,rough,0,{x:0,y:0,z:sz,hx:sx+bar,hy:GLASS,hz:bar,r:1,g:1,b:1},.012)
    block(rim,rough,1,{x:0,y:0,z:-sz,hx:sx+bar,hy:GLASS,hz:bar,r:1,g:1,b:1},.012)
    block(rim,rough,2,{x:-sx,y:0,z:0,hx:bar,hy:GLASS,hz:sz,r:1,g:1,b:1},.012)
    block(rim,rough,3,{x:sx,y:0,z:0,hx:bar,hy:GLASS,hz:sz,r:1,g:1,b:1},.012)
    sheet.getAttribute('position').needsUpdate=true
    rim.getAttribute('position').needsUpdate=true
    const nu=(cols-1)*S,nv=(rows-1)*S,bands=Math.ceil((SPAN+SINK)/band)+3
    const count=nu*nv*18+(cols*nv+rows*nu)*6+2*(nu+nv)*bands*6
    buffers={p:new Float32Array(count*3),n:new Float32Array(count*3),c:new Float32Array(count*3),grid:new Float32Array((nu+1)*(nv+1)*6),
      shore:new Float32Array(nu*nv*2*18),shoreN:new Float32Array(nu*nv*2*18),line:new Float32Array((nu+nv)*36),lineN:new Float32Array((nu+nv)*36)}
    for(const [geometry,p,n] of [[body,buffers.p,buffers.n],[coast,buffers.shore,buffers.shoreN],[cross,buffers.line,buffers.lineN]]){
      geometry.setAttribute('position',new BufferAttribute(p,3).setUsage(DynamicDrawUsage))
      geometry.setAttribute('normal',new BufferAttribute(n,3).setUsage(DynamicDrawUsage))
    }
    body.setAttribute('color',new BufferAttribute(buffers.c,3).setUsage(DynamicDrawUsage))
    for(let k=1;k<buffers.shoreN.length;k+=3)buffers.shoreN[k]=1
    if(studs){stage.scene.remove(studs);studs.dispose()}
    studs=new InstancedMesh(dot,porcelain,cols*rows)
    studs.receiveShadow=true
    studs.frustumCulled=false
    stage.add(studs)
    stage.cover([f.right/2-.2,floor+1.2,f.front/2-.2],Math.hypot(f.W/2+f.right,f.D/2+f.front)+1.2)
  }

  // The clay body: top surface cut at the sheet, scored grid lines, banded walls.
  function sculpt(){
    const {cols,rows}=data.field,f=dims
    const nu=(cols-1)*S,nv=(rows-1)*S,row=nu+1
    const {p,n,c,grid,shore}=buffers
    for(let b=0;b<=nv;b++)for(let a=0;a<=nu;a++){
      const o=(b*row+a)*6
      grid[o]=high(a/S,b/S)
      grid[o+4]=data.field.trust(a/S,b/S)
      grid[o+5]=1
    }
    // Normals from a half-cell stencil, so creases between cells stay soft.
    const r=S/2,dx=f.W/nu,dz=f.D/nv
    for(let b=0;b<=nv;b++)for(let a=0;a<=nu;a++){
      const o=(b*row+a)*6
      const a0=Math.max(0,a-r),a1=Math.min(nu,a+r),b0=Math.max(0,b-r),b1=Math.min(nv,b+r)
      const sx=(grid[(b*row+a1)*6]-grid[(b*row+a0)*6])/((a1-a0)*dx),sz=(grid[(b1*row+a)*6]-grid[(b0*row+a)*6])/((b1-b0)*dz)
      const l=1/Math.hypot(sx,1,sz)
      grid[o+1]=-sx*l;grid[o+2]=l;grid[o+3]=-sz*l
    }
    let count=0,cuts=0
    const put=(px,py,pz,nx,ny,nz,tone,shade)=>{
      const o=count*3
      p[o]=px;p[o+1]=py;p[o+2]=pz
      n[o]=nx;n[o+1]=ny;n[o+2]=nz
      c[o]=tone.r*shade;c[o+1]=tone.g*shade;c[o+2]=tone.b*shade
      count++
    }
    const wet=y=>y>0?.82+.18*Math.min(1,y/reach):1.04-.1*Math.min(1,-y/reach)
    const mix=new Color()
    const corner=(v,tone)=>{
      mix.copy(tones.none).lerp(tone,v[6])
      put(v[0],v[1],v[2],v[3],v[4],v[5],mix,wet(v[1])*v[7])
    }
    const vertex=(a,b)=>{
      const o=(b*row+a)*6
      return [-f.W/2+a*dx,grid[o],-f.D/2+b*dz,grid[o+1],grid[o+2],grid[o+3],grid[o+4],grid[o+5]]
    }
    const cut=(m,q)=>{
      const t=m[1]/(m[1]-q[1]),out=m.map((value,k)=>value+(q[k]-value)*t)
      out[1]=0
      return out
    }
    const face=(v0,v1,v2)=>{
      const up=(v0[1]>0)+(v1[1]>0)+(v2[1]>0)
      if(up===3||up===0){const tone=up?tones.gain:tones.loss;corner(v0,tone);corner(v1,tone);corner(v2,tone);return}
      // One corner is alone on its side of the sheet.
      const lone=up===1?[v0,v1,v2].findIndex(v=>v[1]>0):[v0,v1,v2].findIndex(v=>v[1]<=0)
      const q0=[v0,v1,v2][lone],q1=[v0,v1,v2][(lone+1)%3],q2=[v0,v1,v2][(lone+2)%3]
      const m=cut(q0,q1),w=cut(q0,q2)
      const near=up===1?tones.gain:tones.loss,far=up===1?tones.loss:tones.gain
      corner(q0,near);corner(m,near);corner(w,near)
      corner(m,far);corner(q1,far);corner(q2,far)
      corner(m,far);corner(q2,far);corner(w,far)
      shore[cuts++]=m[0];shore[cuts++]=m[2];shore[cuts++]=w[0];shore[cuts++]=w[2]
    }
    for(let b=0;b<nv;b++)for(let a=0;a<nu;a++){
      const v00=vertex(a,b),v10=vertex(a+1,b),v11=vertex(a+1,b+1),v01=vertex(a,b+1)
      face(v00,v01,v11)
      face(v00,v11,v10)
    }
    // Scored lines along every measured spread and delay.
    const half=.016,rise=.007
    const score=(u0,v0,u1,v1,wx,wz)=>{
      const ends=[[u0,v0],[u1,v1]].map(([u,v])=>[x(u),high(u,v)+rise,z(v)])
      const quad=[[ends[0],-1],[ends[0],1],[ends[1],1],[ends[0],-1],[ends[1],1],[ends[1],-1]]
      for(const [e,s] of quad)put(e[0]+wx*s,e[1],e[2]+wz*s,0,1,0,e[1]>rise?tones.gain:tones.loss,.74)
    }
    for(let i=0;i<cols;i++)for(let b=0;b<nv;b++)score(i,b/S,i,(b+1)/S,half,0)
    for(let j=0;j<rows;j++)for(let a=0;a<nu;a++)score(a/S,j,(a+1)/S,j,0,half)
    // Walls: pale clay in bands of equal R, so the section reads against a scale.
    const wall=(a0,b0,a1,b1,nx,nz)=>{
      const m=vertex(a0,b0),q=vertex(a1,b1),lowest=Math.min(m[1],q[1])
      const rect=(y0,y1,y2,y3,shade)=>{
        put(m[0],y0,m[2],nx,0,nz,tones.wall,shade);put(q[0],y1,q[2],nx,0,nz,tones.wall,shade);put(q[0],y3,q[2],nx,0,nz,tones.wall,shade)
        put(m[0],y0,m[2],nx,0,nz,tones.wall,shade);put(q[0],y3,q[2],nx,0,nz,tones.wall,shade);put(m[0],y2,m[2],nx,0,nz,tones.wall,shade)
      }
      const tint=k=>(((k%2)+2)%2?.9:1)*(k<0?.93:1)
      let from=floor,k=Math.floor(floor/band+1e-6)
      for(;(k+1)*band<lowest;k++){rect(from,from,(k+1)*band,(k+1)*band,tint(k));from=(k+1)*band}
      rect(from,from,m[1],q[1],tint(k))
    }
    for(let a=0;a<nu;a++){wall(a,nv,a+1,nv,0,1);wall(a,0,a+1,0,0,-1)}
    for(let b=0;b<nv;b++){wall(0,b,0,b+1,-1,0);wall(nu,b,nu,b+1,1,0)}
    body.setDrawRange(0,count)
    for(const key of ['position','normal','color'])body.getAttribute(key).needsUpdate=true
    // The break-even contour: a lit strip lying on the sheet.
    const strip=buffers.shore,out=coast.getAttribute('position').array,wide=.06,y=GLASS+.008
    // Segments were collected at the front of the same buffer the strip is written to, so copy them first.
    const segments=strip.slice(0,cuts)
    let o=0
    for(let k=0;k<cuts;k+=4){
      const ax=segments[k],az=segments[k+1],bx=segments[k+2],bz=segments[k+3]
      const length=Math.hypot(bx-ax,bz-az)||1,ox=-(bz-az)/length*wide,oz=(bx-ax)/length*wide
      const ex=(bx-ax)/length*.012,ez=(bz-az)/length*.012
      for(const [px,pz] of [[ax-ex+ox,az-ez+oz],[ax-ex-ox,az-ez-oz],[bx+ex-ox,bz+ez-oz],[ax-ex+ox,az-ez+oz],[bx+ex-ox,bz+ez-oz],[bx+ex+ox,bz+ez+oz]]){out[o++]=px;out[o++]=y;out[o++]=pz}
    }
    coast.setDrawRange(0,o/3)
    coast.getAttribute('position').needsUpdate=true
    const lay=new Matrix4()
    for(let k=0;k<cols*rows;k++){
      const size=data.field.known[k]?1:0
      lay.makeScale(size,size*.55,size).setPosition(x(k%cols),now[k]+.012,z(Math.floor(k/cols)))
      studs.setMatrixAt(k,lay)
    }
    studs.instanceMatrix.needsUpdate=true
  }

  const slope=new Vector3(),turn=new Quaternion()
  function lean(u,v,mesh){
    const e=.3
    slope.set(-(high(u+e,v)-high(u-e,v))/(x(u+e)-x(u-e)||1),1,-(high(u,v+e)-high(u,v-e))/(z(v+e)-z(v-e)||1)).normalize()
    mesh.quaternion.copy(turn.setFromUnitVectors(UP,slope))
  }
  // Everything that follows the probe: pin, ring, the two lines to the axes and their beads.
  function probe(){
    const {cols,rows}=data.field,f=dims
    const y=high(pin.u,pin.v),px=x(pin.u),pz=z(pin.v),tall=PIN+.5*(1-press)
    meshes.stem.position.set(px,y,pz)
    meshes.stem.scale.set(1,tall,1)
    meshes.head.position.set(px,y+tall,pz)
    meshes.hoop.position.set(px,y+.03,pz)
    lean(pin.u,pin.v,meshes.hoop)
    meshes.hoop.scale.setScalar(1+.5*(1-press))
    targets.tag.classList.toggle('left',pin.u>(cols-1)*.56)
    for(const mark of targets.marks)mark.classList.toggle('left',+mark.dataset.jump%cols>(cols-1)*.7)
    const out=buffers.line,normal=buffers.lineN,half=.045,rise=.02
    let o=0
    const run=(u0,v0,u1,v1,wx,wz)=>{
      const m=[x(u0),high(u0,v0)+rise,z(v0)],q=[x(u1),high(u1,v1)+rise,z(v1)]
      for(const [e,s] of [[m,-1],[m,1],[q,1],[m,-1],[q,1],[q,-1]]){
        out[o]=e[0]+wx*s;out[o+1]=e[1];out[o+2]=e[2]+wz*s
        normal[o]=0;normal[o+1]=1;normal[o+2]=0
        o+=3
      }
    }
    for(let b=0;b<(rows-1)*S;b++)run(pin.u,b/S,pin.u,(b+1)/S,half,0)
    for(let a=0;a<(cols-1)*S;a++)run(a/S,pin.v,(a+1)/S,pin.v,0,half)
    cross.setDrawRange(0,o/3)
    cross.getAttribute('position').needsUpdate=true
    cross.getAttribute('normal').needsUpdate=true
    block(beads,fine,0,{x:px,y:floor+.06,z:f.D/2+RAIL-.13,hx:.11,hy:.06,hz:.09,r:1,g:1,b:1},.05)
    block(beads,fine,1,{x:f.W/2+RAIL-.13,y:floor+.06,z:pz,hx:.09,hy:.06,hz:.11,r:1,g:1,b:1},.05)
    beads.getAttribute('position').needsUpdate=true
    const live=data.live
    meshes.live.visible=Boolean(live)
    if(live){meshes.live.position.set(x(live.u),high(live.u,live.v)+.03,z(live.v));lean(live.u,live.v,meshes.live)}
    meshes.ghost.visible=hovered>=0&&hovered!==selected
    if(meshes.ghost.visible)meshes.ghost.position.set(x(hovered%cols),now[hovered]+.07,z(Math.floor(hovered/cols)))
    stage.focus([px,y,pz])
  }
  function step(dt){
    if(!data||!buffers)return false
    let moving=false
    const snap=stage.still
    const go=(value,target,speed)=>{
      const next=snap?target:ease(value,target,dt,speed)
      if(next!==target)moving=true
      return next
    }
    for(let k=0;k<goal.length;k++){
      const next=go(now[k],goal[k],5.5)
      if(next!==now[k]){now[k]=next;shapeDue=true}
    }
    if(selected>=0){
      const cols=data.field.cols
      pin.u=go(pin.u,selected%cols,13)
      pin.v=go(pin.v,Math.floor(selected/cols),13)
    }
    press=go(press,1,11)
    if(shapeDue){sculpt();shapeDue=false}
    probe()
    return moving
  }
  // The scenario under a ray: where the ray meets the surface, snapped to the nearest measured node.
  function hit(ray,strict){
    const o=ray.origin,d=ray.direction,{cols,rows}=data.field
    if(Math.abs(d.y)<1e-6)return null
    const u=t=>((o.x+d.x*t)/dims.W+.5)*(cols-1),v=t=>((o.z+d.z*t)/dims.D+.5)*(rows-1)
    let t=-o.y/d.y
    for(let k=0;k<8;k++)t+=(high(u(t),v(t))-(o.y+d.y*t))/d.y
    const pu=u(t),pv=v(t)
    if(strict&&(pu<-.45||pu>cols-.55||pv<-.45||pv>rows-.55))return null
    return Math.min(rows-1,Math.max(0,Math.round(pv)))*cols+Math.min(cols-1,Math.max(0,Math.round(pu)))
  }
  function hover(i){
    const next=i??-1
    if(next===hovered)return
    hovered=next
    host.style.cursor=next<0?'':'pointer'
    stage?.invalidate(false)
    handlers.preview(next<0?null:next)
  }
  const node=(k,lift,out)=>{out.set(x(k%data.field.cols),now[k]+lift,z(Math.floor(k/data.field.cols)));return true}
  const keep=()=>phone(stage)?[Math.min(250,stage.height*.3)-4,104,stage.height*.36,104]:[120,60,136,60]
  function start(){
    stage=createStage(host,{
      look:{...daylight,aperture:.00012,blur:.003,drift:.02,orbit:{azimuth:.62,elevation:.17,rest:.8}},
      home,
      pointer:{
        hit:ray=>data?hit(ray,true):null,
        hover,
        press(i){hover(null);handlers.select(i)},
        drag(ray){const i=hit(ray,false);if(i!==null&&i!==selected)handlers.select(i)}
      },
      drawn(){arrange(host,targets)},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    stage.add(...Object.values(meshes))
    stage.animate(step)
    stage.anchor(targets.tag,out=>{if(!data||selected<0)return false;out.set(x(pin.u),high(pin.u,pin.v)+PIN+.5*(1-press)+(phone(stage)?.17:0),z(pin.v));return true},keep)
    stage.anchor(targets.hover,out=>hovered>=0&&hovered!==selected&&node(hovered,.3,out))
    targets.marks.forEach(mark=>stage.anchor(mark,out=>Boolean(data)&&+mark.dataset.jump!==selected&&node(+mark.dataset.jump,mark.dataset.kind==='best'?.2:.05,out),keep))
    stage.anchor(targets.now,out=>{
      if(!data?.live)return false
      out.set(x(data.live.u),high(data.live.u,data.live.v),z(data.live.v))
      return true
    },keep)
    // The break-even chip hangs under the near edge of the glass, on the wall it cuts.
    stage.anchor(targets.level,out=>{
      if(!data)return false
      out.set(-dims.W/2+.1,-GLASS,dims.D/2+OVER)
      return true
    })
    host.classList.add('lab-live')
    return true
  }
  function fallback(){
    flat=true
    host.classList.remove('lab-live')
    chart=flatBoard(host,targets,handlers)
    if(data){chart.set(data);chart.point(selected)}
  }
  function revive(){
    chart?.destroy()
    chart=null
    stage?.dispose()
    stage=null
    flat=false
    if(!start()){fallback();return}
    if(data){const keep=data,at=selected;data=null;selected=-1;api.set(keep);api.point(at)}
  }
  const api={
    set(next){
      if(flat){data=next;chart.set(next);return}
      const first=!data,field=next.field
      data=next
      small=phone(stage)
      dims=frame(small)
      const span=Math.max(0,field.high)-Math.min(0,field.low)
      scale=span>0?SPAN/span:1
      goal=field.value.map(value=>value*scale)
      reach=Math.max(.2,field.high*scale,-field.low*scale)
      band=bandStep(span||1)*scale
      floor=Math.min(0,field.low)*scale-SINK
      const kept=memory&&memory.cols===field.cols&&memory.rows===field.rows?memory.now:null
      now=first?(kept?kept.slice():goal.map(()=>0)):now.length===goal.length?now:goal.slice()
      dress()
      shapeDue=true
      stage.refit(!first)
      stage.invalidate()
    },
    point(i){
      if(flat){selected=i;chart.point(i);return}
      if(i===selected||!data)return
      const cols=data.field.cols
      if(selected>=0)stage.settle()
      if(!pin.set){pin.u=i%cols;pin.v=Math.floor(i/cols);pin.set=true}
      else press=stage.still?1:0
      selected=i
      stage.invalidate()
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      if(data&&!flat)memory={cols:data.field.cols,rows:data.field.rows,now:now.slice()}
      chart?.destroy()
      stage?.dispose()
      stage=null
      for(const item of [body,coast,cross,sheet,rim,beads,stem,head,hoop,dot,ghost,clay,glass,edge,lit,print,...pieces])item.dispose()
      studs?.dispose()
      ground?.geometry.dispose()
      host.classList.remove('lab-live')
      host.style.cursor=''
    }
  }
  flat=!start()
  if(flat)fallback()
  return api
}

// data: {field, columns, delays, unit, wait, live:{u,v}}
export function terrainScene(host,lite,targets,handlers){
  if(!lite)return model(host,targets,handlers)
  const chart=flatBoard(host,targets,handlers)
  return {set:chart.set,point:chart.point,clear:chart.clear,destroy:chart.destroy}
}
