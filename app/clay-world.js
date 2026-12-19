import { cove } from './stage-kit.js'
import { BoxGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, DataTexture, LinearFilter, DoubleSide, Color, Vector3 } from '../lib/three.js'

// The one visual world every view shares: daylight studio, porcelain set,
// matte clay data, one glazed cobalt accent. A view changes its subject,
// never these values.
export const ink={gain:'#4d9c82',loss:'#c98466',deep:'#9c3f30',glaze:'#1a45cc',clay:'#f3f4f7',cord:'#1b2947',ground:'#cbd3e0'}
export const paint=Object.fromEntries(Object.entries(ink).map(([key,value])=>[key,new Color(value)]))
export const phone=size=>size.width<700

// Stage look for createStage(host,{look:{...daylight,...}}).
// One warm key from the front left, high enough that every shadow lands on
// the set; a cool sky fill and a warm floor bounce from the hemisphere; the
// day studio for reflections, swung so its brightest window sits with the
// key. Measured on the journal floor at rest: open floor about 3.2 times
// brighter than the floor in a block's shadow, so shadows stay open and keep
// the sky's blue without going grey.
export const daylight={
  fov:17,softness:7,background:'#f3f5f9',haze:[1.02,1.8],
  sun:'#fff5ea',sunFrom:[-.6,.66,.45],sunPower:5.2,fill:'#b3c9ff',bounce:'#efe3d2',fillPower:.85,environment:.2,
  studio:'day',studioPower:.12,
  panels:[[[-.55,.62,.56],26,18,'#fff8ee',7],[[.8,.25,-.5],6,20,'#d5e4ff',1.6],[[-.3,-.12,.95],16,9,'#ffffff',2.4]]
}

// A fine micro-surface: a world-space bump a few pixels across and a little
// roughness drift, so clay reads as a made thing and fillets catch broken
// highlights. It shows only where its grain spans about 2.5 to 14 pixels:
// finer it would shimmer, coarser it reads as dirt on close cameras.
const GRAIN_VERTEX='#include <project_vertex>\n#ifdef USE_INSTANCING\nvGrain=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvGrain=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif'
const GRAIN_NOISE=`varying vec3 vGrain;
uniform float grainSize,grainDepth,grainDrift;
float grainHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float grainNoise(vec3 x){
  vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(grainHash(i),grainHash(i+vec3(1,0,0)),f.x),mix(grainHash(i+vec3(0,1,0)),grainHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(grainHash(i+vec3(0,0,1)),grainHash(i+vec3(1,0,1)),f.x),mix(grainHash(i+vec3(0,1,1)),grainHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float grainFade(){float r=length(fwidth(vGrain))/grainSize;return smoothstep(.22,.34,r)*(1.-smoothstep(.62,.85,r));}`
const GRAIN_BUMP=`#include <normal_fragment_maps>
{
  float fade=grainFade()*grainDepth;
  if(fade>0.){
    vec3 q=vGrain/grainSize;float n0=grainNoise(q);
    vec3 g=vec3(grainNoise(q+vec3(.5,0,0))-n0,grainNoise(q+vec3(0,.5,0))-n0,grainNoise(q+vec3(0,0,.5))-n0)*2.;
    vec3 v=(viewMatrix*vec4(g,0.)).xyz;
    normal=normalize(normal-(v-normal*dot(v,normal))*fade);
  }
}`
const GRAIN_ROUGH='#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(1.+grainDrift*(grainNoise(vGrain/(grainSize*2.7))-.5)*grainFade()),.04,1.);'
function grain(shader,size,depth,drift){
  shader.uniforms.grainSize={value:size}
  shader.uniforms.grainDepth={value:depth}
  shader.uniforms.grainDrift={value:drift}
  shader.vertexShader='varying vec3 vGrain;\n'+shader.vertexShader.replace('#include <project_vertex>',GRAIN_VERTEX)
  shader.fragmentShader=GRAIN_NOISE+'\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',GRAIN_BUMP).replace('#include <roughnessmap_fragment>',GRAIN_ROUGH)
}
// Matte clay for data. A subclass, so clone() keeps the micro-surface.
export class ClayMaterial extends MeshStandardMaterial{
  onBeforeCompile(shader){grain(shader,.07,.03,.32)}
  customProgramCacheKey(){return 'clay-grain'}
}
// Translucent sheet for thresholds: a tinted film that thickens and glows
// at grazing angles, so its edge and any block passing through it read.
export class SheetMaterial extends MeshPhysicalMaterial{
  onBeforeCompile(shader){
    shader.uniforms.rimColor={value:this.rimColor}
    shader.uniforms.rimStrength={value:this.rimStrength}
    shader.fragmentShader='uniform vec3 rimColor;\nuniform float rimStrength;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      '{float rim=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.5);outgoingLight+=rimColor*rim*rimStrength;diffuseColor.a=mix(diffuseColor.a,1.,rim*.55);}\n#include <opaque_fragment>')
  }
  customProgramCacheKey(){return 'sheet-rim'}
}

