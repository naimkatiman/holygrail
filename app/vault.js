import { amount, percent, exact, tone, icon } from './ui.js'

export function extremes(points,rows) {
  let min=0,max=0,loss=0,drawdown=0,flow=0
  for(let i=0;i<points.length;i++) {
    const x=points[i]
    min=Math.min(min,x.equity,x.balance)
    max=Math.max(max,x.equity,x.balance)
    if(rows[i].floating>rows[loss].floating)loss=i
    if(rows[i].dd!=null&&rows[i].dd>rows[drawdown].dd)drawdown=i
    if(Math.abs(x.flow)>Math.abs(points[flow].flow))flow=i
  }
  const latest=points.length-1
  return {min,max,loss:rows[loss].floating?loss:null,drawdown:rows[drawdown].dd?drawdown:null,flow:points[flow].flow?flow:null,latest}
}

function lossTrace(rows,worst) {
  if(worst==null)return ''
  const width=Math.min(360,rows.length)
  const loss=Array(width).fill(0)
  rows.forEach((row,i)=>{
    const j=Math.round(i*(width-1)/Math.max(rows.length-1,1))
    loss[j]=Math.max(loss[j],row.floating)
  })
  const path=loss.map((v,i)=>`${i?'L':'M'}${i} ${(25*v/rows[worst].floating).toFixed(2)}`).join('')
  return `<svg aria-hidden="true" viewBox="0 -1 ${width-1} 28" preserveAspectRatio="none">
    <path class="loss-area" d="${path}H${width-1}V0H0Z"/>
    <path class="loss-line" d="${path}"/>
  </svg>`
}

export function vaultPanel(ctx,r) {
  const data=ctx.data.equity
  const bounds=extremes(data,r.series)
  const keys=[['loss','Largest loss'],['drawdown','Max drawdown'],['flow','Largest flow'],['latest','Latest']]
  const names=keys.filter(([k])=>bounds[k]!=null)
  return `<section class="panel split vault" id="exposure">
    <div class="vault-model">
      <div class="card-head"><h2>Balance and equity at one snapshot</h2></div>
      <div class="vault-pair" role="img" aria-label="Observed account values on one fixed scale">
        <div class="vault-row"><span>Balance</span><div data-bar="balance"></div><b data-balance></b></div>
        <div class="vault-row"><span>Equity</span><div data-bar="equity"></div><b data-equity></b></div>
        <div class="vault-row gap-row"><span data-gap-name>Gap</span><div data-bar="gap"></div><b data-gap></b></div>
      </div>
      <div class="observation">
        <div class="observation-head"><span>Floating loss at every snapshot</span><span class="vault-date" aria-live="polite"></span></div>
        <div class="loss-track">${lossTrace(r.series,bounds.loss)}<i></i></div>
        <div class="probe-controls"><button data-earlier aria-label="Previous observation" type="button">${icon('left',16)}</button>
        <input type="range" aria-label="Account observation" id="observation" min="0" max="${bounds.latest}" step="1">
        <button data-later aria-label="Next observation" type="button">${icon('right',16)}</button></div>
      </div>
    </div>
    <div class="vault-review">
      <div class="amount-line" aria-live="polite"><h2>Floating P&L</h2><strong id="floating"></strong><small>Account currency · equity minus balance</small><span class="observed"></span></div>
      <div class="presets vault-shortcuts" role="group" aria-label="Jump to a snapshot">${names.map(([k,name])=>`<button data-mark="${k}" type="button">${name}</button>`).join('')}</div>
      <small class="coincide"></small>
      <dl>
        <div><dt>Share of balance</dt><dd data-rate></dd></div>
        <div><dt>Equity drawdown</dt><dd data-dd></dd></div>
        <div><dt>External cash flow</dt><dd data-flow></dd></div>
      </dl>
      <small id="scale-note">Bars share one zero and one scale for every date. Snapshots can miss losses between observations.</small>
    </div>
  </section>`
}

