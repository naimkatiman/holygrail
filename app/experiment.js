import { doubleCosts, inputRole } from '../lib/experiment.js'
import { icon, multiple } from './ui.js'

export function comparisonControl(ctx,summary) {
  const base=ctx.experiment
  const ticks=!ctx.data.market.step
  const scenario=doubleCosts(ctx.controls.costs,ticks)
  const caption=ticks?'2× slippage':'2× spread & slippage'
  const label=base?'Restore original':'Try '+caption
  const delta=base&&base.n&&summary.n?multiple(summary.net-base.net):'Unscored'
  const old=base?.n?multiple(base.net):'Unscored'
  return `<div class="cost-lab${base?' testing':''}">
    ${base?`<div class="change-note" role="status"><span>${caption}</span>
       <strong>${delta} net change</strong><small>Original ${old} · ${base.n} → ${summary.n} scored</small></div>`:''}
    <button id="stress-costs" type="button" data-action="stress-costs" ${!base&&scenario.reason?'disabled':''}
       aria-pressed="${!!base}" title="${base?'Return to your inputs':scenario.reason||'Hypothetical test. Fees and delay stay fixed.'}">
       ${icon(base?'reset':'lab',17)}<span>${label}</span>${base?'':icon('arrow',16)}</button>
    ${!base&&scenario.reason?`<small class="limit-hint">${scenario.reason}</small>`:''}
    <button class="drop-invite" type="button" data-action="import">${icon('import',15)}Drop files here or choose data</button>
  </div>`
}

export function toggleExperiment(ctx,current) {
  if(ctx.experiment){
    restoreExperiment(ctx)
    return
  }
  const scenario=doubleCosts(ctx.controls.costs,!ctx.data.market.step)
  if(!scenario.costs)throw Error(scenario.reason)
  ctx.experiment={costs:ctx.controls.costs,n:current.summary.n,net:current.summary.net,previous:ctx.comparison}
  ctx.comparison=null
  ctx.controls.costs=scenario.costs
}

export function restoreExperiment(ctx){
  if(!ctx.experiment)return
  ctx.controls.costs=ctx.experiment.costs
  ctx.comparison=ctx.experiment.previous
  ctx.experiment=null
}

// A manual change starts a normal comparison against the original inputs.
export function editExperiment(ctx) {
  if(!ctx.experiment)return
  const {costs,n,net}=ctx.experiment
  ctx.comparison={costs,n,net}
  ctx.experiment=null
}

export async function arrangeFiles(files,read) {
  if(!files.length||files.length>2)throw Error('Drop one price history and one signal file, or choose them below.')
  const chosen=new Map()
  for(const file of files){
    const key=inputRole(await read(file))
    if(chosen.has(key))throw Error('Two files match the same slot. Choose one for each field.')
    chosen.set(key,file)
  }
  return chosen
}
