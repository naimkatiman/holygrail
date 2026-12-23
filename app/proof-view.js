import { comparisonControl, netNote } from './experiment.js'
import { signalMap, bucket, lossRun } from './outcome-map.js'
import { timeline } from './timeline.js'
import { icon, control, option, small, card, metric, tr, statsTable, badge, note, escape, price, tone, percent, stamp, exact, multiple } from './ui.js'
import { frame } from './charts.js'
import { levelsSlot } from './levels.js'
import { explanations } from '../lib/proof.js'
import { edgeTest, edgeSentence, asBets } from '../lib/edge.js'

export const states = { target:'Target', stop:'Stopped', time:'Time exit', edited:'Edited', missing:'Missing', different:'Other market',
  invalidated:'Invalidated', gap:'Data gap', missed:'Missed entry', overlap:'Overlap', ambiguous:'Ambiguous', expired:'Expired',
  partial:'Partial', unfinished:'Unfinished', manual:'Manual', limit:'Time limit' }

export function resultBadge(r) {
  const cls = r.net == null ? 'neutral' : r.net < 0 ? 'negative' : r.net > 0 ? 'positive' : 'neutral'
  return badge(states[r.state],cls)
}

function metrics(s) {
  const curve = s.series.filter((_,i) => i % Math.max(1,Math.ceil(s.n/28))===0)
  return `<div class="metrics">
    ${metric('Win rate',percent(s.rate),s.wins+' of '+s.n+' scored signals')}
    ${metric('Expectancy',multiple(s.avg),'Per scored signal',tone(s.avg))}
    ${metric('Max drawdown',s.n?multiple(-s.drawdown):'–','Peak to trough','down',curve.map(p=>-p.drawdown))}
    ${metric('Longest losing run',s.n?String(s.longest):'–','Consecutive losses')}
  </div>`
}

// One figure leads. The lines under it show how it is made up.
export function readout({label,value,cls='',key='',notes='',bar='',terms}) {
  return `<div class="equation">
    <div class="headline"><span class="headline-label">${key?'<i class="key '+key+'"></i>':''}${label}</span>
      <strong class="${cls}">${value}</strong>${notes}</div>${bar}
    <div class="terms">${terms.map(t=>`<div class="term ${t.key??''}"><span>${t.key?'<i class="key '+t.key+'"></i>':''}${t.label}</span>
      <b class="${t.cls??''}">${t.value}</b><small>${t.detail}</small></div>`).join('')}</div></div>`
}

function outcomeLine(ctx,r) {
  const s=r.summary,draw=ctx.chart==='drawdown'
  const label=draw?'Deepest decline':ctx.experiment?'After costs at '+(ctx.data.market.step?'2× spread & slippage':'2× slippage'):'After costs'
  const show=n=>s.n?multiple(n):'–'
  const share=s.gross>0&&Number.isFinite(s.cost/s.gross)?percent(s.cost/s.gross)+' of gross':'Spread, slippage, fees'
  const value=draw?-s.drawdown:s.net
  const missing=s.total-s.n?`<button type="button" data-action="unscored">${s.total-s.n} unscored</button>`:'All signals'
  const terms=draw?[{label:'After costs',value:show(s.net),detail:'Full period'},{label:'Worst streak',value:s.n?s.longest:'–',detail:'Consecutive losses'}]:
    [{label:'Before costs',value:show(s.gross),detail:'Same entries and exits',key:'gross'},{label:'Costs',value:show(-s.cost||0),detail:share,key:'fee-label'}]
  terms.push({label:'Scored',value:s.n+' of '+s.total,detail:missing+(r.skipped?' · '+r.skipped+' skipped messages':'')})
  // One bar is the whole gross result. Costs take their share from the right.
  const part=s.gross>0?Math.max(0,Math.min(1,s.net/s.gross)):0
  const bar=draw?'':`<div class="share-bar${s.gross>0?'':' none'}" aria-hidden="true"><i style="width:${100*part}%"></i></div>`
  return readout({label,bar,value:show(value),cls:s.n?tone(value):'',key:draw?'fall':'net',terms,
    notes:'<button type="button" class="net-note units" data-action="units">1R = planned risk '+icon('info',14)+'</button>'+netNote(ctx,s)})
}

const hints={delay:'After publication',slip:'Each fill'}
export function slider(key,label,min,max,step,value,unit='') {
  return control({id:'ctrl-'+key,label,min,max,step,value,unit,
    hint:key==='spread'?(value/100).toFixed(3)+'%':hints[key]??'',attrs:`data-field="${key}"`})
}

