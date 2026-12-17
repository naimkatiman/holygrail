import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const path=name=>fileURLToPath(new URL('../'+name,import.meta.url))
const cli=process.env.SCULTA_CLI
if(!cli)throw Error('Set SCULTA_CLI to the absolute path of sculta-3d/bin/sculta.mjs')
const sculta=args=>execFileSync(process.execPath,[cli,...args],{encoding:'utf8'})
assert.match(sculta(['--version']),/0\.4\.7/)
mkdirSync(path('dist/ingot'),{recursive:true})
const out=path('dist/ingot/ingot.obj')
const details=JSON.parse(sculta(['eval','--scene','--strict','--json','--out',out,'--render',
  path('dist/ingot/preview.png'),'--size','520','--view','iso',path('models/ingot.sculta')]))
assert.equal(details.ok,true)
assert.deepEqual(details.warnings,[])
assert.equal(details.parts.ingot.watertight,true)
assert.equal(details.parts.ingot.consistent_winding,true)
assert.equal(details.parts.ingot.degenerate_faces,0)
const vertices=[],coords=[]
for(const line of readFileSync(out,'utf8').split(/\r?\n/)){
  const [key,...data]=line.trim().split(/\s+/)
  const [x,y,z]=data.map(Number)
  if(key==='v'){
    // Move from the 40 mm original to a Y-up bar, two units wide and one unit high.
    vertices.push([x/20,z/2.8,-y/20].map(v=>+v.toFixed(6)))
  }
  if(key==='f') {
    assert.equal(data.length,3)
    for(const i of [x,y,z]) coords.push(...vertices[i-1])
  }
}
assert.equal(coords.length,details.parts.ingot.tris*9)
assert.ok(coords.every(Number.isFinite))
const lines=[]
for(let n=0;n<coords.length;n+=18)lines.push('  '+coords.slice(n,n+18).join(','))
const js='// Original Sculta geometry. Rebuild with scripts/ingot.mjs.\nexport const ingot=[\n'+lines.join(',\n')+'\n]\n'
if(process.argv.includes('--check'))assert.equal(readFileSync(path('lib/ingot.js'),'utf8'),js)
else writeFileSync(path('lib/ingot.js'),js)
console.log('Verified Sculta ingot',coords.length/9,'triangles')
