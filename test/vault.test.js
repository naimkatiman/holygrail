import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extremes, settled, reading, timeAxis } from '../app/vault.js'
import { curtainRuns, tagItems } from '../app/risk-flat.js'
import { spoken, recoveryWords, episodeSheet } from '../app/recovery.js'
import { copyRisk } from '../lib/portfolio.js'
import { recoveryEpisodes } from '../lib/recovery.js'
import { example } from '../lib/examples.js'

const account=rows=>rows.map(([balance,equity,flow],t)=>({t:t*3600000,balance,equity,flow}))

test('largest open loss, worst linked drawdown and cash flow locate the correct raw samples',()=>{
 const points=account([[100,100,0],[90,65,0],[200,155,110],[180,180,-20]])
 const stats=copyRisk(points)
 const result=extremes(points,stats.series)
 assert.equal(result.loss,2)
 assert.equal(result.drawdown,2)
 assert.equal(result.flow,2)
 assert.equal(result.latest,3)
 const mixed=points.concat({t:4,equity:-11,balance:85,flow:0})
 assert.equal(extremes(mixed,copyRisk(mixed).series).min,-11)
})

test('a drawdown residue from floating point reads as back at the peak, as lib/recovery.js counts it',()=>{
 const points=account([[1000,1000,0],[1000,908,0],[1000,1000,0]])
 const {series}=copyRisk(points)
 assert.ok(series[2].dd>0&&series[2].dd<=1e-12,'copyRisk leaves a residue here')
 assert.equal(recoveryEpisodes(series).ranked[0].recovered,2)
 assert.equal(settled(series[2].dd),0)
 const back=reading('recovery',points[2],series[2])
 assert.equal(back.figure,'0.0%')
 assert.equal(back.unit,'at peak')
 assert.ok(!(back.sign<0),'not drawn as a loss')
 const low=reading('recovery',points[1],series[1])
 assert.equal(low.figure,'-9.2%')
 assert.ok(low.sign<0)
 // A residue alone never earns a drawdown mark.
 const flat=account([[1000,1000,0],[1000,1000,0]])
 const rows=copyRisk(flat).series.map(row=>({...row,dd:1e-16}))
 assert.equal(extremes(flat,rows).drawdown,null)
})

test('the open loss carries one sign and one named percentage everywhere',()=>{
 const points=example().equity,r=copyRisk(points)
 const worst=extremes(points,r.series).loss
 const s=reading('balance',points[worst],r.series[worst])
 assert.equal(s.figure,'-1,851.12')
 assert.equal(s.unit,'below balance')
 assert.equal(s.rate,'-18.6% of balance')
 assert.equal(s.rate.slice(0,5),'-'+(r.floatRate*100).toFixed(1))
 const even=reading('balance',{balance:100,equity:100},r.series[0])
 assert.equal(even.rate,'')
 assert.equal(even.unit,'equity = balance')
})

test('the time axis labels whole periods from the first snapshot, notches stay under 60',()=>{
 const points=example().equity,axis=timeAxis(points.map(p=>p.t))
 assert.ok(axis.ticks.length>0&&axis.ticks.length<=60)
 assert.equal(axis.labels.narrow[0].i,0)
 assert.equal(axis.labels.narrow[0].text,'05 Jan')
 assert.ok(axis.labels.narrow.length<=4&&axis.labels.narrow.length>=3)
 assert.ok(axis.labels.wide.length<=8&&axis.labels.wide.length>axis.labels.narrow.length)
 for(const list of [axis.labels.narrow,axis.labels.wide]){
   const at=list.map(l=>l.i).sort((a,b)=>a-b)
   assert.equal(new Set(at).size,at.length)
 }
 // A year of daily snapshots steps up to months.
 const year=Array.from({length:365},(_,i)=>Date.UTC(2025,0,1)+i*86400000)
 const long=timeAxis(year)
 assert.ok(long.ticks.length<=60)
 assert.match(long.labels.narrow.at(-1).text,/2025/)
})

test('the hanging mass splits at every crossing of the balance line and skips unknown values',()=>{
 const runs=curtainRuns([0,-2,-4,2,NaN,-1,-1],i=>i,v=>v)
 assert.equal(runs.length,3)
 assert.deepEqual(runs.map(r=>r.sign),[-1,1,-1])
 // The crossing between -4 and 2 lies two thirds of the way along.
 assert.ok(Math.abs(runs[0].at(-1)[0]-(2+4/6))<1e-12)
 assert.equal(runs[0].at(-1)[1],0)
 assert.equal(runs[1][0][1],0)
 const big=curtainRuns(Array.from({length:5000},(_,i)=>-Math.abs(Math.sin(i/300))-.01),i=>i,v=>v)
 assert.ok(big.reduce((n,r)=>n+r.length,0)<=730)
})

test('chips claim space in a fixed order and name the equity edge away from the worst moment',()=>{
 const items=tagItems({hover:'h',worst:'w',recover:'r',flow:'f',equity:'e'},{worst:3,episode:{},flow:null,named:7,n:9},{edge:i=>[i,0],top:i=>[i,1],bracket:()=>[5,5]},-1)
 assert.deepEqual(items.map(x=>x.node),['h','w','r','f','e'])
 assert.equal(items[0].at,null)
 assert.deepEqual(items[4].at,[7,0])
 assert.equal(items[3].at,null)
})

test('recovery is said in plain words, low to recovery, the span the Slowest shortcut ranks by',()=>{
 assert.equal(spoken(2*86400000),'2 days')
 assert.equal(spoken(140*3600000),'5 days 20 hours')
 assert.equal(spoken(3600000),'1 hour')
 assert.equal(spoken(30000),'under a minute')
 assert.equal(spoken(null),'not observed')
 const points=example().equity,r=copyRisk(points)
 const {ranked}=recoveryEpisodes(r.series)
 assert.equal(recoveryWords(r.series,ranked[0]),'Recovered in 2 days')
 const open={trough:1,end:3,recovered:null}
 assert.equal(recoveryWords([{t:0},{t:0},{t:0},{t:2*3600000}],open),'Not recovered after 2 hours')
})

test('the decline shortcuts keep their own focus targets when the deepest is also the slowest',()=>{
 const points=account([[100,100,0],[100,80,0],[100,100,0],[100,99,0]])
 const r=copyRisk(points)
 const html=episodeSheet(r,0)
 assert.match(html,/data-shortcut="deepest"/)
 assert.match(html,/data-shortcut="slowest"/)
 assert.equal((html.match(/data-shortcut=/g)||[]).length,2)
})
