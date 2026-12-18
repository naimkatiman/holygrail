import { BufferGeometry, DirectionalLight, Float32BufferAttribute, HemisphereLight, InstancedMesh, Matrix4, MeshStandardMaterial, OrthographicCamera, Raycaster, Vector2, Scene, WebGLRenderer } from '../lib/three.js'
import { link } from '../lib/link.js'
import { studio } from './studio.js'

let gpu,lost=false,release
export function clearChain() {
  release?.()
  release=null
}

// The three interlocking links represent the three events of one sample.
// The cost exercise has independent observations, drawn separately.
export function chainStage(stage,select) {
  clearChain()
  if(lost)return null
  if(!gpu){
    const canvas=document.createElement('canvas')
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!context)return null
    gpu=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
    gpu.setSize(1120,364,false)
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      lost=true
      clearChain()
    })
    canvas.addEventListener('webglcontextrestored',()=>{lost=false})
  }
  const canvas=gpu.domElement
  const scene=new Scene(),geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(link,3))
  geometry.computeVertexNormals()
  const texture=studio()
  scene.environment=texture
  const key=new DirectionalLight(0xfff4ee,3.5)
  key.translateX(-3).translateY(5).translateZ(5)
  const rim=new DirectionalLight(0xaefaff,2)
  rim.translateX(3).translateY(2).translateZ(-3)
  scene.add(key,rim,new HemisphereLight(0xfff9d9,0x427270,1.6))
  const camera=new OrthographicCamera(-5.08,5.08,1.65,-1.65,.1,100)
  camera.translateZ(12)
  const materials=[0x72dfc8,0xf8bf5d,0xff7757].map(color=>new MeshStandardMaterial({color,metalness:.75,roughness:.24}))
  const meshes=materials.map(material=>{
    const mesh=new InstancedMesh(geometry,material,3)
    mesh.frustumCulled=false
    scene.add(mesh)
    return mesh
  })
  const ray=new Raycaster(),parts=new Map(meshes.map(m=>[m,[]]))
  const matrix=new Matrix4(),turn=new Matrix4(),size=new Matrix4()
  let selected=0,edited=null,archive=true,tilt=0,drag=null
  const render=()=>{
    if(lost||!canvas.isConnected)return
    for(const mesh of meshes)mesh.count=0
    for(let i=0;i<3;i++){
      const mesh=meshes[i===edited?2:i===selected?1:0]
      const factor=archive?1:.72
      const angle=archive?(i===1?-.73:.73):.24
      matrix.makeRotationZ(archive?.09:-.18)
      matrix.multiply(turn.makeRotationX(angle+tilt)).multiply(size.makeScale(factor,factor,factor))
      matrix.setPosition((i-1)*(archive?2.66:3.12),i===selected?.14:0,0)
      parts.get(mesh)[mesh.count]=i
      mesh.setMatrixAt(mesh.count++,matrix)
    }
    for(const mesh of meshes){
      mesh.instanceMatrix.needsUpdate=true
      mesh.computeBoundingSphere()
    }
    gpu.render(scene,camera)
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag)return
    drag={id:e.pointerId,x:e.clientX,start:tilt}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    tilt=Math.max(-.52,Math.min(.52,drag.start+(e.clientX-drag.x)*.01))
    render()
  }
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return
    if(Math.abs(e.clientX-drag.x)<5){
      const rect=canvas.getBoundingClientRect()
      const u=(e.clientX-rect.left)/rect.width
      const v=(e.clientY-rect.top)/rect.height
      ray.setFromCamera(new Vector2(2*u-1,1-2*v),camera)
      const hit=ray.intersectObjects(meshes,false)[0]
      const nearest=Math.max(0,Math.min(2,Math.floor(3*u)))
      select(hit?.instanceId!=null?parts.get(hit.object)[hit.instanceId]:nearest)
    }
    drag=null
  }
  canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null}
  release=()=>{
    canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null
    stage.classList.remove('has-chain')
    canvas.remove()
    geometry.dispose()
    texture.dispose()
    meshes.forEach(m=>m.dispose())
    materials.forEach(m=>m.dispose())
  }
  stage.append(canvas)
  stage.classList.add('has-chain')
  return (index,broken,joined)=>{
    selected=index;edited=broken;archive=joined
    render()
  }
}
