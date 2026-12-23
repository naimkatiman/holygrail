import { verifySignals, defaults } from '../lib/proof.js'
import { summary } from '../lib/research.js'
import { box, slices, spaceTools, connectSpace } from './space.js'
import { niceScale, dateTicks } from './scale.js'
import { exact, multiple } from './ui.js'

// The cumulative result, replayed at five cost levels. Depth is the multiple of
// spread and slippage. Fee, delay and the holding limit stay as they are set.
// Bid and ask quotes carry their own spread, so there only slippage changes.
export const steps=[0,.5,1,1.5,2]
const LIMITS={spread:20,slip:10,signals:2500}

export function costLevels(market,inputs,costs) {
  const base={...defaults,...costs},ticks=!market.step
  if(!base.slip&&(ticks||!base.spread))return {levels:[],reason:'Set a nonzero '+(ticks?'':'spread or ')+'slippage to compare cost levels.'}
  if(inputs.length>LIMITS.signals)return {levels:[],reason:'Choose a shorter file to compare cost levels. The active result uses your entire file.'}
  const levels=[]
  for(const step of steps){
    const spread=ticks?base.spread:+(base.spread*step).toFixed(8),slip=+(base.slip*step).toFixed(8)
    if(slip>LIMITS.slip||(!ticks&&spread>LIMITS.spread))continue
    levels.push({step,...summary(verifySignals(inputs,market,{...base,spread,slip}))})
  }
  return {levels,reason:'',cut:levels.length<steps.length}
}

// Retain the endpoints and local extremes in display order, including a
// narrow loss between two profits. Full-precision rows still power inspection.
export function reliefSamples(points, pixels) {
  const stride=Math.max(1,Math.ceil(points.length/Math.max(1,Math.floor(pixels/2))))
  const samples=new Set([0])
  for(let start=0;start<points.length;start+=stride) {
    const end=Math.min(points.length,start+stride)
    for(const key of ['net','gross']) {
      let min=start,max=start
      for(let i=start+1;i<end;i++) {
        if(points[i][key]<points[min][key]) min=i
        if(points[i][key]>points[max][key]) max=i
      }
      samples.add(min);samples.add(max)
    }
  }
  samples.add(points.length-1)
  return [...samples].sort((a,b)=>a-b)
}

export function valueAt(series,time) {
  let lo=0,hi=series.length
  while(lo<hi){const mid=(lo+hi)>>>1;if(series[mid].t<=time)lo=mid+1;else hi=mid}
  return lo?series[lo-1].net:0
}

export function levelScene(levels,start,time) {
  const end=Math.max(start+1,...levels.map(l=>l.series.at(-1)?.t??start))
  const nets=levels.flatMap(l=>l.series.map(p=>p.net))
  const scale=niceScale(Math.min(0,...nets),Math.max(0,...nets),4)
  const x=t=>(t-start)/(end-start),y=v=>(v-scale.min)/(scale.max-scale.min)
  const sets=levels.map(level=>{
    const series=[{t:start,net:0,gross:0},...level.series]
    const at=valueAt(level.series,time)
    return {z:level.step/2,tone:level.step===1?'now':level.step<1?'under':'over',mark:[x(time),y(at)],
      points:reliefSamples(series,420).map(i=>[x(series[i].t),y(series[i].net)])}
  })
  return {x,y,sets,zero:y(0),axes:{
    x:dateTicks(start,end,4).map(([t,label])=>[x(t),label]),
    y:scale.ticks.map(v=>[y(v),v+'R',v===0]),
    z:levels.map(l=>[l.step/2,l.step+'×'])}}
}

export function levelName(step,ticks) {
  if(step===1)return 'Your costs'
  if(!step)return ticks?'No slippage':'No spread or slippage'
  return step+(ticks?'× slippage':'× costs')
}

export const levelsSlot=ticks=>`<div class="space-view" id="levels">
  <div class="space" tabindex="0" role="group" aria-label="Cumulative result at each cost level. Left and right arrows move through the exits."></div>
  ${spaceTools('turn-levels',ticks?'Depth = multiple of your slippage. Recorded spread, fee and delay stay fixed.':'Depth = multiple of your spread and slippage. Fee and delay stay fixed.')}
  <div class="level-readout" aria-live="polite"></div></div>`

// The exit slider below the chart moves the marker, as in the flat chart.
export function mountLevels(host,ctx,r,probe) {
  const stage=host.querySelector('.space'),tools=host.querySelector('.space-tools'),readout=host.querySelector('.level-readout')
  const data=costLevels(ctx.data.market,r.inputs,ctx.controls.costs)
  if(data.reason||!r.summary.n){
    stage.innerHTML='<p class="empty">'+(data.reason||'No scored outcomes. Review the unscored rows or adjust the input period.')+'</p>'
    tools.hidden=true
    readout.replaceChildren()
    return null
  }
  const ticks=!ctx.data.market.step
  const series=r.summary.series,start=Math.min(series[0].t,r.rows[0].t)
  let index=probe?.index??series.length
  const time=()=>series[Math.max(1,Math.min(series.length,index))-1].t
  const paint=view=>{
    const scene=levelScene(data.levels,start,time())
    const marks=series.map((p,i)=>[...view.at(scene.x(p.t),scene.y(p.net),.5),i+1])
    return {svg:box(view,{...scene.axes,titles:{z:ticks?'Slippage':'Costs'}})+slices(view,scene.sets,scene.zero),marks}
  }
  const describe=()=>{
    readout.innerHTML=`<span>${exact(time()).replace('.000','').replace(/:00 UTC$/,' UTC')}</span>`+data.levels.map(l=>
      `<span class="${l.step===1?'now':''}">${levelName(l.step,ticks)} <b>${multiple(valueAt(l.series,time()))}</b></span>`).join('')+
      (data.cut?'<span>Higher levels exceed the slider limits.</span>':'')
  }
  const draw=connectSpace(stage,{tools,state:ctx.views.levels,paint,pad:{right:92},
    select:i=>probe?.set(i),
    move:key=>probe?.set(key==='Home'?1:key==='End'?series.length:index+(['ArrowRight','ArrowUp'].includes(key)?1:-1))})
  describe()
  return i=>{index=i;draw();describe()}
}
