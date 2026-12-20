import { createStage, ease } from './stage-kit.js'
import { paint, phone, daylight, materials, corners, blocks, block, ground } from './clay-world.js'
import { BufferGeometry, BufferAttribute, BoxGeometry, ExtrudeGeometry, Shape, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Color, DoubleSide } from '../lib/three.js'
import { levels } from '../lib/levels.js'
import { flatVault, scrubbing, tagItems, bandRuns, edgeRuns, anchored } from './risk-flat.js'
import { tagLayer } from './risk-labels.js'

// The account as one clay relief, seen front on so both axes stay true. A
// porcelain panel carries two edges over one left-to-right time axis: the
// balance as a navy cord on top and equity as the lower edge of a terracotta
// band hanging from it. The band is the open loss, balance minus equity:
// pale where it is a sliver, fired deep where it is wide, so the worst
// moment is the darkest place on the panel. The chosen decline's climb back
// is drawn on the equity edge in jade over a pale span of its days, the cash
// flow is a bead on the balance cord, and the chosen snapshot is a full
// height cursor. Text states every value; the model places them.
// The panel is as tall as the room allows for its width (aspect is the free
// height over the free width), within limits that keep the levels readable.
export function sizes(compact,aspect=compact?1.3:.4){
  const d=compact
    ?{compact,L:5.9,post:1.28,end:.26,foot:.36,roof:.14,front:.34,back:-.46,wall:.02,face:.24,ink:.05,cord:.036}
    :{compact,L:11.8,post:1.02,end:.2,foot:.36,roof:.14,front:.34,back:-.46,wall:.02,face:.24,ink:.034,cord:.026}
  const room=(d.L+d.post+d.end)*aspect-d.foot-d.roof-.1
  d.deep=Math.round(Math.max(compact?3:2.4,Math.min(compact?8.2:4.6,room))*20)/20
  return d
}
// A long lens: at this field of view the relief is nearly orthographic, so
// dates sit on one baseline and levels stay level.
const look={...daylight,fov:9,drift:0,orbit:{azimuth:.3,elevation:.12,rest:.8}}
const none={hx:0}
let fine=null,rough=null

