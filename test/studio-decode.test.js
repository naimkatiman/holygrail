import test from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {dataBytes,pngParts,unfilter,readPng,decodeLight,plausibleLight} from '../lib/studio-decode.js'
import {studioSize,studioFacts,inkStudio,dayStudio} from '../lib/studio-env.js'
import {bearing} from '../lib/stage-math.js'

// A PNG data URI from raw rows that already carry their filter bytes.
function png(width,height,kind,rows){
  const chunk=(type,body)=>{
    const out=Buffer.alloc(12+body.length)
    out.writeUInt32BE(body.length,0);out.write(type,4,'latin1');body.copy(out,8)
    return out
  }
  const head=Buffer.alloc(13)
  head.writeUInt32BE(width,0);head.writeUInt32BE(height,4);head[8]=8;head[9]=kind
  const bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(Buffer.from(rows))),chunk('IEND',Buffer.alloc(0))])
  return 'data:image/png;base64,'+bytes.toString('base64')
}

test('every PNG row filter decodes to the same pixels',async()=>{
  // Two greyscale rows of three pixels, [10,20,30] and [40,60,80], written with each filter.
  const target=[10,20,30,40,60,80]
  const rows={
    0:[0,10,20,30,0,40,60,80],
    1:[1,10,10,10,1,40,20,20],
    2:[2,10,20,30,2,30,40,50],
    3:[3,10,15,20,3,35,30,35],
    4:[4,10,10,10,4,30,20,20]
  }
  for(const [filter,raw] of Object.entries(rows)){
    assert.deepEqual([...unfilter(Uint8Array.from(raw),3,2,1)],target,'filter '+filter)
    const read=await readPng(png(3,2,0,raw))
    assert.equal(read.channels,1)
    assert.deepEqual([...read.pixels],target,'png filter '+filter)
  }
})

test('the reader refuses what it cannot decode exactly',()=>{
  assert.throws(()=>pngParts(new Uint8Array(16)),/Not a PNG/)
  const rgba=png(1,1,6,[0,1,2,3,4])
  assert.throws(()=>pngParts(dataBytes(rgba)),/Unsupported/)
  assert.throws(()=>unfilter(Uint8Array.from([5,1]),1,1,1),/filter/)
  assert.throws(()=>unfilter(Uint8Array.from([0]),1,1,1),/Short/)
})

test('decodeLight applies the shared exponent',()=>{
  const light=decodeLight(Uint8Array.from([255,128,0]),Uint8Array.from([129]),1)
  assert.deepEqual([...light].map(v=>+v.toFixed(4)),[2,+(128/255*2).toFixed(4),0])
})

for(const [name,studio] of [['ink',inkStudio],['day',dayStudio]]){
  test(`the embedded ${name} studio decodes exactly and passes its own check`,async()=>{
    const [width,height]=studioSize,count=width*height
    const [colour,exponent]=await Promise.all([readPng(studio[0]),readPng(studio[1])])
    assert.equal(colour.width,width);assert.equal(exponent.height,height)
    assert.equal(plausibleLight(colour.pixels,exponent.pixels,count,studioFacts[name],colour.channels,exponent.channels),true)
    // Perturbed readback (a few low bits flipped, as canvas noise does) shifts the mean or breaks normalisation.
    const noisy=Uint8Array.from(exponent.pixels,(v,i)=>i%7?v:v+3)
    assert.equal(plausibleLight(colour.pixels,noisy,count,studioFacts[name],colour.channels,exponent.channels),false)
    const dim=Uint8Array.from(colour.pixels,v=>v>>1)
    assert.equal(plausibleLight(dim,exponent.pixels,count,studioFacts[name],colour.channels,exponent.channels),false)
    assert.equal(plausibleLight(colour.pixels,exponent.pixels,count,null),false)
  })
}

// The same rule scripts/studio-env.py uses: luminance-weighted mean direction
// of the pixels at half the peak luminance or more.
function key(light,width,height){
  const lum=new Float64Array(width*height)
  let top=0
  for(let i=0;i<lum.length;i++){lum[i]=.2126*light[i*3]+.7152*light[i*3+1]+.0722*light[i*3+2];top=Math.max(top,lum[i])}
  let x=0,y=0,z=0
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const l=lum[j*width+i]
    if(l<top*.5)continue
    const phi=((i+.5)/width-.5)*2*Math.PI,th=(1-(j+.5)/height-.5)*Math.PI,w=l*Math.cos(th)
    x+=w*Math.cos(th)*Math.cos(phi);y+=w*Math.sin(th);z+=w*Math.cos(th)*Math.sin(phi)
  }
  const n=Math.hypot(x,y,z)
  return [x/n,y/n,z/n]
}
test('recorded studio keys follow the generator rule and agree with the tuned market turn',async()=>{
  const [width,height]=studioSize
  for(const [name,studio] of [['ink',inkStudio],['day',dayStudio]]){
    const [colour,exponent]=await Promise.all(studio.map(readPng))
    const found=key(decodeLight(colour.pixels,exponent.pixels,width*height,colour.channels,exponent.channels),width,height)
    found.forEach((v,i)=>assert.ok(Math.abs(v-studioFacts[name].key[i])<.002,name+' key'))
  }
  // The market view turned the day studio by hand to 3.04 for its sun; the automatic turn lands there.
  const turn=((bearing([-.4,.78,.48])[0]-bearing(studioFacts.day.key)[0])%(2*Math.PI)+2*Math.PI)%(2*Math.PI)
  assert.ok(Math.abs(turn-3.04)<.02)
})
