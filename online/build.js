import '../offline.js'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8').replaceAll('\r\n','\n')
const directory=new URL('../dist/public/',import.meta.url)
const write=(name,body)=>writeFileSync(new URL(name,directory),body)
const sha=text=>createHash('sha256').update(text).digest('base64')

mkdirSync(directory,{recursive:true})
const home=read('../dist/TradingRail.html')
  .replace('<html lang="en">','<html lang="en" data-online>')
  .replace("connect-src 'none';","connect-src 'none'; frame-src 'self';")
write('index.html',home)
for(const name of ['demo','quotes']){
  const demo=name==='demo'
  const markup=read(name+'.html')
  const code=read(name+'.js')
  const script=demo?code.replace("import { demoClient } from './stocks.js'",()=>read('stocks.js').replace('export function demoClient','function demoClient')):code
  if(/<\/script|^(?:export|import) /im.test(script))throw Error('Unexpected script content')
  const connect=demo?'https://api.stockstrader.com/api/v1/accounts https://api.stockstrader.com/api/v1/accounts/':
    'https://biquote.io wss://biquote.io'
  const css=markup.match(/<style>([\s\S]+?)<\/style>/)?.[1]
  if(!css)throw Error('Missing page style')
  const policy=`default-src 'none'; script-src 'sha256-${sha(script)}'; style-src 'sha256-${sha(css)}'; img-src data:; connect-src ${connect}; object-src 'none'; base-uri 'none'; form-action 'none'`
  const slot=`<script src="./${name}.js"></script>`
  if(!markup.includes(slot)||!markup.includes('<head>'))throw Error('Missing embed target')
  const html=markup.replace('<head>',()=>`<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">`)
    .replace(slot,()=>`<script>${script}</script>`)
  mkdirSync(new URL(name+'/',directory),{recursive:true})
  write(name+'/index.html',html)
}
// Reject stray previews, configuration, links or files in the publication directory.
function inventory(dir,prefix=''){
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    if(entry.isSymbolicLink())throw Error('Linked asset')
    const path=prefix+entry.name
    return entry.isDirectory()?inventory(new URL(entry.name+'/',dir),path+'/'):[path]
  })
}
if(inventory(directory).sort().join(',')!=='demo/index.html,index.html,quotes/index.html')throw Error('Unexpected hosted asset')
console.log('Online package ready · / · /demo/ · /quotes/')
