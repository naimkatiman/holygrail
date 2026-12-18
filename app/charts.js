import { bindRail } from './rail-inspector.js'
import { candleScene } from './candle-scene.js'
import { showRelief } from './relief.js'
import { day, time, exact, price, multiple, amount, percent, escape } from './ui.js'

export const colors = { teal:'#087b64', blue:'#7384b7', red:'#c35342', gold:'#a57110' }
export const frame = '<div class="plot" tabindex="0" role="group" aria-label="Interactive chart. Use left and right arrow keys to inspect values."></div>'
const formats = { r:v=>multiple(v,false), pct:percent, money:amount, candle:price }

export function chartData(ctx,r) {
  if (ctx.view === 'replay') {
    const n=r.cursor
    return { points:ctx.data.market.bars.slice(Math.max(0,n-55),n), format:'candle',
      lines:[], levels:r.position?.signal, fill:r.position?.entry, step:ctx.data.market.step }
  }
  if (ctx.view === 'risk') {
    return { points:r.series, format:'pct',lines:[['equity','Equity',colors.teal],['balance','Balance',colors.blue]] }
  }
  if (ctx.view === 'journal') {
    return { points:r.series, format:'money',lines:[['net','Net P&L',colors.teal]] }
  }
  const series=r.summary.series
  if (!series.length) return { points:[], lines:[], format:'r' }
  const orders=new Map(r.rows.map(row=>[row.id,row]))
  const points=[{t:Math.min(series[0].t,r.rows[0].t),net:0,gross:0,drawdown:0},
    ...series.map(p=>({...p,order:orders.get(p.id)}))]
  if (ctx.chart === 'drawdown') return { points:points.map(p=>({...p, drawdown:-p.drawdown})),
    format:'r', lines:[['drawdown','Drawdown',ctx.lite?'#ae4221':'#ff957d']] }
  return { points,format:'r',lines:[['net','After costs',ctx.lite?'#08715f':'#bcd5ff'],['gross','Before costs',ctx.lite?'#955414':'#ffd292']] }
}

export function legend(data) {
  return '<div class="legend">'+data.lines.map(([,name,color],i)=>
    '<span><i class="'+(i?'dashed':'')+'" style="--ink:'+color+'"></i>'+name+'</span>').join('')+'</div>'
}

function axisLabel(v,format) {
  if (format==='pct') return +(v*100).toPrecision(4)+'%'
  if (format==='candle') return price(v)
  const value = Math.abs(v)>9999 ? Intl.NumberFormat('en',{notation:'compact'}).format(v) : +v.toPrecision(4)
  return value + (format==='r'?'R':'')
}

function shape(points,key,x,y,width) {
  // Preserve both extremes in each horizontal bucket on a dense account curve.
  const step = Math.max(1,Math.floor(points.length/width))
  const path = []
  let start=true
  for(let i=0; i<points.length; i+=step) {
    let min=i,max=i
    for(let j=i+1;j<Math.min(i+step,points.length);j++) {
      if (points[j][key]<points[min][key]) min=j
      if (points[j][key]>points[max][key]) max=j
    }
    const end=Math.min(i+step,points.length)-1
    const indices=step===1?[i]:[...new Set([i,Math.min(min,max),Math.max(min,max),end])]
    for(const idx of indices) {
      const value=points[idx][key]
      if (!Number.isFinite(value)) { start=true;continue }
      path.push((start?'M':'L')+x(idx).toFixed(2)+' '+y(value).toFixed(2))
      start=false
    }
  }
  return path.join('')
}

export function canExtrude(data) {
  return data.format==='r' && data.lines.length===2 && data.points.length>1 &&
    data.points.every(p=>Number.isFinite(p.net)&&Number.isFinite(p.gross))
}

