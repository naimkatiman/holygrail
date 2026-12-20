import test from 'node:test'
import assert from 'node:assert/strict'
import {decide,along,keyStep,steer,clampView,pinch,chipAt,holds,frameGate} from '../lib/gesture.js'

const close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`)

test('the first 7 px decide: sideways scrubs, vertical belongs to the page',()=>{
  assert.equal(decide(0,0),null)
  assert.equal(decide(6,-6),null)
  assert.equal(decide(7,2),'scrub')
  assert.equal(decide(-9,4),'scrub')
  assert.equal(decide(2,7),'page')
  assert.equal(decide(3,-12),'page')
  // A perfect diagonal goes to the page: scrolling is never stolen by a doubt.
  assert.equal(decide(8,8),'page')
  assert.equal(decide(-8,-8),'page')
  assert.equal(decide(4,3,5),null)
  assert.equal(decide(5,3,5),'scrub')
})

test('a position along the axis is 0 at its start, 1 at its end and clamped',()=>{
  close(along(10,50,10,50,110,50),0)
  close(along(110,0,10,50,110,50),1)
  close(along(60,999,10,50,110,50),.5)
  assert.equal(along(-40,50,10,50,110,50),0)
  assert.equal(along(400,50,10,50,110,50),1)
  close(along(-40,50,10,50,110,50,false),-.5)
  // A slanted axis from perspective: the point is projected onto it.
  close(along(50,50,0,0,100,100),.5)
  // A degenerate axis never divides by zero.
  assert.equal(along(5,5,3,3,3,3),0)
})

test('keys step the same axis by stops, Home and End jump to its ends',()=>{
  const p=i=>i/10
  close(keyStep('ArrowRight',p(3),11),p(4))
  close(keyStep('ArrowUp',p(3),11),p(4))
  close(keyStep('ArrowLeft',p(3),11),p(2))
  close(keyStep('ArrowDown',p(3),11),p(2))
  assert.equal(keyStep('Home',p(3),11),0)
  assert.equal(keyStep('End',p(3),11),1)
  close(keyStep('PageUp',p(3),11,5),p(8))
  close(keyStep('PageDown',p(3),11,5),0)
  assert.equal(keyStep('ArrowRight',1,11),1)
  assert.equal(keyStep('ArrowLeft',0,11),0)
  assert.equal(keyStep('Enter',p(3),11),null)
  // A position between stops lands on the nearest stop first.
  close(keyStep('ArrowRight',.33,11),.4)
  // One stop: every key stays on it.
  assert.equal(keyStep('ArrowRight',0,1),0)
})

test('one finger tilts at once and steers only past a 12 px dead zone',()=>{
  assert.deepEqual(steer(0,0),[0,0])
  assert.deepEqual(steer(11,-40),[0,-40])
  assert.deepEqual(steer(-12,30),[0,30])
  assert.deepEqual(steer(20,5),[8,5])
  assert.deepEqual(steer(-32,0),[-20,0])
  assert.deepEqual(steer(30,0,20),[10,0])
})

test('the explore camera stays inside its limits',()=>{
  const limits={azimuth:1,low:-.2,high:.8,near:.5,far:1.6}
  assert.deepEqual(clampView({azimuth:2,elevation:-1,zoom:.1},limits),{azimuth:1,elevation:-.2,zoom:.5})
  assert.deepEqual(clampView({azimuth:-2,elevation:2,zoom:9},limits),{azimuth:-1,elevation:.8,zoom:1.6})
  assert.deepEqual(clampView({azimuth:.3,elevation:.1,zoom:1},limits),{azimuth:.3,elevation:.1,zoom:1})
})

test('a pinch zooms by the ratio of finger spans, within limits',()=>{
  close(pinch(1,100,200,.5,1.6),.5)
  close(pinch(1,200,160,.5,1.6),1.25)
  close(pinch(1.2,100,50,.5,1.6),1.6)
  close(pinch(1,0,50,.5,1.6),1)
})

test('the chip sits above the contact point, inside the safe box, never under the thumb',()=>{
  const box={left:0,top:64,right:390,bottom:780}
  // Room above: centred over the finger, its bottom lift px above it.
  let c=chipAt(200,500,120,60,box,{lift:56,gap:8})
  assert.deepEqual(c,{x:140,y:384,side:'above'})
  // Near an edge: slides sideways but stays above.
  c=chipAt(20,500,120,60,box,{lift:56,gap:8})
  assert.equal(c.x,8);assert.equal(c.side,'above')
  c=chipAt(385,500,120,60,box,{lift:56,gap:8})
  assert.equal(c.x,390-8-120)
  // Too close to the top bar: beside the finger, on the side with room, clear of it.
  c=chipAt(100,120,120,60,box,{lift:56,gap:8})
  assert.equal(c.side,'right')
  assert.ok(c.x>=100+28,'clear of the finger')
  assert.ok(c.y>=72&&c.y+60<=772)
  c=chipAt(330,120,120,60,box,{lift:56,gap:8})
  assert.equal(c.side,'left')
  assert.ok(c.x+120<=330-28)
  // Never outside the safe box, whatever the contact point.
  for(const [x,y] of [[0,0],[390,844],[195,64],[-50,400],[500,900]]){
    const p=chipAt(x,y,120,60,box,{lift:56,gap:8})
    assert.ok(p.x>=8&&p.x+120<=382&&p.y>=72&&p.y+60<=772,JSON.stringify([x,y,p]))
  }
  // A chip wider than the box is pinned to its left edge.
  assert.equal(chipAt(100,500,500,60,box).x,8)
})

test('the scrub keeps a touch from the page only while one finger scrubs',()=>{
  assert.equal(holds('scrub',1),true)
  // A second finger is a pinch: the browser zooms the page, the view does nothing.
  assert.equal(holds('scrub',2),false)
  assert.equal(holds('scrub',3),false)
  assert.equal(holds(null,1),false)
  assert.equal(holds('page',1),false)
  assert.equal(holds(undefined,1),false)
})

// A display frame: input first, then the frame's callbacks (as Chrome orders
// rAF-aligned input), or input inside the first callback (a rAF-driven finger).
function frames(){
  let list=[]
  const schedule=f=>list.push(f)
  const run=()=>{const now=list;list=[];for(const f of now)f()}
  return {schedule,run,get pending(){return list.length}}
}

test('the frame gate applies the newest move in every frame with input, never a frame late',()=>{
  for(const perFrame of [1,2,3]){
    for(const inside of [false,true]){
      const f=frames(),applied=[]
      let frame=0,x=0
      const gate=frameGate(v=>applied.push([frame,v]),f.schedule)
      const send=()=>{for(let k=0;k<perFrame;k++){x+=5;gate.feed(x)}}
      // A rAF-driven finger books its next frame before it moves, so it runs
      // ahead of whatever the gate books.
      const drive=()=>{if(frame<30)f.schedule(drive);send()}
      if(inside)f.schedule(drive)
      for(frame=1;frame<=30;frame++){
        if(!inside)send()
        f.run()
      }
      const label=perFrame+' per frame, '+(inside?'inside':'before')+' callbacks'
      for(let n=1;n<=30;n++){
        const here=applied.filter(a=>a[0]===n)
        assert.ok(here.length>=1,label+': nothing applied in frame '+n)
        // The first frame of a burst shows its first move; from then on every
        // frame shows the newest one.
        if(n>1)assert.equal(here.at(-1)[1],n*perFrame*5,label+': frame '+n+' ended behind the finger')
      }
      // At rest the gate opens again: the next move goes at once.
      f.run();f.run()
      const before=applied.length
      gate.feed(999,99)
      assert.equal(applied.length,before+1,label)
    }
  }
})

test('a dropped gate forgets its queued move',()=>{
  const f=frames(),applied=[]
  const gate=frameGate(v=>applied.push(v),f.schedule)
  gate.feed(1);gate.feed(2);gate.drop()
  f.run();f.run()
  assert.deepEqual(applied,[1])
})
