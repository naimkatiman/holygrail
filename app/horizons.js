import { exposures } from '../lib/reference.js'

// The selected interval determines the set of dates on the horizontal
// axis. Leave longer horizons empty until both fixings are available.
export function horizons(rows,fx){
  const days=exposures(rows,fx.pair,1,1,fx.side)
  const prices=[days[0].from,...days.map(d=>d.to)]
  const series=Array.from({length:20},(_,j)=>prices.slice(fx.steps).map((to,i)=>{
    const from=prices[i+fx.steps-j-1]
    return from==null?null:fx.side*(to-from)/from
  }))
  series.active=fx.steps-1
  series.limit=fx.limit/100
  return series
}
