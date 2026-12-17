import { escape, multiple, stamp, icon } from './ui.js'

export const bucket = r => r.net==null?'unscored':r.net>0?'wins':r.net<0?'losses':'flat'

export function lossRun(rows) {
  const ordered=rows.map((item,index)=>({item,index})).filter(x=>Number.isFinite(x.item.net)).sort((a,b)=>a.item.at-b.item.at)
  let length=0, best=0, end=0
  for(let i=0;i<ordered.length;i++){
    length=ordered[i].item.net<0?length+1:0
    if(length>best){best=length;end=i+1}
  }
  return ordered.slice(end-best,end)
}

export function boardSlice(list,page) {
  // Use the same ten-row page index as the ledger. Each board represents up
  // to 14 table pages. Within that window the oldest signal appears first.
  const start=Math.floor(page/14)*140
  return { start, end:Math.min(list.length,start+140), cells:list.slice(start,start+140).reverse() }
}

function line(r) {
  return escape(r.id)+' · '+stamp(r.t)+' UTC · '+(r.net==null?r.state:multiple(r.net))
}

const keys={all:'All',wins:'Wins',losses:'Losses',flat:'Flat',unscored:'Unscored'}

export function signalMap(ctx,rows,list,run) {
  if(!rows.length)return ''
  const counts={all:rows.length,wins:0,losses:0,flat:0,unscored:0}
  for(const r of rows) counts[bucket(r)]++
  const active=ctx.filter==='streak'
  const runOrder=new Map(run.map((x,i)=>[x.index,i+1]))
  const runLabel=run.length?`<div class="map-run">
    <button type="button" data-key="${active?'all':'streak'}" data-action="outcomes" aria-pressed="${active}">${active?'Show all':'Longest losing run · '+run.length}</button>
    <small>${active?'Resolved ':''}${stamp(run[0].item.at)} – ${stamp(run.at(-1).item.at)} UTC</small></div>`:''
  const showAll=active && rows.length<=140 && !ctx.query
  const shown=showAll?rows.map((item,index)=>({item,index})).reverse():list
  const {start,end,cells}=boardSlice(shown,ctx.page)
  const at=cells.findIndex(x=>x.index===list[ctx.page*10]?.index)
  const selected=cells[at]
  const chips=Object.keys(keys).filter(k=>counts[k]||k==='unscored').map(k=>
    `<button data-action="outcomes" data-key="${k}" aria-pressed="${ctx.filter===k}" class="${k}">${keys[k]} <b>${counts[k]}</b></button>`).join('')
  const tiles=cells.map(({item:r,index},i)=>{
    const label=line(r)
    const state=bucket(r)
    const glyph=active&&runOrder.has(index)?runOrder.get(index):state==='unscored'?'?':state==='wins'?'+':state==='losses'?'−':'='
    return `<button class="trade-tile ${state}" tabindex="${i===at?0:-1}" data-row="${index}" ${active&&!runOrder.has(index)?'disabled':''}
      aria-label="${label}" ${i===at?'aria-current="true"':''}>${glyph}</button>`
  }).join('')
  return `<section class="panel outcome-panel">
    <div class="card-head"><h2>Outcome map</h2>
      <div class="map-filters" aria-label="Filter the map and ledger">${chips}</div></div>
    ${runLabel}
    ${cells.length?`<div class="map-scale"><span>Earlier</span>
      ${list.length>140?`<span>${start+1}–${end} of ${list.length} · grouped by table page</span>`:'<span>One tile per signal</span>'}
      <span>Later</span></div>
      <div class="trade-grid${active?' in-run':''}" role="group" aria-label="Signals, oldest first. Use arrows to explore, Enter to inspect.">${tiles}</div>
      <div class="map-bottom"><span class="tile-readout" aria-live="polite">${selected?line(selected.item):''}</span>
        <button data-action="inspect-tile">Inspect ${icon('arrow',15)}</button></div>`:
      '<p class="empty">No matches. Clear search or choose another outcome.</p>'}
  </section>`
}

export function bindSignalMap() {
  const grid=document.querySelector('.trade-grid')
  if(!grid)return
  const tiles=Array.from(grid.querySelectorAll('button')).filter(button=>!button.disabled)
  const hover=button=>{
    const previous=grid.querySelector('[aria-current]')
    previous?.removeAttribute('aria-current')
    previous?.setAttribute('tabindex','-1')
    button.setAttribute('aria-current','true')
    button.tabIndex=0
    document.querySelector('.tile-readout').textContent=button.getAttribute('aria-label')
  }
  tiles.forEach((button,index)=>{
    button.onfocus=()=>hover(button)
    button.onpointerenter=()=>hover(button)
    button.onkeydown=e=>{
      const stride=grid.classList.contains('in-run')?1:getComputedStyle(grid).gridTemplateColumns.split(' ').length
      const to={ArrowRight:index+1,ArrowLeft:index-1,ArrowDown:index+stride,ArrowUp:index-stride,Home:0,End:tiles.length-1}
      if(Object.hasOwn(to,e.key)) {
        e.preventDefault()
        tiles[Math.min(tiles.length-1,Math.max(0,to[e.key]))].focus()
      }
    }
  })
}
