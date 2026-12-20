import test from 'node:test'
import assert from 'node:assert/strict'
import { decode, readMarket, table } from '../lib/files.js'
import { loadFiles } from '../lib/workspace.js'

const header = '<DATE>\t<TIME>\t<BID>\t<ASK>\t<LAST>\t<VOLUME>\t<FLAGS>'
const first = '2026.02.04\t00:00:00.011\t10.10\t10.15\t\t\t6'
const last = '2026.02.04\t00:00:00.014\t10.09\t10.13\t\t\t'
const options = { symbol:'XAUUSD.m', offset:120 }
const source = [header,first,last,''].join('\r\n')

test('MT5 tick export preserves milliseconds, symbol suffix and empty optional TSV fields', () => {
  const bytes = Uint8Array.from(Buffer.from('\uFEFF'+source,'utf16le'))
  const data = loadFiles({ prices:decode(bytes.buffer) },options)
  assert.equal(data.demo,false)
  assert.equal(data.market.symbol,'XAUUSD.M')
  assert.equal(data.market.step,0)
  assert.deepEqual(data.market.bars.map(r=>[r.t,r.bid,r.ask]),[
    [Date.UTC(2026,1,3,22,0,0,11),10.10,10.15],
    [Date.UTC(2026,1,3,22,0,0,14),10.09,10.13]
  ])
  assert.equal(data.market.bars[1].c,(10.09+10.13)/2)
  assert.throws(()=>readMarket(source),/symbol/)
  assert.throws(()=>readMarket(source,{...options,offset:NaN}),/offset/)
  assert.throws(()=>table(source,1),/Limit/)
})

test('a tick must supply both prices even on the final line', () => {
  for (const missing of ['10.09','10.13']) {
    assert.throws(()=>readMarket(source.replace(missing,''),options),/Record 2 .*bid and ask/i)
  }
  const short = '<DATE>\t<TIME>\t<BID>\t<ASK>\n2026.02.04\t00:00:00\t10\t11\n2026.02.04\t00:00:01\t10\t'
  assert.throws(()=>readMarket(short,options),/Record 2 .*bid and ask/i)
})

test('do not repair, merge or reorder incomplete MT5 observation times', () => {
  const bad = tail=>()=>readMarket([header,first,tail].join('\n'),options)
  assert.throws(bad(last.replace('.014','.011')),/duplicate/)
  assert.throws(bad(last.replace('.014','.010')),/oldest/)
  assert.throws(bad(last.replace('2026.02.04\t00:00:00.014','\t1770163200')),/Record 2 .*date and time/i)
  assert.throws(bad(last.replace('00:00:00.014','')),/Record 2 .*date and time/i)
  assert.throws(bad(last.replace('10.13','10.08')),/ask/)
})
