// Keep the market navigation aligned with the rest of the workspace. The
// existing hash links, keyboard handling and data-actions are shared.
const labels={market:'FX exposure',signals:'Signals',lab:'Strategy Lab',journal:'Trades',risk:'Risk',replay:'Replay'}
const glyphs={
  market:'M5 3v4m0 9v5m7-16v6m0 6v2m7-16v2m0 9v5M3 7h4v9H3zM10 11h4v6h-4zM17 5h4v9h-4z',
  signals:'M2 12h4l3-8 5.5 16 3-8H22',
  lab:'M9 3h6m-5 0v6l-6 9a2 2 0 0 0 1.7 3h12.6A2 2 0 0 0 20 18l-6-9V3M7.3 13h9.4',
  journal:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3-2v4m8-4v4M7.5 12h9m-9 4H13',
  risk:'M12 2c2.6 1.9 5.3 2.8 8 3v6c0 5.6-3.7 9.2-8 11-4.3-1.8-8-5.4-8-11V5c2.7-.2 5.4-1.1 8-3Zm-3.5 9.8 2.3 2.3 4.8-5',
  replay:'M3 4v5h5M3 9a9 9 0 1 1 .9 8M10 8.8v6.4l5-3.2z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.7 2.5c-1.1.7-1.7 1.2-1.7 2.5m0 3v.1',
  upload:'M12 15V3m-5 5 5-5 5 5M4 14v4c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2v-4'
}
const glyph=name=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`
const mark=`<svg viewBox="0 0 36 32" width="34" height="31" aria-hidden="true">
  <path fill="#d8ceff" d="M1 16 14 3l7 7L31 0h4v4L21 18l-7-7L1 24Z"/>
  <path fill="#a88cff" d="m1 28 13-13 7 7L35 8v8L21 30l-7-7-9 9H1Z"/>
</svg>`

function dismissHelp(e) {
  const open=document.querySelector('body[data-view=market] .market-help[open]')
  if(!open)return
  if(e.type==='keydown'){
    if(e.key!=='Escape')return
    open.querySelector('summary').focus({preventScroll:true})
  }else if(open.contains(e.target))return
  open.open=false
}

export function marketHeader(){
  const bar=document.getElementById('topbar')
  const menu=bar.querySelector('[data-action=menu]')
  const lite=bar.querySelector('#lite')
  const upload=bar.querySelector('[data-action=import]')
  upload.innerHTML=glyph('upload')+'<span>Import data<small>Stays on device</small></span>'
  upload.title='Files stay on this device'
  menu.setAttribute('aria-controls','rail')

  const tabs=document.getElementById('tools').cloneNode(true)
  tabs.removeAttribute('id')
  tabs.className='market-tabs'
  for(const link of tabs.querySelectorAll('a[data-tool]')){
    const key=link.dataset.tool
    const short=link.querySelector('.tool-title').textContent
    link.innerHTML=glyph(key)+'<span>'+labels[key]+'</span><span class="market-short">'+short+'</span>'
  }

  const help=document.createElement('details')
  help.className='market-help'
  help.innerHTML='<summary aria-label="Help and settings" title="Help and settings">'+glyph('help')+'</summary>'
  const list=document.querySelector('#rail .rail-bottom').cloneNode(true)
  list.className='market-options'
  lite.title='Use flat charts across the workspace without WebGL'
  lite.innerHTML='Lite view<i aria-hidden="true"></i>'
  list.prepend(lite)
  help.append(list)
  // Restore focus to a visible target when a command opens a dialog or
  // rebuilds the header, including when the Lite switch changes.
  list.addEventListener('click',e=>{
    if(!e.target.closest('button,a'))return
    help.open=false
    help.querySelector('summary').focus({preventScroll:true})
    if(e.target.closest('#lite'))queueMicrotask(()=>document.querySelector('#topbar .market-help summary')?.focus({preventScroll:true}))
  })
  document.addEventListener('click',dismissHelp)
  document.addEventListener('keydown',dismissHelp)
  document.addEventListener('focusin',dismissHelp)

  const brand=document.createElement('span')
  brand.className='market-logo'
  brand.innerHTML=mark+'TradingRail'
  bar.replaceChildren(menu,brand,tabs,help,upload)
}
