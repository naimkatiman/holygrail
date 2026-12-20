import { Shape, ExtrudeGeometry } from '../lib/three.js'

// A rounded porcelain slab: footprint x0..x1 by z0..z1, top face at top.
export function slab(x0,x1,z0,z1,top,height,radius=.22,bevel=.05){
  const outline=new Shape(),a=-z1,b=-z0
  outline.moveTo(x0+radius,a)
  outline.lineTo(x1-radius,a);outline.absarc(x1-radius,a+radius,radius,-Math.PI/2,0,false)
  outline.lineTo(x1,b-radius);outline.absarc(x1-radius,b-radius,radius,0,Math.PI/2,false)
  outline.lineTo(x0+radius,b);outline.absarc(x0+radius,b-radius,radius,Math.PI/2,Math.PI,false)
  outline.lineTo(x0,a+radius);outline.absarc(x0+radius,a+radius,radius,Math.PI,Math.PI*1.5,false)
  const geometry=new ExtrudeGeometry(outline,{depth:height-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:5,curveSegments:10})
  geometry.rotateX(-Math.PI/2)
  geometry.translate(0,top-height+bevel,0)
  return geometry
}
