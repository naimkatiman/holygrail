import { scrubber } from './scrub.js'
import { levels } from '../lib/levels.js'
import { crossings, exitAt, placeOf, leanFor } from './signals-shape.js'

// What both the model and the flat chart hand to the kit's scrubber: p runs
// from the first scored exit (0) to the last (1), one stop per exit. A press
// silences the live text so only the settled reading is spoken.
export function scrubbing(handlers,count,hover,anchor){
  const pick=p=>{const i=exitAt(p,count());if(i&&i!==handlers.current())handlers.select(i)}
  return {
    label:'Scored exits, oldest to latest',steps:count,position:()=>placeOf(handlers.current(),count()),
    start(p){handlers.quiet(true);pick(p)},move:pick,end(p){pick(p);handlers.quiet(false)},tap(p){handlers.quiet(true);pick(p);handlers.quiet(false)},
    hover:(p,event)=>hover(p,event),read:handlers.read,anchor
  }
}

// Same proportions as the porcelain stand, so Lite reads like the model.
const SHARE={rise:6.4,gap:.5,lane:2.1,below:.36},TALL={rise:9.6,gap:.62,lane:3.6,below:.42}
const f=v=>v.toFixed(1)
const signed=v=>(v>0?'+':v<0?'−':'')+Math.abs(+v.toPrecision(6))+'R'
const plain=v=>(v<0?'−':'')+Math.abs(+v.toPrecision(6))+'R'

