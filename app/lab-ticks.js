import { CanvasTexture, SRGBColorSpace, LinearMipmapLinearFilter, LinearFilter, Shape, ExtrudeGeometry } from '../lib/three.js'

const FACE='"Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,sans-serif'

// Axis ticks and numerals pressed into a strip of the plinth top. The strip
// lies flat and is seen from the front, so glyphs are drawn taller than wide.
// marks: [{at, text}] with at in strip units along the axis.
// along 'x': the axis runs left to right and numerals sit under their ticks.
// along 'z': the axis runs back to front and numerals sit right of their ticks.
export function engraving({along,width,depth,marks,unit,glyph,stretch,lead,anisotropy}){
  const scale=Math.min(190,2048/Math.max(width,depth))
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(width*scale)
  canvas.height=Math.ceil(depth*scale)
  const pen=canvas.getContext('2d')
  const size=glyph*scale,tick=.15*scale,gap=.1*scale
  // Pressed-in look: a light lip under each dark stroke.
  const stroke=draw=>{
    pen.save();pen.translate(0,scale*.012);pen.fillStyle=pen.strokeStyle='#ffffffd9';draw();pen.restore()
    pen.fillStyle=pen.strokeStyle='#4f5b74f2';draw()
  }
  const word=(text,x,y,align,weight=620,small=1)=>{
    pen.save()
    pen.translate(x,y+size*stretch*(1-small)*.8)
    pen.scale(1,stretch)
    pen.font=weight+' '+size*small+'px '+FACE
    pen.textAlign=align
    pen.textBaseline='top'
    stroke(()=>pen.fillText(text,0,0))
    pen.restore()
  }
  pen.lineCap='round'
  pen.lineWidth=Math.max(2,scale*.034)
  for(const [k,mark] of marks.entries()){
    const last=k===marks.length-1
    if(along==='x'){
      const x=mark.at*scale
      stroke(()=>{pen.beginPath();pen.moveTo(x,gap);pen.lineTo(x,gap+tick);pen.stroke()})
      word(mark.text,x,gap*2+tick,'center')
      if(last){
        pen.font='620 '+size+'px '+FACE
        const wide=pen.measureText(mark.text).width
        word(unit,x+wide/2+size*.26,gap*2+tick,'left',520,.8)
      }
    }else{
      const y=mark.at*scale
      stroke(()=>{pen.beginPath();pen.moveTo(gap,y);pen.lineTo(gap+tick,y);pen.stroke()})
      word(mark.text,gap*2+tick,y-size*stretch*.56,'left')
      // Where the two axes meet at a tight corner, the unit rides on the first mark instead of the last.
      if(lead?k===0:last){
        pen.font='620 '+size+'px '+FACE
        const wide=pen.measureText(mark.text).width
        word(unit,gap*2+tick+wide+size*.26,y-size*stretch*.56,'left',520,.8)
      }
    }
  }
  const texture=new CanvasTexture(canvas)
  texture.colorSpace=SRGBColorSpace
  texture.minFilter=LinearMipmapLinearFilter
  texture.magFilter=LinearFilter
  texture.anisotropy=anisotropy
  return texture
}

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
