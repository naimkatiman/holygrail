import { DataTexture, HalfFloatType, RGBAFormat, LinearFilter, EquirectangularReflectionMapping, LinearSRGBColorSpace, PMREMGenerator } from '../lib/three.js'
import { studioSize, studioFacts, inkStudio, dayStudio } from '../lib/studio-env.js'
import { readPng, decodeLight, plausibleLight } from '../lib/studio-decode.js'

// The studios are Blender renders stored as an 8-bit colour mantissa and a
// shared exponent. Decoding them restores highlights far above white, which is
// what gives glossy and metal surfaces their real reflections. The PNG bytes
// are inflated directly. Only where that is impossible are they drawn to a
// canvas, and canvas readback that a browser perturbed is caught by the check
// against the facts the generator recorded, so the stage keeps its own room.
const studios={ink:inkStudio,day:dayStudio}
const pending=new Map()

function drawn(uri,width,height){
  return new Promise((resolve,reject)=>{
    const image=new Image()
    image.onload=()=>{
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=height
      const c=canvas.getContext('2d',{willReadFrequently:true})
      c.drawImage(image,0,0)
      resolve({pixels:c.getImageData(0,0,width,height).data,channels:4})
    }
    image.onerror=()=>reject(Error('Studio light unavailable'))
    image.src=uri
  })
}

async function pixels(uri,width,height){
  try{
    const png=await readPng(uri)
    if(png.width!==width||png.height!==height)throw Error('Studio size')
    return png
  }catch{return drawn(uri,width,height)}
}

// Half floats filter linearly on every WebGL2 device, full floats do not.
function half(value){
  if(!(value>0))return 0
  if(value>=65504)return 0x7bff
  let power=Math.floor(Math.log2(value))
  if(power<-14)return Math.round(value*2**24)
  let part=Math.round((value/2**power-1)*1024)
  if(part===1024){part=0;power++}
  return (power+15)<<10|part
}

// Resolves to linear half-float pixels for the named studio, or rejects when
// the decoded light is not what the build wrote. Cached per page.
export function studioPixels(name){
  if(!studios[name])throw Error('Unknown studio')
  if(!pending.has(name)){
    const [width,height]=studioSize,count=width*height
    pending.set(name,Promise.all(studios[name].map(uri=>pixels(uri,width,height))).then(([colour,exponent])=>{
      if(!plausibleLight(colour.pixels,exponent.pixels,count,studioFacts[name],colour.channels,exponent.channels))throw Error('Studio light implausible')
      const light=decodeLight(colour.pixels,exponent.pixels,count,colour.channels,exponent.channels)
      const data=new Uint16Array(count*4),one=half(1)
      for(let i=0;i<count;i++){
        // Image rows run top to bottom, texture rows bottom to top.
        const o=((height-1-Math.floor(i/width))*width+i%width)*4
        data[o]=half(light[i*3]);data[o+1]=half(light[i*3+1]);data[o+2]=half(light[i*3+2]);data[o+3]=one
      }
      return {data,width,height}
    }))
  }
  return pending.get(name)
}

// Direction of the brightest source in a studio, in stage coordinates.
export function studioKey(name){return studioFacts[name]?.key||null}

// Prefiltered environment for a renderer. The caller owns and disposes the result.
export async function studioLight(renderer,name){
  const {data,width,height}=await studioPixels(name)
  const texture=new DataTexture(data,width,height,RGBAFormat,HalfFloatType)
  texture.mapping=EquirectangularReflectionMapping
  texture.colorSpace=LinearSRGBColorSpace
  texture.magFilter=texture.minFilter=LinearFilter
  texture.needsUpdate=true
  const generator=new PMREMGenerator(renderer)
  const target=generator.fromEquirectangular(texture)
  texture.dispose()
  generator.dispose()
  return target
}
