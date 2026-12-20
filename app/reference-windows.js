import { exposures } from '../lib/reference.js'

// The pure choices behind the FX exposure view: which windows count against
// the limit, the four holding periods on one scale, how far the limit may go
// and which window a change of period keeps. No DOM, so tests hold them.
export const periods=[1,5,10,20]

const date=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
// "10–17 Dec" inside one month, "28 Nov–5 Dec" across two.
export function span(start,end){
  const a=date(start),b=date(end)
  return start.slice(0,7)===end.slice(0,7)?a.split(' ')[0]+'–'+b:a+'–'+b
}

// The loss count: a window counts when it lost the limit or more.
export const reached=(p,limit)=>p.change*100<=-limit+1e-10

// All four holding periods, the shared scale and every chip's reading,
// computed once per dataset. Values by slot (end date), NaN before a
// period's first window. lo and hi bound every period, so a change of
// period never changes the scale.
export function horizons(rows,pair,units,side){
  const all={},bySlot={}
  let low=0,high=0
  for(const n of periods){
    all[n]=exposures(rows,pair,units,n,side)
    bySlot[n]=new Array(rows.length).fill(NaN)
    all[n].forEach((p,j)=>{bySlot[n][j+n]=p.change;low=Math.min(low,p.change);high=Math.max(high,p.change)})
  }
  return {all,bySlot,lo:Math.min(-.0025,low*1.06),hi:Math.max(.0025,high*1.06),deepest:-low}
}

// The deepest limit worth setting, in percent: the deepest loss of any
// period, rounded down to a tenth, never under 0.1.
export const ceilingOf=deepest=>Math.max(.1,Math.floor(deepest*1000+1e-9)/10)

// After a change of period: the first window ending on or after the shown
// end date, or the latest window when there is none or nothing was shown.
export function keepEnd(windows,end){
  const i=end?windows.findIndex(p=>p.end>=end):-1
  return i<0?windows.length-1:i
}
