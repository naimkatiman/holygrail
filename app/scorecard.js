import { cardInfo,cardLabel } from './card-data.js'

// The same deep green panel and inks as the result on screen.
const paper='#0b3127',ink='#f4f8f5',soft='#a5bdb2',hair='#2c5548',brand='#86dcb3',cost='#ffc857',loss='#ffab9a'

// All coordinates refer to the exported 1440 by 960 PNG. CSS scales a
// single canvas, so the review and the file contain identical pixels.
export function drawCard(canvas,info) {
  const c=canvas.getContext('2d')
  c.fillStyle=paper
  c.fillRect(0,0,1440,960)
  function text(s,x,y,size,color=ink,weight=400,width=750,align='left'){
    c.fillStyle=color
    c.textAlign=align
    c.textBaseline='middle'
    c.font=weight+' '+size+'px "Segoe UI", system-ui, sans-serif'
    c.fillText(String(s),x,y,width)
  }
  function block(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  // The mark is drawn here, so the file needs no image request.
  c.fillStyle='#0d5c46'
  c.beginPath()
  c.roundRect(68,60,80,80,10)
  c.fill()
  c.beginPath()
  c.moveTo(88,80);c.lineTo(128,80);c.lineTo(122,99)
  c.bezierCurveTo(118,114,98,114,94,99);c.closePath()
  c.moveTo(108,110);c.lineTo(108,120)
  c.moveTo(96,122);c.lineTo(120,122)
  c.lineWidth=4.8;c.lineCap=c.lineJoin='round';c.strokeStyle='#fff';c.stroke()
  text('HolyGrail',172,100,48,ink,600,270)
  block(414,72,2,56,'#4a7365')
  text(info.tool,440,100,42,soft,400,450)
  c.fillStyle=info.sample?'#f1e2c8':'#dcebe3'
  c.beginPath()
  c.roundRect(1032,66,340,68,8)
  c.fill()
  text(info.sample?'Synthetic data':'Local data',1202,99,38,info.sample?'#6a400a':'#084433',600,310,'center')
  block(68,184,1304,2,hair)
  text(info.title,68,262,46,'#cbdbd3',400,1300)
  text(info.value,60,390,150,info.negative?loss:brand,600,1300)
  // One bar on a true zero: the counted part of the total.
  const fraction=info.total?info.part/info.total:0
  text(info.gauge,68,530,38,'#cbdbd3',400,800)
  text(info.total?info.part+' / '+info.total:'–',1372,530,44,ink,600,440,'right')
  block(68,566,1304,18,hair)
  if(fraction)block(68,566,Math.max(3,1304*fraction),18,info.tool==='CopyRisk'?cost:brand)
  block(68,656,1304,2,hair)
  info.details.forEach(([k,v],i)=>{
    const x=68+446*i
    if(i)block(x-32,690,2,116,hair)
    text(k,x,710,38,soft,400,390)
    text(v,x,777,56,ink,600,390)
  })
  block(68,840,1304,2,hair)
  text(info.foot,68,893,36,soft,400,1006)
  text('Research only',1372,893,36,ink,600,270,'right')
  canvas.setAttribute('aria-label',cardLabel(info))
}

export function connectCard(panel,ctx,result) {
  const canvas=panel.querySelector('#evidence-image')
  const controls=panel.querySelectorAll('button[data-card-mode]')
  function display(counts){
    const info=cardInfo(ctx.view,ctx.data.demo,result,counts)
    drawCard(canvas,info)
    controls.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cardMode===(counts?'counts':'full'))))
    panel.querySelector('.card-coverage').textContent=info.foot
    panel.querySelector('#png-info').textContent=(counts?'Counts only. ':'Results as shown. ')+'No symbols or orders.'
    windowBox.scrollTo(0,0)
  }
  const windowBox=panel.querySelector('#card-window')
  const size=panel.querySelector('#inspect-image')
  function zoom(x=.25,y=.25) {
    const large=windowBox.classList.toggle('large')
    size.textContent=large?'Fit image':'Enlarge'
    size.setAttribute('aria-pressed',String(large))
    windowBox.tabIndex=large?0:-1
    windowBox.scrollTo(large?canvas.clientWidth*x-windowBox.clientWidth/2:0,
      large?canvas.clientHeight*y-windowBox.clientHeight/2:0)
    if(large)windowBox.focus({preventScroll:true})
    else size.focus({preventScroll:true})
  }
  size.onclick=()=>zoom()
  canvas.onclick=e=>zoom(e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight)
  controls.forEach(b=>b.onclick=()=>display(b.dataset.cardMode==='counts'))
  display(!ctx.data.demo)
}
