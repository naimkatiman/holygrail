// Inlined in the isolated demo form. Only these two GET routes receive the token.
let nextStocksRead = 0

export function demoClient(token, signal, deadline = Infinity) {
  if (typeof token !== 'string' || token.length > 8192 || !/^[A-Za-z0-9._~+/-]+=*$/.test(token))
    throw Error('Enter the API access token without the Bearer prefix.')

  const demos = new Map()
  const validId = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(id)
  const cancelled = () => new DOMException('Demo read cancelled.', 'AbortError')

  async function get(path) {
    if (signal?.aborted) throw cancelled()
    // The broker applies one shared rate limit to account and deal reads.
    while (performance.now() < nextStocksRead) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', stop)
          resolve()
        }, Math.ceil(nextStocksRead - performance.now()))
        function stop() {
          clearTimeout(timer)
          reject(cancelled())
        }
        signal?.addEventListener('abort', stop, {once:true})
      })
      if (signal?.aborted) throw cancelled()
    }
    if(Date.now() >= deadline) throw Error('Demo session expired. Reconnect with a fresh token.')
    nextStocksRead = performance.now() + 500
    const controller = new AbortController()
    const stop = () => controller.abort()
    const timer = setTimeout(stop, 12000)
    signal?.addEventListener('abort', stop, {once:true})
    let response, body
    try {
      response = await fetch('https://api.stockstrader.com/api/v1/accounts' + path, {
        method:'GET', credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
        headers:{Authorization:'Bearer ' + token, Accept:'application/json'}, signal:controller.signal
      })
      if (response.ok && !response.redirected) body = await response.json()
    } catch {
      if (signal?.aborted) throw cancelled()
      if (controller.signal.aborted) throw Error('StocksTrader timed out. Try again.')
      throw Error('Could not read StocksTrader. Check the connection and browser access.')
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
    }
    if (signal?.aborted) throw cancelled()
    if (controller.signal.aborted) throw Error('StocksTrader timed out. Try again.')
    if(Date.now() >= deadline) throw Error('Demo session expired. Reconnect with a fresh token.')
    if (response.status === 401 || response.status === 403) throw Error('StocksTrader denied access. Check the API token.')
    if (response.status === 429) throw Error('StocksTrader rate limit reached. Wait before trying again.')
    if (body?.code !== 'ok' || !Array.isArray(body.data)) throw Error('StocksTrader did not return a valid result.')
    return body.data
  }

  async function accounts() {
    demos.clear()
    const rows = await get('')
    const ids = new Set(), eligible = []
    for (const row of rows) {
      if (!validId(row?.id) || ids.has(row.id)) throw Error('Invalid or repeated StocksTrader account ID.')
      ids.add(row.id)
      if (row.type !== 'demo' || row.status !== 'enabled') continue
      const {id, currency, system} = row
      if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || !['hedging','netting'].includes(system))
        throw Error('Cannot verify the demo currency or trading system.')
      eligible.push({id, currency, system})
    }
    for (const {id, currency, system} of eligible) demos.set(id, {currency, system})
    return eligible
  }

  async function history(accountId, days) {
    const account = demos.get(accountId)
    if (!account) throw Error('Select a verified, enabled demo account.')
    if (![7,30,90].includes(days)) throw Error('Choose 7, 30 or 90 days.')
    const to = Math.floor(Date.now()/1000), from = to - days*86400
    const path = '/' + accountId + '/deals?history_from=' + from + '&history_to=' + to
    const trades = [], ids = new Set()
    let pending = 0
    for (let skip = 0; ; skip += 500) {
      const rows = await get(path + '&skip=' + skip + '&limit=500')
      if (rows.length > 500) throw Error('Invalid StocksTrader page length.')
      if (skip + rows.length > 50000) throw Error('More than 50,000 deals. Choose a shorter period.')
      for (const row of rows) {
        if (!validId(row?.id) || ids.has(row.id)) throw Error('Invalid or repeated StocksTrader deal ID.')
        ids.add(row.id)
        if ('account_id' in row && row.account_id !== accountId) throw Error('Unexpected account in deal history.')
        if (row.status === 'open' || row.status === 'closing') continue
        // "closed" awaits end-of-day conversion into account currency.
        if (row.status === 'closed') { pending++; continue }
        const {id, ticker:symbol, side, open_time:open, close_time:t, volume:lots, profit:net} = row
        if (row.status !== 'trade' || ('currency' in row && row.currency !== account.currency)
          || typeof symbol !== 'string' || !/^[A-Za-z0-9#][A-Za-z0-9._/#&+-]{0,63}$/.test(symbol)
          || !['buy','sell'].includes(side) || !Number.isSafeInteger(open) || open <= 0
          || !Number.isSafeInteger(t) || t < open || t < from || t > to
          || !Number.isFinite(lots) || lots <= 0 || lots > 1e12
          || !Number.isFinite(net) || Math.abs(net) > 1e12)
          throw Error('Cannot verify a settled deal in this period.')
        trades.push({id, symbol, dir:side === 'buy' ? 1 : -1, open:open*1000, t:t*1000, lots, net, hasStop:null})
      }
      if (rows.length < 500) break
    }
    trades.sort((a,b) => a.t - b.t)
    return {...account, from:from*1000, to:to*1000, pending, trades}
  }
  // A refresh must never replace the verified account list during pagination.
  let busy = false
  async function read(operation, ...args) {
    if (busy) throw Error('A demo read is already in progress.')
    busy = true
    try { return await operation(...args) }
    finally { busy = false }
  }
  return {accounts:() => read(accounts), history:(id,days) => read(history,id,days)}
}
