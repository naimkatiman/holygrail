import test from 'node:test'
import assert from 'node:assert/strict'
import { readMarket } from '../lib/files.js'
import { spreadStats } from '../lib/spreads.js'

const ticks = {
  step:0,
  bars:Array.from({length:20},(_,i)=>({ t:Date.UTC(2026,1,4,23,50+i), bid:100, ask:120-i }))
}

test('spreads use nearest rank across paired observations, including the widest tick', () => {
  const before = structuredClone(ticks)
  assert.deepEqual(spreadStats(ticks,2.5),{
    count:20,median:10,p95:19,peak:20,typicalCost:25,tailCost:47.5,
    byHour:[{hour:0,count:10,median:5,p95:10},{hour:23,count:10,median:15,p95:20}]
  })
  assert.deepEqual(ticks,before)
})

test('UTC hours use the broker offset exactly once and retain zero spreads', () => {
  const prices = '<DATE>\t<TIME>\t<BID>\t<ASK>\n2026.02.04\t05:30:00.001\t10\t10\n2026.02.05\t05:34:00.001\t10\t10.25\n2026.02.05\t09:33:00.001\t20\t20.5'
  const market = readMarket(prices,{symbol:'XAUUSD',offset:330})
  const stats = spreadStats(market,100_000_000)
  assert.deepEqual(stats.byHour,[{hour:0,count:2,median:0,p95:0.25},{hour:4,count:1,median:0.5,p95:0.5}])
  assert.equal(stats.typicalCost,25_000_000)
  assert.equal(stats.tailCost,50_000_000)
})

test('a spread review refuses bars, invalid units and incomplete or invalid ticks', () => {
  for (const units of [0,0.9,100_000_001,NaN,Infinity,'10',null]) assert.throws(()=>spreadStats(ticks,units),/units/i)
  for (const invalid of [null,{step:60_000,bars:ticks.bars},{step:0,bars:[]}]) {
    assert.throws(()=>spreadStats(invalid,1),/tick/i)
  }
  for (const bad of [{bid:NaN},{ask:undefined},{ask:Infinity},{t:Infinity},{t:1e19},{ask:99},{bid:0},{ask:Number.MAX_VALUE}]) {
    assert.throws(()=>spreadStats({step:0,bars:[{...ticks.bars[0],...bad},ticks.bars[1]]},2))
  }
})
