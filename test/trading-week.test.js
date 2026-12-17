import test from 'node:test'
import assert from 'node:assert/strict'
import { journal, tradingWeek } from '../lib/portfolio.js'
import { example } from '../lib/examples.js'

test('local day boundaries group by opening time without changing statement totals',()=>{
  const sunday=Date.UTC(2026,11,6,20,0)
  const rows=[{id:1,open:sunday,t:sunday+8*3600000,flags:['quick'],net:-15},
    {id:2,open:sunday+1,t:sunday+8*3600000,flags:[],net:5}]
  assert.equal(tradingWeek(rows).groups[41].net,-10)
  const week=tradingWeek(rows,480)
  assert.equal(week.groups[1].net,-10)
  assert.equal(week.groups[1].items[0],rows[0])
  assert.equal(week.groups[1].wins,1)
  assert.equal(week.groups[1].flags,1)
  assert.equal(week.worst,1)
  assert.equal(week.best,null)
  assert.throws(()=>tradingWeek(rows,1441))
})
test('every position maps to a single clock segment and keeps the original flags',()=>{
  const r=journal(example().trades)
  for(const offset of [-720,0,330,480,840]){
    const {groups}=tradingWeek(r.rows,offset)
    assert.equal(groups.length,42)
    assert.equal(new Set(groups.flatMap(group=>group.items)).size,r.rows.length)
    assert.ok(Math.abs(groups.reduce((sum,g)=>sum+g.net,0)-r.net)<1e-8)
    assert.equal(groups.reduce((sum,g)=>sum+g.flags,0),r.flagged)
  }
})
