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
