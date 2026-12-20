import { views, available } from '../lib/workspace.js'
import { names } from './ui.js'
import { toolIcon } from './tool-icons.js'

const labels={signals:'Signals',lab:'Lab',market:'FX',journal:'Trades',risk:'Risk',replay:'Replay'}
const groups={signals:'Research',journal:'Portfolio',replay:'Practice'}
const order=['signals','lab','market','journal','risk','replay']

export function navigation(compact=false) {
  return order.map(key=>{
    const group=!compact&&groups[key]?'<h2>'+groups[key]+'</h2>':''
    const label=compact?labels[key]:names[key]
    return group+`<a href="#${key}" data-tool="${key}" title="${names[key]}">
      <span class="tool-glyph">${toolIcon(key)}</span>
      <span class="tool-title">${label}</span>${compact?'':'<small></small>'}
    </a>`
  }).join('')
}

export function updateTools(ctx) {
  const ready=available(ctx.data),m=ctx.data.market
  const n=ctx.practice?.history.length||0
  const state={
    signals:ctx.data.signals.length+' signals',
    lab:(m?.bars.length||0).toLocaleString('en-US')+(m?.step?' candles':' ticks'),
    journal:ctx.data.trades.length+(ctx.data.broker?' deals':' positions'),
    risk:ctx.data.equity.length+' snapshots',
    replay:ctx.practice?.position?'Position open':n?n+' attempt'+(n===1?'':'s'):'Practice only'
  }
  const dock=document.getElementById('tools')
  if(!dock.children.length)dock.innerHTML=navigation(true)
  for(const link of document.querySelectorAll('nav a[data-tool]')){
    const key=link.getAttribute('data-tool')
    const sub=link.querySelector('small')
    const info=key==='market'?'ECB daily rates':ready[key]?(ctx.view==='market'&&ctx.data.demo?'Demo · ':'')+state[key]:'Add data'
    if(sub&&sub.textContent!==info)sub.textContent=info
    link.setAttribute('aria-description',names[key]+', '+info)
    link.classList.toggle('needs-data',key!=='market'&&!ready[key])
    if(key===ctx.view) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
}

export function toolKeys(event) {
  const target=event.target
  if(!(target instanceof HTMLAnchorElement)||!target.matches('nav a[data-tool]')||event.altKey||event.ctrlKey||event.metaKey)return
  const links=Array.from(target.closest('nav').querySelectorAll('a'))
  const i=links.indexOf(target),n=links.length
  const destinations={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}
  if(Object.hasOwn(destinations,event.key)){
    event.preventDefault()
    links[destinations[event.key]].focus()
  }
}
