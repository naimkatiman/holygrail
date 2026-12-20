import { levels } from '../lib/levels.js'

// The numbers behind the SignalProof picture, shared by the 3D model, the
// flat chart and the readouts so all of them show the same values. Nothing
// here computes a result: every value is read from the summary series and the
// verified rows that lib/ produced.
//
// points: chartData().points, index 0 the origin, then one per scored exit.
// draw: the drawdown chart, where the ridge is the decline below the peak.
export function signalModel(points,draw=false){
  const n=Math.max(0,points.length-1)
  const net=new Float64Array(n+1),gross=new Float64Array(n+1),trade=new Float64Array(n),tradeGross=new Float64Array(n)
  const stop=new Float64Array(n),target=new Float64Array(n)
  let lo=0,hi=0,laneLo=0,laneHi=0,best=-1,worst=-1,wins=0,losses=0
  for(let i=1;i<=n;i++){
    const p=points[i],o=p.order
    net[i]=draw?(p.drawdown||0):p.net
    gross[i]=draw?net[i]:Math.max(p.gross,p.net)
    lo=Math.min(lo,net[i]);hi=Math.max(hi,gross[i])
    const k=i-1,v=o?.net??0
    trade[k]=v
    tradeGross[k]=o?.gross??v
    const path=reach(o)
    stop[k]=path.stop;target[k]=path.target
    laneLo=Math.min(laneLo,v,Math.min(tradeGross[k],0));laneHi=Math.max(laneHi,v,tradeGross[k])
    if(v>0)wins++
    else if(v<0)losses++
    // Ties (many exits hit the same target) go to the one nearest the middle
    // of the run, clear of the value levels on the left and the handle on the right.
    const nearer=j=>Math.abs(k-(n-1)/2)<Math.abs(j-(n-1)/2)
    if(best<0||v>trade[best]||(v===trade[best]&&nearer(best)))best=k
    if(worst<0||v<trade[worst]||(v===trade[worst]&&nearer(worst)))worst=k
  }
  const marks=n?levels(lo,hi,5):[0]
  const step=marks.length>1?marks[1]-marks[0]:1
  // The scale runs to the next round level past the data, so the top label
  // sits on the model and the highest point can be read against it.
  const top=hi>0?Math.ceil(hi/step-1e-9)*step:0,bottom=lo<0?Math.floor(lo/step+1e-9)*step:0
  // The trade lane always shows a full planned loss (1R) and the largest gain.
  laneLo=Math.min(laneLo,-1);laneHi=Math.max(laneHi,1)
  return {n,net,gross,trade,tradeGross,stop,target,draw,lo,hi,top,bottom,step,laneLo,laneHi,
    best:wins?best:-1,worst:losses?worst:-1,wins,losses}
}

// Where the stop and the target sat for one trade, in R from its entry, so
// the selected trade's path can be drawn on the lane's own scale. Missing
// prices give NaN and draw nothing.
export function reach(order){
  if(!order||!Number.isFinite(order.entry))return {stop:NaN,target:NaN}
  const risk=Math.abs(order.planned-order.stop)
  if(!(risk>0))return {stop:NaN,target:NaN}
  const at=price=>Number.isFinite(price)?order.dir*(price-order.entry)/risk:NaN
  return {stop:at(order.stop),target:at(order.target)}
}

// The exit a scrub position names: p from 0 (first exit) to 1 (last).
export const exitAt=(p,n)=>n<1?0:1+Math.max(0,Math.min(n-1,Math.round(p*(n-1))))
export const placeOf=(i,n)=>n<2?1:(i-1)/(n-1)

// The trades the lane draws when there are more exits than marks fit: each
// slot keeps its most telling trade (the largest move either way), so the
// best and the worst always stand on the lane.
export function laneSlots(trade,most){
  const n=trade.length
  if(n<=most)return Array.from({length:n},(_,i)=>i)
  const out=[]
  for(let s=0;s<most;s++){
    const a=Math.floor(s*n/most),b=Math.max(a+1,Math.floor((s+1)*n/most))
    let pick=a
    for(let i=a;i<b;i++)if(Math.abs(trade[i])>Math.abs(trade[pick]))pick=i
    out.push(pick)
  }
  return out
}

// One run of a profile on one side of zero: [x0,y0,x1,y1] pieces, split
// where the line crosses zero so a gain and a loss never share a face.
export function crossings(ys,x){
  const out=[]
  for(let i=0;i+1<ys.length;i++){
    const a=ys[i],b=ys[i+1],xa=x(i),xb=x(i+1)
    if(a*b<0){
      const t=a/(a-b),xm=xa+(xb-xa)*t
      out.push([xa,a,xm,0],[xm,0,xb,b])
    }else out.push([xa,a,xb,b])
  }
  return out
}

// Plain words for the answer, from the signs of the totals.
export function verdict(s,draw){
  if(!s.n)return 'No scored exits yet.'
  if(draw)return s.drawdown>0?'Deepest fall after costs.':'Never fell after costs.'
  if(s.net>0)return 'Profitable after costs.'
  if(s.gross>0)return 'Costs turn the profit into a loss.'
  if(s.net===0)return 'Breaks even after costs.'
  return 'Loses money, even before costs.'
}
