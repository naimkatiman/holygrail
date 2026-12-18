import { demoClient } from './stocks.js'

function mountDemo(){
  // Run only inside the opaque sandbox created by the same site's workspace.
  if(window.parent===window||window.origin!=='null')return
  const el=id=>document.getElementById(id)
  const token=el('demo-token'),accounts=el('demo-account'),days=el('demo-days')
  const find=el('demo-find'),load=el('demo-load'),reset=el('reset')
  if(!(token instanceof HTMLInputElement&&accounts instanceof HTMLSelectElement&&days instanceof HTMLSelectElement&&
    find instanceof HTMLButtonElement&&load instanceof HTMLButtonElement&&reset instanceof HTMLButtonElement))return
  const parentOrigin=new URL(location.href).origin
  let client,controller,expiry,deadline=0

  function status(text,failed=false){
    el('status').textContent=text
    el('status').toggleAttribute('data-error',failed)
    if(failed)el('status').scrollIntoView({block:'nearest'})
  }
  const clear=()=>{
    clearTimeout(expiry)
    controller?.abort()
    controller=client=null
    deadline=0
    token.value=''
    find.disabled=token.disabled=accounts.disabled=days.disabled=load.disabled=false
    accounts.replaceChildren()
    el('choice').hidden=true
    el('access').hidden=false
    status('')
  }
  function expired(){
    if(!deadline||Date.now()<deadline)return false
    clear()
    status('This session expired. Enter a fresh demo token to reconnect.',true)
    return true
  }
  function arm(){
    clearTimeout(expiry)
    deadline=Date.now()+120000
    expiry=setTimeout(expired,120001)
  }
  function fail(error){
    clear()
    status(error.message,true)
  }
  clear()
  window.parent.postMessage({type:'tradingrail.ready'},parentOrigin)
  document.addEventListener('visibilitychange',expired)
  token.oninput=arm
  token.onkeydown=e=>{if(e.key==='Enter'&&!e.repeat)find.click()}
  reset.onclick=()=>{clear();token.focus()}
  window.addEventListener('pagehide',clear)
  find.onclick=async()=>{
    if(expired()||find.disabled)return
    if(!token.value.trim()){status('Enter a demo access token.',true);token.focus();return}
    controller=new AbortController()
    const attempt=controller
    try{
      arm()
      client=demoClient(token.value.trim(),attempt.signal,deadline)
      token.value=''
      find.disabled=token.disabled=true
      status('Checking for enabled demo accounts…')
      const list=await client.accounts()
      if(attempt!==controller||expired())return
      if(!list.length){fail(Error('No enabled demo accounts found. Real accounts are excluded.'));return}
      for(const account of list)accounts.add(new Option('Demo '+account.id+' · '+account.currency+' · '+account.system,account.id))
      el('access').hidden=true
      el('choice').hidden=false
      status('Token held in this window for up to two minutes.')
      accounts.focus()
    }catch(error){if(attempt===controller)fail(error)}
  }
  load.onclick=async()=>{
    const attempt=controller
    if(!attempt||load.disabled||expired())return
    load.disabled=accounts.disabled=days.disabled=true
    status('Reading settled deals…')
    try{
      const result=await client.history(accounts.value,Number(days.value))
      if(attempt!==controller||expired())return
      if(!result.trades.length){
        status('No settled trades in this period. '+result.pending+' pending. Try a different period.',true)
        load.disabled=accounts.disabled=days.disabled=false
        return
      }
      clear()
      status('Opening your checkup…')
      window.parent.postMessage({type:'tradingrail.demo',result},parentOrigin)
    }catch(error){if(attempt===controller)fail(error)}
  }
}

mountDemo()
