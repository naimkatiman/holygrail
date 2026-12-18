import { test } from 'node:test'
import assert from 'node:assert/strict'
import { horizons } from '../app/horizons.js'
import { exposures } from '../lib/reference.js'

const rows=Array.from({length:55},(_,i)=>[i,1+i*.0008,4.56+i*.003,160-i*.01,.846+i*.0006])
test('the terrain and the selected return agree at every end date',()=>{
  for(const pair of ['EUR/USD','GBP/USD','USD/JPY','USD/MYR','EUR/MYR']){
    for(const steps of [1,5,10,20])for(const side of [1,-1]){
      const series=horizons(rows,{pair,steps,side})
      const values=exposures(rows,pair,10000,steps,side)
      assert.deepEqual(series[series.active],values.map(p=>p.change))
      for(const [i,line] of series.entries()){
        assert.equal(line.length,values.length)
        assert.equal(line.filter(v=>v===null).length,Math.max(0,i+1-steps))
        assert.ok(line.every(v=>v===null||Number.isFinite(v)))
      }
    }
  }
})
