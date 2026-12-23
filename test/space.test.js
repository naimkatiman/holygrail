import test from 'node:test'
import assert from 'node:assert/strict'
import { projector, columns, TURN_LIMIT } from '../app/space.js'
import { costLevels, levelScene, valueAt } from '../app/levels.js'
import { rankSample } from '../app/paths.js'
import { niceScale } from '../app/scale.js'
import { example } from '../lib/examples.js'
import { defaults, verifySignals } from '../lib/proof.js'
import { summary } from '../lib/research.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' should equal '+b)

test('equal values keep equal heights at every depth, turn and screen size',()=>{
  for(const [width,height] of [[1170,420],[360,330],[640,210]]) for(let turn=-TURN_LIMIT;turn<=TURN_LIMIT;turn+=5){
    const view=projector({width,height,turn})
    for(const [x,z] of [[0,0],[1,0],[0,1],[1,1],[.3,.7]]) for(const v of [.1,.5,1])
      near(view.at(x,0,z)[1]-view.at(x,v,z)[1],v*view.unit)
    for(const p of [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]]){
      const [x,y]=view.at(...p)
      assert.ok(x>=0&&x<=width&&y>=0&&y<=height,`corner outside at ${width}x${height}, ${turn}`)
    }
  }
})
test('the turn stays inside its limits and facing front removes the slant',()=>{
  assert.equal(projector({width:800,height:400,turn:90}).turn,TURN_LIMIT)
  const front=projector({width:800,height:400,turn:0})
  near(front.at(.2,.4,0)[0],front.at(.2,.4,1)[0])
})
test('losses hang below the zero plane and are painted before it',()=>{
  const svg=columns(projector({width:800,height:400}),[
    {key:'up',tone:'gain',y:.9,box:[0,.1,0,.1]},{key:'down',tone:'loss',y:.1,box:[.5,.6,.5,.6]}],.4)
  assert.ok(svg.indexOf('data-key="down"')<svg.indexOf('space-plane'))
  assert.ok(svg.indexOf('space-plane')<svg.indexOf('data-key="up"'))
})
test('the 1× cost level equals the scored result and 2× equals doubled spread and slippage',()=>{
  const {signals,market}=example()
  const {levels}=costLevels(market,signals,defaults)
  assert.deepEqual(levels.map(l=>l.step),[0,.5,1,1.5,2])
  const current=summary(verifySignals(signals,market,defaults))
  near(levels[2].net,current.net)
  near(levels[4].net,summary(verifySignals(signals,market,{...defaults,spread:defaults.spread*2,slip:defaults.slip*2})).net)
  const start=levels[2].series[0].t,end=levels[2].series.at(-1).t,scene=levelScene(levels,start,end)
  scene.sets.forEach((set,i)=>near(set.mark[1],scene.y(valueAt(levels[i].series,end))))
})
test('cost levels stop at the slider limits and explain a missing comparison',()=>{
  const {signals,market}=example()
  const wide=costLevels(market,signals,{...defaults,spread:15})
  assert.equal(wide.cut,true)
  assert.deepEqual(wide.levels.map(l=>l.step),[0,.5,1])
  assert.match(costLevels(market,signals,{...defaults,spread:0,slip:0}).reason,/nonzero/)
})
test('the drawn stress paths include the chosen rank and both ends',()=>{
  for(const index of [0,1,499,998,999]){
    const ranks=rankSample(index)
    assert.ok(ranks.includes(index)&&ranks.includes(0)&&ranks.includes(999))
    assert.deepEqual(ranks,[...new Set(ranks)].sort((a,b)=>a-b))
  }
})
test('axis ticks cover the data and always include zero when the range crosses it',()=>{
  for(const [low,high] of [[-12.3,57.35],[0,.004],[-250,0],[-3,3]]){
    const {min,max,ticks}=niceScale(low,high,4)
    assert.ok(min<=low&&max>=high&&ticks.includes(0),[low,high,min,max,ticks].join())
  }
})
