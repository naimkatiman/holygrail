import { icon, escape, price, amount, stamp, exact } from './ui.js'
import { tradeReview, contribution, reviewCSV } from '../lib/trade-review.js'
import { journalScene } from './journal-scene.js'

const lenses=[
  ['timing','Entry time','clock','Net by entry time, UTC'],
  ['size','Size cap','stack','Change in net by size cap'],
  ['costs','Charges','file','Signed charges by type']
]
const money=n=>n==null?'–':(n>=.005?'+':'')+amount(Math.abs(n)<.005?0:n)
const shade=n=>n<-.005?'negative':n>=.005?'positive':''
const count=n=>n.toLocaleString('en-US')+(n===1?' trade':' trades')
const cut=5,most=6
const splits={timing:['Gains','Losses'],size:['Smaller losses','Gains given up'],costs:['Credits','Debits']}

// The Checkup is one stage. The model carries the comparison, the headline
// states the selected bucket, and everything else waits behind a chip.
export function reviewPanel(switches,total,broker){
  const each=make=>Array.from({length:most},(_,i)=>make(i)).join('')
  return `<section class="dna-stage" data-review aria-label="Trade checkup">
  <div class="dna-scene" aria-hidden="true"><svg width="100%" height="100%"></svg></div>
  <svg class="dna-tie" aria-hidden="true"><path/><circle r="4"/></svg>
  ${switches}
  <div class="dna-readout" role="status" aria-atomic="true">
    <p class="dna-figure"><span class="sr-only"></span><strong></strong></p>
    <p class="dna-line"></p>
    <p class="sr-only dna-heard"></p>
  </div>
  <div class="dna-pins" aria-hidden="true">
    ${each(()=>'<span class="dna-pin dna-pill"></span>')}
    <span class="dna-pin dna-part"></span><span class="dna-pin dna-part below"></span>
    <span class="dna-pin dna-tag"></span>
    <span class="dna-pin dna-zero"></span>
  </div>
  <div class="dna-axis" role="group">${each(i=>`<button type="button" class="dna-pin" data-group="${i}"></button>`)}</div>
  <button type="button" class="dna-pin dna-tag dna-trade" hidden></button>
  <button type="button" class="dna-pin dna-tag dna-more" hidden></button>
  <div class="dna-empty" hidden></div>
  <div class="dna-bar">
    <div class="dna-switch" role="group" aria-label="Review by">${lenses.map(([key,title,symbol])=>
      `<button type="button" data-lens="${key}">${icon(symbol,16)}<span>${title}</span></button>`).join('')}</div>
    <button type="button" class="dna-summary" aria-expanded="false" aria-controls="dna-drawer"></button>
  </div>
  <button type="button" class="dna-info" aria-expanded="false" aria-controls="dna-notes" aria-label="How to read this view">${icon('info',17)}<span>How to read</span></button>
  <button type="button" class="dna-down" aria-label="Go to the journal below">${total} ${broker?'deals':'positions'}${icon('down',15)}</button>
  <div class="dna-sheet" id="dna-drawer" role="group" aria-label="Trades behind this result" hidden>
    <div class="dna-head"><h2></h2><button type="button" class="dna-save" title="CSV includes individual trade IDs">${icon('export',16)}CSV</button>
      <button type="button" class="dna-close" aria-label="Close trades">${icon('close',18)}</button></div>
    <div class="dna-list"></div>
    <div class="dna-pages"><button type="button" aria-label="Previous trades">${icon('left')}</button><span></span><button type="button" aria-label="Next trades">${icon('right')}</button></div>
  </div>
  <div class="dna-sheet" id="dna-notes" role="group" aria-label="How to read this view" hidden>
    <dl class="dna-facts"></dl>
    <p class="dna-note"></p>
  </div>
</section>`
}

