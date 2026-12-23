import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extremes, vaultPanel } from '../app/vault.js'
import { copyRisk } from '../lib/portfolio.js'
import { example } from '../lib/examples.js'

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

test('the balance and equity amounts are not hidden inside a picture',()=>{
 const {equity}=example()
 const html=vaultPanel({data:{equity}},copyRisk(equity))
 const pair=html.match(/<div class="vault-pair"[^>]*>/)[0]
 assert.match(pair,/role="group"/)
 assert.match(pair,/aria-label="[^"]+"/)
 assert.doesNotMatch(html,/role="img"/)
 for(const key of ['balance','equity','gap'])assert.ok(html.includes('<b data-'+key+'>'))
})
