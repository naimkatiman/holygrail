import { recoveryEpisodes } from '../lib/recovery.js'
import { day, percent, option } from './ui.js'

export function elapsed(ms){
  if(ms!=null&&ms<60000)return ms/1000+' sec'
  if(ms==null)return 'Not observed'
  const minutes=Math.floor(ms/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24)
  if(days)return days+'d'+(hours%24?' '+hours%24+'h':'')+(minutes%60?' '+minutes%60+'m':'')
  if(hours)return hours+'h '+minutes%60+'m'
  return minutes+' min'
}

// A duration in plain words, at most two units: "2 days", "5 days 20 hours", "3 hours 10 minutes".
export function spoken(ms){
  if(ms==null||!Number.isFinite(ms))return 'not observed'
  if(ms<60000)return 'under a minute'
  const minutes=Math.floor(ms/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24)
  const unit=(n,word)=>n+' '+word+(n===1?'':'s')
  if(days)return unit(days,'day')+(hours%24?' '+unit(hours%24,'hour'):'')
  if(hours)return unit(hours,'hour')+(minutes%60?' '+unit(minutes%60,'minute'):'')
  return unit(minutes,'minute')
}

export function selectedEpisode(r,choice) {
  const {ranked,slowest,end}=recoveryEpisodes(r.series)
  const idx=ranked[choice]?choice:0
  return {ranked,slowest,end,idx,selected:ranked[idx]}
}

// What the recovery bracket says: from the low back to the peak, the same
// span the Slowest shortcut ranks by.
// An unrecovered decline says how long it has stayed down since its low.
export function recoveryWords(series,e){
  if(!e)return ''
  return e.recovered==null?'Not recovered after '+spoken(series[e.end].t-series[e.trough].t):'Recovered in '+spoken(e.recovery)
}

// The decline chooser and its durations. The model shows the same decline as a bracket.
export function episodeSheet(r,choice){
  const {ranked,slowest,idx,selected:e}=selectedEpisode(r,choice)
  if(!e)return '<p class="episode-none"><b>No drawdown recorded</b>No observed equity fell below its adjusted peak during the linked period.</p>'
  const fall=r.series[e.trough].t-r.series[e.peak].t
  const label=i=>(i+1)+' · '+day(r.series[ranked[i].trough].t)+' · '+percent(-ranked[i].depth)
  const options=ranked.slice(0,100).map((t,i)=>option(i,label(i),idx))
  if(idx>=100)options.push(option(idx,label(idx),idx))
  return `<div class="episode-pick"><label for="cycle">Decline</label>
      <select id="cycle">${options.join('')}</select>
      <div class="vault-switch" role="group" aria-label="Shortcut">
        <button type="button" data-cycle="0" data-shortcut="deepest" aria-pressed="${idx===0}">Deepest</button>
        <button type="button" data-cycle="${slowest??''}" data-shortcut="slowest" ${slowest==null?'disabled':''} aria-pressed="${idx===slowest&&slowest!==0}">${slowest===0?'Also slowest':'Slowest'}</button>
      </div>
    </div>
    <div class="duration">
      <strong>${recoveryWords(r.series,e)}</strong>
      <div class="phase-bar ${e.recovered==null?'unresolved':''}" aria-hidden="true"><i style="width:${e.duration>0?100*fall/e.duration:0}%"></i></div>
      <span>Peak to low<b>${elapsed(fall)}</b></span>
      <span>Low to recovery<b>${elapsed(e.recovery)}</b></span>
    </div>
    <small>UTC · ${ranked.length} observed decline${ranked.length===1?'':'s'}${ranked.length>100?' · 100 deepest listed':''}. Cash flows excluded. Between snapshots the path is unknown.</small>`
}
