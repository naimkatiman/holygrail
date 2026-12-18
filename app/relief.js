import { Scene, OrthographicCamera, WebGLRenderer, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, DoubleSide, Color } from '../lib/three.js'

// The front edges have the exact same pixel heights as the flat plot. Depth
// describes the extrusion only. The two curves never occupy different scales.
let renderer, drawing, host, disabled=false
let angle=30

function fallback() {
  const parent=host?.closest('.plot-panel')
  host?.classList.remove('depth')
  parent?.classList.add('fallback')
  const button=parent?.querySelector('[data-key="3d"]')
  if(button) {
    button.disabled=true
    button.textContent='3D off'
    button.setAttribute('aria-pressed','false')
    parent.querySelector('[data-key="result"]')?.setAttribute('aria-pressed','true')
  }
  renderer?.domElement.remove()
}

export function releaseRelief() {
  if (drawing) {
    drawing.surface.geometry.dispose()
    drawing.surface.material.dispose()
    drawing.scene.clear()
    drawing=null
  }
  if(renderer) renderer.domElement.remove()
  host?.classList.remove('depth')
  host=null
}

function prepare(el) {
  host=el
  if (disabled) return false
  if (!renderer) {
    const canvas=document.createElement('canvas')
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if (!gl) { disabled=true;return false }
    canvas.setAttribute('aria-hidden','true')
    canvas.className='relief'
    renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      disabled=true
      fallback()
      releaseRelief()
    })
    canvas.addEventListener('webglcontextrestored',()=>{disabled=false})
  }
  el.prepend(renderer.domElement)
  el.classList.add('depth')
  return true
}

function palette(hex) { return new Color(hex) }

// Retain the endpoints and local extremes in display order, including a
// narrow loss between two profits. Full-precision rows still power inspection.
export function reliefSamples(points, pixels) {
  const stride=Math.max(1,Math.ceil(points.length/Math.max(1,Math.floor(pixels/2))))
  const samples=new Set([0])
  for(let start=0;start<points.length;start+=stride) {
    const end=Math.min(points.length,start+stride)
    for(const key of ['net','gross']) {
      let min=start,max=start
      for(let i=start+1;i<end;i++) {
        if(points[i][key]<points[min][key]) min=i
        if(points[i][key]>points[max][key]) max=i
      }
      samples.add(min);samples.add(max)
    }
  }
  samples.add(points.length-1)
  return [...samples].sort((a,b)=>a-b)
}

// The two data edges stay on the same front-plane axes at every angle.
// Orthographic projection of the back edge is y + depth * sin(angle).
// Lower the bevel base by that exact amount to keep the cap at gross R.
export function cutDepth(netY,grossY,depth,angle) {
  const size=Math.min(depth,Math.max(0,grossY-netY)*1.2)
  return { size, inset:size*Math.sin(angle*Math.PI/180) }
}

function reliefGeometry(data,degrees) {
  const {width,height,points,x,y,depth}=data
  const verts=[], colors=[]
  const base=height/2-y(0)
  const indices=reliefSamples(points,width)
  const ink=palette('#122447'),cobalt=palette('#6089ff'),ice=palette('#cfe4ff')
  const scarlet=palette('#ee806e'),blood=palette('#4b2b2b')
  const amber=palette('#ffaa48'),bronze=palette('#ac5717'),sun=palette('#fff2bf')
  const boundaries=new Map()
  for(const i of indices) {
    const net=height/2-y(points[i].net), gross=height/2-y(points[i].gross)
    const {size,inset}=cutDepth(net,gross,depth,degrees)
    const xx=x(i)-width/2
    const rim=f=>[xx,gross-inset,-size*f]
    boundaries.set(i,{net:[xx,net,0],gross:[xx,gross,0],rim,zero:[xx,base,0]})
  }
  function vertex(p,color) { verts.push(...p);colors.push(color.r,color.g,color.b) }
  function face(a,b,c,d,front,back=front) {
    vertex(a,front);vertex(b,front);vertex(c,back)
    vertex(c,back);vertex(d,back);vertex(a,front)
  }
  function line(a,b,w,col) {
    const edge=(p,d)=>[p[0],p[1]+d,0.35]
    face(edge(a,w),edge(b,w),edge(b,-w),edge(a,-w),col)
  }
  for(let j=1;j<indices.length;j++){
    const i=indices[j-1],k=indices[j],a=boundaries.get(i),b=boundaries.get(k)
    const negative=points[k].net<0
    const slope=Math.atan2(b.gross[1]-a.gross[1],b.gross[0]-a.gross[0])
    const light=0.64+0.31*Math.sin(1.18*slope+degrees*Math.PI/140)
    const body=(negative?scarlet:cobalt).clone().multiplyScalar(0.46+light*0.35)
    const fee=amber.clone().lerp(bronze,0.27+0.12*(1-light))
    const below=p=>p.net[1]<base?[p.net[0],Math.min(base,p.gross[1]),-depth-1]:p.net
    const from=below(a), to=below(b)
    face(a.zero,b.zero,to,from,negative?blood:ink,body)
    // Keep the inner bevel continuous so it cannot read as another data edge.
    const faceLight=amber.clone().lerp(sun,.2*light)
    const lit=amber.clone().lerp(sun,.68*light)
    face(a.net,b.net,b.rim(0),a.rim(0),fee,faceLight)
    face(a.rim(0),b.rim(0),b.rim(.91),a.rim(.91),faceLight,lit)
    face(a.rim(.91),b.rim(.91),b.rim(1),a.rim(1),lit,sun)
    line(a.gross,b.gross,0.85,sun)
    line(a.net,b.net,1.25,negative?scarlet:ice)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(verts,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  return geometry
}

export function tilt(degrees) {
  angle=Math.max(0,Math.min(45,degrees))
  if(!drawing||disabled)return
  const {scene,camera,surface,data}=drawing
  if (drawing.angle!==angle) {
    surface.geometry.dispose()
    surface.geometry=reliefGeometry(data,angle)
    drawing.angle=angle
  }
  const radians=angle*Math.PI/180
  surface.rotation.x=radians
  surface.scale.y=1/Math.cos(radians)
  renderer.render(scene,camera)
}

export function showRelief(el,data) {
  try {
    if(!prepare(el)) {fallback();return}
    const {width:w,height:h}=data
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
    renderer.setSize(w,h,false)
    const scene=new Scene(), camera=new OrthographicCamera(-w/2,w/2,h/2,-h/2,0.1,1600)
    camera.translateZ(600)
    const surface=new Mesh(reliefGeometry(data,angle),new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
    scene.add(surface)
    drawing={scene,camera,surface,data,angle}
    tilt(angle)
    const slider=el.closest('.panel').querySelector('[data-tilt]')
    slider.value=angle
    slider.oninput=()=>tilt(Number(slider.value))
  }catch{
    fallback()
    releaseRelief()
  }
}
