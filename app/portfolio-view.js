import { recoveryPanel } from './recovery.js'
import { vaultPanel } from './vault.js'
import { patternPanel } from './position-review.js'
import { weekPanel,filteredPositions } from './week.js'
import { badge, cash, change, escape, metric, card, note, tone, percent, amount, stamp, statsTable, tr } from './ui.js'
import { direction, pager, readout } from './proof-view.js'
import { sizePanel } from './size-history.js'
import { frame, legend, chartData } from './charts.js'
import { flagLabels } from '../lib/portfolio.js'

export function trader(ctx,r) {
  const pane=ctx.journalMode||'week'
  const options=[['week','Trading week'],['pattern','Trade sequence']]
  const switches='<div class="lab-modes" role="group" aria-label="Choose a view">'+options.map(([key,name])=>
    `<button type="button" data-journal-mode="${key}" data-action="journal-mode" id="journal-${key}"
      aria-pressed="${key===pane}">${name}</button>`).join('')+'</div>'
  const visual=pane==='pattern'?patternPanel(ctx,r):weekPanel(ctx,r.rows)
  const m = metric('Reported net',cash(r.net),'Currency not read from file',tone(r.net))+
    metric('Win rate',percent(r.rate),r.wins+' of '+r.rows.length+' positions')+
    metric('Flagged positions',r.flagged+' of '+r.rows.length,'Each counted once')+
    metric('Max drawdown',cash(-r.drawdown||0),'Closed positions only',r.drawdown?'down':'')
  const graph = card('Cumulative P&L',legend(chartData(ctx,r))+frame)
  const sessions=card('Entry time · UTC',statsTable(['Entry window','Positions','Avg. net','Total net'],
    r.sessions.map(x=>tr([String(x.hour).padStart(2,'0')+':00 – '+String(x.hour+8).padStart(2,'0')+':00',x.n,x.n?cash(x.avg):'–',x.n?cash(x.net):'–'])).join('')))
  const {chosen:group,label}=filteredPositions(ctx,r)
  const chosen=ctx.flagged?group.filter(x=>x.flags.length):group
  const filter=label?`<div class="subset">${label}<button data-action="all-positions" type="button">All positions</button></div>`:''
  const rows=[...chosen].reverse().slice(ctx.page*10,ctx.page*10+10).map(x=>tr([
    stamp(x.open),stamp(x.t),escape(x.symbol),direction(x.dir),x.lots,
    '<b class="'+tone(x.net)+'">'+cash(x.net)+'</b>',x.flags.map(key=>badge(flagLabels[key],'neutral')).join(' ')||'–',
    `<button class="review-position" type="button" data-action="inspect-position" data-index="${r.rows.indexOf(x)}" aria-label="Review position ${escape(x.id)}">Review</button>`
  ])).join('')
  const table=card('Position journal',filter+(rows?statsTable(['Opened','Closed','Market','Side','Lots','Net','Flags','Review'],rows):'<p class="empty">No matching positions.</p>')+pager(ctx,chosen.length),
    '<label class="checkbox"><input type="checkbox" id="flagged" '+(ctx.flagged?'checked':'')+'> Flagged only</label>','journal-table')
  return sizePanel(r)+`<div class="metrics">${m}</div>`+switches+visual+`<div class="pair">${graph+sessions}</div>`+table
}

export function risk(ctx,r) {
  // A floating loss is stored as a size, so it is shown with its minus sign.
  const loss=n=>n==null?'–':cash(-n||0)
  const summary=readout({label:'Largest floating loss',value:loss(r.worstFloat),cls:r.worstFloat?'down':'',
    notes:'<p class="headline-note">Currency not read from file</p>',terms:[
    {label:'Equity drawdown',value:change(-r.maxDD||0),detail:'Largest observed decline'},
    {label:'Balance drawdown',value:change(-r.balanceDD||0),detail:'Closed balance only'},
    {label:'Equity change',value:change(r.equityReturn),cls:tone(r.equityReturn),detail:'Adjusted for cash flows'}]})
  const lead=`<section class="panel instrument account"><div class="card-head"><h2>Equity versus balance</h2>${legend(chartData(ctx,r))}</div>
    <div class="result-body">${summary}<div class="result-chart">${frame}</div></div></section>`
  const exposure=card('Exposure review',`<div class="metrics">${
    metric('Peak floating loss / balance',r.floatRate==null?'–':change(-r.floatRate||0),'At its worst snapshot')+
    metric('Equity below balance',r.under+' of '+r.series.length,'Snapshots')+
    metric('Net cash flow',cash(r.flow),'Deposits less withdrawals')+
    metric('Longest gap',amount(r.interval)+' h','Between snapshots')}</div>
    <p class="panel-note">Losses between observations can be larger. Balance and equity by themselves cannot establish position sizing or future risk.</p>`)
  const data=ctx.data.equity
  const list=r.series.map((x,i)=>({...x,raw:data[i],index:i})).sort((a,b)=>b.floating-a.floating)
  const table=card('Largest open losses',statsTable(['Time · UTC','Balance','Equity','Cash flow','Floating loss','Drawdown'],
    list.slice(10*ctx.page,10*ctx.page+10).map(x=>tr([`<button type="button" data-snapshot="${x.index}">${stamp(x.t)}</button>`,amount(x.raw.balance),amount(x.raw.equity),cash(x.raw.flow),loss(x.floating),x.dd==null?'–':change(-x.dd||0)])).join(''))+pager(ctx,list.length))
  const warning=r.lossOfCapital||r.unknownBalance?note('Capital reached zero or less, or an external flow exhausted the observed balance. Returns stop at that point.'):''
  const pane=ctx.riskMode||'balance'
  const modes=[['balance','Snapshot'],['recovery','Recovery']]
  const switches='<div class="lab-modes" role="group" aria-label="Choose a view">'+modes.map(([key,name])=>
    `<button type="button" data-risk-mode="${key}" data-action="risk-mode" id="risk-${key}"
      aria-pressed="${key===pane}">${name}</button>`).join('')+'</div>'
  const visual=pane==='recovery'?recoveryPanel(ctx,r):vaultPanel(ctx,r)
  return lead+warning+exposure+switches+visual+table
}
