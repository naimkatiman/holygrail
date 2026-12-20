import { icon, escape, price, amount, stamp, exact, statsTable, tr, card } from './ui.js'
import { tradeReview, contribution, reviewCSV } from '../lib/trade-review.js'
import { journalScene } from './journal-scene.js'
import { level } from './journal-layout.js'

const lenses=[['timing','Entry time','clock'],['size','Size cap','stack'],['costs','Charges','file']]
// One sign and one rounding for every amount on this screen: the model, the
// headline, the reading under the finger and the table below.
export const money=n=>n==null?'–':(n>=.005?'+':'')+amount(Math.abs(n)<.005?0:n)
export const shade=n=>n==null?'':n<=-.005?'negative':n>=.005?'positive':''
const tone=n=>({negative:'loss',positive:'gain'})[shade(n)]||'flat'
const count=(n,one='trade',many='trades')=>n.toLocaleString('en-US')+' '+(n===1?one:many)
const cut=6,most=6,SMALL=30
// The two tray rows of each lens: what the positive and the negative amounts are.
const rows={timing:[['win','wins'],['loss','losses']],size:[['loser capped','losers capped'],['winner capped','winners capped']],costs:[['credit','credits'],['debit','debits']]}
const splits={timing:['Wins','Losses'],size:['Smaller losses','Gains given up'],costs:['Credits','Debits']}
const pad=h=>String(h).padStart(2,'0')
// A bucket's name in words, one spelling everywhere: "04:00–08:00 UTC".
const named=g=>g.label.replace(' – ','–')
// A bucket's short name on the lip.
const short=(lens,g)=>lens==='timing'?g.short+'–'+pad(Number(g.short)+4):g.short

// The Checkup is one stage: the model carries the comparison, the headline
// states the selected bucket in a sentence, and the trades wait in one sheet.
export function reviewPanel(switches){
  const each=make=>Array.from({length:most},(_,i)=>make(i)).join('')
  return `<section class="dna-stage" data-review aria-label="Trade checkup">
  ${switches}
  <div class="dna-readout" role="status" aria-live="polite" aria-atomic="true">
    <p class="dna-figure"><strong></strong><small></small></p>
    <p class="dna-line"></p>
  </div>
  <div class="dna-scene"><svg width="100%" height="100%" aria-hidden="true"></svg></div>
  <div class="dna-pins" aria-hidden="true">
    ${each(()=>'<span class="dna-pin dna-value"></span>')}
    <span class="dna-pin dna-caption"></span><span class="dna-pin dna-caption"></span>
    <span class="dna-pin dna-tag"></span>
  </div>
  <div class="dna-names" aria-hidden="true">${each(i=>`<button type="button" class="dna-pin dna-name" tabindex="-1" data-group="${i}"></button>`)}</div>
  <button type="button" class="dna-pin dna-trade" hidden></button>
  <div class="dna-empty" hidden></div>
  <div class="dna-bar">
    <div class="dna-switch" role="group" aria-label="Look for losses by">${lenses.map(([key,title,symbol])=>
      `<button type="button" data-lens="${key}" aria-pressed="false">${icon(symbol,16)}<span>${title}</span></button>`).join('')}</div>
    <button type="button" class="dna-summary" aria-expanded="false" aria-controls="dna-drawer"></button>
  </div>
  <div class="dna-sheet" id="dna-drawer" role="region" aria-label="Trades behind this result" hidden>
    <div class="dna-head"><h2></h2><button type="button" class="dna-save" title="CSV includes individual trade IDs">${icon('export',16)}CSV</button>
      <button type="button" class="dna-close" aria-label="Close trades">${icon('close',18)}</button></div>
    <dl class="dna-facts"></dl>
    <div class="dna-list"></div>
    <div class="dna-pages"><button type="button" aria-label="Previous trades">${icon('left')}</button><span></span><button type="button" aria-label="Next trades">${icon('right')}</button></div>
    <p class="dna-note"></p>
  </div>
</section>`
}

// The table under the stage: the same buckets, numbers and signs as the model.
export function bucketTable(lens,groups,selected=-1,broker=null){
  const unit=broker?'P&L':'Net'
  const titles={timing:'By entry time · UTC',size:'By size cap · model',costs:'By charge type'}
  const heads={timing:['Opened',broker?'Deals':'Trades','Wins','Losses',unit],size:['Cap','Trades capped','Smaller losses','Gains given up','Change in '+unit.toLowerCase()],
    costs:['Charge','Trades','Credits','Debits','Net charges']}
  const body=groups.map((g,i)=>tr([escape(lens==='timing'?named(g).replace(' UTC',''):lens==='size'?g.short+' usual size':g.label),g.indices.length.toLocaleString('en-US'),
    g.value===null?'–':money(g.positive),g.value===null?'–':money(g.negative),'<b class="'+shade(g.value)+'">'+money(g.value)+'</b>']).replace('<tr>',i===selected?'<tr class="now">':'<tr>')).join('')
  return card(titles[lens],statsTable(heads[lens],body),'','dna-table')
}

