import { ribbons } from './ribbons.js'
import { Scene, OrthographicCamera, WebGLRenderer, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, LineSegments, LineBasicMaterial, Vector3 } from '../lib/three.js'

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
  const divisions=10,positions=[],coords=[],indices=[],active=[]
  // One sheet per actual horizon. Emit the farthest one first, so that
  // overlapping ridges retain depth as the camera turns.
  for(let k=m;k>=0;k--){
    let previous
    for(let i=0;i<=n*divisions;i++){
      const t=i/divisions, value=along(series[k],t)
      if(value==null){previous=null;continue}
      const a=positions.length/3, height=y(value)
      positions.push(x(t),height,z(k),x(t),-1.17,z(k))
      coords.push(k,height,k,height)
      if(k===series.active)active.push(new Vector3(x(t),height,z(k)))
      if(previous!=null)indices.push(previous,previous+1,a,a,previous+1,a+1)
      previous=a
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(coords,2))
  geometry.setIndex(indices)
  const material=new MeshBasicMaterial({transparent:true,depthWrite:false})
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`
      varying vec4 sheet;
      void main() {
        sheet = vec4(uv.x, uv.y, uv.y-position.y,position.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`
    shader.uniforms.focus={value:series.active}
    shader.fragmentShader=`
      varying vec4 sheet;
      uniform float focus;
      void main() {
        float k = sheet.x;
        float h = sheet.y / 2.25 + .5;
        float drop = sheet.z;
        float back = k / 19.;
        float dx = dFdx(sheet.y) / max(.00001, dFdx(sheet.w));
        float lit = .5 + .5 * dx * inversesqrt(1. + dx*dx);
        float glass = pow(lit,3.);
        float px = drop / max(.0001,length(vec2(dFdx(drop),dFdy(drop))));
        float rim = 1.-smoothstep(.3,2.6,px);
        float bright = 1.-step(.5,mod(19.-k+.1,3.));
        float glow = exp(-drop*9.);
        vec3 body = mix(vec3(.19,.12,.78),vec3(.47,.26,.96),smoothstep(.2,.85,h));
        vec3 gleam = mix(vec3(.42,.4,1.),vec3(.49,.84,1.),smoothstep(.54,1.,h));
        vec3 base = mix(vec3(.032,.026,.13), body * (.73+.6*lit), exp(-drop*3.2));
        base += gleam*glass*.46*exp(-drop*3.);
        base += vec3(.03,.075,.13)*lit;
        vec3 line = mix(vec3(.51,.51,1.),vec3(.91,.95,1.),smoothstep(.42,1.,h)*.8+glass*.2);
        base = mix(base,line,rim);
        float alpha = (.48+.48*glow+.04*lit)*exp(-drop*1.9);
        alpha = mix(alpha,1.,rim);
        alpha *= (.26+.74*bright) * (1.-.08*back);
        if (abs(k-focus)<.5) {
          base = mix(vec3(.06,.08,.34),vec3(.09,.88,.83),exp(-drop*4.));
          alpha = .68*exp(-drop*4.);
        }
        gl_FragColor = vec4(base, alpha);
      }`
  }
  const scene=new Scene()
  const sheets=new Mesh(geometry,material)
  sheets.renderOrder=1
  scene.add(sheets)
  const floor=[]
  for(let i=0;i<=12;i++)floor.push(x(n*i/12),-1.17,z(0),x(n*i/12),-1.17,z(m))
  for(let i=0;i<=6;i++)floor.push(x(0),-1.17,z(m*i/6),x(n),-1.17,z(m*i/6))
  const plane=new BufferGeometry()
  plane.setAttribute('position',new Float32BufferAttribute(floor,3))
  const ground=new LineBasicMaterial({color:0x898bda,transparent:true,opacity:.115})
  scene.add(new LineSegments(plane,ground))
  const level=(r,t)=>new Vector3(x(t*n),y(r),z(series.active))
  const slice=index=>series.map((row,k)=>row[index]==null?null:new Vector3(x(index),y(row[index]),z(k)))
  return {scene,active,level,slice,min,divisions,release(){
    geometry.dispose(); material.dispose(); plane.dispose(); ground.dispose()
  }}
}

