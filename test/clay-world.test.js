import test from 'node:test'
import assert from 'node:assert/strict'
import { SheetMaterial, BackdropMaterial, materials, backdrop, shade, ground } from '../app/clay-world.js'

test('a cloned threshold sheet keeps its rim and compiles',()=>{
  const sheet=materials().sheet
  assert.equal(sheet.rimColor.getHexString(),'ffd9c4')
  assert.equal(sheet.rimStrength,.9)
  const copy=sheet.clone()
  assert.ok(copy instanceof SheetMaterial)
  assert.equal(copy.rimColor.getHexString(),'ffd9c4')
  assert.equal(copy.rimStrength,.9)
  // A tint on the copy leaves the shared material alone.
  copy.rimColor='#dbe6ff'
  copy.rimStrength=.4
  assert.equal(sheet.rimColor.getHexString(),'ffd9c4')
  assert.equal(sheet.rimStrength,.9)
  // The compiled program reads live uniforms, never undefined values.
  const shader={uniforms:{},fragmentShader:'void main(){\n#include <opaque_fragment>\n}'}
  copy.onBeforeCompile(shader)
  assert.equal(shader.uniforms.rimColor.value.getHexString(),'dbe6ff')
  assert.equal(shader.uniforms.rimStrength.value,.4)
  copy.rimStrength=.7
  assert.equal(shader.uniforms.rimStrength.value,.7)
  assert.match(shader.fragmentShader,/uniform vec3 rimColor;/)
  // Defaults hold without options, and a bad strength cannot reach the shader.
  const plain=new SheetMaterial()
  assert.equal(plain.rimStrength,.9)
  plain.rimStrength=undefined
  assert.equal(plain.rimStrength,0)
})

test('the backdrop pool is a shader uniform, so it costs no texture',()=>{
  const mesh=backdrop({level:-1,back:-8,radius:3,front:70,width:300,height:80,pool:[2,4,16],depth:.3})
  const {material}=mesh
  assert.ok(material instanceof BackdropMaterial)
  assert.equal(material.map,null)
  const flat=70-(-8)-3,total=flat+Math.PI/2*3+80-3
  assert.deepEqual(material.backSize.value.toArray(),[300,total])
  const pool=material.backPool.value.toArray()
  assert.equal(pool[0],2)
  assert.ok(Math.abs(pool[1]-(flat+Math.PI/2*3+1))<1e-9)
  assert.deepEqual(pool.slice(2),[16,.3])
  const copy=material.clone()
  assert.deepEqual(copy.backPool.value.toArray(),material.backPool.value.toArray())
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <map_fragment>'}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.backPool,material.backPool)
  assert.match(shader.vertexShader,/vBack=uv;/)
  mesh.release()
  mesh.geometry.dispose()
})

// Alpha of the baked shadow at a floor point (x, z), floor only.
function alpha(mesh,{span,front},x,z){
  const map=mesh.material.map,{width,height,data}=map.image
  const i=Math.round((x-span[0])/(span[1]-span[0])*width-.5),j=Math.round((front-z)/1*height/(mesh.total)-.5)
  return data[(Math.max(0,Math.min(height-1,j))*width+Math.max(0,Math.min(width-1,i)))*4+3]
}

test('baked shadow is dense at contact and opens with distance',()=>{
  // A tall post lit from the left: its shadow runs toward +x along the floor.
  const box=[-.5,0,-.5,.5,6,.5],span=[-12,12],front=12,back=-12,radius=2
  const mesh=shade({boxes:[box],sunFrom:[-1,1,0],level:0,front,back,radius,top:8,span,size:[240,200],sun:1,sky:0})
  const flat=front-(back+radius)
  mesh.total=flat+Math.PI/2*radius+Math.max(0,8-radius)
  const at=(x,z)=>alpha(mesh,{span,front},x,z)
  const near=at(.8,0),mid=at(3.5,0),far=at(6.2,0)
  assert.ok(near>200,`contact ${near}`)
  assert.ok(mid<near,`mid ${mid} near ${near}`)
  assert.ok(far<mid,`far ${far} mid ${mid}`)
  // Light side of the post stays open.
  assert.equal(at(-3,0),0)
  // The penumbra is wider far from the caster: count partly shaded texels
  // across the shadow near the post and near its tip.
  const soft=x=>{let n=0;for(let z=-3;z<=3;z+=.05){const a=at(x,z);if(a>20&&a<230)n++}return n}
  assert.ok(soft(5.5)>soft(1),`far penumbra ${soft(5.5)} near ${soft(1)}`)
  mesh.release()
  mesh.geometry.dispose()
})

test('ground follows a key that moves on resize and releases everything',()=>{
  const added=[],removed=[],listeners=new Set()
  const stage={
    light:[-.6,.66,.45],
    add(...items){added.push(...items)},
    cover(){},
    scene:{remove(...items){removed.push(...items)}},
    relit(listener){listeners.add(listener);return ()=>listeners.delete(listener)}
  }
  const set=ground(stage,{boxes:[[-3,-1,-1,3,0,1]]})
  const first=set.shadow
  assert.deepEqual(added,[set.floor,first])
  assert.equal(listeners.size,1)
  for(const listener of listeners)listener([-.3,.9,.3])
  assert.notEqual(set.shadow,first)
  assert.ok(removed.includes(first))
  assert.ok(added.includes(set.shadow))
  set.release()
  assert.equal(listeners.size,0)
  assert.ok(removed.includes(set.floor)&&removed.includes(set.shadow))
  // An explicit sunFrom is fixed: nothing to follow.
  const fixed=ground(stage,{boxes:[[-3,-1,-1,3,0,1]],sunFrom:[-.5,.7,.5]})
  assert.equal(listeners.size,0)
  fixed.release()
})
