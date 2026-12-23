import { landscape,nearestScenario,zeroBand } from '../lib/landscape.js'
import { box, trace, spaceTools, connectSpace } from './space.js'
import { between } from './caliper.js'
import { niceScale } from './scale.js'
import { multiple,escape,icon,control,mirror } from './ui.js'

const delayLabel=n=>n%60===0?n/60+' min':n+' s'
const signedCell=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(2)

// Neutral at zero. Strength follows the size of the result.
export function shade(value,range,strong=false) {
  const u=Math.min(1,Math.sqrt(Math.abs(value)/(range||1)))
  const mix=(a,b)=>Math.round(a+(b-a)*u)
  // The grid carries printed figures, so only the surface may go deep.
  const [r,g,b]=strong?value<0?[186,62,43]:[13,99,73]:value<0?[216,122,105]:[90,164,136]
  const [x,y,z]=strong?value<0?[240,200,186]:[196,226,211]:[243,244,242]
  return `rgb(${mix(x,r)},${mix(y,g)},${mix(z,b)})`
}

function flatGrid(grid,range) {
  const cols=grid.columns
  // One shared unit moves to the heading on a phone. Mixed units stay on every row.
  const minutes=grid.rows.every(n=>n%60===0)
  // The break-even line runs between two neighbours whose averages change sign.
  const turns=(a,b)=>a?.n&&b?.n&&(a.avg<0)!==(b.avg<0)
  const edges=(c,k)=>(c.i&&turns(c,grid.cells[k-1])?'turn-left ':'')+(c.j&&turns(c,grid.cells[k-cols.length])?'turn-top':'')
  return `<div class="value-grid${minutes?'':' long'}" role="group" aria-label="Mean net return in R, by cost in basis points and delay">
    <span class="corner">Delay${minutes?'<small>min</small>':''}</span>${cols.map(v=>`<span>${v}${v===cols.at(-1)?' bps':''}</span>`).join('')}
    ${grid.cells.map((cell,k)=>`${cell.i===0?'<span>'+(minutes?cell.delay/60+'<i> min</i>':delayLabel(cell.delay))+'</span>':''}
    <button type="button" class="${edges(cell,k)}" style="${cell.n?'background:'+shade(cell.avg,range):''}" data-cell="${k}"
      aria-label="${cell.delay} seconds, ${cell.cost} basis points, ${cell.n?multiple(cell.avg):'no score'}">
      ${cell.n?signedCell(cell.avg):'–'}</button>`).join('')}
  </div>`
}

