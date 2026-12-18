import test from 'node:test'
import assert from 'node:assert/strict'
import { toggleExperiment,restoreExperiment,editExperiment,arrangeFiles } from '../app/experiment.js'
import { analyze } from '../lib/workspace.js'
import { defaults } from '../lib/proof.js'
import { doubleCosts, inputRole, pairedResults } from '../lib/experiment.js'
import { example,template } from '../lib/examples.js'

test('2× changes only configured spread and per-side slippage, within visible control bounds',()=>{
  const base=Object.freeze({...defaults,fee:1.4,delay:90,minutes:135})
  assert.deepEqual(doubleCosts(base).costs,{...base,spread:2.4,slip:.8})
  assert.deepEqual(doubleCosts(base,true).costs,{...base,slip:.8})
  assert.equal(doubleCosts({...base,spread:12}).costs,undefined)
  assert.equal(doubleCosts({...base,slip:5.1}).costs,undefined)
  assert.equal(doubleCosts({...base,slip:0},true).costs,undefined)
  assert.equal(doubleCosts({...base,spread:0,slip:0}).costs,undefined)
  assert.equal(doubleCosts({...base,spread:10,slip:5}).costs.spread,20)
})

test('the experiment replays execution with changed observation timing',()=>{
  const data=example(),current=analyze('signals',data)
  const stress=analyze('signals',data,doubleCosts(defaults))
  assert.equal(current.summary.net.toFixed(2),'44.75')
  assert.equal(stress.summary.net.toFixed(2),'36.69')
  assert.notEqual(stress.summary.gross,current.summary.gross)
  assert.ok(Math.abs(stress.summary.net-(stress.summary.gross-stress.summary.cost))<1e-9)
  assert.notDeepEqual(stress.summary.series.map(p=>p.t),current.summary.series.map(p=>p.t))
})

test('dragging by content recognizes signal, Telegram and price inputs without relying on a name',()=>{
  assert.equal(inputRole(template('ticks')),'prices')
  assert.equal(inputRole(template('prices')),'prices')
  assert.equal(inputRole(template('signals')),'signals')
  assert.equal(inputRole('{"messages":[]}'),'signals')
  assert.equal(inputRole('time;side;entry;sl;tp\n1;BUY;10;9;11'),'signals')
  assert.throws(()=>inputRole(template('equity')))
  assert.throws(()=>inputRole('{"notMessages":[]}'))
  assert.throws(()=>inputRole('side,entry,stop,target,bid,ask\nBUY,1,2,3,4,5'))
})


test('a restore recovers edited costs and a prior comparison, and an intentional edit starts fresh',()=>{
  const reference={costs:{...defaults},n:100,net:5}
  const ctx={data:example(),controls:{costs:{...defaults,spread:3,slip:.5}},comparison:reference}
  const original={...ctx.controls.costs}
  const study=analyze('signals',ctx.data,ctx.controls)
  toggleExperiment(ctx,study)
  assert.equal(ctx.controls.costs.spread,6)
  assert.equal(ctx.controls.costs.slip,1)
  assert.equal(ctx.comparison,null)
  toggleExperiment(ctx,study)
  assert.deepEqual(ctx.controls.costs,original)
  assert.equal(ctx.comparison,reference)
  toggleExperiment(ctx,study)
  restoreExperiment(ctx)
  assert.deepEqual(ctx.controls.costs,original)
  toggleExperiment(ctx,study)
  editExperiment(ctx)
  assert.deepEqual(ctx.comparison.costs,original)
  assert.equal(ctx.experiment,null)
})

test('drop order is irrelevant and duplicate files never replace each other',async()=>{
  const inputs=[{value:template('signals')},{value:template('prices')}]
  const read=f=>f.value
  for(const source of [inputs,inputs.slice().reverse()]){
    const selected=await arrangeFiles(source,read)
    assert.equal(selected.get('signals'),inputs[0])
    assert.equal(selected.get('prices'),inputs[1])
  }
  await assert.rejects(arrangeFiles([inputs[0],inputs[0]],read),/same slot/)
  await assert.rejects(arrangeFiles([...inputs,inputs[1]],read),/Drop one/)
})

test('matched rows quantify price and clock changes even in a different order',()=>{
  const data=example(),initial=analyze('signals',data)
  const next=analyze('signals',data,doubleCosts(defaults))
  const changes=pairedResults(initial.rows,next.rows.slice().reverse())
  assert.equal(changes.prices,84)
  assert.equal(changes.times,5)
  assert.equal(changes.coverage,0)
  assert.ok(changes.pairs[0].moved)
  assert.ok(changes.pairs.every(p=>p.first.id===p.row.id))
  assert.equal((next.summary.gross-initial.summary.gross).toFixed(2),'2.02')
  assert.equal((initial.summary.cost-next.summary.cost).toFixed(2),'-10.08')
  assert.equal((next.summary.net-initial.summary.net).toFixed(2),'-8.06')
  assert.throws(()=>pairedResults(initial.rows,next.rows.slice(1)))
  const row=initial.rows.find(r=>Number.isFinite(r.net))
  const missed=pairedResults([row],[{...row,state:'missed',net:null,exit:null}])
  assert.equal(missed.coverage,1)
  assert.equal(missed.prices+missed.times,0)
})
