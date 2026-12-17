import test from 'node:test'
import assert from 'node:assert/strict'
import { landscape, nearestScenario, zeroBand } from '../lib/landscape.js'
import { example } from '../lib/examples.js'
import { verifySignals, defaults } from '../lib/proof.js'
import { summary } from '../lib/research.js'

test('each sampled surface point is a fresh replay, with no changes to active assumptions',()=>{
  const data=example()
  const initial={...defaults}
  const grid=landscape(data.market,data.signals,initial)
  assert.equal(grid.cells.length,49)
  assert.equal(grid.axis,'spread')
  for(const p of grid.cells){
    const check=summary(verifySignals(data.signals,data.market,{...initial,delay:p.delay,spread:p.cost}))
    assert.deepEqual([p.n,p.avg,p.net,p.drawdown],[check.n,check.avg,check.net,check.drawdown])
  }
  assert.equal(grid.cells[nearestScenario(grid,initial)].cost,2)
  assert.deepEqual(initial,defaults)
})

test('ticks test slippage, preserve spread and do not invent missing fills',()=>{
  const bars=[0,1,2].map(t=>({t:t*1000,o:100,h:100,l:100,c:100,bid:99.9,ask:100.1}))
  const s={id:'t',t:0,dir:1,entry:100,stop:98,target:104,kind:'market',symbol:'XAUUSD'}
  const grid=landscape({bars,step:0,symbol:'XAUUSD'},[s],defaults)
  assert.equal(grid.axis,'slip')
  assert.ok(grid.cells.every(p=>p.avg===null&&p.net===null&&p.n===0))
})

test('large inputs disclose the limit without silently sampling fewer signals',()=>{
  const data=example()
  const grid=landscape(data.market,Array(3000).fill(data.signals[0]),defaults)
  assert.ok(grid.reason)
  assert.equal(nearestScenario(grid,defaults),-1)
  assert.equal(grid.cells.length,0)
})

test('the break-even hint only brackets observed signs, with ties, gaps and reversals explicit',()=>{
  function describe(avgs){return zeroBand({cells:avgs.map((avg,i)=>({avg,cost:2*i,j:0}))},{j:0})}
  assert.match(describe([0.5,0.1,-0.1]),/2–4 bps/)
  assert.match(describe([0.5,0,-0.1]),/2 bps/)
  assert.match(describe([1,-1,1]),/Multiple/)
  assert.match(describe([-1,null,1]),/Incomplete/)
  assert.match(describe([1,1,1]),/positive/)
  assert.match(describe([-1,-1,-1]),/negative/)
})
