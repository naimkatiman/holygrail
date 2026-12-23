import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { connectDrop } from '../app/drop.js'
import { ledger } from '../app/proof-view.js'
import { analyze } from '../lib/workspace.js'
import { example } from '../lib/examples.js'

// Just enough of an element for closest() with class selectors.
function element(name,parent=null) {
  const names=new Set([name])
  return {
    classList:{add:x=>names.add(x),remove:x=>names.delete(x),contains:x=>names.has(x)},
    closest(selector){
      return selector.split(',').some(s=>names.has(s.trim().slice(1)))?this:parent?.closest(selector)??null
    }
  }
}

function drag(host,type,over,extra={}) {
  const event=new Event(type,{cancelable:true})
  const dataTransfer={types:['Files'],files:['signals.csv'],dropEffect:'unset',...extra}
  Object.defineProperties(event,{target:{value:over},dataTransfer:{value:dataTransfer},relatedTarget:{value:null}})
  // Node retargets a dispatched event, so call the listeners with this one.
  for(const run of host.listeners[type])run(event)
  return event
}

function setup(ready=()=>true) {
  const got=[],listeners={dragover:[],dragleave:[],drop:[]}
  const host={listeners,addEventListener:(type,run)=>listeners[type].push(run)}
  connectDrop(host,{ready,receive:files=>got.push(files)})
  return {host,got}
}

test('the bar that asks for a file takes one, and shows it while the file is over it',()=>{
  const data=example(),r=analyze('signals',data)
  const html=ledger({view:'signals',filter:'all',query:'',page:0,controls:{costs:r.settings},data},r)
  const name=html.split('Drop CSV or Telegram JSON')[0].match(/.*<button class="([^"]+)"/s)[1]
  const {host,got}=setup(),bar=element(name,element('ledger')),icon=element('icon',bar)
  assert.equal(drag(host,'dragover',icon).dataTransfer.dropEffect,'copy')
  assert.ok(bar.classList.contains('receiving'))
  assert.ok(drag(host,'drop',icon).defaultPrevented)
  assert.deepEqual(got,[['signals.csv']])
  assert.equal(bar.classList.contains('receiving'),false)
})

test('the result area still takes files, one zone is lit at a time and a miss opens nothing',()=>{
  const {host,got}=setup(),stage=element('stage'),bar=element('drop-hint'),other=element('ledger')
  drag(host,'dragover',stage)
  assert.ok(stage.classList.contains('receiving'))
  drag(host,'dragover',bar)
  assert.equal(stage.classList.contains('receiving'),false)
  assert.equal(drag(host,'dragover',other).dataTransfer.dropEffect,'none')
  assert.equal(bar.classList.contains('receiving'),false)
  assert.ok(drag(host,'drop',other).defaultPrevented)
  assert.equal(got.length,0)
  drag(host,'drop',stage)
  assert.equal(got.length,1)
  drag(host,'dragover',stage)
  drag(host,'dragleave',stage)
  assert.equal(stage.classList.contains('receiving'),false)
})

test('other drags and other views are left alone',()=>{
  const {host,got}=setup(()=>false),stage=element('stage')
  assert.equal(drag(host,'drop',stage).defaultPrevented,false)
  const open=setup()
  assert.equal(drag(open.host,'drop',stage,{types:['text/plain']}).defaultPrevented,false)
  assert.equal(got.length+open.got.length,0)
})

test('both zones have a visible receiving state',async()=>{
  const css=await readFile('app/tools.css','utf8')
  assert.match(css,/\.stage\.receiving [^{]*\{[^}]*outline/)
  assert.match(css,/\.drop-hint\.receiving[^{]*\{[^}]*outline/)
})
