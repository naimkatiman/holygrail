import { moved } from './stage-kit.js'
import { phone } from './clay-world.js'

// Keeps marker chips apart when two snapshots sit next to each other.
// A chip that would cover another moves down a row while there is room.
export function arrange(nodes,limit){
  const boxes=[]
  for(const node of nodes){
    node.style.setProperty('--stack','0px')
    const box=node.getBoundingClientRect()
    let shift=0
    for(const other of boxes){
      if(box.left<other.right+6&&box.right>other.left-6&&box.top+shift<other.bottom+2&&box.bottom+shift>other.top-2)shift=other.bottom-box.top+5
    }
    if(shift&&box.bottom+shift>limit)shift=0
    if(shift)node.style.setProperty('--stack',shift+'px')
    boxes.push({left:box.left,right:box.right,top:box.top+shift,bottom:box.bottom+shift})
  }
}

// Flat drawing for Lite, for signed accounts, for browsers without WebGL and
// after a lost context. Same zero, same scale rule, same colours, same selection.
export function flatVault(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN}
  let data=null,selected=-1,hovered=-1,area=null
  const put=(node,x,y,show=true)=>{
    node.style.visibility=show?'':'hidden'
    node.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  const rect=(kind,x,y,w,h,r=0)=>h<=0||w<=0?'':'<rect class="'+kind+'" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="'+r+'"/>'
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||!data)return
    const small=phone({width:w}),n=data.values.length
    const niche=small?58:Math.max(70,Math.min(118,h*.115))
    const left=small?20:w*.06,right=small?w-20:w*.94
    const lip=small?h-Math.min(292,h*.345)-niche-70:h*.655
    const top=small?Math.min(236,h*.28)+38:h*.2
    const wide=small?Math.min(124,w*.28):Math.max(110,Math.min(190,w*.115))
    const one=small?w/2-wide*.62:w*.665,two=one+wide*1.24
    const reach=lip-top-(data.minimum<0?14:0),range=data.maximum-data.minimum
    const scale=reach/range,zero=top+data.maximum*scale
    const y=value=>zero-value*scale
    area={left,right,lip,niche,n}
    let body=rect('vault-base',left-24,lip,right-left+48,niche+30,12)+rect('vault-niche',left-9,lip+5,right-left+18,niche-1,7)
    // Relief: one column per snapshot, or the largest of each group when they would be thinner than three pixels.
    const per=Math.max(1,Math.ceil(n*3/(right-left))),count=Math.ceil(n/per),step=(right-left)/count,deep=(niche-14)/data.level,e=data.episode
    const kind=i=>e?(i<e.peak||i>e.end?'mute':i<=e.trough?'deep':'loss'):(data.values[i]||0)>=0?'gain':'loss'
    const pillar=(i,x,width,extra)=>{
      const v=data.values[i]||0,tall=Math.abs(v)*deep
      return tall<.5?'':rect('vault-col '+kind(i)+extra,x,v<0?lip+5:lip-tall,width,tall,Math.min(2.5,width*.2))
    }
    const picked=selected<0?-1:Math.floor(selected/per)
    for(let b=0;b<count;b++){
      if(b===picked)continue
      let pick=b*per
      for(let i=pick+1;i<Math.min(n,(b+1)*per);i++)if(Math.abs(data.values[i]||0)>Math.abs(data.values[pick]||0))pick=i
      body+=pillar(pick,left+b*step+step*.11,Math.min(step*.78,40),hovered>=0&&Math.floor(hovered/per)===b?' over':'')
    }
    const x=i=>left+(i+.5)/n*(right-left)
    if(e){
      let path=''
      for(let b=Math.floor(e.peak/per);b<=Math.floor(e.end/per);b++){
        let pick=b*per
        for(let i=pick+1;i<Math.min(n,(b+1)*per);i++)if(Math.abs(data.values[i]||0)>Math.abs(data.values[pick]||0))pick=i
        path+=(path?'L':'M')+(left+(b+.5)*step).toFixed(1)+' '+(lip+7+Math.abs(data.values[pick]||0)*deep).toFixed(1)
      }
      body+='<path class="vault-trail" d="'+path+'"/>'
      for(const i of [e.peak,e.trough,e.end])body+='<circle class="vault-peg" r="4.5" cx="'+x(i).toFixed(1)+'" cy="'+(lip+7+Math.abs(data.values[i]||0)*deep).toFixed(1)+'"/>'
    }
    body+='<path class="vault-rail" d="M'+(left-9)+' '+lip+'H'+(right+9)+'"/><path class="vault-notch" d="'+data.ticks.map(([at,major])=>'M'+(left+at/n*(right-left)).toFixed(1)+' '+(lip+niche+8)+'v'+(major?9:5)).join('')+'"/>'
    const i=Math.max(0,selected),balance=data.balance[i],equity=data.equity[i]
    // Stacks: balance and equity from one zero. The part equity lacks is drawn as an outline.
    const column=(kindOf,cx,from,to)=>rect(kindOf,cx-wide/2,Math.min(y(from),y(to)),wide,Math.abs(y(from)-y(to)),5)
    let lines=''
    for(let k=1;k<20;k++){
      const level=data.maximum*k/20
      for(const [cx,value] of [[one,balance],[two,Math.max(balance,equity)]])if(level<value-range*.004)lines+='M'+(cx-wide/2)+' '+y(level).toFixed(1)+'h'+wide
    }
    body+=column('vault-bar stone',one,0,balance)+column('vault-bar ink',two,0,Math.min(equity,Math.max(balance,0)))
    if(equity>balance)body+=column('vault-bar gain',two,Math.max(balance,0),equity)
    if(equity<balance)body+=column('vault-ghost',two,Math.max(equity,0),balance)
    body+='<path class="vault-seam" d="'+lines+'"/>'
    if(data.minimum<0)body+='<path class="vault-zero" d="M'+(one-wide*.7)+' '+zero.toFixed(1)+'H'+(two+wide*.7)+'"/>'
    body+='<path class="vault-cord" d="M'+(one-wide/2-12)+' '+y(balance).toFixed(1)+'H'+(two+wide/2+12)+'"/>'
    if(selected>=0){
      body+=pillar(selected,x(selected)-Math.max(step*.5,3),Math.max(step,6),' now')
      body+='<path class="vault-plumb" d="M'+x(selected).toFixed(1)+' '+lip+'V'+(lip+niche+2)+'"/><circle class="vault-knob" r="8" cx="'+x(selected).toFixed(1)+'" cy="'+lip+'"/>'
    }
    svg.innerHTML=body
    const name=(node,cx,from,to)=>{
      const a=Math.min(y(from),y(to)),b=Math.max(y(from),y(to)),high=b-a>64
      node.classList.toggle('above',!high)
      put(node,cx,high?(a+b)/2:a-8)
    }
    name(targets.balance,one,0,balance)
    name(targets.equity,two,0,Math.min(equity,Math.max(balance,0)))
    put(targets.gap,two,Math.min(y(balance),y(equity))-(Math.abs(y(0)-y(Math.min(equity,balance)))>64?4:50))
    for(const node of targets.marks){
      const at=data.marks.get(node)
      if(at==null)put(node,0,0,false)
      else put(node,Math.max(64,Math.min(w-64,x(at))),lip+niche+30)
    }
    host.parentElement.style.setProperty('--lead','30px')
    put(targets.from,left-8,lip+niche+19)
    put(targets.to,right+8,lip+niche+19)
    if(hovered>=0)put(targets.tag,x(hovered),(data.values[hovered]||0)<0?lip+9+Math.abs(data.values[hovered])*deep:lip-4-Math.abs(data.values[hovered]||0)*deep)
    else put(targets.tag,0,0,false)
    arrange(targets.pins(),host.getBoundingClientRect().top+h-(small?Math.min(292,h*.345)+2:104))
  }
  const index=event=>{
    const box=host.getBoundingClientRect()
    return Math.max(0,Math.min(area.n-1,Math.floor((event.clientX-box.left-area.left)/(area.right-area.left)*area.n)))
  }
  const inside=event=>{
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    return area&&x>=area.left-12&&x<=area.right+12&&y>=area.lip-34&&y<=area.lip+area.niche+34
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
    hover(-1)
    handlers.select(index(event))
  }
  host.onpointermove=event=>{
    if(host.hasPointerCapture(event.pointerId)){if(area)handlers.select(index(event));return}
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    hover(inside(event)?index(event):-1)
  }
  host.onpointerleave=()=>hover(-1)
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;layout()},
    point(i){if(i!==selected){selected=i;layout()}},
    clear(){hover(-1)},
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerleave=null
      svg.innerHTML=''
    }
  }
}
