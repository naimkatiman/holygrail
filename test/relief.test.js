import test from 'node:test'
import assert from 'node:assert/strict'
import { reliefSamples } from '../app/levels.js'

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
