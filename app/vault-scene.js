import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, corners, blocks, block, ground } from './clay-world.js'
import { BufferGeometry, BufferAttribute, BoxGeometry, ExtrudeGeometry, Shape, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, CapsuleGeometry, SphereGeometry, Color, DoubleSide } from '../lib/three.js'
import { levels } from '../lib/levels.js'
import { flatVault, scrubbing, tagItems, curtainRuns } from './risk-flat.js'
import { tagLayer } from './risk-labels.js'

// The account as one clay model. A porcelain set holds a niche whose top
// edge is the balance. From it hangs the open loss, balance minus equity, as
// one clay mass along a left-to-right time axis; its lower edge is equity.
// The deeper the mass, the darker it is fired, so the worst moment is the
// darkest place on the set. Value levels are numbered on the post at the
// left, dates sit under the set, and the ledge under the niche carries the
// recovery of the chosen decline as a bracket. The chosen snapshot is a
// slice pulled forward from the mass with a glazed rider on the top edge.
// Text states every value; the model places them.
// The niche is as deep as the room allows for its width (aspect is the free
// height over the free width), within limits that keep the levels readable.
export function sizes(compact,aspect=compact?1.3:.4){
  const d=compact
    ?{compact,L:5.7,post:1.55,end:.2,ledge:1.12,roof:.1,front:.56,back:-.8,wall:.02,face:.4,ink:.05}
    :{compact,L:11.6,post:.9,end:.26,ledge:.8,roof:.1,front:.6,back:-.85,wall:.02,face:.42,ink:.032}
  const room=(d.L+d.post+d.end)*aspect-d.ledge-d.roof-.32
  d.deep=Math.round(Math.max(compact?2.6:2.2,Math.min(compact?7.4:4.2,room))*20)/20
  return d
}
const look={...daylight,drift:0,orbit:{azimuth:.3,elevation:.12,rest:.8}}
const none={hx:0}
let fine=null,rough=null

