import test from 'node:test'
import { withReference } from '../edge/market.js'
import assert from 'node:assert/strict'
import { parseRates,exposures } from '../lib/reference.js'

function fixture(count=60) {
  const days=Array.from({length:count},(_,i)=>{
    const day=new Date(Date.UTC(2024,2,1-i)).toISOString().slice(0,10)
    return '<Cube time="'+day+'"><Cube currency="JPY" rate="40"/><Cube currency="USD" rate="2"/>'+
      '<Cube currency="GBP" rate="1"/><Cube currency="MYR" rate="6"/></Cube>'
  })
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">'+
    '<gesmes:subject>Reference rates</gesmes:subject><gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>'+
    '<Cube>'+days.join('\n')+'</Cube></gesmes:Envelope>'
}

test('ECB rows retain the source date and currency identity in ascending order',()=>{
  const rows=parseRates(fixture())
  assert.deepEqual(rows,parseRates(fixture().replaceAll('"',"'")))
  assert.deepEqual(rows.at(-2),['2024-02-29',2,6,40,1])
  assert.equal(rows.length,60)
})

test('invalid dates, missing observations and malformed source data fail closed',()=>{
  const xml=fixture()
  for(const bad of [fixture(20),xml.slice(0,-1),xml+'junk',xml.replace('Central','Local'),
    xml.replace('2024-03-01','2024-02-29'),xml.replace('2024-03-01','2024-02-30'),
    xml.replace('MYR','GBP'),xml.replace('GBP','CAD'),xml.replace('rate="2"','rate="0"'),
    xml.replace('rate="2"','rate="-1"'),xml.replace('rate="2"','rate="2oops"')]){
    assert.throws(()=>parseRates(bad))
  }
  assert.throws(()=>parseRates(xml,'2024-02-29'))
})

test('quote-currency changes use both same-date legs, direction and observation steps',()=>{
  const rows=[['2024-03-01',2,6,40,1],['2024-03-04',4,8,100,4]]
  assert.deepEqual(exposures(rows,'USD/MYR',100,1,-1),[
    {start:'2024-03-01',end:'2024-03-04',from:3,to:2,change:1/3,pnl:100}
  ])
  for(const [pair,expected] of [['EUR/USD',200],['EUR/MYR',200],['USD/JPY',500],['GBP/USD',-100]]) {
    assert.equal(exposures(rows,pair,100,1,1)[0].pnl,expected)
  }
  const windows=exposures(parseRates(fixture()),'USD/MYR',100,5,1)
  assert.equal(windows.length,55)
  assert.equal(windows.at(-1).start,'2024-02-25')
  for(const args of [['USD/USD',10,1,1],['EUR/USD',0,1,1],['EUR/USD',100000001,1,1],
    ['EUR/USD',10,0,1],['EUR/USD',10,1,0]]) assert.throws(()=>exposures(rows,...args))
})

test('only public daily values reach HTML, with query and credentials stripped upstream',async()=>{
  const doc='<template id="ecb-fixings" data-mode="snapshot">[["2024-02-28",1,2,3,4]]</template>'
  const assets={fetch:()=>new Response(doc,{headers:{ETag:'old','Content-length':String(doc.length)}})}
  const cache=new Map()
  const store={match:key=>cache.get(key.url)?.clone(),put:(key,val)=>cache.set(key.url,val)}
  const request=new Request('https://tradingrail.com/?private=abc',{headers:{cookie:'secret'}})
  let hits=0
  const load=async(url,opts)=>{
    hits++
    assert.equal(url,'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml')
    assert.deepEqual(opts.headers,{Accept:'application/xml, text/xml'})
    assert.equal(opts.redirect,'manual')
    return new Response(fixture())
  }
  for(let i=0;i<2;i++){
    const res=await withReference(request,assets,store,load)
    assert.equal(res.headers.get('X-TradingRail-Reference'),'feed 2024-03-01')
    assert.equal(res.headers.get('X-TradingRail-Refresh'),i?'cache':'updated')
    assert.ok(!res.headers.has('etag')&&!res.headers.has('content-length'))
    assert.match(await res.text(),/2024-02-29/)
  }
  assert.equal(hits,1)
  assert.equal([...cache.keys()][0],'https://tradingrail.com/.ecb/reference-v1')
  const head=await withReference(new Request(request,{method:'HEAD'}),assets,store,load)
  assert.equal(await head.text(),'')
})

test('a broken, malicious or older feed leaves the saved dated snapshot intact',async()=>{
  const html='<template id="ecb-fixings" data-mode="snapshot">[["2024-03-02",1,2,3,4]]</template>'
  for(const content of [fixture(),fixture()+'</template><img>',null]){
    const r=await withReference(new Request('https://tradingrail.com/'),{fetch:()=>new Response(html)},null,async()=>{
      if(content===null)throw Error('timeout')
      return new Response(content)
    })
    assert.equal(r.headers.get('X-TradingRail-Reference'),'snapshot 2024-03-02')
    assert.equal(r.headers.get('X-TradingRail-Refresh'),content===null?'network':content===fixture()?'older-source':'invalid-format')
    assert.equal(await r.text(),html)
  }
})
