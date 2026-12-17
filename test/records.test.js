import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { checkArchive, fingerprint, checkCosts } from '../lib/records.js'

const hash = text => createHash('sha256').update(text).digest('hex')
test('canonical fingerprint uses sorted UTF-16 keys including numerical property names',async()=>{
  assert.equal(await fingerprint({'2':-0,'10':0.00007,a:[true,'𝟚']}),hash('{"10":0.00007,"2":0,"a":[true,"𝟚"]}'))
  assert.throws(()=>fingerprint({v:Infinity}))
  assert.throws(()=>fingerprint('\uD800'))
})

async function fixture() {
  const scenario={id:'a',plan:{trigger:7,stop:4,target:9}}
  const body={scenarioId:'a',seq:0,type:'published',at:1,data:{scenarioHash:await fingerprint(scenario)},prevHash:'0'.repeat(64)}
  const first={...body,hash:await fingerprint(body)}
  const last={...body,seq:1,type:'unresolved',at:4,data:{reason:'publication_overlap'},prevHash:first.hash}
  const end={...last,hash:await fingerprint(last)}
  const root={scenarioCount:1,eventCount:2,root:await fingerprint([['a',end.hash]]),asOf:'2026-01-01T00:00:00Z'}
  const page={records:[{scenario,events:[first,end]}],asOf:root.asOf,total:1,root:root.root}
  return {root,page}
}
test('all receipts and the matching full archive are required',async()=>{
  const {root,page}=await fixture()
  const r=await checkArchive(root,[page])
  assert.equal(r.events,2)
  assert.equal(r.unresolved.publication_overlap,1)
  for (const mutate of [
    p=>p.asOf='different',p=>p.records[0].scenario.plan.trigger++,
    p=>p.records[0].events.pop(),p=>p.records[0].events[1].data.reason='data_gap',
    p=>p.records[0].events[1].prevHash='a',p=>p.records[0].events[0].extra='unexpected'
  ]) {
    const altered=structuredClone(page)
    mutate(altered)
    await assert.rejects(checkArchive(root,[altered]))
  }
  await assert.rejects(checkArchive(root,[page,page]))
  await assert.rejects(checkArchive({...root,eventCount:4},[page]))
})

test('cost provenance remains aligned, roundoff is bounded and month filters use UTC',()=>{
  const data={ count:2,ids:[1,2],t:[Date.UTC(2026,10,30),Date.UTC(2026,11,1)],cls:[0,0],classes:['metals'],
    grossR:[0.1,0.3],costR:[0.2,0.1],provenance:[
      {id:1,pair:'XAUUSD',signalTimestamp:Date.UTC(2026,10,30),grossR:0.1001,modeledCostR:0.2,modeledNetR:-0.0999},
      {id:2,pair:'XAUUSD',signalTimestamp:Date.UTC(2026,11,1),grossR:0.3,modeledCostR:0.1,modeledNetR:0.2}
    ] }
  assert.equal(checkCosts(data).positivesBefore,2)
  assert.equal(checkCosts(data).positivesAfter,1)
  assert.equal(checkCosts(data,{month:'2026-11',pair:'XAUUSD'}).n,1)
  assert.throws(()=>checkCosts(data,{month:'2026-14'}))
  assert.throws(()=>checkCosts(data,{pair:'XAGUSD'}))
  assert.throws(()=>checkCosts({...data,ids:[2,1]}))
  assert.throws(()=>checkCosts({...data,t:[...data.t].reverse()}))
  assert.throws(()=>checkCosts({...data,costR:[9,1]}))
  data.provenance[0].modeledNetR=0.1
  assert.throws(()=>checkCosts(data))
})
