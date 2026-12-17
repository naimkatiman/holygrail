import test from 'node:test'
import assert from 'node:assert/strict'
import { journal, copyRisk } from '../lib/portfolio.js'

function trade(i) {
  return {id:i, symbol:'XAUUSD', open:i*60000, t:i*60000+1000, lots:1, net:-1, hasStop:true}
}
const base = Array.from({length:5},(_,i)=>trade(i))
test('journal sizes compare with a prior same-market median and mark overlapping flags once', () => {
  const r = journal([...base,{ ...trade(5), lots:2, hasStop:false, net:3 }].reverse())
  assert.equal(r.flagged,1)
  assert.equal(r.net,-2)
  assert.equal(r.drawdown,5)
  assert.equal(r.worst,5)
  assert.deepEqual(r.rows.at(-1).flags,['size','quick','stop'])
  assert.equal(r.flags[0].coverage,1)
  assert.equal(r.sessions[0].net,-2)
})

test('late, concurrent and other-symbol positions do not imply a fast re-entry', () => {
  const mixed=[...base,{ ...trade(5), symbol:'AAA', lots:4,hasStop:null },{ ...trade(30), lots:1.7 }]
  const r=journal(mixed)
  assert.equal(r.flagged,0)
  assert.equal(r.flags[2].coverage,6)
  assert.equal(journal([...base,{ ...trade(5),open:base.at(-1).t, lots:3 }]).flagged,0)
  assert.equal(journal([]).rate,null)
})

const point=(t,balance,equity=balance,flow=0)=>({t:t*3600000,balance,equity,flow})
test('deposits and withdrawals are not performance, open losses can exceed balance drawdown', () => {
  const r=copyRisk([point(0,100),point(1,200,150,100),point(3,180,180,-20)])
  assert.equal(r.maxDD,0.5)
  assert.equal(r.balanceDD,0)
  assert.equal(r.floatRate,0.25)
  assert.equal(r.worstFloat,50)
  assert.equal(r.flow,80)
  assert.equal(r.interval,2)
  assert.equal(r.under,1)
  assert.equal(r.balanceReturn,0)
  assert.ok(Math.abs(r.equityReturn + 1/3)<1e-9)
})

test('non-positive equity terminates linked return even when recapitalized', () => {
  const r=copyRisk([point(0,200),point(1,200,0),point(2,300,100,100)])
  assert.equal(r.lossOfCapital,true)
  assert.equal(r.equityReturn,null)
  assert.equal(r.maxDD,1)
  assert.equal(copyRisk([]),null)
})
