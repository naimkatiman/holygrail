import { multiple } from './ui.js'
import { Scene, OrthographicCamera, WebGLRenderer, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, DoubleSide, Color, LineBasicMaterial, LineSegments, Vector3 } from '../lib/three.js'

// One renderer for the landscape. Reuse it across workspaces. A new
// assumption set replaces all buffers, including when leaving the lab.
let gpu,blocked=false,dispose=null

export function detachLandscape(){
  dispose?.()
  dispose=null
}

function shade(value,range) {
  const u=Math.sqrt(Math.min(1,Math.abs(value)/range))
  return new Color('#e7dfaf').lerp(new Color(value<0?'#f56c53':'#14caa5'),u)
}

function body(grid){
  const {rows,columns,cells}=grid
  const known=cells.filter(x=>x.n).map(x=>x.avg)
  const min=Math.min(...known,0),max=Math.max(...known,0),span=max-min||1
  const vertices=[], colors=[],edges=[]
  const samples=cells.map(c=>{
    const x=(c.i-3)*1.32, z=(c.j/(rows.length-1)-0.5)*5.5
    const pos=new Vector3(x,c.n ? .26+2.35*(c.avg-min)/span:0,z)
    const floor=new Vector3(x,0,z)
    return { ...c, pos, floor, color:shade(c.avg,Math.max(Math.abs(min),max)||1) }
  })
  // This is an interpolated reference line. Selection still snaps to a
  // measured node and never reports a value from the connecting triangles.
  const crossings=[]
  function zero(a,b,c) {
    const pts=[]
    for(const [m,n] of [[a,b],[b,c],[c,a]]){
      if((m.avg<0)!==(n.avg<0)) pts.push(m.pos.clone().lerp(n.pos,-m.avg/(n.avg-m.avg)))
    }
    if(pts.length===2)crossings.push(pts)
  }
  function triangle(a,b,c) {
    for(const p of [a,b,c]) {
      vertices.push(p.pos.x,p.pos.y,p.pos.z)
      colors.push(p.color.r,p.color.g,p.color.b)
    }
  }
  function side(a,b){
    const aa={pos:a.floor,color:a.color.clone().multiplyScalar(.07)}
    const bb={pos:b.floor,color:b.color.clone().multiplyScalar(.07)}
    const left={pos:a.pos,color:a.color.clone().multiplyScalar(.42)}
    const right={pos:b.pos,color:b.color.clone().multiplyScalar(.42)}
    triangle(aa,bb,left);triangle(left,right,bb)
  }
  function edge(a,b) {
    edges.push(a.pos.x,a.pos.y+.008,a.pos.z,b.pos.x,b.pos.y+.008,b.pos.z)
  }
  for(let j=0;j<rows.length;j++) for(let i=0;i<columns.length;i++){
    const k=j*columns.length+i
    const a=samples[k],b=samples[k+1],c=samples[k+columns.length],d=samples[k+columns.length+1]
    if(!a.n)continue
    if(i<columns.length-1&&b.n) {
      edge(a,b)
      if(j===rows.length-1||!c?.n||!d?.n)side(a,b)
    }
    if(j<rows.length-1&&c.n){
      edge(a,c)
      if(i===0||i===columns.length-1)side(a,c)
    }
    if(i>=columns.length-1||j>=rows.length-1)continue
    if(a.n&&b.n&&c.n&&d.n){triangle(a,b,d);triangle(a,d,c);zero(a,b,d);zero(a,d,c)}
  }
  const shape=new BufferGeometry()
  shape.setAttribute('position',new Float32BufferAttribute(vertices,3))
  shape.setAttribute('color',new Float32BufferAttribute(colors,3))
  const mesh=new Mesh(shape,new MeshBasicMaterial({side:DoubleSide,vertexColors:true}))
  const lines=new BufferGeometry()
  lines.setAttribute('position',new Float32BufferAttribute(edges,3))
  const wire=new LineSegments(lines,new LineBasicMaterial({color:'#17332c',transparent:true,opacity:0.48}))
  const scene=new Scene()
  scene.add(mesh,wire)
  return {scene,samples,mesh,wire,crossings}
}

