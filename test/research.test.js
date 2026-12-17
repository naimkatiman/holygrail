import test from 'node:test'
import assert from 'node:assert/strict'
import { summary, holdout, bootstrap, study } from '../lib/research.js'

const row = (net,i) => ({ id:i, t:i*10, at:i*10+1, net, cost:0.1, gross:net+0.1, state:net>0?'target':'stop' })
test('resolution order, losses and missing evidence stay visible', () => {
  const r=summary([row(1,4),row(-2,2),row(4,1),row(-1,3),{net:null,state:'unfinished'}])
  assert.equal(r.n,4)
  assert.equal(r.total,5)
  assert.equal(r.reasons.unfinished,1)
  assert.equal(r.rate,0.5)
  assert.equal(r.avg,0.5)
  assert.equal(r.drawdown,3)
  assert.equal(r.longest,2)
  assert.equal(r.factor,5/3)
  assert.equal(summary([]).rate,null)
})

test('holdout excludes boundary-crossing outcomes and ties', () => {
  const data=Array.from({length:100},(_,i)=>row(i<70?1:-1,i))
  data[0].at=700
  data[1].at=null
  data[69].t=700
  const res=holdout(data.reverse())
  assert.equal(res.cutoff,700)
  assert.equal(res.purged,2)
  assert.equal(res.test.n,31)
  assert.equal(res.train.n,67)
  assert.equal(res.status,'Sign reversal')
  assert.equal(holdout(data.slice(0,20)).status,'Small sample')
  assert.throws(()=>holdout(data,1))
})

test('seeded block paths are reproducible and flag ruin without negative balances', () => {
  assert.equal(bootstrap([row(2,0)]),null)
  const loss=Array.from({length:10},(_,i)=>row(-2,i))
  assert.equal(bootstrap(loss,10).half,1)
  assert.equal(bootstrap(loss,10).zero,0)
  assert.equal(bootstrap(loss.map(x=>({...x,net:-11})),10).zero,1)
  const mixed=loss.concat(loss.map(x=>({...x,net:1})))
  assert.deepEqual(bootstrap(mixed),bootstrap(mixed))
  assert.ok(Math.abs(bootstrap(loss).median - (0.98**10 - 1))<1e-9)
  assert.throws(()=>bootstrap(loss,0))
})

test('time-based regime uses only closed history, sensitivity reprices each path', () => {
  const bars=Array.from({length:31},(_,i)=>({t:i*60000,o:i+100,c:i+100,h:i+100,l:i+100}))
  const s={t:22*60000,dir:1,entry:122,stop:120,target:124,kind:'market',symbol:'X'}
  const result=study([s],{bars,step:60000,symbol:'X'},{minutes:4})
  assert.equal(result.regimes[0].name,'Rising')
  assert.equal(result.sensitivity[1].net,1)
  assert.ok(result.sensitivity[2].net<result.summary.net)
  assert.ok(result.sensitivity[3].net<result.summary.net)
  assert.equal(result.stress,null)
})
