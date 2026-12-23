import test from 'node:test'
import assert from 'node:assert/strict'
import { cash, change, amount } from '../app/ui.js'
import { sizeHistory } from '../app/size-history.js'
import { risk, trader } from '../app/portfolio-view.js'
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