function explanation(lens,group,model,demo,broker){
  if(broker&&lens==='costs')return 'The broker supplies settled P&L without itemized charges. Missing charges are unknown.'
  if(broker&&lens==='size'&&model.eligible)return 'Model only. Caps use up to 20 prior same-symbol closes. Reported P&L scales with broker units.'
  if(lens==='timing')return 'Grouped by entry hour, including winning trades. Hours alone cannot explain a loss.'
  if(lens==='size')return model.eligible?
    'Model only. Each cap uses the last 5–20 earlier closes in that market. Net and costs scale with lots.':
    'A size comparison needs five positions in the same market that closed before the next entry.'
  if(group.value==null)return 'Use profit plus signed commission, fee or swap columns, or an itemized MT5 Positions report. Net alone cannot reveal charges.'
  return (demo?'Simulated charges. ':'')+'Signed amounts are already in net. Swap is financing. Spread and slippage cannot be inferred.'
}

// One quiet line in plain words: which trades, and how they were grouped.
function phrase(lens,g,demo){
  const n=g.indices.length
  if(g.value===null)return lens==='size'?'More closed trades needed':lens==='costs'?'No itemized charges':'No trades opened <span>'+g.label+'</span>'
  if(lens==='timing')return '<b>'+count(n)+'</b> opened <span>'+g.label+'</span>'
  if(lens==='size')return '<i>Model</i>'+(n?'<b>'+count(n)+'</b> capped at <span>'+g.label+'</span>':'No trade above <span>'+g.label+'</span>')
  return (demo?'<i>Simulated</i>':'')+'<b>'+g.label+'</b> on '+count(n)
}

function rowButton(lens,g,row,index,broker){
  const delta=contribution(lens,g,row)
  const description=lens==='size'?price(row.lots)+' → '+price(row.baseline*g.key)+(broker?' units':' lots'):
    lens==='timing'?stamp(row.open)+' UTC':g.label+' · Net '+money(row.net)
  return `<button class="review-trade" type="button" data-action="inspect-position" data-index="${index}" title="${escape(row.id)} · ${exact(row.open)}">
    <span><b>${escape(row.symbol)} · ${row.dir===1?'Buy':'Sell'}</b><small>${escape(row.id)}</small></span>
    <span>${description}</span><b class="${shade(delta)}">${money(delta)}</b>${icon('arrow',16)}</button>`
}

