import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const path=name=>fileURLToPath(new URL('../'+name,import.meta.url))
const cli=process.env.SCULTA_CLI
if(!cli)throw Error('Set SCULTA_CLI to the absolute path of sculta-3d/bin/sculta.mjs')
const sculta=args=>execFileSync(process.execPath,[cli,...args],{encoding:'utf8'})
assert.match(sculta(['--version']),/0\.4\.7/)
export function build(name,project) {
  mkdirSync(path('dist/'+name),{recursive:true})
  const out=path('dist/'+name+'/'+name+'.obj')
  const details=JSON.parse(sculta(['eval','--scene','--strict','--json','--out',out,'--render',
    path('dist/'+name+'/preview.png'),'--size','520','--view','iso',path('models/'+name+'.sculta')]))
  assert.equal(details.ok,true)
  assert.deepEqual(details.warnings,[])
  assert.equal(details.parts[name].watertight,true)
  assert.equal(details.parts[name].consistent_winding,true)
  assert.equal(details.parts[name].degenerate_faces,0)
  const vertices=[],coords=[]
  for(const line of readFileSync(out,'utf8').split(/\r?\n/)){
    const [key,...data]=line.trim().split(/\s+/)
    const [x,y,z]=data.map(Number)
    if(key==='v'){
      vertices.push(project(x,y,z).map(v=>+v.toFixed(6)))
    }
    if(key==='f') {
      // The beveled ingot exports triangles and the swept profile exports convex quads.
      assert.ok(data.length===3||data.length===4)
      for(const i of [x,y,z]) coords.push(...vertices[i-1])
      if(data.length===4) for(const i of [x,z,Number(data[3])]) coords.push(...vertices[i-1])
    }
  }
  assert.equal(coords.length,details.parts[name].tris*9)
  assert.ok(coords.every(Number.isFinite))
  const lines=[]
  for(let n=0;n<coords.length;n+=18)lines.push('  '+coords.slice(n,n+18).join(','))
  const js='// Original Sculta geometry. Rebuild with scripts/'+name+'.mjs.\nexport const '+name+'=[\n'+lines.join(',\n')+'\n]\n'
  if(process.argv.includes('--check'))assert.equal(readFileSync(path('lib/'+name+'.js'),'utf8'),js)
  else writeFileSync(path('lib/'+name+'.js'),js)
  console.log('Verified Sculta '+name,coords.length/9,'triangles')
}
