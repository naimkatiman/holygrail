import { scrubber } from './scrub.js'
import { axisLayer } from './stage-axes.js'
import { levels } from '../lib/levels.js'
import { tagLayer } from './risk-labels.js'

// What both the model and the flat drawing hand to the kit's scrubber: p
// runs from the first snapshot (0) to the latest (1), one stop per snapshot.
// A press silences the headline so only the settled reading is spoken.
// length() is the axis on screen in px. A hover previews the snapshot a press at the same place picks.
export function scrubbing(handlers,count,hover,anchor,length=()=>0){
  const last=()=>Math.max(1,count()-1)
  // Keys step one snapshot at a time; only a finger or pointer is drawn to a named moment.
  const at=(p,e,still)=>{const x=p*last();return e&&!String(e.type).startsWith('key')&&handlers.detent?handlers.detent(x,length()/last(),!still):Math.round(x)}
  const pick=(p,live,e)=>{const i=at(p,e);if(i!==handlers.current())handlers.select(i,live);else handlers.held?.(live)}
  return {
    label:'Snapshot',steps:count,position:()=>Math.max(0,handlers.current())/last(),
    start(p,e){handlers.quiet(true);handlers.clear();pick(p,true,e)},move:(p,e)=>pick(p,true,e),
    // The settled reading is written with the headline speaking again.
    end(p,e){handlers.quiet(false);handlers.select(at(p,e),false)},tap:(p,e)=>pick(p,false,e),
    hover:(p,event)=>hover(p===null?null:at(p,event,true),event),
    read:handlers.read,anchor
  }
}

// The value the axis counts from, so the kit's levels (which always include
// zero) number an account in money: a round level of the kit's own step,
// nearest the anchor (the opening balance) and inside the plotted range.
export function anchored(floor,top,most,anchor=0){
  if(!(top>floor))return 0
  const marks=levels(0,top-floor,most),step=marks[1]-marks[0]
  if(!(step>0))return 0
  const lo=Math.ceil(floor/step-1e-9)*step,hi=Math.floor(top/step+1e-9)*step
  if(lo>hi)return 0
  return Math.max(lo,Math.min(hi,Math.round(anchor/step)*step))
}

// Runs of the band between the upper edge (balance, or the peak) and the
// lower edge (equity) along the time axis, one sign per run: -1 where equity
// is below, +1 where it is above. A run ends where the edges cross (at the
// crossing) or a value is unknown. Very long files keep the widest gap of
// each of about 720 bins. Each point is [x, y upper, y lower, snapshot].
export function bandRuns(hi,lo,x,y){
  const n=lo.length,per=Math.max(1,Math.ceil(n/720)),points=[]
  const ok=i=>Number.isFinite(hi[i])&&Number.isFinite(lo[i])
  for(let b=0;b*per<n;b++){
    let pick=-1
    for(let i=b*per;i<Math.min(n,(b+1)*per);i++)if(ok(i)&&(pick<0||Math.abs(lo[i]-hi[i])>Math.abs(lo[pick]-hi[pick])))pick=i
    points.push(pick<0?null:{i:pick,h:hi[pick],l:lo[pick],g:lo[pick]-hi[pick]})
  }
  const runs=[]
  let run=null
  const close=()=>{
    if(run&&run.length>1&&run.sign){const out=run.map(p=>[x(p.i),y(p.h),y(p.l),p.i]);out.sign=run.sign;runs.push(out)}
    run=null
  }
  for(const p of points){
    if(!p){close();continue}
    const s=Math.sign(p.g)
    if(run&&s&&run.sign&&s!==run.sign){
      const q=run.at(-1),t=q.g/(q.g-p.g),h=q.h+(p.h-q.h)*t
      const cut={i:q.i+(p.i-q.i)*t,h,l:h,g:0}
      run.push(cut)
      close()
      run=[cut]
    }
    if(!run)run=[]
    run.sign||=s
    run.push(p)
  }
  close()
  return runs
}

// The balance line: one polyline per stretch of known values.
export function edgeRuns(values,x,y){
  const out=[]
  let run=[]
  for(let i=0;i<values.length;i++){
    if(!Number.isFinite(values[i])){if(run.length>1)out.push(run);run=[];continue}
    run.push([x(i),y(values[i])])
  }
  if(run.length>1)out.push(run)
  return out
}

// The chips on the model, in the order they claim space. The cursor's date
// comes first so a held reading always has its place on the rim.
export function tagItems(t,data,spot,cursor){
  return [
    // The level labels' column: no chip covers a number.
    {zone:spot.post?spot.post():null},
    {node:t.cursor,at:cursor>=0?spot.rim(cursor):null,sides:['above','below'],gap:4},
    {node:t.worst,at:data.worst!=null?spot.low(data.worst):null,sides:['below','left','right']},
    {node:t.recover,at:data.episode?spot.climb():null,sides:['right','left','below']},
    // Lifted on a leader, so the chip never lies on the balance that follows the step.
    {node:t.flow,at:data.flow!=null?spot.high(data.flow):null,sides:['above','left','right'],gap:20,dot:true},
    // Held well clear of the cord on a leader, so the name never covers the line it names.
    {node:t.balance,at:data.n>1?spot.high(Math.min(data.n-1,Math.round((data.n-1)*.04))):null,sides:['above','below'],gap:26},
    {node:t.equity,at:data.named!=null?spot.low(data.named):null,sides:['left','below','right']}
  ]
}

