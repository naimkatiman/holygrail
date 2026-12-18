import { Scene, OrthographicCamera, WebGLRenderer, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, DoubleSide, Color } from '../lib/three.js'
import { amount } from './ui.js'

let renderer

function label(v, step) {
  if (!v) return '0'
  const signed = (v > 0 ? '+' : '') + amount(v)
  if (Math.abs(v) >= .01 && signed.length * (step < 66 ? 5.8 : 7.8) <= step - 5) return signed
  if (Math.abs(v) < .01) return v < 0 ? '>−.01' : '<+.01'
  return v.toLocaleString('en-US', { notation:'compact', maximumSignificantDigits:step < 66 ? 2 : 3, signDisplay:'always' })
}

// Project each pillar between its observed endpoint and zero. The back edge
// rises into the height budget so short or negative bars cannot cross zero.
function pillars(values, width, height, zero, scale, selected) {
  const xyz = [], rgb = [], angle = Math.PI / 5, step = width / values.length
  function face(a,b,c,d,low,high=low) {
    for (const [p,col] of [[a,low],[b,low],[c,high],[a,low],[c,high],[d,high]]) {
      xyz.push(p[0],p[1]/Math.cos(angle),p[2])
      rgb.push(col.r,col.g,col.b)
    }
  }
  for (const [i,v] of values.entries()) {
    if (!v) continue
    const base = height/2-zero, size = Math.abs(v)*scale
    const radius = Math.min(44,step*.31), x = step*(i+.5)-width/2
    const lift = Math.min(radius*.42,size*.22), depth = lift/Math.sin(angle)
    const bottom = base+Math.min(0,v*scale), top = bottom+size-lift
    const bevel = Math.min(radius*.09,(top-bottom)*.15)
    const ring = (y,inset) => {
      const r = radius-inset, z = depth/2-inset
      return [[x-r,y,-depth/2+z],[x+r-lift,y,-depth/2+z],[x+r,y,-depth/2-z],[x-r+lift,y,-depth/2-z]]
    }
    const a=ring(bottom,bevel), b=ring(bottom+bevel,0), c=ring(top-bevel,0), d=ring(top,bevel)
    const light = new Color(v > 0 ? '#52e3cd' : '#ff9076')
    const dark = new Color(v > 0 ? '#127583' : '#ad4355')
    const rim = new Color(i===selected ? '#ffd581' : v>0 ? '#a8ffea' : '#ffd1ac')
    const lower = v>0 ? dark : light, upper = v>0 ? light : dark
    for (const j of [0,1]) {
      const shade = j ? .46 : 1
      const lo=lower.clone().multiplyScalar(shade), hi=upper.clone().multiplyScalar(shade)
      face(a[j],a[j+1],b[j+1],b[j],v<0 ? rim : lo,lo)
      face(b[j],b[j+1],c[j+1],c[j],lo,hi)
      face(c[j],c[j+1],d[j+1],d[j],hi,rim)
    }
    face(d[0],d[1],d[2],d[3],rim,upper)
    const edge=(p,w)=>[p[0]+w,p[1],p[2]+.05]
    face(edge(b[0],0),edge(b[0],2),edge(c[0],2),edge(c[0],0),i===selected?rim:light,rim)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
  const mesh=new Mesh(geo,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
  mesh.rotateX(angle)
  return mesh
}

export function reviewScene(host, values, lite, select) {
  let gl, selected=-1, width, height, camera, dead=false
  const scene=new Scene()
  const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg')
  host.style.cssText+=';position:relative;touch-action:pan-y pinch-zoom;user-select:none;cursor:crosshair'
  host.setAttribute('aria-hidden','true')
  overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  host.replaceChildren(overlay)
  const valid=i=>Number.isFinite(values[i])
  const data=values.filter(Number.isFinite)
  const high=Math.max(0,...data),low=Math.min(0,...data)
  function draw() {
    if(dead||!width||!height)return
    const step=width/values.length
    const scale=(height-60)/(high-low||1)
    const zero=high===low?height/2:30+high*scale
    const left=selected*step
    let svg=selected<0?'':'<rect x="'+(left+2)+'" y="1" width="'+(step-4)+'" height="'+(height-2)+'" rx="10" fill="#ffd085" fill-opacity=".075" stroke="#ffd085" stroke-opacity=".5"/>'
    svg+='<path d="M0 '+zero+'H'+width+'" stroke="#acc7ef" opacity=".58"/>'
    values.forEach((v,i)=>{
      const x=step*(i+.5), tip=zero-v*scale, active=i===selected
      if(!gl&&v)svg+='<rect x="'+(x-step*.28)+'" y="'+Math.min(tip,zero)+'" width="'+step*.56+'" height="'+Math.abs(v*scale)+'" fill="'+(v>0?'#42dac3':'#ff967c')+'"/>'
      if(v===0)svg+='<circle cx="'+x+'" cy="'+zero+'" r="4" fill="#102447" stroke="#cadcff" stroke-width="2"/>'
      const str=valid(i)?label(v,step):'–'
      const color=active?'#ffdc96':!valid(i)?'#8fa3c2':'#e6efff'
      const y=tip+(v<0||(!v&&zero<40)?21:-11)
      const size=step<66?11:13
      const fit=str.length*size*.6>step-6?' textLength="'+(step-6)+'" lengthAdjust="spacingAndGlyphs"':''
      svg+='<text text-anchor="middle" x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="600" fill="'+color+'"'+fit+'>'+str+'</text>'
    })
    overlay.innerHTML=svg
    if(!gl)return
    const mesh=pillars(values,width,height,zero,scale,selected)
    scene.add(mesh)
    try{gl.render(scene,camera)}
    catch{fallback()}
    finally{scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}
  }
  function fallback(){
    gl?.domElement.removeEventListener('webglcontextlost',fallback)
    gl?.domElement.remove()
    renderer=gl=null
    draw()
  }
  function resize(){
    width=host.clientWidth
    height=host.clientHeight
    if(gl){
      gl.setPixelRatio(Math.min(2,devicePixelRatio))
      gl.setSize(width,height,false)
      camera=new OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,1200)
      camera.translateZ(500)
    }
    draw()
  }
  if(!lite && data.some(v=>v!==0)){
    if(!renderer){
      const canvas=document.createElement('canvas')
      const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
      if(context){
        canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
        try{renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})}catch{}
      }
    }
    gl=renderer
    if(gl){
      host.append(gl.domElement)
      gl.domElement.addEventListener('webglcontextlost',fallback)
    }
  }
  function point(i){
    if(!dead&&Number.isInteger(i)&&i>=0&&i<values.length&&selected!==i){selected=i;draw()}
  }
  function pick(e){
    const box=host.getBoundingClientRect()
    const i=Math.max(0,Math.min(values.length-1,Math.floor((e.clientX-box.left)/box.width*values.length)))
    if(valid(i)&&i!==selected){point(i);select(i)}
  }
  host.onpointerdown=e=>{if(e.isPrimary&&e.button===0){host.setPointerCapture(e.pointerId);pick(e)}}
  host.onpointermove=e=>{if(host.hasPointerCapture(e.pointerId))pick(e)}
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  resize()
  return {point,destroy(){
    dead=true
    observer.disconnect()
    host.onpointerdown=host.onpointermove=null
    gl?.domElement.removeEventListener('webglcontextlost',fallback)
    gl?.domElement.remove()
    overlay.remove()
  }}
}