// Height, colour and the printed value all show the same average. The dark
// line is interpolated at 0R. Selection always snaps to a replayed scenario.
export function surfaceScene(view,grid,active,range,title='Spread') {
  const {cells,columns:cols,rows}=grid,n=cols.length
  const known=cells.filter(c=>c.n).map(c=>c.avg)
  const scale=niceScale(Math.min(0,...known),Math.max(0,...known),4)
  const y=v=>(v-scale.min)/(scale.max-scale.min)
  const X=i=>i/(n-1),Z=j=>1-j/(rows.length-1)
  const point=c=>view.at(X(c.i),y(c.avg),Z(c.j))
  const faces=[],line=[]
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){
    const a=cells[j*n+i],b=cells[j*n+i+1],c=cells[(j+1)*n+i],d=cells[(j+1)*n+i+1]
    if([a,b,c,d].some(p=>!p?.n))continue
    const parts=[[a,b,d],[a,d,c]].map(set=>{
      const crossing=[]
      for(const [p,q] of [[set[0],set[1]],[set[1],set[2]],[set[2],set[0]]])if((p.avg<0)!==(q.avg<0)){
        const t=-p.avg/(q.avg-p.avg)
        crossing.push(view.at(X(p.i+(q.i-p.i)*t),y(0),Z(p.j+(q.j-p.j)*t)))
      }
      if(crossing.length===2)line.push(crossing)
      const fill=shade(set.reduce((s,p)=>s+p.avg,0)/3,range,true)
      return `<path d="${trace(set.map(point))}Z" fill="${fill}" stroke="${fill}"/>`+(crossing.length===2?`<path class="zero-line" d="${trace(crossing)}"/>`:'')
    }).join('')
    faces.push([view.near(X(i+.5),Z(j+.5)),`<g class="patch">${parts}<path class="patch-edge" d="${trace([a,b,d,c].map(point))}Z"/></g>`])
  }
  faces.sort((a,b)=>a[0]-b[0])
  const chosen=cells[active]
  const mark=chosen?.n?(()=>{
    const p=point(chosen),foot=view.at(X(chosen.i),y(0),Z(chosen.j))
    return {svg:`<circle class="pick" cx="${p[0]}" cy="${p[1]}" r="6"/>`,
      html:between(p[0],p[1],foot[1],{label:multiple(chosen.avg),side:chosen.avg<0?'above':'above lift'})}
  })():{svg:'',html:''}
  // Name the line where it leaves the front edge, or at its nearest end.
  const end=line.flat().sort((a,b)=>b[1]-a[1])[0]
  const late=end&&end[0]>view.width-120
  const even=end?`<text class="even-label" text-anchor="${late?'end':'start'}" x="${(end[0]+(late?-12:10)).toFixed(1)}" y="${(end[1]+20).toFixed(1)}">Break-even 0R</text>`:''
  return {svg:box(view,{x:cols.map((v,i)=>[X(i),view.width<560&&i%2?'':String(v)]),
      y:scale.ticks.map(v=>[y(v),(v>0?'+':'')+String(v).replace('-','−')+'R',v===0]),
      z:rows.map((v,j)=>[Z(j),j%2?'':delayLabel(v)]),titles:{x:title+', bps',y:'Average R per signal',z:view.width<560?'':'Entry delay'}})+faces.map(f=>f[1]).join('')+
      cells.filter(c=>c.n).map(c=>{const p=point(c);return `<circle class="node" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.8"/>`}).join('')+even+mark.svg,html:mark.html,
    marks:cells.map((c,k)=>c.n?[...point(c),k]:null).filter(Boolean)}
}

