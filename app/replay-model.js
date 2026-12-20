import { chartData } from './charts.js'
import { halfSpread, result } from '../lib/proof.js'
import { time, day } from './ui.js'

export const STOP={min:5,max:150,step:1},REWARD={min:.5,max:5,step:.1}
// Candles on the desk unless the reader chooses a window. A phone shows
// fewer, wider candles across its width.
export const SHOWN={wide:40,narrow:14}
export const WINDOWS=[12,14,18,24,40,55]

// Planned levels use the engine's own rule: distances are measured from the
// last revealed close, the fill happens at the next open.
export function bracket(close,side,bps,reward) {
  const unit=close*bps/10000
  return {dir:side,stop:close-side*unit,target:close+side*unit*reward}
}

// A dragged price becomes the nearest allowed setting on the side it is on.
export function fromStop(close,level) {
  const side=level>close?-1:1
  const bps=Math.round(Math.abs(level-close)/close*10000/STOP.step)*STOP.step
  return {side,bps:Math.max(STOP.min,Math.min(STOP.max,bps))}
}
export function fromTarget(close,side,bps,level) {
  const raw=(level-close)*side/(close*bps/10000)
  return Math.max(REWARD.min,Math.min(REWARD.max,Math.round(raw*10)/10))
}

// The window options on offer, and the one in use. A stored choice that is
// no longer on offer resolves to the nearest larger window, so the control
// always names what the desk draws.
export function windows(cursor,candles,narrow=false) {
  const shown=Math.min(cursor,55)
  const counts=WINDOWS.filter(n=>n===55||n<shown)
  const want=candles??(narrow?SHOWN.narrow:SHOWN.wide)
  return {shown,counts,chosen:counts.find(n=>n>=want)??counts.at(-1),want}
}

// Quotes are written with the decimals of the revealed quotes, never fewer
// than two, so a price reads the same in every place it appears.
export function precision(points) {
  let digits=2
  for(const p of points)for(const key of ['o','h','l','c']){
    const text=String(p[key]),dot=text.indexOf('.')
    if(dot>=0&&!text.includes('e'))digits=Math.max(digits,text.length-dot-1)
  }
  return Math.min(8,digits)
}
// The reading under the finger while a level is dragged: its price, the
// reward it makes (a gain, so it reads in the gain treatment whichever level
// moves), the risk, and the reward in R.
export function levelLines(model,kind){
  const {plan,show,last}=model,base=model.entry??last.c
  const risk=Math.abs(base-plan.stop),reward=Math.abs(plan.target-base)
  return {what:(kind==='stop'?'Stop ':'Target ')+show(plan[kind]),value:'Reward +'+show(reward)+' · '+(reward/(risk||1)).toFixed(1)+'R',money:'Risk -'+show(risk),sign:1}
}
export const formatter=digits=>value=>Number.isFinite(value)?value.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'–'

// One linear scale. The trade's own levels stay on it so its risk and reward
// keep their true sizes, unless one is so far that the candles would shrink
// to a sliver; other levels join only when they are near. A level left off
// is named at the edge.
export function scale(low,high,levels,near=[]) {
  if(low===high){
    const pad=Math.abs(low)*.0005||.01
    low-=pad;high+=pad
  }
  let bottom=low,top=high
  for(const [list,span] of [[levels,2.5],[near,.6]]){
    const reach=(high-low)*span
    for(const level of list)if(Number.isFinite(level)&&level>=low-reach&&level<=high+reach){bottom=Math.min(bottom,level);top=Math.max(top,level)}
  }
  const pad=(top-bottom)*.06,min=bottom-pad,max=top+pad
  const rough=(max-min)/5
  const magnitude=10**Math.floor(Math.log10(rough))
  const stride=[1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*magnitude>=rough)*magnitude
  const ticks=[]
  for(let v=Math.ceil(min/stride)*stride;v<=max+stride*1e-9;v+=stride)ticks.push({v:Number(v.toPrecision(12))})
  return {min,max,ticks}
}

// The candle a time falls in: the one that opens at it, else the last that
// opened before it.
function candleAt(points,t) {
  let at=-1
  for(let i=0;i<points.length;i++){if(points[i].t<=t)at=i;else break}
  return at
}

// Everything the desk draws, from revealed observations only.
export function deskModel(ctx,r,narrow=false) {
  const {market}=ctx.data,data=chartData(ctx,r)
  const points=data.points.slice(-windows(r.cursor,ctx.candles,narrow).chosen)
  const last=points.at(-1),before=points.at(-2)
  const position=r.position,signal=position?.signal
  const done=r.cursor===market.bars.length
  const entry=Number.isFinite(position?.entry)?position.entry:null
  const plan=signal?{dir:signal.dir,stop:signal.stop,target:signal.target,locked:true}:
    done?null:{...bracket(last.c,ctx.practiceSide===-1?-1:1,ctx.practiceStop,ctx.practiceReward),locked:false}
  // What the position would score if it ended at the last revealed close.
  const open=entry==null?null:result(signal.dir,entry,last.c,halfSpread(market.bars[position.start],position.opts),
    halfSpread(last,position.opts),Math.abs(signal.entry-signal.stop),position.opts)
  // The candle the position was filled on, while it is still on the desk.
  const filled=entry==null?-1:points.findIndex(p=>p.t===market.bars[position.start].t)
  // Where the position's zones begin: its fill candle, or the left edge once
  // that candle has scrolled off the desk.
  const since=entry==null?-1:filled>=0?filled:0
  // The last closed practice trade, while its fill is on the desk and no
  // other position is open. fresh: it closed on the latest step.
  const row=position?null:r.history.at(-1)
  let closed=null
  if(row&&row.entry!=null&&row.exit!=null){
    // The step that closed it revealed exactly one candle: the exit's. A time
    // exit uses the close of the candle before its limit.
    const seen=market.bars[row.observedCount-1].t
    // A fill already off the desk starts the zones at its left edge.
    const at=points.findIndex(p=>p.t===row.entryAt),from=at>=0?at:row.entryAt<points[0].t?0:-1
    const to=row.state==='time'?candleAt(points,row.at-1):points.findIndex(p=>p.t===seen)
    if(from>=0&&to>=from)closed={dir:row.dir,entry:row.entry,exit:row.exit,stop:row.stop,target:row.target,state:row.state,net:row.net,from,to,cut:at<0,fresh:row.observedCount===r.cursor}
  }
  let low=Infinity,high=-Infinity
  for(const p of points){low=Math.min(low,p.l);high=Math.max(high,p.h)}
  const oneDay=last.t-points[0].t<86400000
  const marks=Math.min(points.length,narrow?3:5)
  const times=Array.from({length:marks},(_,k)=>{
    const i=Math.round(k*(points.length-1)/(marks-1||1))
    return {i,label:oneDay?time(points[i].t):day(points[i].t)}
  })
  const show=formatter(precision(data.points))
  const range=scale(low,high,[plan?.stop,plan?.target,entry],closed?.fresh?[closed.stop,closed.target]:[])
  for(const tick of range.ticks)tick.label=show(tick.v)
  return {symbol:market.symbol,step:data.step,points,last,change:before?last.c-before.c:0,done,plan,entry,filled,since,open,closed,
    ...range,times,narrow,show}
}
