import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { span, reached, horizons, ceilingOf, keepEnd, periods, lost, tally, countLine, limitValue } from '../app/reference-windows.js'
import { windowTable } from '../app/reference-table.js'
import { sizes, field, modeOf, extent, ranked } from '../app/reference-parts.js'
import { labelLayer } from '../app/reference-labels.js'
import { scrubbing, LINGER, flatChart, headline } from '../app/reference-flat.js'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const rows=JSON.parse(html.match(/<template id="ecb-fixings"[^>]*>([\s\S]*?)<\/template>/)[1])

test('the landing check value holds: EUR/USD long 10,000 over 5 intervals',()=>{
  const h=horizons(rows,'EUR/USD',10000,1),w=h.all[5],p=w.at(-1)
  assert.equal(p.pnl.toFixed(2),'-144.00')
  assert.equal((p.change*100).toFixed(2),'-1.33')
  assert.deepEqual([p.from,p.to],[1.0855,1.0711])
  assert.equal(span(p.start,p.end),'10–17 Dec')
  assert.equal(w.filter(q=>reached(q,1)).length,15)
  assert.equal(w.length,59)
})

test('each period is drawn on a scale fitted to its own windows that always shows the limit',()=>{
  const h=horizons(rows,'EUR/USD',10000,1)
  for(const n of periods)for(const limit of [.005,.01,.03,.05]){
    const v=h.all[n].map(p=>p.change),r=extent(v,limit)
    for(const x of v)assert.ok(x>=r.lo&&x<=r.hi)
    assert.ok(r.lo<=-limit&&r.hi>0)
    // fitted: no more than a few percent of air beyond the data and the limit
    const low=Math.min(-limit,...v),high=Math.max(0,...v)
    assert.ok(r.lo>=low-(high-low)*.05,n+' '+limit)
  }
  // the five-day scale no longer carries the twenty-day range
  const five=extent(h.all[5].map(p=>p.change),.01),twenty=extent(h.all[20].map(p=>p.change),.01)
  assert.ok(five.lo>-.022&&twenty.lo<-.036)
  // each slot holds the window that ends there
  for(const n of periods)h.all[n].forEach((p,j)=>assert.equal(h.bySlot[n][j+n],p.change))
})

test('the ranked row runs from the best change to the worst, and the windows past the limit are its tail',()=>{
  const w=horizons(rows,'EUR/USD',10000,1).all[5],v=w.map(p=>p.change),{order,rank}=ranked(v)
  for(let k=1;k<order.length;k++)assert.ok(v[order[k-1]]>=v[order[k]])
  order.forEach((i,k)=>assert.equal(rank[i],k))
  const hits=w.filter(p=>reached(p,1)).length
  // the last `hits` ranks are exactly the windows that lost the limit or more
  assert.ok(order.slice(-hits).every(i=>reached(w[i],1)))
  assert.ok(order.slice(0,-hits).every(i=>!reached(w[i],1)))
})

test('the limit cannot sit deeper than the deepest loss of any period',()=>{
  const h=horizons(rows,'USD/MYR',10000,1)
  const top=ceilingOf(h.deepest)
  assert.ok(top>=.1)
  assert.ok(top<=h.deepest*100+1e-9)
  assert.equal(ceilingOf(0),.1)
})

test('a change of period keeps the shown end date, and a first visit opens on the latest window',()=>{
  const h=horizons(rows,'EUR/USD',10000,1)
  const five=h.all[5],twenty=h.all[20]
  assert.equal(keepEnd(five,''),five.length-1)
  const shown=five[30]
  const kept=twenty[keepEnd(twenty,shown.end)]
  assert.equal(kept.end,shown.end)
  // an end date before the first 20-interval window lands on that first window
  assert.equal(keepEnd(twenty,five[0].end),0)
})

test('the frame keeps every bar and the air for its chips inside the field at any proportion',()=>{
  for(const mode of ['compact','wide','short'])for(const aspect of [.4,.8,1.6,2.4,4]){
    const d=sizes(mode,aspect),pad=d.H*.1,f=field(d,64,-.04,.012,pad)
    assert.ok(Math.abs(f.y(-.04)-pad)<1e-9&&Math.abs(f.y(.012)-(d.H-pad))<1e-9,mode+' '+aspect)
    assert.ok(d.H>0&&d.lip>0)
    // the dated field, the rib and the ranked field sit side by side inside the window
    assert.ok(d.in0<d.t0&&d.t1<d.r0&&d.r1<d.in1)
    assert.ok(f.rank(0,59)>d.r0&&f.rank(58,59)<d.r1&&f.x(63)<d.t1)
  }
  // the landscape phone is the shell's: up to 959 by 610 and wider than tall
  assert.equal(modeOf({width:768,height:390},{width:844,height:390}),'short')
  assert.equal(modeOf({width:390,height:844}),'compact')
  assert.equal(modeOf({width:1356,height:930},{width:1440,height:930}),'wide')
  assert.equal(modeOf({width:1100,height:600},{width:1184,height:600}),'wide')
})

