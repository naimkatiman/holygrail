import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoClient } from '../online/stocks.js'
import { journal } from '../lib/portfolio.js'

const now = 1797552000
const demo = {id:'001', type:'demo', status:'enabled', currency:'USD', system:'hedging', name:'private'}
const account = {id:'001', currency:'USD', system:'hedging'}
const deal = {id:'009', ticker:'A', volume:1.25, status:'trade', side:'buy', profit:-3, open_time:now-120, close_time:now-20}
const ok = data => ({ok:true, status:200, json:async () => ({code:'ok', data})})
const url = 'https://api.stockstrader.com/api/v1/accounts'
let clock = 0

function fixture(t, ...responses) {
  const calls = [], controller = new AbortController()
  const client = demoClient('fixture-123', controller.signal)
  t.mock.method(Date, 'now', () => now*1000 + 999)
  t.mock.method(performance, 'now', () => clock)
  // Move through the real limiter without waiting 50 seconds for the ceiling test.
  t.mock.method(globalThis, 'setTimeout', (run, ms) => {
    if (ms > 500) return
    queueMicrotask(() => { clock += ms; run() })
  })
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    calls.push({path, init, at:clock})
    const next = responses.shift()
    return typeof next === 'function' ? next(init) : next
  })
  return {client, calls, controller}
}

test('only verified enabled demos are selectable, even after the caller changes a returned row', async t => {
  const {client, calls} = fixture(t, ok([demo, {...demo, id:'02', type:'real'},
    {...demo, id:'03', status:'disabled'}, {...demo, id:'04', status:'no_new_deals'},
    {...demo, id:'05', type:undefined}, {...demo, id:'06', system:'netting'}]), ok([]))
  await assert.rejects(client.history('001',7), /verified/)
  const list = await client.accounts()
  assert.deepEqual(list, [account, {...account, id:'06', system:'netting'}])
  Object.assign(list[0], {id:'02', currency:'EUR'})
  for (const id of ['02','03','04','05','..','001/../../orders',1]) await assert.rejects(client.history(id,7), /verified/)
  for (const days of ['7',0,31,NaN,null]) await assert.rejects(client.history('001',days), /days/)
  const result = await client.history('001',7)
  assert.deepEqual(result, {currency:'USD', system:'hedging', from:(now-7*86400)*1000, to:now*1000, pending:0, trades:[]})
  assert.deepEqual(calls.map(r => r.path), [url, url+'/001/deals?history_from='+(now-7*86400)+'&history_to='+now+'&skip=0&limit=500'])
  for (const {init} of calls) {
    assert.deepEqual(init.headers, {Authorization:'Bearer fixture-123', Accept:'application/json'})
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
    assert.equal(init.cache, 'no-store')
    assert.ok(init.signal instanceof AbortSignal)
  }
})

test('account verification fails closed on duplicates, unsafe paths, malformed metadata or failed refresh', async t => {
  const bad = [[demo,demo], [demo,{...demo,type:'real'}], ...['..','/orders','a?real=1','a%2fb',1,''].map(id => [{...demo,id}]),
    [{...demo,currency:'U$D'}], [{...demo,system:'unknown'}], [null]]
  const {client} = fixture(t, ok([demo]), ...bad.map(ok))
  await client.accounts()
  for (const list of bad) {
    await assert.rejects(client.accounts(), /account ID|currency/)
    await assert.rejects(client.history('001',7), /verified/)
  }
})

test('settled deals keep exact quantities, tickers, UTC boundaries and realized profit once', async t => {
  const {client} = fixture(t, ok([{...demo,system:'netting'}]), ok([
    {...deal, commission:7, swap:1, fee:3, close_time:now},
    {...deal, id:'open', status:'open'}, {...deal, id:'closing', status:'closing'},
    {...deal, id:'closed', status:'closed', profit:1000},
    {...deal, id:'A001', ticker:'XAUUSD.m', side:'sell', open_time:now-31*86400, close_time:now-30*86400, profit:0},
    {...deal, id:'b', ticker:'BRK.B-US', profit:10, open_time:now-20}
  ]))
  await client.accounts()
  const result = await client.history(demo.id,30)
  assert.equal(result.pending, 1)
  assert.equal(result.system, 'netting')
  assert.deepEqual(result.trades, [
    {id:'A001', symbol:'XAUUSD.m', dir:-1, open:(now-31*86400)*1000, t:result.from, lots:1.25, net:0, hasStop:null},
    {id:'b', symbol:'BRK.B-US', dir:1, open:(now-20)*1000, t:(now-20)*1000, lots:1.25, net:10, hasStop:null},
    {id:'009', symbol:'A', dir:1, open:(now-120)*1000, t:result.to, lots:1.25, net:-3, hasStop:null}
  ])
  assert.equal(journal(result.trades).net, 7)
})

