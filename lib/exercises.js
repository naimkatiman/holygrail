import { fingerprint } from './records.js'

// Exercises are generated on this device. No record comes from a publisher.
export async function archiveExercise() {
  const scenario={id:'practice',symbol:'DEMO',plan:{trigger:100,stop:96,target:108}}
  const start=Date.UTC(2026,0,5,8)
  const steps=[
    {type:'published',data:{scenarioHash:await fingerprint(scenario),price:100}},
    {type:'triggered',data:{price:101}},
    {type:'target_hit',data:{price:108}}
  ]
  const events=[]
  let previous='0'.repeat(64)
  for(const [seq,step] of steps.entries()){
    const body={scenarioId:scenario.id,seq,...step,at:start+seq*3600000,prevHash:previous}
    previous=await fingerprint(body)
    events.push({...body,hash:previous})
  }
  const root={root:await fingerprint([[scenario.id,previous]]),scenarioCount:1,eventCount:3,asOf:new Date(start+10800000).toISOString()}
  const page={root:root.root,total:1,asOf:root.asOf,records:[{scenario,events}]}
  return [root,page]
}

export function costExercise() {
  const rows=[[1.2,.2],[.12,.2],[-.3,.1]]
  const start=Date.UTC(2026,0,5,8)
  const provenance=rows.map(([grossR,modeledCostR],i)=>({
    id:'sample-'+i,pair:'DEMO',signalTimestamp:start+i*3600000,
    grossR,modeledCostR,modeledNetR:grossR-modeledCostR
  }))
  return [{
    count:rows.length,classes:['demonstration'],cls:[0,0,0],
    ids:provenance.map(x=>x.id),t:provenance.map(x=>x.signalTimestamp),
    grossR:provenance.map(x=>x.grossR),costR:provenance.map(x=>x.modeledCostR),
    provenance,window:{potentiallyTruncatedBeforeStart:false}
  }]
}

export function changeExercise(files,index) {
  if(!Number.isInteger(index)||index<0||index>2)throw Error('Choose one of three examples.')
  const changed=structuredClone(files)
  if(changed.length===1)changed[0].provenance[index].modeledNetR+=.5
  else changed[1].records[0].events[index].data.price+=1
  return changed
}
