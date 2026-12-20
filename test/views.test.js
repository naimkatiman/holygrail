import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../lib/examples.js'
import { begin } from '../lib/practice.js'
import { analyze } from '../lib/workspace.js'
import { defaults } from '../lib/proof.js'
import { resultPanel, ledger, strategyControls, research, detail } from '../app/proof-view.js'
import { trader, risk } from '../app/portfolio-view.js'
import { replay } from '../app/desk.js'

const data=example()
const ctx={data,view:'signals',controls:{costs:defaults,rule:'import',fraction:0.3,riskPct:1},page:0,filter:'all',query:'',chart:'result',speed:1,practiceStop:30,practiceReward:1.5}
test('reports render without malformed values and escape injected content',()=>{
  const r=analyze('signals',data)
  const html=resultPanel(ctx,r)+ledger(ctx,r)+strategyControls(ctx)+research(r)+detail(r.rows[0])
  assert.ok(html.includes('126 scored'))
  assert.doesNotMatch(html,/undefined|NaN|Infinity/)
  assert.ok(ledger({...ctx,query:'<img>'},r).includes('&lt;img&gt;'))
  assert.ok(ledger({...ctx,filter:'unscored'},r).includes('Edited'))
})

test('portfolio and practice pages use separate evidence',()=>{
  const j=trader({...ctx,view:'journal'},analyze('journal',data))
  const c=risk({...ctx,view:'risk'},analyze('risk',data))
  const m=replay({...ctx,view:'replay'},analyze('replay',data,{},begin(data.market)))
  assert.match(j,/Position journal/)
  assert.match(c,/Equity minus balance/)
  assert.doesNotMatch(c,/Floating/)
  assert.match(m,/Practice order/)
  assert.doesNotMatch(j+c+m,/undefined|NaN|Infinity/)
})

test('cost changes are labelled and can be restored even without a new score',()=>{
  const r=analyze('signals',data)
  const scope={...ctx,comparison:{net:r.summary.net+1,n:r.summary.n,costs:defaults}}
  assert.match(resultPanel(scope,r),/Down 1.00R/)
  const blank=resultPanel(scope,{...r,summary:{...r.summary,n:0,net:0}})
  assert.match(blank,/undo-costs/)
  assert.match(blank,/→ Unscored/)
  assert.doesNotMatch(blank,/Down [0-9]/)
})

test('Lite always renders a replaceable inspector and clears its actions without scores',()=>{
  const result=analyze('signals',data,ctx.controls)
  const lite={...ctx,lite:true}
  assert.match(resultPanel(lite,result),/id="probe-exit"/)
  const empty=resultPanel(lite,{...result,summary:{...result.summary,n:0,series:[]}})
  assert.match(empty,/class="price-probe" hidden/)
  assert.doesNotMatch(empty,/open-probe|id="probe-exit"/)
})