export function connectReview(ctx,r,save){
  const root=document.querySelector('[data-review]')
  if(!root)return
  const broker=ctx.data.broker
  const data=tradeReview(r.rows)
  const state=ctx.review??={lens:'timing',group:{...data.initial},page:0}
  let group,indices=[],seated={shown:0,more:0},pinned=-1,ready=false
  const get=s=>root.querySelector(s)
  const all=s=>Array.from(root.querySelectorAll(s))
  const tabs=all('[data-lens]'),axis=all('.dna-axis button'),pills=all('.dna-pill'),parts=all('.dna-part')
  const tag=get('.dna-pins .dna-tag'),trade=get('.dna-trade'),more=get('.dna-more'),zero=get('.dna-zero')
  const list=get('.dna-list'),pages=get('.dna-pages'),download=get('.dna-save'),summary=get('.dna-summary')
  const [prev,next]=pages.querySelectorAll('button')
  const packs={}
  // Everything the model needs for one lens. Trades are ordered by absolute
  // impact and keep their journal index.
  function pack(lens){
    if(packs[lens])return packs[lens]
    const groups=data[lens]
    const sorted=groups.map(g=>{
      const size=j=>Math.abs(contribution(lens,g,r.rows[j]))
      return [...g.indices].sort((a,b)=>size(b)-size(a)||b-a)
    })
    // Each bucket's trades split at zero: gains for the row above the plate,
    // losses for the row under it. A tile remembers its rank in the list.
    const amounts=sorted.map((rows,i)=>rows.map(j=>contribution(lens,groups[i],r.rows[j])))
    const tiles=amounts.map(rows=>{
      const split={up:[],upAt:[],down:[],downAt:[]}
      rows.forEach((v,k)=>{
        if(v<0){split.down.push(v);split.downAt.push(k)}
        else{split.up.push(v);split.upAt.push(k)}
      })
      return split
    })
    const values=groups.map(g=>g.value)
    let up=0,down=0,span=0,worst=-1
    values.forEach((v,i)=>{
      if(v===null)return
      up=Math.max(up,v);down=Math.max(down,-v);span=Math.max(span,Math.abs(v))
      if(v<0&&(worst<0||v<values[worst]))worst=i
    })
    // One outlier trade may not flatten every bucket: a trade is drawn up to
    // 1.6 times the largest bucket. Its tag still states the exact amount.
    const limit=span*1.6||Infinity
    for(const rows of amounts)for(const v of rows){up=Math.max(up,Math.min(v,limit));down=Math.max(down,Math.min(-v,limit))}
    return packs[lens]={key:lens,values,tiles,sorted,level:{up,down},worst}
  }
  const label=(row,delta)=>'<b>'+escape(row.symbol)+'</b><span>'+(row.dir===1?'Buy':'Sell')+'</span><b class="'+shade(delta)+'">'+money(delta)+'</b>'
  const delta=k=>contribution(state.lens,group,r.rows[indices[k]])
  function pin(k){
    pinned=k>=0&&k<indices.length?k:-1
    scene.pick(pinned)
    trade.hidden=pinned<0
    if(pinned<0)return
    trade.innerHTML=label(r.rows[indices[pinned]],delta(pinned))+icon('arrow',14)
    trade.classList.toggle('below',delta(pinned)<0)
    trade.setAttribute('aria-label','Open trade '+r.rows[indices[pinned]].id)
  }
  function preview(hit){
    pills.forEach((node,i)=>node.classList.toggle('over',Boolean(hit)&&hit.kind==='b'&&hit.i===i))
    more.classList.toggle('over',Boolean(hit)&&hit.kind==='m')
    if(!hit||hit.kind!=='t'||hit.i>=indices.length||hit.i===pinned){tag.textContent='';tag.classList.remove('on');return}
    tag.innerHTML=label(r.rows[indices[hit.i]],delta(hit.i))
    tag.classList.toggle('below',delta(hit.i)<0)
    tag.classList.add('on')
  }
  const scene=journalScene(get('.dna-scene'),ctx.lite,{pills,axis,gains:parts[0],losses:parts[1],tag,pin:trade,more,zero,tie:get('.dna-tie'),readout:get('.dna-readout'),bar:get('.dna-bar'),head:get('.journal-modes')},{
    select(i){if(state.group[state.lens]!==i)choose(i)},
    tile(k,open){
      pin(k)
      if(open&&pinned>=0)show(pinned)
    },
    rest(){rest()},
    preview,
    seated(shown,rest){
      seated={shown,more:rest}
      more.hidden=!rest
      more.innerHTML='+'+rest.toLocaleString('en-US')+'<span> more</span>'+icon('arrow',14)
    }
  })
  function evidence(mark=-1){
    const n=indices.length,start=state.page*cut
    get('.dna-head h2').innerHTML=n?'<b>'+count(n)+'</b> '+escape(group.label):'Trade details'
    list.innerHTML=n?indices.slice(start,start+cut).map(i=>rowButton(state.lens,group,r.rows[i],i,broker)).join(''):
      '<p class="review-missing">'+(group.value===null?'No supporting trades in this file.':'No positions exceeded this size cap.')+'</p>'
    pages.hidden=n<=cut
    prev.disabled=start===0
    next.disabled=start+cut>=n
    pages.querySelector('span').textContent=(start+1)+'–'+Math.min(start+cut,n)+' of '+n
    download.hidden=!n
    if(!n&&state.lens==='costs')list.insertAdjacentHTML('beforeend','<button class="review-template" data-action="template" data-key="itemized">'+icon('export',16)+' Download itemized example</button>')
    const row=mark>=0?list.children[mark-start]:null
    if(row){row.classList.add('hit');row.focus({preventScroll:true})}
  }
  // Sheets: one open at a time. Escape closes and returns focus.
  const sheets=[[summary,get('#dna-drawer')],[get('.dna-info'),get('#dna-notes')]]
  // A sheet may open under the finger that asked for it. The tap that opened it never presses a row.
  let quiet=0
  for(const [,panel] of sheets)panel.addEventListener('click',event=>{
    if(performance.now()<quiet){event.stopPropagation();event.preventDefault()}
  },true)
  function sheet(index,focus){
    if(index>=0&&sheets[index][1].hidden)quiet=performance.now()+280
    sheets.forEach(([button,panel],k)=>{
      const open=k===index
      if(!open&&!panel.hidden&&focus&&panel.contains(document.activeElement))button.focus({preventScroll:true})
      panel.hidden=!open
      button.setAttribute('aria-expanded',String(open))
    })
    root.classList.toggle('dna-open',index===0)
    const narrow=root.clientWidth<700
    scene.room(index===0&&!narrow?Math.min(420,root.clientWidth*.34):0,0)
    if(index>=0&&focus)sheets[index][1].querySelector('button:not([hidden]):enabled,a')?.focus({preventScroll:true})
  }
  // The trades that found no seat on the model are in the list.
  function rest(){
    state.page=0
    sheet(0,true)
    evidence()
  }
  function show(k){
    state.page=Math.floor(k/cut)
    sheet(0,false)
    evidence(k)
  }
  function choose(i,keep=false){
    const lens=state.lens,model=pack(lens)
    state.group[lens]=i
    group=data[lens][i]
    indices=model.sorted[i]
    if(!keep)state.page=0
    pinned=-1
    trade.hidden=true
    preview(null)
    scene.point(i)
    axis.forEach((b,k)=>{
      b.setAttribute('aria-pressed',String(k===i))
      b.tabIndex=k===i?0:-1
    })
    pills.forEach((node,k)=>{
      node.classList.toggle('now',k===i)
    })
    const value=group.value
    get('.dna-figure strong').textContent=money(value)
    get('.dna-figure').className='dna-figure '+shade(value)
    root.dataset.sign=shade(value)
    const measure=broker?'P&L':'net'
    get('.dna-figure .sr-only').textContent=lens==='timing'?(i===data.initial.timing?'Lowest ':'Selected ')+measure:lens==='size'?'Modeled change':'Signed impact'
    get('.dna-line').innerHTML=phrase(lens,group,ctx.data.demo)
    const [upper,lower]=splits[lens]
    const total=lens==='size'&&value!==null?'Modeled '+measure+' '+money(r.net+value):(broker?'Settled P&L ':'Account net ')+money(r.net)
    get('.dna-heard').textContent=value===null?'':upper+' '+money(group.positive)+'. '+lower+' '+money(group.negative)+'. '+total+'.'
    parts[0].innerHTML=value===null||!group.positive?'':'<span>'+upper+'</span><b>'+money(group.positive)+'</b>'
    parts[1].innerHTML=value===null||!group.negative?'':'<span>'+lower+'</span><b>'+money(group.negative)+'</b>'
    const size=indices.length
    summary.innerHTML=size?'<b>'+size.toLocaleString('en-US')+'</b><span>'+(size===1?'trade':'trades')+'</span>'+icon('right',16):'<span>Trade details</span>'+icon('right',16)
    summary.setAttribute('aria-label',size?'Show the '+count(size)+' behind this result':'Show trade details')
    more.setAttribute('aria-label','Show all '+count(size))
    const sample=lens==='timing'?count(size)+' of '+r.rows.length:
      lens==='size'?count(size)+' resized · '+data.eligible+' eligible':size+' of '+count(r.rows.length)+' itemized'
    get('.dna-facts').innerHTML=[['Coverage',sample],[total.slice(0,total.lastIndexOf(' ')),total.slice(total.lastIndexOf(' ')+1)],
      ...(value===null?[]:[[upper,money(group.positive)],[lower,money(group.negative)]])].map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')
    get('.dna-note').textContent=explanation(lens,group,data,ctx.data.demo,broker)+' All amounts in account currency.'
    evidence()
    scene.fit(ready)
  }
  function change(lens,keep=false){
    state.lens=lens
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.lens===lens))
    const title=broker&&lens!=='costs'?(lens==='size'?'Change in P&L by size cap':'P&L by entry time, UTC'):lenses.find(row=>row[0]===lens)[3]
    get('.dna-axis').setAttribute('aria-label',title)
    const groups=data[lens],model=pack(lens)
    axis.forEach((b,i)=>{
      const g=groups[i]
      b.hidden=!g
      if(!g)return
      b.textContent=lens==='timing'?g.short+':00':g.short
      b.setAttribute('aria-label',g.label+', '+(g.value==null?'no data':money(g.value)))
    })
    pills.forEach((node,i)=>{
      const g=groups[i]
      node.hidden=!g
      if(!g)return
      node.innerHTML=(i===model.worst?'<span>Lowest</span>':'')+'<b>'+money(g.value)+'</b>'+(g.value===null?'':'<i>'+count(g.indices.length)+'</i>')
      node.classList.toggle('below',g.value<0)
      node.classList.toggle('low',i===model.worst)
    })
    const known=groups.filter(g=>g.value!==null),under=known.filter(g=>g.value<0).length
    zero.innerHTML=known.length?'<span>Break-even</span><b>'+under+' of '+known.length+' below</b>':''
    const empty=get('.dna-empty')
    empty.hidden=known.length>0
    empty.innerHTML=known.length?'':icon(lens==='size'?'stack':'file',30)+'<b>'+(lens==='size'?'More closed trades needed':'No itemized charges')+'</b>'
    root.dataset.lens=lens
    scene.set(model)
    choose(state.group[lens],keep)
  }
  for(const tab of tabs)tab.onclick=()=>change(tab.dataset.lens)
  get('.dna-axis').onclick=event=>{
    const b=event.target.closest('button')
    if(b)choose(+b.dataset.group)
  }
  get('.dna-axis').onkeydown=event=>{
    const last=data[state.lens].length-1,now=+event.target.dataset.group
    const to={ArrowRight:now+1,ArrowLeft:now-1,Home:0,End:last}[event.key]
    if(to===undefined)return
    event.preventDefault()
    const i=Math.min(last,Math.max(0,to))
    scene.clear()
    choose(i)
    axis[i].focus({preventScroll:true})
  }
  for(const b of [prev,next])b.onclick=()=>{
    state.page+=b===prev?-1:1
    evidence()
    if(b.disabled)(b===prev?next:prev).focus({preventScroll:true})
  }
  trade.onclick=()=>{if(pinned>=0)show(pinned)}
  more.onclick=rest
  sheets.forEach(([button,panel],k)=>{button.onclick=()=>sheet(panel.hidden?k:-1,true)})
  get('.dna-close').onclick=()=>sheet(-1,true)
  get('.dna-down').onclick=()=>{
    const below=document.querySelector('.dna-below')
    below?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  }
  // The notes close on any press outside. The trade drawer stays while the model is explored.
  const outside=event=>{
    const [button,panel]=sheets[1]
    if(panel.hidden||panel.contains(event.target)||button.contains(event.target))return
    sheet(-1,false)
  }
  const keys=event=>{
    if(event.key!=='Escape'||sheets.every(([,panel])=>panel.hidden))return
    event.stopPropagation()
    sheet(-1,true)
  }
  document.addEventListener('pointerdown',outside,true)
  root.addEventListener('keydown',keys)
  download.onclick=()=>save('tradingrail-'+state.lens+'-trades.csv',reviewCSV(state.lens,group,r.rows,ctx.data.demo,broker),'text/csv')
  change(state.lens,true)
  ready=true
  return ()=>{
    document.removeEventListener('pointerdown',outside,true)
    scene.destroy()
  }
}
