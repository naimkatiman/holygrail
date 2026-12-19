import { Scene, Mesh, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, LineSegments, LineBasicMaterial, DoubleSide, Vector3 } from '../lib/three.js'

// Four lanes correspond to the interval presets in the comparison strip.
const palette=[[.26,.43,1],[.33,.33,1],[.55,.30,1],[.85,.31,.99]]
export function ribbons(series,along,solo=false) {
  const lanes=solo?[series.active]:[0,4,9,19]
  const all=lanes.flatMap(k=>series[k]).filter(Number.isFinite)
  const min=Math.min(0,...all),span=(Math.max(0,...all)-min)||1
  const n=series[0].length-1
  const x=t=>9.6*(t/n-.5), y=r=>2.65*((r-min)/span-.5), z=k=>solo?0:5.95*(.5-lanes.indexOf(k)/3)
  const divisions=8, active=[],scene=new Scene(),depth=solo?.62:.31
  const material=new MeshBasicMaterial({side:DoubleSide,transparent:true,depthWrite:false})
  material.forceSinglePass=true
  material.onBeforeCompile=shader=>{
    shader.uniforms.solo={value:solo}
    shader.vertexShader=`
      attribute vec3 pigment;
      attribute float face;
      varying vec3 tone;
      varying vec2 grid;
      varying float surface;
      varying float elevation;
      void main() {
        grid=uv;
        tone=pigment;
        surface=face;
        elevation=position.y / 2.65 + 0.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`
    shader.fragmentShader=`
      uniform bool solo;
      varying vec3 tone;
      varying vec2 grid;
      varying float surface;
      varying float elevation;
      float line(float x,float width){
        float stepSize=max(fwidth(x),0.0001);
        return 1.-smoothstep(.0,width,abs(x)/stepSize);
      }
      void main() {
        float u=grid.x, v=grid.y;
        float contour=line(v-1.,2.);
        float bar=line(fract(u+.5)-.5,1.);
        float light=smoothstep(.22,.85,elevation);
        vec3 col=tone;
        float alpha;
        if(surface>.5){
          float tilt=atan(dFdx(elevation)*100.);
          float fold=cos(tilt*2.2-.75);
          // A soft overhead reflection across bevel and crest.
          float reflection=pow(.5+.5*cos(tilt*3.1-.82+v*.84),4.);
          float glint=pow(1.-abs(2.*v-1.),3.);
          col*=.37+.39*v+.18*fold;
          col+=vec3(.15,.14,.24)*light;
          col+=vec3(.17,.20,.29)*reflection+glint*.07;
          col=mix(col,vec3(.96,.95,1.),.9*contour+.7*line(v,1.25));
          alpha=.95;
        } else {
          float top=pow(v,3.);
          float edge=pow(v,8.);
          float facet=.5+.5*cos(u*6.2831853+.3);
          col*=.17+.63*top+.23*light;
          col+=vec3(.02,.015,.036)+vec3(.084)*bar+tone*facet*.1;
          col=mix(col,tone+.27,contour*.83);
          alpha=.014+.51*v*v+.29*edge+.077*bar*v;
        }
        if(solo&&surface<.5){
          col=tone*(.61+.41*v)+vec3(.13)*bar;
          alpha=.08+.67*v*v+.13*bar;
        }
        // Leave the selected mint sheet at full contrast. Subdue the
        // other specular rims so intersections never hide the selection.
        if(!solo&&tone.g<.75)alpha*=.81;
        gl_FragColor=vec4(col,alpha);
      }`
  }
  // Draw the separate transparent sheets back to front. Each cap follows
  // the exact same curve as the corresponding cross section and probe.
  for(const [lane,k] of lanes.entries()){
    const row=series[k],color=k===series.active?[.14,.88,.85]:palette[lane]
    const positions=[],coords=[],faces=[],colors=[],indices=[]
    for(const face of [0,1]){
      let prev
      for(let i=0;i<=n*divisions;i++){
        const t=i/divisions,r=along(row,t)
        if(!Number.isFinite(r)){prev=null;continue}
        const a=positions.length/3
        positions.push(x(t),face?y(r):solo?y(0):-1.36,face?z(k)-depth:z(k),x(t),y(r),z(k))
        coords.push(t,0,t,1)
        faces.push(face,face)
        const dye=solo&&r<0?[1,.28,.4]:color
        colors.push(...dye,...dye)
        if(prev!=null)indices.push(prev,prev+1,a+1,prev,a+1,a)
        prev=a
        if(face&&k===series.active)active.push(new Vector3(x(t),y(r),z(k)))
      }
    }
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new Float32BufferAttribute(coords,2))
    geometry.setAttribute('pigment',new Float32BufferAttribute(colors,3))
    geometry.setAttribute('face',new Float32BufferAttribute(faces,1))
    geometry.setIndex(indices)
    const mesh=new Mesh(geometry,material)
    mesh.renderOrder=4-lane
    scene.add(mesh)
  }
  const floor=[]
  if(solo){
    for(let i=0;i<=12;i++)floor.push(x(n*i/12),y(0),.3,x(n*i/12),y(0),-depth)
    floor.push(x(0),y(0),-depth,x(n),y(0),-depth)
  }else for(let i=0;i<=12;i++)floor.push(x(n*i/12),-1.36,z(0),x(n*i/12),-1.36,z(19)-depth)
  if(!solo)for(const k of lanes)floor.push(x(0),-1.36,z(k),x(n),-1.36,z(k))
  const plane=new BufferGeometry()
  plane.setAttribute('position',new Float32BufferAttribute(floor,3))
  const ground=new LineBasicMaterial({color:0x898bda,transparent:true,opacity:.20,depthWrite:false})
  scene.add(new LineSegments(plane,ground))
  const level=(r,t,k=series.active)=>new Vector3(x(t*n),y(r),z(k))
  const slice=index=>series.map((row,k)=>!lanes.includes(k)||row[index]==null?null:new Vector3(x(index),y(row[index]),z(k)))
  return {scene,active,level,slice,min,divisions,release(){
    for(const child of scene.children)child.geometry.dispose()
    material.dispose()
    ground.dispose()
  }}
}
