import test from 'node:test'
import assert from 'node:assert/strict'
import * as levels from '../app/levels.js'
import { defaults } from '../lib/proof.js'
import { example } from '../lib/examples.js'

// The example candles as simultaneous quotes, one basis point apart.
function quotes(market) {
  return {...market,step:0,bars:market.bars.map(b=>({t:b.t,o:b.o,h:b.o,l:b.o,c:b.o,bid:b.o*.99995,ask:b.o*1.00005}))}
}

test('with bid and ask quotes the recorded spread is charged at every level, and the words say so',()=>{
  const {market,signals}=example()
  const {levels:runs}=levels.costLevels(quotes(market),signals,{...defaults,fee:0,gap:900})
  const none=runs.find(l=>l.step===0)
  assert.ok(none.n>0)
  assert.ok(none.cost>0,'the spread is still deducted at 0×')
  assert.deepEqual([0,.5,1,1.5,2].map(step=>levels.levelName(step,true)),
    ['No slippage','0.5× slippage','Your costs','1.5× slippage','2× slippage'])
  const caption=levels.levelsSlot(true)
  assert.match(caption,/Depth = multiple of your slippage\. Recorded spread, fee and delay stay fixed\./)
  assert.doesNotMatch(caption,/spread and slippage/)
})

test('with candles both the spread and the slippage change, and the words are as before',()=>{
  const {market,signals}=example()
  const none=levels.costLevels(market,signals,{...defaults,fee:0}).levels.find(l=>l.step===0)
  assert.ok(Math.abs(none.cost)<1e-9)
  assert.deepEqual([0,.5,1,2].map(step=>levels.levelName(step,false)),
    ['No spread or slippage','0.5× costs','Your costs','2× costs'])
  assert.match(levels.levelsSlot(false),/Depth = multiple of your spread and slippage\. Fee and delay stay fixed\./)
})
