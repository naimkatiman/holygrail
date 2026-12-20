import { levels, thin } from '../lib/levels.js'

// Numbered axes for a stage: labels that always face the camera, sit outside
// the data, never overlap one another and never go under 12 px. A value axis
// gets at least three round levels including zero; the other axis gets named
// ticks. Labels are measured once when their text changes; each frame only
// projects their anchors and moves them, so a drag never reads layout.
//
// spec: {
//   value: {min, max, at(v) -> [x,y,z], format(v) -> text, side: 'left'|'right', most, stop(v) -> [x,y,z]}
//   along: {ticks: [{at:[x,y,z], text}], side: 'below'|'above'}
// }
// value.stop is optional: the point where the data starts beside the axis. A
// label on the left of its anchor must end before it, one on the right must
// start after it, or the label is dropped rather than laid over the data.
// Ticks come in priority order: when two collide the earlier one stays.
const PAD=6

export function axisLayer(host){
  const layer=document.createElement('div')
  layer.className='stage-axis'
  layer.setAttribute('aria-hidden','true')
  host.append(layer)
  let items=[],spec=null
  const spot=[0,0]
  function label(text,zero){
    const node=document.createElement('span')
    node.textContent=text
    if(zero)node.className='zero'
    return node
  }
  return {
    set(next){
      spec=next
      const value=next.value,along=next.along
      const marks=value?levels(value.min,value.max,value.most||5):[]
      // Zero first, then the outer levels, then the rest: thinning keeps the most telling.
      const order=marks.map((v,i)=>({v,i})).sort((a,b)=>(a.v===0?-1:b.v===0?1:0)||((b.i===0||b.i===marks.length-1)-(a.i===0||a.i===marks.length-1)))
      items=[
        ...order.map(({v})=>({kind:'value',v,node:label(value.format?value.format(v):String(v),v===0)})),
        ...(along?.ticks||[]).map(t=>({kind:'along',tick:t,node:label(t.text,false)}))
      ]
      layer.replaceChildren(...items.map(item=>item.node))
      for(const item of items){item.w=item.node.offsetWidth;item.h=item.node.offsetHeight;item.shown=null}
    },
    // project(x,y,z,out) -> [px,py] in host pixels, or null behind the camera.
    place(project,width,height){
      if(!spec)return
      const boxes=items.map(item=>{
        // Set before the host was laid out: measure once, now.
        if(!item.w){item.w=item.node.offsetWidth;item.h=item.node.offsetHeight}
        if(!item.w)return null
        const at=item.kind==='value'?spec.value.at(item.v):item.tick.at
        const p=project(at[0],at[1],at[2],spot)
        if(!p)return null
        let x,y
        if(item.kind==='value'){
          const right=spec.value.side==='right'
          x=right?p[0]+PAD:p[0]-PAD-item.w
          y=p[1]-item.h/2
          const stop=spec.value.stop?.(item.v)
          const s=stop&&project(stop[0],stop[1],stop[2],[0,0])
          if(s&&(right?x<s[0]+2:x+item.w>s[0]-2))return null
        }else{
          x=p[0]-item.w/2
          y=spec.along.side==='above'?p[1]-PAD-item.h:p[1]+PAD
        }
        if(x<2||y<2||x+item.w>width-2||y+item.h>height-2)return null
        return {x,y,w:item.w,h:item.h}
      })
      const kept=new Set(thin(boxes,4))
      items.forEach((item,i)=>{
        const on=kept.has(i)
        if(on)item.node.style.transform='translate('+Math.round(boxes[i].x)+'px,'+Math.round(boxes[i].y)+'px)'
        if(item.shown!==on){item.node.style.visibility=on?'visible':'hidden';item.shown=on}
      })
    },
    release(){layer.remove();items=[];spec=null}
  }
}
