import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bootstrap, stressPaths, breachSummary } from '../lib/research.js'

const data=Array.from({length:85},(_,i)=>({at:i*5000,net:[1.2,-1,-1,0.1,1.7,-2,1.8][i%7]}))

test('every rendered stress path reproduces the published risk summary',()=>{
  const {paths,stats}=stressPaths(data,2.5)
  assert.deepEqual(stats,bootstrap(data,2.5))
  assert.equal(paths.length,1000)
  assert.equal(new Set(paths.map(x=>x.id)).size,1000)
  assert.equal(paths[949].worst,stats.dd95)
  assert.equal(breachSummary(paths,25).fraction,stats.quarter)
  assert.equal(breachSummary(paths,50).fraction,stats.half)
  for(const {curve,finish,worst} of paths){
    assert.equal(curve[0],1)
    assert.equal(curve.length,86)
    let peak=1,dd=0
    for(const point of curve){
      peak=Math.max(peak,point)
      dd=Math.max(dd,1-point/peak)
    }
    assert.equal(worst,dd)
    assert.equal(finish,curve.at(-1)-1)
  }
})
test('threshold includes equality, excludes smaller draws, and does not fill a missing sample',()=>{
  const {paths,stats}=stressPaths(data.slice(0,5),1)
  assert.equal(stats,null)
  assert.equal(breachSummary(paths,20),null)
  const check=[{worst:0.2499},{worst:0.25},{worst:1}]
  assert.equal(breachSummary(check,25).count,2)
  assert.throws(()=>breachSummary(check,0))
  assert.throws(()=>breachSummary(check,101))
})
