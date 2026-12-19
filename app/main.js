import { connections, connectDemo } from './connections.js'
import { connectReview } from './trade-review.js'
import { mountMarket } from './reference-market.js'
import { openSpread } from './spread-review.js'
import { toggleExperiment,restoreExperiment,editExperiment,arrangeFiles } from './experiment.js'
import { navigation,updateTools,toolKeys } from './navigation.js'
import { clearCandles } from './candle-scene.js'
import { connectRecovery } from './recovery.js'
import { connectVault } from './vault.js'
import { connectPattern } from './position-review.js'
import { connectWeek } from './week.js'
import { connectPaths, pathSlot } from './paths.js'
import { splitPanel,splitContent,connectDivider } from './periods.js'
import { mountLandscape, landscapeSlot } from './landscape.js'
import { bindSignalMap } from './outcome-map.js'
import { connectDial } from './dial.js'
import { releaseRelief } from './relief.js'
import { defaults, verifySignals } from '../lib/proof.js'
import { summary } from '../lib/research.js'
import { analyze, available, loadFiles, views } from '../lib/workspace.js'
import { decode, FILE_LIMIT } from '../lib/files.js'
import { exampleWithCharges as example, template } from '../lib/examples.js'
import { advance, begin } from '../lib/practice.js'
import { report, checkReport, rowCSV } from '../lib/reports.js'
import { escape, icon, small, button, names, badge, date } from './ui.js'
import { chartData, plot } from './charts.js'
import { ledger, research, resultPanel, strategyControls } from './proof-view.js'
import { risk, trader } from './portfolio-view.js'
import { replay, orderRuler } from './desk.js'
import { openDialog, fields, requirements, syncImport } from './dialogs.js'
import { checkFiles, verificationResult } from './record-view.js'
import { cardInfo } from './card-data.js'
import { shareSummary } from './scorecard.js'

const el = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
function inputById(id) {
  const input=el(id)
  if (!(input instanceof HTMLInputElement)) throw Error('Missing input '+id)
  return input
}
const titles = { signals:'SignalProof', lab:'Strategy Lab', journal:'TraderDNA', risk:'CopyRisk', replay:'MarketReplay' }
const hashView = () => location.hash==='#market' ? 'market' : views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'signals'
const ctx = {
  lite:new URLSearchParams(location.search).get('lite')==='1',
  data:example(), view:hashView(), controls:null, chart:'3d', page:0, filter:'all', query:'', flagged:false,
  snapshot:null,episode:0,riskMode:'balance',flatBalance:false,journalMode:'review',review:null, pattern:null, record:null, segment:null, subset:null, offset:0, labPane:'cost', rank:499, limit:15, flatRisk:false, flatSurface:false, scenarioIndex:null, practice:null, playing:false, speed:1,orderExpanded:false,flatPractice:false,candles:null, experiment:null, comparison:null, practiceStop:30, practiceReward:1.5, advanced:false
}
let closeMarket, closeReview, current, timer, notice, generation=0

