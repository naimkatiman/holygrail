import { netNote } from './experiment.js'
import { verdict } from './signals-shape.js'
import { breakEven, evenWords } from './signals-even.js'
import { doubleCosts } from '../lib/experiment.js'
import { icon, multiple, percent, note } from './ui.js'

// SignalProof's first screen: one stage, the answer above it, one control
// row in the thumb zone and one Costs sheet. The headline is always the whole
// history; the selected exit speaks only through its tag and the chip, so no
// two numbers on screen describe different scopes under one name.
export function signalPanel(ctx,r,parts) {
  const s=r.summary,draw=ctx.chart==='drawdown'
  const { spread, slip, delay, fee, minutes, gap }=ctx.controls.costs
  const ticks=!ctx.data.market.step
  const delayMax=ticks?120:Math.max(1800,Math.min(86400,Math.floor(ctx.data.market.step*6/1000)))
  const show=n=>s.n?multiple(n):'–'
  const value=draw?-s.drawdown:s.net
  const share=s.n&&s.gross>0&&s.cost>=0?' Costs took '+percent(s.cost/s.gross)+' of the result before costs.':''
  const tone=!s.n?'':value<0?' loss':value>0?' gain':''
  const terms=draw?`<span>Worst losing streak <b>${s.n?s.longest:'–'}</b></span>`:
    `<span class="sp-gross">Before costs <b>${show(s.gross)}</b></span><span class="sp-cost">Costs <b>${show(-s.cost||0)}</b></span>`
  // The sentence names the scope (after costs); the line beside the number says how many trades and which test.
  const scope=s.n?(ctx.experiment?(ticks?'With 2× slippage, ':'With 2× spread & slippage, '):'')+s.n+' trades':''
  const result=`<div class="sp-result${tone}">
      <div class="sp-figure"><strong>${show(value)}</strong><p class="sp-side"><span class="sp-scope">${scope}</span><button type="button" class="sp-unit" data-action="units">1R = risk per trade</button></p></div>
      <p class="sp-verdict">${verdict(s,draw)}</p>
      <p class="sp-line">${terms}</p>
    </div>`
  // Spread on candles, slippage where the quotes carry the spread: the cost the stand's handle moves.
  // Beside it, how far that cost can grow before the history stops making money (lib/landscape.js zeroBand).
  const sweep=draw||!s.n?null:breakEven(ctx.data.market,r.inputs,ctx.controls.costs),even=evenWords(sweep)
  const handle=`<div class="sp-handle"><span class="sp-grip" aria-hidden="true"><i></i></span>${ticks?parts.slider('slip','Slippage',0,10,0.1,slip,' bps'):parts.slider('spread','Spread',0,20,0.1,spread,' bps')}${even?`<span class="sp-even">${even}</span>`:''}</div>`
  const rest=[ticks?note('Uses recorded bid and ask quotes.'):parts.slider('slip','Slippage per side',0,10,0.1,slip,' bps'),
    parts.slider('delay','Entry delay',0,delayMax,ticks||ctx.data.market.step%30000?1:30,delay,' s'),
    parts.slider('fee','Round-trip fee',0,20,0.1,fee,' bps'),
    parts.slider('minutes','Holding limit',1,1440,1,minutes,' min'),
    ticks?parts.slider('gap','Max tick gap',1,900,1,gap,' s'):''].join('')
  const scenario=doubleCosts(ctx.controls.costs,ticks),base=ctx.experiment
  const trial=`<div class="cost-lab${base?' testing':''}">
      <button id="stress-costs" type="button" data-action="stress-costs" ${!base&&scenario.reason?'disabled':''} aria-pressed="${!!base}"
        title="${base?'Return to your inputs':scenario.reason||'Hypothetical test. Fees and delay stay fixed.'}">${icon('lab',16)}<span>${base?'Restore my costs':'Try '+(ticks?'2× slippage':'2× spread & slippage')}</span></button>
    </div>`
  const modes=[['result','Net'],['drawdown','Drawdown']].map(([key,label])=>
    `<button type="button" data-action="chart" data-key="${key}" aria-pressed="${draw===(key==='drawdown')}">${label}</button>`).join('')
  const unscored=s.total-s.n
  return `<section class="sp-stage${ctx.lite?' sp-flat':''}${draw?' sp-draw':''}${s.n?'':' sp-empty'}">
    <div class="sp-world"><div class="plot" aria-label="Scored exits, oldest to latest. Left and right arrows move the selection, Enter opens it."><svg width="100%" height="100%" aria-hidden="true"></svg></div></div>
    <p class="sp-none">No scored outcomes. Review the unscored rows or adjust the input period.</p>
    <div class="sp-head">${result}<div class="sp-compare">${ctx.experiment?'<div class="compare-net trial" aria-live="polite">'+netNote(ctx,s)+'</div>':parts.compare}</div></div>
    <div class="sp-bar">
      <details class="model-more sp-setup" ${ctx.advanced?'open':''}>
        <summary class="sp-summary" aria-controls="sp-costs-sheet">${icon('settings',17)}<b>Costs</b></summary>
        <div class="sp-sheet" id="sp-costs-sheet" role="group" aria-label="Cost assumptions">
          <p class="sp-sheet-title">Trading costs used for every exit</p>${share?`<p class="sp-share">${share.trim()}</p>`:""}
          ${even?`<p class="sp-share sp-even-note">${evenWords(sweep,true)}.${ticks?'':' A wider spread also moves where stops and targets fill, so the result before costs shifts a little.'}</p>`:''}
          ${rest}${trial}
          <p class="helper">1 bp = 0.01%. Prices use the first observation at or after the delay. An explicit signal expiry overrides the holding limit.</p>
          <button type="button" class="sp-reset" data-action="reset-costs">${icon('reset',16)}Reset assumptions</button>
        </div>
      </details>
      <div class="sp-dock-slot">${handle}</div>
      <div class="sp-switch" role="group" aria-label="Chart">${modes}</div>
    </div>
    <p class="sp-honest"><span>Research only. Modeled fills.</span>
      <button type="button" data-action="unscored">${unscored} unscored</button>${s.n&&s.n<30?'<b>Small sample</b>':''}</p>
  </section>
  <div class="sp-more">${parts.metrics}${s.n<30?note('Fewer than 30 scored signals. Treat these results as a small sample.'):''}</div>`
}
