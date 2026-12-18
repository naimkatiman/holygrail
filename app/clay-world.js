import { cove } from './stage-kit.js'
import { BoxGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, Color, Vector3 } from '../lib/three.js'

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
