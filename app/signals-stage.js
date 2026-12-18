import { bindRail } from './rail-inspector.js'
import { signalScene, CAPACITY } from './signals-scene.js'
import { multiple, day, time } from './ui.js'

// SignalProof stage controller. The model and its labels outlive a re-render:
// a cost change or a chart switch reuses them, so the slab morphs instead of
// being rebuilt. Selection still goes through the rail inspector.
let live=null

function labels(world){
  const make=(name,style)=>{
    const node=document.createElement(name)
    node.className=style+' sp-pin'
    world.append(node)
    return node
  }
  const tag=make('button','sp-tag'),hover=make('span','sp-hover'),zero=make('span','sp-zero')
  tag.type='button'
  tag.tabIndex=-1
  for(const node of [tag,hover])node.setAttribute('aria-hidden','true')
  const quiet=style=>{
    const node=make('span',style)
    node.setAttribute('aria-hidden','true')
    return node
  }
  return {tag,hover,zero,ticks:[0,1,2].map(()=>quiet('sp-tick')),ends:[quiet('sp-end'),quiet('sp-end last')]}
}
const tone=n=>n<0?'loss':n>0?'gain':''
const stampOf=p=>day(p.t)+' · '+time(p.t)

function point(i,p){
  const {points,per,draw,board}=live.now,last=points.length-1
  const value=draw?p.drawdown:p.net
  live.scene.point(Math.floor((i-1)/per),per>1?{net:value,gross:draw?value:p.gross}:null)
  const {tag}=live.targets,shown=draw?p.drawdown||0:p.order.net
  tag.innerHTML='<b class="'+tone(shown)+'">'+multiple(shown)+'</b><span>'+stampOf(p)+'</span>'
  tag.title='Inspect '+p.id
  const result=board.querySelector('.sp-result')
  if(draw||!result)return
  // The headline is the selected slat: the running result through that exit.
  result.querySelector('.sp-figure strong').textContent=multiple(p.net)
  result.classList.toggle('gain',p.net>0)
  result.classList.toggle('loss',p.net<0)
  result.querySelector('.sp-gross b').textContent=multiple(p.gross)
  result.querySelector('.sp-cost b').textContent=multiple(-p.cost||0)
  const kind=result.querySelector('.sp-kind')
  kind.textContent=kind.dataset.kind+(i<last?' · exit '+i+' of '+last:'')
}

