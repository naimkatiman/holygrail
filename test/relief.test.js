import test from 'node:test'
import assert from 'node:assert/strict'
import { reliefSamples, cutDepth } from '../app/relief.js'

test('spatial sampling retains brief gross and net excursions and both ends',()=>{
  const rows=Array.from({length:5000},()=>({net:0,gross:1}))
  rows[11].net=-200
  rows[19].gross=150
  rows[42].net=50
  rows[53].gross=-70
  const kept=reliefSamples(rows,300)
  assert.deepEqual(kept,[...new Set(kept)].sort((a,b)=>a-b))
  for(const n of [0,11,19,42,53,4999]) assert.ok(kept.includes(n))
  assert.ok(kept.length<=602)
})

test('the full sample is preserved where there is space on screen',()=>{
  const rows=Array.from({length:126},(_,i)=>({net:i*0.8,gross:i}))
  assert.deepEqual(reliefSamples(rows,310),rows.map((_,i)=>i))
})

test('the visible upper edge is gross R for every angle including zero and negative results',()=>{
  for (const [net,gross] of [[0,0],[0,1],[0,100],[-120,-20],[-1,5],[5,5]]) {
    for(let angle=0;angle<=45;angle++){
      const {size,inset}=cutDepth(net,gross,54,angle)
      assert.ok(gross-inset>=net-1e-10)
      assert.ok(Math.abs(gross-inset+size*Math.sin(angle*Math.PI/180)-gross)<1e-10)
    }
  }
})
