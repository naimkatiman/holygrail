import { test } from 'node:test'
import assert from 'node:assert/strict'
import { horizons, windowsByDate } from '../app/horizons.js'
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

test('the four horizon controls compare the same date even near the first fixing',()=>{
  const fixings=rows.map(([d,a,b,c,g])=>[d,a+Math.sin(d)*.05,b,c,g])
  for(const side of [-1,1])for(const steps of [1,5,10,20]){
    const pair='GBP/USD'
    const series=horizons(fixings,{pair,steps,side,limit:.5})
    assert.equal(series.limit,.005)
    for(const span of [1,5,10,20]){
      const actual=new Map(exposures(fixings,pair,1,span,side).map(p=>[p.end,p.change]))
      const expected=fixings.slice(steps).map(([day])=>actual.get(day)??null)
      assert.deepEqual(series[span-1],expected)
    }
  }
})

test('the cash comparison preserves the selected date, side and units across currencies',()=>{
  for(const pair of ['USD/JPY','EUR/USD','USD/MYR','GBP/USD','EUR/MYR'])for(const side of [1,-1]){
    const table=windowsByDate(rows,{pair,units:50000,side})
    assert.deepEqual(Array.from(table.get(4).keys()),[1])
    assert.deepEqual(Array.from(table.get(10).keys()),[1,5,10])
    for(const n of [1,5,10,20]){
      for(const expected of exposures(rows,pair,50000,n,side)){
        assert.deepEqual(table.get(expected.end).get(n),expected)
      }
    }
  }
})
