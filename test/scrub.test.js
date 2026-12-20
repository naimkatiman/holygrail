import test from 'node:test'
import assert from 'node:assert/strict'
import { scrubber } from '../app/scrub.js'

// A small fake host: enough of the DOM for the scrubber's pointer, touch and
// key paths. Frames run when the test says so.
function surface(){
  const frames=[]
  const node=()=>{
    const el=new EventTarget()
    const attrs={}
    Object.assign(el,{dataset:{},tabIndex:-1,
      classList:{set:new Set(),add(n){this.set.add(n)},remove(n){this.set.delete(n)},contains(n){return this.set.has(n)}},
      setAttribute(n,v){attrs[n]=String(v)},removeAttribute(n){delete attrs[n]},getAttribute(n){return n in attrs?attrs[n]:null},
      getBoundingClientRect:()=>({left:0,top:0,right:300,bottom:100,width:300,height:100}),
      setPointerCapture(){},captured:null})
    el.setPointerCapture=id=>{el.captured=id}
    return el
  }
  const host=node()
  host.ownerDocument={defaultView:{requestAnimationFrame:f=>frames.push(f)}}
  const run=()=>{const now=frames.splice(0);for(const f of now)f()}
  return {host,node,run}
}
const fire=(target,type,props={})=>{
  const event=new Event(type,{cancelable:true,bubbles:true})
  Object.assign(event,{pointerId:1,isPrimary:true,pointerType:'touch',button:type==='pointermove'?-1:0,buttons:1,clientX:0,clientY:50,...props})
  target.dispatchEvent(event)
  return event
}
function record(extra={}){
  const log=[]
  let at=.5
  const options={span:()=>[0,50,300,50],position:()=>at,steps:()=>11,
    start:p=>log.push(['start',+p.toFixed(2)]),move:p=>{at=p;log.push(['move',+p.toFixed(2)])},end:p=>log.push(['end',+p.toFixed(2)]),
    tap:p=>log.push(['tap',+p.toFixed(2)]),...extra}
  return {log,options}
}

test('a sideways finger scrubs and keeps the page out of it',()=>{
  const {host,run}=surface(),{log,options}=record()
  scrubber(host,options)
  fire(host,'pointerdown',{clientX:150})
  fire(host,'pointermove',{clientX:160})
  run()
  fire(host,'pointermove',{clientX:180})
  const touch=fire(host,'touchmove',{touches:[{}]})
  assert.equal(touch.defaultPrevented,true)
  fire(host,'pointerup',{clientX:180})
  assert.deepEqual(log.map(e=>e[0]),['start','move','end'])
})

test('a finger tap the scrubber took is not also clicked on whatever glides under it',()=>{
  // The selection moves the chips; the click a browser makes after touchend
  // would land on a chip that just arrived under the finger.
  const {host,node}=surface(),chip=node(),{log,options}=record({relay:[chip]})
  scrubber(host,options)
  fire(host,'pointerdown',{clientX:150})
  fire(host,'pointerup',{clientX:150})
  assert.deepEqual(log,[['tap',.5]])
  assert.equal(fire(host,'touchend',{touches:[]}).defaultPrevented,true)
  // Only that tap: a scroll, and a tap on a relayed chip, keep their default.
  fire(host,'pointerdown',{clientX:150})
  fire(host,'pointermove',{clientX:150,clientY:90})
  fire(host,'pointercancel',{clientX:150,clientY:90})
  assert.equal(fire(host,'touchend',{touches:[]}).defaultPrevented,false)
  fire(chip,'pointerdown',{clientX:100})
  fire(chip,'pointerup',{clientX:100})
  assert.equal(fire(chip,'touchend',{touches:[]}).defaultPrevented,false)
  // A mouse tap has no touchend and keeps its click.
  fire(host,'pointerdown',{clientX:120,pointerType:'mouse'})
  fire(host,'pointerup',{clientX:120,pointerType:'mouse'})
  assert.equal(fire(host,'touchend',{touches:[]}).defaultPrevented,false)
})

