// Only the ECB 90-day reference envelope is accepted. Consume every tag so
// a broken observation cannot silently disappear from the rolling windows.
export function parseRates(xml,today=new Date().toISOString().slice(0,10)) {
  if (typeof xml!=='string'||xml.length>300000) throw Error('Invalid reference feed')
  let cursor=0
  function read(pattern) {
    pattern.lastIndex=cursor
    const match=pattern.exec(xml)
    if(!match) throw Error('Unexpected ECB reference format')
    cursor=pattern.lastIndex
    return match
  }
  read(/^\s*<\?xml\s+version=(["'])1\.0\1\s+encoding=(["'])UTF-8\2\s*\?>\s*/y)
  read(/<gesmes:Envelope\s+xmlns:gesmes=(["'])http:\/\/www\.gesmes\.org\/xml\/2002-08-01\1\s+xmlns=(["'])http:\/\/www\.ecb\.int\/vocabulary\/2002-08-01\/eurofxref\2\s*>\s*/y)
  read(/<gesmes:subject>Reference rates<\/gesmes:subject>\s*<gesmes:Sender>\s*<gesmes:name>European Central Bank<\/gesmes:name>\s*<\/gesmes:Sender>\s*<Cube>\s*/y)
  const rows=[]
  while(xml.startsWith('<Cube',cursor)) {
    const date=read(/<Cube\s+time=(["'])(\d{4}-\d\d-\d\d)\1\s*>\s*/y)[2]
    const timestamp=Date.parse(date)
    if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,10)!==date||
       date>today||(rows.length&&date>=rows.at(-1)[0])) throw Error('Invalid ECB observation date')
    const rates=new Map()
    while(xml.startsWith('<Cube',cursor)) {
      const [, ,key, ,value]=read(/<Cube\s+currency=(["'])([A-Z]{3})\1\s+rate=(["'])(\d+(?:\.\d+)?)\3\s*\/>\s*/y)
      if(rates.has(key)||!Number.isFinite(+value)||+value<=0) throw Error('Invalid ECB rate')
      rates.set(key,+value)
    }
    read(/<\/Cube>\s*/y)
    const values=['USD','MYR','JPY','GBP'].map(key=>rates.get(key))
    if(!values.every(Number.isFinite)) throw Error('Incomplete ECB observation')
    rows.push([date,...values])
  }
  read(/<\/Cube>\s*<\/gesmes:Envelope>\s*$/y)
  if(rows.length<50||rows.length>90) throw Error('Incomplete ECB reference history')
  return rows.reverse()
}

// Each rate quotes units of the second currency per one unit of the first.
// A step is one publication interval, including any intervening market closure.
export function exposures(rows,pair,units,steps,side) {
  if(!['EUR/USD','USD/MYR','USD/JPY','GBP/USD','EUR/MYR'].includes(pair)||
     !Number.isFinite(units)||units<1||units>100000000||![1,-1].includes(side)||
     ![1,5,10,20].includes(steps)||rows.length<=steps) throw Error('Invalid exposure settings')
  const [base,quote]=pair.split('/')
  const prices=rows.map(([date,USD,MYR,JPY,GBP])=>{
    const rates={EUR:1,USD,MYR,JPY,GBP}
    const price=rates[quote]/rates[base]
    if(!Number.isFinite(price)||price<=0) throw Error('Invalid cross rate')
    return price
  })
  return prices.slice(steps).map((to,i)=>{
    const from=prices[i],delta=side*(to-from)
    const change=delta/from,pnl=delta*units
    if(!Number.isFinite(change)||!Number.isFinite(pnl)) throw Error('Invalid exposure result')
    return {start:rows[i][0],end:rows[i+steps][0],from,to,change,pnl}
  })
}