function toast(message) {
  clearTimeout(notice)
  el('toast').textContent=message
  el('toast').hidden=false
  notice=setTimeout(()=>{el('toast').hidden=true},4500)
}
function problem(err) {
  if (dialog.open && el('problem')) {
    el('problem').textContent=err.message
    el('problem').className='problem'
    el('problem').scrollIntoView({block:'nearest'})
  } else toast(err.message)
}
function intervalText(market) {
  if (!market.step) return 'Bid/ask ticks'
  return (market.step%60000?market.step/1000+'s':market.step/60000+'m')+' candles'
}
function header() {
  const { data:d, view }=ctx
  const m=d.market
  const source=d.broker?d.broker.currency:view==='risk'||view==='journal'?'Account':m?.symbol??'Account'
  if(!el('rail').querySelector('nav')) {
    el('rail').querySelector('.brand').insertAdjacentHTML('beforeend',small('menu','Close menu','close'))
    el('rail').insertAdjacentHTML('beforeend',`<nav aria-label="Tools">${navigation()}</nav>
    <div class="rail-bottom">
      ${button('records','Public records','signals','rail-link')}
      ${button('guide','Guide & methods','book','rail-link')}
      <a class="rail-link source-link" href="https://github.com/naimkatiman/holygrail/tree/feat/tradingrail" target="_blank" rel="noopener noreferrer">${icon('code')}Source on GitHub</a>
      ${button('clear','Clear workspace','trash','rail-link')}
      <div class="privacy">${icon('lock',16)}<div><b>Local only</b><small>Files stay on this device</small></div></div>
    </div>`)
  }
  updateTools(ctx)
  el('rail').querySelector('button[data-action="clear"]').toggleAttribute('hidden',d.demo)
  document.body.dataset.view=view
  document.body.classList.toggle("lite",ctx.lite)
  const lite=`<button type="button" id="lite" data-action="lite" aria-pressed="${ctx.lite}"
    title="Use flat charts across the workspace without WebGL" aria-label="Lite view, use flat charts">
    <i></i>Lite${ctx.lite?' on':''}</button>`
  if(view==='market'){
    el('topbar').dataset.key='market'
    el('topbar').innerHTML=small('menu','Open navigation','menu')+'<b class="fx-brand">TradingRail</b><span class="fx-status">ECB history</span><span class="spacer"></span>'+lite+
      '<button class="btn primary" data-action="import">'+icon('import')+'<span>Use my data</span></button>'
    el('heading').innerHTML='<h1>FX exposure</h1>'+(connections()||'<button class="fx-mt5" data-action="spread-review">'+icon('chart',18)+' MT5 spreads '+icon('arrow',16)+'</button>')
    document.title='FX exposure · TradingRail'
    return
  }
  const invite=view==='signals'?'Test my signals':view==='journal'?'Import trades':view==='risk'?'Import equity':'Import data'
  const key=JSON.stringify([source,Boolean(d.broker),d.demo,Boolean(current),invite])
  if (key!==el('topbar').dataset.key) el('topbar').innerHTML=`${small('menu','Open navigation','menu')}
    <button class="asset" data-action="source" aria-label="Select dataset. Current ${escape(source)}">
      <span class="asset-symbol">${icon(source.startsWith('BTC')?'btc':source.includes('XAU')?'gold':'stack',20)}</span>
      <b>${escape(source)}</b> ${icon('down',15)}
      ${badge(d.broker?'StocksTrader demo':d.demo?'Synthetic data':'Local files',d.demo||d.broker?'sample':'positive')}
    </button>
    <span class="spacer"></span>
    <button class="btn" data-action="export" aria-label="Export report" ${current?'':'disabled'}>${icon('export')}<span>Export</span></button>
    <button class="btn primary" data-action="import">${icon('import')}<span>${invite}${view==='signals'?'<small>Price CSV + signals</small>':''}</span></button>`
  el('topbar').dataset.key=key
  document.title=names[view]+' · TradingRail'
  const rows=view==='journal'?d.trades:view==='risk'?d.equity:m?.bars
  const count={ journal:d.trades.length+(d.broker?' settled deals':' positions'),risk:d.equity.length+' snapshots',replay:'Practice session',
    signals:d.signals.length+' signals', lab:(current?.rows?.length??0)+' candidates' }[view]
  const sub=[names[view]===titles[view]?'':names[view],count,!['journal','risk'].includes(view)&&m?intervalText(m):'','UTC'].filter(Boolean)
  const last=view==='replay'&&ctx.practice?ctx.practice.cursor-1:rows?.length-1
  const start=rows?.length?date(rows[0].t):'',end=rows?.length?date(rows[last].t):''
  const period=start?`<span class="period">${icon('calendar',16)} ${start}${end===start?'':' – '+end}</span>`:''
  const privacy=view==='signals'?'<span class="on-device">'+icon('lock',13)+'Local only</span>':''
  el('heading').innerHTML=`<div><h1><span class="phone-brand">TradingRail</span>${titles[view]}</h1><div class="sub">${sub.map(x=>'<span>'+x+'</span>').join('')}${privacy}</div></div><div class="view-tools">${period}${lite}</div>`
}

