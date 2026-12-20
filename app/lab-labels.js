// Labels on the cost map: the numbered ticks of both axes and their names,
// the result levels on the wall, the marker's own values on each axis, the
// break-even line, the two sides of it, the costs in use and the hovered
// point. The model and the flat board both describe where things are in host
// pixels and call place() once per drawn frame. Text is measured with canvas
// metrics when it changes, so a frame writes positions and never reads layout.
// Every label is pointer-transparent: a press on one reaches the map below.
const EDGE=4,GAP=4

export function mapLabels(host){
  const doc=host.ownerDocument
  const layer=doc.createElement('div')
  layer.className='lab-labels'
  layer.setAttribute('aria-hidden','true')
  const ink=doc.createElementNS('http://www.w3.org/2000/svg','svg')
  ink.setAttribute('class','lab-leads')
  const stroke=name=>{const p=doc.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('class',name);ink.append(p);return p}
  // Tick marks and dimension lines are drawn in screen pixels, so they stay
  // straight, upright and crisp at any camera.
  const marks=stroke('lab-marks'),lead=stroke('lab-lead'),room=stroke('lab-room'),past=stroke('lab-room lab-past')
  layer.append(ink)
  host.append(layer)
  const pen=doc.createElement('canvas').getContext('2d')
  const face=getComputedStyle(host).fontFamily||'system-ui,sans-serif'
  // Type per kind: [weight, size px, horizontal padding, height].
  // A wide map takes a size up so its labels keep their weight beside it.
  const small={tick:[620,13,3,16],name:[620,13,4,16],level:[620,12,4,16],chip:[680,13,8,22],side:[640,13,9,24],line:[680,13,9,24],ghost:[640,12,7,20],hover:[650,13,9,24],span:[680,13,8,22]}
  const large={tick:[600,14,4,18],name:[620,14,5,18],level:[620,13,4,18],chip:[680,15,10,26],side:[640,15,11,28],line:[680,15,11,28],ghost:[640,13,8,22],hover:[650,15,11,28],span:[680,14,9,24]}
  let kinds=small
  const items=new Map()
  let lastPath='',lastMarks='',lastRoom='',lastPast=''
  function item(key,kind){
    let it=items.get(key)
    if(it&&it.kind===kind)return it
    if(it)it.node.remove()
    const node=doc.createElement('span')
    node.className='lab-l lab-l-'+kind
    node.style.visibility='hidden'
    layer.append(node)
    it={node,kind,text:null,html:null,w:0,h:kinds[kind][3],shown:false,x:NaN,y:NaN,used:false}
    items.set(key,it)
    return it
  }
  function measure(it,text){
    const [weight,size,pad]=kinds[it.kind]
    pen.font=weight+' '+size+'px '+face
    // Borders and the side tags' arrow are part of the box the label claims.
    it.w=Math.ceil(pen.measureText(text).width)+pad*2+2+(it.kind==='side'?14:0)
    it.node.style.width=it.w+'px'
  }
  function show(it,on){
    if(it.shown===on)return
    it.shown=on
    it.node.style.visibility=on?'visible':'hidden'
  }
  function put(it,x,y){
    const px=Math.round(x),py=Math.round(y)
    if(px===it.x&&py===it.y)return
    it.x=px;it.y=py
    it.node.style.transform='translate('+px+'px,'+py+'px)'
  }
  const hits=(a,b)=>a.x<b.x+b.w+GAP&&a.x+a.w+GAP>b.x&&a.y<b.y+b.h+GAP&&a.y+a.h+GAP>b.y
  // spec.labels: [{key, kind, text, tone, at:[x,y], align:'center'|'left'|'right', valign:'top'|'middle'|'bottom',
  //   tries:[[dx,dy],...], keep:true (clamp inside instead of dropping), lead:[x,y]}] in priority order.
  // spec.avoid: [{x,y,w,h,soft}] boxes no label may cover (the headline, the bar, the explore button);
  //   a soft one (the pin) only keeps off the labels that may move or drop.
  function place(spec){
    const width=spec.width,height=spec.height,placed=[...(spec.avoid||[])]
    const want=width>=700&&height>=500?large:small
    if(want!==kinds){
      kinds=want
      layer.classList.toggle('lab-big',want===large)
      for(const it of items.values()){it.text=null;it.h=kinds[it.kind][3]}
    }
    for(const it of items.values())it.used=false
    let path=''
    for(const l of spec.labels){
      const it=item(l.key,l.kind)
      it.used=true
      const text=String(l.text)
      if(it.text!==text){it.text=text;it.node.textContent=text;measure(it,text)}
      const tone=l.tone||''
      if(it.node.dataset.tone!==tone){if(tone)it.node.dataset.tone=tone;else delete it.node.dataset.tone}
      if(!l.at||!Number.isFinite(l.at[0])||!Number.isFinite(l.at[1])){show(it,false);continue}
      const w=it.w,h=it.h
      const base=[l.align==='left'?l.at[0]:l.align==='right'?l.at[0]-w:l.at[0]-w/2,l.valign==='top'?l.at[1]:l.valign==='bottom'?l.at[1]-h:l.at[1]-h/2]
      let box=null
      for(const [dx,dy] of [[0,0],...(l.tries||[])]){
        let x=base[0]+dx,y=base[1]+dy
        if(l.keep){x=Math.max(EDGE,Math.min(width-EDGE-w,x));y=Math.max(EDGE,Math.min(height-EDGE-h,y))}
        const b={x,y,w,h}
        if(x<EDGE||y<EDGE||x+w>width-EDGE||y+h>height-EDGE)continue
        // A soft box (the pin) gives way to the labels that must stay: the marker chips.
        if(placed.some(p=>hits(b,p)&&!(p.soft&&l.keep)))continue
        box=b
        break
      }
      if(!box){show(it,false);continue}
      placed.push(box)
      put(it,box.x,box.y)
      show(it,true)
      if(l.lead){
        const [tx,ty]=l.lead,cx=Math.max(box.x+6,Math.min(box.x+w-6,tx)),cy=ty<box.y?box.y:ty>box.y+h?box.y+h:null
        if(cy!==null&&Math.abs(cy-ty)>3)path+='M'+tx.toFixed(1)+' '+ty.toFixed(1)+'L'+cx.toFixed(1)+' '+cy.toFixed(1)
      }
    }
    for(const it of items.values())if(!it.used)show(it,false)
    if(path!==lastPath){lastPath=path;lead.setAttribute('d',path)}
    const m=spec.marks||''
    if(m!==lastMarks){lastMarks=m;marks.setAttribute('d',m)}
    // A dimension line with an end stop at each end, from the marker to break-even.
    let gain='',loss=''
    for(const s of spec.spans||[]){
      const [ax,ay]=s.a,[bx,by]=s.b,len=Math.hypot(bx-ax,by-ay)
      if(!(len>6))continue
      const nx=-(by-ay)/len*5,ny=(bx-ax)/len*5
      const d='M'+f(ax)+' '+f(ay)+'L'+f(bx)+' '+f(by)+'M'+f(bx+nx)+' '+f(by+ny)+'L'+f(bx-nx)+' '+f(by-ny)+'M'+f(ax+nx)+' '+f(ay+ny)+'L'+f(ax-nx)+' '+f(ay-ny)
      if(s.tone==='loss')loss+=d;else gain+=d
    }
    if(gain!==lastRoom){lastRoom=gain;room.setAttribute('d',gain)}
    if(loss!==lastPast){lastPast=loss;past.setAttribute('d',loss)}
  }
  const f=n=>n.toFixed(1)
  return {
    place,
    // The host size changed: positions are rewritten on the next place().
    reset(){for(const it of items.values()){it.x=it.y=NaN}},
    release(){layer.remove();for(const it of items.values())it.node.remove();items.clear()},
    // The map is back after a lost graphics context: labels fill in on the next place().
    attach(){if(!layer.isConnected)host.append(layer)}
  }
}