test('invalid deals reject the entire result, including nonnumeric amounts and cross-account data', async t => {
  const invalid = [{id:''}, {id:2}, {id:deal.id}, {ticker:'<script>'}, {ticker:['ABC']}, {side:'BUY'},
    {open_time:now}, {open_time:0}, {close_time:null}, {close_time:now+1}, {close_time:now*1000},
    {open_time:now-92*86400, close_time:now-91*86400}, {volume:0}, {volume:-1}, {volume:'1'},
    {profit:'3.00'}, {profit:NaN}, {volume:1e13}, {profit:-1e13}, {currency:'EUR'}, {account_id:'different'}, {status:'unknown'}]
  const {client} = fixture(t, ok([demo]), ...invalid.map(overrides => ok([deal, {...deal,id:'second',...overrides}])))
  await client.accounts()
  for (const row of invalid) await assert.rejects(client.history(demo.id,90), /deal/, JSON.stringify(row))
})

const full = (start=0) => Array.from({length:500}, (_,i) => ({id:String(start+i), status:'open'}))
test('raw page length drives paging, each request is spaced and repeated pages are rejected', async t => {
  const {client,calls} = fixture(t, ok([demo]), ok(full()), ok([deal]), ok(full()), ok(full()), ok([...full(),deal]))
  await client.accounts()
  assert.equal((await client.history('001',90)).trades.length, 1)
  assert.equal(calls[2].path, calls[1].path.replace('skip=0','skip=500'))
  assert.match(calls[1].path, new RegExp('history_from='+(now-90*86400)))
  await assert.rejects(client.history('001',90), /repeated/)
  await assert.rejects(client.history('001',90), /page length/)
  for (let i=1; i<calls.length; i++) assert.ok(calls[i].at-calls[i-1].at >= 500)
})

test('refuses partial results above 50,000 raw deals', async t => {
  const pages = Array.from({length:101}, (_,i) => () => ok(full(i*500)))
  const {client,calls} = fixture(t, ok([demo]), ...pages)
  await client.accounts()
  await assert.rejects(client.history('001',90), /50,000/)
  assert.equal(calls.length,102)
})

test('no credentials or broker messages escape failed requests or invalid payloads', async t => {
  const secret = 'fixture-123'
  const {client,calls} = fixture(t, {ok:false,status:401}, {ok:false,status:429},
    () => { throw Error(secret) }, {...ok([]),json:async () => { throw Error(secret) }},
    {...ok([]),json:async () => ({code:secret,data:[demo]})}, ok({}), {...ok([demo]),redirected:true})
  for (const token of ['', 'Bearer '+secret, 'a\nb', null, {}, 'x'.repeat(8193)])
    assert.throws(() => demoClient(token), /access token/)
  assert.equal(calls.length,0)
  for (const pattern of [/denied/, /rate limit/, /connection/, /connection/, /valid result/, /valid result/, /valid result/]) {
    await assert.rejects(client.accounts(), err => pattern.test(err.message) && !err.message.includes(secret))
  }
})

test('a refresh cannot change the verified account list during a read', async t => {
  const {client,calls} = fixture(t, ok([demo]), ok([deal]), ok([]))
  const list = client.accounts()
  await assert.rejects(client.accounts(), /in progress/)
  await list
  const result = client.history('001',7)
  await assert.rejects(client.accounts(), /in progress/)
  assert.equal((await result).trades.length,1)
  assert.deepEqual(await client.accounts(),[])
  assert.equal(calls.length,3)
})

test('abort during the limiter wait prevents the next request', async t => {
  const {client,calls,controller} = fixture(t, ok([demo]))
  await client.accounts()
  const result = client.history(demo.id,7)
  controller.abort('private')
  await assert.rejects(result, {name:'AbortError', message:'Demo read cancelled.'})
  await assert.rejects(client.accounts(), {name:'AbortError'})
  assert.equal(calls.length,1)
})

test('timeout and cancellation cover the response body and redact abort reasons', async t => {
  let deadline, cancel = false
  const stalled = ({signal}) => ({...ok([]),json:() => new Promise((resolve,reject) => {
    signal.addEventListener('abort', () => reject(Error('private')))
    deadline()
  })})
  const {client,controller} = fixture(t, stalled, stalled)
  const timer = globalThis.setTimeout
  t.mock.method(globalThis, 'setTimeout', (run,ms) => {
    if (ms <= 500) return timer(run,ms)
    deadline = cancel ? () => controller.abort('private') : run
  })
  await assert.rejects(client.accounts(), /timed out/)
  cancel = true
  await assert.rejects(client.accounts(), {name:'AbortError',message:'Demo read cancelled.'})
})

test('a suspended window cannot resume demo requests past the fixed deadline',async t=>{
  let time=now*1000,requests=0
  t.mock.method(Date,'now',()=>time)
  t.mock.method(performance,'now',()=>clock+100000)
  t.mock.method(globalThis,'fetch',async()=>{requests++;return ok([demo])})
  const client=demoClient('test-only',new AbortController().signal,time+120000)
  await client.accounts()
  time+=120001
  clock+=1000
  await assert.rejects(client.history(demo.id,30),/expired/)
  assert.equal(requests,1)
})