test('a window that lost exactly the limit counts, and every place that states the count says "or more"',t=>{
  const w=c=>({start:'2024-12-10',end:'2024-12-17',change:c,pnl:c*1e4})
  assert.equal(reached(w(-.01),1),true)
  assert.equal(reached(w(-.005),.5),true)
  assert.equal(reached(w(-.0099),1),false)
  const phrase='lost 1% or more',text=h=>h.replace(/<[^>]*>/g,'')
  assert.equal(lost(1),phrase)
  // the chip under the headline is the short form (a phone has room for few words); the sheet's note and the limit handle's spoken value spell it out
  assert.equal(text(countLine(15,59,1)),'15 of 59 lost 1%+')
  assert.equal(tally(15,59,1),'15 of 59 windows '+phrase)
  assert.equal(limitValue(15,59,1),'1%, 15 of 59 windows '+phrase)
  assert.equal(lost(.5),'lost 0.5% or more')
  // the table under the frame: its caption, its column, and a Yes for the exact limit
  t.mock.timers.enable({apis:['setTimeout']})
  const section={innerHTML:''},table=windowTable(section)
  table.set([w(-.01),w(-.0099)],{quote:'USD',limit:1,span})
  const page=text(section.innerHTML)
  assert.ok(page.includes('A window counts when it '+phrase),page)
  assert.ok(page.includes('L'+phrase.slice(1)),page)
  assert.deepEqual(section.innerHTML.match(/<td>(<b>Yes<\/b>|No)<\/td>/g),['<td>No</td>','<td><b>Yes</b></td>'])
  for(const said of [text(countLine(15,59,1)),tally(15,59,1),limitValue(15,59,1),page])assert.doesNotMatch(said,/more than|lost over/i)
})

// A stand-in for the chip nodes: fixed sizes, a style and a transform.
function node(text,w=80){
  const attrs={}
  return {textContent:text,className:'fx-pin',hidden:false,offsetWidth:w,offsetHeight:28,dataset:{},style:{},
    setAttribute(k,v){attrs[k]=v},attrs}
}
const at=n=>n.style.transform.match(/-?[\d.]+/g).map(Number)
// Worst at 10 (tip 440), Best at 30 (tip 150), Latest at 58 (a loss, tip 330).
function geometry(shown,held){
  const xs=i=>100+i*10
  return {width:800,height:600,compact:false,shown,held,indices:[10,30,58],limit:300,
    bar:i=>({x:xs(i),tip:i===30?150:i===10?440:330,root:250,gain:i===30}),
    field:{left:80,right:720,top:120,bottom:480},plot:{left:90,right:690},frame:{right:730},lanes:{top:150,bottom:440}}
}

test('Best sits just above its bar and Worst just below its bar, in fixed lanes, and all step aside while a finger is down',()=>{
  const marks=[node('Worst'),node('Best'),node('Latest')],knob=node('Limit 1%',90),ties=[node(''),node('')]
  const layer=labelLayer({},{marks,knob,ties})
  for(const shown of [0,12,24,40,57]){
    layer.place(geometry(shown,false))
    const [worst,best,latest]=marks.map(m=>m.style.visibility==='hidden'?null:at(m))
    // a short stem: the chip edge is within 6 px of the bar tip
    assert.equal(best[1],150-5-28)
    assert.equal(worst[1],440+5)
    // a loss Latest takes the lane under the lowest bar
    assert.equal(latest[1],440+5)
    // chips stay inside the frame's window (their lanes are clear of every
    // bar, ranked ones included) and never overlap each other
    for(const p of [worst,best,latest])assert.ok(p[0]>=80&&p[0]+80<=720)
    assert.ok(Math.abs(worst[0]-latest[0])>=80)
  }
  // a finger down hides Best, Worst and Latest; the handle stays
  layer.place(geometry(20,true))
  for(const m of marks)assert.equal(m.style.visibility,'hidden')
  assert.notEqual(knob.style.visibility,'hidden')
  // the limit handle sits in the gutter right of the frame, centred on the limit
  assert.deepEqual(at(knob),[702,300-14])
  assert.ok(at(knob)[0]>=730-30)
})

