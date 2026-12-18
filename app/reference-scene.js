import { Scene, OrthographicCamera, WebGLRenderer, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, DoubleSide, Color } from '../lib/three.js'

let renderer
// Front faces use the same scale as the flat chart. Only the back edge
// lifts as the viewer changes depth. Time and change never move with it.
export function referenceScene(host,values,lite,select,limit) {
  const svg=host.querySelector('svg'), cursor=host.querySelector('i')
  const scene=new Scene()
  const mat=new MeshBasicMaterial({vertexColors:true,side:DoubleSide})
  let gl,mesh,selected=values.length-1,depth=24,span,step,w,h,zero,scale
  const left=46
  const x=i=>left+(i+.5)*step
  function draw() {
    cursor.style.left=x(selected)+'px'
    host.querySelector('.fx-tag').style.left=Math.min(w-116,Math.max(0,x(selected)-58))+'px'
    if(!gl) {
      for(const node of svg.querySelectorAll('rect'))node.setAttribute('opacity',+node.dataset.index===selected?'1':'.78')
      return
    }
    const positions=[],colors=[],angle=Math.PI*.2
    function quad(a,b,c,d,low,high=low){
      for(const [p,col] of [[a,low],[b,low],[c,high],[c,high],[d,high],[a,low]]){
        positions.push(p[0],p[1]/Math.cos(angle),p[2])
        colors.push(col.r,col.g,col.b)
      }
    }
    values.forEach((value,i)=>{
      const active=i===selected, up=value>=0
      const start=x(i)-w/2-step*.39, end=start+step*.78
      const base=h/2-zero, top=base+value*scale
      const length=depth*(active?1:0.72)
      const slant=Math.min(step*.72,9)*length/34
      const a=[start,base,0],b=[end,base,0],c=[end,top,0],d=[start,top,0]
      const back=p=>[p[0]+slant,p[1],-length]
      const glow=new Color(active?'#ffffff':up?'#7bffe4':'#ffd8ad')
      const tone=new Color(active?'#a9c1ff':up?'#38dcc2':value<=-limit+1e-12?'#ff775b':'#ffc897')
      const foot=new Color(active?'#6285ff':up?'#185c88':'#9f4253')
      quad(a,b,c,d,foot,tone)
      quad(b,back(b),back(c),c,foot.clone().multiplyScalar(.35),tone.clone().multiplyScalar(.58))
      const p=up?d:a,q=up?c:b
      quad(p,q,back(q),back(p),glow,tone)
    })
    if(mesh) {scene.remove(mesh);mesh.geometry.dispose()}
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
    mesh=new Mesh(geometry,mat)
    mesh.rotateX(angle)
    scene.add(mesh)
    const camera=new OrthographicCamera(-w/2,w/2,h/2,-h/2,.1,1600)
    camera.translateZ(600)
    gl.render(scene,camera)
  }
  function flat(){
    gl=null
    host.querySelector('canvas')?.remove()
    host.closest('.fx-board').querySelector('.fx-depth').hidden=true
    layout()
  }
  function lost(e){e.preventDefault();renderer=null;flat()}
  function layout(){
    w=host.clientWidth;h=host.clientHeight
    if(!w||!h)return
    span=w-left-12
    step=span/values.length
    const extreme=Math.max(...values.map(Math.abs))
    const level=Math.max(.001,Math.ceil(extreme*500)/500)
    zero=h/2+5
    scale=(h/2-33)/level
    let grid=''
    for(const factor of [1,.5,0,-.5,-1]){
      const y=zero-factor*scale*level
      grid+=`<path d="M${left} ${y}H${w-4}" stroke="${factor===0?'#7f98bf':'#304a70'}" stroke-dasharray="${factor===0?'none':'3 5'}"/>
      <text x="${left-6}" y="${y+4}" text-anchor="end">${+(level*factor*100).toFixed(2)}%</text>`
    }
    if(level>=limit)grid+='<path d="M'+left+' '+(zero+limit*scale)+'H'+(w-4)+'" stroke="#ffc09e" stroke-dasharray="6 4"/>'
    if(gl){
      gl.setPixelRatio(Math.min(devicePixelRatio,2))
      gl.setSize(w,h,false)
    }else values.forEach((v,i)=>{
      grid+=`<rect data-index="${i}" x="${left+i*step}" width="${step*.8}" y="${zero-Math.max(v,0)*scale}" height="${Math.abs(v)*scale}" fill="${v>=0?'#74f4cd':'#ffab89'}"/>`
    })
    svg.innerHTML=grid
    draw()
  }
  if(!lite){
    try{
      if(!renderer){
        const canvas=document.createElement('canvas')
        const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
        if(context)renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
      }
      gl=renderer
      if(gl){
        gl.domElement.addEventListener('webglcontextlost',lost)
        host.append(gl.domElement)
      }
    }catch{gl=null}
  }
  const control=host.closest('.fx-board').querySelector('.fx-depth')
  control.hidden=!gl
  const knob=control.querySelector('input')
  depth=Number(knob.value)
  knob.oninput=()=>{depth=Number(knob.value);draw()}
  const pick=e=>{
    const i=Math.floor((e.clientX-host.getBoundingClientRect().left-left)/step)
    select(Math.min(values.length-1,Math.max(0,i)))
  }
  host.onpointerdown=e=>{
    if(e.isPrimary){host.setPointerCapture(e.pointerId);pick(e)}
  }
  host.onpointermove=e=>{if(host.hasPointerCapture(e.pointerId))pick(e)}
  const resize=new ResizeObserver(layout)
  resize.observe(host)
  layout()
  return {
    point(i){if(i!==selected){selected=i;draw()}},
    destroy(){
      resize.disconnect()
      knob.oninput=host.onpointerdown=host.onpointermove=null
      if(mesh)mesh.geometry.dispose()
      mat.dispose()
      gl?.domElement.removeEventListener('webglcontextlost',lost)
      gl?.domElement.remove()
    }
  }
}
