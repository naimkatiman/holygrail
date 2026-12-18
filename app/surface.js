import { Scene, OrthographicCamera, WebGLRenderer, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, LineSegments, LineBasicMaterial, DoubleSide, Vector3 } from '../lib/three.js'

// The renderer survives size, pair and horizon changes. Its geometry, pointer
// handlers and screen-space annotations belong to just one mounted chart.
let renderer

function device() {
  if (!renderer) {
    const canvas=document.createElement('canvas')
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if (!context) throw Error('WebGL 2 unavailable')
    renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
    canvas.setAttribute('aria-hidden','true')
  }
  return renderer
}

// Shape-preserving cubic interpolation. The mesh passes through each fixing
// and never invents a local extreme between adjacent observations.
function along(row,t) {
  const i=Math.floor(t),u=t-i,b=row[i],c=row[i+1]
  if(c==null||!u)return b
  if(b==null)return null
  const slope=(a,b)=>a*b>0?2*a*b/(a+b):0
  const left=slope(b-(row[i-1]??b),c-b),right=slope(c-b,(row[i+2]??c)-c)
  return b+(c-b)*u*u*(3-2*u)+u*(1-u)*((1-u)*left-u*right)
}

function relief(series) {
  const all=series.flat().filter(Number.isFinite)
  const min=Math.min(0,...all),span=(Math.max(0,...all)-min)||1
  const n=series[0].length-1,m=series.length-1
  const x=t=>9.6*(t/n-.5), y=r=>2.25*((r-min)/span-.5), z=k=>3.6*(.5-k/m)
  const divisions=6,rows=4,positions=[],coords=[],indices=[],active=[]
  let prev=[]
  for(let i=0;i<=n*divisions;i++){
    const t=i/divisions, column=series.map(row=>along(row,t)), next=[]
    for(let j=0;j<=m*rows;j++){
      const k=j/rows, value=along(column,k)
      if(value==null||(!Number.isInteger(k)&&column[Math.ceil(k)]==null))continue
      const a=positions.length/3,b=prev[j],c=prev[j-1],d=next[j-1]
      positions.push(x(t),y(value),z(k))
      coords.push(t,k)
      next[j]=a
      if(k===series.active)active.push(new Vector3(x(t),y(value),z(k)))
      if(c!=null&&d!=null)indices.push(c,d,a)
      if(c!=null&&b!=null)indices.push(c,a,b)
    }
    prev=next
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(coords,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material=new MeshBasicMaterial({side:DoubleSide})
  // Derivative-based antialiasing keeps the wire lines hairline-thin across
  // density, aspect ratio and viewing angle. Values stay on one linear scale.
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`
      varying vec2 grid;
      varying vec3 slope;
      varying float elevation;
      void main() {
        grid = uv;
        slope = normal;
        elevation = position.y / 2.25 + 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`
    shader.fragmentShader=`
      varying vec2 grid;
      varying vec3 slope;
      varying float elevation;
      float wire(float u, float width) {
        float stepSize = max(fwidth(u), 0.0001);
        float px = abs(fract(u + .5) - .5) / stepSize;
        return (1.0 - smoothstep(.0, width, px)) * (1.0-smoothstep(.46,1.2,stepSize));
      }
      void main() {
        vec3 N = normalize(slope);
        float h = clamp(elevation, 0., 1.);
        float light = max(0., dot(N, normalize(vec3(-.55,.72,.45))));
        float edge = 1. - max(0., dot(N, normalize(vec3(-.12,.55,.82))));
        vec3 base = mix(vec3(.055,.04,.20),vec3(.26,.15,.74),smoothstep(.02,.62,h));
        base = mix(base,vec3(.62,.60,1.),smoothstep(.68,1.,h));
        base *= .45 + .67 * light;
        base += vec3(.18,.10,.30)*edge*edge;
        float crest = wire(grid.y*2.,1.1);
        float cross = wire(grid.x,.95);
        vec3 ink = mix(vec3(.42,.29,.99),vec3(.85,.87,1.), h);
        base = mix(base,ink,crest*(.35+.45*h));
        base = mix(base,ink,cross*.25);
        gl_FragColor = vec4(base, 1.);
      }`
  }
  const scene=new Scene()
  scene.add(new Mesh(geometry,material))
  const walls=[],windowUV=[]
  function curtain(i,j) {
    for(const [k,top] of [[i,1],[j,1],[j,0],[i,1],[j,0],[i,0]]) {
      const height=positions[k*3+1]
      walls.push(positions[k*3],top?height:-1.17,positions[k*3+2])
      windowUV.push(coords[k*2]+coords[k*2+1],top)
    }
  }
  for(let i=0,j=-1;i<coords.length/2;i++) {
    if(coords[i*2+1]===0) {
      if(j>=0)curtain(j,i)
      j=i
    }
    if(coords[i*2]===n&&coords[i*2+1]>0)curtain(i-1,i)
  }
  const skirt=new BufferGeometry()
  skirt.setAttribute('position',new Float32BufferAttribute(walls,3))
  skirt.setAttribute('uv',new Float32BufferAttribute(windowUV,2))
  const glass=new MeshBasicMaterial({side:DoubleSide,transparent:true,depthWrite:false})
  glass.onBeforeCompile=shader=>{
    shader.vertexShader=`
      varying vec2 bands;
      void main() {
        bands=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`
    shader.fragmentShader=`
      varying vec2 bands;
      void main() {
        float line=abs(fract(bands.x+.5)-.5);
        float accent=1.-smoothstep(0.,fwidth(bands.x),line);
        vec3 color=mix(vec3(.08,.045,.28),vec3(.32,.15,.93),pow(bands.y,2.));
        gl_FragColor=vec4(color+vec3(.25)*accent,.64*bands.y);
      }`
  }
  const face=new Mesh(skirt,glass)
  face.renderOrder=1
  scene.add(face)
  const floor=[]
  for(let i=0;i<=12;i++)floor.push(x(n*i/12),-1.17,z(0),x(n*i/12),-1.17,z(m))
  for(let i=0;i<=6;i++)floor.push(x(0),-1.17,z(m*i/6),x(n),-1.17,z(m*i/6))
  const plane=new BufferGeometry()
  plane.setAttribute('position',new Float32BufferAttribute(floor,3))
  const ground=new LineBasicMaterial({color:0x898bda,transparent:true,opacity:.2})
  scene.add(new LineSegments(plane,ground))
  return {scene,active,divisions,release(){
    geometry.dispose(); material.dispose(); plane.dispose(); ground.dispose(); skirt.dispose(); glass.dispose()
  }}
}

export function landscape(host,series,onSelect) {
  const gl=device(),canvas=gl.domElement
  const {scene,active,divisions,release}=relief(series)
  const lens=new OrthographicCamera(-1,1,1,-1,.1,80)
  let w,h,yaw=0,pitch=30,selected=series[0].length-1,screen=[]
  const layer=document.createElement('div')
  layer.setAttribute('aria-hidden','true')
  layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden'
  layer.innerHTML=`<svg width="100%" height="100%" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path stroke="#1c2144" opacity=".57" stroke-width="5"/>
    <path stroke="#a4ffef" stroke-width="2.25" style="filter:drop-shadow(0 0 4px #5fdfe3)"/>
  </svg>`
  const probe=document.createElement('div'),dot=document.createElement('div')
  probe.style.cssText='position:absolute;top:0;bottom:0;width:1px;background:repeating-linear-gradient(transparent 0 4px,#cffaffaa 4px 8px)'
  dot.style.cssText='position:absolute;transform:translate(-50%,-50%);width:12px;height:12px;border-radius:50%;border:3px solid #f4ffff;background:#4ce5cf;box-shadow:0 0 0 5px #84f9eb35,0 0 18px 5px #58f5ff88'
  layer.append(probe,dot)
  host.prepend(canvas,layer)
  function point(index) {
    selected=index
    const p=screen[index*divisions]
    if(!p)return
    dot.style.left=probe.style.left=p.x+'px'
    dot.style.top=p.y+'px'
    host.dispatchEvent(new CustomEvent('probe',{detail:{x:p.x,y:p.y}}))
  }
  function draw(){
    w=host.clientWidth;h=host.clientHeight
    if(!w||!h)return
    const a=(yaw-6)*Math.PI/180,b=pitch*Math.PI/180
    lens.position.set(16*Math.sin(a)*Math.cos(b),16*Math.sin(b),16*Math.cos(a)*Math.cos(b))
    lens.lookAt(0,0,0)
    lens.updateMatrixWorld()
    let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
    const v=new Vector3()
    for(const child of scene.children) {
      const pos=child.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(lens.matrixWorldInverse)
        left=Math.min(left,v.x); right=Math.max(right,v.x)
        bottom=Math.min(bottom,v.y); top=Math.max(top,v.y)
      }
    }
    const pad=(right-left)*12/Math.max(1,w-24)
    const slope=(top-bottom)/Math.max(1,h-50)
    lens.left=left-pad;lens.right=right+pad
    lens.top=top+slope*38;lens.bottom=bottom-slope*12
    lens.updateProjectionMatrix()
    gl.setPixelRatio(Math.min(window.devicePixelRatio||1,2))
    gl.setSize(w,h,false)
    gl.render(scene,lens)
    screen=active.map(node=>{
      const p=node.clone().project(lens)
      return {x:(p.x+1)*w/2,y:(1-p.y)*h/2}
    })
    const path=screen.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join('')
    for(const trace of layer.querySelectorAll('path')) trace.setAttribute('d',path)
    point(selected)
  }
  function camera(a,b){
    yaw=Math.max(-35,Math.min(35,a))
    pitch=Math.max(10,Math.min(65,b))
    draw()
  }
  function pick(e){
    if(!screen.length)return
    const x=e.clientX-host.getBoundingClientRect().left
    const t=(x-screen[0].x)/(screen.at(-1).x-screen[0].x)
    onSelect(Math.round(Math.max(0,Math.min(1,t))*(series[0].length-1)))
  }
  function start(e){
    if(!e.isPrimary||e.button!==0||e.target!==host)return
    host.setPointerCapture(e.pointerId)
    pick(e)
  }
  function drag(e){if(host.hasPointerCapture(e.pointerId))pick(e)}
  function lost(e){e.preventDefault();renderer=null;host.dispatchEvent(new Event('flat'))}
  const prevTouch=host.style.touchAction
  host.style.touchAction='pan-y pinch-zoom'
  host.addEventListener('pointerdown',start)
  host.addEventListener('pointermove',drag)
  canvas.addEventListener('webglcontextlost',lost)
  const resize=new ResizeObserver(draw)
  resize.observe(host)
  draw()
  return {point,camera,destroy(){
    resize.disconnect()
    host.style.touchAction=prevTouch
    host.removeEventListener('pointerdown',start)
    host.removeEventListener('pointermove',drag)
    canvas.removeEventListener('webglcontextlost',lost)
    canvas.remove();layer.remove();release()
  }}
}
