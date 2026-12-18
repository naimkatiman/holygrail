import { price, exact, escape, icon, multiple, small, button, card, tone, statsTable, tr, stamp } from './ui.js'
import { pager, resultBadge, direction, slider } from './proof-view.js'
import { frame } from './charts.js'

export function orderRuler(last,stop,reward) {
  const step=last*stop/10000
  const display=v=>Number(v.toPrecision(4)).toString()
  return `<div class="move-label"><span>Stop move</span><b>Price distance</b><span>Target move</span></div>
    <div class="move-ruler" aria-hidden="true"><i style="width:${100/(1+reward)}%"></i></div>
    <div class="move-prices"><span>≈ ${display(step)}</span><span>≈ ${display(step*reward)}</span></div>`
}

export function replay(ctx,r) {
  const {market}=ctx.data
  const last=market.bars[r.cursor-1],position=r.position, atEnd=r.cursor===market.bars.length
  const signal=position?.signal,side=signal?(signal.dir===1?'Long':'Short'):'Flat'
  const clock=exact(last.t+(market.step||0)).replace('.000','')
  const from=exact(last.t).replace('.000','')
  const sameDate=from.slice(0,10)===clock.slice(0,10)
  const stopTime=market.step%60000||last.t%60000?clock.slice(11):clock.slice(11,16)+' UTC'
  const openTime=from.slice(0,market.step%60000||last.t%60000?-4:16)
  const interval=!market.step?from:openTime+' to '+(sameDate?stopTime:clock)
  const opts=ctx.controls.costs
  const review=(i,label)=>`<button type="button" class="review-link" data-action="review-attempt" data-index="${i}">${label} ${icon('right',14)}</button>`
  const quote=`<header class="desk-quote">
    <div><small>${escape(market.symbol)} · ${market.step?'Close':'Midpoint'}</small>
      <strong>${price(last.c)}</strong>
      <time datetime="${new Date(last.t+(market.step||0)).toISOString()}" title="${market.step?'Close ':'Tick '}${clock}">${interval}</time></div>
    <div class="desk-stat">
      <small>${signal?'Entry '+price(position.entry):'Simulated position'}</small>
      <b class="${signal&&signal.dir===1?'up':signal?'down':''}">${side}</b>
      ${r.history.length?review(r.history.length-1,'Review '+(r.history.at(-1).net==null?'attempt':multiple(r.history.at(-1).net))):'<small>No scored exits</small>'}
    </div>
  </header>`
  const transport=`<div class="transport">
    ${small('restart','Restart session','reset')}
    <button class="btn" type="button" id="desk-play" data-action="play" ${atEnd?'disabled':''}>${icon(ctx.playing?'pause':'play')}${ctx.playing?'Pause':'Play'}</button>
    <button class="btn" type="button" id="desk-step" data-action="step" ${atEnd?'disabled':''}>${icon('step')}Step</button>
    <select id="speed" aria-label="Playback speed">${[1,2,5].map(x=>'<option '+(ctx.speed===x?'selected':'')+' value="'+x+'">'+x+'×</option>').join('')}</select>
  </div>`
  const total=market.bars.length
  const graph=`<section class="desk-glass" aria-label="Revealed market history">
    <div class="desk-chartbar">
      <div><span class="desk-status">${atEnd?'Finished':ctx.playing?'Playing':'Paused'}</span>
        <span>Revealed <b data-revealed="${r.cursor}">${r.cursor}</b> of ${total}</span>
      </div>
      <select aria-label="Visible observations" id="desk-window"></select>
      <div class="segmented"><button type="button" data-depth>3D</button><button type="button" data-paper>2D</button></div>
    </div>
    <div class="desk-chart" data-proof="replay-plot">${frame}</div>
    <div class="desk-playbar" data-running="${Boolean(ctx.playing)}">${transport}</div>
  </section>`
  const costs=`<small class="desk-terms">${market.step?opts.spread+' bps spread':'Recorded spread'} · ${opts.slip} bps slip per side · ${opts.fee} bps fee · ${opts.minutes} min limit</small>`
  const progress=signal?Math.max(0,Math.min(1,(last.c-signal.stop)/(signal.target-signal.stop))):0
  const current=signal?`<div class="desk-trade">
    <div><span>Entry</span><b>${price(position.entry)}</b></div>
    <div><span>Latest</span><b>${price(last.c)}</b></div>
  </div><div class="position-ruler">
    <div class="move-label"><span>Stop</span><b>Last midpoint</b><span>Target</span></div>
    <div class="move-ruler"><i style="width:${progress*100}%"></i></div>
    <div class="move-prices"><span>${price(signal.stop)}</span><span>${price(signal.target)}</span></div>
  </div>${button('close-trade','Close on next open','close','btn primary full')}`:`
    <details class="plan-order" ${ctx.orderExpanded?'open':''}>
      <summary>Settings <b>Stop ${ctx.practiceStop} bps · Target ${ctx.practiceReward}R</b>${icon('down',16)}</summary>
      <div class="model-body">${slider('practiceStop','Stop distance',5,150,1,ctx.practiceStop,' bps')}
      ${slider('practiceReward','Target',0.5,5,0.1,ctx.practiceReward,'R')}</div>
      <div class="order-ruler">${orderRuler(last.c,ctx.practiceStop,ctx.practiceReward)}</div>
    </details>
    <div class="row desk-orders">
      <button type="button" class="btn buy" id="desk-buy" data-action="buy">${icon('trend')}Buy</button>
      <button type="button" class="btn sell" id="desk-sell" data-action="sell">${icon('drop')}Sell</button>
    </div>`
  const ticket=`<section class="desk-ticket" aria-label="Practice order">
    <div class="desk-ticket-head"><h2>${atEnd?'Session complete':signal?'Practice position':'Practice order'}</h2>
      <small>${atEnd?'No more prices':signal?side+' · '+price(position.entry):'Advances 1 step. Attempts next open.'}</small>
    </div>
    ${atEnd?'<button type="button" class="btn primary full" data-action="restart" id="desk-restart">Start again</button>':current}
    ${costs}
  </section>`
  const history=r.history.length?card('Practice history',statsTable(['Time · UTC','Side','Mid entry','Mid exit','Outcome','Net','Review'],
    [...r.history].reverse().slice(10*ctx.page,10*ctx.page+10).map((x,i)=>tr([
       stamp(x.t),direction(x.dir),price(x.entry),price(x.exit),resultBadge(x),multiple(x.net),
       review(r.history.length-1-10*ctx.page-i,'Review')
    ])).join(''))+pager(ctx,r.history.length),'<b class="'+tone(r.summary.net)+'">'+(r.summary.n?'Net '+multiple(r.summary.net):'Unscored')+'</b>','practice-history'):''
  return `<section class="panel practice-desk">${quote}${graph}${ticket}</section>`+history
}
