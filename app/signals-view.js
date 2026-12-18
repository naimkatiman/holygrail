import { railInspector } from './rail-inspector.js'
import { netNote } from './experiment.js'
import { doubleCosts } from '../lib/experiment.js'
import { icon, multiple, note } from './ui.js'

// SignalProof first screen: one stage, one headline, a few floating controls.
// Text states the exact value, the model on the stage places it. The shared
// result view passes its own slider, comparison and metric markup in parts.
export function signalPanel(ctx,r,parts) {
  const s=r.summary,draw=ctx.chart==='drawdown'
  const { spread, slip, delay, fee, minutes, gap }=ctx.controls.costs
  const ticks=!ctx.data.market.step
  const delayMax=ticks?120:Math.max(1800,Math.min(86400,Math.floor(ctx.data.market.step*6/1000)))
  const show=n=>s.n?multiple(n):'–'
  const value=draw?-s.drawdown:s.net
  const caption=ticks?'2× slippage':'2× spread & slippage'
  const kind=draw?'Deepest decline':ctx.experiment?caption:'After costs'
  const sign=!s.n?'':value<0?' loss':value>0?' gain':''
  const line=draw?`<span>Worst streak <b>${s.n?s.longest:'–'}</b></span>`:
    `<span class="sp-gross">Gross <b>${show(s.gross)}</b></span><span class="sp-cost">Costs <b>${show(-s.cost||0)}</b></span>`
  const result=`<div class="sp-result${sign}">
      <p class="sp-figure"><strong>${show(value)}</strong></p>
      <p class="sp-line"><span class="sp-kind" data-kind="${kind}">${kind}</span>${line}</p>
      ${ctx.experiment?netNote(ctx,s):''}
    </div>`
  // The one physical control: spread on candles, slippage where quotes carry the spread.
  const handle=ticks?parts.slider('slip','Slippage',0,10,0.1,slip,' bps'):parts.slider('spread','Spread',0,20,0.1,spread,' bps')
  const rest=[ticks?note('Uses recorded bid and ask quotes.'):parts.slider('slip','Slippage per side',0,10,0.1,slip,' bps'),
    parts.slider('delay','Entry delay',0,delayMax,ticks||ctx.data.market.step%30000?1:30,delay,' s'),
    parts.slider('fee','Round-trip fee',0,20,0.1,fee,' bps'),
    parts.slider('minutes','Holding limit',1,1440,1,minutes,' min'),
    ticks?parts.slider('gap','Max tick gap',1,900,1,gap,' s'):''].join('')
  const summary=`<span class="sp-sum">${ticks?'':`<span>Slip <b>${slip}</b></span>`}<span>Fee <b>${fee}</b></span><span>Delay <b>${delay} s</b></span></span>`
  const scenario=doubleCosts(ctx.controls.costs,ticks),base=ctx.experiment
  const trial=`<div class="cost-lab${base?' testing':''}">
      <button id="stress-costs" type="button" data-action="stress-costs" ${!base&&scenario.reason?'disabled':''} aria-pressed="${!!base}"
        aria-label="${base?'Restore original costs':'Try '+caption}" title="${base?'Return to your inputs':scenario.reason||'Hypothetical test. Fees and delay stay fixed.'}">2×</button>
    </div>`
  const inspector=!s.n?`<div class="${ctx.lite?'price-probe':'track-host'}" hidden></div>`:
    ctx.lite?'<div class="price-probe">'+railInspector.replace('<input ','<input id="probe-exit" ')+'</div>':'<div class="track-host">'+railInspector+'</div>'
  const modes=[['result','Net'],['drawdown','Drawdown']].map(([key,label])=>
    `<button type="button" data-action="chart" data-key="${key}" aria-pressed="${draw===(key==='drawdown')}">${label}</button>`).join('')
  const foot=`<summary class="sp-foot" aria-label="Scoring, methods and data">${icon('info',17)}<span>${s.n} scored</span><span>${s.total-s.n} unscored</span>${s.n<30?'<b>Small sample</b>':''}</summary>`
  return `<section class="sp-stage${ctx.lite?' sp-plain sp-flat':''}${draw?' sp-draw':''}${ctx.advanced?' sp-open':''}${s.n?'':' sp-empty'}">
    <div class="sp-world"><div class="plot" tabindex="0" role="group" aria-label="Running result by scored exit. Use left and right arrow keys to move the selection. Press Enter to inspect the exit."><svg width="100%" height="100%" aria-hidden="true"></svg></div></div>
    <p class="sp-none">No scored outcomes. Review the unscored rows or adjust the input period.</p>
    <div class="sp-head">${result}${parts.compare}</div>
    <div class="sp-dock"><div class="sp-handle sp-pin">${handle}</div>
    <div class="sp-bar">
      <details class="model-more sp-setup" ${ctx.advanced?'open':''}>
        <summary class="sp-summary" aria-label="Cost assumptions"><b>Costs</b>${summary}${icon('settings',16)}</summary>
        <div class="sp-sheet" role="group" aria-label="Cost assumptions">${rest}
          <p class="helper">1 bp = 0.01%. Prices use the first observation at or after the delay. An explicit signal expiry overrides the holding limit.</p>
          <button type="button" class="sp-reset" data-action="reset-costs">${icon('reset',16)}Reset assumptions</button>
        </div>
      </details>
      ${trial}
      <div class="sp-switch" role="group" aria-label="Chart">${modes}</div>
      ${inspector}
    </div></div>
    <details class="sp-info">${foot}
      <div class="sp-sheet">
        <div class="sp-next">
          <button type="button" data-action="unscored">${icon('table',20)}<span>${s.total-s.n} unscored signals${r.skipped?'<small>'+r.skipped+' skipped messages</small>':''}</span>${icon('arrow',16)}</button>
          <button type="button" data-action="units">${icon('book',20)}<span>What is R?</span>${icon('arrow',16)}</button>
          <button type="button" data-action="import">${icon('import',20)}<span>Test my signals<small>Drop a price CSV and signals on this view</small></span>${icon('arrow',16)}</button>
        </div>
        <p class="helper">Each column is one scored exit, in order. Its height is the running result after costs on one linear scale, and the plate is break-even. The amber layer is what costs removed. Modeled from quotes. Broker fills are unverified.</p>
      </div>
    </details>
    <p class="sp-honest">Research only. Modeled fills.</p>
  </section>
  <div class="sp-more">${parts.metrics}${s.n<30?note('Fewer than 30 scored signals. Treat these results as a small sample.'):''}</div>`
}