test('a chip whose window is the shown one steps aside, since the headline names that window',()=>{
  const marks=[node('Worst'),node('Best'),node('Latest')],knob=node('Limit',60),ties=[node(''),node('')]
  const layer=labelLayer({},{marks,knob,ties})
  layer.place(geometry(58,false))
  assert.equal(marks[2].style.visibility,'hidden')
  assert.notEqual(marks[0].style.visibility,'hidden')
})

test('Latest takes the other lane when its own is full, so it never vanishes on a phone',()=>{
  const marks=[node('Worst',300),node('Best',80),node('Latest',120)],knob=node('Limit',60),ties=[node(''),node('')]
  const layer=labelLayer({},{marks,knob,ties})
  // A 440 px window: Worst (bar at 200) and Latest (bar at 680) cannot share the bottom lane.
  layer.place({...geometry(20,false),width:500,field:{left:80,right:480,top:120,bottom:480},frame:{right:490},
    bar:i=>({x:i===58?440:i===10?200:i===30?300:250,tip:i===30?150:i===10?440:330,root:250,gain:i===30})})
  const latest=marks[2]
  assert.notEqual(latest.style.visibility,'hidden')
  // it rides the top lane, clear of Best, and its stem ends on the deck at the bar's root
  assert.equal(at(latest)[1],150-5-28)
  assert.ok(Math.abs(at(latest)[0]-at(marks[1])[0])>=80)
  assert.match(ties[0].attrs.d,/V248/)
})

test('Best, Worst and Latest stay aside until the finger chip has gone, after a scrub and after a tap',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const seen=[]
  let at=58
  const s=scrubbing({quiet(){},hold:on=>seen.push(on),current:()=>at,select:i=>{at=i},read:()=>null},()=>59,()=>{},()=>null)
  s.start(.5);s.move(.4);s.end(.4)
  assert.deepEqual(seen,[true])
  t.mock.timers.tick(LINGER-1)
  assert.deepEqual(seen,[true])
  t.mock.timers.tick(1)
  assert.deepEqual(seen,[true,false])
  // a tap shows the chip too
  s.tap(.1)
  assert.equal(seen.at(-1),true)
  // a second press inside the linger keeps them aside without a flicker
  t.mock.timers.tick(LINGER/2)
  s.start(.2)
  t.mock.timers.tick(LINGER)
  assert.deepEqual(seen,[true,false,true,true])
  s.end(.2)
  t.mock.timers.tick(LINGER)
  assert.equal(seen.at(-1),false)
  assert.ok(LINGER>1600)
})

test('leaving the view inside the linger leaves no timer to lay out the detached Lite chart',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const was=globalThis.ResizeObserver
  globalThis.ResizeObserver=class{observe(){}disconnect(){}}
  t.after(()=>{globalThis.ResizeObserver=was})
  // A zero-size host: every layout() reads its width first and stops there.
  let reads=0
  const host=Object.assign(new EventTarget(),{dataset:{},style:{},tabIndex:-1,clientHeight:0,
    classList:{add(){},remove(){}},setAttribute(){},removeAttribute(){},querySelector:()=>({innerHTML:''}),
    ownerDocument:{defaultView:{requestAnimationFrame(){}}}})
  Object.defineProperty(host,'clientWidth',{get(){reads++;return 0}})
  let at=0
  const chart=flatChart(host,{marks:[],knob:{},ties:[]},{select:i=>{at=i},preview(){},quiet(){},current:()=>at})
  chart.set({values:[.01,-.02,.03],steps:1,dates:['a','b','c','d']})
  // A key step is a scrub that settles 450 ms later; the marks then wait LINGER.
  const key=new Event('keydown',{cancelable:true})
  key.key='ArrowRight'
  host.dispatchEvent(key)
  assert.equal(at,1)
  t.mock.timers.tick(450)
  chart.destroy()
  const before=reads
  t.mock.timers.tick(LINGER)
  assert.equal(reads,before)
  // and a scrubbing whose view is gone never calls hold again
  const seen=[],s=scrubbing({quiet(){},hold:on=>seen.push(on),current:()=>0,select(){},read:()=>null},()=>59,()=>{},()=>null)
  s.start(.5);s.end(.5)
  s.release()
  s.tap(.2)
  t.mock.timers.tick(LINGER)
  assert.deepEqual(seen,[true])
})

