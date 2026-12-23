import test from 'node:test'
import assert from 'node:assert/strict'
import { cash, change, amount } from '../app/ui.js'
import { sizeHistory } from '../app/size-history.js'
import { risk, trader } from '../app/portfolio-view.js'
import { luckTest } from '../app/proof-view.js'
import { edgeTest, edgeSentence, asBets } from '../lib/edge.js'
import { chartData } from '../app/charts.js'
import { analyze } from '../lib/workspace.js'
import { example } from '../lib/examples.js'

const data=example()
const ctx=view=>({data,view,controls:{},page:0,filter:'all',query:''})

test('gains and losses carry a sign and an unknown value stays unknown',()=>{
  assert.deepEqual([cash(609.44),cash(-12.5),cash(0),cash(NaN)],['+609.44','−12.50',amount(0),'–'])
  assert.deepEqual([change(.056),change(-.196),change(null)],['+5.6%','−19.6%','–'])
})
test('a floating loss keeps its size and is shown as a loss',()=>{
  const r=analyze('risk',data)
  const html=risk(ctx('risk'),r)
  assert.ok(r.worstFloat>0)
  assert.ok(html.includes('>'+cash(-r.worstFloat)+'<'))
  assert.ok(html.includes('>'+change(r.equityReturn)+'<'))
  assert.ok(html.includes('>'+change(-r.maxDD)+'<'))
})
test('the size chart uses the prior median and the counts of the flags',()=>{
  const r=analyze('journal',data)
  const {shown,scale,quick}=sizeHistory(r.rows)
  for(const {row,ratio} of shown)assert.equal(ratio,row.baseline?row.lots/row.baseline:null)
  assert.ok(shown.every(x=>x.ratio==null||x.ratio<=scale.max))
  assert.ok(shown[quick].row.flags.includes('quick'))
  const flag=r.flags.find(x=>x.key==='quick')
  assert.ok(trader(ctx('journal'),r).includes(`${flag.n} <small>of ${flag.coverage}</small>`))
  assert.equal(sizeHistory(Array.from({length:500},()=>r.rows[0])).shown.length,160)
})
test('the luck test keeps every word of its verdict, sentence and caveat',()=>{
  const caveat=' This assumes one version was tried. If you tried 20 settings and kept the best, it needs 20 times the evidence.'
  const row=(net,i)=>({id:'s'+i,t:1000*i,at:1000*i+500,net,risked:1,state:'time'})
  const lots=analyze('signals',data).rows
  for(const rows of [[],[row(-1,1)],[row(1,1),row(-.5,2),row(1,3)],lots]) {
    const text=luckTest({rows}).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
    assert.equal(text,('Luck test '+edgeSentence(edgeTest(asBets(rows)))+caveat).trim())
  }
})
test('a caliper marks the snapshot and exit that hold the headline figure',()=>{
  const r=analyze('risk',data),mark=chartData(ctx('risk'),r).measure
  assert.equal(r.series[mark.index].floating,r.worstFloat)
  const s=analyze('signals',data),fall=chartData({...ctx('signals'),chart:'drawdown'},s)
  assert.equal(fall.points[fall.measure.index].drawdown,-s.summary.drawdown)
  assert.equal(fall.measure.to,-s.summary.drawdown)
})