export function landscape(host,series,all=false,solo=false,{yaw=16,pitch=30,enter=false}={}) {
  const gl=device(),canvas=gl.domElement
  const {scene,active,level,slice,min,divisions,release}=all?relief(series):ribbons(series,along,solo)
  const lanes=[0,4,9,19]
  const tone=k=>k===series.active?'#a4ffef':['#87caff','#9e9bff','#cba4ff','#ff9ace'][lanes.indexOf(k)]
  const lens=new OrthographicCamera(-1,1,1,-1,.1,80)
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const pivot=level(0,0).z
  let depth=enter&&!solo&&pitch!==0&&!motion.matches ? .52 : 1
  let w,h,selected=series[0].length-1,screen=[]
  const layer=document.createElement('div')
  layer.setAttribute('aria-hidden','true')
  layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden'
  layer.innerHTML=`<svg width="100%" height="100%" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <g class="fx-section"></g><g class="fx-levels"></g><g class="fx-overlays"></g><g class="fx-ends"></g>
    <path stroke="#1c2144" opacity=".57" stroke-width="5"/>
    <path stroke="#a4ffef" stroke-width="2.5" style="filter:drop-shadow(0 0 4px #5fdfe3)"/>
    <g class="fx-crossings"></g>
    <g class="fx-highlight"><path stroke="#111127" stroke-width="6"/><path stroke-width="2.5"/></g>
    <g class="fx-changes"></g>
    <g class="fx-slice">
      <polyline stroke="#e4ddff" opacity=".8" stroke-width="1.5"/>
      ${[1,5,10,20].map(n=>'<circle data-step="'+n+'" r="3.25" stroke="#191729" stroke-width="1.5" fill="#e5dcff"/>').join('')}
    </g>
  </svg>`
  if(solo){
    const edge=layer.querySelector('svg>path:nth-of-type(2)')
    edge.setAttribute('stroke','#fff6fe')
    edge.setAttribute('stroke-width','2')
    edge.style.filter='none'
  }
  const probe=document.createElement('div'),dot=document.createElement('div')
  probe.style.cssText='position:absolute;top:0;bottom:0;width:1px;background:repeating-linear-gradient(transparent 0 4px,#cffaffaa 4px 8px)'
  dot.style.cssText='position:absolute;transform:translate(-50%,-50%);width:12px;height:12px;border-radius:50%;border:3px solid #f4ffff;background:#4ce5cf;box-shadow:0 0 0 5px #84f9eb35,0 0 18px 5px #58f5ff88'
  const axis=layer.querySelector('.fx-levels')
  const profile=layer.querySelector('.fx-slice polyline')
  const stops=layer.querySelectorAll('.fx-slice circle')
  const changes=layer.querySelector('.fx-changes')
  const section=layer.querySelector('.fx-section')
  const delta=document.createElement('div')
  delta.style.cssText='position:absolute;transform:translateX(-50%);width:2px;border-radius:2px'
  let zero,targets=[],axisHits=[]
  layer.append(probe,delta,dot)
  host.prepend(canvas,layer)
  function point(index) {
    selected=index
    const p=screen[index*divisions]
    if(!p)return
    // The four lanes are separate comparisons, not one continuous curve.
    const lanesVisible=!all&&!solo
    const marks=lanesVisible||Math.abs(yaw)>=3
    profile.parentElement.style.display=marks?'':'none'
    profile.style.display=lanesVisible?'none':''
    const nodes=slice(index).map(node=>node&&project(node))
    profile.setAttribute('points',nodes.filter(Boolean).map(node=>node.x+','+node.y).join(' '))
    targets=[]
    const stems=[],origins=[]
    for(const stop of stops){
      const step=Number(stop.dataset.step)-1
      const node=nodes[step]
      stop.style.display=node&&step!==series.active?'':'none'
      if(!node)continue
      if(marks&&step!==series.active)targets.push({...node,step:step+1})
      const sign=series[step][index]<0?'#ff929c':series[step][index]>0?'#7ff8d7':'#ebeaf6'
      if(lanesVisible&&pitch>4){
        const origin=project(level(0,index/(series[0].length-1),step))
        origins.push(origin.x+','+origin.y)
        const d='M'+node.x+' '+node.y+'V'+origin.y
        stems.push(`<path d="${d}" stroke="#141427" stroke-width="5" opacity=".8"/>
          <path d="${d}" stroke="${sign}" stroke-width="2.5"/>
          <path d="M${node.x-5} ${origin.y}h10" stroke="#18182b" stroke-width="4"/>
          <path d="M${node.x-5} ${origin.y}h10" stroke="${sign}" stroke-width="2"/>`)
      }
      stop.setAttribute('cx',node.x)
      stop.setAttribute('cy',node.y)
      stop.setAttribute('fill',sign)
      stop.setAttribute('r',lanesVisible?4:3.25)
    }
    // The sloped section joins the same end date on the four planes.
    const cut=lanesVisible&&pitch>=15
    probe.hidden=cut
    if(cut){
      const baseline=k=>project(level(0,index/(series[0].length-1),k))
      const a=baseline(19),b=baseline(0)
      const front=project(level(min,index/(series[0].length-1),0))
      const back=project(level(min,index/(series[0].length-1),19))
      const trace='M'+a.x+' 30V'+a.y+'L'+b.x+' '+b.y+'V'+front.y
      section.innerHTML=`<path d="M${a.x} ${a.y}L${b.x} ${b.y}V${front.y}L${back.x} ${back.y}Z" fill="#b5caff" opacity=".105"/>
        <path d="${trace}" stroke="#e2e9ff" opacity=".35" stroke-width="4"/>
        <path d="${trace}" stroke="#f7ffff" opacity=".82" stroke-width="1"/>`
    }else section.replaceChildren()
    if(!cut&&origins.length>1)stems.unshift(`<polyline points="${origins.join(' ')}" stroke="#d7e6ff" stroke-width="1.3" stroke-dasharray="2 3" opacity=".75"/>`)
    changes.innerHTML=stems.join('')
    labelReturns(nodes,index)
    dot.style.left=probe.style.left=p.x+'px'
    dot.style.top=p.y+'px'
    const loss=series[series.active][index]<0
    const baseline=zero[0].y+(zero[1].y-zero[0].y)*index/(series[0].length-1)
    delta.style.left=p.x+'px'
    delta.style.top=Math.min(p.y,baseline)+'px'
    delta.style.height=Math.abs(p.y-baseline)+'px'
    delta.style.background=dot.style.background=loss?'#ff8d91':'#4ce5cf'
    dot.style.boxShadow=loss?'0 0 0 5px #ff8d9135,0 0 18px 5px #ff667688':'0 0 0 5px #84f9eb35,0 0 18px 5px #58f5ff88'
    host.dispatchEvent(new CustomEvent('probe',{detail:{x:p.x,y:p.y,width:w}}))
  }
  function project(node){
    const p=node.clone().applyMatrix4(scene.matrix).project(lens)
    return {x:(p.x+1)*w/2,y:(1-p.y)*h/2}
  }
  function scale(){
    // The tick marks live in the active horizon's plane, so rotating the
    // camera cannot move the break-even line independently of the data.
    const line=r=>[project(level(r,0)),project(level(r,1))]
    zero=line(0)
    const gap=zero[0].y-line(.01)[0].y
    const size=w<440?11:12
    const spacing=size+5
    const risk=series.limit>0&&series.limit<=-min+1e-12 ? series.limit*100 : 0
    const nice=[.1,.2,.25,.5,1,1.5,2,2.5,3,4,5,6,8,10,15,20,25,40,50,75,100]
    const shared=solo||pitch===0
    const step=nice.find(n=>n*gap>=Math.max(spacing,h*(shared ? .128 : .075)))||100
    const labels=[],guides=[]
    function tick(value,type='scale'){
      const [a,b]=line(value/100)
      const heavy=type==='zero',fg=heavy?'#f4f4ff':value>0?'#94ebd5':'#ffabad'
      if((heavy||type==='risk')&&Math.min(a.y,b.y)<h-2&&Math.max(a.y,b.y)>32){
        const path='M'+a.x+' '+a.y+'L'+b.x+' '+b.y
        const dashes=heavy?'6 5':'3 5'
        guides.push(`<path d="${path}" stroke-dasharray="${dashes}" stroke="#0d1024" stroke-opacity=".7" stroke-width="3"/>
          <path d="${path}" stroke-dasharray="${dashes}" stroke="${fg}" stroke-opacity="${heavy ? .9 : .78}" stroke-width="${heavy?1.4:1}"/>`)
      }
      if(railLabels&&(heavy||Math.abs(value*gap)<22)||a.y<30||a.y>h)return
      if(shared&&type==='scale'){
        if(a.y<38||a.y>h-11)return
        guides.push(`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="#ccc7ff" opacity=".15" stroke-width="1" stroke-dasharray="2 5"/>`)
      }
      // A foreshortened axis can bring the threshold almost onto zero.
      // Keep the leader anchored to the real value and fan the labels out.
      const pos=zero[0].y-Math.sign(value)*Math.max(spacing,Math.abs(value*gap))
      const y=Math.min(h-8,Math.max(36,pos))
      if(!heavy&&Math.abs(y-zero[0].y)<spacing-2)return
      const label=(value>0?'+':value<0?'−':'')+Math.abs(value)+'%'
      labels.push(`<path d="M${a.x-8} ${y}L${a.x} ${a.y}" stroke="${fg}" opacity=".8"/>
        <text x="${a.x-10}" y="${y+size*.35}" text-anchor="end" stroke="#10111c" stroke-width="4"
          style="paint-order:stroke;fill:${fg};font:${heavy?700:560} ${size}px system-ui">${label}</text>`)
    }
    // A lane's height only has meaning relative to its own origin.
    axisHits=[]
    const spacingY=w<=510&&!all&&!solo&&pitch>=30
      ? Math.abs(project(level(0,0,0)).y-project(level(0,0,19)).y)/3 : 0
    const railLabels=spacingY>=21
    const slim=spacingY<34
    if(!all&&!solo&&pitch>4){
      // Break-even belongs to the same depth plane as its ribbon.
      for(const k of lanes){
        if(k===series.active&&!railLabels)continue
        const start=series[k].findIndex(Number.isFinite)
        if(start<0)continue
        const a=project(level(0,start/(series[k].length-1),k))
        const b=project(level(0,1,k))
        if(railLabels){
          axisHits.push({k,y:a.y})
          const y=a.y+3.5
          const box=slim?20:32
          labels.push(`<rect x="1" y="${a.y-box/2}" width="46" height="${box}" rx="8" fill="${tone(k)}" fill-opacity="${k===series.active ? .13 : .042}"/>
            <path d="M47 ${a.y}H${a.x}" stroke="${tone(k)}" opacity=".55" stroke-dasharray="1 3"/>
            <text x="${slim?21:42}" y="${slim?y:y-6}" text-anchor="end" style="fill:${tone(k)};font:700 11px system-ui">${k+1}${slim?'':' int.'}</text>
            <text x="42" y="${slim?y:y+6}" text-anchor="end" style="fill:#cfcedf;font:500 10px system-ui">0%</text>`)
          if(k===series.active)continue
        }
        guides.push(`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${tone(k)}" opacity=".74"  stroke-width="1.15" stroke-dasharray="3 5"/>`)
      }
    }
    tick(0,'zero')
    if(shared){
      for(let i=-8;i<=8;i++){
        if(i===0||risk&&Math.abs(i*step+risk)*gap<spacing)continue
        tick(Number((i*step).toFixed(2)))
      }
      if(risk)tick(-risk,'risk')
    }else{
      if(!railLabels)tick(step)
      if(risk)tick(-risk,'risk')
      else if(!railLabels)tick(-step)
    }
    axis.innerHTML=guides.join('')+labels.join('')
  }
  // Project the same samples used by the ribbon geometry. Hit testing
  // interpolates the crest, then snaps back to an actual observation.
  const traces=new Map()
  const glow=layer.querySelector('.fx-highlight')
  const ends=layer.querySelector('.fx-ends')
  const format=new Intl.NumberFormat('en-US',{style:'percent',signDisplay:'exceptZero',minimumFractionDigits:2,maximumFractionDigits:2})
  let highlighted,endsAt=[],badge=0

  // Keep the readings attached to a single date as the camera or
  // selection moves. A rising or falling stem starts at its own zero.
  function labelReturns(nodes,index){
    if(!badge)return
    const marks=lanes.filter(k=>nodes[k]).map(k=>({k,...nodes[k]})).sort((a,b)=>a.y-b.y)
    const narrow=w<500
    const gap=Math.min(narrow&&h>=350?35:narrow?23:26,(h-36)/4)
    let edge=35-gap/2
    for(const mark of marks)edge=mark.s=Math.max(edge+gap,mark.y)
    edge=h+gap/2-2
    for(const mark of marks.reverse())edge=mark.s=Math.min(edge-gap,mark.s)
    endsAt=marks
    // Reserve a column beyond the last vertex. The plot stays available
    // to hit-test even when inspecting dates in the middle of the sample.
    const x=w-badge-1
    ends.innerHTML=marks.map(mark=>{
      mark.left=x
      const {k,y,s}=mark
      const v=series[k][index],value=format.format(v)
      const fg=tone(k),color=v<0?'#ffa3a9':v>0?'#75efd3':'#efeff6'
      const fs=narrow&&h>=350?11:narrow||h<150?10:12
      const line=gap-4
      const elbow=Math.max(mark.x+5,x-(narrow?9:16))
      const start=mark.x+4
      const lead=x-start>105?'.30':'.64'
      return `<path d="M${start} ${y}H${elbow}L${x} ${s}" stroke="${fg}" opacity="${lead}"/>
        <rect x="${x}" y="${s-line/2}" width="${badge}" height="${line}" rx="6" fill="#151522" fill-opacity=".94" stroke="${fg}" stroke-opacity="${k===series.active ? .92 : .36}"/>
        <text x="${x+(narrow?4:6)}" y="${s+fs*.34}" style="fill:${fg};font:700 ${fs}px system-ui">${k+1}</text>
        <text x="${x+badge-(narrow?4:6)}" y="${s+fs*.34}" text-anchor="end" style="fill:${color};font:600 ${fs}px system-ui">${value}</text>`
    }).join('')
  }
  function highlight(step){
    if(step===highlighted)return
    highlighted=step
    const data=traces.get(step-1)
    const on=data&&step-1!==series.active
    glow.style.display=on?'':'none'
    host.classList.toggle('fx-tracing',!!on)
    if(!on)return
    const d=data.path
    for(const path of glow.children)path.setAttribute('d',d)
    glow.lastElementChild.setAttribute('stroke',tone(step-1))
  }
  function projectRibbons(){
    traces.clear()
    if(all||solo)return
    const n=series[0].length-1
    for(const k of lanes){
      const vertices=[]
      let path=''
      for(let j=0;j<=n*divisions;j++){
        const value=along(series[k],j/divisions)
        if(value==null)continue
        const p=project(level(value,j/(n*divisions),k))
        vertices[j]=p
        path+=(path?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1)
      }
      traces.set(k,{path,vertices})
    }
    const overlays=layer.querySelector('.fx-overlays')
    // At eye level the glass faces overlap. Trace every edge with its
    // own pigment so the shared scale stays legible through the depth.
    const patterns={0:'none',4:'3 3',9:'8 4',19:'none'}
    overlays.innerHTML=pitch>=10?'':lanes.filter(k=>k!==series.active).map(k=>
      `<g opacity="${.92*(1-pitch/10)}">
        <path d="${traces.get(k).path}" stroke="#111324" stroke-width="3.5" opacity=".85"/>
        <path d="${traces.get(k).path}" stroke="${tone(k)}" stroke-dasharray="${patterns[k]}" stroke-width="1.65"/>
      </g>`
    ).join('')
    const current=highlighted
    highlighted=null
    highlight(current)
  }
  function nearRibbon(x,y,touch){
    if(all||solo)return
    // Both edges are shortcuts to the same observation, including
    // while pinned. Pick the nearest label where touch areas intersect.
    const closest=(items,coord,radius)=>{
      let best
      for(const item of items){
        const distance=Math.abs(coord(item)-y)
        if(distance<radius){best=item;radius=distance}
      }
      return best
    }
    const label=x<49?closest(axisHits,m=>m.y,touch?22:16):
      x>=w-badge-1?closest(endsAt,m=>m.s,touch?22:14):null
    if(label){
      const at=traces.get(label.k).vertices[selected*divisions]
      if(at)return {...at,index:selected,step:label.k+1}
      return {index:selected,...screen[selected*divisions]}
    }
    let nearest,radius=touch?12:8
    for(const [k,{vertices}] of traces){
      const end=vertices.length-1
      const dx=vertices[end].x-vertices[end-1].x
      const t=end-(vertices[end].x-x)/dx
      const i=Math.floor(t),a=vertices[i],b=vertices[i+1]||a
      if(!a)continue
      const distance=Math.abs(y-(a.y+(b.y-a.y)*(t-i)))
      if(distance>=radius)continue
      radius=distance
      const index=Math.round(t/divisions)
      nearest={index,...vertices[index*divisions],step:k===series.active?undefined:k+1}
    }
    return nearest
  }
  // With this lens, horizontal position depends on x and z and height
  // depends on y and z. Two corners per z-plane therefore give the same
  // projected bounds as traversing every vertex on every camera movement.
  function frameCorners(){
    const planes=new Map()
    for(const child of scene.children){
      const pos=child.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        let bounds=planes.get(z)
        if(!bounds){
          bounds=[new Vector3(x,y,z),new Vector3(x,y,z)]
          planes.set(z,bounds)
        }
        const [lo,hi]=bounds
        lo.x=Math.min(lo.x,x);lo.y=Math.min(lo.y,y)
        hi.x=Math.max(hi.x,x);hi.y=Math.max(hi.y,y)
      }
    }
    return [...planes.values()].flat()
  }
  const corners=frameCorners()
  const handheld=matchMedia('(max-width: 530px), (max-height: 530px) and (pointer: coarse)')
  let settle
  function paint(pixels){
    if(gl.getPixelRatio()!==pixels)gl.setPixelRatio(pixels)
    if(canvas.width!==Math.floor(w*pixels)||canvas.height!==Math.floor(h*pixels))gl.setSize(w,h,false)
    gl.render(scene,lens)
  }
  function draw(moving=false){
    if(!w||!h)return
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180
    // Oblique orthographic projection keeps time horizontal and equal
    // distances within every holding period, even during a camera turn.
    scene.matrixAutoUpdate=false
    scene.matrix.makeShear(0,0,0,0,-Math.tan(a),0)
    scene.matrixWorldNeedsUpdate=true
    lens.position.set(0,16*Math.sin(b),16*Math.cos(b))
    lens.lookAt(0,0,0)
    lens.updateMatrixWorld()
    let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
    const v=new Vector3()
    for(const corner of corners){
      v.copy(corner).applyMatrix4(scene.matrix).applyMatrix4(lens.matrixWorldInverse)
      left=Math.min(left,v.x);right=Math.max(right,v.x)
      bottom=Math.min(bottom,v.y);top=Math.max(top,v.y)
    }
    for(const t of [0,1]){
      const p=level(0,t).applyMatrix4(scene.matrix).applyMatrix4(lens.matrixWorldInverse)
      top=Math.max(top,p.y);bottom=Math.min(bottom,p.y)
    }
    const margin=w<440?50:54
    badge=!all&&!solo&&(w>=500||host.closest('#fx-theatre'))?(w<500?(h>=350?73:66):83):0
    const gutter=badge?badge+(w<500?11:17):12
    const pad=(right-left)/Math.max(1,w-margin-gutter)
    const slope=(top-bottom)/Math.max(1,h-50)
    lens.left=left-pad*margin;lens.right=right+pad*gutter
    lens.top=top+slope*38;lens.bottom=bottom-slope*12
    // Preserve room for the two adjacent labels when the axis starts
    // near a corner of the plot at a steep viewing angle.
    const origin=level(0,0).applyMatrix4(scene.matrix).applyMatrix4(lens.matrixWorldInverse)
    lens.top=Math.max(lens.top,origin.y+(origin.y-lens.bottom)*54/(h-54))
    lens.bottom=Math.min(lens.bottom,origin.y-(lens.top-origin.y)*26/(h-26))
    lens.updateProjectionMatrix()
    // Frame the full model first. Open the depth around the active plane,
    // leaving the selected line, date, percentage scale and pin stationary.
    if(depth<1){
      const shift=pivot*(1-depth)
      scene.matrix.scale({x:1,y:1,z:depth}).setPosition(-Math.tan(a)*shift,0,shift)
    }
    const pixels=Math.min(window.devicePixelRatio||1,2)
    // Only the glass changes resolution. Labels and the selected
    // curve stay in CSS pixels at native screen density throughout.
    clearTimeout(settle)
    if(moving&&handheld.matches&&pixels>1){
      paint(1)
      settle=setTimeout(()=>paint(pixels),220)
    }else paint(pixels)
    screen=active.map(project)
    const axisRow=host.parentElement.querySelector('.fx-axis')
    axisRow.style.setProperty('--first',screen[0].x+'px')
    axisRow.style.setProperty('--last',screen.at(-1).x+'px')
    projectRibbons()
    endsAt=[]
    scale()
    const path=screen.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join('')
    for(const trace of layer.querySelectorAll('svg > path')) trace.setAttribute('d',path)
    // Mark only observed breaches. Interpolated samples are for the curve.
    layer.querySelector('.fx-crossings').innerHTML=series[series.active].map((r,i)=>{
      if(r>-series.limit+1e-12)return ''
      const {x,y}=screen[i*divisions]
      return '<circle cx="'+x+'" cy="'+y+'" r="'+(w<440?1.85:2.85)+'" fill="#ff8d91" stroke="#321e32" stroke-width="1"/>'
    }).join('')
    point(selected)
    host.dispatchEvent(new Event('chartlayout'))
  }
  let frame=0
  function camera(a,b,animate=false){
    cancelAnimationFrame(frame)
    const x=Math.max(-35,Math.min(35,a)),y=!all&&!solo&&x===0&&b===0?0:Math.max(10,Math.min(65,b))
    if(!animate||motion.matches){
      yaw=x;pitch=y;depth=1;draw(!animate)
      return
    }
    const ready=performance.now(),fromX=yaw,fromY=pitch,fromDepth=depth
    let start=fromDepth<1?null:ready
    const duration=fromDepth<1 ? 420 : 390
    function step(now){
      // Avoid drawing the first pose twice or skipping the depth reveal
      // while the GPU compiles shaders on the first visit.
      if(now<=ready&&!motion.matches){frame=requestAnimationFrame(step);return}
      start??=Math.max(ready,now-32)
      const t=motion.matches?1:Math.min(1,(now-start)/duration)
      depth=1-(1-fromDepth)*(1-t)**3
      const ease=t*t*(3-2*t)
      yaw=fromX+(x-fromX)*ease
      pitch=fromY+(y-fromY)*ease
      draw(t<1)
      frame=t<1?requestAnimationFrame(step):0
    }
    frame=requestAnimationFrame(step)
  }
  function inspect(e,markers=true){
    if(!screen.length)return
    const bounds=host.getBoundingClientRect()
    const x=e.clientX-bounds.left,y=e.clientY-bounds.top
    if(markers&&targets.length){
      let radius=e.pointerType==='touch'?18:11,nearest
      for(const target of targets){
        const distance=Math.hypot(target.x-x,target.y-y)
        if(distance<radius){nearest=target;radius=distance}
      }
      if(nearest)return {...nearest,index:selected}
    }
    if(markers){
      const ribbon=nearRibbon(x,y,e.pointerType==='touch')
      if(ribbon)return ribbon
    }
    const t=(x-screen[0].x)/(screen.at(-1).x-screen[0].x)
    const index=Math.round(Math.max(0,Math.min(1,t))*(series[0].length-1))
    return {index,...screen[index*divisions]}
  }
  function lost(e){e.preventDefault();renderer=null;host.dispatchEvent(new Event('flat'))}
  canvas.addEventListener('webglcontextlost',lost)
  function measure(){
    const width=host.clientWidth,height=host.clientHeight
    if(width===w&&height===h)return
    w=width;h=height
    draw()
  }
  const resize=new ResizeObserver(measure)
  resize.observe(host)
  measure()
  if(depth<1)camera(yaw,pitch,true)
  return {point,camera,inspect,highlight,coordinate:index=>screen[index*divisions],destroy(){
    cancelAnimationFrame(frame)
    clearTimeout(settle)
    host.classList.remove('fx-tracing')
    resize.disconnect()
    canvas.removeEventListener('webglcontextlost',lost)
    canvas.remove();layer.remove();release()
  }}
}
