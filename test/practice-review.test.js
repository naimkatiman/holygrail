import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, advance } from '../lib/practice.js'
import { report } from '../lib/reports.js'
import { evidenceWindow, timeline } from '../app/timeline.js'

const bar=(i,p=100)=>({t:i*60000,o:p,h:p,l:p,c:p})
const controls={spread:0,slip:0,fee:0,stopBps:100,reward:2}
const tape=(fourth,last=bar(4))=>({symbol:'TEST',step:60000,bars:[bar(0),bar(1),bar(2),fourth,last]})
const buy=m=>advance(begin(m,2),m,'buy',controls)
const finish=(m,order='next')=>advance(buy(m),m,order)

test('manual exit shows one opening midpoint and keeps the previous close as a separate observation',async()=>{
  const market=tape({...bar(3,100.5),h:500,l:5,c:50})
  const session=finish(market,'close')
  const row=session.history[0]
  assert.equal(row.state,'manual')
  assert.equal(row.observedCount,4)
  const path=evidenceWindow(row,market)
  assert.deepEqual(path.at(-1),{...bar(3,100.5),instant:true})
  assert.equal(path.at(-2).c,100)
  assert.match(timeline(row,market),/Entry 00:02 · 100</)
  assert.match(timeline(row,market),/Exit 00:03 · 100.5</)
  const altered=tape({...bar(3,100.5),h:105,l:20,c:21},bar(4,600))
  assert.equal(timeline(row,market),timeline(row,altered))
  // The portable report remains compatible with 0.1 for the same decisions.
  const {observedCount,...old}=row
  const data={market,signals:[],trades:[],equity:[],skipped:0,demo:true}
  const before=await report('replay',data,{}, {...session,history:[old]})
  assert.deepEqual(before,await report('replay',data,{},session))
})

test('jumping stops and capped targets label the open separately from the simulated exit',()=>{
  for(const [jump,state,exit] of [[104,'target',102],[98,'stop',98]]){
    const m=tape({...bar(3,jump),h:108,l:95})
    const row=finish(m).history[0]
    assert.equal(row.state,state)
    assert.equal(row.exit,exit)
    assert.deepEqual(evidenceWindow(row,m).at(-1),{...bar(3,jump),instant:true})
  }
})

test('a later open equal to an intrabar exit cannot enter a completed review',()=>{
  const m=tape({...bar(3),h:103},bar(4,102))
  const row=finish(m).history[0]
  assert.equal(row.at,240000)
  assert.equal(row.state,'target')
  assert.equal(evidenceWindow(row,m).at(-1).t,180000)
  assert.equal(evidenceWindow(row,m).at(-1).instant,undefined)
  const both=tape({...bar(3),h:105,l:90})
  const ambiguous=finish(both).history[0]
  assert.equal(ambiguous.state,'ambiguous')
  assert.equal(ambiguous.net,null)
  assert.doesNotMatch(timeline(ambiguous,both),/exit-mark/)
})

test('no fabricated results across gaps or after a session boundary without a recorded resolution',()=>{
  const m=tape(bar(3),bar(4,500))
  const partial={...m,bars:m.bars.slice(0,4)}
  const row=finish(partial).history[0]
  assert.equal(row.state,'unfinished')
  assert.equal(row.at,null)
  for(const state of ['unfinished','limit']){
    const saved={...row,state}
    assert.equal(evidenceWindow(saved,m).at(-1).t,180000)
    assert.equal(timeline(saved,m),timeline(saved,partial))
    assert.doesNotMatch(timeline(saved,m),/exit-mark/)
  }
  assert.equal(timeline({...row,state:'gap'},m),'')
})

test('a packed practice window still separates the final open and keeps its exact price',()=>{
 const m={...tape(bar(3)),bars:Array.from({length:61},(_,i)=>bar(i,i===60?100.5:100))}
 let state=buy(m)
 while(state.cursor<60)state=advance(state,m)
 const row=advance(state,m,'close').history[0]
 const chart=evidenceWindow(row,m)
 assert.ok(chart.length<=38)
 assert.equal(chart.at(-1).instant,true)
 assert.equal(chart.at(-1).c,100.5)
 assert.equal(chart.at(-2).through,m.bars[60].t)
})

test('practice ticks retain timestamps and never split a quote into an extra opening sample',()=>{
 const m={symbol:'TEST',step:0,bars:[100,100,100,100.5,200].map((p,i)=>({...bar(i,p),t:200*i,bid:p,ask:p}))}
 const row=finish(m,'close').history[0]
 assert.equal(row.at,600)
 const path=evidenceWindow(row,m)
 assert.deepEqual(path.map(x=>x.t),[0,200,400,600])
 assert.equal(path.at(-1).instant,undefined)
})
