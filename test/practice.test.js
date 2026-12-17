import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, advance } from '../lib/practice.js'

const bar=(i,o=100)=>({t:i*60000,o,c:o,h:o,l:o})
const market={symbol:'TEST',step:60000,bars:[bar(0),bar(1),bar(2),bar(3,100.5),bar(4,101)]}
const controls={spread:0,slip:0,fee:0,stopBps:100,reward:2}
test('a manual close takes the next open with no lookahead',()=>{
  const a=begin(market,2)
  const b=advance(a,market,'buy',controls)
  assert.equal(b.position.entry,100)
  assert.equal(b.cursor,3)
  assert.throws(()=>advance(b,market,'sell'))
  const changed={...market,bars:market.bars.map((x,i)=>i===3?{...x,h:110,l:90}:x)}
  assert.deepEqual(advance(a,changed,'buy',controls),b)
  assert.equal(advance(b,changed,'close').history[0].net,0.5)
  assert.equal(advance(b,changed).history[0].state,'ambiguous')
  assert.equal(a.history.length,0)
})

test('gaps, open positions at EOF and impossible controls stay explicit',()=>{
  const gap={...market,bars:[bar(0),bar(1),bar(7,100),bar(8)]}
  const r=advance(begin(gap,2),gap,'buy',controls)
  assert.equal(r.history[0].state,'gap')
  const end=advance(begin(market,4),market,'buy',controls)
  assert.equal(end.history[0].state,'unfinished')
  assert.throws(()=>advance(end,market))
  assert.throws(()=>advance(begin(market),market,'close'))
  assert.throws(()=>begin(market,5))
})

test('automatic stop takes priority over a close across a price jump',()=>{
  const m={...market,bars:[bar(0),bar(1),bar(2),bar(3,103)]}
  const a=advance(begin(m,2),m,'sell',controls)
  assert.equal(advance(a,m,'close').history[0].net,-3)
})
