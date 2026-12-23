import { holdout } from '../lib/research.js'
import { caliper } from './caliper.js'
import { niceScale } from './scale.js'
import { badge,control,day,multiple,percent,stamp,tone } from './ui.js'

// Display only. Saved reports fingerprint the original status, so it stays as it is in lib.
const statusNames={'Positive holdout':'Later sample above zero'}

// Preserve publication order in the display. Every row crossing the cutoff
// stays out of the earlier score, even if its entry was known at the cutoff.
export function periods(rows,fraction) {
  const all=rows.filter(r=>r.state!=='different'&&r.state!=='edited').sort((a,b)=>a.t-b.t)
  const split=holdout(all,fraction)
  const boundary=all.findIndex(r=>r.t>=split.cutoff)
  const samples=all.map(row=>({
    time:row.t, net:row.net, state:row.state, later:row.t>=split.cutoff,
    purged:row.t<split.cutoff && (row.at==null || row.at>=split.cutoff)
  }))
  return { samples, split, boundary }
}

const scored=(samples,later)=>samples.filter(p=>p.later===later&&!p.purged&&Number.isFinite(p.net))

// Shares, not counts, so two samples of different size compare at one scale.
// Zero is always a bin edge. A result of exactly zero sits above the line.
export function shares(values,scale) {
  const step=scale.stride/2
  const bins=Array(Math.round((scale.max-scale.min)/step)).fill(0)
  for(const v of values)bins[Math.min(bins.length-1,Math.floor((v-scale.min)/step+1e-9))]+=1/values.length
  return bins
}

function compareChart(samples,split,boundary) {
  const before=scored(samples,false),after=scored(samples,true)
  let low=0,high=0
  for(const p of [...before,...after]){ low=Math.min(low,p.net); high=Math.max(high,p.net) }
  // A tenth of headroom at each end keeps the row names inside the plot.
  const room=(high-low)*.1,scale=niceScale(low-(low<0?room:0),high+(high>0?room:0),6)
  const y=v=>+(100*(scale.max-v)/(scale.max-scale.min)).toFixed(3)
  const spots=new Map(samples.map((p,i)=>[p,+(1000*(i+.5)/samples.length).toFixed(2)]))
  const dots=list=>list.map(p=>`M${spots.get(p)} ${y(p.net)}h.01`).join('')
  // Each sample starts its own average, so neither borrows from the other.
  const running=list=>{
    let sum=0
    return list.map((p,i)=>(i?'L':'M')+spots.get(p)+' '+y((sum+=p.net)/(i+1))).join('')
  }
  const cut=boundary/samples.length*100
  const level=split.train.n?y(split.train.avg):null
  const parts=[shares(before.map(p=>p.net),scale),shares(after.map(p=>p.net),scale)]
  const top=Math.ceil(Math.max(.1,...parts.flat())*20-1e-9)/20
  const height=100/parts[0].length
  const bars=(bins,side)=>bins.map((share,i)=>share?`<i class="${side}" style="top:${100-(i+1)*height}%;height:${height}%;width:${50*share/top}%">${share>=.15?'<em>'+Math.round(100*share)+'%</em>':''}</i>`:'').join('')
  const zero=scale.ticks.indexOf(0)
  const labels=scale.ticks.map((v,i)=>scale.ticks.length>6&&(i-zero)%2?'':`<span style="top:${y(v)}%">${v>0?'+':''}${String(v).replace('-','−')}R</span>`).join('')
  // Targets and stops end most signals at almost one R each. Where they do,
  // the dense row is named by what it is.
  const row=(state,word,side)=>{
    const nets=[...before,...after].filter(p=>p.state===state).map(p=>p.net)
    const least=Math.min(...nets),most=Math.max(...nets)
    if(nets.length<5||most-least>.05*(scale.max-scale.min))return ''
    const each=(multiple(least)===multiple(most)?'':'about ')+multiple(nets.reduce((a,b)=>a+b,0)/nets.length)+' each'
    return `<span class="row-name ${side}" style="top:${y((least+most)/2)}%">${nets.length} ${word} exits<i>, ${each}</i></span>`
  }
  const a=split.train.avg,b=split.test.avg
  const change=split.train.n&&split.test.n?caliper({left:'calc(100% + 18px)',top:y(Math.max(a,b))+'%',height:Math.abs(y(a)-y(b))+'%',label:'Change '+multiple(b-a),side:'above'}):''
  const axis=[1,.5,0,.5,1].map((v,i)=>`<span style="left:${25*i}%">${percent(v*top).replace('.0','')}</span>`).join('')
  return `<div class="era-chart">
    <div class="legend"><span><i class="dot"></i>One result</span><span><i class="ink-second"></i>Average so far</span><span><i class="dash"></i>Earlier average</span></div>
    <div class="share-head"><b>Share of results</b><span>Earlier</span><span>Later</span></div>
    <div class="era-scale" aria-hidden="true">${labels}</div>
    <div class="split-plot" style="--cut:${cut}%">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="Average net R so far in each sample, over every single result, in order of publication">
        <path class="zero" d="M0 ${y(0)}H1000"/>
        <path class="dots earlier" d="${dots(before)}"/><path class="dots later" d="${dots(after)}"/>
        ${level==null?'':`<path class="level" d="M${10*cut} ${level}H1000"/>`}
        <path class="average earlier" d="${running(before)}"/><path class="average later" d="${running(after)}"/>
      </svg>
      <span class="divider" data-cut="${day(samples[boundary].time)}" aria-hidden="true"></span>
      ${row('target','target','over')}${row('stop','stop','under')}${change}
    </div>
    <div class="share-plot" role="img" aria-label="Share of results at each level, earlier sample left, later sample right">
      <span style="top:${y(0)}%"></span>${bars(parts[0],'earlier')}${bars(parts[1],'later')}</div>
    <div class="split-days"><span>${day(samples[0].time)}</span><span>${day(samples[samples.length>>1].time)}</span><span>${day(samples.at(-1).time)}</span></div>
    <div class="share-scale" aria-hidden="true">${axis}</div>
  </div>`
}