const f=v=>Number.isFinite(v)?v.toFixed(1):'0'
// The flat band's clay: pale lip, terracotta, then fired deep at the widest gap.
const STOPS=[['0','#e2beac'],['.5','#c98466'],['1','#9c3f30']]
const path=pts=>'M'+pts.map(p=>f(p[0])+' '+f(p[1])).join('L')
// Flat drawing for Lite, for browsers without WebGL and after a lost
// context: the same band, the same scale, the same chips, the same gestures.
export function flatVault(host,targets,handlers){
  const svg=host.querySelector('svg'),axes=axisLayer(host),tags=tagLayer(targets.ties)
  const NS='http://www.w3.org/2000/svg'
  let data=null,selected=-1,hovered=-1,held=false,area=null,room=null
  const make=(name,cls)=>{const node=document.createElementNS(NS,name);node.setAttribute('class',cls);return node}
  const base=make('g','vault-flat'),ghost=make('path','vault-cursor over'),line=make('path','vault-cursor'),bead=make('circle','vault-bead now')
  bead.setAttribute('r','5')
  svg.replaceChildren(base,ghost,line,bead)
  const xAt=i=>area.left+5+(data.n>1?i/(data.n-1):.5)*(area.right-area.left-10)
  const yOf=v=>area.bottom-(v-data.floor)*area.scale
  const at=(list,i)=>[xAt(i),yOf(Number.isFinite(list[i])?list[i]:data.floor)]
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(w<2||h<2||!data)return
    room=targets.room({width:w,height:h},false)
    const small=w<700,inset=room.inset,most=small?4:6
    const x0=inset.left,x1=Math.max(x0+40,w-inset.right),yTop=inset.top,yLow=Math.max(yTop+60,h-inset.bottom)
    const post=small?62:70,foot=small?14:16
    const left=x0+post,right=Math.max(left+20,x1-10),top=yTop+10,bottom=Math.max(top+20,yLow-foot)
    const scale=(bottom-top)/Math.max(1e-12,data.top-data.floor)
    area={left,right,top,bottom,scale,x0,x1,yTop,yLow}
    const ref=anchored(data.floor,data.top,most,data.anchor)
    const r=(x,y,wd,ht,rx,cls)=>'<rect class="'+cls+'" x="'+f(x)+'" y="'+f(y)+'" width="'+f(Math.max(0,wd))+'" height="'+f(Math.max(0,ht))+'" rx="'+Math.max(0,rx)+'"/>'
    let body=r(x0,yTop,x1-x0,yLow-yTop,12,'vault-base')+r(left-4,top-6,right-left+8,bottom-top+12,5,'vault-niche')
    const e=data.episode
    if(e){const a=xAt(e.trough),b=xAt(e.end);body+=r(a,top-6,b-a,bottom-top+12,0,'vault-span'+(e.recovered==null?' open':''))}
    for(const v of levels(data.floor-ref,data.top-ref,most)){
      const y=yOf(v+ref)
      if(y<top-5||y>bottom+5)continue
      body+='<path class="vault-grid" d="M'+f(left-4)+' '+f(y)+'H'+f(right+4)+'"/><path class="vault-notch" d="M'+f(left-12)+' '+f(y)+'h7"/>'
    }
    // The band is fired down its depth, from the pale lip at the upper edge of
    // the widest gap to deep clay at its lower edge, so slivers stay a pale wash
    // with no column steps. The equity edge is inked only where the gap reads.
    const runs=bandRuns(data.hi,data.lo,xAt,v=>yOf(v))
    let widest=1e-9,lip=top,deep=bottom
    for(const run of runs)for(const p of run)if(run.sign<0&&Math.abs(p[2]-p[1])>widest){widest=Math.abs(p[2]-p[1]);lip=Math.min(p[1],p[2]);deep=Math.max(p[1],p[2])}
    let mass=''
    const edges=['',''],gains=['','']
    for(const run of runs)for(let k=0;k+1<run.length;k++){
      const a=run[k],b=run[k+1],t=Math.max(Math.abs(a[2]-a[1]),Math.abs(b[2]-b[1]))/widest
      const quad='M'+f(a[0])+' '+f(a[1])+'L'+f(b[0])+' '+f(b[1])+'L'+f(b[0])+' '+f(b[2])+'L'+f(a[0])+' '+f(a[2])+'Z'
      const line='M'+f(a[0])+' '+f(a[2])+'L'+f(b[0])+' '+f(b[2])
      if(run.sign>0){gains[0]+=quad;if(t>.06)gains[1]+=line;continue}
      mass+=quad
      if(t>.06)edges[t>.25?1:0]+=line
    }
    if(mass)body+='<linearGradient id="vault-fired" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="'+f(lip)+'" y2="'+f(deep)+'">'+STOPS.map(s=>'<stop offset="'+s[0]+'" stop-color="'+s[1]+'"/>').join('')+'</linearGradient><path class="vault-mass" d="'+mass+'"/>'
    if(gains[0])body+='<path class="vault-mass gain" d="'+gains[0]+'"/>'
    edges.forEach((d,k)=>{if(d)body+='<path class="vault-edge'+(k?' deep':'')+'" d="'+d+'"/>'})
    if(gains[1])body+='<path class="vault-edge gain" d="'+gains[1]+'"/>'
    if(e){
      const stop=e.recovered??e.end,climb=[]
      for(let i=e.trough;i<=stop;i++)climb.push(at(data.lo,i))
      if(climb.length>1)body+='<path class="vault-climb'+(e.recovered==null?' open':'')+'" d="'+path(climb)+'"/>'
      if(e.recovered!=null)body+='<circle class="vault-bead" r="4" cx="'+f(xAt(e.recovered))+'" cy="'+f(at(data.lo,e.recovered)[1])+'"/>'
    }
    for(const run of edgeRuns(data.hi,xAt,v=>yOf(v)))body+='<path class="vault-cord" d="'+path(run)+'"/>'
    body+='<path class="vault-notch" d="'+data.ticks.slice(0,60).map(t=>'M'+f(xAt(t.i))+' '+f(bottom+6)+'v'+(t.major?7:4)).join('')+'"/>'
    if(data.worst!=null)body+='<circle class="vault-bead" r="4" cx="'+f(xAt(data.worst))+'" cy="'+f(at(data.lo,data.worst)[1])+'"/>'
    if(data.n>1)body+='<circle class="vault-bead" r="4" cx="'+f(xAt(data.n-1))+'" cy="'+f(at(data.hi,data.n-1)[1])+'"/>'
    if(data.flow!=null)body+='<circle class="vault-bead flow" r="4" cx="'+f(xAt(data.flow))+'" cy="'+f(at(data.hi,data.flow)[1])+'"/>'
    base.innerHTML=body
    axes.set({value:{min:data.floor-ref,max:data.top-ref,most,format:v=>data.format(v+ref),side:'left',at:v=>[left-10,yOf(v+ref),0],stop:v=>[left-4,yOf(v+ref),0]},
      along:{side:'below',ticks:(small?data.labels.narrow:data.labels.wide).map(t=>({at:[xAt(t.i),bottom+14,0],text:t.text}))}})
    axes.place((x,y,z,out)=>{out[0]=x;out[1]=y;return out},w,h)
    moving()
  }
  // The cursor, the hovered snapshot and the chips: no layout reads.
  function moving(){
    if(!area)return
    const rod=(node,i)=>node.setAttribute('d',i<0?'':'M'+f(xAt(i))+' '+f(area.top-6)+'V'+f(area.bottom+6))
    rod(line,selected)
    rod(ghost,hovered>=0&&hovered!==selected?hovered:-1)
    if(selected>=0){const [x,y]=at(data.lo,selected);bead.setAttribute('cx',f(x));bead.setAttribute('cy',f(y));bead.setAttribute('r','5')}
    else bead.setAttribute('r','0')
    const e=data.episode,cursor=hovered>=0?hovered:selected
    if(cursor>=0)handlers.cursor(cursor)
    tags.place(tagItems(targets,data,{
      low:i=>at(data.lo,i),high:i=>at(data.hi,i),rim:i=>[xAt(i),area.top-6],post:()=>[0,area.top-10,area.left-6,area.yLow-area.top+10],
      climb:()=>{const k=Math.round(e.trough+((e.recovered??e.end)-e.trough)*.5);return at(data.lo,k)}
    },cursor),room.frame,room.avoid)
  }
  function hover(i){
    const next=i??-1
    if(next===hovered)return
    hovered=next
    handlers.preview(next<0?null:next)
    moving()
  }
  const inside=event=>{
    if(!area)return false
    const box=host.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top
    return x>=area.left-8&&x<=area.right+8&&y>=area.yTop-10&&y<=area.yLow+10
  }
  const count=()=>data?data.n:1
  const scrub=scrubber(host,{...scrubbing(handlers,count,(i,event)=>hover(i!==null&&inside(event)?i:null),()=>{
    if(!area||selected<0)return null
    return at(data.lo,selected)
  },()=>area?area.right-area.left:0),relay:targets.marks,span:()=>area?[area.left,area.bottom,area.right,area.bottom]:[0,0,host.clientWidth,0]})
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;hovered=-1;tags.measure(targets.chips);layout()},
    remeasure(){tags.measure(targets.chips);moving()},
    point(i,live){held=Boolean(live);selected=i;moving();scrub.sync()},
    held(on){held=on;moving()},
    clear(){hover(null)},
    destroy(){
      watch.disconnect()
      scrub.destroy()
      axes.release()
      tags.release()
      svg.replaceChildren()
    }
  }
}
