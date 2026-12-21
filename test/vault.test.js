import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layers } from '../app/vault-scene.js'
import { extremes } from '../app/vault.js'
import { copyRisk } from '../lib/portfolio.js'
import { ingot } from '../lib/ingot.js'

test('heights preserve fractional balances and share a true zero',()=>{
 for (const v of [0,1,35.1,499.999,500,1000]){
   const segments=layers(v,1000)
   assert.ok(segments.length<=20)
   assert.ok(Math.abs(segments.reduce((sum,p)=>sum+p.h,0)-v/1000*3)<1e-10)
 }
 assert.equal(layers(0,1000).length,0)
 assert.throws(()=>layers(-1,1000))
 assert.throws(()=>layers(5,4))
 assert.equal(ingot.length,126*9)
 assert.ok(ingot.every(Number.isFinite))
})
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
