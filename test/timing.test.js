import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstTouch, auditTiming } from '../lib/timing.js'

const scenario={instrumentId:'BTCUSD',signalBarClose:0,publishedAt:30500,
  dataBasis:{sourceLabel:'OKX BTC/USDT'},plan:{direction:'long',trigger:11,stop:8}}
const candle=(t,h=10)=>[String(t),'10',String(h),'9','10','0','0','0','1']
const children=(step,touch)=>Array.from({length:60},(_,i)=>candle(i*step,i===touch?12:10))
function feed(m,s) {
  const rows={'1H':[candle(0,12)],'1m':children(60000,m),'1s':children(1000,s)}
  return async bar=>rows[bar]
}

test('same-hour first touch uses seconds only when the publication minute needs them',async()=>{
  assert.equal(await firstTouch(scenario,feed(1,0)),'after')
  assert.equal(await firstTouch(scenario,feed(0,12)),'before')
  assert.equal(await firstTouch(scenario,feed(0,30)),'ambiguous')
  assert.equal(await firstTouch(scenario,feed(0,31)),'after')
  assert.equal(await firstTouch({...scenario,instrumentId:'XAUUSD'},feed(0,31)),'unsupported')
  assert.equal(await firstTouch({...scenario,publishedAt:65000},feed(0,65)),'before')
})

test('incomplete, inconsistent or unavailable history never scores a timing verdict',async()=>{
  const missing=async bar=>bar==='1H'?[candle(0,12)]:children(60000,0).slice(1)
  assert.equal(await firstTouch(scenario,missing),'unmatched')
  assert.equal(await firstTouch(scenario,feed(0,61)),'unmatched')
  const record={scenario,events:[{type:'unresolved',data:{reason:'publication_overlap'}}]}
  const result=await auditTiming([record],async()=>{throw Error('offline')})
  assert.equal(result.unavailable,1)
  assert.equal(result.before+result.after,0)
})
