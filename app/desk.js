import { price, exact, escape, icon, multiple, tone, statsTable, tr, stamp } from './ui.js'
import { pager, resultBadge, direction, slider } from './proof-view.js'
import { deskModel, STOP, REWARD } from './replay-model.js'

const TICKS=10,TIMES=5
const signed=n=>(n>0?'+':'')+price(n)

// The whole practice desk as markup. Parts tagged data-rp are swapped in place
// after each step, so the stage and the focused control survive. Nothing here
// reads an observation at or after the cursor.
export function replay(ctx,r) {
  const {market}=ctx.data
  const model=deskModel(ctx,r)
  const {last,done,open}=model
  const position=r.position,signal=position?.signal,side=signal?(signal.dir===1?'Long':'Short'):'Flat'
  const clock=exact(last.t+(market.step||0)).replace('.000','')
  const from=exact(last.t).replace('.000','')
  const sameDate=from.slice(0,10)===clock.slice(0,10)
  const stopTime=market.step%60000||last.t%60000?clock.slice(11):clock.slice(11,16)+' UTC'
  const openTime=from.slice(0,market.step%60000||last.t%60000?-4:16)
  const interval=!market.step?from:openTime+' to '+(sameDate?stopTime:clock)
  const when=`<time datetime="${new Date(last.t+(market.step||0)).toISOString()}" title="${market.step?'Close ':'Tick '}${clock}">${interval}</time>`
  const opts=ctx.controls.costs
  const state=done?'done':signal?'open':'flat'
  const armed=ctx.practiceSide===-1?-1:1
  const figure=open?`<p class="rp-figure"><strong>${multiple(open.net)}</strong><b>${side}</b></p>
      <p class="rp-line"><span>Entry <b>${price(model.entry)}</b></span><span>Last <b>${price(last.c)}</b></span>${when}</p>`:
    `<p class="rp-figure"><strong>${price(last.c)}</strong><b>${escape(market.symbol)}</b></p>
      <p class="rp-line"><b>${signed(model.change)}</b>${signal?'<span>'+side+'</span>':''}${when}</p>`
  const orders=done?`<span class="rp-done">Session complete</span>
      <button type="button" class="rp-go" data-action="restart" id="desk-restart">${icon('reset')}Start again</button>`:
    signal?`<button type="button" class="rp-go" data-action="close-trade" id="desk-close">${icon('close')}Close on next open</button>`:
    `<button type="button" class="rp-buy${armed===1?' armed':''}" id="desk-buy" data-action="buy">${icon('trend')}Buy</button>
      <button type="button" class="rp-sell${armed===-1?' armed':''}" id="desk-sell" data-action="sell">${icon('drop')}Sell</button>`
  const shown=Math.min(r.cursor,55)
  const counts=[12,24,40,55].filter(n=>n===55||n<shown)
  const review=i=>`<button type="button" class="review-link" data-action="review-attempt" data-index="${i}">Review ${icon('right',14)}</button>`
  const rows=[...r.history].reverse().slice(10*ctx.page,10*ctx.page+10).map((x,i)=>tr([
    stamp(x.t),direction(x.dir),price(x.entry),price(x.exit),resultBadge(x),multiple(x.net),review(r.history.length-1-10*ctx.page-i)
  ])).join('')
  const net=r.summary.n?multiple(r.summary.net):'Unscored'
  const pin=(name,inner='')=>`<span class="rp-pin ${name}">${inner}</span>`
  const handle=(key,label,range)=>`<div class="rp-pin rp-level rp-${key}" data-level="${key}" role="slider" tabindex="0" aria-orientation="vertical" aria-label="${label}"
      aria-valuemin="${range.min}" aria-valuemax="${range.max}" aria-valuenow="${key==='stop'?ctx.practiceStop:ctx.practiceReward}"><i></i><span>${label}</span><b></b></div>`
  return `<section class="rp-stage practice-desk${ctx.lite?' rp-plain':''}" data-rpa="stage" data-state="${state}" data-tone="${tone(open?open.net:model.change)}">
    <div class="rp-scene" id="desk-scene" tabindex="0" role="group" aria-label="Revealed candles, newest at the right. Left and right arrows inspect one."><svg width="100%" height="100%" aria-hidden="true"></svg></div>
    <div class="rp-result" data-rp="result">${figure}</div>
    <div class="rp-labels" aria-hidden="true">${pin('rp-tick').repeat(TICKS)}${pin('rp-time').repeat(TIMES)}${pin('rp-tag')}
      ${pin('rp-level rp-entry','<i></i><span>Entry</span><b></b>')}${pin('rp-level rp-last','<i></i><b></b>')}</div>
    ${handle('target','Target',REWARD)}${handle('stop','Stop',STOP)}
    <p class="rp-say" aria-live="polite"></p>
    <div class="rp-bar" role="group" aria-label="Practice order">
      <button type="button" class="rp-chip" id="desk-plan" aria-expanded="false" aria-controls="rp-ticket" aria-label="Order settings">
        <span data-rp="chip"><span>Stop <b>${ctx.practiceStop} bps</b></span><span>Target <b>${ctx.practiceReward}R</b></span></span>${icon('settings',16)}</button>
      <div class="rp-transport">
        <button type="button" id="desk-reset" data-action="restart" aria-label="Restart session" title="Restart session">${icon('reset')}</button>
        <button type="button" id="desk-play" data-action="play" data-rp="play" aria-pressed="${Boolean(ctx.playing)}" ${done?'disabled':''}>${icon(ctx.playing?'pause':'play')}${ctx.playing?'Pause':'Play'}</button>
        <button type="button" id="desk-step" data-action="step" data-rpa="step" ${done?'disabled':''}>${icon('step')}Step</button>
        <select id="speed" aria-label="Playback speed">${[1,2,5].map(x=>'<option '+(ctx.speed===x?'selected':'')+' value="'+x+'">'+x+'×</option>').join('')}</select>
      </div>
      <div class="rp-orders" data-rp="orders">${orders}</div>
    </div>
    <div class="rp-side">
    <button type="button" class="rp-info" id="desk-info" aria-expanded="false" aria-controls="rp-more" aria-label="Progress, costs and how this works">
      ${icon('info',17)}<span data-rp="progress"><b data-revealed="${r.cursor}">${r.cursor.toLocaleString('en-US')}</b> of ${market.bars.length.toLocaleString('en-US')}<i style="--at:${(100*r.cursor/market.bars.length).toFixed(2)}%"></i></span></button>
    <button type="button" class="rp-history" id="desk-history" data-rpa="history" aria-expanded="false" aria-controls="rp-log" aria-label="Practice history" ${r.history.length?'':'hidden'}>
      ${icon('history',17)}<span data-rp="net">${r.history.length} <b class="${tone(r.summary.net)}">${net}</b></span></button>
    </div>
    <div class="rp-sheet" id="rp-ticket" role="group" aria-label="Order settings" tabindex="-1" hidden>
      <div class="rp-head" data-rp="head"><h2>${done?'Session complete':signal?'Practice position':'Practice order'}</h2>
        <small>${done?'No more prices':signal?side+' · filled '+price(position.entry):'Fills at the next open'}</small></div>
      <div class="rp-plan" data-rpa="plan" ${signal||done?'hidden':''}>
        ${slider('practiceStop','Stop distance',STOP.min,STOP.max,STOP.step,ctx.practiceStop,' bps')}
        ${slider('practiceReward','Target',REWARD.min,REWARD.max,REWARD.step,ctx.practiceReward,'R')}
      </div>
      <dl class="rp-fills" data-rp="fills" ${signal?'':'hidden'}>${signal?[['Entry',price(position.entry)],['Stop',model.show(signal.stop)],['Target',model.show(signal.target)],['Last',price(last.c)]]
        .map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>').join(''):''}</dl>
      <label class="rp-window">Candles shown<select id="desk-window" data-rp="window" ${counts.length<2?'disabled':''}>${counts.map(n=>
        '<option value="'+n+'"'+(ctx.candles===n?' selected':'')+'>Last '+Math.min(shown,n)+'</option>').join('')}</select></label>
    </div>
    <div class="rp-sheet" id="rp-more" role="group" aria-label="How this works" tabindex="-1" hidden>
      <p class="desk-terms">${market.step?opts.spread+' bps spread':'Recorded spread'} · ${opts.slip} bps slip per side · ${opts.fee} bps fee · ${opts.minutes} min limit</p>
      <p>Each block is one revealed ${market.step?'candle':'tick'}. The body spans open to close, the rod spans high to low and the pale band marks the close. Later prices stay hidden until you step.</p>
      <p>Drag the stop and target sheets, or use the order settings. An order fills at the next open midpoint with the modeled costs above. The open result marks a position at the last close, so a manual close at the next open can differ.</p>
      <p>Practice only. Fills are modeled, not executed.</p>
    </div>
    <div class="rp-sheet practice-history" id="rp-log" role="group" aria-label="Practice history" tabindex="-1" hidden><div data-rp="log">
      <div class="rp-head"><h2>Practice history</h2><b class="${tone(r.summary.net)}">${r.summary.n?'Net '+net:net}</b></div>
      ${statsTable(['Time · UTC','Side','Mid entry','Mid exit','Outcome','Net','Review'],rows)}${pager(ctx,r.history.length)}
    </div></div>
  </section>`
}
