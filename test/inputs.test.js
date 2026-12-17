import test from 'node:test'
import assert from 'node:assert/strict'
import { readSignals, readTelegram, readTrades, readEquity } from '../lib/inputs.js'

const header = 'id,time,symbol,side,entry,sl,tp,kind,edited\n'
const row = 'a,2026-01-01 00:00,XAUUSD,buy,20,19,22,stop,1'
test('reject malformed or duplicate signals and retain edits', () => {
  assert.equal(readSignals(header+row).signals[0].edited,true)
  assert.throws(() => readSignals(header + row + '\n' + row),/Duplicate/)
  assert.throws(() => readSignals(header + row.replace('buy','sell')),/between/)
  assert.throws(() => readSignals(header + row.replace('stop','trail')),/order kind/)
})

test('Telegram singles are explicit, edits visible, skipped rows counted, no chat retained', () => {
  const m = {type:'message',id:10,date_unixtime:'1700000000',from:'someone',text:['SELL LIMIT ',{text:'BTCUSDT'},' @ 50\nSL: 60 TP: 40']}
  const {signals,skipped} = readTelegram(JSON.stringify({messages:[m,{...m,id:12,edited:'date'}, {...m,text:'BUY NOW'}, {...m,reply_to_message_id:10}]}))
  assert.equal(skipped,2)
  assert.equal(signals.length,2)
  assert.equal(signals[0].kind,'limit')
  assert.equal(signals[1].edited,true)
  assert.ok(!JSON.stringify(signals).includes('someone'))
})

test('positions count signed costs once, reject double accounting and reversed time', () => {
  const t = 'open_time,close_time,type,symbol,volume,profit,commission,swap,sl\n1700000000,1700000060,buy,XAUUSD,0.1,10,-2,1,0'
  assert.equal(readTrades(t)[0].net,9)
  assert.equal(readTrades(t)[0].hasStop,false)
  assert.throws(() => readTrades(t.replace('profit','net')),/net alone/)
  assert.throws(() => readTrades(t.replace('1700000060','1650000000')),/precedes/)
})

test('read English HTML positions without interpreting embedded content', () => {
  const tr = data => '<tr><td>' + data.split('|').join('</td><td>') + '</td></tr>'
  const raw = '<html><img src="https://invalid.example"><table>' +
    tr('Time|Position|Symbol|Type|Volume|Price|S / L|T / P|Time|Price|Commission|Swap|Profit') +
    tr('2026.01.01 00:00|12|XAUUSD|buy|1|2000|1990|2020|2026.01.02 01:00|2020|-5|0|2&nbsp;000.00') +
    tr('Orders') + tr('other') + '</table></html>'
  assert.deepEqual(readTrades(raw).map(r => [r.net,r.hasStop,r.id]),[[1995,true,'12']])
  assert.throws(() => readTrades('<tr><td>Deals</td></tr>'),/No English/)
})

test('require ordered equity snapshots with a valid baseline', () => {
  const data = 'time,balance,equity,flow\n1700000000,100,90,0\n1700000060,100,70,0'
  assert.equal(readEquity(data)[1].equity,70)
  assert.throws(() => readEquity(data.replace('90,0','90,3')),/positive/)
  assert.throws(() => readEquity(data.replace('1700000060','1700000000')),/increasing/)
})
