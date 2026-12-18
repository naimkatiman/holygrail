import { cove } from './stage-kit.js'
import { BoxGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, DataTexture, LinearFilter, Color, Vector3 } from '../lib/three.js'

// The one visual world every view shares: daylight studio, porcelain set,
// matte clay data, one glazed cobalt accent. A view changes its subject,
// never these values.
export const ink={gain:'#4d9c82',loss:'#c98466',deep:'#9c3f30',glaze:'#1a45cc',clay:'#f3f4f7',cord:'#1b2947',ground:'#cbd3e0'}
export const paint=Object.fromEntries(Object.entries(ink).map(([key,value])=>[key,new Color(value)]))
export const phone=size=>size.width<700

// Stage look for createStage(host,{look:{...daylight,...}}).
export const daylight={
  fov:17,softness:7,background:'#f3f5f9',haze:[1.02,1.8],
  sun:'#fff0dc',sunFrom:[-.6,.66,.45],sunPower:4.2,fill:'#bcd0ff',bounce:'#e8e4dc',fillPower:.55,environment:.3,
  panels:[[[-.55,.62,.56],26,18,'#fff8ee',7],[[.8,.25,-.5],6,20,'#d5e4ff',1.6],[[-.3,-.12,.95],16,9,'#ffffff',2.4]]
}

let kit=null
// Shared materials. They live for the page, so a view never disposes them.
export function materials(){
  if(kit)return kit
  kit={
    matte:new MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:0}),
    glaze:new MeshPhysicalMaterial({color:paint.glaze,roughness:.16,metalness:0,ior:1.8,clearcoat:1,clearcoatRoughness:.1,envMapIntensity:3.2}),
    porcelain:new MeshStandardMaterial({color:paint.clay,roughness:.74,metalness:0}),
    ground:new MeshStandardMaterial({color:paint.ground,roughness:.92,metalness:0,envMapIntensity:.55}),
    line:new MeshStandardMaterial({color:paint.cord,roughness:.6,metalness:0})
  }
  return kit
}

// The seamless studio floor under a subject whose lowest point is level.
export function bed(level){
  const geometry=cove({level,back:-46,radius:18,front:70,width:300,height:80})
  const mesh=new Mesh(geometry,materials().ground)
  mesh.receiveShadow=true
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
  const blocked=(px,py,pz,dx,dy,dz)=>{
    for(const b of boxes){
      let t0=1e-4,t1=1e9
      if(dx){const u=(b[0]-px)/dx,v=(b[3]-px)/dx;t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v))}else if(px<b[0]||px>b[3])continue
      if(dy){const u=(b[1]-py)/dy,v=(b[4]-py)/dy;t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v))}else if(py<b[1]||py>b[4])continue
      if(dz){const u=(b[2]-pz)/dz,v=(b[5]-pz)/dz;t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v))}else if(pz<b[2]||pz>b[5])continue
      if(t0<=t1)return true
    }
    return false
  }
  const pixels=new Uint8Array(w*h*4).fill(255),p=[0,0,0],n=[0,0,0]
  for(let j=0;j<h;j++){
    at((j+.5)/h*total,p,n)
    const facing=Math.min(1,Math.max(0,n[1]*light.y+n[2]*light.z)*1.6)
    for(let i=0;i<w;i++){
      const x=span[0]+(span[1]-span[0])*(i+.5)/w,px=x+n[0]*.002,py=p[1]+n[1]*.002,pz=p[2]+n[2]*.002
      let dark=0
      for(let k=0;k<5;k++)if(blocked(px,py,pz,beams[k].x,beams[k].y,beams[k].z))dark++
      if(dark>0&&dark<5){
        dark=0
        for(let k=5;k<beams.length;k++)if(blocked(px,py,pz,beams[k].x,beams[k].y,beams[k].z))dark++
        dark/=beams.length-5
      }else dark/=5
      let cover=0
      for(const [a,b,c] of dome)if(blocked(px,py,pz,a,b*n[2]+c*n[1],c*n[2]-b*n[1]))cover++
      cover/=dome.length
      const edge=Math.min(1,Math.min(i,w-1-i,j,h-1-j)/6)
      const value=Math.min(1,sun*dark*facing+sky*cover)*edge*255+((i*73856093^j*19349663)>>>0)%997/997-.5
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
