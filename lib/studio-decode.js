// Exact decoding of the embedded studio lights. The PNG bytes are inflated
// directly, never drawn to a canvas, so a browser that perturbs canvas
// readback cannot change the light. The result is still checked, and a
// studio that fails the check is not used.

const SIGNATURE=[137,80,78,71,13,10,26,10]

// Bytes of a base64 data URI.
export function dataBytes(uri){
  const text=String(uri).slice(String(uri).indexOf(',')+1)
  if(typeof atob==='function'){
    const raw=atob(text),out=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)
    return out
  }
  return new Uint8Array(Buffer.from(text,'base64'))
}

// Header and joined image data of an 8-bit greyscale or RGB PNG.
export function pngParts(bytes){
  for(let i=0;i<8;i++)if(bytes[i]!==SIGNATURE[i])throw Error('Not a PNG')
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),parts=[]
  let at=8,head=null,size=0
  while(at+8<=bytes.length){
    const length=view.getUint32(at),type=String.fromCharCode(...bytes.subarray(at+4,at+8))
    const body=bytes.subarray(at+8,at+8+length)
    if(body.length!==length)throw Error('Truncated PNG')
    if(type==='IHDR')head={width:view.getUint32(at+8),height:view.getUint32(at+12),depth:body[8],kind:body[9],interlace:body[12]}
    else if(type==='IDAT'){parts.push(body);size+=length}
    else if(type==='IEND')break
    at+=12+length
  }
  if(!head||head.depth!==8||head.interlace!==0||(head.kind!==0&&head.kind!==2))throw Error('Unsupported PNG')
  const data=new Uint8Array(size)
  let o=0
  for(const part of parts){data.set(part,o);o+=part.length}
  return {width:head.width,height:head.height,channels:head.kind===2?3:1,data}
}

// Undo the per-row PNG filters. raw holds one filter byte and the row bytes
// for each row, as inflated from the image data.
export function unfilter(raw,width,height,channels){
  const stride=width*channels,out=new Uint8Array(stride*height)
  if(raw.length<(stride+1)*height)throw Error('Short PNG data')
  for(let y=0;y<height;y++){
    const filter=raw[y*(stride+1)],row=y*stride,src=y*(stride+1)+1
    for(let x=0;x<stride;x++){
      const a=x>=channels?out[row+x-channels]:0,b=y?out[row-stride+x]:0,c=y&&x>=channels?out[row-stride+x-channels]:0
      let v=raw[src+x]
      if(filter===1)v+=a
      else if(filter===2)v+=b
      else if(filter===3)v+=(a+b)>>1
      else if(filter===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
      else if(filter!==0)throw Error('Bad PNG filter')
      out[row+x]=v&255
    }
  }
  return out
}

// Inflates zlib data with the browser's own decompressor.
export async function inflate(data){
  if(typeof DecompressionStream!=='function')throw Error('No decompressor')
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

// Pixels of a PNG data URI: {width, height, channels, pixels}.
export async function readPng(uri){
  const parts=pngParts(dataBytes(uri))
  return {...parts,pixels:unfilter(await inflate(parts.data),parts.width,parts.height,parts.channels)}
}

// Linear light from an 8-bit colour mantissa and a shared exponent byte per
// pixel: value = colour / 255 * 2 ** (exponent - 128). colour has `step`
// bytes per pixel (3 for RGB, 4 for RGBA), exponent `estep`.
export function decodeLight(colour,exponent,count,step=3,estep=1){
  const out=new Float32Array(count*3)
  for(let i=0;i<count;i++){
    const scale=2**(exponent[i*estep]-128)/255
    out[i*3]=colour[i*step]*scale
    out[i*3+1]=colour[i*step+1]*scale
    out[i*3+2]=colour[i*step+2]*scale
  }
  return out
}

// True when decoded studio light looks like what the build wrote: every
// exponent in the written range, every pixel's largest channel normalised
// (the writer picks the exponent that puts it in the top half) and the mean
// close to the recorded one. expect is {mean, peak} from the generator.
export function plausibleLight(colour,exponent,count,expect,step=3,estep=1){
  if(!expect||!(expect.mean>0))return false
  let sum=0,peak=0,odd=0
  for(let i=0;i<count;i++){
    const e=exponent[i*estep]
    if(e<112||e>143)return false
    const top=Math.max(colour[i*step],colour[i*step+1],colour[i*step+2])
    if(e>112&&top<120)odd++
    const scale=2**(e-128)/255
    const r=colour[i*step]*scale,g=colour[i*step+1]*scale,b=colour[i*step+2]*scale
    sum+=r+g+b
    peak=Math.max(peak,r,g,b)
  }
  const mean=sum/(count*3)
  return odd<=count*.002&&Math.abs(mean-expect.mean)<=expect.mean*.04&&peak<=expect.peak*1.05+1e-6
}