const handlers={
  select(col){
    const {points,per,sync,track}=live.now
    if(!sync)return
    const at=+track.value
    live.scene.clear()
    sync(Math.floor((at-1)/per)===col?at:Math.min(points.length-1,(col+1)*per))
  },
  inspect(){
    const {points,track,openRow}=live.now
    if(track&&openRow)openRow(points[+track.value].id)
  },
  preview(col){
    const {points,per,draw}=live.now,{hover}=live.targets
    const p=col==null?null:points[Math.min(points.length-1,(col+1)*per)]
    hover.classList.toggle('on',Boolean(p?.order))
    if(!p?.order){hover.textContent='';return}
    const shown=draw?p.drawdown||0:p.order.net
    hover.innerHTML='<b class="'+tone(shown)+'">'+multiple(shown)+'</b><span>'+stampOf(p)+'</span>'
  },
  // The knob writes the same range input the keyboard uses, so one live-cost path serves both.
  cost(fraction,phase){
    const input=live.now.input
    if(!input?.isConnected)return 0
    const min=+input.min,max=+input.max,step=+input.step||1
    if(phase==='change'){input.dispatchEvent(new Event('change',{bubbles:true}));return 0}
    const text=String(+(min+Math.round(fraction*(max-min)/step)*step).toFixed(6))
    if(input.value!==text){
      input.value=text
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    return (+input.value-min)/(max-min)
  },
  flat(on){document.querySelector('.sp-stage')?.classList.toggle('sp-flat',on)},
  gone(){
    const old=live
    live=null
    old?.scene.destroy()
  }
}

function sheets(board){
  const all=Array.from(board.querySelectorAll('details'))
  for(const sheet of all)sheet.ontoggle=()=>{
    if(sheet.open)for(const other of all)if(other!==sheet)other.open=false
    board.classList.toggle('sp-open',all.some(item=>item.open))
  }
  board.onkeydown=event=>{
    const open=all.find(item=>item.open)
    if(event.key!=='Escape'||!open)return
    event.stopPropagation()
    open.open=false
    open.querySelector('summary').focus({preventScroll:true})
  }
  board.querySelector('.sp-info .sp-sheet').onclick=event=>{if(event.target.closest('[data-action]'))board.querySelector('.sp-info').open=false}
}
// A press outside an open sheet closes it.
let watching=false
function outside(event){
  for(const sheet of document.querySelectorAll('.sp-stage details[open]'))if(!sheet.contains(event.target))sheet.open=false
}

export function signalStage(node,data,openRow,lite,selection){
  const board=node.closest('.sp-stage')
  if(!board)return
  let world=node.parentElement
  if(live&&live.world!==world){
    if(live.lite===lite){world.replaceWith(live.world);world=live.world}
    else handlers.gone()
  }
  if(!live){
    const targets=labels(world)
    live={world,lite,targets,now:{points:[],per:1,draw:false,board},scene:null}
    live.scene=signalScene(node,lite,targets,handlers)
    targets.tag.onclick=()=>handlers.inspect()
  }
  if(!watching){watching=true;document.addEventListener('pointerdown',outside,true)}
  const host=live.world.querySelector('.plot'),{scene,targets}=live
  const points=data.points,count=Math.max(0,points.length-1),draw=data.lines.length===1
  const per=Math.max(1,Math.ceil(count/CAPACITY)),columns=Math.ceil(count/per)
  const of=j=>points[Math.min(count,(j+1)*per)]
  const input=board.querySelector('.sp-handle input[type=range]')
  const net=[],gross=[],kind=[]
  for(let j=0;j<columns;j++){
    const p=of(j),value=draw?p.drawdown:p.net
    net.push(value)
    gross.push(draw?value:Math.max(value,p.gross))
    kind.push(per>1?0:Math.sign(p.order.net))
  }
  live.now={points,per,draw,board,openRow,input,sync:null,track:null}
  board.classList.toggle('sp-flat',!host.classList.contains('sp-live'))
  board.classList.toggle('sp-empty',!count)
  scene.attach(board.querySelector('.sp-handle'))
  scene.set({net,gross,kind,pins:per===1,draw,handle:input?(+input.value-input.min)/(input.max-input.min):null})
  const above=points.filter((p,i)=>i&&(draw?p.drawdown===0:p.net>0)).length
  targets.zero.innerHTML='<b>'+above+' of '+count+'</b><span>'+(draw?'at a new high':'above break-even')+'</span>'
  targets.zero.setAttribute('aria-label',above+' of '+count+' exits '+(draw?'set a new high':'ended above break-even'))
  targets.ends.forEach((end,k)=>{end.textContent=count?day(points[k?count:1].t):''})
  const track=board.querySelector('.rail-inspector input')
  if(track&&count){
    live.now.track=track
    live.now.sync=bindRail(host,points,null,null,openRow,selection,{point,clear:()=>scene.clear()})
  }else{
    scene.point(-1)
    targets.tag.textContent=''
  }
  host.onkeydown=event=>{
    const {sync}=live.now
    if(event.key==='Escape')scene.clear()
    if(!sync)return
    const at=+track.value,to={ArrowLeft:at-1,ArrowRight:at+1,Home:1,End:count}[event.key]
    if(event.key==='Enter'&&openRow){
      event.preventDefault()
      if(!event.repeat){scene.clear();openRow(points[at].id)}
    }
    if(to!=null){
      event.preventDefault()
      scene.clear()
      sync(Math.max(1,Math.min(count,to)))
    }
  }
  host.onblur=()=>scene.clear()
  sheets(board)
}
