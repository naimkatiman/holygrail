import { moved } from './stage-kit.js'
import { phone } from './clay-world.js'

// Keeps marker chips apart when two snapshots sit next to each other. Chips
// first slide sideways, never past their own leader, then one that still
// covers another moves down a row while there is room above the limit.
export function arrange(nodes,limit){
  const items=nodes.map(node=>{
    node.style.setProperty('--stack','0px')
    node.style.setProperty('--shift','0px')
    const box=node.getBoundingClientRect()
    return {node,left:box.left,right:box.right,top:box.top,bottom:box.bottom,dx:0,dy:0,cap:Math.max(0,(box.right-box.left)/2-14)}
  })
  const line=[...items].sort((a,b)=>a.left+a.right-b.left-b.right),wide=document.documentElement.clientWidth
  for(let pass=0;pass<4;pass++)for(let k=1;k<line.length;k++){
    const a=line[k-1],b=line[k],need=a.right+a.dx+6-b.left-b.dx
    if(need<=0)continue
    a.dx=Math.max(-a.cap,Math.min(0,6-a.left),a.dx-need/2)
    b.dx=Math.min(b.cap,Math.max(0,wide-6-b.right),b.dx+need/2)
  }
  const placed=[]
  for(const item of items){
    for(const other of placed){
      if(item.left+item.dx<other.right+other.dx+6&&item.right+item.dx>other.left+other.dx-6&&item.top+item.dy<other.bottom+other.dy+2&&item.bottom+item.dy>other.top+other.dy-2)item.dy=other.bottom+other.dy-item.top+5
    }
    if(item.dy&&item.bottom+item.dy>limit)item.dy=0
    if(item.dy)item.node.style.setProperty('--stack',item.dy+'px')
    if(item.dx)item.node.style.setProperty('--shift',Math.round(item.dx)+'px')
    placed.push(item)
  }
}

// Flat drawing for Lite, for signed accounts, for browsers without WebGL and
// after a lost context. Same zero, same scale rule, same colours, same selection.
export function flatVault(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN}
  let data=null,selected=-1,hovered=-1,area=null,lit=null,jog=null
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
    body+=column('vault-pile stone',one,0,balance)+column('vault-pile ink',two,0,Math.min(equity,Math.max(balance,0)))
    if(equity>balance)body+=column('vault-pile gain',two,Math.max(balance,0),equity)
    if(equity<balance)body+=column('vault-ghost',two,Math.max(equity,0),balance)
    body+='<path class="vault-seam" d="'+lines+'"/>'
    area={left,right,lip,niche,n,one,two,wide,zero,scale,top:y(Math.max(balance,equity,0)),tops:[balance,Math.max(balance,equity)]}
    // The bar under the pointer, lit, with its level on the shared scale.
    if(lit&&lit.bar*data.maximum/20>=area.tops[lit.pile])lit=null
    if(lit)body+=column('vault-lit',lit.pile?two:one,lit.bar*data.maximum/20,Math.min((lit.bar+1)*data.maximum/20,area.tops[lit.pile]))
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
    if(lit)put(targets.tag,lit.pile?two+wide/2:one-wide/2,y((lit.bar+.5)*data.maximum/20))
    else if(hovered>=0)put(targets.tag,x(hovered),(data.values[hovered]||0)<0?lip+9+Math.abs(data.values[hovered])*deep:lip-4-Math.abs(data.values[hovered]||0)*deep)
    else put(targets.tag,0,0,false)
    arrange(targets.pins(),targets.limit())
  }
  const index=event=>{
    const box=host.getBoundingClientRect()
    return Math.max(0,Math.min(area.n-1,Math.floor((event.clientX-box.left-area.left)/(area.right-area.left)*area.n)))
  }
  const inside=event=>{
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    return area&&x>=area.left-12&&x<=area.right+12&&y>=area.lip-34&&y<=area.lip+area.niche+34
  }
  // A stack answers too: the bar under the pointer, or nothing to read between the stacks.
  const probe=event=>{
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    if(!area||y>area.lip||y<area.top-4||x<area.one-area.wide/2||x>area.two+area.wide/2)return null
    const pile=Math.abs(x-area.one)<=area.wide/2?0:Math.abs(x-area.two)<=area.wide/2?1:-1,value=(area.zero-y)/area.scale
    if(pile<0||data.minimum<0||value<0||value>area.tops[pile])return {pile:-1,bar:-1}
    return {pile,bar:Math.min(19,Math.floor(value/(data.maximum/20)))}
  }
  function hover(i){
    if(i===hovered)return
    hovered=i
    layout()
    handlers.preview(i<0?null:i)
  }
  function read(next){
    if(!next||next.pile<0)next=null
    if(lit?.pile===next?.pile&&lit?.bar===next?.bar)return
    lit=next
    layout()
    handlers.gauge(lit?Math.min((lit.bar+1)*data.maximum/20,area.tops[lit.pile]):null,lit?.pile)
  }
  host.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0||!area)return
    const relief=inside(event),stack=relief?null:probe(event)
    jog=null
    if(!relief&&!stack){read(null);return}
    try{host.setPointerCapture(event.pointerId)}catch{}
    hover(-1)
    if(relief){read(null);handlers.select(index(event));return}
    // A sideways drag on the stacks steps through the snapshots at the pace of the relief.
    jog={x:event.clientX,from:selected,pace:Math.max(1.5,(area.right-area.left)/area.n)}
    if(event.pointerType!=='mouse')read(stack)
  }
  host.onpointermove=event=>{
    if(host.hasPointerCapture(event.pointerId)){
      if(!area)return
      if(!jog){handlers.select(index(event));return}
      const i=Math.max(0,Math.min(area.n-1,jog.from+Math.round((event.clientX-jog.x)/jog.pace)))
      if(i!==selected){read(null);handlers.select(i)}
      return
    }
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    const relief=inside(event)
    hover(relief?index(event):-1)
    read(relief?null:probe(event))
  }
  host.onpointerup=host.onpointercancel=()=>{jog=null}
  host.onpointerleave=()=>{hover(-1);read(null)}
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;layout()},
    point(i){if(i!==selected){selected=i;layout()}},
    clear(){hover(-1);read(null)},
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerleave=host.onpointerup=host.onpointercancel=null
      svg.innerHTML=''
    }
  }
}