export function terrain(board,grid,select) {
  detachLandscape()
  if(blocked||grid.cells.some(p=>!p.n))return null
  if(!gpu) {
    const canvas=document.createElement('canvas')
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!gl){blocked=true;return null}
    canvas.setAttribute('aria-hidden','true')
    gpu=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      blocked=true
      const flat=canvas.closest('.terrain')?.querySelector('[data-flat]')
      if(flat instanceof HTMLButtonElement) {
        flat.click()
        canvas.closest('.terrain')?.querySelector('[data-volume]')?.setAttribute('disabled','')
      }
      detachLandscape()
    })
    canvas.addEventListener('webglcontextrestored',()=>{blocked=false})
  }
  const canvas=gpu.domElement, {scene,samples,mesh,wire,crossings}=body(grid)
  board.prepend(canvas)
  const overlay=board.querySelector('.terrain-points')
  const focus=document.createElement('span')
  focus.className='chosen'
  const points=samples.map(()=>{
    const dot=document.createElement('i')
    overlay.append(dot)
    return dot
  })
  const tag=document.createElement('span')
  tag.className='terrain-value'
  overlay.append(focus,tag)
  let selected=0,angle=29,coords=[]
  const place=(node,p)=>{
    node.style.left=p.x+'px'
    node.style.top=p.y+'px'
  }
  function highlight(i){
    selected=i
    if(!coords.length)return
    const p=coords[i],cell=samples[i]
    place(focus,p)
    const delay=cell.delay%60===0?cell.delay/60+' min':cell.delay+' s'
    tag.textContent=cell.cost+' bps · '+delay+' · '+multiple(cell.avg)
    const room=tag.offsetWidth/2+4
    place(tag,{x:Math.max(room,Math.min(board.clientWidth-room,p.x)),y:p.y<40?p.y+29:p.y-27})

  }
  const caption=(text,p)=>{
    const label=document.createElement('span')
    label.className='terrain-label';label.textContent=text
    overlay.append(label);place(label,p)
  }
  function render(){
    const w=board.clientWidth,h=board.clientHeight
    if(!w||!h)return
    const spin=angle*Math.PI/180
    const eye=new Vector3(14*Math.sin(spin),12,14*Math.cos(spin))
    const camera=new OrthographicCamera(-1,1,1,-1,.1,100)
    camera.translateX(eye.x).translateY(eye.y).translateZ(eye.z)
    camera.lookAt(0,1,0)
    camera.updateMatrixWorld()
    Object.assign(camera,{left:-1,right:1,top:1,bottom:-1})
    camera.updateProjectionMatrix()
    const plane=samples.flatMap(s=>[s.pos.clone().project(camera),s.floor.clone().project(camera)])
    const xs=plane.map(v=>v.x),ys=plane.map(v=>v.y)
    const [x0,x1,y0,y1]=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]
    const padX=(x1-x0)*Math.min(.13,34/w), padY=(y1-y0)*.09
    Object.assign(camera,{left:x0-padX,right:x1+padX,top:y1+padY,bottom:y0-padY*2.05})
    camera.updateProjectionMatrix()
    gpu.setPixelRatio(Math.min(devicePixelRatio||1,2))
    gpu.setSize(w,h,false)
    gpu.render(scene,camera)
    const project=p=>{
      const v=p.clone().project(camera)
      return {x:(1+v.x)*w/2,y:(1-v.y)*h/2}
    }
    coords=samples.map(s=>project(s.pos))
    coords.forEach((p,i)=>place(points[i],p))
    overlay.querySelectorAll('.terrain-label').forEach(n=>n.remove())
    caption((grid.axis==='spread'?'Spread ':'Slippage ')+'0–'+grid.columns.at(-1)+' bps →',{x:w*.26,y:h-10})
    caption('← Delay 0–'+(grid.rows.at(-1)%60===0?grid.rows.at(-1)/60+' min':grid.rows.at(-1)+'s'),{x:w*.76,y:h-10})
    const trace=overlay.querySelector('svg')
    if(trace)trace.remove()
    if(crossings.length) {
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
      svg.setAttribute('width',String(w));svg.setAttribute('height',String(h))
      const path=document.createElementNS(svg.namespaceURI,'path')
      const d=crossings.map(line=>line.map((v,i)=>{
        const p=project(v)
        return (i?'L':'M')+p.x+' '+p.y
      }).join('')).join('')
      path.setAttribute('d',d)
      path.setAttribute('stroke','#412416')
      path.setAttribute('stroke-width','2.5')
      path.setAttribute('stroke-linecap','round')
      svg.append(path)
      overlay.prepend(svg)
    }
    highlight(selected)
  }
  function nearest(e) {
    const b=board.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top
    let closest=Infinity,idx=0
    coords.forEach((c,i)=>{const d=Math.hypot(x-c.x,y-c.y);if(d<closest){closest=d;idx=i}})
    if(closest<Math.max(30,b.width*.1))select(idx)
  }
  board.onclick=nearest
  board.onpointermove=e=>{if(e.buttons===1)nearest(e)}
  const resize=new ResizeObserver(render)
  dispose=()=>{
    resize.disconnect()
    board.onclick=board.onpointermove=null
    canvas.remove()
    overlay.replaceChildren()
    mesh.geometry.dispose()
    mesh.material.dispose()
    wire.geometry.dispose()
    wire.material.dispose()
  }
  render()
  resize.observe(board)
  return {highlight,rotate:v=>{angle=v;render()}}
}
