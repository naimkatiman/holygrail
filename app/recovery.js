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

export function selectedEpisode(r,choice) {
  const {ranked,slowest,end}=recoveryEpisodes(r.series)
  const idx=ranked[choice]?choice:0
  return {ranked,slowest,end,idx,selected:ranked[idx]}
}

// The decline chooser and its durations. The relief shows the same episode as a path.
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
        <button type="button" data-cycle="0" aria-pressed="${idx===0}">Deepest</button>
        <button type="button" data-cycle="${slowest}" ${slowest==null?'disabled':''} aria-pressed="${idx===slowest&&slowest!==0}">${slowest===0?'Also slowest':'Slowest'}</button>
      </div>
    </div>
    <div class="duration">
      <strong>${e.recovered==null?'Unresolved · '+elapsed(e.duration)+' observed':'Peak to recovery · '+elapsed(e.duration)}</strong>
      <div class="phase-bar ${e.recovered==null?'unresolved':''}" aria-hidden="true"><i style="width:${e.duration>0?100*fall/e.duration:0}%"></i></div>
      <span>Peak to low<b>${elapsed(fall)}</b></span>
      <span>Low to recovery<b>${elapsed(e.recovery)}</b></span>
    </div>
    <small>UTC · ${ranked.length} observed decline${ranked.length===1?'':'s'}${ranked.length>100?' · 100 deepest listed':''}. Cash flows excluded. Between snapshots the path is unknown.</small>`
}
