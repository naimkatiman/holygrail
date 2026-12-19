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

// Key by end date, never by row number. Longer windows start later.
export function windowsByDate(rows,fx){
  const byDate=new Map()
  for(const n of [1,5,10,20]){
    for(const window of exposures(rows,fx.pair,fx.units,n,fx.side)){
      if(!byDate.has(window.end))byDate.set(window.end,new Map())
      byDate.get(window.end).set(n,window)
    }
  }
  return byDate
}
