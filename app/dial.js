import { BufferGeometry, CanvasTexture, DirectionalLight, EquirectangularReflectionMapping, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from '../lib/three.js'
import { dialMaterials, dialMeshes } from '../lib/dial-model.js'

let device
let disabled=false

export function dialValue(x,y) {
  if (Math.hypot(x,y)<0.12) return null
  const radians=Math.atan2(x,-y)
  return Math.round(200*Math.max(0,Math.min(1,0.5+radians/(1.5*Math.PI))))/10
}

function studio() {
  const stage=document.createElement('canvas')
  stage.width=512;stage.height=256
  const c=stage.getContext('2d')
  c.fillStyle='#202630'
  c.fillRect(0,0,512,256)
  for(const [x,y,w,h,color] of [[0,0,512,80,'#bbb8ad'],[0,202,512,54,'#3c4751'],[85,46,43,115,'#fffbe7'],[181,80,88,30,'#fff3cd'],[246,60,21,102,'#fffbda'],[299,117,28,81,'#dec9a7'],[369,73,39,120,'#ffebb3'],[420,87,43,83,'#fffdfa']]){
    c.fillStyle=String(color)
    c.fillRect(+x,+y,+w,+h)
  }
  const env=new CanvasTexture(stage)
  env.mapping=EquirectangularReflectionMapping
  env.colorSpace=SRGBColorSpace
  return env
}

function finishMesh(item,g,m) {
  if(item.name==='rotor_face') {
    const plate=document.createElement('canvas')
    plate.width=plate.height=512
    const brush=plate.getContext('2d')
    const lacquer=brush.createRadialGradient(162,85,0,253,251,265)
    lacquer.addColorStop(0,'#285254')
    lacquer.addColorStop(0.46,'#143739')
    lacquer.addColorStop(0.92,'#051719')
    lacquer.addColorStop(1,'#020909')
    brush.fillStyle=lacquer
    brush.fillRect(0,0,512,512)
    for(let r=49;r<254;r+=3) {
      brush.lineWidth=0.52
      brush.strokeStyle='rgba(103,169,162,0.16)'
      brush.beginPath()
      brush.arc(256,256,r,0,Math.PI*2)
      brush.stroke()
    }
    const uv=[]
    for(let i=0;i<item.position.length;i+=3)uv.push(0.5+item.position[i]/1.108,0.5+item.position[i+1]/1.108)
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    m.map=new CanvasTexture(plate)
    m.map.colorSpace=SRGBColorSpace
    m.color.setHex(0xffffff)
    m.metalness=0.05
    m.roughness=0.42
    m.envMapIntensity=0.17
  }
  if(['bright','brass','ochre','slate'].includes(item.material)) {
    const tint=[]
    for (let i=0;i<item.position.length;i+=3) {
      const a=Math.atan2(item.position[i+1],item.position[i])
      const edge=0.7*Math.cos(a-0.3)**10+0.43*Math.cos(a+1.31)**6
      const f=0.32+edge
      tint.push(f,f*(0.79+0.3*edge),f*(0.55+0.72*edge))
    }
    g.setAttribute('color',new Float32BufferAttribute(tint,3))
    m.vertexColors=true
  }
  return new Mesh(g,m)
}

function createDevice() {
  const canvas=document.createElement('canvas')
  canvas.className='brass'
  canvas.setAttribute('aria-hidden','true')
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if(!gl) return null
  const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.setSize(300,300,false)
  const scene=new Scene(),world=new Group(),rotor=new Group()
  world.rotateX(-0.285)
  world.translateY(-0.034)
  world.add(rotor)
  scene.add(world)
  for(const item of dialMeshes) {
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(item.position,3))
    g.setIndex(item.index)
    g.computeVertexNormals()
    const m=new MeshStandardMaterial(dialMaterials[item.material])
    const mesh=finishMesh(item,g,m)
    const group=item.rotates?rotor:world
    group.add(mesh)
  }
  const key=new DirectionalLight(0xfff1d4,2.15)
  key.translateX(-3.3).translateY(3.8).translateZ(3.2)
  const edge=new DirectionalLight(0xd7f2ff,1.9)
  edge.translateX(3.8).translateY(-1.8).translateZ(1.1)
  scene.add(new HemisphereLight(0xfffef6,0x78848c,1.18),key,edge)
  scene.environment=studio()
  const camera=new OrthographicCamera(-1.08,1.08,1.08,-1.08,0.1,16)
  camera.translateZ(4)
  const draw=value=>{
    rotor.setRotationFromAxisAngle(new Vector3(0,0,1),(0.5-value/20)*1.5*Math.PI)
    renderer.render(scene,camera)
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    disabled=true
    canvas.parentElement?.classList.remove('has-knob')
    canvas.remove()
  })
  canvas.addEventListener('webglcontextrestored',()=>{disabled=false})
  return {canvas,draw}
}

export function connectDial() {
  if(device) {
    const {canvas}=device
    canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=null
    canvas.onpointercancel=canvas.onlostpointercapture=null
    canvas.remove()
  }
  const input=document.querySelector('#ctrl-spread')
  if(!(input instanceof HTMLInputElement)||disabled) return
  const slot=input.closest('.slider')
  try {
    device??=createDevice()
    if(!device){disabled=true;return}
    const {canvas,draw}=device
    const align=()=>draw(+input.value)
    let id=null, initial=0
    const turn=event=>{
      const bounds=canvas.getBoundingClientRect()
      const value=dialValue(2*(event.clientX-bounds.left)/bounds.width-1,
        2*(event.clientY-bounds.top)/bounds.height-1)
      if(value==null || +input.value===value) return
      if(event.type==='pointermove' && Math.abs(value-Number(input.value))>15) return
      input.value=String(value)
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    canvas.onpointerdown=e=>{
      if (id!=null||e.button!==0) return
      initial=+input.value
      id=e.pointerId
      canvas.setPointerCapture(id)
      turn(e)
    }
    canvas.onpointermove=e=>{if(e.pointerId===id)turn(e)}
    const end=e=>{
      if(e.pointerId!==id)return
      id=null
      if(e.type==='pointercancel') input.value=String(initial)
      input.dispatchEvent(new Event('change',{bubbles:true}))
    }
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end
    input.addEventListener('input',align)
    const hint=document.querySelector('.compare-net.idle span')
    if(hint) hint.textContent='Turn the dial or drag the slider'
    slot.classList.add('has-knob')
    slot.prepend(canvas)
    align()
  } catch {
    disabled=true
    slot.classList.remove('has-knob')
    device?.canvas.remove()
  }
}
