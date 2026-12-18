import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../lib/workspace.js'
import { defaults } from '../lib/proof.js'
import { doubleCosts, inputRole } from '../lib/experiment.js'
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
