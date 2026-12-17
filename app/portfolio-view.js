import { recoveryPanel } from './recovery.js'
import { vaultPanel } from './vault.js'
import { patternPanel } from './position-review.js'
import { weekPanel,filteredPositions } from './week.js'
import { icon, small, button, badge, escape, price, metric, card, note, tone, percent, amount, multiple, stamp, statsTable, tr } from './ui.js'
import { resultBadge, direction, pager, slider } from './proof-view.js'
import { frame, legend, chartData } from './charts.js'
import { flagLabels } from '../lib/portfolio.js'

export function trader(ctx,r) {
  const pane=ctx.journalMode||'week'
  const options=[['week','Trading week','clock'],['pattern','Trade sequence','bars']]
  const switches='<div class="lab-modes journal-modes">'+options.map(([key,name,ico])=>
    `<button type="button" data-journal-mode="${key}" data-action="journal-mode" id="journal-${key}"
      aria-pressed="${key===pane}">${icon(ico,16)}${name}</button>`).join('')+'</div>'
  const visual=pane==='pattern'?patternPanel(ctx,r):weekPanel(ctx,r.rows)
  const m = metric('Reported net',amount(r.net),'Account currency',tone(r.net))+
    metric('Win rate',percent(r.rate),r.wins+' of '+r.rows.length+' positions')+
    metric('Flagged positions',r.flagged,'Each counted once')+
    metric('Max drawdown',amount(-r.drawdown),'Closed positions only','down')
  const graph = card('Cumulative P&L',legend(chartData(ctx,r))+frame)
  const flags=card('Patterns to review',r.flags.map(x=>`<div class="flag">
    <strong>${flagLabels[x.key]}</strong> ${badge(x.coverage?x.n+' of '+x.coverage:'No evidence','neutral')}
    <p>${x.coverage?'Combined P&L '+amount(x.sum):'No comparable records'}</p></div>`).join('')+
    '<p class="helper">Flags can overlap. A missing recorded stop does not establish intent.</p>',small('patterns','Explain patterns','info'))
  const sessions=card('Entry time · UTC',statsTable(['Entry window','Positions','Avg. net','Total net'],
    r.sessions.map(x=>tr([String(x.hour).padStart(2,'0')+':00 – '+String(x.hour+8).padStart(2,'0')+':00',x.n,amount(x.avg),x.n?amount(x.net):'–'])).join('')))
  const {chosen:group,label}=filteredPositions(ctx,r)
  const chosen=ctx.flagged?group.filter(x=>x.flags.length):group
  const filter=label?`<div class="subset">${label}<button data-action="all-positions" type="button">All positions</button></div>`:''
  const rows=[...chosen].reverse().slice(ctx.page*10,ctx.page*10+10).map(x=>tr([
    stamp(x.open),stamp(x.t),escape(x.symbol),direction(x.dir),x.lots,
    '<b class="'+tone(x.net)+'">'+amount(x.net)+'</b>',x.flags.map(key=>badge(flagLabels[key],'neutral')).join(' ')||'–',
    `<button class="review-position" type="button" data-action="inspect-position" data-index="${r.rows.indexOf(x)}" aria-label="Review position ${escape(x.id)}">Review</button>`
  ])).join('')
  const table=card('Position journal',filter+(rows?statsTable(['Opened','Closed','Market','Side','Lots','Net','Flags','Review'],rows):'<p class="empty">No matching positions.</p>')+pager(ctx,chosen.length),
    '<label class="checkbox"><input type="checkbox" id="flagged" '+(ctx.flagged?'checked':'')+'> Flagged only</label>','journal-table')
  return switches+visual+`<div class="metrics">${m}</div><div class="pair">${graph+flags}</div>${sessions+table}`
}

