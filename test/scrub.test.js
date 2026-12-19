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