const exitSelection={id:null}
function refreshChart(r=current) {
  const node=document.querySelector('.plot')
  releaseRelief()
  clearCandles()
  if (!node || !r) return
  const openRow = id => {
    const i=r.rows.findIndex(r=>r.id===id)
    if(i>=0) openDialog(dialog,'detail',ctx,r,i)
  }
  plot(node,chartData(ctx,r),['lab','signals'].includes(ctx.view)?openRow:null,!ctx.lite&&ctx.chart==='3d',ctx.view==='replay'?ctx:null,exitSelection)
}
function labPanel(r) {
  const modes=[['cost','Cost surface','lab'],['periods','Holdout','history'],['paths','Stress','bars']]
  const tabs=modes.map(([key,label,ico])=>`<button id="mode-${key}" type="button" data-action="study" data-key="${key}" aria-pressed="${ctx.labPane===key}">${icon(ico,16)}${label}</button>`).join('')
  const experiment=ctx.labPane==='cost'?landscapeSlot():ctx.labPane==='periods'?splitPanel(r.rows,ctx.controls.fraction):pathSlot(r)
  return `<div class="lab-modes" role="group" aria-label="Research view">${tabs}</div>`+experiment+strategyControls(ctx)
}

function render(focus='') {
  let html
  current=null
  closeReview?.()
  closeReview=null
  closeMarket?.()
  closeMarket=null
  if(ctx.view==='market'){
    releaseRelief()
    clearCandles()
    header()
    closeMarket=mountMarket(el('content'),ctx.lite,download)
    if(focus)el(focus)?.focus({preventScroll:true})
    return
  }
  if (!available(ctx.data)[ctx.view]) {
    html=`<section class="panel intro">${icon(ctx.view,34)}<h2>${names[ctx.view]} needs data</h2><p>${requirements[ctx.view]}</p>${button('import','Import data','import','btn primary')} ${button('source','Try a sample','stack')}</section>`
  } else {
    try {
      current=analyze(ctx.view,ctx.data,ctx.controls,ctx.practice)
      if (ctx.view==='signals'||ctx.view==='lab') {
        html=(ctx.view==='lab'?labPanel(current):'')+resultPanel(ctx,current)+
          (ctx.view==='lab'?research(current):'')+ledger(ctx,current)
      } else html=({journal:trader,risk,replay})[ctx.view](ctx,current)
    } catch(err) {
      if(ctx.experiment){
        restoreExperiment(ctx)
        toast(err.message)
        return render('stress-costs')
      }
      current=null
      stop()
      html=(ctx.view==='lab'?strategyControls(ctx):'')+`<section role="alert" class="panel intro"><p>${escape(err.message)}</p>${button('import','Change data','import')}</section>`
    }
  }
  header()
  el('content').innerHTML=html
  if(ctx.view==='journal')el('heading').insertAdjacentHTML('beforeend',connections(true))
  refreshChart()
  connectDial(ctx.lite)
  connectDivider()
  connectPaths(ctx,current)
  connectWeek(ctx,current,render)
  connectPattern(ctx,current,render)
  closeReview=connectReview(ctx,current,download)
  connectVault(ctx,current)
  connectRecovery(ctx,current,render)
  const plan=document.querySelector('.plan-order')
  if(plan instanceof HTMLDetailsElement){
    plan.open=matchMedia('(min-width:851px)').matches||ctx.orderExpanded
    plan.ontoggle=()=>{if(plan.isConnected&&matchMedia('(max-width:850px)').matches)ctx.orderExpanded=plan.open}
  }
  bindSignalMap()
  mountLandscape(ctx,current,costs=>{
    if(!ctx.comparison) ctx.comparison={costs:{...ctx.controls.costs},n:current.summary.n,net:current.summary.net}
    ctx.controls.costs=costs
    ctx.page=0
    render()
    document.querySelector('.stage').scrollIntoView({block:'start'})
  })
  if (focus) el(focus)?.focus({preventScroll:true})
}
function stop() {
  clearInterval(timer)
  ctx.playing=false
}
function clearFilters() {
  exitSelection.id=null
  restoreExperiment(ctx)
  ctx.subset=null
  ctx.scenarioIndex=null
  ctx.comparison=null
  Object.assign(ctx,{filter:'all',query:'',flagged:false,page:0,chart:'3d'})
}
function replace(data) {
  generation++
  dialog.close()
  stop()
  clearFilters()
  ctx.journalMode='review'
  ctx.review=null
  ctx.pattern=ctx.record=null
  ctx.snapshot=null
  ctx.riskMode='balance'
  ctx.episode=0
  ctx.segment=null
  ctx.offset=0
  ctx.data=data
  ctx.labPane='cost'
  ctx.rank=499
  ctx.limit=15
  ctx.controls={costs:{...defaults},rule:data.signals.length?'import':'breakout',length:12,reward:1.5,stopBps:30,riskPct:1,fraction:0.3}
  ctx.practice=data.market?begin(data.market):null
  ctx.advanced=false
  ctx.practiceStop=30
  ctx.practiceReward=1.5
  ctx.speed=1
  ctx.orderExpanded=false
  ctx.candles=null
  if (ctx.view!=='market'&&!available(data)[ctx.view]) {
    ctx.view=views.find(k=>available(data)[k])
    history.replaceState(null,'','#'+ctx.view)
  }
  render()
  window.scrollTo(0,0)
}
function drawLedger() {
  const box=document.querySelector('.ledger')
  if(!box) return render()
  box.outerHTML=ledger(ctx,current)
  bindSignalMap()
}
function menu(show) {
  if(show)pausePractice()
  el('backdrop').hidden=!show
  el('rail').classList.toggle('open',show)
  el('shell').inert=show
  if(show) el('rail').querySelector('button').focus()
  else el('topbar').querySelector('button')?.focus({preventScroll:true})
}
async function textFile(file) {
  if (file.size>FILE_LIMIT) throw Error('Limit each file to 24 MiB.')
  return decode(await file.arrayBuffer())
}
// Dropping files only fills the normal review form. Submit remains explicit.
function isFileDrag(event) {
  return event.dataTransfer?.types.includes('Files')
}
window.addEventListener('dragover',event=>{
  if(!isFileDrag(event)||dialog.open||ctx.view!=='signals')return
  event.preventDefault()
  const over=event.target instanceof Element&&event.target.closest('.stage')
  document.querySelector('.stage')?.classList.toggle('receiving',!!over)
  if(event.dataTransfer)event.dataTransfer.dropEffect=over?'copy':'none'
})
window.addEventListener('dragleave',event=>{
  if(!event.relatedTarget)document.querySelector('.receiving')?.classList.remove('receiving')
})
window.addEventListener('drop',async event=>{
  if(!isFileDrag(event)||dialog.open||ctx.view!=='signals')return
  event.preventDefault()
  document.querySelector('.receiving')?.classList.remove('receiving')
  if(!(event.target instanceof Element)||!event.target.closest('.stage'))return
  const files=Array.from(event.dataTransfer.files)
  openDialog(dialog,'import',ctx,current,0)
  const form=el('import-form')
  const ticket=++generation
  const active=()=>ticket===generation&&dialog.open&&form.isConnected
  form.inert=true
  try{
    const chosen=await arrangeFiles(files,textFile)
    if(!active())return
    for(const [key,file] of chosen){
      const transfer=new DataTransfer()
      transfer.items.add(file)
      inputById('file-'+key).files=transfer.files
    }
    syncImport(form)
  }catch(error){
    if(active())problem(error)
  }finally{
    form.inert=false
  }
})
async function load(event) {
  event.preventDefault()
  const form=event.target
  const key=++generation
  const submit=form.querySelector('[type="submit"]')
  submit.disabled=true
  try {
    if (form.id==='records-form') {
      const selected=Array.from(inputById('records-files').files)
      const out=el('verification')
      el('problem').textContent=''
      el('problem').className=''
      out.replaceChildren()
      if (selected.length>501 || selected.reduce((n,file)=>n+file.size,0)>FILE_LIMIT) throw Error('Limit the combined check to 24 MiB.')
      const files=[]
      for(const file of selected) {
        const text=await textFile(file)
        try {files.push(JSON.parse(text))} catch {throw Error('Choose valid JSON exports.')}
      }
      const result=await checkFiles(files,form.elements.pair.value.trim().toUpperCase(),form.elements.month.value)
      if (generation!==key || !dialog.open || !form.isConnected) return
      out.innerHTML=verificationResult(result)
      out.scrollIntoView({block:'nearest'})
      return
    }
    // Read every selection at submit time. Later choices belong to a new import.
    const readInput=input=>input.type==='file'?input.files[0]:input.value
    const submitted=new Map()
    for(const input of form.querySelectorAll('input,select'))submitted.set(input,readInput(input))
    const options={offset:+form.elements.offset.value,interval:+form.elements.interval.value*1000,symbol:form.elements.symbol.value}
    const route=form.querySelector('#use-case').value
    const files={}
    for(const kind of Object.keys(fields)) {
      const input=inputById('file-'+kind)
      if(input.closest('[data-slot]').hasAttribute('hidden')) continue
      const file=submitted.get(input)
      if(file)files[kind]=await textFile(file)
    }
    if(key!==generation||!dialog.open||!form.isConnected)return
    for(const [input,original] of submitted){
      if(readInput(input)!==original)throw Error('Selection changed during import. Review the files and submit again.')
    }
    if(route==='signals' && !files.signals) throw Error('Add signals and matching prices, or select Test a strategy to use prices alone.')
    const next=loadFiles(files,options)
    if(route==='lab' && !next.market?.step) throw Error('Choose candles to test a strategy. Use Practice for ticks.')
    if (route!=='all') ctx.view=route
    else if (next.signals.length) ctx.view='signals'
    else if(next.market) ctx.view=next.market.step?'lab':'replay'
    else ctx.view=next.trades.length?'journal':'risk'
    history.replaceState(null,'','#'+ctx.view)
    replace(next)
    toast('Local files loaded. '+(next.skipped?next.skipped+' messages skipped.':''))
  } catch(error) {
    if(form.id!=='records-form'||(generation===key&&form.isConnected&&dialog.open))throw error
  } finally { submit.disabled=false }
}
function download(name,content,type) {
  const url=URL.createObjectURL(new Blob([content],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const activeReport=()=>report(ctx.view,ctx.data,ctx.controls,ctx.practice)

function pausePractice(){
  if(!ctx.playing)return
  stop()
  render('desk-play')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePractice()})
window.addEventListener('pagehide',pausePractice)

function practice(order) {
  const focused=document.activeElement
  const focus=focused instanceof HTMLElement && focused.closest('.practice-desk')?focused.id:''
  const previous=ctx.practice.history.length
  ctx.practice=advance(ctx.practice,ctx.data.market,order,{...ctx.controls.costs,stopBps:ctx.practiceStop,reward:ctx.practiceReward})
  if(ctx.practice.history.length>previous) { ctx.page=0;stop() }
  const done=ctx.practice.cursor===ctx.data.market.bars.length
  if(done)stop()
  render(done?'desk-restart':focus&&!['desk-buy','desk-sell'].includes(focus)?focus:'desk-step')
}
function play() {
  if(ctx.playing)return pausePractice()
  ctx.playing=true
  render('desk-play')
  timer=setInterval(()=>{
    if(document.hidden||dialog.open||!el('backdrop').hidden)return pausePractice()
    try {practice('next')} catch(e) {stop();problem(e)}
  },1000/ctx.speed)
}

function nudge(direction) {
  const input=inputById('ctrl-spread')
  const before=input.value
  if(direction>0) input.stepUp()
  else input.stepDown()
  if(input.value===before)return
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  const trigger=document.querySelector('[data-action="'+(direction>0?'increase':'decrease')+'"]')
  if(trigger instanceof HTMLElement)trigger.focus({preventScroll:true})
}

async function action(btn) {
  const {action:a,key,index}=btn.dataset
  if(a==='menu') return menu(el('backdrop').hidden)
  if(!el('backdrop').hidden) menu(false)
  if(a==='lite'){
    stop()
    ctx.lite=!ctx.lite
    const url=new URL(location.href)
    if(ctx.lite)url.searchParams.set('lite','1')
    else url.searchParams.delete('lite')
    // Local file origins may forbid changing a query string.
    try{history.replaceState(null,'',url)}catch{}
    render('lite')
    return
  }
  if(a==='connect-demo')return connectDemo(dialog,data=>{
    ctx.view='journal'
    history.replaceState(null,'','#journal')
    replace(data)
    el('page').focus({preventScroll:true})
  })
  if(a==='spread-review')return openSpread(dialog,download)
  if(a==='review-file')return openDialog(dialog,'import',{...ctx,view:'journal'},current,0)
  if(a==='dismiss') {dialog.close();return}
  if(a==='play') return play()
  if(ctx.playing) {stop();render()}
  if(a==='sample'||a==='confirm-clear') return replace(example(key||'XAUUSD'))
  if(a==='remove-file') {
    const input=inputById('file-'+key)
    input.value=''
    syncImport(input.form)
    input.focus()
    return
  }
  if(a==='template') return download('synthetic-'+key+'.csv',template(key),'text/csv')
  if(a==='png') {
    const canvas=el('evidence-image')
    if(!(canvas instanceof HTMLCanvasElement))return
    const file='tradingrail-'+ctx.view+'.png'
    const mark=generation
    const label=canvas.getAttribute('aria-label')
    btn.disabled=true
    try{
      const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(mark!==generation||!dialog.open||!canvas.isConnected||canvas.getAttribute('aria-label')!==label)return
      if(!image)throw Error('Could not encode this image. Save the JSON report instead.')
      download(file,image,'image/png')
    }finally{btn.disabled=false}
    return
  }
  if(a==='copy-png') {
    const canvas=el('evidence-image')
    if(!(canvas instanceof HTMLCanvasElement))return
    btn.disabled=true
    try{
      if(!navigator.clipboard?.write || typeof ClipboardItem==='undefined') throw Error('Image copy is unavailable in this browser. Use Save PNG instead.')
      const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!image)throw Error('Could not encode this image. Use Save PNG instead.')
      await navigator.clipboard.write([new ClipboardItem({'image/png':image})])
      toast('PNG copied to clipboard.')
    }finally{btn.disabled=false}
    return
  }
  if(a==='copy-summary') {
    if(!current)return
    const counts=dialog.querySelector('button[data-card-mode="counts"]')?.getAttribute('aria-pressed')==='true'
    const text=shareSummary(cardInfo(ctx.view,ctx.data.demo,current,counts,!!ctx.data.broker))
    if(!navigator.clipboard?.writeText) throw Error('Clipboard access is unavailable here. Use Save PNG or Save JSON instead.')
    await navigator.clipboard.writeText(text)
    toast('Summary copied to clipboard.')
    return
  }
  if(a==='save') return download('tradingrail-'+ctx.view+'.json',JSON.stringify(await activeReport(),null,2),'application/json')
  if(a==='rows') return download('tradingrail-results.csv',rowCSV(current.rows),'text/csv')
  if(a==='print') {dialog.close();window.print();return}
  if(a==='increase'||a==='decrease') return nudge(a==='increase'?1:-1)
  if(a==='risk-mode'){
    ctx.riskMode=btn.dataset.riskMode
    render(btn.id)
    return
  }
  if(a==='journal-mode'){
    ctx.journalMode=btn.dataset.journalMode
    ctx.subset=null;ctx.page=0;ctx.flagged=false
    render('journal-'+ctx.journalMode)
    return
  }
  if(a==='inspect-position'){
    ctx.journalMode='pattern'
    ctx.pattern='all'
    ctx.record=Number(index)
    render('pattern')
    el('pattern-panel').scrollIntoView({block:'center'})
    return
  }
  if(a==='all-positions') {
    ctx.subset=null;ctx.page=0;ctx.flagged=false
    render()
    document.querySelector('.journal-table')?.scrollIntoView({block:'start'})
    return
  }
  if(a==='stress-costs'&&ctx.view==='signals'&&current){
    cancelAnimationFrame(pendingCost)
    ctx.advanced=Boolean(document.querySelector('.model-more[open]'))
    toggleExperiment(ctx,current)
    ctx.page=0
    render('stress-costs')
    return
  }
  if(a==='undo-costs'||a==='restore-model') return restoreCost()
  if(a==='reset-costs') {ctx.experiment=null;ctx.comparison=null;ctx.controls.costs={...defaults};ctx.page=0;return render()}
  if(a==='study') {
    ctx.labPane=key
    render('mode-'+key)
    return
  }
  if(a==='chart') {
    ctx.chart=key
    render()
    const active=document.querySelector('.plot-panel button[aria-pressed="true"]')
    if(active instanceof HTMLElement) active.focus({preventScroll:true})
    return
  }
  if(a==='outcomes') {
    ctx.page=0;ctx.filter=key;ctx.query='';drawLedger()
    const active=document.querySelector('.map-filters [aria-pressed=true]')
    if(active instanceof HTMLElement) active.focus({preventScroll:true})
    return
  }
  if(a==='inspect-tile') {
    const selected=document.querySelector('.trade-tile[aria-current]')
    if(selected) openDialog(dialog,'detail',ctx,current,Number(selected.getAttribute('data-row')))
    return
  }
  if(a==='latest-exit'&&current?.summary?.n) {
    const id=current.summary.series.at(-1).id
    const i=current.rows.findIndex(row=>row.id===id)
    if(i>=0)openDialog(dialog,'detail',ctx,current,i)
    return
  }
  if(a==='unscored') {
    ctx.filter='unscored';ctx.query='';ctx.page=0;drawLedger()
    document.querySelector('.ledger').scrollIntoView({block:'start'})
    return
  }
  if(a==='prev'||a==='next') {
    ctx.page=Math.max(0,ctx.page+(a==='next'?1:-1))
    drawLedger()
    return
  }
  if(a==='buy'||a==='sell'||a==='close-trade'||a==='step') return practice(a==='close-trade'?'close':a==='step'?'next':a)
  if(a==='restart-confirm') {
    const start=el('start-at')
    if (!(start instanceof HTMLSelectElement)) throw Error('Select a starting point.')
    const i=Math.max(1,Math.floor(ctx.data.market.bars.length*Number(start.value)/100))
    ctx.practice=begin(ctx.data.market,i)
    ctx.page=0;dialog.close();return render()
  }
  openDialog(dialog,a==='restart'?'reset-session':a,ctx,current,Number(index))
}

document.addEventListener('click',event=>{
  if (!(event.target instanceof Element)) return
  const target=event.target
  const btn=target.closest('[data-action]')
  if(btn) {action(btn).catch(problem);return}
  const row=target.closest('[data-row]')
  if(row) openDialog(dialog,'detail',ctx,current,Number(row.getAttribute('data-row')))
  const tool=target.closest('nav a[data-tool]')
  if(tool){
    if(!el('backdrop').hidden)menu(false)
    if(tool.getAttribute('aria-current')==='page'){
      event.preventDefault()
      window.scrollTo(0,0)
      el('page').focus({preventScroll:true})
    }
  }
})
document.addEventListener('keydown',toolKeys)
dialog.addEventListener('submit',event=>load(event).catch(problem))
dialog.addEventListener('close',()=>{
  if(dialog.open) return
  generation++
  dialog.replaceChildren()
})
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!el('backdrop').hidden)menu(false)})
window.addEventListener('hashchange',()=>{
  if(location.hash&&location.hash!=='#market'&&!views.includes(location.hash.slice(1))) return
  dialog.close()
  stop()
  clearFilters()
  ctx.view=hashView()
  render('page')
  window.scrollTo(0,0)
})
let pendingCost=0
function compareCost(input) {
  const key=input.dataset.field
  if(!current?.rows || !['signals','lab'].includes(ctx.view) || !(key in defaults)) return
  editExperiment(ctx)
  if (!ctx.comparison) ctx.comparison={costs:{...ctx.controls.costs},n:current.summary.n,net:current.summary.net}
  cancelAnimationFrame(pendingCost)
  pendingCost=requestAnimationFrame(()=>{
    if(!input.isConnected)return
    const costs={...ctx.controls.costs,[key]:+input.value}
    try {
      // Only replay one price path during a drag. Stress simulations and the
      // full tables are recomputed on commit and never feed this measurement.
      const rows=verifySignals(current.inputs,ctx.data.market,costs)
      const trial={...current,rows,summary:summary(rows)}
      const template=document.createElement('template')
      template.innerHTML=resultPanel({...ctx,controls:{...ctx.controls,costs}},trial)
      for (const q of ['.equation','.cost-total','.chart-foot','.metrics','.compare-net','.price-probe','.cost-lab','.track-host']) {
        const original=document.querySelector(q), fresh=template.content.querySelector(q)
        if (original&&fresh) original.replaceWith(fresh)
      }
      refreshChart(trial)
    } catch (err) {problem(err)}
  })
}

