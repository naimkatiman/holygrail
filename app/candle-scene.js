import { BoxGeometry, DirectionalLight, HemisphereLight, InstancedMesh, Matrix4, MeshStandardMaterial, OrthographicCamera, Scene, WebGLRenderer } from '../lib/three.js'

let renderer,dispose,lost=false

export function clearCandles() {
  dispose?.()
  dispose=null
}

// Keep price and time in the SVG's screen coordinates. Turning a body around
// its vertical axis reveals the side faces without moving either endpoint.
function bodies(el,values) {
  if(lost)return null
  if(!renderer){
    const canvas=document.createElement('canvas')
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!context)return null
    canvas.setAttribute('aria-hidden','true')
    canvas.className='desk-depth'
    renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      lost=true
      canvas.closest('.practice-desk')?.querySelector('[data-paper]')?.dispatchEvent(new Event('click'))
      clearCandles()
    })
    canvas.addEventListener('webglcontextrestored',()=>{lost=false})
  }
  const {points,width,height,x,y,unit}=values
  const canvas=renderer.domElement
  renderer.setSize(width*2,height*2,false)
  const scene=new Scene()
  const camera=new OrthographicCamera(0,width,height,0,.1,200)
  camera.translateZ(100)
  const key=new DirectionalLight(0xfff8db,3.35)
  key.translateX(-4).translateY(5).translateZ(5)
  const rim=new DirectionalLight(0xa9cbff,.52)
  rim.translateX(5).translateY(1).translateZ(1)
  scene.add(key,rim,new HemisphereLight(0xffffff,0xe2f8f1,2.35))
  const shape=new BoxGeometry(1,1,1)
  const sets=['#58e6bf','#ff805c','#fff0a3'].map(color=>{
    const mesh=new InstancedMesh(shape,new MeshStandardMaterial({color,roughness:.45,metalness:.1}),points.length)
    mesh.frustumCulled=false
    scene.add(mesh)
    return mesh
  })
  const turn=new Matrix4(),scale=new Matrix4()
  let active=null
  function draw(index){
    if(index===active)return
    active=index
    const w=Math.min(unit*.65,36)
    for(const mesh of sets)mesh.count=0
    points.forEach((p,i)=>{
      const open=y(p.o),close=y(p.c)
      const mesh=sets[i===index?2:p.c>=p.o?0:1]
      const h=Math.max(1,Math.abs(open-close))
      turn.makeRotationY(i===index?.79:.48)
      scale.makeScale(w*.89,h,w*.63)
      turn.multiply(scale)
      turn.setPosition(x(i),height-(open+close)/2,0)
      mesh.setMatrixAt(mesh.count++,turn)
    })
    for(const mesh of sets)mesh.instanceMatrix.needsUpdate=true
    renderer.render(scene,camera)
  }
  dispose=()=>{
    shape.dispose()
    for(const mesh of sets){mesh.dispose();mesh.material.dispose()}
    canvas.remove()
    el.classList.remove('lit')
  }
  draw(-1)
  el.append(canvas)
  return draw
}

export function candleScene(el,values,ctx){
  const root=el.closest('.practice-desk')
  if(!root)return
  const button=root.querySelector('[data-depth]'),flat=root.querySelector('[data-paper]')
  let turn
  try{if(!ctx.lite)turn=bodies(el,values)}catch{clearCandles()}
  const apply=()=>{
    button.disabled=!turn||lost
    const lit=Boolean(turn&&!lost&&!ctx.flatPractice)
    el.classList.toggle('lit',lit)
    button.setAttribute('aria-pressed',String(lit))
    flat.setAttribute('aria-pressed',String(!lit))
    if(button.disabled)button.textContent='3D off'
  }
  button.onclick=()=>{ctx.flatPractice=false;apply()}
  flat.onclick=()=>{ctx.flatPractice=true;apply()}
  apply()
  return index=>{
    if(turn && !ctx.flatPractice && !lost)turn(index)
  }
}