export function plot(el,data,openRow=null,spatial=false,practice=null,selection=null) {
  spatial=spatial&&canExtrude(data)
  if (!el) return
  const { lines, format, levels } = data
  const sizeLimit=practice?.candles??(el.clientWidth<500?24:55)
  const points=practice?data.points.slice(-sizeLimit):data.points
  if(practice) {
    const picker=el.closest('.practice-desk').querySelector('#desk-window')
    const counts=[12,24,55].filter(n=>n===55||n<data.points.length)
    picker.innerHTML=counts.map(n=>'<option value="'+n+'"'+(Math.min(data.points.length,n)===points.length?' selected':'')+'>Last '+Math.min(data.points.length,n)+'</option>').join('')
    picker.disabled=counts.length<2
  }
  if (!points.length) {
    el.innerHTML='<p class="empty">No scored outcomes. Review the unscored rows or adjust the input period.</p>'
    el.onpointermove=null
    el.onkeydown=null
    el.onclick=null
    return
  }
  const width=Math.max(230,el.clientWidth), height=Math.max(170,el.clientHeight)
  const candle=format==='candle'
  const fields=candle?['h','l']:lines.map(line=>line[0])
  let low=candle?Infinity:0, high=candle?-Infinity:0
  for(const p of points) for(const key of fields) if (Number.isFinite(p[key])) {
    low=Math.min(low,p[key]); high=Math.max(high,p[key])
  }
  if (levels) { low=Math.min(low,levels.stop,levels.target); high=Math.max(high,levels.stop,levels.target) }
  if(candle&&low===high) {
    const padding=Math.abs(low)*.0005 || .01
    low-=padding
    high+=padding
  }
  const rough=(high-low || (candle ? 0.01 : 1))/5
  const magnitude=10**Math.floor(Math.log10(rough))
  const stride=[1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*magnitude>=rough)*magnitude
  const min=Math.floor(low/stride)*stride, max=Math.ceil(high/stride)*stride || (min===0?stride:0)
  const axis=(candle?Math.min(100,Math.max(52,price(high).length*7.3+10)):format==='r'?43:56)
  const depth=spatial?Math.min(54,width*0.067,height*0.2):0
  const showCosts=!!openRow&&format==='r'&&lines.length===2
  const endLabel=spatial&&showCosts&&el.closest('.workbench')&&points.at(-1).cost>0
  const left=axis,right=width-(levels&&candle?52:showCosts?22:13),top=endLabel?32:13,bottom=height-30,size=right-left
  const unit=size/(points.length-(candle?0:1)||1)
  const x=i=>left+(i+(candle?0.5:0))*unit
  const y=v=>bottom-(v-min)/(max-min||1)*(bottom-top)
  const svg=['<svg width="100%" height="100%" viewBox="0 0 '+width+' '+height+'" aria-hidden="true">']
  for(let n=0;n<=Math.round((max-min)/stride);n++){
    let v=min+n*stride
    if(Math.abs(v)<stride*1e-8) v=0
    svg.push('<path d="M'+left+' '+y(v)+'H'+right+'" stroke="'+(v===0?'#c3d0cb':'#e4e9e7')+'" stroke-dasharray="'+(v===0?'none':'3 4')+'"/>',
      '<text x="'+(left-9)+'" y="'+(y(v)+4)+'" text-anchor="end">'+axisLabel(v,format)+'</text>')
  }
  const ticks=Math.min(points.length,Math.max(2,Math.floor(size/86)))
  const singleDay = points.at(-1).t-points[0].t<86400000
  for(let i=0;i<ticks;i++) {
    const index=Math.round(i*(points.length-1)/(ticks-1||1))
    const label=singleDay?time(points[index].t):day(points[index].t)
    svg.push('<text x="'+x(index)+'" y="'+(height-6)+'" text-anchor="'+(i===0?'start':i===ticks-1?'end':'middle')+'">'+label+'</text>')
  }
  if (candle) {
    if(practice&&!data.step){
      svg.push('<path d="'+shape(points,'c',x,y,size)+'" stroke="#9ddbcf" stroke-width="1.5" fill="none"/>')
    }
    points.forEach((p,i)=>{
      const ink=p.c>=p.o?'#64e2b5':'#ff976f'
      const w=Math.min(36,Math.max(1,unit*0.65))
      svg.push('<path d="M'+x(i)+' '+y(p.h)+'V'+y(p.l)+'" stroke="'+ink+'"/><rect class="candle-body" x="'+(x(i)-w/2)+'" width="'+w+
        '" height="'+Math.max(1,Math.abs(y(p.c)-y(p.o)))+'" y="'+y(Math.max(p.c,p.o))+'" rx="0.8" fill="'+ink+'"/>')
    })
    const close=points.at(-1).c
    svg.push('<path d="M'+left+' '+y(close)+'H'+right+'" stroke="#c6e0d9" opacity=".6" stroke-dasharray="2 5"/>')
    const tags=levels?[['Stop',levels.stop,'#ff906e'],['Target',levels.target,'#7ef5cf'],['Entry',data.fill,'#ffd884']]:[]
    tags.sort((a,b)=>y(a[1])-y(b[1]))
    let labelY=0
    for(const [i,[label,level,color]] of tags.entries()) {
      if(!Number.isFinite(level))continue
      labelY=Math.min(bottom+4-(tags.length-i-1)*16,Math.max(labelY+16,y(level)+4))
      svg.push('<path d="M'+left+' '+y(level)+'H'+right+'" stroke="'+color+'" stroke-dasharray="5 4"/><text class="price-label" style="fill:'+color+'" x="'+(right+5)+'" y="'+labelY+'">'+label+'</text>')
    }
  } else {
    for(let j=lines.length-1;j>=0;j--) {
      const [key,,color]=lines[j], path=shape(points,key,x,y,size)
      if (!j && path && points.length>1 && points.every(p=>Number.isFinite(p[key]))) {
        const base = y(0)
        const reverse = key==='drawdown'
        svg.push('<defs><linearGradient id="wash" x1="0" y1="'+(reverse?1:0)+'" x2="0" y2="'+(reverse?0:1)+'"><stop stop-color="'+color+'" stop-opacity="0.19"/><stop offset="1" stop-color="'+color+'" stop-opacity="0.015"/></linearGradient></defs>',
          '<path d="'+path+'L'+right+' '+base+'L'+left+' '+base+'Z" fill="url(#wash)"/>')
      }
      svg.push('<path d="'+path+'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(j?1.9:2.6)+'" stroke-dasharray="'+(j?'6 5':'none')+'"/>')
      if(Number.isFinite(points.at(-1)[key])) svg.push('<circle cx="'+x(points.length-1)+'" cy="'+y(points.at(-1)[key])+'" r="4.5" fill="'+color+'" stroke="white" stroke-width="2"/>')
    }
  }
  el.innerHTML=svg.join('')+'</svg><div class="cross" hidden></div><div class="tooltip" aria-live="polite" hidden></div>'
  const highlight=candle&&practice?candleScene(el,{width,height,points,x,y,unit},practice):null
  if(spatial) showRelief(el,{width,height,points,x,y,depth})
  const box=el.querySelector('.tooltip'), ruler=el.querySelector('.cross')
  const bracket=showCosts?document.createElement('span'):null
  if(bracket){
    bracket.className='fee-span'
    bracket.setAttribute('aria-hidden','true')
    el.append(bracket)
  }
  const tag=endLabel?document.createElement('span'):null
  if(tag){
    const last=points.at(-1)
    let clear=y(last.gross)
    for(let i=points.length-2;i>=0&&x(i)>right-125;i--)clear=Math.min(clear,y(points[i].gross))
    tag.className='cost-pin'
    tag.textContent=multiple(last.cost,false)+' costs'
    tag.style.cssText='right:'+(width-right-14)+'px;top:'+(clear-30)+'px;--lead:'+(y(last.gross)-clear+7)+'px'
    el.append(tag)
  }
  const setBracket=i=>{
    if(!bracket)return
    const p=points[i],cost=y(p.net)-y(p.gross)
    if(tag)tag.hidden=i!==points.length-1
    bracket.hidden=cost<3&&(!tag||tag.hidden)
    bracket.style.cssText='left:'+(x(i)+6)+'px;top:'+y(p.gross)+'px;height:'+cost+'px'
  }
  setBracket(points.length-1)
  const probe=el.closest('.plot-panel')?.querySelector('.price-probe')
  const track=probe?.querySelector('input')
  const pin=probe?document.createElement('span'):null
  if(pin){
    pin.className='exit-pointer'
    pin.innerHTML='<i></i>'
    pin.setAttribute('aria-hidden','true')
    el.append(pin)
  }
  const updateProbe=i=>{
    if(!probe||!i)return
    const p=points[i]
    setBracket(i)
    pin.style.left=x(i)+'px'
    pin.querySelector('i').style.top=(y(p[lines[0][0]])-top)+'px'
    track.value=i
    track.style.setProperty('--pct',(points.length===2?100:100*(i-1)/(points.length-2))+'%')
    const values=lines.length===1?'Drawdown '+multiple(p.drawdown):
      'Gross '+multiple(p.gross)+' · Costs '+multiple(-p.cost||0)+' · Net '+multiple(p.net)
    for(const b of probe.querySelectorAll('[data-probe-step]')){
      const next=i+Number(b.dataset.probeStep)
      b.disabled=next<1||next>=points.length
    }
    track.setAttribute('aria-valuetext',i+' · '+exact(p.t)+' · '+values)
    probe.querySelector('[data-probe-index]').textContent=i
    probe.querySelector('time').textContent=exact(p.t).replace('.000','').replace(/:00 UTC$/,' UTC')
    probe.querySelector('output').textContent=values
    const details=probe.querySelector('.open-probe')
    const name='Inspect '+p.id+' · This signal '+multiple(p.order.net)
    details.setAttribute('aria-label',name)
    details.title=name
  }
  const rail=showCosts&&el.closest('.plot-panel')?.querySelector('.rail-inspector input')
  const sync=rail?bindRail(el,points,x,y,openRow,selection):null
  let index=rail?+rail.value:points.length-1
  const show=(i,commit=false)=>{
    index=Math.max(rail?1:0,Math.min(points.length-1,i))
    sync?.(index)
    const p=points[index]
    if(commit)updateProbe(index)
    highlight?.(index)
    const when=candle&&data.step?'Open · ':''
    box.innerHTML='<b>'+when+escape(exact(p.t).replace('.000',''))+'</b>'+(candle?['o','h','l','c'].map(k=>k.toUpperCase()+' '+price(p[k])).join(' · '):
      lines.map(([key,name])=>'<div>'+name+' <strong>'+formats[format](p[key])+'</strong></div>').join(''))
    if(showCosts&&Number.isFinite(p.cost))box.innerHTML+='<div>Costs <strong>'+multiple(-p.cost||0)+'</strong></div>'
    if(openRow&&p.order){
      const id=escape(p.id)
      box.innerHTML+='<div class="trade-identity"><span>'+id+'</span><strong>'+multiple(p.order.net)+'</strong></div>'
    }
    setBracket(index)
    ruler.hidden=box.hidden=false
    ruler.style.left=x(index)+'px'
    box.style.left=Math.max(0,Math.min(width-box.offsetWidth,x(index)>width/2?x(index)-box.offsetWidth-12:x(index)+12))+'px'
  }
  const hide=()=>{ ruler.hidden=box.hidden=true; highlight?.(-1);if(track||rail)index=+(track||rail).value;setBracket(track||rail?index:points.length-1) }
  const point=e=>Math.round((e.clientX-el.getBoundingClientRect().left-left)/unit-(candle?0.5:0))
  el.onpointermove=e=>show(point(e))
  const inspect=()=>{
    const id=points[index].id
    if(openRow&&id!=null) {
      updateProbe(index)
      hide()
      openRow(id)
    }
  }
  if(probe&&openRow) {
    track.max=String(points.length-1)
    track.oninput=()=>show(+track.value,true)
    track.onblur=hide
    for(const b of probe.querySelectorAll('[data-probe-step]')){
      b.onclick=()=>{
        const next=+track.value+Number(b.dataset.probeStep)
        if(next<1||next>=points.length)return
        index=next
        updateProbe(index)
        hide()
        if(b.disabled)track.focus({preventScroll:true})
      }
    }
    probe.querySelector('.open-probe').onclick=()=>openRow(points[+track.value].id)
    index=Math.min(+track.value,points.length-1)
    updateProbe(index)
  }
  if(openRow) el.setAttribute('aria-label','Use arrows to inspect results. Press Enter or select a point to open the signal.')
  el.onclick=e=>{show(point(e),true);inspect()}
  el.onpointerleave=el.onblur=hide
  el.onkeydown=e=>{
    if(rail&&box.hidden)index=+rail.value
    if(e.key==='Escape') hide()
    if(e.key==='Enter' && openRow) {
      e.preventDefault()
      if(!e.repeat) inspect()
    }
    if(e.key==='ArrowLeft'||e.key==='ArrowRight') {e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1),true)}
  }
}
