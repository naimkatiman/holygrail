export function recoveryEpisodes(series) {
  const episodes=[]
  let peak=0,current=null,end=-1
  for(let i=0;i<series.length;i++){
    const dd=series[i].dd
    if(!Number.isFinite(dd))break
    end=i
    if(dd<=1e-12){
      if(current) {
        current.recovered=i
        current.end=i
        current=null
      }
      peak=i
    } else {
      if(!current) {
        current={peak,trough:i,recovered:null,end:i}
        episodes.push(current)
      }
      if(dd>series[current.trough].dd)current.trough=i
      current.end=i
    }
  }
  const ranked=episodes.map(e=>({...e,depth:series[e.trough].dd,
    duration:series[e.end].t-series[e.peak].t,
    recovery:e.recovered==null?null:series[e.recovered].t-series[e.trough].t
  })).sort((a,b)=>b.depth-a.depth || a.peak-b.peak)
  let slowest=null
  for(let i=0;i<ranked.length;i++){
    const time=ranked[i].recovery
    if(time!==null && (slowest==null||time>ranked[slowest].recovery))slowest=i
  }
  return {ranked,slowest,end}
}

export function nearestObservation(series,end,at) {
  if(end<0||!Number.isFinite(at))return null
  let a=0,b=end
  while(a<b){
    const mid=(a+b)>>>1
    if(series[mid].t<at)a=mid+1
    else b=mid
  }
  if(a && at-series[a-1].t<=series[a].t-at)return a-1
  return a
}