export function risk(ctx,r) {
  const m=metric('Equity change',percent(r.equityReturn),'Adjusted for cash flows',tone(r.equityReturn))+
    metric('Equity drawdown',percent(-r.maxDD),'Largest observed decline','down')+
    metric('Balance drawdown',percent(-r.balanceDD),'Closed balance only')+
    metric('Largest floating loss',amount(r.worstFloat),'Account currency')
  const graph=card('Equity versus balance',legend(chartData(ctx,r))+frame)
  const flags=card('Exposure review',`<dl>
    <div><dt>Peak floating loss / balance</dt><dd>${percent(r.floatRate)}</dd></div>
    <div><dt>Equity below balance</dt><dd>${r.under} / ${r.series.length}</dd></div>
    <div><dt>Net cash flow</dt><dd>${amount(r.flow)}</dd></div>
    <div><dt>Longest gap</dt><dd>${amount(r.interval)} hours</dd></div>
    </dl><p class="helper">Losses between observations can be larger. Balance and equity by themselves cannot establish position sizing or future risk.</p>`)
  const data=ctx.data.equity
  const list=r.series.map((x,i)=>({...x,raw:data[i],index:i})).sort((a,b)=>b.floating-a.floating)
  const table=card('Largest open losses',statsTable(['Time · UTC','Balance','Equity','Cash flow','Floating loss','Drawdown'],
    list.slice(10*ctx.page,10*ctx.page+10).map(x=>tr([`<button type="button" data-snapshot="${x.index}">${stamp(x.t)}</button>`,amount(x.raw.balance),amount(x.raw.equity),amount(x.raw.flow),amount(x.floating),percent(x.dd)])).join(''))+pager(ctx,list.length))
  const warning=r.lossOfCapital||r.unknownBalance?note('Capital reached zero or less, or an external flow exhausted the observed balance. Returns stop at that point.'):''
  const pane=ctx.riskMode||'balance'
  const modes=[['balance','Snapshot','stack'],['recovery','Recovery','trend']]
  const switches='<div class="lab-modes journal-modes">'+modes.map(([key,name,ico])=>
    `<button type="button" data-risk-mode="${key}" data-action="risk-mode" id="risk-${key}"
      aria-pressed="${key===pane}">${icon(ico,16)}${name}</button>`).join('')+'</div>'
  const visual=pane==='recovery'?recoveryPanel(ctx,r):vaultPanel(ctx,r)
  return switches+visual+`<div class="metrics">${m}</div>${warning}<div class="pair">${graph+flags}</div>${table}`
}

export function replay(ctx,r) {
  const {market}=ctx.data
  const last=market.bars[r.cursor-1],position=r.position, atEnd=r.cursor===market.bars.length
  const signal=position?.signal
  const m=metric('Latest price',price(last.c),stamp(last.t)+' UTC')+
    metric('Position',signal?(signal.dir===1?'Long':'Short'):'Flat',signal?'Entry midpoint '+price(position.entry):'Simulated only')+
    metric('Practice net',r.summary.n?multiple(r.summary.net):'–',r.summary.n+' scored exits',tone(r.summary.net))+
    metric('Revealed',r.cursor,'of '+market.bars.length+' observations')
  const controls=`<div class="transport">
    ${small('restart','Restart session','reset')}
    <button class="btn" data-action="play" ${atEnd?'disabled':''}>${icon(ctx.playing?'pause':'play')}${ctx.playing?'Pause':'Play'}</button>
    <button class="btn" data-action="step" ${atEnd?'disabled':''}>${icon('step')}Step</button>
    <select id="speed" aria-label="Playback speed">${[1,2,5].map(x=>'<option '+(ctx.speed===x?'selected':'')+' value="'+x+'">'+x+'×</option>').join('')}</select>
    </div>`
  const graph=card(escape(market.symbol)+' · '+(market.step?'Candles':'Ticks'),frame+controls,badge(atEnd?'Finished':ctx.playing?'Playing':'Paused','neutral'))
  const body=signal?`<dl><div><dt>Stop</dt><dd>${price(signal.stop)}</dd></div><div><dt>Target</dt><dd>${price(signal.target)}</dd></div></dl>
    ${button('close-trade','Close on next open','close','btn primary full')}`:
    `<div class="model-body">${slider('practiceStop','Stop distance',5,150,1,ctx.practiceStop,' bps')}
    ${slider('practiceReward','Target',0.5,5,0.1,ctx.practiceReward,'R')}
    <div class="row"><button class="btn buy" data-action="buy" ${atEnd?'disabled':''}>${icon('trend')}Buy</button>
    <button class="btn sell" data-action="sell" ${atEnd?'disabled':''}>${icon('drop')}Sell</button></div></div>`
  const opts=ctx.controls.costs
  const ticket=card('Practice order',body+`<p class="helper">Orders advance one step and attempt the next open. ${market.step?opts.spread+' bps modeled spread':'Recorded quotes'}, ${opts.slip} bps slippage per side and ${opts.fee} bps fees. ${opts.minutes} minute limit.</p>`+
    (atEnd?button('restart','Start again','reset','btn full'):''))
  const history=card('Practice history',r.history.length?statsTable(['Time · UTC','Side','Mid entry','Mid exit','Outcome','Net'],
    [...r.history].reverse().slice(10*ctx.page,10*ctx.page+10).map(x=>tr([stamp(x.t),direction(x.dir),price(x.entry),price(x.exit),resultBadge(x),multiple(x.net)])).join(''))+pager(ctx,r.history.length):
    '<p class="empty">Use Buy or Sell to practice. Only completed attempts appear here.</p>')
  return `<div class="metrics">${m}</div><div class="pair">${graph+ticket}</div>${history}`
}
