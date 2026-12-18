import test from 'node:test'
import assert from 'node:assert/strict'
import { evidenceWindow,timeline,bindTimeline } from '../app/timeline.js'
const bar=(i,n)=>({t:i*60000,o:n,h:n+1,l:n-1,c:n})
const market={symbol:'X',step:60000,bars:[bar(0,10),bar(1,11),bar(2,12),bar(3,20),bar(4,5)]}
const row={symbol:'X',id:'1',dir:1,t:60000,entryAt:60000,at:180000,end:300000,
  planned:11,target:13,stop:9,state:'target',exit:13}

test('entry inspector omits candles after the resolution cutoff',()=>{
  const a=evidenceWindow(row,market)
  assert.deepEqual(a,market.bars.slice(0,3))
  const changed=structuredClone(market)
  changed.bars[3].h=100000
  changed.bars[4].l=0
  assert.equal(timeline(row,market),timeline(row,changed))
})

test('a gap at entry shows only the opening observation, never its future range',()=>{
  const s={...row,at:180000,entryAt:180000,exit:20}
  const last=evidenceWindow(s,market).at(-1)
  assert.deepEqual(last,{t:180000,o:20,h:20,l:20,c:20,instant:true})
})

test('no invented market evidence for edited, absent, mismatched and incomplete sources',()=>{
  for (const state of ['missing','edited','gap','different'])assert.equal(timeline({...row,state},market),'')
  assert.equal(timeline(row,{...market,symbol:'Y'}),'')
  assert.equal(timeline(row,null),'')
})

test('price groups preserve extremes, open, close and order across a dense path',()=>{
  const many={...market,bars:Array.from({length:500},(_,i)=>bar(i,i+1))}
  many.bars[21].h=10000
  const packed=evidenceWindow({...row,at:500*60000},many)
  assert.ok(packed.length<=38)
  assert.equal(packed[0].o,1)
  assert.equal(packed.at(-1).c,500)
  assert.equal(Math.max(...packed.map(b=>b.h)),10000)
})

test('the price at the candle close is never labelled with the earlier open time',()=>{
 const html=timeline(row,market)
 assert.match(html,/data-t="180000" data-price="12"/)
 assert.doesNotMatch(html,/data-t="120000" data-price="12"/)
})

test('resolution at the open only shows that price for an opening exit',()=>{
  const s={...row,state:'stop',exit:20}
  const path=evidenceWindow(s,market)
  assert.equal(path.at(-1).instant,true)
  assert.equal(path.at(-1).h,20)
  assert.doesNotMatch(timeline(s,market),/data-t="240000"/)
})

test('opening a timeline under a stationary pointer keeps the last inspected price',()=>{
  const output={textContent:''}
  const cursor={dataset:{radius:'1'},setAttribute(){}}
  const slider={value:0,closest:()=>({dataset:{scope:'signal'}}),setAttribute(){},style:{setProperty(){}}}
  const points=['8.20','9.10'].map((price,i)=>({dataset:{price,t:String(i*60000),x:String(i*100)}}))
  const controls={'#trace-cursor':cursor,'#trace-at':slider,'.trace-readout output':output}
  bindTimeline({querySelector:key=>controls[key],querySelectorAll:()=>points})
  points[0].onpointerenter?.({})
  points[0].onpointermove?.({movementX:0,movementY:0})
  assert.match(output.textContent,/9\.10$/)
  points[0].onpointermove({movementX:2,movementY:0})
  assert.match(output.textContent,/8\.20$/)
  points[1].onclick()
  assert.match(output.textContent,/9\.10$/)
})
