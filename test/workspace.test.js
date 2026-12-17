import test from 'node:test'
import assert from 'node:assert/strict'
import { example, template } from '../lib/examples.js'
import { loadFiles, available, analyze, views } from '../lib/workspace.js'
import { checkReport, report, rowCSV } from '../lib/reports.js'
import { begin } from '../lib/practice.js'

test('new imports do not mix private and synthetic markets', () => {
  const d=loadFiles({trades:template('trades')})
  assert.equal(d.demo,false)
  assert.equal(d.market,null)
  assert.deepEqual(available(d),{signals:false,lab:false,risk:false,journal:true,replay:false})
  assert.throws(()=>analyze('signals',d))
  assert.throws(()=>loadFiles({signals:template('signals')}),/prices/)
  assert.throws(()=>loadFiles({prices:template('prices'),signals:template('signals','BTCUSDT')}),/matches/)
  const market=loadFiles({prices:template('prices')})
  assert.ok(analyze('lab',market,{rule:'cross'}).rows.length)
  assert.throws(()=>analyze('lab',market),/Select/)
})

test('each report reproduces with the same data and excludes the source rows',async()=>{
  const d=example()
  for (const view of views) {
    const practice=begin(d.market)
    const doc=await report(view,d,{},practice)
    const copy=await report(view,d,{},practice)
    const text=JSON.stringify(doc)
    assert.ok(!text.includes('HG-1001'))
    assert.ok(!text.includes('series'))
    assert.equal(doc.sha256.length,64)
    assert.equal((await checkReport(text,copy)).ok,true)
    assert.equal((await checkReport(text.replace('synthetic','uploaded'),copy)).ok,false)
  }
})

test('changed costs, source or input cannot silently pass the same check',async()=>{
  const d=example()
  const original=JSON.stringify(await report('signals',d))
  const different=await report('signals',d,{costs:{fee:1.25}})
  assert.equal((await checkReport(original,different)).ok,false)
  d.market.bars[0].h+=100
  assert.equal((await checkReport(original,await report('signals',d))).ok,false)
  await assert.rejects(checkReport('[]',different))
  await assert.rejects(checkReport('!bad',different))
  const csv=rowCSV(analyze('signals',d).rows)
  assert.equal(csv.trim().split('\n').length,129)
  assert.ok(!csv.includes('HG-'))
})
