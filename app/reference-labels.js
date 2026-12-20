// Floating chips for the exposure model. Each chip names one thing in the
// scene: it sits beside its target, stays clear of the other chips and of the
// frame, and a leader joins the two. The model and the flat chart both call
// place() with the same description of where things are, in host pixels.
const GAP=14,EDGE=8

// Measures a chip only when its text changed.
function sizer(targets){
  const seen=new Map()
  return node=>{
    const known=seen.get(node)
    if(known&&known.stamp===targets.stamp)return known
    const next={stamp:targets.stamp,w:node.offsetWidth,h:node.offsetHeight}
    seen.set(node,next)
    return next
  }
}

export function labelLayer(host,targets){
  const size=sizer(targets),placed=[],dots=[],shown=new Map()
  let frame=null,frameStamp=-1,button=null
  function show(node,on){
    if(shown.get(node)===on)return
    shown.set(node,on)
    node.style.visibility=on?'':'hidden'
  }
  function put(node,x,y){
    node.style.transform='translate('+Math.round(x*2)/2+'px,'+Math.round(y*2)/2+'px)'
  }
  const hits=(a,x,y,w,h)=>x<a.x+a.w+6&&x+w+6>a.x&&y<a.y+a.h+5&&y+h+5>a.y
  // Slides a chip sideways to the nearest free place, then away from its
  // target when the row is full.
  function settle(x,y,w,h,geo){
    const away=-1
    const low=EDGE,high=geo.width-EDGE-w
    const clamp=v=>Math.max(low,Math.min(high,v))
    x=clamp(x)
    for(let turn=0;turn<4;turn++){
      const blockers=placed.filter(a=>hits(a,x,y,w,h))
      if(!blockers.length)return [x,y]
      let best=null
      for(const a of placed){
        if(y>=a.y+a.h+5||y+h+5<=a.y)continue
        for(const candidate of [a.x-w-8,a.x+a.w+8]){
          if(candidate<low||candidate>high||placed.some(b=>hits(b,candidate,y,w,h)))continue
          if(best===null||Math.abs(candidate-x)<Math.abs(best-x))best=candidate
        }
      }
      if(best!==null&&Math.abs(best-x)<w*1.2)return [best,y]
      y+=away*(h+6)
    }
    return [x,y]
  }
  // A leader runs from the target straight toward the chip row, then leans
  // over to the chip when the chip had to slide.
  function leader(tx,ty,box,dot=true){
    const {x,y,w,h}=box,r=Math.min(12,h/2)
    if(dot)dots.push(mark(tx,ty))
    if(tx<x-2&&ty>y&&ty<y+h)return 'M'+tx+' '+ty+'H'+x
    if(tx>x+w+2&&ty>y&&ty<y+h)return 'M'+tx+' '+ty+'H'+(x+w)
    const ax=Math.max(x+r,Math.min(x+w-r,tx)),below=ty>y+h/2,ay=below?y+h:y
    if(Math.abs(ay-ty)<3)return ''
    const bend=ax===tx?'':'V'+(ay+(below?1:-1)*Math.min(10,Math.abs(ty-ay)*.6))+'L'+ax+' '+ay
    return 'M'+tx+' '+ty+(bend||'V'+ay)
  }
  const mark=(x,y)=>'M'+(x-2.5)+' '+y+'a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0Z'
  function chip(node,geo,i,lines){
    const bar=geo.bar(i),{w,h}=size(node)
    if(!bar||!w){show(node,false);return null}
    const up=bar.gain,ty=bar.tip
    let x=bar.x-w/2,y=up?ty-GAP-h:Math.max(ty+(geo.compact?9:GAP),geo.gutter)
    if(up)y=Math.max(geo.top,y)
    ;[x,y]=settle(x,y,w,h,geo)
    const box={x,y,w,h}
    placed.push(box)
    put(node,x,y)
    show(node,true)
    lines.push(leader(bar.x,up?ty-3:ty+3,box))
    return box
  }
  function place(geo){
    if(frameStamp!==targets.stamp||!frame||frame.width!==geo.width||frame.height!==geo.height){
      const base=host.getBoundingClientRect(),line=targets.line.getBoundingClientRect(),figure=targets.figure.getBoundingClientRect()
      frame={width:geo.width,height:geo.height,x:line.right-base.left,y:(line.top+line.bottom)/2-base.top,left:figure.left-base.left,under:line.bottom-base.top}
      frameStamp=targets.stamp
      // The kit's explore button is furniture: chips keep clear of it.
      const explore=host.parentElement.querySelector('.stage-explore:not([hidden])')?.getBoundingClientRect()
      button=explore?.width?{x:explore.left-base.left,y:explore.top-base.top,w:explore.width,h:explore.height}:null
    }
    placed.length=dots.length=0
    if(button)placed.push(button)
    const lines=[]
    // The limit chip goes first: it is fixed to its handle.
    const knob=geo.knob
    if(knob){
      const {w,h}=size(targets.risk)
      let x,y
      if(geo.compact){x=Math.max(EDGE,Math.min(geo.width-EDGE-w,knob[0]-22));y=Math.max(geo.top,geo.post-GAP-h-6)}
      else{x=Math.max(EDGE,knob[0]-26-w);y=Math.max(geo.top,Math.min(geo.bottom-h,knob[1]-h/2))}
      const box={x,y,w,h}
      placed.push(box)
      put(targets.risk,x,y)
      show(targets.risk,true)
      put(targets.knob,knob[0]-22,knob[1]-22)
      show(targets.knob,true)
      lines.push(geo.compact?leader(knob[0],knob[1]-13,box,false):'M'+(x+w)+' '+knob[1]+'H'+(knob[0]-13))
    }else{show(targets.risk,false);show(targets.knob,false)}
    // The selected window, then latest, worst and best.
    const selected=geo.selected,marks=targets.marks.map((node,k)=>node.hidden?-1:geo.indices[k]),marked=marks.indexOf(selected)
    let chosen=null
    if(marked>=0)chosen=chip(targets.marks[marked],geo,selected,lines)
    else if(selected>=0)chosen=chip(targets.now,geo,selected,lines)
    if(marked>=0||selected<0)show(targets.now,false)
    for(const k of [2,0,1])if(k!==marked&&marks[k]>=0)chip(targets.marks[k],geo,marks[k],lines)
    if(geo.hovered>=0&&geo.hovered!==selected&&!marks.includes(geo.hovered))chip(targets.tag,geo,geo.hovered,lines)
    else show(targets.tag,false)
    // Entry and exit rates hang under the bracket on the lip, left of the
    // explore button. Where the row is too narrow for both they yield: the
    // headline's status line still speaks them.
    const rates=geo.bracket&&size(targets.rates)
    const ratesY=rates&&Math.min(geo.bottom-rates.h,geo.bracket[1]+GAP)
    const clear=rates&&button&&ratesY<button.y+button.h+5&&ratesY+rates.h+5>button.y?button.x-8:geo.width-EDGE
    if(rates&&clear-rates.w>=EDGE){
      const {w,h}=rates,[bx,by]=geo.bracket,y=ratesY
      const x=Math.max(EDGE,Math.min(clear-w,bx-w/2))
      put(targets.rates,x,y)
      show(targets.rates,true)
      lines.push(leader(bx,by+2,{x,y,w,h},false))
    }else show(targets.rates,false)
    // The headline is tied to the window it states.
    const bar=selected>=0?geo.bar(selected):null
    let tie=''
    if(bar&&chosen){
      const tx=bar.x,end=bar.gain?chosen.y-3:bar.root-5
      if(tx>frame.x+34)tie='M'+(frame.x+12)+' '+frame.y+'H'+(tx-10)+'q10 0 10 10V'+end
      else if(tx>frame.left+6)tie='M'+tx+' '+(frame.under+8)+'V'+end
      if(tie&&!bar.gain)dots.push(mark(tx,end))
    }
    targets.ties[0].setAttribute('d',lines.join(''))
    targets.ties[1].setAttribute('d',dots.join(''))
    targets.ties[2].setAttribute('d',tie)
  }
  return {place}
}
