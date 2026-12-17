import {patternPanel} from '../app/position-review.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import { journal,positionContext } from '../lib/portfolio.js'

const pos=i=>({id:String(i),symbol:'XAUUSD',open:i*60000,t:i*60000+2000,net:-1,lots:2,hasStop:true})
test('a flagged position only sees earlier same-market closes known when it opened',()=>{
  const data=Array.from({length:30},(_,i)=>pos(i))
  data.push({...pos(30),lots:4})
  data.push({...pos(32),open:20*60000,t:30*60000,net:31})
  data.push({...pos(40),open:29*60000,t:30*60000-1,net:999,symbol:'BTC'})
  const rows=journal(data).rows
  const a=positionContext(rows,'quick')
  assert.equal(a.entry.id,'30')
  assert.equal(a.history.length,20)
  assert.equal(a.prior.id,'29')
  assert.equal(a.elapsed,58000)
  assert.equal(a.ratio,2)
  assert.equal(positionContext(rows,'size').entry,a.entry)
  assert.equal(positionContext(rows,'stop'),null)
  assert.equal(positionContext(rows,'all',0).prior,undefined)
  assert.throws(()=>positionContext(rows,'invalid'))
})
test('review can traverse both ends without extrapolating insufficient history',()=>{
  const rows=journal([{...pos(1),hasStop:false},{...pos(2),hasStop:false}]).rows
  const a=positionContext(rows,'stop',-10)
  assert.equal(a.ratio,null)
  assert.equal(a.cursor,0)
  assert.equal(positionContext(rows,'stop',100).cursor,1)
  assert.equal(positionContext([], 'all'),null)
})

test('entry size is explicitly compared with both the previous size and prior median',()=>{
  const items=Array.from({length:12},(_,i)=>pos(i))
  items[10].lots=3
  items[11].lots=6
  const html=patternPanel({pattern:'size'},journal(items))
  assert.match(html,/2× previous trade · 3× prior median/)
  assert.doesNotMatch(html,/Double size/)
})
