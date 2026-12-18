import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../lib/examples.js'
import { begin,advance } from '../lib/practice.js'
import { analyze } from '../lib/workspace.js'
import { defaults } from '../lib/proof.js'
import { chartData } from '../app/charts.js'
import { replay } from '../app/desk.js'

const data=example()
const practice=begin(data.market)
const ctx={data,view:'replay',controls:{costs:defaults},practice,speed:1,practiceStop:30,practiceReward:1.5,page:0}

test('practice displays the known close time and has no price or timestamps from later observations',()=>{
  const r=analyze('replay',data,ctx.controls,practice)
  const graph=chartData(ctx,r),last=data.market.bars[r.cursor-1]
  const changed=structuredClone(data)
  const now=last.t+data.market.step
  const later=changed.market.bars.slice(r.cursor)
  for(const row of later) {
    row.t+=86400000
    for(const key of ['o','h','l','c'])row[key]*=100
  }
  assert.equal(graph.points.at(-1).t,last.t)
  const html=replay(ctx,r)
  assert.ok(html.includes('14:45 to 15:00 UTC'))
  assert.ok(html.includes(new Date(now).toISOString().replace('T',' ').replace('.000Z',' UTC')))
  const trial=analyze('replay',changed,ctx.controls,practice)
  assert.deepEqual(chartData({...ctx,data:changed},trial),graph)
  assert.equal(replay({...ctx,data:changed},trial),html)
  assert.doesNotMatch(html,/NaN|undefined|Infinity/)
})

test('revealed entry and stop match the practice model and the last step cannot open a trade',()=>{
  const open=advance(practice,data.market,'buy',{...defaults,stopBps:100,reward:3})
  assert.ok(open.position)
  const g=chartData(ctx,open)
  assert.equal(g.fill,open.position.entry)
  assert.equal(g.levels.stop,open.position.signal.stop)
  assert.equal(g.levels.target,open.position.signal.target)
  const end={...practice,cursor:data.market.bars.length}
  const html=replay(ctx,analyze('replay',data,ctx.controls,end))
  assert.match(html,/Session complete/)
  assert.doesNotMatch(html,/data-action="(buy|sell|close-trade)"/)
})
