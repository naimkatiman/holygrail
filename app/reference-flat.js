import { moved } from './stage-kit.js'
import { labelLayer } from './reference-labels.js'
import { calendar } from './reference-parts.js'

// Space the floating result and the control bar claim, measured from the page
// so the model and the flat chart always clear them.
export function frameOf(host,targets,size,compact){
  const base=host.getBoundingClientRect(),result=targets.result.getBoundingClientRect(),bar=targets.bar.getBoundingClientRect()
  const top=Math.max(120,result.bottom-base.top)+(compact?64:56),bottom=Math.max(60,base.top+size.height-bar.top)+58
  return compact?{top,bottom,left:8,right:8}:{top,bottom,left:Math.max(236,size.width*.172),right:Math.max(40,size.width*.035)}
}

// Slot centres and widths along a length. Slots near the focus open up like a
// lens, so the selected window is wide enough to see and to touch.
export function lens(slots,focus,swell,reach,start,length,centre,pitch){
  let sum=0
  for(let t=0;t<slots;t++){const far=(t-focus)/reach;pitch[t]=1+(swell-1)*Math.exp(-far*far);sum+=pitch[t]}
  let x=start
  for(let t=0;t<slots;t++){const w=pitch[t]/sum*length;centre[t]=x+w/2;pitch[t]=w;x+=w}
  return sum
}

