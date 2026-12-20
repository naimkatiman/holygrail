import { verifySignals } from '../lib/proof.js'
import { summary } from '../lib/research.js'

// Exact results anywhere on the cost map. Every reading is the replay that
// lib/landscape.js runs for its cells (verifySignals, then summary), at one
// cost on the grid's axis and one entry delay, so a point between the
// measured cells states its own result instead of a blend. Costs are kept to
// 0.1 bps, the step of the Spread and Slippage controls.
export const STEP=.1
// Divided rather than multiplied back, so 5.6 stays 5.6 and not 5.6000000000000005.
export const quantize=cost=>Math.max(0,Math.round(cost/STEP))/Math.round(1/STEP)

export function reader({market,inputs,settings,grid,current=null,run=defaultRun}){
  const axis=grid.axis,cache=new Map()
  const key=(cost,delay)=>Math.round(cost/STEP)+'|'+delay
  for(const cell of grid.cells)cache.set(key(cell.cost,cell.delay),{cost:cell.cost,delay:cell.delay,n:cell.n,avg:cell.n?cell.avg:null})
  if(current)cache.set(key(settings[axis],settings.delay),{cost:settings[axis],delay:settings.delay,n:current.n,avg:current.n?current.avg:null})
  function at(cost,delay){
    const c=quantize(cost),k=key(c,delay)
    let hit=cache.get(k)
    if(!hit){
      const s=run(inputs,market,{...settings,[axis]:c,delay})
      hit={cost:c,delay,n:s.n,avg:s.n?s.avg:null}
      cache.set(k,hit)
    }
    return hit
  }
  return {at,axis,size:()=>cache.size}
}
const defaultRun=(inputs,market,options)=>summary(verifySignals(inputs,market,options))

// Where the result changes sign along the cost axis at one delay. Scans the
// measured columns like zeroBand() in lib/landscape.js, then narrows the
// bracket to 0.1 bps with exact readings. Returns:
//   {state:'cross', last, first}   last cost with a gain, first cost with a loss (0.1 apart)
//   {state:'gain'}  every tested cost gains     {state:'loss'}  every tested cost loses
//   {state:'many'}  more than one crossing      {state:'gap'}   a tested cost has no scored signal
export function costLimit(read,columns,delay){
  const row=columns.map(cost=>read.at(cost,delay))
  if(row.some(p=>p.avg==null))return {state:'gap'}
  let cuts=0,from=-1
  for(let i=0;i<row.length-1;i++)if((row[i].avg>0)!==(row[i+1].avg>0)){cuts++;from=i}
  if(cuts>1)return {state:'many'}
  if(!cuts)return {state:row[0].avg>0?'gain':'loss'}
  // The bracket runs from a gain to a loss in either direction of the axis.
  const up=row[from].avg>0
  let a=Math.round(row[from].cost/STEP),b=Math.round(row[from+1].cost/STEP)
  const gains=n=>{const p=read.at(n*STEP,delay);return p.avg!=null&&p.avg>0}
  while(b-a>1){const m=(a+b)>>1;if(gains(m)===up)a=m;else b=m}
  const left=quantize(a*STEP),right=quantize(b*STEP)
  return up?{state:'cross',last:left,first:right,rising:false}:{state:'cross',last:right,first:left,rising:true}
}

// The first measured delay at which one cost stops making money, scanning
// from no delay: {state:'cross', last, first} in seconds, or 'gain', 'loss', 'gap'.
export function delayLimit(read,rows,cost){
  const column=rows.map(delay=>read.at(cost,delay))
  if(column.some(p=>p.avg==null))return {state:'gap'}
  if(!(column[0].avg>0))return {state:'loss'}
  const k=column.findIndex(p=>!(p.avg>0))
  if(k<0)return {state:'gain'}
  return {state:'cross',last:rows[k-1],first:rows[k]}
}

export const delayText=n=>n===0?'0 min':n%60===0?n/60+' min':n+' s'
export const costText=n=>(Math.round(n*10)/10).toFixed(1)+' bps'

// One short plain sentence that answers: how much cost and delay can this
// strategy absorb before it stops making money? It speaks of the marked
// point: the cost limit at its delay and the delay limit at its cost.
// delay may be {state:'pending'} while a drag is under way: the sentence then
// names only the cost limit, which is known at once.
export function answer(value,cost,delay,{noun='spread'}={}){
  if(value==null)return 'No scored signals at these costs.'
  if(value>0){
    const c=cost.state==='cross'&&!cost.rising?'up to '+costText(cost.last)+' '+noun:cost.state==='gain'?'at any '+noun+' tested':null
    const d=delay.state==='cross'?'up to '+delayText(delay.last)+' delay':delay.state==='gain'?'at any delay tested':null
    if(cost.state==='gain'&&delay.state==='gain')return 'Stays profitable at every '+noun+' and delay tested.'
    if(c&&d)return 'Stays profitable '+c+', or '+d+'.'
    if(c||d)return 'Stays profitable '+(c||d)+'.'
    if(delay.state==='pending')return 'Stays profitable here.'
    return cost.state==='many'?'Crosses break-even more than once at this delay.':'Some tested costs have no scored signals.'
  }
  if(cost.state==='cross'&&!cost.rising)return 'Loses money here. Needs under '+costText(cost.first)+' '+noun+'.'
  if(cost.state==='cross')return 'Loses money here. Needs over '+costText(cost.first)+' '+noun+'.'
  if(cost.state==='loss')return 'Loses money at every '+noun+' with this delay.'
  return 'Loses money at these costs.'
}
