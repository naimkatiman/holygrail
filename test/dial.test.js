import test from 'node:test'
import assert from 'node:assert/strict'
import { dialValue } from '../app/dial.js'
import { dialMeshes } from '../lib/dial-model.js'

test('brass knob follows the engraved scale without assigning a value to the pivot',()=>{
  assert.equal(dialValue(0,0),null)
  assert.equal(dialValue(0.01,0.01),null)
  assert.equal(dialValue(-1,1),0)
  assert.equal(dialValue(-1,0),3.3)
  assert.equal(dialValue(0,-1),10)
  assert.equal(dialValue(1,0),16.7)
  assert.equal(dialValue(1,1),20)
  for(let step=0;step<=200;step++){
    const angle=(step/200-0.5)*Math.PI*1.5
    assert.equal(dialValue(Math.sin(angle),-Math.cos(angle)),step/10)
  }
})

test('generated Sculta assembly retains indexed finite faces and separate moving parts',()=>{
  assert.equal(dialMeshes.length,15)
  assert.equal(dialMeshes.filter(m=>m.rotates).length,8)
  assert.equal(dialMeshes.reduce((n,m)=>n+m.index.length/3,0),7816)
  for(const m of dialMeshes){
    assert.ok(m.position.every(Number.isFinite))
    assert.ok(m.index.every(i=>i>=0 && i<m.position.length/3))
  }
})
