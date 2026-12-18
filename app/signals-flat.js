import { moved } from './stage-kit.js'

// Nice scale marks inside [lo,hi], at most three, never zero.
export function scaleMarks(lo,hi){
  const span=hi-lo
  if(!(span>0))return []
  const rough=span/3.4,size=10**Math.floor(Math.log10(rough))
  const stride=[1,2,2.5,5,10].find(n=>n*size>=rough)*size
  const marks=[]
  for(let v=Math.ceil(lo/stride)*stride;v<=hi+stride*1e-9;v+=stride){
    const value=Math.abs(v)<stride*1e-6?0:+v.toPrecision(12)
    if(value!==0&&value>=lo&&value<=hi)marks.push(value)
  }
  return marks.slice(-3)
}

// Flat drawing of the same model for Lite, for browsers without WebGL and
// after a lost context. Same scale rule, same colours, same selection.
export function signalChart(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN}
  let data=null,selected=-1,pick=null,hovered=-1,area=null,pressed=null,handle=null
  const put=(node,x,y,show=true)=>{
    node.style.visibility=show?'':'hidden'
    node.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  const rect=(kind,x,y,w,h,r=0)=>h<.5||w<=0?'':'<rect class="'+kind+'" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="'+r+'"/>'
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||!data)return
    const small=w<700,n=data.net.length
    const left=small?18:w*.06,right=w-(small?18:Math.max(180,w*.115)),deep=small?20:30
    const bottom=h-(small?Math.min(330,h*.39)+deep+8:Math.max(206,h*.225)),top=small?Math.min(212,h*.25)+40:Math.max(150,h*.2)
    let lo=0,hi=0
    const value=i=>{
      const exact=i===selected&&pick?pick:null,net=exact?exact.net:data.net[i]
      return [net,Math.max(net,exact?exact.gross:data.gross[i])]
    }
    for(let i=0;i<n;i++){const [net,gross]=value(i);lo=Math.min(lo,net);hi=Math.max(hi,gross)}
    const s=(bottom-top)/((hi-lo)||1),zero=bottom+lo*s,step=n?(right-left)/n:0,y=v=>zero-v*s
    area={left,right,top,bottom,step,n}
    let body=rect('sp-niche',left-20,zero,right-left+40,bottom-zero+2)+rect('sp-base',left-20,bottom,right-left+40,deep,7)
    const crown=[]
    for(let i=0;i<n;i++){
      const [net,gross]=value(i),x=left+i*step+step*(i===selected?0:.04),wide=step*(i===selected?1:.92)
      const tone=(i===selected?' now':'')+(i===hovered?' over':'')+(data.kind[i]<0?' lost':'')
      if(net>=0)body+=rect('sp-col gain'+tone,x,y(net),wide,net*s)+rect('sp-col cost'+tone,x,y(gross),wide,(gross-net)*s)
      else if(gross<=0)body+=rect('sp-col loss'+tone,x,zero,wide,-gross*s)+rect('sp-col burnt'+tone,x,y(gross),wide,(gross-net)*s)
      else body+=rect('sp-col cost'+tone,x,y(gross),wide,gross*s)+rect('sp-col burnt'+tone,x,zero,wide,-net*s)
      crown.push(y(Math.max(0,gross)))
      if(data.pins&&step>=7&&data.kind[i]){
        const size=Math.min(3,step*.26),cx=left+(i+.5)*step,cy=crown[i]-size-3
        body+=data.kind[i]>0?'<circle class="sp-win" cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="'+size.toFixed(1)+'"/>':rect('sp-lose',cx-size,cy-size,size*2,size*2)
      }
    }
    body+=rect('sp-plate',left-20,zero-2,right-left+40,4,2)
    if(selected>=0&&selected<n){
      const cx=left+(selected+.5)*step,[net]=value(selected),half=Math.max(step*.62,5)
      body+=rect('sp-tab',cx-half,zero-3,half*2,6,3)+rect('sp-band',cx-Math.max(step*.5,3)-1,y(net)-2,Math.max(step,6)+2,4,2)
    }
    const marks=scaleMarks(lo,hi)
    for(const mark of marks)body+='<path class="sp-rule" d="M'+(right+22)+' '+y(mark).toFixed(1)+'h8"/>'
    svg.innerHTML=body
    const at=i=>left+(i+.5)*step
    put(targets.tag,selected>=0&&n?Math.max(88,Math.min(w-88,at(selected))):0,selected>=0&&n?crown[selected]-12:0,selected>=0&&selected<n)
    put(targets.hover,hovered>=0?at(hovered):0,hovered>=0?crown[hovered]-12:0,hovered>=0&&hovered!==selected&&hovered<n)
    if(small)put(targets.zero,w-12,bottom+deep-8,n>0)
    else put(targets.zero,right+24,zero,n>0)
    targets.ticks.forEach((node,k)=>{
      const text=k<marks.length?+marks[k].toPrecision(4)+'R':''
      if(node.textContent!==text)node.textContent=text
      put(node,right+34,k<marks.length?y(marks[k]):0,k<marks.length&&!small)
    })
    targets.ends.forEach((node,k)=>put(node,k?right:left,bottom+deep,n>0&&!small))
  }
  const index=event=>{
    const box=host.getBoundingClientRect()
    return Math.max(0,Math.min(area.n-1,Math.floor((event.clientX-box.left-area.left)/area.step)))
  }
  const inside=event=>{
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    return area&&area.n>0&&x>=area.left-6&&x<=area.right+6&&y>=area.top-30&&y<=area.bottom+24
  }
  function hover(i){
    if(i===hovered)return
    hovered=i
    layout()
    handlers.preview(i<0?null:i)
  }
  host.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0||!inside(event))return
    try{host.setPointerCapture(event.pointerId)}catch{}
    const col=index(event)
    pressed={col,open:col===selected,moved:false}
    hover(-1)
    handlers.select(col)
  }
  host.onpointermove=event=>{
    if(pressed){
      const col=index(event)
      if(col!==selected){pressed.moved=true;handlers.select(col)}
      return
    }
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    const over=inside(event)
    host.style.cursor=over?'pointer':''
    hover(over?index(event):-1)
  }
  host.onpointerup=()=>{
    const done=pressed
    pressed=null
    if(done&&!done.moved&&done.open)handlers.inspect(done.col)
  }
  host.onpointercancel=()=>{pressed=null}
  host.onpointerleave=()=>{if(!pressed)hover(-1)}
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  handlers.flat?.(true)
  return {
    set(next){data=next;layout()},
    point(i,exact=null){selected=i;pick=exact;layout()},
    clear(){hover(-1)},
    // The flat screen docks the cost control in the bar, so nothing is anchored.
    attach(node){
      handle=node
      if(handle){handle.style.transform='';handle.style.visibility=''}
    },
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=host.onpointerleave=null
      host.style.cursor=''
      svg.innerHTML=''
      handlers.flat?.(false)
    }
  }
}
