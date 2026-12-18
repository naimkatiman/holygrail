import { exposures } from '../lib/reference.js'

const pairs=['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR']
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const percent=new Intl.NumberFormat('en-US',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'})

function sparkline(periods,index,extent,key){
  // All rows use one time axis and one symmetric scale around zero.
  const x=i=>(5+150*i/Math.max(1,periods.length-1)).toFixed(2)
  const y=p=>(26-21*p.change/extent).toFixed(2)
  const line=periods.map((p,i)=>x(i)+','+y(p)).join(' ')
  return `<svg aria-hidden="true" class="cp-plot" viewBox="0 0 160 52" preserveAspectRatio="none">
    <defs><linearGradient id="cp-fill-${key}" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".33"/>
      <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="M5 26H155" fill="none" stroke="#9190ae" stroke-opacity=".36" stroke-dasharray="3 4"/>
    <path d="M${line} L155 51 H5 Z" fill="url(#cp-fill-${key})"/>
    <path d="M${line}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    <path d="M${x(index)} 2V50" stroke="currentColor" stroke-opacity=".68" stroke-dasharray="2 2"/>
    <circle cx="${x(index)}" cy="${y(periods[index])}" r="3.5" fill="currentColor" stroke="#14151d" stroke-width="1.6"/>
  </svg>`
}

export function comparePairs(rows,fx,onPair,opener){
  if(document.querySelector('dialog.fx-compare[open]'))return
  const series=pairs.map(pair=>({pair,periods:exposures(rows,pair,fx.units,fx.steps,fx.side)}))
  const periods=series[0].periods
  const match=periods.findIndex(p=>p.end===fx.end)
  const index=match<0?periods.length-1:match
  const selected=periods[index]
  const extent=Math.max(1e-8,...series.flatMap(s=>s.periods.map(p=>Math.abs(p.change))))
  const stamp=iso=>date.format(new Date(iso+'T00:00Z'))
  series.sort((a,b)=>b.periods[index].change-a.periods[index].change)
  const dialog=document.createElement('dialog')
  dialog.className='fx-compare'
  dialog.setAttribute('aria-labelledby','cp-title')
  dialog.setAttribute('aria-describedby','cp-period')
  dialog.innerHTML=`<div class="cp-top">
    <h2 id="cp-title">Compare pairs</h2>
    <button type="button" class="cp-close" aria-label="Close comparison">
      <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><path d="M4 4L16 16M4 16L16 4" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>
    </button>
  </div>
  <div id="cp-period">
    <b>${fx.side===1?'Long':'Short'}</b> · ${fx.steps} ECB interval${fx.steps===1?'':'s'}
    <span>${stamp(selected.start)} – ${stamp(selected.end)}</span>
  </div>
  <div class="cp-labels" aria-hidden="true"><span>Pair</span><span>Rolling change</span><span>Selected</span></div>
  ${series.map(({pair,periods},key)=>{
    const change=periods[index].change
    const selected=pair===fx.pair
    return `<button type="button" class="cp-pair" data-move="${change>0?'up':change<0?'down':'flat'}" value="${pair}"${selected?' aria-current="true" autofocus':''}>
      <span class="cp-name">${pair}${selected?'<small>Current</small>':''}</span>
      ${sparkline(periods,index,extent,key)}
      <strong>${percent.format(change)}</strong>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3L11 8L6 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>`
  }).join('')}
  <div class="cp-foot">Each dot marks the selected window. All charts use the same scale.</div>`
  const buttons=Array.from(dialog.querySelectorAll('.cp-pair'))
  for(const button of buttons){
    button.onclick=()=>{
      dialog.close()
      onPair(button.value)
    }
  }
  dialog.querySelector('.cp-close').onclick=()=>dialog.close()
  dialog.onkeydown=e=>{
    const i=buttons.indexOf(e.target)
    if(i<0||e.altKey||e.metaKey||e.ctrlKey)return
    const target={ArrowDown:(i+1)%buttons.length,ArrowUp:(i+buttons.length-1)%buttons.length,Home:0,End:buttons.length-1}[e.key]
    if(Number.isInteger(target)){
      e.preventDefault()
      buttons[target].focus()
    }
  }
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
  const dismiss=()=>dialog.close()
  dialog.onclose=()=>{
    window.removeEventListener('hashchange',dismiss)
    dialog.remove()
    if(opener?.isConnected)opener.focus({preventScroll:true})
  }
  window.addEventListener('hashchange',dismiss)
  document.body.append(dialog)
  dialog.showModal()
}
