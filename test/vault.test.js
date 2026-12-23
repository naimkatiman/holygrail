import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extremes } from '../app/vault.js'
import { copyRisk } from '../lib/portfolio.js'

test('largest open loss, worst linked drawdown and cash flow locate the correct raw samples',()=>{
 const points=[[100,100,0],[90,65,0],[200,155,110],[180,180,-20]]
   .map(([balance,equity,flow],t)=>({t,balance,equity,flow}))
 const stats=copyRisk(points)
 const result=extremes(points,stats.series)
 assert.equal(result.loss,2)
 assert.equal(result.drawdown,2)
 assert.equal(result.flow,2)
 assert.equal(result.latest,3)
 const mixed=points.concat({t:4,equity:-11,balance:85,flow:0})
 assert.equal(extremes(mixed,copyRisk(mixed).series).min,-11)
})
