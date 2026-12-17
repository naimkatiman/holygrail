import { CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from '../lib/three.js'

export function studio() {
  const stage=document.createElement('canvas')
  stage.width=512;stage.height=256
  const c=stage.getContext('2d')
  c.fillStyle='#202630'
  c.fillRect(0,0,512,256)
  for(const [x,y,w,h,color] of [[0,0,512,80,'#bbb8ad'],[0,202,512,54,'#3c4751'],[85,46,43,115,'#fffbe7'],[181,80,88,30,'#fff3cd'],[246,60,21,102,'#fffbda'],[299,117,28,81,'#dec9a7'],[369,73,39,120,'#ffebb3'],[420,87,43,83,'#fffdfa']]){
    c.fillStyle=String(color)
    c.fillRect(+x,+y,+w,+h)
  }
  const env=new CanvasTexture(stage)
  env.mapping=EquirectangularReflectionMapping
  env.colorSpace=SRGBColorSpace
  return env
}
