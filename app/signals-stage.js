import { signalScene } from './signals-scene.js'
import { signalModel, exitAt } from './signals-shape.js'
import { states } from './proof-view.js'
import { multiple, day, time } from './ui.js'

// SignalProof stage controller. The model, its labels and its selection
// outlive a re-render: a cost change or a chart switch reuses them, so the
// stand morphs instead of being rebuilt. One selection (an exit index from 1
// to n) drives the tag, the chip, the slider value and the model.
let live=null

function labels(world){
  const make=(name,style,quiet=true)=>{
    const node=document.createElement(name)
    node.className=style+' sp-pin'
    if(quiet)node.setAttribute('aria-hidden','true')
    world.append(node)
    return node
  }
  const tag=make('button','sp-tag',false),best=make('button','sp-mark-tag best',false),worst=make('button','sp-mark-tag worst',false)
  for(const node of [tag,best,worst]){node.type='button';node.tabIndex=-1}
  const knob=make('div','sp-knob',false),laneName=make('span','sp-name lane')
  laneName.textContent='Each trade'
  return {tag,best,worst,knob,laneName,relay:[tag,best,worst]}
}

const stamp=t=>day(t)+' · '+time(t)
const toneOf=v=>v>0?'gain':v<0?'loss':'flat'
const signed=v=>'<b class="tone" data-tone="'+toneOf(v)+'">'+multiple(v)+'</b>'

function exit(i){
  const {points,model}=live.now
  return i>0&&i<=model.n?points[i]:null
}
// The selected exit, in words, for the tag, the chip and screen readers.
function words(i){
  const p=exit(i),{model}=live.now
  if(!p)return null
  const o=p.order,v=o?.net??0,state=states[o?.state]||''
  const run=model.draw?(p.drawdown?multiple(p.drawdown)+' below the high':'At a new high'):'Running '+multiple(p.net)
  return {what:stamp(p.t)+' · exit '+i+' of '+model.n,value:multiple(v)+(state?' · '+state.toLowerCase():''),
    money:i<model.n||model.draw?run:'',sign:v,state,v}
}

function write(i){
  const {tag}=live.targets,w=words(i)
  if(!w){tag.innerHTML='';return}
  tag.innerHTML='<span class="sp-when">'+day(exit(i).t)+'<span class="sp-time"> '+time(exit(i).t)+'</span></span><span class="sp-what">'+signed(w.v)+(w.state?'<small>'+w.state+'</small>':'')+'</span>'+
    (w.money?'<span class="sp-run">'+w.money+'</span>':'')
  tag.setAttribute('aria-label','Open exit '+i+': '+[w.what,w.value,w.money].filter(Boolean).join(', '))
  // The selected tag already names its trade, so a best or worst pin on the same exit steps aside.
  for(const node of [live.targets.best,live.targets.worst])node.classList.toggle('sp-at',node.dataset.exit===String(i))
}
function marks(){
  const {model}=live.now,{best,worst}=live.targets
  const fill=(node,k,name)=>{
    if(k<0){node.innerHTML='';return}
    const v=model.trade[k]
    node.innerHTML='<span>'+name+'</span>'+signed(v)
    node.setAttribute('aria-label',name+' trade '+multiple(v)+', exit '+(k+1)+'. Select it')
    node.dataset.exit=String(k+1)
  }
  fill(best,model.best,'Best')
  fill(worst,model.worst,'Worst')
}

const handlers={
  current:()=>live?.now.selected||0,
  select(i){
    const {model,selection}=live.now
    const at=Math.max(1,Math.min(model.n,i))
    if(!model.n||at===live.now.selected)return
    live.now.selected=at
    selection.id=exit(at).id
    write(at)
    live.scene.point(at)
  },
  read(){const w=words(live?.now.selected);return w&&{what:w.what,value:w.value,money:w.money,sign:w.sign}},
  // While a finger reads the run the kit's chip states the exit, so the tag
  // steps aside until the chip has gone (it lingers 1.6 s after release).
  quiet(on){
    if(!live)return
    clearTimeout(live.reading)
    if(on)live.world.classList.add('sp-reading')
    else live.reading=setTimeout(()=>live?.world.classList.remove('sp-reading'),1700)
  },
  // A mouse over the run selects what it points at, as a finger does when it slides.
  hover(p,event){
    if(p===null||!live?.now.model.n)return
    const band=live.now.band
    const y=event?event.clientY-live.world.getBoundingClientRect().top:NaN
    if(band&&(y<band[0]||y>band[1]))return
    handlers.select(exitAt(p,live.now.model.n))
  },
  inspect(){
    const p=exit(live?.now.selected)
    if(p&&live.now.openRow)live.now.openRow(p.id)
  },
  dates(){
    const {points,model}=live.now,n=model.n
    if(!n)return []
    const ticks=[{i:1,text:day(points[1].t)},{i:n,text:day(points[n].t)}]
    if(n>8)ticks.push({i:Math.round((n+1)/2),text:day(points[Math.round((n+1)/2)].t)})
    return ticks
  },
  // Room the headline and the bar claim, so the stand never sits under them.
  // Read only when the camera rests are worked out, never while scrubbing.
  inset(size,compact,exploring){
    if(exploring)return {top:compact?132:96,bottom:118,left:compact?40:80,right:compact?16:80}
    const board=live?.now.board,host=board?.querySelector('.plot')
    if(!host)return {top:200,bottom:140,left:40,right:20}
    const base=host.getBoundingClientRect(),head=board.querySelector('.sp-head').getBoundingClientRect(),bar=board.querySelector('.sp-bar').getBoundingClientRect()
    const top=Math.max(90,head.bottom-base.top+(compact?40:34))
    const above=compact?board.querySelector('.sp-honest').getBoundingClientRect().top:bar.top
    const bottom=Math.max(60,base.top+size.height-above+(compact?36:40))
    const inset=compact?{top,bottom,left:42,right:72}:{top,bottom,left:Math.max(96,size.width*.07),right:Math.max(220,size.width*.17)}
    live.now.band=[top-40,size.height-bottom+40]
    return inset
  },
  flat(on){
    if(!live)return
    live.now.board.classList.toggle('sp-flat',on)
    dock()
  },
  // Another view took the renderer: forget this stand so a return builds a new one.
  gone:()=>gone()
}