function restoreCost() {
  cancelAnimationFrame(pendingCost)
  if(ctx.comparison) ctx.controls.costs=ctx.comparison.costs
  ctx.comparison=null
  ctx.page=0
  render()
}

document.addEventListener('input',event=>{
  const input=event.target
  if (!(input instanceof HTMLInputElement)) return
  if(input.form?.id==='records-form') {
    generation++
    el('verification').replaceChildren()
    el('problem').textContent=''
  }
  if(input.id==='query') {
    ctx.query=input.value;ctx.page=0
    const pos=input.selectionStart
    drawLedger()
    inputById('query').focus({preventScroll:true})
    inputById('query').setSelectionRange(pos,pos)
  }
  if(input.type==='range' && input.dataset.field) {
    input.style.setProperty('--pct',100*(+input.value-Number(input.min))/(+input.max-Number(input.min))+'%')
    input.parentElement.querySelector('output').textContent=input.value+input.dataset.unit
    if(input.dataset.field==='fraction' && el('periods')){
      el('periods').querySelector('.era-result').innerHTML=splitContent(current.rows,Number(input.value)/100)
    }
    const ruler=el('content').querySelector('.order-ruler')
    if(ruler&&input.dataset.field.startsWith('practice')){
      const last=ctx.data.market.bars[ctx.practice.cursor-1]
      ruler.innerHTML=orderRuler(last.c,+inputById('ctrl-practiceStop').value,+inputById('ctrl-practiceReward').value)
    }
    if(input.id==='ctrl-spread'){
      const rate=input.parentElement.querySelector('.rate-hint')
      if(rate)rate.textContent=(+input.value/100).toFixed(3)+'%'
    }
    compareCost(input)
  }
})
async function change(input) {
  if(input.id==='use-case'||input.id.startsWith('file-')) {
    if(input.id.startsWith('file-') && input.closest('[data-slot]').hidden) {
      input.form.querySelector('#use-case').value='all'
    }
    syncImport(input.form)
  }
  const key=input.dataset.field
  if(key) {
    if(key in defaults)editExperiment(ctx)
    cancelAnimationFrame(pendingCost)
    ctx.scenarioIndex=null
    if (!(key in defaults)) ctx.comparison=null
    ctx.advanced=Boolean(document.querySelector('.model-more[open]'))
    if (key in defaults) ctx.controls.costs[key]=+input.value
    else if(key.startsWith('practice')) ctx[key]=+input.value
    else ctx.controls[key]=key==='fraction'?+input.value/100:+input.value
    ctx.page=0;render(input.id)
  }
  if(input.id==='risk-size')render('risk-size')
  if(input.id==='filter') {ctx.page=0;ctx.filter=input.value;drawLedger();el('filter').focus({preventScroll:true})}
  if(input.id==='flagged') {ctx.page=0;ctx.flagged=input.checked;render('flagged')}
  if(input.id==='desk-window') {
    stop()
    ctx.candles=+input.value
    render('desk-window')
  }
  if(input.id==='speed') {ctx.speed=+input.value;if(ctx.playing){stop();play()}}
  if(input.id==='rule') {ctx.controls.rule=input.value;clearFilters();render('rule')}
  if(input.id==='check-report'&&input.files[0]) {
    const key=generation
    const state=await checkReport(await textFile(input.files[0]),await activeReport())
    if(key!==generation||!dialog.open) return
    el('problem').textContent=state.reason
    el('problem').className=state.ok?'success':'problem'
    el('problem').scrollIntoView({block:'nearest'})
  }
}
document.addEventListener('change',event=>change(event.target).catch(problem))
window.addEventListener('resize',()=>{
  if(window.innerWidth>=960&&!el('backdrop').hidden)menu(false)
  const plan=document.querySelector('.plan-order')
  if(plan instanceof HTMLDetailsElement)plan.open=window.innerWidth>850||ctx.orderExpanded
  refreshChart()
})
window.addEventListener('beforeprint',()=>refreshChart())
window.addEventListener('afterprint',()=>refreshChart())
replace(ctx.data)
