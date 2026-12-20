import { amount, percent, exact, tone, icon } from './ui.js'
import { clearVault,vaultScene } from './vault-scene.js'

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
    <path d="${path}H${width-1}V0H0Z" fill="#fc9b6a" opacity=".5"/>
    <path d="${path}" stroke="#ffbc96" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
  </svg>`
}

export function vaultPanel(ctx,r) {
  const data=ctx.data.equity
  const bounds=extremes(data,r.series)
  const keys=[['loss','Largest loss'],['drawdown','Max drawdown'],['flow','Largest flow'],['latest','Latest']]
  const names=keys.filter(([k])=>bounds[k]!=null)
  return `<section class="panel vault" id="exposure">
    <div class="vault-model">
      <header><h2>Balance & equity</h2>
        <div class="segmented"><button type="button" data-stacks>3D</button><button type="button" data-bars>Bars</button></div>
      </header>
      <div class="vault-pair" role="img" aria-label="Observed account values on one fixed scale">
        <div class="vault-flat" hidden></div><div class="delta-rule"><b></b></div>
      </div>
      <div class="vault-prices">
        <div><span>Balance</span><b data-balance></b></div>
        <div><span>Equity</span><b data-equity></b></div>
      </div>
      <div class="observation">
        <button data-earlier aria-label="Previous observation" type="button">${icon('left',16)}</button>
        <div class="loss-track">${lossTrace(r.series,bounds.loss)}<input type="range" aria-label="Account observation" id="observation" min="0" max="${bounds.latest}" step="1"></div>
        <button data-later aria-label="Next observation" type="button">${icon('right',16)}</button>
      </div>
      <div class="vault-date" aria-live="polite"></div>
    </div>
    <div class="vault-review">
      <div class="amount-line" aria-live="polite"><div><h2>Floating P&L</h2><span class="observed"></span></div><strong id="floating"></strong><small>Account currency · equity minus balance</small></div>
      <div class="vault-shortcuts">${names.map(([k,name])=>`<button data-mark="${k}" type="button">${name}</button>`).join('')}</div>
      <small class="coincide"></small>
      <dl>
        <div><dt>Share of balance</dt><dd data-rate></dd></div>
        <div><dt>Equity drawdown</dt><dd data-dd></dd></div>
        <div><dt>External cash flow</dt><dd data-flow></dd></div>
      </dl>
      <small id="scale-note"></small>
    </div>
  </section>`
}

export function connectVault(ctx,r) {
  clearVault()
  const container=document.querySelector('#exposure')
  if(!container)return
  const data=ctx.data.equity
  const q=s=>container.querySelector(s)
  const domain=extremes(data,r.series)
  const stage=q('.vault-pair'),flat=q('.vault-flat'),size=q('#observation')
  const use3d=q('[data-stacks]'),bars=q('[data-bars]')
  const jump=Array.from(container.querySelectorAll('button')).filter(b=>b.hasAttribute('data-mark'))
  let draw
  try{if(!ctx.lite&&domain.min>=0)draw=vaultScene(stage,domain.max)}catch{clearVault()}
  if(!draw){use3d.disabled=true;use3d.textContent=domain.min<0?'Signed':'3D off'}
  let index=ctx.snapshot??domain.loss??domain.drawdown??domain.latest
  function bar(value){
    const pct=100*Math.abs(value)/(domain.max-domain.min)
    const bottom=100*(Math.min(0,value)-domain.min)/(domain.max-domain.min)
    return '<i style="height:'+pct+'%;bottom:'+bottom+'%"></i>'
  }
  function select(i,active='') {
    index=Math.max(0,Math.min(domain.latest,i))
    const raw=data[index],result=r.series[index]
    ctx.snapshot=index
    size.value=String(index)
    const ratio=index/Math.max(1,domain.latest)
    size.style.setProperty('--pct',100*ratio+'%')
    q('.loss-track').style.setProperty('--index',String(ratio))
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
    const delta=q('.delta-rule')
    delta.hidden=raw.balance<=0 || gap===0
    if (!delta.hidden) {
      const portion=percent(Math.abs(gap)/raw.balance)
      delta.querySelector('b').textContent=(gap>0?'+':'−')+portion
      delta.setAttribute('aria-label','Equity '+portion+(gap>0?' above balance':' below balance'))
    }
    q('#floating').textContent=(gap>0?'+':'')+amount(gap)
    q('#floating').className=tone(gap)
    q('[data-rate]').textContent=raw.balance>0?percent(gap/raw.balance):'–'
    q('[data-dd]').textContent=result.dd==null?'–':percent(-result.dd)
    q('[data-flow]').textContent=amount(raw.flow)
    q('.vault-date').textContent=(domain.loss==null?'':'Open loss · ')+exact(raw.t).slice(0,10)+' · Snapshot '+(index+1)+' of '+data.length
    const stack=draw&&!ctx.flatBalance
    q('#scale-note').textContent=(stack?'Drag to turn. Height uses one scale for every date. ':'Signed bars share one zero. ')+'Snapshots can miss losses between observations.'
    stage.classList.toggle('signed',!stack)
    bars.setAttribute('aria-pressed',String(!stack))
    use3d.setAttribute('aria-pressed',String(Boolean(stack)))
    flat.hidden=Boolean(stack)
    if(stack)draw(raw.balance,raw.equity)
    else flat.innerHTML=bar(raw.balance)+bar(raw.equity)+'<span style="bottom:'+100*(-domain.min)/(domain.max-domain.min)+'%"></span>'
  }
  use3d.onclick=()=>{ctx.flatBalance=false;select(index)}
  bars.onclick=()=>{ctx.flatBalance=true;select(index)}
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
  select(index)
}
