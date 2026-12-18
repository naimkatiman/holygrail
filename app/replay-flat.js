import { moved } from './stage-kit.js'
import { phone } from './clay-world.js'

// Keeps the level tags apart. Each tag keeps a leader back to its own level.
export function settle(pills,reach) {
  const rows=[]
  for(const node of pills){
    if(node.hidden||node.style.visibility==='hidden')continue
    const box=node.getBoundingClientRect()
    if(!box.height)continue
    const old=Number(node.dataset.stack||0)
    rows.push({node,top:box.top-old,size:box.height,old})
  }
  rows.sort((a,b)=>a.top-b.top)
  const groups=[]
  for(const row of rows){
    let group={rows:[row],top:row.top,size:row.size}
    while(groups.length&&groups.at(-1).top+groups.at(-1).size+5>group.top){
      const above=groups.pop(),all=[...above.rows,...group.rows],size=above.size+5+group.size
      let run=0,sum=0
      for(const item of all){sum+=item.top-run;run+=item.size+5}
      group={rows:all,top:sum/all.length,size}
    }
    groups.push(group)
  }
  for(const group of groups){
    let run=0
    for(const row of group.rows){
      const shift=Math.round(group.top+run-row.top)
      run+=row.size+5
      if(shift===row.old&&row.node.dataset.reach===String(reach))continue
      row.node.dataset.stack=String(shift)
      row.node.dataset.reach=String(reach)
      row.node.style.setProperty('--stack',shift+'px')
      row.node.style.setProperty('--lead',Math.hypot(reach,shift).toFixed(1)+'px')
      row.node.style.setProperty('--tilt',Math.atan2(shift,reach).toFixed(3)+'rad')
    }
  }
}

