import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../lib/examples.js'
import { defaults, verifySignals } from '../lib/proof.js'
import { summary } from '../lib/research.js'
import { breakEven, evenWords } from '../app/signals-even.js'

const data=example()

test('the break-even is the band between the last profitable spread and the first losing one',()=>{
  const even=breakEven(data.market,data.signals,defaults)
  assert.equal(even.axis,'spread')
  assert.match(even.band,/^\d+–\d+ bps$/)
  const [a,b]=even.band.split(/[–\s]/).map(Number)
  assert.equal(b,a+1)
  // The same replay lib/ runs: profitable at the lower end, not at the upper.
  const at=spread=>summary(verifySignals(data.signals,data.market,{...defaults,spread})).net
  assert.ok(at(a)>0&&at(b)<=0)
  assert.equal(evenWords(even),'Breaks even at '+even.band)
  assert.equal(evenWords(even,true),'Breaks even at '+even.band+' spread')
})

test('the break-even does not move with the spread itself, only with the other costs',()=>{
  const one=breakEven(data.market,data.signals,{...defaults,spread:3})
  assert.equal(breakEven(data.market,data.signals,{...defaults,spread:9}),one)
  const dearer=breakEven(data.market,data.signals,{...defaults,fee:5})
  assert.notEqual(dearer,one)
  const [low]=dearer.band?dearer.band.split('–').map(Number):[0]
  const [base]=one.band.split('–').map(Number)
  assert.ok(low<base)
})

test('no exits or no market says nothing rather than a guess',()=>{
  assert.equal(evenWords(breakEven(data.market,[],defaults)),'')
  assert.equal(evenWords(null),'')
  assert.equal(evenWords({axis:'spread',band:null,allUp:true,columns:[0,20]}),'Still profitable at 20 bps spread')
  assert.equal(evenWords({axis:'slip',band:null,allDown:true,columns:[0,10]}),'Loses money even at 0 bps slippage')
})