// The studio sweep: a light, faintly cool grey, so a lit floor reads as a
// white room and only its falloff and the shadows carry tone.
const STUDIO='#e4e7ee'
let kit=null
// Shared materials. They live for the page, so a view never disposes them.
export function materials(){
  if(kit)return kit
  const sheet=new SheetMaterial({color:'#f2a083',roughness:.12,metalness:0,transparent:true,opacity:.34,depthWrite:false,side:DoubleSide,envMapIntensity:1.6})
  sheet.rimColor=new Color('#ffd9c4')
  sheet.rimStrength=.9
  kit={
    matte:new ClayMaterial({vertexColors:true,roughness:.62,metalness:0}),
    glaze:new MeshPhysicalMaterial({color:paint.glaze,roughness:.16,metalness:0,ior:1.8,clearcoat:1,clearcoatRoughness:.1,envMapIntensity:3.2}),
    // Porcelain for the set: smoother than clay and without grain, with a soft
    // sheen that lifts at grazing angles and a thin satin coat, so the set and
    // the data never read as one material.
    porcelain:new MeshPhysicalMaterial({color:paint.clay,roughness:.56,metalness:0,sheen:.7,sheenRoughness:.42,sheenColor:new Color('#ffffff'),clearcoat:.22,clearcoatRoughness:.4}),
    ground:new MeshStandardMaterial({color:STUDIO,roughness:.92,metalness:0,envMapIntensity:.55}),
    line:new MeshStandardMaterial({color:paint.cord,roughness:.6,metalness:0}),
    sheet,
    rim:new MeshStandardMaterial({color:'#fff2e8',emissive:'#ffb08a',emissiveIntensity:.9,roughness:.3,metalness:0})
  }
  // The studio floor shared by every bed(): a pool of light under the
  // subject that falls away, a little cooler, toward the edges and up the
  // wall; the haze then lifts the far floor into a light horizon.
  kit.bed=new FloorMaterial({color:STUDIO,roughness:.92,metalness:0,envMapIntensity:.55})
  return kit
}

// The pool follows the sphere the view gave stage.cover(), so every subject
// gets light sized to it. Shared values: one stage draws at a time.
const POOL={poolCentre:{value:new Vector3()},poolRadius:{value:12},poolDepth:{value:.5},poolLevel:{value:0}}
export class FloorMaterial extends MeshStandardMaterial{
  onBeforeCompile(shader){
    Object.assign(shader.uniforms,POOL)
    shader.vertexShader='varying vec3 vFloor;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvFloor=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader='varying vec3 vFloor;\nuniform vec3 poolCentre;\nuniform float poolRadius,poolDepth,poolLevel;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n{float far=(length(vFloor.xz-poolCentre.xz)+max(0.,vFloor.y-poolLevel)*.8)/poolRadius;float fall=smoothstep(.45,1.8,far)*poolDepth;diffuseColor.rgb*=1.-fall*vec3(1.12,1.02,.8);}')
  }
  customProgramCacheKey(){return 'floor-pool'}
}
const BED={back:-46,radius:18,front:70,width:300,height:80}

// The seamless studio floor under a subject whose lowest point is level.
// Its pool of light centres on the stage's shadow coverage.
export function bed(level){
  const geometry=cove({level,...BED})
  const mesh=new Mesh(geometry,materials().bed)
  mesh.receiveShadow=true
  mesh.onBeforeRender=(renderer,scene)=>{
    const cover=scene.userData.cover
    if(!cover)return
    POOL.poolCentre.value.set(cover.x,cover.y,cover.z)
    POOL.poolRadius.value=cover.radius*.8
    POOL.poolLevel.value=level+mesh.position.y
  }
  return mesh
}

