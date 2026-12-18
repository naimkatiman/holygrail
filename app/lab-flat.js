import { moved } from './stage-kit.js'
import { phone } from './clay-world.js'
import { shore } from './lab-relief.js'

// Keep labels apart: a label that would cover an earlier one steps away from
// it, upwards unless it hangs below its point.
export function arrange(host,targets){
  const boxes=[]
  for(const node of [targets.tag,targets.level,...targets.marks,targets.now,targets.hover]){
    node.style.setProperty('--stack','0px')
    if(node.style.visibility==='hidden'||!node.offsetWidth)continue
    const box=node.getBoundingClientRect(),below=node.classList.contains('below')
    let shift=0
    for(const other of boxes){
      if(box.left<other.right+4&&box.right>other.left-4&&box.top+shift<other.bottom+4&&box.bottom+shift>other.top-4)shift=below?other.bottom-box.top+6:other.top-box.bottom-6
    }
    if(shift)node.style.setProperty('--stack',shift+'px')
    boxes.push({left:box.left,right:box.right,top:box.top+shift,bottom:box.bottom+shift})
  }
}

// Flat board for Lite, for browsers without WebGL and after a lost context:
// one tile per scenario, the same colours, the same contour, the same probe.
export function flatBoard(host,targets,handlers){
  const svg=host.querySelector('svg'),seen={x:NaN,y:NaN}
  let data=null,selected=-1,hovered=-1,area=null
  const put=(node,px,py,show=true)=>{
    node.style.visibility=show?'':'hidden'
    node.style.transform='translate('+Math.round(px)+'px,'+Math.round(py)+'px)'
  }
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||!data)return
    const {field}=data,{cols,rows}=field,small=phone({width:w})
    const left=small?18:Math.max(56,w*.07),right=w-(small?64:Math.max(250,w*.16))
    const top=(small?Math.min(204,h*.245):Math.max(214,h*.235))+(small?52:40),bottom=h-(small?Math.min(262,h*.31)+54:Math.max(132,h*.15)+62)
    const cw=(right-left)/cols,ch=(bottom-top)/rows,gap=Math.min(5,cw*.07)
    area={left,top,cw,ch,cols,rows}
    const cx=u=>left+(u+.5)*cw,cy=v=>top+(v+.5)*ch
    const level=Math.max(1e-9,field.high,-field.low)
    let body='<rect class="lab-plate" x="'+(left-10)+'" y="'+(top-10)+'" width="'+(right-left+20)+'" height="'+(bottom-top+20)+'" rx="18"/>'
    field.value.forEach((value,k)=>{
      const i=k%cols,j=Math.floor(k/cols),kind=!field.known[k]?'none':value<0?'loss':'gain'
      body+='<rect class="lab-tile '+kind+(k===hovered?' over':'')+'" x="'+(left+i*cw+gap/2)+'" y="'+(top+j*ch+gap/2)+'" width="'+(cw-gap)+'" height="'+(ch-gap)+'" rx="'+Math.min(9,cw*.16)+'" fill-opacity="'+(field.known[k]?(.3+.7*Math.abs(value)/level).toFixed(3):1)+'"/>'
    })
    const line=shore(field,4).map(([u0,v0,u1,v1])=>'M'+cx(u0).toFixed(1)+' '+cy(v0).toFixed(1)+'L'+cx(u1).toFixed(1)+' '+cy(v1).toFixed(1)).join('')
    if(line)body+='<path class="lab-shore-case" d="'+line+'"/><path class="lab-shore" d="'+line+'"/>'
    if(data.live)body+='<circle class="lab-live-ring" cx="'+cx(data.live.u)+'" cy="'+cy(data.live.v)+'" r="'+Math.min(11,cw*.2)+'"/>'
    if(selected>=0){
      const i=selected%cols,j=Math.floor(selected/cols)
      body+='<rect class="lab-chosen" x="'+(left+i*cw+gap/2-2)+'" y="'+(top+j*ch+gap/2-2)+'" width="'+(cw-gap+4)+'" height="'+(ch-gap+4)+'" rx="'+Math.min(11,cw*.18)+'"/>'
    }
    data.columns.forEach((n,i)=>{body+='<text class="lab-axis" text-anchor="middle" x="'+cx(i)+'" y="'+(bottom+32)+'">'+n+(i===cols-1?' '+data.unit:'')+'</text>'})
    data.delays.forEach((n,j)=>{body+='<text class="lab-axis" x="'+(right+20)+'" y="'+(cy(j)+5)+'">'+n+(j===rows-1?' '+data.wait:'')+'</text>'})
    svg.innerHTML=body
    const spot=(node,k,show)=>put(node,cx(k%cols),top+Math.floor(k/cols)*ch+gap/2,show)
    if(selected>=0)spot(targets.tag,selected,true)
    else put(targets.tag,0,0,false)
    if(hovered>=0&&hovered!==selected)spot(targets.hover,hovered,true)
    else put(targets.hover,0,0,false)
    for(const mark of targets.marks)spot(mark,+mark.dataset.jump,+mark.dataset.jump!==selected)
    if(data.live)put(targets.now,cx(data.live.u),cy(data.live.v)-Math.min(11,cw*.2))
    else put(targets.now,0,0,false)
    if(small)put(targets.level,right-40,top-14)
    else put(targets.level,right+10,top-18)
    arrange(host,targets)
  }
  const index=event=>{
    const box=host.getBoundingClientRect()
    const i=Math.max(0,Math.min(area.cols-1,Math.floor((event.clientX-box.left-area.left)/area.cw)))
    const j=Math.max(0,Math.min(area.rows-1,Math.floor((event.clientY-box.top-area.top)/area.ch)))
    return j*area.cols+i
  }
  const inside=event=>{
    const box=host.getBoundingClientRect(),px=event.clientX-box.left,py=event.clientY-box.top
    return area&&px>=area.left-6&&px<=area.left+area.cw*area.cols+6&&py>=area.top-6&&py<=area.top+area.ch*area.rows+6
  }
  function hover(i){
    if(i===hovered)return
    hovered=i
    layout()
    handlers.preview(i<0?null:i)
  }
  host.onpointerdown=event=>{
    if(!event.isPrimary||event.button>0||!inside(event)||event.pointerType==='touch')return
    try{host.setPointerCapture(event.pointerId)}catch{}
    hover(-1)
    handlers.select(index(event))
  }
  host.onpointermove=event=>{
    if(host.hasPointerCapture(event.pointerId)){if(area)handlers.select(index(event));return}
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    hover(inside(event)?index(event):-1)
  }
  // A finger selects on a tap, so a vertical swipe still scrolls the page.
  host.onclick=event=>{if(inside(event)&&index(event)!==selected){hover(-1);handlers.select(index(event))}}
  host.onpointerleave=()=>hover(-1)
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;layout()},
    point(i){if(i!==selected){selected=i;layout()}},
    clear(){hover(-1)},
    destroy(){
      watch.disconnect()
      host.onpointerdown=host.onpointermove=host.onpointerleave=host.onclick=null
      svg.innerHTML=''
    }
  }
}
