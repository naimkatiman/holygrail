import test from 'node:test'
import assert from 'node:assert/strict'
import {levels,thin,polarity} from '../lib/levels.js'

const close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`)

test('value levels are round, ascending, inside the range and always include zero',()=>{
  assert.deepEqual(levels(-.022,.013),[-.02,-.01,0,.01])
  assert.deepEqual(levels(0,100),[0,25,50,75,100])
  assert.deepEqual(levels(-3,0),[-3,-2,-1,0])
  for(const [a,b] of [[-.0225,.0134],[0,1],[-7,3],[-1e-4,2e-4],[12,40],[-40,-12],[-.5,.5],[0,.004]]){
    const l=levels(a,b)
    assert.ok(l.length>=3,`${a},${b}: ${l}`)
    assert.ok(l.length<=6,`${a},${b}: ${l}`)
    assert.ok(l.includes(0),`${a},${b} has no zero: ${l}`)
    for(let i=1;i<l.length;i++)assert.ok(l[i]>l[i-1])
    // No floating noise: each level is a clean multiple of the step.
    for(const v of l)assert.equal(v,Number(v.toPrecision(12)))
  }
  // A range away from zero is extended to reach it.
  assert.equal(levels(12,40)[0],0)
  assert.equal(levels(-40,-12).at(-1),0)
  // An empty or flat range still gives three levels around zero.
  assert.deepEqual(levels(0,0),[-1,0,1])
  assert.equal(levels(5,5).length>=3,true)
})

test('labels that would overlap are dropped, first in priority wins',()=>{
  const box=(x,y,w=40,h=16)=>({x,y,w,h})
  assert.deepEqual(thin([box(0,0),box(50,0),box(100,0)]),[0,1,2])
  // The second touches the first within the gap and goes.
  assert.deepEqual(thin([box(0,0),box(42,0),box(90,0)]),[0,2])
  assert.deepEqual(thin([box(0,0),box(42,0),box(90,0)],0),[0,1,2])
  // Priority order, not position order, decides.
  assert.deepEqual(thin([box(42,0),box(0,0),box(90,0)]),[0,2])
  // Separate rows never collide.
  assert.deepEqual(thin([box(0,0),box(0,30)]),[0,1])
  // Missing boxes are skipped, not kept.
  assert.deepEqual(thin([box(0,0),null,box(60,0)]),[0,2])
})

test('gain and loss are told apart by sign, direction and shape, not colour alone',()=>{
  assert.deepEqual(polarity(144),{tone:'gain',sign:'+',direction:'up',shape:'▲',name:'gain'})
  assert.deepEqual(polarity(-144),{tone:'loss',sign:'−',direction:'down',shape:'▼',name:'loss'})
  assert.deepEqual(polarity(0),{tone:'flat',sign:'',direction:'none',shape:'●',name:'no change'})
  assert.equal(polarity(-0).tone,'flat')
  assert.equal(polarity(NaN).tone,'flat')
  close(polarity(1e-12).tone==='gain'?1:0,1)
})