// The band between the balance edge (top) and the equity edge (bottom) for
// runs of one sign: a front face fired by width, an equity line that fades
// in only where the gap is wide enough to read (jade along the climb back),
// and the two side faces back to the wall. Every vertex keeps the y of the
// balance above it (rest), so the band can grow from the balance in place.
function band(runs,d,widest,colour,climb){
  const pos=[],nrm=[],col=[],rest=[],idx=[]
  const z0=d.wall,z1=d.face
  const push=(x,y,z,nx,ny,nz,c,r)=>{pos.push(x,y,z);nrm.push(nx,ny,nz);col.push(c.r,c.g,c.b);rest.push(r);return pos.length/3-1}
  const edge=new Color(),jade=new Color('#2f8a6e'),deepEdge=new Color('#6e2a1d'),gainEdge=new Color('#1d6b52')
  for(const run of runs){
    const m=run.length,sign=run.sign,lip=colour(0,sign)
    const normal=k=>{
      const a=run[Math.max(0,k-1)],b=run[Math.min(m-1,k+1)]
      let tx=b[0]-a[0],ty=b[2]-a[2]
      const l=Math.hypot(tx,ty)||1
      tx/=l;ty/=l
      let nx=ty,ny=-tx
      if(ny*sign<0){nx=-nx;ny=-ny}
      return [nx,ny]
    }
    const rows=[]
    for(let k=0;k<m;k++){
      const [x,yh,yl,i]=run[k],[nx,ny]=normal(k),tall=Math.abs(yl-yh),t=tall/widest
      const back=climb&&i>=climb[0]-1e-9&&i<=climb[1]+1e-9
      const w=Math.min(back?d.ink*1.7:d.ink,tall*.42)
      const shade=colour(t,sign)
      // The line along equity appears with width: teeth stay a wash, the trough gets its edge.
      const ink=back?jade:sign>0?gainEdge:deepEdge
      edge.copy(shade).lerp(ink,back?1:Math.min(1,Math.max(0,(t-.06)/.2))*.9)
      const s=sign<0?1:-1
      rows.push([
        push(x,yh,z1,0,0,1,lip,yh),
        push(x,yl+s*w,z1,0,0,1,shade,yh),
        push(x,yl+s*w,z1,0,0,1,edge,yh),
        push(x,yl,z1,0,0,1,edge,yh),
        push(x,yl,z1,nx,ny,0,edge,yh),
        push(x,yl,z0,nx,ny,0,edge,yh),
        // The top side, under the cord: lit like the lip.
        push(x,yh,z0,0,-sign,0,lip,yh),
        push(x,yh,z1,0,-sign,0,lip,yh)
      ])
    }
    for(let k=0;k+1<m;k++){
      for(let j=0;j<5;j++){
        const a=rows[k][j],b=rows[k+1][j],c=rows[k][j+1],e=rows[k+1][j+1]
        if(sign<0)idx.push(a,c,b,b,c,e);else idx.push(a,b,c,b,e,c)
      }
      const a=rows[k][6],b=rows[k+1][6],c=rows[k][7],e=rows[k+1][7]
      if(sign<0)idx.push(a,c,b,b,c,e);else idx.push(a,b,c,b,e,c)
    }
    for(const [k,dir] of [[0,-1],[m-1,1]]){
      const [x,yh,yl]=run[k]
      if(Math.abs(yl-yh)<1e-4)continue
      const c=colour(Math.abs(yl-yh)/widest,sign)
      const q=[push(x,yh,z1,dir,0,0,c,yh),push(x,yl,z1,dir,0,0,c,yh),push(x,yl,z0,dir,0,0,c,yh),push(x,yh,z0,dir,0,0,c,yh)]
      if(dir*sign>0)idx.push(q[0],q[1],q[2],q[0],q[2],q[3])
      else idx.push(q[0],q[2],q[1],q[0],q[3],q[2])
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
  g.setAttribute('normal',new BufferAttribute(new Float32Array(nrm),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(col),3))
  g.setIndex(idx)
  g.userData={full:new Float32Array(pos.filter((v,k)=>k%3===1)),rest:new Float32Array(rest)}
  return g
}

// The balance cord: a rounded bar of one width following the balance, proud of the band.
function cord(runs,d,w,colour){
  const pos=[],nrm=[],col=[],idx=[]
  const z1=d.face+.03,z0=d.face-.12
  const push=(x,y,z,nx,ny,nz)=>{pos.push(x,y,z);nrm.push(nx,ny,nz);col.push(colour.r,colour.g,colour.b);return pos.length/3-1}
  for(const run of runs){
    const m=run.length,rows=[]
    // The upward normal of each segment.
    const seg=k=>{const a=run[k],b=run[k+1],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/l,(b[0]-a[0])/l]}
    for(let k=0;k<m;k++){
      const n1=k>0?seg(k-1):seg(k),n2=k<m-1?seg(k):seg(k-1)
      let nx=n1[0]+n2[0],ny=n1[1]+n2[1]
      const l=Math.hypot(nx,ny)||1
      nx/=l;ny/=l
      // A mitred offset, limited so a step (a deposit) keeps its width.
      const s=w/Math.max(.4,nx*n1[0]+ny*n1[1]),ox=nx*s,oy=ny*s
      const [x,y]=run[k]
      rows.push([
        push(x+ox,y+oy,z0,nx,ny,0),push(x+ox,y+oy,z1,nx*.7,ny*.7,.7),
        push(x+ox,y+oy,z1,0,0,1),push(x-ox,y-oy,z1,0,0,1),
        push(x-ox,y-oy,z1,-nx*.7,-ny*.7,.7),push(x-ox,y-oy,z0,-nx,-ny,0)
      ])
    }
    for(let k=0;k+1<m;k++)for(const j of [0,2,4]){
      const a=rows[k][j],b=rows[k+1][j],c=rows[k][j+1],e=rows[k+1][j+1]
      idx.push(a,c,b,b,c,e)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
  g.setAttribute('normal',new BufferAttribute(new Float32Array(nrm),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(col),3))
  g.setIndex(idx)
  return g
}

// The set: a panel whose front holds the shallow plot well, with a post on the left for the levels.
function plinth(d,top,bottom){
  const x0=-d.L/2-d.post,x1=d.L/2+d.end,floor=bottom-d.foot
  const outline=new Shape(),hole=new Shape()
  const round=(path,a,b,c,e,r)=>{
    path.moveTo(a+r,b)
    path.lineTo(c-r,b);path.absarc(c-r,b+r,r,-Math.PI/2,0,false)
    path.lineTo(c,e-r);path.absarc(c-r,e-r,r,0,Math.PI/2,false)
    path.lineTo(a+r,e);path.absarc(a+r,e-r,r,Math.PI/2,Math.PI,false)
    path.lineTo(a,b+r);path.absarc(a+r,b+r,r,Math.PI,Math.PI*1.5,false)
  }
  round(outline,x0,floor,x1,0,.12)
  round(hole,-d.L/2-.06,bottom,d.L/2+.06,top,.05)
  outline.holes.push(hole)
  const bevel=.04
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
  const mass=new MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:0,side:DoubleSide})
  const rope=new MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:0,side:DoubleSide})
  const etch=new MeshStandardMaterial({color:'#d6dbe5',roughness:.9,metalness:0})
  const bits=blocks(rough,96),rods=blocks(fine,2),grid=blocks(rough,12)
  const bitMesh=new Mesh(bits,matte),rodMesh=new Mesh(rods,matte),gridMesh=new Mesh(grid,etch)
  const bead=new SphereGeometry(.068,20,14),ring=new TorusGeometry(.085,.03,10,28)
  const rider=new Mesh(bead,glaze),beads=[0,1,2].map(()=>new Mesh(bead,line)),halo=new Mesh(ring,glaze)
  const spot=[0,0]
  let stage=null,d=sizes(false),set=null,built=[],hung=null,rope3=null,climb=null,flat=null,chart=null,parked=[],later=0
  let data=null,selected=-1,hovered=-1,grow=1,growGoal=1,shown=-1,slide=0,slideGoal=0,room=null,scale=1,live=false,widest=1
  const top=()=>-d.roof,bottom=()=>-d.roof-d.deep
  // The data keeps a hair of wall at either end, so no line runs into the frame.
  const xAt=i=>-d.L/2+.1+(data.n>1?i/(data.n-1):.5)*(d.L-.2)
  const yOf=v=>bottom()+(v-data.floor)*scale
  const yAt=(list,i)=>yOf(Number.isFinite(list[i])?list[i]:data.floor)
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
    // The back wall takes no shadow: a cast copy of the band would read as a second series.
    built[1].receiveShadow=false
    stage.add(...built)
    set=ground(stage,{boxes:[p.box],depth:.3})
  }
  function refresh(){
    scale=d.deep/Math.max(1e-12,data.top-data.floor)
    hang()
    marks()
  }
  // Colour by width: a sliver is a pale wash, the widest gap is fired deep.
  const lip=paint.loss.clone().lerp(new Color('#f6eee8'),.45)
  const colour=(t,sign,out=new Color())=>{
    if(sign>0)return out.copy(paint.gain).lerp(new Color('#e9f3ef'),Math.max(0,.5-t))
    const k=Math.max(0,Math.min(1,t))
    return t<.2?out.copy(lip).lerp(paint.loss,k/.2):out.copy(paint.loss).lerp(paint.deep,((k-.2)/.8)**.8)
  }
  function hang(){
    for(const old of [hung,rope3,climb])if(old){stage.scene.remove(old);old.geometry.dispose()}
    hung=rope3=climb=null
    if(!data)return
    const runs=bandRuns(data.hi,data.lo,xAt,v=>yOf(v))
    widest=1e-9
    for(const run of runs)for(const p of run)widest=Math.max(widest,Math.abs(p[2]-p[1]))
    const e=data.episode
    hung=new Mesh(band(runs,d,widest,colour,e?[e.trough,e.recovered??e.end]:null),mass)
    rope3=new Mesh(cord(edgeRuns(data.hi,xAt,v=>yOf(v)),d,d.cord,paint.cord),rope)
    // The climb back, low to recovery, as a jade cord on the equity edge (grey while not recovered).
    if(e){
      const stop=e.recovered??e.end,path=data.lo.map((v,i)=>i>=e.trough&&i<=stop?v:NaN)
      climb=new Mesh(cord(edgeRuns(path,xAt,v=>yOf(v)),d,d.cord*.9,new Color(e.recovered==null?'#8f9ab0':'#2f8a6e')),rope)
    }
    for(const mesh of [hung,rope3,climb])if(mesh){mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false}
    shown=-1
    stage.add(hung,rope3,...(climb?[climb]:[]))
    grown()
  }
  // The band grows down from the balance in place: no new geometry per frame.
  function grown(){
    if(!hung||shown===grow)return
    shown=grow
    if(climb)climb.visible=grow>.98
    const g=hung.geometry,p=g.getAttribute('position').array,{full,rest}=g.userData
    for(let k=0;k<rest.length;k++)p[k*3+1]=rest[k]+(full[k]-rest[k])*grow
    g.getAttribute('position').needsUpdate=true
  }
  // Static marks: grid lines on the wall, level notches on the post, day
  // notches on the foot and the pale span of the chosen decline's climb.
  function marks(){
    let slot=0
    const put=(x,y,z,hx,hy,hz,c,f=.01)=>block(bits,rough,slot++,{x,y,z,hx,hy,hz,r:c.r,g:c.g,b:c.b},f)
    const ink=paint.cord,half=d.L/2,most=d.compact?4:6
    const ref=anchored(data.floor,data.top,most,data.anchor)
    let g=0
    for(const v of levels(data.floor-ref,data.top-ref,most)){
      const y=yOf(v+ref)
      if(y<bottom()+.02||y>top()-.02)continue
      if(g<12)block(grid,rough,g++,{x:0,y,z:d.wall+.006,hx:half+.04,hy:.007,hz:.005,r:1,g:1,b:1},.004)
      put(-half-.1,y,d.front+.006,.035,.01,.006,ink,.006)
    }
    while(g<12)block(grid,rough,g++,none,0)
    const low=bottom()-d.foot
    for(const tick of data.ticks.slice(0,60)){
      const tall=tick.major?.1:.055
      put(xAt(tick.i),low+.04+tall/2,d.front+.006,.01,tall/2,.006,ink,.006)
    }
    const e=data.episode
    if(e){
      const a=xAt(e.trough),b=xAt(e.end),tint=new Color(e.recovered==null?'#e4e7ee':'#d9ece3')
      put((a+b)/2,(top()+bottom())/2,d.wall+.004,Math.max(.01,(b-a)/2),d.deep/2,.003,tint,.002)
    }
    while(slot<96)block(bits,rough,slot++,none,0)
    for(const geometry of [bits,grid]){geometry.getAttribute('position').needsUpdate=true;geometry.getAttribute('color').needsUpdate=true;geometry.computeBoundingSphere()}
    const at=(mesh,i,y,z)=>{mesh.visible=i!=null;if(i!=null)mesh.position.set(xAt(i),y,z)}
    at(beads[0],data.worst,data.worst!=null?yAt(data.lo,data.worst):0,d.face+.05)
    at(beads[1],e?.recovered??null,e?.recovered!=null?yAt(data.lo,e.recovered):0,d.face+.05)
    at(beads[2],data.flow,data.flow!=null?yAt(data.hi,data.flow):0,d.face+.07)
    axes?.set({
      value:{min:data.floor-ref,max:data.top-ref,most,format:v=>data.format(v+ref),side:'left',
        at:v=>[-half-.17,yOf(v+ref),d.front],stop:v=>[-half-.06,yOf(v+ref),d.front]},
      along:{side:'below',ticks:(d.compact?data.labels.narrow:data.labels.wide).map(t=>({at:[xAt(t.i),low,d.front],text:t.text}))}
    })
  }
  // The chosen snapshot is a full-height cursor with a glazed bead on equity;
  // a hovered one is a fainter cursor.
  const quiet=new Color('#8f9ab0')
  function cursors(){
    const w=stage.atLeast(.007,slide,(top()+bottom())/2,d.face+.04,2)
    const rod=(slot,x,c)=>block(rods,fine,slot,{x,y:(top()+bottom())/2,z:d.face+.045,hx:w,hy:d.deep/2+.03,hz:.012,r:c.r,g:c.g,b:c.b},w*.9)
    if(selected>=0)rod(0,slide,paint.cord);else block(rods,fine,0,none,0)
    if(hovered>=0&&hovered!==selected)rod(1,xAt(hovered),quiet);else block(rods,fine,1,none,0)
    rods.getAttribute('position').needsUpdate=true
    rods.getAttribute('color').needsUpdate=true
    rider.visible=halo.visible=selected>=0
    if(selected>=0){
      const h=data.hi[selected],l=data.lo[selected]
      const y=Number.isFinite(h)&&Number.isFinite(l)?yOf(h+(l-h)*grow):bottom()
      rider.position.set(slide,y,d.face+.08)
      halo.position.set(slide,y,d.face+.08)
    }
  }
  function step(dt){
    let moving=false
    const snap=stage.still
    const reach=(value,target,speed,eps)=>{
      const next=snap?target:ease(value,target,dt,speed,eps)
      if(next!==target)moving=true
      return next
    }
    grow=reach(grow,growGoal,9,1e-3)
    slide=live?slideGoal:reach(slide,slideGoal,24,.0005)
    grown()
    cursors()
    return moving
  }
  // True when a ray meets the front of the set, so a hover names a snapshot only over the model.
  function over(ray){
    const o=ray.origin,v=ray.direction
    if(!data||Math.abs(v.z)<1e-9)return false
    const t=(d.face-o.z)/v.z,x=o.x+v.x*t,y=o.y+v.y*t
    return y>=bottom()-d.foot&&y<=.2&&x>=-d.L/2-.1&&x<=d.L/2+.1
  }
  function hover(i){
    const next=i??-1
    if(next===hovered)return
    hovered=next
    handlers.preview(next<0?null:next)
    stage?.invalidate(false)
  }
  // Where the chips go, in host pixels.
  function place(){
    if(!data||!room)return
    const p=(x,y,z)=>{const q=stage.project(x,y,z,spot);return q?[q[0],q[1]]:null}
    const e=data.episode,cursor=hovered>=0?hovered:live?selected:-1
    if(cursor>=0)handlers.cursor(cursor)
    tags.place(tagItems(targets,data,{
      low:i=>p(xAt(i),yAt(data.lo,i),d.face),
      post:()=>{const a=p(-d.L/2-.06,top(),d.front),b=p(-d.L/2-.06,bottom()-d.foot,d.front);return a&&b?[0,0,a[0],b[1]]:null},
      high:i=>p(xAt(i),yAt(data.hi,i),d.face),
      rim:i=>p(cursor===selected?slide:xAt(i),top()+.05,d.front),
      climb:()=>{const k=Math.round(e.trough+((e.recovered??e.end)-e.trough)*.5);return p(xAt(k),yAt(data.lo,k),d.face)}
    },cursor),room.frame,room.avoid)
  }
  let axes=null
  const home=size=>{
    room=targets.room(size,stage?.exploring)
    const inset=room.inset,free=(size.height-inset.top-inset.bottom)/Math.max(1,size.width-inset.left-inset.right)
    const next=sizes(phone(size),free)
    // The set is rebuilt only for a real change of room, never during the first fit.
    if(next.compact!==d.compact||next.deep!==d.deep){d=next;if(built.length){build();if(data)refresh()}}
    return {azimuth:0,elevation:.04,box:[[-d.L/2-d.post,-d.roof-d.deep-d.foot,d.back],[d.L/2+d.end,0,d.front]],inset:room.inset}
  }
  function start(){
    stage=createStage(host,{
      look,home,
      scrub:{...scrubbing(handlers,()=>data?data.n:1,(i,event)=>hover(i!==null&&over(stage.ray(event))?i:null),()=>{
        if(!data||selected<0)return null
        return p0(slide,yAt(data.lo,selected),d.face)
      }),axis:()=>[[xAt(0),bottom(),d.face],[xAt(data?data.n-1:1),bottom(),d.face]],relay:targets.marks},
      explore:{before:targets.bar,label:'Explore the account in 3D'},
      drawn(){place()},
      lost(){fallback()},
      restored(){if(flat)revive()}
    })
    if(!stage)return false
    axes=stage.axes()
    // Marks take no shadow: the band's shadow over the recovery span would read as data.
    for(const mesh of [bitMesh,rodMesh,gridMesh,rider,halo,...beads]){mesh.castShadow=false;mesh.receiveShadow=mesh===rider||mesh===halo;mesh.frustumCulled=false}
    stage.add(bitMesh,rodMesh,gridMesh,rider,halo,...beads)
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
    for(const old of [hung,rope3,climb])old?.geometry.dispose()
    hung=rope3=climb=null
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
      // The band grows down from the balance on arrival and on a new measure.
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
      }
      stage.invalidate(false)
      stage.synced()
    },
    held(on){if(flat){chart.held(on);return}live=on;stage?.invalidate(false)},
    clear(){if(flat)chart.clear();else hover(null)},
    destroy(){
      chart?.destroy()
      tags.release()
      scrap()
      for(const item of [mass,rope,etch,bits,rods,grid,bead,ring])item.dispose()
      host.classList.remove('vault-live')
    }
  }
  if(!start())fallback()
  return api
}

// data: {n, hi, lo, values, floor, top, anchor, format, ticks, labels, episode, worst, flow, named}
// A flat drawing serves Lite, browsers without WebGL and a lost context.
export function vaultScene(host,lite,targets,handlers){
  if(lite)return flatVault(host,targets,handlers)
  return model(host,targets,handlers)
}
