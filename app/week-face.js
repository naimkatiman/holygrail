import { Color } from '../lib/three.js'

const unit=Math.PI*2/7
const pitch=0.32

// Angular sector is weekday, distance from the hub is local opening time.
export function segment(index){
  const rad=58+index%6*18
  const middle=Math.floor(index/6)*unit
  return {inner:rad+1.65,outer:rad+16.35,start:middle-unit/2+.016,end:middle+unit/2-.016}
}

export function tileTint(item,scale){
  if(!item.items.length)return '#254740'
  if(!item.net)return '#b6c8bb'
  const color=new Color(item.net>0?'#288c75':'#a94842')
  const amount=Math.sqrt(Math.abs(item.net)/scale)
  return '#'+color.lerp(new Color(item.net>0?'#71f0c0':'#ff9776'),amount).getHexString()
}

export function ringPosition(index,radius){
  const angle=index/6*unit
  return [Math.sin(angle)*radius+200,190-Math.cos(angle)*radius*Math.cos(pitch)]
}