export function connectVault(ctx,r) {
  const container=document.querySelector('#exposure')
  if(!container)return
  const data=ctx.data.equity
  const q=s=>container.querySelector(s)
  const domain=extremes(data,r.series)
  const size=q('#observation'),track=q('.loss-track')
  const jump=Array.from(container.querySelectorAll('button')).filter(b=>b.hasAttribute('data-mark'))
  let index=ctx.snapshot??domain.loss??domain.drawdown??domain.latest
  const place=v=>100*(v-domain.min)/(domain.max-domain.min||1)
  const bar=(key,from,to,tone='')=>{
    q('[data-bar="'+key+'"]').innerHTML='<i class="'+tone+'" style="left:'+place(Math.min(from,to))+'%;width:'+(place(Math.max(from,to))-place(Math.min(from,to)))+'%"></i><em style="left:'+place(0)+'%"></em>'
  }
  function select(i,active='') {
    index=Math.max(0,Math.min(domain.latest,i))
    const raw=data[index],result=r.series[index]
    ctx.snapshot=index
    size.value=String(index)
    const ratio=index/Math.max(1,domain.latest)
    size.style.setProperty('--pct',100*ratio+'%')
    track.style.setProperty('--index',String(ratio))
    size.setAttribute('aria-valuetext',exact(raw.t))
    q('[data-earlier]').disabled=index===0
    q('[data-later]').disabled=index===domain.latest
    const match=jump.filter(b=>domain[b.dataset.mark]===index)
    const chosen=match.find(b=>b.dataset.mark===active)??match[0]
    jump.forEach(b=>b.setAttribute('aria-pressed',String(b===chosen)))
    const also=match.filter(b=>b!==chosen).map(b=>b.textContent.toLowerCase())
    q('.coincide').textContent=also.length?'Same observation as '+also.join(' and ')+'.':''
    q('[data-balance]').textContent=amount(raw.balance)
    q('[data-equity]').textContent=amount(raw.equity)
    const gap=raw.equity-raw.balance
    q('.observed').textContent=exact(raw.t).replace('.000','')
    bar('balance',0,raw.balance)
    bar('equity',0,raw.equity,'equity')
    bar('gap',raw.balance,raw.equity,gap<0?'loss':'gain')
    q('[data-gap-name]').textContent=gap===0?'No gap':gap<0?'Open loss':'Open gain'
    q('[data-gap]').textContent=(gap>0?'+':'')+amount(gap)
    q('#floating').textContent=(gap>0?'+':'')+amount(gap)
    q('#floating').className=tone(gap)
    q('[data-rate]').textContent=raw.balance>0?percent(gap/raw.balance):'–'
    q('[data-dd]').textContent=result.dd==null?'–':percent(-result.dd)
    q('[data-flow]').textContent=amount(raw.flow)
    q('.vault-date').textContent=exact(raw.t).slice(0,10)+' · Snapshot '+(index+1)+' of '+data.length
  }
  size.oninput=()=>select(Number(size.value))
  q('[data-earlier]').onclick=()=>select(index-1)
  q('[data-later]').onclick=()=>select(index+1)
  for(const btn of jump)btn.onclick=()=>select(domain[btn.dataset.mark],btn.dataset.mark)
  for(const b of document.querySelectorAll('button[data-snapshot]')){
    b.addEventListener('click',()=>{
      select(+b.getAttribute('data-snapshot'))
      container.scrollIntoView({block:'center'})
      size.focus({preventScroll:true})
    })
  }
  const scrub=e=>{
    const b=track.getBoundingClientRect()
    select(Math.round((e.clientX-b.left)/b.width*domain.latest))
  }
  track.onpointerdown=e=>{track.setPointerCapture(e.pointerId);scrub(e)}
  track.onpointermove=e=>{if(track.hasPointerCapture(e.pointerId))scrub(e)}
  select(index)
}
