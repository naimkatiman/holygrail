import { verifySignals, halfSpread, result, settings } from './proof.js'

export function begin(market, cursor = Math.min(60, Math.floor(market.bars.length / 2))) {
  if (!Number.isInteger(cursor) || cursor < 1 || cursor >= market.bars.length) throw Error('Select a starting point with observations ahead.')
  return { cursor, position:null, history:[] }
}

// cursor is the number of visible observations. Server time and the hidden
// future are not inputs to the decision. A new order also advances one step.
export function advance(state, market, order = 'next', control = {}) {
  const { bars, step, symbol } = market
  const { history, cursor } = state
  if (cursor >= bars.length) throw Error('End of history. Start a new session.')
  const next = cursor + 1
  let position = state.position
  const prior = bars[cursor-1], current = bars[cursor]
  if (order === 'buy' || order === 'sell') {
    if (position) throw Error('Close the existing practice trade first.')
    const { stopBps = 30, reward = 1.5, ...costs } = control
    const opts = settings({ ...costs, delay:0 })
    if (!(stopBps >= 1 && stopBps <= 500 && reward >= 0.1 && reward <= 10)) throw Error('Invalid practice risk levels.')
    const dir = order === 'buy' ? 1 : -1
    const entry = prior.c
    const unit = entry * stopBps / 10000
    const t = prior.t + (step || 1)
    const signal = { id:'P' + (history.length+1), symbol, t, entry, dir, kind:'market',
      stop:entry-dir*unit, target:entry+dir*unit*reward, edited:false, until:null }
    position = { start:cursor, signal, opts }
  } else if (order !== 'next' && order !== 'close') throw Error('Unknown practice action.')
  if (!position) {
    if (order === 'close') throw Error('No position to close.')
    return { cursor:next, position:null, history }
  }
  const { start, signal, opts } = position
  // Include the last visible bar for continuity. On manual close only the
  // next open exists, never the high, low or close of that candle.
  const slice = bars.slice(start-1,next)
  if (order === 'close') slice[slice.length-1] = { ...current, h:current.o, l:current.o, c:current.o }
  const [r] = verifySignals([signal], { symbol, step, bars:slice }, opts)
  // Freeze the visible boundary for reviews even if playback continues.
  const record = row => ({cursor:next, position:null, history:[...history,{...row,observedCount:next}]})
  if (order === 'close' && r.entry != null && !['gap','stop','target'].includes(r.state) && current.t < r.end) {
    const delta = result(signal.dir, r.entry, current.o, halfSpread(bars[start],opts),
      halfSpread(current,opts), Math.abs(signal.entry - signal.stop), opts)
    return record({ ...r, ...delta, state:'manual', at:current.t, exit:current.o })
  }
  if (r.state !== 'unfinished' || next === bars.length) return record(r)
  // Bound per-step work on long, dense tick files. Never score a truncated path.
  if (next - start >= 10000) return record({ ...r, state:'limit' })
  return { cursor:next, position:{ ...position, entry:r.entry }, history }
}
