import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyRisk } from '../lib/portfolio.js'
import { recoveryEpisodes, nearestObservation } from '../lib/recovery.js'
const pt=(t,e,flow=0)=>({t,equity:e,balance:e,flow})

test('a deposit cannot recover a linked drawdown and an equal high can',()=>{
 const account=copyRisk([pt(0,100),pt(10,90),pt(20,190,100),pt(48,200),pt(60,220)])
 const r=recoveryEpisodes(account.series)
 assert.equal(r.ranked.length,1)
 const x=r.ranked[0]
 assert.equal(x.peak,0)
 assert.equal(x.trough,1)
 assert.equal(x.recovered,4)
 assert.equal(x.recovery,50)
 assert.equal(x.duration,60)
 const equal=recoveryEpisodes(copyRisk([pt(0,100),pt(4,100),pt(6,80),pt(7,100)]).series)
 assert.equal(equal.ranked[0].peak,1)
 assert.equal(equal.ranked[0].recovered,3)
})

test('deepest and longest recovery are separate and truncated records are not completed',()=>{
 const series=copyRisk([pt(0,100),pt(3,95),pt(50,100),pt(52,70),pt(60,110),pt(75,90)]).series
 const r=recoveryEpisodes(series)
 assert.equal(r.ranked[0].trough,3)
 assert.equal(r.ranked[r.slowest].trough,1)
 const last=r.ranked.find(x=>x.trough===5)
 assert.equal(last.recovered,null)
 assert.equal(last.recovery,null)
 assert.equal(last.end,5)
 assert.equal(recoveryEpisodes(copyRisk([pt(0,100),pt(1,110)]).series).ranked.length,0)
})

test('no extrapolation after depletion or between observation timestamps',()=>{
 const r=copyRisk([pt(0,100),pt(10,60),pt(50,0),pt(100,500,500)])
 const episode=recoveryEpisodes(r.series)
 assert.equal(episode.end,2)
 assert.equal(episode.ranked[0].depth,1)
 assert.equal(episode.slowest,null)
 assert.equal(nearestObservation(r.series,2,25),1)
 assert.equal(nearestObservation(r.series,2,30),1)
 assert.equal(nearestObservation(r.series,2,31),2)
 assert.equal(nearestObservation(r.series,2,120),2)
})
