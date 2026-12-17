import test from 'node:test'
import assert from 'node:assert/strict'
import { bucket,boardSlice,lossRun } from '../app/outcome-map.js'
import { ledger } from '../app/proof-view.js'

test('the map never treats missing evidence or flat trades as a loss',()=>{
  assert.deepEqual([null,-2,0,2].map(net=>bucket({net})),['unscored','losses','flat','wins'])
})

test('a page in a large archive is always represented, in publication order',()=>{
  const rows=Array.from({length:5000},(_,i)=>i).reverse()
  for(let page=0;page<500;page++){
    const {cells}=boardSlice(rows,page)
    assert.ok(cells.includes(rows[page*10]))
    assert.ok(cells.length<=140)
    assert.equal(cells.at(-1)-cells[0],cells.length-1)
  }
})

test('tiles and table agree on filters and never interpolate raw identifiers',()=>{
  const rows=[-2,0,1,null].map((net,i)=>({id:'<'+i+'>',symbol:'XAUUSD',t:10000+i,dir:1,state:net==null?'edited':'time',net,gross:net,cost:0}))
  for (const filter of ['flat','wins','losses','unscored']){
    const html=ledger({page:0,query:'',filter},{rows})
    assert.equal(html.match(/class="trade-tile /g)?.length,1)
    assert.equal(html.match(/<tr data-row/g)?.length,1)
    assert.doesNotMatch(html,/<[0-9]>/)
  }
})

test('longest run uses resolution order, retaining all actual indices through unscored rows',()=>{
 const rows=[{at:40,net:-2},{at:10,net:-1},{at:30,net:-1},{at:35,net:null},{at:20,net:1}]
 assert.deepEqual(lossRun(rows).map(x=>x.index),[2,0])
 assert.equal(lossRun([{net:0},{net:null}]).length,0)
})
