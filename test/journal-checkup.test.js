import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exampleWithCharges } from '../lib/examples.js'
import { analyze } from '../lib/workspace.js'
import { tradeReview } from '../lib/trade-review.js'
import { wide, slim, slots, measure, level, tray, tileAt, rows } from '../app/journal-layout.js'
import { labelLayer } from '../app/journal-labels.js'
import { money, shade, bucketTable, reviewPanel } from '../app/trade-review.js'
import { trader } from '../app/portfolio-view.js'
import { defaults } from '../lib/proof.js'

const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b)

test('the bucket axis is even: equal slots, equal blocks, centred',()=>{
  for(const form of [wide,slim])for(const n of [3,6]){
    const list=slots(n,form)
    const step=list[1].x-list[0].x
    list.forEach((s,i)=>{close(s.x1-s.x0,step);close(s.w,list[0].w);if(i)close(s.x-list[i-1].x,step)})
    close(list[0].x0,-form.length/2)
    close(list.at(-1).x1,form.length/2)
  }
})

test('the face is only as deep as the deepest loss plus its label room',()=>{
  const lv=level([-80,40,200],[{up:10,down:90},{up:60,down:20},{up:220,down:20}])
  const size=measure(lv,wide,6,.3)
  close(size.low,80*size.scale)
  close(size.pit,Math.max(.42,size.low+.3))
  close(size.high+size.low,6)
})

test('each tray row ends at its total, also when the smallest trades share a tile',()=>{
  const up=Array.from({length:120},(_,i)=>120-i),down=[-50,-30,-5]
  const split={up,upAt:up.map((_,i)=>i),down,downAt:down.map((_,i)=>120+i)}
  const lv={up:1,down:1,most:up.reduce((a,b)=>a+b,0)}
  const size=measure(lv,wide,4)
  const t=tray(split,lv,wide,size)
  close(t.ends.win-t.start,lv.most*t.per,1e-6)
  close(t.ends.loss-t.start,85*t.per,1e-6)
  const merged=t.tiles.filter(tile=>tile.at<0)
  assert.equal(merged.length,1)
  // The merged tile names no single trade, so it is never picked.
  const r=rows(size)
  assert.equal(tileAt(t,(merged[0].x0+merged[0].x1)/2,r.win),-1)
  assert.equal(t.tiles.filter(tile=>tile.row===1).length,90)
})

test('the trades start under the selected block and stay inside the tray',()=>{
  const split={up:[30,20],upAt:[0,1],down:[-60],downAt:[2]}
  const lv={up:1,down:1,most:60}
  const size=measure(lv,slim,4)
  const list=slots(6,slim),left=-slim.length/2+.14,right=left+slim.length-.28
  const first=tray(split,lv,slim,size,90,list[1].x0)
  close(first.start,list[1].x0)
  const last=tray(split,lv,slim,size,90,list[5].x0)
  assert.ok(last.start<list[5].x0)
  assert.ok(Math.max(last.ends.win,last.ends.loss)<=right+1e-9)
  assert.ok(tray(split,lv,slim,size).start>=left)
})

test('sign and shade agree at every boundary: no red zero, no unsigned gain',()=>{
  for(const n of [-1,-.006,-.005,-.0049,-.004,0,.004,.0049,.005,.006,1,609.44]){
    const text=money(n),tone=shade(n)
    assert.equal(text.startsWith('-'),tone==='negative',n+' → '+text+' '+tone)
    assert.equal(text.startsWith('+'),tone==='positive',n+' → '+text+' '+tone)
  }
  assert.equal(money(-.004),'0.00')
  assert.equal(money(609.44),'+609.44')
})

