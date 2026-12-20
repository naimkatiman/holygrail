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
  const stop=new Float64Array(n),target=new Float64Array(n),kind=new Array(n)
  let lo=0,hi=0,laneLo=0,laneHi=0,wins=0,losses=0
  for(let i=1;i<=n;i++){
    const p=points[i],o=p.order
    net[i]=draw?(p.drawdown||0):p.net
    gross[i]=draw?net[i]:Math.max(p.gross,p.net)
    lo=Math.min(lo,net[i]);hi=Math.max(hi,gross[i])
    const k=i-1,v=o?.net??0
    trade[k]=v
    tradeGross[k]=o?.gross??v
    kind[k]=o?.state||'other'
    const path=reach(o)
    stop[k]=path.stop;target[k]=path.target
    laneLo=Math.min(laneLo,v,Math.min(tradeGross[k],0));laneHi=Math.max(laneHi,v,tradeGross[k])
    if(v>0)wins++
    else if(v<0)losses++
  }
  const marks=n?levels(lo,hi,5):[0]
  const step=marks.length>1?marks[1]-marks[0]:1
  // The scale runs to the next round level past the data, so the top label
  // sits on the model and the highest point can be read against it.
  const top=hi>0?Math.ceil(hi/step-1e-9)*step:0,bottom=lo<0?Math.floor(lo/step+1e-9)*step:0
  // The trade lane always shows a full planned loss (1R) and the largest gain.
  laneLo=Math.min(laneLo,-1);laneHi=Math.max(laneHi,1)
  return {n,net,gross,trade,tradeGross,stop,target,kind,kinds:exitKinds(trade,kind),draw,lo,hi,top,bottom,step,laneLo,laneHi,wins,losses}
}

// Which exits made or lost the result: the scored exits grouped by how they
// closed, each with its count, the sum of their results after costs (the
// groups add up to the total) and its most telling exit, the largest gain of
// a group that made money and the deepest loss of one that lost it. Ties go
// to the exit nearest the middle of the run.
const ORDER=['target','stop','time']
export function exitKinds(trade,kind){
  const groups=new Map(),n=trade.length
  for(let k=0;k<n;k++){
    const key=kind[k]
    if(!groups.has(key))groups.set(key,{key,n:0,net:0,exits:[]})
    const g=groups.get(key)
    g.n++;g.net+=trade[k];g.exits.push(k)
  }
  const out=[]
  for(const g of groups.values()){
    const sign=g.net<0?-1:1,mid=(n-1)/2
    let pick=g.exits[0]
    for(const k of g.exits){
      const better=sign*trade[k]>sign*trade[pick],same=trade[k]===trade[pick]
      if(better||(same&&Math.abs(k-mid)<Math.abs(pick-mid)))pick=k
    }
    out.push({key:g.key,n:g.n,net:g.net,pick})
  }
  const rank=key=>{const i=ORDER.indexOf(key);return i<0?ORDER.length:i}
  return out.sort((a,b)=>rank(a.key)-rank(b.key)||b.n-a.n)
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
// largest gain and the deepest loss always stand on the lane.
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

// Where the selected tag sits: side is '' (centred on its stem), 'sp-left'
// (the card to the left of the exit) or 'sp-right'; lift raises the card
// above the cost handle when no side clears it. Near an end of the run it
// leans inward; it never covers the handle (knob) or leaves the screen.
// foot and knob are screen points in CSS pixels; knob may be null. roof(a,b)
// is the highest the foot may sit for a card spanning a to b (below the
// headline where the card would meet it), or one number for every span.
// left is where the card may start (right of the value levels). top is
// where the foot ends up for that side.
export const TAG={narrow:{w:112,h:60},small:{w:176,h:60},wide:{w:204,h:80}}
export function leanFor(p,foot,knob,small,width,roof=0,left=4){
  // Under 360 px the tag drops the closing reason (signals-stage.css), so it is narrower.
  const {w,h}=!small?TAG.wide:width<360?TAG.narrow:TAG.small
  const ceiling=typeof roof==='function'?roof:()=>roof
  const first=p>.62?'sp-left':p<.22?'sp-right':''
  const order=[first,...['','sp-left','sp-right'].filter(k=>k!==first)]
  const span=k=>k==='sp-left'?[foot[0]-w+24,foot[0]+24]:k==='sp-right'?[foot[0]-24,foot[0]+w-24]:[foot[0]-w/2,foot[0]+w/2]
  const low=k=>{const [a,b]=span(k);return ceiling(a,b)}
  const y=k=>Math.max(foot[1],low(k))
  // A phone's grip stands right of the knob with its value under it; a desktop's pill runs to the right.
  const handle=knob&&(small?[knob[0]-10,knob[0]+72,knob[1]-26,knob[1]+58]:[knob[0]-12,knob[0]+278,knob[1]-26,knob[1]+26])
  const inside=k=>{const [a,b]=span(k);return a>=left&&b<=width-4}
  const clear=k=>{const [a,b]=span(k);return !handle||b<=handle[0]||a>=handle[1]||y(k)<=handle[2]||y(k)-h>=handle[3]}
  const side=order.find(k=>inside(k)&&clear(k))
  if(side!==undefined)return {side,lift:0,top:low(side)}
  // Nothing clears the handle: the inward card rises over it, as far as the headline allows.
  const fallback=order.find(inside)??first
  if(!handle)return {side:fallback,lift:0,top:low(fallback)}
  return {side:fallback,lift:Math.max(0,Math.min(y(fallback)-handle[2]+4,y(fallback)-low(fallback))),top:low(fallback)}
}

// The money line of one exit's readout: that trade's own cost, then where
// the run stands. The running total is left out at the last exit, where it is
// the headline; the drawdown chart reads the fall below the high instead.
// format: a number to its signed text (ui.js multiple).
export function exitMoney(p,i,n,draw,format){
  const o=p?.order
  const paid=Number.isFinite(o?.cost)&&!draw?'Cost '+format(-o.cost):''
  const run=draw?(p.drawdown?format(p.drawdown)+' below the high':'At a new high'):i<n?'running '+format(p.net):''
  const money=[paid,run].filter(Boolean).join(' · ')
  return money&&money[0].toUpperCase()+money.slice(1)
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
