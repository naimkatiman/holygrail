import { names, multiple, amount, cash, change, percent } from './ui.js'

// Build the image from a fixed list of aggregates. Never pass source labels,
// timestamps, symbols or individual orders to the canvas.
export function cardInfo(view,demo,r,counts) {
  const base={tool:names[view],sample:demo,counts}
  if(view==='risk'){
    const n=r.series.length
    const linked=r.series.filter(x=>Number.isFinite(x.dd)).length
    return {...base,title:counts?'Observations':'Adjusted equity change',
      value:counts?String(n):change(r.equityReturn),negative:!counts&&r.equityReturn<0,
      gauge:'Below balance',part:r.under,total:n,
      details:counts?[['Equity below',r.under],['At or above',n-r.under],['Linked samples',linked]]:
        [['Equity drawdown',percent(-r.maxDD)],['Balance drawdown',percent(-r.balanceDD)],['Max open loss',cash(-r.worstFloat||0)]],
      foot:counts?'Observed snapshots only':n+' snapshots · Account currency · Snapshots only'}
  }
  if(view==='journal'){
    const n=r.rows.length
    return {...base,title:counts?'Closed positions':'Reported net result',value:counts?String(n):cash(r.net),
      negative:!counts&&r.net<0,gauge:'Positive',part:r.wins,total:n,
      details:counts?[['Positive',r.wins],['Zero or loss',n-r.wins],['Flagged',r.flagged]]:
        [['Positions',n],['Drawdown',amount(-r.drawdown)],['Flagged',r.flagged]],
      foot:counts?'Flags can overlap positive or losing trades':'Account currency · Closed positions only'}
  }
  const s=r.summary,practice=view==='replay'
  const unit=practice?'attempts':'signals'
  const title=counts?(practice?'Completed attempts':'Signals reviewed'):(practice?'Practice net':'After trading costs')
  const details=counts?
    [['Positive',s.wins],['Zero or loss',s.n-s.wins],['Unscored',s.total-s.n]]:
    [['Before costs',s.n?multiple(s.gross):'–'],['Costs',s.n?multiple(-s.cost||0):'–'],['Drawdown',s.n?multiple(-s.drawdown||0):'–']]
  const status=s.n+' of '+s.total+' '+unit+' scored'
  const note=practice&&r.position?' · One open position':''
  return {...base,title,value:counts?String(s.total):s.n?multiple(s.net):'–',negative:!counts&&s.net<0,
    gauge:'Positive',part:s.wins,total:s.n,details,
    foot:status+note+(counts?'':' · 1R = planned risk')}
}

export function cardLabel(info) {
  const ratio=info.total?info.part+' of '+info.total:'No observations'
  const fields=info.details.map(([label,v])=>label+' '+v)
  return [info.tool,info.sample?'Synthetic data':'Local data',info.title+' '+info.value,info.gauge+' '+ratio,...fields,info.foot,'Research only'].join('. ')
}