function comparison(samples,split,boundary) {
  const delta=split.test.n && split.train.n?split.test.avg-split.train.avg:null
  const ended=(state,later)=>{
    const list=scored(samples,later)
    return list.length?percent(list.filter(p=>p.state===state).length/list.length):'–'
  }
  const row=(name,a,b,cls='')=>`<tr class="${cls}"><th scope="row">${name}</th><td>${a}</td><td>${b}</td></tr>`
  const average=v=>`<b class="${tone(v.avg)}">${multiple(v.avg)}</b>`
  return `<div class="era-info"><table>
      <thead><tr><td></td><th scope="col"><i></i>Earlier sample</th><th scope="col"><i class="later"></i>Later sample</th></tr></thead>
      <tbody>${row('Average',average(split.train),average(split.test),'averages')}
      <tr class="era-delta"><th scope="row">Change</th><td colspan="2">${badge(statusNames[split.status]??split.status,'neutral')}<b>${multiple(delta)}</b></td></tr>
      ${row('Positive',percent(split.train.rate),percent(split.test.rate))}
      ${row('Target exits',ended('target',false),ended('target',true))}
      ${row('Stop exits',ended('stop',false),ended('stop',true))}
      ${row('Scored',split.train.n+' of '+boundary,split.test.n+' of '+(samples.length-boundary))}</tbody></table>
    <p>Split at ${stamp(split.cutoff)} UTC · ${split.purged} excluded at cutoff</p></div>`
}

export function splitContent(rows,fraction) {
  const {samples,split,boundary}=periods(rows,fraction)
  if(!samples.length)return '<p>No comparable entries in this market.</p>'
  return comparison(samples,split,boundary)+compareChart(samples,split,boundary)
}

export function splitPanel(rows,fraction,verdict='') {
  return `<section class="panel split-panel instrument" id="periods">
    ${verdict}
    <div class="era">
      <div class="card-head"><h2>Average result, earlier vs later</h2></div>
      <div class="era-body"><div class="era-result">${splitContent(rows,fraction)}</div>
      <div class="era-control">${control({id:'ctrl-fraction',label:'Later share',hint:'Or drag the divider',min:15,max:50,step:5,value:Math.round(100*fraction),unit:'%',attrs:'data-field="fraction"'})}
      <p class="helper">Changing a rule after seeing these outcomes makes the later sample exploratory. Test again on new observations.</p></div></div>
    </div>
  </section>`
}

export function connectDivider() {
  const root=document.getElementById('periods')
  if(!root)return
  const input=root.querySelector('#ctrl-fraction')
  let pointer=null, start, bounds
  const drag=e=>{
    const pct=100*(1-(e.clientX-bounds.left)/bounds.width)
    const next=String(Math.min(50,Math.max(15,Math.round(pct/5)*5)))
    if(next!==input.value) {
      input.value=next
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
  }
  root.onpointerdown=e=>{
    if(!(e.target instanceof Element)||pointer!=null||e.button!==0)return
    const region=e.target.closest('.split-plot')
    if(!region)return
    pointer=e.pointerId
    start=input.value
    bounds=region.getBoundingClientRect()
    root.setPointerCapture(pointer)
    drag(e)
  }
  root.onpointermove=e=>{ if(pointer===e.pointerId) drag(e) }
  const end=e=>{
    if(e.pointerId!==pointer)return
    pointer=null
    if(e.type==='pointercancel')input.value=start
    input.dispatchEvent(new Event('change',{bubbles:true}))
  }
  root.onpointerup=root.onpointercancel=root.onlostpointercapture=end
}