function compareBar(ctx,s) {
  const ref=ctx.comparison
  if(!ref) return `<div class="compare-net idle">Change a cost to compare it with the current result.</div>`
  const delta=s.net-ref.net
  const changed=ref.n!==s.n
  const comparison=!ref.n||!s.n?'Scored results changed':delta===0?'No change':(delta>0?'Up ':'Down ')+multiple(Math.abs(delta),false)
  const oldSpread=ref.costs.spread
  const latest=ctx.controls.costs.spread
  const spreadChange=ctx.data.market.step && oldSpread!==latest
  const spread=spreadChange?'Spread '+oldSpread+' → '+latest+' bps':'Assumptions changed'
  const net=(ref.n?multiple(ref.net):'Unscored')+' → '+(s.n?multiple(s.net):'Unscored')
  return `<div class="compare-net" aria-live="polite">
    <div><strong class="${ref.n&&s.n?tone(delta):''}">${comparison}</strong>
    <small>${spread}</small><small>${net}${changed?' · '+ref.n+' → '+s.n+' scored':''}</small></div>
    <button type="button" data-action="undo-costs" title="Restore initial assumptions" aria-label="Restore initial assumptions${spreadChange?', including '+oldSpread+' bps spread':''}">${icon('reset',14)} Restore</button>
  </div>`
}

export function model(ctx,r) {
  const { spread, slip, delay, fee, minutes, gap } = ctx.controls.costs
  const ticks = !ctx.data.market.step
  const delayMax=ticks?120:Math.max(1800,Math.min(86400,Math.floor(ctx.data.market.step*6/1000)))
  const body = `<div class="model-body">
    ${ticks ? note('Uses recorded bid and ask quotes.') : slider('spread','Spread',0,20,0.1,spread,' bps')}
    ${slider('slip','Slippage per side',0,10,0.1,slip,' bps')}
    ${slider('delay','Entry delay',0,delayMax,ticks||ctx.data.market.step%30000?1:30,delay,' s')}</div>
    <div class="model-foot">${compareBar(ctx,r.summary)}
    <div class="cost-total">Modeled costs <b>${r.summary.n?multiple(-r.summary.cost):'–'}</b></div></div>
    <details class="model-more" ${ctx.advanced?'open':''}>
      <summary>${icon('settings',16)} More assumptions <small>Fee ${fee} bps · Holding limit ${minutes} min${ticks?' · Tick gap '+gap+' s':''}</small>${icon('down',14)}</summary>
      <div class="model-body">${slider('fee','Round-trip fee',0,20,0.1,fee,' bps')}
      ${slider('minutes','Holding limit',1,1440,1,minutes,' min')}
      ${ticks?slider('gap','Max tick gap',1,900,1,gap,' s'):''}</div>
      <p class="helper">1 bp = 0.01%. Prices use the first observation at or after the delay. An explicit signal expiry overrides the holding limit.</p>
    </details>`
  return card('Execution costs',body,`<div class="head-tools">${ctx.view==='signals'?comparisonControl(ctx,r.summary):''}${small('reset-costs','Reset assumptions','reset')}</div>`,'model')
}

// The verdict on chance stands with the result it qualifies.
export function luckTest(r) {
  const luck=edgeSentence(edgeTest(asBets(r.rows)))
  // One sentence, word for word. Only its verdict is set heavier.
  const end=luck.indexOf(':')+1||luck.length
  return `<div class="luck"><h3>Luck test</h3>
    <p><strong>${luck.slice(0,end)}</strong>${luck.slice(end)}</p>
    <small>This assumes one version was tried. If you tried 20 settings and kept the best, it needs 20 times the evidence.</small></div>`
}

export function resultPanel(ctx,r,rules='') {
  const s=r.summary
  const active=ctx.lite&&ctx.chart==='3d'?'result':ctx.chart
  const modes=[['result','Result'],['drawdown','Drawdown'],...(ctx.lite?[]:[['3d','3D by cost']])]
  const buttons=modes.map(([k,label])=>`<button data-action="chart" data-key="${k}" aria-pressed="${active===k}">${label}</button>`).join('')
  const probe=s.n?`<div class="price-probe">
    <div class="probe-controls">
      <button data-probe-step="-1" type="button" aria-label="Previous scored exit">${icon('left',16)}</button>
      <input id="probe-exit" type="range" aria-label="Inspect cumulative result by scored exit" min="1" max="${s.n}" value="${s.n}" step="1">
      <button data-probe-step="1" type="button" aria-label="Next scored exit">${icon('right',16)}</button>
    </div>
    <div class="probe-detail"><span>Exit <b data-probe-index></b> of ${s.n} <time></time></span><output for="probe-exit"></output></div>
    <button type="button" class="btn open-probe">Inspect ${icon('arrow',14)}</button>
  </div>`:'<div class="price-probe" hidden></div>'
  const signal=ctx.view==='signals'
  const title=ctx.chart==='drawdown'?'Net drawdown':active==='3d'?'Cumulative result by cost level':'Cumulative result'
  const chart=`<div class="result-chart">${active==='3d'?levelsSlot(!ctx.data.market.step):frame}${probe}</div>`
  const plot=card(title,`<div class="result-body">${outcomeLine(ctx,r)}${chart}</div>`+(signal?luckTest(r):''),
    `<div class="segmented" role="group" aria-label="Chart view">${buttons}</div>`,'plot-panel'+(signal?' instrument':''))
  // Strategy Lab leads with its own holdout, so its controls come first here.
  return `<div class="stage${signal?' workbench':''}">${signal?plot+model(ctx,r):rules+model(ctx,r)+plot}</div>`+metrics(s)+
    (s.n<30 ? note('Fewer than 30 scored signals. Treat these results as a small sample.'):'')
}

