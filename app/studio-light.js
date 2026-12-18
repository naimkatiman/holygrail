import { DataTexture, HalfFloatType, RGBAFormat, LinearFilter, EquirectangularReflectionMapping, LinearSRGBColorSpace, PMREMGenerator } from '../lib/three.js'
import { studioSize, inkStudio, dayStudio } from '../lib/studio-env.js'

// The studios are Blender renders stored as an 8-bit colour mantissa and a
// shared exponent. Decoding them restores highlights far above white, which is
// what gives glossy and metal surfaces their real reflections.
const studios={ink:inkStudio,day:dayStudio}
const pending=new Map()

function read(uri,width,height){
  return new Promise((resolve,reject)=>{
    const image=new Image()
    image.onload=()=>{
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=height
      const c=canvas.getContext('2d',{willReadFrequently:true})
      c.drawImage(image,0,0)
      resolve(c.getImageData(0,0,width,height).data)
    }
    image.onerror=()=>reject(Error('Studio light unavailable'))
    image.src=uri
  })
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

// Resolves to linear half-float pixels for the named studio. Cached per page.
export function studioPixels(name){
  if(!studios[name])throw Error('Unknown studio')
  if(!pending.has(name)){
    const [width,height]=studioSize
    pending.set(name,Promise.all(studios[name].map(uri=>read(uri,width,height))).then(([colour,exponent])=>{
      const data=new Uint16Array(width*height*4),one=half(1)
      for(let i=0;i<width*height;i++){
        const scale=2**(exponent[i*4]-128)/255
        // Canvas rows run top to bottom, texture rows bottom to top.
        const row=height-1-Math.floor(i/width),o=(row*width+i%width)*4
        data[o]=half(colour[i*4]*scale)
        data[o+1]=half(colour[i*4+1]*scale)
        data[o+2]=half(colour[i*4+2]*scale)
        data[o+3]=one
      }
      return {data,width,height}
    }))
  }
  return pending.get(name)
}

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
