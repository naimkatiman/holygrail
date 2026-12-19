// Accessible without WebGL. The native time slider provides the keyboard
// and screen-reader equivalent of dragging on the chart.
export function referenceScene(host,values,select,limit){
  const svg=host.querySelector('svg'), cursor=host.querySelector('i')
  const left=46
  let selected=values.length-1,step=1
  const x=i=>left+(i+.5)*step
  function point(i){
    selected=i
    cursor.style.left=x(selected)+'px'
    host.querySelector('.fx-tag').style.left=Math.min(host.clientWidth-116,Math.max(0,x(selected)-58))+'px'
    for(const node of svg.querySelectorAll('rect')){
      const active=+node.dataset.index===selected
      node.setAttribute('opacity',active?'1':'.78')
      node.setAttribute('stroke',active?'white':'none')
    }
  }
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    step=(w-left-12)/values.length
    const level=Math.max(.001,Math.ceil(Math.max(...values.map(Math.abs))*500)/500)
    const zero=h/2+8,scale=(h/2-32)/level
    const limitY=zero+limit*scale
    const showLimit=level>=limit
    let grid=''
    for(const factor of [1,.5,0,-.5,-1]){
      const y=zero-factor*scale*level
      if(showLimit&&factor<0&&Math.abs(y-limitY)<14)continue
      grid+=`<path d="M${left} ${y}H${w-4}" stroke="${factor===0?'#9998b6':'#47465b'}" stroke-dasharray="${factor===0?'none':'3 5'}"/>
      <text x="${left-6}" y="${y+4}" text-anchor="end">${+(level*factor*100).toFixed(2)}%</text>`
    }
    values.forEach((v,i)=>{
      grid+=`<rect data-index="${i}" x="${left+(i+.1)*step}" width="${step*.8}" rx="1.5" y="${zero-Math.max(v,0)*scale}" height="${Math.max(1,Math.abs(v)*scale)}" fill="${v>=0?'#74f4cd':v<=-limit+1e-12?'#ff787f':'#ffc1bd'}"/>`
    })
    if(showLimit){
      const labelY=Math.max(zero+15,limitY)
      grid+=`<path d="M${left-5} ${labelY}L${left} ${limitY}H${w-4}" stroke="#ffaaa9" stroke-dasharray="5 4" fill="none"/>
        <text x="${left-7}" y="${labelY+4}" text-anchor="end" style="fill:#ffb1ae;font-weight:650">−${+(limit*100).toFixed(2)}%</text>`
    }
    svg.innerHTML=grid
    point(selected)
  }
  const inspect=e=>{
    const i=Math.floor((e.clientX-host.getBoundingClientRect().left-left)/step)
    const index=Math.min(values.length-1,Math.max(0,i))
    const bar=svg.querySelector('[data-index="'+index+'"]')
    if(!bar)return
    const bounds=bar.getBBox()
    return {index,x:x(index),y:bounds.y+(values[index]<0?bounds.height:0)}
  }
  const pick=e=>{
    const hit=inspect(e)
    if(hit)select(hit.index)
  }
  host.onpointerdown=e=>{
    if(e.isPrimary&&e.button===0){host.setPointerCapture(e.pointerId);pick(e)}
  }
  host.onpointermove=e=>{if(host.hasPointerCapture(e.pointerId))pick(e)}
  const resize=new ResizeObserver(layout)
  resize.observe(host)
  layout()
  return {point,inspect,destroy(){
    resize.disconnect()
    host.onpointerdown=host.onpointermove=null
    svg.replaceChildren()
  }}
}