// Corner template: each vertex knows its corner and its direction on the
// fillet, so a block keeps one true edge radius at any size.
export function corners(segments){
  const box=new BoxGeometry(1,1,1,segments,segments,segments)
  const at=box.getAttribute('position'),half=.5/segments
  const sign=new Float32Array(at.count*3),round=new Float32Array(at.count*3),v=new Vector3()
  for(let i=0;i<at.count;i++){
    v.fromBufferAttribute(at,i)
    sign.set([Math.sign(v.x),Math.sign(v.y),Math.sign(v.z)],i*3)
    v.set(v.x-Math.sign(v.x)*half,v.y-Math.sign(v.y)*half,v.z-Math.sign(v.z)*half).normalize()
    round.set([v.x,v.y,v.z],i*3)
  }
  const index=Array.from(box.getIndex().array)
  box.dispose()
  return {sign,round,index,count:at.count}
}
// One merged geometry holding up to capacity rounded blocks.
export function blocks(template,capacity){
  const geometry=new BufferGeometry()
  const position=new BufferAttribute(new Float32Array(capacity*template.count*3),3)
  const normal=new BufferAttribute(new Float32Array(capacity*template.count*3),3)
  const color=new BufferAttribute(new Float32Array(capacity*template.count*3),3)
  const index=new Uint32Array(capacity*template.index.length)
  for(let b=0;b<capacity;b++){
    normal.array.set(template.round,b*template.count*3)
    for(let k=0;k<template.index.length;k++)index[b*template.index.length+k]=template.index[k]+b*template.count
  }
  position.setUsage(DynamicDrawUsage)
  color.setUsage(DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',color)
  geometry.setIndex(new BufferAttribute(index,1))
  return geometry
}
// Writes block slot as a box centred on (x,y,z) with half sizes (hx,hy,hz).
// tone(k,y) may return a brightness for vertex k; width 0 hides the block.
export function block(geometry,template,slot,b,fillet,tone){
  const position=geometry.getAttribute('position').array,color=geometry.getAttribute('color').array
  const start=slot*template.count*3
  if(b.hx<.001){position.fill(0,start,start+template.count*3);return}
  const r=Math.min(fillet,b.hx*.96,b.hy*.9,b.hz)
  for(let i=0;i<template.count;i++){
    const k=i*3,o=start+k
    const y=b.y+template.sign[k+1]*(b.hy-r)+template.round[k+1]*r
    position[o]=b.x+template.sign[k]*(b.hx-r)+template.round[k]*r
    position[o+1]=y
    position[o+2]=b.z+template.sign[k+2]*(b.hz-r)+template.round[k+2]*r
    const shade=tone?tone(k,y):1
    color[o]=b.r*shade;color[o+1]=b.g*shade;color[o+2]=b.b*shade
  }
}

// Soft shadow and sky occlusion that static boxes throw on a floor curving
// up into a wall. Traced once on the CPU from an area light, so the shadow is
// tight where a box stands and wide and faint far from it, which a shadow map
// with one blur radius cannot do. Lay the returned mesh over the floor and
// switch receiveShadow off on the floor itself.
// boxes: [[x0,y0,z0,x1,y1,z1]], span: [x0,x1], front and back in z, top in y.
export function shade({boxes,sunFrom,spread=.11,level=0,lift=.01,front=8,back=-9,radius=5,top=14,span=[-24,24],size=[224,160],sun=.5,sky=.3,tint=ink.cord}){
  const [w,h]=size,flat=front-(back+radius),arc=Math.PI/2*radius,total=flat+arc+Math.max(0,top-level-radius)
  const at=(s,p,n)=>{
    if(s<flat){p[1]=level;p[2]=front-s;n[1]=1;n[2]=0;return}
    const a=Math.min(Math.PI/2,(s-flat)/radius)
    p[1]=level+radius-Math.cos(a)*radius+Math.max(0,s-flat-arc);p[2]=back+radius-Math.sin(a)*radius;n[1]=Math.cos(a);n[2]=Math.sin(a)
  }
  const light=new Vector3(sunFrom[0],sunFrom[1],sunFrom[2]).normalize()
  const side=new Vector3(0,1,0).cross(light).normalize(),up=new Vector3().crossVectors(light,side)
  const rays=[[0,0],[1,0],[-1,0],[0,1],[0,-1]]
  for(let k=0;k<36;k++){const r=Math.sqrt((k+.5)/36),a=k*2.39996;rays.push([Math.cos(a)*r,Math.sin(a)*r])}
  const beams=rays.map(([a,b])=>new Vector3().copy(light).addScaledVector(side,a*spread).addScaledVector(up,b*spread).normalize())
  const dome=[]
  for(let k=0;k<24;k++){const r=Math.sqrt((k+.5)/24),a=k*2.39996;dome.push([Math.cos(a)*r,Math.sin(a)*r,Math.sqrt(1-r*r)])}
  // Rays test only the boxes that can reach the point: each box keeps one
  // rectangle for its shadow (its footprint swept along the light, open
  // toward the wall the shadow runs into) and one for its sky cover. A point
  // no rectangle holds is open floor and costs nothing.
  const shadowArea=[],skyArea=[],ly=Math.max(.15,light.y)
  for(const b of boxes){
    const tall=Math.max(0,b[4]-level),t=tall/ly,m=spread*t*1.3+.3
    const xs=[b[0],b[3],b[0]-light.x*t,b[3]-light.x*t],zs=[b[2],b[5],b[2]-light.z*t,b[5]-light.z*t]
    shadowArea.push([Math.min(...xs)-m,light.z>0?-Infinity:Math.min(...zs)-m,Math.max(...xs)+m,light.z<0?Infinity:Math.max(...zs)+m,b[4]])
    const r=tall+.5
    skyArea.push([b[0]-r,b[2]-r,b[3]+r,b[5]+r,b[4]+tall])
  }
  const lit=new Int32Array(boxes.length),open=new Int32Array(boxes.length)
  const blocked=(list,count,px,py,pz,dx,dy,dz)=>{
    for(let q=0;q<count;q++){
      const b=boxes[list[q]]
      let t0=1e-4,t1=1e9
      if(dx){const u=(b[0]-px)/dx,v=(b[3]-px)/dx;t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v))}else if(px<b[0]||px>b[3])continue
      if(dy){const u=(b[1]-py)/dy,v=(b[4]-py)/dy;t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v))}else if(py<b[1]||py>b[4])continue
      if(dz){const u=(b[2]-pz)/dz,v=(b[5]-pz)/dz;t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v))}else if(pz<b[2]||pz>b[5])continue
      if(t0<=t1)return true
    }
    return false
  }
  const within=(r,x,y,z)=>x>=r[0]&&x<=r[2]&&z>=r[1]&&z<=r[3]&&y<=r[4]
  const pixels=new Uint8Array(w*h*4).fill(255),p=[0,0,0],n=[0,0,0]
  const point=(i,j)=>[span[0]+(span[1]-span[0])*(i+.5)/w+n[0]*.002,p[1]+n[1]*.002,p[2]+n[2]*.002]
  // Sky cover changes slowly, so it is traced on every other texel each way
  // and filtered up; the shadow keeps full resolution.
  const gw=(w>>1)+1,gh=(h>>1)+1,skyGrid=new Float32Array(gw*gh)
  for(let gj=0;gj<gh;gj++){
    at((Math.min(h-1,gj*2)+.5)/h*total,p,n)
    for(let gi=0;gi<gw;gi++){
      const [px,py,pz]=point(Math.min(w-1,gi*2),0)
      let skies=0
      for(let q=0;q<boxes.length;q++)if(within(skyArea[q],px,py,pz))open[skies++]=q
      if(!skies)continue
      let cover=0
      for(const [a,b,c] of dome)if(blocked(open,skies,px,py,pz,a,b*n[2]+c*n[1],c*n[2]-b*n[1]))cover++
      skyGrid[gj*gw+gi]=cover/dome.length
    }
  }
  for(let j=0;j<h;j++){
    at((j+.5)/h*total,p,n)
    const facing=Math.min(1,Math.max(0,n[1]*light.y+n[2]*light.z)*1.6)
    const gy=Math.min(gh-1.001,j/2),gj=Math.floor(gy),fy=gy-gj
    for(let i=0;i<w;i++){
      const [px,py,pz]=point(i,j)
      let shadows=0,skies=0
      for(let q=0;q<boxes.length;q++){
        if(facing>0&&within(shadowArea[q],px,py,pz))lit[shadows++]=q
        if(!skies&&within(skyArea[q],px,py,pz))skies=1
      }
      if(!shadows&&!skies){pixels[(j*w+i)*4+3]=0;continue}
      let dark=0
      if(shadows){
        for(let k=0;k<5;k++)if(blocked(lit,shadows,px,py,pz,beams[k].x,beams[k].y,beams[k].z))dark++
        if(dark>0&&dark<5){
          dark=0
          for(let k=5;k<beams.length;k++)if(blocked(lit,shadows,px,py,pz,beams[k].x,beams[k].y,beams[k].z))dark++
          dark/=beams.length-5
        }else dark/=5
      }
      let cover=0
      if(skies){
        const gx=Math.min(gw-1.001,i/2),gi=Math.floor(gx),fx=gx-gi,o=gj*gw+gi
        cover=(skyGrid[o]*(1-fx)+skyGrid[o+1]*fx)*(1-fy)+(skyGrid[o+gw]*(1-fx)+skyGrid[o+gw+1]*fx)*fy
      }
      const edge=Math.min(1,Math.min(i,w-1-i,j,h-1-j)/6)
      // No dither here: the picture is dithered once, at output.
      const value=Math.min(1,sun*dark*facing+sky*cover)*edge*255
      pixels[(j*w+i)*4+3]=Math.max(0,Math.min(255,Math.round(value)))
    }
  }
  const map=new DataTexture(pixels,w,h)
  map.magFilter=map.minFilter=LinearFilter
  map.needsUpdate=true
  // Same profile as cove(), so the two surfaces coincide.
  const stops=[0,flat],positions=[],normals=[],uvs=[],index=[]
  for(let k=1;k<=16;k++)stops.push(flat+arc*k/16)
  if(total>flat+arc)stops.push(total)
  stops.forEach((stop,j)=>{
    at(stop,p,n)
    p[1]+=n[1]*lift;p[2]+=n[2]*lift
    positions.push(span[0],p[1],p[2],span[1],p[1],p[2])
    normals.push(0,n[1],n[2],0,n[1],n[2])
    uvs.push(0,stop/total,1,stop/total)
    if(j)index.push(j*2-2,j*2-1,j*2,j*2-1,j*2+1,j*2)
  })
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  geometry.setAttribute('normal',new BufferAttribute(new Float32Array(normals),3))
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uvs),2))
  geometry.setIndex(index)
  const material=new MeshBasicMaterial({color:tint,map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  const mesh=new Mesh(geometry,material)
  mesh.renderOrder=1
  mesh.release=()=>{geometry.dispose();material.dispose();map.dispose()}
  return mesh
}

// A studio floor whose backdrop holds a pool of light: brightest behind the
// subject, a little deeper and cooler toward the corners. pool is [x, height
// on the wall, radius]; depth is how far the corners fall off.
export function backdrop({level=0,back=-9,radius=5,front=70,width=300,height=80,pool=[0,4,16],depth=.2}={}){
  const wide=1024,long=512,pixels=new Uint8Array(wide*long*4),flat=front-back-radius,total=flat+Math.PI/2*radius+height-radius
  const centre=flat+Math.PI/2*radius+Math.max(0,pool[1]-radius)
  for(let j=0;j<long;j++)for(let i=0;i<wide;i++){
    const x=((i+.5)/wide-.5)*width-pool[0],along=(j+.5)/long*total-centre
    const far=Math.hypot(x,along*(along<0?.55:1))/pool[2],t=Math.min(1,Math.max(0,(far-.3)/1.5)),fall=t*t*(3-2*t)*depth
    const o=(j*wide+i)*4
    pixels[o]=Math.round(255*(1-fall*1.1));pixels[o+1]=Math.round(255*(1-fall*1.02));pixels[o+2]=Math.round(255*(1-fall*.86));pixels[o+3]=255
  }
  const map=new DataTexture(pixels,wide,long)
  map.magFilter=map.minFilter=LinearFilter
  map.needsUpdate=true
  const material=materials().ground.clone()
  material.map=map
  const mesh=new Mesh(cove({level,back,radius,front,width,height}),material)
  mesh.release=()=>{material.dispose();map.dispose()}
  return mesh
}

// Grounds a view's static set in one call. boxes are the static solids as
// [[x0,y0,z0,x1,y1,z1]]; the floor sits at their lowest point. Returns
// {floor, shadow, centre, radius, release}: a cove backdrop with a pool of
// light behind the subject, the baked soft shadow and sky occlusion of the
// boxes laid over it (the floor itself takes no shadow-map shadow, so the
// two never double), and the sphere the shadow map should cover. With a
// stage, both meshes are added and the shadow map is fitted at once.
// Cost: one texture of about 36k texels; each texel traces only the boxes
// whose shadow or sky cover can reach it, and sky cover is traced at half
// resolution. Measured in Node (best of 15): 5 ms for a plinth, 12 ms for a
// tall frame, 15 to 19 ms for 20 boxes.
// Call it again only when the static layout changes, after release().
//   const set=ground(stage,{boxes:[[-6,-1,-2,6,0,2]]})
//   ... set.release()
export function ground(stage,{boxes,level,sunFrom,pool,depth=.36,back,tint='#39425c',sun=.42,sky=.5,detail=1}={}){
  if(!boxes?.length)throw Error('ground() needs boxes')
  const low=Math.min(...boxes.map(b=>b[1])),floorAt=level??low
  const x0=Math.min(...boxes.map(b=>b[0])),x1=Math.max(...boxes.map(b=>b[3]))
  const y1=Math.max(...boxes.map(b=>b[4])),z0=Math.min(...boxes.map(b=>b[2])),z1=Math.max(...boxes.map(b=>b[5]))
  const tall=Math.max(.5,y1-floorAt),wide=x1-x0,radius=Math.max(3,Math.min(8,tall*1.2))
  const wall=back??z0-Math.max(4,tall*1.6)
  const light=sunFrom??stage?.light??daylight.sunFrom
  const floor=backdrop({level:floorAt,back:wall,radius,pool:pool??[(x0+x1)/2,tall*.4,Math.max(10,wide*.7)],depth})
  const run=tall*2.6+4
  const size=[Math.round(224*detail),Math.round(160*detail)]
  const shadow=shade({boxes,sunFrom:light,level:floorAt,lift:.012,back:wall,radius,front:z1+run,top:floorAt+tall*2.2+radius,span:[x0-run,x1+run],size,sun,sky,tint})
  const centre=[(x0+x1)/2,(floorAt+y1)/2,(z0+z1)/2],reach=Math.hypot(wide,y1-floorAt,z1-z0)/2+1.2
  floor.receiveShadow=false
  if(stage){stage.add(floor,shadow);stage.cover(centre,reach)}
  return {
    floor,shadow,centre,radius:reach,
    release(){
      if(stage)stage.scene.remove(floor,shadow)
      floor.geometry.dispose();floor.release()
      shadow.geometry.dispose();shadow.release()
    }
  }
}

// Lit rims where blocks pierce a sheet at height y: a thin bright frame
// around each box's footprint, just proud of the sheet on both faces.
// boxes as in ground(); returns a mesh with release().
//   const rims=collars([[0,-1,0,.4,2,.4]],.5)
export function collars(boxes,y,{width=.022,height=.014,material=materials().rim}={}){
  const parts=[]
  for(const b of boxes){
    const [x0,,z0,x1,,z1]=b,cx=(x0+x1)/2,cz=(z0+z1)/2,hx=(x1-x0)/2+width,hz=(z1-z0)/2+width
    for(const [px,pz,sx,sz] of [[cx,z0-width/2,hx*2,width],[cx,z1+width/2,hx*2,width],[x0-width/2,cz,width,hz*2-width*2],[x1+width/2,cz,width,hz*2-width*2]]){
      const piece=new BoxGeometry(sx,height,sz)
      piece.translate(px,y,pz)
      parts.push(piece)
    }
  }
  const geometry=merge(parts)
  const mesh=new Mesh(geometry,material)
  mesh.release=()=>geometry.dispose()
  return mesh
}
function merge(parts){
  let count=0,indices=0
  for(const part of parts){count+=part.getAttribute('position').count;indices+=part.getIndex().count}
  const position=new Float32Array(count*3),normal=new Float32Array(count*3),index=new Uint32Array(indices)
  let v=0,k=0
  for(const part of parts){
    position.set(part.getAttribute('position').array,v*3)
    normal.set(part.getAttribute('normal').array,v*3)
    for(const i of part.getIndex().array)index[k++]=i+v
    v+=part.getAttribute('position').count
    part.dispose()
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(position,3))
  geometry.setAttribute('normal',new BufferAttribute(normal,3))
  geometry.setIndex(new BufferAttribute(index,1))
  return geometry
}
