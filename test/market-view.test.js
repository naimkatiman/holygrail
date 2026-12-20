import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { span, reached, horizons, ceilingOf, keepEnd, periods } from '../app/reference-windows.js'
import { sizes, field, modeOf } from '../app/reference-parts.js'
import { labelLayer } from '../app/reference-labels.js'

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

test('one scale holds all four holding periods, so a change of period never rescales',()=>{
  const h=horizons(rows,'EUR/USD',10000,1)
  for(const n of periods)for(const p of h.all[n]){assert.ok(p.change>=h.lo&&p.change<=h.hi)}
  assert.ok(h.lo<0&&h.hi>0)
  // each slot holds the window that ends there
  for(const n of periods)h.all[n].forEach((p,j)=>assert.equal(h.bySlot[n][j+n],p.change))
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

test('the frame keeps every bar inside the field at any proportion, and a screen change rebuilds only proportions',()=>{
  for(const mode of ['compact','wide','short'])for(const aspect of [.4,.8,1.6,2.4,4]){
    const d=sizes(mode,aspect),f=field(d,64,-.04,.012)
    assert.ok(f.y(-.04)>=-1e-9&&f.y(.012)<=d.H+1e-9,mode+' '+aspect)
    assert.ok(d.H>0&&d.lip>0)
  }
  // the landscape phone is the shell's: up to 959 by 610 and wider than tall
  assert.equal(modeOf({width:768,height:390},{width:844,height:390}),'short')
  assert.equal(modeOf({width:390,height:844}),'compact')
  assert.equal(modeOf({width:1356,height:930},{width:1440,height:930}),'wide')
  assert.equal(modeOf({width:1100,height:600},{width:1184,height:600}),'wide')
})

// A stand-in for the chip nodes: fixed sizes, a style and a transform.
function node(text,w=80){
  const attrs={}
  return {textContent:text,className:'fx-pin',hidden:false,offsetWidth:w,offsetHeight:28,dataset:{},style:{},
    setAttribute(k,v){attrs[k]=v},attrs}
}
const at=n=>n.style.transform.match(/-?[\d.]+/g).map(Number)
function geometry(shown,held){
  const xs=i=>100+i*10
  return {width:800,height:600,compact:false,shown,held,indices:[10,30,58],limit:300,
    bar:i=>({x:xs(i),tip:i===30?150:400,root:250,gain:i===30}),
    field:{left:80,right:720,top:120,bottom:480},lanes:{top:110,bottom:500}}
}

test('Best, Worst and Latest keep fixed lanes during a scrub, and step aside while a finger is down',()=>{
  const when=node('10–17 Dec'),marks=[node('Worst'),node('Best'),node('Latest')],knob=node('Limit 1%',90)
  const ties=[node(''),node(''),node('')]
  const layer=labelLayer({},{when,marks,knob,ties})
  const lanes=[]
  for(const shown of [0,12,24,40,57]){
    layer.place(geometry(shown,false))
    lanes.push(marks.map(m=>m.style.visibility==='hidden'?null:at(m)[1]))
  }
  // Worst sits below the frame, Best above it, Latest below; never another lane
  for(const row of lanes){
    if(row[0]!==null)assert.equal(row[0],500)
    if(row[1]!==null)assert.equal(row[1],110-28)
    if(row[2]!==null)assert.equal(row[2],500)
  }
  // the tag travels in the top lane
  assert.equal(at(when)[1],110-28)
  // a finger down hides Best, Worst, Latest and the tag; the knob stays
  layer.place(geometry(20,true))
  for(const m of marks)assert.equal(m.style.visibility,'hidden')
  assert.equal(when.style.visibility,'hidden')
  assert.notEqual(knob.style.visibility,'hidden')
  // the limit handle stays on the frame's left edge, centred on the limit
  assert.equal(at(knob)[1],300-14)
})

test('a chip whose window is the shown one gives way to the tag',()=>{
  const when=node('3–10 Dec'),marks=[node('Worst'),node('Best'),node('Latest')],knob=node('Limit',60),ties=[node(''),node(''),node('')]
  const layer=labelLayer({},{when,marks,knob,ties})
  layer.place(geometry(58,false))
  assert.equal(marks[2].style.visibility,'hidden')
  assert.notEqual(marks[0].style.visibility,'hidden')
})
