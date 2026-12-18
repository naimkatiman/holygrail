import { cardInfo,cardLabel } from './card-data.js'

const pale='#effff7',mint='#91f0cb',gold='#ffd492',muted='#c0dcd4'

// All coordinates refer to the exported 1440 by 960 PNG. CSS scales a
// single canvas, so the review and the file contain identical pixels.
export function drawCard(canvas,info) {
  const c=canvas.getContext('2d')
  const background=c.createLinearGradient(0,0,1410,960)
  background.addColorStop(0,'#123e38')
  background.addColorStop(.8,'#082624')
  background.addColorStop(1,'#102e30')
  c.fillStyle=background
  c.fillRect(0,0,1440,960)
  const glow=c.createRadialGradient(1130,280,25,1130,280,465)
  glow.addColorStop(0,'#54bd993d')
  glow.addColorStop(1,'#54bd9900')
  c.fillStyle=glow
  c.fillRect(630,0,810,790)
  function text(s,x,y,size,color=pale,weight=520,width=750,align='left'){
    c.fillStyle=color
    c.textAlign=align
    c.textBaseline='middle'
    c.font=weight+' '+size+'px "Segoe UI", system-ui, sans-serif'
    c.fillText(String(s),x,y,width)
  }
  function line(x,y,x2,y2,color,w=2){
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x2,y2)
    c.lineWidth=w
    c.strokeStyle=color
    c.stroke()
  }
  // A geometric cup keeps the mark local, even when working offline.
  c.fillStyle='#b6f5b5'
  c.beginPath()
  c.roundRect(68,56,86,86,23)
  c.fill()
  c.beginPath()
  c.moveTo(85,79);c.lineTo(137,79);c.lineTo(123,106)
  c.lineTo(99,106);c.closePath()
  c.fillStyle='#143c32';c.fill()
  line(111,105,111,119,'#143c32',8)
  line(93,119,129,119,'#143c32',7)
  line(91,85,106,97,'#b6f5b5',5)
  line(104,97,129,79,'#b6f5b5',5)
  text('HolyGrail',180,99,53,pale,700,265)
  text('/',457,100,48,'#72b7a3',400)
  text(info.tool,500,101,47,muted,600,405)
  c.fillStyle=info.sample?'#4e3a1e':'#214a43'
  c.beginPath()
  c.roundRect(1000,59,374,80,40)
  c.fill()
  text(info.sample?'Synthetic data':'Local data',1187,98,40,info.sample?gold:mint,650,326,'center')
  line(68,188,1372,188,'#588a7e',2)
  text(info.title,69,309,54,muted,550,790)
  text(info.value,60,454,148,info.negative?'#ffae91':mint,720,800)
  const cx=1122,cy=416
  const start=-Math.PI/2
  const full=2*Math.PI
  const fraction=info.total?info.part/info.total:0
  const caution=info.tool==='CopyRisk'
  const arc=(dy,r,angle,color,w)=>{
    if(angle<=0)return
    c.beginPath()
    c.ellipse(cx,cy+dy,r,r*.87,0,start,start+angle)
    c.lineWidth=w;c.strokeStyle=color;c.stroke()
  }
  for(let i=14;i>0;i--){
    arc(i,177,full,'#082321',54)
    arc(i,177,full*fraction,caution?'#955429':'#2c7c68',54)
  }
  arc(0,177,full,'#385e56',54)
  const face=c.createLinearGradient(cx-200,cy-50,cx+170,cy+100)
  face.addColorStop(0,caution?'#f8b674':'#79d8b7')
  face.addColorStop(.52,caution?'#ffecb5':'#c3ffe6')
  face.addColorStop(1,caution?'#eb8c41':'#40cfa2')
  arc(0,177,full*fraction,face,54)
  for(let i=0;i<50;i++){
    const t=start+i*full/50,p=i%5===0
    const point=(r)=>[cx+r*Math.cos(t),cy+r*.87*Math.sin(t)]
    const [x,y]=point(217),[x2,y2]=point(p?233:224)
    line(x,y,x2,y2,p?'#f5ce7e':'#749d90',p?4:2)
  }
  text(info.total?info.part+' / '+info.total:'–',cx,cy-22,52,pale,680,244,'center')
  text(info.gauge,cx,cy+38,35,muted,500,225,'center')
  c.fillStyle='#ffffff0e'
  c.beginPath()
  c.roundRect(56,645,1328,185,27)
  c.fill()
  info.details.forEach(([k,v],i)=>{
    const x=95+438*i
    if(i)line(x-35,681,x-35,792,'#446b61')
    text(k,x,699,40,muted,550,384)
    text(v,x,769,58,pale,660,382)
  })
  text(info.foot,68,893,37,muted,500,1006)
  text('Research only',1370,893,37,gold,640,270,'right')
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
