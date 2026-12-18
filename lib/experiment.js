import { table } from './files.js'

// This is a temporary, labeled scenario. Do not cap inputs and call the result 2×.
export function doubleCosts(base,ticks=false) {
  const slip=+((base.slip*2).toFixed(8))
  const spread=ticks?base.spread:+((base.spread*2).toFixed(8))
  if(slip>10||(!ticks&&spread>20))return {reason:'2× exceeds the current slider limits.'}
  if(spread===base.spread&&slip===base.slip)return {reason:ticks?'Set nonzero slippage to try 2×.':'Set nonzero spread or slippage to try 2×.'}
  return {costs:{...base,spread,slip},reason:''}
}

// Identify the input role, not the content's validity. The full import
// checks are still run by the normal submit handler after a user review.
export function inputRole(text) {
  if(text.trimStart().startsWith('{')){
    try{if(Array.isArray(JSON.parse(text).messages))return 'signals'}catch{}
    throw Error('Use a Telegram Desktop chat JSON file or signal CSV.')
  }
  const [row]=table(text)
  const tick='ask' in row && 'bid' in row
  const prices=tick||['open','high','low','close'].every(key=>key in row)
  const signals='side' in row&&'entry' in row&&('stop' in row||'sl' in row)&&('target' in row||'tp' in row)
  if(prices===signals)throw Error('Choose the matching price and signal slots below.')
  return prices?'prices':'signals'
}

// A change in spread can move which quote touches a level. Compare the
// same signal, even when its position in the resolved series has changed.
export function pairedResults(before,after) {
  const originals=new Map(before.map(r=>[r.id,r]))
  if(originals.size!==before.length||before.length!==after.length)throw Error('The signal set changed.')
  const pairs=[]
  let prices=0,times=0,coverage=0
  for(const row of after){
    const first=originals.get(row.id)
    if(!first)throw Error('The signal set changed.')
    originals.delete(row.id)
    const scored=Number.isFinite(first.net)&&Number.isFinite(row.net)
    const moved=scored&&first.at!==row.at
    const priced=scored&&first.exit!==row.exit
    const changed=Number.isFinite(first.net)!==Number.isFinite(row.net)
    if(priced)prices++
    if(moved)times++
    if(changed)coverage++
    if(priced||moved||changed||first.state!==row.state||first.entry!==row.entry||first.net!==row.net){
      pairs.push({first,row,moved,priced,changed})
    }
  }
  // Show a coverage or clock change first, then fill changes and cost-only changes.
  const rank=p=>p.changed?0:p.moved?1:p.priced?2:3
  pairs.sort((a,b)=>rank(a)-rank(b))
  return {pairs,prices,times,coverage}
}
