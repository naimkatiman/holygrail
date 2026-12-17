import test from 'node:test'
import assert from 'node:assert/strict'
import { example, template } from '../lib/examples.js'
import { readMarket } from '../lib/files.js'
import { readTrades, readEquity, readSignals } from '../lib/inputs.js'
import { study } from '../lib/research.js'

for (const symbol of ['XAUUSD','BTCUSDT']) {
  test(symbol + ' artificial samples round trip exactly through the import path', () => {
    const data=example(symbol)
    const file=kind=>template(kind,symbol)
    assert.deepEqual(readMarket(file('prices')),data.market)
    assert.deepEqual(readTrades(file('trades')),data.trades)
    assert.deepEqual(readEquity(file('equity')),data.equity)
    assert.deepEqual(readSignals(file('signals')).signals,data.signals)
    assert.equal(readMarket(file('ticks')).step,0)
    const a=study(data.signals,data.market,{})
    assert.ok(a.summary.n>80)
    assert.equal(a.summary.reasons.edited,2)
    assert.ok(a.summary.net<a.summary.gross)
    assert.ok(a.stress)
  })
}
