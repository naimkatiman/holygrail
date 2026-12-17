import test from 'node:test'
import assert from 'node:assert/strict'
import { chartData, canExtrude } from '../app/charts.js'
import { analyze, views } from '../lib/workspace.js'
import { example } from '../lib/examples.js'
import { begin } from '../lib/practice.js'

test('only numerical two-edge cost curves are eligible for the WebGL cost chart',()=>{
  const data=example()
  for(const view of views){
    const r=analyze(view,data,{rule:'import'},begin(data.market))
    const spec=chartData({view,chart:'3d',data},r)
    assert.equal(canExtrude(spec),view==='signals'||view==='lab',view)
    assert.equal(canExtrude(chartData({view,chart:'drawdown',data},r)),false)
    assert.equal(canExtrude({...spec,points:[{net:3},{net:1}]}),false)
    assert.equal(canExtrude({...spec,points:[]}),false)
  }
})
