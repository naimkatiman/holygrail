// Only the fields needed by the journal may cross the sandbox boundary.
// The journal's size field holds the broker's quantity, with its own unit label.
export function demoLedger(result){
  const {currency,system,from,to,pending,trades}=result
  if(typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency)||!['hedging','netting'].includes(system)||
    !Number.isInteger(from)||!Number.isInteger(to)||from<0||to>Date.now()+60000||
    ![7,30,90].includes((to-from)/86400000)||!Number.isInteger(pending)||pending<0||
    !Array.isArray(trades)||!trades.length||trades.length+pending>50000)throw Error('Invalid demo history')
  const seen=new Set()
  const rows=trades.map(({id,symbol,open,t,dir,lots,net,hasStop})=>{
    if(typeof id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(id)||seen.has(id)||
      typeof symbol!=='string'||!/^[A-Za-z0-9#][A-Za-z0-9._/#&+-]{0,63}$/.test(symbol)||
      ![1,-1].includes(dir)||!Number.isFinite(lots)||lots<=0||lots>1e12||
      !Number.isSafeInteger(open)||open<=0||!Number.isSafeInteger(t)||t<open||t<from||t>to||
      !Number.isFinite(net)||Math.abs(net)>1e12||hasStop!==null)throw Error('Invalid settled deal')
    seen.add(id)
    return {id,symbol,dir,open,t,lots,net,hasStop:null}
  })
  return {market:null,signals:[],trades:rows.sort((a,b)=>a.t-b.t),equity:[],skipped:0,demo:false,
    broker:{currency,system,from,to,pending}}
}