test('a second finger turns the press into a pinch for the browser and never selects',()=>{
  // Both fingers land together, then spread sideways.
  const {host,run}=surface(),{log,options}=record()
  scrubber(host,options)
  fire(host,'pointerdown',{clientX:150,pointerId:1})
  fire(host,'pointerdown',{clientX:190,pointerId:2,isPrimary:false})
  for(let k=1;k<=8;k++){
    fire(host,'pointermove',{clientX:150-k*9,pointerId:1})
    fire(host,'pointermove',{clientX:190+k*9,pointerId:2,isPrimary:false})
    const touch=fire(host,'touchmove',{touches:[{},{}]})
    assert.equal(touch.defaultPrevented,false,'the page may zoom')
    run()
  }
  fire(host,'pointerup',{clientX:78,pointerId:1})
  fire(host,'pointerup',{clientX:262,pointerId:2,isPrimary:false})
  assert.deepEqual(log,[])
  assert.equal(host.dataset.gesture,undefined)
})

test('a second finger that lands during a scrub ends it where it stood',()=>{
  const {host,run}=surface(),{log,options}=record()
  scrubber(host,options)
  fire(host,'pointerdown',{clientX:150})
  fire(host,'pointermove',{clientX:180})
  run()
  // Its own pointerdown may land on a chip outside the host: the touch list still tells.
  const touch=fire(host,'touchmove',{touches:[{},{}]})
  assert.equal(touch.defaultPrevented,false)
  fire(host,'pointermove',{clientX:60})
  run()
  fire(host,'pointerup',{clientX:60})
  assert.deepEqual(log,[['start',.6],['end',.6]])
})

test('a key burst cut short by destroy still ends, so a silenced view speaks again',()=>{
  const {host}=surface()
  let quiet=false
  const {log,options}=record({start(){quiet=true},end(p){quiet=false;log.push(['end',+p.toFixed(2)])}})
  const scrub=scrubber(host,options)
  fire(host,'keydown',{key:'ArrowLeft'})
  assert.equal(quiet,true)
  scrub.destroy()
  assert.equal(quiet,false)
  assert.deepEqual(log,[['move',.4],['end',.4]])
})

test('explore taking the host mid-scrub ends the scrub',()=>{
  const {host,run}=surface(),{log,options}=record()
  const scrub=scrubber(host,options)
  fire(host,'pointerdown',{clientX:150})
  fire(host,'pointermove',{clientX:180})
  run()
  scrub.pause(true)
  assert.deepEqual(log.at(-1),['end',.6])
  assert.equal(scrub.active,false)
  fire(host,'pointermove',{clientX:240})
  fire(host,'pointerup',{clientX:240})
  assert.equal(log.length,2)
})

test('a press on a relayed chip scrubs when it goes sideways and stays a click when it does not',()=>{
  const {host,node,run}=surface(),chip=node(),{log,options}=record({relay:[chip]})
  const scrub=scrubber(host,options)
  assert.equal(chip.classList.contains('stage-relay'),true)
  // A tap is the chip's own click: the scrubber does not select under it.
  fire(chip,'pointerdown',{clientX:100})
  fire(chip,'pointerup',{clientX:101})
  assert.deepEqual(log,[])
  // A mouse press does not take the pointer from the chip before it travels.
  fire(chip,'pointerdown',{clientX:100,pointerType:'mouse',pointerId:4})
  assert.equal(host.captured,null)
  fire(chip,'pointerup',{clientX:100,pointerType:'mouse',pointerId:4})
  // Sideways from the chip: a scrub that the host holds from then on.
  fire(chip,'pointerdown',{clientX:100})
  fire(chip,'pointermove',{clientX:120})
  assert.equal(host.captured,1)
  run()
  fire(host,'pointermove',{clientX:150})
  fire(host,'pointerup',{clientX:150})
  assert.deepEqual(log.map(e=>e[0]),['start','move','end'])
  // Vertical from the chip belongs to the page.
  log.length=0
  fire(chip,'pointerdown',{clientX:100,clientY:50})
  fire(chip,'pointermove',{clientX:101,clientY:70})
  assert.equal(fire(chip,'touchmove',{touches:[{}]}).defaultPrevented,false)
  fire(chip,'pointerup',{clientX:101,clientY:90})
  assert.deepEqual(log,[])
  scrub.destroy()
  assert.equal(chip.classList.contains('stage-relay'),false)
})
