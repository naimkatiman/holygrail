import { BufferGeometry, DirectionalLight, Float32BufferAttribute, HemisphereLight, InstancedMesh, Matrix4, MeshStandardMaterial, OrthographicCamera, Scene, Vector3, WebGLRenderer } from '../lib/three.js'
import { ingot } from '../lib/ingot.js'
import { studio } from './studio.js'

let gpu,hidden=false,release

export function clearVault() {
  release?.()
  release=null
}

// All observations use one common zero and one scale. The last physical
// segment is fractional so the height matches the value, even near zero.
export function layers(value,maximum) {
  if(!Number.isFinite(value)||!Number.isFinite(maximum)||value<0||maximum<=0||value>maximum)throw Error('Invalid amount for positive scale.')
  const height=value/maximum*3
  const pieces=[]
  for(let i=0;i<20;i++) {
    const h=Math.min(.15,height-i*.15)
    if(h<=1e-12)break
    pieces.push({start:i*.15,h})
  }
  return pieces
}

export function vaultScene(container,maximum) {
  if(hidden)return null
  if(!gpu) {
    const canvas=document.createElement('canvas')
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!context){hidden=true;return null}
    canvas.setAttribute('aria-hidden','true')
    gpu=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
    gpu.setSize(1100,640,false)
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      hidden=true
      canvas.closest('.vault')?.querySelector('button[data-bars]')?.dispatchEvent(new Event('click'))
      clearVault()
    })
    canvas.addEventListener('webglcontextrestored',()=>{hidden=false})
  }
  const scene=new Scene()
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(ingot,3))
  geometry.computeVertexNormals()
  const metals=['#e6ad51','#61d4b3'].map(color=>{
    const material=new MeshStandardMaterial({color,roughness:.3,metalness:.72})
    const mesh=new InstancedMesh(geometry,material,20)
    mesh.frustumCulled=false
    scene.add(mesh)
    return mesh
  })
  const texture=studio()
  scene.environment=texture
  const key=new DirectionalLight(0xfff2dd,2.7)
  key.translateX(-4).translateY(6).translateZ(3)
  const cool=new DirectionalLight(0xccf5ff,1.5)
  cool.translateX(5).translateY(2).translateZ(1)
  scene.add(key,cool,new HemisphereLight(0xfffbed,0x587980,1.45))
  const camera=new OrthographicCamera(-3.15,3.15,1.85,-1.82,.1,100)
  camera.translateY(4.85).translateZ(10)
  camera.lookAt(0,1.5,0)
  const canvas=gpu.domElement
  container.prepend(canvas)
  const matrix=new Matrix4(), scale=new Matrix4()
  let rotation=.32,last=null
  function show(bal,eq){
    last=[bal,eq]
    for(let i=0;i<2;i++){
      const pieces=layers(i===0?bal:eq,maximum)
      const mesh=metals[i]
      mesh.count=pieces.length
      for (let j=0;j<pieces.length;j++) {
        const {h,start}=pieces[j]
        matrix.makeRotationY(rotation)
        scale.makeScale(1,h,1)
        matrix.multiply(scale)
        matrix.setPosition(i===0?-1.51:1.51,start,0)
        mesh.setMatrixAt(j,matrix)
      }
      mesh.instanceMatrix.needsUpdate=true
    }
    gpu.render(scene,camera)
    const rule=container.querySelector('.delta-rule')
    const p=price=>(1-new Vector3(0,price/maximum*3,0).project(camera).y)*50
    const high=Math.min(p(bal),p(eq)),low=Math.max(p(bal),p(eq))
    rule.style.top=high+'%'
    rule.style.height=(low-high)+'%'
    rule.classList.toggle('above',low>77)
  }
  let drag=null
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag)return
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,start:rotation}
  }
  canvas.onpointermove=e=>{
    if(!last||!drag||drag.id!==e.pointerId)return
    rotation=drag.start+(e.clientX-drag.x)*.014
    show(last[0],last[1])
  }
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>{drag=null}
  release=()=>{
    canvas.onlostpointercapture=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null
    canvas.remove()
    for(const mesh of metals){mesh.dispose();mesh.material.dispose()}
    geometry.dispose();texture.dispose();scene.clear()
  }
  return show
}
