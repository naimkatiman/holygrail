import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSpreadReceipt, verifySpreadReceipt, aggregateSpreadIndex, SPREAD_SCHEMA } from '../lib/spread-index.js'

const makeTicks = (symbol, spreads, baseMid = 2500, startHour = 8) => ({
  symbol,
  step: 0,
  bars: spreads.map((spread, i) => ({
    t: Date.UTC(2026, 11, 18, startHour + Math.floor(i / 10), i % 10, 0),
    bid: baseMid - spread / 2,
    ask: baseMid + spread / 2
  }))
})

test('spread receipts strip raw ticks, normalize bps, and round-trip verification', async () => {
  const market = makeTicks('XAUUSD', [0.20, 0.25, 0.30, 0.30, 0.40, 0.50, 0.60, 0.80, 1.00, 2.00], 2500, 13)
  const before = structuredClone(market)
  const receipt = await buildSpreadReceipt(market, { broker: '  Alpha   Markets ', accountType: 'RAW' })
  assert.deepEqual(market, before)
  assert.equal(receipt.schema, SPREAD_SCHEMA)
  assert.equal(receipt.broker, 'Alpha Markets')
  assert.equal(receipt.accountType, 'raw')
  assert.equal(receipt.symbol, 'XAUUSD')
  assert.equal(receipt.fromDate, '2026-12-18')
  assert.equal(receipt.toDate, '2026-12-18')
  assert.equal(receipt.tickCount, 10)
  assert.equal(receipt.median, 0.4)
  assert.equal(receipt.p95, 2)
  assert.equal(receipt.peak, 2)
  assert.equal(receipt.medianMid, 2500)
  assert.equal(receipt.medianBps, 1.6)
  assert.equal(receipt.p95Bps, 8)
  assert.equal(receipt.peakBps, 8)
  assert.doesNotMatch(JSON.stringify(receipt), /"(?:bars|bid|ask|accountId|timestamp|t)"/)
  const verified = await verifySpreadReceipt(receipt)
  assert.equal(verified.ok, true)
  assert.equal(verified.sha256, receipt.sha256)
})

test('spread receipt verification fails closed on tampering, extra keys or impossible metrics', async () => {
  const market = makeTicks('EURUSD', [0.0001, 0.0001, 0.0002, 0.0003, 0.0005], 1.1000, 7)
  const receipt = await buildSpreadReceipt(market, { broker: 'Beta FX', accountType: 'ecn' })
  const mutations = [
    r => { r.broker = 'Other FX' },
    r => { r.median = 0.00005 },
    r => { r.extra = 'leaked' },
    r => { r.byHour[0].count += 1 },
    r => { r.fromDate = '2026-12-19' },
    r => { r.limitation = 'tampered' },
    r => { r.sha256 = '0'.repeat(64) }
  ]
  for (const mutate of mutations) {
    const altered = structuredClone(receipt)
    mutate(altered)
    await assert.rejects(verifySpreadReceipt(altered))
  }
  await assert.rejects(buildSpreadReceipt(market, { broker: '<script>' }))
  await assert.rejects(buildSpreadReceipt(market, { broker: 'Beta FX', accountType: 'vip' }))
})

test('open spread index aggregates verified receipts deterministically and rejects duplicates', async () => {
  const tight = await buildSpreadReceipt(makeTicks('XAUUSD', [0.15, 0.15, 0.20, 0.20, 0.25], 2500, 8), { broker: 'TightBroker', accountType: 'raw' })
  const wide1 = await buildSpreadReceipt(makeTicks('XAUUSD', [0.50, 0.50, 0.60, 0.60, 0.80], 2500, 8), { broker: 'WideBroker', accountType: 'standard' })
  const wide2 = await buildSpreadReceipt(makeTicks('XAUUSD', [1.00, 1.00, 1.00, 1.00, 1.00], 2500, 22), { broker: 'WideBroker', accountType: 'standard' })
  const fx = await buildSpreadReceipt(makeTicks('EURUSD', [0.0001, 0.0001, 0.00015, 0.0002], 1.1, 13), { broker: 'TightBroker', accountType: 'raw' })

  const index = await aggregateSpreadIndex([wide1, fx, tight, wide2])
  assert.equal(index.receiptCount, 4)
  assert.equal(index.symbolCount, 2)
  assert.deepEqual(Object.keys(index.markets), ['EURUSD', 'XAUUSD'])
  assert.equal(index.markets.XAUUSD[0].broker, 'TightBroker')
  assert.equal(index.markets.XAUUSD[1].broker, 'WideBroker')
  assert.equal(index.markets.XAUUSD[1].receipts, 2)
  assert.equal(index.markets.XAUUSD[1].tickCount, 10)
  // WideBroker weighted median bps: (5 * 2.4 + 5 * 4.0) / 10 = 3.2
  assert.equal(index.markets.XAUUSD[1].medianBps, 3.2)
  assert.equal(index.markets.XAUUSD[1].byHour.length, 2)
  // Order of input receipts does not change the canonical index digest.
  const reversed = await aggregateSpreadIndex([wide2, tight, fx, wide1])
  assert.equal(reversed.sha256, index.sha256)
  // Duplicate digest must fail closed.
  await assert.rejects(aggregateSpreadIndex([tight, tight]), /Duplicate/)
})
