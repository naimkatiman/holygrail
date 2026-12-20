import test from 'node:test'
import assert from 'node:assert/strict'
import { journal } from '../lib/portfolio.js'
import { tradeReview,contribution,reviewCSV } from '../lib/trade-review.js'

const hour=3600000
function row(id,open,time,net,lots=1,symbol='A') {
  return {id:String(id),open:open*hour,t:time*hour,symbol,net,lots,dir:1}
}
const earlier=Array.from({length:5},(_,i)=>row(i,i,i+.5,1))

test('timing uses the opening hour, keeps all results and links the exact sorted row',()=>{
  const {rows}=journal([row('late',4,5,3),row('long',3.99,20,-100),row('last',20,21,0),row('win',0,1,20)])
  const profile=tradeReview(rows)
  const cell=profile.timing[profile.initial.timing]
  assert.deepEqual(cell.indices.map(i=>rows[i].id),['win','long'])
  assert.deepEqual([cell.value,cell.negative,cell.positive],[-80,-100,20])
  assert.equal(profile.timing[1].value,3)
  assert.equal(profile.timing[2].value,null)
  assert.equal(profile.timing[5].value,0)
  assert.equal(profile.size[0].value,null)
})

test('a size cap counts foregone wins and smaller losses without changing reported net',()=>{
  const {rows,net}=journal([...earlier,row('a',7,8,100,2),row('b',7,9,-80,2)])
  const before=JSON.stringify(rows)
  const {size,eligible}=tradeReview(rows)
  assert.equal(eligible,2)
  assert.equal(size[0].value,-10)
  assert.deepEqual([size[0].positive,size[0].negative],[40,-50])
  assert.equal(size[2].value,-5)
  assert.equal(size[4].value,0)
  assert.deepEqual(size[4].indices,[])
  assert.equal(net,25)
  assert.equal(JSON.stringify(rows),before)
  assert.equal(contribution('size',size[0],rows[6]),40)
})

test('no lookahead through overlapping trades, ties or cross-symbol positions',()=>{
  const set=[...earlier.slice(0,4),row(10,4,6,20,1),row(11,4,7,50,1),
    row(12,4,5,-50,1,'B'),row(13,6,8,-20,4)]
  assert.equal(tradeReview(journal(set).rows).size[0].value,null)
  assert.equal(tradeReview(journal([...set,row(14,5,5.1,4)]).rows).size[0].value,15)
})

test('absent costs stay unknown, signed credits and explicit zeros survive a local export',()=>{
  const {rows}=journal([
    {...row('a',0,3,8.5),charges:{commission:-2,fee:-.5,swap:1}},
    {...row('-1',0,4,4),charges:{commission:0,fee:null,swap:null}},
    row('b',1,5,9.5)
  ])
  const {costs}=tradeReview(rows)
  assert.deepEqual(costs.map(g=>g.value),[-2,-.5,1])
  assert.deepEqual(costs[0].indices,[0,1])
  assert.deepEqual(costs[2].indices,[0])
  const csv=reviewCSV('costs',costs[0],rows,false)
  assert.equal(csv.trim().split('\n').length,3)
  assert.ok(csv.includes('"\u0027-1"'))
  assert.ok(!csv.includes('"b"'))
  assert.deepEqual(tradeReview([row('n',0,1,15)]).costs.map(c=>c.value),[null,null,null])
})

test('roundoff at a decimal lot boundary does not introduce a phantom size change',()=>{
  const rows=journal([...earlier.map(r=>({...r,lots:.7})),row('same',5,6,30,1.05)]).rows
  assert.deepEqual(tradeReview(rows).size[2].indices,[])
})