export function pager(ctx,n) {
  const pages=Math.max(1,Math.ceil(n/10))
  return `<div class="pages"><span>${n?ctx.page*10+1:0}–${Math.min(ctx.page*10+10,n)} of ${n}</span>
    <button data-action="prev" class="small" aria-label="Previous page" ${ctx.page?'':'disabled'}>${icon('left',16)}</button>
    <button data-action="next" class="small" aria-label="Next page" ${ctx.page+1<pages?'':'disabled'}>${icon('right',16)}</button></div>`
}

export function ledger(ctx,r) {
  const {filter,query}=ctx
  const run=lossRun(r.rows)
  const ordered=filter==='streak'?[...run]:r.rows.map((item,index)=>({item,index}))
  const list=ordered.reverse().filter(({item:x})=>{
    const include=filter==='streak'||filter==='all'||bucket(x)===filter||x.state===filter
    return include && (x.id+' '+x.symbol).toLowerCase().includes(query.toLowerCase().trim())
  })
  ctx.page=Math.max(0,Math.min(ctx.page,Math.ceil(list.length/10)-1))
  const rows=list.slice(10*ctx.page,10*ctx.page+10).map(({item:x,index})=>`<tr data-row="${index}">
    <td><button class="id-btn" data-action="detail" data-index="${index}"><span>${escape(x.id)}</span><small class="ledger-stamp">${stamp(x.t)}</small></button></td>
    <td>${stamp(x.t)}</td><td>${escape(x.symbol)}</td>
    <td>${direction(x.dir)}</td><td>${resultBadge(x)}</td><td>${multiple(x.gross)}</td>
    <td>${multiple(x.cost==null?null:-x.cost)}</td>
    <td class="${tone(x.net)} emph">${multiple(x.net)}</td><td>${icon('right',16)}</td></tr>`).join('')
  const table=statsTable(['Signal','Published · UTC','Market','Side','Outcome','Gross','Costs','Net',''],rows)
  const search=`<div class="table-controls"><label class="search">${icon('search',16)}
    <input id="query" type="search" aria-label="Search signal ID or market" placeholder="Search signals" maxlength="60" value="${escape(query)}"></label>
    <select id="filter" aria-label="Filter outcomes">${[['all','All outcomes'],['wins','Profitable'],['losses','Losses'],['flat','Flat'],['streak','Longest losing run'],['unscored','Unscored'],['target','Target'],['stop','Stopped'],['time','Time exit']].map(([k,v])=>option(k,v,filter)).join('')}</select></div>`
  const details=card('Signal ledger',(rows?table:'<p class="empty">No matching signals.</p>')+pager(ctx,list.length)+
    (ctx.view==='signals'?`<button class="drop-hint" type="button" data-action="import">${icon('lock',16)}Drop CSV or Telegram JSON</button>`:''),search,'entries')
  return '<div class="ledger">'+signalMap(ctx,r.rows,list,run)+details+'</div>'
}

export function direction(dir) {
  return `<span class="side ${dir===1?'up':'down'}">${icon(dir===1?'trend':'drop',15)}${dir===1?'Buy':'Sell'}</span>`
}

