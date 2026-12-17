import { BoxGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, OrthographicCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from '../lib/three.js'

// Sorted in 40 columns of 25 paths. The 3D and flat versions share the
// actual simulated path order, drawdown boundaries and selection.
let gpu,unavailable=false,detach
export function clearField(){
  detach?.()
  detach=null
}

const location=i=>[Math.floor(i/25)-19.5,12-i%25]
const columnHeight=(p,scale)=>.18+p.worst*scale
const colors={okay:'#50daa9',over:'#ff855c',active:'#fff4ae'}

export function riskScene(board,choose) {
  if(unavailable)return null
  if(!gpu){
    const canvas=document.createElement('canvas')
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!gl){unavailable=true;return null}
    gpu=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
    canvas.setAttribute('aria-hidden','true')
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      unavailable=true
      const parent=canvas.closest('#paths')
      const toggle=parent?.querySelector('[data-risk-flat]')
      if(toggle instanceof HTMLButtonElement)toggle.click()
      parent?.querySelector('[data-risk-volume]')?.setAttribute('disabled','')
      clearField()
    })
    canvas.addEventListener('webglcontextrestored',()=>{unavailable=false})
  }
  const canvas=gpu.domElement, scene=new Scene(), ray=new Raycaster()
  const geometry=new BoxGeometry(.85,1,.85)
  const shade=[]
  const norm=geometry.getAttribute('normal')
  for(let i=0;i<norm.count;i++){
    const intensity=norm.getY(i)>.5?1:norm.getZ(i)>.5 ? .46 : .24
    shade.push(intensity,intensity,intensity)
  }
  geometry.setAttribute('color',new Float32BufferAttribute(shade,3))
  const material=new MeshBasicMaterial({vertexColors:true})
  const mesh=new InstancedMesh(geometry,material,1000)
  scene.add(mesh)
  const camera=new OrthographicCamera(-25,25,20,-20,.1,300)
  camera.translateX(-24).translateY(50).translateZ(71)
  camera.lookAt(0,3,0)
  camera.updateMatrixWorld()
  const cursor=document.createElement('i')
  board.append(canvas,cursor)
  let current=null
  const matrix=new Matrix4()
  const color=new Color()
  function paint(paths,threshold,index){
    const w=board.clientWidth,h=board.clientHeight
    const moved=paths!==current?.paths
    current={paths,threshold,index}
    if(!w||!h)return
    const scale=15/Math.max(.2,paths.at(-1).worst)
    for(let i=0;i<paths.length;i++){
      const p=paths[i], height=columnHeight(p,scale), [x,z]=location(i)
      matrix.makeScale(1,height,1)
      matrix.setPosition(x,height/2,z)
      mesh.setMatrixAt(i,matrix)
      const bad=p.worst>=threshold/100
      color.set(i===index?colors.active:bad?colors.over:colors.okay)
      if(i!==index)color.multiplyScalar(.62+.38*(i/1000))
      mesh.setColorAt(i,color)
    }
    mesh.instanceMatrix.needsUpdate=true
    mesh.instanceColor.needsUpdate=true
    if(moved||!mesh.boundingSphere){mesh.computeBoundingBox();mesh.computeBoundingSphere()}
    gpu.setPixelRatio(Math.min(2,devicePixelRatio||1))
    gpu.setSize(w,h,false)
    const extent=columnHeight(paths[paths.length-1],scale)
    const maxY=Math.max(17,extent*.86+11)
    camera.top=maxY
    camera.bottom=-16
    camera.updateProjectionMatrix()
    gpu.render(scene,camera)
    const [x,z]=location(index)
    const v=new Vector3(x,columnHeight(paths[index],scale),z).project(camera)
    cursor.style.left=(v.x+1)*50+'%'
    cursor.style.top=(1-v.y)*50+'%'
  }
  const resize=new ResizeObserver(()=>{if(current)paint(current.paths,current.threshold,current.index)})
  resize.observe(board)
  canvas.onclick=e=>{
    const b=canvas.getBoundingClientRect()
    const pointer=new Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height)
    ray.setFromCamera(pointer,camera)
    const hit=ray.intersectObject(mesh,false)[0]
    if(hit?.instanceId!=null)choose(hit.instanceId)
  }
  detach=()=>{
    resize.disconnect()
    canvas.onclick=null
    canvas.remove()
    cursor.remove()
    mesh.dispose()
    material.dispose()
    geometry.dispose()
    scene.clear()
  }
  return paint
}
