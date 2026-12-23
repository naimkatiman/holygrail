import {test} from 'node:test'
import assert from 'node:assert/strict'
import {periods,splitContent,shares} from '../app/periods.js'
import {holdout} from '../lib/research.js'

test('the time divider respects simultaneous signals and unknown earlier results',()=>{
  const rows=Array.from({length:100},(_,i)=>({t:1000*i, at:1000*i+50, state:'time',net:i%2?1:-2,gross:0,cost:0}))
  rows[2].at=70100
  rows[69].t=70000
  rows[69].at=70900
  const later=[...rows,{t:120000,state:'edited',net:null},{t:400000,state:'different',net:null}]
  for(let i=15;i<=50;i+=5){
    const check=periods(later,i/100)
    assert.equal(check.samples.length,100)
    assert.deepEqual(check.split,holdout(rows,i/100))
    assert.equal(check.samples.filter(x=>x.later).length,100-check.boundary)
  }
  const r=periods(later,.3)
  assert.equal(r.boundary,69)
  assert.equal(r.split.purged,1)
  assert.equal(r.samples[2].purged,true)
  const prior=splitContent(later,.3)
  rows[2].net=1e6
  assert.equal(splitContent(later,.3),prior)
})
test('withheld periods have a clear empty state',()=>{
  assert.match(splitContent([],.3),/No comparable/)
})
test('both samples are compared as shares on one scale that breaks at zero',()=>{
  const scale={min:-1,max:2,stride:1}
  assert.deepEqual(shares([-1,-.5,0,2],scale),[.25,.25,.25,0,0,.25])
  assert.deepEqual(shares([],scale),[0,0,0,0,0,0])
})
test('a dense row is named only when its exits really share one result',()=>{
  const make=(state,nets)=>nets.map((net,i)=>({t:1000*i,at:1000*i+500,state,net,gross:net,cost:0}))
  const near=splitContent([...make('stop',Array(40).fill(-1.08)),...make('target',Array.from({length:40},(_,i)=>1.52+i%2*.008))],.3)
  assert.match(near,/40 stop exits<i>, −1\.08R each/)
  assert.match(near,/40 target exits<i>, about \+1\.52R each/)
  const spread=splitContent(make('target',Array.from({length:40},(_,i)=>i/10)),.3)
  assert.doesNotMatch(spread,/target exits<i>/)
})
