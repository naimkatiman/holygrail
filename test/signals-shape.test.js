import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../lib/examples.js'
import { analyze } from '../lib/workspace.js'
import { chartData } from '../app/charts.js'
import { signalModel, reach, exitAt, placeOf, laneSlots, crossings, verdict } from '../app/signals-shape.js'

const data=example()
const r=analyze('signals',data)
const ctx={data,view:'signals',chart:'result',lite:false}

test('the SignalProof model reads the same totals the headline shows',()=>{
  const points=chartData(ctx,r).points
  const m=signalModel(points)
  assert.equal(m.n,r.summary.n)
  assert.ok(Math.abs(m.net[m.n]-r.summary.net)<1e-9)
  assert.ok(Math.abs(m.gross[m.n]-r.summary.gross)<1e-9)
  // Every exit carries its own result, and the lane names the best and the worst.
  assert.equal(m.trade.length,m.n)
  assert.ok(m.wins>0&&m.losses>0)
  assert.equal(m.trade[m.best],Math.max(...m.trade))
  assert.equal(m.trade[m.worst],Math.min(...m.trade))
  // Numbered levels: zero and at least two more, the scale ending on a round level past the data.
  assert.ok(m.bottom<=m.lo&&m.top>=m.hi)
  assert.ok((m.top-m.bottom)/m.step>=2)
  assert.ok(m.laneLo<=-1&&m.laneHi>=1)
})

test('a trade path is measured in R from its entry, and a missing price draws nothing',()=>{
  const long={dir:1,entry:100,planned:100,stop:99,target:102}
  assert.deepEqual(reach(long),{stop:-1,target:2})
  const short={dir:-1,entry:100,planned:100,stop:101,target:97}
  assert.deepEqual(reach(short),{stop:-1,target:3})
  assert.ok(Number.isNaN(reach({...long,target:null}).target))
  assert.ok(Number.isNaN(reach({...long,stop:100}).stop))
  assert.ok(Number.isNaN(reach(null).stop))
})

test('a scrub position names one exit, from the first to the last, and maps back',()=>{
  assert.equal(exitAt(0,126),1)
  assert.equal(exitAt(1,126),126)
  assert.equal(exitAt(-3,126),1)
  assert.equal(exitAt(9,126),126)
  assert.equal(exitAt(.5,0),0)
  assert.equal(exitAt(.7,1),1)
  for(const i of [1,40,126])assert.equal(exitAt(placeOf(i,126),126),i)
})

test('a crowded lane keeps the most telling trade of each slot',()=>{
  const trade=Float64Array.from({length:1000},(_,i)=>i===517?-9:i===3?7:(i%3)-1)
  const slots=laneSlots(trade,100)
  assert.equal(slots.length,100)
  assert.ok(slots.includes(517)&&slots.includes(3))
  assert.deepEqual(laneSlots([1,-1],10),[0,1])
})

test('the ridge splits where it crosses zero, so a gain and a loss never share a face',()=>{
  const pieces=crossings([0,2,-2],i=>i*10)
  assert.deepEqual(pieces,[[0,0,10,2],[10,2,15,0],[15,0,20,-2]])
})

test('the plain sentence follows the signs of the totals',()=>{
  assert.equal(verdict({n:0}),'No scored exits yet.')
  assert.equal(verdict({n:3,net:1,gross:2}),'Profitable after costs.')
  assert.equal(verdict({n:3,net:-1,gross:2}),'Costs turn the profit into a loss.')
  assert.equal(verdict({n:3,net:-2,gross:-1}),'Loses money, even before costs.')
  assert.equal(verdict({n:3,net:0,gross:0}),'Breaks even after costs.')
  assert.equal(verdict({n:3,drawdown:0},true),'Never fell after costs.')
  assert.equal(verdict({n:3,drawdown:2},true),'Deepest fall after costs.')
})
