import { scrubber } from './scrub.js'
import { axisLayer } from './stage-axes.js'
import { levels } from '../lib/levels.js'
import { tagLayer } from './risk-labels.js'

// What both the model and the flat drawing hand to the kit's scrubber: p
// runs from the first snapshot (0) to the latest (1), one stop per snapshot.
// A press silences the headline so only the settled reading is spoken.
export function scrubbing(handlers,count,hover,anchor){
  const last=()=>Math.max(1,count()-1)
  const pick=(p,live)=>{const i=Math.round(p*last());if(i!==handlers.current())handlers.select(i,live)}
  return {
    label:'Snapshot',steps:count,position:()=>Math.max(0,handlers.current())/last(),
    start(p){handlers.quiet(true);handlers.clear();pick(p,true)},move:p=>pick(p,true),
    // The settled reading is written with the headline speaking again.
    end(p){handlers.quiet(false);handlers.select(Math.round(p*last()),false)},tap:p=>pick(p,false),
    hover:(p,event)=>hover(p===null?null:Math.round(p*last()),event),
    read:handlers.read,anchor
  }
}

// Runs of one sign along the time axis, for the hanging mass. A run ends
// where the value crosses the balance line (at the crossing) or is unknown.
// Very long files keep the most extreme value of each of about 720 bins.
export function curtainRuns(values,x,y){
  const n=values.length,per=Math.max(1,Math.ceil(n/720)),points=[]
  for(let b=0;b*per<n;b++){
    let pick=-1
    for(let i=b*per;i<Math.min(n,(b+1)*per);i++)if(Number.isFinite(values[i])&&(pick<0||Math.abs(values[i])>Math.abs(values[pick])))pick=i
    points.push(pick<0?null:{i:per===1?pick:Math.min(n-1,b*per+(Math.min(n,(b+1)*per)-1-b*per)/2),v:values[pick]})
  }
  const runs=[]
  let run=null
  const close=()=>{
    if(run&&run.length>1&&run.sign){const out=run.map(p=>[x(p.i),y(p.v)]);out.sign=run.sign;runs.push(out)}
    run=null
  }
  for(let k=0;k<points.length;k++){
    const p=points[k]
    if(!p){close();continue}
    const s=Math.sign(p.v)
    if(run&&s&&run.sign&&s!==run.sign){
      const q=run.at(-1),cut=q.i+(p.i-q.i)*q.v/(q.v-p.v)
      run.push({i:cut,v:0})
      close()
      run=[{i:cut,v:0}]
    }
    if(!run)run=[]
    run.sign||=s
    run.push(p)
  }
  close()
  return runs
}

// The chips on the model, in the order they claim space.
export function tagItems(t,data,spot,hovered){
  const span=data.episode&&spot.span?spot.span():null
  return [
    {node:t.hover,at:hovered>=0?spot.edge(hovered):null,sides:['below','above','right','left']},
    {node:t.recover,at:data.episode?spot.bracket():null,sides:['right','below','left','above'],gap:6,clear:span},
    // The bracket stays visible: no chip covers it, its own included.
    {zone:span},
    {node:t.worst,at:data.worst!=null?spot.edge(data.worst):null,sides:['below','right','left']},
    {node:t.flow,at:data.flow!=null?spot.top(data.flow):null,sides:['above','right','left'],dot:true},
    {node:t.equity,at:data.named!=null?spot.edge(data.named):null,sides:['right','left','below']}
  ]
}