test('a mouse hover previews windows silently; the selection it returns to and a later commit speak once',()=>{
  // Each write to the headline is logged with the live setting it lands under.
  const attrs={'aria-live':'polite'},said=[]
  const node={setAttribute(k,v){attrs[k]=v}}
  let current=58
  const h=headline(node,i=>said.push([i,attrs['aria-live']]),()=>current)
  h.preview(3);h.preview(4);h.preview(5)
  h.preview(null)
  assert.deepEqual(said,[[3,'off'],[4,'off'],[5,'off'],[58,'off']])
  assert.equal(attrs['aria-live'],'polite')
  // a click while hovering: the hover ends silently, then the commit is spoken
  h.preview(6)
  said.length=0
  h.preview(null);current=12;said.push([12,attrs['aria-live']])
  assert.deepEqual(said,[[58,'off'],[12,'polite']])
  // a finger press stays silent through any hover end until it lifts
  h.quiet(true);h.preview(7);h.preview(null)
  assert.equal(attrs['aria-live'],'off')
  h.quiet(false)
  assert.equal(attrs['aria-live'],'polite')
  // a hover that is still on keeps the headline silent after a press lifts
  h.preview(9);h.quiet(true);h.quiet(false)
  assert.equal(attrs['aria-live'],'off')
})

test('the limit handle never leaves a narrow screen',()=>{
  const marks=[node('Worst'),node('Best'),node('Latest')],knob=node('Limit 1%',54),ties=[node(''),node('')]
  const layer=labelLayer({},{marks,knob,ties})
  layer.place({...geometry(0,false),width:320,frame:{right:300}})
  assert.ok(at(knob)[0]+54<=320-8)
})

test('a frame that moves nothing writes nothing to the chips, the handle or the leaders',()=>{
  const writes=[]
  const watched=text=>{
    const n=node(text),style={}
    n.style=new Proxy(style,{set(o,k,v){writes.push(text+'.'+k);o[k]=v;return true}})
    n.setAttribute=(k,v)=>writes.push(text+'@'+k)
    return n
  }
  const marks=[watched('Worst'),watched('Best'),watched('Latest')],knob=watched('Limit'),ties=[watched('a'),watched('b')]
  const layer=labelLayer({},{marks,knob,ties})
  layer.place(geometry(20,false))
  assert.ok(writes.length>0)
  writes.length=0
  layer.place(geometry(20,false))
  assert.deepEqual(writes,[])
  layer.place({...geometry(20,false),limit:340})
  assert.deepEqual(writes,['Limit.transform'])
})

test('dragging the limit reads layout once per distinct handle text, never every frame',()=>{
  const reads=[]
  const measured=(text,w)=>{
    const n=node(text,w)
    delete n.offsetWidth;delete n.offsetHeight
    Object.defineProperty(n,'offsetWidth',{get(){reads.push(n.textContent);return w}})
    Object.defineProperty(n,'offsetHeight',{get(){reads.push(n.textContent);return 28}})
    return n
  }
  const marks=[measured('Worst',80),measured('Best',80),measured('Latest',80)],knob=measured('Limit1%',90),ties=[node(''),node('')]
  const layer=labelLayer({},{marks,knob,ties})
  layer.place(geometry(20,false))
  reads.length=0
  // A drag that steps the limit down and back: each text is new once.
  const steps=['1.1%','1.2%','1.3%','1.2%','1.1%','1%','1.1%','1.2%','1.3%']
  steps.forEach((v,k)=>{knob.textContent='Limit'+v;layer.place({...geometry(20,false),limit:300+k*4})})
  assert.deepEqual(reads,['Limit1.1%','Limit1.1%','Limit1.2%','Limit1.2%','Limit1.3%','Limit1.3%'])
  // the handle still follows the limit with its measured size
  assert.deepEqual(at(knob),[702,300+8*4-14])
})

test('the frame keeps vertical panning for the page without a WebGL stage, so a sideways finger drag in Lite scrubs',()=>{
  // Lite, no WebGL and a lost context have no stage host; the frame itself must
  // tell the browser that only vertical pans are its own, or it cancels the scrub.
  const css=readFileSync(new URL('../app/reference-market.css',import.meta.url),'utf8')
  const rule=css.match(/^\.fx-scene \{[^}]*\}/m)[0]
  assert.match(rule,/touch-action:pan-y/)
})
