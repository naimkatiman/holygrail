import test from 'node:test'
import assert from 'node:assert/strict'
import { verifySignals, strategySignals, settings } from '../lib/proof.js'

const s = { id: 'A', t: 0, symbol: 'TEST', kind: 'market', dir: 1, entry: 100, stop: 99, target: 102 }
const zero = { spread: 0, fee: 0, slip: 0, minutes: 2 }
const short = { dir: -1, stop: 101, target: 98 }
const bar = (i,o=100,h=o,l=o,c=o) => ({t:i*60000,o,h,l,c})
const tick = (t,bid,ask) => ({t,bid,ask,o:(bid+ask)/2,c:(bid+ask)/2,h:(bid+ask)/2,l:(bid+ask)/2})
const score = (bars, signal = {}, opts = {}) => verifySignals([{...s,...signal}], {
  bars, step: 'bid' in bars[0] ? 0 : 60000, symbol:'TEST'
},{...zero,...opts})[0]
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9,a+' != '+b)

test('opening gaps execute at worse stop price and cap target improvement', () => {
  assert.equal(score([bar(0),bar(1,96)]).net,-4)
  assert.equal(score([bar(0),bar(1,105)]).net,2)
  assert.equal(score([bar(0),bar(1,103)],short).net,-3)
  assert.equal(score([bar(0),bar(1,95)],short).net,2)
})

test('gross deltas and costs reconcile on a flat time exit', () => {
  const r=score([bar(0),bar(1)],{}, {spread:2,slip:1,fee:3})
  assert.equal(r.state,'time')
  close(r.net,-0.07)
  close(r.spread,0.02)
  close(r.cost,0.07)
  assert.throws(() => settings({delay:NaN}))
})

test('observed bid/ask controls executable side without assumed spread stacking', () => {
  const a=score([tick(0,99.9,100.1),tick(1000,101.99,102.5),tick(2000,102,102.5)],{}, {spread:100})
  assert.equal(a.at,2000)
  close(a.net,1.9)
  const b=score([tick(0,99.8,100.2),tick(1000,97.3,98.01),tick(3000,97.2,98)],short)
  assert.equal(b.at,3000)
  close(b.net,1.8)
})

test('publication, delay and data gaps never borrow earlier fills', () => {
  const hist=[bar(0,100,103),bar(1,100,101,98)]
  assert.equal(score(hist).state,'target')
  assert.equal(score(hist,{}, {delay:1}).state,'stop')
  assert.equal(score(hist,{kind:'stop',t:200}).state,'overlap')
  assert.equal(score(hist,{t:-1}).state,'missing')
  assert.equal(score(hist,{}, {delay:120}).state,'expired')
  assert.equal(score([bar(0),bar(2)]).state,'gap')
  assert.equal(score([tick(0,100,100),tick(61000,102,103)]).state,'gap')
  assert.equal(score(hist,{until:30000}).state,'partial')
})

test('ambiguous, edited, incomplete and unfilled ideas have no scored R', () => {
  for(const [r,reason] of [
    [score([bar(0,100,103,98)]),'ambiguous'],
    [score([bar(0)],{edited:true}),'edited'],
    [score([bar(0)],{symbol:'XAUUSD'}),'different'],
    [score([bar(0)]),'unfinished'],
    [score([bar(0,104)]),'missed'],
    [score([bar(0,99.5),bar(1,99.6)],{kind:'stop'}),'expired'],
    [score([bar(0,100.5,103)],{kind:'limit'}),'invalidated']
  ]) {assert.equal(r.state,reason);assert.equal(r.net,null)}
})

test('intrabar stop and limit entries respect unknowable order', () => {
  assert.equal(score([bar(0,99.5,102,99.1,102)],{kind:'stop'}).net,2)
  assert.equal(score([bar(0,99.5,101,98.9)],{kind:'stop'}).state,'ambiguous')
  assert.equal(score([bar(0,100.5,102,99.5)],{kind:'limit'}).state,'ambiguous')
  assert.equal(score([bar(0,100.5,101,98)],{kind:'limit'}).net,-1)
  assert.equal(score([bar(0,99.5,101,99.5)],{...short,kind:'limit'}).net,-1)
})

test('strategy sees previous candles only, rewarms after gaps and honors direction', () => {
  const market = {symbol:'TEST',step:60000,bars:[bar(0),bar(1),bar(2),bar(3,101),bar(4,105),bar(20,120),bar(21)]}
  const a = strategySignals(market,{length:3})
  assert.deepEqual(a.map(x=>x.t),[240000,300000])
  assert.equal(a[0].entry,101)
  assert.equal(strategySignals(market,{length:3,rule:'reversion'})[0].dir,-1)
  assert.throws(()=>strategySignals({...market,step:0}))
  assert.equal(strategySignals({...market,bars:[bar(0),bar(1),bar(2),bar(3,99),bar(4,101),bar(5)]},{length:3,rule:'cross'}).length,1)
})