test('the table under the stage uses the model buckets, numbers and signs',()=>{
  const data=exampleWithCharges(),r=analyze('journal',data),t=tradeReview(r.rows)
  const html=bucketTable('timing',t.timing,1)
  assert.equal((html.match(/<tr/g)||[]).length-1,6)
  for(const g of t.timing){
    assert.ok(html.includes(g.label.replace(' – ','–').replace(' UTC','')),g.label)
    assert.ok(html.includes('>'+money(g.value)+'</b>'),g.label)
  }
  assert.match(html,/<tr class="now">\s*<td>04:00–08:00/)
  // The old table summed 8-hour windows that no block showed.
  assert.doesNotMatch(html,/08:00 – 16:00|00:00 – 08:00/)
})

test('the journal page signs every amount the same way as the Checkup',()=>{
  const data=exampleWithCharges(),r=analyze('journal',data)
  const ctx={data,view:'journal',journalMode:'review',controls:{costs:defaults},page:0,review:null}
  const html=trader(ctx,r)
  assert.match(html,/\+609\.44/)
  assert.doesNotMatch(html,/undefined|NaN|Infinity/)
  assert.doesNotMatch(html,/\b1 positions\b|How to read|dna-down/)
  assert.equal((html.match(/class="dna-stage"/g)||[]).length,1)
  assert.match(reviewPanel(''),/aria-controls="dna-drawer"/)
})

test('labels never overlap: a clash takes the second place or hides',()=>{
  const node=(w,h)=>({style:{},offsetWidth:w,offsetHeight:h})
  const layer=labelLayer(),a=node(50,18),b=node(50,18),c=node(50,18)
  const at=(x,y)=>out=>{out[0]=x;out[1]=y;out[2]=0;return true}
  layer.add(a,{side:'above',gap:6,at:at(100,100)})
  layer.add(b,{side:'above',gap:6,at:at(120,100),alt:{side:'above',gap:30,at:at(120,100)}})
  layer.add(c,{side:'above',gap:6,at:at(110,100)})
  layer.measure()
  layer.place((x,y,z,out)=>{out[0]=x;out[1]=y;return out},400,400)
  assert.equal(a.style.visibility,'visible')
  assert.equal(b.style.visibility,'visible')
  assert.equal(c.style.visibility,'hidden')
  const A=layer.box(a),B=layer.box(b)
  assert.ok(B.y+B.h<=A.y,'the second label steps one line further out')
  // A label that would leave the stage is hidden, never clipped.
  const edge=labelLayer(),d=node(50,18)
  edge.add(d,{side:'right',gap:8,at:at(380,50)})
  edge.measure()
  edge.place((x,y,z,out)=>{out[0]=x;out[1]=y;return out},400,400)
  assert.equal(d.style.visibility,'hidden')
})

test('the stage sheet leaves the shell its layout and gives phones a landscape layout',()=>{
  const css=readFileSync(new URL('../app/journal-stage.css',import.meta.url),'utf8')
  assert.doesNotMatch(css,/#topbar|#page\b|#heading h1/)
  // :has() on the body restyled the whole page on every label move during a scrub.
  assert.doesNotMatch(css,/:has\(/)
  assert.match(css,/max-height:610px\) and \(orientation:landscape\)/)
  assert.doesNotMatch(css,/cursor:grab/)
  // The empty content keeps the first screen, so the footer does not paint at the top and jump.
  assert.match(css,/#content:empty \{ min-height:100svh \}/)
})

test('the selected bucket keeps its value on the model',async()=>{
  const {wire}=await import('../app/journal-flat.js')
  const added=[]
  const layer={add:(node,spec)=>added.push([node,spec])}
  const node=()=>({})
  const targets={pin:node(),tag:node(),names:[node(),node()],captions:[node(),node()],values:[node(),node()]}
  const s={bars:[{x:0,w:1,h:1,lift:.1},{x:2,w:1,h:-1,lift:0}],n:2,selected:0,tray:null,pinned:-1,hovered:null,grow:1,pit:1,known:()=>true}
  wire(layer,targets,()=>s)
  const out=[0,0,0]
  const value=added.find(([n])=>n===targets.values[0])[1]
  assert.equal(value.at(out),true,'the selected bar shows its own number')
})
