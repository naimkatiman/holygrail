import { icon, small } from './ui.js'
import { demoLedger } from '../lib/demo-ledger.js'

const hosted=document.documentElement.hasAttribute('data-online')

export function connections(){
  if(!hosted)return ''
  return `<div class="connections">
    <a href="/quotes/" target="_blank" rel="noopener noreferrer">${icon('trend',17)}Live quotes${icon('arrow',14)}</a>
    <button type="button" data-action="connect-demo">${icon('stack',17)}Sync demo</button>
  </div>`
}

export function connectDemo(dialog,complete){
  if(!hosted||dialog.open)return
  dialog.innerHTML=`<header><h2 id="dialog-title">R StocksTrader <span>Demo only</span></h2>
    ${small('dismiss','Close demo connection','close')}</header>
    <div id="demo-wait" role="status">Opening a private connection…</div>`
  const frame=document.createElement('iframe')
  frame.id='demo-connect'
  frame.title='Connect a StocksTrader demo account'
  frame.sandbox.add('allow-scripts')
  frame.referrerPolicy='no-referrer'
  frame.src='/demo/'
  const wait=dialog.querySelector('#demo-wait')
  let ready=false
  const timeout=setTimeout(()=>{
    if(!ready)wait.textContent='Connection window unavailable. Close it and try again.'
  },12000)
  function dispose(){
    clearTimeout(timeout)
    window.removeEventListener('message',receive)
    dialog.removeEventListener('close',dispose)
    frame.remove()
  }
  function receive(event){
    // The frame has an opaque origin. Check the actual window as well.
    if(!dialog.open||!frame.isConnected||event.source!==frame.contentWindow||event.origin!=='null')return
    if(event.data?.type==='tradingrail.ready'){
      ready=true
      wait.hidden=true
      return
    }
    if(event.data?.type!=='tradingrail.demo'||!ready)return
    let ledger
    try{ledger=demoLedger(event.data.result)}
    catch{
      dispose()
      wait.hidden=false
      wait.textContent='The broker response could not be verified. Your workspace is unchanged.'
      return
    }
    dispose()
    complete(ledger)
  }
  window.addEventListener('message',receive)
  dialog.addEventListener('close',dispose,{once:true})
  dialog.append(frame)
  dialog.showModal()
  dialog.scrollTop=0
  dialog.querySelector('.small').focus()
}
