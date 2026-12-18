import { replay } from './desk.js'
import { deskModel, fromStop, fromTarget, STOP, REWARD, SHOWN } from './replay-model.js'
import { candleScene } from './candle-scene.js'
import { states } from './proof-view.js'
import { price, multiple, exact, tone } from './ui.js'

// Attributes the running desk owns. Everything else follows the markup.
const OWN=new Set(['style','aria-expanded','data-drag'])
// Swap the tagged parts of the desk in place. The stage, the open sheet and
// the focused control stay mounted.
function sync(root,html){
  const fresh=document.createElement('template')
  fresh.innerHTML=html
  for(const next of fresh.content.querySelectorAll('[data-rp],[data-rpa]')){
    const whole=next.hasAttribute('data-rp'),name=whole?'data-rp':'data-rpa'
    const pick='['+name+'="'+next.getAttribute(name)+'"]'
    const live=root.matches(pick)?root:root.querySelector(pick)
    if(!live)continue
    for(const {name:key,value} of next.attributes)if(!OWN.has(key)&&live.getAttribute(key)!==value)live.setAttribute(key,value)
    for(const {name:key} of Array.from(live.attributes))if(!OWN.has(key)&&!next.hasAttribute(key))live.removeAttribute(key)
    if(whole&&live.innerHTML!==next.innerHTML)live.innerHTML=next.innerHTML
  }
}