// Flat drawing of the same picture for Lite, for browsers without WebGL and
// after a lost context: the ridge after costs, the amber cost band, the trade
// lane with its own zero, the selected exit and its path, numbered levels.
export function signalChart(host,targets,handlers){
  const svg=host.querySelector('svg')
  let data=null,selected=0,area=null,room=null,lit=null
  const put=(node,x,y,show=true)=>{
    if(!node)return
    node.style.visibility=show?'':'hidden'
    if(show)node.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  const rect=(kind,x,y,w,h,r=0)=>!(w>0&&h>0)?'':'<rect class="'+kind+'" x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" rx="'+f(Math.max(0,Math.min(r,w/2,h/2)))+'"/>'
  const text=(kind,x,y,body,anchor='end')=>'<text class="'+kind+'" x="'+f(x)+'" y="'+f(y)+'" text-anchor="'+anchor+'">'+body+'</text>'
  // measure: read the page's room again (resize, new data); a selection reuses it.
  function layout(measure=true){
    if(!data)return
    if(measure||!room){
      const w=host.clientWidth,h=host.clientHeight
      if(w<2||h<2){room=null;return}
      // No handle rides the flat drawing, so its right side only needs the lane's levels.
      const inset=handlers.inset({width:w,height:h},w<700,false)
      // A phone keeps 34 px: the last exit's tag leans left on a stem 24 px from its right end and stays off the screen edge.
      room={w,h,inset:{...inset,right:Math.min(inset.right,w<700?34:64)}}
    }
    const {w,h,inset}=room,compact=w<700,k=compact?TALL:SHARE
    const left=inset.left+(compact?34:48),right=w-inset.right,top=inset.top,bottom=h-inset.bottom-22
    if(right-left<20||bottom-top<40){svg.innerHTML='';return}
    const unit=(bottom-top)/(k.rise+k.gap+k.lane),n=data.n
    const ridgeLow=top+k.rise*unit,laneTop=ridgeLow+k.gap*unit,laneLow=laneTop+k.lane*unit
    const span=(data.top-data.bottom)||1,s=(ridgeLow-top)/span,zero=ridgeLow+data.bottom*s
    const sl=(laneLow-laneTop)/((data.laneHi-data.laneLo)||1),laneZero=laneTop+data.laneHi*sl
    const x=i=>left+(n?i/n:0)*(right-left),y=v=>zero-v*s,ly=v=>laneZero-v*sl
    area={left,right,top,bottom,zero,laneZero,x,y,ly,n}
    let body=rect('sp-wall',left-6,top-4,right-left+12,ridgeLow-top+4,10)
    for(const v of levels(data.bottom,data.top,5))body+='<path class="sp-level'+(v===0?' zero':'')+'" d="M'+f(left-6)+' '+f(y(v))+'H'+f(right+6)+'"/>'+text('sp-axis',left-12,y(v)+4,plain(v))
    // Ridge: after costs, split at zero, then the cost band and its lip.
    if(n){
      let up='',down=''
      for(const [xa,ya,xb,yb] of crossings(Array.from(data.net,v=>v*s),i=>x(i))){
        const piece='M'+f(xa)+' '+f(zero)+'L'+f(xa)+' '+f(zero-ya)+'L'+f(xb)+' '+f(zero-yb)+'L'+f(xb)+' '+f(zero)+'Z'
        if(ya+yb>=0)up+=piece;else down+=piece
      }
      body+='<path class="sp-net'+(data.draw?' fall':'')+'" d="'+up+'"/><path class="sp-net loss" d="'+down+'"/>'
      if(!data.draw){
        let band='M'+f(x(0))+' '+f(y(data.net[0])),lip='M'+f(x(0))+' '+f(y(data.gross[0])),seam=band
        for(let i=1;i<=n;i++){band+='L'+f(x(i))+' '+f(y(data.net[i]));seam+='L'+f(x(i))+' '+f(y(data.net[i]))}
        for(let i=n;i>=0;i--)band+='L'+f(x(i))+' '+f(y(data.gross[i]))
        for(let i=1;i<=n;i++)lip+='L'+f(x(i))+' '+f(y(data.gross[i]))
        body+='<path class="sp-band" d="'+band+'Z"/><path class="sp-seam" d="'+seam+'"/><path class="sp-lip" d="'+lip+'"/>'
      }
    }
    // Lane: one mark per exit on its own zero, losses hanging under it.
    body+=rect('sp-lane',left-6,laneTop-6,right-left+12,laneLow-laneTop+12,8)
    if(!compact)for(const v of levels(data.laneLo,data.laneHi,3))body+=text('sp-axis',right+12,ly(v)+4,signed(v),'start')
    const pitch=n?(right-left)/n:0,full=Math.max(.8,Math.min(pitch*.32,4))
    for(let i=0;i<n;i++){
      if(i===selected-1)continue
      const v=data.trade[i],a=ly(v),half=data.kind[i]==='time'?Math.max(.6,full*.5):full
      body+=rect('sp-mark '+(v>=0?'gain':'loss')+(lit&&data.kind[i]!==lit?' dim':''),x(i+1)-half,Math.min(a,laneZero),half*2,Math.max(1,Math.abs(a-laneZero)),Math.min(half,1.5))
    }
    body+='<path class="sp-zero" d="M'+f(left-6)+' '+f(laneZero)+'H'+f(right+6)+'"/>'
    // The selected exit: a cursor band, its mark, its cost and its path.
    if(selected&&n&&!handlers.veiled?.()){
      const cx=x(selected),wide=Math.max(pitch,6),v=data.trade[selected-1],g=data.tradeGross[selected-1],hx=Math.max(pitch*.42,3.5)*(data.kind[selected-1]==='time'?.6:1)
      body+=rect('sp-cursor',cx-wide/2,y(Math.max(0,data.gross[selected],data.net[selected]))-10,wide,Math.max(0,ridgeLow-y(Math.max(0,data.gross[selected],data.net[selected]))+10),3)
      const stop=data.stop[selected-1],target=data.target[selected-1]
      if(Number.isFinite(stop)&&Number.isFinite(target)){
        const a=ly(Math.min(data.laneHi,Math.max(stop,target))),b=ly(Math.max(data.laneLo,Math.min(stop,target)))
        // The ruler stands right of the bar, or left of it at the lane's right end.
        const at=cx+hx+8>right+4?cx-hx-8:cx+hx
        body+=rect('sp-rod',at+3,a,2,b-a,1)+rect('sp-notch stop',at,ly(Math.max(data.laneLo,stop))-1.5,8,3,1.5)+
          rect('sp-notch target',at,ly(Math.min(data.laneHi,target))-1.5,8,3,1.5)+rect('sp-notch entry',at,laneZero-1.5,8,3,1.5)
      }
      const a=ly(v)
      body+=rect('sp-mark now '+(v>=0?'gain':'loss'),cx-hx,Math.min(a,laneZero),hx*2,Math.max(1.5,Math.abs(a-laneZero)),2)
      if(Math.abs(g-v)>1e-4)body+=rect('sp-cap',cx-hx,Math.min(ly(g),a),hx*2,Math.abs(ly(g)-a),1)
      body+=rect('sp-tab',cx-hx,ridgeLow+2,hx*2,4,2)
    }
    svg.innerHTML=body
    // Readouts: the selected tag over the ridge, the exit groups under the lane.
    const at=i=>Math.max(left,Math.min(right,x(i)))
    // The tag's foot stays below the headline, and it leans away from the ends and the cost handle.
    const foot=[at(selected),selected?y(Math.max(0,data.gross[selected],data.net[selected]))-8:0]
    if(selected&&n){
      const small=handlers.small(compact),place=leanFor(n>1?(selected-1)/(n-1):.5,foot,null,small,w,(a,b)=>handlers.roof(small,a,b),left-4)
      handlers.lean(place)
      foot[1]=Math.max(place.top,foot[1])
    }
    put(targets.tag,foot[0],foot[1],Boolean(selected&&n))
    const half=handlers.half()+8
    put(targets.kinds,Math.max(half,Math.min(w-half,(left+right)/2)),laneLow+6,n>0)
    put(targets.laneName,left-12,laneZero,n>0&&!compact)
  }
  const scrub=scrubber(host,{...scrubbing(handlers,()=>data?.n||0,(p,event)=>handlers.hover(p,event),()=>area&&selected?[area.x(selected),area.y(Math.max(0,data.gross[selected],data.net[selected]))-8]:null),
    relay:targets.relay,span:()=>area&&area.n?[area.x(1),area.laneZero,area.x(area.n),area.laneZero]:[0,0,host.clientWidth,0]})
  const watch=new ResizeObserver(()=>layout())
  watch.observe(host)
  handlers.flat?.(true)
  return {
    set(next){const fresh=!data||next.n!==data.n||next.draw!==data.draw;data=next;if(selected>next.n)selected=next.n;layout(fresh)},
    point(i){if(i!==selected){selected=i;layout(false)}scrub.sync()},
    synced(){scrub.sync()},
    reveal(){layout(false)},
    focus(key){if(key!==lit){lit=key;layout(false)}},
    relabel(){layout()},
    destroy(){
      watch.disconnect()
      scrub.destroy()
      svg.innerHTML=''
      handlers.flat?.(false)
    }
  }
}
