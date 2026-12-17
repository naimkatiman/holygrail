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

function reliefGeometry(data) {
  const {width,height,points,x,y,depth}=data
  const verts=[], colors=[]
  const base=height-y(0)
  const indices=reliefSamples(points,width)
  const jade=palette('#32d7ab'),ink=palette('#073e3e'),shadow=palette('#092822')
  const loss=palette('#ee806e'),amber=palette('#ec9847'),bronze=palette('#93521e')
  const mint=palette('#aaffdb'),sun=palette('#ffe9a9'),steel=palette('#275750'),shine=palette('#7fa399')
  function vertex(p,color) {
    verts.push(...p)
    colors.push(color.r,color.g,color.b)
  }
  function face(a,b,c,d,front,back=front) {
    vertex(a,front);vertex(b,front);vertex(c,back)
    vertex(c,back);vertex(d,back);vertex(a,front)
  }
  const spot=(i,key,z=0,offset=0)=>[x(i)-width/2-z*0.43,height-y(points[i][key])-height/2+offset,-z]
  const zero=(i,z=0)=>[x(i)-width/2-z*0.43,base-height/2,-z]
  const rib=width<440?0.28:0.5
  const strip=(a,b,key,w,col)=>{
    const l=spot(a,key,0,w),r=spot(b,key,0,w),l2=spot(a,key,0,-w),r2=spot(b,key,0,-w)
    for(const p of [l,r,l2,r2])p[2]=0.35
    face(l,r,r2,l2,col)
  }
  for(let j=1;j<indices.length;j++){
    const i=indices[j-1],k=indices[j]
    const negative=points[k].net<0
    const polarity=negative?loss:jade
    const slope=Math.atan2(y(points[i].gross)-y(points[k].gross),x(k)-x(i))
    const light=0.68+0.28*Math.sin(1.3*slope+0.44)
    const body=polarity.clone().multiplyScalar(0.48+0.13*(j%2))
    const fee=amber.clone().lerp(bronze,0.28+0.19*(j%2))
    const positiveCost=points[k].gross-points[k].net>1e-9
    const crown=steel.clone().multiplyScalar(light)
    const topTint=shine.clone().multiplyScalar(light)
    // Draw the two cut faces down to zero, with their actual heights unchanged.
    face(zero(i),zero(k),spot(k,'net'),spot(i,'net'),negative?shadow:ink,body)
    if(positiveCost) face(spot(i,'net'),spot(k,'net'),spot(k,'gross'),spot(i,'gross'),fee,amber)
    // Machine the top into a bevel and a satin face.
    const hi=topTint
    const shading=steel.clone().multiplyScalar(0.55*light)
    for(const [a,b,c,d] of [[0,0.045,hi,shading],[0.045,0.37,shading,crown],[0.37,0.41,crown,topTint],[0.41,0.95,shading,crown],[0.95,1,crown,hi]]) {
      face(spot(i,'gross',depth*a),spot(k,'gross',depth*a),spot(k,'gross',depth*b),spot(i,'gross',depth*b),c,d)
    }
    if(x(k)-x(i)>1.65) {
      const front=zero(i)
      const hi=spot(i,'net')
      const right=p=>[p[0]+rib,p[1],0.12]
      face(front,right(front),right(hi),hi,shadow,ink)
    }
    if(j===indices.length-1){
      face(zero(k),zero(k,depth),spot(k,'net',depth),spot(k,'net'),ink,body)
      if(positiveCost) face(spot(k,'net'),spot(k,'net',depth),spot(k,'gross',depth),spot(k,'gross'),bronze,amber)
    }
    strip(i,k,'gross',0.75,positiveCost?sun:mint)
    strip(i,k,'net',1.2,negative?loss:mint)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(verts,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  return geometry
}

export function tilt(degrees) {
  angle=Math.max(0,Math.min(45,degrees))
  if(!drawing||disabled)return
  const {scene,camera,surface}=drawing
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
    const surface=new Mesh(reliefGeometry(data),new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
    scene.add(surface)
    drawing={scene,camera,surface}
    tilt(angle)
    const slider=el.closest('.panel').querySelector('[data-tilt]')
    slider.value=angle
    slider.oninput=()=>tilt(Number(slider.value))
  }catch{
    fallback()
    releaseRelief()
  }
}