// Writes the hanging mass for runs of one sign: a front face from the
// balance line to the equity edge, a band of ink of one width along that edge
// (the equity line) and the underside back to the wall.
// y is relative to the balance line.
function curtain(runs,d,depth,colour){
  const pos=[],nrm=[],col=[],idx=[]
  const z0=d.wall,z1=d.face,ink=paint.cord
  const push=(x,y,z,nx,ny,nz,c)=>{pos.push(x,y,z);nrm.push(nx,ny,nz);col.push(c.r,c.g,c.b);return pos.length/3-1}
  const tint=new Color()
  for(const run of runs){
    const m=run.length,sign=run.sign,lip=colour(0,sign)
    // Outward normal of the edge in the x-y plane, pointing away from the balance line.
    const normal=k=>{
      const a=run[Math.max(0,k-1)],b=run[Math.min(m-1,k+1)]
      let tx=b[0]-a[0],ty=b[1]-a[1]
      const l=Math.hypot(tx,ty)||1
      tx/=l;ty/=l
      let nx=ty,ny=-tx
      if(ny*sign<0){nx=-nx;ny=-ny}
      return [nx,ny]
    }
    const rows=[]
    for(let k=0;k<m;k++){
      const [x,y]=run[k],[nx,ny]=normal(k),tall=Math.abs(y)
      const w=Math.min(d.ink,tall*.3)
      const shade=colour(tall/depth,sign)
      tint.copy(shade).lerp(ink,.82)
      const row=[]
      // Front face from the balance line down to the equity line, fired
      // darker with depth: the deepest moment is the darkest place.
      row.push(push(x,0,z1,0,0,1,lip))
      row.push(push(x-nx*w,y-ny*w,z1,0,0,1,shade))
      // The equity line: a band of ink of one width on the lower edge itself.
      row.push(push(x-nx*w,y-ny*w,z1,0,0,1,tint))
      row.push(push(x,y,z1,0,0,1,tint))
      // Underside back to the wall, facing away from the balance line.
      row.push(push(x,y,z1,nx,ny,0,tint))
      row.push(push(x,y,z0,nx,ny,0,tint))
      rows.push(row)
    }
    const across=rows[0].length
    for(let k=0;k+1<m;k++)for(let j=0;j+1<across;j++){
      const a=rows[k][j],b=rows[k+1][j],c=rows[k][j+1],e=rows[k+1][j+1]
      if(sign<0)idx.push(a,c,b,b,c,e)
      else idx.push(a,b,c,b,e,c)
    }
    // Caps where a run meets the end of the niche with a height.
    for(const [k,dir] of [[0,-1],[m-1,1]]){
      const [x,y]=run[k]
      if(Math.abs(y)<1e-4)continue
      const c=colour(Math.abs(y)/depth,sign)
      const q=[push(x,0,z1,dir,0,0,c),push(x,y,z1,dir,0,0,c),push(x,y,z0,dir,0,0,c),push(x,0,z0,dir,0,0,c)]
      if(dir*sign>0)idx.push(q[0],q[1],q[2],q[0],q[2],q[3])
      else idx.push(q[0],q[2],q[1],q[0],q[3],q[2])
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
  g.setAttribute('normal',new BufferAttribute(new Float32Array(nrm),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(col),3))
  g.setIndex(idx)
  return g
}

// The set: a block whose front holds the niche, with a post on the left for the levels.
function plinth(d,top,bottom){
  const x0=-d.L/2-d.post,x1=d.L/2+d.end,floor=bottom-d.ledge
  const outline=new Shape(),hole=new Shape()
  const round=(path,a,b,c,e,r)=>{
    path.moveTo(a+r,b)
    path.lineTo(c-r,b);path.absarc(c-r,b+r,r,-Math.PI/2,0,false)
    path.lineTo(c,e-r);path.absarc(c-r,e-r,r,0,Math.PI/2,false)
    path.lineTo(a+r,e);path.absarc(a+r,e-r,r,Math.PI/2,Math.PI,false)
    path.lineTo(a,b+r);path.absarc(a+r,b+r,r,Math.PI,Math.PI*1.5,false)
  }
  round(outline,x0,floor,x1,0,.12)
  round(hole,-d.L/2-.05,bottom,d.L/2+.05,top,.04)
  outline.holes.push(hole)
  const bevel=.05
  const frame=new ExtrudeGeometry(outline,{depth:d.front-d.back-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:8})
  frame.translate(0,0,d.back+bevel)
  const wall=new BoxGeometry(d.L+.2,top-bottom+.04,d.wall-d.back)
  wall.translate(0,(top+bottom)/2,(d.wall+d.back)/2-.001)
  return {frame,wall,box:[x0,floor,d.back,x1,0,d.front]}
}

function model(host,targets,handlers){
  const {matte,glaze,porcelain,line}=materials()
  fine||=corners(6)
  rough||=corners(3)
  const tags=tagLayer(targets.ties)
  const mass=new MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:0,side:DoubleSide})
  const etch=new MeshStandardMaterial({color:'#cdd3df',roughness:.9,metalness:0})
  const lit=new MeshPhysicalMaterial({vertexColors:true,roughness:.42,metalness:0,clearcoat:.5,clearcoatRoughness:.3})
  const bits=blocks(rough,96),slices=blocks(fine,2),grid=blocks(rough,12)
  const bitMesh=new Mesh(bits,matte),sliceMesh=new Mesh(slices,lit),gridMesh=new Mesh(grid,etch)
  const pill=new CapsuleGeometry(.075,.16,6,14),bead=new SphereGeometry(.07,18,12)
  const rider=new Mesh(pill,glaze),beads=[0,1,2].map(()=>new Mesh(bead,line))
  const spot=[0,0]
  let stage=null,d=sizes(false),set=null,built=[],hung=null,flat=null,chart=null,parked=[],later=0
  let data=null,selected=-1,hovered=-1,grow=1,growGoal=1,slide=0,slideGoal=0,press=1,room=null,scale=1,y0=0,live=false
  // The niche has a fixed height per layout: its top is just under the top
  // face and the value range of the data fills it.
  const top=()=>-d.roof,bottom=()=>-d.roof-d.deep
  const xAt=i=>-d.L/2+(data.n>1?i/(data.n-1):.5)*d.L
  const yOf=v=>y0+v*scale
  // The static set for this layout: rebuilt only when phone and desktop swap.
  function build(){
    for(const item of built){stage.scene.remove(item);item.geometry.dispose()}
    // The shell can settle just after the first fit, while the stage is still
    // compiling the first set's shaders: take the old ground off the scene now
    // and free it once that compile is over, never in the middle of it.
    if(set){
      const old=set
      stage.scene.remove(old.floor,old.shadow)
      clearTimeout(later)
      parked.push(old)
      later=setTimeout(unpark,2400)
    }
    const p=plinth(d,top(),bottom())
    built=[new Mesh(p.frame,porcelain),new Mesh(p.wall,porcelain)]
    for(const mesh of built){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
    // The back wall takes no shadow: a cast copy of the mass would read as a second series.
    built[1].receiveShadow=false
    stage.add(...built)
    set=ground(stage,{boxes:[p.box],depth:.34})
  }
  // New data or a new measure: the scale, the mass and the marks.
  function refresh(){
    scale=d.deep/Math.max(1e-12,data.top-data.floor)
    y0=top()-data.top*scale
    hang()
    marks()
  }
  // Colour by depth: the deeper the loss, the darker the clay.
  const colour=(t,sign,out=new Color())=>{
    if(sign>0)return out.copy(paint.gain)
    const k=Math.max(0,Math.min(1,(t-.3)/.7))
    return out.copy(paint.loss).lerp(paint.deep,k*k*(3-2*k))
  }
  const white=new Color('#fff'),shade=new Color()
  function hang(){
    if(hung){stage.scene.remove(hung);hung.geometry.dispose();hung=null}
    if(!data)return
    const runs=curtainRuns(data.values,i=>xAt(i),v=>v*scale)
    const depth=Math.max(1e-9,Math.abs(data.floor)*scale)
    hung=new Mesh(curtain(runs,d,depth,colour),mass)
    hung.position.y=y0
    hung.scale.y=grow
    hung.castShadow=hung.receiveShadow=true
    hung.frustumCulled=false
    stage.add(hung)
  }
  // Static marks: the balance cord, grid lines on the wall, level notches on
  // the post, day notches on the ledge and the recovery bracket.
  function marks(){
    let slot=0
    const put=(x,y,z,hx,hy,hz,c,f=.01)=>block(bits,rough,slot++,{x,y,z,hx,hy,hz,r:c.r,g:c.g,b:c.b},f)
    const ink=paint.cord,half=d.L/2
    // Balance line across the niche, just proud of the mass.
    put(0,y0,d.face+.012,half+.05,.018,.014,ink,.012)
    let g=0
    for(const v of levels(data.floor,data.top,d.compact?5:6)){
      if(v===0)continue
      const y=yOf(v)
      if(y<bottom()+.02||y>top()-.02)continue
      if(g<12)block(grid,rough,g++,{x:0,y,z:d.wall+.006,hx:half+.04,hy:.008,hz:.006,r:1,g:1,b:1},.004)
      put(-half-.085,y,d.front+.006,.03,.011,.006,ink,.006)
    }
    while(g<12)block(grid,rough,g++,none,0)
    put(-half-.085,y0,d.front+.006,.03,.016,.006,ink,.006)
    // Day notches on the lower edge of the ledge; the labelled ones are longer.
    const low=bottom()-d.ledge
    for(const tick of data.ticks.slice(0,60)){
      const tall=tick.major?.11:.06
      put(xAt(tick.i),low+.05+tall/2,d.front+.006,.011,tall/2,.006,ink,.006)
    }
    // The chosen decline, low to recovery, as a bracket on the ledge.
    const e=data.episode
    if(e){
      const a=xAt(e.trough),b=xAt(e.end),y=bottom()-d.ledge*.26,rest=e.recovered==null?.45:1
      put((a+b)/2,y,d.front+.014,Math.max(.02,(b-a)/2+.02),.024,.014,ink,.014)
      put(a,y+.09,d.front+.014,.02,.09,.014,ink,.012)
      if(rest===1)put(b,y+.09,d.front+.014,.02,.09,.014,ink,.012)
    }
    while(slot<96)block(bits,rough,slot++,none,0)
    for(const geometry of [bits,grid]){geometry.getAttribute('position').needsUpdate=true;geometry.getAttribute('color').needsUpdate=true;geometry.computeBoundingSphere()}
    // Beads: the worst moment on the equity edge, the recovery point, the cash flow on the top edge.
    const at=(mesh,i,y,z)=>{mesh.visible=i!=null;if(i!=null)mesh.position.set(xAt(i),y,z)}
    const edge=i=>yOf(Number.isFinite(data.values[i])?data.values[i]:0)
    at(beads[0],data.worst,data.worst!=null?edge(data.worst):0,d.face+.04)
    at(beads[1],e?.recovered??null,e?.recovered!=null?edge(e.recovered):0,d.face+.04)
    at(beads[2],data.flow,.02,d.front-.12)
    axes?.set({
      value:{min:data.floor,max:data.top,most:d.compact?5:6,format:data.format,side:'left',
        at:v=>[-half-.13,yOf(v),d.front],stop:v=>[-half-.05,yOf(v),d.front]},
      along:{side:'below',ticks:(d.compact?data.labels.narrow:data.labels.wide).map(t=>({at:[xAt(t.i),bottom()-d.ledge,d.front],text:t.text}))}
    })
  }
  // The chosen and the hovered snapshot: slices pulled out of the mass.
  function slicesNow(){
    const w=Math.max(d.L/Math.max(1,data.n-1)*.42,stage.atLeast(.012,slide,y0,d.face,3))
    const one=(slot,x,i,lift,light)=>{
      const v=Number.isFinite(data.values[i])?data.values[i]:0,h=Math.max(.035,Math.abs(v)*scale*grow),sign=v>0?1:-1
      const c=colour(Math.abs(v)/Math.max(1e-12,Math.abs(data.floor)),v>0?1:-1,shade).lerp(white,light)
      block(slices,fine,slot,{x,y:y0+sign*h/2,z:(d.wall+d.face)/2+lift/2,hx:w,hy:h/2,hz:(d.face-d.wall)/2+lift/2,r:c.r,g:c.g,b:c.b},Math.min(.02,w*.8))
    }
    if(selected>=0)one(0,slide,selected,.08+.05*press,.18);else block(slices,fine,0,none,0)
    if(hovered>=0&&hovered!==selected)one(1,xAt(hovered),hovered,.04,.3);else block(slices,fine,1,none,0)
    slices.getAttribute('position').needsUpdate=true
    slices.getAttribute('color').needsUpdate=true
    rider.visible=selected>=0
    rider.position.set(slide,.155,d.front-.17)
  }
  function step(dt){
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed,eps)=>{
      const next=snap?target:ease(value,target,dt,speed,eps)
      if(next!==target)moving=true
      return next
    }
    grow=reach(grow,growGoal,8,1e-3)
    slide=live?slideGoal:reach(slide,slideGoal,24,.0005)
    press=reach(press,1,12,1e-3)
    if(hung)hung.scale.y=Math.max(1e-4,grow)
    slicesNow()
    return moving
  }
  // True when a ray meets the front of the set, so a hover names a snapshot only over the model.
  function over(ray){
    const o=ray.origin,v=ray.direction
    if(!data||Math.abs(v.z)<1e-9)return false
    const t=(d.face-o.z)/v.z,x=o.x+v.x*t,y=o.y+v.y*t
    return y>=bottom()-d.ledge&&y<=.3&&x>=-d.L/2-.1&&x<=d.L/2+.1
  }
  function hover(i){
    const next=i??-1
    if(next===hovered)return
    hovered=next
    handlers.preview(next<0?null:next)
    tags.measure([targets.hover])
    stage?.invalidate(false)
  }
  // Where the chips go, in host pixels.
  function place(){
    if(!data||!room)return
    const p=(x,y,z)=>{const q=stage.project(x,y,z,spot);return q?[q[0],q[1]]:null}
    const edge=i=>p(xAt(i),yOf(Number.isFinite(data.values[i])?data.values[i]:0),d.face)
    const e=data.episode
    tags.place(tagItems(targets,data,{
      edge,
      top:i=>p(xAt(i),0,d.front),
      bracket:()=>e?p(xAt(e.end)+(e.recovered==null?0:.02),bottom()-d.ledge*.26,d.front):null,
      // The bracket itself: no chip may cover it.
      span:()=>{
        const y=bottom()-d.ledge*.26,a=p(xAt(e.trough)-.03,y+.2,d.front),b=p(xAt(e.end)+.03,y-.04,d.front)
        return a&&b?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])]:null
      }
    },hovered),room.frame,room.avoid)
  }
  let axes=null
  const home=size=>{
    room=targets.room(size,stage?.exploring)
    const inset=room.inset,free=(size.height-inset.top-inset.bottom)/Math.max(1,size.width-inset.left-inset.right)
    const next=sizes(phone(size),free)
    // The set is rebuilt only for a real change of room, never during the first fit.
    if(next.compact!==d.compact||next.deep!==d.deep){d=next;if(built.length){build();if(data)refresh()}}
    const lift=.2
    return {azimuth:d.compact?.035:.05,elevation:d.compact?.1:.12,box:[[-d.L/2-d.post,-d.roof-d.deep-d.ledge,d.back],[d.L/2+d.end,lift,d.front]],inset:room.inset}
  }
  function start(){
    stage=createStage(host,{
      look,home,
      scrub:{...scrubbing(handlers,()=>data?data.n:1,(i,event)=>hover(i!==null&&over(stage.ray(event))?i:null),()=>{
        if(!data||selected<0)return null
        return p0(slide,yOf(Math.min(0,data.values[selected]||0)),d.face)
      }),axis:()=>[[xAt(0),y0,d.face],[xAt(data?data.n-1:1),y0,d.face]],relay:targets.marks},
      explore:{before:targets.bar,label:'Explore the account in 3D'},
      drawn(){place()},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    axes=stage.axes()
    for(const mesh of [bitMesh,sliceMesh,gridMesh,rider,...beads]){mesh.castShadow=mesh!==gridMesh;mesh.receiveShadow=true;mesh.frustumCulled=false}
    stage.add(bitMesh,sliceMesh,gridMesh,rider,...beads)
    stage.animate(step)
    host.classList.add('vault-live')
    return true
  }
  const p0=(x,y,z)=>{const q=stage?.project(x,y,z,[0,0]);return q?[q[0],q[1]]:null}
  function fallback(){
    flat=true
    host.classList.remove('vault-live')
    scrap()
    chart=flatVault(host,targets,handlers)
    if(data){chart.set(data);chart.point(selected)}
  }
  function unpark(){
    clearTimeout(later)
    for(const old of parked.splice(0))old.release()
  }
  function scrap(){
    unpark()
    for(const item of built)item.geometry.dispose()
    built=[]
    set?.release();set=null
    if(hung){hung.geometry.dispose();hung=null}
    axes=null
    stage?.dispose()
    stage=null
  }
  // The context came back: the slider keeps focus across the swap.
  function revive(){
    const had=host.ownerDocument.activeElement===host
    chart?.destroy()
    chart=null
    flat=false
    if(!start())fallback()
    else if(data){const keep=data,was=selected;data=null;selected=-1;api.set(keep);api.point(was)}
    if(had&&host.hasAttribute('tabindex'))host.focus({preventScroll:true})
  }
  const api={
    set(next,regrow=true){
      if(flat){data=next;chart.set(next);return}
      const first=!data
      data=next
      tags.measure(targets.chips)
      hovered=-1
      // The mass grows down from the balance line on arrival and on a new measure.
      grow=stage.still?1:first?0:regrow?Math.min(grow,.02):grow
      growGoal=1
      // The first fit sizes the set to the room; the set is built once, then.
      if(first){stage.refit(false);build()}
      refresh()
      stage.invalidate()
    },
    // The text of a chip changed (pressed state or words): measure again.
    remeasure(){if(flat)chart.remeasure();else{tags.measure(targets.chips);stage.invalidate(false)}},
    point(i,held){
      if(flat){selected=i;chart.point(i,held);return}
      if(!data)return
      live=Boolean(held)
      if(i!==selected){
        if(selected<0)slide=xAt(i)
        selected=i
        slideGoal=xAt(i)
        press=stage.still||live?1:0
      }
      stage.invalidate(false)
      stage.synced()
    },
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      tags.release()
      scrap()
      for(const item of [mass,etch,lit,bits,slices,grid,pill,bead])item.dispose()
      host.classList.remove('vault-live')
    }
  }
  if(!start())fallback()
  return api
}

// data: {n, values, floor, top, format, ticks, labels, episode, worst, flow}
// A flat drawing serves Lite, browsers without WebGL and a lost context.
export function vaultScene(host,lite,targets,handlers){
  if(lite)return flatVault(host,targets,handlers)
  return model(host,targets,handlers)
}
