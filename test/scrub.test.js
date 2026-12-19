import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scrub } from '../app/scrub.js'

test('a vertical scroll and a canceled touch preserve the inspected date',()=>{
  const host=new EventTarget()
  host.setPointerCapture=()=>{}
  const hits=[]
  const stop=scrub(host,e=>({index:e.clientX}),i=>hits.push(i))
  function send(type,x=0,y=0){
    host.dispatchEvent(Object.assign(new Event('pointer'+type),{
      button:0,pointerType:'touch',pointerId:3,isPrimary:true,clientX:x,clientY:y
    }))
  }
  send('down');send('move',1,22);send('up',2,50)
  send('down');send('cancel');send('up')
  assert.deepEqual(hits,[])
  send('down',6);send('up',6)
  send('down');send('move',9,1);send('move',9,1);send('up',18,1)
  assert.deepEqual(hits,[6,9,18])
  stop()
  send('down');send('up')
  assert.deepEqual(hits,[6,9,18])
})

test('choosing a projected dot consumes the gesture before switching the series',()=>{
  const host=new EventTarget()
  host.setPointerCapture=()=>{}
  const hits=[]
  const stop=scrub(host,()=>({index:4,step:20}),(...hit)=>hits.push(hit))
  for(const type of ['down','move','up'])host.dispatchEvent(Object.assign(new Event('pointer'+type),{
    button:0,pointerType:'mouse',pointerId:1,isPrimary:true,clientX:8,clientY:20
  }))
  assert.deepEqual(hits,[[4,20]])
  stop()
})

test('vertical tilt and horizontal date drags lock independently until release',()=>{
  const host=new EventTarget()
  host.setPointerCapture=()=>{}
  for(const pointerType of ['mouse','touch']){
    const dates=[],tilts=[]
    const stop=scrub(host,(e,markers)=>({index:e.clientX,step:markers?20:undefined}),
      (i,step)=>dates.push([i,step]),()=>distance=>tilts.push(distance))
    const send=(event,x,y)=>host.dispatchEvent(Object.assign(new Event('pointer'+event),{
      button:0,pointerType,pointerId:1,isPrimary:true,clientX:x,clientY:y
    }))
    send('down',10,40);send('move',12,27);send('move',50,23);send('up',53,20)
    assert.deepEqual(tilts,[13,17,20])
    assert.deepEqual(dates,[])
    send('down',10,40);send('move',20,41);send('up',24,6)
    send('down',40,10);send('up',40,10)
    assert.deepEqual(dates,[[20,undefined],[24,undefined],[40,20]])
    assert.equal(tilts.length,3)
    stop()
  }
})

test('the first vertical movement locks the date while a turn tolerates 12px of drift',()=>{
  const host=new EventTarget()
  host.setPointerCapture=()=>{}
  const state=new Set(),camera=[],dates=[]
  host.classList={add:c=>state.add(c),remove:c=>state.delete(c)}
  const stop=scrub(host,()=>({index:8}),i=>dates.push(i),()=> (rise,turn)=>camera.push([rise,turn]))
  const emit=(type,x,y)=>host.dispatchEvent(Object.assign(new Event('pointer'+type),{
    button:0,pointerType:'touch',pointerId:2,isPrimary:true,clientX:x,clientY:y
  }))
  emit('down',50,80)
  emit('move',55,54)
  assert.ok(state.has('fx-orbiting'))
  emit('move',95,46)
  emit('move',24,50)
  emit('cancel',24,50)
  emit('up',20,40)
  assert.deepEqual(camera,[[26,0],[34,33],[30,-14]])
  assert.deepEqual(dates,[])
  assert.equal(state.size,0)
  stop()
})

test('swipes render once per frame with immediate release and no work after cancellation',()=>{
  const host=new EventTarget(),queue=new Map(),dates=[]
  host.setPointerCapture=()=>{}
  host.ownerDocument={defaultView:{
    requestAnimationFrame(fn){queue.set(0,fn);return 0},
    cancelAnimationFrame(id){queue.delete(id)}
  }}
  const stop=scrub(host,e=>({index:e.clientX}),i=>dates.push(i))
  const emit=(type,x)=>host.dispatchEvent(Object.assign(new Event('pointer'+type),{
    button:0,pointerType:'touch',pointerId:3,isPrimary:true,clientX:x,clientY:5
  }))
  emit('down',0);emit('move',20);emit('move',30)
  assert.equal(queue.size,1)
  assert.deepEqual(dates,[])
  const paint=queue.get(0)
  queue.clear()
  paint()
  emit('move',40);emit('up',45)
  assert.deepEqual(dates,[30,45])
  assert.equal(queue.size,0)
  emit('down',0);emit('move',20);emit('cancel',20)
  assert.equal(queue.size,0)
  emit('down',0);emit('move',20)
  stop()
  assert.equal(queue.size,0)
})

test('the touch readout is present only during a horizontal scan',()=>{
  const host=new EventTarget(),active=new Set()
  host.classList={add:name=>active.add(name),remove:name=>active.delete(name)}
  host.setPointerCapture=()=>{}
  const stop=scrub(host,()=>({index:5}),()=>{})
  const emit=(type,x,y)=>host.dispatchEvent(Object.assign(new Event('pointer'+type),{
    button:0,pointerType:'touch',pointerId:4,isPrimary:true,clientX:x,clientY:y
  }))
  for(const end of ['up','cancel']){
    emit('down',10,10)
    emit('move',12,11)
    assert.equal(active.size,0)
    emit('move',30,11)
    assert.ok(active.has('fx-scanning'))
    emit(end,40,10)
    assert.equal(active.size,0)
  }
  emit('down',0,0);emit('move',2,15)
  assert.equal(active.size,0)
  stop()
})
