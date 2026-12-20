import { chartData } from './charts.js'
import { halfSpread, result } from '../lib/proof.js'
import { price, time, day } from './ui.js'

export const STOP={min:5,max:150,step:1},REWARD={min:.5,max:5,step:.1}
// Candles on the desk unless the reader chooses a window.
export const SHOWN={wide:40,narrow:24}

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

// Levels are shown at the precision of the revealed quotes.
function precision(points) {
  let digits=0
  for(const p of points)for(const key of ['o','h','l','c']){
    const text=String(p[key]),dot=text.indexOf('.')
    if(dot>=0&&!text.includes('e'))digits=Math.max(digits,text.length-dot-1)
  }
  return Math.min(8,digits)
}

// One linear scale. A level near the candles is on it. One further away than
// six tenths of their range is named at the edge instead of squeezing them.
function scale(low,high,levels) {
  if(low===high){
    const pad=Math.abs(low)*.0005||.01
    low-=pad;high+=pad
  }
  const reach=(high-low)*.6
  let bottom=low,top=high
  for(const level of levels)if(Number.isFinite(level)&&level>=low-reach&&level<=high+reach){bottom=Math.min(bottom,level);top=Math.max(top,level)}
  const pad=(top-bottom)*.045,min=bottom-pad,max=top+pad
  const rough=(max-min)/5
  const magnitude=10**Math.floor(Math.log10(rough))
  const stride=[1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*magnitude>=rough)*magnitude
  const ticks=[]
  for(let v=Math.ceil(min/stride)*stride;v<=max;v+=stride)ticks.push({v,label:price(v)})
  return {min,max,ticks}
}

// Everything the desk draws, from revealed observations only.
export function deskModel(ctx,r,narrow=false) {
  const {market}=ctx.data,data=chartData(ctx,r)
  const points=data.points.slice(-(ctx.candles??(narrow?SHOWN.narrow:SHOWN.wide)))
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
  let low=Infinity,high=-Infinity
  for(const p of points){low=Math.min(low,p.l);high=Math.max(high,p.h)}
  const oneDay=last.t-points[0].t<86400000
  const marks=Math.min(points.length,narrow?3:5)
  const times=Array.from({length:marks},(_,k)=>{
    const i=Math.round(k*(points.length-1)/(marks-1||1))
    return {i,label:oneDay?time(points[i].t):day(points[i].t)}
  })
  const digits=precision(points)
  const show=value=>Number.isFinite(value)?value.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'–'
  return {symbol:market.symbol,step:data.step,points,last,change:before?last.c-before.c:0,done,plan,entry,filled,open,
    ...scale(low,high,[plan?.stop,plan?.target,entry]),times,narrow,show}
}
