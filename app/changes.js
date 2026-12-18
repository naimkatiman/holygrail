import { pairedResults } from '../lib/experiment.js'
import { exact, escape, icon, multiple, option, price, tone } from './ui.js'
import { states } from './proof-view.js'

function rowCard(old,current){
  const pair=(title,left,right)=>`<div><span>${title}</span><b>${left}</b><b>${right}</b></div>`
  return `<div class="fill-comparison">
    ${pair('Signal',escape(old.id),escape(current.id))}
    ${pair('Outcome',states[old.state],states[current.state])}
    ${pair('Exit midpoint',price(old.exit),price(current.exit))}
    ${pair('Resolved · UTC',exact(old.at).replace('.000 UTC','').replace(' UTC',''),exact(current.at).replace('.000 UTC','').replace(' UTC',''))}
    ${pair('Gross',multiple(old.gross),multiple(current.gross))}
    ${pair('Costs',old.cost==null?'–':multiple(-old.cost||0),current.cost==null?'–':multiple(-current.cost||0))}
    ${pair('Net',multiple(old.net),multiple(current.net))}
  </div>`
}

export function impactPanel(ctx,current) {
  const {summary:a,rows}=ctx.experiment
  const b=current.summary
  const {pairs,prices,times,coverage}=pairedResults(rows,current.rows)
  const scored=a.n>0&&b.n>0
  const key=(label,value)=>`<div><span>${label}</span>
    <strong class="${scored?tone(value):''}">${scored?multiple(value):'–'}</strong></div>`
  const description=coverage?`${coverage} signals changed scoring status. The totals include different sets of trades.`:
    prices?'Wider spreads can move a simulated exit. Gross uses the new entry and exit midpoints before trading costs are deducted.':
    a.gross!==b.gross?'A different entry or resolution changed the result before costs.':'The gross total stayed the same. Net includes the revised costs.'
  return `<div class="impact">
    <div class="impact-sum">
      ${key('Gross change',b.gross-a.gross)}
      ${key('Cost effect',a.cost-b.cost)}
      ${key('Net change',b.net-a.net)}
    </div>
    <p>${description}</p>
    <div class="impact-stats"><b>${prices}</b> changed exit prices <b>${times}</b> changed exit times</div>
    ${pairs.length?`<div class="impact-picker">
     <button type="button" aria-label="Previous changed signal" data-shift="-1">${icon('left')}</button>
     <select aria-label="Choose a changed signal" id="change-pick">
       ${pairs.map((p,i)=>option(i,p.row.id+' · '+(p.changed?'Scoring':p.moved?'Exit time':p.priced?'Exit price':'Result'),0)).join('')}
     </select>
     <button type="button" aria-label="Next changed signal" data-shift="1">${icon('right')}</button>
    </div>
    <div class="impact-columns"><span>Comparison</span><b>Original</b><b>2× test</b></div>
    <div class="impact-row" aria-live="polite">${rowCard(pairs[0].first,pairs[0].row)}</div>`:'<p>No individual result changed.</p>'}
    <small>Hypothetical execution. Figures are rounded independently.</small>
  </div>`
}

export function bindImpact(panel,ctx,current){
  const select=panel.querySelector('#change-pick')
  if(!select)return
  const {pairs}=pairedResults(ctx.experiment.rows,current.rows)
  const buttons=panel.querySelectorAll('[data-shift]')
  function view(i){
    const item=pairs[i]
    if(!item)return
    select.value=String(i)
    panel.querySelector('.impact-row').innerHTML=rowCard(item.first,item.row)
    buttons[0].disabled=i===0
    buttons[1].disabled=i+1===pairs.length
  }
  select.onchange=()=>view(+select.value)
  buttons.forEach(b=>b.onclick=()=>view(+select.value+Number(b.dataset.shift)))
  view(0)
}