function sheets(board){
  const all=Array.from(board.querySelectorAll('details'))
  for(const sheet of all)sheet.ontoggle=()=>{
    if(sheet.open)for(const other of all)if(other!==sheet)other.open=false
    board.classList.toggle('sp-open',all.some(item=>item.open))
  }
}
// One listener for the page: a press outside an open sheet closes it, and
// Escape closes it with focus back on its summary wherever focus is.
let watching=false
function outside(event){
  for(const sheet of document.querySelectorAll('.sp-stage details[open]'))if(!sheet.contains(event.target))sheet.open=false
}
function escape(event){
  if(event.key!=='Escape')return
  const open=document.querySelector('.sp-stage details[open]')
  if(!open||document.querySelector('dialog[open]'))return
  event.stopPropagation()
  open.open=false
  open.querySelector('summary').focus({preventScroll:true})
}

// The cost handle on the amber layer: drag down for wider costs (the result
// after costs sinks), up for narrower. The range input stays the keyboard path.
function grip(handle){
  const node=handle?.querySelector('.sp-grip'),input=handle?.querySelector('input[type=range]')
  if(!node||!input)return
  let press=null
  const write=value=>{
    const min=+input.min,max=+input.max,step=+input.step||.1
    const text=String(+Math.max(min,Math.min(max,Math.round(value/step)*step)).toFixed(6))
    if(input.value!==text){input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}))}
  }
  node.onpointerdown=event=>{
    if(event.button>0||!event.isPrimary)return
    event.preventDefault()
    press={id:event.pointerId,y:event.clientY,from:+input.value}
    try{node.setPointerCapture(event.pointerId)}catch{}
    handle.classList.add('held')
  }
  node.onpointermove=event=>{
    if(!press||event.pointerId!==press.id)return
    // Two pixels per step: 1 bps every 20 px, measured from where the press began.
    write(press.from+(event.clientY-press.y)/2*(+input.step||.1))
  }
  const up=event=>{
    if(!press||event.pointerId!==press.id)return
    const from=press.from
    press=null
    handle.classList.remove('held')
    if(event.type==='pointercancel')write(from)
    input.dispatchEvent(new Event('change',{bubbles:true}))
  }
  node.onpointerup=node.onpointercancel=up
}

export function signalStage(node,data,openRow,lite,selection){
  const board=node.closest('.sp-stage')
  if(!board)return
  let world=node.parentElement
  if(live&&live.world!==world){
    if(live.lite===lite&&live.world.isConnected===false){world.replaceWith(live.world);world=live.world}
    else gone()
  }
  const points=data.points,draw=data.lines.length===1
  const model=signalModel(points,draw)
  if(!live){
    const targets=labels(world)
    live={world,lite,targets,now:{points,model,board,openRow,selection,selected:0,band:null},scene:null}
    live.scene=signalScene(world.querySelector('.plot'),lite,targets,handlers)
    targets.tag.onclick=()=>handlers.inspect()
    for(const node of [targets.best,targets.worst])node.onclick=()=>{handlers.select(+node.dataset.exit)}
  }
  if(!watching){
    watching=true
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',escape,true)
  }
  const host=live.world.querySelector('.plot'),{scene,targets}=live
  const known=selection?.id==null?-1:points.findIndex((p,i)=>i&&p.id===selection.id)
  const fresh=live.now.points.length!==points.length||live.now.model.draw!==draw
  const keep=live.now.selected
  live.now={points,model,board,openRow,selection,selected:0,band:live.now.band}
  const n=model.n
  board.classList.toggle('sp-empty',!n)
  board.classList.toggle('sp-flat',!host.classList.contains('sp-live'))
  dock()
  grip(board.querySelector('.sp-handle'))
  marks()
  scene.set(model)
  const at=!n?0:known>0?known:!fresh&&keep>0&&keep<=n?keep:n
  live.now.selected=0
  if(at)handlers.select(at)
  else{scene.point(0);write(0)}
  scene.synced()
  host.onkeydown=event=>{
    if(event.key!=='Enter'||!live.now.selected)return
    // The dialog opens on keydown, so the key's default must not reach the button it focuses.
    event.preventDefault()
    if(!event.repeat)handlers.inspect()
  }
  sheets(board)
}

// The cost handle rides the amber layer when there is one to ride; otherwise
// (flat drawing, no exits, the drawdown chart) it docks in the bar.
function dock(){
  const {board,model}=live.now,{knob}=live.targets
  const host=live.world.querySelector('.plot'),handle=board.querySelector('.sp-handle'),slot=board.querySelector('.sp-dock-slot')
  const docked=!host.classList.contains('sp-live')||!model.n||model.draw
  board.classList.toggle('sp-docked',docked)
  if(!handle)return
  const into=docked?slot:knob
  if(into&&handle.parentElement!==into)into.append(handle)
}

function gone(){
  const old=live
  live=null
  old?.scene.destroy()
  old?.world.querySelectorAll('.sp-pin').forEach(node=>node.remove())
}