export function mountDesk(el,ctx,first){
  const board=el.querySelector('.rp-stage')
  const q=s=>board.querySelector(s)
  const host=q('.rp-scene'),tag=q('.rp-tag'),say=q('.rp-say')
  const pills={stop:q('.rp-stop'),target:q('.rp-target'),entry:q('.rp-entry'),last:q('.rp-last')}
  const narrow=matchMedia('(max-width:699px)')
  const clock=t=>exact(t).replace('.000','').slice(11,-4).replace(/:00$/,'')
  const beyond=value=>value>model.max?'up':value<model.min?'down':''
  const ticks=Array.from(board.querySelectorAll('.rp-tick')),times=Array.from(board.querySelectorAll('.rp-time'))
  let r=first,model=null,hold=null,pinned=null,seen={count:first.history.length,open:Boolean(first.position)}
  const scene=candleScene(host,ctx.lite,{ticks,times,tag,...pills},
    {tag:inspect,grab,level,drop})

  function label(){
    const {plan,open,last}=model,free=Boolean(plan)&&!plan.locked
    for(const [kind,value,detail] of [['stop',ctx.practiceStop,ctx.practiceStop+' bps'],['target',ctx.practiceReward,ctx.practiceReward+'R']]){
      const node=pills[kind]
      node.hidden=!plan
      if(!plan)continue
      node.querySelector('b').textContent=model.show(plan[kind])
      node.dataset.off=beyond(plan[kind])
      node.setAttribute('aria-valuenow',String(value))
      node.setAttribute('aria-valuetext',model.show(plan[kind])+(free?', '+detail:', fixed for this position'))
      node.setAttribute('aria-disabled',String(!free))
      node.tabIndex=free?0:-1
    }
    pills.entry.hidden=model.entry==null
    pills.entry.dataset.off=model.entry==null?'':beyond(model.entry)
    pills.entry.querySelector('b').textContent=model.show(model.entry)
    pills.last.querySelector('b').textContent=open?multiple(open.net):model.show(last.c)
    pills.last.dataset.tone=tone(open?open.net:model.change)
    ticks.forEach((node,k)=>{node.textContent=model.ticks[k]?.label??''})
    times.forEach((node,k)=>{node.textContent=model.times[k]?.label??''})
  }
  function draw(live=false){
    model=deskModel(ctx,r,narrow.matches)
    if(hold)Object.assign(model,hold)
    model.live=live
    label()
    scene.set(model)
    const at=pinned==null?-1:model.points.findIndex(p=>p.t===pinned)
    if(at<0)pinned=null
    scene.pick(at)
    inspect(at,false)
  }
  // The inspected candle. A pin follows its candle while the desk moves on.
  function inspect(i,pin){
    const p=model?.points[i]
    if(pin)pinned=p?p.t:null
    if(!p){tag.classList.remove('on');if(pin)say.textContent='';return}
    tag.innerHTML='<span>'+clock(p.t)+'</span><b>'+price(p.c)+'</b><small>O '+price(p.o)+' · H '+price(p.h)+' · L '+price(p.l)+'</small>'
    tag.classList.add('on')
    if(pin)say.textContent=(model.step?'Open ':'')+exact(p.t).replace('.000','')+', open '+price(p.o)+', high '+price(p.h)+', low '+price(p.l)+', close '+price(p.c)
  }
  function dial(id,value,unit){
    const input=q('#ctrl-'+id)
    input.value=String(value)
    input.style.setProperty('--pct',100*(value-Number(input.min))/(Number(input.max)-Number(input.min))+'%')
    input.parentElement.querySelector('output').textContent=value+unit
  }
  // A changed plan shows at once everywhere it is written.
  function plan(){
    dial('practiceStop',ctx.practiceStop,' bps')
    dial('practiceReward',ctx.practiceReward,'R')
    sync(board,replay(ctx,r))
    draw(true)
  }
  function grab(kind){
    hold={min:model.min,max:model.max,ticks:model.ticks}
    board.dataset.drag=kind
  }
  function level(kind,value){
    if(!model.plan||model.plan.locked)return
    const close=model.last.c
    if(kind==='stop'){
      const next=fromStop(close,value)
      if(next.side===ctx.practiceSide&&next.bps===ctx.practiceStop)return
      ctx.practiceSide=next.side
      ctx.practiceStop=next.bps
    }else{
      const next=fromTarget(close,ctx.practiceSide===-1?-1:1,ctx.practiceStop,value)
      if(next===ctx.practiceReward)return
      ctx.practiceReward=next
    }
    plan()
  }
  function drop(){
    hold=null
    board.removeAttribute('data-drag')
    draw()
  }
  // Arrow keys move a level one setting at a time. The stop steps across the
  // price to plan the other side.
  function nudge(kind,steps){
    if(!model.plan||model.plan.locked)return
    if(kind==='stop'){
      const side=ctx.practiceSide===-1?-1:1
      let offset=-side*ctx.practiceStop+steps*STOP.step
      if(Math.abs(offset)<STOP.min)offset=steps>0?STOP.min:-STOP.min
      ctx.practiceSide=offset>0?-1:1
      ctx.practiceStop=Math.min(STOP.max,Math.abs(offset))
    }else{
      const side=ctx.practiceSide===-1?-1:1
      ctx.practiceReward=Math.max(REWARD.min,Math.min(REWARD.max,Math.round((ctx.practiceReward+side*steps*REWARD.step)*10)/10))
    }
    plan()
  }
  for(const kind of ['stop','target']){
    const node=pills[kind]
    let from=null
    node.onpointerdown=event=>{
      if(!event.isPrimary||event.button>0||!model.plan||model.plan.locked)return
      event.preventDefault()
      node.focus({preventScroll:true})
      try{node.setPointerCapture(event.pointerId)}catch{}
      from={y:event.clientY,level:model.plan[kind],span:scene.span()}
      grab(kind)
    }
    node.onpointermove=event=>{if(from)level(kind,from.level-(event.clientY-from.y)/from.span)}
    node.onpointerup=node.onpointercancel=()=>{if(from){from=null;drop()}}
    node.onkeydown=event=>{
      const steps={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10}[event.key]
      if(!steps)return
      event.preventDefault()
      nudge(kind,steps)
    }
  }
  host.onkeydown=event=>{
    const n=model.points.length,at=pinned==null?-1:model.points.findIndex(p=>p.t===pinned)
    const next={ArrowLeft:at<0?n-1:at-1,ArrowRight:at<0?n-1:at+1,Home:0,End:n-1}[event.key]
    if(event.key==='Escape'&&at>=0){scene.pick(-1);inspect(-1,true);return}
    if(next==null)return
    event.preventDefault()
    const i=Math.max(0,Math.min(n-1,next))
    scene.pick(i)
    inspect(i,true)
  }
  // Keyboard focus lands on the newest candle, so the ring has a subject.
  host.onfocus=()=>{
    if(pinned!=null||!host.matches(':focus-visible')||!model.points.length)return
    scene.pick(model.points.length-1)
    inspect(model.points.length-1,true)
  }
  const sliders=event=>{
    const input=event.target
    if(!(input instanceof HTMLInputElement)||!input.dataset.field?.startsWith('practice'))return
    ctx[input.dataset.field]=+input.value
    sync(board,replay(ctx,r))
    draw(true)
  }
  board.addEventListener('input',sliders)
  // Hovering the other order shows the plan it would open.
  const preview=event=>{
    const button=event.target instanceof Element&&event.target.closest('#desk-buy,#desk-sell')
    if(!button||hold)return
    const side=button.id==='desk-sell'?-1:1
    if((ctx.practiceSide===-1?-1:1)===side)return
    ctx.practiceSide=side
    for(const other of board.querySelectorAll('#desk-buy,#desk-sell'))other.classList.toggle('armed',other===button)
    draw()
  }
  board.addEventListener('pointerover',preview)
  board.addEventListener('focusin',preview)

  // Sheets: one open at a time, Escape or an outside press closes, focus returns.
  const sheets=[[q('#desk-plan'),q('#rp-ticket')],[q('#desk-info'),q('#rp-more')],[q('#desk-history'),q('#rp-log')]]
  function sheet(index,focus){
    sheets.forEach(([button,panel],k)=>{
      const open=k===index
      if(!open&&!panel.hidden&&focus&&panel.contains(document.activeElement))button.focus({preventScroll:true})
      panel.hidden=!open
      button.setAttribute('aria-expanded',String(open))
    })
    if(index<0||!focus)return
    const panel=sheets[index][1]
    const target=Array.from(panel.querySelectorAll('input,select,button')).find(node=>node.offsetParent!==null&&!node.disabled)||panel
    target.focus({preventScroll:true})
  }
  sheets.forEach(([button,panel],k)=>{button.onclick=()=>sheet(panel.hidden?k:-1,true)})
  const outside=event=>{
    if(sheets.every(([button,panel])=>panel.hidden||panel.contains(event.target)||button.contains(event.target)))return
    if(event.target instanceof Element&&event.target.closest('dialog'))return
    sheet(-1,false)
  }
  const keys=event=>{
    if(event.key!=='Escape'||sheets.every(([,panel])=>panel.hidden))return
    event.stopPropagation()
    sheet(-1,true)
  }
  document.addEventListener('pointerdown',outside,true)
  board.addEventListener('keydown',keys)
  const resize=()=>draw()
  narrow.addEventListener('change',resize)
  const paper=event=>scene.paper(event.type==='beforeprint')
  window.addEventListener('beforeprint',paper)
  window.addEventListener('afterprint',paper)

  function settle(){
    const shown=q('#desk-window')
    if(ctx.candles==null&&shown.options.length)shown.value=String(Array.from(shown.options).map(o=>+o.value).find(n=>n>=(narrow.matches?SHOWN.narrow:SHOWN.wide))??shown.options[shown.options.length-1].value)
  }
  draw()
  settle()
  return {
    update(next){
      r=next
      sync(board,replay(ctx,r))
      settle()
      draw()
      const row=r.history.at(-1)
      if(r.history.length>seen.count&&row)say.textContent=states[row.state]+(row.net==null?', unscored':', '+multiple(row.net))
      else if(r.position&&!seen.open)say.textContent=(r.position.signal.dir===1?'Long':'Short')+' filled at '+price(r.position.entry)
      if(!r.history.length&&!q('#rp-log').hidden)sheet(-1,false)
      seen={count:r.history.length,open:Boolean(r.position)}
    },
    destroy(){
      document.removeEventListener('pointerdown',outside,true)
      narrow.removeEventListener('change',resize)
      window.removeEventListener('beforeprint',paper)
      window.removeEventListener('afterprint',paper)
      scene.destroy()
    }
  }
}
