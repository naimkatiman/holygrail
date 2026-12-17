import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const output=fileURLToPath(new URL('../dist/instrument/',import.meta.url))
const generated=fileURLToPath(new URL('../lib/dial-model.js',import.meta.url))
mkdirSync(output,{recursive:true})
copyFileSync(new URL('../models/dial.sculta',import.meta.url),new URL('../dist/instrument/dial.sculta',import.meta.url))
process.chdir(output)
const cli = process.argv.slice(2).find(s=>s!=='--check') || process.env.SCULTA_CLI
if (!cli) throw Error('Set SCULTA_CLI to the path of sculta-3d/bin/sculta.mjs')
const sculta = args => execFileSync(process.execPath, [cli, ...args], { encoding:'utf8', maxBuffer: 3000000 })
const version = sculta(['--version']).trim()
assert.match(version, /0\.4\.7/)
const args = ['eval','--strict','--scene','--json','--out','dial.glb','--out','dial.obj',
  '--render','studio-top.png','--view','top','--size','640','dial.sculta']
const report = JSON.parse(sculta(args))
assert.equal(report.ok,true)
assert.equal(report.boolean_approximate,false)
assert.deepEqual(report.warnings,[])
for (const [name,p] of Object.entries(report.parts)) {
  assert.equal(p.watertight, true, name)
  assert.equal(p.consistent_winding, true, name)
  for (const key of ['boundary_edges','non_manifold_edges','non_manifold_verts','degenerate_faces','nan_verts']) {
    assert.equal(p[key],0,name+' '+key)
  }
}
sculta(['eval','--strict','--scene','--render','studio-iso.png','--view','iso','--size','640','dial.sculta'])
sculta(['eval','--strict','--scene','--render','studio-quad.png','--view','quad','--size','864','dial.sculta'])

// Sculta's default GLB scene stores vertices in metres, with Y up.
// Restore the authored XY face and normalize the 40 mm bezel to a radius of 1.
const glb=readFileSync('dial.glb')
const headSize = glb.readUInt32LE(12)
const doc = JSON.parse(glb.subarray(20,20+headSize).toString())
const offset = 28+headSize
const materials={}
const lines=[]
let vertices=0, triangles=0
const Q=32760
const colorByte = x => Math.round(255*(x<=0.0031308?12.92*x:1.055*x**(1/2.4)-0.055))
function arrayOf(id) {
  const a=doc.accessors[id], view=doc.bufferViews[a.bufferView]
  const stride=a.type==='SCALAR'?1:3
  const typed = {5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
  assert(typed && !view.byteStride)
  return new typed(glb.buffer, glb.byteOffset+offset+(view.byteOffset||0)+(a.byteOffset||0),a.count*stride)
}
function pack(values) {
  const b=Buffer.alloc(values.length*2)
  values.forEach((v,i)=>b.writeInt16LE(v,i*2))
  return b.toString('base64')
}
// Preserve the sharp edge splits encoded by the GLB, but verify watertightness
// after welding coincident quantized positions and checking every directed edge.
function checkTopology(xyz,idx,name) {
  const unique=new Map(), mapped=[], edges=new Map()
  for(let i=0; i<xyz.length; i+=3){
    const key=xyz.slice(i,i+3).join()
    if(!unique.has(key))unique.set(key,unique.size)
    mapped.push(unique.get(key))
  }
  for(let i=0;i<idx.length;i+=3) {
    const [a,b,c]=idx.slice(i,i+3)
    assert(a<mapped.length && b<mapped.length && c<mapped.length,name)
    const u=[0,1,2].map(k=>xyz[b*3+k]-xyz[a*3+k])
    const v=[0,1,2].map(k=>xyz[c*3+k]-xyz[a*3+k])
    assert(u[1]*v[2]!==u[2]*v[1] || u[2]*v[0]!==u[0]*v[2] || u[0]*v[1]!==u[1]*v[0], name+' collapsed triangle')
    for (const [from,to] of [[mapped[a],mapped[b]],[mapped[b],mapped[c]],[mapped[c],mapped[a]]]) {
      const key=from+':'+to
      assert(!edges.has(key),name+' duplicate edge')
      edges.set(key,to+':'+from)
    }
  }
  for (const other of edges.values())assert(edges.has(other),name+' missing edge')
  return unique.size
}
let welded=0
for(const node of doc.nodes) {
  const name=node.name
  assert(!node.rotation && !node.translation && !node.matrix && !node.scale,name)
  const mesh = doc.meshes[node.mesh]
  assert.equal(mesh.primitives.length,1)
  const p=mesh.primitives[0]
  const mat=doc.materials[p.material]
  const props=mat.pbrMetallicRoughness
  const color='#'+props.baseColorFactor.slice(0,3).map(colorByte).map(n=>n.toString(16).padStart(2,'0')).join('')
  materials[mat.name]={color,metalness:+props.metallicFactor.toFixed(3),roughness:+props.roughnessFactor.toFixed(3)}
  const raw=arrayOf(p.attributes.POSITION)
  const xyz=[]
  for(let i=0;i<raw.length;i+=3){
    for(const axis of [raw[i],-raw[i+2],raw[i+1]]) {
      assert(Number.isFinite(axis) && Math.abs(axis)<=0.02001)
      xyz.push(Math.round(axis*50*Q))
    }
  }
  const idx=[...arrayOf(p.indices)]
  assert.equal(idx.length,report.parts[name].tris*3,name)
  const count=checkTopology(xyz,idx,name)
  assert.equal(count,report.parts[name].verts,name)
  welded+=count
  vertices+=xyz.length/3
  triangles+=idx.length/3
  lines.push(JSON.stringify([name,mat.name,pack(xyz),pack(idx)]))
}
assert.equal(lines.length,Object.keys(report.parts).length)
const file=`// Aperture 40. Original mesh from dial.sculta, Sculta 0.4.7.
// Unit outer radius. +Z faces the user. Rotate only the rotor meshes around Z.
export const dialMaterials = ${JSON.stringify(materials)}
const packed = [
${lines.join(',\n')}
]
function expand(s,scale) {
  const bytes=atob(s)
  return Array.from({length:bytes.length/2},(_,i)=>{
    const raw=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8)
    return ((raw<<16)>>16)/scale
  })
}
export const dialMeshes = packed.map(([name,material,xyz,idx])=>({
  name,material,rotates:name.startsWith('rotor_'),
  position:expand(xyz,${Q}),index:expand(idx,1)
}))
`
const length=Buffer.byteLength(file)
const hash = value => createHash('sha256').update(value).digest('hex')
const meta={version,parts:lines.length,vertices,triangles,welded,bytes:length,
  sourceSHA256:hash(readFileSync('dial.sculta')),meshSHA256:hash(file),glbSHA256:hash(glb)}
console.log(meta)
assert(length<140000,'dial.js over 140 KB')
if(process.argv.includes('--check')) {
  assert(existsSync(generated))
  assert.equal(hash(readFileSync(generated)),meta.meshSHA256,'Repeated export did not match')
} else writeFileSync(generated,file)
writeFileSync('quality.json',JSON.stringify({...meta,parts:report.parts,warnings:report.warnings},null,2)+'\n')