const f=v=>Number.isFinite(v)?v.toFixed(1):'0'
// Flat drawing for Lite, for browsers without WebGL and after a lost
// context: the same set, the same scale, the same chips, the same gestures.
export function flatVault(host,targets,handlers){
  const svg=host.querySelector('svg'),axes=axisLayer(host),tags=tagLayer(targets.ties)
  const NS='http://www.w3.org/2000/svg'
  let data=null,selected=-1,hovered=-1,area=null,room=null
  const make=(name,cls)=>{const node=document.createElementNS(NS,name);node.setAttribute('class',cls);return node}
  const base=make('g','vault-flat'),slice=make('rect','vault-slice'),ghost=make('rect','vault-slice over'),rider=make('rect','vault-rider')
  svg.replaceChildren(base,ghost,slice,rider)
  const xAt=i=>area.left+(data.n>1?i/(data.n-1):.5)*(area.right-area.left)
  const yOf=v=>area.y0-v*area.scale
  const edge=i=>[xAt(i),yOf(Number.isFinite(data.values[i])?data.values[i]:0)]
  function layout(){
    const w=host.clientWidth,h=host.clientHeight
    if(w<2||h<2||!data)return
    room=targets.room({width:w,height:h},false)
    const small=w<700,inset=room.inset
    const x0=inset.left,x1=Math.max(x0+40,w-inset.right),yTop=inset.top+6,yLow=Math.max(yTop+60,h-inset.bottom)
    const post=small?66:72,ledge=small?50:54
    const left=x0+post,right=Math.max(left+20,x1-12),top=yTop+10,bottom=Math.max(top+20,yLow-ledge)
    const scale=(bottom-top)/Math.max(1e-12,data.top-data.floor)
    area={left,right,top,bottom,ledge,y0:top+data.top*scale,scale,x0,x1,yTop,yLow}
    const r=(x,y,wd,ht,rx,cls)=>'<rect class="'+cls+'" x="'+f(x)+'" y="'+f(y)+'" width="'+f(Math.max(0,wd))+'" height="'+f(Math.max(0,ht))+'" rx="'+Math.max(0,rx)+'"/>'
    let body='<defs><linearGradient id="vault-fire" gradientUnits="userSpaceOnUse" x1="0" y1="'+f(area.y0)+'" x2="0" y2="'+f(yOf(data.floor))+'"><stop offset=".3" stop-color="#c98466"/><stop offset="1" stop-color="#9c3f30"/></linearGradient></defs>'
    body+=r(x0,yTop,x1-x0,yLow-yTop,12,'vault-base')+r(left-4,top,right-left+8,bottom-top,5,'vault-niche')
    for(const v of levels(data.floor,data.top,small?5:6)){
      const y=yOf(v)
      if(v===0||y<top+1||y>bottom-1)continue
      body+='<path class="vault-grid" d="M'+f(left-4)+' '+f(y)+'H'+f(right+4)+'"/><path class="vault-notch" d="M'+f(left-12)+' '+f(y)+'h7"/>'
    }
    // The hanging mass, its equity edge in ink and the balance line.
    for(const run of curtainRuns(data.values,xAt,v=>yOf(v))){
      const pts=run.map(p=>f(p[0])+' '+f(p[1])).join('L')
      const gain=run.sign>0
      body+='<path class="vault-mass'+(gain?' gain':'')+'" d="M'+f(run[0][0])+' '+f(area.y0)+'L'+pts+'L'+f(run.at(-1)[0])+' '+f(area.y0)+'Z"/>'
      body+='<path class="vault-edge" d="M'+pts+'"/>'
    }
    body+='<path class="vault-cord" d="M'+f(left-4)+' '+f(area.y0)+'H'+f(right+4)+'"/><path class="vault-notch" d="M'+f(left-12)+' '+f(area.y0)+'h7"/>'
    body+='<path class="vault-notch" d="'+data.ticks.slice(0,60).map(t=>'M'+f(xAt(t.i))+' '+f(yLow-4)+'v'+(t.major?-9:-5)).join('')+'"/>'
    const e=data.episode
    if(e){
      const a=xAt(e.trough),b=xAt(e.end),y=bottom+ledge*.26
      body+='<path class="vault-bracket" d="M'+f(a)+' '+f(y-7)+'V'+f(y)+'H'+f(b)+(e.recovered==null?'':'V'+f(y-7))+'"/>'
      if(e.recovered!=null)body+='<circle class="vault-bead" r="3.5" cx="'+f(xAt(e.recovered))+'" cy="'+f(edge(e.recovered)[1])+'"/>'
    }
    if(data.worst!=null)body+='<circle class="vault-bead" r="3.5" cx="'+f(xAt(data.worst))+'" cy="'+f(edge(data.worst)[1])+'"/>'
    base.innerHTML=body
    axes.set({value:{min:data.floor,max:data.top,most:small?5:6,format:data.format,side:'left',at:v=>[left-10,yOf(v),0],stop:v=>[left-4,yOf(v),0]},
      along:{side:'below',ticks:(small?data.labels.narrow:data.labels.wide).map(t=>({at:[xAt(t.i),yLow,0],text:t.text}))}})
    axes.place((x,y,z,out)=>{out[0]=x;out[1]=y;return out},w,h)
    moving()
  }
  // The chosen and hovered snapshots, and the chips: no layout reads.
  function moving(){
    if(!area)return
    const gap=(area.right-area.left)/Math.max(1,data.n-1),wide=Math.max(4,gap*.9)
    const bar=(node,i)=>{
      if(i<0){node.setAttribute('width','0');return}
      const [x,y]=edge(i),a=Math.min(y,area.y0),b=Math.max(y,area.y0)
      node.setAttribute('x',f(x-wide/2));node.setAttribute('y',f(a-1));node.setAttribute('width',f(wide));node.setAttribute('height',f(Math.max(3,b-a+2)))
    }
    bar(slice,selected)
    bar(ghost,hovered>=0&&hovered!==selected?hovered:-1)
    if(selected>=0){rider.setAttribute('x',f(xAt(selected)-5));rider.setAttribute('y',f(area.yTop-7));rider.setAttribute('width','10');rider.setAttribute('height','14')}
    else rider.setAttribute('width','0')
    const e=data.episode
    tags.place(tagItems(targets,data,{edge,top:i=>[xAt(i),area.yTop],bracket:()=>e?[xAt(e.end)+(e.recovered==null?0:2),area.bottom+area.ledge*.26]:null,
      span:()=>{const a=xAt(e.trough),b=xAt(e.end),y=area.bottom+area.ledge*.26;return [a-3,y-9,b-a+6,12]}},hovered),room.frame,room.avoid)
  }
  function hover(i){
    const next=i??-1
    if(next===hovered)return
    hovered=next
    handlers.preview(next<0?null:next)
    tags.measure([targets.hover])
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
    const [x,y]=edge(selected)
    return [x,y]
  }),relay:targets.marks,span:()=>area?[area.left,area.y0,area.right,area.y0]:[0,0,host.clientWidth,0]})
  const watch=new ResizeObserver(layout)
  watch.observe(host)
  return {
    set(next){data=next;hovered=-1;tags.measure(targets.chips);layout()},
    remeasure(){tags.measure(targets.chips);moving()},
    point(i){if(i!==selected){selected=i;moving()}scrub.sync()},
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
