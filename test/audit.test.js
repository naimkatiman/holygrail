import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { example } from '../lib/examples.js'
import { report } from '../lib/reports.js'

const run=(...args)=>spawnSync(process.execPath,['audit.js',...args],{encoding:'utf8'})
test('command line and browser reports agree and reject unsafe combinations',async()=>{
  const doc=await report('signals',example(),{costs:{fee:1}})
  const cli=run('--demo','XAUUSD','--fee','1')
  assert.equal(cli.status,0,cli.stderr)
  assert.equal(JSON.parse(cli.stdout).sha256,doc.sha256)
  assert.equal(run('--demo','BTCUSDT','--prices','any.csv').status,1)
  assert.equal(run('--demo','XAUUSD','--spread','NaN').status,1)
  assert.equal(run('--help').status,0)
})
