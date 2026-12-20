import test from 'node:test'
import assert from 'node:assert/strict'
import { readTrades } from '../lib/inputs.js'
import { exampleWithCharges, template } from '../lib/examples.js'
import { report, shaText } from '../lib/reports.js'
import { loadFiles } from '../lib/workspace.js'

const csv = (keys,values) => 'open_time,close_time,type,symbol,volume,'+keys+'\n1700000000,1700000060,buy,XAUUSD,0.1,'+values

test('journal keeps signed charges, credits, missing fields and explicit zeros distinct',()=>{
  const [trade]=readTrades(csv('profit,commission,swap,fee','10,-2,1,-0.5'))
  assert.equal(trade.net,8.5)
  assert.deepEqual(trade.charges,{commission:-2,swap:1,fee:-0.5})
  const [partial]=readTrades(csv('profit,commission,swap,fee','10,+1,,0'))
  assert.equal(partial.net,11)
  assert.deepEqual(partial.charges,{commission:1,swap:null,fee:0})
  assert.deepEqual(readTrades(csv('profit,swap','10,0'))[0].charges,{commission:null,swap:0,fee:null})
  for(const text of [csv('net','10'),csv('profit','10'),csv('profit,commission','10,')]){
    assert.equal(Object.hasOwn(readTrades(text)[0],'charges'),false)
  }
  assert.throws(()=>readTrades(csv('profit,fee','10,no')),/Invalid fee/)
  assert.throws(()=>readTrades(csv('net,swap','10,1')),/net alone/)
})

test('MT5 HTML preserves itemized charges from Positions only',()=>{
  const row=values=>'<tr><td>'+values.join('</td><td>')+'</td></tr>'
  const html=row(['Time','Position','Symbol','Type','Volume','Time','Commission','Swap','Profit'])+
    row(['2025.10.16 12:23','123','EURUSD','sell','0.25','2025.10.17 12:30','-1.50','0.20','18'])+
    row(['Deals'])
  const [position]=readTrades(html)
  assert.deepEqual(position.charges,{commission:-1.5,fee:null,swap:0.2})
  assert.equal(position.net,16.7)
})

test('legacy journal hashes, net-only templates and aggregate privacy stay intact',async()=>{
  const imported=loadFiles({trades:csv('profit,commission,swap,sl','10,-2,1,0')})
  const result=await report('journal',imported)
  assert.equal(result.sha256,'a785e281d8655937e92dc1ffe3015459b4754c4530264c6d11f083ceb2bea064')
  assert.doesNotMatch(JSON.stringify(result),/commission|charge|fee|swap|XAUUSD/)
  for(const [symbol,journalHash,templateHash] of [
    ['XAUUSD','358fe271c694652d07c6c6020b2a92681d7d3e1928807379302aeae7ad1276c6','32b8f487221b14c723218af366a9fb915e75aa7bb1e5a392893d64d169e5639a'],
    ['BTCUSDT','068489cc1c1f9e90d09ef0e3e37c2e7a3530f41111215ae9b10a5780adc874e0','34f18dd9e7d175b31b866841ea89d90fdb3ce85c616ca86f50a52da675608ab3']
  ]){
    const demo=exampleWithCharges(symbol)
    assert.ok(demo.trades.every(r=>r.charges.commission<0))
    assert.equal((await report('journal',demo)).sha256,journalHash)
    assert.equal(await shaText(template('trades',symbol)),templateHash)
  }
})

test('itemized example reconstructs the same net within a cent and labels each signed charge',()=>{
  const ledger=readTrades(template('itemized'))
  const sample=exampleWithCharges().trades
  assert.equal(ledger.length,sample.length)
  const originals=new Map(sample.map(r=>[r.id,r]))
  for(const row of ledger){
    const original=originals.get(row.id)
    assert.deepEqual(row.charges,original.charges)
    assert.ok(Math.abs(row.net-original.net)<1e-8)
  }
})