export function mountLandscape(ctx,r,apply) {
  const root=document.getElementById('cost-surface')
  if(!root)return
  const grid=landscape(ctx.data.market,r.inputs,r.settings)
  if(!grid.cells.some(p=>p.n)){
    root.innerHTML='<p class="empty">'+escape(grid.reason||'These scenarios have no scored results.')+'</p>'
    return
  }
  const fee=grid.axis==='spread'?'Spread':'Slippage'
  const nearest=nearestScenario(grid,r.settings)
  let active=ctx.scenarioIndex ?? nearest
  if(!grid.cells[active])active=nearest
  const avgs=grid.cells.filter(c=>c.n).map(c=>c.avg)
  const bounds=[Math.min(...avgs),Math.max(...avgs)],range=Math.max(...avgs.map(Math.abs))
  const spatial=!ctx.lite&&ctx.depth.surface
  root.innerHTML=`<section class="terrain">
    <div class="card-head"><div><h2>Average result by cost and delay</h2><p class="card-note">R per scored signal. ${fee} across, entry delay ${spatial?'in depth':'down'}.</p></div>
      ${ctx.lite?'':`<div class="segmented" role="group" aria-label="Cost surface view"><button data-flat type="button" aria-pressed="${!spatial}">Grid</button>
        <button data-volume type="button" aria-pressed="${spatial}">3D</button></div>`}
    </div>
    ${spatial?`<div class="space" tabindex="0" role="group" aria-label="Move across scenarios with arrow keys"></div>${spaceTools('turn-surface','Drag sideways to turn. Tap a point to preview it.')}`:flatGrid(grid,range)}
    <div class="scale-key"><span>${multiple(bounds[0])}</span><i style="background:linear-gradient(to right,${[0,.25,.5,.75,1].map(t=>shade(bounds[0]+(bounds[1]-bounds[0])*t,range,spatial)).join(',')})"></i><span>${multiple(bounds[1])}</span>${bounds[0]<0&&bounds[1]>0?'<span class="even-key"><i></i>Break-even line'+(spatial?' ≈ 0R':'')+'</span>':''}</div>
  </section>
  <section class="scenario-controls">
    <h2>Preview</h2>
    <div class="scenario-score" aria-live="polite"></div>
    ${control({id:'surface-fee',label:fee,name:'Preview '+fee.toLowerCase(),min:0,max:grid.columns.at(-1),step:grid.columns[1],value:0,unit:' bps'})}
    ${control({id:'surface-wait',label:'Entry delay',name:'Preview entry delay',min:0,max:grid.rows.at(-1),step:grid.rows[1],value:0,unit:' s'})}
    <div class="zero-band"></div>
    <button class="btn primary full" type="button" data-apply>Use this scenario ${icon('arrow',17)}</button>
  </section>`
  const q=s=>root.querySelector(s)
  const stage=q('.space'),commit=q('[data-apply]'),feeSlider=q('#surface-fee'),waitSlider=q('#surface-wait')
  const length=grid.columns.length
  const buttons=Array.from(root.querySelectorAll('button[data-cell]'))
  let draw
  function select(index) {
    const c=grid.cells[index]
    if(!c)return
    active=index
    ctx.scenarioIndex=active
    const same=r.settings[grid.axis]===c.cost&&r.settings.delay===c.delay
    q('.scenario-score').innerHTML='<strong class="'+(c.avg<0?'down':'up')+'">'+(c.n?multiple(c.avg):'Unscored')+
      '</strong><span>Avg. per signal · '+c.n+' of '+r.inputs.length+' scored</span>'+
      (c.n<30?'<small>Small sample</small>':'')
    const band=zeroBand(grid,c)
    const row=grid.cells.filter(p=>p.j===c.j)
    const right=row.findIndex((p,i)=>i>0 && row[i-1].avg*p.avg<0)
    const ends=right>0 && band.startsWith('Break-even')?'<small>'+multiple(row[right-1].avg)+' → '+multiple(row[right].avg)+'</small>':''
    q('.zero-band').innerHTML=band+' at '+delayLabel(c.delay)+ends
    for (const [slider,value,text] of [[feeSlider,c.cost,c.cost+' basis points'],[waitSlider,c.delay,c.delay+' seconds']]) {
      slider.value=value
      slider.setAttribute('aria-valuetext',text)
      mirror(slider)
    }
    commit.disabled=same||!c.n
    commit.innerHTML=same?icon('check')+' Active scenario':'Use this scenario '+icon('arrow',17)
    buttons.forEach(cell=>cell.setAttribute('aria-pressed',String(+cell.dataset.cell===index)))
    draw?.()
  }
  const step=key=>{
    const c=grid.cells[active]
    const move={ArrowDown:c.j<grid.rows.length-1?length:0,ArrowUp:c.j?-length:0,
      ArrowRight:c.i<length-1?1:0,ArrowLeft:c.i?-1:0,Home:-c.i,End:length-1-c.i}
    select(active+(move[key]??0))
  }
  if(stage)draw=connectSpace(stage,{tools:q('.space-tools'),state:ctx.views.surface,select,move:step,
    paint:view=>surfaceScene(view,grid,active,range,fee),pad:{top:44,right:110,bottom:58,small:{top:44,bottom:56}}})
  const mode=value=>{
    ctx.depth.surface=value
    mountLandscape(ctx,r,apply)
    document.querySelector(value?'[data-volume]':'[data-flat]')?.focus({preventScroll:true})
  }
  if(!ctx.lite){q('[data-flat]').onclick=()=>mode(false);q('[data-volume]').onclick=()=>mode(true)}
  feeSlider.oninput=waitSlider.oninput=()=>select(Math.round(feeSlider.value/grid.columns[1])+length*Math.round(waitSlider.value/grid.rows[1]))
  for(const btn of buttons){
    btn.onclick=()=>select(Number(btn.dataset.cell))
    btn.onkeydown=e=>{
      if(!e.key.startsWith('Arrow'))return
      e.preventDefault();step(e.key);buttons[active].focus()
    }
  }
  commit.onclick=()=>{
    const c=grid.cells[active]
    if(c.n)apply({...r.settings,[grid.axis]:c.cost,delay:c.delay})
  }
  select(active)
}

export function landscapeSlot(){
  return '<div id="cost-surface" class="panel split"></div>'
}
