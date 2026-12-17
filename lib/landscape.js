import { lowerBound, settings, verifySignals } from './proof.js'
import { summary } from './research.js'

// Preview a finite grid of alternative assumptions. Never change the user's
// active result until they explicitly choose to use one of the cells.
export function landscape(market, signals, costs) {
  const opts=settings(costs)
  const axis=market.step?'spread':'slip'
  const columns=Array.from({length:7},(_,i)=>i*(market.step?2:1))
  const dt=market.step ? market.step/1000 : 10
  const rows=Array.from({length:7},(_,i)=>i*dt).filter(t=>t<=86400)
  const empty=reason=>({axis,columns,rows,cells:[],reason})
  if(!signals.length) return empty('No entries to compare.')
  if(rows.length<2 || !Number.isInteger(dt)) return empty('Use intraday bars or tick data to compare delays.')
  let bound=0
  for (const s of signals) {
    const end=s.until??s.t+opts.minutes*60000
    bound+=Math.max(0,lowerBound(market.bars,end)-lowerBound(market.bars,s.t))+2
  }
  if(bound*rows.length*columns.length>12000000 || signals.length>2500) {
    return empty('Choose a shorter file to explore multiple scenarios. The active results use your entire file.')
  }
  const cells=rows.flatMap((delay,j)=>columns.map((cost,i)=>{
    const candidate={...opts,[axis]:cost,delay}
    const {n,avg,net,drawdown}=summary(verifySignals(signals,market,candidate))
    return {i,j,cost,delay,n,avg,net:n?net:null,drawdown:n?drawdown:null}
  }))
  return {axis,columns,rows,cells,reason:''}
}

export function nearestScenario(grid,costs) {
  if(!grid.cells.length)return -1
  const gap=cell=>Math.abs(cell.cost-costs[grid.axis])/(grid.columns[1]||1)+Math.abs(cell.delay-costs.delay)/(grid.rows[1]||1)
  let best=0
  for(let k=1;k<grid.cells.length;k++) if(gap(grid.cells[k])<gap(grid.cells[best]))best=k
  return best
}

export function zeroBand(grid, selected) {
  const row=grid.cells.filter(c=>c.j===selected.j)
  if(!row.length||row.some(p=>p.avg==null)) return 'Incomplete row at this delay'
  const cuts=[]
  for(let i=0;i<row.length;i++) {
    const p=row[i],next=row[i+1]
    if(p.avg===0) cuts.push(String(p.cost))
    if(next && p.avg*next.avg<0) cuts.push(p.cost+'–'+next.cost)
  }
  if(cuts.length>1)return 'Multiple crossings in the sampled row'
  if(!cuts.length)return row[0].avg>0?'All sampled values positive':'All sampled values negative'
  return 'Break-even band · '+cuts[0]+' bps'
}
