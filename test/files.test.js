import test from 'node:test'
import assert from 'node:assert/strict'
import { decode, timestamp, number, table, readMarket } from '../lib/files.js'

test('CSV, quoted multiline cells, tabs, semicolons and BOM', () => {
  assert.deepEqual(table('\uFEFFa,b\r\n1,"a, ""b""\nz"'), [{ a: '1', b: 'a, "b"\nz' }])
  assert.equal(table('one;two\n1;2')[0].two, '2')
  assert.equal(decode(Uint8Array.of(255,254,65,0).buffer), 'A')
  assert.throws(() => decode(Uint8Array.of(255).buffer))
  for (const s of ['a,a\n1,2','a,b\n"a','a,b\n3','a,b\n"x"z,4','a,b\n']) assert.throws(() => table(s))
  assert.throws(() => table('a,b\n1,2\n3,4', 1))
})

test('timestamps apply UTC offset once and reject calendar rollover', () => {
  const utc = Date.UTC(2026,0,2)
  for (const s of ['2026.01.02 08:00:00','2026-01-02T00:00Z','2026-01-02T01:00+01:00',utc,utc/1000]) {
    assert.equal(timestamp(s,480),utc)
  }
  assert.equal(timestamp('2026-01-02 00:00:00.012'),utc + 12)
  for (const s of ['2026.02.29 00:00','2026-01-01 25:30','2026-12-01T11:11+00:99','1/2/2026']) assert.throws(() => timestamp(s))
  for (const s of ['', '12junk', 'NaN','1,000','Infinity','0xff']) assert.throws(() => number(s,'test'))
})

test('MT5 bid/ask input and exact ordering', () => {
  const raw = '<DATE>\t<TIME>\t<BID>\t<ASK>\n2026.02.03\t11:59:59.010\t10\t11\n2026.02.03\t12:00:00.000\t11\t12'
  const m = readMarket(raw,{symbol:'XAU/USD'})
  assert.equal(m.step,0)
  assert.equal(m.bars[0].c,10.5)
  assert.equal(m.symbol,'XAUUSD')
  assert.throws(() => readMarket(raw.replace('11\t12','13\t12'),{symbol:'AAA'}),/ask/)
  assert.throws(() => readMarket(raw.replace('12:00:00.000','11:59:59.010'),{symbol:'AAA'}),/duplicate/)
})

// Invented numbers in the layout of a historical export a trader downloads themselves.
test('day-first exports with a Gmt time or Local time column', () => {
  const utc = Date.UTC(2026,9,18)
  assert.equal(timestamp('18.10.2026 00:00:00.000'),utc)
  assert.equal(timestamp('18.10.2026 08:00:00',480),utc)
  assert.equal(timestamp('18.10.2026 02:00:00.000 GMT+0200',480),utc)
  assert.equal(timestamp('17.10.2026 19:30:00.000 GMT-0430'),utc)
  for (const s of ['31.02.2026 00:00:00','18.13.2026 00:00:00','18.10.2026 00:00:00 GMT+0260','18.10.26 00:00:00']) assert.throws(() => timestamp(s))
  const gmt = 'Gmt time,Open,High,Low,Close,Volume\n18.10.2026 00:00:00.000,1.085,1.0856,1.0848,1.0853,1200.5\n18.10.2026 01:00:00.000,1.0853,1.0859,1.0851,1.0857,980.1'
  const m = readMarket(gmt,{symbol:'EUR/USD',offset:480})
  assert.deepEqual([m.symbol,m.step,m.bars.length,m.bars[0].t],['EURUSD',3600000,2,utc])
  const local = gmt.replace('Gmt time','Local time').replaceAll('.000,','.000 GMT+0200,')
  assert.equal(readMarket(local,{symbol:'EURUSD'}).bars[0].t,utc - 7200000)
  assert.equal(readMarket(gmt.replace('Gmt time','Local time'),{symbol:'EURUSD',offset:480}).bars[0].t,utc - 28800000)
})

test('bars infer the most frequent interval and reject impossible candles', () => {
  const csv = 'time,symbol,open,high,low,close\n1700000000,BTCUSD,3,4,1,2\n1700000060,BTCUSD,4,5,3,5'
  assert.equal(readMarket(csv).step,60000)
  assert.throws(() => readMarket(csv.replace('4,5,3,5','4,5,3,6')),/High/)
  assert.throws(() => readMarket(csv.replace('BTCUSD','BTCUSDT')),/single market/)
  assert.throws(() => readMarket(csv,{interval:90000}),/overlapping/)
})