// Flat desk for Lite, for browsers without WebGL, after a lost context and
// for print. Same scale, same colours, same gestures.
export function flatDesk(host,targets,handlers) {
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN}
  const levels=[targets.target,targets.last,targets.entry,targets.stop]
  let model=null,area=null,hovered=-1,picked=-1,held=null,over=''
  const put=(node,x,y,show=true)=>{
    node.style.visibility=show?'':'hidden'
    node.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  function draw(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||!model)return
    const small=phone({width:w}),{points,min,max,plan}=model,n=points.length
    // Outer case, then the well the candles sit in. The left rim holds the scale.
    const left=small?8:Math.max(30,w*.03),right=w-(small?8:Math.max(170,w*.125))
    const top=small?Math.min(152,h*.182)+4:Math.max(186,h*.205),bottom=h-(small?Math.min(262,h*.312)+10:Math.max(112,h*.122)+14)
    const wellLeft=left+(small?52:66),wellRight=right-10,wellTop=top+10,wellBottom=bottom-34,future=small?112:52
    const pitch=Math.min(44,(wellRight-wellLeft-future-10)/Math.max(n,8)),edge=wellRight-future,half=Math.max(1.5,Math.min(14,pitch*.35))
    const X=i=>edge-(n-i-.5)*pitch,span=(wellBottom-wellTop-40)/(max-min),Y=v=>wellBottom-20-(v-min)*span
    const shelf=v=>Math.max(wellTop+7,Math.min(wellBottom-7,Y(v)))
    area={left:wellLeft,right:wellRight,top:wellTop,bottom:wellBottom,pitch,edge,n,span,shelf}
    let body='<defs><linearGradient id="rp-well" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#dfe4ed"/><stop offset=".16" stop-color="#eef1f6"/><stop offset="1" stop-color="#f4f6f9"/></linearGradient></defs>'+
      '<rect class="rp-board" x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'" rx="14"/>'+
      '<rect class="rp-well" x="'+wellLeft+'" y="'+wellTop+'" width="'+(wellRight-wellLeft)+'" height="'+(wellBottom-wellTop)+'" rx="8"/>'
    if(points[hovered>=0?hovered:picked])body+='<rect class="rp-column" x="'+(X(hovered>=0?hovered:picked)-pitch/2)+'" y="'+(wellTop+4)+'" width="'+pitch+'" height="'+(wellBottom-wellTop-8)+'" rx="3"/>'
    for(const tick of model.ticks)body+='<path class="rp-groove" d="M'+(wellLeft+6)+' '+Y(tick.v)+'H'+(wellRight-6)+'"/>'
    points.forEach((p,i)=>{
      const up=p.c>=p.o,kind=(up?'up':'down')+(i===hovered||i===picked?' on':''),high=Y(Math.max(p.o,p.c)),tall=Math.max(2,Math.abs(Y(p.o)-Y(p.c))),cap=Math.min(3,tall/2)
      body+='<rect class="rp-wick '+kind+'" x="'+(X(i)-1)+'" width="2" y="'+Y(p.h)+'" height="'+Math.max(2,Y(p.l)-Y(p.h))+'" rx="1"/>'+
        '<rect class="rp-body '+kind+'" x="'+(X(i)-half)+'" width="'+half*2+'" y="'+high+'" height="'+tall+'" rx="'+Math.min(3,half*.6)+'"/>'+
        '<rect class="rp-band" x="'+(X(i)-half)+'" width="'+half*2+'" y="'+(up?high:high+tall-cap)+'" height="'+cap+'" rx="1"/>'
    })
    const a=hovered>=0?hovered:picked
    if(points[a])body+='<rect class="rp-inlay" x="'+(X(a)-Math.max(5,pitch*.42))+'" y="'+(wellBottom+3)+'" width="'+Math.max(10,pitch*.84)+'" height="5" rx="2.5"/>'
    if(plan)for(const kind of ['target','stop'])body+='<rect class="rp-glass '+kind+(over===kind||held?.kind===kind?' on':'')+'" x="'+(wellLeft+2)+'" width="'+(wellRight-wellLeft-4)+'" y="'+(shelf(plan[kind])-6)+'" height="12" rx="6"/><path class="rp-rail '+kind+'" d="M'+(wellLeft+2)+' '+shelf(plan[kind])+'H'+(wellRight-2)+'"/>'
    if(model.entry!=null){
      body+='<path class="rp-cord" d="M'+(wellLeft+4)+' '+shelf(model.entry)+'H'+(wellRight-2)+'"/>'
      if(points[model.filled])body+='<circle class="rp-stud" cx="'+X(model.filled)+'" cy="'+shelf(model.entry)+'" r="4.5"/>'
      const a=shelf(model.entry),b=shelf(model.last.c)
      if(model.open)body+='<rect class="rp-gauge'+(model.open.net<0?' down':'')+'" x="'+(wellRight-12)+'" width="8" y="'+Math.min(a,b)+'" height="'+Math.max(3,Math.abs(a-b))+'" rx="3"/>'
    }
    body+='<path class="rp-now" d="M'+(X(n-1)+half)+' '+Y(model.last.c)+'H'+(wellRight-2)+'"/>'
    svg.innerHTML=body
    targets.ticks.forEach((node,k)=>{const tick=model.ticks[k];put(node,wellLeft-8,tick?Y(tick.v):0,Boolean(tick))})
    targets.times.forEach((node,k)=>{const mark=model.times[k];put(node,mark?X(mark.i):0,bottom-16,Boolean(mark))})
    const side=small?wellRight-2:right+2
    put(targets.stop,side,plan?shelf(plan.stop):0,Boolean(plan))
    put(targets.target,side,plan?shelf(plan.target):0,Boolean(plan))
    put(targets.entry,side,model.entry==null?0:shelf(model.entry),model.entry!=null)
    put(targets.last,side,Y(model.last.c))
    put(targets.tag,points[a]?X(a):0,points[a]?Y(points[a].h)-2:0,Boolean(points[a]))
    settle(levels,16)
  }
  const spot=event=>{
    const box=host.getBoundingClientRect()
    return [event.clientX-box.left,event.clientY-box.top]
  }
  const column=x=>Math.max(0,Math.min(area.n-1,Math.floor((x-(area.edge-area.n*area.pitch))/area.pitch)))
  // A level first, then the candle column under the pointer.
  function find(event){
    if(!area)return null
    const [x,y]=spot(event)
    if(x<area.left||x>area.right||y<area.top||y>area.bottom)return null
    if(model.plan&&!model.plan.locked)for(const kind of ['stop','target'])if(Math.abs(y-area.shelf(model.plan[kind]))<=9)return kind
    return column(x)
  }
  function hover(hit){
    const next=typeof hit==='number'?hit:-1,name=typeof hit==='string'?hit:''
    host.style.cursor=name?'ns-resize':''
    if(next===hovered&&name===over)return
    hovered=next
    over=name
    draw()
    handlers.tag(hovered>=0?hovered:picked,false)
  }
  host.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0)return
    const hit=find(event)
    if(hit===null){if(picked>=0){picked=-1;draw();handlers.tag(-1,true)}return}
    try{host.setPointerCapture(event.pointerId)}catch{}
    hovered=-1
    if(typeof hit==='string'){
      held={kind:hit,y:spot(event)[1],from:model.plan[hit],span:area.span}
      handlers.grab(hit)
    }else{picked=hit===picked?-1:hit;handlers.tag(picked,true)}
    draw()
  }
  host.onpointermove=event=>{
    if(host.hasPointerCapture(event.pointerId)){
      if(held)handlers.level(held.kind,held.from-(spot(event)[1]-held.y)/held.span)
      else if(area){const i=column(spot(event)[0]);if(i!==picked){picked=i;draw();handlers.tag(i,true)}}
      return
    }
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    hover(find(event))
  }
  host.onpointerup=host.onpointercancel=()=>{
    if(!held)return
    held=null
    handlers.drop()
    draw()
  }
  host.onpointerleave=()=>hover(null)
  const watch=new ResizeObserver(draw)
  watch.observe(host)
  return {
    set(next){model=next;if(!next.live)hovered=-1;draw()},
    pick(i){picked=i;draw()},
    span:()=>area?.span||1,
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=host.onpointerleave=null
      host.style.cursor=''
      svg.innerHTML=''
    }
  }
}