function explanation(lens,group,model,demo,broker){
  if(broker&&lens==='costs')return 'The broker supplies settled P&L without itemized charges. Missing charges are unknown.'
  if(broker&&lens==='size'&&model.eligible)return 'Model only. Your usual size is the median of up to 20 earlier same-symbol closes. Reported P&L scales with broker units.'
  if(lens==='timing')return 'Grouped by entry hour, including winning trades. Hours alone cannot explain a loss.'
  if(lens==='size')return model.eligible?
    'Model only. Your usual size is the median of the last 5–20 earlier closes in that market. Net and costs scale with lots.':
    'A size comparison needs five positions in the same market that closed before the next entry.'
  if(group.value==null)return 'Use profit plus signed commission, fee or swap columns, or an itemized MT5 Positions report. Net alone cannot reveal charges.'
  return (demo?'Simulated charges. ':'')+'Signed amounts are already in net. Swap is financing. Spread and slippage cannot be inferred.'
}

// One sentence in plain words: what the selected bucket did, and to how many trades.
function phrase(lens,g,worst,demo){
  const n=g.indices.length,label='<span>'+escape(named(g))+'</span>',v=g.value
  const small=n&&n<SMALL&&lens!=='costs'?' <i>Small sample</i>':''
  if(v===null)return lens==='size'?'A size cap needs five earlier closes in the same market':lens==='costs'?'No itemized charges in this file':'No trades opened '+label
  if(lens==='timing'){
    if(worst&&v<0)return 'You lose most on trades opened '+label+small
    return '<b>'+count(n)+'</b> opened '+label+(v<0?' lost money':v>0?' made money':' broke even')+small
  }
  if(lens==='size'){
    const cap='<span>'+escape(g.short)+' your usual size</span>'
    if(!n)return '<i>Model</i> No trade went above '+cap
    return '<i>Model</i> Capping <b>'+count(n)+'</b> at '+cap+(v<0?' would cost you this':v>0?' would save you this':' changes nothing')+small
  }
  return (demo?'<i>Simulated</i> ':'')+label+' on <b>'+count(n)+'</b> '+(v<0?'cost you this':v>0?'paid you this':'came to zero')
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
  // The hosted build puts two links under the top bar: the stage steps down for them.
  root.classList.toggle('dna-hosted',Boolean(document.querySelector('#heading .connections')))
  const unit=broker?broker.currency:'account currency'
  const data=tradeReview(r.rows)
  const state=ctx.review??={lens:'timing',group:{...data.initial},page:0}
  let group,indices=[],pinned=-1,quiet=false
  const get=s=>root.querySelector(s)
  const all=s=>Array.from(root.querySelectorAll(s))
  const tabs=all('[data-lens]'),names=all('.dna-name'),values=all('.dna-value'),captions=all('.dna-caption')
  const tag=get('.dna-pins .dna-tag'),trade=get('.dna-trade'),readout=get('.dna-readout'),summary=get('.dna-summary'),drawer=get('#dna-drawer')
  const list=get('.dna-list'),pages=get('.dna-pages'),download=get('.dna-save')
  const [prev,next]=pages.querySelectorAll('button')
  const packs={}
  // Everything the model needs for one lens. Trades are ordered by absolute
  // impact and keep their rank, which is how a tile names its trade.
  function pack(lens){
    if(packs[lens])return packs[lens]
    const groups=data[lens]
    const sorted=groups.map(g=>{
      const size=j=>Math.abs(contribution(lens,g,r.rows[j]))
      return [...g.indices].sort((a,b)=>size(b)-size(a)||b-a)
    })
    const parts=sorted.map((rows,i)=>{
      const split={up:[],upAt:[],down:[],downAt:[]}
      rows.forEach((j,k)=>{
        const v=contribution(lens,groups[i],r.rows[j])
        if(v<0){split.down.push(v);split.downAt.push(k)}
        else{split.up.push(v);split.upAt.push(k)}
      })
      return split
    })
    const values=groups.map(g=>g.value)
    let worst=-1
    values.forEach((v,i)=>{if(v!==null&&v<0&&(worst<0||v<values[worst]))worst=i})
    return packs[lens]={key:lens,values,splits:parts,sorted,worst,level:level(values,groups.map(g=>({up:g.positive,down:-g.negative})))}
  }
  const label=(row,delta)=>'<b>'+escape(row.symbol)+'</b><span>'+(row.dir===1?'Buy':'Sell')+'</span><b class="tone" data-tone="'+tone(delta)+'">'+money(delta)+'</b>'
  const delta=k=>contribution(state.lens,group,r.rows[indices[k]])
  function pin(k){
    pinned=k>=0&&k<indices.length?k:-1
    trade.hidden=pinned<0
    if(pinned>=0){
      trade.innerHTML=label(r.rows[indices[pinned]],delta(pinned))+icon('arrow',14)
      trade.setAttribute('aria-label','Show trade '+r.rows[indices[pinned]].id+' in the list')
    }
    scene.pick(pinned)
  }
  function preview(hit){
    if(!hit||hit.kind!=='t'||hit.i>=indices.length||hit.i===pinned){tag.classList.remove('on');return}
    tag.innerHTML=label(r.rows[indices[hit.i]],delta(hit.i))
    tag.classList.add('on')
    scene.measure()
  }
  // The reading under the finger: the bucket in words, its result and its trades.
  function read(){
    if(!group)return null
    const n=indices.length,what=state.lens==='timing'?'Opened '+named(group):state.lens==='size'?'Capped at '+group.short+' usual size':group.label
    return {what,value:money(group.value)+(broker?' '+broker.currency:''),money:count(n)+(broker?'':' · '+unit),sign:group.value??0}
  }
  const scene=journalScene(get('.dna-scene'),ctx.lite,{values,names,captions,tag,pin:trade,readout,bar:get('.dna-bar'),head:get('.journal-modes'),
    explore:()=>root.querySelector('.stage-explore')},{
    select(i){if(state.group[state.lens]!==i)choose(i)},
    tile(k,open){
      pin(k)
      if(open&&pinned>=0)show(pinned)
    },
    preview,read,
    quiet(on){
      quiet=on
      readout.setAttribute('aria-live',on?'off':'polite')
      if(!on)scene.measure(true)
    },
    current:()=>state.group[state.lens],
    count:()=>data[state.lens].length,
    label:()=>title(state.lens)
  })
  function title(lens){
    return lens==='timing'?'Entry window':lens==='size'?'Size cap':'Charge type'
  }
  function evidence(mark=-1){
    if(drawer.hidden&&mark<0)return
    const n=indices.length,start=state.page*cut
    get('.dna-head h2').innerHTML=n?'<b>'+count(n)+'</b> '+escape(state.lens==='size'?group.short+' usual size':named(group)):'Trade details'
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
  // One sheet. Escape closes it from anywhere on the page and returns focus.
  let guard=0
  drawer.addEventListener('click',event=>{
    if(performance.now()<guard){event.stopPropagation();event.preventDefault()}
  },true)
  function keys(event){
    if(event.key!=='Escape'||drawer.hidden||event.defaultPrevented||root.classList.contains('stage-exploring'))return
    event.preventDefault()
    sheet(false,true)
  }
  function sheet(open,focus){
    if(open&&drawer.hidden)guard=performance.now()+280
    if(!open&&!drawer.hidden&&focus&&(drawer.contains(document.activeElement)||document.activeElement===document.body))summary.focus({preventScroll:true})
    drawer.hidden=!open
    summary.setAttribute('aria-expanded',String(open))
    root.classList.toggle('dna-open',open)
    document.removeEventListener('keydown',keys)
    if(open)document.addEventListener('keydown',keys)
    scene.room(open&&root.clientWidth>=700?Math.min(420,root.clientWidth*.32):0)
    if(open){evidence();if(focus)drawer.querySelector('.dna-close').focus({preventScroll:true})}
  }
  function show(k){
    state.page=Math.floor(k/cut)
    sheet(true,false)
    evidence(k)
  }
  function choose(i,fresh=false){
    const lens=state.lens,model=pack(lens)
    state.group[lens]=i
    group=data[lens][i]
    indices=model.sorted[i]
    state.page=0
    pinned=-1
    trade.hidden=true
    preview(null)
    names.forEach((b,k)=>{b.classList.toggle('now',k===i);b.setAttribute('aria-pressed',String(k===i))})
    values.forEach((b,k)=>b.classList.toggle('now',k===i))
    const value=group.value
    const figure=money(value)
    get('.dna-figure strong').textContent=figure
    // A long amount shrinks to fit the screen instead of running off it.
    get('.dna-figure').style.setProperty('--chars',String(Math.max(6,figure.length)))
    get('.dna-figure small').textContent=value===null?'':unit
    get('.dna-figure').className='dna-figure '+shade(value)
    root.dataset.sign=shade(value)
    get('.dna-line').innerHTML=phrase(lens,group,i===model.worst,ctx.data.demo)
    const [up,down]=rows[lens],split=model.splits[i]
    captions[0].innerHTML=split.up.length?'<b class="tone" data-tone="gain">'+money(group.positive)+'</b> '+count(split.up.length,...up):''
    captions[1].innerHTML=split.down.length?'<b class="tone" data-tone="loss">'+money(group.negative)+'</b> '+count(split.down.length,...down):''
    const n=indices.length
    summary.innerHTML='<span>View</span><b>'+n.toLocaleString('en-US')+'</b><span>'+(n===1?'trade':'trades')+'</span>'+icon('right',16)
    summary.disabled=!n&&group.value===null&&lens!=='costs'
    summary.setAttribute('aria-label','View the '+count(n)+' behind this result')
    const [upper,lower]=splits[lens]
    const total=lens==='size'&&value!==null?['Modeled '+(broker?'P&L':'net'),money(r.net+value)]:[broker?'Settled P&L':'Account net',money(r.net)]
    get('.dna-facts').innerHTML=[...(value===null?[]:[[upper,money(group.positive)],[lower,money(group.negative)]]),total,
      ['Coverage',lens==='size'?count(n)+' capped of '+data.eligible+' eligible':count(n)+' of '+r.rows.length]].map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')
    get('.dna-note').textContent=explanation(lens,group,data,ctx.data.demo,broker)+(n&&n<SMALL&&lens!=='costs'?' Fewer than '+SMALL+' trades: a small sample can mislead.':'')+' All amounts in '+(broker?broker.currency:'account currency')+'.'
    const table=document.querySelector('.dna-table')
    if(table)table.querySelectorAll('tbody tr').forEach((row,k)=>row.classList.toggle('now',k===i))
    scene.point(i)
    scene.measure(fresh||!quiet)
    evidence()
  }
  function change(lens){
    state.lens=lens
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.lens===lens))
    const groups=data[lens],model=pack(lens)
    names.forEach((b,i)=>{
      const g=groups[i]
      b.hidden=!g
      if(!g)return
      b.textContent=short(lens,g)
      b.setAttribute('aria-label',named(g)+', '+(g.value==null?'no data':money(g.value)))
    })
    values.forEach((node,i)=>{
      const g=groups[i]
      node.hidden=!g
      node.innerHTML=g&&g.value!==null&&g.indices.length?'<b class="tone" data-tone="'+tone(g.value)+'">'+money(g.value)+'</b>':''
    })
    const known=groups.some(g=>g.value!==null)
    const empty=get('.dna-empty')
    empty.hidden=known
    empty.innerHTML=known?'':icon(lens==='size'?'stack':'file',30)+'<b>'+(lens==='size'?'More closed trades needed':'No itemized charges')+'</b>'
    root.dataset.lens=lens
    const table=document.querySelector('.dna-table')
    if(table)table.outerHTML=bucketTable(lens,groups,state.group[lens],broker)
    scene.label(title(lens)+', '+lenses.find(row=>row[0]===lens)[1].toLowerCase())
    scene.set(model)
    choose(state.group[lens],true)
  }
  for(const tab of tabs)tab.onclick=()=>{if(tab.dataset.lens!==state.lens)change(tab.dataset.lens)}
  for(const b of names)b.onclick=()=>{scene.clear();choose(+b.dataset.group)}
  for(const b of [prev,next])b.onclick=()=>{
    state.page+=b===prev?-1:1
    evidence()
    if(b.disabled)(b===prev?next:prev).focus({preventScroll:true})
  }
  trade.onclick=()=>{if(pinned>=0)show(pinned)}
  summary.onclick=()=>sheet(drawer.hidden,true)
  get('.dna-close').onclick=()=>sheet(false,true)
  download.onclick=()=>save('tradingrail-'+state.lens+'-trades.csv',reviewCSV(state.lens,group,r.rows,ctx.data.demo,broker),'text/csv')
  change(state.lens)
  return ()=>{
    document.removeEventListener('keydown',keys)
    scene.destroy()
  }
}