export function detail(x,market=null) {
  const entries=[['Published',exact(x.t)],['Eligible from',exact(x.ready)],['Expiry',exact(x.end)],
    ['Planned entry',price(x.planned)],['Stop',price(x.stop)],['Target',price(x.target)],
    ['Entry bucket',exact(x.entryAt)],['Entry midpoint',price(x.entry)],['Resolved',exact(x.at)],['Exit midpoint',price(x.exit)],
    ['Gross result',multiple(x.gross)],['Spread',multiple(x.spread,false)],['Slippage and fees',multiple(x.charges,false)],['Net result',multiple(x.net)]]
  const chart=timeline(x,market)
  const outcome=x.net==null?'Unscored':multiple(x.net)
  const fills=x.entry==null?'':`<div class="fill-route">
    <div>Entry midpoint<b>${price(x.entry)}</b><small>${stamp(x.entryAt)} UTC</small></div>
    ${icon('arrow',22)}
    <div>Exit midpoint<b>${price(x.exit)}</b><small>${x.exit==null?'Unresolved':stamp(x.at)+' UTC'}</small></div>
  </div>`
  return `<article class="inspect">
    <div class="inspect-head">
      <div class="row">${direction(x.dir)} <strong>${escape(x.symbol)}</strong> ${resultBadge(x)}</div>
      <div><span>Net result</span><strong class="${tone(x.net)}">${outcome}</strong></div>
    </div>
    ${fills}
    ${chart}
    <div class="conclusion">${icon('info',16)}<span>${explanations[x.state]}</span></div>
    ${x.net==null?'':`<div class="fill-equation">
      <span>Gross <b>${multiple(x.gross)}</b></span>
      <span>Spread <b>${multiple(-x.spread)}</b></span>
      <span>Slip + fees <b>${multiple(-x.charges)}</b></span>
      <span>Net <b class="${tone(x.net)}">${multiple(x.net)}</b></span>
    </div>`}
    <small class="fill-limit">Modeled from quotes. Broker fills are unverified.</small>
    <details class="raw-detail"><summary>Exact prices and times ${icon('down',16)}</summary>
      <dl>${entries.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${note('An entry bucket is the start of a candle or a tick timestamp. Quotes alone cannot establish a broker fill. Times are UTC.')}
    </details></article>`
}

export function strategyControls(ctx) {
  const {rule,length,reward,stopBps,riskPct}=ctx.controls
  const rules=[]
  if(ctx.data.signals.length) rules.push(['import','Supplied signals'])
  if(ctx.data.market.step) rules.push(['breakout','Range breakout'],['reversion','Fade breakout'],['cross','Mean crossover'])
  const select=`<select id="rule" aria-label="Strategy rule">${rules.map(([k,v])=>option(k,v,rule)).join('')}</select>`
  return `<section class="panel rules"><div class="card-head"><h2>Strategy rules</h2>${select}</div><div class="rule-fields">
    ${rule!=='import'?slider('length','Lookback',3,50,1,length,' bars')+slider('stopBps','Stop distance',5,150,1,stopBps,' bps')+slider('reward','Target',0.5,5,0.1,reward,'R'):''}
    ${ctx.labPane==='paths'?'':slider('riskPct','Stress risk per trade',0.1,5,0.1,riskPct,'%')}</div>
    <p class="helper">${rule==='import'?'Reuses the current signals and execution settings.':rule==='cross'?'Enter after the close crosses the mean of previous closes.':
      'Enter '+(rule==='reversion'?'against':'with')+' a close outside the previous high–low range.'} Adjusting a rule after you see the holdout makes the result exploratory.</p></section>`
}

export function research(r) {
  const { stress, regimes, sensitivity }=r
  const b=card('Execution sensitivity',statsTable(['Costs and delay','Scored','Avg. net','Drawdown'],
    sensitivity.map(x=>tr([x.name,x.n,multiple(x.avg),x.n?multiple(-x.drawdown):'–'])).join(''))+
    '<p class="helper">The delayed case waits one extra bar or 30 seconds for ticks. Observed bid/ask spreads remain in every tick test.</p>')
  const c=card('Prior market conditions',statsTable(['Regime','Scored','Wins','Avg. net'],
    regimes.map(x=>tr([x.name,x.n,percent(x.rate),multiple(x.avg)])).join(''))+
    '<p class="helper">Direction uses only the 20 moves before publication. Small groups can be unreliable.</p>')
  const d=card('Drawdown stress',stress?`<dl>
    <div><dt>Drawdown of at least 25%</dt><dd>${percent(stress.quarter)} of paths</dd></div>
    <div><dt>Drawdown of at least 50%</dt><dd>${percent(stress.half)} of paths</dd></div>
    <div><dt>Capital depleted</dt><dd>${percent(stress.zero)} of paths</dd></div>
    <div><dt>Median simulated change</dt><dd>${percent(stress.median)}</dd></div>
    <div><dt>5th to 95th percentile</dt><dd>${percent(stress.p05)} to ${percent(stress.p95)}</dd></div></dl>
    <p class="helper">1,000 resampled paths of ${stress.horizon} sequential trades. Overlapping exposure and margin are excluded.</p>`:
    '<p class="empty">At least 10 scored results are required.</p>',badge('Simulation','neutral'))
  return `<div class="grid-three">${b+c+d}</div>`
}