// Flat chart for Lite, for browsers without WebGL and after a lost context.
// Same slots, same scale, same limit, same chips, same selection.
export function flatChart(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN},labels=labelLayer(host,targets)
  const centre=new Float32Array(120),pitch=new Float32Array(120)
  let data=null,selected=-1,hovered=-1,area=null,held=false,from=null
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||!data)return
    const compact=w<700,inset=frameOf(host,targets,{width:w,height:h},compact)
    const post=compact?26:58,lip=compact?62:58,gutter=compact?42:44
    const left=inset.left+post,right=w-inset.right-(compact?4:14),top=inset.top,bottom=h-inset.bottom
    const crest=Math.max(.06,Math.max(...data.values)/data.level),steps=data.steps,slots=data.values.length+steps
    const rise=(bottom-top-lip-gutter)/(1+crest),zero=top+crest*rise,floor=zero+rise+gutter
    lens(slots,selected+steps,compact?4.2:1.9,compact?1.7:1.4,left,right-left,centre,pitch)
    area={left,right,top,bottom,zero,rise,floor,slots,compact,sum:0}
    area.sum=pitch.subarray(0,slots).reduce((a,b)=>a+b,0)
    const on=data.limit<=data.level+1e-12,limitY=zero+Math.min(data.limit,data.level)/data.level*rise
    let body='<rect class="fx-body" x="'+(inset.left)+'" y="'+zero+'" width="'+(right+12-inset.left)+'" height="'+(bottom-zero)+'" rx="10"/>'
      +'<rect class="fx-niche" x="'+(left-4)+'" y="'+(zero+4)+'" width="'+(right-left+8)+'" height="'+(floor-zero-4)+'" rx="5"/>'
    if(on)body+='<rect class="fx-under" x="'+(left-4)+'" y="'+limitY+'" width="'+(right-left+8)+'" height="'+(floor-limitY)+'"/>'
    data.values.forEach((v,i)=>{
      const t=i+steps,tall=Math.max(1.5,Math.abs(v)/data.level*rise),wide=pitch[t]*.78,x=centre[t]-wide/2
      const kind=(v>=0?'gain':'loss')+(i===selected?' now':'')+(i===hovered?' over':'')
      body+='<rect class="fx-col '+kind+'" x="'+x+'" width="'+wide+'" y="'+(v>=0?zero-tall:zero)+'" height="'+tall+'" rx="'+Math.min(3,wide*.2)+'"/>'
      if(on&&v<0&&zero+tall>limitY)body+='<rect class="fx-col deep" x="'+x+'" width="'+wide+'" y="'+limitY+'" height="'+(zero+tall-limitY)+'" rx="'+Math.min(3,wide*.2)+'"/>'
    })
    const s=selected>=0?data.values[selected]:null
    if(s!==null){
      const t=selected+steps,tall=Math.max(1.5,Math.abs(s)/data.level*rise),wide=pitch[t]*.78
      body+='<rect class="fx-ring" x="'+(centre[t]-wide/2-1.5)+'" width="'+(wide+3)+'" y="'+((s>=0?zero-tall:zero)-1.5)+'" height="'+(tall+3)+'" rx="'+Math.min(4,wide*.25)+'"/>'
    }
    body+='<rect class="fx-plate" x="'+inset.left+'" y="'+(zero-3)+'" width="'+(right+12-inset.left)+'" height="6" rx="3"/>'
    // Limit: a sheet across the niche with its handle on a rail in the post.
    const railX=inset.left+post/2
    body+='<path class="fx-rail" d="M'+railX+' '+(zero+10)+'V'+(zero+rise+4)+'"/>'
    for(let k=1;k*data.tick<=data.level+1e-9;k++)body+='<path class="fx-notch" d="M'+(railX+7)+' '+(zero+k*data.tick/data.level*rise)+'h7"/>'
    if(on)body+='<path class="fx-cord" d="M'+(left-4)+' '+limitY+'H'+(right+4)+'"/>'
    body+='<rect class="fx-grip'+(held?' held':'')+'" x="'+(railX-13)+'" y="'+((on?limitY:zero+rise)-7)+'" width="26" height="14" rx="7"/>'
    // Lip: dates and the reference rate with the entry-to-exit bracket.
    const dateY=floor+17,chanTop=floor+27,chanLow=bottom-9,span=data.high-data.low
    const rateY=rate=>chanLow-(chanLow-chanTop)*(span>0?(rate-data.low)/span:.5)
    for(const mark of calendar(data.dates,compact)){
      const x=centre[mark.slot],end=mark.end
      body+='<path class="fx-notch" d="M'+x+' '+(floor+1)+'v5"/><text class="fx-date'+(end?' end':'')+'" x="'+Math.min(right+2,Math.max(left,x))+'" y="'+dateY+'" text-anchor="'+(end?'end':'middle')+'">'+mark.text+'</text>'
    }
    let line=''
    for(let t=0;t<slots;t++)line+=(t?'L':'M')+centre[t].toFixed(1)+' '+rateY(data.rates[t]).toFixed(1)
    body+='<path class="fx-track" d="M'+left+' '+(chanTop-4)+'H'+right+'M'+left+' '+(chanLow+4)+'H'+right+'"/><path class="fx-rate" d="'+line+'"/>'
    let bracket=null
    if(s!==null){
      let leg=''
      for(let t=selected;t<=selected+steps;t++)leg+=(t>selected?'L':'M')+centre[t].toFixed(1)+' '+rateY(data.rates[t]).toFixed(1)
      const a=centre[selected],b=centre[selected+steps]
      body+='<path class="fx-leg '+(s>=0?'gain':'loss')+'" d="'+leg+'"/><path class="fx-clamp" d="M'+a+' '+(chanTop-5)+'V'+(chanLow+5)+'H'+b+'V'+(chanTop-5)+'"/>'
      bracket=[(a+b)/2,chanLow+5]
    }
    svg.innerHTML=body
    const bar=i=>{
      const v=data.values[i]
      if(v===undefined)return null
      const tall=Math.abs(v)/data.level*rise
      return {x:centre[i+steps],tip:v>=0?zero-tall:zero+tall,root:zero,gain:v>=0}
    }
    labels.place({width:w,height:h,compact,bar,knob:[railX,on?limitY:zero+rise],post:zero,gutter:zero+rise+7,bracket,selected,hovered,indices:data.indices,top:compact?inset.top-58:74,bottom:h-inset.bottom+52})
  }
  const index=event=>{
    const x=event.clientX-host.getBoundingClientRect().left,steps=data.steps
    for(let t=steps;t<area.slots;t++)if(Math.abs(x-centre[t])<=pitch[t]/2)return t-steps
    return x<area.left?0:data.values.length-1
  }
  const inside=event=>{
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    return area&&x>=area.left-6&&x<=area.right+6&&y>=area.top-30&&y<=area.bottom+6
  }
  function hover(i){
    if(i===hovered)return
    hovered=i
    host.style.cursor=i<0?'':'pointer'
    layout()
    handlers.preview(i<0?null:i)
  }
  host.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0||!inside(event))return
    try{host.setPointerCapture(event.pointerId)}catch{}
    hover(-1)
    const i=index(event)
    from={slot:i,x:event.clientX,step:(area.right-area.left)/(area.slots+(area.compact?10.4:2.2))}
    handlers.select(i)
  }
  host.onpointermove=event=>{
    if(host.hasPointerCapture(event.pointerId)){
      if(area&&from)handlers.select(Math.max(0,Math.min(data.values.length-1,Math.round(from.slot+(event.clientX-from.x)/from.step))))
      return
    }
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    hover(inside(event)?index(event):-1)
  }
  host.onpointerup=host.onpointercancel=()=>{from=null}
  host.onpointerleave=()=>hover(-1)
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;layout()},
    point(i){if(i!==selected){selected=i;layout()}},
    limit(value){data.limit=value;layout()},
    grip(on){held=on;layout()},
    reach(clientY){return area?(clientY-host.getBoundingClientRect().top-area.zero)/area.rise:0},
    clear(){hover(-1)},
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerleave=host.onpointerup=host.onpointercancel=null
      host.style.cursor=''
      svg.innerHTML=''
    }
  }
}
