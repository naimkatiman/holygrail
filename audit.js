import { readFile, stat } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { decode, FILE_LIMIT, number } from './lib/files.js'
import { example } from './lib/examples.js'
import { loadFiles, available } from './lib/workspace.js'
import { report, checkReport } from './lib/reports.js'
import { edgeSentence } from './lib/edge.js'

const usage = `HolyGrail · local research
  node audit.js --demo XAUUSD
  node audit.js --prices quotes.csv --signals ideas.csv
  node audit.js --prices bars.csv --view lab --rule breakout
  node audit.js --trades positions.htm --view journal
  node audit.js --equity snapshots.csv --view risk

Options
  --view signals|lab|journal|risk  --demo XAUUSD|BTCUSDT
  --symbol XAUUSD (files without symbols)  --offset 0 (minutes east of UTC)
  --interval 0 (candle seconds, zero infers)  --gap 60 (tick seconds)
  --delay 0 (seconds)  --minutes 240 (holding window)
  --spread 1.2 --slip 0.4 --fee 0.5 (basis points)
  --rule import|breakout|cross|reversion  --length 12 --stopBps 30 --reward 1.5
  --fraction 0.3 (holdout)  --riskPct 1 (stress only)
  --trials 1 (versions you tried before keeping this one)
  --require-edge  Return exit code 3 unless the result is unlikely to be luck
  --verify report.json  Compare with a saved report. A mismatch returns exit code 2.`

async function file(path) {
  const info = await stat(path)
  if (!info.isFile() || info.size > FILE_LIMIT) throw Error('Choose a regular file up to 24 MiB.')
  const bytes = await readFile(path)
  return decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset + bytes.byteLength))
}

async function main() {
  const kinds=['prices','signals','trades','equity']
  const numeric=['offset','interval','gap','delay','minutes','spread','slip','fee','length','stopBps','reward','fraction','riskPct','trials']
  const text=/** @type {const} */ ({type:'string',multiple:false})
  const { values:v }=parseArgs({allowPositionals:false,options:{
    help:{type:'boolean',short:'h'},'require-edge':{type:'boolean'},trials:text,
    prices:text,signals:text,trades:text,equity:text,view:text,rule:text,symbol:text,demo:text,verify:text,
    offset:text,interval:text,gap:text,delay:text,minutes:text,spread:text,slip:text,fee:text,
    length:text,stopBps:text,reward:text,fraction:text,riskPct:text
  }})
  if (v.help) return console.log(usage)
  if (v.demo && kinds.some(k=>v[k])) throw Error('Choose synthetic data or files.')
  const params={}
  for (const key of numeric) if (v[key]!==undefined) params[key]=number(v[key],key)
  const files={}
  for (const k of kinds) if (v[k]) files[k]=await file(v[k])
  if (Array.isArray(v.demo) || Array.isArray(v.view) || Array.isArray(v.verify)) throw Error('Use one dataset and view per report.')
  const data=v.demo ? example(v.demo) : loadFiles(files,{symbol:v.symbol,offset:params.offset,interval:(params.interval??0)*1000})
  const view=v.view || Object.keys(available(data)).find(k=>available(data)[k])
  if (!['signals','lab','journal','risk'].includes(view)) throw Error('Choose a supported report view. Practice requires the browser.')
  if (v.rule && view!=='lab') throw Error('Use --view lab for built-in strategies.')
  const costs={}
  for (const key of ['spread','slip','fee','minutes','delay','gap']) if (key in params) costs[key]=params[key]
  const controls={ ...params, costs, rule:v.rule ?? (data.signals.length ? 'import' : 'breakout') }
  const doc=await report(view,data,controls)
  if (v.verify) {
    const check=await checkReport((await file(v.verify)).replace(/^\uFEFF/,''),doc)
    console.log(check.reason)
    if (!check.ok) process.exitCode=2
  } else {
    console.log(JSON.stringify(doc,null,2))
    if (v['require-edge'] && doc.evidence?.status!=='proven') {
      console.error(doc.evidence ? edgeSentence(doc.evidence) : '--require-edge needs the signals or lab view.')
      process.exitCode=3
    }
  }
}

main().catch(err=>{console.error(err.message);process.exitCode=1})
