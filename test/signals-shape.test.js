import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../lib/examples.js'
import { analyze } from '../lib/workspace.js'
import { chartData } from '../app/charts.js'
import { signalModel, exitKinds, leanFor, reach, exitAt, placeOf, laneSlots, crossings, verdict, exitMoney } from '../app/signals-shape.js'
import { multiple } from '../app/ui.js'

const data=example()
const r=analyze('signals',data)
const ctx={data,view:'signals',chart:'result',lite:false}

test('the SignalProof model reads the same totals the headline shows',()=>{
  const points=chartData(ctx,r).points
  const m=signalModel(points)
  assert.equal(m.n,r.summary.n)
  assert.ok(Math.abs(m.net[m.n]-r.summary.net)<1e-9)
  assert.ok(Math.abs(m.gross[m.n]-r.summary.gross)<1e-9)
  // Every exit carries its own result, and the exit groups add up to the total.
  assert.equal(m.trade.length,m.n)
  assert.ok(m.wins>0&&m.losses>0)
  assert.equal(m.kinds.reduce((sum,g)=>sum+g.n,0),m.n)
  assert.ok(Math.abs(m.kinds.reduce((sum,g)=>sum+g.net,0)-r.summary.net)<1e-9)
  assert.deepEqual(m.kinds.map(g=>g.key).slice(0,2),['target','stop'])
  for(const g of m.kinds)assert.equal(r.summary.reasons[g.key]>=g.n,true)
  // Numbered levels: zero and at least two more, the scale ending on a round level past the data.
  assert.ok(m.bottom<=m.lo&&m.top>=m.hi)
  assert.ok((m.top-m.bottom)/m.step>=2)
  assert.ok(m.laneLo<=-1&&m.laneHi>=1)
})

test('exits group by how they closed, each pointing at its most telling exit',()=>{
  const trade=[2,-1,.5,2,-1.2,-.3,.4],kind=['target','stop','time','target','stop','time','time']
  const groups=exitKinds(trade,kind)
  assert.deepEqual(groups.map(g=>g.key),['target','stop','time'])
  assert.deepEqual(groups.map(g=>g.n),[2,2,3])
  // A group that made money points at its largest gain (ties to the middle), one that lost at its deepest loss.
  assert.equal(groups[0].pick,3)
  assert.equal(groups[1].pick,4)
  assert.equal(groups[2].pick,2)
  assert.ok(Math.abs(groups[1].net+2.2)<1e-12)
  assert.deepEqual(exitKinds([],[]),[])
  assert.deepEqual(exitKinds([1,1],['edited','target']).map(g=>g.key),['target','edited'])
})

test('the selected tag leans inward near the ends and never covers the cost handle',()=>{
  const side=(...args)=>leanFor(...args).side
  // Middle of the run, nothing near: centred.
  assert.deepEqual(leanFor(.5,[200,300],[360,200],true,390),{side:'',lift:0,top:0})
  // Last exit: leans left, away from the handle on the right.
  assert.equal(side(1,[360,200],[360,230],true,390),'sp-left')
  // First exits lean right, away from the value levels.
  assert.equal(side(0,[50,400],null,true,390),'sp-right')
  // A centred card that would cover the handle (found on the phone at exit 77) leans left instead.
  assert.equal(side(.61,[230,260],[300,240],true,390),'sp-left')
  // Desktop: the long handle pill to the right of the knob is avoided too.
  assert.equal(side(.5,[900,380],[1000,370],false,1440),'sp-left')
  // Last exit at 1024 wide: no side clears the handle, so the card rises over it, never past the headline.
  assert.deepEqual(leanFor(1,[726,296],[730,302],false,1024,120),{side:'sp-left',lift:24,top:120})
  assert.deepEqual(leanFor(1,[726,296],[730,302],false,1024,286),{side:'sp-left',lift:10,top:286})
  // No side fits and there is no handle (the flat chart): the inward side, no lift, no error.
  assert.deepEqual(leanFor(.1,[60,300],null,true,320,0,80),{side:'sp-right',lift:0,top:0})
  // The headline only holds the card down where the card would meet it.
  const head=(a,b)=>a<500&&b>110?308:156
  assert.deepEqual(leanFor(1,[726,296],[730,302],false,1024,head),{side:'sp-left',lift:24,top:156})
  assert.equal(leanFor(.3,[400,250],null,false,1024,head).top,308)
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

test('an exit readout carries that trade cost and where the run stands, once each',()=>{
  const p={net:17.95,drawdown:0,order:{cost:.1,net:1.2}}
  // Mid-run: the trade's own cost, then the running total after costs.
  assert.equal(exitMoney(p,40,126,false,multiple),'Cost -0.10R · running +17.95R')
  // The last exit's running total is the headline, so it is not repeated.
  assert.equal(exitMoney(p,126,126,false,multiple),'Cost -0.10R')
  // The drawdown chart reads the fall below the high, and no cost (it is not a cost view).
  assert.equal(exitMoney({...p,drawdown:-3.4},40,126,true,multiple),'-3.40R below the high')
  assert.equal(exitMoney(p,40,126,true,multiple),'At a new high')
  // A row without a cost (an edited exit) states only the run.
  assert.equal(exitMoney({net:-2,order:{}},3,10,false,multiple),'Running -2.00R')
  // The real data: every mid-run exit reads a cost, and the cost matches lib/proof's row.
  const points=chartData(ctx,r).points,n=points.length-1
  for(const i of [1,60,n-1]){
    const line=exitMoney(points[i],i,n,false,multiple)
    assert.ok(line.startsWith('Cost '+multiple(-points[i].order.cost)+' · running '),line)
  }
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