// Every label of the map in priority order, from the map's state and a
// projection. at(u,v,where) returns host px for a grid point: 'top' on the
// surface, 'pin' at the marker's head, 'front', 'back', 'left' and 'right'
// just outside that edge of the map. d holds the texts and positions:
//   {cols, rows, columns, delays, names:[cost, delay], mark:{u,v,cost,delay},
//    exit:{u,v,edge,gain:'before'|'after'}|null, everywhere:'gain'|'loss'|null,
//    hover:{u,v,text,tone}|null, ghost:{u,v}|null, compact}
export function mapSpec(d,at,{width,height,avoid=[]}){
  // A phone, upright or on its side, gets the compact set: its bar states the delay.
  const labels=[],compact=width<700||height<500
  const nudge=(p,dx,dy)=>p?[p[0]+dx,p[1]+dy]:null
  // A phone names each axis once, short, and its marker chip is the highlighted
  // tick: the unit is in the axis name, as for every other tick on it.
  const names=compact&&d.short?d.short:d.names
  labels.push({key:'mark-cost',kind:'chip',text:compact&&d.mark.tick?d.mark.tick:d.mark.cost,at:nudge(at(d.mark.u,0,'front'),0,7),valign:'top',keep:true})
  // A phone states the delay in the bar's stepper beside the map, so its axis
  // carries no second copy of the same number.
  if(!compact)labels.push({key:'mark-delay',kind:'chip',text:d.mark.delay,at:nudge(at(0,d.mark.v,'right'),7,0),align:'left',keep:true})
  // On a phone the delay name sits over the right-hand ticks, pulled in from the
  // screen edge, and is placed before the side tags so they step aside for it.
  if(compact)labels.push({key:'name-delay',kind:'name',text:names[1],at:nudge(at(0,d.rows-1,'right'),4,-12),align:'left',valign:'bottom',keep:true,tries:[[0,-10],[0,8]]})
  // The room left before break-even, on the line drawn from the marker to it.
  const spans=[]
  for(const [key,s] of [['span-cost',d.spans?.cost],['span-delay',d.spans?.delay]]){
    if(!s)continue
    const a=key==='span-cost'?at(s.a,d.mark.v,'top'):at(d.mark.u,s.a,'top'),b=key==='span-cost'?at(s.b,d.mark.v,'top'):at(d.mark.u,s.b,'top')
    if(!a||!b)continue
    // The line rides a little above the surface, clear of the marker's own row line.
    const lift=key==='span-cost'?[0,-12]:[12,0],p=nudge(a,...lift),q=nudge(b,...lift)
    spans.push({a:p,b:q,tone:s.tone})
    const mid=[(p[0]+q[0])/2,(p[1]+q[1])/2]
    if(key==='span-cost')labels.push({key,kind:'span',text:s.text,tone:s.tone,at:nudge(mid,0,-6),valign:'bottom',tries:[[0,40],[-40,0],[40,0],[0,-26],[-80,0],[80,0],[0,66],[-60,40],[60,40]]})
    else labels.push({key,kind:'span',text:s.text,tone:s.tone,at:nudge(mid,8,0),align:'left',tries:[[-16,0],[0,-26],[0,26]]})
  }
  // The break-even line is named where it leaves the map; each side of it is
  // named on its own ground, the dry side and the side under water.
  const gainTag={key:'gain',kind:'side',text:'makes money',tone:'gain'},lossTag={key:'loss',kind:'side',text:'loses money',tone:'loss'}
  const inside=[[0,0],[0,26],[-30,0],[30,0],[0,52],[-30,26],[30,26]]
  if(d.exit){
    const e=d.exit,p=at(e.u,e.v,e.edge)
    if(e.edge==='back'||e.edge==='front'){
      const out=e.edge==='back'?-1:1,base=nudge(p,0,out*8),valign=out<0?'bottom':'top'
      labels.push({key:'line',kind:'line',text:'break-even',at:base,valign,lead:p,tries:[[0,out*24],[0,-out*44]]})
      const before=e.gain==='before'?gainTag:lossTag,after=e.gain==='before'?lossTag:gainTag
      const v=e.edge==='back'?(d.rows-1)*.84:(d.rows-1)*.16,flip=out<0?1:-1
      labels.push({...before,at:at(e.u*.48,v,'top'),tries:inside.map(([x,y])=>[x,y*flip])})
      labels.push({...after,at:at(e.u+(d.cols-1-e.u)*.52,v,'top'),tries:inside.map(([x,y])=>[x,y*flip])})
    }else{
      const out=e.edge==='left'?-1:1,align=out<0?'right':'left',base=nudge(p,out*8,0)
      labels.push({key:'line',kind:'line',text:'break-even',at:base,align,lead:p})
      const below=e.gain==='before'?gainTag:lossTag,above=e.gain==='before'?lossTag:gainTag
      const u=e.edge==='left'?(d.cols-1)*.3:(d.cols-1)*.7
      labels.push({...above,at:at(u,e.v+(d.rows-1-e.v)*.5,'top'),tries:inside})
      labels.push({...below,at:at(u,e.v*.5,'top'),tries:inside})
    }
  }else if(d.everywhere){
    const tag=d.everywhere==='gain'?gainTag:lossTag
    labels.push({...tag,text:tag.text+' everywhere',at:nudge(at((d.cols-1)/2,d.rows-1,'back'),0,-8),valign:'bottom'})
  }
  if(d.hover)labels.push({key:'hover',kind:'hover',text:d.hover.text,tone:d.hover.tone,at:nudge(at(d.hover.u,d.hover.v,'top'),0,-14),valign:'bottom',tries:[[0,48],[60,-10],[-60,-10]]})
  if(d.ghost)labels.push({key:'ghost',kind:'ghost',text:'in use',at:nudge(at(d.ghost.u,d.ghost.v,'top'),12,-8),align:'left',tries:[[-24,-8],[0,22],[-24,22]]})
  // Axis names, then the numbered ticks: both ends first. A tick with a
  // number gets a full mark, the steps between a short one.
  const front=at((d.cols-1)/2,0,'front'),right=at(0,d.rows-1,'right')
  // The cost name sits clear of the marker chip's full height, so the chip
  // passing under it never pushes the name away from its ticks.
  labels.push({key:'name-cost',kind:'name',text:names[0],at:nudge(front,0,compact?34:38),valign:'top',keep:true,tries:[[-70,0],[70,0],[0,20],[0,-48]]})
  if(!compact)labels.push({key:'name-delay',kind:'name',text:d.names[1],at:nudge(right,10,-26),align:'left',valign:'bottom',tries:[[0,-12]]})
  const tick=(key,text,p,align,valign)=>labels.push({key,kind:'tick',text,at:p,align,valign})
  const left=at(0,0,'front'),last=at(d.cols-1,0,'front')
  const room=left&&last?Math.abs(last[0]-left[0]):width
  const every=tickEvery(d.cols,room+30,compact?56:34)
  const order=(n,k)=>[0,n-1,...Array.from({length:n},(_,i)=>i).filter(i=>i>0&&i<n-1&&i%k===0)]
  let marks=''
  const mark=(p,dx,dy)=>{if(p)marks+='M'+p[0].toFixed(1)+' '+p[1].toFixed(1)+'l'+dx+' '+dy}
  for(let i=0;i<d.cols;i++)mark(at(i,0,'front'),0,i%every?3:6)
  for(const i of order(d.cols,every))tick('c'+i,d.columns[i],nudge(at(i,0,'front'),0,compact?9:11),'center','top')
  const low=at(0,0,'right'),high=at(0,d.rows-1,'right')
  const tall=low&&high?Math.abs(low[1]-high[1]):200
  const step=tickEvery(d.rows,tall+20,compact?Math.max(52,(tall+20)/3.5):22)
  for(let j=0;j<d.rows;j++)mark(at(0,j,'right'),j%step?3:6,0)
  for(const j of order(d.rows,step))tick('r'+j,d.delays[j],nudge(at(0,j,'right'),10,0),'left','middle')
  // Result levels in R up the front wall's left edge, where height is drawn.
  // A phone keeps two: zero, which is the waterline, and the far end of the scale.
  const lv=d.levels||[],ends=lv.length>2&&compact?lv.filter(l=>l.value===0||l===(lv.at(-1).value>0?lv.at(-1):lv[0])):lv
  for(const l of ends){
    const p=at(l.value,0,'level')
    if(!p)continue
    labels.push({key:'level'+l.value,kind:'level',text:l.text,at:nudge(p,5,-1),align:'left',valign:'bottom'})
  }
  return {labels,width,height,avoid,marks,spans}
}

// Up to four round result levels in R inside [low, high], zero always among
// them: the numbers up the wall that make the height a scale.
export function levelsOf(low,high,format){
  const span=Math.max(0,high)-Math.min(0,low)
  if(!(span>0))return [{value:0,text:format(0)}]
  const base=[.01,.02,.025,.05,.1,.2,.25,.5,1,2,5,10,20,50,100].find(b=>span/b<=3.2)||100
  const out=[]
  for(let k=Math.ceil(Math.min(0,low)/base-1e-9);k*base<=Math.max(0,high)+1e-9;k++)out.push({value:+(k*base).toFixed(6),text:format(+(k*base).toFixed(6))})
  return out
}

// Which numbered ticks a narrow map keeps: both ends and evenly spaced ones
// between, so 0 to 12 bps reads 0, 4, 8, 12 on a phone and every step wide.
export function tickEvery(count,room,each){
  const fit=Math.max(2,Math.floor(room/each))
  if(fit>=count)return 1
  for(let k=2;k<count;k++)if((count-1)%k===0&&(count-1)/k+1<=fit)return k
  return count-1
}
