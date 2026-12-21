import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer } from '../lib/three.js'

let screen, active, disabled=false
const unit=Math.PI*2/7
const pitch=0.32

// Angular sector is weekday, distance from the hub is local opening time.
export function segment(index){
  const rad=58+index%6*18
  const middle=Math.floor(index/6)*unit
  return {inner:rad+1.65,outer:rad+16.35,start:middle-unit/2+.016,end:middle+unit/2-.016}
}

export function tileTint(item,scale){
  if(!item.items.length)return '#254740'
  if(!item.net)return '#b6c8bb'
  const color=new Color(item.net>0?'#288c75':'#a94842')
  const amount=Math.sqrt(Math.abs(item.net)/scale)
  return '#'+color.lerp(new Color(item.net>0?'#71f0c0':'#ff9776'),amount).getHexString()
}

export function ringPosition(index,radius){
  const angle=index/6*unit
  return [Math.sin(angle)*radius+200,190-Math.cos(angle)*radius*Math.cos(pitch)]
}

function ringTile(index,color,raised) {
  const {inner,outer,start,end}=segment(index)
  const z=raised?20:5
  const top=new Color(color)
  const vertices=[],colors=[]
  const point=(angle,r,h)=>[Math.sin(angle)*r,Math.cos(angle)*r,h]
  function panel(a,b,c,d,brightness){
    for(const p of [a,b,c,c,d,a]) {
      vertices.push(...p)
      colors.push(top.r*brightness,top.g*brightness,top.b*brightness)
    }
  }
  const n=20
  for(let i=0;i<n;i++) {
    const a=start+(end-start)*i/n, b=start+(end-start)*(i+1)/n
    const lo=point(a,inner,z),hi=point(a,outer,z)
    const nextLo=point(b,inner,z),nextHi=point(b,outer,z)
    panel(lo,hi,nextHi,nextLo,0.86+0.14*Math.cos(a+0.4))
    panel(hi,nextHi,point(b,outer,0),point(a,outer,0),0.4)
    panel(lo,nextLo,point(b,inner,0),point(a,inner,0),0.36)
    if(i===0)panel(lo,hi,point(a,outer,0),point(a,inner,0),0.31)
    if(i===n-1)panel(nextLo,nextHi,point(b,outer,0),point(b,inner,0),0.31)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  return g
}

export function clearWeek(){
  if(!active)return
  active.material.dispose()
  for(const mesh of active.scene.children)mesh.geometry.dispose()
  active.scene.clear()
  screen.domElement.remove()
  active=null
}

export function renderWeek(host,week,index,scale) {
  clearWeek()
  if(disabled)return
  try{
    if(!screen) {
      const canvas=document.createElement('canvas')
      const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
      if(!gl) {disabled=true;return}
      canvas.setAttribute('aria-hidden','true')
      screen=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
      screen.setSize(800,760,false)
      canvas.addEventListener('webglcontextlost',e=>{
        e.preventDefault()
        disabled=true
        canvas.closest('.week-face')?.classList.remove('lit')
        clearWeek()
      })
      canvas.addEventListener('webglcontextrestored',()=>{disabled=false})
    }
    const scene=new Scene()
    const material=new MeshBasicMaterial({vertexColors:true,side:DoubleSide})
    active={scene,material}
    for(const cell of week.groups){
      const geometry=ringTile(cell.index,tileTint(cell,scale),cell.index===index)
      const mesh=new Mesh(geometry,material)
      mesh.rotateX(-pitch)
      scene.add(mesh)
    }
    const camera=new OrthographicCamera(-200,200,190,-190,1,900)
    camera.translateZ(480)
    host.prepend(screen.domElement)
    screen.render(scene,camera)
    host.classList.add('lit')
  }catch{
    host.classList.remove('lit')
    clearWeek()
  }
}
