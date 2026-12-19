import test from 'node:test'
import assert from 'node:assert/strict'
import {halton,tent,disc,restSample,weight,reveal,pace,toward,bearing,spread,footprint,keepInFrame,worldPerPixel,minHalf,tapped,approach} from '../lib/stage-math.js'

const close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`)
const length=v=>Math.hypot(v[0],v[1],v[2])
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/length(a)/length(b))))

test('halton is the radical inverse and fills the unit interval evenly',()=>{
  assert.deepEqual([1,2,3,4].map(i=>halton(i,2)),[.5,.25,.75,.125])
  close(halton(1,3),1/3);close(halton(4,3),4/9)
  const first=Array.from({length:64},(_,i)=>halton(i+1,2))
  for(let bin=0;bin<8;bin++)assert.equal(first.filter(v=>v>=bin/8&&v<(bin+1)/8).length,8)
})

test('tent stays inside its radius, is centred and symmetric',()=>{
  close(tent(.5),0)
  close(tent(0,1.5),-1.5)
  close(tent(1,1.5),1.5)
  for(const u of [.1,.2,.3,.4])close(tent(u),-tent(1-u),1e-12)
})

test('disc maps the unit square inside the unit disc',()=>{
  for(let i=0;i<50;i++){const [x,y]=disc(halton(i,5),halton(i,7));assert.ok(Math.hypot(x,y)<=1+1e-12)}
  assert.deepEqual(disc(0,0),[0,0])
})

test('sample 0 is the live frame and later samples jitter within a pixel',()=>{
  assert.deepEqual(restSample(0),{x:0,y:0,sun:[0,0],lens:[0,0],turn:0})
  let sx=0,sy=0
  for(let k=1;k<=48;k++){
    const s=restSample(k)
    assert.ok(Math.abs(s.x)<=1&&Math.abs(s.y)<=1)
    assert.ok(Math.hypot(...s.sun)<=1&&Math.hypot(...s.lens)<=1&&s.turn>=0&&s.turn<1)
    sx+=s.x;sy+=s.y
  }
  // Balanced: the mean offset is near the pixel centre.
  assert.ok(Math.abs(sx/48)<.08&&Math.abs(sy/48)<.08)
  assert.ok(Math.abs(restSample(5,2).x)<=2)
})

test('weight makes a running mean and reveal ramps without a step',()=>{
  let mean=0
  const values=[4,8,6,2]
  values.forEach((v,k)=>{mean+=(v-mean)*weight(k)})
  close(mean,5)
  assert.equal(reveal(0),0)
  assert.equal(reveal(12),1)
  assert.equal(reveal(40),1)
  let last=0
  for(let k=1;k<=12;k++){const r=reveal(k);assert.ok(r>last&&r-last<.2);last=r}
})

test('pace grows one at a time, halves on a long frame and never exceeds what is owed',()=>{
  assert.equal(pace(1,16.7,40),2)
  assert.equal(pace(2,33.3,40),3)
  assert.equal(pace(4,16.7,40),4)
  assert.equal(pace(4,60,40),2)
  assert.equal(pace(1,120,40),1)
  assert.equal(pace(3,16.7,2),2)
  assert.equal(pace(3,16.7,0),0)
  assert.equal(pace(4,16.7,40,8),5)
})

test('toward and bearing invert each other',()=>{
  for(const [a,e] of [[0,.5],[1.2,.3],[-2.5,1.1],[3,.05]]){
    const v=toward(a,e)
    close(length(v),1,1e-12)
    const [a2,e2]=bearing(v)
    close(a2,a,1e-9);close(e2,e,1e-9)
  }
  assert.deepEqual(bearing([0,0,0]).map(Math.round),[0,0])
})

test('spread stays inside the cone around the light',()=>{
  const light=toward(-.6,.7)
  for(let k=1;k<40;k++){
    const [a,b]=disc(halton(k,5),halton(k,7))
    const v=spread(light,a,b,.07)
    close(length(v),1,1e-12)
    assert.ok(angle(v,light)<=.0701)
  }
  close(angle(spread(light,0,0,.1),light),0,1e-7)
  // Straight down still has a defined spread.
  assert.ok(angle(spread([0,1,0],1,0,.1),[0,1,0])>.09)
})

test('footprint drops the corners along the light onto the floor',()=>{
  const box=[[-1,0,-1],[1,2,1]]
  const flat=footprint(box,[0,1,0],0)
  assert.equal(flat.length,8)
  for(const p of flat){assert.equal(p[1],0);assert.ok(Math.abs(p[0])===1&&Math.abs(p[2])===1)}
  const slant=footprint(box,normal([1,1,0]),0)
  // A top corner at height 2 lands two units away from the light.
  assert.ok(slant.some(p=>close2(p[0],-3)))
})
function normal(v){const l=length(v);return v.map(x=>x/l)}
function close2(a,b){return Math.abs(a-b)<1e-9}

test('footprint reach shortens the run toward the caster',()=>{
  const box=[[-1,0,-1],[1,2,1]],light=normal([1,1,0])
  const half=footprint(box,light,0,.5)
  // The top corner at height 2 now lands one unit away instead of two.
  assert.ok(half.some(p=>close2(p[0],-2)))
  assert.ok(!half.some(p=>p[0]<-2-1e-9))
})

test('keepInFrame rises first, keeps its side, and never turns to face the camera',()=>{
  const light=toward(-1.2,.5)
  assert.equal(keepInFrame(light,()=>true,0),light)
  // Accept only high lights: the light rises at its own azimuth.
  const high=keepInFrame(light,v=>bearing(v)[1]>.8,0)
  assert.ok(bearing(high)[1]>.8&&bearing(high)[1]<.9)
  close(bearing(high)[0],-1.2,1e-9)
  // Accept only lights within 0.8 rad of the camera: it rises to the limit,
  // then swings only as far as needed.
  const swung=keepInFrame(light,v=>Math.abs(bearing(v)[0])<.8,0)
  close(bearing(swung)[1],1.05,1e-9)
  assert.ok(Math.abs(bearing(swung)[0])<.8)
  // Nothing fits: the highest light, still side radians off the camera axis.
  const last=keepInFrame(light,()=>false,0,1.2,.6)
  close(bearing(last)[1],1.2,1e-9)
  close(bearing(last)[0],-.6,1e-9)
  // A light already closer to the camera than side does not swing at all.
  close(bearing(keepInFrame(toward(-.3,.5),()=>false,0))[0],-.3,1e-9)
})

test('thin bars keep a minimum width on screen',()=>{
  // fov 90 at distance 1 spans 2 units over the height.
  close(worldPerPixel(1,90,200),.01,1e-12)
  close(minHalf(.001,1,90,200,2.5),.0125,1e-12)
  assert.equal(minHalf(.5,1,90,200),.5)
  close(worldPerPixel(1,90,0),2,1e-12)
})

test('tapped tells a tap from a scroll',()=>{
  const at={x:10,y:10,t:0,type:'touch'}
  assert.equal(tapped(at,{x:14,y:13,t:120}),true)
  assert.equal(tapped(at,{x:10,y:40,t:120}),false)
  // A finger that rested and lifted in place is a tap, not a scroll.
  assert.equal(tapped(at,{x:11,y:11,t:900}),true)
  assert.equal(tapped(at,{x:11,y:11,t:5000}),true)
  // An explicit hold limit still refuses a long press.
  assert.equal(tapped(at,{x:11,y:11,t:900},10,500),false)
  assert.equal(tapped({...at,type:'mouse'},{x:10,y:80,t:900}),true)
  assert.equal(tapped(null,at),false)
})

test('approach glides sub-unit quotes and lands within its snap',()=>{
  // A one pip move on EURUSD must take many frames, not one.
  let value=1.0850,frames=0
  while(value!==1.0855&&frames<500){value=approach(value,1.0855,1/60,7);frames++}
  assert.ok(frames>10,`landed in ${frames} frames`)
  // Each frame closes the same share of the gap, whatever the frame rate.
  close(approach(0,1,.1,10),1-Math.exp(-1),1e-12)
  close(approach(approach(0,1,.05,10),1,.05,10),1-Math.exp(-1),1e-12)
  // Within snap it lands; a caller tolerance wins over the default.
  assert.equal(approach(1,1.00005,1/60),1.00005)
  assert.equal(approach(100,100.4,1/60,11,.5),100.4)
  assert.notEqual(approach(100,100.4,1/60),100.4)
})
